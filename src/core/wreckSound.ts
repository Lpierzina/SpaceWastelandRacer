/**
 * A ship being destroyed. Yours, with the crash cam on, is heard the way the picture shows it, on the picture's own clock:
 *
 *  - the hit: metal folding and the canopy bursting, while the engine and everything round it winds down as time slows;
 *  - air drawn in, then a breath of nothing at all, so that the blast lands;
 *  - the blast: a crack, a punch, a wide body, a sub drop, a slow fire, plates ringing lower and lower;
 *  - the pieces that come close to the camera rushing past on their own side, each falling in pitch as time slows;
 *  - the engines going, a second later; torn metal groaning; and a rush of air back in that ends on the cut to the race.
 *
 * Every hull dies its own way on top of that (`EXTRA`): the Comet's loose bolts and backfires, the Phantom's glass and
 * falling turbine, the Hauler's iron bell and four engines one after another, the Drone's note bending away, the
 * Bomber's charges cooking off, the Junky's bottles. With the crash cam off the same ship is heard at full speed, and
 * a rival's from where it is: how far, and on which side.
 *
 * The stages are cues on the shot's clock, put out a moment ahead as the picture gets there (`at`). So the sound keeps
 * step on a slow computer, waits when the game is paused, and the work of building it is spread over the shot.
 */
import type { ShipKind } from '../data/racers';

type Noise = 'white' | 'pink' | 'brown';
/** the sound system's own building blocks (core/audio.ts) */
export interface SoundKit {
  ctx: BaseAudioContext;
  verb: AudioNode;
  osc(dest: AudioNode, type: OscillatorType, f: number, t: number, a: number, peak: number, d: number, slideTo?: number, detune?: number): OscillatorNode;
  nz(dest: AudioNode, kind: Noise, type: BiquadFilterType, t: number, a: number, peak: number, d: number, f0: number, f1?: number, q?: number): BiquadFilterNode;
  metal(dest: AudioNode, t: number, base: number, vol: number, ring: number): void;
  shaper(amount: number): WaveShaperNode;
}

/** something coming close to the camera: when (seconds into the shot), on which side (-1..1), how big and how near it is
 *  (units), and whether it is a splinter of plating rather than a piece of the ship */
export interface WreckPass { at: number; pan: number; size: number; near: number; chip?: boolean }
/** the crash cam's shot: how long the hull holds, when the engines go, when the race cuts back in, and what passes the lens */
export interface WreckShot { hold: number; engines: number; total: number; passes: WreckPass[] }

/** what a hull sounds like: `size` (weight and length of the blast), its sub drop (Hz), the ring of its plates (Hz), and the
 *  pitch its engine whines at (Hz) */
interface Hull { size: number; sub: number; plate: number; whine: number }
export const HULL_SOUND: Record<ShipKind, Hull> = {
  scrap: { size: 1, sub: 72, plate: 196, whine: 520 },
  phantom: { size: 0.8, sub: 84, plate: 415, whine: 2600 },
  hauler: { size: 1.45, sub: 54, plate: 82, whine: 330 },
  drone: { size: 0.85, sub: 80, plate: 311, whine: 1480 },
  bomber: { size: 1.2, sub: 64, plate: 131, whine: 410 },
  junky: { size: 1, sub: 74, plate: 175, whine: 1250 },
};
/** a cue is put out this long before its time, so that it lands on it */
export const AHEAD = 0.12;
/** the silence before the blast (s) */
export const BREATH = 0.045;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class WreckSound {
  private cues: { t: number; play: (at: number) => void }[] = []; private next = 0;
  private bus: GainNode | null = null; private total = 0; private last = 0;
  /** `out`: your own wreck, which the slowed-down world does not muffle; `world`: the race's effects, where rivals' go */
  constructor(private kit: SoundKit, private out: AudioNode, private world: AudioNode) {}

  // ---------------------------------------------------------------- your ship
  /** your ship is gone. `shot`: the crash cam's (null: it is off). `rev`: how fast it was going (units a second) */
  start(kind: ShipKind, shot: WreckShot | null, rev: number) {
    this.stop(); const { ctx } = this.kit, h = HULL_SOUND[kind], now = ctx.currentTime;
    const bus = this.bus = ctx.createGain(); bus.connect(this.out);
    if (!shot) { this.impact(bus, now, h, 0.7); this.blast(bus, now + 0.03, h, 0.92, 0.6); this.extra(kind, bus, now + 0.06, now + 0.5, 0.55, 1); return; }
    const { hold, engines, total } = shot, cue = (t: number, play: (at: number) => void) => this.cues.push({ t, play });
    this.total = total;
    cue(0, at => {
      // (all of it through one gate that shuts just before the blast)
      const pre = ctx.createGain(); pre.connect(bus); const g = pre.gain, shut = at + hold - BREATH;
      g.setValueAtTime(1, at); g.setValueAtTime(1, shut - 0.02); g.linearRampToValueAtTime(0.0001, shut);
      this.impact(pre, at, h, 0.66); this.windDown(pre, at, hold - BREATH, h, rev);
    });
    cue(hold, at => this.blast(bus, at, h, 0.92, 1));
    cue(hold + 0.06, at => this.extra(kind, bus, at, null, 1, 1));
    cue(hold + 0.3, at => this.slowAir(bus, at, total - hold - 0.55));
    for (const p of shot.passes) cue(Math.max(hold + 0.04, p.at - (p.chip ? 0.05 : 0.16)), at => this.pass(bus, at, p));
    cue(engines, at => this.engines(kind, bus, at, h));
    for (const [d, k] of [[0.62, 1], [1.15, 0.8]] as const) cue(engines + d, at => this.groan(bus, at, h.plate * 0.28 * k + 24, d < 1 ? -0.45 : 0.4));
    cue(total - 0.62, at => this.airBack(bus, at, 0.62));
    this.cues.sort((a, b) => a.t - b.t);
    this.at(0);
  }
  /** the picture is `t` seconds into the shot (every frame): put out what is due */
  at(t: number) {
    this.last = t; const now = this.kit.ctx.currentTime;
    while (this.next < this.cues.length && this.cues[this.next].t <= t + AHEAD) { const c = this.cues[this.next++]; c.play(now + Math.max(0.002, c.t - t)); }
  }
  /** the shot is over: what is still sounding rings out, unless it was cut short (the race was left) */
  stop() {
    const b = this.bus; this.cues = []; this.next = 0; this.bus = null;
    if (b && this.total && this.last < this.total - 0.3) { const t = this.kit.ctx.currentTime; b.gain.cancelScheduledValues(t); b.gain.setTargetAtTime(0, t, 0.06); }
    this.total = this.last = 0;
  }
  /** back in the race: the engine catches, a thump and a jet that climbs to its note */
  relight(kind: ShipKind) {
    const k = this.kit, t = k.ctx.currentTime + 0.002, h = HULL_SOUND[kind], o = this.pan(this.out, 0, 0.22), w = Math.min(1.25, h.size);
    k.osc(o, 'sine', 118 / w, t, 0.004, 0.5, 0.26, 44); k.nz(o, 'white', 'bandpass', t, 0.002, 0.16, 0.06, 1900, 800, 0.8);
    const jet = k.nz(o, 'pink', 'lowpass', t + 0.02, 0.09, 0.62, 0.75, 380, 380, 0.9).frequency; jet.exponentialRampToValueAtTime(3400 / w, t + 0.2); jet.exponentialRampToValueAtTime(420, t + 0.85);
    k.osc(o, kind === 'drone' ? 'square' : 'sine', h.whine * 0.22, t + 0.03, 0.3, kind === 'drone' ? 0.012 : 0.035, 0.45, h.whine * 0.9);
  }

  // ---------------------------------------------------------------- a rival's
  /** `v` 0..1: how near; `pan` -1..1. It goes to the race's own effects, so it is dulled while your own wreck is on */
  rival(kind: ShipKind, v: number, pan: number) {
    if (v < 0.04) return; const { ctx } = this.kit, t = ctx.currentTime + 0.002, h = HULL_SOUND[kind], n = Math.min(1, v);
    // far off, only the low end arrives, and more of it from the hall than from the ship
    const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.Q.value = 0.4; air.frequency.value = 420 + 9500 * n * n;
    const o = this.pan(this.world, clamp(pan, -0.9, 0.9), 0.55 - 0.25 * n, 0.12 + 0.68 * n); air.connect(o);
    if (n > 0.45) this.impact(air, t, h, 0.5 * n);
    this.blast(air, t + 0.02, h, 0.85, 0.55, n > 0.35);
    if (n > 0.3) this.extra(kind, air, t + 0.05, t + 0.42, 0.5, 0.7);
  }

  // ---------------------------------------------------------------- the stages
  /** into `dest` from one side, with some of it sent to the hall */
  private pan(dest: AudioNode, pan: number, verb = 0.3, vol = 1) {
    const { ctx } = this.kit, g = ctx.createGain(), p = ctx.createStereoPanner(); g.gain.value = vol; p.pan.value = clamp(pan, -1, 1); g.connect(p); p.connect(dest);
    if (verb > 0) { const s = ctx.createGain(); s.gain.value = verb; p.connect(s); s.connect(this.kit.verb); }
    return g;
  }
  /** the hit that does it: metal folding three times over, a thud, and the canopy going */
  private impact(dest: AudioNode, t: number, h: Hull, v: number) {
    const k = this.kit, sh = k.shaper(3), o = this.pan(dest, 0, 0.2, v); sh.connect(o);
    [0, 0.045, 0.105].forEach((d, i) => k.nz(sh, i ? 'pink' : 'white', 'bandpass', t + d * rnd(0.85, 1.2), 0.004, [0.8, 0.6, 0.45][i], [0.07, 0.09, 0.13][i], [2100, 1300, 900][i], [700, 420, 260][i], 0.8));
    k.osc(o, 'sine', 165 / Math.sqrt(h.size), t, 0.002, 0.75, 0.24, 46); k.metal(o, t, h.plate * 1.35, 0.13, 0.55);
    // glass: a spray of tiny bright notes, thrown to both sides
    const L = this.pan(o, -0.75, 0.15), R = this.pan(o, 0.75, 0.15);
    for (let i = 0; i < 14; i++) k.osc(i % 2 ? R : L, 'sine', rnd(3100, 7600), t + 0.012 + Math.random() ** 1.7 * 0.2, 0.001, rnd(0.02, 0.055), rnd(0.03, 0.16));
  }
  /** time slowing down: the engine's note and its whine fall away under a groan, and air is drawn in up to `len` */
  private windDown(dest: AudioNode, t: number, len: number, h: Hull, rev: number) {
    const k = this.kit, { ctx } = k, f = (38 + rev * 0.085) * 2, lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(180, t + len + 0.05); lp.connect(this.pan(dest, 0, 0.1));
    for (const det of [0, 13]) k.osc(lp, 'sawtooth', f, t, 0.004, 0.2, len + 0.1, f * 0.16, det);
    k.osc(lp, 'sine', h.whine, t, 0.004, 0.09, len + 0.1, h.whine * 0.12);
    const o = this.pan(dest, 0, 0);
    for (const side of [-0.8, 0.8]) { const s = this.pan(o, side, 0), a = Math.max(0.05, len - 0.06); k.nz(s, 'pink', 'bandpass', t + 0.05, a, 0.5, 0.03, 340, 5200, 1.1); }
    k.osc(o, 'sawtooth', 52, t, len * 0.8, 0.1, 0.06, 140);
  }
  /**
   * The blast itself: `v` how loud, `len` how long it lasts (1: slowed down; about 0.6: as it is). `full` false leaves out
   * what is lost with distance.
   */
  private blast(dest: AudioNode, t: number, h: Hull, v: number, len: number, full = true) {
    const k = this.kit, { ctx } = k, s = Math.sqrt(h.size), long = len * (0.75 + 0.25 * h.size), o = this.pan(dest, 0, 0.42, v);
    if (full) { // the crack
      k.nz(o, 'white', 'highpass', t, 0.004, 0.62, 0.035, 3000); k.nz(o, 'white', 'bandpass', t, 0.005, 0.72, 0.12, 2400 / s, 700, 0.5);
      for (const side of [-0.85, 0.85]) k.nz(this.pan(o, side, 0.3), 'white', 'highpass', t + rnd(0.004, 0.016), 0.002, 0.3, 0.16, 1500, 700, 0.5);
    }
    // the punch, then the drop (with its octave, which is what a laptop's speakers can play of it)
    k.osc(o, 'sine', 190 / s, t, 0.004, 0.85, 0.17, 46); k.osc(o, 'sine', h.sub, t + 0.01, 0.012, 0.62, 2.3 * long, h.sub * 0.27); k.osc(o, 'triangle', h.sub * 2.02, t + 0.01, 0.012, 0.26, 1.3 * long, h.sub * 0.6);
    // the body: two bursts that share nothing, one a side, driven hard
    for (const side of [-0.7, 0.7]) { const sh = k.shaper(2.6); sh.connect(this.pan(o, side, 0.35, 0.8)); k.nz(sh, 'pink', 'lowpass', t, 0.008, 1.15, 1.75 * long, 5200 / s, 110, 0.7); k.nz(sh, 'pink', 'bandpass', t, 0.004, 1.5, 0.5 * long, 1500 / s, 420, 0.5); }
    k.nz(o, 'brown', 'lowpass', t + 0.06, 0.16, 0.85, 2.3 * long, 260 / s, 48, 0.6);
    if (!full) return;
    // the fire: it breathes, slower and slower
    const fl = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(), end = t + 2.3 * long; fl.gain.value = 0.55; lg.gain.value = 0.45; lfo.frequency.setValueAtTime(11, t); lfo.frequency.exponentialRampToValueAtTime(2.4, end); lfo.connect(lg); lg.connect(fl.gain); lfo.start(t); lfo.stop(end); fl.connect(o);
    k.nz(fl, 'pink', 'bandpass', t + 0.08, 0.14, 1.05, 1.9 * long, 760, 200, 0.7);
    // plates: torn off to one side and the other, each ringing lower than the last
    [[0.1, 1, 0.1, -0.5], [0.3, 0.74, 0.085, 0.55], [0.66, 0.52, 0.07, -0.25]].forEach(([d, f, g, p]) => { const q = this.pan(o, p, 0.4); k.metal(q, t + d * len, h.plate * f, g, 1.7 * len); k.osc(q, 'triangle', h.plate * f * 1.5, t + d * len, 0.03, g * 0.5, 0.9 * len, h.plate * f * 0.9); });
    this.debris(o, t + 0.12, 1.7 * len, 18, 0.075);
  }
  /** scraps of plating pattering down on both sides, lower and further apart as time slows */
  private debris(dest: AudioNode, t: number, secs: number, n: number, vol: number, f = 2600) {
    const k = this.kit, sides = [-0.8, -0.2, 0.75].map(p => this.pan(dest, p, 0.3));
    for (let i = 0; i < n; i++) {
      const u = ((i + Math.random()) / n) ** 1.8, q = f * rnd(0.6, 1.7) * (0.36 + 0.64 * Math.exp(-3 * u)), o = sides[i % 3], at = t + u * secs, g = vol * rnd(0.35, 1) * (1 - 0.6 * u);
      if (i % 3) { k.osc(o, 'sine', q, at, 0.001, g, rnd(0.06, 0.2), q * 0.93); k.osc(o, 'sine', q * 1.58, at, 0.001, g * 0.6, rnd(0.04, 0.12)); }
      else k.nz(o, 'white', 'bandpass', at, 0.002, g * 2, rnd(0.02, 0.06), q, q * 0.5, 1.5);
    }
  }
  /** something going by the lens: air that rushes up and falls away behind; a splinter is a thin whizz */
  private pass(dest: AudioNode, t: number, p: WreckPass) {
    const k = this.kit, { ctx } = k, near = clamp(1 - (p.near - (p.chip ? 3 : 8)) / 12, 0.2, 1), side = Math.abs(p.pan) < 0.15 ? (Math.random() < 0.5 ? -0.3 : 0.3) : clamp(p.pan * 1.6, -1, 1);
    const g = ctx.createGain(), pn = ctx.createStereoPanner(); g.connect(pn); pn.connect(dest); pn.pan.setValueAtTime(side * 0.25, t); pn.pan.linearRampToValueAtTime(side, t + (p.chip ? 0.09 : 0.26));
    if (p.chip) {
      const f = k.nz(g, 'white', 'bandpass', t, 0.05, 0.34 * near, 0.26, 3000, 3000, 6).frequency; f.exponentialRampToValueAtTime(5200, t + 0.05); f.exponentialRampToValueAtTime(900, t + 0.3);
      k.osc(g, 'sine', 2900 * rnd(0.8, 1.25), t, 0.04, 0.022 * near, 0.24, 1100); return;
    }
    const f0 = 1500 / Math.sqrt(p.size), f = k.nz(g, 'pink', 'bandpass', t, 0.16, 0.85 * near, 0.55 + 0.12 * p.size, f0 * 0.5, f0 * 0.5, 0.9).frequency;
    f.exponentialRampToValueAtTime(f0, t + 0.16); f.exponentialRampToValueAtTime(f0 * 0.16, t + 0.62);
    k.osc(g, 'triangle', 150 / Math.sqrt(p.size), t, 0.15, 0.2 * near, 0.5, 38);
  }
  /** time all but stopped: a low beating hum and a dull hiss, and a faint ringing in the ears */
  private slowAir(dest: AudioNode, t: number, len: number) {
    const k = this.kit, o = this.pan(dest, 0, 0.2), L = this.pan(o, -0.9, 0), R = this.pan(o, 0.9, 0);
    k.osc(L, 'sine', 55, t, 0.4, 0.15, len, 49); k.osc(R, 'sine', 57.6, t, 0.4, 0.15, len, 50.5); k.osc(o, 'triangle', 110, t, 0.5, 0.035, len * 0.9, 97);
    k.nz(o, 'pink', 'bandpass', t, 0.5, 0.17, len, 640, 330, 0.8);
    k.osc(L, 'sine', 4310, t, 0.02, 0.006, 1.3); k.osc(R, 'sine', 4390, t, 0.02, 0.006, 1.5);
  }
  /** the engines going, a second after the hull */
  private engines(kind: ShipKind, dest: AudioNode, t: number, h: Hull) {
    const k = this.kit, o = this.pan(dest, 0.12, 0.4), s = Math.sqrt(h.size), sh = k.shaper(2.4); sh.connect(o);
    k.nz(o, 'white', 'bandpass', t, 0.002, 0.42, 0.09, 1700, 600, 0.6); k.nz(sh, 'pink', 'lowpass', t, 0.008, 0.62, 1.15 * s, 2300 / s, 75, 0.8);
    k.osc(o, 'sine', 120 / s, t, 0.003, 0.55, 0.2, 40); k.osc(o, 'sine', h.sub * 0.85, t, 0.01, 0.5, 1.4 * s, h.sub * 0.25);
    k.osc(o, 'sawtooth', h.whine * 0.5, t + 0.02, 0.01, 0.02, 0.9, h.whine * 0.06); this.debris(o, t + 0.1, 0.9, 7, 0.05, 1500);
    this.late(kind, dest, t, 1, 1);
  }
  /** torn metal, moving: a creak that sticks and slips */
  private groan(dest: AudioNode, t: number, f: number, side: number) {
    const k = this.kit, { ctx } = k, o = this.pan(dest, side, 0.5), bp = ctx.createBiquadFilter(), g = ctx.createGain(), slip = ctx.createOscillator(), d = ctx.createGain(); bp.type = 'bandpass'; bp.Q.value = 5; bp.frequency.setValueAtTime(f * 7, t); bp.frequency.exponentialRampToValueAtTime(f * 4, t + 0.8);
    slip.type = 'triangle'; slip.frequency.setValueAtTime(19, t); slip.frequency.exponentialRampToValueAtTime(7, t + 0.8); d.gain.value = 0.5; g.gain.value = 0.5; slip.connect(d); d.connect(g.gain); slip.start(t); slip.stop(t + 1); bp.connect(g); g.connect(o);
    k.osc(bp, 'sawtooth', f, t, 0.18, 0.38, 0.6, f * 0.72); k.metal(o, t + 0.1, f * 2.4, 0.045, 1);
  }
  /** air rushing back in from both sides, up to the cut to the race */
  private airBack(dest: AudioNode, t: number, len: number) {
    const k = this.kit;
    for (const side of [-0.85, 0.85]) k.nz(this.pan(dest, side, 0.1), 'pink', 'bandpass', t, len - 0.03, 0.42, 0.05, 230, 3000, 0.9);
    k.osc(this.pan(dest, 0, 0), 'sine', 38, t, len - 0.03, 0.13, 0.05, 105);
  }

  // ---------------------------------------------------------------- each hull's own
  /** what only this ship does, from `t`; `late`: when its engines' part follows (null: the crash cam cues it); `q`: how fast time runs for it */
  private extra(kind: ShipKind, dest: AudioNode, t: number, late: number | null, q: number, v: number) { EXTRA[kind](this.kit, (p, verb = 0.35, vol = 1) => this.pan(dest, p, verb, vol * v), t, q); if (late !== null) this.late(kind, dest, late, q, v); }
  private late(kind: ShipKind, dest: AudioNode, t: number, q: number, v: number) { LATE[kind](this.kit, (p, verb = 0.35, vol = 1) => this.pan(dest, p, verb, vol * v), t, q); }
}

type To = (pan: number, verb?: number, vol?: number) => AudioNode;
type Part = (k: SoundKit, to: To, t: number, q: number) => void;
/** a small dull blast */
const pop = (k: SoundKit, o: AudioNode, t: number, v: number, f = 100) => { k.nz(o, 'white', 'bandpass', t, 0.001, 0.4 * v, 0.05, 2000, 700, 0.7); k.nz(o, 'pink', 'lowpass', t, 0.004, 0.9 * v, 0.36, 1700, 130, 0.8); k.osc(o, 'sine', f, t, 0.002, 0.6 * v, 0.3, f * 0.35); };

/** as the hull goes */
const EXTRA: Record<ShipKind, Part> = {
  // bolts, brackets and a dustbin's worth of tin, bouncing further and further apart
  scrap(k, to, t, q) { const s = [to(-0.7), to(0.65), to(0.1)]; let d = 0.05; for (let i = 0; i < 10; i++) { k.metal(s[i % 3], t + d * q, rnd(430, 1250) * (1 - i * 0.045), 0.05 * (1 - i * 0.06), rnd(0.12, 0.3)); d += rnd(0.06, 0.1) * (1 + i * 0.32); } },
  // crystal, and a turbine falling from the top of its range to the bottom
  phantom(k, to, t, q) {
    const L = to(-0.7, 0.6), R = to(0.7, 0.6), C = to(0, 0.4);
    [3520, 2960, 2637, 2217, 1760, 1480, 1109].forEach((f, i) => { const o = i % 2 ? R : L, at = t + i * 0.085 * q; k.osc(o, 'sine', f, at, 0.002, 0.05, 1.1 * q, f * 0.72); k.osc(o, 'sine', f * 2.76, at, 0.001, 0.016, 0.35 * q, f * 2.3); });
    for (const det of [0, 14]) k.osc(C, 'triangle', 2600, t, 0.01, 0.06, 1.9 * q, 95, det);
  },
  // a great iron bell, and its chains running out
  hauler(k, to, t, q) {
    const C = to(-0.1, 0.6), R = to(0.6, 0.4); k.metal(C, t, 61, 0.34, 3 * q); k.metal(C, t + 0.01, 97, 0.16, 2.3 * q); k.osc(C, 'triangle', 61, t, 0.004, 0.22, 2 * q, 52);
    for (let i = 0; i < 12; i++) k.metal(R, t + (0.35 + 1.1 * (1 - (1 - i / 12) ** 1.6)) * q, rnd(560, 760), 0.03, 0.09);
  },
  // the machine losing count, and one clear note bending away to nothing
  drone(k, to, t, q) {
    const L = to(-0.55, 0.25), R = to(0.55, 0.25), C = to(0, 0.6); let d = 0;
    for (let i = 0; i < 13; i++) { k.osc(i % 2 ? R : L, 'square', 1760 * 2 ** -(i * 0.24) * rnd(0.94, 1.06), t + d * q, 0.002, 0.045, 0.04 + i * 0.006); d += 0.05 + i * 0.011; }
    k.osc(C, 'sine', 880, t, 0.02, 0.13, 2.1 * q, 104); k.osc(C, 'sine', 883, t, 0.02, 0.09, 2.1 * q, 98);
    for (let i = 0; i < 5; i++) k.nz(i % 2 ? L : R, 'white', 'bandpass', t + (0.1 + i * 0.13) * q, 0.002, 0.2, 0.05, 3800, 2600, 5);
  },
  // the charges still on board, one after another, and the rock that was chained to its back
  bomber(k, to, t, q) {
    [[0.24, 0.62, -0.6], [0.41, 0.5, 0.5], [0.52, 0.72, 0.75], [1.3, 0.55, -0.35], [1.62, 0.42, 0.3]].forEach(([d, v, p], i) => pop(k, to(p, 0.4), t + d * q, v, 112 - i * 7));
    const s = [to(-0.6), to(0.6)]; for (let i = 0; i < 14; i++) k.nz(s[i % 2], 'white', 'bandpass', t + (0.2 + (i / 14) ** 1.4 * 1.7) * q, 0.002, 0.3 * (1 - i * 0.04), rnd(0.05, 0.11), rnd(380, 900), 260, 1.6);
  },
  // a bottle's neck goes: gas screaming out of it, and the blower running down
  junky(k, to, t, q) {
    const L = to(-0.65, 0.3), C = to(0.15, 0.25), f = k.nz(L, 'white', 'bandpass', t + 0.03, 0.05, 0.4, 1.0 * q, 5200, 5200, 2.2).frequency; f.exponentialRampToValueAtTime(6800, t + 0.12); f.exponentialRampToValueAtTime(1300, t + 1.05 * q);
    k.osc(L, 'sine', 3300, t + 0.03, 0.05, 0.05, 0.95 * q, 900);
    for (const [m, g] of [[1, 0.075], [1.5, 0.04]] as const) k.osc(C, 'sawtooth', 1250 * m, t, 0.01, g, 1.7 * q, 74 * m);
  },
};
/** as its engines go, a second later */
const LATE: Record<ShipKind, Part> = {
  // it coughs three times before it gives up
  scrap(k, to, t, q) { [[0.2, 0.5, 0.3], [0.42, 0.38, -0.3], [0.72, 0.26, 0.15]].forEach(([d, v, p], i) => pop(k, to(p, 0.35), t + d * q, v, 128 - i * 12)); },
  phantom(k, to, t, q) { const o = to(0.2, 0.5); k.osc(o, 'sawtooth', 940, t, 0.004, 0.055, 0.8 * q, 48); k.nz(o, 'white', 'bandpass', t, 0.01, 0.22, 0.5 * q, 6500, 1200, 2.5); for (const f of [2349, 1568, 1175]) k.osc(o, 'sine', f, t + 0.03, 0.002, 0.03, 0.8 * q, f * 0.7); },
  // four engines, one after another
  hauler(k, to, t, q) { [[0.19, 0.62, -0.5], [0.36, 0.7, 0.5], [0.6, 0.8, -0.1]].forEach(([d, v, p]) => pop(k, to(p, 0.45), t + d * q, v, 78)); k.metal(to(0, 0.6), t + 0.6 * q, 55, 0.2, 2.2 * q); },
  drone(k, to, t, q) { const o = to(-0.15, 0.4); k.osc(o, 'sawtooth', 2500, t, 0.003, 0.085, 0.5 * q, 58); for (let i = 0; i < 6; i++) k.nz(to(i % 2 ? 0.7 : -0.7, 0.2), 'white', 'bandpass', t + (0.05 + i * 0.07) * q, 0.001, 0.26, 0.035, rnd(3200, 6200), 2400, 3); },
  // what was left in the racks
  bomber(k, to, t, q) { [[0.26, 0.95, -0.5], [0.5, 0.85, 0.45]].forEach(([d, v, p]) => pop(k, to(p, 0.45), t + d * q, v, 88)); },
  // the rest of the bottles: a hiss, a bang, and a sheet of flame, twice
  junky(k, to, t, q) {
    [[0.1, 0.72, -0.4], [0.34, 0.9, 0.45]].forEach(([d, v, p]) => {
      const o = to(p, 0.4), at = t + d * q; pop(k, o, at, v, 118); const f = k.nz(o, 'pink', 'bandpass', at + 0.02, 0.1, 0.65 * v, 0.6 * q, 320, 320, 1.1).frequency; f.exponentialRampToValueAtTime(2100, at + 0.13); f.exponentialRampToValueAtTime(190, at + 0.7 * q);
    });
  },
};
