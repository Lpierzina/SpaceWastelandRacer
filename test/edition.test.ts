import { afterEach, describe, expect, it } from 'vitest';
import { CIRCUITS, MISSIONS, missionsIn } from '../src/data/campaign';
import { TRACKS } from '../src/data/tracks';
import { defaultSave, type SaveData } from '../src/core/save';
import { DEMO, DEMO_CIRCUITS, DEMO_TRACKS, STEAM_URL, circuitInEdition, freeName, isFree, quickRaceOpen, setFree } from '../src/edition';
import { campaignReach, circuitState, enterCircuit, missionOpen } from '../src/game/campaign';
import { SoloGp } from '../src/game/grandPrix';

/** a save that has played the whole campaign through, as the full game (or the free web version before the demo) leaves it */
const finished = (): SaveData => {
  const s = defaultSave();
  s.credits = 50_000;
  s.campaign.entered = CIRCUITS.map(c => c.id);
  s.campaign.done = MISSIONS.filter(m => m.claim).map(m => m.id);
  return s;
};

describe('demo edition', () => {
  it('is off in ordinary builds and tests (VITE_DEMO=1 turns it on)', () => {
    expect(DEMO).toBe(false);
    expect(STEAM_URL).toBe('');
  });

  it('keeps circuits 1 and 2, and Quick Race on their tracks', () => {
    expect(DEMO_CIRCUITS).toBe(2);
    expect(DEMO_TRACKS).toEqual(CIRCUITS.slice(0, DEMO_CIRCUITS).map(c => c.track));
    for (const id of DEMO_TRACKS) expect(TRACKS.some(t => t.id === id)).toBe(true);
    expect(TRACKS.filter(t => quickRaceOpen(t.id, true)).map(t => t.id)).toEqual(['track01', 'track02']);
    expect(TRACKS.every(t => quickRaceOpen(t.id, false))).toBe(true);
    expect(CIRCUITS.filter(c => circuitInEdition(c.n, true)).map(c => c.n)).toEqual([1, 2]);
  });

  it('a new save: circuit 1 open, 2 behind it, 3 and on in the full game', () => {
    const s = defaultSave();
    expect(CIRCUITS.map(c => circuitState(s, c, true))).toEqual(['entered', 'locked', ...Array(CIRCUITS.length - 2).fill('fullGame')]);
    // the full game is unchanged
    expect(CIRCUITS.map(c => circuitState(s, c, false)).slice(0, 3)).toEqual(['entered', 'locked', 'locked']);
  });

  it('claiming circuit 2 ends the demo: circuit 3 is not for sale', () => {
    const s = defaultSave();
    s.credits = 50_000;
    s.campaign.done = ['c1-claim', 'c2-claim'];
    s.campaign.entered = ['c2'];
    expect(circuitState(s, CIRCUITS[1], true)).toBe('claimed');
    expect(circuitState(s, CIRCUITS[2], true)).toBe('fullGame');
    expect(circuitState(s, CIRCUITS[2], false)).toBe('forSale');
    const r = enterCircuit(s, 'c3', true);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('fullGame');
    expect(enterCircuit(s, 'c3', false).ok).toBe(true);
  });

  it('a save from further on keeps everything, but the demo only races circuits 1 and 2', () => {
    const s = finished(), before = JSON.stringify(s);
    expect(CIRCUITS.map(c => circuitState(s, c, true))).toEqual(['claimed', 'claimed', ...Array(CIRCUITS.length - 2).fill('fullGame')]);
    for (const m of MISSIONS) expect(missionOpen(s, m, true)).toBe(missionsIn('c1').includes(m) || missionsIn('c2').includes(m));
    // the save itself is never cut down: the full game reads it as it was
    expect(JSON.stringify(s)).toBe(before);
    expect(CIRCUITS.every(c => circuitState(s, c, false) === 'claimed')).toBe(true);
    expect(campaignReach(s)).toBe(CIRCUITS.length);
  });
});

describe('the free version on phones', () => {
  afterEach(() => setFree(false));

  it('is off until the app says so, and is no "demo"', () => {
    expect(isFree()).toBe(false); expect(freeName()).toBe('free version');
  });

  it('holds the game to the demo\'s part, and unlocking opens the rest of the same save at once', () => {
    const s = defaultSave(); s.credits = 50_000; s.campaign.done = ['c1-claim', 'c2-claim']; s.campaign.entered = ['c2'];
    setFree(true);
    expect(CIRCUITS.map(c => circuitState(s, c))).toEqual(CIRCUITS.map(c => circuitState(s, c, true)));
    expect(TRACKS.filter(t => quickRaceOpen(t.id)).map(t => t.id)).toEqual([...DEMO_TRACKS]); expect(circuitInEdition(3)).toBe(false);
    expect(enterCircuit(s, 'c3').ok).toBe(false);
    setFree(false);
    expect(circuitState(s, CIRCUITS[2])).toBe('forSale'); expect(TRACKS.every(t => quickRaceOpen(t.id))).toBe(true); expect(enterCircuit(s, 'c3').ok).toBe(true);
  });

  it('the Grand Prix picks from the tracks there are, and one under way flies on when they change', () => {
    const gp = new SoloGp(); gp.setTracks(DEMO_TRACKS); expect(gp.tracks.every(t => DEMO_TRACKS.includes(t))).toBe(true); expect(gp.trackIds).toEqual(DEMO_TRACKS);
    gp.setGpTracks(['track02', 'track01', 'track02', 'track01', 'track02']); gp.setTracks(DEMO_TRACKS); expect(gp.tracks[0]).toBe('track02'); // no news, nothing shuffled
    gp.begin('junky'); const run = gp.run!; gp.setTracks();
    expect(gp.run).toBe(run); expect(gp.room.gp.tracks).toEqual(['track02', 'track01', 'track02', 'track01', 'track02']); expect(gp.trackIds).toHaveLength(TRACKS.length); expect(new Set(gp.tracks).size).toBe(5);
  });
});
