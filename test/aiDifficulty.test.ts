import { describe, expect, it } from 'vitest';
import { Race } from '../src/game/race';
import { Track } from '../src/game/track';
import { AiPilot } from '../src/game/ai';
import { shipStats } from '../src/game/stats';
import { RACERS } from '../src/data/racers';
import { trackById } from '../src/data/tracks';
import { rivalAt, rivalStatsAt, type Difficulty } from '../src/game/difficulty';
import { defaultSave, migrate } from '../src/core/save';

/** an AI-only race at a difficulty: the mean finishing time */
function raceTime(d: Difficulty, seed: number) {
  const race = new Race(new Track(trackById('track01')));
  const pilots = RACERS.map((r, i) => { const rr = rivalAt(r, d); return new AiPilot(race.addShip(rr, rivalStatsAt(shipStats(rr), d), false), 10 + i + seed * 7919); });
  const dt = 1 / 60;
  for (let i = 0; i < 60 * 60 * 8 && race.phase !== 'done'; i++) { race.step(dt, pilots.map(p => p.update(race, dt))); race.drainEvents(); }
  expect(race.ships.every(s => s.finished)).toBe(true);
  return race.ships.reduce((a, s) => a + s.totalTime, 0) / race.ships.length;
}

/** over five races: the luck of a single one is worth as much as a difficulty (Hard came out anywhere from 1% to 9% faster) */
const meanTime = (d: Difficulty) => [0, 1, 2, 3, 4].reduce((a, k) => a + raceTime(d, k) / 5, 0);

describe('AI difficulty', () => {
  it('normal leaves rivals exactly as designed', () => {
    for (const r of RACERS) { expect(rivalAt(r, 'normal')).toBe(r); expect(rivalStatsAt(shipStats(r), 'normal')).toEqual(shipStats(r)); }
  });

  it('easy rivals are slower than normal, hard rivals faster', () => {
    const easy = meanTime('easy'), normal = meanTime('normal'), hard = meanTime('hard');
    expect(easy).toBeGreaterThan(normal * 1.04);
    expect(hard).toBeLessThan(normal * 0.98);
  }, 60000);

  it('saves without a difficulty start on normal', () => {
    const s = defaultSave() as unknown as Record<string, any>;
    delete s.settings.difficulty;
    expect(migrate(JSON.parse(JSON.stringify(s))).settings.difficulty).toBe('normal');
    s.settings.difficulty = 'nightmare';
    expect(migrate(JSON.parse(JSON.stringify(s))).settings.difficulty).toBe('normal');
  });
});
