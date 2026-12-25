import { afterEach, describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACK01 } from '../src/data/track01';
import { ABILITY_USES, RING_BOOST, Race, idleControls } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';

const track = new Track(TRACK01);
/** a race under way with n ships, the first one furthest ahead */
function field(n: number) {
  const race = new Race(track, 3);
  const ships = Array.from({ length: n }, (_, i) => race.addShip(RACERS[i % RACERS.length], shipStats(RACERS[i % RACERS.length]), i === 0));
  race.countdown = 0.01; race.step(0.02, ships.map(() => idleControls()));
  ships.forEach((s, i) => { s.progress = 1000 - i * 60; }); race.updateOrder(); race.drainEvents();
  return { race, ships };
}

describe('ring boost: the further back you are, the more each ring gives', () => {
  const last = RING_BOOST.last;
  afterEach(() => { RING_BOOST.last = last; });

  it('grows in even steps from the leader to last place', () => {
    const { race, ships } = field(8), m = ships.map(s => race.ringMul(s));
    expect(m[0]).toBe(1); expect(m[7]).toBeCloseTo(last);
    for (let i = 1; i < 8; i++) expect(m[i] - m[i - 1]).toBeCloseTo((last - 1) / 7);
  });

  it('counts whoever is racing: last of two gets it all, alone you get the leader\'s, a player who left is not a place', () => {
    const two = field(2); expect(two.race.ringMul(two.ships[1])).toBeCloseTo(last);
    const one = field(1); expect(one.race.ringMul(one.ships[0])).toBe(1); // a Time Trial: as it always was
    const { race, ships } = field(3); ships[2].gone = true; race.updateOrder();
    expect(race.ringMul(ships[1])).toBeCloseTo(last);
  });

  it('charges the boost bar as the ring is flown through', () => {
    const gain = (place: number) => {
      const { race, ships } = field(4), sh = ships[place], g = track.gates[5];
      ships.forEach((s, i) => { s.progress = g.s + (place - i) * 60; s.x = g.cx; s.y = g.cy; s.nextGate = i <= place ? 6 : 5; }); // the others further on or further back
      ships.forEach((s, i) => { if (i === place) { s.nextGate = 5; s.progress = g.s - 0.5; s.x = g.cx + track.def.gateRadius * 0.6; s.y = g.cy; s.v = 200; s.resetHeading(); s.boost = 0.2; } });
      race.updateOrder();
      race.step(1 / 60, ships.map(() => idleControls()));
      const e = race.drainEvents().find(x => x.type === 'gate' && x.ship === sh);
      expect(e && e.type === 'gate' && e.mul).toBeCloseTo(race.ringMul(sh));
      return sh.boost - 0.2;
    };
    expect(gain(0)).toBeCloseTo(RING_BOOST.base, 2);
    expect(gain(3)).toBeCloseTo(RING_BOOST.base * last, 2);
  });

  it('gives a ship that lost 6 seconds a way back: it ends the race nearer the winner than with even rings', () => {
    const gapAfterStall = (seed: number) => {
      const race = new Race(track), pilots = RACERS.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), seed * 40 + i)), sh = race.ships[0];
      race.countdown = 0.01;
      let stall = -1;
      for (let i = 0; i < 60 * 300 && race.phase !== 'done'; i++) {
        const c = pilots.map(p => p.update(race, 1 / 60));
        if (stall < 0 && sh.progress > track.length * 0.4) stall = 6;
        if (stall > 0) { stall = Math.max(0, stall - 1 / 60); sh.v = 0; }
        race.step(1 / 60, c); race.drainEvents();
      }
      expect(race.ships.every(s => s.finished)).toBe(true);
      return sh.totalTime - Math.min(...race.ships.map(s => s.totalTime));
    };
    const mean = () => { let t = 0; for (let s = 1; s <= 6; s++) t += gapAfterStall(s); return t / 6; };
    const now = mean(); RING_BOOST.last = 1; const even = mean();
    expect(now).toBeLessThan(even * 0.8);
  });
});

describe('rivals and their two charges', () => {
  it('spread them over the lap: the second never goes in the first half', () => {
    const race = new Race(track), pilots = RACERS.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 60 + i));
    race.countdown = 0.01;
    const uses: { lap: number; n: number; at: number; per: number }[] = [], count = new Map<string, number>();
    for (let i = 0; i < 60 * 300 && race.phase !== 'done'; i++) {
      race.step(1 / 60, pilots.map(p => p.update(race, 1 / 60)));
      for (const e of race.drainEvents()) if (e.type === 'ability') {
        const s = e.ship, k = `${s.id}:${s.lap}`, n = (count.get(k) ?? 0) + 1; count.set(k, n);
        uses.push({ lap: s.lap, n, at: s.progress / track.length - s.lap, per: s.abilityPerLap });
      }
    }
    expect(uses.length).toBeGreaterThan(race.ships.length * 3); // more than one a lap each
    for (const u of uses) { expect(u.n).toBeLessThanOrEqual(u.per); expect(u.at).toBeGreaterThanOrEqual((u.n - 1) / u.per - 0.02); }
    expect(ABILITY_USES.perLap).toBe(2);
  });
});
