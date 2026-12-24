import { describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACK01 } from '../src/data/track01';
import { Race, idleControls } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';

const track = new Track(TRACK01);

describe('track', () => {
  it('builds a closed loop with gates and sections', () => {
    expect(track.length).toBeGreaterThan(8000);
    expect(track.gates.length).toBeGreaterThan(15);
    expect(track.sections.map(s => s.kind)).toEqual(['shards', 'tunnel', 'veil', 'ionRail', 'reactor']);
    for (const s of track.sections) expect(s.s1).toBeGreaterThan(s.s0);
    expect(track.pickups.filter(p => p.kind === 'blackBox')).toHaveLength(3);
    // obstacles are sorted and inside the tube
    for (let i = 1; i < track.obstacles.length; i++) expect(track.obstacles[i].s).toBeGreaterThanOrEqual(track.obstacles[i - 1].s);
    for (const o of track.obstacles) expect(Math.hypot(o.x, o.y) + o.r).toBeLessThanOrEqual(TRACK01.radius);
  });
  it('wraps and measures signed deltas', () => {
    expect(track.wrap(-10)).toBeCloseTo(track.length - 10);
    expect(track.delta(track.length - 5, 5)).toBeCloseTo(10);
    expect(track.delta(5, track.length - 5)).toBeCloseTo(-10);
  });
});

describe('race', () => {
  it('counts gates and laps, and penalizes missed gates', () => {
    const race = new Race(track, 1);
    const sh = race.addShip(RACERS[0], shipStats(RACERS[0]), true);
    race.countdown = 0.01;
    race.step(0.02, [idleControls()]);
    expect(race.phase).toBe('racing');
    // teleport-drive along the centerline (gate centers are offset, so some will be missed)
    let gates = 0, missed = 0, laps = 0;
    for (let i = 0; i < 4000 && !sh.finished; i++) {
      sh.v = 300; sh.x = 0; sh.y = 0;
      race.step(1 / 60, [{ ...idleControls(), throttle: 1 }]);
      sh.hull = sh.st.maxHull; // ignore debris for this test
      for (const e of race.drainEvents()) { if (e.type === 'gate') gates++; if (e.type === 'missGate') missed++; if (e.type === 'lap') laps++; }
      if (sh.respawn > 0) sh.respawn = 0.001;
    }
    expect(sh.finished).toBe(true);
    expect(laps).toBe(1);
    expect(gates + missed).toBe(track.gates.length);
    expect(sh.missedGates).toBe(missed);
  });

  it('orders ships by progress, finished ships in the order they crossed the line', () => {
    const race = new Race(track, 3);
    const a = race.addShip(RACERS[0], shipStats(RACERS[0]), true);
    const b = race.addShip(RACERS[1], shipStats(RACERS[1]), false);
    const c = race.addShip(RACERS[2], shipStats(RACERS[2]), false);
    a.progress = 100; b.progress = 500; c.progress = 300;
    race.updateOrder();
    expect(race.order.map(s => s.racer.id)).toEqual(['nyla', 'grokk', 'vex']);
    a.finished = c.finished = true; a.finishTime = 100; c.finishTime = 99;
    race.updateOrder();
    expect(race.order.map(s => s.racer.id)).toEqual(['grokk', 'vex', 'nyla']);
  });

  it('the first ship across the line wins, however many gates it missed, and stays ahead of stragglers', () => {
    const race = new Race(track, 1);
    const p = race.addShip(RACERS[0], shipStats(RACERS[0]), true);
    const rivals = [1, 2, 3].map(i => race.addShip(RACERS[i], shipStats(RACERS[i]), false));
    p.finished = true; p.finishTime = 100; p.missedGates = 9;
    rivals[0].finished = true; rivals[0].finishTime = 100.5;
    race.time = 101; rivals[1].progress = track.length * 0.98; rivals[2].progress = track.length * 0.99;
    race.finishStragglers();
    expect(race.placeOf(p)).toBe(1);
    expect(race.order.slice(1).every(s => s.totalTime > p.totalTime)).toBe(true);
  });

  it('AI pilots can complete a full 3-lap race in a sensible time', () => {
    const race = new Race(track);
    const pilots = RACERS.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 10 + i));
    const dt = 1 / 60;
    let steps = 0;
    while (race.phase !== 'done' && steps < 60 * 60 * 8) {
      race.step(dt, pilots.map(p => p.update(race, dt)));
      race.drainEvents();
      steps++;
    }
    expect(race.phase).toBe('done');
    for (const s of race.ships) {
      expect(s.finished).toBe(true);
      expect(s.lapTimes).toHaveLength(3);
    }
    const best = Math.min(...race.ships.map(s => s.totalTime));
    // laps should land roughly between 25s and 120s (the best AI lap on Track 01 went from 30.4 s to under 30 s in
    // 1.26.0, with salvage pods worth top speed and near misses worth a burst of it)
    expect(best / 3).toBeGreaterThan(25);
    expect(best / 3).toBeLessThan(120);
    console.log('AI results', race.order.map(s => `${s.racer.id} ${s.totalTime.toFixed(1)}s hits=${s.hits} missed=${s.missedGates} salvage=${s.salvage}`));
  });
});
