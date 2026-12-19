import * as THREE from 'three';
import type { ShipKind } from '../data/racers';
import { K, at, mirror, wing, wingMid, fin, finPoint, tube, drum, slab, rod, pipe, bell, petals, stand, mergeAll, skin, loft, type Poly } from './shipParts';

/**
 * The machinery on each racing hull, built once per hull kind (render/shipMesh.ts dresses every ship with it):
 * engine bells blued by their heat, armour and patch plates, pipes, the canopy's frame, control surfaces on hinges,
 * damage that shows as the hull is hurt (and goes when it is mended), and the manoeuvring thrusters' ports.
 *
 * `far` is everything that shapes the ship at a distance (bells, plates, rams, surfaces); `near` the fine work
 * (rivets, bolts, welds, clamps, fins, frames) that only draws close to the camera. Each is merged per material.
 * Plain geometry, no canvas: the tests build every hull.
 */
export type DMat = 'paint' | 'metal' | 'dark' | 'heat' | 'chrome' | 'accent' | 'accent2' | 'resin' | 'tape' | 'lit' | 'ember' | 'glass';
/** a control surface on its hinge: it turns about `axis` through `pivot` by gain·(roll, pitch, yaw) radians, up to `max` */
export interface SurfaceDef { geo: THREE.BufferGeometry; mat: DMat; pivot: THREE.Vector3; axis: THREE.Vector3; gain: [number, number, number]; max: number }
/** something that turns on its own (the Echo Drone's scanning ring), `rate` radians a second */
export interface SpinnerDef { geo: THREE.BufferGeometry; mat: DMat; pivot: THREE.Vector3; axis: THREE.Vector3; rate: number }
/** damage that shows once the hull has lost `at` of its strength */
export interface DamageDef { at: number; parts: [DMat, THREE.BufferGeometry][] }
/** a manoeuvring thruster: where, which way it fires, and what it is for */
export interface Port { p: THREE.Vector3; d: THREE.Vector3; axis: 'yaw' | 'pitch' }
/** an engine: art x, art y (toward the tail), nozzle size, and the nozzle's height (art units) */
export type Engine = [number, number, number, number];

export interface Detail {
  far: [DMat, THREE.BufferGeometry][]; near: [DMat, THREE.BufferGeometry][];
  surfaces: SurfaceDef[]; spinners: SpinnerDef[]; damage: DamageDef[];
  /** where it smokes and burns when hurt (render/exhaust.ts), on the hull */
  hurt: THREE.Vector3[];
  rcs: Port[];
  /** each engine's glowing throat, deep in its bell: centre and radius */
  throats: { p: THREE.Vector3; r: number }[];
  /** the control surfaces at rest, merged per material (drawn in their place when the ship is far off) */
  rest: [DMat, THREE.BufferGeometry][];
}

/** collects geometry per material and merges it (painted parts get the art's uv split; see skin()) */
class Bin {
  private parts = new Map<DMat, THREE.BufferGeometry[]>();
  add(m: DMat, g: THREE.BufferGeometry | null | undefined) { if (!g) return; let l = this.parts.get(m); if (!l) this.parts.set(m, l = []); l.push(g); }
  merged(): [DMat, THREE.BufferGeometry][] {
    const out: [DMat, THREE.BufferGeometry][] = [];
    for (const [m, list] of this.parts) {
      let g = mergeAll(list); if (!g) continue;
      if (m === 'paint') g = skin(g);
      g.computeBoundingSphere(); out.push([m, g]);
    }
    return out;
  }
}

interface Hit { p: THREE.Vector3; n: THREE.Vector3 }
const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
/** finds the hull's surface by casting rays at it (so plates, pipes and bolts sit on it, whatever its curve) */
class Probe {
  private meshes: THREE.Mesh[]; private rc = new THREE.Raycaster();
  constructor(geos: THREE.BufferGeometry[]) {
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.meshes = geos.map(g => { const m = new THREE.Mesh(g, mat); m.updateMatrixWorld(); return m; });
  }
  hit(from: THREE.Vector3, dir: THREE.Vector3): Hit | null {
    this.rc.set(from, dir.clone().normalize()); this.rc.far = 60;
    const h = this.rc.intersectObjects(this.meshes, false)[0];
    if (!h || !h.face) return null;
    const n = h.face.normal.clone(); if (n.dot(dir) > 0) n.negate();
    return { p: h.point.clone(), n: n.normalize() };
  }
  /** the surface seen from above at art (x, y) */
  top(x: number, y: number): Hit { return this.hit(at(x, 300, y), DOWN) ?? { p: at(x, 0, y), n: UP.clone() }; }
  under(x: number, y: number): Hit { return this.hit(at(x, -300, y), UP) ?? { p: at(x, 0, y), n: DOWN.clone() }; }
  /** from the side (s = -1 port, +1 starboard) at art height h */
  flank(s: number, h: number, y: number): Hit { return this.hit(at(s * 400, h, y), new THREE.Vector3(-s, 0, 0)) ?? { p: at(0, h, y), n: new THREE.Vector3(s, 0, 0) }; }
  /** the height of the surface (art units) */
  topH(x: number, y: number) { return this.top(x, y).p.y / K; }
}

/** lift a point off the surface by d art units */
const off = (h: Hit, d: number) => h.p.clone().addScaledVector(h.n, d * K);
/** a plate lying on the surface: w across, d along (art units), t thick; turned `spin` about the surface normal */
function plateOn(h: Hit, w: number, d: number, t: number, spin = 0, sink = 0.3): THREE.BufferGeometry {
  return stand(slab(0, 0, 0, w, t, d), off(h, t / 2 - sink), h.n, spin);
}
/** small bolt heads at points on the surface */
function bolts(hits: Hit[], r = 0.9, tall = 0.9): THREE.BufferGeometry | null {
  return mergeAll(hits.map(h => stand(new THREE.CylinderGeometry(r * K, r * K, tall * K, 6).translate(0, tall * K * 0.3, 0), h.p, h.n)));
}
/** a weld bead round a plate (as plateOn): a tube just outside its edge */
function weldRound(h: Hit, w: number, d: number, t: number, spin = 0): THREE.BufferGeometry {
  const hw = w / 2 + 0.4, hd = d / 2 + 0.4, y = 0.2;
  const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => new THREE.Vector3(x * K, y * K, z * K));
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.05), 24, 0.55 * K, 4, true);
  void t; return stand(g, h.p, h.n, spin);
}
/** a row of bolts from a to b (art [x, y]) on the surface seen from above, every `step` */
function boltRowTop(pr: Probe, a: [number, number], b: [number, number], step: number, r = 0.9): THREE.BufferGeometry | null {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)), hits: Hit[] = [];
  for (let i = 0; i <= n; i++) hits.push(pr.top(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n));
  return bolts(hits, r);
}
function boltRowFlank(pr: Probe, s: number, h0: number, h1: number, y0: number, y1: number, step: number, r = 0.9): THREE.BufferGeometry | null {
  const n = Math.max(1, Math.round(Math.hypot(y1 - y0, h1 - h0) / step)), hits: Hit[] = [];
  for (let i = 0; i <= n; i++) hits.push(pr.flank(s, h0 + (h1 - h0) * i / n, y0 + (y1 - y0) * i / n));
  return bolts(hits, r);
}
/** a pipe that follows the hull seen from above: art (x, y) points, `lift` above the surface */
function hullPipe(pr: Probe, pts: [number, number][], lift: number, r: number, dip = true): THREE.BufferGeometry {
  const p3 = pts.map(([x, y]) => [x, pr.topH(x, y) + lift, y] as [number, number, number]);
  if (dip) { const f = p3[0], l = p3[p3.length - 1]; p3.unshift([f[0], f[1] - lift - 1.5, f[2] - 1]); p3.push([l[0], l[1] - lift - 1.5, l[2] + 1]); }
  return pipe(p3, r, 6, 10 * pts.length);
}
/** points along a cubic bezier (art units) */
function bez(a: [number, number], b: [number, number], c: [number, number], d: [number, number], n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]); }
  return out;
}

/** a ragged outline: a disc's edge with its radius roughened (deterministic) */
function ragged(r: number, n: number, seed: number, rough = 0.3): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = 1 + rough * (Math.sin(seed * 12.9898 + i * 78.233) * 0.5); pts.push(new THREE.Vector2(Math.cos(a) * r * k, Math.sin(a) * r * k)); }
  return pts;
}
/** damage: a hole torn in the hull, glowing at its edges, its skin peeled back (r art units) */
function breach(h: Hit, r: number, seed: number): [DMat, THREE.BufferGeometry][] {
  const hole = new THREE.ShapeGeometry(new THREE.Shape(ragged(r * K, 12, seed))).rotateX(-Math.PI / 2).translate(0, 0.35 * K, 0);
  const rim = new THREE.Shape(ragged(r * 1.25 * K, 12, seed + 1, 0.4)); rim.holes.push(new THREE.Path(ragged(r * 0.92 * K, 12, seed).reverse()));
  const ember = new THREE.ShapeGeometry(rim).rotateX(-Math.PI / 2).translate(0, 0.45 * K, 0);
  const peel: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + seed;
    peel.push(new THREE.BoxGeometry(r * 0.7 * K, 0.5 * K, r * 0.55 * K).translate(0, 0, r * 0.3 * K).rotateX(-0.75).translate(0, 0.3 * K, r * 1.05 * K).rotateY(a));
  }
  const wires = mergeAll([0, 1, 2].map(i => rod(new THREE.Vector3(Math.cos(i * 2.1) * r * 0.3 * K, 0, Math.sin(i * 2.1) * r * 0.3 * K), new THREE.Vector3(Math.cos(i * 2.1 + 0.5) * r * 0.9 * K, r * 0.5 * K, Math.sin(i * 2.1 + 0.5) * r * 0.9 * K), 0.25 * K, 4)))!;
  return [['dark', stand(hole, h.p, h.n)], ['ember', stand(ember, h.p, h.n)], ['metal', stand(mergeAll(peel)!, h.p, h.n)], ['ember', stand(wires, h.p, h.n)]];
}
/** damage: a hull panel sprung loose on one edge, the cavity behind it, cut wires (w across, d along) */
function sprung(h: Hit, w: number, d: number, spin: number): [DMat, THREE.BufferGeometry][] {
  const cavity = slab(0, 0.2, 0, w * 0.92, 0.6, d * 0.92);
  const panel = slab(w / 2, 0, 0, w, 0.9, d).rotateZ(0.65).translate(-w / 2 * K, 0.9 * K, 0).translate(-w / 2 * K + w / 2 * K, 0, 0);
  const wires = mergeAll([-0.3, 0, 0.3].map(f => rod(new THREE.Vector3(f * w * K, 0.4 * K, f * d * 0.5 * K), new THREE.Vector3((f * w + 2) * K, 3.5 * K, (f * d * 0.5 + 1) * K), 0.22 * K, 4)))!;
  return [['dark', stand(cavity, h.p, h.n, spin)], ['metal', stand(panel, h.p, h.n, spin)], ['ember', stand(wires, h.p, h.n, spin)]];
}

/** an engine's bell and throat; `rT`, `rM`, `len` per unit of the engine's size; returns where its mouth is (world z) */
function engineBell(far: Bin, throats: Detail['throats'], e: Engine, rT: number, rM: number, len: number, wall = 0.05): number {
  const [ex, ey, sz, eh] = e, zm = ey * K + 0.62, L = len * sz, x = ex * K, y = eh * K;
  far.add('heat', bell(rT * sz, rM * sz, L, wall * sz + 0.015, 22).translate(x, y, zm - L));
  throats.push({ p: new THREE.Vector3(x, y, zm - L + 0.05), r: rT * sz * 0.98 });
  return zm;
}

// ------------------------------------------------------------------------------------------------ the hulls
interface Ctx { far: Bin; near: Bin; pr: Probe; engines: Engine[]; d: Detail }

/**
 * Scrap Comet: a fighter wing torn off a Coalition wreck (with a sawn-off gun still in it), a mining tug's copper
 * coolant pod, a hull from six wrecks with its patches standing proud (welded or riveted), copper pipes over the top,
 * a radiator, a big gimballed main bell with its actuators showing and an offset auxiliary, duct tape on the stub
 * wing, the canopy's crack sealed with resin, an aileron on each wing and a rudder on the stub fin.
 */
function scrap({ far, near, pr, engines, d }: Ctx) {
  const [main, aux] = engines;
  // the main engine: a big bell on a finned mount, its gimbal actuators showing, a heat-blued band
  const zm = engineBell(far, d.throats, main, 0.68, 1.02, 1.35);
  for (let i = 0; i < 16; i++) near.add('dark', new THREE.BoxGeometry(0.035, 0.2, 0.44).translate(0, 0.93, 4.46).rotateZ((i / 16) * Math.PI * 2));
  far.add('heat', new THREE.TorusGeometry(0.86, 0.05, 6, 24).translate(0, 0, 4.7));
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    near.add('dark', rod(new THREE.Vector3(c * 0.84, s * 0.84, 4.52), new THREE.Vector3(c * 0.9, s * 0.9, 4.86), 0.06));
    near.add('chrome', rod(new THREE.Vector3(c * 0.9, s * 0.9, 4.86), new THREE.Vector3(c * 0.93, s * 0.93, zm - 0.55), 0.03));
  }
  // the auxiliary: a small bell on the copper pod, a copper collar
  engineBell(far, d.throats, aux, 0.62, 1, 1.6);
  far.add('accent', new THREE.TorusGeometry(0.52, 0.06, 6, 20).translate(aux[0] * K, aux[3] * K, 3.36));
  // copper pipes over the top (where the painting has them), clamped down; an oil line from the pod
  for (const p of [bez([-18, -30], [-34, 0], [-30, 40], [-18, 80], 7), bez([18, -20], [32, 10], [30, 50], [20, 84], 7)]) {
    far.add('accent', hullPipe(pr, p, 1.6, 1.5));
    for (const [x, y] of p.slice(1, -1)) near.add('dark', stand(new THREE.TorusGeometry(1.9 * K, 0.5 * K, 4, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), off(pr.top(x, y), 1.6), pr.top(x, y).n));
  }
  far.add('accent', pipe([[84, 9, 30], [62, 7, 34], [40, 6, 34], [27, 10, 30]], 1.2));
  // a radiator on the spine behind the scoop: its frame, and fins close up
  const rh = pr.topH(0, 44);
  far.add('dark', slab(0, rh + 1, 44, 15, 3, 16));
  for (let i = 0; i < 7; i++) near.add('metal', slab(0, rh + 3, 37.5 + i * 2.2, 14, 2.4, 0.6, 0.15));
  // patches standing proud: on top (wearing the painted patches) and on each flank
  const patches: [Hit, number, number, number, boolean][] = [
    [pr.top(-10, 11), 24, 30, -0.15, true], [pr.top(13, -37.5), 14, 23, 0.2, false], // (art turns clockwise: negate)
    [pr.flank(-1, 7, 5), 12, 22, 0, true], [pr.flank(-1, 8, 55), 12, 14, 0, false],
    [pr.flank(1, 8, -17), 12, 18, 0, true], [pr.flank(1, 7, -52), 10, 16, 0, false],
  ];
  for (const [h, w, dd, spin, weld] of patches) {
    far.add('paint', plateOn(h, w, dd, 1.3, spin));
    if (weld) near.add('metal', weldRound(h, w, dd, 1.3, spin));
    else near.add('metal', bolts([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([u, v]) => {
      const q = new THREE.Vector3(u * (w / 2 - 1.5) * K, 1.1 * K, v * (dd / 2 - 1.5) * K).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, h.n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin)));
      return { p: h.p.clone().add(q), n: h.n };
    }), 0.8));
  }
  // rivet rows along the spine's seams
  for (const y of [-40, -5, 30, 66]) near.add('metal', boltRowTop(pr, [-22, y], [22, y], 5, 0.42));
  // the Coalition wing's sawn-off cannon, still in its leading edge
  const gh = wingMid(-80, -2, -24, 0.07);
  far.add('dark', tube(-80, gh, -2, 14, 2.2, 2.4, 10)); near.add('metal', tube(-80, gh, -3, -1, 2.8, 2.8, 10));
  // duct tape round the stub wing
  const tt = pr.top(52, 30).p.y / K, tb = pr.under(52, 30).p.y / K;
  far.add('tape', new THREE.BoxGeometry(28 * K, (tt - tb + 0.8) * K, 8 * K).rotateY(0.5).translate(52 * K, ((tt + tb) / 2) * K, 30 * K));
  // the canopy: a frame over it, and the crack sealed with amber resin
  const dome = (x: number, y: number, k = 1.03) => 14 + 11 * Math.sqrt(Math.max(0, 1 - (x / 11) ** 2 - ((y + 64) / 24) ** 2)) * k;
  near.add('metal', pipe(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [0, 14 + 11 * Math.sin(a) * 1.03, -64 - 24 * Math.cos(a) * 1.03] as [number, number, number]; }), 0.36, 5, 24));
  for (const y of [-74, -54]) { const f = Math.sqrt(1 - ((y + 64) / 24) ** 2); near.add('metal', pipe(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [11 * f * Math.cos(a) * 1.03, 14 + 11 * f * Math.sin(a) * 1.03, y] as [number, number, number]; }), 0.32, 5, 16)); }
  near.add('resin', pipe([[-6, -78], [-1, -70], [-4, -63], [2, -55]].map(([x, y]) => [x, dome(x, y, 1.01) + 0.2, y] as [number, number, number]), 0.6, 5, 16));
  // a whip antenna on the spine
  const ah = pr.topH(6, 72); near.add('dark', rod(at(6, ah, 72), at(8, ah + 16, 78), 0.012)); near.add('dark', new THREE.SphereGeometry(0.9 * K, 6, 4).translate(8 * K, (ah + 16) * K, 78 * K));
  // control surfaces: an aileron on each wing, a rudder on the stub fin (they wear the paint)
  const LW: Poly = [[-118, 61.7], [-62, 53.4], [-62, 63.4], [-118, 71.7]], RW: Poly = [[40, 46.4], [70, 47.2], [70, 57.1], [40, 56.4]];
  d.surfaces.push(
    { geo: wing(LW, 8 * 1.12, -2, -24, 0.45, 0.07, 128), mat: 'paint', pivot: at(-118, wingMid(-118, -2, -24, 0.07), 61.7), axis: at(-62, wingMid(-62, -2, -24, 0.07), 53.4), gain: [-1, -0.5, 0], max: 0.38 },
    { geo: wing(RW, 8 * 1.12, -2, 24, 0.55, 0.07, 78), mat: 'paint', pivot: at(40, wingMid(40, -2, 24, 0.07), 46.4), axis: at(70, wingMid(70, -2, 24, 0.07), 47.2), gain: [1, -0.5, 0], max: 0.38 },
    { geo: fin([[88.5, 1.5], [96.5, 1.5], [103.4, 20.5], [95.5, 20.5]], 3 * 1.15, 0, 12, 0), mat: 'paint', pivot: finPoint(88.5, 1.5, 0, 12, 0), axis: finPoint(95.5, 20.5, 0, 12, 0), gain: [0, 0, 1], max: 0.42 },
  );
  // hurt: smoke and fire from the Coalition wing, sparks off the stub wing's root
  d.hurt.push(off(pr.top(-68, 31), 0.5), off(pr.top(30, 17), 0.5));
  d.damage.push({ at: 0.35, parts: sprung(pr.top(30, 17), 14, 16, 0.3) }, { at: 0.6, parts: breach(pr.top(-68, 31), 7, 1.3) });
  d.rcs.push(port(pr.flank(-1, 2, -92), 'yaw'), port(pr.flank(1, 2, -92), 'yaw'), port(pr.top(-146, 64), 'pitch'), port(pr.top(96, 50), 'pitch'));
}

/**
 * Pink Phantom: white leading edges, a pitot probe on the needle, a dorsal fairing behind a framed canopy, charcoal
 * intakes on its flanks, twin bells with afterburner petals and lit rings, elevons on the wings, rudders on the canted
 * fins, all-moving canards.
 */
function phantom({ far, near, pr, engines, d }: Ctx) {
  for (const e of engines) {
    const zm = engineBell(far, d.throats, e, 0.62, 0.74, 1.45);
    far.add('heat', petals(0.74 * e[2] * 1.02, 0.3, 12, 0.14).translate(e[0] * K, e[3] * K, zm - 0.08));
    far.add('lit', new THREE.TorusGeometry(0.46, 0.022, 4, 24).translate(e[0] * K, e[3] * K, 5.27)); // lit on boost
    near.add('dark', new THREE.TorusGeometry(0.46, 0.04, 5, 24).translate(e[0] * K, e[3] * K, 5.17));
  }
  // white leading edges, on the wings and the canards
  for (const s of [1, -1]) {
    far.add('accent', pipe([[s * 13, wingMid(13, -3, 12, -0.03), -3], [s * 112, wingMid(112, -3, 12, -0.03), 88]], 1.3, 5, 4));
    // an intake on each flank, charcoal, with its dark mouth
    const h = pr.flank(s, 3, -10);
    far.add('accent2', plateOn(h, 9, 22, 4.5, 0, 0.6)); far.add('dark', stand(slab(0, 0, -11.3, 7, 3.6, 0.6), off(h, 2.4), h.n));
  }
  // the needle's pitot probe
  far.add('chrome', rod(at(0, 0, -150), at(0, 0, -163), 0.6 * K, 6)); near.add('dark', tube(0, 0, -156, -154, 1.1, 1.1, 8));
  // a dorsal fairing behind the canopy, and the canopy's frame
  far.add('paint', loft([{ y: -26, w: 3.2, top: 5.5, bot: 2, dy: 10.5 }, { y: 0, w: 3.8, top: 4.8, bot: 2, dy: 11 }, { y: 40, w: 3, top: 3.2, bot: 2, dy: 10.5 }, { y: 74, w: 0.8, top: 0.8, bot: 0.8, dy: 9.5 }], 3, 16));
  near.add('dark', pipe(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [0, 9 + 9 * Math.sin(a) * 1.03, -52 - 28 * Math.cos(a) * 1.03] as [number, number, number]; }), 0.3, 5, 24));
  { const y = -64, f = Math.sqrt(1 - ((y + 52) / 28) ** 2); near.add('dark', pipe(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [7 * f * Math.cos(a) * 1.04, 9 + 9 * f * Math.sin(a) * 1.04, y] as [number, number, number]; }), 0.28, 5, 16)); }
  // flush fasteners along the clean panel lines
  for (const y of [-90, -20, 20, 60]) near.add('metal', boltRowTop(pr, [-11, y], [11, y], 3.5, 0.3));
  // control surfaces: elevons (roll and pitch), rudders on the canted fins, all-moving canards
  for (const s of [1, -1]) {
    const ev: Poly = [[46, 70.5], [104, 89.4], [104, 99.4], [46, 80.5]], a = at(s * 46, wingMid(46, -3, 12, -0.03), 70.5), b = at(s * 104, wingMid(104, -3, 12, -0.03), 89.4);
    d.surfaces.push({ geo: wing(s > 0 ? ev : mirror(ev), 4.5 * 1.15, -3, s * 12, 0.3, -0.03, 106), mat: 'paint', pivot: a, axis: b, gain: [1, s > 0 ? -0.6 : 0.6, 0], max: 0.4 }); // (the axis flips with the side)
    const rp: Poly = [[100, 2], [108.6, 2], [117, 29], [107.5, 29]];
    d.surfaces.push({ geo: fin(rp, 2.5 * 1.15, s * 10, 6, s * 0.38), mat: 'paint', pivot: finPoint(100, 2, s * 10, 6, s * 0.38), axis: finPoint(107.5, 29, s * 10, 6, s * 0.38), gain: [0, 0, 1], max: 0.4 });
    const c: Poly = [[8, -56], [34, -34], [34, -28], [9, -38]];
    d.surfaces.push({ geo: wing(s > 0 ? c : mirror(c), 3, 2, s * 8, 0.4, 0.05), mat: 'paint', pivot: at(s * 9, 2.4, -40), axis: at(s * 30, 2.4 + 21 * 0.05, -40), gain: [0, s * 0.8, 0], max: 0.3 });
  }
  d.hurt.push(off(pr.top(-53, 47), 0.5), off(pr.top(35, 31), 0.5));
  d.damage.push({ at: 0.35, parts: sprung(pr.top(35, 31), 12, 14, 0.75) }, { at: 0.6, parts: breach(pr.top(-53, 47), 6, 2.1) });
  d.rcs.push(port(pr.flank(-1, 1, -112), 'yaw'), port(pr.flank(1, 1, -112), 'yaw'), port(pr.top(-110, 94), 'pitch'), port(pr.top(110, 94), 'pitch'));
}

/**
 * Iron Hauler: not a fighter but a tug. The plow gets a hardened blade with teeth, ribs down its face, gussets and two
 * hydraulic rams behind it; layered armour on the pods (in the hull's own paint), replacement plates welded on in
 * other steel, angle iron along every edge, pipes down the pods, louvred vents, a cable winch on the deck, an armoured
 * cab with a slit window, and four thrusters in armoured collars.
 */
function hauler({ far, near, pr, engines, d }: Ctx) {
  for (const e of engines) {
    const zm = engineBell(far, d.throats, e, 0.56, 0.84, 1.45, 0.07);
    // the armoured collar: a square frame round the bell
    for (const s of [1, -1]) { far.add('metal', slab(e[0] + s * 13, e[3], 122.5, 6, 26, 12, 1.5)); far.add('metal', slab(e[0], e[3] + s * 11.5, 122.5, 20, 3, 12, 1)); }
    far.add('lit', new THREE.TorusGeometry(0.55, 0.03, 4, 20).translate(e[0] * K, e[3] * K, 5.77)); // lit on boost
    near.add('dark', bolts([[-12, -9], [12, -9], [-12, 9], [12, 9]].map(([x, h]) => ({ p: at(e[0] + x, e[3] + h, 128.2), n: new THREE.Vector3(0, 0, 1) })), 1.1, 1.2));
    void zm;
  }
  // the plow: a hardened blade with teeth, ribs down its face, gussets behind it, two hydraulic rams
  far.add('chrome', slab(0, -17, -137.5, 130, 5, 5, 1.2));
  for (let i = 0; i < 9; i++) { const x = -56 + i * 14; far.add('chrome', new THREE.ConeGeometry(2.4 * K, 5 * K, 4).rotateX(-Math.PI / 2).translate(x * K, -17 * K, -141.5 * K)); }
  for (const x of [-48, -24, 0, 24, 48]) far.add('metal', slab(x, -4, -137.2, 4.5, 24, 3, 1));
  far.add('metal', slab(0, 9.5, -136.4, 128, 3.5, 3.5, 1));
  for (const x of [-62, -22, 22, 62]) far.add('metal', fin([[-95, 1], [-95, 14], [-126, -7]], 3.5, x, pr.topH(x, -100) - 2, 0));
  for (const s of [1, -1]) {
    const x = s * 36, mount = at(x, 28, -80), mid = at(x, 22.5, -99), end = at(x, 17, -116);
    far.add('dark', rod(mount, mid, 3.4 * K, 10)); far.add('chrome', rod(mid, end, 1.9 * K, 10));
    far.add('metal', slab(x, 28, -80, 9, 7, 5, 1.5)); far.add('metal', slab(x, pr.topH(x, -117) + 2, -117, 9, 5, 6, 1.5));
  }
  // layered armour on the pods (painted like the hull), angle iron along the edges, bolts down them
  for (const s of [1, -1]) {
    for (const [y, h] of [[-24, -6], [16, -6], [56, -6], [-4, 9], [36, 9], [74, 9]] as const) far.add('paint', plateOn(pr.flank(s, h, y), 13, 38, 2.2, 0, 0.4));
    far.add('metal', slab(s * 70, 23, 9, 5, 5, 210, 1.2)); far.add('metal', slab(s * 104, 15, 24, 4.5, 4.5, 140, 1.1));
    far.add('metal', slab(s * 70, 0, 113, 5, 46, 5, 1.2));
    near.add('dark', boltRowFlank(pr, s, 13.5, 13.5, -40, 90, 8, 1));
    near.add('dark', boltRowTop(pr, [s * 72.5, -90], [s * 72.5, 110], 9, 1));
    // pipes down the pod, clamped
    far.add('dark', pipe([[s * 100, 18, -34], [s * 106.5, 12, -28], [s * 106.5, 12, 80], [s * 100, 18, 86]], 1.5, 6, 24));
    far.add('metal', pipe([[s * 100, 18, -30], [s * 106.8, 8.5, -24], [s * 106.8, 8.5, 76], [s * 100, 18, 82]], 1.1, 6, 24));
    for (let y = -10; y < 80; y += 22) near.add('dark', slab(s * 106.6, 10.2, y, 2.4, 6.5, 2.5, 0.5));
    // a louvred vent on the pod top; lamps on the pod front
    far.add('dark', slab(s * 86, 15.4, -12, 24, 1.6, 30, 0.6));
    for (let i = 0; i < 7; i++) near.add('metal', slab(s * 86, 16.6, -24 + i * 4, 22, 0.6, 2.6, 0.2).rotateX(0));
    far.add('dark', slab(s * 86, 6, -47.5, 14, 7, 2.5, 1)); far.add('lit', slab(s * 86, 6, -48.9, 11, 4.4, 0.4, 0.1));
  }
  // replacement plates in other steel, welded on: the deck and the port pod's front
  const r1 = pr.top(-40, 30), r2 = pr.flank(-1, 2, -30);
  far.add('accent2', plateOn(r1, 26, 22, 1.6, 0.08)); near.add('metal', weldRound(r1, 26, 22, 1.6, 0.08));
  far.add('accent2', plateOn(r2, 14, 16, 2.6, 0, 0.2)); near.add('metal', weldRound(r2, 14, 16, 2.6));
  // a cable winch on the rear deck, in its brackets
  far.add('metal', tube(0, 0, -20, 20, 5, 5, 14).rotateY(Math.PI / 2).translate(0, 37 * K, 52 * K));
  for (let i = 0; i < 6; i++) near.add('dark', new THREE.TorusGeometry(5.2 * K, 0.9 * K, 4, 14).rotateY(Math.PI / 2).translate((-12 + i * 4.8) * K, 37 * K, 52 * K));
  for (const s of [1, -1]) far.add('dark', slab(s * 22, 35, 52, 3, 10, 12, 1));
  // the armoured cab: a slit window in front, a skylight, bars across the slit
  far.add('paint', slab(0, 37, -64, 64, 10, 26, 2.5));
  far.add('glass', slab(0, 38.5, -77.3, 52, 3.4, 0.8, 0.2)); far.add('glass', slab(0, 42.1, -62, 40, 0.5, 6, 0.1));
  for (const x of [-16, 0, 16]) far.add('dark', slab(x, 38.5, -77.6, 2.2, 4.6, 1, 0.3));
  // hurt and its damage; thrusters at the corners
  d.hurt.push(off(pr.top(-47, -21), 0.5), off(pr.top(31, -14), 0.5));
  d.damage.push({ at: 0.35, parts: sprung(pr.top(31, -14), 18, 20, 0) }, { at: 0.55, parts: [['paint', stand(slab(0, 0, 0, 13, 2.2, 38).rotateX(0.35).translate(0, 3 * K, 0), off(pr.flank(-1, 9, 36), 1), pr.flank(-1, 9, 36).n)]] }, { at: 0.6, parts: breach(pr.top(-47, -21), 9, 3.7) });
  d.rcs.push(port(pr.flank(-1, 2, -40), 'yaw'), port(pr.flank(1, 2, -40), 'yaw'), port(pr.top(-86, 88), 'pitch'), port(pr.top(86, 88), 'pitch'));
}

/** the Echo Drone's pyramid, as built in pieces() (shipMesh.ts): its outline, apex and edge height */
export const DRONE_OUTLINE: Poly = [[0, -116], [-152, 72], [-112, 86], [0, 52], [112, 86], [152, 72]];
export const DRONE_APEX: [number, number, number] = [0, 50, -4];
/** the height of the Echo Drone's front ridge at art y */
export const droneRidge = (y: number) => -3 + (DRONE_APEX[1] + 3) * (y + 116) / 112;

/**
 * Echo Drone: no cockpit. Cyan channels inlaid in every face (stepped traces ending in pads), a sensor boss on the
 * ridge with its rings and a scanning ring that turns, a smooth propulsion fairing under the tail with three jets
 * behind vectoring vanes, knife blades at the wing tips.
 */
function drone({ far, near, pr, engines, d }: Ctx) {
  // the propulsion fairing: low and smooth, under the tail; a lit slot across its back; vanes in front of the jets
  far.add('accent', loft([{ y: 8, w: 6, top: 1, bot: 1, dy: -9 }, { y: 24, w: 24, top: 2.5, bot: 2.5, dy: -9.5 }, { y: 50, w: 30, top: 3, bot: 3.2, dy: -9.5 }, { y: 60, w: 28, top: 3, bot: 3, dy: -9.5 }], 4, 24));
  far.add('lit', slab(0, -9.5, 60.2, 50, 2.6, 0.6, 0.1));
  for (const e of engines) {
    d.throats.push({ p: at(e[0], e[3], 60.45), r: e[2] * 0.24 });
    d.surfaces.push({ geo: slab(e[0], e[3], 62, 1.2, 5.4, 4.5, 0.3), mat: 'dark', pivot: at(e[0], e[3], 60.8), axis: at(e[0], e[3] + 6, 60.8), gain: [0, 0, 1], max: 0.5 });
  }
  // the channels: on every face, stepped traces from the edge toward the apex, ending in pads (lit, in a dark groove)
  const [ax, ah, ay] = DRONE_APEX, A = at(ax, ah, ay), n = DRONE_OUTLINE.length;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    const P0 = at(DRONE_OUTLINE[i][0], -3, DRONE_OUTLINE[i][1]), P1 = at(DRONE_OUTLINE[(i + 1) % n][0], -3, DRONE_OUTLINE[(i + 1) % n][1]);
    const nrm = new THREE.Vector3().subVectors(P1, A).cross(new THREE.Vector3().subVectors(P0, A)).normalize(); if (nrm.y < 0) nrm.negate();
    const F = (u: number, v: number) => P0.clone().lerp(P1, u).lerp(A, v);
    const len = P0.distanceTo(P1), traces = Math.max(2, Math.round(len / 4));
    for (let k = 0; k < traces; k++) {
      let u = (k + 0.5) / traces + (rnd() - 0.5) * 0.08, v = 0.05;
      const pts = [F(u, v)];
      for (let s = 0; s < 3; s++) {
        v = Math.min(0.72, v + 0.1 + rnd() * 0.18); pts.push(F(u, v));
        if (s < 2) { u = Math.min(0.92, Math.max(0.08, u + (rnd() - 0.5) * 0.18)); pts.push(F(u, v)); }
      }
      for (let j = 0; j < pts.length - 1; j++) {
        far.add('dark', ribbon(pts[j], pts[j + 1], nrm, 0.085, 0.006));
        far.add('lit', ribbon(pts[j], pts[j + 1], nrm, 0.04, 0.012));
      }
      far.add('lit', stand(new THREE.BoxGeometry(0.1, 0.02, 0.1), pts[pts.length - 1].clone().addScaledVector(nrm, 0.012), nrm));
    }
  }
  // the sensor boss on the ridge: rings round the eye, a scanning ring that turns
  const eh = droneRidge(-40) + 1;
  far.add('dark', drum(0, eh - 7, -40, 11.5, 14, 24));
  far.add('accent', new THREE.TorusGeometry(10.5 * K, 1.3 * K, 8, 32).rotateX(Math.PI / 2).translate(0, eh * K, -40 * K));
  near.add('metal', new THREE.TorusGeometry(13 * K, 0.7 * K, 6, 32).rotateX(Math.PI / 2).translate(0, (eh - 0.6) * K, -40 * K));
  for (let i = 0; i < 8; i++) near.add('dark', slab(0, 0, 9.4, 2, 0.8, 3, 0.3).rotateY((i / 8) * Math.PI * 2).translate(0, (eh + 0.3) * K, -40 * K));
  const arc = new THREE.TorusGeometry(12 * K, 0.45 * K, 5, 28, Math.PI * 1.5).rotateX(Math.PI / 2);
  d.spinners.push({ geo: arc, mat: 'lit', pivot: at(0, eh + 1.2, -40), axis: new THREE.Vector3(0, 1, 0), rate: 1.6 });
  // knife blades at the wing tips, lit along their edge
  for (const s of [1, -1]) {
    far.add('accent', fin([[58, 0], [76, 0], [74, 12]], 1.6, s * 140, -3, 0));
    far.add('lit', rod(at(s * 140, -3, 58), at(s * 140, 9, 74), 0.4 * K, 4));
  }
  d.hurt.push(off(pr.top(-68, 32), 0.5), off(pr.top(46, 17), 0.5));
  d.damage.push({ at: 0.35, parts: sprung(pr.top(46, 17), 12, 14, 0.6) }, { at: 0.6, parts: breach(pr.top(-68, 32), 7, 5.9) });
  d.rcs.push(port(pr.top(-140, 66), 'pitch'), port(pr.top(140, 66), 'pitch'), port(pr.flank(-1, -6, -60), 'yaw'), port(pr.flank(1, -6, -60), 'yaw'));
}

/** a flat strip lying on a face (normal n) from a to b, `w` wide, lifted `lift` (world units) */
function ribbon(a: THREE.Vector3, b: THREE.Vector3, n: THREE.Vector3, w: number, lift: number): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a), side = new THREE.Vector3().crossVectors(dir, n).normalize().multiplyScalar(w / 2);
  const ext = dir.clone().normalize().multiplyScalar(w / 2);
  const a0 = a.clone().sub(ext).addScaledVector(n, lift), b0 = b.clone().add(ext).addScaledVector(n, lift);
  const p = [a0.clone().sub(side), a0.clone().add(side), b0.clone().add(side), b0.clone().sub(side)];
  const g = new THREE.BufferGeometry().setFromPoints([p[0], p[1], p[2], p[0], p[2], p[3]]);
  g.computeVertexNormals();
  const nn = g.attributes.normal; if (new THREE.Vector3(nn.getX(0), nn.getY(0), nn.getZ(0)).dot(n) < 0) { g.setFromPoints([p[0], p[2], p[1], p[0], p[3], p[2]]); g.computeVertexNormals(); }
  return g;
}
/** a manoeuvring thruster's port: on the surface, firing out along it */
function port(h: Hit, axis: 'yaw' | 'pitch'): Port { return { p: off(h, 0.5), d: h.n.clone(), axis }; }

const cache = new Map<ShipKind, Detail>();
/** the machinery for a hull kind, built once (from its hull pieces and engines) and shared by every ship of the kind */
export function shipDetail(kind: ShipKind, hull: THREE.BufferGeometry[], engines: Engine[]): Detail {
  const hit = cache.get(kind); if (hit) return hit;
  const d: Detail = { far: [], near: [], surfaces: [], spinners: [], damage: [], hurt: [], rcs: [], throats: [], rest: [] };
  const far = new Bin(), near = new Bin(), ctx: Ctx = { far, near, pr: new Probe(hull), engines, d };
  ({ scrap, phantom, hauler, drone })[kind](ctx);
  d.far = far.merged(); d.near = near.merged();
  const rest = new Bin(); for (const s of d.surfaces) rest.add(s.mat, s.geo.clone()); d.rest = rest.merged();
  // a surface turns about its own hinge: its geometry is kept relative to the hinge's first point
  for (const s of d.surfaces) { if (s.mat === 'paint') s.geo = skin(s.geo); s.axis = s.axis.clone().sub(s.pivot).normalize(); s.geo.translate(-s.pivot.x, -s.pivot.y, -s.pivot.z); }
  for (const dm of d.damage) dm.parts = dm.parts.map(([m, g]) => [m, m === 'paint' ? skin(mergeAll([g])!) : g]);
  cache.set(kind, d);
  return d;
}
