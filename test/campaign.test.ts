import { describe, expect, it } from 'vitest';
import { CIRCUITS, LOGS, MISSIONS, circuitById, missionById, missionsIn } from '../src/data/campaign';
import { anyRacer } from '../src/data/rivals';
import { QUICK_RACERS, RACERS } from '../src/data/racers';
import { PART_MARKS, noMarks, partLine } from '../src/data/parts';
import { shipStats } from '../src/game/stats';
import { TRACKS } from '../src/data/tracks';
import { defaultSave, stockShips, type SaveData } from '../src/core/save';
import { MAXED_PART_CREDITS, applyMission, campaignRacer, campaignReach, checkMission, circuitState, enterCircuit, loanMark, missionMarks, missionOpen, missionShip, type RunSummary } from '../src/game/campaign';

const run = (o: Partial<RunSummary> = {}): RunSummary => ({
  place: 2, finished: true, hullFrac: 0.8, hits: 2, salvage: 5, nearMisses: 3, bestCombo: 2, perfectGates: 4, pads: 3, abilityUses: 1,
  abilityHits: 0, smashed: 0, crossfireHits: 0, gunDeckHits: 0, crusherHits: 0, stormHits: 0, doorsHits: 0, tractorHits: 0, ship: 'scrap',
  order: ['nyla', 'you', 'vex', 'grokk', 'k7'], racerId: 'you', ...o,
});
const claim = (save: SaveData, circuit: string) => {
  const m = MISSIONS.find(m => m.circuit === circuit && m.claim)!;
  return applyMission(save, m, run({ place: 1, order: ['you', 'vex', 'nyla', 'grokk', 'k7'], ...(m.ship ? { ship: m.ship } : {}) })).save;
};

describe('campaign data', () => {
  it('plans ten circuits with rising entry fees; the first is free', () => {
    expect(CIRCUITS).toHaveLength(10);
    expect(CIRCUITS.map(c => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(CIRCUITS[0].fee).toBe(0);
    for (let i = 1; i < CIRCUITS.length; i++) expect(CIRCUITS[i].fee).toBeGreaterThan(CIRCUITS[i - 1].fee);
  });
  it('built circuits use real tracks and have exactly one claim race plus side missions', () => {
    const built = CIRCUITS.filter(c => c.track);
    expect(built.map(c => c.track)).toEqual(TRACKS.map(t => t.id));
    for (const c of built) {
      const ms = missionsIn(c.id);
      expect(ms.filter(m => m.claim)).toHaveLength(1);
      expect(ms.length).toBeGreaterThanOrEqual(3);
    }
    for (const c of CIRCUITS.filter(c => !c.track)) expect(missionsIn(c.id)).toHaveLength(0);
  });
  it('every mission unlocks its own wreck log and names real racers and ships', () => {
    const ids = new Set(MISSIONS.map(m => m.id)); expect(ids.size).toBe(MISSIONS.length);
    expect(new Set(MISSIONS.map(m => m.log)).size).toBe(MISSIONS.length);
    for (const m of MISSIONS) {
      expect(LOGS.find(l => l.id === m.log)?.circuit).toBe(m.circuit);
      if (m.ship) expect(QUICK_RACERS.some(r => r.ship === m.ship)).toBe(true);
      if (m.loaner) expect(m.ship).toBeTruthy();
      // a rival to beat must be a real racer on that circuit's grid
      for (const g of m.goals) if (g.kind === 'beat') { expect(anyRacer(g.racer), m.id).toBeDefined(); expect(circuitById(m.circuit)!.field ?? RACERS.map(r => r.id), m.id).toContain(g.racer); }
      // mastery is about a ship's ability, so a mastery mission names its ship
      if (m.goals.some(g => g.kind === 'mastery')) expect(m.ship).toBeTruthy();
    }
    expect(LOGS).toHaveLength(MISSIONS.length);
  });
});

describe('campaign progress', () => {
  it('starts in the free qualifier with everything else locked or planned', () => {
    const s = defaultSave();
    expect(circuitState(s, CIRCUITS[0])).toBe('entered');
    expect(circuitState(s, CIRCUITS[1])).toBe('locked');
    expect(circuitState(s, CIRCUITS[9])).toBe('locked');
    expect(missionOpen(s, missionById('c1-pods')!)).toBe(true);
    expect(missionOpen(s, missionById('c2-tow')!)).toBe(false);
    expect(enterCircuit(s, 'c2')).toEqual({ ok: false, reason: 'locked' });
    expect(campaignReach(s)).toBe(1);
  });
  it('claiming a circuit puts the next one up for sale; buying in costs its fee', () => {
    let s = claim(defaultSave(), 'c1');
    expect(circuitState(s, CIRCUITS[0])).toBe('claimed');
    expect(circuitState(s, CIRCUITS[1])).toBe('forSale');
    expect(circuitState(s, CIRCUITS[2])).toBe('locked');
    expect(enterCircuit({ ...s, credits: 3999 }, 'c2')).toEqual({ ok: false, reason: 'credits' });
    const r = enterCircuit({ ...s, credits: 5000 }, 'c2');
    expect(r.ok).toBe(true); if (!r.ok) return;
    s = r.save;
    expect(s.credits).toBe(1000);
    expect(circuitState(s, CIRCUITS[1])).toBe('entered');
    expect(missionOpen(s, missionById('c2-tow')!)).toBe(true);
    expect(enterCircuit(s, 'c2')).toEqual({ ok: false, reason: 'entered' });
    expect(campaignReach(s)).toBe(2);
  });
  it('all ten circuits are built: claim the first nine and the final goes on sale; nothing comes after it', () => {
    let s = defaultSave();
    for (const c of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9']) { s = { ...s, campaign: { ...s.campaign, entered: [...s.campaign.entered, c] } }; s = claim(s, c); }
    expect(CIRCUITS.every(c => c.track)).toBe(true);
    expect(CIRCUITS).toHaveLength(10);
    expect(circuitState(s, CIRCUITS[9])).toBe('forSale');
    expect(enterCircuit({ ...s, credits: 1e6 }, 'c10').ok).toBe(true);
  });
});

describe('missions', () => {
  it('checks every goal in one finished race', () => {
    const psalm = missionById('c3-psalm')!;
    expect(checkMission(psalm, run({ abilityUses: 0, hullFrac: 0.5 })).met).toBe(true);
    expect(checkMission(psalm, run({ abilityUses: 1, hullFrac: 0.5 })).met).toBe(false);
    expect(checkMission(psalm, run({ abilityUses: 0, hullFrac: 0.3 })).met).toBe(false);
    expect(checkMission(psalm, run({ abilityUses: 0, hullFrac: 0.5, finished: false })).met).toBe(false);
  });
  it('duels compare finishing order with the named rival', () => {
    const duel = missionById('c2-duel')!;
    expect(checkMission(duel, run({ order: ['grokk', 'you', 'nyla', 'vex', 'k7'] })).met).toBe(true);
    const lost = checkMission(duel, run({ order: ['nyla', 'you', 'vex', 'grokk', 'k7'] }));
    expect(lost.met).toBe(false); expect(lost.checks[0].got).toBe('behind');
  });
  it('pays credits, installs the free part and unlocks the wreck log once', () => {
    const m = missionById('c1-pods')!, s0 = defaultSave();
    const a = applyMission(s0, m, run({ salvage: 12 }));
    expect(a.first).toBe(true);
    expect(a.save.credits).toBe(s0.credits + m.reward.credits);
    expect(a.save.owned.scrap.armor).toBe(1); expect(a.partShip).toBe('scrap'); expect(a.partName).toBeTruthy();
    expect(a.save.campaign.logs).toEqual([m.log]); expect(a.save.campaign.unread).toEqual([m.log]);
    const b = applyMission(a.save, m, run({ salvage: 20 }));
    expect(b.met).toBe(true); expect(b.first).toBe(false); expect(b.save).toBe(a.save);
    expect(applyMission(s0, m, run({ salvage: 11 })).save).toBe(s0);
  });
  it('after a mission on loan the free part goes on your own ship; on your own ship, on that one', () => {
    // Long Hooks: Vex lends you a Scrap Comet
    const m = missionById('c7-hooks')!, s0 = defaultSave(); expect(m.loaner).toBe(true);
    s0.campaign = { ...s0.campaign, entered: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'], ships: ['drone'], ship: 'drone' };
    const r = run({ abilityHits: 4, place: 3, ship: 'scrap' });
    const a = applyMission(s0, m, r); expect(a.first).toBe(true); expect(a.partShip).toBe('drone');
    expect(a.save.owned).toEqual({ ...stockShips(), drone: { ...noMarks(), thrusters: 1, boost: 1 } });
    const b = applyMission({ ...s0, campaign: { ...s0.campaign, ships: ['drone', 'scrap'] } }, m, r);
    expect(b.partShip).toBe('scrap'); expect(b.save.owned.scrap).toEqual({ ...noMarks(), thrusters: 1, boost: 1 });
  });
  it('your own ships start from stock; one lent to you comes tuned for the circuit, and is never worse for being yours', () => {
    const s = defaultSave(), all = (n: number) => ({ engine: n, thrusters: n, armor: n, boost: n, nanites: n });
    for (const m of MISSIONS) { if (!m.loaner) { expect(loanMark(m)).toBe(0); expect(missionMarks(s, m)).toEqual(noMarks()); } else expect(missionMarks(s, m)).toEqual(all(loanMark(m))); }
    expect(['c3-odds', 'c4-hauler', 'c5-phantom', 'c6-claim', 'c7-hooks', 'c8-quiet'].map(id => loanMark(missionById(id)!))).toEqual([2, 2, 3, 3, 4, 4]);
    s.owned.hauler = { ...noMarks(), engine: 6, armor: 1 };
    const claim = missionById('c6-claim')!; expect(missionMarks(s, claim)).toEqual({ ...all(3), engine: 6 });
    // it flies and looks the part, and nothing is fitted to your own ship by it
    const me = { ...campaignRacer(s, missionShip(s, claim)), marks: missionMarks(s, claim) };
    expect(shipStats(me, s).maxSpeed).toBe(shipStats(campaignRacer(s, 'hauler'), s).maxSpeed); expect(shipStats(me, s).maxHull).toBeGreaterThan(shipStats(campaignRacer(s, 'hauler'), s).maxHull);
    expect(s.owned.hauler.armor).toBe(1);
  });
  it('pays cash instead of a part when that line is maxed', () => {
    const m = missionById('c1-gates')!, s0 = { ...defaultSave(), owned: { ...stockShips(), scrap: { ...noMarks(), thrusters: PART_MARKS } } };
    const a = applyMission(s0, m, run({ perfectGates: 10 }));
    expect(a.save.owned.scrap.thrusters).toBe(PART_MARKS);
    expect(a.save.credits).toBe(s0.credits + m.reward.credits + MAXED_PART_CREDITS);
    expect(a.partCredits).toBe(MAXED_PART_CREDITS);
  });
  it('pays a part\'s price instead when its next mark is not in stock yet', () => {
    // circuit 1: only Mk I is in stock, and this pilot already has it
    const m = missionById('c1-gates')!, s0 = { ...defaultSave(), owned: { ...stockShips(), scrap: { ...noMarks(), thrusters: 1 } } };
    const a = applyMission(s0, m, run({ perfectGates: 10 }));
    expect(a.save.owned.scrap.thrusters).toBe(1); expect(a.partNames).toEqual([]);
    expect(a.save.credits).toBe(s0.credits + m.reward.credits + partLine('thrusters').tiers[1].price);
  });
  it('a claim race reports the circuit claimed and the next one', () => {
    const a = applyMission(defaultSave(), missionById('c1-claim')!, run({ place: 3 }));
    expect(a.claimed?.id).toBe('c1'); expect(a.next?.id).toBe('c2');
  });
});

describe('opening cut-scene captions', async () => {
  const { CUTSCENE_CAPTIONS, CUTSCENE_LENGTH } = await import('../src/render/cutscene');
  it('run in order, never overlap and end with the scene', () => {
    for (let i = 0; i < CUTSCENE_CAPTIONS.length; i++) {
      const c = CUTSCENE_CAPTIONS[i];
      expect(c.t1).toBeGreaterThan(c.t0);
      if (i) expect(c.t0).toBeGreaterThanOrEqual(CUTSCENE_CAPTIONS[i - 1].t1);
    }
    expect(CUTSCENE_CAPTIONS[CUTSCENE_CAPTIONS.length - 1].t1).toBeLessThanOrEqual(CUTSCENE_LENGTH);
  });
  it('stay up long enough to read, however each people tells them (13 characters a second, plus a second)', async () => {
    const { FACTIONS, captionsFor } = await import('../src/data/factions');
    for (const f of [null, ...FACTIONS.map(x => x.id)]) for (const c of captionsFor(f)) {
      expect(c.t1 - c.t0, `${f ?? 'default'}: ${c.text}`).toBeGreaterThanOrEqual(Math.min(c.big ? 3.5 : 99, 1 + c.text.length / 13));
    }
  });
});

describe('circuit cut-scenes and the ending', async () => {
  const { FACTIONS, sceneCaptionsFor, endingCaptionsFor } = await import('../src/data/factions');
  const { CIRCUIT_SCENES, ENDING_SCENE, HEAR_AT, HEAR_LEN, HEAR_BEATS, storyClock } = await import('../src/data/circuitScenes');
  const scenes = [...Object.values(CIRCUIT_SCENES).map(s => ({ s, told: (f: string | null) => sceneCaptionsFor(s.circuit, f as never) })),
    { s: ENDING_SCENE, told: (f: string | null) => endingCaptionsFor(f as never) }];
  const reads = (text: string, big?: boolean) => Math.min(big ? 3.5 : 99, 1 + text.length / 13);

  it('keep every line up long enough to read, however each people tells it (13 characters a second, plus a second)', () => {
    for (const { s, told } of scenes) for (const f of [null, ...FACTIONS.map(x => x.id)]) for (const c of told(f)) {
      expect(c.t1 - c.t0, `${s.title}, ${f ?? 'default'}: ${c.text}`).toBeGreaterThanOrEqual(reads(c.text, c.big));
    }
  });
  it('run their shots on a story clock that only goes forward and ends with the scene', () => {
    for (const { s } of scenes) {
      const b = s.beats;
      expect(b.at(-1)![0], s.title).toBe(s.length);
      for (let i = 0; i < b.length; i++) {
        const [t, st] = b[i], [t0, st0] = i ? b[i - 1] : [0, 0];
        expect(t, `${s.title} beat ${i}`).toBeGreaterThan(t0); expect(st, `${s.title} beat ${i}`).toBeGreaterThanOrEqual(st0);
        // slowed, never sped up: a story second takes at least a second to show
        expect(st - st0, `${s.title} beat ${i}`).toBeLessThanOrEqual(t - t0 + 1e-9);
      }
      // each line arrives with its shot: on a beat, or a moment after one (Who Hears It's lines: on its own clock, below)
      for (const c of s.captions.slice(1)) if (s !== ENDING_SCENE || c.t0 <= HEAR_AT || c.t0 >= HEAR_AT + HEAR_LEN) expect(b.some(([t]) => c.t0 >= t - 1e-9 && c.t0 - t <= 0.31), `${s.title}: ${c.text}`).toBe(true);
    }
  });
  it('hold the ending still while your people hear the log, and keep Who Hears It\'s second line on its cut', () => {
    const clock = storyClock(ENDING_SCENE.beats);
    expect(clock(HEAR_AT)).toBeCloseTo(clock(HEAR_AT + HEAR_LEN), 9);
    expect(clock(HEAR_AT - 1)).toBeLessThan(clock(HEAR_AT));
    expect(clock(HEAR_AT + HEAR_LEN + 1)).toBeGreaterThan(clock(HEAR_AT + HEAR_LEN));
    expect(HEAR_BEATS.at(-1)![0]).toBe(HEAR_LEN);
    expect(storyClock(HEAR_BEATS)(ENDING_SCENE.captions[8].t0 - HEAR_AT)).toBeCloseTo(6.2, 6);
  });
  it('story clock: linear between beats, still between equal story times, full speed past the last', () => {
    const c = storyClock([[2, 1], [4, 1], [6, 3]]);
    expect(c(0)).toBe(0); expect(c(1)).toBeCloseTo(0.5); expect(c(3)).toBe(1); expect(c(5)).toBeCloseTo(2); expect(c(8)).toBeCloseTo(5);
  });
});
