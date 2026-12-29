import { describe, expect, it } from 'vitest';
import { FLARE, Track } from '../src/game/track';
import { TRACK07 } from '../src/data/track07';
import { Race, idleControls, type Ship } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS, racerById } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { CIRCUITS, LOGS, MISSIONS, circuitById, missionsIn } from '../src/data/campaign';
import { applyMission, checkMission, gridFor, rewardParts, rewardText, type RunSummary } from '../src/game/campaign';
import { applyAccomplishments } from '../src/game/accomplishments';
import { PART_MARKS, partLine } from '../src/data/parts';
import { forgePrize, installParts, MAXED_PART_CREDITS, prizeFor } from '../src/game/economy';
import { defaultSave } from '../src/core/save';
import { RIVALS } from '../src/data/rivals';
import { FACTIONS } from '../src/data/factions';
import { CIRCUIT_SCENES } from '../src/data/circuitScenes';
import type { RacerDef } from '../src/data/racers';

const track = new Track(TRACK07);
const R = TRACK07.radius;
const scrap = RACERS.find(r => r.ship === 'scrap')!, phantom = RACERS.find(r => r.ship === 'phantom')!;

/** a one-ship race with the ship parked at s, (x, y), flying straight on at speed v, at race time `time` */
function parked(s: number, x: number, y: number, v = 0, time = 0, racer: RacerDef = scrap) {
  const race = new Race(track, 1); race.countdown = 0;
  const sh = race.addShip(racer, shipStats(racer), true);
  race.step(1 / 120, [idleControls()]);
  race.time = time;
  sh.progress = s; sh.x = x; sh.y = y; sh.v = v; sh.grace = 0; sh.resetHeading();
  sh.nextGate = Math.max(0, track.gates.findIndex(g => g.s > s));
  return { race, sh };
}
const fly = (race: Race, sh: Ship, secs: number, hold = false) => {
  const evs: string[] = [];
  for (let i = 0; i < secs * 120; i++) {
    if (hold) { sh.v = 0; }
    race.step(1 / 120, [idleControls()]);
    evs.push(...race.drainEvents().map(e => e.type));
  }
  return evs;
};

describe('Track 07: Cinder Crown Forge', () => {
  it('is the biggest course yet, with every signature section', () => {
    expect(track.length).toBeGreaterThan(15000);
    expect(R).toBeGreaterThanOrEqual(100);
    expect(track.sections.map(s => s.kind)).toEqual(['fork', 'rings', 'flare', 'heart', 'shards', 'ionRail']);
    expect(track.forks[0].routes.map(r => r.style)).toEqual(['ribs', 'clear', 'scrap']);
    expect(track.doors.length).toBeGreaterThanOrEqual(3);
    for (const d of track.doors) { expect(d.iris).toBeGreaterThan(0); expect(d.irisPulse).toBeDefined(); }
    expect(track.flares.length).toBe(1);
    expect(track.plates.length).toBeGreaterThanOrEqual(6);
    expect(track.bulkheads.length).toBeGreaterThanOrEqual(5);
    for (const b of track.bulkheads) expect(track.forks[0].routes[b.route].style).toBe('ribs');
    const heart = track.sections.find(s => s.kind === 'heart')!;
    expect(track.crushers.filter(c => c.s >= heart.s0 && c.s <= heart.s1).length).toBeGreaterThanOrEqual(4);
    expect(track.beams.filter(b => b.s >= heart.s0 && b.s <= heart.s1).length).toBeGreaterThanOrEqual(3);
    const tags = track.pickups.filter(p => p.kind === 'blackBox');
    expect(tags.map(p => p.tag)).toEqual(['crown1', 'crown2', 'crown3']);
    for (const p of tags) expect(p.s >= heart.s0 && p.s <= heart.s1).toBe(true);
    expect(track.bends.length).toBeGreaterThanOrEqual(6);
    expect(TRACK07.affinity).toBe('towHook'); expect(TRACK07.partsPurse).toBe(true);
    // gates keep clear of the rings
    for (const d of track.doors) for (const g of track.gates) expect(Math.abs(track.delta(g.s, d.s))).toBeGreaterThanOrEqual(100);
  });

  it('threading a Crown Ring\'s iris while it is open is a shortcut and a speed kick; shut, it is a wall', () => {
    const d = track.doors[0], p = d.irisPulse!;
    const openAt = Array.from({ length: 400 }, (_, i) => i * 0.05).find(t => [0, 0.3, 0.6].every(k => !Track.pulseState(p, t + k).on))!;
    const open = parked(d.s - 40, 0, 0, 250, openAt);
    const v0 = open.sh.v, evs = fly(open.race, open.sh, 0.4);
    expect(evs).toContain('iris');
    expect(open.sh.irises).toBe(1); expect(open.sh.shortcuts).toBe(1); expect(open.sh.hits).toBe(0);
    expect(open.sh.v).toBeGreaterThan(v0);
    const shutAt = Array.from({ length: 400 }, (_, i) => i * 0.05).find(t => [0, 0.3, 0.6].every(k => Track.pulseState(p, t + k).on))!;
    const shut = parked(d.s - 40, 0, 0, 250, shutAt);
    fly(shut.race, shut.sh, 0.4);
    expect(shut.sh.irises).toBe(0); expect(shut.sh.hits).toBe(1);
  });

  it('the flare burns out of the shade, not behind the plates, and the Scrap Comet takes half', () => {
    const f = track.flares[0], plate = track.plates[2], s = (plate.s0 + plate.s1) / 2;
    const hotAt = Array.from({ length: 800 }, (_, i) => i * 0.02).find(t => track.flareAt(s, t)?.hot && track.flareAt(s, t + 0.15)?.hot)!;
    expect(hotAt).toBeDefined();
    const c = Math.cos(f.angle), sn = Math.sin(f.angle);
    // out in the open: beside the plate, past its edge
    const out = (x: number) => [-sn * x, c * x] as const;
    const burnt = (racer: RacerDef) => {
      const [x, y] = out(plate.half + 20), r = parked(s, x, y, 0, hotAt, racer);
      expect(track.shaded(s, x, y)).toBe(false);
      const h0 = r.sh.hull, evs = fly(r.race, r.sh, 0.15, true);
      return { lost: (h0 - r.sh.hull) / r.sh.st.damageMult, evs, sh: r.sh };
    };
    const comet = burnt(scrap), pink = burnt(phantom);
    expect(comet.evs).toContain('flareBurn'); expect(comet.sh.flareBurns).toBe(1);
    expect(pink.lost).toBeGreaterThan(FLARE.heat * 0.1);
    expect(comet.lost / pink.lost).toBeCloseTo(FLARE.scrapShield, 1);
    // behind the plate: shade
    const shade = parked(s, c * (plate.d - 25), sn * (plate.d - 25), 0, hotAt, phantom);
    expect(track.shaded(s, shade.sh.x, shade.sh.y)).toBe(true);
    const h0 = shade.sh.hull; fly(shade.race, shade.sh, 0.15, true);
    expect(shade.sh.hull).toBe(h0); expect(shade.sh.flareBurns).toBe(0);
  });

  it('a plate is a wall: you can\'t fly through it into the sun', () => {
    const f = track.flares[0], plate = track.plates[1], c = Math.cos(f.angle), sn = Math.sin(f.angle);
    const { race, sh } = parked(plate.s0 + 10, c * 5, sn * 5, 150, 0);
    for (let i = 0; i < 120; i++) { race.step(1 / 120, [{ ...idleControls(), steerX: c, steerY: sn, throttle: 1 }]); if (sh.progress > plate.s1 - 10) break; }
    expect(sh.x * c + sh.y * sn).toBeLessThan(plate.d);
  });

  it('a Spine Run bulkhead: through the hole is clean, anywhere else is a crash', () => {
    const b = track.bulkheads[2], f = track.forks[b.fork], rt = f.routes[b.route];
    const through = parked(b.s - 30, b.x, b.y, 200);
    fly(through.race, through.sh, 0.3);
    expect(through.sh.hits).toBe(0);
    const spots = [30, 50, 70, 88].map(r => [Math.cos(rt.mid) * r, Math.sin(rt.mid) * r]).concat([[Math.cos(rt.a0 + 0.3) * 60, Math.sin(rt.a0 + 0.3) * 60], [Math.cos(rt.a1 - 0.3) * 60, Math.sin(rt.a1 - 0.3) * 60]]);
    const [x, y] = spots.reduce((a, p) => (Math.hypot(p[0] - b.x, p[1] - b.y) > Math.hypot(a[0] - b.x, a[1] - b.y) ? p : a));
    expect(Math.hypot(x - b.x, y - b.y)).toBeGreaterThan(b.r + 10);
    const wall = parked(b.s - 30, x, y, 200);
    fly(wall.race, wall.sh, 0.3);
    expect(wall.sh.hits).toBeGreaterThanOrEqual(1);
  });

  it('the Scrappers race it: a full forge-crew AI field finishes, hooks, threads irises and hides from flares', () => {
    const race = new Race(track, 2);
    const grid = gridFor('track07', 'you');
    const pilots = grid.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 71 + i));
    race.countdown = 0.01;
    const ev: Record<string, number> = {};
    for (let i = 0; i < 120 * 300 && race.phase !== 'done'; i++) {
      race.step(1 / 120, pilots.map(p => p.update(race, 1 / 120)));
      for (const e of race.drainEvents()) ev[e.type] = (ev[e.type] ?? 0) + 1;
    }
    expect(race.phase).toBe('done');
    for (const sh of race.ships) {
      expect(sh.finished).toBe(true);
      console.log(sh.racer.id, sh.racer.ship, sh.lapTimes.map(t => t.toFixed(1)).join(' '), 'hits', sh.hits, JSON.stringify(sh.sectionHits), 'iris', sh.irises, 'burns', sh.flareBurns, 'missed', sh.missedGates);
    }
    console.log(JSON.stringify(ev));
    expect(ev.hookSling ?? 0).toBeGreaterThan(3);
    expect(ev.iris ?? 0).toBeGreaterThan(2);
    expect(ev.flareBurn ?? 0).toBeGreaterThan(0);
    expect(ev.destroyed ?? 0).toBeLessThanOrEqual(race.ships.length);
  });
});

const run = (o: Partial<RunSummary> = {}): RunSummary => ({
  place: 2, finished: true, hullFrac: 0.8, hits: 2, salvage: 5, nearMisses: 3, bestCombo: 2, perfectGates: 4, pads: 3, abilityUses: 1,
  abilityHits: 0, smashed: 0, crossfireHits: 0, gunDeckHits: 0, crusherHits: 0, stormHits: 0, doorsHits: 0, tractorHits: 0, ship: 'scrap',
  order: ['vex', 'you', 'aurelian'], racerId: 'you', ...o,
});

describe('Circuit 07: Cinder Crown Forge', () => {
  const c7 = circuitById('c7')!;

  it('is built on Track 07, and its grid is Scrapper country: forge crews in Scrap Comets, and Halcyon\'s works pilot', () => {
    expect(c7.track).toBe('track07');
    const grid = gridFor('track07', 'you');
    expect(grid.length).toBe(c7.field!.length);
    expect(grid.filter(r => r.ship === 'scrap').length).toBeGreaterThanOrEqual(6);
    expect(grid.map(r => r.id)).toContain('aurelian');
    const crews = RIVALS.filter(r => ['weld', 'sparks', 'soot', 'tinder'].includes(r.id));
    expect(crews.length).toBe(4);
    for (const r of crews) { expect(r.ship).toBe('scrap'); expect(r.faction).toBe('belt'); expect(c7.field).toContain(r.id); }
    expect(new Set(grid.map(r => r.color)).size).toBe(grid.length);
  });

  it('the forge pays in parts: thin prize money, and every mission installs parts', () => {
    expect(prizeFor(1, TRACK07.purse)).toBeLessThan(prizeFor(1));
    const ms = missionsIn('c7');
    expect(ms.length).toBe(6);
    expect(ms.filter(m => m.claim).length).toBe(1);
    for (const m of ms) { expect(rewardParts(m).length, m.id).toBeGreaterThanOrEqual(1); expect(LOGS.some(l => l.id === m.log), m.log).toBe(true); }
    expect(ms.reduce((a, m) => a + rewardParts(m).length, 0)).toBeGreaterThanOrEqual(10);
    // fewer credits than Thrask Minor's clan purse, mission for mission
    const credits = (c: string) => MISSIONS.filter(m => m.circuit === c).reduce((a, m) => a + m.reward.credits, 0);
    expect(credits('c7')).toBeLessThan(credits('c6') / 2);
    expect(rewardText(ms.find(m => m.id === 'c7-crown')!)).toBe('₡3,500 + free upgrades: Engine, Thrusters, Boost Capacitor');
  });

  it('a mission paid in parts installs each one, and a maxed line pays cash instead', () => {
    const crown = missionsIn('c7').find(m => m.id === 'c7-crown')!;
    const s0 = { ...defaultSave(), credits: 0, campaign: { ...defaultSave().campaign, entered: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'] } };
    const out = applyMission(s0, crown, run({ place: 1 }));
    expect(out.met).toBe(true); expect(out.first).toBe(true);
    expect(out.save.owned.scrap).toMatchObject({ engine: 1, thrusters: 1, boost: 1, armor: 0 });
    expect(out.partNames).toHaveLength(3);
    expect(out.save.credits).toBe(3500);
    const maxed = applyMission({ ...s0, owned: { ...s0.owned, scrap: { ...s0.owned.scrap, engine: PART_MARKS } } }, crown, run({ place: 1 }));
    expect(maxed.save.owned.scrap.engine).toBe(PART_MARKS);
    expect(maxed.save.credits).toBe(3500 + MAXED_PART_CREDITS);
  });

  it('the forge prize: a win installs two parts, a podium one, on the lines upgraded least', () => {
    const owned = { engine: 2, thrusters: 0, armor: 1, boost: 0, nanites: 3 };
    expect(forgePrize(owned, 1)).toEqual(['thrusters', 'boost']);
    expect(forgePrize(owned, 3)).toEqual(['thrusters']);
    expect(forgePrize(owned, 4)).toEqual([]);
    const inst = installParts(owned, forgePrize(owned, 1));
    expect(inst.owned).toMatchObject({ thrusters: 1, boost: 1 }); expect(inst.credits).toBe(0);
    const full = { engine: PART_MARKS, thrusters: PART_MARKS, armor: PART_MARKS, boost: PART_MARKS, nanites: PART_MARKS };
    expect(installParts(full, forgePrize(full, 1)).credits).toBe(MAXED_PART_CREDITS * 2);
    // only what is in stock: with Mk II the highest, the lines still below it, then cash for the next mark
    const two = { engine: 2, thrusters: 1, armor: 2, boost: 2, nanites: 2 };
    expect(forgePrize(two, 1, 2)).toEqual(['thrusters', 'engine']);
    const paid = installParts(two, forgePrize(two, 1, 2), 2);
    expect(paid.owned).toMatchObject({ thrusters: 2, engine: 2 }); expect(paid.credits).toBe(partLine('engine').tiers[2].price);
  });

  it('iris and flare goals count from the race', () => {
    const iris = missionsIn('c7').find(m => m.goals.some(g => g.kind === 'irises'))!;
    expect(checkMission(iris, run({ irises: 3 })).met).toBe(true);
    expect(checkMission(iris, run({ irises: 2 })).met).toBe(false);
    const shade = missionsIn('c7').find(m => m.goals.some(g => g.kind === 'flareBurns'))!;
    expect(checkMission(shade, run({ flareBurns: 0, place: 8 })).met).toBe(true);
    expect(checkMission(shade, run({ flareBurns: 1 })).met).toBe(false);
    const hooks = missionsIn('c7').find(m => m.id === 'c7-hooks')!;
    expect(checkMission(hooks, run({ abilityHits: 4, place: 3 })).met).toBe(true);
    expect(checkMission(hooks, run({ abilityHits: 4, place: 3, ship: 'phantom' })).met).toBe(false);
  });

  it('accomplishments pay in parts: salvage tags, the iris, the shade, a win', () => {
    let save = { ...defaultSave(), credits: 0 };
    const base = { trackId: 'track07', place: 4, hullFrac: 0.5, salvage: 0, blackBoxes: ['crown1', 'crown2'], shortcuts: 0, irises: 4, flareBurns: 2, finished: true };
    let r = applyAccomplishments(save, base); save = r.save;
    expect(r.completed.map(m => m.id)).toEqual(['crownEye']);
    expect(save.owned.scrap.thrusters).toBe(1);
    r = applyAccomplishments(save, { ...base, blackBoxes: ['crown3'], irises: 0, flareBurns: 0, place: 1 }); save = r.save;
    expect(r.completed.map(m => m.id).sort()).toEqual(['forgeWin', 'inTheShade', 'salvageTags']);
    expect(save.owned.scrap).toMatchObject({ armor: 1, nanites: 1, engine: 1, boost: 1, thrusters: 1 });
  });

  it('the cut-scene has its Tow Hook pass, and every people has a line, a log and their own telling', () => {
    const sc = CIRCUIT_SCENES.c7;
    expect(sc.captions.some(c => /hook/i.test(c.text))).toBe(true);
    expect(sc.captions[0].big && sc.captions[sc.captions.length - 1].big).toBe(true);
    for (const c of sc.captions) expect(c.t1).toBeLessThanOrEqual(sc.length);
    for (const f of FACTIONS) {
      expect(f.circuits.c7?.line, f.id).toBeTruthy();
      expect(f.circuits.c7?.log.circuit).toBe('c7');
      for (const i of Object.keys(f.scenes.c7 ?? {})) expect(Number(i)).toBeLessThan(sc.captions.length);
      expect(Object.keys(f.scenes.c7 ?? {}).map(Number).sort((a, b) => a - b), 'every line told by the mentor').toEqual(sc.captions.flatMap((c, i) => (c.big ? [] : [i])));
    }
    expect(CIRCUITS.find(c => c.n === 8)?.track).toBe('track08');
    void racerById;
  });
});
