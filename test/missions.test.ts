import { describe, expect, it } from 'vitest';
import { defaultSave } from '../src/core/save';
import { applyMissions } from '../src/game/missions';

const base = { place: 5, hullFrac: 0.2, salvage: 0, blackBoxes: [] as string[], shortcuts: 0 };

describe('missions', () => {
  it('black boxes accumulate across races without double counting', () => {
    let { save } = applyMissions(defaultSave(), { ...base, blackBoxes: ['bb1', 'bb2'] });
    expect(save.missions.blackBox.progress).toBe(2);
    ({ save } = applyMissions(save, { ...base, blackBoxes: ['bb2'] }));
    expect(save.missions.blackBox.progress).toBe(2);
    const r = applyMissions(save, { ...base, blackBoxes: ['bb3'] });
    expect(r.completed.map(m => m.id)).toEqual(['blackBox']);
    expect(r.save.specials).toContain('shieldMk2');
    expect(r.save.credits).toBe(save.credits + 2000);
  });
  it('scavenger needs 10 in one race', () => {
    let { save } = applyMissions(defaultSave(), { ...base, salvage: 6 });
    ({ save } = applyMissions(save, { ...base, salvage: 6 }));
    expect(save.missions.scavenger.done).toBe(false);
    const r = applyMissions(save, { ...base, salvage: 11 });
    expect(r.save.missions.scavenger.done).toBe(true);
  });
  it('clean run requires podium and healthy hull', () => {
    expect(applyMissions(defaultSave(), { ...base, place: 2, hullFrac: 0.4 }).completed).toHaveLength(0);
    expect(applyMissions(defaultSave(), { ...base, place: 3, hullFrac: 0.6 }).completed.map(m => m.id)).toEqual(['cleanRun']);
  });
  it('hot lap accumulates and rewards are only paid once', () => {
    let r = applyMissions(defaultSave(), { ...base, shortcuts: 2 });
    r = applyMissions(r.save, { ...base, shortcuts: 2 });
    expect(r.completed.map(m => m.id)).toEqual(['hotLap']);
    const credits = r.save.credits;
    r = applyMissions(r.save, { ...base, shortcuts: 5 });
    expect(r.completed).toHaveLength(0);
    expect(r.save.credits).toBe(credits);
  });
});
