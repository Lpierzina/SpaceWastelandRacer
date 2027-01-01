/**
 * Procedural Web Audio: no audio files. Everything is built from oscillators and noise, then mixed through one
 * bus: a glue compressor and a limiter on the master, a generated reverb (a long metal hall) that most effects send
 * a little into, and stereo panning.
 *
 * The sounds are layered the way a film mix layers them: an explosion is a crack, a body, a sub-bass drop, a tail of
 * falling debris and the hall answering; a door is the end of a hydraulic hiss, a thud, a ringing plate and a
 * rattle; the Veil Heart is a real two-beat heartbeat with a wash of light behind it. A ship being destroyed has a
 * file of its own (wreckSound.ts), as has the music under the cut-scenes (score.ts).
 */
import type { AbilityId, ShipKind } from '../data/racers';
import { Score, type Mood } from './score';
import { WreckSound, type WreckShot } from './wreckSound';

type NoiseKind = 'white' | 'pink' | 'brown';
export type Ambience = 'space' | 'interior' | 'cockpit' | null;
/** one engine heard in a cut-scene: how loud (0..1), where (pan -1..1), and its Doppler pitch ratio */
export interface EngineVoice { level: number; pan: number; rate: number }

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

interface EngineNodes {
  oscs: { o: OscillatorNode; mul: number }[]; filter: BiquadFilterNode; gain: GainNode; whine: OscillatorNode; whineGain: GainNode;
  roarF: BiquadFilterNode; roarGain: GainNode; boostF: BiquadFilterNode; boostGain: GainNode; sub: OscillatorNode; subGain: GainNode;
}
interface FlyNodes {
  small: { oscs: OscillatorNode[]; whine: OscillatorNode; gain: GainNode; pan: StereoPannerNode; filter: BiquadFilterNode; roarF: BiquadFilterNode };
  big: { oscs: OscillatorNode[]; gain: GainNode; pan: StereoPannerNode; filter: BiquadFilterNode };
}
const BIG_F = [41.2, 41.5, 55, 20.6];

/** a low-pass filter this high lets everything through */
const OPEN = 20000;

export class AudioSys {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private music!: GainNode; private loop!: GainNode; private sfx!: GainNode;
  /** the music passes through this on its way out: wide open, but for `muffle` */
  private under!: BiquadFilterNode;
  /** and the race's effects through these: muffled and turned down with it */
  private world!: BiquadFilterNode; private worldLvl!: GainNode;
  /** your own ship's end, past all that */
  private own!: GainNode; private wrecks: WreckSound | null = null;
  private verbIn!: GainNode; private delayIn!: GainNode;
  private buf = {} as Record<NoiseKind, AudioBuffer>;
  private eng!: EngineNodes;
  private amb!: Record<'space' | 'interior' | 'cockpit', GainNode>;
  private fly!: FlyNodes;
  private seqTime = 0; private step = 0; private musicOn = false;
  /** everything the game plays, last of all: turned down while a friend talks (voice chat is played outside all this) */
  private last!: GainNode; private talked = false;
  private vol = { master: 0.8, music: 0.6, sfx: 0.8 };

  /** Must be called from a user gesture (browser autoplay rules). */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.hidden) this.ctx.resume(); return; }
    const C = window.AudioContext ?? (window as any).webkitAudioContext; if (!C) return;
    // a little more output buffer than the minimum: a busy frame (a scene building, shaders compiling) must not
    // starve the sound card, which is heard as crackle. 40 ms is still well under a frame or two of the picture.
    let ctx: AudioContext;
    try { ctx = new C({ latencyHint: AudioSys.LATENCY }); } catch { ctx = new C(); }
    this.ctx = ctx;
    // master: a glue compressor, then a fast limiter so stacked explosions never clip
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -18; glue.knee.value = 12; glue.ratio.value = 3; glue.attack.value = 0.01; glue.release.value = 0.25;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.1;
    this.master = ctx.createGain(); this.master.connect(glue); glue.connect(lim); this.last = ctx.createGain(); lim.connect(this.last); this.last.connect(ctx.destination);
    this.under = ctx.createBiquadFilter(); this.under.type = 'lowpass'; this.under.frequency.value = OPEN; this.under.Q.value = 0.5; this.under.connect(this.master);
    this.music = ctx.createGain(); this.music.connect(this.under);
    this.loop = ctx.createGain(); this.loop.connect(this.music);
    this.world = ctx.createBiquadFilter(); this.world.type = 'lowpass'; this.world.frequency.value = OPEN; this.world.Q.value = 0.5;
    this.worldLvl = ctx.createGain(); this.world.connect(this.worldLvl); this.worldLvl.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.connect(this.world);
    this.own = ctx.createGain(); this.own.gain.value = this.vol.sfx; this.own.connect(this.master);
    for (const k of ['white', 'pink', 'brown'] as NoiseKind[]) this.buf[k] = this.makeNoise(k, 3);
    // reverb: a generated hall, sent to by both buses
    const verb = ctx.createConvolver(); verb.buffer = this.makeIR(3.4, 2.6);
    const verbOut = ctx.createGain(); verbOut.gain.value = 0.55; verb.connect(verbOut); verbOut.connect(this.master);
    this.verbIn = ctx.createGain(); this.verbIn.connect(verb);
    const musicVerb = ctx.createGain(); musicVerb.gain.value = 0.22; this.music.connect(musicVerb); musicVerb.connect(verb);
    // a dotted-eighth-ish echo for the music's arpeggio
    this.delayIn = ctx.createGain(); const dl = ctx.createDelay(1.5), fb = ctx.createGain(), dlf = ctx.createBiquadFilter();
    dl.delayTime.value = 0.34; fb.gain.value = 0.32; dlf.type = 'lowpass'; dlf.frequency.value = 2600;
    this.delayIn.connect(dl); dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(this.music);
    this.master.gain.value = this.vol.master; this.music.gain.value = this.vol.music * 0.5 * this.duckLvl; this.sfx.gain.value = this.vol.sfx;
    this.buildEngine(); this.buildBeds();
    this.film = new Score(ctx, this.music, this.verbIn, this.delayIn);
    this.wrecks = new WreckSound({
      ctx, verb: this.verbIn, osc: this.osc.bind(this), nz: this.nz.bind(this), metal: this.metal.bind(this), shaper: this.shaper.bind(this),
    }, this.own, this.sfx);
    this.seqTime = ctx.currentTime + 0.1;
    // the music is scheduled from a timer as well as from the frame loop: when the picture is slow (the GPU the
    // bottleneck, frames late) the notes still go out on time
    if (typeof setInterval === 'function') setInterval(() => this.updateMusic(), 40);
    // a hidden tab stops the frame loop: fade out and suspend, and come back where the music would be
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => this.onVisibility(document.hidden));
  }

  static readonly LATENCY = 0.04;
  /** how far ahead the music is scheduled: a stall of the main thread shorter than this is not heard at all */
  static readonly LOOKAHEAD = 0.3;
  private hidden = false;
  private onVisibility(hidden: boolean) {
    const ctx = this.ctx; if (!ctx || hidden === this.hidden) return;
    this.hidden = hidden; const t = ctx.currentTime, g = this.master.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    if (hidden) { g.setTargetAtTime(0, t, 0.02); setTimeout(() => { if (this.hidden) ctx.suspend(); }, 120); }
    else { ctx.resume(); g.setTargetAtTime(this.vol.master, t, 0.05); }
  }

  /** a friend started or stopped talking: make room for them, quickly, and come back gently */
  talkOver(on: boolean) {
    if (!this.ctx || on === this.talked) return;
    this.talked = on; this.last.gain.setTargetAtTime(on ? 0.45 : 1, this.ctx.currentTime, on ? 0.06 : 0.35);
  }
  setVolumes(master: number, music: number, sfx: number) {
    this.vol = { master, music, sfx };
    if (!this.ctx) return;
    // glide, never step: a slider dragged in Settings would otherwise zipper
    const t = this.now;
    if (!this.hidden) this.master.gain.setTargetAtTime(master, t, 0.03);
    this.music.gain.setTargetAtTime(music * 0.5 * this.duckLvl, t, 0.03); this.sfx.gain.setTargetAtTime(sfx, t, 0.03); this.own.gain.setTargetAtTime(sfx, t, 0.03);
  }

  // ---------------------------------------------------------------- building blocks
  private makeNoise(kind: NoiseKind, secs: number) {
    const ctx = this.ctx!, n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w;
      else if (kind === 'pink') { // Paul Kellet's pink filter
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    }
    return b;
  }
  /** a stereo impulse response: decaying noise that darkens as it fades (a big metal hall) */
  private makeIR(secs: number, decay: number) {
    const ctx = this.ctx!, sr = ctx.sampleRate, n = Math.floor(sr * secs), b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n; lp += (0.15 + 0.8 * (1 - k)) * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.pow(1 - k, decay) * Math.min(1, i / (sr * 0.012));
      }
    }
    return b;
  }
  /** an output for one sound: gain -> pan -> sfx, plus a reverb send. Returns the gain to connect into. */
  private out(vol: number, verb = 0.2, pan = 0) {
    const ctx = this.ctx!, g = ctx.createGain(), p = ctx.createStereoPanner();
    g.gain.value = vol; p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p); p.connect(this.sfx);
    if (verb > 0) { const s = ctx.createGain(); s.gain.value = verb; p.connect(s); s.connect(this.verbIn); }
    return g;
  }
  /** attack / hold / exponential-decay envelope on a gain param */
  private env(p: AudioParam, t: number, a: number, peak: number, d: number, hold = 0) {
    const at = Math.max(0.002, a);
    p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + at);
    if (hold) p.setValueAtTime(peak, t + at + hold);
    p.exponentialRampToValueAtTime(0.0001, t + at + hold + d);
  }
  /** an oscillator with its own envelope; it slides to `slideTo` over its whole length */
  private osc(dest: AudioNode, type: OscillatorType, f: number, t: number, a: number, peak: number, d: number, slideTo?: number, detune = 0) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + a + d);
    this.env(g.gain, t, a, peak, d); o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + d + 0.05);
    return o;
  }
  /** filtered noise with its own envelope; the filter sweeps from f0 to f1 */
  private nz(dest: AudioNode, kind: NoiseKind, type: BiquadFilterType, t: number, a: number, peak: number, d: number, f0: number, f1 = f0, q = 0.7) {
    const ctx = this.ctx!, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.buf[kind]; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + a + d);
    this.env(g.gain, t, a, peak, d); s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 2); s.stop(t + a + d + 0.05);
    return f;
  }
  /** a struck metal plate: inharmonic partials, each ringing for its own time */
  private metal(dest: AudioNode, t: number, base: number, vol: number, ring: number) {
    [1, 1.58, 2.31, 3.17, 4.11, 5.43, 6.9].forEach((r, i) => this.osc(dest, 'sine', base * r * rnd(0.995, 1.005), t, 0.002, vol / (1 + i * 0.7), ring / (1 + i * 0.45)));
  }
  /** crackle: tiny bright grains spread over `secs`, thinning out */
  private crackle(dest: AudioNode, t: number, secs: number, n: number, vol: number, f = 2500) {
    for (let i = 0; i < n; i++) {
      const k = Math.pow(Math.random(), 1.6) * secs;
      this.nz(dest, 'white', 'bandpass', t + k, 0.002, vol * rnd(0.3, 1) * (1 - 0.6 * k / secs), rnd(0.02, 0.07), f * rnd(0.6, 1.8), f * rnd(0.3, 0.9), 1.5);
    }
  }
  private shaper(amount: number) {
    const sh = this.ctx!.createWaveShaper(), c = new Float32Array(512);
    for (let i = 0; i < 512; i++) { const x = i / 255.5 - 1; c[i] = Math.tanh(x * amount); }
    sh.curve = c; sh.oversample = '2x'; // (saturation makes harmonics past the top of the band: without this they fold back as fizz)
    return sh;
  }
  private get now() { return this.ctx!.currentTime; }

  // ---------------------------------------------------------------- the player's engine
  private buildEngine() {
    const ctx = this.ctx!, o = this.out(1, 0.06);
    const gain = ctx.createGain(); gain.gain.value = 0;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 400; filter.Q.value = 3;
    const sh = this.shaper(2.2); filter.connect(sh); sh.connect(gain); gain.connect(o);
    // core burn: two detuned saws and a square an octave down
    const oscs = ([['sawtooth', 1, 0], ['sawtooth', 1, 11], ['square', 0.5, -6]] as const).map(([type, mul, det]) => {
      const x = ctx.createOscillator(); x.type = type; x.frequency.value = 60 * mul; x.detune.value = det; x.connect(filter); x.start();
      return { o: x, mul };
    });
    // flutter: the burn is never perfectly steady
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 17; lg.gain.value = 140; lfo.connect(lg); lg.connect(filter.detune); lfo.start();
    // turbine whine
    const whine = ctx.createOscillator(), whineGain = ctx.createGain(); whine.type = 'sine'; whine.frequency.value = 600; whineGain.gain.value = 0;
    whine.connect(whineGain); whineGain.connect(o); whine.start();
    // roar: brown noise through a band that climbs with speed
    const rs = ctx.createBufferSource(); rs.buffer = this.buf.brown; rs.loop = true;
    const roarF = ctx.createBiquadFilter(); roarF.type = 'bandpass'; roarF.frequency.value = 300; roarF.Q.value = 0.9;
    const roarGain = ctx.createGain(); roarGain.gain.value = 0; rs.connect(roarF); roarF.connect(roarGain); roarGain.connect(o); rs.start();
    // sub-bass weight
    const sub = ctx.createOscillator(), subGain = ctx.createGain(); sub.type = 'sine'; sub.frequency.value = 40; subGain.gain.value = 0;
    sub.connect(subGain); subGain.connect(o); sub.start();
    // afterburner: pink noise, low and wide
    const bs = ctx.createBufferSource(); bs.buffer = this.buf.pink; bs.loop = true;
    const boostF = ctx.createBiquadFilter(); boostF.type = 'lowpass'; boostF.frequency.value = 900; boostF.Q.value = 0.5;
    const boostGain = ctx.createGain(); boostGain.gain.value = 0; bs.connect(boostF); boostF.connect(boostGain); boostGain.connect(o); bs.start();
    this.eng = { oscs, filter, gain, whine, whineGain, roarF, roarGain, boostF, boostGain, sub, subGain };
  }

  /** how fast you were last going (your wreck winds down from there) */
  private rev = 0;
  /** `reserves`: the boost is the Reserves (a tighter, higher burn) */
  engine(speed: number, boosting: boolean, on: boolean, reserves = false) {
    if (!this.ctx) return; const t = this.now, e = this.eng;
    const s = Math.max(0, speed), f = 38 + s * 0.085; if (on) this.rev = s;
    for (const { o, mul } of e.oscs) o.frequency.setTargetAtTime(f * mul, t, 0.06);
    e.filter.frequency.setTargetAtTime(220 + s * 1.4 + (boosting ? 900 : 0), t, 0.08);
    e.gain.gain.setTargetAtTime(on ? 0.06 + Math.min(0.04, s / 6000) : 0, t, 0.12);
    e.whine.frequency.setTargetAtTime(420 + s * 0.9 + (boosting ? (reserves ? 520 : 260) : 0), t, 0.15);
    e.whineGain.gain.setTargetAtTime(on ? 0.006 + Math.min(0.018, s / 90000) : 0, t, 0.15);
    e.roarF.frequency.setTargetAtTime(180 + s * 0.55, t, 0.1);
    e.roarGain.gain.setTargetAtTime(on ? 0.12 + Math.min(0.22, s / 6000) : 0, t, 0.12);
    e.sub.frequency.setTargetAtTime(f * 0.5, t, 0.1);
    e.subGain.gain.setTargetAtTime(on ? 0.12 : 0, t, 0.15);
    e.boostF.frequency.setTargetAtTime(boosting ? (reserves ? 2300 : 1500) : 600, t, 0.1);
    e.boostGain.gain.setTargetAtTime(on && boosting ? 0.32 : 0, t, boosting ? 0.05 : 0.18);
  }

  // ---------------------------------------------------------------- cut-scene beds
  private buildBeds() {
    const ctx = this.ctx!;
    const loop = (kind: NoiseKind, type: BiquadFilterType, f: number, q: number, dest: AudioNode, vol: number) => {
      const s = ctx.createBufferSource(); s.buffer = this.buf[kind]; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = ctx.createGain(); g.gain.value = vol; s.connect(fl); fl.connect(g); g.connect(dest); s.start(); return fl;
    };
    const tone = (f: number, type: OscillatorType, vol: number, dest: AudioNode) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.value = vol; o.connect(g); g.connect(dest); o.start(); return o;
    };
    // space: a deep, slow rumble and a faint moving hiss (the hulls, the distance, the size of it)
    const space = ctx.createGain(); space.gain.value = 0; space.connect(this.out(1, 0.3));
    loop('brown', 'lowpass', 85, 0.6, space, 0.5);
    const sw = loop('pink', 'bandpass', 500, 1.2, space, 0.05);
    const l1 = ctx.createOscillator(), l1g = ctx.createGain(); l1.frequency.value = 0.06; l1g.gain.value = 300; l1.connect(l1g); l1g.connect(sw.frequency); l1.start();
    tone(36.7, 'sine', 0.05, space);
    // interior: mains hum and air handling
    const interior = ctx.createGain(); interior.gain.value = 0; interior.connect(this.out(1, 0.1));
    tone(50, 'sine', 0.05, interior); tone(100, 'sine', 0.025, interior); tone(150, 'triangle', 0.008, interior);
    loop('pink', 'lowpass', 650, 0.5, interior, 0.12); loop('brown', 'lowpass', 120, 0.5, interior, 0.25);
    // cockpit: the airframe's own hum and the life support
    const cockpit = ctx.createGain(); cockpit.gain.value = 0; cockpit.connect(this.out(1, 0.05));
    loop('brown', 'lowpass', 160, 0.8, cockpit, 0.55); loop('pink', 'bandpass', 1800, 2, cockpit, 0.03); tone(73, 'sawtooth', 0.006, cockpit);
    this.amb = { space, interior, cockpit };
    // fly-by engines: a small craft (burn, whine and roar) and a capital ship (a slow, enormous drone)
    const sp = ctx.createStereoPanner(), sg = ctx.createGain(); sg.gain.value = 0; sg.connect(sp); sp.connect(this.sfx);
    const sv = ctx.createGain(); sv.gain.value = 0.25; sp.connect(sv); sv.connect(this.verbIn);
    const sf = ctx.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.value = 900; sf.Q.value = 2; sf.connect(sg);
    const soscs = [0, 9].map(d => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 90; o.detune.value = d; o.connect(sf); o.start(); return o; });
    const whine = tone(900, 'sine', 0.05, sg);
    const roarF = loop('brown', 'bandpass', 500, 0.8, sg, 1.2);
    const bp = ctx.createStereoPanner(), bg = ctx.createGain(); bg.gain.value = 0; bg.connect(bp); bp.connect(this.sfx);
    const bv = ctx.createGain(); bv.gain.value = 0.4; bp.connect(bv); bv.connect(this.verbIn);
    const bf = ctx.createBiquadFilter(); bf.type = 'lowpass'; bf.frequency.value = 180; bf.Q.value = 1; bf.connect(bg);
    const boscs = (['sawtooth', 'sawtooth', 'triangle', 'sine'] as OscillatorType[]).map((ty, i) => tone(BIG_F[i], ty, 0.3, bf));
    loop('brown', 'lowpass', 90, 0.7, bg, 0.8);
    this.fly = { small: { oscs: soscs, whine, gain: sg, pan: sp, filter: sf, roarF }, big: { oscs: boscs, gain: bg, pan: bp, filter: bf } };
  }
  /** the room a cut-scene is in (null: silence) */
  ambience(kind: Ambience) {
    if (!this.ctx) return; const t = this.now, lv = { space: 0.5, interior: 0.45, cockpit: 0.4 };
    for (const k of ['space', 'interior', 'cockpit'] as const) this.amb[k].gain.setTargetAtTime(kind === k ? lv[k] : 0, t, 0.6);
  }
  /** engines heard in a cut-scene: the loudest small craft and the loudest capital ship near the camera */
  flyby(small: EngineVoice, big: EngineVoice) {
    if (!this.ctx) return; const t = this.now, s = this.fly.small, b = this.fly.big;
    const r = Math.max(0.5, Math.min(1.8, small.rate));
    for (const o of s.oscs) o.frequency.setTargetAtTime(95 * r, t, 0.05);
    s.whine.frequency.setTargetAtTime(1100 * r, t, 0.05);
    s.filter.frequency.setTargetAtTime(500 + small.level * 1800, t, 0.05);
    s.roarF.frequency.setTargetAtTime(380 * r + small.level * 600, t, 0.05);
    s.gain.gain.setTargetAtTime(Math.min(1, small.level) * 0.22, t, 0.06); s.pan.pan.setTargetAtTime(small.pan, t, 0.05);
    const rb = Math.max(0.7, Math.min(1.4, big.rate));
    b.oscs.forEach((o, i) => o.frequency.setTargetAtTime(BIG_F[i] * rb, t, 0.2));
    b.filter.frequency.setTargetAtTime(110 + big.level * 260, t, 0.2);
    b.gain.gain.setTargetAtTime(Math.min(1, big.level) * 0.3, t, 0.2); b.pan.pan.setTargetAtTime(big.pan * 0.6, t, 0.2);
  }

  // ---------------------------------------------------------------- the Veil Heart
  private duckLvl = 1;
  /** fade the music to `level` (0..1 of its volume) over `secs`: the Veil Heart's final lap fades it out for the transmission */
  musicFade(level: number, secs: number) {
    this.duckLvl = level; if (!this.ctx) return;
    const g = this.music.gain, t = this.now;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(this.vol.music * 0.5 * level + 1e-4, t + Math.max(0.02, secs));
  }
  private txNodes: AudioScheduledSourceNode[] = [];
  /**
   * A transmission from twelve years ago, played over a broken radio: a static bed, voices (procedural babble through
   * vowel formants, no words), Node 0's clean note, and the volleys of the first battle. `cues` are in seconds from now.
   */
  transmission(cues: { at: number; kind: 'voice' | 'node' | 'fire'; dur: number; pitch?: number }[], total: number) {
    this.transmissionStop();
    if (!this.ctx) return; const ctx = this.ctx, t0 = this.now + 0.05;
    // the radio: band-limited and clipped, in a little of the hall
    const bus = ctx.createGain(); bus.gain.value = 0.9;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    const clip = this.shaper(3.2); bus.connect(hp); hp.connect(clip); clip.connect(lp); lp.connect(this.out(1, 0.15));
    const keep = <T extends AudioScheduledSourceNode>(n: T) => { this.txNodes.push(n); return n; };
    const st = keep(ctx.createBufferSource()); st.buffer = this.buf.white; st.loop = true;
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2200; sf.Q.value = 0.4;
    const sg = ctx.createGain(); sg.gain.setValueAtTime(0.0001, t0); sg.gain.linearRampToValueAtTime(0.06, t0 + 0.6);
    for (let k = 0.8; k < total - 1; k += 0.25 + Math.random() * 0.6) { sg.gain.setValueAtTime(0.06 + Math.random() * 0.12, t0 + k); sg.gain.setValueAtTime(0.05, t0 + k + 0.04); }
    sg.gain.linearRampToValueAtTime(0.0001, t0 + total);
    st.connect(sf); sf.connect(sg); sg.connect(bus); st.start(t0); st.stop(t0 + total + 0.1);
    const VOWELS = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [660, 1720]];
    for (const c of cues) {
      const t = t0 + c.at;
      if (c.kind === 'voice') {
        const o = keep(ctx.createOscillator()); o.type = 'sawtooth';
        const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(); f1.type = f2.type = 'bandpass'; f1.Q.value = 6; f2.Q.value = 9;
        const g = ctx.createGain(), g2 = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g2.gain.value = 0.6;
        const base = c.pitch ?? 110;
        for (let k = 0; k < c.dur; k += 0.11 + Math.random() * 0.12) {
          const v = VOWELS[Math.floor(Math.random() * VOWELS.length)], tk = t + k;
          o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.25), tk);
          f1.frequency.setValueAtTime(v[0], tk); f2.frequency.setValueAtTime(v[1], tk);
          g.gain.setTargetAtTime(Math.random() < 0.18 ? 0.0001 : 0.5 + Math.random() * 0.3, tk, 0.015);
        }
        g.gain.setTargetAtTime(0.0001, t + c.dur, 0.03);
        o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g2); g2.connect(g); g.connect(bus);
        o.start(t); o.stop(t + c.dur + 0.3);
      } else if (c.kind === 'node') {
        // Node 0: one clean note, untouched by the broken radio, a little too steady
        const o = this.out(1, 0.5);
        for (const [f, v] of [[880, 0.09], [1320, 0.035], [440, 0.05]] as const) {
          const x = keep(ctx.createOscillator()), g = ctx.createGain(); x.type = 'sine'; x.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.08); g.gain.setValueAtTime(v, t + c.dur - 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + c.dur);
          x.connect(g); g.connect(o); x.start(t); x.stop(t + c.dur + 0.05);
        }
      } else {
        // the first volley: both lines firing, a ragged string of distant guns
        for (let k = 0; k < c.dur; k += 0.07 + Math.random() * 0.16) {
          const s = keep(ctx.createBufferSource()); s.buffer = this.buf.brown;
          const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400 + Math.random() * 900;
          const g = ctx.createGain(), tk = t + k, v = 0.35 + Math.random() * 0.45;
          g.gain.setValueAtTime(v, tk); g.gain.exponentialRampToValueAtTime(0.0001, tk + 0.4);
          s.connect(f); f.connect(g); g.connect(bus); s.start(tk, Math.random() * 2); s.stop(tk + 0.45);
        }
      }
    }
  }
  transmissionStop() { for (const n of this.txNodes) { try { n.stop(); } catch { /* not started */ } } this.txNodes = []; }

  /** one heartbeat, lub-dub, starting at `t` */
  private beat(o: AudioNode, t: number, v: number) {
    this.osc(o, 'sine', 62, t, 0.008, 0.55 * v, 0.24, 34);
    this.nz(o, 'brown', 'lowpass', t, 0.006, 0.7 * v, 0.2, 190, 70, 1);
    this.osc(o, 'sine', 74, t + 0.27, 0.008, 0.38 * v, 0.2, 42);
    this.nz(o, 'brown', 'lowpass', t + 0.27, 0.006, 0.45 * v, 0.17, 230, 80, 1);
  }
  /** the Heart drawing breath: a heartbeat, then a slow riser over the warning (telegraphs the next pulse) */
  heartWarn(warn: number) {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.35);
    this.beat(o, t, 0.8);
    this.nz(o, 'pink', 'bandpass', t + 0.3, warn, 0.09, 0.15, 300, 2400, 3);
    this.osc(o, 'triangle', 110, t + 0.3, warn, 0.035, 0.1, 330);
    this.osc(o, 'sine', 30, t + 0.3, warn, 0.12, 0.2, 45);
  }
  /** a pulse of the Heart passing through: a heartbeat you feel, then a violet wash of light (v 0..1) */
  heartPulse(v = 1) {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.45);
    this.beat(o, t, v);
    this.osc(o, 'sine', 40, t + 0.05, 0.12, 0.32 * v, 1.4, 24);
    // the wash: filtered noise blooming open, and a high shimmer chord in the hall
    this.nz(o, 'pink', 'bandpass', t + 0.12, 0.16, 0.3 * v, 1.3, 500, 2800, 0.8);
    this.nz(o, 'white', 'highpass', t + 0.15, 0.25, 0.014 * v, 1.1, 5000, 7000, 0.5);
    [440, 554.4, 659.3, 880].forEach((f, i) => this.osc(o, 'sine', f, t + 0.18 + i * 0.03, 0.2, 0.03 * v, 1.4, undefined, (i - 1.5) * 6));
  }
  /** THE HEART WAKES: two heartbeats, a sub drop, a long roaring wash of light, and a chord swelling under it */
  greatPulse() {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.6);
    this.beat(o, t, 1); this.beat(o, t + 0.55, 1.1);
    this.osc(o, 'sine', 95, t + 0.9, 0.02, 0.7, 3.6, 18);
    this.nz(o, 'pink', 'lowpass', t + 0.9, 0.35, 0.6, 3.4, 300, 6500, 0.6);
    this.nz(o, 'brown', 'lowpass', t + 0.9, 0.05, 0.8, 2.8, 400, 60, 0.7);
    this.crackle(o, t + 1.0, 2.4, 26, 0.12, 3200);
    const pad = this.ctx.createBiquadFilter(); pad.type = 'lowpass'; pad.Q.value = 1.5;
    pad.frequency.setValueAtTime(300, t + 0.9); pad.frequency.exponentialRampToValueAtTime(3800, t + 3); pad.connect(o);
    [146.8, 220, 293.7, 349.2, 440, 587.3].forEach((f, i) => { for (const d of [-9, 9]) this.osc(pad, 'sawtooth', f, t + 1 + i * 0.05, 0.9, 0.022, 3.8, undefined, d); });
    [1760, 2349, 2637].forEach((f, i) => this.osc(o, 'sine', f, t + 1.3 + i * 0.1, 0.05, 0.025, 2.4, f * 0.5));
  }
  /** cut-scene notes: Node 0's (one clean, too-steady note) and K-7's (a different one: warm, and it resolves) */
  note(kind: 'node' | 'k7') {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.55);
    if (kind === 'node') { this.osc(o, 'sine', 880, t, 0.05, 0.1, 1.4); this.osc(o, 'sine', 1320, t, 0.05, 0.03, 1.2); this.osc(o, 'sine', 440, t, 0.05, 0.05, 1.4); return; }
    [523.3, 659.3, 784, 1046.5].forEach((f, i) => { this.osc(o, 'triangle', f, t + i * 0.18, 0.02, 0.07, 3.2 - i * 0.3); this.osc(o, 'sine', f * 2, t + i * 0.18, 0.02, 0.015, 1.5); });
  }
  /** a championship relic crystal: a high glass chime */
  relic() { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.5); [1568, 2093, 2637].forEach((f, i) => this.metal(o, t + i * 0.06, f, 0.04, 1.2)); }

  // ---------------------------------------------------------------- impacts and explosions
  /** an explosion close by: crack, body, sub drop, falling debris, and the hall answering */
  explode() {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.45, rnd(-0.15, 0.15));
    this.nz(o, 'white', 'highpass', t, 0.002, 0.7, 0.09, 1800, 900, 0.5);
    const sh = this.shaper(2.5); sh.connect(o);
    this.nz(sh, 'pink', 'lowpass', t, 0.01, 1.2, 1.9, 3200, 110, 0.8);
    this.osc(o, 'sine', 75, t, 0.005, 0.75, 2.1, 22);
    this.nz(o, 'brown', 'lowpass', t + 0.1, 0.25, 0.8, 3.2, 160, 50, 0.6);
    this.crackle(o, t + 0.15, 2.2, 28, 0.18, 2200);
  }
  /** your ship is gone (core/wreckSound.ts). `shot`: the crash cam's, null with it off */
  wreck(kind: ShipKind, shot: WreckShot | null) { if (this.ctx) this.wrecks!.start(kind, shot, this.rev); }
  /** the crash cam is `t` seconds in: its sound keeps step with the picture */
  wreckAt(t: number) { if (this.ctx) this.wrecks!.at(t); }
  /** the crash cam is over */
  wreckEnd() { if (this.ctx) this.wrecks!.stop(); }
  /** back in the race: your engine catches */
  relight(kind: ShipKind) { if (this.ctx) this.wrecks!.relight(kind); }
  /** a rival's ship is gone: `v` 0..1 how near, `pan` which side */
  rivalWreck(kind: ShipKind, v: number, pan: number) { if (this.ctx) this.wrecks!.rival(kind, v, pan); }
  /** time slowed down: the music and the race as if under water, the race further off as well. Or back as they were */
  muffle(on: boolean) {
    if (!this.ctx) return; const t = this.now, secs = on ? 0.12 : 0.25, g = this.worldLvl.gain;
    for (const [f, to] of [[this.under.frequency, 420], [this.world.frequency, 360]] as const) { f.cancelScheduledValues(t); f.setValueAtTime(f.value, t); f.exponentialRampToValueAtTime(on ? to : OPEN, t + secs); }
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(on ? 0.4 : 1, t + secs);
  }
  /** a distant capital-ship explosion: a long low roll, quieter and darker with distance (v 0..1) */
  boom(v: number) {
    if (v < 0.03 || !this.ctx) return; const t = this.now, o = this.out(1, 0.55, rnd(-0.5, 0.5)), k = Math.min(1, v);
    this.nz(o, 'white', 'bandpass', t, 0.003, 0.25 * k * k, 0.12, 1400, 500, 0.8);
    this.nz(o, 'brown', 'lowpass', t, 0.03, 0.35 + k * 0.75, 1.2 + k * 1.8, 220 + k * 600, 55, 0.6);
    this.osc(o, 'sine', 58, t, 0.01, 0.15 + k * 0.45, 0.8 + k * 0.9, 24);
    this.crackle(o, t + 0.12, 0.6 + k * 1.2, Math.round(3 + k * 10), 0.06 + k * 0.08, 1700);
  }
  /** a heavy door or a crusher slamming: hydraulics, a thud, a ringing plate and a rattle (v 0..1 loudness) */
  clang(v: number) {
    if (v < 0.03 || !this.ctx) return; const t = this.now, o = this.out(1, 0.4), big = Math.min(1, v), base = 95 + (1 - big) * 260;
    if (big > 0.4) this.nz(o, 'white', 'bandpass', t, 0.02, 0.05 * big, 0.12, 4200, 2500, 2);
    this.osc(o, 'sine', 95, t, 0.003, 0.6 * big, 0.45, 38);
    this.nz(o, 'brown', 'lowpass', t, 0.003, 0.7 * big, 0.35, 700, 90, 0.8);
    this.nz(o, 'white', 'bandpass', t, 0.001, 0.3 * big, 0.05, 2600, 1200, 1);
    this.metal(o, t, base, 0.26 * Math.sqrt(big), 0.9 + big * 1.8);
    this.metal(o, t + 0.004, base * 2.13, 0.08 * Math.sqrt(big), 0.6 + big);
    for (const d of [0.07, 0.13, 0.22]) this.nz(o, 'white', 'bandpass', t + d * rnd(0.8, 1.2), 0.001, 0.08 * big, 0.04, 3200, 1800, 3);
  }
  /** you hit something hard */
  hit(strength: number) {
    if (!this.ctx) return; const t = this.now, s = Math.min(1.2, strength), o = this.out(1, 0.15);
    this.nz(o, 'white', 'bandpass', t, 0.002, 0.3 + s * 0.15, 0.06, 2400, 1200, 0.7);
    this.nz(o, 'brown', 'lowpass', t, 0.004, 0.6 + s * 0.4, 0.35 + s * 0.2, 1200, 120, 0.8);
    this.osc(o, 'sine', 110, t, 0.003, 0.4 + s * 0.2, 0.3, 42);
    this.metal(o, t, 280 * rnd(0.9, 1.1), 0.04 + s * 0.03, 0.5);
    this.crackle(o, t + 0.03, 0.3, 5, 0.08, 3000);
  }
  /** ploughing through small debris */
  smash() {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.12, rnd(-0.3, 0.3));
    for (let i = 0; i < 5; i++) this.nz(o, 'white', 'bandpass', t + i * rnd(0.015, 0.03), 0.001, 0.22, rnd(0.04, 0.08), rnd(1800, 4200), 900, 1.2);
    this.osc(o, 'sine', 140, t, 0.002, 0.25, 0.15, 60);
    this.metal(o, t, 520 * rnd(0.9, 1.15), 0.025, 0.25);
  }
  /** grinding along a hull */
  scrape() {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.1), f = this.nz(o, 'white', 'bandpass', t, 0.01, 0.2, 0.26, 3600, 2200, 3);
    for (let k = 0; k < 0.24; k += 0.02) f.frequency.setValueAtTime(rnd(2400, 4800), t + k);
    this.osc(o, 'sawtooth', 170, t, 0.01, 0.045, 0.2, 120);
  }
  /** a near miss: a big whoosh past you on the wreck's side (`side` -1 left .. 1 right), with a soft climbing note up the combo */
  nearMiss(combo: number, side = Math.random() < 0.5 ? -1 : 1) {
    if (!this.ctx) return; const ctx = this.ctx, t = this.now, k = (Math.min(combo, 6) - 1) / 5;
    // WHOOSH: the wreck tears past on its own side. Air that rushes up to it and falls away behind (the pitch climbs, then
    // drops), a hiss right at the pass, and a push from underneath as the speed comes
    const pan = ctx.createStereoPanner(); pan.connect(this.sfx); pan.pan.setValueAtTime(side * 0.45, t); pan.pan.linearRampToValueAtTime(side * 0.95, t + 0.14);
    const air = this.nz(pan, 'pink', 'bandpass', t, 0.1, 0.62 + 0.16 * k, 1.6, 420, 420, 0.9).frequency;
    air.exponentialRampToValueAtTime(1900 + 900 * k, t + 0.13); air.exponentialRampToValueAtTime(230, t + 0.75);
    const hiss = this.nz(pan, 'white', 'bandpass', t, 0.08, 0.13 + 0.05 * k, 0.6, 2200, 2200, 0.7).frequency;
    hiss.exponentialRampToValueAtTime(5600, t + 0.11); hiss.exponentialRampToValueAtTime(700, t + 0.5);
    const o = this.out(1, 0.2);
    this.osc(o, 'sine', 128, t, 0.06, 0.24, 0.7, 44);
    // up the combo, a soft note over it that climbs
    if (combo > 1) this.osc(o, 'triangle', 700 + k * 450, t + 0.05, 0.01, 0.05, 0.16, 1400 + k * 600);
  }
  /** brushing the corridor's force wall */
  wall() { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.1); this.nz(o, 'white', 'bandpass', t, 0.005, 0.12, 0.14, 5000, 3000, 4); this.osc(o, 'square', 60, t, 0.005, 0.03, 0.12); this.osc(o, 'sawtooth', 120, t, 0.005, 0.02, 0.1); }
  /** through a gate ring; `k` 0..1: how much more boost it gave than the leader's (the chime climbs higher, with a rush of thrust under it) */
  gate(k = 0) {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.35), f = 1 + 0.25 * k;
    this.osc(o, 'sine', 1200, t, 0.004, 0.1, 0.18, 1700 * f); this.osc(o, 'triangle', 1800, t + 0.04, 0.004, 0.05, 0.22, 2400 * f);
    if (k > 0.05) { this.osc(o, 'sine', 1800 * f, t + 0.1, 0.004, 0.06 * k, 0.24, 2900 * f); this.nz(o, 'pink', 'bandpass', t, 0.03, 0.22 * k, 0.32, 500, 2200, 1); }
  }
  miss() { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.15); this.osc(o, 'sawtooth', 160, t, 0.01, 0.1, 0.35, 105); this.osc(o, 'square', 80, t, 0.01, 0.05, 0.35, 55); }
  /** boost pressed with an empty bar: the engine coughing */
  trick(dir: number) {
    if (!this.ctx) return; const ctx = this.ctx, t = this.now;
    // the hull goes round: air that swings from one ear to the other and back while its pitch climbs, over a kick, and a
    // bright fifth as it comes level again
    const pan = ctx.createStereoPanner(); pan.connect(this.sfx); pan.pan.setValueAtTime(-dir * 0.8, t); pan.pan.linearRampToValueAtTime(dir * 0.8, t + 0.25); pan.pan.linearRampToValueAtTime(-dir * 0.5, t + 0.5);
    this.nz(pan, 'pink', 'bandpass', t, 0.06, 0.5, 0.52, 500, 3200, 1.8);
    this.nz(pan, 'white', 'bandpass', t + 0.05, 0.1, 0.12, 0.42, 2600, 7000, 1.2);
    const o = this.out(1, 0.25);
    this.osc(o, 'sine', 150, t, 0.004, 0.26, 0.4, 52);
    this.osc(o, 'triangle', 330, t, 0.03, 0.07, 0.5, 1320);
    for (const [f, d] of [[1174, 0.42], [1760, 0.48]]) this.osc(o, 'sine', f, t + d, 0.004, 0.06, 0.4);
  }
  empty() {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.05);
    for (const d of [0, 0.11]) { this.nz(o, 'brown', 'lowpass', t + d, 0.003, 0.4, 0.08, 500, 120, 2); this.osc(o, 'square', 200 - d * 200, t + d, 0.003, 0.04, 0.08); }
  }
  pickup() { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.3); this.osc(o, 'square', 880, t, 0.003, 0.05, 0.08); this.osc(o, 'triangle', 1320, t + 0.07, 0.003, 0.08, 0.16); this.osc(o, 'sine', 2640, t + 0.07, 0.003, 0.02, 0.2); }
  /** a boost pad or a speed reward: the afterburner kicks */
  boostPad() {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.25);
    this.nz(o, 'pink', 'highpass', t, 0.05, 0.3, 0.45, 400, 5000, 0.8);
    this.osc(o, 'sawtooth', 220, t, 0.02, 0.06, 0.42, 1300);
    this.osc(o, 'sine', 70, t, 0.005, 0.35, 0.3, 40);
  }
  blackBox() { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.4); [660, 880, 1100, 1320].forEach((f, i) => { this.osc(o, 'triangle', f, t + i * 0.08, 0.004, 0.1, 0.2); this.osc(o, 'sine', f * 2, t + i * 0.08, 0.004, 0.02, 0.2); }); }
  countdown(go: boolean) {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.35);
    this.osc(o, 'square', go ? 880 : 440, t, 0.004, 0.08, go ? 0.6 : 0.24); this.osc(o, 'sine', go ? 1760 : 880, t, 0.004, 0.05, go ? 0.7 : 0.25);
    if (go) { this.osc(o, 'sine', 55, t, 0.005, 0.4, 0.6, 35); this.nz(o, 'pink', 'highpass', t, 0.05, 0.2, 0.6, 300, 4000); }
  }
  lap() { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.35); [523, 659, 784].forEach((f, i) => { this.osc(o, 'triangle', f, t + i * 0.1, 0.004, 0.11, 0.28); this.osc(o, 'sine', f * 2, t + i * 0.1, 0.004, 0.025, 0.3); }); }
  /** a Crossfire laser battery firing close by: the charge, the beam's tearing hiss, the hall shaking */
  zap() {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.35, rnd(-0.4, 0.4));
    this.osc(o, 'sine', 300, t, 0.08, 0.06, 0.05, 1400);
    this.osc(o, 'sawtooth', 2400, t + 0.1, 0.004, 0.06, 0.38, 180);
    this.osc(o, 'square', 1200, t + 0.1, 0.004, 0.02, 0.3, 90, 7);
    this.nz(o, 'white', 'bandpass', t + 0.1, 0.004, 0.15, 0.4, 6500, 1800, 2);
    this.osc(o, 'sine', 65, t + 0.1, 0.004, 0.3, 0.45, 30);
  }
  /** a racer's ability firing: each has its own sound */
  ability(kind: AbilityId) {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.3);
    if (kind === 'towHook') { // a harpoon gun: the charge's chunk, the cable whizzing out, the hook biting
      this.nz(o, 'brown', 'lowpass', t, 0.002, 0.5, 0.12, 900, 150, 1); this.osc(o, 'sine', 120, t, 0.002, 0.25, 0.12, 50);
      this.osc(o, 'sawtooth', 1600, t + 0.03, 0.005, 0.04, 0.25, 500); this.nz(o, 'white', 'highpass', t + 0.03, 0.01, 0.08, 0.25, 4000, 7000, 1);
      this.metal(o, t + 0.26, 640, 0.05, 0.4);
    } else if (kind === 'phaseDash') { // out of phase: a shimmering upward sweep, the world pulled thin
      for (const d of [-12, 0, 12]) this.osc(o, 'sine', 400, t, 0.04, 0.05, 0.5, 2600, d);
      this.osc(o, 'triangle', 800, t + 0.05, 0.04, 0.04, 0.5, 3400);
      this.nz(o, 'pink', 'bandpass', t, 0.3, 0.15, 0.3, 600, 6000, 2);
    } else if (kind === 'ramCharge') { // the ram shield winding up: a rising growl and a heavy rumble
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 8; f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.55); f.connect(o);
      this.osc(f, 'sawtooth', 70, t, 0.05, 0.14, 0.6, 165); this.osc(f, 'sawtooth', 70.6, t, 0.05, 0.14, 0.6, 166);
      this.nz(o, 'brown', 'lowpass', t, 0.05, 0.5, 0.6, 500, 200);
    } else if (kind === 'bombDrop') { // a mining charge let go: the latch, the iron ball rolling out, and its fuse, ticking faster as it falls behind
      this.nz(o, 'brown', 'lowpass', t, 0.002, 0.55, 0.16, 700, 160, 1); this.metal(o, t, 210, 0.09, 0.35); this.osc(o, 'sine', 95, t + 0.07, 0.003, 0.4, 0.2, 48);
      this.nz(o, 'pink', 'bandpass', t + 0.08, 0.1, 0.22, 0.5, 400, 1900, 1.2);
      for (let i = 0, at = 0.3, gap = 0.34; i < 7; i++, at += gap, gap *= 0.8) this.osc(o, 'square', 1240, t + at, 0.002, 0.055 * (1 - i / 9), 0.03);
    } else if (kind === 'juiceUp') { // a can cracked open, two gulps, and the whole rig waking up
      this.nz(o, 'white', 'highpass', t, 0.002, 0.34, 0.05, 5200, 3000, 1); this.nz(o, 'white', 'bandpass', t + 0.04, 0.01, 0.2, 0.28, 7000, 3800, 1.5);
      for (const d of [0.22, 0.36]) this.osc(o, 'sine', 190, t + d, 0.01, 0.26, 0.09, 430);
      for (const d of [-9, 9]) this.osc(o, 'sawtooth', 110, t + 0.44, 0.05, 0.07, 0.6, 880, d);
      this.osc(o, 'triangle', 660, t + 0.5, 0.03, 0.12, 0.45, 1980); this.nz(o, 'pink', 'bandpass', t + 0.44, 0.2, 0.28, 0.4, 500, 5200, 1.4);
    } else { // EMP: an electric discharge, a low thump, everything crackling down
      this.nz(o, 'white', 'bandpass', t, 0.002, 0.3, 0.12, 3000, 800, 1); this.osc(o, 'sine', 80, t, 0.003, 0.45, 0.5, 30);
      this.osc(o, 'sawtooth', 2400, t, 0.005, 0.05, 0.5, 120); this.crackle(o, t + 0.05, 0.6, 18, 0.12, 4000);
    }
  }
  /** your ability has a charge back: a cell charging the last of the way, and a small bright ping */
  abilityReady() { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.2); this.osc(o, 'triangle', 392, t, 0.02, 0.075, 0.14, 588); this.osc(o, 'sine', 1176, t + 0.13, 0.004, 0.06, 0.4); this.osc(o, 'sine', 1764, t + 0.13, 0.004, 0.022, 0.3); }
  /** a mining charge going off, v 0..1 by how near: a hard crack, the blast, rock coming down (shorter and drier than a ship's end) */
  bomb(v: number) {
    if (v < 0.04 || !this.ctx) return; const t = this.now, o = this.out(1, 0.4, rnd(-0.25, 0.25)), k = Math.min(1, v);
    this.nz(o, 'white', 'highpass', t, 0.001, 0.55 * k * k, 0.05, 2200, 900, 0.6);
    this.nz(o, 'pink', 'lowpass', t, 0.004, 0.25 + 0.75 * k, 0.75, 900 + 2100 * k, 120, 0.8);
    this.osc(o, 'sine', 105, t, 0.003, 0.2 + 0.5 * k, 0.8, 26);
    this.crackle(o, t + 0.12, 1.1, Math.round(6 + 14 * k), 0.05 + 0.1 * k, 1900);
  }
  /** the ram shield about to drop: two falling notes over a growl winding down */
  shieldLow() {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.25);
    for (const [i, f] of [660, 495].entries()) this.osc(o, 'triangle', f, t + i * 0.18, 0.005, 0.11, 0.16, f * 0.94);
    this.osc(o, 'sawtooth', 150, t, 0.05, 0.05, 0.7, 60);
  }
  /** caught by an EMP: crackling static that chops in and out */
  jammed() {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.1);
    this.nz(o, 'white', 'bandpass', t, 0.01, 0.14, 0.5, 2600, 2000, 4);
    for (let i = 0; i < 7; i++) this.osc(o, 'square', 1800 + ((i * 1777) % 2600), t + i * 0.07, 0.002, 0.04, 0.035);
    this.crackle(o, t, 0.5, 12, 0.08, 5000);
  }
  /** tow-hook slingshot: released, and flung */
  sling() { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.25); this.osc(o, 'sawtooth', 220, t, 0.01, 0.07, 0.35, 1800); this.nz(o, 'pink', 'bandpass', t, 0.08, 0.25, 0.3, 500, 4000, 1.5); this.metal(o, t, 900, 0.03, 0.3); }
  /** a title coming up on screen: where we are (soft), a chapter (big), a machine's log (dry ticks, one a row), a line */
  title(kind: 'place' | 'chapter' | 'log' | 'line', rows = 1) {
    if (!this.ctx) return; const t = this.now;
    if (kind === 'log') { const o = this.out(1, 0.12); for (let i = 0; i < rows; i++) for (const d of [0, 0.045, 0.1]) this.osc(o, 'square', 1180 + i * 60, t + 0.12 + i * 0.16 + d, 0.001, 0.016, 0.022); this.osc(o, 'sine', 110, t, 0.1, 0.1, 1.6); return; }
    const o = this.out(1, 0.7), big = kind === 'chapter' ? 1 : kind === 'line' ? 0.6 : 0.35;
    // a low drum in a big hall, the air it moves, and brass far behind it opening and closing
    this.osc(o, 'sine', 74, t, 0.006, 0.5 * big, 2.2, 36); this.nz(o, 'brown', 'lowpass', t, 0.02, 0.45 * big, 1.6, 300, 60, 0.6);
    this.nz(o, 'pink', 'bandpass', t, 0.5, 0.05 * big, 1.8, 900, 2600, 0.7);
    if (kind === 'place') return;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8; f.connect(o);
    f.frequency.setValueAtTime(140, t); f.frequency.linearRampToValueAtTime(260 + big * 800, t + 0.7); f.frequency.exponentialRampToValueAtTime(140, t + 3.2);
    for (const [n, v] of [[73.4, 0.07], [110, 0.05], [146.8, 0.045], [220, 0.02]] as const) for (const d of [-8, 8]) this.osc(f, 'sawtooth', n, t, 0.25, v * big, 3, undefined, d);
  }
  /** the pre-race intro: the camera sweeping down in behind your ship */
  swoosh() { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.3); this.nz(o, 'pink', 'bandpass', t, 0.45, 0.32, 0.7, 260, 2600, 1.4); this.nz(o, 'white', 'highpass', t + 0.3, 0.25, 0.08, 0.5, 5000, 2500); this.osc(o, 'sine', 90, t + 0.35, 0.2, 0.18, 0.7, 48); }
  ui(confirm = false) { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.12); this.osc(o, 'square', confirm ? 990 : 660, t, 0.002, 0.035, 0.06); this.osc(o, 'sine', confirm ? 1980 : 1320, t, 0.002, 0.02, 0.06); }
  buy() { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.3); this.osc(o, 'square', 523, t, 0.003, 0.06, 0.1); this.osc(o, 'triangle', 1046, t + 0.09, 0.003, 0.09, 0.3); this.metal(o, t + 0.09, 1046, 0.02, 0.5); }
  /** crossing the finish: a rising run into a held major chord, with a crowd-ish noise swell */
  finish(win: boolean) {
    if (!this.ctx) return; const t = this.now, o = this.out(1, 0.4);
    [523, 659, 784, 1046].forEach((f, i) => this.osc(o, 'square', f, t + i * 0.08, 0.004, 0.05, 0.16));
    (win ? [784, 988, 1175, 1568] : [659, 784, 988]).forEach(f => { for (const d of [-7, 7]) this.osc(o, 'sawtooth', f, t + 0.36, 0.02, 0.03, 1.4, undefined, d); this.osc(o, 'triangle', f, t + 0.36, 0.02, 0.06, 1.3); });
    this.nz(o, 'pink', 'bandpass', t + 0.3, 0.3, 0.12, 1.4, 1800, 2400, 0.6);
    if (win) this.osc(o, 'sine', 65, t + 0.36, 0.01, 0.3, 1, 40);
  }
  mission() { if (!this.ctx) return; const t = this.now, o = this.out(1, 0.4); [523, 659, 784, 1046].forEach((f, i) => { this.osc(o, 'triangle', f, t + i * 0.12, 0.004, 0.1, 0.35); this.osc(o, 'sine', f * 2, t + i * 0.12, 0.004, 0.02, 0.35); }); }

  // ---------------------------------------------------------------- music
  setMusic(on: boolean) { this.musicOn = on; }
  private film: Score | null = null;
  /** the music for a cut-scene in place of the race loop (core/score.ts), or null to have the loop back */
  score(mood: Mood | null) {
    const f = this.film; if (!f || f.mood === mood) return;
    const g = this.loop.gain, t = this.now;
    if (!f.mood || !mood) { g.cancelScheduledValues(t); g.setTargetAtTime(mood ? 0 : 1, t, mood ? 0.35 : 0.7); }
    f.play(mood);
  }
  /** the score stands back for `secs`: a machine is talking */
  hush(secs: number) { this.film?.hush(secs); }
  /** sixteenths skipped because the page stalled past the lookahead (for tests and the debug overlay) */
  dropped = 0;
  private roots = [57, 53, 48, 55]; // A F C G
  /** Each track has its own 4-bar chord loop (MIDI root notes). */
  private bpm = 112;
  setProgression(roots: number[], bpm = 112) { if (roots.length === 4) this.roots = roots; this.bpm = bpm; }

  /**
   * Lookahead sequencer: call every frame (a timer calls it too). An 8-bar synthwave loop: drums, a bass, an echoing
   * arpeggio and a pad. Notes go out up to LOOKAHEAD ahead. If the page stalled for longer than that (a scene being
   * built, a hidden tab), the notes it missed are dropped and the loop carries on in time: played late they would all
   * start at once, each part-way through its envelope, and that pile of clicks is heard as crackle.
   */
  updateMusic() {
    const ctx = this.ctx; if (!ctx || !this.musicOn) { if (ctx) this.seqTime = ctx.currentTime + 0.05; return; }
    // a cut-scene has its own; the loop starts again from the top after it
    if (this.film?.mood) { this.film.update(ctx.currentTime + AudioSys.LOOKAHEAD); this.seqTime = ctx.currentTime + 0.05; this.step = 0; return; }
    const spb = 60 / this.bpm / 4; // sixteenth notes
    const roots = this.roots;
    if (this.seqTime < ctx.currentTime + 0.005) {
      const missed = Math.ceil((ctx.currentTime + 0.005 - this.seqTime) / spb);
      this.seqTime += missed * spb; this.step += missed; this.dropped += missed;
    }
    while (this.seqTime < ctx.currentTime + AudioSys.LOOKAHEAD) {
      const t = this.seqTime, s = this.step % 128, bar = Math.floor(s / 16) % 4, beat = s % 16;
      const root = roots[bar], third = bar === 1 || bar === 2 ? 4 : 3;
      if (beat % 4 === 0) this.drum(t, 'kick');
      if (beat % 8 === 4 || (beat === 14 && bar === 3)) this.drum(t, 'snare');
      if (beat % 2 === 1) this.drum(t, 'hat');
      if (beat % 2 === 0) { this.synth(t, mtof(root - 24), 'sawtooth', 0.07, spb * 1.8, 420); this.synth(t, mtof(root - 24), 'sawtooth', 0.05, spb * 1.8, 420, 9); }
      this.synth(t, mtof(root + [0, third, 7, 10, 12, 10, 7, third][beat % 8]), 'square', 0.03, spb * 0.9, 2400, 0, true);
      if (beat === 0) for (const iv of [0, third, 7, 10]) for (const d of [-8, 8]) this.synth(t, mtof(root + iv), 'sawtooth', 0.011, spb * 15, 1300, d, false, 0.25);
      if (beat === 0 && this.step % 64 < 32) this.synth(t, mtof(root + 12), 'triangle', 0.045, spb * 14, 3000);
      this.seqTime += spb; this.step++;
    }
  }
  private synth(t: number, f: number, type: OscillatorType, vol: number, dur: number, cutoff: number, detune = 0, echo = false, attack = 0.01) {
    const ctx = this.ctx!, o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), end = t + Math.max(dur, attack + 0.02);
    o.type = type; o.frequency.value = f; o.detune.value = detune; fl.type = 'lowpass'; fl.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(fl); fl.connect(g); g.connect(this.loop); if (echo) g.connect(this.delayIn);
    o.start(t); o.stop(end + 0.05);
  }
  private drum(t: number, kind: 'kick' | 'snare' | 'hat') {
    const ctx = this.ctx!;
    if (kind === 'kick') {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g); g.connect(this.loop); o.start(t); o.stop(t + 0.32);
      const c = ctx.createBufferSource(); c.buffer = this.buf.white; const cf = ctx.createBiquadFilter(); cf.type = 'highpass'; cf.frequency.value = 3000;
      const cg = ctx.createGain(); cg.gain.setValueAtTime(0.06, t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
      c.connect(cf); cf.connect(cg); cg.connect(this.loop); c.start(t, Math.random()); c.stop(t + 0.02);
      return;
    }
    const s = ctx.createBufferSource(); s.buffer = this.buf.white; const f = ctx.createBiquadFilter();
    f.type = kind === 'hat' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'hat' ? 7500 : 1800; f.Q.value = kind === 'hat' ? 0.7 : 0.8;
    const g = ctx.createGain(), d = kind === 'hat' ? 0.04 : 0.2; g.gain.setValueAtTime(kind === 'hat' ? 0.06 : 0.26, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(this.loop); s.start(t, Math.random() * 2); s.stop(t + d + 0.02);
    if (kind === 'snare') {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
      og.gain.setValueAtTime(0.14, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(og); og.connect(this.loop); o.start(t); o.stop(t + 0.12);
      const sv = ctx.createGain(); sv.gain.value = 0.5; g.connect(sv); sv.connect(this.verbIn);
    }
  }
}
