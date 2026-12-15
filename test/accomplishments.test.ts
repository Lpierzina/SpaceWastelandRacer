import { describe, expect, it } from 'vitest';
import { defaultSave, migrate } from '../src/core/save';
import { applyAccomplishments } from '../src/game/accomplishments';
import { ACCOMPLISHMENTS, CAREER, RECORDER_ACCOMPLISHMENTS, WIN_ACCOMPLISHMENTS } from '../src/data/accomplishments';
import { TRACKS } from '../src/data/tracks';
import { ACHIEVEMENTS, TRACK_ACHIEVEMENTS } from '../src/platform/types';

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

describe('career accomplishments', () => {
  const tracks = TRACKS.map(t => t.id);
  const race = (trackId: string, extra: Record<string, unknown> = {}) => ({ ...base, trackId, finished: true, ...extra });

  it('every accomplishment has a home: one of the 10 tracks, or the career list', () => {
    expect(tracks).toHaveLength(10);
    for (const m of ACCOMPLISHMENTS) expect([...tracks, CAREER]).toContain(m.track);
    expect(ACCOMPLISHMENTS.find(m => m.id === 'recordKeeper')!.goal).toBe(Object.keys(RECORDER_ACCOMPLISHMENTS).length);
    expect(ACCOMPLISHMENTS.find(m => m.id === 'wasterLegend')!.goal).toBe(ACCOMPLISHMENTS.length - 1);
  });

  it('every track has a win accomplishment and a pair of platform achievements', () => {
    expect(Object.keys(WIN_ACCOMPLISHMENTS).sort()).toEqual([...tracks].sort());
    expect(TRACK_ACHIEVEMENTS.map(t => t[0])).toEqual(tracks);
    for (const [, all, win] of TRACK_ACHIEVEMENTS) { expect(ACHIEVEMENTS[all]).toBeDefined(); expect(ACHIEVEMENTS[win]).toBeDefined(); }
  });

  it('Grand Tour, Podium Regular and Ten for Ten count each track once, on any track', () => {
    let save = defaultSave();
    const done: string[] = [];
    for (const t of tracks.slice(0, 9)) { const r = applyAccomplishments(save, race(t, { place: 1 })); save = r.save; done.push(...r.completed.map(m => m.id)); }
    // the same track again adds nothing
    save = applyAccomplishments(save, race(tracks[0], { place: 1 })).save;
    expect(save.accomplishments.grandTour.progress).toBe(9);
    expect(save.accomplishments.tenForTen.progress).toBe(9);
    expect(done).not.toContain('grandTour');
    // a DNF on the last track doesn't count; a 2nd place there completes the tour and the podiums, not the wins
    save = applyAccomplishments(save, race(tracks[9], { place: 1, finished: false })).save;
    expect(save.accomplishments.grandTour.progress).toBe(9);
    const r = applyAccomplishments(save, race(tracks[9], { place: 2 }));
    expect(r.completed.map(m => m.id)).toEqual(expect.arrayContaining(['grandTour', 'podiumTour']));
    expect(r.save.accomplishments.tenForTen.done).toBe(false);
    expect(r.save.credits).toBeGreaterThanOrEqual(save.credits + 15000);
  });

  it('Every Hull needs a win in each of the four ships', () => {
    let save = defaultSave();
    for (const ship of ['scrap', 'scrap', 'phantom', 'hauler'] as const) save = applyAccomplishments(save, race('track03', { place: 1, ship })).save;
    save = applyAccomplishments(save, race('track03', { place: 2, ship: 'drone' })).save;
    expect(save.accomplishments.everyHull.progress).toBe(3);
    const r = applyAccomplishments(save, race('track05', { place: 1, ship: 'drone' }));
    expect(r.completed.map(m => m.id)).toContain('everyHull');
  });

  it('Untouchable: a win with no hits; running totals add up across races', () => {
    expect(applyAccomplishments(defaultSave(), race('track04', { place: 1, hits: 1 })).save.accomplishments.untouchable.done).toBe(false);
    expect(applyAccomplishments(defaultSave(), race('track04', { place: 2, hits: 0 })).save.accomplishments.untouchable.done).toBe(false);
    expect(applyAccomplishments(defaultSave(), race('track04', { place: 1 })).save.accomplishments.untouchable.done).toBe(false);
    expect(applyAccomplishments(defaultSave(), race('track04', { place: 1, hits: 0 })).completed.map(m => m.id)).toContain('untouchable');
    let save = defaultSave();
    for (let i = 0; i < 3; i++) save = applyAccomplishments(save, race(tracks[i], { nearMisses: 120, salvage: 100 })).save;
    expect(save.accomplishments.closeShaves.done).toBe(true);
    expect(save.accomplishments.salvageBaron.done).toBe(true);
  });

  it('Record Keeper and Waster Legend follow the others, including unlocks in the same race', () => {
    const save = defaultSave();
    for (const id of Object.values(RECORDER_ACCOMPLISHMENTS)) if (id !== 'fireOrder') save.accomplishments[id].done = true;
    const r = applyAccomplishments(save, race('track10', { blackBoxes: ['order1', 'order2', 'order3'] }));
    expect(r.completed.map(m => m.id)).toEqual(expect.arrayContaining(['fireOrder', 'recordKeeper']));
    const all = defaultSave();
    for (const m of ACCOMPLISHMENTS) if (m.id !== 'wasterLegend' && m.id !== 'veilChampion') all.accomplishments[m.id].done = true;
    const w = applyAccomplishments(all, race('track10', { place: 1 }));
    expect(w.completed.map(m => m.id)).toEqual(['veilChampion', 'wasterLegend']);
  });

  it('old saves start the career list from what the pilot has already done', () => {
    const old = defaultSave() as unknown as Record<string, any>;
    old.version = 7;
    for (const id of ['grandTour', 'podiumTour', 'tenForTen', 'everyHull', 'untouchable', 'recordKeeper', 'closeShaves', 'salvageBaron', 'wasterLegend']) delete old.accomplishments[id];
    old.bestLaps = { track01: 50, track02: 60, track03: 70 };
    old.accomplishments.titanWin.done = true;
    const s = migrate(JSON.parse(JSON.stringify(old)));
    expect(s.accomplishments.grandTour.progress).toBe(3);
    expect(s.accomplishments.tenForTen.found).toEqual(['track02']);
    expect(s.accomplishments.podiumTour.progress).toBe(1);
    expect(s.accomplishments.everyHull.progress).toBe(0);
  });
});
