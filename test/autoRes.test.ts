import { describe, expect, it } from 'vitest';
import { AutoResolution, PresetAdvice, RefreshRate, autoMax, refreshFrom, targetFps, AutoResolutions, type AutoPhase } from '../src/render/autoRes';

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
    // a card that fewer pixels help, but never enough: it stops at the floor
    const b = new AutoResolution(0.5, 2);
    const slow = (s: number) => 10 + 50 * s * s;
    run(b, 30, 16.7, s => Math.max(16.7, slow(s)), slow);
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
    // at its floor, or one step above it: a step up that costs no frame time is kept, and frames take 33 ms either way
    expect(iris.scale).toBeLessThanOrEqual(0.55);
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

  // A race's load changes from second to second (the 240 Hz laptop's draw calls went from 591 to 1809 within the
  // lap), and a step judged against the moment before it alone is fooled whenever the track gets lighter just then.
  const rnd = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  /** the processor's time per frame along a race: a new stretch every 0.5-3.5 s, between lo and hi ms, with jitter */
  const track = (seed: number, lo: number, hi: number) => {
    const r = rnd(seed); let level = lo, next = 0;
    return (t: number) => { if (t > next) { level = lo + r() * (hi - lo); next = t + 0.5 + r() * 3; } return level + (r() - 0.5) * 0.8; };
  };
  /** race `seconds`; returns the mean scale and frame rate from `from` s on, and the lowest scale seen then */
  function race(a: AutoResolution, seconds: number, budget: number, frame: (s: number, t: number) => number, gpu: ((s: number, f: number) => number) | null, from = 60) {
    let t = 0, sum = 0, fs = 0, n = 0, low = Infinity;
    while (t < seconds) {
      const f = frame(a.scale, t);
      a.update(f, gpu ? gpu(a.scale, f) : null, budget, !!gpu);
      t += f / 1000;
      if (t > from) { sum += a.scale; fs += f; n++; low = Math.min(low, a.scale); }
    }
    return { scale: sum / n, fps: 1000 / (fs / n), low };
  }

  it('holds the screen\'s resolution on a fast card held back by the processor, whatever the track does', () => {
    // the 240 Hz laptop on Ultra: frames of 6-9.4 ms against a 6.9 ms aim, the card a quarter busy, and its timer
    // reading most of each frame (it counts the idle gaps while the processor catches up). It went to 50 % and stayed.
    for (const seed of [3, 11, 58, 205, 777]) {
      for (const timed of [true, false]) {
        const a = new AutoResolution(0.5, 1.33), cpu = track(seed, 6, 9.4);
        const r = race(a, 240, 1000 / 144, (s, t) => Math.max(4.17, cpu(t), 1.5 + 3 * s * s), timed ? (s, f) => Math.min(f, f * 0.7 + 1.2 * s * s) : null);
        // near the screen's resolution on average, and well clear of the floor at the worst moment (1.25.5: 0.91 and 0.70,
        // judging a step on one try; now two, see the next test)
        expect(r.scale).toBeGreaterThan(0.95);
        expect(r.low).toBeGreaterThanOrEqual(0.75);
      }
    }
  });

  it('keeps the screen\'s resolution through a whole race\'s load, judging a step on two tries above 70 fps', () => {
    // Track 06 on the 240 Hz laptop with 1.25.5: 77-172 fps as the field and the wrecks came and went, the card 27-59 %
    // busy, and AUTO went 100, 90, 80 % and stayed there: a step down that gained nothing looked 3.8 % quicker once.
    // Here, with one try, the time spent under 95 % ran from 15 to 96 % of the race, and one race averaged 74 %.
    for (const seed of [3, 11, 58, 205, 777]) {
      for (const timed of [true, false]) {
        const a = new AutoResolution(0.5, 1.33), cpu = track(seed, 5.8, 13);
        let t = 0, under = 0, all = 0, sum = 0;
        while (t < 240) {
          const f = Math.max(4.17, cpu(t), 1.5 + 3 * a.scale * a.scale);
          a.update(f, timed ? Math.min(f, f * 0.7 + 1.2 * a.scale * a.scale) : null, 1000 / 144, timed);
          t += f / 1000;
          if (t > 10) { all += f; sum += a.scale * f; if (a.scale < 0.95) under += f; }
        }
        expect(sum / all).toBeGreaterThan(0.93);
        expect(under / all).toBeLessThan(0.25);
      }
    }
  });

  it('still lowers on a fast screen whose card is the limit, two tries and all', () => {
    // a 144 Hz screen and a card that takes 9 ms at the screen's resolution: fewer pixels are quicker every time
    for (const seed of [3, 11, 58, 205]) {
      for (const timed of [true, false]) {
        const a = new AutoResolution(0.5, 1.33), cpu = track(seed, 4, 6), r = rnd(seed + 2);
        const res = race(a, 120, 1000 / 144, (s, t) => Math.max(4.17, cpu(t), 2 + 7 * s * s + (r() - 0.5) * 1.5), timed ? s => 2 + 7 * s * s : null, 30);
        expect(res.scale).toBeLessThan(0.9);
        expect(res.fps).toBeGreaterThan(138);
      }
    }
  });

  it('climbs back from a step down that a lighter stretch made look useful', () => {
    // the worst dips in the race above reach about 70 %: back to the screen's resolution within two and a half minutes
    for (const seed of [3, 11, 42, 58, 205, 777, 1, 99]) {
      const a = new AutoResolution(0.5, 1.33); a.reset(1); a.scale = 0.7;
      const cpu = track(seed, 6, 9.4);
      let t = 0, back = false;
      while (t < 150 && !back) {
        const f = Math.max(4.17, cpu(t), 1.5 + 3 * a.scale * a.scale);
        a.update(f, Math.min(f, f * 0.7 + 1.2 * a.scale * a.scale), 1000 / 144, true);
        t += f / 1000; back = a.scale >= 0.95;
      }
      expect(back).toBe(true);
    }
  });

  // Track 04 fitted to the 240 Hz laptop on Ultra with 1.26.0 (F3 read four times a second): the Ash Storm at 102-116
  // fps, where 85 % cut the card's time from 6.5 to 4.5 ms but a frame's only from 9.3 to 8.9, then a 4 s fall from
  // 1,150 draw calls to 550. Each row: seconds, the processor's ms from, to, the card's ms at 100 %, a ramp?
  const T04: [number, number, number, number, boolean][] = [[6, 6.3, 8.5, 3.4, false], [8, 7.0, 8.6, 3.6, false],
    [9, 7.4, 9.3, 4.0, false], [5, 8.6, 10.4, 6.5, false], [4, 9.0, 5.0, 3.6, true], [3, 4.8, 5.6, 3.0, false], [7, 5.9, 7.1, 3.4, false]];
  const T04_LAP = T04.reduce((a, s) => a + s[0], 0);

  it('keeps the screen\'s resolution through Track 04\'s storm and the steep fall after it', () => {
    // 1.26.0 tried 85 % in the storm and 75 % in the fall, kept both (the heavy frames before a step pulled the average
    // of its two sides up, and it beat that), failed its own way back at 80 % at 141 fps, and ran under 95 % for 45 s
    // of 77 with nothing gained. Here 1.26.0 ran under 95 % for 10 and 21 % of two races, for 8.5 and 20 s at a time.
    for (const seed of [3, 11, 42, 58, 205, 777, 1, 99]) {
      for (const timed of [true, false]) {
        const a = new AutoResolution(0.5, 1.33), r = rnd(seed), cpu = T04.map((s, i) => track(seed * 7 + i, s[1], s[2]));
        let t = 0, under = 0, all = 0, low = 0, longest = 0;
        while (t < T04_LAP * 3) {
          let x = t % T04_LAP, i = 0; while (x > T04[i][0]) { x -= T04[i][0]; i++; }
          const [len, lo, hi, card, ramp] = T04[i];
          const c = (ramp ? lo + (hi - lo) * (x / len) + (r() - 0.5) * 0.8 : cpu[i](t)) * (t > T04_LAP ? 0.95 : 1);
          const g = 1 + (card - 1) * a.scale * a.scale, f = Math.max(4.17, c, g);
          a.update(f, timed ? Math.min(f, g + 0.3 * (f - g)) : null, 1000 / 144, timed);
          t += f / 1000; all += f;
          if (a.scale < 0.95) { under += f; low += f / 1000; longest = Math.max(longest, low); } else low = 0;
        }
        expect(under / all).toBeLessThan(0.06);
        expect(longest).toBeLessThan(4);
      }
    }
  });

  it('still keeps a step down that helps when a storm the card is too slow for arrives during it', () => {
    // judged against the quicker side alone, the light frames before the storm would make every step look useless:
    // that variant held 87 fps in the storm here, against about 105 at the screen's resolution
    for (const seed of [3, 11, 58, 205]) {
      for (const timed of [true, false]) {
        const a = new AutoResolution(0.5, 1.33), cpu = track(seed, 4.5, 6.5);
        let t = 0, f0 = 0, n = 0;
        while (t < 126) {
          const storm = t % 42 > 24 && t % 42 < 34, g = storm ? 1.5 + 8 * a.scale * a.scale : 1.2 + 2.2 * a.scale * a.scale;
          const f = Math.max(4.17, cpu(t), g);
          a.update(f, timed ? Math.min(f, g + 0.3 * (f - g)) : null, 1000 / 144, timed);
          t += f / 1000;
          if (t > 42 && storm) { f0 += f; n++; }
        }
        // by frame times alone, 1.26.0 stayed at 130 % through the storm: 68 fps
        expect(1000 / (f0 / n)).toBeGreaterThan(timed ? 120 : 85);
      }
    }
  });

  it('climbs back soon after a heavy stretch, near the aim where frames late after a step prove nothing', () => {
    // 10 s where the card is the limit (75 % holds the aim), then 141-169 fps held back by the processor, around the
    // 144 fps aim: 1.26.0 never got back with the GPU's timer, and took 42-48 s by frame times alone
    for (const seed of [3, 11, 58, 205, 777]) {
      for (const timed of [true, false]) {
        const a = new AutoResolution(0.5, 1.33), cpu = track(seed, 5.9, 7.1);
        let t = 0, back = -1;
        while (t < 100 && back < 0) {
          const heavy = t < 10, g = heavy ? 1 + 11 * a.scale * a.scale : 1 + 2.4 * a.scale * a.scale;
          const f = Math.max(4.17, heavy ? 4.5 : cpu(t), g);
          a.update(f, timed ? Math.min(f, f * 0.7 + 1.2 * a.scale * a.scale) : null, 1000 / 144, timed);
          t += f / 1000;
          if (t > 10 && a.scale >= 0.95) back = t - 10;
        }
        expect(back).toBeGreaterThan(0);
        expect(back).toBeLessThan(35);
      }
    }
  });

  it('still lowers, on a changing track, where fewer pixels do help', () => {
    // built-in graphics: the pixels share the processor's power, so they cost frame time the GPU's timer doesn't show
    for (const seed of [3, 11, 58]) {
      const a = new AutoResolution(0.5, 1.6), cpu = track(seed, 12, 20);
      const r = race(a, 240, 16.7, (s, t) => Math.max(16.7, cpu(t) + 14 * s * s), s => 3 + 5 * s * s);
      expect(r.scale).toBeLessThan(0.75);
      expect(r.fps).toBeGreaterThan(46); // at the screen's resolution it would run about 34 fps
    }
  });

  // A 60 Hz screen's sync: a frame that misses a refresh waits for the next, so work of 20 ms and of 30 ms both show
  // as 33 ms. Built-in graphics fitted to the Iris Xe laptop: Medium ran about 30 fps at 75 % and 47-56 fps at 50 %.
  const synced = (w: number) => Math.max(1, Math.ceil(w / 16.67 - 0.02)) * 16.67;

  it('goes deep enough to matter when a 60 Hz screen holds frames at 30 fps', () => {
    for (const seed of [3, 11, 58, 205]) {
      for (const timed of [true, false]) {
        const a = new AutoResolution(0.5, 1.6), cpu = track(seed, 9, 14), r = rnd(seed + 1);
        const res = race(a, 240, 16.7, (s, t) => synced(cpu(t) + 17.6 * s * s + (r() - 0.5) * 4), timed ? s => 2 + 22 * s * s : null);
        // 1.25.1 tried 5 % steps, saw no gain at 30 fps, and held 75 % or more
        expect(res.scale).toBeLessThan(0.62);
        expect(res.fps).toBeGreaterThan(42);
      }
    }
  });

  it('comes down within seconds from a scale raised in a light stretch, when a heavy one makes frames late', () => {
    // the Iris Xe laptop on Low was at 130 % when frames fell to 31-47 fps; 1.25.1 took about 16 s to reach 75 %
    for (const seed of [3, 11, 58, 205]) {
      const a = new AutoResolution(0.5, 1.6); a.reset(1); a.scale = 1.3;
      const cpu = track(seed, 8, 12), r = rnd(seed + 1);
      let t = 0;
      while (t < 6) { const f = synced(cpu(t) + 9 * a.scale * a.scale + (r() - 0.5) * 4); a.update(f, 2 + 9 * a.scale * a.scale, 16.7, true); t += f / 1000; }
      expect(a.scale).toBeLessThanOrEqual(0.8);
    }
  });

  it('keeps the resolution of a slow machine whose pixels are nearly free, deeper tries and all', () => {
    for (const seed of [3, 11, 58]) {
      const a = new AutoResolution(0.5, 1.6), cpu = track(seed, 22, 32), r = rnd(seed + 1);
      const res = race(a, 240, 16.7, (s, t) => synced(cpu(t) + 2 * s * s + (r() - 0.5) * 4), s => 3 + 5 * s * s, 30);
      expect(res.scale).toBeGreaterThan(0.9);
    }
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

describe('AUTO for menus, cut-scenes and races', () => {
  function play(a: AutoResolutions, phase: AutoPhase, seconds: number, frame: (s: number) => number, gpu: ((s: number) => number) | null) {
    let t = 0, changed = 0;
    while (t < seconds * 1000) {
      const f = frame(a.current.scale);
      if (a.update(phase, f, gpu ? gpu(a.current.scale) : null, 16.7, !!gpu)) changed++;
      t += f;
    }
    return changed;
  }
  // light menus, and a race that is on time at about 75 % (a laptop chip on a 60 Hz screen)
  const menuF = () => 16.7, menuG = () => 3;
  const raceG = (s: number) => 5 + 14 * s * s, raceF = (s: number) => Math.max(1, Math.ceil(raceG(s) / 16.67 - 0.02)) * 16.67;

  it('starts a race at the screen\'s resolution, not the scale the menus reached', () => {
    // the Iris Xe laptop on Low (1.25.2): 150 % at the countdown, then 46 and 32 fps in the first seconds of racing
    const a = new AutoResolutions(); a.max = 1.6; a.reset(1);
    play(a, 'menu', 60, menuF, menuG);
    expect(a.current.scale).toBeGreaterThan(1.4);
    expect(a.update('start', 16.7, 3, 16.7, true)).toBe(true); // the race's own scale: a change
    expect(a.current).toBe(a.race);
    expect(a.current.scale).toBe(1);
  });

  it('lowers during the intro and countdown, but never raises', () => {
    const a = new AutoResolutions(); a.max = 1.6; a.reset(1);
    play(a, 'start', 30, menuF, menuG);
    expect(a.current.scale).toBe(1);
    play(a, 'start', 6, raceF, raceG);
    expect(a.current.scale).toBeLessThan(0.9);
  });

  it('carries each race on from the scale the last one ended at; a pause, the results and the menus leave it be', () => {
    const a = new AutoResolutions(); a.max = 1.6; a.reset(1);
    play(a, 'start', 3, raceF, raceG);
    play(a, 'race', 60, raceF, raceG);
    const settled = a.current.scale;
    expect(settled).toBeLessThan(0.9);
    expect(raceF(settled)).toBeLessThan(17); // on time there
    play(a, 'hold', 30, menuF, menuG); // paused, or the results: light frames, no change
    expect(a.current.scale).toBe(settled);
    play(a, 'menu', 60, menuF, menuG);
    play(a, 'scene', 20, raceF, raceG); // a cut-scene has its own too
    expect(a.race.scale).toBe(settled);
    a.update('start', 16.7, 3, 16.7, true);
    expect(a.current.scale).toBe(settled);
  });

  it('starts again from the screen\'s resolution after a new preset', () => {
    const a = new AutoResolutions(); a.max = 1.6; a.reset(1);
    play(a, 'race', 60, raceF, raceG);
    expect(a.race.scale).toBeLessThan(0.9);
    a.reset(1);
    expect([a.menu.scale, a.scene.scale, a.race.scale]).toEqual([1, 1, 1]);
  });
});
