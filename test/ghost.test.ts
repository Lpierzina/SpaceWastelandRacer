import { describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACK01 } from '../src/data/track01';
import { Race } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { GHOST_HZ, GhostBook, GhostSession, decodeLap, encodeLap, ghostGap, ghostKey, ghostPose, ghostTimeAt, mergeGhostFiles,
  parseGhostFile, type GhostLap, type GhostPose } from '../src/game/ghost';

const track = new Track(TRACK01);
const DT = 1 / 120;
const meta = { racer: RACERS[0].id, ship: RACERS[0].ship, color: RACERS[0].color };

/** an AI flies `laps` laps alone, as the player; the session records them; every sim step's pose is kept too */
function fly(laps = 2, seed = 7, at = 1000) {
  const race = new Race(track, laps);
  const sh = race.addShip(RACERS[0], shipStats(RACERS[0]), true);
  const ai = new AiPilot(sh, seed);
  const session = new GhostSession(null, meta, track.length, () => at);
  const fresh: GhostLap[] = [];
  const steps: { lap: number; t: number; p: number; x: number; y: number; yaw: number; near: boolean }[] = [];
  let n = 0;
  while (!sh.finished && n < 120 * 400) {
    race.step(DT, [ai.update(race, DT)]); const near = race.drainEvents().some(e => e.type === 'nearMiss'); n++;
    const f = session.step(race, sh); if (f) fresh.push(f);
    if (race.phase === 'racing' && !sh.finished) steps.push({ lap: sh.lap, t: race.time - sh.lapStart, p: sh.progress - sh.lap * track.length, x: sh.x, y: sh.y, yaw: sh.yaw, near });
  }
  return { race, sh, session, fresh, steps };
}

const flown = fly(2);

describe('recording a lap', () => {
  it('keeps the fastest lap of the race as the ghost, sampled GHOST_HZ times a second, ending on the line', () => {
    const { sh, session, fresh } = flown;
    expect(sh.lapTimes).toHaveLength(2);
    const best = session.best!;
    expect(best.time).toBe(Math.min(...sh.lapTimes));
    // the first lap is always a new ghost (there was none); the second only if it was faster
    expect(fresh[0].time).toBe(sh.lapTimes[0]);
    expect(fresh.length).toBe(sh.lapTimes[1] < sh.lapTimes[0] ? 2 : 1);
    // a sample every 1/GHOST_HZ s from the start, then the crossing
    expect((best.p.length - 2) / GHOST_HZ).toBeLessThanOrEqual(best.time + 1e-6);
    expect((best.p.length - 1) / GHOST_HZ).toBeGreaterThanOrEqual(best.time - 1e-6);
    expect(best.p[best.p.length - 1]).toBeGreaterThanOrEqual(track.length); // across the line
    expect(best.p[best.p.length - 1]).toBeLessThan(track.length + 20);
    expect(best.out.every(o => o === 0)).toBe(true);
    expect(best.len).toBe(track.length);
  });

  it('starts the first lap on the grid and the next ones on the line', () => {
    const first = flown.fresh[0];
    expect(first.p[0]).toBeLessThan(0); // behind the line, on the grid
    const lap2 = flown.steps.find(s => s.lap === 1)!;
    expect(lap2.p).toBeGreaterThanOrEqual(0);
    expect(lap2.p).toBeLessThan(10);
  });

  it('never starts part way round a lap', () => {
    const race = new Race(track, 2);
    const sh = race.addShip(RACERS[0], shipStats(RACERS[0]), true);
    const ai = new AiPilot(sh, 3);
    const s = new GhostSession(null, meta, track.length);
    let got: GhostLap | null = null;
    // the session only joins after 5 s of the first lap: that lap is not kept, the second one is
    for (let n = 0; !sh.finished && n < 120 * 400; n++) {
      race.step(DT, [ai.update(race, DT)]); race.drainEvents();
      if (race.time > 5) got = s.step(race, sh) ?? got;
    }
    expect(got).not.toBeNull();
    expect(got!.time).toBe(sh.lapTimes[1]);
    expect(got!.p[0]).toBeGreaterThanOrEqual(0);
  });

  it('marks the ship out while it waits to respawn, and the ghost is not shown then', () => {
    const race = new Race(track, 1);
    const sh = race.addShip(RACERS[0], shipStats(RACERS[0]), true);
    const ai = new AiPilot(sh, 5);
    const s = new GhostSession(null, meta, track.length);
    let wrecked = false, got: GhostLap | null = null;
    for (let n = 0; !sh.finished && n < 120 * 400; n++) {
      race.step(DT, [ai.update(race, DT)]); race.drainEvents();
      if (!wrecked && race.time > 10) { sh.hull = 0; wrecked = true; } // destroyed 10 s in
      got = s.step(race, sh) ?? got;
    }
    expect(got).not.toBeNull();
    const outs = [...got!.out].map((o, i) => (o ? i : -1)).filter(i => i >= 0);
    expect(outs.length).toBeGreaterThan(2.5 * GHOST_HZ); // three seconds out
    const pose = {} as GhostPose;
    expect(ghostPose(got!, (outs[0] + outs[outs.length - 1]) / 2 / GHOST_HZ, pose)).toBe(false);
    expect(ghostPose(got!, 5, pose)).toBe(true);
  });
});

describe('storing a ghost', () => {
  it('packs a lap small and unpacks it within the quantization', () => {
    const lap = flown.session.best!, e = encodeLap(lap), back = decodeLap(JSON.parse(JSON.stringify(e)))!;
    expect(back).not.toBeNull();
    // about 15 bytes a sample, a third more as base64: a 40 s lap is ~16 KB
    expect(e.d.length).toBeLessThan(lap.p.length * 15 * 1.34 + 16);
    expect(back.time).toBe(lap.time);
    expect([back.racer, back.ship, back.color]).toEqual([lap.racer, lap.ship, lap.color]);
    for (let i = 0; i < lap.p.length; i++) {
      expect(back.p[i]).toBeCloseTo(lap.p[i], 2);
      expect(Math.abs(back.x[i] - lap.x[i])).toBeLessThanOrEqual(0.01 + 1e-6);
      expect(Math.abs(back.yaw[i] - lap.yaw[i])).toBeLessThanOrEqual(5e-5 + 1e-7);
      expect(Math.abs(back.turn[i] - lap.turn[i])).toBeLessThanOrEqual(5e-4 + 1e-6);
    }
  });

  it('refuses a damaged or made-up ghost', () => {
    const e = encodeLap(flown.session.best!);
    expect(decodeLap({ ...e, d: e.d.slice(0, -40) })).toBeNull();
    expect(decodeLap({ ...e, d: '***' })).toBeNull();
    expect(decodeLap({ ...e, t: e.t + 5 })).toBeNull(); // the samples don't span that lap time
    expect(decodeLap({ ...e, t: -1 })).toBeNull();
    expect(decodeLap({ ...e, s: 'saucer' as never })).toBeNull();
    expect(decodeLap({ ...e, c: 'red' })).toBeNull();
    expect(parseGhostFile('not json').ghosts).toEqual({});
    expect(parseGhostFile(JSON.stringify({ v: 99, reset: 0, ghosts: { a: e } })).ghosts).toEqual({});
  });

  it('keeps one ghost per track and race speed, replaced only by a faster lap', () => {
    const book = new GhostBook(), lap = flown.session.best!, key = ghostKey('track01', 0.9);
    expect(key).toBe('track01_90');
    expect(book.get(key, track.length)).toBeNull();
    expect(book.offer(key, lap)).toBe(true);
    expect(book.dirty).toBe(true);
    expect(book.offer(key, { ...lap, time: lap.time + 1 })).toBe(false);
    expect(book.time(key, track.length)).toBe(lap.time);
    expect(book.get(ghostKey('track01', 1), track.length)).toBeNull(); // another race speed: its own ghost
    // written and read back
    const again = new GhostBook([book.serialize()]);
    expect(again.dirty).toBe(false);
    expect(again.time(key, track.length)).toBe(lap.time);
    expect(again.get(key, track.length)!.p.length).toBe(lap.p.length);
    // a track that has changed shape since: the old ghost is not flown on it, and goes from the file
    expect(again.get(key, track.length + 50)).toBeNull();
    expect(again.peek(key)).toBe(Infinity);
    expect(again.count).toBe(0);
    expect(again.dirty).toBe(true);
    // so a slower lap on the new shape takes its place
    expect(again.offer(key, { ...lap, len: track.length + 50, time: lap.time + 3 })).toBe(true);
  });

  it('merges this computer\'s copy with Steam Cloud\'s: the latest reset, then the fastest lap', () => {
    const lap = flown.session.best!, key = 'track01_90';
    const fast = new GhostBook(); fast.offer(key, { ...lap, at: 500 });
    const slowLap = flown.fresh[0].time > lap.time ? flown.fresh[0] : { ...lap, time: lap.time + 0.5 };
    const slow = new GhostBook(); slow.offer(key, { ...slowLap, at: 900 }); slow.offer('track02_90', { ...lap, at: 900 });
    const both = mergeGhostFiles([slow.serialize(), fast.serialize(), null]);
    expect(both.ghosts[key].t).toBe(lap.time);
    expect(both.ghosts.track02_90).toBeDefined();
    // a reset on another computer at 700 drops the laps flown before it, wherever they are kept
    const reset = new GhostBook(); reset.clear(700);
    const after = mergeGhostFiles([fast.serialize(), slow.serialize(), reset.serialize()]);
    expect(after.reset).toBe(700);
    expect(after.ghosts[key].t).toBe(slowLap.time); // the fast lap was flown at 500, before the reset
    expect(Object.keys(after.ghosts).sort()).toEqual([key, 'track02_90']);
  });

  it('Reset progress clears every ghost', () => {
    const book = new GhostBook(); book.offer('track01_90', flown.session.best!);
    book.clear(2000);
    expect(book.count).toBe(0);
    expect(book.dirty).toBe(true);
    expect(book.offer('track01_90', { ...flown.session.best!, at: 1500 })).toBe(false); // flown before the reset
    expect(book.offer('track01_90', { ...flown.session.best!, at: 2500 })).toBe(true);
  });
});

describe('flying the ghost', () => {
  it('flies the lap where the ship flew it, between the samples and up to the line', () => {
    // several flights: how soon the last sample, on the line, comes after the one before depends on the lap time
    for (const f of [flown, fly(2, 8), fly(2, 9), fly(2, 11), fly(2, 13)]) {
      const lap = f.session.best!, lapIndex = f.sh.lapTimes.indexOf(lap.time);
      const pose = {} as GhostPose;
      let worstP = 0, worstX = 0, worstJump = 0, worstNear = 0;
      const steps = f.steps.filter(st => st.lap === lapIndex);
      // leaving the Reactor's shortcut, a ship's way along the track slows by a third in one step (5 units to 3.45):
      // between two samples there, the ghost can only be about right. A near miss (1.31.0) speeds it up by a quarter at once
      // (0.56 units a step), and is seen on the step after
      const rate = steps.map((s, i) => (i ? s.p - steps[i - 1].p : 0)), sudden = steps.filter((_, i) => i > 1 && Math.abs(rate[i] - rate[i - 1]) > 0.3);
      const near = steps.filter(s => s.near).map(s => s.t), byNear = (t: number) => near.some(n => Math.abs(t - n) < 2.5 * DT);
      const jumps = sudden.map(s => s.t);
      for (const s of steps) {
        expect(ghostPose(lap, s.t, pose)).toBe(true);
        const j = jumps.filter(t => Math.abs(t - s.t) < 2 / GHOST_HZ), off = Math.abs(pose.p - s.p);
        if (j.length) { if (j.every(byNear)) worstNear = Math.max(worstNear, off); else worstJump = Math.max(worstJump, off); continue; }
        worstP = Math.max(worstP, Math.abs(pose.p - s.p)); worstX = Math.max(worstX, Math.hypot(pose.x - s.x, pose.y - s.y));
      }
      expect(worstP).toBeLessThan(0.5); // units: the ship is ~6 long
      expect(worstX).toBeLessThan(0.5);
      expect(worstJump).toBeLessThan(2);
      expect(worstNear).toBeLessThan(1); // a tenth of a ship, as measured
      expect(jumps.filter(t => !byNear(t)).length).toBeLessThan(6);
    }
  });

  it('is not on the track before its lap starts or once it has crossed the line', () => {
    const lap = flown.session.best!, pose = {} as GhostPose;
    expect(ghostPose(lap, -0.1, pose)).toBe(false);
    expect(ghostPose(lap, 0, pose)).toBe(true);
    expect(ghostPose(lap, lap.time, pose)).toBe(true);
    expect(ghostPose(lap, lap.time + 0.01, pose)).toBe(false);
  });

  it('knows when it reached each point of the lap, so the gap to it is right', () => {
    const lap = flown.session.best!, lapIndex = flown.sh.lapTimes.indexOf(lap.time);
    for (const s of flown.steps.filter(st => st.lap === lapIndex)) expect(Math.abs(ghostTimeAt(lap, s.p) - s.t)).toBeLessThan(s.t < 1 / GHOST_HZ ? 0.02 : 0.01); // (from a standing start, the first 1/20 s covers next to no ground)
    expect(ghostTimeAt(lap, -1e6)).toBe(0);
    expect(ghostTimeAt(lap, 1e9)).toBe(lap.time);
  });

  it('shows the gap to the ghost: behind when slower, ahead when faster', () => {
    // fly the same race again against the first one's ghost, holding the ship back for a while on the second lap
    const lap = flown.session.best!;
    const race = new Race(track, 2);
    const sh = race.addShip(RACERS[0], shipStats(RACERS[0]), true);
    const ai = new AiPilot(sh, 7);
    const gaps: { lap: number; t: number; gap: number }[] = [];
    for (let n = 0; !sh.finished && n < 120 * 400; n++) {
      race.step(DT, [ai.update(race, DT)]); race.drainEvents();
      if (sh.lap === 1 && race.time - sh.lapStart > 10 && race.time - sh.lapStart < 11) sh.v *= 0.98; // a second of braking
      const g = ghostGap(lap, race, sh); if (g !== null) gaps.push({ lap: sh.lap, t: race.time - sh.lapStart, gap: g });
    }
    const late = gaps.filter(g => g.lap === 1 && g.t > 15);
    expect(late.length).toBeGreaterThan(0);
    expect(Math.min(...late.map(g => g.gap))).toBeGreaterThan(0.2); // lost time to the ghost and stayed behind
    expect(ghostGap(null, race, sh)).toBeNull();
  });
});
