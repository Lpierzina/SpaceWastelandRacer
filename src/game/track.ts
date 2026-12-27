import { CatmullRomCurve3, Vector3 } from 'three';
import type { RouteDef, SectionKind, SectionTheme, TitanDef, TrackDef } from '../data/trackTypes';
import { rng } from '../core/rng';

export interface Gate { index: number; s: number; cx: number; cy: number }
/** half-width of the mostly-clear lane around the racing line */
const CORRIDOR = 13;
/** share of debris placed in the racing lane (the rest frames it) */
const ON_LINE = 0.14, ON_LINE_SHARDS = 0.22;
/** The flight zone is wide open (free flight), so debris is spread through all of it: more pieces than the
 *  racing lane alone would need, with the same number sitting right on the line. */
const SPREAD = 0.6;
/** Tube radius the gate weave and lane layout were first designed for; wider tracks scale them up. */
const BASE_RADIUS = 44;

export type ObstacleKind = 'chunk' | 'plate' | 'girder' | 'bucket';
export interface Obstacle {
  id: number; s: number; x: number; y: number; r: number; kind: ObstacleKind;
  small: boolean; ax: number; ay: number; freq: number; phase: number; spin: number;
  /** collision-only piece of a larger shape (e.g. a cannon barrel); drawn by the shape, not as debris */
  hidden?: boolean;
  /** pieces of one shape share a group: one hit / one near miss per shape */
  group?: number;
  /** only solid while its pulse is on (Crossfire laser beams, crusher jaws) */
  pulse?: Pulse;
  /** rides a conveyor line across the tube (Ore Line buckets): position comes from the line, not x / y */
  belt?: Belt;
  /** turns with a blast door about the tube's axis: (x, y) is where it sits when the door's angle is 0 */
  door?: Door;
  /** a name stone in the Hall of Names (Thrask Minor): drawn by the hall, not as debris */
  stone?: boolean;
  /** rides a crane load (Halcyon Yards): (x, y) is its offset from the load's centre */
  gantry?: Gantry;
  /** part of a welding beam (Halcyon Yards): x is the distance along the beam from the arm's mount */
  weld?: WeldArm;
  /** a hull too big to move (the Veil Heart's wreck slabs): a Ram Charge doesn't smash it or shrug it off */
  massive?: boolean;
  /** a battle echo (the Veil Heart): a ghost of a shot fired twelve years ago, replayed after each Heart pulse from the
   *  second lap on. Solid only while it fires (see Track.echoLive), `echo` seconds after the pulse */
  echo?: number;
}
/**
 * The Veil Heart. Node 0's light at the centre of the battlefield pulses on a cycle: it charges for `warn` seconds (the
 * HUD counts it down), then fires. The cycle quickens each lap (`periods`, by lap). A pulse sweeps the Pulse Corridor
 * (anyone in that route takes it, unless out of phase), slams the Heart Orbit's inner lane and shoves everyone in the
 * well outward, and from the second lap on wakes the battle's echoes. On the final lap, past `wake` (the end of the
 * Battle Line), the Heart wakes for good: a great pulse, a surge for the racer, and every pulse after hits harder.
 */
export const HEART = { periods: [15, 12, 9], on: 0.7, warn: 3, first: 9, damage: 24, speedKeep: 0.62, knock: 60, wakeMul: 1.35,
  surge: 70, surgeCap: 1.4 };
/** The Heart Orbit's gravity well: the pull toward the Heart (units/s^2), the inner lane (share of the radius toward the Heart) and its shortcut */
export const WELL = { pull: 55, lane: 0.38, mult: 1.3, shove: 50, sling: 0.55 };
/** A wreck spar to hook (the Veil Heart): the Tow Hook catches one when no rival is in range. (x, y): where it slings you past */
export interface Anchor { id: number; s: number; x: number; y: number; ax: number; ay: number }
/** The championship salvage (relics) by the spars: worth this much */
export const RELIC = { value: 300, magnet: 1.25 };
/** A wreck slab (the Veil Heart): a broken hull section reaching in from the wall, too big to ram */
export interface WreckSlab { id: number; s: number; angle: number; depth: number; half: number; thick: number; fleet: 'coalition' | 'thrask' }
/**
 * Halcyon Yards' Gantry Gauntlet: a crane load (an engine block or a hull section) hanging at height y in the
 * cross-section at s, swung from side to side along the gantry rail: its centre is at x = span * sin(2PI (t + phase) / period),
 * half-size w x h, and two hoist cables run up from it to the rail. Dive just under one as it passes: a DIVE.
 */
export interface Gantry { id: number; s: number; y: number; span: number; w: number; h: number; period: number; phase: number; load: 'engine' | 'hull' }
/** Diving under a crane load: how far below it still counts, the speed kick (capped at `cap` x top speed), boost and the works bonus */
export const DIVE = { depth: 30, kick: 45, cap: 1.25, boost: 0.12, credits: 120 };
/**
 * A welding arm on the tube wall at `angle` (the Welding Storm). While its pulse is on it welds: a beam from the mount
 * across the tube, sweeping either side of the middle by `sweep` (aim = angle + PI + sweep * sin(speed * t + phase)).
 */
export interface WeldArm { id: number; s: number; angle: number; sweep: number; speed: number; phase: number; pulse: Pulse }
/** A newly built engine on test (Engine Test Row): its nozzle at (x, y) at s fires a plasma lane `len` down the track while its pulse is on. */
export interface TestEngine { id: number; s: number; x: number; y: number; len: number; pulse: Pulse }
/**
 * Plasma lanes: the core (radius `core`) burns (hull per second, before armour), slows and throws you out; the edge
 * band (from core to core + edge) carries you (`mult` x the track per unit flown). Riding the edge for `ride` seconds
 * of one firing is an EXHAUST RIDE: a kick, boost and the works bonus. The lane's front reaches its end `ignite` seconds in.
 */
export const PLASMA = { core: 12, edge: 13, heat: 55, slow: 0.4, push: 150, mult: 1.22, ride: 0.5, kick: 40, cap: 1.3, boost: 0.15, credits: 150, ignite: 0.35 };
/**
 * The Launch Corridor: a warship leaving its dock over the last stretch of the lap. Each cycle a new hull rolls in
 * (`open`: its belly high over the corridor), then it lowers onto the launch rails and the side clamps close
 * (`close`), holds (`shut`), and lifts away (`lift`). Its belly is a ceiling, the clamps are walls. Cross the final
 * checkpoint at the end of the corridor while the belly is still above `beat` (x radius): BEAT THE LAUNCH.
 */
export interface Launch { id: number; s0: number; s1: number; phase: number }
export const LAUNCH = { open: 6.5, close: 4.5, shut: 2.5, lift: 2.5, high: 0.72, low: -0.06, narrow: 0.44, wide: 1.25, beat: 0.3, kick: 70, cap: 1.35, boost: 0.25, credits: 600, crush: 28 };
export type LaunchStage = 'open' | 'closing' | 'shut' | 'lift';
export interface LaunchState { stage: LaunchStage; ceil: number; half: number; left: number; u: number; cycle: number }
/**
 * A blast door across the tube (Hangar Run): a disc with one wide opening and a hub in the middle, turning about the
 * tube's axis. Fly through the opening. Its angle (the opening's direction) is `phase + speed * time`.
 */
export interface Door { id: number; s: number; speed: number; phase: number; open: number; hub: number;
  /** Crown Rings: no hub, an iris in the middle instead. A ship whose centre is within `iris` of the axis threads it while
   *  it's open (an INNER RING shortcut); the iris is shut while `irisPulse` is on. */
  iris?: number; irisPulse?: Pulse }
/** A bulkhead frame across a 'ribs' route (Cinder Crown's spine): solid over the route's sector except one hole, centre (x, y). */
export interface Bulkhead { id: number; fork: number; route: number; s: number; x: number; y: number; r: number }
/**
 * Solar Flare Alley: every `pulse.period` the star flares. It warns for `pulse.warn` seconds, then a wave of heat
 * sweeps down the alley from s0 to s1 (FLARE.band long). A ship it catches out of the shade burns: hull and speed.
 * The sun is at `angle` in the cross-section (0 = +x, right).
 */
export interface Flare { id: number; s0: number; s1: number; angle: number; pulse: Pulse }
/** An armour plate on the sunward side of the alley: a slab at distance d toward the sun, half-width `half`, from s0 to s1. Behind it is shade. */
export interface CoverPlate { id: number; s0: number; s1: number; angle: number; d: number; half: number }
/** Flare heat (hull per second out of the shade, before armour), speed lost per second, the wave's length and speed; Scrap Comets take half. */
export const FLARE = { heat: 60, slow: 0.45, band: 420, sweep: 1500, scrapShield: 0.5, plateThick: 3 };
/**
 * The Silent Choir: one of the wing's interceptors. Parked in the Final Formation they are solid wrecks (a body and two
 * wings, rolled by `roll`); the rest are guns on the tube wall (see LockGun). `serial`: CH-01 to CH-40, without K-7's 07.
 */
export interface Interceptor { id: number; serial: number; s: number; x: number; y: number; roll: number; gun?: number }
/**
 * A gun that locks on (the Killing Gallery, and the Dead Command Straight, where they fire in concert): on the tube wall
 * at `angle`, at s. Each cycle it picks a racer arriving while it fires (Echo Drones first: it hears their harmony band),
 * sweeps a red targeting line onto them, locks (the aim freezes) and fires down the line. The race keeps its aim: Race.gunLocks.
 */
export interface LockGun { id: number; s: number; angle: number; pulse: Pulse; volley: boolean; serial: number }
/**
 * Locks: beam half-width, hull damage (before armour; x `drone` on an Echo Drone), speed kept and knock on a hit, how fast
 * the aim swings (rad/s), and the share of the warning after which the aim freezes. An EMP jams guns within `jamRange`.
 */
export const LOCK = { width: 3.2, damage: 30, drone: 1.5, speedKeep: 0.74, knock: 30, turn: 2.6, freeze: 0.55, jamRange: 420, jamTime: 3.4 };
/**
 * The Choir Rings: a carrier-wave channel down the middle of the tube, radius CHOIR.r. Inside it a ship is carried
 * (`mult` x the track per unit flown: a shortcut), but every `pulse.period` a pulse runs back down the channel toward
 * the racers (from s1 to s0, `band` long, at `sweep`): caught in the channel by one, it's a hit.
 */
export interface ChoirChannel { id: number; s0: number; s1: number; r: number; pulse: Pulse; rings: number[] }
export const CHOIR = { r: 22, mult: 1.4, sweep: 1600, band: 150, damage: 16, speedKeep: 0.7, ride: 0.6 };
/** Threading a Crown Ring's iris: speed kick (up to `cap` x top speed) and boost */
export const IRIS = { kick: 55, cap: 1.3, boost: 0.15 };
/**
 * A tractor emitter on the tube wall (Tractor Field): while it's on, it drags ships toward the wall at `angle`,
 * strongest level with it and fading over `reach` either side. It hums for `warn` seconds before it locks on.
 */
export interface Tractor { id: number; s: number; angle: number; reach: number; pulse: Pulse }
/** A conveyor line across the tube: the line { n*c + d*t } in the cross-section at s; its buckets run along it, wrapping. */
export interface Belt { angle: number; c: number; halfLen: number; speed: number; offset: number }
/** A crusher across the tube (Crusher Gates): two jaws close on a slot along the line { n*c + d*t }, half-width `gap`. */
export interface Crusher { id: number; s: number; angle: number; c: number; gap: number; pulse: Pulse }
/** A repeating on/off cycle: on for `on` seconds out of every `period`, announced by a `warn`-second charge-up. */
export interface Pulse { period: number; on: number; warn: number; phase: number }
/** A laser beam fired across the tube (Crossfire): the line { n*c + d*t } in the cross-section at s, solid while its pulse is on. */
export interface Beam { id: number; s: number; angle: number; c: number; halfLen: number; radius: number; pulse: Pulse }
/** A cannon barrel lying across the tube: the straight line { n*c + d*t } in the (x, y) cross-section at distance s. */
export interface Barrel { id: number; s: number; angle: number; c: number; halfLen: number; radius: number }
export interface TitanPlacement { def: TitanDef; s: number }
export type PickupKind = 'salvage' | 'boostPad' | 'blackBox' | 'relic';
export interface Pickup { id: number; kind: PickupKind; s: number; x: number; y: number; tag?: string }
export interface Section { kind: SectionKind; name: string; s0: number; s1: number; theme?: SectionTheme }
/** One way through a fork: the sector of the cross-section between two divider walls, from angle a0 to a1 (a1 > a0). */
export interface Route extends RouteDef { index: number; a0: number; a1: number; mid: number }
/**
 * A fork (Thrask Minor): divider walls run from a central column out to the tube wall, from s0 to s1, splitting the
 * tube into routes. Pick one at the noses (where the walls start: hitting one head-on is a crash); once in, the walls
 * keep you there until they end.
 */
export interface Fork { id: number; name: string; s0: number; s1: number; routes: Route[]; dividers: number[] }
/** Fork geometry and rules: divider half-width, central column radius, drag and hull squeeze in thick air (the Skim). */
export const FORK = { wall: 5, hub: 12, heavyDrag: 0.2, heavyDrain: 3 };
const TAU = Math.PI * 2;
/** an angle brought into [base, base + 2PI) */
const angleFrom = (a: number, base: number) => base + ((((a - base) % TAU) + TAU) % TAU);
/**
 * A bend worth calling out, for the HUD's corner callouts and the chevron boards on the outside wall.
 * `dx, dy`: which way it turns in the cross-section (unit vector, +x right, +y up). `turn`: total turn, radians.
 * `level`: 1 easy, 2 medium, 3 hard.
 */
export interface Bend { s0: number; s1: number; dx: number; dy: number; turn: number; peak: number; level: 1 | 2 | 3 }

/** How bends are graded: curvature that starts a bend, and the total turn / peak curvature for each level. */
export const BENDS = { start: 0.0011, minTurn: 0.2, mediumTurn: 0.48, hardTurn: 0.95, mediumPeak: 0.0026, hardPeak: 0.004 };

const UP = new Vector3(0, 1, 0);
const clampN = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Tractor Field: peak pull toward the emitter (units/s^2, before the ship's armour) */
export const TRACTOR = { pull: 150 };
/** Ash Storm wind: steady push plus gusts on top (units/s^2, before the ship's armour) */
export const STORM = { base: 55, gust: 70 };
/** how hard the storm pushes a ship, by armour: heavy hulls are pushed less */
export const gustScale = (armor: number) => Math.max(0.45, Math.min(1.2, 1.25 - armor * 0.065));

/**
 * A closed racing tube. Everything in the race lives in track-local coordinates:
 *   s = distance along the centerline, x = lateral offset (right), y = vertical offset (up).
 * This keeps the flight model simple and stable while the world can curve and climb freely.
 */
export class Track {
  readonly def: TrackDef;
  readonly length: number;
  readonly step = 2;
  readonly count: number;
  private P: Float32Array; private T: Float32Array; private N: Float32Array; private B: Float32Array;
  /** The centreline, x y z for each of the `count` samples, `step` apart (for clearance checks: read it, never write it). */
  get centreline(): Float32Array { return this.P; }
  /** how fast the centerline turns, per unit of s: [toward right, toward up] (rad per unit) */
  private K: Float32Array;
  private kOut: [number, number] = [0, 0];
  private tTable: Float32Array; private dTable: Float32Array;
  readonly sections: Section[] = [];
  readonly gates: Gate[] = [];
  readonly obstacles: Obstacle[] = [];
  readonly pickups: Pickup[] = [];
  readonly barrels: Barrel[] = [];
  readonly beams: Beam[] = [];
  readonly crushers: Crusher[] = [];
  readonly doors: Door[] = [];
  readonly tractors: Tractor[] = [];
  /** forks (Thrask Minor), in order along the lap */
  readonly forks: Fork[] = [];
  /** Cinder Crown Forge: bulkhead frames in the spine routes, solar flares and their cover plates */
  readonly bulkheads: Bulkhead[] = [];
  readonly flares: Flare[] = [];
  readonly plates: CoverPlate[] = [];
  /** The Silent Choir: the 39 interceptors, the guns among them, the carrier-wave channel */
  readonly interceptors: Interceptor[] = [];
  readonly guns: LockGun[] = [];
  readonly choirs: ChoirChannel[] = [];
  /** Halcyon Yards: crane loads, welding arms, engines on test, the launch corridor */
  readonly gantries: Gantry[] = [];
  readonly welds: WeldArm[] = [];
  readonly engines: TestEngine[] = [];
  readonly launches: Launch[] = [];
  /** The Veil Heart: spars to hook, wreck slabs too big to ram, the echo beams (one entry per beam), and where the Heart wakes on the final lap */
  readonly anchors: Anchor[] = [];
  readonly slabs: WreckSlab[] = [];
  readonly echoes: Beam[] = [];
  wakeS = -1;
  private heartPos: Vector3 | null = null;
  private pullOut: [number, number] = [0, 0];
  /** bends to call out, in order along the lap */
  readonly bends: Bend[] = [];
  /** Ore Line conveyors (one entry per line; its buckets are obstacles with `belt` set to it) */
  readonly conveyors: (Belt & { s: number })[] = [];
  readonly titans: TitanPlacement[] = [];
  readonly centroid = new Vector3();

  constructor(def: TrackDef) {
    this.def = def;
    const curve = new CatmullRomCurve3(def.points.map(p => new Vector3(...p)), true, 'centripetal');
    // dense t-uniform sampling -> cumulative distance
    const M = 8000; const tT = new Float32Array(M + 1), dT = new Float32Array(M + 1);
    const a = new Vector3(), b = new Vector3();
    curve.getPoint(0, a); let acc = 0;
    for (let i = 1; i <= M; i++) { curve.getPoint(i / M, b); acc += b.distanceTo(a); tT[i] = i / M; dT[i] = acc; a.copy(b); }
    this.tTable = tT; this.dTable = dT; this.length = acc;
    this.count = Math.floor(acc / this.step);
    const n = this.count;
    this.P = new Float32Array(n * 3); this.T = new Float32Array(n * 3); this.N = new Float32Array(n * 3); this.B = new Float32Array(n * 3);
    const p = new Vector3();
    for (let i = 0; i < n; i++) { curve.getPoint(this.tAtDist(i * this.step), p); this.P.set([p.x, p.y, p.z], i * 3); this.centroid.add(p); }
    this.centroid.multiplyScalar(1 / n);
    const t = new Vector3(), nn = new Vector3(), bb = new Vector3();
    for (let i = 0; i < n; i++) {
      const i0 = ((i - 2) % n + n) % n, i1 = (i + 2) % n;
      t.set(this.P[i1 * 3] - this.P[i0 * 3], this.P[i1 * 3 + 1] - this.P[i0 * 3 + 1], this.P[i1 * 3 + 2] - this.P[i0 * 3 + 2]).normalize();
      nn.crossVectors(t, UP).normalize();        // right
      bb.crossVectors(nn, t).normalize();        // up
      this.T.set([t.x, t.y, t.z], i * 3); this.N.set([nn.x, nn.y, nn.z], i * 3); this.B.set([bb.x, bb.y, bb.z], i * 3);
    }
    // curvature: change of the tangent over +-20 units, split into its right / up parts
    this.K = new Float32Array(n * 2);
    const kw = 10, T = this.T, N = this.N, B = this.B;
    for (let i = 0; i < n; i++) {
      const a = ((i + kw) % n) * 3, b = ((i - kw) % n + n) % n * 3, inv = 1 / (2 * kw * this.step);
      const dx = (T[a] - T[b]) * inv, dy = (T[a + 1] - T[b + 1]) * inv, dz = (T[a + 2] - T[b + 2]) * inv;
      this.K[i * 2] = dx * N[i * 3] + dy * N[i * 3 + 1] + dz * N[i * 3 + 2];
      this.K[i * 2 + 1] = dx * B[i * 3] + dy * B[i * 3 + 1] + dz * B[i * 3 + 2];
    }
    const pts = def.points.length;
    for (const sd of def.sections) {
      const sec: Section = { kind: sd.kind, name: sd.name, theme: sd.theme, s0: this.distAtIndex(sd.from, pts), s1: this.distAtIndex(sd.to, pts) };
      this.sections.push(sec);
      if (sd.kind === 'fork' && sd.routes?.length) {
        const n = sd.routes.length, split = sd.split ?? 0, w = TAU / n;
        this.forks.push({ id: this.forks.length, name: sd.name, s0: sec.s0, s1: sec.s1,
          dividers: sd.routes.map((_, i) => split + i * w),
          routes: sd.routes.map((r, i) => ({ ...r, index: i, a0: split + i * w, a1: split + (i + 1) * w, mid: split + (i + 0.5) * w })) });
      }
    }
    for (const t of def.titans ?? []) this.titans.push({ def: t, s: this.distAtIndex(t.at, pts) });
    if (def.heart) this.heartPos = new Vector3(...def.heart);
    this.findBends();
    this.generate();
  }

  private tAtDist(d: number): number {
    const D = this.dTable; let lo = 0, hi = D.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (D[m] < d) lo = m; else hi = m; }
    const f = (d - D[lo]) / Math.max(1e-6, D[hi] - D[lo]);
    return this.tTable[lo] + (this.tTable[hi] - this.tTable[lo]) * f;
  }
  private distAtIndex(i: number, pts: number): number {
    const t = i / pts, k = Math.min(this.tTable.length - 1, Math.round(t * (this.tTable.length - 1)));
    return this.dTable[k];
  }

  wrap(s: number): number { const L = this.length; return ((s % L) + L) % L; }
  /** signed shortest distance from a to b along the loop */
  delta(a: number, b: number): number { let d = this.wrap(b) - this.wrap(a); const L = this.length; if (d > L / 2) d -= L; if (d < -L / 2) d += L; return d; }

  private lerpInto(arr: Float32Array, s: number, out: Vector3): Vector3 {
    const f = this.wrap(s) / this.step, i = Math.floor(f) % this.count, j = (i + 1) % this.count, k = f - Math.floor(f);
    return out.set(arr[i * 3] + (arr[j * 3] - arr[i * 3]) * k, arr[i * 3 + 1] + (arr[j * 3 + 1] - arr[i * 3 + 1]) * k, arr[i * 3 + 2] + (arr[j * 3 + 2] - arr[i * 3 + 2]) * k);
  }
  pointAt(s: number, out: Vector3) { return this.lerpInto(this.P, s, out); }
  tangentAt(s: number, out: Vector3) { return this.lerpInto(this.T, s, out).normalize(); }
  rightAt(s: number, out: Vector3) { return this.lerpInto(this.N, s, out).normalize(); }
  upAt(s: number, out: Vector3) { return this.lerpInto(this.B, s, out).normalize(); }

  /** Curvature at s: [kx, ky], rad per unit of s, positive = the track bends right / up. The tuple is reused. */
  curveAt(s: number): [number, number] {
    const f = this.wrap(s) / this.step, i = Math.floor(f) % this.count, j = (i + 1) % this.count, k = f - Math.floor(f), K = this.K;
    this.kOut[0] = K[i * 2] + (K[j * 2] - K[i * 2]) * k; this.kOut[1] = K[i * 2 + 1] + (K[j * 2 + 1] - K[i * 2 + 1]) * k;
    return this.kOut;
  }

  private static tmpR = new Vector3(); private static tmpU = new Vector3();
  toWorld(s: number, x: number, y: number, out: Vector3): Vector3 {
    this.pointAt(s, out);
    const r = this.rightAt(s, Track.tmpR), u = this.upAt(s, Track.tmpU);
    return out.addScaledVector(r, x).addScaledVector(u, y);
  }

  private clearGrid: Map<string, number[]> | null = null;
  private static readonly CLEAR_CELL = 128;
  /**
   * How far a world point is from the centreline, anywhere round the lap (to within a unit or two): set dressing uses
   * it to stay out of the tube, which ships may fly anywhere inside. Looks no further than `within` (returns `within`
   * when nothing is closer), which keeps it quick for the small things placed near the track by the thousand.
   */
  clearance(p: Vector3, within = Infinity): number {
    const P = this.P, n = this.count, C = Track.CLEAR_CELL;
    let best = within * within;
    if (within > C * 3) { // big things: every sample
      for (let i = 0; i < n; i++) { const dx = p.x - P[i * 3], dy = p.y - P[i * 3 + 1], dz = p.z - P[i * 3 + 2], d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; }
      return Math.sqrt(best);
    }
    if (!this.clearGrid) {
      const g = new Map<string, number[]>();
      for (let i = 0; i < n; i++) {
        const k = `${Math.floor(P[i * 3] / C)},${Math.floor(P[i * 3 + 1] / C)},${Math.floor(P[i * 3 + 2] / C)}`;
        let a = g.get(k); if (!a) g.set(k, a = []); a.push(i);
      }
      this.clearGrid = g;
    }
    const cx = Math.floor(p.x / C), cy = Math.floor(p.y / C), cz = Math.floor(p.z / C), m = Math.ceil(within / C);
    for (let a = -m; a <= m; a++) for (let b = -m; b <= m; b++) for (let c = -m; c <= m; c++) {
      const l = this.clearGrid.get(`${cx + a},${cy + b},${cz + c}`); if (!l) continue;
      for (const i of l) { const dx = p.x - P[i * 3], dy = p.y - P[i * 3 + 1], dz = p.z - P[i * 3 + 2], d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; }
    }
    return Math.sqrt(best);
  }

  sectionAt(s: number): Section | null {
    const w = this.wrap(s);
    for (const sec of this.sections) if (w >= sec.s0 && w <= sec.s1) return sec;
    return null;
  }

  /** The fork whose walls are around s, if any. */
  forkAt(s: number): Fork | null {
    if (!this.forks.length) return null;
    const w = this.wrap(s);
    for (const f of this.forks) if (w >= f.s0 && w <= f.s1) return f;
    return null;
  }
  /** The next fork from s (one you are in counts, with a negative distance), within `range`. */
  nextFork(s: number, range: number): { fork: Fork; dist: number } | null {
    for (const f of this.forks) { const d = this.delta(s, f.s0); if (d > -(f.s1 - f.s0) && d < range) return { fork: f, dist: d }; }
    return null;
  }
  /** Which route of a fork the point (x, y) of the cross-section is in. */
  static routeAt(f: Fork, x: number, y: number): Route {
    const a = angleFrom(Math.atan2(y, x), f.dividers[0]);
    return f.routes[Math.min(f.routes.length - 1, Math.floor((a - f.dividers[0]) / (TAU / f.routes.length)))];
  }
  /** A point well inside a route, at radius rr and angle a, pulled into the route's sector away from its walls. */
  static intoRoute(rt: Route, x: number, y: number, R: number): [number, number] {
    const rr = clampN(Math.hypot(x, y), FORK.hub + 12, R - 12);
    const m = (FORK.wall + 9) / rr, a = clampN(angleFrom(Math.atan2(y, x), rt.mid - Math.PI), rt.a0 + m, rt.a1 - m);
    return [Math.cos(a) * rr, Math.sin(a) * rr];
  }

  /**
   * Walk the lap and collect the bends: runs where the curvature is above BENDS.start, split where the direction
   * flips (an S-bend is two bends), graded by how far they turn and how sharp they get. Gentle ones are dropped.
   */
  private findBends() {
    const ds = 10, n = Math.ceil(this.length / ds);
    type Run = { s0: number; s1: number; sx: number; sy: number; turn: number; peak: number };
    const runs: Run[] = [];
    let cur: Run | null = null;
    const close = () => { if (cur) runs.push(cur); cur = null; };
    for (let i = 0; i <= n; i++) {
      const s = i * ds, [kx, ky] = this.curveAt(s), k = Math.hypot(kx, ky);
      if (k < BENDS.start) { close(); continue; }
      const c = cur as Run | null;
      if (c && (c.sx * kx + c.sy * ky) < 0) close(); // the direction flipped: a new bend
      if (!cur) cur = { s0: s, s1: s, sx: 0, sy: 0, turn: 0, peak: 0 };
      const r = cur as Run; r.s1 = s; r.sx += kx * ds; r.sy += ky * ds; r.turn += k * ds; r.peak = Math.max(r.peak, k);
    }
    close();
    // a bend that runs over the start line is one bend
    if (runs.length > 1 && runs[0].s0 === 0 && runs[runs.length - 1].s1 >= n * ds - ds) {
      const a = runs.pop()!, b = runs[0];
      if (a.sx * b.sx + a.sy * b.sy > 0) { b.s0 = a.s0 - this.length; b.sx += a.sx; b.sy += a.sy; b.turn += a.turn; b.peak = Math.max(a.peak, b.peak); }
      else runs.push(a);
    }
    for (const r of runs) {
      if (r.turn < BENDS.minTurn && r.peak < BENDS.mediumPeak) continue;
      const len = Math.hypot(r.sx, r.sy) || 1;
      const level = r.turn >= BENDS.hardTurn || r.peak >= BENDS.hardPeak ? 3 : r.turn >= BENDS.mediumTurn || r.peak >= BENDS.mediumPeak ? 2 : 1;
      this.bends.push({ s0: this.wrap(r.s0), s1: this.wrap(r.s1), dx: r.sx / len, dy: r.sy / len, turn: r.turn, peak: r.peak, level });
    }
    this.bends.sort((a, b) => a.s0 - b.s0);
  }

  /**
   * The next bend from s (one you are in counts, until you are past its middle), with how far away it starts
   * (negative: you are in it). Null if none starts within `range`.
   */
  nextBend(s: number, range: number): { bend: Bend; dist: number } | null {
    let best: { bend: Bend; dist: number } | null = null;
    for (const b of this.bends) {
      const len = this.delta(b.s0, b.s1), d = this.delta(s, b.s0);
      if (d < -len * 0.5 || d > range) continue;
      if (!best || d < best.dist) best = { bend: b, dist: d };
    }
    return best;
  }

  /** turning amount ahead (0 = straight, ~1 = hairpin) */
  curvature(s: number, ahead = 160): number {
    const a = this.tangentAt(s, Track.tmpR), b = this.tangentAt(s + ahead, Track.tmpU);
    return 1 - Math.max(-1, Math.min(1, a.dot(b)));
  }

  /** +1 if positive lateral x points toward the loop's infield at s */
  innerSign(s: number): number {
    const p = this.pointAt(s, new Vector3()), r = this.rightAt(s, new Vector3());
    return r.dot(this.centroid.clone().sub(p)) > 0 ? 1 : -1;
  }

  /** Where the racing line (the gate centres) sits in the cross-section at s. It weaves across the whole flight zone. */
  gateOffset(s: number, inTunnel: boolean): [number, number] {
    const k = this.def.radius / BASE_RADIUS;
    if (inTunnel) return [Math.sin(s * 0.004) * 10 * (k - 1), 0];
    // reactor: the line leans to the infield, so the gates cover both the safe side and the hot shortcut lane
    const kind = this.sectionAt(s)?.kind;
    if (kind === 'reactor') return [this.innerSign(s) * this.def.radius * 0.2, 0];
    // the Choir Rings: the gates run outside the carrier channel (the channel is the gamble)
    // the launch corridor: the line runs low, along the launch rails, under the warship's belly
    if (kind === 'launch') return [Math.sin(s * 0.0018) * 14 * k, -this.def.radius * 0.45];
    if (kind === 'choir') { const a = Math.PI / 2 + Math.sin(s * 0.0024) * 1.1, r = this.def.radius * 0.56; return [Math.cos(a) * r, Math.sin(a) * r]; }
    return [(Math.sin(s * 0.0021) * 13 + Math.sin(s * 0.0007) * 6) * k, Math.cos(s * 0.0016) * 9 * k];
  }

  /** where a pulse is in its cycle: on = solid now; charge 0..1 while it powers up for the next shot */
  static pulseState(p: Pulse, time: number): { on: boolean; charge: number; u: number } {
    const u = (((time + p.phase) % p.period) + p.period) % p.period;
    return { on: u < p.on, charge: u > p.period - p.warn ? (u - (p.period - p.warn)) / p.warn : 0, u };
  }
  static solid(o: Obstacle, time: number) { return !o.pulse || Track.pulseState(o.pulse, time).on; }

  obstaclePos(o: Obstacle, time: number): [number, number] {
    const b = o.belt;
    if (b) {
      const span = b.halfLen * 2, t = ((((b.offset + time * b.speed) % span) + span) % span) - b.halfLen;
      return [-Math.sin(b.angle) * b.c + Math.cos(b.angle) * t, Math.cos(b.angle) * b.c + Math.sin(b.angle) * t];
    }
    if (o.gantry) return [Track.gantryX(o.gantry, time) + o.x, o.gantry.y + o.y];
    if (o.weld) { const w = o.weld, R = this.def.radius + 4, a = Track.weldAim(w, time); return [Math.cos(w.angle) * R + Math.cos(a) * o.x, Math.sin(w.angle) * R + Math.sin(a) * o.x]; }
    if (o.door) { const a = Track.doorAngle(o.door, time), c = Math.cos(a), sn = Math.sin(a); return [o.x * c - o.y * sn, o.x * sn + o.y * c]; }
    return [o.x + o.ax * Math.sin(time * o.freq + o.phase), o.y + o.ay * Math.cos(time * o.freq * 0.8 + o.phase)];
  }

  /** which way a blast door's opening points at `time` (radians in the cross-section, 0 = +x) */
  static doorAngle(d: Door, time: number) { return d.phase + d.speed * time; }
  /** where a crane load's centre is across the tube at `time` */
  static gantryX(g: Gantry, time: number) { return g.span * Math.sin(2 * Math.PI * (time + g.phase) / g.period); }
  /** which way a welding beam points at `time` (radians in the cross-section) */
  static weldAim(w: WeldArm, time: number) { return w.angle + Math.PI + w.sweep * Math.sin(w.speed * time + w.phase); }
  /** where a welding arm is mounted in the cross-section */
  weldMount(w: WeldArm): [number, number] { const r = this.def.radius + 4; return [Math.cos(w.angle) * r, Math.sin(w.angle) * r]; }

  /** The next crane load from s within `range` (one you are level with counts), or null. */
  nextGantry(s: number, range: number): { g: Gantry; dist: number } | null {
    for (const g of this.gantries) { const k = this.delta(s, g.s); if (k > -4 && k < range) return { g, dist: k }; }
    return null;
  }
  /** The next welding arm from s within `range`, or null. */
  nextWeld(s: number, range: number): { w: WeldArm; dist: number } | null {
    for (const w of this.welds) { const k = this.delta(s, w.s); if (k > -4 && k < range) return { w, dist: k }; }
    return null;
  }
  /** Distance from (x, y) to a welding beam's line at `time`. */
  weldMiss(w: WeldArm, time: number, x: number, y: number): number {
    const [ox, oy] = this.weldMount(w), a = Track.weldAim(w, time);
    return Math.abs(Math.cos(a) * (y - oy) - Math.sin(a) * (x - ox));
  }
  /**
   * The plasma lanes at (s, x, y): the engine whose lane covers s (fired, and its front past s), and whether the point
   * is in its core or edge band. Null when no lane is near.
   */
  plasmaAt(s: number, x: number, y: number, time: number): { e: TestEngine; zone: 'core' | 'edge' } | null {
    if (!this.engines.length) return null;
    const w = this.wrap(s);
    for (const e of this.engines) {
      const d = w - e.s; if (d < 0 || d > e.len) continue;
      if (!Track.plasmaReach(e, time, d)) continue;
      const r = Math.hypot(x - e.x, y - e.y);
      if (r < PLASMA.core) return { e, zone: 'core' };
      if (r < PLASMA.core + PLASMA.edge) return { e, zone: 'edge' };
    }
    return null;
  }
  /** Is an engine's lane lit at distance d past its nozzle (it's firing and its front has got that far)? */
  static plasmaReach(e: TestEngine, time: number, d: number) {
    const st = Track.pulseState(e.pulse, time); if (!st.on) return false;
    return d <= e.len * Math.min(1, st.u / PLASMA.ignite);
  }
  /** The engines whose lanes run past s (for the HUD and the AI). */
  enginesAt(s: number, ahead = 0): TestEngine[] {
    const w = this.wrap(s); return this.engines.filter(e => { const d = w - e.s; return d > -ahead && d < e.len; });
  }

  /** The launch corridor's cycle at `time`: its stage, the warship's belly height and the clamps' half-width (x radius), seconds left in the stage. */
  static launchState(l: Launch, time: number): LaunchState {
    const L = LAUNCH, P = L.open + L.close + L.shut + L.lift, t = time + l.phase, cycle = Math.floor(t / P), u = t - cycle * P;
    if (u < L.open) return { stage: 'open', ceil: L.high, half: L.wide, left: L.open - u, u, cycle };
    if (u < L.open + L.close) { const f = (u - L.open) / L.close, e = f * f * (3 - 2 * f); return { stage: 'closing', ceil: L.high + (L.low - L.high) * e, half: L.wide + (L.narrow - L.wide) * e, left: L.open + L.close - u, u, cycle }; }
    if (u < L.open + L.close + L.shut) return { stage: 'shut', ceil: L.low, half: L.narrow, left: L.open + L.close + L.shut - u, u, cycle };
    const f = (u - L.open - L.close - L.shut) / L.lift;
    return { stage: 'lift', ceil: L.low + (1.6 - L.low) * f * f, half: L.narrow + (L.wide - L.narrow) * f, left: P - u, u, cycle };
  }
  /** Seconds into a launch cycle when the belly drops below LAUNCH.beat: the last moment to beat the launch. */
  static readonly launchDeadline = (() => {
    const e = (LAUNCH.high - LAUNCH.beat) / (LAUNCH.high - LAUNCH.low); let lo = 0, hi = 1;
    for (let i = 0; i < 30; i++) { const f = (lo + hi) / 2; if (f * f * (3 - 2 * f) < e) lo = f; else hi = f; }
    return LAUNCH.open + lo * LAUNCH.close;
  })();
  /** The launch corridor at s (with `before` units of run-in), or null. */
  launchAt(s: number, before = 0): Launch | null {
    const w = this.wrap(s);
    for (const l of this.launches) if (w >= l.s0 - before && w <= l.s1) return l;
    return null;
  }

  /** The Heart's pulse cycle for a racer on lap `lap` (0-based): it quickens each lap. */
  static heartPulse(lap: number): Pulse {
    const period = HEART.periods[Math.max(0, Math.min(HEART.periods.length - 1, lap))];
    return { period, on: HEART.on, warn: HEART.warn, phase: period - HEART.first }; // the first pulse comes HEART.first seconds in
  }
  /** The Heart's state for a racer on lap `lap`: firing now, the warning charge (0..1), seconds to the next pulse, and which pulse this is. */
  static heartState(lap: number, time: number): { on: boolean; charge: number; next: number; cycle: number } {
    const p = Track.heartPulse(lap), st = Track.pulseState(p, time);
    return { on: st.on, charge: st.charge, next: p.period - st.u, cycle: Math.floor((time + p.phase) / p.period) };
  }
  /** Is a battle echo firing now, for a racer on lap `lap`? (Echoes only replay from the second lap.) */
  static echoLive(o: Obstacle, lap: number, time: number): boolean {
    return o.echo !== undefined && Track.echoOn(o.echo, lap, time);
  }
  /** Is an echo `delay` seconds behind the Heart's pulse firing now, for a racer on lap `lap`? */
  static echoOn(delay: number, lap: number, time: number): boolean {
    if (lap < 1) return false;
    const h = Track.heartPulse(lap); return Track.pulseState({ period: h.period, on: 1.0, warn: 1.3, phase: h.phase - delay }, time).on;
  }
  /** The warning charge (0..1) of an echo about to fire, for the renderer and the HUD. */
  static echoCharge(o: Obstacle | Beam, lap: number, time: number): number {
    const d = 'echo' in o ? (o as Obstacle).echo ?? 0 : 'pulse' in o && o.pulse ? -o.pulse.phase : 0; // a beam keeps its delay as -phase
    if (lap < 1) return 0;
    const h = Track.heartPulse(lap); return Track.pulseState({ period: h.period, on: 1.0, warn: 1.3, phase: h.phase - d }, time).charge;
  }
  /** Unit direction toward the Heart in the cross-section at s ([0, 0] on a track without one). The tuple is reused. */
  heartDir(s: number): [number, number] {
    const out = this.hdOut; out[0] = out[1] = 0;
    if (!this.heartPos) return out;
    const p = this.pointAt(s, Track.tmpH).sub(this.heartPos).multiplyScalar(-1), r = this.rightAt(s, Track.tmpR), u = this.upAt(s, Track.tmpU);
    const x = p.dot(r), y = p.dot(u), m = Math.hypot(x, y) || 1; out[0] = x / m; out[1] = y / m;
    return out;
  }
  private hdOut: [number, number] = [0, 0];
  private static tmpH = new Vector3();
  /** The next wreck spar ahead of s, between `min` and `max` along the track, or null. */
  nextAnchor(s: number, min: number, max: number): { a: Anchor; dist: number } | null {
    for (const a of this.anchors) { const d = this.delta(s, a.s); if (d > min && d < max) return { a, dist: d }; }
    return null;
  }

  /** The next blast door from s within `range` (for the AI and the HUD), or null. */
  nextDoor(s: number, range: number): { door: Door; dist: number } | null {
    for (const d of this.doors) { const k = this.delta(s, d.s); if (k > -2 && k < range) return { door: d, dist: k }; }
    return null;
  }

  /** The ideal line (K-7's Ghost Line) at s: smoothly from each gate's centre to the next one's, across the tunnel. */
  lineAt(s: number): [number, number] {
    const w = this.wrap(s), G = this.gates; let i = G.findIndex(g => g.s > w); if (i < 0) i = 0;
    const g1 = G[i], g0 = G[(i - 1 + G.length) % G.length], span = this.delta(g0.s, g1.s);
    const f = span > 0 ? clampN(this.delta(g0.s, w) / span, 0, 1) : 0, e = f * f * (3 - 2 * f);
    return [g0.cx + (g1.cx - g0.cx) * e, g0.cy + (g1.cy - g0.cy) * e];
  }

  /** The next bulkhead frame in a fork route from s within `range`, or null. */
  nextBulkhead(s: number, range: number, fork: number, route: number): { bh: Bulkhead; dist: number } | null {
    for (const b of this.bulkheads) { if (b.fork !== fork || b.route !== route) continue; const k = this.delta(s, b.s); if (k > -2 && k < range) return { bh: b, dist: k }; }
    return null;
  }

  /** The flare over the alley at s, if any: whether the heat wave is on s right now, the warning charge (0..1) before the next, and where the wave front is. */
  flareAt(s: number, time: number): { flare: Flare; hot: boolean; charge: number; front: number; on: boolean } | null {
    if (!this.flares.length) return null;
    const w = this.wrap(s);
    for (const f of this.flares) {
      if (w < f.s0 - 400 || w > f.s1) continue;
      const st = Track.pulseState(f.pulse, time), front = st.on ? f.s0 + (f.s1 - f.s0 + FLARE.band) * (st.u / f.pulse.on) : -1e9;
      return { flare: f, on: st.on, charge: st.charge, front, hot: st.on && w >= f.s0 && w <= front && w >= front - FLARE.band };
    }
    return null;
  }
  /** Is (x, y) at s behind a cover plate (out of the flare)? */
  shaded(s: number, x: number, y: number): boolean {
    const w = this.wrap(s);
    for (const p of this.plates) {
      if (w < p.s0 - 4 || w > p.s1 + 4) continue;
      const c = Math.cos(p.angle), sn = Math.sin(p.angle), along = x * c + y * sn, perp = -x * sn + y * c;
      if (along < p.d - FLARE.plateThick && Math.abs(perp) < p.half) return true;
    }
    return false;
  }

  /** The next lock gun from s within `range` (one you are level with counts), or null. */
  nextGun(s: number, range: number): { gun: LockGun; dist: number } | null {
    for (const g of this.guns) { const k = this.delta(s, g.s); if (k > -2 && k < range) return { gun: g, dist: k }; }
    return null;
  }
  /** Where a lock gun sits in the cross-section (on the wall). */
  gunMount(g: LockGun): [number, number] { const r = this.def.radius + 2; return [Math.cos(g.angle) * r, Math.sin(g.angle) * r]; }
  /** Distance from (x, y) to a gun's line of fire along aim angle `aim` (radians in the cross-section). */
  gunMiss(g: LockGun, aim: number, x: number, y: number): number {
    const [ox, oy] = this.gunMount(g);
    return Math.abs(Math.cos(aim) * (y - oy) - Math.sin(aim) * (x - ox));
  }
  /**
   * The Choir Rings at s: whether the section is here, and the pulse: running now (`on`), its warning charge, and the
   * stretch it covers [hot0, hot1] (empty when it isn't running). Null outside the channel's section.
   */
  choirAt(s: number, time: number): { ch: ChoirChannel; on: boolean; charge: number; hot0: number; hot1: number; front: number } | null {
    if (!this.choirs.length) return null;
    const w = this.wrap(s);
    for (const ch of this.choirs) {
      if (w < ch.s0 - 500 || w > ch.s1) continue;
      const st = Track.pulseState(ch.pulse, time), len = ch.s1 - ch.s0;
      const front = st.on ? ch.s1 - (len + CHOIR.band) * (st.u / ch.pulse.on) : 1e9;
      return { ch, on: st.on, charge: st.charge, front, hot0: front, hot1: st.on ? front + CHOIR.band : -1e9 };
    }
    return null;
  }

  /**
   * Tractor Field: the pull on a ship at (s, x, y): an acceleration toward the emitters that are locked on, fading
   * with distance along the track. Zero outside tractor sections. The tuple is reused.
   */
  pull(s: number, x: number, y: number, time: number): [number, number] {
    const out = this.pullOut; out[0] = out[1] = 0;
    if (!this.tractors.length || this.sectionAt(s)?.kind !== 'tractor') return out;
    const R = this.def.radius;
    for (const t of this.tractors) {
      const dz = this.delta(s, t.s); if (Math.abs(dz) > t.reach || !Track.pulseState(t.pulse, time).on) continue;
      const f = Math.cos(dz / t.reach * Math.PI / 2) ** 2;
      const ex = Math.cos(t.angle) * (R + 10) - x, ey = Math.sin(t.angle) * (R + 10) - y, d = Math.hypot(ex, ey) || 1;
      out[0] += ex / d * TRACTOR.pull * f; out[1] += ey / d * TRACTOR.pull * f;
    }
    return out;
  }

  /**
   * Ash Storm wind at s: a sideways push (acceleration, units/s^2) that swings around and gusts.
   * Zero outside storm sections; it builds up over the first and last stretch of the storm.
   */
  gust(s: number, time: number): [number, number] {
    const sec = this.sectionAt(s); if (sec?.kind !== 'storm') return [0, 0];
    const w = this.wrap(s), ramp = Math.min(1, (w - sec.s0) / 150, (sec.s1 - w) / 150);
    const a = 1.3 * Math.sin(time * 0.21 + w * 0.0011) + 0.7 * Math.sin(time * 0.53 + 1.7);
    const m = (STORM.base + STORM.gust * (0.5 + 0.5 * Math.sin(time * 1.1 + w * 0.0035)) ** 2) * Math.max(0, ramp);
    return [Math.cos(a) * m, Math.sin(a) * m * 0.45];
  }

  /** Obstacles whose s lies within [s-range, s+range] (handles wrap). Fills `out`. */
  obstaclesNear(s: number, range: number, out: Obstacle[]): Obstacle[] {
    out.length = 0;
    const O = this.obstacles, L = this.length;
    const scan = (a: number, b: number) => {
      let lo = 0, hi = O.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (O[m].s < a) lo = m + 1; else hi = m; }
      for (let i = lo; i < O.length && O[i].s <= b; i++) out.push(O[i]);
    };
    const w = this.wrap(s), a = w - range, b = w + range;
    scan(Math.max(0, a), Math.min(L, b));
    if (a < 0) scan(L + a, L);
    if (b > L) scan(0, b - L);
    return out;
  }

  private generate() {
    const R = this.def.radius, rand = rng(this.def.seed), L = this.length, k = R / BASE_RADIUS;
    // gates
    const nG = Math.round(L / this.def.gateSpacing);
    for (let i = 0; i < nG; i++) {
      const s = (i + 0.5) * L / nG; const tun = this.sectionAt(s)?.kind === 'tunnel';
      const [cx, cy] = this.gateOffset(s, tun); this.gates.push({ index: i, s, cx, cy });
    }
    if (this.forks.length) { // no gates in a fork or close either side (pick your route; get back to the line after)
      const keep = this.gates.filter(g => !this.forks.some(f => { const d = this.delta(f.s0, g.s); return d > -220 && d < f.s1 - f.s0 + 300; }));
      this.gates.length = 0; keep.forEach((g, i) => this.gates.push({ ...g, index: i }));
    }
    const nearGate = (s: number, d: number) => this.gates.some(g => Math.abs(this.delta(g.s, s)) < d);
    // Halcyon Yards' machines first (loose debris keeps out of the plasma lanes); the Veil Heart's wrecks likewise
    let id = this.generateYards(rand, nearGate, 0);
    id = this.generateVeil(rand, nearGate, id);
    // obstacles inside the tube
    for (let s = 320; s < L - 120;) {
      const kind = this.sectionAt(s)?.kind;
      const theme = this.sectionAt(s)?.theme;
      const dense = kind === 'shards' ? (theme === 'plating' ? 52 : theme === 'tailings' ? 34 : 40) : kind === 'tunnel' ? (theme === 'conveyor' ? 210 : 150)
        : kind === 'ionRail' ? 260 : kind === 'veil' || kind === 'storm' ? 95 : kind === 'gunDeck' ? 320 : kind === 'crossfire' ? 240 : kind === 'crusher' ? 260 : kind === 'doors' ? 300 : kind === 'tractor' ? 150 : kind === 'rings' ? 330 : kind === 'flare' ? 190 : kind === 'heart' ? 280
        : kind === 'formation' ? 150 : kind === 'gallery' ? 95 : kind === 'cathedral' ? 120 : kind === 'choir' ? 130 : kind === 'volley' ? 150
        : kind === 'gantry' ? 150 : kind === 'weld' ? 120 : kind === 'engines' ? 150 : kind === 'launch' ? 400
        : kind === 'wreckfield' ? 46 : kind === 'defense' ? 120 : kind === 'well' ? 170 : kind === 'firstShot' ? 230 : 110;
      s += dense * SPREAD * (0.6 + rand() * 0.8);
      if (nearGate(s, 30)) continue;
      if (this.forks.length && this.nextFork(s, 60)) continue; // forks lay out their own routes
      // the tailings are crushed ore: lots of small lumps (a Ram Plow eats them)
      const big = rand() < (theme === 'tailings' ? 0.1 : kind === 'shards' ? 0.25 : kind === 'wreckfield' ? 0.14 : 0.4);
      const r = big ? 6 + rand() * 4 : 2.6 + rand() * 2.8;
      // keep a readable racing line: most debris sits away from the gate line (the path between gates),
      // so the field frames your route instead of blocking it. Some pieces still sit on the line to dodge.
      const [lx, ly] = this.gateOffset(s, kind === 'tunnel');
      const onLine = rand() < (kind === 'shards' ? ON_LINE_SHARDS : ON_LINE) * SPREAD;
      let px = 0, py = 0;
      if (onLine) {
        // deliberately in the lane, offset to one side so there is always a way past
        const a = rand() * Math.PI * 2, d = (0.35 + rand() * 0.6) * CORRIDOR;
        px = lx + Math.cos(a) * d; py = ly + Math.sin(a) * d;
      } else {
        for (let tries = 0; tries < 6; tries++) {
          const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * (R - r - 4);
          px = Math.cos(a) * d; py = Math.sin(a) * d;
          if (Math.hypot(px - lx, py - ly) > CORRIDOR + r) break;
        }
      }
      const lim = R - r - 4, pr = Math.hypot(px, py); if (pr > lim) { px *= lim / pr; py *= lim / pr; }
      if (kind === 'choir' && Math.hypot(px, py) < CHOIR.r + r + 6) continue; // the carrier channel stays clear
      if (kind === 'launch') continue; // the launch corridor is the warship and its clamps: nothing loose in it
      if (kind === 'wreckfield' && this.slabs.some(w => Math.abs(this.delta(w.s, s)) < w.thick + r + 6)) continue; // not inside a wreck slab
      if (kind === 'engines' && this.engines.some(e => { const d = s - e.s; return d > -40 && d < e.len && Math.hypot(px - e.x, py - e.y) < PLASMA.core + PLASMA.edge + r; })) continue; // nor in a plasma lane
      const ang = Math.atan2(py, px), rad = Math.hypot(px, py);
      const drift = rand() < 0.25;
      const kr = rand(), plating = theme === 'plating' || theme === 'flak' || theme === 'spines' || this.def.theme === 'halcyon' || this.def.theme === 'veilHeart'; // (a shipyard's loose stuff is offcuts, not rock)
      this.obstacles.push({ id: id++, s, x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, r, small: r < 5.6,
        kind: plating ? (kr < 0.3 ? 'chunk' : kr < 0.75 ? 'plate' : 'girder') : kr < 0.62 ? 'chunk' : kr < 0.86 ? 'plate' : 'girder',
        ax: drift ? 3 + rand() * 6 : 0, ay: drift ? 2 + rand() * 4 : 0, freq: 0.3 + rand() * 0.6, phase: rand() * 6.28, spin: (rand() - 0.5) * 1.2 });
    }
    id = this.generateBarrels(rand, nearGate, id);
    id = this.generateBeams(rand, nearGate, id);
    id = this.generateCrushers(rand, nearGate, id);
    id = this.generateDoors(rand, nearGate, id);
    id = this.generateTractors(rand, nearGate, id);
    id = this.generateConveyors(rand, nearGate, id);
    id = this.generateFlares(rand, id);
    id = this.generateChoir(rand, nearGate, id);
    this.generateForks(rand, id);
    this.obstacles.sort((a, b) => a.s - b.s);
    // pickups
    let pid = 0;
    for (let s = 200; s < L - 100; s += 230 + rand() * 120) {
      const [gx, gy] = this.gateOffset(s, false);
      const pk = this.sectionAt(s)?.kind;
      if (pk === 'ionRail' || pk === 'volley' || pk === 'launch' || pk === 'firstShot' || (this.forks.length && this.nextFork(s, 60))) continue;
      const ox = (rand() - 0.5) * 50 * k, oy = (rand() - 0.5) * 30 * k;
      this.pickups.push({ id: pid++, kind: 'salvage', s, x: Math.max(-R + 10, Math.min(R - 10, gx + ox)), y: Math.max(-R + 10, Math.min(R - 10, gy + oy)) });
    }
    for (const sec of this.sections) {
      if (sec.kind === 'volley') for (let s = sec.s0 + 60; s < sec.s1; s += 140) this.pickups.push({ id: pid++, kind: 'boostPad', s, x: Math.sin(s * 0.008) * 16 * k, y: -8 });
      // the launch rails: pads along the bottom of the corridor, under the warship
      if (sec.kind === 'launch') for (let s = sec.s0 + 120; s < sec.s1 - 60; s += 260) this.pickups.push({ id: pid++, kind: 'boostPad', s, x: Math.sin(s * 0.0018) * 14 * k, y: -R * 0.62 });
      if (sec.kind === 'ionRail') for (let s = sec.s0 + 30; s < sec.s1; s += 70) this.pickups.push({ id: pid++, kind: 'boostPad', s, x: Math.sin(s * 0.01) * 12 * k, y: -6 });
      // First Shot Straight: pads down the line, home under the Heart's light
      if (sec.kind === 'firstShot') for (let s = sec.s0 + 150; s < sec.s1 - 80; s += 300) { const [gx, gy] = this.gateOffset(s, false); this.pickups.push({ id: pid++, kind: 'boostPad', s, x: gx, y: gy - 6 }); }
      if (sec.kind === 'tunnel' || sec.kind === 'heart' || sec.kind === 'cathedral') { // recorders hide in the enclosed sections (the Molten Heart's are salvage tags, the Cathedral's sister cores)
        const len = sec.s1 - sec.s0;
        [[0.25, -28, 20], [0.55, 30, -22], [0.82, -10, 32]].forEach(([f, x, y], i) =>
          this.pickups.push({ id: pid++, kind: 'blackBox', s: sec.s0 + len * f, x: x * k, y: y * k, tag: `${this.def.recorderTag}${i + 1}` }));
      }
    }
    pid = this.forkPickups(rand, pid);
    // the championship salvage: relics strung out past each wreck spar, on the line its hook slings you down
    for (const a of this.anchors) for (const ds of [50, 100, 150]) this.pickups.push({ id: pid++, kind: 'relic', s: a.s + ds, x: a.x, y: a.y });
    // a couple of boost pads on long straights elsewhere
    for (let s = 600; s < L; s += 2400) if (!this.sectionAt(s)) this.pickups.push({ id: pid++, kind: 'boostPad', s, x: 0, y: -8 });
    this.pickups.sort((a, b) => a.s - b.s);
  }

  /**
   * Gun Deck: giant cannon barrels lie across the tube. Each one blocks a band just off the racing line,
   * alternating sides, so the player weaves over / under them. Collision is a row of hidden spheres.
   */
  private generateBarrels(rand: () => number, nearGate: (s: number, d: number) => boolean, firstId: number) {
    const R = this.def.radius; let id = firstId, bid = 0, side = 1;
    const BARREL_R = 2.8; // collision spheres are radius / 0.8: they shrink by FLIGHT.obstacleHitScale (0.8)
    for (const sec of this.sections) {
      if (sec.kind !== 'gunDeck' && sec.kind !== 'cathedral') continue;
      const nave = sec.kind === 'cathedral'; // the Hollow Cathedral: the flagship's columns, standing across the nave
      for (let s = sec.s0 + (nave ? 140 : 60); s < sec.s1 - 40; s += nave ? 190 + rand() * 50 : 140 + rand() * 50) {
        if (nearGate(s, 28)) continue;
        const angle = nave ? Math.PI / 2 + (rand() - 0.5) * 0.6 : (rand() - 0.5) * 0.7, nx = -Math.sin(angle), ny = Math.cos(angle);
        const [lx, ly] = this.gateOffset(s, false);
        side = -side;
        const c = lx * nx + ly * ny + side * (nave ? 14 + rand() * 8 : 4.5 + rand() * 5.5); // off the racing line, alternating sides
        const halfLen = Math.sqrt(Math.max(0, R * R - c * c));
        const b: Barrel = { id: bid++, s, angle, c, halfLen, radius: nave ? 3.6 : BARREL_R };
        this.barrels.push(b);
        const group = 100000 + b.id;
        for (let t = -halfLen + 2; t <= halfLen - 2; t += 4) {
          this.obstacles.push({ id: id++, s, x: nx * c + Math.cos(angle) * t, y: ny * c + Math.sin(angle) * t, r: b.radius / 0.8, kind: 'girder', small: false,
            ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group });
        }
      }
    }
    return id;
  }

  /**
   * Crossfire: turbolaser beams from the battle cut across the tube. Each one charges up (glows) for a moment,
   * then fires for about a second, on its own rhythm. They cross the racing line, so you time it or dodge.
   * Collision is a row of hidden spheres that only count while the beam is on.
   */
  private generateBeams(rand: () => number, nearGate: (s: number, d: number) => boolean, firstId: number) {
    const R = this.def.radius; let id = firstId, bid = 0;
    const BEAM_R = 2.6, HIT_R = BEAM_R / 0.8;
    for (const sec of this.sections) {
      if (sec.kind !== 'crossfire' && sec.kind !== 'heart' && sec.kind !== 'cathedral') continue;
      const heart = sec.kind === 'heart'; // the Molten Heart: molten metal pours down across the tube, between the pistons
      const arc = sec.kind === 'cathedral'; // the Hollow Cathedral: discharges jump across the nave, short and sudden
      for (let s = sec.s0 + (heart ? 230 : arc ? 250 : 70); s < sec.s1 - 50; s += heart ? 280 + rand() * 60 : arc ? 140 + rand() * 50 : 165 + rand() * 70) {
        if (nearGate(s, 26) || (arc && this.barrels.some(b => Math.abs(b.s - s) < 40))) continue;
        const angle = heart ? Math.PI / 2 + (rand() - 0.5) * 0.5 : rand() * Math.PI, nx = -Math.sin(angle), ny = Math.cos(angle);
        const [lx, ly] = this.gateOffset(s, false);
        const c = lx * nx + ly * ny + (rand() - 0.5) * (arc ? 30 : 16); // across the racing line
        const halfLen = Math.sqrt(Math.max(0, R * R - c * c));
        const pulse: Pulse = arc ? { period: 1.9 + rand() * 0.7, on: 0.45 + rand() * 0.15, warn: 0.55, phase: rand() * 3 }
          : { period: 2.3 + rand() * 0.8, on: 0.85 + rand() * 0.3, warn: 0.75, phase: rand() * 3 };
        const b: Beam = { id: bid++, s, angle, c, halfLen, radius: BEAM_R, pulse };
        this.beams.push(b);
        const group = 200000 + b.id;
        for (let t = -halfLen + 2; t <= halfLen - 2; t += 4) {
          this.obstacles.push({ id: id++, s, x: nx * c + Math.cos(angle) * t, y: ny * c + Math.sin(angle) * t, r: HIT_R, kind: 'girder', small: false,
            ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group, pulse });
        }
      }
    }
    return id;
  }

  /**
   * Crusher Gates: ore crushers straddle the tube. Every few seconds the two jaws slam shut on a narrow slot
   * near the racing line, then open again: line up with the slot or time the gap. Collision is a grid of hidden
   * spheres filling the tube outside the slot, solid only while the jaws are shut (a Ram Charge bursts through).
   */
  private generateCrushers(rand: () => number, nearGate: (s: number, d: number) => boolean, firstId: number) {
    const R = this.def.radius; let id = firstId, cid = 0;
    const HIT_R = 5, STEP = 8, FREE = 18; // sphere rows start FREE from the slot centre: the ship's centre has ~10 either side
    for (const sec of this.sections) {
      if (sec.kind !== 'crusher' && sec.kind !== 'heart') continue;
      const heart = sec.kind === 'heart'; // the Molten Heart's pistons: fewer, with a pour between each pair
      for (let s = sec.s0 + 80; s < sec.s1 - 60; s += heart ? 280 + rand() * 60 : 150 + rand() * 50) {
        while (nearGate(s, 55)) s += 20; // never right on a gate ring
        if (s >= sec.s1 - 60) break;
        const angle = (cid % 3 === 0 ? 0 : cid % 3 === 1 ? Math.PI / 2 : (rand() < 0.5 ? 1 : -1) * Math.PI / 4) + (rand() - 0.5) * 0.3;
        const nx = -Math.sin(angle), ny = Math.cos(angle), dx = Math.cos(angle), dy = Math.sin(angle);
        const [lx, ly] = this.gateOffset(s, false);
        const c = lx * nx + ly * ny + (rand() - 0.5) * 10;
        const pulse: Pulse = { period: 3.0 + rand() * 0.6, on: 0.95 + rand() * 0.25, warn: 0.85, phase: rand() * 3 };
        const cr: Crusher = { id: cid++, s, angle, c, gap: FREE - 2, pulse };
        this.crushers.push(cr);
        const group = 300000 + cr.id;
        for (const side of [1, -1]) for (let w = c + side * FREE; Math.abs(w) < R + 4; w += side * STEP) {
          const half = Math.sqrt(Math.max(0, (R + 2) ** 2 - w * w));
          for (let t = -half; t <= half; t += STEP) this.obstacles.push({ id: id++, s, x: nx * w + dx * t, y: ny * w + dy * t, r: HIT_R, kind: 'girder', small: false,
            ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group, pulse });
        }
      }
    }
    return id;
  }

  /**
   * Hangar Run: blast doors turn across the tube, one after another, alternating direction. Each is a disc with a
   * hub in the middle and one wide opening; fly through the opening as it comes round. Collision is a polar grid of
   * hidden spheres over the closed part, turning with the door (a Ram Charge or Phase Dash goes straight through).
   */
  private generateDoors(rand: () => number, nearGate: (s: number, d: number) => boolean, firstId: number) {
    const R = this.def.radius; let id = firstId, did = 0, dir = 1;
    const HIT_R = 5, STEP = 7.5, OPEN = 1.15, HUB = 9;
    for (const sec of this.sections) {
      if (sec.kind === 'rings') { id = this.generateRings(rand, nearGate, sec, id); continue; }
      if (sec.kind !== 'doors') continue;
      for (let s = sec.s0 + 110; s < sec.s1 - 70; s += 230 + rand() * 60) {
        while (nearGate(s, 55)) s += 20;
        if (s >= sec.s1 - 70) break;
        dir = -dir;
        const door: Door = { id: did++, s, speed: dir * (0.45 + rand() * 0.25), phase: rand() * Math.PI * 2, open: OPEN, hub: HUB };
        this.doors.push(door);
        const group = 400000 + door.id;
        this.obstacles.push({ id: id++, s, x: 0, y: 0, r: HUB / 0.8, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group, door });
        for (let r = HUB + 7; r < R + 4; r += STEP) {
          const n = Math.ceil(2 * Math.PI * r / STEP);
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 - Math.PI;
            if (Math.abs(a) < OPEN) continue; // the opening (at angle 0 in the door's own frame)
            this.obstacles.push({ id: id++, s, x: Math.cos(a) * r, y: Math.sin(a) * r, r: HIT_R, kind: 'girder', small: false,
              ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group, door });
          }
        }
      }
    }
    return id;
  }

  /**
   * Crown Rings: enormous forge rings turn across the tube, one wide opening each, alternating direction. No hub: an
   * iris at the centre opens and shuts on its own rhythm, and threading it while it's open is the INNER RING shortcut.
   * Collision: a polar grid over the closed part (turning with the ring), and the iris's leaves while it's shut.
   */
  private generateRings(rand: () => number, nearGate: (s: number, d: number) => boolean, sec: Section, firstId: number) {
    const R = this.def.radius; let id = firstId, dir = this.doors.length % 2 ? -1 : 1;
    const HIT_R = 5, STEP = 7.5, OPEN = 1.2, IRIS_R = 16, INNER = IRIS_R + 8;
    for (let s = sec.s0 + 120; s < sec.s1 - 80; s += 300 + rand() * 70) {
      while (nearGate(s, 120)) s += 20; // room to line up after a gate
      if (s >= sec.s1 - 80) break;
      dir = -dir;
      const irisPulse: Pulse = { period: 3.4 + rand() * 0.6, on: 1.5, warn: 0.7, phase: rand() * 4 };
      const door: Door = { id: this.doors.length, s, speed: dir * (0.2 + rand() * 0.12), phase: rand() * Math.PI * 2, open: OPEN, hub: INNER, iris: IRIS_R, irisPulse };
      this.doors.push(door);
      const group = 400000 + door.id;
      for (let r = INNER; r < R + 4; r += STEP) {
        const n = Math.ceil(2 * Math.PI * r / STEP);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 - Math.PI;
          if (Math.abs(a) < OPEN) continue;
          this.obstacles.push({ id: id++, s, x: Math.cos(a) * r, y: Math.sin(a) * r, r: HIT_R, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group, door });
        }
        // the opening's two edges exactly where they are drawn (the grid's nearest cells can sit a few degrees short of them)
        for (const side of [-1, 1]) { const a = side * (OPEN + 0.8 * HIT_R / r); this.obstacles.push({ id: id++, s, x: Math.cos(a) * r, y: Math.sin(a) * r, r: HIT_R, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group, door }); }
      }
      // the iris's leaves: solid only while it is shut
      const leaf = (x: number, y: number, r: number) => this.obstacles.push({ id: id++, s, x, y, r, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group: group + 50000, door, pulse: irisPulse });
      leaf(0, 0, 9);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; leaf(Math.cos(a) * 13, Math.sin(a) * 13, 5); }
    }
    return id;
  }

  /**
   * Solar Flare Alley: the star flares on a rhythm and the heat sweeps down the alley. Armour plates stand on the
   * sunward side, one after another with gaps between; behind a plate is shade. A plate's front edge is solid, and
   * its faces are walls (see Race.plateWalls).
   */
  private generateFlares(rand: () => number, firstId: number) {
    const R = this.def.radius; let id = firstId;
    for (const sec of this.sections) {
      if (sec.kind !== 'flare') continue;
      const angle = 1.1, len = sec.s1 - sec.s0, on = (len + FLARE.band) / FLARE.sweep;
      const f: Flare = { id: this.flares.length, s0: sec.s0, s1: sec.s1, angle, pulse: { period: on + 4.2, on, warn: 1.8, phase: rand() * 3 } };
      this.flares.push(f);
      const d = R * 0.3, half = R * 0.42, c = Math.cos(angle), sn = Math.sin(angle);
      for (let s = sec.s0 + 50; s < sec.s1 - 80;) {
        const l = 110 + rand() * 40, p: CoverPlate = { id: this.plates.length, s0: s, s1: s + l, angle, d, half };
        this.plates.push(p);
        for (let t = -half; t <= half; t += 7) // the front edge
          this.obstacles.push({ id: id++, s: s + 1, x: c * d - sn * t, y: sn * d + c * t, r: 4, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group: 700000 + p.id });
        for (let t = d + 6; t < R; t += 6) // the bracket holding it up, out to the wall on the sunward side
          this.obstacles.push({ id: id++, s: s + l / 2, x: c * t, y: sn * t, r: 4.5, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group: 700000 + p.id });
        s += l + 100 + rand() * 60;
      }
    }
    return id;
  }

  /**
   * The Silent Choir. The Final Formation: six ranks of four parked interceptors across the tube, the gap between them
   * on the racing line. The Killing Gallery and the Dead Command Straight: the rest of the 39 as guns on the wall (the
   * straight's all share one rhythm: they fire in concert). The Choir Rings: the carrier channel and its rings.
   */
  private generateChoir(rand: () => number, nearGate: (s: number, d: number) => boolean, firstId: number) {
    const R = this.def.radius; let id = firstId;
    const serials = Array.from({ length: 40 }, (_, i) => i + 1).filter(n => n !== 7); // 39 of them: K-7 is not here
    let next = 0;
    for (const sec of this.sections) {
      if (sec.kind === 'formation') {
        const ranks = 6, step = (sec.s1 - sec.s0 - 200) / ranks;
        for (let k = 0; k < ranks; k++) {
          let s = sec.s0 + 120 + k * step; while (nearGate(s, 45)) s += 15;
          const [lx, ly] = this.gateOffset(s, false), rot = rand() * Math.PI * 2;
          for (let j = 0; j < 4; j++) {
            // four round the tube, kept off the line: the corridor runs through the gap
            let a = rot + j * Math.PI / 2 + (rand() - 0.5) * 0.4, rr = R * (0.42 + rand() * 0.28);
            let x = Math.cos(a) * rr, y = Math.sin(a) * rr;
            // one of each rank noses into the corridor (wings lying along it): the line weaves round it
            const gap = j === 0 ? 8 : 30, d = Math.hypot(x - lx, y - ly), ux = (x - lx) / (d || 1), uy = (y - ly) / (d || 1);
            if (d < gap || j === 0) { x = lx + ux * gap; y = ly + uy * gap; }
            const lim = R - 14, m = Math.hypot(x, y); if (m > lim) { x *= lim / m; y *= lim / m; }
            a = j === 0 ? Math.atan2(uy, ux) + Math.PI / 2 : rand() * Math.PI; // its roll: which way the wings lie
            const ic: Interceptor = { id: this.interceptors.length, serial: serials[next++], s: s + (rand() - 0.5) * 20, x, y, roll: a };
            this.interceptors.push(ic);
            const group = 900000 + ic.id, ca = Math.cos(a), sa = Math.sin(a);
            const part = (px: number, py: number, r: number) => this.obstacles.push({ id: id++, s: ic.s, x: px, y: py, r, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group });
            part(x, y, 6.5);
            for (const w of [-1, 1]) { part(x + ca * 9 * w, y + sa * 9 * w, 4); part(x + ca * 15 * w, y + sa * 15 * w, 3); }
            // nose to tail it is 32 long (a needle nose toward you, at ic.s - 18; engines at ic.s + 8 to + 15) and its wings
            // sweep back to the tail (tips at ic.s + 9 to + 12): spheres for the engines and along the swept wings, behind
            // the body, so none of it can be flown through (the body is still what you meet first)
            const along = (ds: number, px: number, py: number, r: number) => this.obstacles.push({ id: id++, s: ic.s + ds, x: px, y: py, r, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group });
            along(10, x, y, 4.6);
            for (const w of [-1, 1]) { along(8, x + ca * 9 * w, y + sa * 9 * w, 4); along(10, x + ca * 14 * w, y + sa * 14 * w, 3.4); }
          }
        }
      }
      if (sec.kind === 'defense') { // the Battle Line: both fleets' point-defence turrets, still on (an EMP jams them)
        const n = 7, len = sec.s1 - sec.s0; let side = rand() < 0.5 ? 1 : -1;
        for (let i = 0; i < n; i++) {
          let s = sec.s0 + (i + 0.5) * len / n; while (nearGate(s, 30)) s += 12;
          side = -side;
          const angle = (side > 0 ? 0 : Math.PI) + (rand() - 0.5) * 1.5;
          const g: LockGun = { id: this.guns.length, s, angle, pulse: { period: 2.8 + rand() * 0.6, on: 0.45, warn: 1.4, phase: rand() * 3 }, volley: false, serial: 100 + i };
          this.guns.push(g);
          this.obstacles.push({ id: id++, s, x: Math.cos(angle) * (R - 3), y: Math.sin(angle) * (R - 3), r: 6, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group: 950000 + g.id });
        }
      }
      if (sec.kind === 'gallery' || sec.kind === 'volley') {
        const volley = sec.kind === 'volley', n = volley ? 8 : 7, len = sec.s1 - sec.s0;
        // the straight's guns share one rhythm (Node 0 conducts); the gallery's each keep their own
        const concert: Pulse = { period: 4.0, on: 0.6, warn: 1.7, phase: rand() * 4 };
        let side = rand() < 0.5 ? 1 : -1;
        for (let i = 0; i < n; i++) {
          let s = sec.s0 + (i + (volley ? 0.7 : 0.5)) * len / (n + (volley ? 0.2 : 0)); while (nearGate(s, 30)) s += 12;
          side = -side;
          const angle = (side > 0 ? 0 : Math.PI) + (rand() - 0.5) * 1.4;
          const pulse: Pulse = volley ? concert : { period: 2.5 + rand() * 0.6, on: 0.45, warn: 1.3, phase: rand() * 3 };
          const g: LockGun = { id: this.guns.length, s, angle, pulse, volley, serial: serials[next++] };
          this.guns.push(g);
          this.interceptors.push({ id: this.interceptors.length, serial: g.serial, s, x: Math.cos(angle) * (R + 30), y: Math.sin(angle) * (R + 30), roll: angle + Math.PI / 2, gun: g.id });
          this.obstacles.push({ id: id++, s, x: Math.cos(angle) * (R - 3), y: Math.sin(angle) * (R - 3), r: 6, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group: 950000 + g.id });
        }
      }
      if (sec.kind === 'choir') {
        const len = sec.s1 - sec.s0, on = (len + CHOIR.band) / CHOIR.sweep;
        const rings: number[] = []; for (let s = sec.s0 + 40; s < sec.s1; s += 120) rings.push(s);
        this.choirs.push({ id: this.choirs.length, s0: sec.s0, s1: sec.s1, r: CHOIR.r, pulse: { period: on + 3.8, on, warn: 1.0, phase: rand() * 3 }, rings });
      }
    }
    return id;
  }

  /**
   * Halcyon Yards. The Gantry Gauntlet: crane loads hung just over the racing line, swung across the tube (collision: a
   * grid of hidden spheres over the load and a row up each hoist cable, all riding the load). The Welding Storm: arms on
   * the wall, each a row of hidden spheres down its beam, solid while it welds. Engine Test Row: engines in the tube,
   * their bodies solid, firing one after another down the row. The Launch Corridor: one launch cycle over the section.
   */
  private generateYards(rand: () => number, nearGate: (s: number, d: number) => boolean, firstId: number) {
    const R = this.def.radius; let id = firstId;
    const hidden = (s: number, x: number, y: number, r: number, group: number, extra: Partial<Obstacle> = {}): Obstacle =>
      ({ id: id++, s, x, y, r, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group, ...extra });
    for (const sec of this.sections) {
      if (sec.kind === 'gantry') {
        for (let s = sec.s0 + 140; s < sec.s1 - 80; s += 210 + rand() * 60) {
          while (nearGate(s, 40)) s += 15;
          if (s >= sec.s1 - 80) break;
          const [, ly] = this.gateOffset(s, false), engine = rand() < 0.6;
          const w = engine ? 22 : 34, h = engine ? 14 : 9;
          // hung so its underside is about level with the racing line: on the line you clip it, just under it you dive
          const y = clampN(ly + h - 4 + rand() * 10, -R * 0.3, R * 0.42);
          const g: Gantry = { id: this.gantries.length, s, y, span: R * (0.42 + rand() * 0.14), w, h, period: 4.6 + rand() * 1.8, phase: rand() * 6, load: engine ? 'engine' : 'hull' };
          this.gantries.push(g);
          const group = 1000000 + g.id;
          // the load is thick down the line too (an engine is round, a hull section 16 deep): layers before and after the middle one
          for (const ds of engine ? [-12, -8, 0, 8, 12] : [-4, 0, 4])
            for (let gx = -w + 4; gx <= w - 4 + 0.1; gx += (2 * w - 8) / Math.ceil((2 * w - 8) / 7)) for (let gy = -h + 4; gy <= h - 4 + 0.1; gy += Math.max(1, (2 * h - 8) / Math.ceil((2 * h - 8) / 7))) {
              if (engine && Math.abs(gy) > (Math.abs(ds) > 10 ? 4 : ds ? 8 : h)) continue; // the engine's round: thinner off its middle, out to its rim
              this.obstacles.push(hidden(s + ds, gx, gy, 5, group, { gantry: g }));
            }
          for (const cx of [-w * 0.6, w * 0.6]) for (let cy = h + 4; y + cy < R + 6; cy += 7) this.obstacles.push(hidden(s, cx, cy, 2.4, group, { gantry: g }));
        }
      }
      if (sec.kind === 'weld') {
        let side = rand() < 0.5 ? 1 : -1;
        for (let s = sec.s0 + 130; s < sec.s1 - 60; s += 150 + rand() * 50) {
          while (nearGate(s, 30)) s += 12;
          if (s >= sec.s1 - 60) break;
          side = -side;
          const angle = (side > 0 ? 0 : Math.PI) + (rand() - 0.5) * 1.6;
          const w: WeldArm = { id: this.welds.length, s, angle, sweep: 0.5 + rand() * 0.3, speed: 1.2 + rand() * 0.7, phase: rand() * 6,
            pulse: { period: 2.6 + rand() * 0.8, on: 1.3 + rand() * 0.3, warn: 0.7, phase: rand() * 3 } };
          this.welds.push(w);
          for (let t = 8; t < 2 * R + 4; t += 4) this.obstacles.push(hidden(s, t, 0, 2.6 / 0.8, 1100000 + w.id, { weld: w, pulse: w.pulse }));
        }
      }
      if (sec.kind === 'engines') {
        const len = sec.s1 - sec.s0, n = Math.max(4, Math.floor((len - 300) / 230));
        for (let i = 0; i < n; i++) {
          let s = sec.s0 + 110 + i * (len - 360) / Math.max(1, n - 1); while (nearGate(s, 30)) s += 12;
          const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * (0.7 + rand() * 0.5) + (i % 3 === 2 ? Math.PI : 0), rr = R * (0.5 + rand() * 0.12);
          const e: TestEngine = { id: this.engines.length, s, x: Math.cos(a) * rr, y: Math.sin(a) * rr, len: Math.min(430, sec.s1 + 120 - s),
            pulse: { period: 5.4, on: 2.4, warn: 1.1, phase: 5.4 - i * 0.6 } }; // they light in sequence down the row
          this.engines.push(e);
          // the engine: a body 46 long behind the nozzle and the bell in front; then its test stand's two struts out to the wall
          for (let ds = 8; ds >= -44; ds -= 8) this.obstacles.push(hidden(s + ds, e.x, e.y, 12, 1200000 + e.id));
          const er = Math.hypot(e.x, e.y), ux = e.x / er, uy = e.y / er;
          for (const ds of [-10, -36]) for (let r0 = er + 14; r0 < R; r0 += 6) this.obstacles.push(hidden(s + ds, ux * r0, uy * r0, 3, 1200000 + e.id));
        }
      }
      if (sec.kind === 'launch') this.launches.push({ id: this.launches.length, s0: sec.s0, s1: sec.s1, phase: rand() * 16 });
    }
    return id;
  }

  /**
   * The Veil Heart. Wreck fields: slabs of broken hull reaching in from the wall (a grid of hidden spheres, too big to ram),
   * and wreck spars to hook, each with the championship salvage strung out past it. The Battle Line and First Shot
   * Straight: echo beams, ghosts of the battle's shots that replay a moment after each Heart pulse (from the second lap),
   * rippling down the section. Where the Heart wakes: the end of the Battle Line.
   */
  private generateVeil(rand: () => number, nearGate: (s: number, d: number) => boolean, firstId: number) {
    if (this.def.theme !== 'veilHeart') return firstId;
    const R = this.def.radius; let id = firstId, eid = 0;
    const hidden = (s: number, x: number, y: number, r: number, group: number, extra: Partial<Obstacle> = {}): Obstacle =>
      ({ id: id++, s, x, y, r, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group, ...extra });
    for (const sec of this.sections) {
      if (sec.kind === 'wreckfield') {
        const fleet = sec.theme === 'thraskLine' ? 'thrask' : 'coalition';
        // slabs: a broken hull section from the wall, toward the line but never across it
        for (let s = sec.s0 + 200; s < sec.s1 - 120; s += 300 + rand() * 140) {
          while (nearGate(s, 40)) s += 15;
          if (s >= sec.s1 - 120) break;
          const [lx, ly] = this.gateOffset(s, false);
          const angle = Math.atan2(-ly, -lx) + (rand() - 0.5) * 2.2; // from the wall, mostly on the far side from the line
          const ux = Math.cos(angle), uy = Math.sin(angle), along = lx * ux + ly * uy;
          const depth = clampN(R - Math.max(along, -R) - CORRIDOR - 14, R * 0.25, R * 0.62), half = 22 + rand() * 16, thick = 10 + rand() * 8;
          const w: WreckSlab = { id: this.slabs.length, s, angle, depth, half, thick, fleet };
          this.slabs.push(w);
          const vx = -uy, vy = ux, group = 1300000 + w.id;
          for (let d = 4; d <= depth; d += 8) for (let t = -half + 4; t <= half - 4 + 0.1; t += 8) {
            const r0 = R - d, x = ux * r0 + vx * t, y = uy * r0 + vy * t; if (Math.hypot(x, y) > R + 2) continue;
            this.obstacles.push(hidden(s, x, y, 5.5, group, { massive: true }));
          }
        }
        // spars: on the line's far side, about half way out, clear of the slabs
        for (let s = sec.s0 + 340; s < sec.s1 - 260; s += 520 + rand() * 160) {
          const [lx, ly] = this.gateOffset(s, false), a = rand() * Math.PI * 2, rr = R * (0.38 + rand() * 0.16);
          let x = Math.cos(a) * rr, y = Math.sin(a) * rr;
          if (Math.hypot(x - lx, y - ly) < 24) { x = -x; y = -y; }
          if (this.slabs.some(w => Math.abs(this.delta(w.s, s)) < 220 && Math.abs(angleFrom(Math.atan2(y, x), w.angle - Math.PI) - w.angle) < 0.9)) continue;
          // the spar runs straight out of the nearest wall (when the tip was flipped across the line, so is the spar)
          const ux = x / rr, uy = y / rr, group = 1400000 + this.anchors.length;
          this.anchors.push({ id: this.anchors.length, s, x, y, ax: ux * (R + 6), ay: uy * (R + 6) });
          // the spar itself is solid from the wall in; the last stretch and the hook ring stay clear (a Tow Hook reels you at the tip)
          for (let r0 = R - 2; r0 > rr + 12; r0 -= 7) this.obstacles.push(hidden(s, ux * r0, uy * r0, 3.5, group));
        }
      }
      if (sec.kind === 'defense' || sec.kind === 'firstShot') {
        // the echoes: a shot every so often across the line, firing in a ripple away from the Heart
        const fs = sec.kind === 'firstShot', len = sec.s1 - sec.s0;
        for (let s = sec.s0 + 120, k = 0; s < sec.s1 - 80; s += (fs ? 190 : 260) + rand() * 80, k++) {
          if (nearGate(s, 26)) continue;
          const angle = rand() * Math.PI, nx = -Math.sin(angle), ny = Math.cos(angle);
          const [lx, ly] = this.gateOffset(s, false), c = lx * nx + ly * ny + (rand() - 0.5) * 24;
          const halfLen = Math.sqrt(Math.max(0, R * R - c * c)), delay = 0.9 + (s - sec.s0) / len * (fs ? 1.6 : 2.4);
          const b: Beam = { id: eid++, s, angle, c, halfLen, radius: 3, pulse: { period: 1, on: 1, warn: 1.3, phase: -delay } };
          this.echoes.push(b);
          for (let t = -halfLen + 2; t <= halfLen - 2; t += 4)
            this.obstacles.push(hidden(s, nx * c + Math.cos(angle) * t, ny * c + Math.sin(angle) * t, 3 / 0.8, 1400000 + b.id, { echo: delay }));
        }
        if (sec.kind === 'defense') this.wakeS = sec.s1;
      }
    }
    return id;
  }

  /**
   * Tractor Field: emitters on the tube wall lock on in turn and drag ships toward the wall, where loose cargo they
   * have already caught hangs in the beam. Each hums (charges) before it locks on. The emitter heads are solid.
   */
  private generateTractors(rand: () => number, nearGate: (s: number, d: number) => boolean, firstId: number) {
    const R = this.def.radius; let id = firstId, tid = 0, a = rand() * Math.PI * 2;
    for (const sec of this.sections) {
      if (sec.kind !== 'tractor') continue;
      for (let s = sec.s0 + 90; s < sec.s1 - 60; s += 190 + rand() * 60) {
        a += Math.PI * (0.65 + rand() * 0.7); // roughly the other side each time
        const pulse: Pulse = { period: 3.6 + rand() * 0.8, on: 1.7 + rand() * 0.4, warn: 0.9, phase: rand() * 4 };
        const t: Tractor = { id: tid++, s, angle: a, reach: 150, pulse };
        this.tractors.push(t);
        const group = 500000 + t.id;
        this.obstacles.push({ id: id++, s, x: Math.cos(a) * (R - 6), y: Math.sin(a) * (R - 6), r: 10, kind: 'girder', small: false,
          ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group });
        // cargo already caught in the beam, between the wall and the middle
        if (!nearGate(s, 20)) for (const [dr, ds, da] of [[24, -14, 0.25], [34, 12, -0.2]]) {
          const rr = R - dr, aa = a + da * (rand() + 0.5);
          this.obstacles.push({ id: id++, s: s + ds, x: Math.cos(aa) * rr, y: Math.sin(aa) * rr, r: 4.5 + rand() * 2.5, kind: rand() < 0.5 ? 'plate' : 'chunk', small: false,
            ax: 1.5, ay: 1.5, freq: 0.8, phase: rand() * 6, spin: (rand() - 0.5) * 2 });
        }
      }
    }
    return id;
  }

  /**
   * Ore Line: conveyor lines cross the tunnel, each carrying a few ore buckets from wall to wall.
   * The buckets are ordinary (visible, smashable) obstacles that move along their line.
   */
  private generateConveyors(rand: () => number, nearGate: (s: number, d: number) => boolean, firstId: number) {
    const R = this.def.radius; let id = firstId, dir = 1;
    for (const sec of this.sections) {
      if (sec.kind !== 'tunnel' || sec.theme !== 'conveyor') continue;
      for (let s = sec.s0 + 70; s < sec.s1 - 40; s += 95 + rand() * 40) {
        while (nearGate(s, 26)) s += 10;
        if (s >= sec.s1 - 40) break;
        const angle = (rand() - 0.5) * 0.9 + (rand() < 0.25 ? Math.PI / 2 : 0);
        const c = (rand() - 0.5) * 50, halfLen = Math.sqrt(Math.max(0, R * R - c * c)) + 6;
        dir = -dir;
        const belt: Belt & { s: number } = { s, angle, c, halfLen, speed: dir * (16 + rand() * 10), offset: 0 };
        this.conveyors.push(belt);
        const n = 3, o0 = rand() * halfLen * 2;
        for (let i = 0; i < n; i++) {
          const b: Belt = { ...belt, offset: o0 + i * halfLen * 2 / n };
          this.obstacles.push({ id: id++, s, x: 0, y: 0, r: 6.5, kind: 'bucket', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, belt: b });
        }
      }
    }
    return id;
  }

  /** A random point inside a route's sector, clear of its walls, for something of radius r. */
  private inRoute(rand: () => number, rt: Route, r: number, rMin = 0, rMax = 1): [number, number] {
    const R = this.def.radius, lo = FORK.hub + r + 6, hi = R - r - 5;
    const rr = lo + (hi - lo) * (rMin + (rMax - rMin) * rand()), m = Math.min(0.45 * (rt.a1 - rt.a0), (FORK.wall + r + 4) / rr);
    const a = rt.a0 + m + (rt.a1 - rt.a0 - 2 * m) * rand();
    return [Math.cos(a) * rr, Math.sin(a) * rr];
  }

  /**
   * Forks: the noses of the divider walls are solid (a row of hidden spheres along each wall where it starts), and
   * every route is laid out to its style: scrap runs packed with debris, swinging crane loads, drifting pods,
   * the statues of the Hall of Names, thick air with a little rock in it, or the clear long way round.
   */
  private generateForks(rand: () => number, firstId: number) {
    const R = this.def.radius; let id = firstId;
    const junk = (kind: ObstacleKind, s: number, x: number, y: number, r: number, drift = 0, freq = 0.5): Obstacle =>
      ({ id: id++, s, x, y, r, kind, small: r < 5.6, ax: drift, ay: drift * 0.7, freq, phase: rand() * 6.28, spin: (rand() - 0.5) * 1.2 });
    for (const f of this.forks) {
      const group = 600000 + f.id * 10;
      f.dividers.forEach((a, i) => {
        for (let r = FORK.hub; r < R + 2; r += 6) this.obstacles.push({ id: id++, s: f.s0 + 2, x: Math.cos(a) * r, y: Math.sin(a) * r, r: 5,
          kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group: group + i });
      });
      const a = f.s0 + 70, b = f.s1 - 50; // routes start clear of the noses
      for (const rt of f.routes) {
        switch (rt.style) {
          case 'scrap': // packed: something every few lengths, mostly small (a ram plow eats it), now and then a slab
            for (let s = a; s < b; s += 30 + rand() * 20) {
              const big = rand() < 0.2, r = big ? 6 + rand() * 3 : 2.8 + rand() * 2.6, [x, y] = this.inRoute(rand, rt, r);
              this.obstacles.push(junk(big ? (rand() < 0.5 ? 'plate' : 'girder') : 'chunk', s, x, y, r, rand() < 0.3 ? 3 + rand() * 4 : 0));
            }
            break;
          case 'crane': // crane loads swinging slowly across the alley
            for (let s = a + 40; s < b; s += 110 + rand() * 50) {
              const r = 7 + rand() * 2.5, [x, y] = this.inRoute(rand, rt, r + 14, 0.2, 0.8);
              this.obstacles.push(junk('girder', s, x, y, r, 8 + rand() * 4, 0.45 + rand() * 0.3));
            }
            break;
          case 'pods': // escape pods and cargo cans adrift, salvage between them
            for (let s = a; s < b; s += 70 + rand() * 40) {
              const r = 4 + rand() * 2, [x, y] = this.inRoute(rand, rt, r + 4);
              this.obstacles.push(junk(rand() < 0.6 ? 'bucket' : 'plate', s, x, y, r, 2 + rand() * 3, 0.3 + rand() * 0.3));
            }
            break;
          case 'hall': // the statues of the Hall of Names: a slalom down the middle of the hall
            for (let s = a + 60, k = 0; s < b; s += 150 + rand() * 30, k++) {
              const rr = FORK.hub + 18 + (k % 2 ? 0.55 : 0.15) * (R - FORK.hub - 30), m = (FORK.wall + 14) / rr;
              const ang = rt.a0 + m + (rt.a1 - rt.a0 - 2 * m) * (0.3 + 0.4 * rand());
              this.obstacles.push({ ...junk('girder', s, Math.cos(ang) * rr, Math.sin(ang) * rr, 8.5), small: false, spin: 0, hidden: true, stone: true }); // drawn as a name stone
            }
            break;
          case 'ribs': { // the titan's spine: bulkhead frames across the route, one hole in each, high then low
            // (Halcyon's Frame Gap: an unfinished battleship's hull frames, wider apart, with bigger gaps that wander less)
            const yard = this.def.theme === 'halcyon', gap = yard ? 260 : 190, hr = yard ? 25 : 20;
            for (let s = a + 60, k = 0; s < b - 30; s += gap + rand() * 50, k++) {
              const [hx, hy] = this.inRoute(rand, rt, hr + 6, k % 2 ? (yard ? 0.4 : 0.55) : 0.05, k % 2 ? 0.95 : (yard ? 0.6 : 0.45));
              const bh: Bulkhead = { id: this.bulkheads.length, fork: f.id, route: rt.index, s, x: hx, y: hy, r: hr };
              this.bulkheads.push(bh);
              const span = rt.a1 - rt.a0;
              for (let r = FORK.hub + 4; r < R + 4; r += 7.5) {
                const n = Math.ceil(span * r / 7.5);
                for (let i = 0; i <= n; i++) {
                  const ang = rt.a0 + span * i / n, x = Math.cos(ang) * r, y = Math.sin(ang) * r;
                  if (Math.hypot(x - hx, y - hy) < hr + 5) continue;
                  this.obstacles.push({ id: id++, s, x, y, r: 5, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group: 800000 + bh.id });
                }
              }
              // and a close ring round the hole itself, so its rim is solid all the way round (the grid alone leaves gaps)
              const nh = Math.ceil(2 * Math.PI * (hr + 5) / 5);
              for (let i = 0; i < nh; i++) {
                const a = i / nh * Math.PI * 2, x = hx + Math.cos(a) * (hr + 5), y = hy + Math.sin(a) * (hr + 5), r = Math.hypot(x, y);
                let ang = Math.atan2(y, x) - rt.a0; ang = ((ang % TAU) + TAU) % TAU;
                if (r > R + 4 || r < FORK.hub || ang > span) continue; // outside the route: the walls and the tube have it
                this.obstacles.push({ id: id++, s, x, y, r: 4, kind: 'girder', small: false, ax: 0, ay: 0, freq: 0, phase: 0, spin: 0, hidden: true, group: 800000 + bh.id });
              }
            }
            break;
          }
          case 'heavy': // thick air: a little rock, and the drag
            for (let s = a; s < b; s += 95 + rand() * 50) {
              const r = 3 + rand() * 4, [x, y] = this.inRoute(rand, rt, r);
              this.obstacles.push(junk('chunk', s, x, y, r));
            }
            break;
          case 'pulse': // the spoke at the Heart: clean (the pulse is the hazard), a ring of light every so often
            for (let s = a + 160; s < b; s += 420 + rand() * 120) {
              const r = 3 + rand() * 2, [x, y] = this.inRoute(rand, rt, r, 0.7, 1);
              this.obstacles.push(junk('chunk', s, x, y, r));
            }
            break;
          case 'clear': // the long way round: almost nothing in the way
            for (let s = a + 100; s < b; s += 300 + rand() * 120) {
              const r = 3 + rand() * 3, [x, y] = this.inRoute(rand, rt, r, 0.6, 1);
              this.obstacles.push(junk('chunk', s, x, y, r));
            }
            break;
        }
      }
    }
    return id;
  }

  /** Pickups in forks: boost pads down the clear routes, salvage along the pod line, a can or two in the others. */
  private forkPickups(rand: () => number, firstId: number) {
    let pid = firstId;
    for (const f of this.forks) for (const rt of f.routes) {
      const len = f.s1 - f.s0, at = (u: number) => f.s0 + len * u;
      const pt = (rr: number, du = 0): [number, number] => {
        const ang = rt.mid + du * (rt.a1 - rt.a0) * 0.25, rad = FORK.hub + rr * (this.def.radius - FORK.hub);
        return [Math.cos(ang) * rad, Math.sin(ang) * rad];
      };
      if (rt.style === 'clear') for (const u of [0.3, 0.7]) { const [x, y] = pt(0.5); this.pickups.push({ id: pid++, kind: 'boostPad', s: at(u), x, y }); }
      else if (rt.style === 'pods') for (let u = 0.12; u < 0.95; u += 0.11) { const [x, y] = pt(0.3 + rand() * 0.4, rand() - 0.5); this.pickups.push({ id: pid++, kind: 'salvage', s: at(u), x, y }); }
      else for (const u of [0.45, 0.8]) { const [x, y] = pt(0.5); this.pickups.push({ id: pid++, kind: 'salvage', s: at(u), x, y }); }
    }
    return pid;
  }
}
