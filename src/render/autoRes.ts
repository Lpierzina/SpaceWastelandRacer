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

/** above this frame rate, a step tried while frames come late is judged on two tries, not one (see probing) */
export const CONFIRM_FPS = 70;
/** a probe's settling time after the scale changes (the GPU timer lags a frame or two), then how long it measures (s):
 *  a step down quickly, with frames coming late; a step back up, which can wait, twice as long, so a smaller cost shows */
const SETTLE = 0.2, MEASURE = 0.8, MEASURE_UP = 1.6;

/** frame times (or GPU times) over the last `span` ms: their mean */
class Recent {
  private v: number[] = []; private at: number[] = []; private sum = 0;
  constructor(private span = MEASURE_UP * 1000) {}
  add(x: number, now: number) {
    this.v.push(x); this.at.push(now); this.sum += x;
    while (this.at.length > 1 && now - this.at[0] > this.span) { this.sum -= this.v.shift()!; this.at.shift(); }
  }
  get mean() { return this.v.length ? this.sum / this.v.length : -1; }
  clear() { this.v = []; this.at = []; this.sum = 0; }
}
/** what one window of a probe saw */
interface Seen { f: number; n: number; g: number; gn: number }
const mean = (s: Seen) => s.n ? s.f / s.n : -1, gMean = (s: Seen) => s.gn ? s.g / s.gn : -1;

export class AutoResolution {
  scale = 1;
  /** a smoothed frame time and GPU time (ms); -1 until known */
  frameAvg = -1; gpuAvg = -1;
  /** the screen's own resolution: the most a probe while frames come late may bring the scale back up to */
  home = 1;
  /** false: lower only (a race's intro and countdown, which ask less of the card than racing does) */
  raise = true;
  private hold = 0;           // seconds before the next change is allowed
  private overT = 0; private underT = 0; private lateT = 0;
  private ceiling = Infinity; private ceilingT = 0; // a scale that proved too much, remembered for a while
  private probeCeiling = Infinity; private probeCeilingT = 0; // the same, as only a probe's two-sided test can prove it
  private cpuT = 0;           // lowering didn't help (the processor is the limit): don't try again for a while
  private upFails = 0;        // frame time alone: steps up that made frames late; each one doubles the wait for the next
  private lateUpFails = 0;    // steps back up, while frames come late, that cost time
  private regain = 0;         // a big step down skipped the scales under this: try them again once frames are on time
  private onT = 0;            // seconds of frames on time in a row
  private deeper = 1;         // frames far behind, and a step down showed no gain: the next one goes this much deeper
  private budget = 1000 / 60; // the last frame's budget (ms)
  private now = 0;            // ms of frames seen
  private recentF = new Recent(); private recentG = new Recent();
  /** a step up with time to spare, being checked: are frames still on time? */
  private check: { from: number; t: number; regain?: boolean; home?: boolean; before?: number; gpuBefore?: number } | null = null;
  /**
   * A step tried while frames come late: the scale moves to `to` and is measured, goes back to `from` and is measured
   * again, then stays where the evidence says. A race's load changes from second to second, so the step is judged
   * against the frames on both sides of it, which cancels a track getting steadily lighter or heavier. Judged against
   * the moment before it alone, a step is fooled whenever the track gets lighter just then: on a 240 Hz laptop held
   * back by its processor, that took the scale to its 50 % floor and held it there, with the card a quarter busy and
   * nothing to bring it back up.
   */
  private probe: { dir: 1 | -1; from: number; to: number; back: boolean; t: number; before: number; gpuBefore: number; on: Seen; after: Seen; again?: boolean; home?: boolean } | null = null;

  constructor(public min = AUTO_MIN, public max = 2) {}

  /** start again from `scale` (a new preset, or the game just started) */
  reset(scale = 1) {
    this.home = Math.min(floor20(this.max), Math.max(this.min, 1));
    this.scale = Math.min(floor20(this.max), Math.max(this.min, q20(scale)));
    this.frameAvg = this.gpuAvg = -1; this.hold = 1; this.overT = this.underT = this.lateT = 0;
    this.ceiling = this.probeCeiling = Infinity; this.ceilingT = this.probeCeilingT = 0;
    this.cpuT = 0; this.upFails = this.lateUpFails = 0; this.regain = this.onT = 0; this.deeper = 1;
    this.check = this.probe = null; this.recentF.clear(); this.recentG.clear();
  }

  /** One frame: how long it took (ms), the GPU's time for a recent frame if a new one is known (ms), the time a frame
   *  may take (ms), and whether this browser reports GPU times at all. Returns true when the scale changed. */
  update(frameMs: number, gpuMs: number | null, budgetMs: number, gpuTimed: boolean): boolean {
    if (!(frameMs > 0) || frameMs > 250) return false; // a stall (loading, a hidden tab): not the card's speed
    const dt = frameMs / 1000;
    this.now += frameMs;
    const gpu = gpuTimed && gpuMs !== null && gpuMs >= 0 ? gpuMs : null;
    this.frameAvg = this.frameAvg < 0 ? frameMs : this.frameAvg + (frameMs - this.frameAvg) * 0.1;
    if (gpu !== null) this.gpuAvg = this.gpuAvg < 0 ? gpu : this.gpuAvg + (gpu - this.gpuAvg) * 0.15;
    this.hold -= dt; this.cpuT -= dt;
    if ((this.ceilingT -= dt) <= 0) this.ceiling = Infinity;
    if ((this.probeCeilingT -= dt) <= 0) this.probeCeiling = Infinity;
    this.budget = budgetMs;
    if (this.probe) return this.probing(dt, frameMs, gpu, budgetMs, gpuTimed);
    this.recentF.add(frameMs, this.now); if (gpu !== null) this.recentG.add(gpu, this.now);
    // with the screen's sync, a frame is on time or a whole refresh late, so even a few per cent late on average
    // means dropped frames
    const late = this.frameAvg > budgetMs * 1.06;
    this.lateT = late ? this.lateT + dt : 0;
    if (this.check) return this.checking(dt, budgetMs);
    if (late) { this.underT = this.onT = 0; return this.whenLate(budgetMs, gpuTimed); }
    this.onT += dt;
    if (this.regaining()) return true;
    return gpuTimed && this.gpuAvg >= 0 ? this.byGpu(dt, budgetMs) : this.byFrames(dt, budgetMs);
  }

  /** The game runs slow (late for its aim, and under SLOW_FPS) and a lower resolution won't fix it: the scale is at its
   *  lowest already, or a step down just proved it doesn't help (the processor is the limit). Only a lighter preset
   *  helps then. */
  get struggling() {
    if (this.frameAvg < 0 || this.frameAvg <= Math.max(this.budget * 1.06, 1000 / SLOW_FPS)) return false;
    return (this.probe ? this.probe.from : this.scale) <= this.min + 1e-9 || this.cpuT > 0;
  }

  /**
   * Frames come late. Whether pixels are the cost only shows by trying, whatever the GPU's timer says: it counts the
   * card's idle gaps while the processor catches up (the 240 Hz laptop read 6 ms of a 6.9 ms budget, a quarter busy),
   * and it misses work built-in graphics share with the processor (a laptop's Iris Xe read 11 ms of 16.7 at 41-49 fps,
   * and fewer pixels did help). So: try a step down. When lowering has just proved not to help, or there is no lower,
   * try a step back up towards the screen's own resolution instead, and keep it if it costs nothing.
   */
  private whenLate(budget: number, gpuTimed: boolean): boolean {
    if (this.hold > 0 || this.lateT < 0.6) return false;
    const load = gpuTimed && this.gpuAvg >= 0 ? this.gpuAvg / budget : 0;
    if (this.cpuT <= 0 && this.scale > this.min + 1e-9) {
      // the time a frame takes grows with its pixels, which grow with the square of the scale
      // the further behind, the bigger the step. On a 60 Hz screen a frame that misses a refresh waits for the next,
      // so a game at 30 fps shows no gain from one 5 % step until a frame's work fits a single refresh again: the
      // Iris Xe laptop on Medium held 75 % at about 30 fps with 1.25.1, and ran 47-56 fps at 50 % before
      const kGpu = load > 0.9 ? Math.min(0.9, Math.max(0.75, Math.sqrt(0.8 / load))) : 0.9;
      // and when such a step didn't show a gain while frames run at under two-thirds of the aim, the next goes deeper
      const f = this.recentF.mean > 0 ? this.recentF.mean : this.frameAvg;
      if (f < budget * 1.5) this.deeper = 1;
      const k = Math.min(kGpu, Math.min(0.9, Math.max(0.5, Math.sqrt(budget / f) * this.deeper)));
      return this.start(-1, this.step(this.scale * k, -1));
    }
    if (this.raise && this.scale < this.home - 1e-9) {
      // the step-up check below (frames on time) judges by one reading, which a heavy stretch of track arriving just
      // then fails; this probe looks at both sides, so only its own results and kept steps down hold it back
      const to = Math.min(this.home, this.step(this.scale * 1.12, 1));
      if (to >= this.probeCeiling) return false;
      return this.start(1, to);
    }
    return false;
  }

  private start(dir: 1 | -1, to: number): boolean {
    if (to === this.scale) return false;
    this.probe = { dir, from: this.scale, to, back: false, t: 0, before: this.recentF.mean, gpuBefore: this.recentG.mean,
      on: { f: 0, n: 0, g: 0, gn: 0 }, after: { f: 0, n: 0, g: 0, gn: 0 } };
    this.scale = to; this.lateT = 0;
    return true;
  }

  /** a probe's frames: measure at `to`, then back at `from`, then decide */
  private probing(dt: number, frameMs: number, gpu: number | null, budget: number, gpuTimed: boolean): boolean {
    const p = this.probe!;
    if ((p.t += dt) > SETTLE) {
      const w = p.back ? p.after : p.on;
      w.f += frameMs; w.n++; if (gpu !== null) { w.g += gpu; w.gn++; }
    }
    if (p.t < SETTLE + (p.dir > 0 ? MEASURE_UP : MEASURE)) return false;
    if (!p.back) { p.back = true; p.t = 0; this.scale = p.from; return true; }
    this.probe = null; this.hold = 0.5; this.lateT = 0; this.recentF.clear(); this.recentG.clear();
    const on = mean(p.on), aft = mean(p.after), ref = p.before > 0 ? (p.before + aft) / 2 : aft;
    // Faster than CONFIRM_FPS, a step down must beat the frames on BOTH sides of it, not their average. On the 240 Hz
    // laptop with 1.26.0, Track 04's load fell steeply just as AUTO tried 75 % (1,150 draw calls down to 550, 28.75 to
    // 32.75 s into the recording): the heavy frames before the step pulled the average up, the step "beat" it twice,
    // and 75 % was kept though the light stretch after ran as fast either way. When the two sides differ by more than a
    // fifth, the load changed during the step, and the side measured before the change says nothing about it: then the
    // step is judged by the frames just after it, the same stretch of track it was measured on. A storm that a card
    // really is too slow for, arriving just as a step is tried, still keeps the step.
    const fastP = ref < 1000 / CONFIRM_FPS;
    const changed = fastP && p.before > 0 && Math.abs(p.before - aft) > 0.2 * Math.min(p.before, aft);
    const against = changed ? aft : fastP && p.before > 0 ? Math.min(p.before, aft) : ref;
    const gOn = gMean(p.on), gRef = Math.min(p.gpuBefore > 0 ? p.gpuBefore : Infinity, gMean(p.after) > 0 ? gMean(p.after) : Infinity);
    const pixels = (p.to / p.from) ** 2; // the share of the pixels the step draws
    if (p.dir < 0) {
      // kept if frames came quicker than on the two sides of it, or, with the GPU over budget on its own (a slow card
      // under the screen's sync, its frames a whole refresh late either way), its time fell with the pixels
      const quicker = on > 0 && on < against * (1 - Math.max(0.03, 0.2 * (1 - pixels)));
      const gpuLess = gpuTimed && p.gpuBefore >= budget && gOn > 0 && gOn < gRef * (1 - 0.5 * (1 - pixels));
      // A step that seems to help while the game still runs faster than CONFIRM_FPS is tried a second time before it's
      // kept. A race's load changes from second to second by more than a small step gains, so one try can be luck: on
      // the 240 Hz laptop with 1.25.5, AUTO kept 100 to 90 % and 90 to 80 % with the card half idle and no frames gained,
      // and held 80 % for the rest of the recording. That fast, a gain missed costs little and a wrong step costs
      // sharpness. Slower than that (any late frame on a 60 Hz screen), a step is kept at once, as before: there every
      // frame counts, and on a screen's sync a real gain can show once and not the next time.
      if ((quicker || gpuLess) && !p.again && ref < 1000 / CONFIRM_FPS) return this.tryAgain(p);
      if (quicker || gpuLess) {
        this.scale = p.to; this.ceiling = this.probeCeiling = p.from; this.ceilingT = this.probeCeilingT = 20;
        // more than one step: the scales in between may hold the speed as well, so try them once frames are on time
        if (pixels < 0.8) this.regain = Math.max(this.regain, p.from);
        this.deeper = 1;
        return true;
      }
      // no help: the processor is the limit, for now. Try again in 20 s (a step down a heavy stretch made look useless
      // isn't given up on for minutes; one it made look useful is taken back by the steps back up)
      this.cpuT = 20;
      this.deeper = Math.max(0.7, this.deeper * 0.85);
      return false;
    }
    // a step back up: kept if it cost no more than a little time, and didn't put the GPU near its budget by growing
    // with the pixels (a timer that also counts the card's idle gaps reads high without growing)
    const gpuGrew = gpuTimed && gOn > budget * 0.9 && gRef < Infinity && gOn > gRef * (1 + 0.5 * (pixels - 1));
    const free = on > 0 && on <= ref * 1.02 && !gpuGrew;
    // the same the other way: that fast, a step back up that seems to cost time is tried a second time before AUTO backs
    // off (10 s, then 20, 40, 80), or one unlucky try can keep a step down that gained nothing for minutes
    if (!free && !p.again && ref < 1000 / CONFIRM_FPS) return this.tryAgain(p);
    if (free) {
      this.scale = p.to; this.lateUpFails = 0; if (this.cpuT <= 0 && !p.home) this.cpuT = 30;
      if (this.ceiling <= p.to) { this.ceiling = Infinity; this.ceilingT = 0; this.upFails = 0; } // shown wrong
      return true;
    }
    // it cost time: not again for 10 s, then 20, 40, at most 80. One heavy stretch can make a free step look costly,
    // so it keeps looking; a card with nothing to spare isn't made to stutter more than once a minute or so
    this.probeCeiling = p.to; this.probeCeilingT = Math.min(80, 10 * 2 ** this.lateUpFails++);
    if (p.to <= this.ceiling) { this.ceiling = p.to; this.ceilingT = Math.max(this.ceilingT, this.probeCeilingT); }
    return false;
  }

  /** a probe's step a second time, judged against the frames just measured at `from` */
  private tryAgain(p: NonNullable<AutoResolution['probe']>): boolean {
    const after = mean(p.after), gAfter = gMean(p.after);
    this.probe = { ...p, back: false, t: 0, before: after > 0 ? after : p.before, gpuBefore: gAfter > 0 ? gAfter : p.gpuBefore,
      on: { f: 0, n: 0, g: 0, gn: 0 }, after: { f: 0, n: 0, g: 0, gn: 0 }, again: true };
    this.scale = p.to;
    return true;
  }

  /** a step up with time to spare (frame times alone): still on time? If not, back, and wait longer before trying again */
  private checking(dt: number, budget: number): boolean {
    const c = this.check!;
    if ((c.t -= dt) > 0) return false;
    this.check = null;
    if (this.frameAvg < budget * 1.02) { if (c.home) this.onT = 1; return false; } // on the way home: the next one sooner
    // On the way back to the screen's resolution with frames faster than CONFIRM_FPS, "late" after a step up is no
    // proof it cost anything: the aim is near the screen's own rate there, and frames at the aim either way look late.
    // On the 240 Hz laptop with 1.26.0, a step from 75 to 80 % failed this way at 141 fps (141-160 at both), which
    // held 75 % for half a minute with nothing gained. So it's judged like any other step up: back at `from` and
    // measured on both sides, and kept unless it costs time.
    if (c.home) {
      this.probe = { dir: 1, from: c.from, to: this.scale, back: false, t: 0, before: c.before ?? -1, gpuBefore: c.gpuBefore ?? -1,
        on: { f: 0, n: 0, g: 0, gn: 0 }, after: { f: 0, n: 0, g: 0, gn: 0 }, home: true };
      return false;
    }
    // a scale skipped by a big step down that proved too much after all: back, and no more trying
    if (c.regain) { this.ceiling = this.scale; this.ceilingT = 30; this.regain = 0; this.scale = c.from; this.hold = 1; return true; }
    // a step up that made frames late: back, and don't try that again for a minute, then two, four... (at most ten),
    // so a card with nothing to spare isn't made to stutter over and over
    this.ceiling = this.scale; this.ceilingT = Math.min(600, 60 * 2 ** this.upFails++);
    this.scale = c.from; this.hold = 1; this.overT = 0;
    return true;
  }

  /** frames on time after a big step down: one step back up towards the scales it skipped, every 2 s on time, each
   *  checked like a step up by frame times. Faster than CONFIRM_FPS and under the screen's resolution, the same small
   *  steps lead home after any step down, so a heavy stretch's lower scale doesn't outlast it by long */
  private regaining(): boolean {
    if (!this.raise || this.hold > 0 || this.onT < 2) return false;
    const home = this.recentF.mean > 0 && this.recentF.mean < 1000 / CONFIRM_FPS && this.scale < this.home - 1e-9;
    if (this.regain <= this.scale + 1e-9 && !home) return false;
    const next = this.step(this.scale * 1.06, 1);
    const allowed = (this.regain > this.scale + 1e-9 && next < this.regain - 1e-9) || (home && next <= this.home + 1e-9);
    if (!allowed || next >= this.ceiling) { this.regain = 0; return false; }
    this.check = { from: this.scale, t: 1.5, regain: true, home, before: this.recentF.mean, gpuBefore: this.recentG.mean };
    this.scale = next; this.hold = 0.5; this.onT = 0;
    return true;
  }

  /** frames on time, with the GPU's own time: lower when it's near the budget, raise when it has plenty to spare */
  private byGpu(dt: number, budget: number): boolean {
    const load = this.gpuAvg / budget;
    this.overT = load > 0.9 ? this.overT + dt : 0;
    this.underT = load < 0.6 && this.frameAvg < budget * 1.02 ? this.underT + dt : 0;
    if (this.hold > 0) return false;
    if (this.overT > 0.4 && this.scale > this.min) {
      const was = this.scale;
      this.set(this.scale * Math.min(0.95, Math.max(0.75, Math.sqrt(0.8 / load))), -1);
      this.ceiling = was; this.ceilingT = 20; this.hold = 0.5; this.overT = 0;
      return this.scale !== was;
    }
    if (this.raise && this.underT > 2 && this.scale < this.max) {
      const next = this.step(this.scale * Math.min(1.15, Math.max(1.05, Math.sqrt(0.75 / Math.max(load, 0.05)))), 1);
      if (next >= this.ceiling) return false;
      const was = this.scale; this.scale = next; this.hold = 1; this.underT = 0;
      return this.scale !== was;
    }
    return false;
  }

  /** frames on time, frame times alone: to find headroom, step up and see whether they stay on time */
  private byFrames(dt: number, budget: number): boolean {
    this.underT = this.frameAvg < budget * 1.02 ? this.underT + dt : 0;
    if (this.hold > 0) return false;
    if (this.raise && this.underT > 3 && this.scale < this.max) {
      const next = this.step(this.scale * 1.06, 1);
      if (next >= this.ceiling) return false;
      const was = this.scale; this.scale = next; this.hold = 0.5; this.underT = 0;
      this.check = { from: was, t: 1.5 };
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

/**
 * Which AUTO resolution a frame belongs to. Menus, cut-scenes and races each keep their own, because they ask very
 * different things of the card: a race started at the scale the light menus had reached, and ran slow until AUTO
 * caught up (the Iris Xe laptop on Low, 1.25.2: 150 % at the countdown, then 46 and 32 fps in the first seconds of
 * racing). So each race carries on from the scale the last one ended at, the screen's own resolution for the first.
 * 'start': a race's intro and countdown, which may lower the race's scale but not raise it (they ask less than racing).
 * 'hold': the race on screen while paused, after you finish, or behind its results; its scale stays as it is.
 */
export type AutoPhase = 'menu' | 'scene' | 'race' | 'start' | 'hold';

/** AUTO's resolutions, one for each kind of frame (AutoPhase) */
export class AutoResolutions {
  readonly menu = new AutoResolution(); readonly scene = new AutoResolution(); readonly race = new AutoResolution();
  /** the one the last frame used */
  current = this.menu;
  private get all() { return [this.menu, this.scene, this.race]; }
  set max(m: number) { for (const a of this.all) a.max = m; }
  /** all of them start again from `scale` (a new preset, or AUTO just switched on) */
  reset(scale = 1) { for (const a of this.all) a.reset(scale); }
  /** One frame of `phase` (the rest as AutoResolution.update). Returns true when the scale in use changed: a step, or a
   *  frame of another kind, whose resolution is another. */
  update(phase: AutoPhase, frameMs: number, gpuMs: number | null, budgetMs: number, gpuTimed: boolean): boolean {
    const a = phase === 'start' || phase === 'hold' ? this.race : this[phase];
    const was = this.current.scale; this.current = a;
    a.raise = phase !== 'start';
    const stepped = phase !== 'hold' && a.update(frameMs, gpuMs, budgetMs, gpuTimed);
    return stepped || a.scale !== was;
  }
}
