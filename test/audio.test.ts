// The music scheduler against a fake Web Audio context: notes are never started in the past, a stall of the page
// drops the notes it missed instead of piling them up (the crackle heard in the menus and at race starts), short
// stalls inside the lookahead lose nothing, and volume changes glide instead of stepping.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioSys } from '../src/core/audio';

interface Rec { starts: number[]; stepsSet: number; ctx: FakeCtx | null }
const rec: Rec = { starts: [], stepsSet: 0, ctx: null };

class FakeParam {
  value = 1; targets: number[] = []; set = 0;
  setValueAtTime(v: number) { this.value = v; return this; }
  linearRampToValueAtTime() { return this; } exponentialRampToValueAtTime() { return this; }
  setTargetAtTime(v: number) { this.targets.push(v); return this; } cancelScheduledValues() { return this; }
}
class FakeNode {
  ctx: FakeCtx; gain = new FakeParam(); frequency = new FakeParam(); detune = new FakeParam(); Q = new FakeParam(); pan = new FakeParam();
  delayTime = new FakeParam(); threshold = new FakeParam(); knee = new FakeParam(); ratio = new FakeParam(); attack = new FakeParam(); release = new FakeParam();
  type = ''; buffer: unknown = null; loop = false; curve: unknown = null; oversample = 'none';
  constructor(ctx: FakeCtx) { this.ctx = ctx; }
  connect(n: unknown) { return n; } disconnect() {}
  start(when = 0) { rec.starts.push(when === 0 ? this.ctx.currentTime : when); }
  stop() {} addEventListener() {}
}
class FakeCtx {
  currentTime = 0; sampleRate = 8000; state = 'running'; destination = {}; opts: unknown;
  constructor(opts?: unknown) { this.opts = opts; rec.ctx = this; }
  resume() { this.state = 'running'; return Promise.resolve(); } suspend() { this.state = 'suspended'; return Promise.resolve(); }
  createBuffer(ch: number, n: number) { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { getChannelData: (c: number) => d[c] }; }
  createGain() { return new FakeNode(this); } createOscillator() { return new FakeNode(this); } createBiquadFilter() { return new FakeNode(this); }
  createBufferSource() { return new FakeNode(this); } createStereoPanner() { return new FakeNode(this); } createDelay() { return new FakeNode(this); }
  createConvolver() { return new FakeNode(this); } createDynamicsCompressor() { return new FakeNode(this); } createWaveShaper() { return new FakeNode(this); }
}

describe('audio', () => {
  beforeEach(() => {
    rec.starts = []; rec.ctx = null;
    vi.stubGlobal('window', { AudioContext: FakeCtx });
  });
  afterEach(() => vi.unstubAllGlobals());

  const boot = () => { const a = new AudioSys(); a.unlock(); a.setMusic(true); return { a, ctx: rec.ctx! }; };

  it('asks for a little more output buffer than the minimum', () => {
    boot();
    expect((rec.ctx!.opts as { latencyHint: number }).latencyHint).toBeGreaterThanOrEqual(0.03);
  });

  it('never starts a note in the past, even after a long stall', () => {
    const { a, ctx } = boot();
    for (let t = 0; t < 4; t += 1 / 60) { ctx.currentTime = t; a.updateMusic(); }
    ctx.currentTime = 4 + 2.5; // the page froze for 2.5 s (a scene being built)
    const before = rec.starts.length; a.updateMusic();
    const late = rec.starts.slice(before).filter(s => s < ctx.currentTime);
    expect(late).toEqual([]);
    // and it did not try to make up the 2.5 s it missed: one lookahead's worth of notes, not a heap
    const spb = 60 / 112 / 4;
    expect(rec.starts.length - before).toBeLessThan(Math.ceil(AudioSys.LOOKAHEAD / spb + 1) * 10);
    expect(a.dropped).toBeGreaterThan(15);
  });

  it('keeps the beat: after a stall the notes land on the same sixteenth grid', () => {
    const { a, ctx } = boot();
    rec.starts = []; ctx.currentTime = 0; a.updateMusic(); // (the engine and the beds started at boot: not music)
    const first = Math.min(...rec.starts), spb = 60 / 112 / 4;
    ctx.currentTime = 3.21; rec.starts = []; a.updateMusic();
    for (const s of rec.starts) {
      const k = (s - first) / spb;
      expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-6);
    }
  });

  it('loses nothing to a stall shorter than the lookahead', () => {
    const { a, ctx } = boot();
    for (let t = 0; t < 2; t += 1 / 60) { ctx.currentTime = t; a.updateMusic(); }
    ctx.currentTime = 2 + AudioSys.LOOKAHEAD - 0.06; a.updateMusic();
    expect(a.dropped).toBe(0);
  });

  it('glides the volumes instead of stepping them', () => {
    const { a } = boot();
    const master = (a as unknown as { master: FakeNode }).master.gain;
    master.targets = [];
    a.setVolumes(0.3, 0.5, 0.5);
    expect(master.targets).toEqual([0.3]);
  });

  it('a cut-scene has its own music, and the race loop comes back after it', () => {
    const { a, ctx } = boot(), run = (secs: number) => { rec.starts = []; const end = ctx.currentTime + secs; while (ctx.currentTime < end) { ctx.currentTime += 0.04; a.updateMusic(); } return rec.starts.length; };
    const loop = run(8); a.score('after'); const film = run(8);
    expect(film).toBeGreaterThan(5); expect(film).toBeLessThan(loop / 4); // no drums under the words
    a.score('war'); expect(run(8)).toBeGreaterThan(film);
    ctx.currentTime += 5; rec.starts = []; a.updateMusic(); expect(rec.starts.every(t => t >= ctx.currentTime)).toBe(true);
    a.score(null); expect(run(8)).toBeGreaterThan(loop * 0.8);
  });

  it('slows the race down with the picture: its effects and the music dulled, your own wreck not, and all of it back after', () => {
    const { a } = boot(), n = a as unknown as Record<'world' | 'under' | 'worldLvl' | 'own', FakeNode>;
    const ramps: Record<string, number[]> = {}; for (const [k, p] of [['world', n.world.frequency], ['under', n.under.frequency], ['lvl', n.worldLvl.gain], ['own', n.own.gain]] as const) { ramps[k] = []; p.exponentialRampToValueAtTime = p.linearRampToValueAtTime = ((v: number) => { ramps[k].push(v); return p; }) as never; }
    a.wreck('scrap', { hold: 0.3, engines: 1.15, total: 3, passes: [] }); a.muffle(true); a.wreckAt(1); a.muffle(false); a.wreckEnd();
    expect(ramps.world[0]).toBeLessThan(600); expect(ramps.under[0]).toBeLessThan(600); expect(ramps.lvl[0]).toBeLessThan(0.6);
    expect(ramps.world[1]).toBeGreaterThan(15000); expect(ramps.lvl[1]).toBe(1); expect(ramps.own).toEqual([]);
  });
});
