import { describe, expect, it } from 'vitest';
import { CHOIR, LOCK, Track } from '../src/game/track';
import { TRACK08 } from '../src/data/track08';
import { Race, idleControls, type RaceEvent, type Ship } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS, type RacerDef } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { CIRCUITS, LOGS, MISSIONS, circuitById, missionsIn } from '../src/data/campaign';
import { applyMission, checkMission, circuitState, gridFor, shipState, type RunSummary } from '../src/game/campaign';
import { applyAccomplishments } from '../src/game/accomplishments';
import { DRONE_V6_TRIAL, defaultSave, migrate, type SaveData } from '../src/core/save';
import { shipDef } from '../src/data/ships';
import { FACTIONS } from '../src/data/factions';
import { CIRCUIT_SCENES } from '../src/data/circuitScenes';

const track = new Track(TRACK08);
const scrap = RACERS.find(r => r.ship === 'scrap')!, drone = RACERS.find(r => r.ship === 'drone')!;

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

describe('Track 08: the Silent Choir', () => {
  it('has the five signature sections, the thirty-nine, their guns and the carrier channel', () => {
    expect(track.sections.map(s => s.kind)).toEqual(['formation', 'gallery', 'cathedral', 'choir', 'volley']);
    expect(track.interceptors.length).toBe(39);
    const serials = track.interceptors.map(i => i.serial);
    expect(new Set(serials).size).toBe(39);
    expect(serials).not.toContain(7); // CH-07 is K-7: not here
    const gallery = track.guns.filter(g => !g.volley), volley = track.guns.filter(g => g.volley);
    expect(gallery.length).toBe(7); expect(volley.length).toBe(8);
    // Node 0 conducts the last straight: every gun on it shares one rhythm
    for (const g of volley) expect(g.pulse).toBe(volley[0].pulse);
    for (const g of track.guns) expect(track.interceptors.filter(i => i.gun === g.id).length).toBe(1);
    expect(track.choirs.length).toBe(1);
    const cath = track.sections.find(s => s.kind === 'cathedral')!;
    expect(track.barrels.filter(b => b.s >= cath.s0 && b.s <= cath.s1).length).toBeGreaterThanOrEqual(4);
    expect(track.beams.filter(b => b.s >= cath.s0 && b.s <= cath.s1).length).toBeGreaterThanOrEqual(4);
    expect(track.pickups.filter(p => p.kind === 'blackBox').map(p => p.tag)).toEqual(['sister1', 'sister2', 'sister3']);
  });

  /** a gallery gun, and a time just as its warning starts (its next shot after time 20) */
  const gun = track.guns[2];
  const warnAt = (() => { const p = gun.pulse; const k = Math.ceil((20 + p.phase) / p.period); return k * p.period - p.phase - p.warn; })();
  const arriveAt = (v: number) => gun.s - v * (gun.pulse.warn + gun.pulse.on / 2);

  it('a gun locks on to you and fires down the line: stay on it and you are hit', () => {
    const { race, sh } = parked(arriveAt(300), 0, 0, 300, warnAt);
    const evs = fly(race, sh, gun.pulse.warn + gun.pulse.on + 0.4, 300);
    expect(evs.some(e => e.type === 'lockOn' && e.ship === sh)).toBe(true);
    expect(evs.some(e => e.type === 'lockHit' && e.ship === sh)).toBe(true);
    expect(sh.lockHits).toBe(1);
    expect(sh.galleryHits).toBe(1);
  });

  it('once it has locked, move off the line and the shot misses: a dodge', () => {
    const { race, sh } = parked(arriveAt(300), 0, 0, 300, warnAt);
    let moved = false;
    const evs = fly(race, sh, gun.pulse.warn + gun.pulse.on + 0.4, 300, () => {
      const L = race.gunLocks[gun.id];
      if (L.locked && !moved) { moved = true; sh.x += -Math.sin(L.aim) * 30; sh.y += Math.cos(L.aim) * 30; }
    });
    expect(moved).toBe(true);
    expect(evs.some(e => e.type === 'lockHit')).toBe(false);
    expect(evs.some(e => e.type === 'lockDodge' && e.ship === sh)).toBe(true);
    expect(sh.locksDodged).toBe(1);
  });

  it('an Echo Drone\'s EMP jams the guns around it: no lock, no shot', () => {
    // inside the EMP's reach of the gun, a third of a second into its warning
    const { race, sh } = parked(arriveAt(300) + 100, 0, 0, 300, warnAt + 100 / 300, drone);
    expect(Math.abs(track.delta(sh.progress, gun.s))).toBeLessThan(LOCK.jamRange);
    expect(race.useAbility(sh)).toBe(true);
    expect(race.gunLocks[gun.id].jammedUntil).toBeGreaterThan(race.time);
    const evs = fly(race, sh, gun.pulse.warn + gun.pulse.on, 300);
    expect(sh.gunsJammed).toBeGreaterThan(0);
    expect(sh.abilityHits).toBe(sh.gunsJammed);
    // the jammed gun never locks or fires (a gun further on, out of the EMP's range, is another matter)
    expect(evs.some(e => (e.type === 'lockHit' || e.type === 'lockOn') && e.gun === gun)).toBe(false);
    expect(LOCK.jamTime).toBeGreaterThan(gun.pulse.warn);
  });

  it('the carrier wave: the centre of the Choir Rings carries you faster, and riding it clean is a shortcut', () => {
    const ch = track.choirs[0], p = ch.pulse;
    const quiet = Math.ceil((20 + p.phase) / p.period) * p.period - p.phase + p.on + 0.05; // just after a pulse has passed
    const inside = parked(ch.s0 + 20, 0, 0, 300, quiet), outside = parked(ch.s0 + 20, 0, CHOIR.r + 14, 300, quiet);
    fly(inside.race, inside.sh, 1, 300); fly(outside.race, outside.sh, 1, 300);
    const a = inside.sh.progress - ch.s0 - 20, b = outside.sh.progress - ch.s0 - 20;
    expect(a / b).toBeGreaterThan(CHOIR.mult - 0.1);
    // all the way through on the carrier, between pulses (1067 units at 1.4 × 300 is about 2.5 s; the gap is 3.8 s)
    const r = parked(ch.s0 + 5, 0, 0, 300, quiet);
    const evs = fly(r.race, r.sh, 3.2, 300);
    expect(evs.some(e => e.type === 'choirRide')).toBe(true);
    expect(r.sh.choirRides).toBe(1);
    expect(r.sh.shortcuts).toBe(1);
  });

  it('a pulse running down the channel hits whoever is in it', () => {
    const ch = track.choirs[0], p = ch.pulse;
    const start = Math.ceil((20 + p.phase) / p.period) * p.period - p.phase; // the pulse starts at the far end
    const { race, sh } = parked((ch.s0 + ch.s1) / 2, 0, 0, 0, start);
    const evs = fly(race, sh, p.on, 0);
    expect(evs.some(e => e.type === 'choirHit')).toBe(true);
    // outside the channel it passes you by
    const out = parked((ch.s0 + ch.s1) / 2, 0, CHOIR.r + 12, 0, start);
    expect(fly(out.race, out.sh, p.on, 0).some(e => e.type === 'choirHit')).toBe(false);
  });

  it('a full grid of Echo Drones races it, and the guns take some of them down', () => {
    // a ride hangs on where the pulses fall as the bold ones arrive, so one race can go without: three grids, and someone
    // rides (two were enough before 1.26.0; with the quicker pace of salvage speed and near-miss bursts, rides came in 3 of
    // 6 grids tried, against 5 of 6 before)
    let rides = 0;
    for (const seed of [81, 181, 281]) {
      const race = new Race(track, 2);
      const grid = gridFor('track08', 'you');
      const pilots = grid.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), seed + i));
      race.countdown = 0.01;
      const ev: Record<string, number> = {};
      for (let i = 0; i < 120 * 320 && race.phase !== 'done'; i++) {
        race.step(1 / 120, pilots.map(p => p.update(race, 1 / 120)));
        for (const e of race.drainEvents()) ev[e.type] = (ev[e.type] ?? 0) + 1;
      }
      expect(race.phase).toBe('done');
      for (const sh of race.ships) expect(sh.finished).toBe(true);
      console.log(JSON.stringify(ev));
      expect(ev.lockHit ?? 0).toBeGreaterThan(3);
      expect(ev.lockDodge ?? 0).toBeGreaterThan(3);
      expect(ev.destroyed ?? 0).toBeGreaterThan(0);
      rides += ev.choirRide ?? 0;
    }
    expect(rides).toBeGreaterThan(0);
  });
});

const run = (o: Partial<RunSummary> = {}): RunSummary => ({
  place: 2, finished: true, hullFrac: 0.8, hits: 2, salvage: 5, nearMisses: 3, bestCombo: 2, perfectGates: 4, pads: 3, abilityUses: 1,
  abilityHits: 0, smashed: 0, crossfireHits: 0, gunDeckHits: 0, crusherHits: 0, stormHits: 0, doorsHits: 0, tractorHits: 0, ship: 'scrap',
  order: ['k7', 'you', 'nine'], racerId: 'you', ...o,
});
/** a save that has claimed circuits 1 to n */
function claimedTo(n: number): SaveData {
  const s = defaultSave();
  for (const c of CIRCUITS.slice(0, n)) {
    s.campaign.entered.push(c.id);
    const claim = MISSIONS.find(m => m.circuit === c.id && m.claim); if (claim) s.campaign.done.push(claim.id);
  }
  return s;
}

describe('Circuit 08: the Silent Choir', () => {
  const c8 = circuitById('c8')!;

  it('is built on Track 08, and the grid is all Echo Drones: K-7 and her sisters', () => {
    expect(c8.track).toBe('track08');
    const grid = gridFor('track08', 'you');
    expect(grid.length).toBe(c8.field!.length);
    expect(grid.every(r => r.ship === 'drone')).toBe(true);
    expect(grid.map(r => r.id)).toContain('k7');
    // the sisters won't jam their own wing's guns; K-7 will
    expect(grid.filter(r => r.kin).length).toBe(grid.length - 1);
    expect(grid.find(r => r.id === 'k7')!.kin).toBeFalsy();
    expect(new Set(grid.map(r => r.color)).size).toBe(grid.length);
  });

  it('entering the circuit puts the Echo Drone on sale; the old Jadeheart trial no longer does', () => {
    const s = claimedTo(7);
    s.campaign.done.push('c3-odds');
    expect(circuitState(s, c8)).toBe('forSale');
    expect(shipState(s, 'drone')).not.toBe('forSale');
    s.campaign.entered.push('c8');
    expect(shipState(s, 'drone')).toBe('forSale');
    expect(shipDef('drone').price).toBeGreaterThan(0);
  });

  it('a pilot who passed the Drone Trial before keeps the right to buy one', () => {
    const old = { ...defaultSave(), version: 6 } as unknown as Record<string, unknown>;
    (old.campaign as SaveData['campaign']).done = ['c1-claim', 'c3-odds'];
    const m = migrate(old);
    expect(m.campaign.done).toContain(DRONE_V6_TRIAL);
    expect(shipState(m, 'drone')).toBe('forSale');
  });

  it('win any race here and the Echo Drone is yours, free, once', () => {
    let s = claimedTo(7); s.campaign.entered.push('c8'); s.credits = 0;
    const side = missionsIn('c8').find(m => m.id === 'c8-carrier')!;
    // a win, even with the mission's own goal missed
    let out = applyMission(s, side, run({ place: 1, choirRides: 0 }));
    expect(out.met).toBe(false);
    expect(out.wonShip).toBe('drone');
    expect(out.save.campaign.ships).toContain('drone');
    expect(out.save.credits).toBe(0);
    s = out.save;
    out = applyMission(s, side, run({ place: 1, choirRides: 0 }));
    expect(out.wonShip).toBeUndefined();
    // second place wins nothing
    const s2 = claimedTo(7); s2.campaign.entered.push('c8');
    expect(applyMission(s2, side, run({ place: 2 })).wonShip).toBeUndefined();
    expect(applyMission(s2, side, run({ place: 1, finished: false })).wonShip).toBeUndefined();
    // a win somewhere else doesn't
    const c7 = missionsIn('c7')[0];
    expect(applyMission(s2, c7, run({ place: 1 })).wonShip).toBeUndefined();
  });

  it('missions count jams, carrier rides, locked hits and clean sections from the race', () => {
    const quiet = missionsIn('c8').find(m => m.id === 'c8-quiet')!;
    expect(quiet.ship).toBe('drone'); expect(quiet.loaner).toBe(true);
    expect(checkMission(quiet, run({ ship: 'drone', gunsJammed: 6 })).met).toBe(true);
    expect(checkMission(quiet, run({ ship: 'drone', gunsJammed: 5 })).met).toBe(false);
    const carrier = missionsIn('c8').find(m => m.id === 'c8-carrier')!;
    expect(checkMission(carrier, run({ choirRides: 2 })).met).toBe(true);
    const gallery = missionsIn('c8').find(m => m.id === 'c8-gallery')!;
    expect(checkMission(gallery, run({ galleryHits: 0, place: 5 })).met).toBe(true);
    expect(checkMission(gallery, run({ galleryHits: 1, place: 5 })).met).toBe(false);
    const straight = missionsIn('c8').find(m => m.id === 'c8-straight')!;
    expect(checkMission(straight, run({ volleyHits: 0, hullFrac: 0.6 })).met).toBe(true);
    expect(checkMission(straight, run({ volleyHits: 2, hullFrac: 0.6 })).met).toBe(false);
    expect(missionsIn('c8').filter(m => m.claim).length).toBe(1);
    for (const m of missionsIn('c8')) expect(LOGS.some(l => l.id === m.log)).toBe(true);
  });

  it('the win reads the fire log: the machines fired, three seconds before any human order', () => {
    const win = missionsIn('c8').find(m => m.goals.some(g => g.kind === 'place' && g.max === 1))!;
    const log = LOGS.find(l => l.id === win.log)!;
    expect(log.text).toMatch(/06:11:01/);
    expect(log.text).toMatch(/hands on sticks: none/i);
    expect(log.text).toMatch(/06:11:04/);
  });

  it('accomplishments: sister cores, gun shy, carrier wave, a win', () => {
    let save = { ...defaultSave(), credits: 0 };
    const base = { trackId: 'track08', place: 4, hullFrac: 0.5, salvage: 0, blackBoxes: ['sister1', 'sister2'], shortcuts: 0, lockHits: 2, choirRides: 2, finished: true };
    let r = applyAccomplishments(save, base); save = r.save;
    expect(r.completed.map(m => m.id)).toEqual(['carrierWave']);
    r = applyAccomplishments(save, { ...base, blackBoxes: ['sister3'], lockHits: 0, place: 1 }); save = r.save;
    expect(r.completed.map(m => m.id).sort()).toEqual(['choirMaster', 'gunShy', 'sisterCores']);
  });

  it('the cut-scene shows who fired first, and every people has a line, a log and their own telling', () => {
    const sc = CIRCUIT_SCENES.c8;
    expect(sc.captions[0].big && sc.captions[sc.captions.length - 1].big).toBe(true);
    for (const c of sc.captions) expect(c.t1).toBeLessThanOrEqual(sc.length);
    const text = sc.captions.map(c => c.text).join(' ');
    expect(text).toMatch(/06:11:00/); expect(text).toMatch(/06:11:01/);
    expect(text).toMatch(/not by a person/i);
    for (const f of FACTIONS) {
      expect(f.circuits.c8?.line, f.id).toBeTruthy();
      expect(f.circuits.c8?.log.circuit).toBe('c8');
      for (const i of Object.keys(f.scenes.c8 ?? {})) expect(Number(i)).toBeLessThan(sc.captions.length);
      expect(Object.keys(f.scenes.c8 ?? {}).map(Number).sort((a, b) => a - b), 'every line told by the mentor').toEqual(sc.captions.flatMap((c, i) => (c.big ? [] : [i])));
    }
  });
});
