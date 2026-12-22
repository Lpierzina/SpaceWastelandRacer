import { describe, expect, it } from 'vitest';
import { AutoResolution, PresetAdvice, RefreshRate, autoMax, refreshFrom, targetFps } from '../src/render/autoRes';

/** run `seconds` of frames: each frame's GPU time comes from `gpu(scale)`, its frame time from `frame(scale)` */
function run(a: AutoResolution, seconds: number, budget: number, frame: (s: number) => number, gpu: ((s: number) => number) | null) {
  let t = 0;
  while (t < seconds * 1000) {
    const f = frame(a.scale);
    a.update(f, gpu ? gpu(a.scale) : null, budget, !!gpu);
    t += f;
  }
  return a.scale;
}

describe('refresh rate and target', () => {
  it('reads the refresh rate from the quickest frames', () => {
    expect(refreshFrom(Array(100).fill(16.7))).toBe(60);
    expect(refreshFrom(Array(100).fill(4.17))).toBe(240);
    expect(refreshFrom([...Array(80).fill(6.94), ...Array(20).fill(20)])).toBe(144);
    expect(refreshFrom([1, 2, 3])).toBe(60); // too few to tell
    expect(refreshFrom(Array(100).fill(150))).toBe(60); // a game at 7 fps says nothing about the screen
  });
  it('keeps the screen\'s rate through a stretch where the game runs slower than it, and follows a new screen', () => {
    const r = new RefreshRate();
    expect(r.hz).toBe(60);
    for (const hz of [60, 240, 240, 120, 120, 240]) r.add(hz); // a busy race start on a 240 Hz screen read 120 Hz
    expect(r.hz).toBe(240);
    for (let i = 0; i < 15; i++) r.add(60); // moved to a 60 Hz screen: half a minute later, 60
    expect(r.hz).toBe(60);
  });
  it('aims for the screen, between 60 and 144', () => {
    expect(targetFps(30)).toBe(60);
    expect(targetFps(60)).toBe(60);
    expect(targetFps(144)).toBe(144);
    expect(targetFps(240)).toBe(144);
  });
  it('never draws more than twice the screen each way', () => {
    expect(autoMax(1)).toBe(2);
    expect(autoMax(1.25)).toBeCloseTo(1.6);
    expect(autoMax(2)).toBe(1);
  });
});

describe('automatic resolution with GPU times', () => {
  // a fill-bound card: 2 ms of fixed work plus pixels, which grow with the square of the scale
  const card = (pixelsMs: number) => (s: number) => 2 + pixelsMs * s * s;

  it('lowers the resolution on a slow card until it holds the budget', () => {
    const a = new AutoResolution(0.5, 2);
    const gpu = card(16); // 18 ms at full size against 16.7: the Iris Xe on Low, roughly
    run(a, 15, 16.7, s => Math.max(16.7, gpu(s)), gpu);
    expect(a.scale).toBeLessThan(1);
    expect(a.scale).toBeGreaterThanOrEqual(0.5);
    expect(gpu(a.scale)).toBeLessThan(16.7);
  });

  it('raises it above the screen on a fast card, and stops short of the budget', () => {
    const a = new AutoResolution(0.5, 2);
    const gpu = card(1.2); // a big card with time to spare
    run(a, 60, 6.94, s => Math.max(4.17, gpu(s)), gpu);
    expect(a.scale).toBeGreaterThan(1.3);
    expect(gpu(a.scale)).toBeLessThan(6.94 * 0.95);
  });

  it('settles: no change on a card that sits comfortably inside the budget', () => {
    const a = new AutoResolution(0.5, 2);
    const gpu = (_: number) => 12; // 72 % of 16.7 ms whatever the scale
    run(a, 30, 16.7, () => 16.7, gpu);
    expect(a.scale).toBe(1);
  });

  it('keeps the screen resolution when the processor, not the card, is slow', () => {
    const a = new AutoResolution(0.5, 2);
    run(a, 20, 16.7, () => 25, () => 8); // late frames, an idle card
    expect(a.scale).toBeGreaterThanOrEqual(1);
  });

  it('stays within its limits', () => {
    const a = new AutoResolution(0.5, 1.6);
    run(a, 60, 16.7, () => 16.7, () => 1);
    expect(a.scale).toBeLessThanOrEqual(1.6);
    const b = new AutoResolution(0.5, 2);
    run(b, 30, 16.7, () => 60, () => 60);
    expect(b.scale).toBe(0.5);
  });

  it('ignores stalls (loading, a hidden tab)', () => {
    const a = new AutoResolution(0.5, 2);
    for (let i = 0; i < 50; i++) expect(a.update(400, 300, 16.7, true)).toBe(false);
    expect(a.scale).toBe(1);
  });
});

describe('automatic resolution from frame times alone', () => {
  it('lowers the resolution when frames come late and that helps', () => {
    const a = new AutoResolution(0.5, 2);
    const frame = (s: number) => Math.max(16.7, 4 + 16 * s * s);
    run(a, 20, 16.7, frame, null);
    expect(a.scale).toBeLessThan(1);
    expect(frame(a.scale)).toBeLessThanOrEqual(16.7 * 1.1);
  });

  it('takes a step down back when it made no difference (the processor is the limit)', () => {
    const a = new AutoResolution(0.5, 2);
    run(a, 20, 16.7, () => 25, null);
    expect(a.scale).toBe(1);
  });

  it('probes upwards with time to spare, and backs off when frames start coming late', () => {
    const a = new AutoResolution(0.5, 2);
    const frame = (s: number) => Math.max(16.7, 3 + 9 * s * s); // late beyond about 1.23
    run(a, 120, 16.7, frame, null);
    expect(a.scale).toBeGreaterThan(1);
    expect(frame(a.scale)).toBeLessThanOrEqual(16.7 * 1.1);
  });

  it('tries a step up that failed less and less often (a stutter each time on a card with nothing to spare)', () => {
    const a = new AutoResolution(0.5, 2);
    const frame = (s: number) => s > 1 ? 22 : 16.7; // at the screen's resolution, exactly on time; any more and late
    let ups = 0, last = a.scale;
    for (let t = 0; t < 600; t++) { run(a, 1, 16.7, frame, null); if (a.scale > last) ups++; last = a.scale; }
    expect(a.scale).toBe(1);
    expect(ups).toBeGreaterThanOrEqual(2); // it does keep looking
    expect(ups).toBeLessThanOrEqual(5);    // 10 minutes: tries at about 0, 1, 3 and 7 minutes, not every minute
  });

  it('says when it can do no more and the game still runs slow, and only then', () => {
    // a laptop chip on Ultra: 20 ms of GPU work even at half resolution, so with the 60 Hz screen's sync a frame comes
    // every second refresh (33 ms)
    const iris = new AutoResolution(0.5, 1.6);
    const gpu = (s: number) => 10 + 40 * s * s, frame = (s: number) => gpu(s) > 16.7 ? 33.3 : 16.7;
    run(iris, 20, 16.7, frame, gpu);
    expect(iris.scale).toBe(0.5);
    expect(iris.struggling).toBe(true);
    // the processor is the limit and lowering didn't help (frame times alone)
    const cpu = new AutoResolution(0.5, 2);
    run(cpu, 20, 16.7, () => 25, null);
    expect(cpu.scale).toBe(1);
    expect(cpu.struggling).toBe(true);
    // a card AUTO can bring back on time: not struggling
    const fixable = new AutoResolution(0.5, 2);
    run(fixable, 20, 16.7, (s: number) => Math.max(16.7, 4 + 16 * s * s), (s: number) => 4 + 16 * s * s);
    expect(fixable.struggling).toBe(false);
    // a fast card that misses a 144 fps aim at a busy race start (9 ms frames, 3.7 ms on the GPU): 111 fps is not slow
    const fast = new AutoResolution(0.5, 1.33);
    run(fast, 20, 1000 / 144, () => 9, () => 3.7);
    expect(fast.struggling).toBe(false);
    expect(fast.scale).toBe(1); // a step down was tried, didn't help, and was put back
  });

  it('never raises the resolution while frames are late, even when the GPU\'s timer shows room', () => {
    // a laptop's Iris Xe on Low: the timer read about 11 ms of 16.7 at 115 %, yet frames took 20-28 ms (41-49 fps), and
    // fewer pixels did speed them up (Medium at 50 % ran 47-56 fps)
    const a = new AutoResolution(0.5, 1.6);
    const gpu = (s: number) => 4 + 5 * s * s, frame = (s: number) => Math.max(16.7, 9 + 10 * s * s);
    run(a, 60, 16.7, frame, gpu);
    expect(a.scale).toBeLessThan(1);
    expect(frame(a.scale)).toBeLessThanOrEqual(16.7 * 1.06);
    // with frames on time and the GPU half idle, it still goes up as before
    const b = new AutoResolution(0.5, 1.6);
    run(b, 30, 16.7, () => 16.7, (s: number) => 4 + 4 * s * s);
    expect(b.scale).toBeGreaterThan(1);
  });

  it('suggests a lighter preset after 20 s of mostly slow racing, not for a heavy moment now and then', () => {
    const adv = new PresetAdvice(20), step = (secs: number, slow: boolean, fps = 30) => {
      let due = false; for (let i = 0; i < secs * fps; i++) due = adv.update(1 / fps, slow) || due; return due;
    };
    for (let i = 0; i < 60; i++) { step(1, true); step(1, false, 60); } // half the race slow: a minute later, nothing
    expect(adv.due).toBe(false);
    adv.reset();
    expect(step(19, true)).toBe(false);
    expect(step(1.5, true)).toBe(true); // falls due once...
    expect(step(5, true)).toBe(false);  // ...and stays due without saying it again
    expect(adv.due).toBe(true);
    expect(adv.fps).toBeCloseTo(30, 0);
    adv.reset(); // a new preset: from nothing
    expect(adv.due).toBe(false);
    expect(step(10, true)).toBe(false);
  });
});
