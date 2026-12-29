import { describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACK01 } from '../src/data/track01';
import { Race, idleControls, ABILITY, FLIGHT, SALVAGE_SPEED, type Controls, type Ship } from '../src/game/race';
import { RACERS, type RacerDef } from '../src/data/racers';
import { shipStats } from '../src/game/stats';

const track = new Track(TRACK01);
const racer = (id: string): RacerDef => RACERS.find(r => r.id === id)!;
const ctl = (o: Partial<Controls> = {}): Controls => ({ ...idleControls(), ...o });

/** a race already past the countdown, with the given racers on the grid */
function startRace(...ids: string[]) {
  const race = new Race(track, 3);
  const ships = ids.map((id, i) => race.addShip(racer(id), shipStats(racer(id)), i === 0));
  race.countdown = 0.01;
  race.step(0.02, ships.map(() => idleControls()));
  expect(race.phase).toBe('racing');
  race.drainEvents();
  return { race, ships };
}
const types = (race: Race) => race.drainEvents().map(e => e.type);
/** hold everyone still at a spot so a test controls the geometry */
function park(sh: Ship, progress: number, x = 0, y = 0) {
  sh.progress = progress; sh.x = x; sh.y = y; sh.v = 0; sh.resetHeading();
}
/** a spot between two gates with no debris, salvage or boost pad close by */
function quietSpot() {
  for (let i = 2; i < track.gates.length - 1; i++) {
    const m = (track.gates[i].s + track.gates[i + 1].s) / 2;
    if (!track.obstacles.some(o => Math.abs(o.s - m) < 40) && !track.pickups.some(p => Math.abs(p.s - m) < 40)) return m;
  }
  return 0;
}

describe('abilities', () => {
  it('fire twice per lap, whenever you like, and refill on the next lap', () => {
    const { race, ships: [nyla] } = startRace('nyla');
    expect(nyla.abilityReady).toBe(true); expect(nyla.abilityLeft).toBe(2);
    race.step(1 / 60, [ctl({ perk: true })]);
    expect(types(race)).toContain('ability');
    expect(nyla.phasing).toBe(true);
    expect(nyla.abilityReady).toBe(false);
    // holding or re-pressing the button does nothing while the first one is still running: no charge is wasted
    race.step(1 / 60, [ctl({ perk: false })]);
    race.step(1 / 60, [ctl({ perk: true })]);
    expect(nyla.abilityUses).toBe(1);
    // the effect runs out
    for (let i = 0; i < 60 * (ABILITY.phaseDash.time + 0.2); i++) race.step(1 / 60, [ctl()]);
    expect(nyla.phasing).toBe(false);
    // the second one, right after it if you like; then the lap's are gone
    expect(nyla.abilityReady).toBe(true); expect(nyla.abilityLeft).toBe(1);
    race.step(1 / 60, [ctl({ perk: true })]);
    expect(nyla.abilityUses).toBe(2);
    for (let i = 0; i < 60 * (ABILITY.phaseDash.time + 0.2); i++) race.step(1 / 60, [ctl()]);
    expect(nyla.abilityLeft).toBe(0); expect(nyla.abilityReady).toBe(false);
    race.step(1 / 60, [ctl({ perk: true })]);
    expect(nyla.abilityUses).toBe(2);
    // next lap: both back (one left over doesn't add a third)
    nyla.lap++;
    expect(nyla.abilityLeft).toBe(2); expect(nyla.abilityReady).toBe(true);
    race.step(1 / 60, [ctl()]);
    race.step(1 / 60, [ctl({ perk: true })]);
    expect(nyla.abilityUses).toBe(3);
    nyla.lap++; expect(nyla.abilityLeft).toBe(2);
  });

  it('Tow Hook needs a rival ahead and is not used up without one', () => {
    const { race, ships: [vex, other] } = startRace('vex', 'grokk');
    park(vex, 1000); park(other, 900); // rival behind: nothing to hook
    expect(race.useAbility(vex)).toBe(false);
    expect(types(race)).toEqual(['abilityFail']);
    expect(vex.abilityReady).toBe(true);
    // rival 200 ahead: hooked, reeled in faster than flying alone, then slung past
    park(other, 1200);
    expect(race.useAbility(vex)).toBe(true);
    expect(vex.hookTarget).toBe(other);
    vex.v = other.v = 200;
    let slung = false;
    for (let i = 0; i < 60 * 3 && !slung; i++) {
      race.step(1 / 60, [ctl({ throttle: 1 }), ctl({ throttle: 1 })]);
      slung = types(race).includes('hookSling');
    }
    expect(slung).toBe(true);
    expect(vex.hookTarget).toBe(null);
    expect(vex.v).toBeGreaterThan(other.v);
  });

  it('EMP Pulse jams nearby rivals and shuts off their boost; a phasing ship is immune', () => {
    const { race, ships: [k7, a, b, far] } = startRace('k7', 'vex', 'nyla', 'grokk');
    park(k7, 2000); park(a, 2100); park(b, 1950, 20); park(far, 2000 + ABILITY.empPulse.range + 200);
    a.boost = b.boost = 1;
    expect(race.useAbility(b)).toBe(true); // Nyla phases out first
    expect(race.useAbility(k7)).toBe(true);
    expect(a.jammed).toBeGreaterThan(0);
    expect(a.boost).toBeCloseTo(ABILITY.empPulse.boostKeep);
    expect(b.jammed).toBe(0);
    expect(far.jammed).toBe(0);
    expect(k7.abilityHits).toBe(1); // mastery counts each rival jammed
    race.step(1 / 60, [ctl(), ctl({ throttle: 1, boost: true }), ctl(), ctl()]);
    expect(a.boosting).toBe(false);
    // the jam wears off
    for (let i = 0; i < 60 * (ABILITY.empPulse.jam + 0.1); i++) race.step(1 / 60, [ctl(), ctl(), ctl(), ctl()]);
    race.step(1 / 60, [ctl(), ctl({ throttle: 1, boost: true }), ctl(), ctl()]);
    expect(a.boosting).toBe(true);
  });

  it('a ship just jammed shrugs off the next EMP for a while, and a pulse nobody would feel is not used up', () => {
    const { race, ships: [k7, a] } = startRace('k7', 'vex');
    const E = ABILITY.empPulse, hold = (secs: number) => { for (let i = 0; i < 60 * secs; i++) { park(k7, 2000); park(a, 2100); race.step(1 / 60, [ctl(), ctl()]); } };
    park(k7, 2000); park(a, 2100);
    expect(race.useAbility(k7)).toBe(true); expect(a.jammed).toBeGreaterThan(0);
    // a double press: the second charge waits
    expect(race.useAbility(k7)).toBe(false); expect(k7.abilityUses).toBe(1);
    hold(E.jam + 1);
    expect(a.jammed).toBeLessThanOrEqual(0);
    expect(race.useAbility(k7)).toBe(false); expect(types(race)).toContain('abilityFail'); expect(k7.abilityLeft).toBeGreaterThan(0);
    hold(E.shrug);
    expect(race.useAbility(k7)).toBe(true); expect(a.jammed).toBeGreaterThan(0);
  });

  it('Phase Dash flies through debris; Ram Charge smashes it', () => {
    const o = track.obstacles.find(o => !o.hidden && !o.pulse && o.r > 6 && o.s > 500)!;
    const [ox, oy] = track.obstaclePos(o, 0);
    for (const [id, expectHit] of [['nyla', false], ['grokk', false], ['vex', true]] as const) {
      const { race, ships: [sh] } = startRace(id);
      park(sh, o.s, ox, oy);
      if (id !== 'vex') expect(race.useAbility(sh)).toBe(true);
      park(sh, o.s, ox, oy);
      const hullBefore = sh.hull;
      race.step(1 / 60, [ctl()]);
      const ev = race.drainEvents().filter(e => e.type === 'hit');
      expect(sh.hits > 0).toBe(expectHit);
      if (id === 'nyla') { expect(ev).toHaveLength(0); expect(sh.abilityHits).toBe(1); } // phased through: counts for mastery
      if (id === 'grokk') { expect(ev.some(e => e.type === 'hit' && e.smashed)).toBe(true); expect(sh.hull).toBe(hullBefore); expect(sh.abilityHits).toBe(1); expect(sh.smashCount).toBe(1); }
      if (id === 'vex') expect(sh.abilityHits).toBe(0);
    }
  });
});

describe('flying rewards', () => {
  it('chains near misses into a combo that pays more each time; a hit breaks it', () => {
    const { race, ships: [sh] } = startRace('vex');
    // obstacles with nothing else close by, so each pass is a clean near miss
    const lonely = track.obstacles.filter(o => !o.hidden && !o.pulse && o.s > 300 &&
      !track.obstacles.some(p => p !== o && Math.abs(p.s - o.s) < 18)).slice(0, 4);
    expect(lonely.length).toBe(4);
    const collide = (sh: Ship) => (race as unknown as { collideDebris(s: Ship): void }).collideDebris(sh);
    const pays: number[] = [], kicks: number[] = [];
    for (const o of lonely.slice(0, 3)) {
      const [ox, oy] = track.obstaclePos(o, race.time);
      park(sh, o.s, ox + Race.reach(o) + FLIGHT.nearMissMargin / 2, oy); sh.v = 200;
      collide(sh);
      for (const e of race.drainEvents()) if (e.type === 'nearMiss') { pays.push(e.credits); kicks.push(e.kick); expect(sh.v).toBeCloseTo(200 + e.kick); }
      race.time += 0.5;
    }
    expect(pays).toEqual([1, 2, 3].map(n => n * FLIGHT.nearMissCredits));
    // each near miss is also a burst of speed, bigger up the combo: 25 % of top speed at once, 27 %, 29 % (or as much of it
    // as takes the ship that far over its top speed), and a share that lasts
    const F = FLIGHT, base = [1, 2, 3].map(c => Race.burstKick(sh, c));
    [0.31, 0.33, 0.35].forEach((k, i) => { expect(Race.rush(sh, i + 1)).toBeCloseTo(sh.st.maxSpeed * k); expect(kicks[i]).toBeCloseTo(Math.min(200 + sh.st.maxSpeed * k, sh.st.maxSpeed * (1 + k)) - 200); });
    expect(sh.burst).toBeCloseTo(Math.min(sh.st.maxSpeed * F.burstCap, base[0] + base[1] + base[2]));
    expect(sh.combo).toBe(3);
    expect(sh.styleCredits).toBe(6 * FLIGHT.nearMissCredits);
    // fly straight into the next one: the chain breaks
    const o = lonely[3];
    const [ox, oy] = track.obstaclePos(o, race.time);
    park(sh, o.s, ox, oy); sh.v = 200;
    collide(sh);
    expect(sh.hits).toBe(1);
    expect(sh.combo).toBe(0);
    expect(sh.bestCombo).toBe(3);
    expect(sh.burst).toBe(0); // and the burst with it
  });

  it('a near miss is a burst worth a share of top speed, more for a slower ship', () => {
    const { ships } = startRace('nyla', 'k7', 'vex', 'grokk');
    const share = ships.map(sh => Race.burstKick(sh, 1) / sh.st.maxSpeed);
    // the Pink Phantom, the fastest, gets the base share; each slower ship more, the Iron Hauler most
    expect(share[0]).toBeCloseTo(FLIGHT.burstKick);
    for (let i = 1; i < 4; i++) expect(share[i]).toBeGreaterThan(share[i - 1]);
    expect(share[3] / share[0]).toBeGreaterThan(1.4);
    expect(share[3] / share[0]).toBeLessThanOrEqual(FLIGHT.burstSlowMax);
    // in units/s too: a near miss moves the Hauler on more than it moves the Phantom
    expect(Race.burstKick(ships[3], 1)).toBeGreaterThan(Race.burstKick(ships[0], 1));
  });

  it('the burst holds while the combo is alive and fades once it ends', () => {
    const { race, ships: [sh] } = startRace('vex');
    const at = quietSpot(); expect(at).toBeGreaterThan(0);
    sh.lap = 0; sh.nextGate = track.gates.findIndex(g => g.s > at);
    const fly = (s: number) => { for (let i = 0; i < s * 60; i++) { park(sh, at); race.step(1 / 60, [ctl({ throttle: 1 })]); race.drainEvents(); } };
    sh.combo = 2; sh.comboTime = race.time; sh.burst = 30;
    fly(FLIGHT.comboWindow - 0.1);
    expect(sh.burst).toBeGreaterThan(30 * Math.exp(-FLIGHT.burstHold * FLIGHT.comboWindow) - 0.5); // still most of it
    fly(2);
    expect(sh.burst).toBeLessThan(30 * 0.15); // the combo is over: gone within a couple of seconds
  });
});

describe('salvage speed', () => {
  it('each pod carried adds top speed, up to 20; a hull breach spills some', () => {
    expect(SALVAGE_SPEED.max * SALVAGE_SPEED.per).toBeCloseTo(0.2);
    const { race, ships: [sh] } = startRace('vex');
    const collect = (s: Ship) => (race as unknown as { collectPickups(s: Ship): void }).collectPickups(s);
    const pods = track.pickups.filter(p => p.kind === 'salvage').slice(0, SALVAGE_SPEED.max + 2);
    expect(pods.length).toBe(SALVAGE_SPEED.max + 2);
    const faster: boolean[] = [];
    for (const p of pods) {
      park(sh, p.s, p.x, p.y); collect(sh);
      for (const e of race.drainEvents()) if (e.type === 'pickup') faster.push(!!e.faster);
    }
    expect(sh.salvage).toBe(pods.length);
    expect(sh.podStack).toBe(SALVAGE_SPEED.max);
    expect(faster).toEqual(pods.map((_, i) => i < SALVAGE_SPEED.max));
    // the top speed: a ship a little over its stock top speed still gains with a full stack, and loses without one
    const at = quietSpot(); sh.lap = 0; sh.nextGate = track.gates.findIndex(g => g.s > at);
    const over = sh.st.maxSpeed * (1 + SALVAGE_SPEED.per * SALVAGE_SPEED.max * 0.5);
    const after = () => { park(sh, at); sh.v = over; race.step(1 / 60, [ctl({ throttle: 1 })]); race.drainEvents(); return sh.v; };
    expect(after()).toBeGreaterThan(over);
    const keep = sh.podStack; sh.podStack = 0;
    expect(after()).toBeLessThan(over);
    sh.podStack = keep;
    // a breach spills nearly half: 45% with the Scrap Comet's armour of 6
    sh.hull = 0; park(sh, at);
    race.step(1 / 60, [ctl({ throttle: 1 })]);
    const breach = race.drainEvents().find(e => e.type === 'destroyed');
    expect(breach).toMatchObject({ spilled: 9 });
    expect(sh.podStack).toBe(SALVAGE_SPEED.max - 9);
    expect(sh.burst).toBe(0);
  });

  it('lets the ship turn freely off the racing line and eases the nose back when the stick is let go', () => {
    const { race, ships: [sh] } = startRace('vex');
    park(sh, 200); sh.v = 250;
    for (let i = 0; i < 40; i++) race.step(1 / 60, [ctl({ throttle: 1, steerX: 1 })]);
    expect(Math.abs(sh.yaw)).toBeGreaterThan(0.3);
    expect(Math.abs(sh.x)).toBeGreaterThan(15);
    for (let i = 0; i < 120; i++) race.step(1 / 60, [ctl({ throttle: 1 })]);
    expect(Math.abs(sh.yaw)).toBeLessThan(0.12);
    // hold the turn: the flight-zone edge keeps the ship inside the tube
    for (let i = 0; i < 60 * 4; i++) {
      race.step(1 / 60, [ctl({ throttle: 1, steerX: 1, steerY: 0.6 })]);
      expect(Math.hypot(sh.x, sh.y)).toBeLessThanOrEqual(track.def.radius);
      if (sh.respawn > 0) break;
    }
  });
});

describe('boost', () => {
  it('needs a little charge to start, runs the bar dry once started, and reports a press on an empty bar', () => {
    const { race, ships: [sh] } = startRace('vex');
    // held in place between two gates with no debris close by, so only the boost rules change the bar
    let at = 0;
    for (let i = 2; i < track.gates.length - 1 && !at; i++) {
      const m = (track.gates[i].s + track.gates[i + 1].s) / 2;
      if (!track.obstacles.some(o => Math.abs(o.s - m) < 40) && !track.pickups.some(p => p.kind === 'boostPad' && Math.abs(p.s - m) < 40)) at = m;
    }
    expect(at).toBeGreaterThan(0);
    sh.lap = 0; sh.nextGate = track.gates.findIndex(g => g.s > at);
    const step = (boost: boolean) => { park(sh, at); race.step(1 / 60, [ctl({ throttle: 1, boost })]); return types(race); };
    sh.boost = FLIGHT.boostMinStart * 0.5;
    const ev = [...step(true), ...step(true), ...step(true)];
    expect(sh.boosting).toBe(false);
    expect(ev.filter(t => t === 'boostEmpty')).toHaveLength(1); // once per press, not every frame
    step(false);
    sh.boost = FLIGHT.boostMinStart + 0.02;
    step(true);
    expect(sh.boosting).toBe(true);
    // once started it keeps going below the start threshold, until the bar is empty
    let n = 0;
    while (sh.boosting && n++ < 600) step(true);
    expect(sh.boost).toBeLessThan(0.01);
    expect(n).toBeGreaterThan(5);
    // let go, and after a pause it recharges by itself
    const left = sh.boost;
    for (let i = 0; i < FLIGHT.boostWait * 60; i++) step(false);
    expect(sh.boost).toBeCloseTo(left, 2);
    for (let i = 0; i < 60; i++) step(false);
    expect(sh.boost).toBeGreaterThan(FLIGHT.boostRecharge * 0.95);
    expect(sh.boost).toBeLessThan(FLIGHT.boostRecharge + 0.012);
  });
});
