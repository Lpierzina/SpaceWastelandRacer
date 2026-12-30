import { describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACKS } from '../src/data/tracks';
import { ABILITY, Race, idleControls } from '../src/game/race';
import { RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { shieldOpacity } from '../src/render/abilityFx';

const racer = (id: string) => RACERS.find(r => r.id === id)!;
function start(trackId: string, ...ids: string[]) {
  const race = new Race(new Track(TRACKS.find(t => t.id === trackId)!), 3);
  const ships = ids.map((id, i) => race.addShip(racer(id), shipStats(racer(id)), i === 0));
  race.countdown = 0.01; race.step(0.02, ships.map(() => idleControls())); race.drainEvents();
  return { race, ships };
}

describe('ship balance (1.28.0, from playtesting)', () => {
  it('the four ships\' stats', () => {
    expect(Object.fromEntries(RACERS.map(r => [r.id, r.stats]))).toEqual({
      vex: { speed: 6, armor: 6, handling: 6, boost: 8 },
      nyla: { speed: 9, armor: 2, handling: 6, boost: 5 },
      grokk: { speed: 5, armor: 10, handling: 3, boost: 7 },
      k7: { speed: 8, armor: 4, handling: 10, boost: 6 },
    });
  });

  it('the Iron Hauler\'s shield stays up for 10 seconds, and only then does its cooldown start', () => {
    const { race, ships: [g] } = start('track01', 'grokk');
    expect(race.useAbility(g)).toBe(true);
    let up = 0;
    for (let i = 0; i < 60 * 15 && g.ramming; i++) { expect(race.useAbility(g)).toBe(false); race.step(1 / 60, [idleControls()]); up += 1 / 60; }
    expect(up).toBeCloseTo(10, 1);
    expect(g.cooldown).toBeGreaterThan(ABILITY.ramCharge.cooldown - 0.1); expect(race.useAbility(g)).toBe(false);
    for (let i = 0; i < 60 * (ABILITY.ramCharge.cooldown + 0.1); i++) race.step(1 / 60, [idleControls()]);
    expect(race.useAbility(g)).toBe(true);
  });

  it('the shield bubble is steady, then flickers in its last seconds, or fades with Reduce flashing', () => {
    const R = ABILITY.ramCharge, last = Array.from({ length: 20 }, (_, i) => R.warn * (1 - (i + 0.5) / 20));
    expect(shieldOpacity(R.time, false)).toBeGreaterThan(shieldOpacity(R.time - 1, false));
    expect(shieldOpacity(R.time - 1, false)).toBeCloseTo(shieldOpacity(R.warn, false));
    const flips = (v: number[]) => v.slice(1).filter((x, i) => x > v[i]).length;
    expect(flips(last.map(t => shieldOpacity(t, false)))).toBeGreaterThan(2);
    expect(flips(last.map(t => shieldOpacity(t, true)))).toBe(0);
  });

  it('on Track 08, where the grid is all drones, a jammed ship shrugs EMPs off for 20 seconds; elsewhere for 8', () => {
    for (const [id, secs] of [['track08', 20], ['track01', 8]] as const) {
      const { race, ships: [k7, v] } = start(id, 'k7', 'vex');
      k7.progress = 500; v.progress = 560; race.updateOrder();
      expect(race.useAbility(k7)).toBe(true);
      expect(v.jammed).toBeGreaterThan(0);
      expect(v.jamGuard).toBeCloseTo(ABILITY.empPulse.jam + secs);
    }
  });
});
