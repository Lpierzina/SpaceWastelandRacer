import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bevelBoxGeometry } from './hullKit';

/**
 * The geometry the racing ships are built from (render/shipMesh.ts builds the hulls, render/shipDetail.ts the
 * machinery on them). Everything here is plain geometry, with no canvas, so the tests can build every hull.
 *
 * Measurements are in concept-art units, as the painted art was drawn: x across the ship (starboard +), y along it
 * (the tail +), and h up. K turns them into world units: the ship's own space has X = x·K, Y = h·K, Z = y·K, nose to -Z.
 */
export const K = 0.045;
export type Poly = [number, number][];
export const rect = (x: number, y: number, w: number, h: number): Poly => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export const mirror = (p: Poly): Poly => p.map(([x, y]) => [-x, y] as [number, number]).reverse();
/** a point in the ship's own space from art units */
export const at = (x: number, h: number, y: number) => new THREE.Vector3(x * K, h * K, y * K);

/** a cross-section of a fuselage: art y along the hull, half-width, height above and depth below its centre line */
export interface Station { y: number; w: number; top: number; bot: number; dy?: number }

/** a fuselage swept through superelliptic sections from the nose back, capped at both ends */
export function loft(st: Station[], n = 2.6, seg = 32): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], e = 2 / n;
  for (const s of st) for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    const x = s.w * Math.sign(c) * Math.pow(Math.abs(c), e), y = (sn >= 0 ? s.top : s.bot) * Math.sign(sn) * Math.pow(Math.abs(sn), e);
    pos.push(x * K, (y + (s.dy ?? 0)) * K, s.y * K);
  }
  for (let j = 0; j < st.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + (i + 1) % seg, c = a + seg, d = b + seg;
    idx.push(a, b, c, b, d, c);
  }
  const nose = pos.length / 3, f = st[0], l = st[st.length - 1];
  pos.push(0, (f.dy ?? 0) * K, (f.y - 1.5) * K);
  const tail = pos.length / 3;
  pos.push(0, (l.dy ?? 0) * K, l.y * K);
  const last = (st.length - 1) * seg;
  for (let i = 0; i < seg; i++) { idx.push(nose, (i + 1) % seg, i); idx.push(tail, last + i, last + (i + 1) % seg); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/**
 * A wing or fin from its planform, `t` art units thick at the root (art x `rootX`), thinning to `tip` of that at the
 * far edge, set `y` above the centre line and lifted `dihedral` per unit outward. `span`: measure the thinning over
 * this many art units (a control surface cut from a wing uses the wing's span, so the two match).
 */
export function wing(poly: Poly, t: number, y: number, rootX: number, tip = 0.4, dihedral = 0, span?: number): THREE.BufferGeometry {
  const s = new THREE.Shape(poly.map(([x, yy]) => new THREE.Vector2(x * K, -yy * K)));
  const g = new THREE.ExtrudeGeometry(s, { depth: t * K, bevelEnabled: true, bevelThickness: t * K * 0.35, bevelSize: Math.min(t * K * 0.5, 0.12), bevelSegments: 2, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); g.translate(0, -t * K / 2, 0);
  const p = g.attributes.position; let sp = span !== undefined ? span * K : 1e-6;
  if (span === undefined) for (let i = 0; i < p.count; i++) sp = Math.max(sp, Math.abs(p.getX(i) - rootX * K));
  for (let i = 0; i < p.count; i++) {
    const d = Math.min(1, Math.abs(p.getX(i) - rootX * K) / sp);
    p.setY(i, p.getY(i) * (1 - (1 - tip) * d) + y * K + d * sp * dihedral);
  }
  g.computeVertexNormals(); return g;
}
/** the height (art units) of a wing's middle at art x (see wing()) */
export const wingMid = (x: number, y: number, rootX: number, dihedral: number) => y + Math.abs(x - rootX) * dihedral;

/** the transform fin() puts its profile through: profile (art y, art h) to the ship's space */
export function finMatrix(x: number, base: number, cant: number): THREE.Matrix4 {
  return new THREE.Matrix4().makeTranslation(x * K, base * K, 0)
    .multiply(new THREE.Matrix4().makeRotationZ(-cant)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
}
/** a fin standing up from the hull: its profile in (art y along the hull, art height), `t` thick, canted `cant` radians outward */
export function fin(profile: Poly, t: number, x: number, base: number, cant = 0): THREE.BufferGeometry {
  const s = new THREE.Shape(profile.map(([y, h]) => new THREE.Vector2(y * K, h * K)));
  const g = new THREE.ExtrudeGeometry(s, { depth: t * K, bevelEnabled: true, bevelThickness: t * K * 0.3, bevelSize: t * K * 0.3, bevelSegments: 1 });
  g.translate(0, 0, -t * K / 2); g.applyMatrix4(finMatrix(x, base, cant));
  g.computeVertexNormals(); return g;
}
/** a point on a fin's middle plane: profile (art y, art h) to the ship's space */
export const finPoint = (y: number, h: number, x: number, base: number, cant: number) => new THREE.Vector3(y * K, h * K, 0).applyMatrix4(finMatrix(x, base, cant));

/** a cylinder along the hull (art units): centre x, height, from y0 to y1, radius at each end */
export function tube(x: number, h: number, y0: number, y1: number, r0: number, r1 = r0, seg = 18, open = false): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r0 * K, r1 * K, (y1 - y0) * K, seg, 1, open);
  g.rotateX(Math.PI / 2); g.translate(x * K, h * K, ((y0 + y1) / 2) * K); return g;
}
/** an upright cylinder (art units): centre x, height, y; radius and how tall */
export const drum = (x: number, h: number, y: number, r: number, tall: number, seg = 20) => new THREE.CylinderGeometry(r * K, r * K, tall * K, seg).translate(x * K, h * K, y * K);
/** a box with rounded edges (art units): centre, size, corner radius */
export function block(x: number, h: number, y: number, w: number, ht: number, d: number, r = 5, seg = 3): THREE.BufferGeometry {
  return new RoundedBoxGeometry(w * K, ht * K, d * K, seg, r * K).translate(x * K, h * K, y * K);
}
/** a chamfered plate (art units): centre, size across (x), thick (h), long (y), chamfer */
export function slab(x: number, h: number, y: number, w: number, t: number, d: number, b = Math.min(w, t, d) * 0.25): THREE.BufferGeometry {
  // bevelBoxGeometry is long along X: turn it so its length runs along the hull
  return bevelBoxGeometry(d * K, t * K, w * K, b * K).rotateY(Math.PI / 2).translate(x * K, h * K, y * K);
}
/** a thin rod from a to b (world units) */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), seg, 1).rotateX(Math.PI / 2);
  return g.applyMatrix4(new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0))).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
/** a pipe along points (art units [x, h, y]), radius r art units */
export function pipe(pts: [number, number, number][], r: number, seg = 6, steps = 24): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, h, y]) => at(x, h, y)));
  return new THREE.TubeGeometry(curve, steps, r * K, seg, false);
}

/**
 * An engine bell opening toward the tail (+Z): its throat at z = 0, its mouth `len` behind (world units), `wall` thick.
 * Its uv.y runs 0 at the throat to 1 at the mouth on both faces (the heat map: blued at the throat, straw, then steel).
 */
export function bell(rT: number, rM: number, len: number, wall = 0.06, seg = 20): THREE.BufferGeometry {
  const prof = (r0: number, r1: number, up: boolean, n: number) => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= n; i++) { const k = i / n; pts.push(new THREE.Vector2(r0 + (r1 - r0) * Math.pow(k, 0.65), k * len)); }
    return up ? pts : pts.reverse();
  };
  // the outside runs throat to mouth (normals outward), the inside mouth to throat (normals in, toward the axis)
  // (the inside, lit by the throat, gets the finer curve)
  const outer = new THREE.LatheGeometry(prof(rT + wall * 1.6, rM + wall, true, 3), seg);
  const inner = new THREE.LatheGeometry(prof(rT, rM, false, 5), seg);
  const lip = new THREE.TorusGeometry(rM + wall * 0.5, wall * 0.75, 4, seg).rotateX(Math.PI / 2).translate(0, len, 0);
  for (const g of [outer, inner, lip]) {
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setY(i, Math.min(1, Math.max(0, p.getY(i) / len)));
  }
  const g = mergeAll([outer, inner, lip])!;
  return g.rotateX(Math.PI / 2); // lathe axis Y to Z: the mouth toward the tail
}

/** afterburner petals round a bell's mouth (radius r, world units), `n` of them, each `len` long, flaring out `flare` rad */
export function petals(r: number, len: number, n: number, flare: number, thick = 0.025): THREE.BufferGeometry {
  const list: THREE.BufferGeometry[] = [], w = (2 * Math.PI * r / n) * 0.82;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const g = new THREE.BoxGeometry(w, thick, len).translate(0, 0, len / 2);
    g.rotateX(-flare); g.translate(0, r, 0); g.rotateZ(a);
    const uv = g.attributes.uv, p = g.attributes.position;
    for (let k = 0; k < p.count; k++) uv.setY(k, 0.35 + 0.6 * Math.min(1, p.getZ(k) / len)); // straw at the root, steel at the tip
    list.push(g);
  }
  return mergeAll(list)!;
}

const _up = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1);
/** stand geometry built round its origin with +Y up onto point p (world) facing n, turned `spin` about n */
export function stand(g: THREE.BufferGeometry, p: THREE.Vector3, n: THREE.Vector3, spin = 0): THREE.BufferGeometry {
  _q.setFromUnitVectors(_up, n.clone().normalize()); _q2.setFromAxisAngle(_up, spin); _q.multiply(_q2);
  return g.applyMatrix4(_m.compose(p, _q, _s));
}

/** Merge geometries that may differ in index and attributes: keep position, normal and uv (filling a missing uv). */
export function mergeAll(list: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!list.length) return null;
  const prepared = list.map(g => {
    const q = g.index ? g.toNonIndexed() : g;
    if (!q.attributes.normal) q.computeVertexNormals();
    if (!q.attributes.uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2));
    for (const a of Object.keys(q.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') q.deleteAttribute(a);
    q.clearGroups();
    return q;
  });
  const out = mergeGeometries(prepared, false);
  for (const g of list) g.dispose();
  for (const g of prepared) g.dispose();
  return out;
}

/** the Echo Drone's hull: a faceted pyramid on its delta, a thin skirt round the edge, a flat belly */
export function pyramid(outline: Poly, apex: [number, number, number], edge: number, belly: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const P = (x: number, h: number, y: number) => pos.push(x * K, h * K, y * K);
  const n = outline.length, [ax, ah, ay] = apex;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = outline[i], [x1, y1] = outline[(i + 1) % n];
    P(ax, ah, ay); P(x1, edge, y1); P(x0, edge, y0); // a face, apex to the edge
    P(x0, edge, y0); P(x1, edge, y1); P(x1, belly, y1); // the skirt
    P(x0, edge, y0); P(x1, belly, y1); P(x0, belly, y0);
  }
  const tri = THREE.ShapeUtils.triangulateShape(outline.map(([x, y]) => new THREE.Vector2(x, y)), []);
  for (const [a, b, c] of tri) { const A = outline[a], B = outline[b], C = outline[c]; P(A[0], belly, A[1]); P(B[0], belly, B[1]); P(C[0], belly, C[1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // wind every face outward: check each against the middle of the hull
  const p = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3(), nrm = new THREE.Vector3(), e1 = new THREE.Vector3();
  const centre = new THREE.Vector3(ax * K, ((ah + belly) / 2) * K, ay * K);
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    nrm.crossVectors(e1.subVectors(b, a), m.subVectors(c, a));
    m.copy(a).add(b).add(c).divideScalar(3).sub(centre);
    if (nrm.dot(m) < 0) { p.setXYZ(i + 1, c.x, c.y, c.z); p.setXYZ(i + 2, b.x, b.y, b.z); }
  }
  g.computeVertexNormals(); return g;
}

/** where the painted flank art maps (render/shipSideArt.ts): 320 art units along, 160 up, per quarter of the canvas */
export const SIDE_SPAN = 320 * K, SIDE_TALL = 160 * K;

/**
 * Split a painted piece into the faces that wear the top art (facing up or down: projected from above, the way the
 * art was drawn) and its flanks, as two material groups. The flanks wear the flank art: port and starboard faces
 * projected from the side onto the canvas's upper half, faces to the front and back onto its lower half (each read
 * the right way round from outside the ship).
 */
export function skin(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  const P = g.attributes.position, N = g.attributes.normal, tris = P.count / 3;
  const top: number[] = [], side: number[] = [], face: THREE.Vector3[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < tris; t++) {
    a.fromBufferAttribute(P, t * 3); b.fromBufferAttribute(P, t * 3 + 1); c.fromBufferAttribute(P, t * 3 + 2);
    const n = new THREE.Vector3().crossVectors(b.sub(a), c.sub(a)).normalize(); face[t] = n;
    (Math.abs(n.y) > 0.5 ? top : side).push(t);
  }
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], span = SIDE_SPAN;
  for (const t of top) for (let k = 0; k < 3; k++) {
    const i = t * 3 + k, x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    pos.push(x, y, z); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(x / span + 0.5, 0.5 - z / span);
  }
  for (const t of side) {
    const n = face[t], flank = Math.abs(n.x) >= Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const i = t * 3 + k, x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      pos.push(x, y, z); nor.push(N.getX(i), N.getY(i), N.getZ(i));
      const v = Math.min(0.249, Math.max(-0.249, y / SIDE_TALL * 0.5));
      if (flank) uv.push(n.x < 0 ? 0.25 + z / span * 0.5 : 0.75 - z / span * 0.5, 0.75 + v);
      else uv.push(n.z < 0 ? 0.25 - x / span * 0.5 : 0.75 + x / span * 0.5, 0.25 + v);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.addGroup(0, top.length * 3, 0); out.addGroup(top.length * 3, side.length * 3, 1);
  return out;
}
