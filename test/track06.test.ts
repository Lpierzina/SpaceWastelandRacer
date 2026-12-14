import { describe, expect, it } from 'vitest';
import { FORK, Track } from '../src/game/track';
import { TRACK06 } from '../src/data/track06';
import { Race, idleControls } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';

const track = new Track(TRACK06);
const R = TRACK06.radius;
const hauler = RACERS.find(r => r.ship === 'hauler')!;

/** a one-ship race with the ship parked at s, (x, y), flying straight on at speed v */
function parked(s: number, x: number, y: number, v = 0) {
  const race = new Race(track, 1); race.countdown = 0;
  const sh = race.addShip(hauler, shipStats(hauler), true);
  race.step(1 / 120, [idleControls()]);
  sh.progress = s; sh.x = x; sh.y = y; sh.v = v; sh.grace = 0; sh.resetHeading();
  sh.nextGate = Math.max(0, track.gates.findIndex(g => g.s > s)); // no missed gates on the way there
  return { race, sh };
}

describe('Track 06: Thrask Minor', () => {
  it('is a valid closed course with four forks and no gates inside them', () => {
    expect(track.length).toBeGreaterThan(9000);
    expect(track.forks.map(f => f.routes.length)).toEqual([3, 2, 2, 3]);
    expect(track.gates.length).toBeGreaterThan(8);
    track.gates.forEach((g, i) => expect(g.index).toBe(i));
    for (const f of track.forks) {
      for (const g of track.gates) expect(g.s < f.s0 - 200 || g.s > f.s1 + 280).toBe(true);
      expect(f.routes.some(r => r.mult > 1)).toBe(true); // a short way
      expect(f.routes.some(r => r.mult === 1)).toBe(true); // and a safe way
    }
    expect(track.pickups.filter(p => p.kind === 'blackBox').length).toBe(0);
    expect(TRACK06.hull).toBe('hauler');
  });

  it('routeAt splits the cross-section by the divider walls', () => {
    const f = track.forks[1]; // Heavy Air: split at 0, High Road above, the Skim below
    expect(Track.routeAt(f, 0, 40).name).toBe('High Road');
    expect(Track.routeAt(f, 0, -40).name).toBe('The Skim');
    for (const rt of track.forks[0].routes) expect(Track.routeAt(track.forks[0], Math.cos(rt.mid) * 40, Math.sin(rt.mid) * 40)).toBe(rt);
  });

  it('the walls keep a ship in its route, and the nose is solid', () => {
    const f = track.forks[1];
    // flying up into the wall between the routes from the Skim: stopped at the wall, still in the Skim
    const { race, sh } = parked(f.s0 + 300, 30, -12, 200);
    for (let i = 0; i < 120; i++) race.step(1 / 120, [{ ...idleControls(), steerY: 1, throttle: 1 }]);
    expect(sh.y).toBeLessThan(-FORK.wall);
    expect(Track.routeAt(f, sh.x, sh.y).name).toBe('The Skim');
    // straight into a wall nose: a crash
    const hit = parked(f.s0 - 1, 40, 0, 0);
    hit.race.step(1 / 120, [idleControls()]);
    hit.sh.progress = f.s0 + 1.5;
    hit.race.step(1 / 120, [idleControls()]);
    expect(hit.sh.hits).toBe(1);
  });

  it('a short route gets you further, and leaving it counts a shortcut', () => {
    const f = track.forks[1], len = f.s1 - f.s0;
    const fly = (y: number) => {
      const { race, sh } = parked(f.s0 + 10, 0, y, 240);
      let steps = 0, shortcut = 0;
      while (sh.progress < f.s1 + 20 && steps < 120 * 30) {
        race.step(1 / 120, [{ ...idleControls(), throttle: 1 }]); steps++; sh.grace = 1; sh.hull = sh.st.maxHull;
        shortcut += race.drainEvents().filter(e => e.type === 'shortcut').length;
      }
      return { t: steps / 120, shortcut, taken: [...sh.routesTaken] };
    };
    const high = fly(45), skim = fly(-45);
    expect(skim.t).toBeLessThan(high.t * 0.95);
    expect(skim.shortcut).toBe(1); expect(high.shortcut).toBe(0);
    expect(skim.taken).toEqual(['1:1']); expect(high.taken).toEqual(['1:0']);
    void len; void R;
  });

  it('a full all-Hauler AI race finishes, and the field splits across routes', () => {
    const race = new Race(track, 2);
    const field = [hauler, ...['anvil', 'ironjaw'].map(() => hauler)].map((r, i) => ({ ...r, id: `h${i}`, aiAggro: [0.5, 0.85, 0.95][i], aiSkill: [0.8, 0.78, 0.76][i] }));
    const pilots = [...field, ...RACERS.filter(r => r.ship !== 'hauler')].map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 61 + i));
    race.countdown = 0.01;
    let bumps = 0;
    for (let i = 0; i < 120 * 240 && race.phase !== 'done'; i++) {
      race.step(1 / 120, pilots.map(p => p.update(race, 1 / 120)));
      bumps += race.drainEvents().filter(e => e.type === 'shipBump').length;
    }
    expect(race.phase).toBe('done');
    const taken = new Set<string>();
    for (const sh of race.ships) {
      expect(sh.finished).toBe(true);
      sh.routesTaken.forEach(k => taken.add(k));
      console.log(sh.racer.id, sh.lapTimes.map(t => t.toFixed(1)).join(' '), 'hits', sh.hits, 'fork', sh.sectionHits.fork ?? 0, 'short', sh.shortcuts, 'routes', [...sh.routesTaken].join(','), 'missed', sh.missedGates);
    }
    console.log('bumps', bumps, 'routes', [...taken].sort().join(' '));
    expect(taken.size).toBeGreaterThanOrEqual(6);
    expect(bumps).toBeGreaterThan(5);
  });
});
