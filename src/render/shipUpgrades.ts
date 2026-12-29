import * as THREE from 'three';
import type { ShipKind } from '../data/racers';
import type { Marks, PartCategory } from '../data/parts';
import { K, bell, fin, mergeAll, mirror, petals, pipe, slab, tube, wing, wingMid, type Poly } from './shipParts';
import { Bin, Probe, bolts, off, type DMat, type Hit } from './shipDetail';

/**
 * The parts you can see: what each mark fitted to a ship in the Garage adds to its hull (render/shipMesh.ts puts them
 * on). Every mark of every line adds something of its own, and what the marks before it added stays:
 *
 * - Engine: collars, cooling blocks, intakes, longer petals, two auxiliary thrusters, vanes and at last a halo round
 *   the engines (the flame grows with it: `flameScale`).
 * - Thrusters: manoeuvring pods at the bow and the tail, winglets, canards, a keel fin each side, gyro rings.
 * - Armor: plates bolted on, a pair a mark: scrap steel first, better plate from Mk IV, tungsten from Mk VII.
 * - Boost: capacitor cells, a pair every other mark, and between them the coils that charge the pair before.
 * - Nanites: hives with a green light, a pair a mark, each joined by a vein to the nearest one there already.
 *
 * Where they go is set out per hull (FITS), in art units, and found on the hull by casting rays at it, so they sit on
 * whatever is there. Plain geometry, no canvas: the tests build every mark on every ship.
 */

/** a place on the hull: from above (x, y), from below (x, y) or from the side (`s` -1 port, +1 starboard; height h, y) */
type Place = { on: 'top' | 'under'; x: number; y: number } | { on: 'flank'; s: number; h: number; y: number };
/** the same place on both sides; T2: a hull that isn't the same on both */
const T = (x: number, y: number): Place[] => [{ on: 'top', x: -x, y }, { on: 'top', x, y }];
const T2 = (xp: number, yp: number, xs: number, ys: number): Place[] => [{ on: 'top', x: xp, y: yp }, { on: 'top', x: xs, y: ys }];
const F = (h: number, y: number): Place[] => [{ on: 'flank', s: -1, h, y }, { on: 'flank', s: 1, h, y }];
const U = (x: number, y: number): Place[] => [{ on: 'under', x: -x, y }, { on: 'under', x, y }];
const C = (x: number, y: number): Place[] => [{ on: 'top', x, y }];

interface Fit {
  /** the engines' mounts: x, height, y, radius of the collar; y and radius of the bell's mouth */
  nozzles: [number, number, number, number, number, number][];
  /** which way the vanes stand out of a collar (degrees, for the starboard side: mirrored to port), and how far */
  vanes: number[]; vane: number;
  /** the second collar: how far ahead of the first, and how much bigger (a hull that swallows it there) */
  collar?: [number, number];
  scoops: Place[]; scoop: number;
  /** the auxiliary thrusters (starboard; mirrored): x, height, y, size */
  aux: [number, number, number, number];
  /** Mk X: a ring each: x, height, y, radius, how much it is flattened */
  halo: [number, number, number, number, number][];
  fore: Place[]; aft: Place[]; pod: number;
  /** winglets: x, y, height of the hull there, size (each tip on its own: the Scrap Comet's differ) */
  tips: [number, number, number, number][];
  /** the lower winglets hang on the ship's side from this height (a hull with no wing tip to hang them under) */
  hang?: number;
  /** canards (starboard; mirrored): root x and y, height, span, chord, sweep */
  canard: [number, number, number, number, number, number];
  /** keel fins (starboard; mirrored): x, y, height of the belly, size */
  keel: [number, number, number, number];
  /** a pair of plates a mark: where, across, along */
  plates: [Place[], number, number][];
  /** a pair of cells every other mark, and their radius and length */
  cells: Place[][]; cell: [number, number];
  /** a pair of hives a mark */
  nodes: Place[][];
  /** plates with a lit edge (a black hull shows nothing else) */
  litEdge?: boolean;
  /** what its armour is made of (Mk I, Mk IV, Mk VII on), where the usual steel would look wrong on it */
  steel?: [DMat, DMat, DMat];
}

const FITS: Record<ShipKind, Fit> = {
  scrap: {
    nozzles: [[0, 0, 101, 21.5, 125.8, 22.7], [86, 6, 76, 14, 93.8, 11.1]],
    vanes: [40, 140, 220, 320], vane: 11, scoops: T(15, 76), scoop: 1, aux: [25, -11, 96, 0.34], halo: [[0, 0, 112, 32, 1]],
    fore: F(0, -98), aft: F(1, 88), pod: 1,
    tips: [[-144, 57, 4, 1.15], [99, 40, 3.5, 1]], canard: [13, -96, 0, 30, 15, 13], keel: [13, 78, -10, 1],
    plates: [[T2(-82, 40, 46, 18), 20, 16], [F(3, -72), 11, 17], [T2(-104, 50, 86, 24), 17, 15], [T(10, -91), 11, 16], [F(-5, -42), 11, 22],
      [T2(-60, 24, 86, 52), 17, 13], [F(3, -20), 11, 18], [F(0, 72), 12, 22], [T2(-126, 57, 30, -6), 15, 13], [T(9, -104), 9, 9]],
    cells: [T2(-37, 26, 36, 20), T2(-46, 28, 44, 23), T2(-55, 31, 52, 26), T2(-64, 35, 60, 29), T2(-73, 39, 68, 32)], cell: [3.7, 24],
    nodes: [C(-12, -36), T(13, -8), T(15, 24), T2(-30, 6, 31, 4), T2(-48, 14, 48, 10), T2(-68, 24, 66, 16), T2(-88, 31, 86, 40), T2(-108, 41, 93, 34), T2(-124, 47, 97, 48), T(12, 62)],
  },
  phantom: {
    nozzles: [[-10, -1, 106, 11.6, 131.8, 9.4], [10, -1, 106, 11.6, 131.8, 9.4]],
    vanes: [35, 325], vane: 10, scoops: T(23, 30), scoop: 0.75, aux: [27, -4, 92, 0.3], halo: [[0, -1, 120, 27, 0.72]],
    fore: F(1, -96), aft: F(-1, 92), pod: 0.7,
    tips: [[-113, 92, -5, 0.95], [113, 92, -5, 0.95]], canard: [7, -92, 0, 20, 10, 12], keel: [11, 76, -9, 0.85],
    plates: [[F(1, -72), 7, 18], [T(64, 63), 13, 12], [F(4, 14), 7, 20], [T(79, 76), 12, 12], [T(5, -104), 5, 16],
      [T(93, 88), 11, 10], [F(1, -52), 8, 16], [T(50, 50), 13, 13], [U(8, -30), 9, 22], [T(3.5, -126), 4, 14]],
    cells: [T(20, 46), T(27, 52), T(34, 58), T(41, 64), T(48, 70)], cell: [2.9, 21],
    nodes: [T(8, -36), T(10, -12), T(12, 12), T(18, 14), T(32, 27), T(46, 38), T(60, 50), T(74, 62), T(88, 74), T(102, 86)],
    litEdge: true, steel: ['accent', 'accent', 'plate'],
  },
  hauler: {
    nozzles: [[-54, -4, 131, 12.8, 135.8, 11.4], [-19, -4, 131, 12.8, 135.8, 11.4], [19, -4, 131, 12.8, 135.8, 11.4], [54, -4, 131, 12.8, 135.8, 11.4]],
    vanes: [90, 270], vane: 12, collar: [3, 3.6], scoops: T(34, 92), scoop: 1.5, aux: [86, -3, 99, 0.62], halo: [[-36.5, -4, 134, 37, 0.62], [36.5, -4, 134, 37, 0.62]],
    fore: F(6, -84), aft: F(8, 102), pod: 1.5,
    tips: [[-101, 66, 14, 1.5], [101, 66, 14, 1.5]], hang: 2, canard: [68, -78, -6, 34, 24, 12], keel: [48, 74, -21, 1.3],
    plates: [[T(40, -22), 26, 26], [F(-10, -8), 13, 34], [T(30, -112), 30, 16], [T(40, 14), 26, 26], [F(-10, 34), 13, 34],
      [T(62, -58), 12, 34], [T(26, 72), 24, 20], [F(-10, 72), 13, 30], [T(62, 22), 12, 44], [T(24, -42), 22, 14]],
    cells: [T(78, 22), T(93, 22), T(78, 50), T(93, 50), T(86, 78)], cell: [5.6, 23],
    nodes: [T(18, 24), T(16, 40), T(50, 34), T(52, 54), T(44, 88), T(62, 96), T(62, 60), T(62, -8), T(52, -44), T(14, -30)],
  },
  drone: {
    nozzles: [[-52, -15, 62, 9, 79, 7.4], [52, -15, 62, 9, 79, 7.4]],
    vanes: [0, 180, 270], vane: 9, scoops: T(36, 34), scoop: 0.9, aux: [78, -13, 68, 0.36], halo: [[-52, -15, 70, 15, 1], [52, -15, 70, 15, 1]],
    fore: T(12, -84), aft: T(96, 70), pod: 0.9,
    tips: [[-122, 62, 0, 1.2], [122, 62, 0, 1.2]], canard: [12, -88, -3, 26, 14, 14], keel: [30, 34, -9, 1],
    plates: [[T(50, -8), 16, 20], [T(26, -52), 13, 20], [T(74, 24), 18, 17], [T(38, -30), 14, 18], [T(98, 44), 18, 14],
      [T(14, -70), 9, 16], [T(62, 8), 16, 16], [T(118, 60), 16, 9], [T(84, 34), 14, 14], [T(8, -92), 8, 12]],
    cells: [T(18, 26), T(27, 32), T(46, 44), T(55, 49), T(64, 54)], cell: [3.4, 20],
    nodes: [T(9, -18), T(20, -8), T(30, 4), T(42, 14), T(54, 24), T(66, 32), T(80, 42), T(92, 52), T(106, 62), T(70, 62)],
    litEdge: true,
  },
  bomber: {
    nozzles: [[-60, 2, 95, 18.6, 119.8, 15.9], [60, 2, 95, 18.6, 119.8, 15.9]],
    vanes: [0, 300, 240], vane: 10, scoops: T(13, 60), scoop: 1.2, aux: [37, -3, 80, 0.42], halo: [[-60, 2, 110, 26, 1], [60, 2, 110, 26, 1]],
    fore: F(-6, -90), aft: T(20, 80), pod: 1.2,
    tips: [[-124, 26, 5, 1.35], [124, 26, 5, 1.35]], canard: [26, -84, -4, 30, 18, 6], keel: [60, 62, -14, 1.35],
    plates: [[T(13, -91), 14, 15], [F(4, -62), 15, 22], [T(84, 2), 13, 15], [F(-10, -28), 13, 24], [T(114, 14), 14, 17],
      [F(4, -86), 13, 15], [U(60, 0), 18, 28], [T(84, 32), 13, 11], [U(16, -30), 22, 34], [T(9, -103), 11, 9]],
    cells: [T(52, -20), T(68, -20), T(52, 8), T(68, 8), T(60, 54)], cell: [4.3, 23],
    nodes: [C(0, -8), T(10, 8), T(12, 34), T(26, 46), T(38, 20), T(37, -6), T(46, 40), T(75, 44), T(76, -30), T(104, 42)],
  },
  junky: {
    nozzles: [[0, 0, 99, 30.5, 131.8, 29]],
    vanes: [25, 155, 205, 335], vane: 13, scoops: F(3, -34), scoop: 0.95, aux: [24, -23, 104, 0.42], halo: [[0, 0, 116, 39, 1]],
    fore: F(0, -98), aft: U(18, 84), pod: 0.85,
    tips: [[-85, 88, -7, 1.05], [85, 88, -7, 1.05]], canard: [11, -66, 1, 24, 13, 12], keel: [15, 82, -21, 1.15],
    plates: [[F(1, -78), 8, 18], [T(66, 74), 13, 12], [F(0, -54), 10, 18], [T(7, -72), 7, 16], [T(76, 84), 12, 10],
      [F(-6, -10), 10, 20], [T(54, 62), 13, 13], [U(10, -20), 12, 24], [T(6, -104), 6, 16], [U(12, 40), 18, 26]],
    cells: [T(38, 18), T(38, 54), T(46, 36), T(31, 36), T(56, 78)], cell: [3.6, 22],
    nodes: [T(7, -88), T(8, -60), T(12, -16), T(15, 4), T(22, 20), T(30, 34), T(44, 50), T(52, 58), T(62, 66), T(80, 82)],
  },
};

/** how much bigger the engines burn */
export const flameScale = (m?: Marks) => 1 + 0.03 * (m?.engine ?? 0);

/** one side of a part that is the same on both: a planform or a point, mirrored to port */
const sides = [1, -1] as const;
const RING = (x: number, h: number, y: number, r: number, t: number, flat = 1, seg = 28) => new THREE.TorusGeometry(r * K, t * K, 6, seg).scale(1, flat, 1).translate(x * K, h * K, y * K);

interface Ctx { far: Bin; near: Bin; pr: Probe; f: Fit; kind: ShipKind }
const hitOf = (pr: Probe, p: Place): Hit => (p.on === 'flank' ? pr.flank(p.s, p.h, p.y) : p.on === 'under' ? pr.under(p.x, p.y) : pr.top(p.x, p.y));
/** stand something built round the origin (up +Y, along the hull +Z) on the hull, `lift` art units clear of it */
const on = (g: THREE.BufferGeometry, h: Hit, lift = 0) => {
  // turned so that its length still runs along the hull, however the surface leans
  const n = h.n.clone().normalize(), z = new THREE.Vector3(0, 0, 1).addScaledVector(n, -n.z).normalize(), x = new THREE.Vector3().crossVectors(n, z);
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, n, z).setPosition(off(h, lift)));
};

const ENGINE: ((c: Ctx) => void)[] = [
  // I: a steel collar round each engine's mount
  ({ far, f }) => { for (const [x, h, y, r] of f.nozzles) far.add('metal', RING(x, h, y, r, 1.7)); },
  // II: cooling blocks all round it
  ({ far, f }) => { for (const [x, h, y, r] of f.nozzles) { const n = Math.max(6, Math.round(r / 1.8)); for (let i = 0; i < n; i++) far.add('dark', slab(0, r + 1.2, 0, 2.2, 3.2, 8, 0.6).rotateZ((i / n) * Math.PI * 2).translate(x * K, h * K, (y - 5) * K)); } },
  // III: a second collar ahead of the first, in the ship's own metal
  ({ far, f }) => { const [ahead, wider] = f.collar ?? [11, -0.6]; for (const [x, h, y, r] of f.nozzles) far.add('accent', RING(x, h, y - ahead, r + wider, 1.3)); },
  // IV: an air scoop each side
  ({ far, near, f, pr }) => {
    for (const p of f.scoops) {
      const h = hitOf(pr, p), s = f.scoop;
      far.add('accent2', on(slab(0, 3.4 * s, 4 * s, 11 * s, 7 * s, 18 * s, 1.6 * s), h, -0.6)); far.add('dark', on(slab(0, 3.6 * s, -5.2 * s, 8.6 * s, 4.8 * s, 0.9, 0.2), h, -0.6));
      far.add('chrome', on(slab(0, 7.1 * s, -4.4 * s, 11.4 * s, 0.9, 2.4 * s, 0.3), h, -0.6));
      for (const x of [-2.6, 0, 2.6]) near.add('metal', on(slab(x * s, 3.6 * s, -5.8 * s, 0.5, 4.6 * s, 0.6, 0.1), h, -0.6));
    }
  },
  // V: longer petals round each bell's mouth, blued by the heat
  ({ far, f }) => { for (const [x, h, , , my, mr] of f.nozzles) far.add('heat', petals((mr + 1.6) * K, 9 * K, Math.max(9, Math.round(mr)), 0.13, 0.04).translate(x * K, h * K, (my - 5) * K)); },
  // VI: a pair of auxiliary thrusters
  ({ far, f }) => {
    const [x, h, y, s] = f.aux;
    for (const q of sides) {
      far.add('dark', tube(q * x, h, y - 16 * s * 1.6, y + 4, 11 * s, 16 * s, 16)); far.add('metal', RING(q * x, h, y + 3, 16.4 * s, 1.2, 1, 20));
      far.add('heat', bell(0.6 * s, s, 1.2 * s, 0.05, 16).translate(q * x * K, h * K, (y + 3) * K)); far.add('lit', new THREE.CircleGeometry(0.56 * s, 14).translate(q * x * K, h * K, (y + 5) * K));
    }
  },
  // VII: a fuel line from each scoop to the engine, chromed
  ({ far, near, f, pr }) => {
    f.scoops.forEach((p, i) => {
      const s = i ? 1 : -1, h = hitOf(pr, p).p, noz = f.nozzles.reduce((a, b) => (Math.abs(b[0] * K - h.x) < Math.abs(a[0] * K - h.x) ? b : a));
      const [x, hh, y, r] = noz, a: [number, number, number] = [h.x / K, h.y / K + 3, h.z / K + 10], b: [number, number, number] = [x + (Math.abs(x) > 1 ? 0 : s * r * 0.6), hh + r * (Math.abs(x) > 1 ? 1 : 0.8), y - 2];
      const mid: [number, number, number] = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 4, (a[2] + b[2]) / 2];
      far.add('chrome', pipe([a, mid, b], 1.5, 7, 18));
      for (const q of [a, b]) near.add('dark', new THREE.SphereGeometry(2.3 * K, 8, 6).translate(q[0] * K, q[1] * K, q[2] * K));
    });
  },
  // VIII: a plasma ring behind the collar: it brightens on boost
  ({ far, f }) => { for (const [x, h, y, r] of f.nozzles) { far.add('lit', RING(x, h, y + 5, r + 0.2, 0.75)); far.add('dark', RING(x, h, y + 7.4, r + 0.4, 1.1)); } },
  // IX: vanes standing out of the collar
  ({ far, f }) => {
    for (const [x, h, y, r] of f.nozzles) for (const deg of f.vanes) {
      const a = THREE.MathUtils.degToRad(x < -1 ? 180 - deg : deg), v = fin([[-7, 0], [8, 0], [14, f.vane], [5, f.vane]], 1.8, 0, r - 1).rotateZ(a - Math.PI / 2);
      far.add('plate', v.translate(x * K, h * K, y * K));
    }
  },
  // X: a halo round it all, lit inside, on struts
  ({ far, f }) => {
    for (const [x, h, y, r, flat] of f.halo) {
      far.add('chrome', RING(x, h, y, r, 1.7, flat, 44)); far.add('lit', RING(x, h, y, r - 2, 0.7, flat, 44));
      const near = f.nozzles.filter(q => Math.abs(q[0] - x) < r);
      for (const [nx, nh, ny, nr] of near) for (const deg of [50, 130, 230, 310]) {
        const a = THREE.MathUtils.degToRad(deg), c = Math.cos(a), s = Math.sin(a);
        // out along the strut's own line to where it meets the ring
        let t = nr; while (t < 90 && ((nx + c * t - x) / r) ** 2 + ((nh + s * t - h) / (r * flat)) ** 2 < 1) t += 0.5;
        if (t - nr > 1) far.add('metal', pipe([[nx + c * (nr - 1), nh + s * (nr - 1), ny], [nx + c * t, nh + s * t, y]], 1, 6, 2));
      }
    }
  },
];

/** a manoeuvring pod: a rounded block with a nozzle fore, aft and out */
function jetPod({ far, near, pr }: Ctx, places: Place[], s: number) {
  for (const p of places) {
    const h = hitOf(pr, p);
    far.add('accent2', on(slab(0, 2 * s, 0, 7 * s, 5 * s, 12 * s, 1.5 * s), h, -0.5)); far.add('dark', on(new THREE.CylinderGeometry(1.8 * s * K, 1.3 * s * K, 2 * s * K, 10).translate(0, 5.2 * s * K, 0), h, -0.5));
    for (const z of [-6.4, 6.4]) far.add('dark', on(tube(0, 2.2 * s, z * s - 0.8, z * s + 0.8, 1.7 * s, 1.7 * s, 10), h, -0.5));
    near.add('lit', on(slab(0, 4.7 * s, 3.4 * s, 4 * s, 0.4, 0.9, 0.1), h, -0.5));
  }
}
const winglet = (up: number, s: number): Poly => [[-9 * s, 0], [9 * s, 0], [15 * s, up * 13 * s], [5 * s, up * 13 * s]];
const canardPoly = ([x, y, , span, chord, sweep]: Fit['canard']): Poly => [[x, y], [x + span, y + sweep], [x + span, y + sweep + chord * 0.55], [x, y + chord]];
/** the canards lift a little toward their tips */
const RISE = 0.08;
const THRUSTERS: ((c: Ctx) => void)[] = [
  // I: jet pods at the bow
  c => jetPod(c, c.f.fore, c.f.pod),
  // II: a winglet standing at each wing tip
  ({ far, f }) => { for (const [x, y, h, s] of f.tips) far.add('accent2', fin(winglet(1, s), 1.8 * s, x, h - 1, Math.sign(x) * 0.18).translate(0, 0, y * K)); },
  // III: jet pods at the tail
  c => jetPod(c, c.f.aft, c.f.pod),
  // IV: canards at the bow
  ({ far, f }) => { for (const s of sides) { const p = canardPoly(f.canard); far.add('accent', wing(s > 0 ? p : mirror(p), f.canard[4] * 0.2, f.canard[2], s * f.canard[0], 0.45, RISE)); } },
  // V: a winglet hanging below each tip
  ({ far, f, pr }) => {
    for (const [x, y, h, s] of f.tips) {
      const hx = f.hang === undefined ? x : pr.flank(Math.sign(x), f.hang, y).p.x / K + Math.sign(x) * 0.7 * s;
      far.add('accent2', fin(winglet(-0.75, s), 1.8 * s, hx, f.hang ?? h - 2, 0).translate(0, 0, y * K));
    }
  },
  // VI: a keel fin each side of the belly
  ({ far, f }) => { const [x, y, h, s] = f.keel; for (const q of sides) far.add('plate', fin([[y - 13 * s, 2], [y + 13 * s, 2], [y + 18 * s, -15 * s], [y + 6 * s, -15 * s]], 2 * s, q * x, h, -q * 0.35)); },
  // VII: a plate on the end of each canard
  ({ far, f }) => { const [x, y, h, span, chord, sweep] = f.canard, t = x + span, m = y + sweep + chord * 0.27; for (const q of sides) far.add('plate', fin([[m - chord * 0.55, -3], [m + chord * 0.55, -3], [m + chord * 0.7, 5], [m - chord * 0.1, 5]], 1.3, q * t, h + span * RISE)); },
  // VIII: a tall blade on top of each winglet
  ({ far, f }) => { for (const [x, y, h, s] of f.tips) far.add('chrome', fin([[4 * s, 12 * s], [15.5 * s, 12 * s], [22 * s, 27 * s], [15 * s, 27 * s]], 1.4 * s, x, h - 1, Math.sign(x) * 0.18).translate(0, 0, y * K)); },
  // IX: a gyro ring round each winglet, lit
  ({ far, f }) => { for (const [x, y, h, s] of f.tips) { const g = (r: number, t: number) => new THREE.TorusGeometry(r * s * K, t * K, 6, 26).rotateY(Math.PI / 2).translate(x * K, (h + 5 * s) * K, (y + 3 * s) * K); far.add('metal', g(11, 1.2)); far.add('lit', g(9.4, 0.6)); } },
  // X: a line of light along every leading edge
  ({ far, f }) => {
    const [x, y, h, span, , sweep] = f.canard;
    for (const q of sides) far.add('lit', pipe([[q * x, h, y - 0.6], [q * (x + span), wingMid(x + span, h, x, RISE), y + sweep - 0.6]], 0.7, 5, 4));
    for (const [tx, ty, th, s] of f.tips) { const c = Math.sign(tx) * 0.18, p = (yy: number, hh: number): [number, number, number] => [tx + Math.sin(c) * hh, th - 1 + Math.cos(c) * hh, ty + yy]; far.add('lit', pipe([p(-9.6 * s, 0), p(4.4 * s, 13 * s)], 0.7, 5, 4)); }
  },
];

/** what a mark's armour is made of: scrap, then sound plate, then tungsten */
const steel = (f: Fit, mark: number): DMat => (f.steel ?? ['metal', 'accent2', 'plate'])[mark < 4 ? 0 : mark < 7 ? 1 : 2];
function armour({ far, near, pr, f }: Ctx, mark: number) {
  const [places, w, d] = f.plates[mark - 1], t = 1.7 + mark * 0.14;
  for (const p of places) {
    const h = hitOf(pr, p), corner = (u: number, v: number) => {
      const g = on(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(u * (w / 2 - 1.6) * K, 0, v * (d / 2 - 1.6) * K)]), h, t - 0.4), q = g.attributes.position; return { p: new THREE.Vector3(q.getX(0), q.getY(0), q.getZ(0)), n: h.n };
    };
    far.add(steel(f, mark), on(slab(0, t / 2, 0, w, t, d, Math.min(1.4, t * 0.45)), h, -0.4));
    // a second, smaller plate on the better ones
    if (mark > 3) far.add(mark > 6 ? 'accent2' : 'metal', on(slab(0, t + 0.3, 0, w * 0.56, 1, d * 0.62, 0.4), h, -0.4));
    if (f.litEdge || mark === 10) for (const s of sides) far.add('lit', on(slab(s * (w / 2 - 0.2), t * 0.55, 0, 0.55, 0.55, d * 0.92, 0.1), h, -0.4));
    near.add(mark < 4 ? 'dark' : 'chrome', bolts([corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1)], 0.95, 1.1));
  }
}

/** a capacitor cell lying along the hull: a can with domed ends in a cradle, a lit band; `coils`: with its charging coils */
function cells({ far, near, pr, f }: Ctx, pair: number, coils: boolean) {
  const [r, len] = f.cell;
  for (const p of f.cells[pair]) {
    const h = hitOf(pr, p), y = r * 0.82;
    if (!coils) {
      far.add('accent2', on(mergeAll([tube(0, y, -len / 2 + r, len / 2 - r, r, r, 16), new THREE.SphereGeometry(r * K, 14, 8).translate(0, y * K, (-len / 2 + r) * K), new THREE.SphereGeometry(r * K, 14, 8).translate(0, y * K, (len / 2 - r) * K)])!, h));
      far.add('lit', on(tube(0, y, -1.7, 1.7, r + 0.25, r + 0.25, 16), h));
      far.add('dark', on(slab(0, r * 0.35, 0, r * 2.3, r * 0.8, len * 0.62, 0.5), h, -0.3));
      near.add('chrome', on(tube(0, y, len / 2 - 0.4, len / 2 + 1.6, r * 0.34, r * 0.34, 8), h));
    } else {
      for (const z of [-0.3, -0.19, 0.19, 0.3]) far.add('accent', on(new THREE.TorusGeometry((r + 0.35) * K, 0.62 * K, 5, 18).translate(0, y * K, z * len * K), h));
      for (const s of sides) far.add('lit', on(slab(s * r * 0.75, y + r * 0.78, 0, 0.7, 0.7, len * 0.5, 0.15), h));
    }
  }
}

/** a hive: a six-sided housing with a green eye; and a vein along the hull from the nearest one there already */
function hive({ far, near, pr, f }: Ctx, mark: number) {
  const here = f.nodes[mark - 1], r = 1.9 + mark * 0.05;
  for (const p of here) {
    const h = hitOf(pr, p);
    far.add('dark', on(new THREE.CylinderGeometry(r * K, (r + 0.9) * K, 1.8 * K, 6).translate(0, 0.8 * K, 0), h)); far.add('nano', on(new THREE.SphereGeometry(r * 0.68 * K, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.6 * K, 0), h));
    near.add('metal', on(new THREE.TorusGeometry((r + 0.3) * K, 0.28 * K, 4, 6).rotateX(Math.PI / 2).translate(0, 1.6 * K, 0), h));
  }
  const xy = (p: Place): [number, number] => (p.on === 'flank' ? [0, p.y] : [p.x, p.y]);
  if (mark > 1) here.forEach((p, i) => {
    const b = xy(p), far2 = ([x, y]: [number, number]) => (x - b[0]) ** 2 + (y - b[1]) ** 2;
    const a = f.nodes.slice(0, mark - 1).map(q => xy(q[Math.min(i, q.length - 1)])).reduce((u, v) => (far2(v) < far2(u) ? v : u)), n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)), pts: [number, number, number][] = [];
    for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; pts.push([x, pr.topH(x, y) + 0.35, y]); }
    far.add('nano', pipe(pts, 0.42, 4, n * 3));
  });
}

/** what one mark adds, built round the ship's own origin: the shape of it, and the fine work that draws up close */
export interface MarkParts { far: [DMat, THREE.BufferGeometry][]; near: [DMat, THREE.BufferGeometry][] }
const made = new Map<string, MarkParts>(), probes = new Map<ShipKind, Probe>();
/**
 * What `mark` of a part line adds to a hull (built once, then kept). `hull`: the ship as it comes, for the parts to be
 * placed on: everything on it at rest.
 */
export function markParts(kind: ShipKind, cat: PartCategory, mark: number, hull: () => THREE.BufferGeometry[]): MarkParts {
  const key = `${kind}:${cat}:${mark}`, hit = made.get(key); if (hit) return hit;
  let pr = probes.get(kind); if (!pr) probes.set(kind, pr = new Probe(hull(), true));
  const far = new Bin(), near = new Bin(), c: Ctx = { far, near, pr, f: FITS[kind], kind };
  if (cat === 'engine') ENGINE[mark - 1](c);
  else if (cat === 'thrusters') THRUSTERS[mark - 1](c);
  else if (cat === 'armor') armour(c, mark);
  else if (cat === 'boost') cells(c, (mark - 1) >> 1, mark % 2 === 0);
  else hive(c, mark);
  const out = { far: far.merged(), near: near.merged() }; made.set(key, out);
  return out;
}

/** a mark just fitted: shown going on (the Garage) */
export interface Fresh { cat: PartCategory; mark: number }

/** everything the marks on a ship add to it, merged per material; the mark just bought (`fresh`) on its own */
export function upgradeParts(kind: ShipKind, marks: Marks, hull: () => THREE.BufferGeometry[], fresh?: Fresh): { all: MarkParts; fresh: MarkParts | null } {
  const far = new Map<DMat, THREE.BufferGeometry[]>(), near = new Map<DMat, THREE.BufferGeometry[]>();
  let extra: MarkParts | null = null;
  for (const cat of Object.keys(marks) as PartCategory[]) for (let m = 1; m <= marks[cat]; m++) {
    const p = markParts(kind, cat, m, hull);
    if (fresh && fresh.cat === cat && fresh.mark === m) { extra = p; continue; }
    for (const [from, to] of [[p.far, far], [p.near, near]] as const) for (const [mat, g] of from) { const l = to.get(mat); if (l) l.push(g); else to.set(mat, [g]); }
  }
  const merge = (m: Map<DMat, THREE.BufferGeometry[]>) => [...m].map(([mat, l]): [DMat, THREE.BufferGeometry] => { const g = mergeAll(l.map(q => q.clone()))!; g.computeBoundingSphere(); return [mat, g]; });
  return { all: { far: merge(far), near: merge(near) }, fresh: extra };
}
