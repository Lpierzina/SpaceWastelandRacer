import { afterEach, describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACK01 } from '../src/data/track01';
import { FLIGHT, LAST_PLACE, RING_BOOST, Race, idleControls, type Ship } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { QUICK_RACERS, RACERS } from '../src/data/racers';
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

describe('last place: a stronger boost that burns slower, until you aren\'t last (1.36.0)', () => {
  const top = (race: Race, s: Ship) => (race as unknown as { topSpeed(s: Ship): number }).topSpeed(s);
  it('boosts 10% of its top speed faster than the same ship ahead of it, and only while it boosts', () => {
    expect(LAST_PLACE).toEqual({ power: 0.1, burn: 0.9 });
    const { race, ships } = field(5), a = ships[0], z = ships[4]; // the same racer first and last
    expect(a.racer).toBe(z.racer); expect(ships.map(s => race.isLast(s))).toEqual([false, false, false, false, true]);
    expect(top(race, z)).toBeCloseTo(top(race, a));
    a.boosting = z.boosting = true; expect(top(race, z) - top(race, a)).toBeCloseTo(0.1 * z.st.maxSpeed);
    z.progress = ships[3].progress + 1; race.updateOrder(); // past the next one: gone at once, and it is theirs
    expect(race.isLast(z)).toBe(false); expect(race.isLast(ships[3])).toBe(true); expect(top(race, z)).toBeCloseTo(top(race, a));
  });
  it('burns the bar 10% slower', () => {
    const burn = (place: number) => {
      const { race, ships } = field(5), sh = ships[place]; sh.boost = 1; sh.boosting = false;
      race.step(1 / 60, ships.map(s => ({ ...idleControls(), throttle: 1, boost: s === sh }))); expect(sh.boosting).toBe(true);
      const was = sh.boost; race.step(1 / 60, ships.map(s => ({ ...idleControls(), throttle: 1, boost: s === sh }))); return was - sh.boost;
    };
    expect(burn(0)).toBeCloseTo(FLIGHT.boostBurn / 60 / field(5).ships[0].st.boostSeconds, 6); expect(burn(4) / burn(0)).toBeCloseTo(0.9, 4);
  });
  it('there is no last place alone on the track, for a player who left, or over the line', () => {
    const one = field(1); expect(one.race.isLast(one.ships[0])).toBe(false);
    const { race, ships } = field(3); ships[2].gone = true; race.updateOrder(); expect(ships.map(s => race.isLast(s))).toEqual([false, true, false]);
    ships[1].finished = true; race.updateOrder(); expect(race.isLast(ships[1])).toBe(false);
  });
});

describe('rivals with a broken hull', () => {
  const pushes = (place: number, hull: number) => {
    const { race, ships } = field(5), sh = ships[place]; sh.hull = sh.st.maxHull * hull; sh.boost = 1; sh.boosting = true; // (mid-burn: they only light it on a straight)
    const c = new AiPilot(sh, 3).update(race, 1 / 60); return c.boost || c.reserve;
  };
  it('nurse it home without boosting, except in last place, where there is nothing left to lose', () => {
    expect([0, 2, 4].map(p => pushes(p, 0.9))).toEqual([true, true, true]);
    expect([0, 2, 3].map(p => pushes(p, 0.2))).toEqual([false, false, false]);
    expect(pushes(4, 0.2)).toBe(true);
  });
});

describe('rivals and their cooldowns', () => {
  // over six races: in a single one, a rival with a broken hull may nurse it home without boosting, and a Junky whose bar
  // stays full has no room for a Juice Up
  it('fire at a good moment, or before long: nobody leaves it lying around, and those at the back get more of them', () => {
    const at = new Map<number, number>(), uses = new Map<string, number>(), N = 6; let early = 0;
    for (let k = 0; k < N; k++) {
      const race = new Race(track), pilots = QUICK_RACERS.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 60 + i + k * 100));
      race.countdown = 0.01;
      for (let i = 0; i < 60 * 300 && race.phase !== 'done'; i++) {
        race.step(1 / 60, pilots.map(p => p.update(race, 1 / 60)));
        for (const e of race.drainEvents()) if (e.type === 'ability') { const p = race.placeOf(e.ship); at.set(p, (at.get(p) ?? 0) + 1); if (race.time < 8) early++; }
      }
      for (const s of race.ships) uses.set(s.racer.id, (uses.get(s.racer.id) ?? 0) + s.abilityUses);
    }
    expect(early).toBe(0); // the grid is bunched up in the opening seconds
    for (const r of QUICK_RACERS) expect(uses.get(r.id)! / N, r.id).toBeGreaterThanOrEqual(3);
    const n = (...p: number[]) => p.reduce((t, k) => t + (at.get(k) ?? 0), 0);
    expect(n(4, 5, 6)).toBeGreaterThan(n(1, 2, 3));
  });
});
