/**
 * The music under a cut-scene. The race loop's drums have no place there: this is slow, quiet and out of the way of
 * the words. Held chords, a low root, a few struck notes with room round them, and, when the guns are firing, a
 * driving low figure. Each mood is its own short piece; moving to another fades one out under the other. What plays
 * when is in data/scoreCues.ts.
 */
export type Mood = 'space' | 'war' | 'after' | 'still' | 'dim' | 'cold' | 'warm' | 'heart' | 'home';

interface Piece {
  /** seconds an eighth note lasts; a chord is sixteen of them */
  step: number;
  /** each chord as MIDI notes, low to high; the first is the root the bass takes */
  chords: number[][];
  /** how loud the held chords are, and how open (Hz) */
  pad: number; open: number;
  /** struck notes: [step of the sixteen, which note of the chord, octaves up] */
  bells?: [number, number, number][];
  bell?: number;
  /** a slow line over the top from the second time round: one note a chord */
  line?: number[];
  /** a low repeated figure: the steps it lands on and how hard (0..1) */
  drive?: number[]; drum?: number[];
}

// D minor and its neighbours throughout, so that any piece can follow any other (and Node 0's A sits over them all)
const PIECES: Record<Mood, Piece> = {
  // wide, unhurried, a little sad: ships, wrecks, distance
  space: { step: 0.44, chords: [[38, 57, 62, 65, 69], [34, 58, 62, 65, 69], [31, 55, 58, 62, 69], [33, 57, 62, 64, 69]], pad: 0.02, open: 900,
    bells: [[4, 3, 1], [7, 4, 1], [12, 2, 1]], bell: 0.05, line: [77, 74, 70, 76] },
  // the guns are firing
  war: { step: 0.27, chords: [[38, 50, 57, 62, 65], [38, 50, 58, 62, 67], [34, 50, 58, 62, 65], [33, 49, 57, 61, 64]], pad: 0.02, open: 1150,
    drive: [1, 0, 0.45, 0.8, 0, 0.45, 0.8, 0.4, 1, 0, 0.45, 0.8, 0, 0.45, 0.8, 0.6], drum: [1, 0, 0, 0.55, 0, 0, 0.7, 0, 0.9, 0, 0, 0.55, 0, 0, 0.7, 0.4], line: [74, 75, 74, 73] },
  // what it cost
  after: { step: 0.48, chords: [[38, 57, 62, 65], [36, 55, 60, 64], [34, 53, 58, 62], [33, 52, 57, 61]], pad: 0.016, open: 650,
    bells: [[0, 3, 1], [6, 2, 1], [10, 1, 1]], bell: 0.055 },
  // one low held note, and nothing else: something has just happened
  still: { step: 0.5, chords: [[26, 38, 45]], pad: 0.02, open: 260 },
  // old, dead, and possibly still armed
  dim: { step: 0.46, chords: [[38, 50, 57, 63], [38, 50, 57, 62], [34, 50, 56, 62], [33, 49, 56, 62]], pad: 0.019, open: 520,
    bells: [[8, 3, 1], [13, 2, 1]], bell: 0.032 },
  // inside a machine that is waiting
  cold: { step: 0.36, chords: [[38, 57, 62, 64], [38, 58, 62, 65], [31, 58, 62, 67], [33, 57, 62, 64]], pad: 0.015, open: 700,
    drive: [0.5, 0, 0, 0, 0.3, 0, 0, 0, 0.5, 0, 0, 0, 0.3, 0, 0.25, 0] },
  // a room, a lamp, somebody you know
  warm: { step: 0.46, chords: [[29, 57, 60, 64, 67], [36, 55, 60, 64, 67], [38, 57, 60, 65, 69], [34, 57, 62, 65, 69]], pad: 0.012, open: 700,
    bells: [[0, 1, 1], [3, 2, 1], [6, 4, 1], [10, 3, 1]], bell: 0.045 },
  // the light in the middle of it all
  heart: { step: 0.5, chords: [[34, 58, 62, 69, 74], [36, 60, 64, 67, 74], [38, 62, 65, 69, 76], [31, 58, 62, 69, 74]], pad: 0.016, open: 1500,
    bells: [[2, 4, 1], [5, 3, 1], [9, 4, 1], [14, 2, 2]], bell: 0.026, line: [81, 79, 81, 82] },
  // it is over, and it was worth it
  home: { step: 0.42, chords: [[34, 58, 62, 65, 69], [29, 57, 60, 65, 69], [36, 55, 60, 64, 67], [38, 57, 62, 65, 69]], pad: 0.022, open: 1300,
    bells: [[0, 3, 1], [4, 4, 1], [8, 2, 1], [12, 3, 1]], bell: 0.04, line: [77, 76, 79, 81] },
};

/** under the words: no louder than the race loop, and well under a blast */
const LEVEL = 0.75;
const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class Score {
  mood: Mood | null = null;
  private bus: GainNode | null = null; private next = 0; private step = 0;
  /** `out` is the music's way out, `verb` the hall and `echo` the delay */
  constructor(private ctx: AudioContext, private out: AudioNode, private verb: AudioNode, private echo: AudioNode) {}

  /** move to another piece (null: none), one fading out under the other */
  play(mood: Mood | null, fade = 1.6) {
    if (mood === this.mood) return;
    const t = this.ctx.currentTime, old = this.bus;
    if (old) { old.gain.cancelScheduledValues(t); old.gain.setTargetAtTime(0, t, fade / 3); } // (nothing more is played into it: the browser drops it)
    this.mood = mood; this.bus = null; if (!mood) return;
    const b = this.ctx.createGain(); b.gain.setValueAtTime(LEVEL, t); b.connect(this.out);
    const v = this.ctx.createGain(); v.gain.value = 0.4; b.connect(v); v.connect(this.verb);
    this.bus = b; this.step = 0; this.next = t + (old ? 0.15 : 0.5);
  }
  /** stand back for `secs` (a machine is talking), then come back up */
  hush(secs: number) {
    if (!this.bus) return; const g = this.bus.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(LEVEL * 0.3, t, 0.25); g.setTargetAtTime(LEVEL, t + Math.max(0.5, secs), 0.8);
  }
  /** put out what falls due before `until`; what a stall missed is left out */
  update(until: number) {
    if (!this.mood || !this.bus) return; const p = PIECES[this.mood], now = this.ctx.currentTime;
    if (this.next < now) { const n = Math.ceil((now + 0.005 - this.next) / p.step); this.next += n * p.step; this.step += n; }
    while (this.next < until) { this.put(p, this.next, this.step); this.next += p.step; this.step++; }
  }

  private put(p: Piece, t: number, step: number) {
    const s = step % 16, bar = Math.floor(step / 16), c = p.chords[bar % p.chords.length], held = p.step * 16;
    if (s === 0) {
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.4;
      f.frequency.setValueAtTime(p.open * 0.55, t); f.frequency.linearRampToValueAtTime(p.open, t + held * 0.55); f.frequency.linearRampToValueAtTime(p.open * 0.6, t + held + 2);
      f.connect(this.bus!);
      const up = Math.min(2.2, held * 0.3);
      for (const n of c.slice(1)) for (const d of [-6, 6]) this.hold(f, 'sawtooth', n, t, up, held, p.pad, d);
      this.hold(this.bus!, 'sine', c[0], t, up * 0.6, held, 0.07); this.hold(f, 'sawtooth', c[0], t, up, held, p.pad * 1.4);
      const l = p.line?.[bar % p.line.length];
      if (l !== undefined && (bar >= p.chords.length || this.mood === 'war')) { const g = this.ctx.createBiquadFilter(); g.type = 'lowpass'; g.frequency.value = 2200; g.connect(this.bus!); for (const d of [-5, 5]) this.hold(g, 'triangle', l, t + p.step * 2, 1.4, held - p.step * 3, 0.016, d); }
    }
    for (const [at, i, oct] of p.bells ?? []) if (at === s) {
      const n = c[Math.min(i, c.length - 1)] + 12 * oct, v = p.bell ?? 0.04;
      this.strike(n, t, v, 2.8); this.strike(n + 12, t, v * 0.22, 1.2);
    }
    const k = p.drive?.[s] ?? 0; if (k) for (const d of [-7, 7]) this.pluck(c[0] + (s % 8 === 7 ? 7 : 0), t, 0.085 * k, d);
    const m = p.drum?.[s] ?? 0; if (m) this.thump(t, 0.3 * m);
  }
  /** a held note: in slowly, out slowly, over the front of the next */
  private hold(to: AudioNode, type: OscillatorType, n: number, t: number, up: number, len: number, vol: number, detune = 0) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = mtof(n); o.detune.value = detune;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + up); g.gain.setValueAtTime(vol, t + Math.max(up, len - 0.6)); g.gain.linearRampToValueAtTime(0, t + len + up * 0.9);
    o.connect(g); g.connect(to); o.start(t); o.stop(t + len + up * 0.9 + 0.05);
  }
  /** a struck note, ringing away */
  private strike(n: number, t: number, vol: number, ring: number) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'sine'; o.frequency.value = mtof(n);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(vol * 0.001, t + ring);
    o.connect(g); g.connect(this.bus!); g.connect(this.echo); o.start(t); o.stop(t + ring + 0.05);
  }
  /** a short low bowed note */
  private pluck(n: number, t: number, vol: number, detune: number) {
    const o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = mtof(n + 12); o.detune.value = detune;
    f.type = 'lowpass'; f.frequency.setValueAtTime(620, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.22);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(vol * 0.002, t + 0.3);
    o.connect(f); f.connect(g); g.connect(this.bus!); o.start(t); o.stop(t + 0.35);
  }
  /** a big skin drum, a long way off */
  private thump(t: number, vol: number) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(88, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.18);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(vol * 0.001, t + 0.5);
    o.connect(g); g.connect(this.bus!); o.start(t); o.stop(t + 0.55);
  }
}
