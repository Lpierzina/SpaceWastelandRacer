// Automatic resolution: the game draws fewer pixels when the graphics card can't keep up, and more when it has time to
// spare, up to twice the screen's own in each direction (which smooths every edge). Pure logic, so it can be tested
// without a GPU: GameView feeds it each frame's time and, where the browser reports it, the GPU's own time.

/** the lowest scale: half the screen's resolution each way */
export const AUTO_MIN = 0.5;
/** the most pixels drawn per screen pixel, each way */
export const AUTO_MAX_PIXEL_RATIO = 2;

const RATES = [48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 170, 180, 200, 240, 280, 300, 360];

/** the screen's refresh rate (Hz) from recent frame intervals (ms): no frame comes sooner than the screen refreshes,
 *  so the quickest frames (the 10th percentile, to skip odd ones) give it, snapped to a common rate. A game slower
 *  than about 45 frames a second shows its own speed, not the screen's: then it says 60, the commonest. */
export function refreshFrom(intervalsMs: readonly number[]): number {
  const ok = intervalsMs.filter(x => x > 1 && x < 250).sort((a, b) => a - b);
  if (ok.length < 20) return 60;
  const hz = 1000 / ok[Math.floor(ok.length * 0.1)];
  if (hz < 45) return 60;
  const near = RATES.reduce((a, b) => Math.abs(b - hz) < Math.abs(a - hz) ? b : a);
  return Math.abs(near - hz) / near < 0.08 ? near : Math.round(hz);
}

/**
 * The screen's refresh rate over the last half minute: the highest reading in it. When the game runs slower than the
 * screen, its quickest frames show the game's speed and not the screen's. On a 240 Hz laptop, a busy race start at
 * 111 to 127 fps read as 120 Hz. One slow stretch shouldn't lower the target, and a real change of screen still shows
 * within the half minute. Feed it a reading every two seconds.
 */
export class RefreshRate {
  private seen: number[] = [];
  constructor(private keep = 15) {}
  add(hz: number) { this.seen.push(hz); if (this.seen.length > this.keep) this.seen.shift(); return this.hz; }
  get hz() { return this.seen.length ? Math.max(...this.seen) : 60; }
}

/** the frame rate auto aims for: the screen's own, but at least 60 (a slow card can't talk it down) and at most 144
 *  (past that, a sharper picture is worth more than frames the eye can't use) */
export const targetFps = (refreshHz: number) => Math.min(144, Math.max(60, refreshHz));

/** the largest scale for a starting pixel ratio: never more than AUTO_MAX_PIXEL_RATIO pixels per screen pixel */
export const autoMax = (basePixelRatio: number) => Math.max(1, AUTO_MAX_PIXEL_RATIO / Math.max(0.25, basePixelRatio));

/** under this frame rate, a game that AUTO can't speed up any more is worth a word about the preset */
export const SLOW_FPS = 55;

/**
 * When to suggest a lighter graphics preset: once the game has spent `after` seconds of racing slow with nothing left for
 * AUTO to do (AutoResolution.struggling). The time goes back down as fast while the game keeps up, so it takes a race
 * that is slow most of the time, not a heavy moment now and then. It starts again from nothing when the preset changes.
 */
export class PresetAdvice {
  private score = 0; private slowT = 0; private slowFrames = 0;
  /** the advice is due (stays so until reset) */
  due = false;
  constructor(public after = 20) {}
  /** one frame of racing (dt in seconds); true on the frame it falls due */
  update(dt: number, struggling: boolean): boolean {
    if (this.due || !(dt > 0)) return false;
    if (!struggling) { this.score = Math.max(0, this.score - dt); return false; }
    this.score += dt; this.slowT += dt; this.slowFrames++;
    return this.due = this.score >= this.after;
  }
  /** the frame rate over the slow stretches (frames per second) */
  get fps() { return this.slowT > 0 ? this.slowFrames / this.slowT : 0; }
  reset() { this.score = this.slowT = this.slowFrames = 0; this.due = false; }
}

const q20 = (s: number) => Math.round(s * 20) / 20; // steps of 5 %
const floor20 = (s: number) => Math.floor(s * 20 + 1e-9) / 20;

export class AutoResolution {
  scale = 1;
  /** a smoothed frame time and GPU time (ms); -1 until known */
  frameAvg = -1; gpuAvg = -1;
  private hold = 0;           // seconds before the next change is allowed
  private overT = 0; private underT = 0;
  private ceiling = Infinity; private ceilingT = 0; // a scale that proved too much, remembered for a while
  private cpuT = 0;           // frame time alone: lowering didn't help (the processor is the limit), so don't for a while
  private upFails = 0;        // frame time alone: steps up that made frames late; each one doubles the wait for the next
  private budget = 1000 / 60; // the last frame's budget (ms)
  /** a step being tried: down (did frames speed up?) or up (are they still on time?) */
  private check: { dir: 1 | -1; from: number; before: number; t: number } | null = null;

  constructor(public min = AUTO_MIN, public max = 2) {}

  /** start again from `scale` (a new preset, or the game just started) */
  reset(scale = 1) {
    this.scale = Math.min(floor20(this.max), Math.max(this.min, q20(scale)));
    this.frameAvg = this.gpuAvg = -1; this.hold = 1; this.overT = this.underT = 0;
    this.ceiling = Infinity; this.ceilingT = 0; this.cpuT = 0; this.upFails = 0; this.check = null;
  }

  /** One frame: how long it took (ms), the GPU's time for a recent frame if a new one is known (ms), the time a frame
   *  may take (ms), and whether this browser reports GPU times at all. Returns true when the scale changed. */
  update(frameMs: number, gpuMs: number | null, budgetMs: number, gpuTimed: boolean): boolean {
    if (!(frameMs > 0) || frameMs > 250) return false; // a stall (loading, a hidden tab): not the card's speed
    const dt = frameMs / 1000;
    this.frameAvg = this.frameAvg < 0 ? frameMs : this.frameAvg + (frameMs - this.frameAvg) * 0.1;
    if (gpuMs !== null && gpuMs >= 0) this.gpuAvg = this.gpuAvg < 0 ? gpuMs : this.gpuAvg + (gpuMs - this.gpuAvg) * 0.15;
    this.hold -= dt; this.cpuT -= dt;
    if ((this.ceilingT -= dt) <= 0) this.ceiling = Infinity;
    this.budget = budgetMs;
    return gpuTimed && this.gpuAvg >= 0 ? this.byGpu(dt, budgetMs) : this.byFrames(dt, budgetMs);
  }

  /** The game runs slow (late for its aim, and under SLOW_FPS) and a lower resolution won't fix it: the scale is at its
   *  lowest already, or a step down just proved it doesn't help (the processor is the limit). Only a lighter preset
   *  helps then. */
  get struggling() {
    if (this.frameAvg < 0 || this.frameAvg <= Math.max(this.budget * 1.06, 1000 / SLOW_FPS)) return false;
    return this.scale <= this.min + 1e-9 || this.cpuT > 0;
  }

  /** with the GPU's own time: lower when it's near the budget, raise when it has plenty to spare and frames are on time */
  private byGpu(dt: number, budget: number): boolean {
    const load = this.gpuAvg / budget;
    // Frames late while the GPU's time says it has room. Either the processor is the limit, and pixels don't matter, or
    // pixels cost more than the GPU's timer shows: built-in graphics share the processor's power and memory, and the
    // browser's own drawing of the picture isn't timed. On a laptop's Iris Xe, Low at 115 % ran 41-49 fps with the
    // timer at about 11 ms of 16.7. Only trying tells which, so the frame-time probe decides (byFrames).
    if (load <= 0.9 && (this.check || this.frameAvg > budget * 1.06)) return this.byFrames(dt, budget);
    this.overT = load > 0.9 ? this.overT + dt : 0;
    this.underT = load < 0.6 && this.frameAvg < budget * 1.02 ? this.underT + dt : 0;
    if (this.hold > 0) return false;
    // the time a frame takes grows with its pixels, which grow with the square of the scale
    if (this.overT > 0.4 && this.scale > this.min) {
      const was = this.scale;
      this.set(this.scale * Math.min(0.95, Math.max(0.75, Math.sqrt(0.8 / load))), -1);
      this.ceiling = was; this.ceilingT = 20; this.hold = 0.5; this.overT = 0;
      return this.scale !== was;
    }
    if (this.underT > 2 && this.scale < this.max) {
      const next = this.step(this.scale * Math.min(1.15, Math.max(1.05, Math.sqrt(0.75 / Math.max(load, 0.05)))), 1);
      if (next >= this.ceiling) return false;
      const was = this.scale; this.scale = next; this.hold = 1; this.underT = 0;
      return this.scale !== was;
    }
    return false;
  }

  /** with frame times alone: a frame that comes late means too much work, but whether it's the GPU's only shows by
   *  trying, so a step down that doesn't help is taken back; to find headroom, step up and see */
  private byFrames(dt: number, budget: number): boolean {
    // with the screen's sync, a frame is on time or a whole refresh late, so even a few per cent late on average
    // means dropped frames
    const onTime = this.frameAvg < budget * 1.02;
    this.overT = this.frameAvg > budget * 1.06 ? this.overT + dt : 0;
    this.underT = onTime ? this.underT + dt : 0;
    if (this.check && (this.check.t -= dt) <= 0) {
      const c = this.check; this.check = null;
      // a step down that didn't speed frames up by 3 %: the processor is the limit, so put the pixels back
      if (c.dir < 0 && this.frameAvg > c.before * 0.97) { this.scale = c.from; this.ceiling = Infinity; this.cpuT = 30; this.hold = 1; return true; }
      // a step up that made frames late: back, and don't try that again for a minute, then two, four... (at most ten),
      // so a card with nothing to spare isn't made to stutter over and over
      if (c.dir > 0 && !onTime) {
        this.ceiling = this.scale; this.ceilingT = Math.min(600, 60 * 2 ** this.upFails++);
        this.scale = c.from; this.hold = 1; this.overT = 0; return true;
      }
    }
    if (this.hold > 0 || this.check) return false;
    if (this.overT > 0.6 && this.scale > this.min && this.cpuT <= 0) {
      const was = this.scale; this.set(this.scale * 0.9, -1);
      this.ceiling = was; this.ceilingT = 20; this.hold = 1; this.overT = 0;
      this.check = { dir: -1, from: was, before: this.frameAvg, t: 1 };
      return this.scale !== was;
    }
    if (this.underT > 3 && this.scale < this.max) {
      const next = this.step(this.scale * 1.06, 1);
      if (next >= this.ceiling) return false;
      const was = this.scale; this.scale = next; this.hold = 0.5; this.underT = 0;
      this.check = { dir: 1, from: was, before: this.frameAvg, t: 1.5 };
      return this.scale !== was;
    }
    return false;
  }

  /** a new scale in 5 % steps, at least one step in direction `dir`, within the limits */
  private step(s: number, dir: 1 | -1) {
    let n = q20(s);
    if (n === this.scale) n = q20(this.scale + dir * 0.05);
    return Math.min(floor20(this.max), Math.max(this.min, n));
  }
  private set(s: number, dir: 1 | -1) { this.scale = this.step(s, dir); }
}
