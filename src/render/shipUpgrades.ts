import * as THREE from 'three';
import type { ShipKind } from '../data/racers';
import type { Marks, PartCategory } from '../data/parts';
import { K, at, bell, mergeAll } from './shipParts';
import { Bin, Probe, type DMat } from './shipDetail';
import { Fairing, cowl, duct, edge, flat, flipX, foil, line, local, panel, pod, ribbon, round, turned, wall, type Form, type P2, type P3, type Rib, type Surf } from './shipForm';

/**
 * The upgrades you can see: what the marks fitted to a ship in the Garage add to its hull (render/shipMesh.ts puts them
 * on). It is bodywork, not kit bolted on: everything takes its shape from the hull it is on (render/shipForm.ts).
 *
 * - Engine: every mark shows. A cowl fairs each engine into the hull; then painted petals over it, a toothed nozzle,
 *   intakes swelling out of the hull, a ring of light, slim outer thrusters, a spine running from the intakes to the
 *   engine, swept fins, light between the petals, and at last a ring wing round it all. (The flame grows with every
 *   mark too: `flameScale`.)
 * - The other lines show at milestones (SHOWS). Thrusters: winglets curving up out of the wing tips, canards, then lower
 *   winglets with every leading edge lit. Armor: panels in the hull's own curve, more of them each time. Boost: lines of
 *   light let into the hull, more of them each time. Nanites are too small to see.
 *
 * What a mark adds stays when the next is fitted. Where it all goes is set out per hull (FITS), for the starboard side:
 * port is its mirror, except on the Scrap Comet, whose two wings differ. Plain geometry, no canvas.
 */

/** the marks that change how the ship looks */
export const SHOWS: Record<PartCategory, readonly number[]> = { engine: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], thrusters: [3, 6, 9], armor: [3, 6, 9], boost: [3, 6, 9], nanites: [] };
export const shows = (cat: PartCategory, mark: number) => SHOWS[cat].includes(mark);

/** an engine's cowl: its axis (x, height), from y0 (radius r0, let into the hull) to y1 (r1), and the bell's mouth (y, radius) */
interface Cowl { x: number; h: number; y0: number; r0: number; y1: number; r1: number; mouth: P2; bulge?: number; /** a bank of engines in one shroud: how flat, how square */ flat?: number; box?: number; /** where the gaps between its petals are (degrees) */ gaps?: number[];
  /** how far back its rings of light run, over the petals, where the hull hides the front of the cowl */ light?: number[] }
/** a place on a named stretch of hull, and what stands there: its size (across, along, high) */
interface Bump { s: string; at: P2; w: number; y: P2; high: number; form?: Form; full?: number; turn?: number }
interface Plate { s: string; L: P2[]; R: P2[]; t?: number; m?: DMat }
/** a line of light along the hull */
interface Glow { s: string; path: P2[]; w?: number }
interface Tip { le: P3; te: P3; size: number; t: number }
/** a new leading edge along a wing, from `a` to `b` (points on the old one): its chord and its thickness at each end */
interface Glove { a: P3; b: P3; c: P2; t: P2 }
/** `side`: only on that side (1 starboard, -1 port); otherwise on both */
type Sided<T> = T & { side?: 1 | -1 };

interface Fit {
  /** the stretches of hull things are laid on, from the pieces of the bare hull (pieces() in shipMesh.ts, in its order) */
  surfs: (g: THREE.BufferGeometry[]) => Record<string, Surf>;
  cowls: Sided<Cowl>[];
  scoop: Bump; spine: Bump; spineLine: P2[];
  /** an outer thruster: x, height, from y to y, radius */
  outer: [number, number, number, number, number];
  /** swept fins on the cowls: which way (degrees), how long */
  fins: { deg: number[]; len: number; chord: number };
  /** the ring wing: x, height, front y, length, radius, flatness, squareness; its struts (degrees) */
  ring: { x: number; h: number; y: number; c: number; r: number; flat?: number; box?: number; struts: number[]; t?: number };
  tips: Sided<Tip>[];
  /** a canard: root x, height, y; span, chord, sweep, thickness */
  canard: [number, number, number, number, number, number, number];
  armor: [Sided<Plate | Glove>[], Sided<Plate | Glove>[], Sided<Plate | Glove>[]];
  boost: [Sided<Glow>[], Sided<Glow>[], Sided<Glow>[]];
  /** a black hull: its shut-lines are lit */
  lit?: boolean;
}

const FITS: Record<ShipKind, Fit> = {
  scrap: {
    surfs: g => ({ body: round(new Probe([g[0]]), 0, 0), port: flat(new Probe([g[1]]), 'top', [[-24, -12], [-140, 38], [-152, 70], [-26, 58]]), star: flat(new Probe([g[2]]), 'top', [[24, -2], [96, 20], [102, 58], [26, 56]]), pod: round(new Probe([g[3]]), 86, 6) }),
    cowls: [{ x: 0, h: 0, y0: 78, r0: 13, y1: 114, r1: 24.4, mouth: [125.8, 22.7], bulge: 5 }, { x: 86, h: 6, y0: 64, r0: 11.4, y1: 86, r1: 12.8, mouth: [93.8, 11.1], bulge: 1.4, side: 1 }],
    scoop: { s: 'body', at: [42, 14], w: 17, y: [-24, 46], high: 5.2 }, spine: { s: 'body', at: [42, 60], w: 9, y: [-40, 30], high: 3.2, form: 'ridge' }, spineLine: [[0, -22], [0, 20]],
    outer: [30, -9, 66, 112, 6.2], fins: { deg: [38, 142, 218, 322], len: 14, chord: 20 }, ring: { x: 0, h: 0, y: 100, c: 19, r: 34, struts: [0, 90, 180, 270] },
    tips: [{ le: [137, 5.9, 37], te: [149, 6.7, 70], size: 26, t: 4, side: -1 }, { le: [96, 3, 21], te: [102, 3.4, 58], size: 22, t: 4.4, side: 1 }], canard: [12, -1, -98, 30, 20, 15, 3],
    armor: [
      [{ s: 'body', L: [[60, -114], [54, -92]], R: [[-22, -112], [-22, -88]] }, { s: 'pod', L: [[165, 20], [165, 60]], R: [[15, 20], [15, 60]], t: 1.5, side: 1 }],
      [{ s: 'body', L: [[33, -86], [30, -58], [34, -36]], R: [[-20, -84], [-24, -58], [-20, -30]], t: 1.7 }],
      [{ a: [28, -1.7, -10.3], b: [139, 6, 37.6], c: [24, 13], t: [16.5, 8.4], side: -1 }, { a: [28, -1.7, -0.8], b: [73, 1.4, 12.9], c: [22, 18], t: [16.5, 12.6], side: 1 }, { s: 'body', L: [[-26, -56], [-30, 56]], R: [[-80, -52], [-80, 50]] }],
    ],
    boost: [
      [{ s: 'body', path: [[12, 48], [13, 66], [16, 83]] }],
      [{ s: 'port', path: [[0.03, 0.31], [0.5, 0.33], [0.93, 0.37]], side: -1 }, { s: 'star', path: [[0.03, 0.34], [0.35, 0.35], [0.64, 0.38]], side: 1 }, { s: 'body', path: [[13, -34], [8, -20]] }],
      [{ s: 'body', path: [[44, -34], [40, -60], [44, -88], [60, -112]] }],
    ],
  },
  phantom: {
    surfs: g => ({ body: round(new Probe([g[0]]), 0, 0), wing: flat(new Probe([g[1]]), 'top', [[12, -4], [112, 88], [118, 104], [14, 70]]) }),
    cowls: [{ x: 10, h: -1, y0: 88, r0: 8, y1: 122, r1: 12.4, mouth: [131.8, 9.4], bulge: 1.6, gaps: [40, 130, 230, 320], light: [0.7] }],
    scoop: { s: 'body', at: [36, 30], w: 12, y: [-20, 44], high: 4 }, spine: { s: 'body', at: [36, 64], w: 6.5, y: [-36, 30], high: 2.4, form: 'ridge' }, spineLine: [[0, -26], [0, 18]],
    outer: [27, -4.5, 74, 118, 4.6], fins: { deg: [35, 325], len: 12, chord: 18 }, ring: { x: 0, h: -1, y: 108, c: 18, r: 32, flat: 0.66, struts: [90, 270] },
    tips: [{ le: [111, -6, 87.5], te: [117.5, -6.2, 104], size: 24, t: 1.9 }], canard: [6, 0, -106, 21, 15, 15, 1.6],
    armor: [
      [{ s: 'body', L: [[76, -134], [66, -86]], R: [[-24, -132], [-24, -82]] }],
      [{ a: [17, -3.2, 0.6], b: [111, -6, 87], c: [24, 9], t: [9.6, 4.4] }],
      [{ s: 'body', L: [[30, -78], [32, -58]], R: [[-22, -78], [-22, -56]] }, { s: 'body', L: [[-30, -72], [-30, 58]], R: [[-84, -68], [-84, 56]] }],
    ],
    boost: [
      [{ s: 'body', path: [[8, 14], [6, 50], [10, 84]] }],
      [{ s: 'wing', path: [[0.03, 0.3], [0.5, 0.35], [0.92, 0.47]] }],
      [{ s: 'body', path: [[38, -26], [38, -60], [44, -96], [60, -136]] }, { s: 'wing', path: [[0.14, 0.76], [0.5, 0.75], [0.9, 0.76]], w: 0.8 }],
    ],
  },
  hauler: {
    surfs: g => ({ deck: flat(new Probe([g[0], g[1], g[2], g[4]])), side: wall(new Probe([g[2]])), bow: wall(new Probe([g[0]])) }),
    cowls: [{ x: 0, h: -3, y0: 104, r0: 68, y1: 132, r1: 76, mouth: [137, 73], bulge: 1.5, flat: 0.265, box: 7, gaps: [35, 145, 215, 325] }],
    scoop: { s: 'deck', at: [86, 34], w: 27, y: [-26, 56], high: 9, full: 2 }, spine: { s: 'deck', at: [62.3, 40], w: 9.4, y: [-110, 70], high: 3.4, form: 'ridge', full: 2 }, spineLine: [[0, -80], [0, 52]],
    outer: [86, -3, 78, 128, 13], fins: { deg: [28, 152, 208, 332], len: 18, chord: 26 }, ring: { x: 0, h: -3, y: 122, c: 18, r: 92, flat: 0.36, box: 4, struts: [70, 110, 250, 290], t: 3.6 },
    tips: [{ le: [100, 5, 46], te: [100, 5, 92], size: 34, t: 7 }], canard: [66, 8, -92, 34, 32, 14, 6],
    armor: [
      [{ s: 'side', L: [[-1, -42], [-1, 20]], R: [[-19, -36], [-19, 14]], t: 3 }, { s: 'side', L: [[-1, 26], [-1, 90]], R: [[-19, 20], [-19, 84]], t: 3 }],
      [{ s: 'bow', L: [[18, -90], [18, -52]], R: [[-18, -86], [-18, -52]], t: 1.6 }],
      [{ a: [1, 9.5, -136.5], b: [66, 9.5, -134.5], c: [30, 26], t: [13, 11] }],
    ],
    boost: [
      [{ s: 'deck', path: [[69.8, -44], [69.8, 24], [69.8, 92]], w: 1.4 }],
      [{ s: 'deck', path: [[52, 69], [52, 0], [52, -48]], w: 1.6 }],
      [{ s: 'deck', path: [[4, 91], [33, 91], [62, 91]], w: 1.8 }],
    ],
  },
  drone: {
    surfs: g => ({ face: flat(new Probe([g[0]]), 'top', [[0, -116], [152, 72], [112, 86], [0, 52]]), belly: flat(new Probe([g[0]]), 'under') }),
    cowls: [{ x: 0, h: -9.5, y0: 36, r0: 27, y1: 63, r1: 34, mouth: [66, 32], bulge: 1.5, flat: 0.17, box: 5, gaps: [30, 150, 210, 330], light: [0.6, 0.84] }],
    scoop: { s: 'face', at: [0.27, 0.82], w: 19, y: [-13, 22], high: 3.6 }, spine: { s: 'face', at: [0.48, 0.8], w: 8, y: [-22, 18], high: 2.2, form: 'ridge' }, spineLine: [[0, -14], [0, 10]],
    outer: [56, -11, 34, 82, 6.4], fins: { deg: [18, 162], len: 14, chord: 18 }, ring: { x: 0, h: -9.5, y: 58, c: 17, r: 50, flat: 0.32, box: 3, struts: [90, 270], t: 2.6 },
    tips: [{ le: [134, -4.5, 52], te: [126, -4.5, 80], size: 28, t: 3 }], canard: [9, -5, -100, 28, 20, 20, 2.4],
    armor: [
      [{ s: 'face', L: [[0.3, 0.08], [0.3, 0.38]], R: [[0.52, 0.08], [0.5, 0.38]] }, { s: 'face', L: [[0.08, 0.05], [0.06, 0.2]], R: [[0.26, 0.08], [0.25, 0.3]] }],
      [{ s: 'face', L: [[0.56, 0.08], [0.54, 0.4]], R: [[0.76, 0.1], [0.74, 0.44]] }, { s: 'face', L: [[0.34, 0.46], [0.34, 0.66]], R: [[0.58, 0.46], [0.56, 0.7]] }],
      [{ s: 'face', L: [[0.8, 0.12], [0.78, 0.6]], R: [[0.93, 0.18], [0.91, 0.62]] }],
    ],
    boost: [
      [{ s: 'face', path: [[0.04, 0.95], [0.5, 0.96], [0.9, 0.95]], w: 1.6 }],
      [{ s: 'face', path: [[0.28, 0.045], [0.6, 0.045], [0.94, 0.06]], w: 1.6 }],
      [{ s: 'face', path: [[0.28, 0.42], [0.55, 0.43], [0.78, 0.5]], w: 1.2 }],
    ],
    lit: true,
  },
  bomber: {
    surfs: g => ({ body: round(new Probe([g[0]]), 0, 0), wing: flat(new Probe([g[1]]), 'top', [[28, -24], [118, 4], [130, 46], [28, 50]]), boom: round(new Probe([g[2]]), 60, 2), tail: flat(new Probe([g[11]])), fin: wall(new Probe([g[5]])) }),
    cowls: [{ x: 60, h: 2, y0: 74, r0: 14, y1: 110, r1: 19.2, mouth: [119.8, 15.9], bulge: 3.4 }],
    scoop: { s: 'body', at: [40, 60], w: 18, y: [-20, 28], high: 5 }, spine: { s: 'boom', at: [90, 24], w: 9, y: [-52, 36], high: 3, form: 'ridge' }, spineLine: [[0, -36], [0, 24]],
    outer: [38, -9, 58, 104, 6.6], fins: { deg: [20, 200, 290], len: 14, chord: 20 }, ring: { x: 60, h: 2, y: 100, c: 18, r: 27, struts: [0, 135, 225] },
    tips: [{ le: [116, 1.6, 4], te: [128, 1.9, 46], size: 28, t: 7 }], canard: [24, -5, -98, 28, 22, 10, 4],
    armor: [
      [{ s: 'boom', L: [[150, -36], [150, 8]], R: [[10, -36], [10, 8]] }, { s: 'body', L: [[42, -102], [40, -84]], R: [[-34, -102], [-34, -78]] }],
      [{ s: 'body', L: [[42, -78], [40, -52], [36, -30]], R: [[-22, -74], [-22, -52], [-20, -30]] }, { s: 'boom', L: [[150, 14], [150, 52]], R: [[10, 14], [10, 52]] }],
      [{ a: [76, 1, -9], b: [117, 1.8, 3.7], c: [24, 20], t: [18.5, 15] }, { s: 'body', L: [[66, 46], [66, 82]], R: [[16, 54], [20, 84]] }, { s: 'body', L: [[-28, -72], [-28, 62]], R: [[-82, -72], [-82, 60]] }],
    ],
    boost: [
      [{ s: 'tail', path: [[23, 97], [38, 97], [53, 97]], w: 1.6 }],
      [{ s: 'boom', path: [[-10, -34], [-10, 24], [-6, 72]], w: 1.7 }],
      [{ s: 'fin', path: [[22, 82], [34, 91.5], [46, 101]], w: 1.7 }, { s: 'body', path: [[-26, 60], [-27, 0], [-26, -60], [-40, -100]], w: 1.4 }],
    ],
  },
  junky: {
    surfs: g => ({ body: round(new Probe([g[0]]), 0, 0), wing: flat(new Probe([g[5]]), 'top', [[22, 26], [82, 80], [88, 104], [26, 100]]), rear: flat(new Probe([g[4]])), drum: round(new Probe([g[1]]), 0, 0) }),
    cowls: [{ x: 0, h: 0, y0: 93, r0: 28, y1: 121, r1: 31.4, mouth: [131.8, 28.6], bulge: 1.4 }],
    scoop: { s: 'body', at: [40, 6], w: 11, y: [-20, 22], high: 5.5 }, spine: { s: 'wing', at: [0.46, 0.55], w: 8, y: [-25, 22], high: 4.4, form: 'ridge' }, spineLine: [[0, -17], [0, 14]],
    outer: [35, -17, 84, 128, 6.4], fins: { deg: [20, 160, 215, 325], len: 14, chord: 20 }, ring: { x: 0, h: 0, y: 106, c: 19, r: 42, struts: [0, 180, 235, 305] },
    tips: [{ le: [81, -8.4, 80], te: [87, -8.6, 104], size: 24, t: 2.4 }], canard: [9, 0, -78, 24, 17, 12, 2.2],
    armor: [
      [{ s: 'body', L: [[80, -146], [76, -124]], R: [[-16, -144], [-14, -123]] }, { s: 'body', L: [[74, -92], [64, -58]], R: [[-16, -92], [-20, -56]] }],
      [{ a: [27, -6.2, 30.4], b: [82, -8.4, 80], c: [30, 16], t: [15, 7.4] }],
      [{ s: 'body', L: [[34, -52], [30, -30], [30, -8]], R: [[-18, -50], [-22, -30], [-20, -6]] }, { s: 'body', L: [[-30, -56], [-34, 58]], R: [[-82, -56], [-82, 58]] }],
    ],
    boost: [
      [{ s: 'drum', path: [[52, 74], [52, 88]], w: 1.6 }, { s: 'drum', path: [[40, 74], [40, 88]], w: 1.6 }, { s: 'rear', path: [[1, 88.6], [50, 88.6], [98, 88.6]], w: 1.2 }],
      [{ s: 'wing', path: [[0.57, 0.46], [0.74, 0.5], [0.92, 0.6]], w: 1.8 }],
      [{ s: 'body', path: [[38, -8], [38, -40], [40, -80], [56, -140]] }],
    ],
  },
};

/** how much bigger the engines burn */
export const flameScale = (m?: Marks) => 1 + 0.03 * (m?.engine ?? 0);

/** adds a part to the ship: on both sides, or only on its own */
class Build {
  far = new Bin(); near = new Bin();
  constructor(readonly f: Fit, readonly s: Record<string, Surf>) {}
  put(m: DMat, g: THREE.BufferGeometry | null | undefined, side?: 1 | -1, near = false) {
    if (!g) return; const to = near ? this.near : this.far;
    if (side !== -1) to.add(m, side ? g : g.clone()); if (side !== 1) { to.add(m, flipX(g)); if (side === -1) g.dispose(); else g.dispose(); }
  }
  /** something on the middle line, or built with its two sides already in it */
  one(m: DMat, g: THREE.BufferGeometry | null | undefined) { this.far.add(m, g); }
}
/** a stretch of hull is given on the side it is on: the Scrap Comet's port wing lies to port, and is built there */
const native = (s: string) => s === 'port';
const place = (b: Build, m: DMat, g: THREE.BufferGeometry | null | undefined, s: string, side?: 1 | -1, near = false) => (native(s) ? b.put(m, g, 1, near) : b.put(m, g, side, near));

// ------------------------------------------------------------------------------------------------ the engine
const radius = (c: Cowl, y: number) => { const k = Math.min(1, Math.max(0, (y - c.y0) / (c.y1 - c.y0))); return c.r0 + (c.r1 - c.r0) * k + (c.bulge ?? 1.5) * Math.sin(Math.PI * Math.pow(k, 0.7)); };
/** on both sides, unless its axis is the ship's own */
const each = (b: Build, c: { x: number; side?: 1 | -1 }, m: DMat, g: THREE.BufferGeometry | null) => (c.x === 0 ? b.one(m, g) : b.put(m, g, c.side));
const GAPS = [45, 135, 225, 315];
/** a point on a cowl's skin, and which way it faces */
const onCowl = (c: Cowl, deg: number, y: number, up = 0) => {
  const a = THREE.MathUtils.degToRad(deg), e = 2 / (c.box ?? 2), f = c.flat ?? 1, q = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e), r = radius(c, y);
  const x = q(Math.cos(a)) * r, h = q(Math.sin(a)) * r * f, n = new THREE.Vector3(Math.sign(x) * Math.pow(Math.abs(x) / r, 2 / e - 1) / r, Math.sign(h) * Math.pow(Math.abs(h) / (r * f), 2 / e - 1) / (r * f), 0).normalize();
  return { p: at(c.x + x, c.h + h, y).addScaledVector(n, up * K), n };
};
const ENGINE: ((b: Build) => void)[] = [
  // I: a cowl fairs each engine into the hull
  b => { for (const c of b.f.cowls) each(b, c, 'carbon', turned(c.x, c.h, cowl(c.y0, c.y1, c.r0, c.r1, c.bulge ?? 1.5), { flat: c.flat, box: c.box, seg: c.box ? 72 : 44 })); },
  // II: petals over the cowl, in the ship's colour
  b => {
    for (const c of b.f.cowls) {
      const g = c.gaps ?? GAPS, half = c.box ? 2.2 : 7, y0 = c.y0 + (c.y1 - c.y0) * 0.42, y1 = c.y1 + 3.5, t = 1.3, prof: P2[] = [[y0, radius(c, y0) - 0.3]];
      for (let i = 0; i <= 8; i++) { const y = y0 + 1.4 + (y1 - y0 - 1.4) * (i / 8); prof.push([y, radius(c, y) + t]); }
      prof.push([y1 + 0.5, c.r1 + t - 0.6], [y1, c.r1 + t - 1.2], [c.y1 - 1, c.r1 - 0.2]);
      if (b.f.lit) each(b, c, 'lit', turned(c.x, c.h, [[y1 - 1.6, c.r1 + t + 0.1], [y1 - 1.2, c.r1 + t + 0.5], [y1 - 0.2, c.r1 + t + 0.5], [y1 + 0.2, c.r1 + t + 0.1]], { flat: c.flat, box: c.box, seg: 84 }));
      each(b, c, 'shell', turned(c.x, c.h, prof, { arcs: g.map((d, i): P2 => [d + half, (i + 1 < g.length ? g[i + 1] : g[0] + 360) - half]), flat: c.flat, box: c.box, seg: c.box ? 84 : 48 }));
    }
  },
  // III: a toothed nozzle reaching back past the bell, blued by the heat
  b => { for (const c of b.f.cowls) { const [y, r] = c.mouth, long = c.box ? 5 : 8; each(b, c, 'heat', turned(c.x, c.h, [[y - 9, r + 0.5], [y - 4, r + 1], [y + long * 0.5, r + 0.9], [y + long, r + 0.2], [y + long, r - 0.5], [y - 3, r - 0.2]], { saw: [c.box ? 28 : 12, c.box ? 4 : 6], heat: [0.3, 0.95], flat: c.flat, box: c.box, seg: c.box ? 168 : 72 })); } },
  // IV: an intake each side, swelling out of the hull
  b => bump(b, { form: 'scoop', ...b.f.scoop }, 'shell'),
  // V: a ring of light round the front of each cowl
  b => {
    for (const c of b.f.cowls) for (const k of c.light ?? [0.34]) {
      const y = c.y0 + (c.y1 - c.y0) * k, n = c.box ? 96 : 48, ring = (w: number, up: number) => { const p = Array.from({ length: n }, (_, i) => onCowl(c, (i / n) * 360, y, c.light ? 1.3 : 0)); return ribbon(p.map(q => q.p), p.map(q => q.n), w, up, { closed: true }); };
      const w = c.box && c.light ? 2 : 1.2; each(b, c, 'dark', ring(w + 1.4, 0.25)); each(b, c, 'lit', ring(w, 0.5));
    }
  },
  // VI: an outer thruster each side, in a slim pod
  b => {
    const [x, h, y0, y1, r] = b.f.outer;
    b.put('shell', pod(x, h, y0, y1, r, 0.72)); b.put('carbon', turned(x, h, cowl(y1 - (y1 - y0) * 0.24, y1 + 1, r * 0.86, r * 0.82, 0.5, 0.8, 4), { seg: 28 }));
    b.put('heat', bell(r * 0.5 * K, r * 0.78 * K, r * 1.1 * K, 0.02, 16).translate(x * K, h * K, (y1 - r * 0.5) * K)); b.put('lit', new THREE.CircleGeometry(r * 0.5 * K, 16).translate(x * K, h * K, (y1 - r * 0.3) * K));
  },
  // VII: a spine from the intake to the engine
  b => bump(b, { form: 'ridge', ...b.f.spine }, 'carbon'),
  // VIII: swept fins growing out of the cowl
  b => {
    const { deg, len, chord } = b.f.fins;
    for (const c of b.f.cowls) for (const d of deg) {
      const k = c.side === 1 ? 0.7 : 1, L = len * k, C = chord * k, y = c.y1 - C * 0.92, q = onCowl(c, d, y + C / 2, 0), dir = q.n, p0 = q.p, rib = (o: number, le: number, te: number, t: number): Rib => { const p = p0.clone().addScaledVector(dir, o * L * K); return { le: [p.x / K, p.y / K, y + le * C], te: [p.x / K, p.y / K, y + te * C], t }; };
      const g = foil([rib(-0.16, 0, 1, 2.8 * k), rib(0.12, 0.14, 1.02, 2.3 * k), rib(0.55, 0.52, 1.16, 1.6 * k), rib(1, 0.98, 1.36, 0.9 * k)]);
      if (c.x === 0) b.one('shell', g); else b.put('shell', g, c.side);
    }
  },
  // IX: light in the gaps between the petals, and along the spine
  b => {
    for (const c of b.f.cowls) for (const d of c.gaps ?? GAPS) {
      const p = Array.from({ length: 9 }, (_, i) => onCowl(c, d, c.y0 + (c.y1 - c.y0) * (0.46 + 0.52 * (i / 8))));
      each(b, c, 'lit', ribbon(p.map(q => q.p), p.map(q => q.n), c.box ? 2 : 1.7, 0.6));
    }
    const s = new Fairing(local(b.s[b.f.spine.s], ...b.f.spine.at, b.f.spine.turn), { y0: b.f.spine.y[0], y1: b.f.spine.y[1], w: b.f.spine.w, high: b.f.spine.high, form: 'ridge', full: b.f.spine.full });
    glow(b, s.top, b.f.spineLine, 1.1, undefined);
  },
  // X: a ring wing round it all, lit inside, on thin struts
  b => {
    const g = b.f.ring, t = g.t ?? 3, add = (m: DMat, q: THREE.BufferGeometry) => (g.x === 0 ? b.one(m, q) : b.put(m, q));
    add('shell', duct(g.x, g.h, g.y, g.c, g.r, t, g.flat, g.box));
    add('lit', turned(g.x, g.h, [[g.y + g.c * 0.62, g.r - t * 0.34], [g.y + g.c * 0.66, g.r - t * 0.42 - 0.3], [g.y + g.c * 0.72, g.r - t * 0.42 - 0.3], [g.y + g.c * 0.76, g.r - t * 0.3]].reverse() as P2[], { flat: g.flat, box: g.box, seg: 72 }));
    const e = 2 / (g.box ?? 2), sq = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
    for (const d of g.struts) {
      const a = THREE.MathUtils.degToRad(d), out: P3 = [g.x + sq(Math.cos(a)) * g.r, g.h + sq(Math.sin(a)) * g.r * (g.flat ?? 1), 0], c = b.f.cowls[0];
      // inward, straight to the engine's axis (or down onto the shroud under it)
      const inn: P3 = c.box || g.flat ? [out[0] * 0.92, c.h + Math.sign(out[1] - c.h) * (c.box ? c.r1 * (c.flat ?? 1) * 0.9 : c.r1 * 0.7), 0] : [c.x + Math.cos(a) * c.r1 * 0.9, c.h + Math.sin(a) * c.r1 * 0.9, 0];
      const rib = (k: number, th: number): Rib => { const x = inn[0] + (out[0] - inn[0]) * k, h = inn[1] + (out[1] - inn[1]) * k, y = g.y - 4 + 5 * k; return { le: [x, h, y], te: [x, h, y + g.c * 0.62], t: th }; };
      add('carbon', foil([rib(0, 2), rib(0.5, 1.7), rib(1, 1.7)], 4));
    }
  },
];
function bump(b: Build, o: Bump, m: DMat) {
  const q = new Fairing(local(b.s[o.s], ...o.at, o.turn), { y0: o.y[0], y1: o.y[1], w: o.w, high: o.high, form: o.form ?? 'drop', full: o.full }).build(); if (!q) return;
  b.put(m, q.skin); if (q.throat) b.put('dark', q.throat); if (q.lip) b.put('chrome', q.lip);
}

// ------------------------------------------------------------------------------------------------ the other lines
/** a line of light let into the hull, in a dark channel */
function glow(b: Build, s: Surf, path: P2[], w: number, side?: 1 | -1, onto = '') {
  const a = line(s, path, w + 1.5, 0.3), c = line(s, path, w, 0.55); place(b, 'carbon', a, onto, side); place(b, 'lit', c, onto, side);
}
/** a wing tip curving up (or down) into a winglet: `up` 1, or less than 0 for one below */
function winglet({ le, te, size, t }: Tip, up: number): Rib[] {
  const c = te[2] - le[2], dx = te[0] - le[0], q = Math.abs(up);
  return ([[-0.42, 0, 1, 0, 1.05], [0.04, 0.03, 0.94, 0.16, 0.95], [0.26, 0.2, 0.8, 0.42, 0.75], [0.4, 0.56, 0.6, 0.78, 0.5], [0.47, 1, 0.4, 1.12, 0.28]] as const).map(([o, h, k, back, th]): Rib => {
    const y = le[2] + back * size * 0.72 * q, x = le[0] + o * size * (up < 0 ? 0.7 : 1), hh = le[1] + h * size * up;
    return { le: [x, hh, y], te: [x + dx * k, hh + (te[1] - le[1]) * k, y + c * k], t: t * th };
  });
}
function canard([x, h, y, span, chord, sweep, t]: Fit['canard']): Rib[] {
  return [0, 0.3, 0.7, 1].map(k => ({ le: [x + span * k, h + span * 0.1 * k * k, y + sweep * Math.pow(k, 1.35) + chord * 0.12 * k], te: [x + span * k, h + span * 0.1 * k * k, y + sweep * Math.pow(k, 1.2) + chord * (1 - 0.42 * k)], t: t * (1 - 0.6 * k) }));
}
const THRUSTERS: ((b: Build) => void)[] = [
  // III: the wing tips curve up into winglets
  b => { for (const t of b.f.tips) b.put('shell', foil(winglet(t, 1), 18), t.side); },
  // VI: canards at the bow
  b => { b.put('shell', foil(canard(b.f.canard), 10)); },
  // IX: a second winglet below each tip, and light down every leading edge
  b => {
    for (const t of b.f.tips) { b.put('shell', foil(winglet({ ...t, size: t.size * 0.72 }, -0.8), 14), t.side); b.put('lit', edge(winglet(t, 1), 0.3, 0.99), t.side); }
    b.put('lit', edge(canard(b.f.canard), 0.1, 0.98));
  },
];
function armour(b: Build, step: number) {
  b.f.armor[step].forEach(q => {
    if ('a' in q) { // it stands a little proud of the wing in front, and dives into it behind
      const at = (k: number): Rib => { const m = (i: 0 | 1 | 2) => q.a[i] + (q.b[i] - q.a[i]) * k, c = q.c[0] + (q.c[1] - q.c[0]) * k; return { le: [m(0), m(1), m(2) - c * 0.2], te: [m(0), m(1), m(2) + c * 0.8], t: q.t[0] + (q.t[1] - q.t[0]) * k }; };
      b.put('shell', foil([at(0), at(0.5), at(1)], 8), q.side); return;
    }
    const p = panel(b.s[q.s], q.L, q.R, q.t ?? 1); if (!p) return;
    place(b, q.m ?? 'shell', p.skin, q.s, q.side); place(b, b.f.lit ? 'lit' : 'dark', p.seam, q.s, q.side);
  });
}
const boost = (b: Build, step: number) => { for (const g of b.f.boost[step]) glow(b, b.s[g.s], g.path, g.w ?? 1.1, g.side, g.s); };

/** what one mark adds, built round the ship's own origin: the shape of it, and the fine work that draws up close */
export interface MarkParts { far: [DMat, THREE.BufferGeometry][]; near: [DMat, THREE.BufferGeometry][] }
const NOTHING: MarkParts = { far: [], near: [] };
const made = new Map<string, MarkParts>(), surfaces = new Map<ShipKind, Record<string, Surf>>();
/** What `mark` of a part line adds to a hull (built once, then kept); nothing for a mark that doesn't show. `hull`: the
 *  pieces of the bare hull, in their order (pieces() in shipMesh.ts). */
export function markParts(kind: ShipKind, cat: PartCategory, mark: number, hull: () => THREE.BufferGeometry[]): MarkParts {
  const step = SHOWS[cat].indexOf(mark); if (step < 0) return NOTHING;
  const key = `${kind}:${cat}:${mark}`, hit = made.get(key); if (hit) return hit;
  let s = surfaces.get(kind); if (!s) surfaces.set(kind, s = FITS[kind].surfs(hull()));
  const b = new Build(FITS[kind], s);
  if (cat === 'engine') ENGINE[step](b); else if (cat === 'thrusters') THRUSTERS[step](b); else if (cat === 'armor') armour(b, step); else boost(b, step);
  const out = { far: b.far.merged(), near: b.near.merged() }; made.set(key, out);
  return out;
}

/** a mark just fitted: shown going on (the Garage) */
export interface Fresh { cat: PartCategory; mark: number }

/** everything the marks on a ship add to it, merged per material; the mark just bought (`fresh`) on its own, if it shows */
export function upgradeParts(kind: ShipKind, marks: Marks, hull: () => THREE.BufferGeometry[], fresh?: Fresh): { all: MarkParts; fresh: MarkParts | null } {
  const far = new Map<DMat, THREE.BufferGeometry[]>(), near = new Map<DMat, THREE.BufferGeometry[]>();
  let extra: MarkParts | null = null;
  for (const cat of Object.keys(marks) as PartCategory[]) for (const m of SHOWS[cat]) {
    if (m > marks[cat]) break;
    const p = markParts(kind, cat, m, hull);
    if (fresh && fresh.cat === cat && fresh.mark === m) { extra = p; continue; }
    for (const [from, to] of [[p.far, far], [p.near, near]] as const) for (const [mat, g] of from) { const l = to.get(mat); if (l) l.push(g); else to.set(mat, [g]); }
  }
  const merge = (m: Map<DMat, THREE.BufferGeometry[]>) => [...m].map(([mat, l]): [DMat, THREE.BufferGeometry] => { const g = mergeAll(l.map(q => q.clone()))!; g.computeBoundingSphere(); return [mat, g]; });
  return { all: { far: merge(far), near: merge(near) }, fresh: extra };
}
