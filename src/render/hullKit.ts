import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Hull kit for capital ships: lofted, chamfered hull sections instead of plain boxes.
 *
 * - `loft` sweeps a cross-section (a chamfered octagon, a flat deck slab, a keel) along X through a list of stations,
 *   each with its own width, height and centre, so a hull can taper, swell, step and droop. Facets are flat-shaded,
 *   which reads as armour plate under the bloom.
 * - Every part is clipped to the kit's X range: build a whole ship, or one half of it (the Dauntless breaks in two),
 *   from the same recipe. A loft cut by the range gets a burning cap where it was cut.
 * - Everything is merged into one mesh per material, so a ship costs a handful of draw calls however busy it is.
 *
 * Local frame: bow along +X, Y up, beam along Z.
 */

export type Mat = 'hull' | 'panel' | 'dark' | 'trim' | 'paint' | 'glow' | 'burn';
export type HullMats = Record<Mat, THREE.Material>;

/** one cross-section of a loft: centre (x, y, z) and size (w across Z, h up Y) */
export interface Station { x: number; w: number; h: number; y?: number; z?: number }

/** a closed cross-section in the unit square (u along Z, v along Y), running up the +Z flank first */
export type Profile = THREE.Vector2[];

const P = (u: number, v: number) => new THREE.Vector2(u, v);
/** chamfered rectangle: c is the chamfer as a fraction of the half-size (0 = box, 1 = diamond) */
export function chamfered(c = 0.3, top = c, bottom = c): Profile {
  return [P(0.5, -0.5 + bottom), P(0.5, 0.5 - top), P(0.5 - top, 0.5), P(-0.5 + top, 0.5), P(-0.5, 0.5 - top), P(-0.5, -0.5 + bottom), P(-0.5 + bottom, -0.5), P(0.5 - bottom, -0.5)];
}
/** armoured hull: vertical flanks, a shallow chamfered deck and a deeper V keel */
export const HULL = (): Profile => [P(0.5, -0.18), P(0.5, 0.3), P(0.36, 0.5), P(-0.36, 0.5), P(-0.5, 0.3), P(-0.5, -0.18), P(-0.22, -0.5), P(0.22, -0.5)];
/** flight deck slab: flat top, bevelled lip, sloped under-side */
export const DECK = (): Profile => [P(0.5, 0.1), P(0.47, 0.5), P(-0.47, 0.5), P(-0.5, 0.1), P(-0.38, -0.5), P(0.38, -0.5)];
/** heavy Thrask section: broad, flat-topped, with sloped shoulders and a flat belly */
export const SHOULDER = (): Profile => [P(0.5, -0.3), P(0.5, 0.05), P(0.3, 0.5), P(-0.3, 0.5), P(-0.5, 0.05), P(-0.5, -0.3), P(-0.34, -0.5), P(0.34, -0.5)];
/** round-ish (n-gon), for spines, pipes and nozzles */
export function ngon(n: number, rot = Math.PI / n): Profile {
  const out: Profile = [];
  for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; out.push(P(Math.cos(a) * 0.5, Math.sin(a) * 0.5)); }
  return out;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

function lerpStation(a: Station, b: Station, x: number): Station {
  const k = (x - a.x) / (b.x - a.x || 1), l = (p: number, q: number) => p + (q - p) * k;
  return { x, w: l(a.w, b.w), h: l(a.h, b.h), y: l(a.y ?? 0, b.y ?? 0), z: l(a.z ?? 0, b.z ?? 0) };
}

/** stations clipped to [x0, x1]; also says whether each end was cut by the range */
export function clipStations(st: Station[], x0: number, x1: number): { st: Station[]; cut0: boolean; cut1: boolean } | null {
  const lo = st[0].x, hi = st[st.length - 1].x;
  if (hi <= x0 || lo >= x1) return null;
  const out: Station[] = [];
  const cut0 = lo < x0, cut1 = hi > x1;
  for (let i = 0; i < st.length; i++) {
    const s = st[i];
    if (i > 0 && st[i - 1].x < x0 && s.x > x0) out.push(lerpStation(st[i - 1], s, x0));
    if (s.x >= x0 && s.x <= x1) out.push(s);
    if (i > 0 && st[i - 1].x < x1 && s.x > x1) out.push(lerpStation(st[i - 1], s, x1));
  }
  return out.length >= 2 ? { st: out, cut0, cut1 } : null;
}

/** flat-shaded loft geometry (non-indexed), with planar UVs in world units / tile */
export function loftGeometry(st: Station[], prof: Profile, capStart = true, capEnd = true, tile = 60): THREE.BufferGeometry {
  const n = prof.length, pos: number[] = [], uv: number[] = [];
  const ring = (s: Station) => prof.map(p => new THREE.Vector3(s.x, (s.y ?? 0) + p.y * s.h, (s.z ?? 0) + p.x * s.w));
  const rings = st.map(ring);
  const per: number[] = [0]; for (let i = 1; i <= n; i++) per.push(per[i - 1] + prof[i - 1].distanceTo(prof[i % n]));
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ua: number[], ub: number[], uc: number[]) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); uv.push(...ua, ...ub, ...uc);
  };
  for (let r = 0; r < rings.length - 1; r++) {
    const A = rings[r], B = rings[r + 1], sa = st[r], sb = st[r + 1], size = Math.max(sa.w, sa.h, sb.w, sb.h);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ua = [sa.x / tile, per[i] * size / tile], ub = [sb.x / tile, per[i] * size / tile], uc = [sb.x / tile, per[i + 1] * size / tile], ud = [sa.x / tile, per[i + 1] * size / tile];
      // winding: outward normals for a profile that runs up the +Z flank first (as all the profiles here do)
      tri(A[i], B[j], A[j], ua, uc, ud); tri(A[i], B[i], B[j], ua, ub, uc);
    }
  }
  const cap = (R: THREE.Vector3[], s: Station, flip: boolean) => {
    const c = new THREE.Vector3(s.x, s.y ?? 0, s.z ?? 0);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = R[i], b = R[j];
      const ua = [a.z / tile, a.y / tile], ub = [b.z / tile, b.y / tile], uc = [c.z / tile, c.y / tile];
      if (flip) tri(c, b, a, uc, ub, ua); else tri(c, a, b, uc, ua, ub);
    }
  };
  if (capStart) cap(rings[0], st[0], false);
  if (capEnd) cap(rings[rings.length - 1], st[st.length - 1], true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** a box with every edge chamfered by `b` (world units): reads as a forged plate rather than a block */
export function bevelBoxGeometry(w: number, h: number, d: number, b: number): THREE.BufferGeometry {
  b = Math.min(b, w * 0.45, h * 0.45, d * 0.45);
  const cu = b / d, cv = b / h;
  const prof: Profile = [P(0.5, -0.5 + cv), P(0.5, 0.5 - cv), P(0.5 - cu, 0.5), P(-0.5 + cu, 0.5), P(-0.5, 0.5 - cv), P(-0.5, -0.5 + cv), P(-0.5 + cu, -0.5), P(0.5 - cu, -0.5)];
  return loftGeometry([{ x: -w / 2, w: d - 2 * b, h: h - 2 * b }, { x: -w / 2 + b, w: d, h }, { x: w / 2 - b, w: d, h }, { x: w / 2, w: d - 2 * b, h: h - 2 * b }], prof);
}

/** A bell (engine nozzle) along -X: open at the back, its throat at x = 0. */
export function nozzleGeometry(rThroat: number, rMouth: number, len: number, seg = 16): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 6; i++) { const k = i / 6; pts.push(new THREE.Vector2(rThroat + (rMouth - rThroat) * Math.pow(k, 0.7), -k * len)); }
  pts.push(new THREE.Vector2(rMouth * 1.06, -len), new THREE.Vector2(rMouth * 1.08, -len * 0.92), new THREE.Vector2(rThroat * 1.25, -len * 0.05), new THREE.Vector2(rThroat * 1.25, 0));
  const g = new THREE.LatheGeometry(pts, seg); g.rotateZ(-Math.PI / 2); // lathe axis Y -> X; the bell opens toward -X
  return g;
}

/**
 * Collects the parts of one ship (or one half of it) and merges them per material.
 * `x0..x1`: the slice of the ship this kit builds; parts outside are dropped, lofts are cut.
 */
export class HullKit {
  readonly parts: Record<Mat, THREE.BufferGeometry[]> = { hull: [], panel: [], dark: [], trim: [], paint: [], glow: [], burn: [] };
  /** simplified collision: boxes in the ship's local frame (centre, size) */
  readonly boxes: { c: THREE.Vector3; s: THREE.Vector3 }[] = [];
  /** chance that a small armour plate is missing (a wreck that has lost plating over twelve years) */
  drop = 0;
  /** draws for `drop`, apart from `rand`, so a wreck keeps every other part where the intact ship has it */
  dropRand: (() => number) | null = null;
  /** only plates thinner than this can drop (armour, patches); blocks that hold other parts up stay */
  dropThin = Infinity;
  /** what the recipe should leave off or change (e.g. 'bridge-lost': the Dauntless's flag bridge torn away) */
  readonly flags = new Set<string>();
  constructor(readonly rand: () => number, readonly x0 = -Infinity, readonly x1 = Infinity) {}
  inRange(x: number) { return x >= this.x0 && x < this.x1; }
  add(mat: Mat, g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    if (!this.inRange(x)) { g.dispose(); return null; }
    g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(1, 1, 1)));
    this.parts[mat].push(g); return g;
  }
  /** a lofted section, cut to the kit's range; a cut end gets a burning cap. `collide`: add its bounds as a collision box */
  loft(mat: Mat, st: Station[], prof: Profile, collide = false) {
    const c = clipStations(st, this.x0, this.x1); if (!c) return;
    const g = loftGeometry(c.st, prof, !c.cut0, !c.cut1);
    this.parts[mat].push(g);
    for (const [cut, s] of [[c.cut0, c.st[0]], [c.cut1, c.st[c.st.length - 1]]] as const) {
      if (!cut) continue;
      const shrink = { ...s, w: s.w * 0.94, h: s.h * 0.92 };
      this.parts.burn.push(loftGeometry([{ ...shrink, x: s.x - 0.01 }, { ...shrink, x: s.x + 0.01 }], prof, true, true));
    }
    if (collide) {
      g.computeBoundingBox(); const b = g.boundingBox!;
      this.boxes.push({ c: b.getCenter(new THREE.Vector3()), s: b.getSize(new THREE.Vector3()) });
    }
  }
  /**
   * A long strip from xa to xb (runway lines, bands, rails), cut to the kit's range like a loft (no burning cap):
   * centre (y, z), size w across Z and h up Y; `c` chamfers it.
   */
  bar(mat: Mat, xa: number, xb: number, y: number, z: number, w: number, h: number, c = 0) {
    const r = clipStations([{ x: xa, w, h, y, z }, { x: xb, w, h, y, z }], this.x0, this.x1); if (!r) return;
    this.parts[mat].push(loftGeometry(r.st, chamfered(c), true, true));
  }
  /** chamfered box centred at (x, y, z) */
  plate(mat: Mat, w: number, h: number, d: number, x: number, y: number, z: number, bevel = Math.min(w, h, d) * 0.18, rx = 0, ry = 0, rz = 0) {
    if (this.drop && Math.min(w, h, d) < this.dropThin && (this.dropRand ?? this.rand)() < this.drop) return null;
    return this.add(mat, bevelBoxGeometry(w, h, d, bevel), x, y, z, rx, ry, rz);
  }
  box(mat: Mat, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    return this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  }
  /** cylinder lying along X */
  cylX(mat: Mat, r0: number, r1: number, len: number, x: number, y: number, z: number, seg = 10) {
    return this.add(mat, new THREE.CylinderGeometry(r1, r0, len, seg), x, y, z, 0, 0, -Math.PI / 2);
  }
  build(mats: HullMats, name = 'hull'): THREE.Group {
    const g = new THREE.Group(); g.name = name;
    for (const k of Object.keys(this.parts) as Mat[]) {
      const list = this.parts[k]; if (!list.length) continue;
      const prepared = list.map(p => {
        const q = p.index ? p.toNonIndexed() : p;
        if (!q.attributes.uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2));
        for (const a of Object.keys(q.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') q.deleteAttribute(a);
        return q;
      });
      const merged = solidTriangles(mergeGeometries(prepared));
      for (const p of list) p.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mats[k]); mesh.name = `${name}-${k}`;
      if (k === 'glow' || k === 'burn') mesh.userData.noGreeble = true;
      g.add(mesh);
    }
    return g;
  }
}

/**
 * Drop the triangles that have no normal (zero area: a loft station of zero radius, a cap on a point). They draw
 * nothing, and a zero-length normal is a NaN waiting in any shader that normalises it.
 */
function solidTriangles(g: THREE.BufferGeometry | null): THREE.BufferGeometry | null {
  if (!g || g.index) return g;
  const n = g.attributes.normal, count = g.attributes.position.count;
  if (!n) return g;
  const keep: number[] = [];
  for (let t = 0; t < count; t += 3) {
    let ok = true;
    for (let v = t; v < t + 3 && ok; v++) ok = Math.hypot(n.getX(v), n.getY(v), n.getZ(v)) > 1e-6;
    if (ok) keep.push(t);
  }
  if (keep.length * 3 === count) return g;
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
    const w = a.itemSize, src = a.array, dst = new Float32Array(keep.length * 3 * w);
    keep.forEach((t, i) => dst.set(src.subarray(t * w, (t + 3) * w), i * 3 * w));
    out.setAttribute(name, new THREE.Float32BufferAttribute(dst, w));
  }
  g.dispose();
  return out;
}

/** a strip of lit windows (additive), for a flank: centre, length along X, height, facing +Z (side = 1) or -Z (side = -1) */
export function windowStrip(tex: THREE.Texture, color: number, len: number, h: number, x: number, y: number, z: number, side: 1 | -1, tile = 90): THREE.Mesh {
  const g = new THREE.PlaneGeometry(len, h);
  const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / tile);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.set(x, y, z); if (side < 0) m.rotation.y = Math.PI; m.userData.noGreeble = true; m.userData.noDetail = true;
  return m;
}

/** lit windows on black: rows of small lights with gaps, tiled along a strip */
export function windowRowTexture(seed: number, colors: string[]): THREE.Texture {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d')!;
  x.fillStyle = '#000'; x.fillRect(0, 0, 256, 32);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 32; i++) {
    if ((i % 8) === 7) continue; // a bulkhead every eighth window
    if (r() < 0.38) continue;
    x.fillStyle = colors[Math.floor(r() * colors.length)];
    x.globalAlpha = 0.55 + r() * 0.45; x.fillRect(i * 8 + 2, 6 + row * 14, 4, 5);
  }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/**
 * A painted name or marking on a hull, facing +Z or -Z; `yaw` turns it to follow a tapering flank (mirrored on -Z).
 * It is paint, lit and fogged with the plating under it: an unlit name glowed in the hull's shadow and read as a sign
 * hanging off the ship. A faint glow of its own keeps it legible on the dark side.
 */
export function hullLettering(text: string, color: string, len: number, h: number, x: number, y: number, z: number, side: 1 | -1, yaw = 0): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 128); ctx.fillStyle = color;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '18px';
  let size = 92; // shrink a long name until it fits the plate
  do { ctx.font = `800 ${size}px system-ui, sans-serif`; size -= 4; } while (size > 40 && ctx.measureText(text).width > 960);
  ctx.fillText(text, 512, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, h), new THREE.MeshStandardMaterial({
    map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.14, roughness: 0.62, metalness: 0.15,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: 0.92,
  }));
  m.position.set(x, y, z); m.rotation.y = side < 0 ? Math.PI - yaw : yaw; m.userData.noGreeble = true; m.userData.noDetail = true;
  return m;
}
