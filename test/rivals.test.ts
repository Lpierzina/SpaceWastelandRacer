import { describe, expect, it } from 'vitest';
import { RACERS } from '../src/data/racers';
import { ALL_RACERS, RIVALS, anyRacer } from '../src/data/rivals';
import { CIRCUITS, missionsIn } from '../src/data/campaign';
import { trackById } from '../src/data/tracks';
import { Track } from '../src/game/track';
import { Race } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { shipStats } from '../src/game/stats';
import { campaignRacer, gridFor } from '../src/game/campaign';
import { defaultSave, migrate } from '../src/core/save';

describe('rivals', () => {
  it('fly a legend\'s hull with its ability and perk, in their own colours', () => {
    expect(RIVALS.length).toBeGreaterThanOrEqual(10);
    for (const r of RIVALS) {
      const hull = RACERS.find(l => l.ship === r.ship)!;
      expect(r.ability).toBe(hull.ability);
      expect(r.perk).toBe(hull.perk);
      expect(r.livery).toBe(true);
      for (const v of Object.values(r.stats)) { expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(10); }
      expect(r.aiSkill).toBeLessThanOrEqual(0.92);
      expect(r.bio.length).toBeGreaterThan(20);
    }
    // every hull has rivals, and every people (plus an independent and Halcyon) has a pilot
    for (const kind of ['scrap', 'phantom', 'hauler', 'drone'] as const) expect(RIVALS.filter(r => r.ship === kind).length).toBeGreaterThanOrEqual(2);
    expect(new Set(RIVALS.map(r => r.faction))).toEqual(new Set(['belt', 'coalition', 'thrask', 'choir', 'independent', 'halcyon']));
  });

  it('have unique ids, call-signs and colours', () => {
    const uniq = (xs: string[]) => new Set(xs).size === xs.length;
    expect(uniq(ALL_RACERS.map(r => r.id))).toBe(true);
    expect(uniq(ALL_RACERS.map(r => r.nick))).toBe(true);
    expect(uniq(ALL_RACERS.map(r => r.color.toLowerCase()))).toBe(true);
    expect(ALL_RACERS.some(r => r.id === 'you')).toBe(false);
  });
});

describe('circuit grids', () => {
  const built = CIRCUITS.filter(c => c.track);

  it('every built circuit has its own field of 6 to 8 known racers', () => {
    const seen = new Set<string>();
    for (const c of built) {
      expect(c.field, c.id).toBeDefined();
      const f = c.field!;
      expect(f.length).toBeGreaterThanOrEqual(6); expect(f.length).toBeLessThanOrEqual(8);
      expect(new Set(f).size).toBe(f.length);
      for (const id of f) expect(anyRacer(id), `${c.id}: ${id}`).toBeDefined();
      expect(f.some(id => RIVALS.some(r => r.id === id)), c.id).toBe(true);
      seen.add(f.slice().sort().join());
    }
    expect(seen.size).toBe(built.length); // no two circuits share a grid
  });

  it('a racer a mission says to beat is on that circuit\'s grid', () => {
    for (const c of built) for (const m of missionsIn(c.id)) for (const g of m.goals) {
      if (g.kind === 'beat') expect(c.field, `${m.id} beats ${g.racer}`).toContain(g.racer);
    }
  });

  it('gridFor leaves out the racer you fly, and falls back to the legends', () => {
    expect(gridFor('track04', 'grokk').map(r => r.id)).not.toContain('grokk');
    expect(gridFor('track04', 'you').length).toBe(7);
    expect(gridFor('nowhere', 'vex').map(r => r.id)).toEqual(['nyla', 'grokk', 'k7']);
  });

  for (const c of built) {
    it(`${c.id}: a full AI race with the whole grid finishes`, () => {
      const race = new Race(new Track(trackById(c.track!)), 2);
      const save = defaultSave(); save.campaign.faction = 'belt';
      const me = campaignRacer(save, 'scrap');
      const pilots = [...gridFor(c.track!, me.id), me].map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 7 + i * 13));
      expect(race.ships.length).toBe(c.field!.length + 1);
      race.countdown = 0.01;
      for (let i = 0; i < 120 * 240 && race.phase !== 'done'; i++) { race.step(1 / 120, pilots.map(p => p.update(race, 1 / 120))); race.drainEvents(); }
      expect(race.phase).toBe('done');
      for (const sh of race.ships) expect(sh.finished, sh.racer.id).toBe(true);
      console.log(c.id, race.order.map(s => s.racer.id).join(' > '));
    });
  }
});

describe('race speed setting', () => {
  it('defaults to standard (90%) with corner calls on, for new and old saves', () => {
    expect(defaultSave().settings.raceSpeed).toBe(0.9);
    expect(defaultSave().settings.cornerCalls).toBe(true);
    const old = migrate({ version: 5, settings: { master: 0.5 } });
    expect(old.settings.raceSpeed).toBe(0.9); expect(old.settings.cornerCalls).toBe(true); expect(old.settings.master).toBe(0.5);
    expect(migrate({ version: 5, settings: { raceSpeed: 7 } }).settings.raceSpeed).toBe(0.9);
    expect(migrate({ version: 5, settings: { raceSpeed: 0.8, cornerCalls: false } }).settings).toMatchObject({ raceSpeed: 0.8, cornerCalls: false });
  });
});
