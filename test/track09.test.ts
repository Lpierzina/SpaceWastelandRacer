import { describe, expect, it } from 'vitest';
import { DIVE, LAUNCH, PLASMA, Track, type TestEngine } from '../src/game/track';
import { TRACK09 } from '../src/data/track09';
import { TRACKS } from '../src/data/tracks';
import { Race, idleControls, type RaceEvent, type Ship } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS, type RacerDef } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { CIRCUITS, LOGS, MISSIONS, circuitById, missionsIn } from '../src/data/campaign';
import { checkMission, gridFor, type RunSummary } from '../src/game/campaign';
import { applyAccomplishments } from '../src/game/accomplishments';
import { defaultSave } from '../src/core/save';
import { FACTIONS } from '../src/data/factions';
import { CIRCUIT_SCENES } from '../src/data/circuitScenes';
import { prizeFor } from '../src/game/economy';

const track = new Track(TRACK09);
const scrap = RACERS.find(r => r.ship === 'scrap')!;

/** a one-ship race with the ship parked at s, (x, y), at speed v and race time `time` */
function parked(s: number, x: number, y: number, v: number, time: number, racer: RacerDef = scrap) {
  const race = new Race(track, 1); race.countdown = 0;
  const sh = race.addShip(racer, shipStats(racer), true);
  race.step(1 / 120, [idleControls()]);
  race.time = time;
  sh.progress = s; sh.x = x; sh.y = y; sh.v = v; sh.grace = 0; sh.resetHeading();
  sh.nextGate = Math.max(0, track.gates.findIndex(g => g.s > s));
  return { race, sh };
}
/** fly straight on at a held speed; `each` can move the ship between steps */
function fly(race: Race, sh: Ship, secs: number, v: number, each?: () => void) {
  const evs: RaceEvent[] = [];
  for (let i = 0; i < secs * 120; i++) { sh.v = v; each?.(); race.step(1 / 120, [idleControls()]); evs.push(...race.drainEvents()); }
  return evs;
}
/** the first time after `from` at which the launch is `secs` into its cycle */
function launchTime(secs: number, from = 20) {
  const l = track.launches[0];
  let t = from; while (Track.launchState(l, t).u > 0.02) t += 0.005;
  return t + secs;
}
/** a time at which engine e has been lit long enough to reach its full length, and stays lit `hold` seconds more */
function litTime(e: TestEngine, hold: number) {
  for (let t = 10; t < 200; t += 0.01) {
    const st = Track.pulseState(e.pulse, t);
    if (st.on && st.u > PLASMA.ignite + 0.05 && Track.pulseState(e.pulse, t + hold).on && Track.pulseState(e.pulse, t + hold).u > st.u) return t;
  }
  throw new Error('engine never lit long enough');
}

describe('Track 09: Halcyon Yards', () => {
  it('has the five signature sections after the Assembly Canyon, and the factory never stops', () => {
    expect(track.sections.map(s => s.kind)).toEqual(['fork', 'gantry', 'weld', 'engines', 'tunnel', 'launch']);
    expect(track.sections.map(s => s.name)).toEqual(['The Assembly Canyon', 'The Gantry Gauntlet', 'The Welding Storm', 'Engine Test Row', 'Construction Tunnel', 'The Launch Corridor']);
    expect(track.forks[0].routes.map(r => r.name)).toEqual(['Frame Gap', 'Scaffold Run', 'Canyon Floor']);
    expect(track.gantries.length).toBeGreaterThan(5);
    expect(track.welds.length).toBeGreaterThan(5);
    expect(track.engines.length).toBeGreaterThan(3);
    expect(track.launches.length).toBe(1);
    // the final checkpoint sits under the warship: the launch corridor runs up to the finish line
    const l = track.launches[0];
    expect(track.length - l.s1).toBeLessThan(400);
    // every hazard runs inside its own section
    const inSec = (kind: string, s: number) => { const sec = track.sections.find(x => x.kind === kind)!; return s >= sec.s0 && s <= sec.s1; };
    for (const g of track.gantries) expect(inSec('gantry', g.s)).toBe(true);
    for (const w of track.welds) expect(inSec('weld', w.s)).toBe(true);
    for (const e of track.engines) expect(inSec('engines', e.s)).toBe(true);
  });

  it('is the longest lap before the final and pays the most before it, with a bonus for finishing', () => {
    const before = TRACKS.filter(t => t.id !== 'track09' && t.id !== 'track10');
    for (const t of before) expect(track.length).toBeGreaterThan(new Track(t).length);
    expect(TRACK09.purse).toBeGreaterThan(Math.max(...before.map(t => t.purse ?? 1)));
    expect(prizeFor(1, TRACK09.purse)).toBe(15000);
    expect(TRACK09.finishBonus).toBe(3000);
    // and it has real corners to call
    expect(track.bends.filter(b => b.level === 3).length).toBeGreaterThanOrEqual(3);
  });

  it('a crane load swings across the tube; dive just underneath it for speed, boost and pay', () => {
    const g = track.gantries[0], t0 = 30, v = 260, lead = 0.4;
    expect(g.span).toBeGreaterThan(30);
    const { race, sh } = parked(g.s - v * lead, 0, 0, v, t0);
    const y = g.y - g.h - DIVE.depth / 2;
    const evs = fly(race, sh, lead * 2, v, () => { sh.x = Track.gantryX(g, race.time); sh.y = y; });
    expect(evs.filter(e => e.type === 'dive').length).toBe(1);
    expect(sh.dives).toBe(1);
    expect(sh.worksCredits).toBe(DIVE.credits);
    expect(evs.some(e => e.type === 'hit')).toBe(false);
    // well clear underneath is no dive
    const b = parked(g.s - v * lead, 0, 0, v, t0);
    const evs2 = fly(b.race, b.sh, lead * 2, v, () => { b.sh.x = Track.gantryX(g, b.race.time); b.sh.y = g.y - g.h - DIVE.depth - 20; });
    expect(evs2.some(e => e.type === 'dive')).toBe(false);
  });

  it('a lit test engine burns in its core and carries you along its blue edge', () => {
    const e = track.engines[0];
    const t = litTime(e, 1.2);
    // the white core: heat, a shove out of the lane, the combo gone
    const a = parked(e.s + 40, e.x, e.y, 200, t);
    const hull0 = a.sh.hull;
    const burn = fly(a.race, a.sh, 0.3, 200, () => { a.sh.x = e.x; a.sh.y = e.y; });
    expect(burn.filter(x => x.type === 'plasmaBurn').length).toBe(1);
    expect(a.sh.hull).toBeLessThan(hull0);
    expect(a.sh.sectionHits.engines).toBe(1);
    // the blue edge: faster along the track, and long enough on it is an exhaust ride
    const r = PLASMA.core + PLASMA.edge / 2;
    const b = parked(e.s + 20, e.x + r, e.y, 200, t);
    const ride = fly(b.race, b.sh, 0.8, 200, () => { b.sh.x = e.x + r; b.sh.y = e.y; });
    expect(ride.filter(x => x.type === 'plasmaRide').length).toBe(1);
    expect(b.sh.plasmaRides).toBe(1);
    expect(b.sh.progress - (e.s + 20)).toBeGreaterThan(200 * 0.8 * 1.1);
  });

  it('beat the launch: cross the final checkpoint while the warship is still high', () => {
    const l = track.launches[0], v = 300;
    // the deadline is part way through the clamps closing
    expect(Track.launchDeadline).toBeGreaterThan(LAUNCH.open);
    expect(Track.launchDeadline).toBeLessThan(LAUNCH.open + LAUNCH.close);
    // in the open: a beat
    const t = launchTime(1);
    const a = parked(l.s1 - v * 1, 0, -20, v, t);
    const evs = fly(a.race, a.sh, 1.5, v);
    expect(evs.filter(e => e.type === 'launchBeat').length).toBe(1);
    expect(a.sh.launchBeats).toBe(1);
    expect(a.sh.worksCredits).toBe(LAUNCH.credits);
    // after the corridor shuts: no beat, and the belly holds you down
    const b = parked(l.s1 - v * 1, 0, -20, v, launchTime(LAUNCH.open + LAUNCH.close + 0.2));
    const evs2 = fly(b.race, b.sh, 1.5, v);
    expect(evs2.some(e => e.type === 'launchBeat')).toBe(false);
    expect(b.sh.launchBeats).toBe(0);
  });

  it('the clamps crush a ship caught high while the corridor closes; a Phase Dash slips through', () => {
    const l = track.launches[0], s = l.s0 + 400;
    const t = launchTime(LAUNCH.open + LAUNCH.close * 0.5);
    const a = parked(s, 0, 40, 120, t);
    const hull0 = a.sh.hull;
    const evs = fly(a.race, a.sh, 0.6, 120, () => { a.sh.y = 70; });
    expect(evs.filter(e => e.type === 'launchCrush').length).toBe(1);
    expect(a.sh.hull).toBeLessThan(hull0);
    expect(a.sh.sectionHits.launch).toBe(1);
    expect(a.sh.y).toBeLessThan(70);
  });

  it('a full grid races it: dives, exhaust rides and beaten launches all happen', () => {
    const race = new Race(track, 2);
    const grid = gridFor('track09', 'you');
    const pilots = grid.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 91 + i));
    race.countdown = 0.01;
    const ev: Record<string, number> = {};
    for (let i = 0; i < 120 * 420 && race.phase !== 'done'; i++) {
      race.step(1 / 120, pilots.map(p => p.update(race, 1 / 120)));
      for (const e of race.drainEvents()) ev[e.type] = (ev[e.type] ?? 0) + 1;
    }
    expect(race.phase).toBe('done');
    expect(race.ships.filter(sh => sh.finished).length).toBeGreaterThan(race.ships.length / 2);
    expect(ev.dive ?? 0).toBeGreaterThan(0);
    expect(ev.plasmaRide ?? 0).toBeGreaterThan(0);
    expect(ev.launchBeat ?? 0).toBeGreaterThan(0);
  });
});

const run = (o: Partial<RunSummary> = {}): RunSummary => ({
  place: 2, finished: true, hullFrac: 0.8, hits: 2, salvage: 5, nearMisses: 3, bestCombo: 2, perfectGates: 4, pads: 3, abilityUses: 1,
  abilityHits: 0, smashed: 0, crossfireHits: 0, gunDeckHits: 0, crusherHits: 0, stormHits: 0, doorsHits: 0, tractorHits: 0, ship: 'scrap',
  order: ['gilt', 'you', 'tally', 'aurelian'], racerId: 'you', ...o,
});

describe('Circuit 09: Halcyon Yards', () => {
  const c9 = circuitById('c9')!;

  it('is built on Track 09, the second-to-last circuit, with Halcyon\'s own works team on the grid', () => {
    expect(c9.track).toBe('track09');
    expect(CIRCUITS.findIndex(c => c.id === 'c9')).toBe(CIRCUITS.length - 2);
    expect(c9.fee).toBeGreaterThan(circuitById('c8')!.fee);
    const grid = gridFor('track09', 'you');
    expect(grid.length).toBe(c9.field!.length);
    for (const id of ['gilt', 'tonnage', 'tally', 'chit', 'aurelian', 'nyla']) expect(grid.map(r => r.id)).toContain(id);
    expect(new Set(grid.map(r => r.color)).size).toBe(grid.length);
  });

  it('missions count dives, exhaust rides, beaten launches and clean sections, and pay the most yet', () => {
    const ms = missionsIn('c9');
    expect(ms.filter(m => m.claim).length).toBe(1);
    for (const m of ms) expect(LOGS.some(l => l.id === m.log)).toBe(true);
    const hook = ms.find(m => m.id === 'c9-hook')!;
    expect(checkMission(hook, run({ dives: 8 })).met).toBe(true);
    expect(checkMission(hook, run({ dives: 7 })).met).toBe(false);
    const edge = ms.find(m => m.id === 'c9-exhaust')!;
    expect(checkMission(edge, run({ plasmaRides: 3 })).met).toBe(true);
    expect(checkMission(edge, run({ plasmaRides: 2 })).met).toBe(false);
    const weld = ms.find(m => m.id === 'c9-weld')!;
    expect(checkMission(weld, run({ weldHits: 0, place: 5 })).met).toBe(true);
    expect(checkMission(weld, run({ weldHits: 1, place: 5 })).met).toBe(false);
    const launch = ms.find(m => m.id === 'c9-launch')!;
    expect(checkMission(launch, run({ launchBeats: 3 })).met).toBe(true);
    expect(checkMission(launch, run({ launchBeats: 2 })).met).toBe(false);
    const works = ms.find(m => m.id === 'c9-works')!;
    expect(checkMission(works, run({ order: ['you', 'tally', 'aurelian'] })).met).toBe(true);
    expect(checkMission(works, run({ order: ['tally', 'you', 'aurelian'] })).met).toBe(false);
    // the biggest purse in the Championship so far
    const pay = (c: string) => MISSIONS.filter(m => m.circuit === c).map(m => m.reward.credits ?? 0);
    const best = (c: string) => Math.max(...pay(c)), total = (c: string) => pay(c).reduce((a, b) => a + b, 0);
    for (const c of CIRCUITS.slice(0, 8)) {
      expect(best('c9')).toBeGreaterThan(best(c.id));
      expect(total('c9')).toBeGreaterThan(total(c.id));
    }
  });

  it('accomplishments: the sales ledger, under the hook, exhaust rider, launch window, a win', () => {
    let save = { ...defaultSave(), credits: 0 };
    const base = { trackId: 'track09', place: 4, hullFrac: 0.5, salvage: 0, blackBoxes: ['ledger1', 'ledger2'], shortcuts: 0, dives: 6, plasmaRides: 1, launchBeats: 2, finished: true };
    let r = applyAccomplishments(save, base); save = r.save;
    expect(r.completed.map(m => m.id)).toEqual(['underTheHook']);
    r = applyAccomplishments(save, { ...base, blackBoxes: ['ledger3'], plasmaRides: 3, launchBeats: 3, place: 1 }); save = r.save;
    expect(r.completed.map(m => m.id).sort()).toEqual(['exhaustRider', 'launchWindow', 'salesLedger', 'yardsWin']);
  });

  it('the cut-scene: the factory, then the warship launching over the final checkpoint; every people has its line', () => {
    const sc = CIRCUIT_SCENES.c9;
    expect(sc.captions[0].big && sc.captions[sc.captions.length - 1].big).toBe(true);
    for (const c of sc.captions) expect(c.t1).toBeLessThanOrEqual(sc.length);
    const text = sc.captions.map(c => c.text).join(' ');
    expect(text).toMatch(/They built the weapons that destroyed the galaxy/);
    expect(text).toMatch(/still making them/);
    expect(text).toMatch(/final checkpoint/i);
    for (const f of FACTIONS) {
      expect(f.circuits.c9?.line, f.id).toBeTruthy();
      expect(f.circuits.c9?.log.circuit).toBe('c9');
      for (const i of Object.keys(f.scenes.c9 ?? {})) expect(Number(i)).toBeLessThan(sc.captions.length);
      expect(Object.keys(f.scenes.c9 ?? {}).map(Number).sort((a, b) => a - b), 'every line told by the mentor').toEqual(sc.captions.flatMap((c, i) => (c.big ? [] : [i])));
    }
    expect(CIRCUITS.find(c => c.n === 10)?.track).toBe('track10');
  });
});
