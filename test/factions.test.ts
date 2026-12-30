import { describe, expect, it } from 'vitest';
import { FACTIONS, FACTION_LOGS, captionsFor, factionById, sceneCaptionsFor } from '../src/data/factions';
import { CIRCUIT_SCENES } from '../src/data/circuitScenes';
import { CUTSCENE_CAPTIONS } from '../src/data/cutsceneScript';
import { CIRCUITS, LOGS, logById, missionById } from '../src/data/campaign';
import { SHIPS, shipDef } from '../src/data/ships';
import { NEWCOMERS, QUICK_RACERS, RACERS } from '../src/data/racers';
import { TRACKS, trackById } from '../src/data/tracks';
import { suitedTo, suitsAbility } from '../src/data/trackTypes';
import { defaultSave, type SaveData } from '../src/core/save';
import {
  applyMission, buyShip, campaignRacer, checkMission, logTotals, missionBlock, missionShip, selectShip, setFaction, shipState, type RunSummary,
} from '../src/game/campaign';
import { Track } from '../src/game/track';
import { cooldownOf, Race } from '../src/game/race';
import { shipStats } from '../src/game/stats';

const run = (o: Partial<RunSummary> = {}): RunSummary => ({
  place: 2, finished: true, hullFrac: 0.8, hits: 2, salvage: 5, nearMisses: 3, bestCombo: 2, perfectGates: 4, pads: 3, abilityUses: 1,
  abilityHits: 0, smashed: 0, crossfireHits: 0, gunDeckHits: 0, crusherHits: 0, stormHits: 0, doorsHits: 0, tractorHits: 0, ship: 'scrap',
  order: ['nyla', 'you', 'vex', 'grokk', 'k7'], racerId: 'you', ...o,
});
const enter = (s: SaveData, ...ids: string[]): SaveData => ({ ...s, campaign: { ...s.campaign, entered: [...s.campaign.entered, ...ids] } });

describe('factions', () => {
  it('six peoples, each with its mentor\'s ship as home ship and its mentor\'s perk', () => {
    expect(FACTIONS.map(f => f.id)).toEqual(['belt', 'coalition', 'thrask', 'choir', 'deep', 'pro']);
    for (const f of FACTIONS) {
      const mentor = QUICK_RACERS.find(r => r.id === f.mentor)!;
      expect(mentor.ship).toBe(f.homeShip);
      expect(mentor.perk).toBe(f.perk);
      expect(factionById(f.id)).toBe(f);
    }
  });
  it('each people has a mentor line and its own wreck log for every built circuit', () => {
    const built = CIRCUITS.filter(c => c.track).map(c => c.id);
    for (const f of FACTIONS) {
      expect(Object.keys(f.circuits).sort()).toEqual([...built].sort());
      for (const [cid, c] of Object.entries(f.circuits)) { expect(c.line.length).toBeGreaterThan(20); expect(c.log.circuit).toBe(cid); }
    }
    const ids = [...LOGS, ...FACTION_LOGS].map(l => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of FACTION_LOGS) expect(logById(l.id)).toBe(l);
  });
  it('tells the opening its own way, keeping the timing', () => {
    expect(captionsFor(null)).toEqual(CUTSCENE_CAPTIONS);
    for (const f of FACTIONS) {
      const caps = captionsFor(f.id);
      expect(caps).toHaveLength(CUTSCENE_CAPTIONS.length);
      caps.forEach((c, i) => { expect(c.t0).toBe(CUTSCENE_CAPTIONS[i].t0); expect(c.t1).toBe(CUTSCENE_CAPTIONS[i].t1); });
      for (const i of Object.keys(f.captions).map(Number)) { expect(i).toBeLessThan(CUTSCENE_CAPTIONS.length); expect(caps[i].text).toBe(f.captions[i]); }
      expect(caps.some((c, i) => c.text !== CUTSCENE_CAPTIONS[i].text)).toBe(true);
    }
  });

  it('circuit cut-scenes: every circuit opens with one, captions in order inside the scene, each people\'s own lines', () => {
    for (const c of CIRCUITS) expect(CIRCUIT_SCENES[c.id]?.circuit, c.id).toBe(c.id);
    for (const sc of Object.values(CIRCUIT_SCENES)) {
      expect(CIRCUITS.find(c => c.id === sc.circuit)?.track).toBeTruthy();
      sc.captions.forEach((c, i) => {
        expect(c.t1).toBeGreaterThan(c.t0); expect(c.t1).toBeLessThanOrEqual(sc.length);
        if (i) expect(c.t0).toBeGreaterThanOrEqual(sc.captions[i - 1].t1);
      });
      expect(sceneCaptionsFor(sc.circuit, null)).toEqual(sc.captions);
      for (const f of FACTIONS) {
        const caps = sceneCaptionsFor(sc.circuit, f.id), lines = f.scenes[sc.circuit] ?? {};
        caps.forEach((c, i) => { expect(c.t0).toBe(sc.captions[i].t0); expect(c.text).toBe(lines[i] ?? sc.captions[i].text); });
        expect(Object.keys(lines).length).toBeGreaterThan(0);
        for (const i of Object.keys(lines).map(Number)) expect(i).toBeLessThan(sc.captions.length);
      }
    }
    expect(sceneCaptionsFor('c11', 'belt')).toEqual([]);
  });
});

describe('campaign ships', () => {
  it('everyone starts in the Scrapper; the Pink Phantom costs the most', () => {
    const s = defaultSave();
    expect(s.campaign.ships).toEqual(['scrap']); expect(s.campaign.ship).toBe('scrap'); expect(s.campaign.faction).toBe(null);
    expect(shipDef('scrap').price).toBe(0);
    const phantom = shipDef('phantom');
    expect(RACERS.find(r => r.ship === 'phantom')!.color).toBe('#ff4fb0');
    for (const d of SHIPS) if (d.kind !== 'phantom') expect(phantom.price).toBeGreaterThan(d.price);
  });
  it('every bought ship has a loaner trial that asks you to master its ability', () => {
    for (const d of SHIPS.filter(x => x.price > 0)) {
      const m = missionById(d.trial)!;
      expect(m.ship).toBe(d.kind); expect(m.loaner).toBe(true);
      // mastering it: the ability doing its job (the Echo Drone's EMP jamming the Choir's guns counts too)
      expect(m.goals.some(g => g.kind === 'mastery' || g.kind === 'gunsJammed')).toBe(true);
    }
  });
  it('every built track suits one ability, a different one each, so every ship has its track', () => {
    // (the final suits them all: the Veil Heart charges every ability three times a lap)
    for (const t of TRACKS) { expect(t.affinity || t.everyAbility).toBeTruthy(); expect(t.affinityWhy).toBeTruthy(); }
    expect(TRACKS.filter(t => !t.affinity).map(t => t.id)).toEqual(['track10']);
    // the first four tracks each suit a different ship; Corvane Station is the Phantom's home port too
    expect(new Set(TRACKS.slice(0, 4).map(t => t.affinity)).size).toBe(4);
    for (const r of RACERS) expect(TRACKS.some(t => t.affinity === r.ability)).toBe(true);
    // the Ashfall Belt is the Thrask's ground: it suits the Iron Hauler, and winning there is the Hauler's trial
    expect(trackById('track04').affinity).toBe('ramCharge');
    expect(missionById(shipDef('hauler').trial)!.circuit).toBe('c4');
    // Corvane Station is the Phantom's home port: it suits the Phantom, and winning there is her trial
    expect(trackById('track05').affinity).toBe('phaseDash');
    expect(missionById(shipDef('phantom').trial)!.circuit).toBe('c5');
    expect(missionById(shipDef('phantom').trial)!.goals).toContainEqual({ kind: 'place', max: 1 });
  });
  it('locked, then trial, then for sale, then owned', () => {
    let s = defaultSave();
    expect(shipState(s, 'scrap')).toBe('owned');
    expect(shipState(s, 'hauler')).toBe('locked');
    s = enter(s, 'c2', 'c3');
    expect(shipState(s, 'hauler')).toBe('locked');
    s = enter(s, 'c4');
    expect(shipState(s, 'hauler')).toBe('trial');
    expect(buyShip({ ...s, credits: 1e6 }, 'hauler')).toEqual({ ok: false, reason: 'trial' });
    const trial = missionById('c4-hauler')!, won = ['you', 'nyla', 'vex', 'grokk', 'k7'];
    // the trial is flown in the loaner, so it counts only in the Hauler; and it has to be won
    expect(checkMission(trial, run({ abilityHits: 6, place: 1, order: won, ship: 'scrap' })).met).toBe(false);
    expect(checkMission(trial, run({ abilityHits: 6, place: 2, ship: 'hauler' })).met).toBe(false);
    expect(checkMission(trial, run({ abilityHits: 4, place: 1, order: won, ship: 'hauler' })).met).toBe(false);
    const passed = applyMission(s, trial, run({ abilityHits: 5, place: 1, order: won, ship: 'hauler' }));
    expect(passed.met).toBe(true); expect(passed.unlockedShip).toBe('hauler');
    s = passed.save;
    expect(shipState(s, 'hauler')).toBe('forSale');
    expect(buyShip({ ...s, credits: 5999 }, 'hauler')).toEqual({ ok: false, reason: 'credits' });
    const b = buyShip({ ...s, credits: 7000 }, 'hauler');
    expect(b.ok).toBe(true); if (!b.ok) return;
    expect(b.save.credits).toBe(1000);
    expect(b.save.campaign.ships).toEqual(['scrap', 'hauler']); expect(b.save.campaign.ship).toBe('hauler');
    expect(shipState(b.save, 'hauler')).toBe('owned');
    expect(buyShip(b.save, 'hauler')).toEqual({ ok: false, reason: 'owned' });
    expect(selectShip(b.save, 'scrap').campaign.ship).toBe('scrap');
    expect(selectShip(b.save, 'drone').campaign.ship).toBe('hauler');
  });
  it('specialist missions need your own ship; loaners and open missions fly what you picked', () => {
    const s = defaultSave(), jam = missionById('c1-jam')!;
    expect(missionBlock(s, jam)).toBe('needShip');
    expect(missionBlock({ ...s, campaign: { ...s.campaign, ships: ['scrap', 'drone'] } }, jam)).toBe(null);
    expect(missionBlock(s, missionById('c4-hauler')!)).toBe('closed');
    expect(missionBlock(enter(s, 'c4'), missionById('c4-hauler')!)).toBe(null);
    expect(missionShip(s, missionById('c4-hauler')!)).toBe('hauler');
    expect(missionBlock(enter(s, 'c4'), missionById('c4-demo')!)).toBe('needShip');
    const picked = { ...s, campaign: { ...s.campaign, ships: ['scrap', 'drone'] as SaveData['campaign']['ships'], ship: 'drone' as const } };
    expect(missionShip(picked, missionById('c1-pods')!)).toBe('drone');
  });
  it('you fly with your people\'s perk; your home ship adds +1 to every stat', () => {
    const vex = RACERS.find(r => r.id === 'vex')!;
    const belt = campaignRacer(setFaction(defaultSave(), 'belt'), 'scrap');
    expect(belt.id).toBe('you');
    expect(belt.stats).toEqual({ speed: vex.stats.speed + 1, armor: vex.stats.armor + 1, handling: vex.stats.handling + 1, boost: vex.stats.boost + 1 });
    expect(belt.perk).toBe('salvageMagnet'); expect(belt.ability).toBe('towHook');
    const coal = campaignRacer(setFaction(defaultSave(), 'coalition'), 'scrap');
    expect(coal.stats).toEqual(vex.stats);
    expect(coal.perk).toBe('slipstream'); expect(coal.perkName).toBe('Slipstream'); expect(coal.color).toBe('#7fc8ff');
    expect(coal.ability).toBe('towHook');
  });
});

describe('your side of the story', () => {
  it('claiming a circuit recovers your people\'s log too; a new people\'s log comes from winning it again', () => {
    let s = setFaction(defaultSave(), 'thrask');
    const claim = missionById('c1-claim')!;
    const a = applyMission(s, claim, run({ place: 1 }));
    expect(a.first).toBe(true); expect(a.factionLog?.id).toBe('thrask-mourning');
    expect(a.save.campaign.logs).toEqual(['ruling-1-001', 'thrask-mourning']);
    s = setFaction(a.save, 'choir');
    // shared logs + the Thrask log already held + the Choir's own, one per built circuit
    expect(logTotals(s)).toEqual([2, LOGS.length + 1 + Object.keys(factionById('choir')!.circuits).length]);
    const again = applyMission(s, claim, run({ place: 2 }));
    expect(again.first).toBe(false); expect(again.factionLog?.id).toBe('choir-roll');
    expect(again.save.credits).toBe(s.credits);
    expect(again.save.campaign.logs).toContain('choir-roll');
    expect(applyMission(again.save, claim, run({ place: 1 })).factionLog).toBeUndefined();
  });
});

describe('track affinity', () => {
  it('the suited ability has a 25% shorter cooldown', () => {
    const track = new Track(TRACKS[0]);
    const race = new Race(track, 3);
    const k7 = RACERS.find(r => r.id === 'k7')!, vex = RACERS.find(r => r.id === 'vex')!;
    expect(track.def.affinity).toBe(k7.ability);
    const a = race.addShip(k7, shipStats(k7), true), b = race.addShip(vex, shipStats(vex), false);
    expect(a.cooldownFull).toBe(13.5); expect(b.cooldownFull).toBe(15); // (18 s and 15 s)
  });
  it('a track can suit a second ability: every ship in the Hangar has a track of its own', () => {
    expect(suitedTo(trackById('track04')).map(s => s.ability)).toEqual(['ramCharge', 'bombDrop']);
    expect(suitedTo(trackById('track09')).map(s => s.ability)).toEqual(['phaseDash', 'juiceUp']);
    for (const r of QUICK_RACERS) expect(TRACKS.some(t => suitedTo(t).some(s => s.ability === r.ability && s.why.length > 20)), r.id).toBe(true);
    for (const [r, id] of [[NEWCOMERS[0], 'track04'], [NEWCOMERS[1], 'track09']] as const) {
      const race = new Race(new Track(trackById(id)), 3); expect(race.addShip(r, shipStats(r), true).cooldownFull).toBe(cooldownOf(r.ability) * 0.75);
      const other = new Race(new Track(trackById('track01')), 3); expect(other.addShip(r, shipStats(r), true).cooldownFull).toBe(cooldownOf(r.ability));
    }
    for (const r of QUICK_RACERS) expect(suitsAbility(trackById('track10'), r.ability)).toBe(true); // the Veil Heart favours nobody
  });
});
