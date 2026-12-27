/**
 * Ghosts: your best lap on a track at a race speed, flown again beside you as a see-through ship.
 *
 * A lap is recorded GHOST_HZ times a second from its start: where the ship is along the track (from that lap's start
 * line; the first lap starts behind it, on the grid), where it is in the cross-section, where the nose points and how
 * fast it is turning (for the bank), and whether the ship is out (destroyed, waiting to respawn). The last sample is the
 * moment it crossed the line. The game keeps one ghost per track and race speed, the same split as the Steam
 * leaderboards, in a file of its own (not in the save): see GhostBook.
 */
import type { Race, Ship } from './race';
import type { ShipKind } from '../data/racers';

/** samples a second (one in six of the 120 Hz sim steps) */
export const GHOST_HZ = 20;
const FILE_VERSION = 1;
const KINDS: readonly ShipKind[] = ['scrap', 'phantom', 'hauler', 'drone', 'bomber', 'junky'];
/** quantization of the 16-bit channels: cross-section in 1/50 unit, angles in 1/10000 rad, turn rate in 1/1000 rad/s */
const QX = 50, QA = 10000, QT = 1000;

/** one lap, decoded */
export interface GhostLap {
  /** the lap time, s */
  time: number;
  racer: string; ship: ShipKind; color: string;
  /** the track's length when it was flown: a ghost from a track that has changed since is dropped */
  len: number;
  /** when it was flown (ms since 1970), against the file's reset time */
  at: number;
  /** per sample: progress from the lap's start line, cross-section x / y, heading yaw / pitch, turn rate, ship out */
  p: Float32Array; x: Float32Array; y: Float32Array; yaw: Float32Array; pitch: Float32Array; turn: Float32Array; out: Uint8Array;
  /** progress, never going back (a respawn puts the ship back at the last gate): for the time at a point of the lap */
  mono: Float32Array;
}

/** one lap as stored: the samples packed into `d` (base64) */
export interface GhostEntry { t: number; r: string; s: ShipKind; c: string; len: number; at: number; d: string }
/** the ghost file: every ghost, and when progress was last reset (ghosts flown before then are dropped, wherever they come from) */
export interface GhostFile { v: number; reset: number; ghosts: Record<string, GhostEntry> }

/** the ghost for a track at a race speed (named like its Steam leaderboards) */
export const ghostKey = (trackId: string, raceSpeed: number) => `${trackId}_${Math.round(raceSpeed * 100)}`;

/** a pose along the lap, in the lap's own progress */
export interface GhostPose { p: number; x: number; y: number; yaw: number; pitch: number; turn: number }

// ------------------------------------------------------------------ packing

function toB64(u8: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(s: string): Uint8Array | null {
  try { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } catch { return null; }
}
const i16 = (v: number, q: number) => Math.max(-32767, Math.min(32767, Math.round(v * q)));

/** n (u32), then progress (f32 × n), x, y, yaw, pitch, turn (i16 × n each), out (u8 × n); little-endian */
export function encodeLap(l: GhostLap): GhostEntry {
  const n = l.p.length, buf = new ArrayBuffer(4 + n * 15), dv = new DataView(buf);
  dv.setUint32(0, n, true);
  let o = 4;
  for (let i = 0; i < n; i++, o += 4) dv.setFloat32(o, l.p[i], true);
  for (const [ch, q] of [[l.x, QX], [l.y, QX], [l.yaw, QA], [l.pitch, QA], [l.turn, QT]] as const)
    for (let i = 0; i < n; i++, o += 2) dv.setInt16(o, i16(ch[i], q), true);
  for (let i = 0; i < n; i++, o++) dv.setUint8(o, l.out[i] ? 1 : 0);
  return { t: l.time, r: l.racer, s: l.ship, c: l.color, len: l.len, at: l.at, d: toB64(new Uint8Array(buf)) };
}

const okEntry = (e: unknown): e is GhostEntry => {
  const g = e as GhostEntry;
  return !!g && typeof g === 'object' && Number.isFinite(g.t) && g.t > 0 && g.t < 3600 && typeof g.r === 'string' && g.r.length < 40
    && KINDS.includes(g.s) && typeof g.c === 'string' && /^#[0-9a-f]{6}$/i.test(g.c) && Number.isFinite(g.len) && g.len > 0
    && Number.isFinite(g.at) && typeof g.d === 'string';
};

export function decodeLap(e: GhostEntry): GhostLap | null {
  if (!okEntry(e)) return null;
  const u8 = fromB64(e.d); if (!u8 || u8.length < 4) return null;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = dv.getUint32(0, true);
  if (n < 2 || n > GHOST_HZ * 1000 || u8.length !== 4 + n * 15) return null;
  const lap: GhostLap = { time: e.t, racer: e.r, ship: e.s, color: e.c, len: e.len, at: e.at,
    p: new Float32Array(n), x: new Float32Array(n), y: new Float32Array(n), yaw: new Float32Array(n), pitch: new Float32Array(n),
    turn: new Float32Array(n), out: new Uint8Array(n), mono: new Float32Array(n) };
  let o = 4;
  for (let i = 0; i < n; i++, o += 4) { const v = dv.getFloat32(o, true); if (!Number.isFinite(v)) return null; lap.p[i] = v; }
  for (const [ch, q] of [[lap.x, QX], [lap.y, QX], [lap.yaw, QA], [lap.pitch, QA], [lap.turn, QT]] as const)
    for (let i = 0; i < n; i++, o += 2) ch[i] = dv.getInt16(o, true) / q;
  for (let i = 0; i < n; i++, o++) lap.out[i] = u8[o] ? 1 : 0;
  // the samples must span the lap time: every GHOST_HZ-th of a second, the last one on the line
  if ((n - 2) / GHOST_HZ > e.t + 1e-6 || (n - 1) / GHOST_HZ < e.t - 1e-6) return null;
  monotone(lap);
  return lap;
}

function monotone(l: GhostLap) { let m = -Infinity; for (let i = 0; i < l.p.length; i++) { m = Math.max(m, l.p[i]); l.mono[i] = m; } }

// ------------------------------------------------------------------ the file

const emptyFile = (reset = 0): GhostFile => ({ v: FILE_VERSION, reset, ghosts: {} });

export function parseGhostFile(s: string | null | undefined): GhostFile {
  if (!s) return emptyFile();
  try {
    const r = JSON.parse(s) as Partial<GhostFile>;
    if (!r || typeof r !== 'object' || r.v !== FILE_VERSION) return emptyFile();
    const f = emptyFile(Number.isFinite(r.reset) ? Math.max(0, r.reset as number) : 0);
    for (const [k, e] of Object.entries(r.ghosts ?? {})) if (okEntry(e) && e.at >= f.reset) f.ghosts[k] = e;
    return f;
  } catch { return emptyFile(); }
}

/**
 * Several copies of the file (this computer's and Steam Cloud's): the latest reset wins, then for each track and speed
 * the fastest lap flown since it.
 */
export function mergeGhostFiles(copies: (string | null | undefined)[]): GhostFile {
  const files = copies.map(parseGhostFile), out = emptyFile(Math.max(0, ...files.map(f => f.reset)));
  for (const f of files) for (const [k, e] of Object.entries(f.ghosts))
    if (e.at >= out.reset && (!out.ghosts[k] || e.t < out.ghosts[k].t)) out.ghosts[k] = e;
  return out;
}

/** every ghost the game has: decoded on demand, written back (whole) when one is beaten */
export class GhostBook {
  private file: GhostFile;
  private decoded = new Map<string, GhostLap | null>();
  /** something changed since the file was last written */
  dirty = false;
  constructor(copies: (string | null | undefined)[] = []) { this.file = mergeGhostFiles(copies); }

  /** the ghost for this key on a track this long, or null (none yet, or flown on a track that has changed since: that one is dropped) */
  get(key: string, trackLen: number): GhostLap | null {
    if (!this.decoded.has(key)) { const e = this.file.ghosts[key]; this.decoded.set(key, e ? decodeLap(e) : null); }
    const lap = this.decoded.get(key) ?? null;
    if (lap && Math.abs(lap.len - trackLen) < 1) return lap;
    if (this.file.ghosts[key]) { delete this.file.ghosts[key]; this.decoded.delete(key); this.dirty = true; } // stale or damaged
    return null;
  }
  /** the lap time on file for this key, without unpacking it (Infinity: none) */
  peek(key: string) { return this.file.ghosts[key]?.t ?? Infinity; }
  /** the lap time of the ghost on file (Infinity: none) */
  time(key: string, trackLen: number) { return this.get(key, trackLen)?.time ?? Infinity; }
  /** keep the lap if it beats the ghost on file (true when it did) */
  offer(key: string, lap: GhostLap): boolean {
    if (lap.time >= this.time(key, lap.len) || lap.at < this.file.reset) return false;
    this.file.ghosts[key] = encodeLap(lap); this.decoded.set(key, lap); this.dirty = true;
    return true;
  }
  /** Reset progress: every ghost goes, here and (through the reset time) in every other copy of the file */
  clear(now = Date.now()) { this.file = emptyFile(Math.max(now, this.file.reset)); this.decoded.clear(); this.dirty = true; }
  get count() { return Object.keys(this.file.ghosts).length; }
  serialize() { return JSON.stringify(this.file); }
}

// ------------------------------------------------------------------ recording

class Recorder {
  private p: number[] = []; private x: number[] = []; private y: number[] = []; private yaw: number[] = [];
  private pitch: number[] = []; private turn: number[] = []; private out: number[] = [];
  constructor(readonly base: number) {}
  get n() { return this.p.length; }
  push(sh: Ship) {
    this.p.push(sh.progress - this.base); this.x.push(sh.x); this.y.push(sh.y); this.yaw.push(sh.yaw); this.pitch.push(sh.pitch);
    this.turn.push(sh.yawRate); this.out.push(sh.respawn > 0 ? 1 : 0);
  }
  lap(time: number, meta: GhostMeta, len: number, at: number): GhostLap {
    const l: GhostLap = { time, ...meta, len, at, p: Float32Array.from(this.p), x: Float32Array.from(this.x), y: Float32Array.from(this.y),
      yaw: Float32Array.from(this.yaw), pitch: Float32Array.from(this.pitch), turn: Float32Array.from(this.turn), out: Uint8Array.from(this.out),
      mono: new Float32Array(this.p.length) };
    monotone(l);
    return l;
  }
}

export interface GhostMeta { racer: string; ship: ShipKind; color: string }

/**
 * One race's ghost: records every lap the player flies and keeps the fastest as the ghost to chase (the one on file
 * at the start, then any lap that beats it). Call step() after every sim step.
 */
export class GhostSession {
  /** the lap to chase */
  best: GhostLap | null;
  /** laps flown faster than the ghost on file at the start, this race (each one became `best`) */
  beaten = 0;
  private rec: Recorder | null = null;
  private lap = -1;
  constructor(best: GhostLap | null, private meta: GhostMeta, private len: number, private now = () => Date.now()) { this.best = best; }

  /** after a sim step: records the lap; returns the lap just finished if it is the new ghost */
  step(race: Race, sh: Ship): GhostLap | null {
    if (race.phase === 'countdown') return null;
    const lapT = race.time - sh.lapStart;
    let fresh: GhostLap | null = null;
    if (this.lap < 0) {
      this.lap = sh.lap;
      // a recording starts at the start of a lap (GO, or the line), never part way round
      if (lapT < 1e-6 && !sh.finished) this.rec = new Recorder(sh.lap * this.len);
    } else if (sh.lap > this.lap) {
      const lt = sh.lapTimes[sh.lap - 1];
      if (this.rec && this.rec.n > 0 && lt > 0) {
        this.rec.push(sh); // on the line: the last sample, `lt` into the lap
        const lap = this.rec.lap(lt, this.meta, this.len, this.now());
        if (!this.best || lt < this.best.time) { this.best = lap; this.beaten++; fresh = lap; }
      }
      this.lap = sh.lap;
      this.rec = sh.finished ? null : new Recorder(sh.lap * this.len);
    }
    if (this.rec && !sh.finished && lapT >= this.rec.n / GHOST_HZ - 1e-6) this.rec.push(sh);
    return fresh;
  }
}

// ------------------------------------------------------------------ playback

const cr = (a: number, b: number, c: number, d: number, k: number) => {
  const k2 = k * k, k3 = k2 * k;
  return 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k2 + (3 * b - a - 3 * c + d) * k3);
};
const tOf = (l: GhostLap, i: number) => (i >= l.p.length - 1 ? l.time : i / GHOST_HZ);

/**
 * The ghost `t` seconds into its lap, into `out`; false while it is not on the track (before the start, after it
 * crossed the line, or out waiting to respawn).
 */
export function ghostPose(l: GhostLap, t: number, out: GhostPose): boolean {
  const n = l.p.length;
  if (!(t >= 0) || t > l.time) return false;
  const i = Math.min(n - 2, Math.floor(t * GHOST_HZ)), t0 = tOf(l, i), t1 = tOf(l, i + 1);
  if (l.out[i] || l.out[i + 1]) return false;
  const k = Math.max(0, Math.min(1, (t - t0) / Math.max(1e-6, t1 - t0)));
  // a smooth curve through the samples; at the ends of the lap the missing neighbour is carried on in a straight line.
  // The curve takes its neighbours to be as far apart in time as the two samples it joins, but the last sample (the
  // line) comes sooner than the others, so the neighbours there are stretched or drawn in to match
  const h = Math.max(1e-6, t1 - t0), back = i > 0 ? h / Math.max(1e-6, t0 - tOf(l, i - 1)) : 1, on = i + 2 < n ? h / Math.max(1e-6, tOf(l, i + 2) - t1) : 1;
  const ch = (c: Float32Array) => {
    const b = c[i], e = c[i + 1];
    return cr(i > 0 ? b - (b - c[i - 1]) * back : 2 * b - e, b, e, i + 2 < n ? e + (c[i + 2] - e) * on : 2 * e - b, k);
  };
  out.p = ch(l.p); out.x = ch(l.x); out.y = ch(l.y);
  out.yaw = l.yaw[i] + (l.yaw[i + 1] - l.yaw[i]) * k;
  out.pitch = l.pitch[i] + (l.pitch[i + 1] - l.pitch[i]) * k;
  out.turn = l.turn[i] + (l.turn[i + 1] - l.turn[i]) * k;
  return true;
}

/** how far into its lap the ghost was when it got to `p` (from the lap's start line) */
export function ghostTimeAt(l: GhostLap, p: number): number {
  const m = l.mono, n = m.length;
  if (p <= m[0]) return 0;
  if (p >= m[n - 1]) return l.time;
  let lo = 0, hi = n - 1; // m[lo] < p <= m[hi]
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (m[mid] < p) lo = mid; else hi = mid; }
  const t0 = tOf(l, lo), t1 = tOf(l, hi);
  return t0 + (t1 - t0) * ((p - m[lo]) / Math.max(1e-9, m[hi] - m[lo]));
}

/** the player against the ghost at this point of the lap, s: + behind, - ahead (null: no ghost, or not in a lap) */
export function ghostGap(l: GhostLap | null, race: Race, sh: Ship): number | null {
  if (!l || race.phase === 'countdown' || sh.finished) return null;
  return race.time - sh.lapStart - ghostTimeAt(l, sh.progress - sh.lap * race.track.length);
}
