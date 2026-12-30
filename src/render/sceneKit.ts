import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Small pieces shared by the story scenes (render/seat*.ts, render/fieldSupport.ts, render/hearIt.ts): easing,
 * glows, canvas screens with text, rooms (the people are in render/characters.ts). The story scenes go indoors (cockpits, bridges, halls), so
 * these work at human scale, a few units across, where the battle scenes work in hundreds.
 */

export const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** 0 before `a`, 1 from a + inS to b - outS, 0 after `b` */
export const win = (t: number, a: number, b: number, inS = 0.4, outS = 0.4) => Math.min(smooth((t - a) / inS), 1 - smooth((t - b + outS) / outS));
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const lerpV = (a: THREE.Vector3, b: THREE.Vector3, k: number, out: THREE.Vector3) => out.copy(a).lerp(b, k);

export const additive = (color: number, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
export function sprite(glow: THREE.Texture, color: number, scale: number, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(scale); return s;
}
export const std = (color: number, rough = 0.6, metal = 0.4, emissive = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive, flatShading: true });
export function block(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m;
}

export interface Line { text: string; color?: string; size?: number; weight?: number; align?: 'left' | 'center' }
/**
 * A glowing display: a canvas that can be redrawn (progress bars, alarms) on a plane. `draw` gets the 2D context
 * already cleared to the background; call `refresh` after drawing again.
 */
/** a screen's brightness: full white on a screen lands just under the bloom threshold (0.72), so text reads instead of glowing */
export const SCREEN_LEVEL = 0.7;
export class Screen {
  readonly mesh: THREE.Mesh; readonly ctx: CanvasRenderingContext2D; readonly tex: THREE.CanvasTexture;
  readonly W: number; readonly H: number;
  constructor(w: number, h: number, private bg = '#02060a', px = 512) {
    const c = document.createElement('canvas'); this.W = c.width = px; this.H = c.height = Math.round(px * h / w);
    this.ctx = c.getContext('2d')!; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, fog: false }));
    (this.mesh.material as THREE.MeshBasicMaterial).color.setScalar(SCREEN_LEVEL); // white text sits just under the bloom threshold
  }
  /** clear, then write lines top to bottom (sizes in canvas px) */
  lines(lines: Line[], border?: string) {
    const x = this.ctx; x.fillStyle = this.bg; x.fillRect(0, 0, this.W, this.H);
    if (border) { x.strokeStyle = border; x.lineWidth = 4; x.strokeRect(6, 6, this.W - 12, this.H - 12); }
    let y = 22;
    for (const l of lines) {
      const size = l.size ?? 30; y += size;
      x.font = `${l.weight ?? 700} ${size}px system-ui, sans-serif`; x.fillStyle = l.color ?? '#8fe8ff';
      x.textAlign = l.align ?? 'left'; x.shadowColor = x.fillStyle; x.shadowBlur = 10;
      x.fillText(l.text, l.align === 'center' ? this.W / 2 : 24, y, this.W - 48);
      x.shadowBlur = 0; y += size * 0.45;
    }
    this.refresh();
  }
  bar(y: number, k: number, color: string) {
    const x = this.ctx, w = this.W - 48; x.fillStyle = '#0c1820'; x.fillRect(24, y, w, 22);
    x.fillStyle = color; x.fillRect(24, y, w * Math.min(1, Math.max(0, k)), 22); this.refresh();
  }
  refresh() { this.tex.needsUpdate = true; }
}

/** An inside-out box: a room's walls, floor and ceiling. */
export function room(w: number, h: number, d: number, mat: THREE.MeshStandardMaterial) {
  mat.side = THREE.BackSide;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.y = h / 2; return m;
}

/**
 * Light with a shape (a bubble of glow, a searchlight's beam, a shock wave's shell), without the hard outline a plain
 * see-through sphere or cone has: `ball` is thickest in the middle and gone at its edge, `beam` also dies away from its
 * point, `rim` is seen towards its edge. Give it an additive MeshBasicMaterial; its colour and opacity still work.
 */
export function softEdge<M extends THREE.MeshBasicMaterial>(m: M, kind: 'ball' | 'beam' | 'rim'): M {
  const a = { ball: 'softK * softK * (3.0 - 2.0 * softK) * softK', beam: 'softK * softK * vSoftT * vSoftT * 1.6', rim: '(1.0 - softK) * (1.0 - softK) * (1.0 - softK) * smoothstep(0.0, 0.3, softK) * 2.0' }[kind];
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vSoftA, vSoftB; varying float vSoftT;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vSoftA = normalMatrix * normal; vSoftB = mvPosition.xyz; vSoftT = uv.y;');
    sh.fragmentShader = 'varying vec3 vSoftA, vSoftB; varying float vSoftT;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      `#include <opaque_fragment>\n  float softK = clamp(abs(dot(vSoftA, vSoftB)) / max(1e-6, length(vSoftA) * length(vSoftB)), 0.0, 1.0);\n  gl_FragColor.a *= ${a};`);
  };
  m.customProgramCacheKey = () => 'softEdge|' + kind;
  return m;
}

/** The same for a flat wave front (a RingGeometry of outer radius 1): brightest just behind its leading edge, gone at both. */
export function softBand<M extends THREE.MeshBasicMaterial>(m: M, inner: number): M {
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying float vSoftT;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n  vSoftT = (length(position.xy) - ${inner.toFixed(3)}) / ${(1 - inner).toFixed(3)};`);
    sh.fragmentShader = 'varying float vSoftT;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  float softT = clamp(vSoftT, 0.0, 1.0); gl_FragColor.a *= softT * softT * softT * softT * (1.0 - softT) * 12.2;');
  };
  m.customProgramCacheKey = () => 'softBand|' + inner.toFixed(3);
  return m;
}

/** A starry black backdrop, for scenes that do not use a circuit's sky. */
export function starfield(n: number, radius: number, rand: () => number, color = 0xffffff) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color(), base = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    // most are faint, a few are bright; some a little blue, some a little gold
    const m = rand(), l = 0.12 + 0.3 * m + 1.5 * m ** 9; c.copy(base).multiplyScalar(l); if (m * 7 % 1 < 0.25) { c.r *= 0.72; c.g *= 0.86; } else if (m * 7 % 1 > 0.85) { c.g *= 0.88; c.b *= 0.66; }
    col.set([c.r, c.g, c.b], i * 3);
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * r * radius, u * radius, Math.sin(a) * r * radius], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ vertexColors: true, size: 1.7, sizeAttenuation: false, fog: false }));
}

/** One-shot cues on a clock: `cue(id, at, fn)` runs `fn` the first frame `time` passes `at`. */
export class Cues {
  private fired = new Set<string>();
  run(time: number, id: string, at: number, fn: () => void) { if (time >= at && !this.fired.has(id)) { this.fired.add(id); fn(); } }
}

/** Glowing words that always face the camera: `height` world units tall, as wide as the text needs. */
export function textSprite(text: string, color: string, height: number, weight = 800) {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, px = 96;
  x.font = `${weight} ${px}px system-ui, sans-serif`;
  c.width = Math.ceil(x.measureText(text).width + px); c.height = Math.round(px * 1.5);
  x.font = `${weight} ${px}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = color; x.shadowBlur = 18; x.fillStyle = color; x.fillText(text, c.width / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  s.scale.set(height * c.width / c.height, height, 1); s.renderOrder = 10;
  return s;
}

/**
 * Set dressing in few draw calls: boxes, cylinders and any other geometry added in place, then merged into one mesh
 * per material. For the dozens of beams, brackets, tools and crates that furnish a room.
 */
export class PropKit {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  add(mat: THREE.Material, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    g.applyMatrix4(this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz)), this.s.set(sx, sy, sz)));
    const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose();
    const keep = (mat as THREE.MeshStandardMaterial).vertexColors ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv'];
    for (const k of Object.keys(n.attributes)) if (!keep.includes(k)) n.deleteAttribute(k);
    if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    // a plain part under a painted material takes white, so it merges with the painted ones (and shows the material)
    if (keep.includes('color') && !n.attributes.color) n.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 3).fill(1), 3));
    const list = this.parts.get(mat) ?? []; list.push(n); this.parts.set(mat, list);
    return this;
  }
  box(mat: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  cyl(mat: THREE.Material, rt: number, rb: number, h: number, seg: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.add(mat, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, ry, rz); }
  /** a straight run (a beam, a pipe, a strut) from a to b: boxes `w` thick, or round with `seg` sides */
  run(mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, w: number, seg = 0) {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length(), mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const g = seg ? new THREE.CylinderGeometry(w / 2, w / 2, len, seg) : new THREE.BoxGeometry(w, len, w);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(mat, g, mid.x, mid.y, mid.z);
  }
  /** one mesh per material, the parts merged */
  build(): THREE.Group {
    const g = new THREE.Group();
    for (const [mat, list] of this.parts) { const m = new THREE.Mesh(mergeGeometries(list)!, mat); list.forEach(p => p.dispose()); g.add(m); }
    this.parts.clear();
    return g;
  }
}

/**
 * Surface detail on a w × h patch of a face that looks down +Z, centred on (x, y) at depth z: the panels, vents, junction
 * boxes and switch blocks that make a wall, a dash or a hull read as built. Each piece is about `size` across and
 * stands off the face by a fraction of that. Build the kit into a group and turn it to face another way.
 * `keepOut` leaves rectangles [x0, y0, x1, y1] bare (a window, a door, a screen).
 */
export function greebles(kit: PropKit, mats: THREE.Material[], rand: () => number, n: number, w: number, h: number, x = 0, y = 0, z = 0, size = 0.1,
  keepOut: [number, number, number, number][] = []) {
  for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
    const a = size * (0.4 + rand() * 1.3), b = size * (0.3 + rand() * 1.0), d = size * (0.08 + rand() * 0.3);
    const px = x + (rand() - 0.5) * (w - a), py = y + (rand() - 0.5) * (h - b), mat = mats[Math.floor(rand() * mats.length)];
    if (keepOut.some(([x0, y0, x1, y1]) => px + a / 2 > x0 && px - a / 2 < x1 && py + b / 2 > y0 && py - b / 2 < y1)) continue;
    kit.box(mat, a, b, d, px, py, z + d / 2); i++;
  }
  return kit;
}

/** panel seams over a w × h face looking down +Z at depth z: thin strips every `step`, bare inside `keepOut` */
export function seams(kit: PropKit, mat: THREE.Material, w: number, h: number, x: number, y: number, z: number, step: number, t: number,
  keepOut: [number, number, number, number][] = []) {
  const bare = (x0: number, y0: number, x1: number, y1: number) => keepOut.some(([a, b, c, d]) => x1 > a && x0 < c && y1 > b && y0 < d);
  // strips cut into short runs, so a keep-out only drops the runs it covers
  for (let v = y - h / 2 + step; v < y + h / 2 - 1e-6; v += step) for (let u = x - w / 2; u < x + w / 2 - 1e-6; u += step) {
    if (!bare(u, v - t, u + step, v + t)) kit.box(mat, step, t, t, u + step / 2, v, z + t / 2);
  }
  for (let u = x - w / 2 + step; u < x + w / 2 - 1e-6; u += step) for (let v = y - h / 2; v < y + h / 2 - 1e-6; v += step) {
    if (!bare(u - t, v, u + t, v + step)) kit.box(mat, t, step, t, u, v + step / 2, z + t / 2);
  }
  return kit;
}

/** lamps for a panel: small unlit squares in a few colours (a MeshBasicMaterial each, so a scene can blink them) */
export const lampMats = (...colors: number[]) => colors.map(c => new THREE.MeshBasicMaterial({ color: c }));
