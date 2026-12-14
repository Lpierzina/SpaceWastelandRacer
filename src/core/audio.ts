/** Procedural Web Audio: engine hum, effects and a looping synth track. No audio files. */
export class AudioSys {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private music!: GainNode; private sfx!: GainNode;
  private engOsc: OscillatorNode[] = []; private engFilter!: BiquadFilterNode; private engGain!: GainNode;
  private boostGain!: GainNode;
  private noiseBuf!: AudioBuffer;
  private seqTime = 0; private step = 0; private musicOn = false;
  private vol = { master: 0.8, music: 0.6, sfx: 0.8 };

  /** Must be called from a user gesture (browser autoplay rules). */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext ?? (window as any).webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.connect(ctx.destination);
    this.music = ctx.createGain(); this.music.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.setVolumes(this.vol.master, this.vol.music, this.vol.sfx);
    const len = ctx.sampleRate; this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // engine
    this.engFilter = ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 400;
    this.engGain = ctx.createGain(); this.engGain.gain.value = 0; this.engFilter.connect(this.engGain); this.engGain.connect(this.sfx);
    for (const [type, det] of [['sawtooth', 0], ['square', 7]] as const) { const o = ctx.createOscillator(); o.type = type; o.detune.value = det * 100 / 12; o.frequency.value = 60; o.connect(this.engFilter); o.start(); this.engOsc.push(o); }
    const bn = ctx.createBufferSource(); bn.buffer = this.noiseBuf; bn.loop = true;
    const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 1800; bf.Q.value = 0.8;
    this.boostGain = ctx.createGain(); this.boostGain.gain.value = 0; bn.connect(bf); bf.connect(this.boostGain); this.boostGain.connect(this.sfx); bn.start();
    this.seqTime = ctx.currentTime + 0.1;
  }

  setVolumes(master: number, music: number, sfx: number) {
    this.vol = { master, music, sfx };
    if (!this.ctx) return;
    this.master.gain.value = master; this.music.gain.value = music * 0.5 * this.duckLvl; this.sfx.gain.value = sfx;
  }

  // ---------------------------------------------------------------- the Veil Heart
  private duckLvl = 1;
  /** fade the music to `level` (0..1 of its volume) over `secs`: the Veil Heart's final lap fades it out for the transmission */
  musicFade(level: number, secs: number) {
    this.duckLvl = level; if (!this.ctx) return;
    const g = this.music.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(this.vol.music * 0.5 * level + 1e-4, t + Math.max(0.02, secs));
  }
  private txNodes: AudioScheduledSourceNode[] = [];
  /**
   * A transmission from twelve years ago, played over a broken radio: a static bed, voices (procedural babble through
   * vowel formants, no words), Node 0's clean note, and the volleys of the first battle. `cues` are in seconds from now.
   */
  transmission(cues: { at: number; kind: 'voice' | 'node' | 'fire'; dur: number; pitch?: number }[], total: number) {
    this.transmissionStop();
    if (!this.ctx) return; const ctx = this.ctx, t0 = ctx.currentTime + 0.05;
    // the radio: band-limited and clipped
    const bus = ctx.createGain(); bus.gain.value = 0.9;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    const clip = ctx.createWaveShaper(); const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; curve[i] = Math.tanh(x * 3.2); }
    clip.curve = curve; bus.connect(hp); hp.connect(clip); clip.connect(lp); lp.connect(this.sfx);
    const keep = <T extends AudioScheduledSourceNode>(n: T) => { this.txNodes.push(n); return n; };
    // static bed with crackle, fading in and out
    const st = keep(ctx.createBufferSource()); st.buffer = this.noiseBuf; st.loop = true;
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2200; sf.Q.value = 0.4;
    const sg = ctx.createGain(); sg.gain.setValueAtTime(0.0001, t0); sg.gain.linearRampToValueAtTime(0.06, t0 + 0.6);
    for (let k = 0.8; k < total - 1; k += 0.25 + Math.random() * 0.6) { sg.gain.setValueAtTime(0.06 + Math.random() * 0.12, t0 + k); sg.gain.setValueAtTime(0.05, t0 + k + 0.04); }
    sg.gain.linearRampToValueAtTime(0.0001, t0 + total);
    st.connect(sf); sf.connect(sg); sg.connect(bus); st.start(t0); st.stop(t0 + total + 0.1);
    const VOWELS = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [660, 1720]];
    for (const c of cues) {
      const t = t0 + c.at;
      if (c.kind === 'voice') {
        // a voice: a buzzing glottal source, syllable by syllable through two formant filters
        const o = keep(ctx.createOscillator()); o.type = 'sawtooth';
        const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(); f1.type = f2.type = 'bandpass'; f1.Q.value = 6; f2.Q.value = 9;
        const g = ctx.createGain(), g2 = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g2.gain.value = 0.6;
        const base = c.pitch ?? 110;
        for (let k = 0; k < c.dur; k += 0.11 + Math.random() * 0.12) {
          const v = VOWELS[Math.floor(Math.random() * VOWELS.length)], tk = t + k;
          o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.25), tk);
          f1.frequency.setValueAtTime(v[0], tk); f2.frequency.setValueAtTime(v[1], tk);
          const gap = Math.random() < 0.18;
          g.gain.setTargetAtTime(gap ? 0.0001 : 0.5 + Math.random() * 0.3, tk, 0.015);
        }
        g.gain.setTargetAtTime(0.0001, t + c.dur, 0.03);
        o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g2); g2.connect(g); g.connect(bus);
        o.start(t); o.stop(t + c.dur + 0.3);
      } else if (c.kind === 'node') {
        // Node 0: one clean note, untouched by the broken radio, a little too steady
        for (const [f, v] of [[880, 0.09], [1320, 0.035], [440, 0.05]] as const) {
          const o = keep(ctx.createOscillator()), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.08); g.gain.setValueAtTime(v, t + c.dur - 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + c.dur);
          o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + c.dur + 0.05);
        }
      } else {
        // the first volley: both lines firing, a ragged string of distant guns
        for (let k = 0; k < c.dur; k += 0.07 + Math.random() * 0.16) {
          const s = keep(ctx.createBufferSource()); s.buffer = this.noiseBuf;
          const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + Math.random() * 900;
          const g = ctx.createGain(), tk = t + k, v = 0.25 + Math.random() * 0.35;
          g.gain.setValueAtTime(v, tk); g.gain.exponentialRampToValueAtTime(0.0001, tk + 0.35);
          s.connect(f); f.connect(g); g.connect(bus); s.start(tk, Math.random() * 0.5); s.stop(tk + 0.4);
        }
      }
    }
  }
  transmissionStop() { for (const n of this.txNodes) { try { n.stop(); } catch { /* not started */ } } this.txNodes = []; }
  /** the Heart drawing breath: a heartbeat, then a slow riser over the warning (telegraphs the next pulse) */
  heartWarn(warn: number) {
    this.tone(62, 0.28, 'sine', 0.28, 40); this.tone(58, 0.3, 'sine', 0.22, 38, 0.24);
    this.tone(110, warn, 'triangle', 0.035, 330, 0.3);
  }
  /** a pulse of the Heart passing through: a deep thump and a violet wash (v 0..1) */
  heartPulse(v = 1) {
    this.tone(52, 1.3, 'sine', 0.38 * v, 26); this.noise(1.1, 900, 0.2 * v, 0.6);
    this.tone(440, 0.9, 'triangle', 0.05 * v, 220); this.tone(660, 0.7, 'sine', 0.03 * v, 330, 0.05);
  }
  /** THE HEART WAKES: a sub drop, a long wash of light, and a chord swelling under it */
  greatPulse() {
    this.tone(90, 3.6, 'sine', 0.6, 20); this.noise(3.2, 5200, 0.38, 0.5); this.noise(1.2, 900, 0.4, 0.8);
    [146.8, 220, 293.7, 349.2, 440, 587.3].forEach((f, i) => this.tone(f, 4.2, i % 2 ? 'sine' : 'triangle', 0.06, undefined, 0.15 + i * 0.05));
    [1760, 2349, 2637].forEach((f, i) => this.tone(f, 2.4, 'sine', 0.025, f * 0.5, 0.4 + i * 0.1));
  }
  /** cut-scene notes: Node 0's (one clean, too-steady note) and K-7's (a different one: warm, and it resolves) */
  note(kind: 'node' | 'k7') {
    if (kind === 'node') { this.tone(880, 1.4, 'sine', 0.1); this.tone(1320, 1.2, 'sine', 0.03); this.tone(440, 1.4, 'sine', 0.05); return; }
    [523.3, 659.3, 784, 1046.5].forEach((f, i) => this.tone(f, 3.2 - i * 0.3, 'triangle', 0.07, undefined, i * 0.18));
  }
  /** a championship relic crystal: a high glass chime */
  relic() { [1568, 2093, 2637].forEach((f, i) => this.tone(f, 0.4, 'sine', 0.07, undefined, i * 0.06)); }


  engine(speed: number, boosting: boolean, on: boolean) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const f = 45 + speed * 0.22;
    for (const o of this.engOsc) o.frequency.setTargetAtTime(f, t, 0.05);
    this.engFilter.frequency.setTargetAtTime(250 + speed * 5, t, 0.05);
    this.engGain.gain.setTargetAtTime(on ? 0.07 + Math.min(0.05, speed / 6000) : 0, t, 0.1);
    this.boostGain.gain.setTargetAtTime(on && boosting ? 0.12 : 0, t, 0.08);
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, slideTo?: number, delay = 0) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur + 0.02);
  }
  private noise(dur: number, freq: number, vol = 0.3, q = 0.7, out?: GainNode) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(80, t + dur); f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out ?? this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  hit(strength: number) { this.noise(0.35 + strength * 0.2, 1800, 0.35 + strength * 0.2); this.tone(90, 0.3, 'sine', 0.4, 40); }
  smash() { this.noise(0.25, 3000, 0.25); this.tone(220, 0.15, 'square', 0.08, 80); }
  scrape() { this.noise(0.22, 4200, 0.16, 3); this.tone(180, 0.12, 'sawtooth', 0.05, 120); }
  /** whoosh with a rising chirp: rewarding, not alarming */
  nearMiss(combo: number) { this.noise(0.28, 2600 + combo * 300, 0.12, 2); this.tone(700 + Math.min(combo, 6) * 90, 0.1, 'triangle', 0.07, 1400 + Math.min(combo, 6) * 120, 0.05); }
  wall() { this.noise(0.15, 5000, 0.12, 4); }
  gate() { this.tone(1200, 0.12, 'sine', 0.12, 1700); }
  miss() { this.tone(160, 0.35, 'sawtooth', 0.12, 110); }
  /** boost pressed with an empty bar */
  empty() { this.tone(220, 0.09, 'square', 0.06); this.tone(180, 0.09, 'square', 0.05, undefined, 0.1); }
  pickup() { this.tone(880, 0.08, 'square', 0.08); this.tone(1320, 0.12, 'square', 0.08, undefined, 0.07); }
  boostPad() { this.tone(300, 0.4, 'sawtooth', 0.1, 1400); this.noise(0.4, 6000, 0.12); }
  blackBox() { [660, 880, 1100, 1320].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.12, undefined, i * 0.08)); }
  countdown(go: boolean) { this.tone(go ? 880 : 440, go ? 0.6 : 0.25, 'square', 0.12); }
  lap() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.12, undefined, i * 0.1)); }
  /** distant capital-ship explosion: a low rumble, quieter with distance (v 0..1) */
  boom(v: number) { if (v < 0.03) return; this.noise(0.9 + v * 0.8, 260 + v * 500, 0.12 + v * 0.35, 0.5); this.tone(55, 0.7 + v * 0.5, 'sine', 0.1 + v * 0.3, 28); }
  /** a Crossfire beam firing close by */
  /** a crusher's jaws slamming shut: a deep metal clang (v: 0..1 by distance) */
  clang(v: number) { if (v < 0.03) return; this.noise(0.35, 900, 0.18 * v, 1.5); this.tone(70, 0.45, 'square', 0.12 * v, 45); this.tone(140, 0.25, 'triangle', 0.08 * v, 90); }
  zap() { this.tone(1900, 0.32, 'sawtooth', 0.045, 240); this.noise(0.25, 7000, 0.05, 6); }
  /** a racer's ability firing: each has its own sound */
  ability(kind: 'towHook' | 'phaseDash' | 'ramCharge' | 'empPulse') {
    if (kind === 'towHook') { this.tone(1500, 0.18, 'square', 0.07, 500); this.noise(0.2, 5000, 0.08, 4); }
    else if (kind === 'phaseDash') { this.tone(400, 0.5, 'sine', 0.12, 2400); this.tone(800, 0.5, 'triangle', 0.06, 3200, 0.05); }
    else if (kind === 'ramCharge') { this.tone(110, 0.6, 'sawtooth', 0.12, 220); this.noise(0.5, 900, 0.2, 1); }
    else { this.tone(2400, 0.5, 'sawtooth', 0.06, 120); this.noise(0.45, 3000, 0.16, 2); }
  }
  /** caught by an EMP: crackling static */
  jammed() { this.noise(0.5, 2600, 0.12, 6); for (let i = 0; i < 6; i++) this.tone(2200 + ((i * 1777) % 2400), 0.04, 'square', 0.05, undefined, i * 0.07); }
  /** tow-hook slingshot */
  sling() { this.tone(250, 0.35, 'sawtooth', 0.1, 1800); }
  explode() { this.noise(1.2, 1200, 0.5); this.tone(70, 0.9, 'sine', 0.5, 30); }
  ui(confirm = false) { this.tone(confirm ? 990 : 660, 0.06, 'square', 0.05); }
  buy() { this.tone(523, 0.1, 'square', 0.08); this.tone(1046, 0.25, 'square', 0.08, undefined, 0.09); }
  /** crossing the finish: a rising run into a held major chord, with a crowd-ish noise swell */
  finish(win: boolean) {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.16, 'square', 0.07, undefined, i * 0.08));
    (win ? [784, 988, 1175, 1568] : [659, 784, 988]).forEach(f => this.tone(f, 1.1, 'triangle', 0.1, undefined, 0.36));
    this.noise(1.4, 2200, 0.1, 0.8);
  }
  mission() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.12, undefined, i * 0.12)); }

  setMusic(on: boolean) { this.musicOn = on; }
  private roots = [57, 53, 48, 55]; // A F C G
  /** Each track has its own 4-bar chord loop (MIDI root notes). */
  private bpm = 112;
  setProgression(roots: number[], bpm = 112) { if (roots.length === 4) this.roots = roots; this.bpm = bpm; }

  /** Lookahead sequencer: call every frame. 8-bar loop, A minor-ish synthwave. */
  updateMusic() {
    const ctx = this.ctx; if (!ctx || !this.musicOn) { if (ctx) this.seqTime = ctx.currentTime + 0.05; return; }
    const spb = 60 / this.bpm / 4; // sixteenth notes
    const roots = this.roots;
    const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    while (this.seqTime < ctx.currentTime + 0.15) {
      const t = this.seqTime, s = this.step % 128, bar = Math.floor(s / 16) % 4, beat = s % 16;
      const root = roots[bar];
      if (beat % 4 === 0) this.drum(t, 'kick');
      if (beat % 8 === 4) this.drum(t, 'snare');
      if (beat % 2 === 1) this.drum(t, 'hat');
      if (beat % 2 === 0) this.synth(t, mtof(root - 24), 'sawtooth', 0.09, spb * 1.8, 500);
      const arp = [0, 3, 7, 10, 12, 10, 7, 3][beat % 8] + (bar === 1 || bar === 2 ? (arpMajor(beat) ? 1 : 0) : 0);
      this.synth(t, mtof(root + arp), 'square', 0.035, spb * 0.9, 2400);
      if (beat === 0 && this.step % 64 < 32) this.synth(t, mtof(root + 12), 'triangle', 0.05, spb * 14, 3000);
      this.seqTime += spb; this.step++;
    }
  }
  private synth(t: number, f: number, type: OscillatorType, vol: number, dur: number, cutoff: number) {
    const ctx = this.ctx!; const o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(this.music); o.start(t); o.stop(t + dur + 0.05);
  }
  private drum(t: number, kind: 'kick' | 'snare' | 'hat') {
    const ctx = this.ctx!;
    if (kind === 'kick') { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.3); return; }
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; const f = ctx.createBiquadFilter(); f.type = kind === 'hat' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'hat' ? 7000 : 1500;
    const g = ctx.createGain(), d = kind === 'hat' ? 0.04 : 0.18; g.gain.setValueAtTime(kind === 'hat' ? 0.08 : 0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(this.music); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
  }
}
const arpMajor = (beat: number) => beat % 8 === 1 || beat % 8 === 7;
