import { beforeAll, describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACKS } from '../src/data/tracks';
import { ABILITY, DAREDEVIL, FLIGHT, RING_BOOST, RING_RUSH, Race, TRICK, idleControls, type Bomb, type Ship } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { NEWCOMERS, QUICK_RACERS, RACERS, racerById, type RacerDef } from '../src/data/racers';
import { SHIPS, shipDef, shipOwner } from '../src/data/ships';
import { CIRCUITS, MISSIONS, missionById } from '../src/data/campaign';
import { RIVALS } from '../src/data/rivals';
import { gridFor, quickGrid } from '../src/game/campaign';
import { shipStats } from '../src/game/stats';
import { FIZZ, OGGO, VEX, animateCharacter, character, restPose, rigOf } from '../src/render/characters';
import { blinkRate } from '../src/render/abilityFx';
import * as THREE from 'three';

/*
 * The Asteroid Bomber and the Boost Junky (1.35.0): Quick Race, online since 1.39.0, and the campaign since 1.41.0.
 * Their numbers, their perks and abilities, their hulls in the Hangar and their seats on the grids.
 */
const tracks = new Map<string, Track>();
const track = (id: string) => { if (!tracks.has(id)) tracks.set(id, new Track(TRACKS.find(t => t.id === id)!)); return tracks.get(id)!; };
const tr = track('track01');
function start(...ids: string[]) {
  const race = new Race(tr, 3), ships = ids.map((id, i) => race.addShip(racerById(id), shipStats(racerById(id)), i === 0));
  race.countdown = 0.01; race.step(0.02, ships.map(() => idleControls())); race.drainEvents();
  return { race, ships };
}
const put = (sh: Ship, s: number, x = 0, y = 0) => { sh.progress = s; sh.x = x; sh.y = y; sh.v = 0; sh.resetHeading(); sh.nextGate = Math.max(0, tr.gates.findIndex(g => g.s > s)); };
/** between two gates, nothing close by */
const quiet = (() => { for (let i = 2; i < tr.gates.length - 1; i++) { const m = (tr.gates[i].s + tr.gates[i + 1].s) / 2; if (!tr.obstacles.some(o => Math.abs(o.s - m) < 40) && !tr.pickups.some(p => Math.abs(p.s - m) < 40)) return m; } throw new Error('no quiet spot'); })();
/** the bombs and their fuses alone, everyone held where they are */
const fuse = (race: Race, secs: number) => { const r = race as unknown as { tickBombs(dt: number): void }; for (let t = 0; t < secs - 1e-6 && race.bombs.length; t += 1 / 60) r.tickBombs(1 / 60); return race.drainEvents().filter(e => e.type === 'bomb') as { bomb: Bomb; by: Ship | null; victims: Ship[] }[]; };

describe('who they are', () => {
  it('fly with the numbers asked for', () => {
    const [bomber, junky] = NEWCOMERS;
    expect(bomber).toMatchObject({ id: 'bomber', ship: 'bomber', shipName: 'Asteroid Bomber', stats: { speed: 4, armor: 7, handling: 8, boost: 10 }, perk: 'daredevil', ability: 'bombDrop' });
    expect(junky).toMatchObject({ id: 'junky', ship: 'junky', shipName: 'Boost Junky', stats: { speed: 7, armor: 5, handling: 5, boost: 4 }, perk: 'ringRush', ability: 'juiceUp' });
    expect(QUICK_RACERS.map(r => r.id)).toEqual(['vex', 'nyla', 'grokk', 'k7', 'bomber', 'junky']);
    for (const r of NEWCOMERS) { expect(racerById(r.id)).toBe(r); expect(shipOwner(r.ship)).toBe(r); }
  });

  it('race in the campaign too: their hulls in the Hangar behind a trial, seats on its grids, and the four legends are still four (what a server from before 1.39.0 knows)', () => {
    expect(RACERS.map(r => r.id)).toEqual(['vex', 'nyla', 'grokk', 'k7']);
    expect(SHIPS.map(s => s.kind).sort()).toEqual(['bomber', 'drone', 'hauler', 'junky', 'phantom', 'scrap']);
    for (const r of NEWCOMERS) {
      const d = shipDef(r.ship), m = missionById(d.trial)!;
      expect(d.owner).toBe(r.id); expect(d.price).toBeGreaterThan(0); expect(d.price).toBeLessThan(shipDef('phantom').price);
      expect(m).toMatchObject({ speaker: r.id, ship: r.ship, loaner: true }); expect(m.goals.some(g => g.kind === 'mastery')).toBe(true);
      // on the grid where their ship is on trial, at least once more before the final, and in the final
      const on = CIRCUITS.filter(c => c.field?.includes(r.id)).map(c => c.id);
      expect(on).toContain(m.circuit); expect(on).toContain('c10'); expect(on.length).toBeGreaterThanOrEqual(4);
      // and there is more to do once you own one
      expect(MISSIONS.filter(x => x.ship === r.ship && !x.loaner).length).toBeGreaterThanOrEqual(2);
    }
    for (const r of RIVALS) expect(NEWCOMERS.some(n => n.ship === r.ship), r.id).toBe(false);
  });

  it('are always on the grid in a Quick Race, in two rivals\' seats where the circuit has none for them: the grid is as long as it was, the legends keep theirs', () => {
    for (const t of TRACKS) {
      const field = gridFor(t.id, ''), legends = field.filter(r => RACERS.includes(r)).map(r => r.id);
      const ids = (me: string) => quickGrid(t.id, me).map(r => r.id);
      if (t.hull) { expect(ids('vex')).toEqual(gridFor(t.id, 'vex').map(r => r.id)); continue; } // Thrask Minor: its own haulers
      expect(quickGrid(t.id, '')).toHaveLength(field.length);
      for (const me of ['vex', 'bomber', 'junky']) {
        const g = ids(me); expect(g).not.toContain(me); expect(new Set(g).size).toBe(g.length);
        for (const id of [...legends, 'bomber', 'junky']) if (id !== me) expect(g, `${t.id} as ${me}`).toContain(id);
      }
      expect(ids('bomber')).toHaveLength(field.length - 1); // you sit in one of the seats
    }
  });
});

describe('Asteroid Bomber: Daredevil', () => {
  const rock = tr.obstacles.find(o => !o.hidden && !o.pulse && !o.massive && o.r > 6 && o.s > 500 && !tr.obstacles.some(p => p !== o && Math.abs(p.s - o.s) < 18))!;
  const pass = (id: string, gap: number) => {
    const { race, ships: [sh] } = start(id), [ox, oy] = tr.obstaclePos(rock, race.time);
    put(sh, rock.s, ox + Race.reach(rock) + gap, oy); sh.v = 200;
    (race as unknown as { collideDebris(s: Ship): void }).collideDebris(sh);
    return { sh, near: race.drainEvents().some(e => e.type === 'nearMiss') };
  };
  it('a near miss counts from half as far again, and is no easier to crash out of', () => {
    expect(DAREDEVIL.margin).toBe(FLIGHT.nearMissMargin * 1.5);
    const between = (FLIGHT.nearMissMargin + DAREDEVIL.margin) / 2;
    expect(pass('vex', between).near).toBe(false); expect(pass('bomber', between).near).toBe(true);
    expect(pass('vex', 2).near).toBe(true); expect(pass('bomber', 2).near).toBe(true);
    expect(pass('bomber', DAREDEVIL.margin + 1).near).toBe(false);
  });
  it('and its rush is faster: +40% for a second, not +25%, before what handling adds (1.37.0)', () => {
    const { ships: [b, v] } = start('bomber', 'vex');
    expect(Race.rushShare(v, 1)).toBeCloseTo(0.25 + 0.06); expect(Race.rushShare(b, 1)).toBeCloseTo(0.4 + 0.08);
    expect(Race.rush(b, 1)).toBeCloseTo(b.st.maxSpeed * 0.48);
    for (const c of [1, 3, 9]) expect(Race.rushShare(b, c) - 0.08).toBeCloseTo(1.6 * (Race.rushShare(v, c) - 0.06));
    const { sh } = pass('bomber', 2), w = pass('vex', 2).sh;
    expect(sh.burst / Race.burstKick(sh, 1)).toBeCloseTo(1); expect(sh.burst / sh.st.maxSpeed).toBeGreaterThan(w.burst / w.st.maxSpeed);
  });
});

describe('Asteroid Bomber: Bomb Drop', () => {
  const B = ABILITY.bombDrop;
  const drop = (...ids: string[]) => { const s = start('bomber', ...ids); s.ships.forEach((q, i) => put(q, i ? quiet - 400 : quiet)); expect(s.race.useAbility(s.ships[0])).toBe(true); s.race.drainEvents(); return s; };

  it('leaves a bomb behind the ship and gives it +10% top speed for 3 seconds', () => {
    const { race, ships: [b] } = start('bomber'); put(b, quiet, 5, -3);
    const top = () => (race as unknown as { topSpeed(s: Ship): number }).topSpeed(b), was = top();
    expect(race.useAbility(b)).toBe(true); expect(b.cooldown).toBe(17);
    expect(race.bombs).toHaveLength(1); expect(race.bombs[0]).toMatchObject({ owner: b, x: 5, y: -3, fuse: 3 });
    expect(race.bombs[0].progress).toBeLessThan(b.progress);
    expect(B.time).toBe(3); expect(b.abilityT).toBe(3); expect(top() / was).toBeCloseTo(1.1);
    b.abilityT = 0; expect(top()).toBeCloseTo(was);
  });
  it('goes off by itself after 3 seconds, wherever everyone is', () => {
    const { race } = drop('vex');
    expect(fuse(race, 2.9)).toEqual([]); expect(race.bombs).toHaveLength(1);
    const [e] = fuse(race, 0.2); expect(e).toMatchObject({ by: null, victims: [] }); expect(race.bombs).toHaveLength(0);
  });
  it('goes off at once when a racer runs into it: hull, speed and line gone, and anyone near is caught too', () => {
    const { race, ships: [b, vex, grokk, k7] } = drop('vex', 'grokk', 'k7'), at = race.bombs[0].progress;
    put(vex, at, 4); vex.v = 200; put(grokk, at - 30); grokk.v = 200; put(k7, at - B.blast - 20); k7.v = 200;
    const [e] = fuse(race, 1 / 60);
    expect(e.by).toBe(vex); expect(e.victims).toEqual([vex, grokk]); expect(b.abilityHits).toBe(2);
    expect(vex.v).toBeCloseTo(100); expect(vex.vx).toBeGreaterThan(60); expect(vex.st.maxHull - vex.hull).toBeCloseTo(B.damage * vex.st.damageMult);
    expect(grokk.v).toBeGreaterThan(vex.v); expect(grokk.v).toBeLessThan(200); // further out: less
    expect(k7.v).toBe(200); expect(k7.hull).toBe(k7.st.maxHull);
  });
  it('never hurts the one who dropped it, nor a ship out of phase; a raised ram shield sets it off and shrugs', () => {
    const a = drop('nyla'), at = a.race.bombs[0].progress; put(a.ships[0], at); put(a.ships[1], at); a.ships[1].abilityT = 1; expect(a.ships[1].phasing).toBe(true);
    expect(fuse(a.race, 1)).toEqual([]);
    expect(fuse(a.race, 3)[0].victims).toEqual([]); expect(a.ships[0].hull).toBe(a.ships[0].st.maxHull);
    const g = drop('grokk'); put(g.ships[1], g.race.bombs[0].progress); g.ships[1].abilityT = 5; expect(g.ships[1].ramming).toBe(true);
    const [e] = fuse(g.race, 1 / 60); expect(e.by).toBe(g.ships[1]); expect(e.victims).toEqual([]); expect(g.ships[1].hull).toBe(g.ships[1].st.maxHull);
  });
  it('blinks faster as the fuse burns, and never faster than ten a second', () => {
    let last = 0; for (let f = B.fuse; f >= 0; f -= 0.25) { const r = blinkRate(f); expect(r).toBeGreaterThanOrEqual(last); expect(r).toBeLessThan(10); last = r; }
  });
});

describe('Boost Junky', () => {
  const gate = tr.gates[3];
  const through = (id: string) => {
    const { race, ships: [sh] } = start(id); put(sh, gate.s - 2, gate.cx, gate.cy); sh.v = 240; sh.boost = 0; sh.nextGate = tr.gates.indexOf(gate);
    for (let i = 0; i < 10; i++) { race.step(1 / 120, [idleControls()]); const g = race.drainEvents().find(e => e.type === 'gate') as { gain: number; perfect: boolean; mul: number } | undefined; if (g) return { ...g, boost: sh.boost }; }
    throw new Error('missed');
  };
  it('Ring Rush: a ring fills 75% more', () => {
    const v = through('vex'), j = through('junky');
    expect(v.gain).toBeCloseTo((RING_BOOST.base + (v.perfect ? RING_BOOST.perfect : 0)) * v.mul); expect(j.perfect).toBe(v.perfect);
    expect(RING_RUSH.ring).toBe(1.75); expect(j.gain).toBeCloseTo(v.gain * 1.75); expect(j.boost).toBeCloseTo(j.gain, 2);
  });
  it('Ring Rush: the bar refills itself 75% faster, and starts after 2 seconds off the boost, not 3', () => {
    const refill = (id: string, idle: number) => { const { race, ships: [sh] } = start(id); put(sh, quiet); sh.boost = 0.2; sh.boostIdle = idle; race.step(1 / 60, [idleControls()]); return sh.boost - 0.2; };
    expect(refill('vex', 9)).toBeCloseTo(FLIGHT.boostRecharge / 60, 6); expect(refill('junky', 9)).toBeCloseTo(1.75 * FLIGHT.boostRecharge / 60, 6);
    expect(refill('junky', 1.9)).toBe(0); expect(refill('junky', 2.1)).toBeGreaterThan(0); expect(refill('vex', 2.9)).toBe(0); expect(refill('vex', 3.1)).toBeGreaterThan(0);
  });
  it('Juice Up: half a full bar back at once, no more than full; with a full bar it stays ready', () => {
    const { race, ships: [j] } = start('junky');
    j.boost = 0; expect(race.useAbility(j)).toBe(true); expect(j.boost).toBeCloseTo(0.5); expect(j.cooldown).toBe(7);
    j.boost = 1; race.drainEvents(); j.abilityT = j.cooldown = 0; expect(race.useAbility(j)).toBe(false); expect(j.abilityReady).toBe(true);
    expect(race.drainEvents().map(e => e.type)).toEqual(['abilityFail']);
    j.boost = 0.6; expect(race.useAbility(j)).toBe(true); expect(j.boost).toBe(1); expect(j.abilityReady).toBe(false);
  });
  const sip = () => {
    const { race, ships: [j] } = start('junky'), top = () => (race as unknown as { topSpeed(s: Ship): number }).topSpeed(j);
    const fly = (s: number, c = idleControls()) => { for (let i = 0; i < Math.round(s * 60); i++) { const v = j.v; put(j, quiet); j.v = v; j.grace = 1; race.step(1 / 60, [c]); } };
    return { race, j, top, fly };
  };
  it('Juice Up: 20% faster, wearing off evenly to 5% over 5 seconds, boosting or not, and only then does its cooldown start', () => {
    const { race, j, top, fly } = sip();
    const was = top(); j.boosting = true; const boosted = top(); j.boosting = false; j.boost = 0;
    expect(race.useAbility(j)).toBe(true); expect(j.abilityT).toBe(5); expect(top() / was).toBeCloseTo(1.2); j.boosting = true; expect(top() / boosted).toBeCloseTo(1.2);
    fly(2.5); expect(top() / was).toBeCloseTo(1.125); fly(2.45); expect(top() / was).toBeCloseTo(1.0515, 3); fly(0.1); expect(j.abilityT).toBe(0); expect(j.juice).toBe(0); expect(top()).toBeCloseTo(was);
    expect(j.cooldown).toBeGreaterThan(6.8); fly(7); expect(j.abilityReady).toBe(true);
  });
  it('Juice Up: the speed is there within half a second', () => {
    const { race, j, fly } = sip(), go = { ...idleControls(), throttle: 1 };
    fly(12, go); j.boost = 0; const was = j.v; expect(race.useAbility(j)).toBe(true); fly(0.5, go); expect(j.v / was).toBeGreaterThan(1.17); expect(j.v / was).toBeLessThan(1.2);
  });
  it('a trick on a Juice Up is faster by as much again as the bottle gives when the spin starts: at +13%, 13% more', () => {
    const speed = (wait: number | null, id = 'junky') => { // what the trick is worth, a share of the stock top speed
      const { race, ships: [sh] } = start(id); if (wait !== null) { sh.boost = 0; race.useAbility(sh); sh.abilityT = wait; }
      put(sh, quiet); sh.combo = 1; sh.comboTime = race.time; sh.v = 300; race.drainEvents();
      race.step(1 / 600, [{ ...idleControls(), throttle: 1, reserve: true }]);
      const e = race.drainEvents().find(x => x.type === 'trick') as { speed: number }; expect(sh.trickT).toBeCloseTo(TRICK.time); return { e: e.speed, sh, race };
    };
    expect(speed(null).e).toBeCloseTo(0.07); expect(speed(null, 'bomber').e).toBeCloseTo(0.07); expect(speed(3, 'bomber').e).toBeCloseTo(0.07);
    expect(speed(5).e).toBeCloseTo(0.07 + 0.2, 2); const t13 = (0.13 - 0.05) / 0.15 * 5; expect(speed(t13).e).toBeCloseTo(0.07 + 0.13, 2); expect(speed(0.01).e).toBeCloseTo(0.07 + 0.05, 2);
    // it stays what it was for all of the spin, though the bottle runs out; the next one without a bottle is a plain one
    const { sh, race } = speed(0.1); const first = sh.trickSpeed; for (let i = 0; i < 12; i++) { put(sh, quiet); race.step(1 / 60, [idleControls()]); } expect(sh.abilityT).toBe(0); expect(sh.trickT).toBeGreaterThan(0); expect(sh.trickSpeed).toBe(first);
    sh.startTrick(1); expect(sh.trickSpeed).toBeCloseTo(0.07);
  });
});

describe('as rivals', () => {
  it('the AI flies both to the finish and uses what they have', () => {
    const race = new Race(tr, 1), defs = ['bomber', 'junky', 'vex', 'k7'].map(racerById), used = new Map<string, number>(); let bombs = 0, caught = 0;
    const pilots = defs.map((r: RacerDef, i) => new AiPilot(race.addShip(r, shipStats(r), false), 40 + i));
    for (let i = 0; i < 60 * 150 && race.ships.some(s => !s.finished); i++) {
      race.step(1 / 60, pilots.map(p => p.update(race, 1 / 60)));
      for (const e of race.drainEvents()) { if (e.type === 'ability') used.set(e.ability, (used.get(e.ability) ?? 0) + 1); if (e.type === 'bomb') { bombs++; caught += e.victims.length; expect(e.victims).not.toContain(e.bomb.owner); } }
    }
    expect(race.ships.every(s => s.finished)).toBe(true);
    expect(used.get('bombDrop')).toBeGreaterThan(0); expect(used.get('juiceUp')).toBeGreaterThan(0); expect(bombs).toBe(used.get('bombDrop')); expect(caught).toBeGreaterThanOrEqual(0);
  });
});

describe('their pilots', () => {
  beforeAll(() => {
    const ctx: object = new Proxy({}, {
      get: (t: Record<string | symbol, unknown>, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 100 }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => ctx),
      set: (t: Record<string | symbol, unknown>, k, v) => { t[k] = v; return true; },
    });
    (globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  });
  it('one eye in the middle of an alien\'s face; a goblin half Vex\'s height, two eyes and two long ears', () => {
    const tall = (g: THREE.Object3D) => { g.updateMatrixWorld(true); return new THREE.Box3().setFromObject(g).max.y; };
    const o = character(OGGO), f = character(FIZZ), v = character(VEX), of = rigOf(o).face!, ff = rigOf(f).face!;
    expect(of.lids).toHaveLength(1); expect(of.eyes).toHaveLength(1); expect(Math.abs(of.eyes![0].parent!.position.x)).toBeLessThan(0.005);
    expect(ff.lids).toHaveLength(2); expect(ff.ears).toHaveLength(2);
    expect(tall(f) / tall(v)).toBeGreaterThan(0.45); expect(tall(f) / tall(v)).toBeLessThan(0.7); expect(tall(o)).toBeGreaterThan(tall(v) * 0.92);
    expect(rigOf(f).manner).toBe('twitchy'); expect(rigOf(o).manner).toBe('heavy');
  });
  it('move from their rest pose without drifting, the same for the same times', () => {
    for (const look of [OGGO, FIZZ]) {
      const pose = (g: THREE.Object3D) => { const r = rigOf(g); return [r.hips, r.spine, r.head, r.shL, r.shR, r.elL, r.elR].flatMap(j => [j.rotation.x, j.rotation.y, j.rotation.z, j.position.y]); };
      const a = character(look), b = character(look);
      for (let t = 0; t < 20; t += 1 / 15) animateCharacter(a, t, { talk: 0.6 });
      for (let t = 0; t < 20; t += 1 / 15) animateCharacter(b, t, { talk: 0.6 });
      expect(pose(a)).toEqual(pose(b)); expect(pose(a).every(n => Number.isFinite(n) && Math.abs(n) < 4)).toBe(true);
      restPose(a); restPose(b); expect(pose(a)).toEqual(pose(b));
    }
  });
});
