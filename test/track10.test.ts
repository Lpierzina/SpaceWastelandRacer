import { describe, expect, it } from 'vitest';
import { HEART, RELIC, Track, WELL } from '../src/game/track';
import { TRACK10, VEIL_TRANSMISSION } from '../src/data/track10';
import { TRACKS } from '../src/data/tracks';
import { Race, idleControls, type RaceEvent, type Ship } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS, type RacerDef } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { CIRCUITS, LOGS, MISSIONS, circuitById, missionsIn } from '../src/data/campaign';
import { checkMission, gridFor, type RunSummary } from '../src/game/campaign';
import { applyAccomplishments } from '../src/game/accomplishments';
import { defaultSave } from '../src/core/save';
import { FACTIONS, endingCaptionsFor, sceneCaptionsFor } from '../src/data/factions';
import { CIRCUIT_SCENES, ENDING_SCENE } from '../src/data/circuitScenes';
import { prizeFor } from '../src/game/economy';

const track = new Track(TRACK10);
const legend = (ship: RacerDef['ship']) => RACERS.find(r => r.ship === ship)!;

/** a one-ship race on lap `lap`, the ship parked at s, (x, y), at speed v and race time `time` */
function parked(s: number, x: number, y: number, v: number, time: number, racer: RacerDef = legend('scrap'), lap = 0) {
  const race = new Race(track, 3); race.countdown = 0;
  const sh = race.addShip(racer, shipStats(racer), true);
  race.step(1 / 120, [idleControls()]);
  race.time = time;
  sh.lap = lap; sh.progress = lap * track.length + s; sh.x = x; sh.y = y; sh.v = v; sh.grace = 0; sh.resetHeading();
  sh.nextGate = Math.max(0, track.gates.findIndex(g => g.s > s)); sh.gateLap = lap;
  return { race, sh };
}
/** fly on at a held speed; `each` can move the ship between steps */
function fly(race: Race, sh: Ship, secs: number, v: number, each?: () => void) {
  const evs: RaceEvent[] = [];
  for (let i = 0; i < secs * 120; i++) { sh.v = v; each?.(); race.step(1 / 120, [idleControls()]); evs.push(...race.drainEvents()); }
  return evs;
}
/** the time `u` seconds after one of lap `lap`'s pulses fires */
const pulseAt = (lap: number, u: number, n = 6) => { const p = Track.heartPulse(lap); return p.period * n - p.phase + u; };
const sec = (kind: string) => track.sections.find(s => s.kind === kind)!;

describe('Track 10: The Veil Heart', () => {
  it('the graveyard at the centre of the war: both fleets\' lines, their guns, the corridor, the orbit, the bridge, the straight', () => {
    expect(track.sections.map(s => s.kind)).toEqual(['wreckfield', 'defense', 'fork', 'well', 'wreckfield', 'tunnel', 'firstShot']);
    expect(track.sections.map(s => s.name)).toEqual(['The Coalition Line', 'The Battle Line', 'The Pulse Corridor', 'The Heart Orbit', 'The Thrask Line', 'The Dauntless Bridge', 'First Shot Straight']);
    expect(track.forks[0].routes.map(r => r.name)).toEqual(['Pulse Corridor', 'Wreck Run', 'Long Orbit']);
    expect(track.slabs.length).toBeGreaterThan(10);
    expect(track.anchors.length).toBeGreaterThan(4);
    expect(track.echoes.length).toBeGreaterThan(5);
    expect(track.guns.length).toBeGreaterThan(3);
    // championship salvage by every spar
    expect(track.pickups.filter(p => p.kind === 'relic').length).toBe(track.anchors.length * 3);
    // the Heart wakes at the end of the Battle Line
    expect(track.wakeS).toBe(sec('defense').s1);
    // every spar sits in a wreck field; every slab is massive
    for (const a of track.anchors) expect(['wreckfield'].includes(track.sectionAt(a.s)?.kind ?? '')).toBe(true);
    expect(track.obstacles.filter(o => o.massive).length).toBeGreaterThan(track.slabs.length);
  });

  it('is the championship final: three laps, the longest lap of all, the biggest purse, a finish bonus, every ability three times a lap', () => {
    expect(TRACK10.laps).toBe(3);
    for (const t of TRACKS.filter(t => t.id !== 'track10')) expect(track.length).toBeGreaterThan(new Track(t).length);
    expect(TRACK10.purse).toBeGreaterThan(Math.max(...TRACKS.filter(t => t.id !== 'track10').map(t => t.purse ?? 1)));
    expect(prizeFor(1, TRACK10.purse)).toBe(20000);
    expect(TRACK10.finishBonus).toBeGreaterThan(3000);
    expect(TRACK10.everyAbility).toBe(true);
    expect(TRACK10.affinity).toBeUndefined();
    // the three laps have names, and real corners to call
    expect(TRACK10.lapNames?.length).toBe(3);
    expect(track.bends.filter(b => b.level >= 2).length).toBeGreaterThanOrEqual(3);
  });

  it('the Heart\'s beat is telegraphed and quickens lap by lap: 15 s, 12 s, 9 s, a 3 s warning before every pulse', () => {
    expect([0, 1, 2].map(l => Track.heartPulse(l).period)).toEqual([15, 12, 9]);
    for (const lap of [0, 1, 2]) {
      const t = pulseAt(lap, 0);
      expect(Track.heartState(lap, t + 0.1).on).toBe(true);
      expect(Track.heartState(lap, t - 1).charge).toBeGreaterThan(0);
      expect(Track.heartState(lap, t - 1).next).toBeCloseTo(1, 1);
      expect(Track.heartState(lap, t - HEART.warn - 0.5).charge).toBe(0);
      expect(Track.heartState(lap, t + HEART.on + 0.2).on).toBe(false);
    }
  });

  it('a pulse slams the Pulse Corridor; a Phase Dash slips through it untouched', () => {
    const f = track.forks[0], rt = f.routes.find(r => r.style === 'pulse')!, x = Math.cos(rt.mid) * 50, y = Math.sin(rt.mid) * 50;
    const hold = (sh: Ship) => () => { sh.x = x; sh.y = y; };
    // caught
    let { race, sh } = parked(f.s0 + 200, x, y, 500, pulseAt(0, -0.5));
    let evs = fly(race, sh, 1.2, 500, hold(sh));
    expect(evs.some(e => e.type === 'heartHit')).toBe(true);
    expect(sh.hullFrac).toBeLessThan(1); expect(sh.pulseHits).toBe(1);
    // phased
    ({ race, sh } = parked(f.s0 + 200, x, y, 500, pulseAt(0, -0.5), legend('phantom')));
    evs = fly(race, sh, 1.2, 500, () => { hold(sh)(); sh.abilityT = 1; });
    expect(evs.some(e => e.type === 'pulsePhased')).toBe(true);
    expect(evs.some(e => e.type === 'heartHit')).toBe(false);
    expect(sh.hullFrac).toBe(1);
    // the long way round never takes the pulse
    const safe = f.routes.find(r => r.style === 'clear')!;
    ({ race, sh } = parked(f.s0 + 200, Math.cos(safe.mid) * 50, Math.sin(safe.mid) * 50, 500, pulseAt(0, -0.5)));
    evs = fly(race, sh, 1.2, 500, () => { sh.x = Math.cos(safe.mid) * 50; sh.y = Math.sin(safe.mid) * 50; });
    expect(evs.some(e => e.type === 'heartHit')).toBe(false);
  });

  it('the Heart Orbit: the inner lane is faster, and flown clean between pulses it slings you on', () => {
    const w = sec('well'), inner = (sh: Ship) => () => { const [hx, hy] = track.heartDir(sh.progress % track.length); sh.x = hx * 60; sh.y = hy * 60; };
    const outer = (sh: Ship) => () => { const [hx, hy] = track.heartDir(sh.progress % track.length); sh.x = -hx * 60; sh.y = -hy * 60; };
    // just after a pulse there are ~14 s of calm on lap 1: plenty for the orbit
    const a = parked(w.s0 - 30, 0, 0, 500, pulseAt(0, 1)); const evA = fly(a.race, a.sh, 3, 500, inner(a.sh));
    const b = parked(w.s0 - 30, 0, 0, 500, pulseAt(0, 1)); fly(b.race, b.sh, 3, 500, outer(b.sh));
    expect(a.sh.progress).toBeGreaterThan(b.sh.progress + 200);
    expect(WELL.mult).toBeGreaterThan(1);
    const c = parked(w.s0 - 30, 0, 0, 500, pulseAt(0, 1)); const evC = fly(c.race, c.sh, 6, 500, () => { if (c.sh.progress < w.s1) inner(c.sh)(); else { c.sh.x = 0; c.sh.y = 0; } });
    void evA;
    expect(evC.some(e => e.type === 'gravitySling')).toBe(true);
    expect(c.sh.gravitySlings).toBe(1);
    // caught in the inner lane by a pulse: no sling
    const d = parked(w.s0 - 30, 0, 0, 500, pulseAt(0, -1.5)); const evD = fly(d.race, d.sh, 6, 500, () => { if (d.sh.progress < w.s1) inner(d.sh)(); else { d.sh.x = 0; d.sh.y = 0; } });
    expect(evD.some(e => e.type === 'heartHit')).toBe(true);
    expect(evD.some(e => e.type === 'gravitySling')).toBe(false);
  });

  it('a Ram Charge ploughs through the small wreckage, but the great hulls stay solid', () => {
    const slab = track.obstacles.find(o => o.massive && Math.abs(o.x) < 40 && Math.abs(o.y) < 40) ?? track.obstacles.find(o => o.massive)!;
    const { race, sh } = parked(slab.s - 40, slab.x, slab.y, 400, 3, legend('hauler'));
    const evs = fly(race, sh, 0.4, 400, () => { sh.abilityT = 1; sh.x = slab.x; sh.y = slab.y; });
    const hits = evs.filter((e): e is Extract<RaceEvent, { type: 'hit' }> => e.type === 'hit' && e.ship === sh);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every(e => !e.smashed)).toBe(true);
    // ordinary debris in a wreck field does smash
    const small = track.obstacles.find(o => !o.massive && !o.hidden && o.echo === undefined && track.sectionAt(o.s)?.kind === 'wreckfield')!;
    const r2 = parked(small.s - 40, small.x, small.y, 400, 3, legend('hauler'));
    const ev2 = fly(r2.race, r2.sh, 0.4, 400, () => { r2.sh.abilityT = 1; r2.sh.x = small.x; r2.sh.y = small.y; });
    expect(ev2.some(e => e.type === 'hit' && e.smashed)).toBe(true);
  });

  it('the battle\'s echoes replay only from the second lap, a beat after each pulse', () => {
    const o = track.obstacles.find(x => x.echo !== undefined)!;
    for (let t = 0; t < 60; t += 0.05) expect(Track.echoLive(o, 0, t)).toBe(false);
    let live = 0; for (let t = 0; t < 60; t += 0.05) if (Track.echoLive(o, 1, t)) live++;
    expect(live).toBeGreaterThan(0);
    // never during the pulse itself: always a beat behind it
    const p = Track.heartPulse(1); expect(Track.echoLive(o, 1, pulseAt(1, 0.05))).toBe(o.echo! < 0.05 && Track.echoOn(o.echo!, 1, pulseAt(1, 0.05)));
    void p;
  });

  it('the Heart wakes on the final lap only, past the Battle Line: a surge, a full boost bar, and it hits harder', () => {
    let { race, sh } = parked(track.wakeS - 60, 0, 0, 500, pulseAt(1, 1), legend('scrap'), 1);
    let evs = fly(race, sh, 0.5, 500);
    expect(evs.some(e => e.type === 'heartWake')).toBe(false);
    ({ race, sh } = parked(track.wakeS - 60, 0, 0, 500, pulseAt(2, 1), legend('scrap'), 2));
    sh.boost = 0.1;
    evs = fly(race, sh, 0.5, 500);
    expect(evs.filter(e => e.type === 'heartWake').length).toBe(1);
    expect(sh.awake).toBe(true); expect(sh.boost).toBeGreaterThan(0.9);
    expect(HEART.wakeMul).toBeGreaterThan(1);
  });

  it('the Tow Hook catches a wreck spar when no rival is in reach, and the slingshot pays out in salvage', () => {
    const an = track.anchors[0];
    const { race, sh } = parked(an.s - 250, an.x * 0.5, an.y * 0.5, 500, 3, legend('scrap'));
    expect(race.useAbility(sh)).toBe(true);
    expect(sh.hookAnchor).toBeTruthy();
    const evs = [...race.drainEvents(), ...fly(race, sh, 2.5, 500)];
    expect(evs.some(e => e.type === 'ability')).toBe(true);
    expect(evs.some(e => e.type === 'anchorSling')).toBe(true);
    expect(sh.anchorSlings).toBe(1);
    expect(RELIC.value).toBeGreaterThan(0);
  });

  it('a full grid races the final: every legend scores its own way', () => {
    // two races: with five uses of an ability in one (1.43.0), a single race can go by without a spar in reach of a free hook
    const ev: Record<string, number> = {}, sum: Record<string, number> = {};
    for (const seed of [71, 81]) {
      const race = new Race(track), grid = gridFor('track10', 'you');
      const pilots = grid.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), seed + i));
      race.countdown = 0.01;
      for (let i = 0; i < 120 * 360 && race.phase !== 'done'; i++) {
        race.step(1 / 120, pilots.map(p => p.update(race, 1 / 120)));
        for (const e of race.drainEvents()) ev[e.type] = (ev[e.type] ?? 0) + 1;
      }
      expect(race.phase).toBe('done');
      expect(race.ships.filter(sh => sh.finished).length).toBeGreaterThan(race.ships.length / 2);
      const by = (id: string) => race.ships.find(s => s.racer.id === id)!;
      for (const [k, v] of Object.entries({ slings: by('vex').anchorSlings, relics: by('vex').relics, phased: by('nyla').pulsesPhased, smashed: by('grokk').smashCount })) sum[k] = (sum[k] ?? 0) + v;
      // every legend finishes the final
      for (const id of ['vex', 'nyla', 'grokk', 'k7']) expect(by(id).finished, id).toBe(true);
    }
    for (const k of ['heartHit', 'gravitySling', 'anchorSling', 'heartWake']) expect(ev[k] ?? 0, k).toBeGreaterThan(0);
    // Vex: hooks the wreck spars and collects the salvage; Nyla: phases the pulses; Grokk: ploughs the wreckage
    expect(sum.slings).toBeGreaterThan(0);
    expect(sum.relics).toBeGreaterThan(0);
    expect(sum.phased).toBeGreaterThan(0);
    expect(sum.smashed).toBeGreaterThan(2);
  });
});

const run = (o: Partial<RunSummary> = {}): RunSummary => ({
  place: 2, finished: true, hullFrac: 0.8, hits: 2, salvage: 5, nearMisses: 3, bestCombo: 2, perfectGates: 4, pads: 3, abilityUses: 1,
  abilityHits: 0, smashed: 0, crossfireHits: 0, gunDeckHits: 0, crusherHits: 0, stormHits: 0, doorsHits: 0, tractorHits: 0, ship: 'scrap',
  order: ['oath', 'you', 'tally', 'aurelian'], racerId: 'you', ...o,
});

describe('Circuit 10: The Veil Heart', () => {
  const c10 = circuitById('c10')!;

  it('is the final circuit, on Track 10, where the war began, with all four legends on the grid', () => {
    expect(c10.track).toBe('track10');
    expect(CIRCUITS[CIRCUITS.length - 1].id).toBe('c10');
    expect(c10.fee).toBeGreaterThan(circuitById('c9')!.fee);
    const grid = gridFor('track10', 'you');
    expect(grid.length).toBe(c10.field!.length);
    for (const id of ['vex', 'nyla', 'grokk', 'k7', 'oath']) expect(grid.map(r => r.id)).toContain(id);
    expect(new Set(grid.map(r => r.color)).size).toBe(grid.length);
  });

  it('missions: one for each legend\'s way of winning, and the biggest prize of the Championship for the win', () => {
    const ms = missionsIn('c10');
    expect(ms.filter(m => m.claim).length).toBe(1);
    for (const m of ms) expect(LOGS.some(l => l.id === m.log)).toBe(true);
    const relics = ms.find(m => m.id === 'c10-relics')!;
    expect(checkMission(relics, run({ relics: 8 })).met).toBe(true);
    expect(checkMission(relics, run({ relics: 7 })).met).toBe(false);
    const phase = ms.find(m => m.id === 'c10-phase')!;
    expect(checkMission(phase, run({ pulsesPhased: 2 })).met).toBe(true);
    expect(checkMission(phase, run({ pulsesPhased: 1 })).met).toBe(false);
    const wrecks = ms.find(m => m.id === 'c10-wrecks')!;
    expect(checkMission(wrecks, run({ smashed: 30 })).met).toBe(true);
    const guns = ms.find(m => m.id === 'c10-guns')!;
    expect(checkMission(guns, run({ gunsJammed: 3, defenseHits: 0 })).met).toBe(true);
    expect(checkMission(guns, run({ gunsJammed: 3, defenseHits: 1 })).met).toBe(false);
    const orbit = ms.find(m => m.id === 'c10-orbit')!;
    expect(checkMission(orbit, run({ gravitySlings: 3 })).met).toBe(true);
    expect(checkMission(orbit, run({ gravitySlings: 2 })).met).toBe(false);
    const straight = ms.find(m => m.id === 'c10-straight')!;
    expect(checkMission(straight, run({ firstShotHits: 0, place: 2, order: ['nyla', 'you', 'oath'] })).met).toBe(true);
    expect(checkMission(straight, run({ firstShotHits: 1, place: 2, order: ['nyla', 'you', 'oath'] })).met).toBe(false);
    const win = ms.find(m => m.id === 'c10-win')!;
    expect(checkMission(win, run({ place: 1 })).met).toBe(true);
    expect(checkMission(win, run({ place: 2 })).met).toBe(false);
    const best = Math.max(...MISSIONS.filter(m => m.circuit !== 'c10').map(m => m.reward.credits ?? 0));
    expect(win.reward.credits).toBeGreaterThan(best);
  });

  it('accomplishments: the fire order, relic hunter, on the beat, gravity well, champion of the Veil', () => {
    let save = { ...defaultSave(), credits: 0 };
    const base = { trackId: 'track10', place: 4, hullFrac: 0.5, salvage: 0, blackBoxes: ['order1', 'order2'], shortcuts: 0, relics: 8, pulseHits: 2, gravitySlings: 2, finished: true };
    let r = applyAccomplishments(save, base); save = r.save;
    expect(r.completed.map(m => m.id)).toEqual(['relicHunter']);
    r = applyAccomplishments(save, { ...base, blackBoxes: ['order3'], pulseHits: 0, gravitySlings: 3, place: 1 }); save = r.save;
    expect(r.completed.map(m => m.id).sort()).toEqual(['fireOrder', 'gravityWell', 'heartbeat', 'veilChampion']);
  });

  it('the final lap: three named laps, and a transmission from the first battle that ends on the first human order', () => {
    expect(TRACK10.lapNames!.map(n => n[0])).toEqual(['THE GRAVEYARD', 'THE ECHO', 'THE FIRST SHOT']);
    const ls = VEIL_TRANSMISSION.lines;
    for (let i = 1; i < ls.length; i++) expect(ls[i].at).toBeGreaterThan(ls[i - 1].at);
    const text = ls.map(l => `${l.who} ${l.text}`).join(' ');
    expect(text).toMatch(/We are here to talk/);
    expect(text).toMatch(/SIGNED: HDS FIELD SUPPORT/);
    expect(text).toMatch(/I have not fired/);
    expect(ls[ls.length - 1].text).toMatch(/Return fire/);
    // it is over well before a fast ship reaches the wake point
    expect(ls[ls.length - 1].at + VEIL_TRANSMISSION.hold).toBeLessThan(22);
  });

  it('the cut-scenes: the opener, and the ending that answers who fired first; every people tells it its own way', () => {
    const sc = CIRCUIT_SCENES.c10;
    expect(sc.captions[0].big && sc.captions[sc.captions.length - 1].big).toBe(true);
    for (const c of sc.captions) expect(c.t1).toBeLessThanOrEqual(sc.length);
    expect(sc.captions.map(c => c.text).join(' ')).toMatch(/Twelve years ago, the first shot started the war/);
    expect(sc.captions.map(c => c.text).join(' ')).toMatch(/the last race decides who owns the Veil/);
    const end = ENDING_SCENE.captions.map(c => c.text).join(' ');
    expect(end).toMatch(/HUMAN INPUT: NONE/);
    expect(end).toMatch(/Nobody fired first/);
    expect(ENDING_SCENE.captions[ENDING_SCENE.captions.length - 1].text).toBe('THE END');
    for (const c of ENDING_SCENE.captions) expect(c.t1).toBeLessThanOrEqual(ENDING_SCENE.length);
    for (const f of FACTIONS) {
      expect(f.circuits.c10?.line, f.id).toBeTruthy();
      expect(f.circuits.c10?.log.circuit).toBe('c10');
      expect(Object.keys(f.scenes.c10 ?? {}).map(Number).sort((a, b) => a - b), 'every line told by the mentor').toEqual(sc.captions.flatMap((c, i) => (c.big ? [] : [i])));
      for (const i of Object.keys(f.scenes.c10 ?? {})) expect(Number(i)).toBeLessThan(sc.captions.length);
      for (const i of Object.keys(f.ending)) expect(Number(i)).toBeLessThan(ENDING_SCENE.captions.length - 2); // never the last two cards
      expect(sceneCaptionsFor('c10', f.id).length).toBe(sc.captions.length);
      const told = endingCaptionsFor(f.id);
      expect(told.length).toBe(ENDING_SCENE.captions.length);
      expect(told.map(c => c.text)).not.toEqual(ENDING_SCENE.captions.map(c => c.text));
      expect(told[told.length - 1].text).toBe('THE END');
    }
  });
});
