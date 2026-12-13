import { describe, expect, it } from 'vitest';
import { defaultSave } from '../src/core/save';
import { applyAccomplishments } from '../src/game/accomplishments';

const base = { trackId: 'track01', place: 5, hullFrac: 0.2, salvage: 0, blackBoxes: [] as string[], shortcuts: 0 };

describe('accomplishments', () => {
  it('black boxes accumulate across races without double counting', () => {
    let { save } = applyAccomplishments(defaultSave(), { ...base, blackBoxes: ['bb1', 'bb2'] });
    expect(save.accomplishments.blackBox.progress).toBe(2);
    ({ save } = applyAccomplishments(save, { ...base, blackBoxes: ['bb2'] }));
    expect(save.accomplishments.blackBox.progress).toBe(2);
    const r = applyAccomplishments(save, { ...base, blackBoxes: ['bb3'] });
    expect(r.completed.map(m => m.id)).toEqual(['blackBox']);
    expect(r.save.specials).toContain('shieldMk2');
    expect(r.save.credits).toBe(save.credits + 2000);
  });
  it('scavenger needs 10 in one race', () => {
    let { save } = applyAccomplishments(defaultSave(), { ...base, salvage: 6 });
    ({ save } = applyAccomplishments(save, { ...base, salvage: 6 }));
    expect(save.accomplishments.scavenger.done).toBe(false);
    const r = applyAccomplishments(save, { ...base, salvage: 11 });
    expect(r.save.accomplishments.scavenger.done).toBe(true);
  });
  it('clean run requires podium and healthy hull', () => {
    expect(applyAccomplishments(defaultSave(), { ...base, place: 2, hullFrac: 0.4 }).completed).toHaveLength(0);
    expect(applyAccomplishments(defaultSave(), { ...base, place: 3, hullFrac: 0.6 }).completed.map(m => m.id)).toEqual(['cleanRun']);
  });
  it('hot lap accumulates and rewards are only paid once', () => {
    let r = applyAccomplishments(defaultSave(), { ...base, shortcuts: 2 });
    r = applyAccomplishments(r.save, { ...base, shortcuts: 2 });
    expect(r.completed.map(m => m.id)).toEqual(['hotLap']);
    const credits = r.save.credits;
    r = applyAccomplishments(r.save, { ...base, shortcuts: 5 });
    expect(r.completed).toHaveLength(0);
    expect(r.save.credits).toBe(credits);
  });

  it('accomplishments only progress on their own track', () => {
    const r = applyAccomplishments(defaultSave(), { ...base, trackId: 'track02', salvage: 12, place: 1, hullFrac: 1 });
    expect(r.save.accomplishments.scavenger.done).toBe(false);
    expect(r.save.accomplishments.cleanRun.done).toBe(false);
    expect(r.completed.map(m => m.id)).toContain('titanWin');
  });
  it('captain\'s logs and black boxes are kept apart', () => {
    const r = applyAccomplishments(defaultSave(), { ...base, trackId: 'track02', blackBoxes: ['log1', 'log2', 'bb3'] });
    expect(r.save.accomplishments.captainsLog.progress).toBe(2);
    expect(r.save.accomplishments.blackBox.progress).toBe(0);
  });
  it('gun runner needs a clean Gun Deck; comet rider needs 12 pads in one race', () => {
    const t2 = { ...base, trackId: 'track02' };
    expect(applyAccomplishments(defaultSave(), { ...t2, gunDeckHits: 2, pads: 11 }).completed).toHaveLength(0);
    expect(applyAccomplishments(defaultSave(), { ...t2, gunDeckHits: 0, pads: 12 }).completed.map(m => m.id).sort()).toEqual(['cometRider', 'gunRunner']);
  });
  it('Track 03: distress beacons, Beam Dancer, Danger Close and Siege Breaker', () => {
    const t3 = { ...base, trackId: 'track03' };
    let { save } = applyAccomplishments(defaultSave(), { ...t3, blackBoxes: ['sos1', 'log2'], crossfireHits: 1, nearMisses: 14 });
    expect(save.accomplishments.distressCalls.progress).toBe(1);
    expect(save.accomplishments.captainsLog.progress).toBe(0);
    expect(save.accomplishments.beamDancer.done || save.accomplishments.dangerClose.done).toBe(false);
    const r = applyAccomplishments(save, { ...t3, place: 1, blackBoxes: ['sos2', 'sos3'], crossfireHits: 0, nearMisses: 15, finished: true });
    expect(r.completed.map(m => m.id).sort()).toEqual(['beamDancer', 'dangerClose', 'distressCalls', 'siegeWin']);
    // a race that was not finished never counts as a clean Crossfire
    expect(applyAccomplishments(defaultSave(), { ...t3, crossfireHits: 0, finished: false }).save.accomplishments.beamDancer.done).toBe(false);
  });
});
