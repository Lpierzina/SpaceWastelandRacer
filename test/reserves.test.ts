import { describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACK01 } from '../src/data/track01';
import { Race, idleControls, FLIGHT, LAST_PLACE, TRICK, type Controls, type Ship } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { QUICK_RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { FLAG, encodeState } from '../src/net/protocol';
import { RemoteShips } from '../src/net/remote';

const track = new Track(TRACK01), DT = 1 / 120;
const racer = (id: string) => QUICK_RACERS.find(r => r.id === id)!;
const ctl = (o: Partial<Controls> = {}): Controls => ({ ...idleControls(), throttle: 1, ...o });
/** a race under way; the first racer is the player */
function start(...ids: string[]) {
  const race = new Race(track, 3), ships = ids.map((id, i) => race.addShip(racer(id), shipStats(racer(id)), i === 0));
  race.countdown = 0.01; race.step(0.02, ships.map(() => idleControls()));
  const next = track.gates.findIndex(g => g.s > quiet);
  for (const s of ships) { hold(s); s.nextGate = next; s.lastGateProgress = quiet - 1; } // (past the gates before it, without their boost)
  race.drainEvents();
  return { race, ships };
}
/** held in the middle of a quiet stretch, so nothing but the controls changes its bars */
const quiet = (() => {
  for (let i = 2; i < track.gates.length - 1; i++) {
    const m = (track.gates[i].s + track.gates[i + 1].s) / 2;
    if (!track.obstacles.some(o => Math.abs(o.s - m) < 40) && !track.pickups.some(p => Math.abs(p.s - m) < 40)) return m;
  }
  throw new Error('no quiet spot');
})();
const hold = (sh: Ship) => { sh.progress = quiet; sh.x = sh.y = sh.vx = sh.vy = 0; sh.resetHeading(); };
const fly = (race: Race, sh: Ship, c: Partial<Controls>, s: number, each?: () => void) => { for (let i = 0; i < Math.round(s / DT); i++) { hold(sh); race.step(DT, race.ships.map(o => (o === sh ? ctl(c) : idleControls()))); each?.(); } };
/** a near miss this moment, without the rock */
const miss = (race: Race, sh: Ship) => { sh.combo = 1; sh.comboTime = race.time; };

describe('Reserves: a second boost that never comes back (1.43.0)', () => {
  it('start full, and nothing in the race fills them: not time, the lap line, a wreck, rings or pads', () => {
    const { race, ships: [s] } = start('vex');
    expect(s.reserve).toBe(1);
    fly(race, s, { reserve: true }, 1); const left = s.reserve; expect(left).toBeLessThan(0.95);
    fly(race, s, {}, 8); expect(s.reserve).toBe(left);
    const pilot = new AiPilot(s, 3); let min = left;
    for (let i = 0; i < 120 * 60; i++) { const c = pilot.update(race, DT); race.step(DT, [{ ...c, reserve: false }]); expect(s.reserve).toBe(min); min = s.reserve; }
    expect(s.lap).toBeGreaterThan(0);
  });

  it('a full bar lasts exactly as long as a full boost, for every ship', () => {
    for (const r of QUICK_RACERS) {
      const time = (what: 'boost' | 'reserve') => { const { race, ships: [s] } = start(r.id); let n = 0; s.boost = 1; fly(race, s, { [what]: true }, 1); const v = 1 - s[what]; expect(v).toBeGreaterThan(0.05); while (s[what] > 0.01 && n++ < 60) fly(race, s, { [what]: true }, 0.25); return [v, n]; };
      expect(time('reserve')[0]).toBeCloseTo(time('boost')[0], 6); expect(time('reserve')[1]).toBe(time('boost')[1]);
    }
  });

  it('are 12% faster than the boost, and 1.5% more for every point of it', () => {
    for (const r of QUICK_RACERS) {
      const st = shipStats(r), { race, ships: [s] } = start(r.id);
      expect(st.reservePower).toBeCloseTo(0.12 + 0.015 * r.stats.boost, 9);
      const top = (c: Partial<Controls>) => { s.boost = s.reserve = 1; fly(race, s, c, 0.05); return (race as unknown as { topSpeed(s: Ship): number }).topSpeed(s); };
      const plain = top({}), boost = top({ boost: true }), res = top({ reserve: true });
      expect(boost / plain).toBeCloseTo(1 + st.boostPower, 6); expect((res - boost) / plain).toBeCloseTo(st.reservePower, 6);
    }
  });

  it('never burn together with the boost: they take over while held, and hand back when let go', () => {
    const { race, ships: [s] } = start('vex'); s.boost = 1;
    fly(race, s, { boost: true }, 0.5); expect(s.boosting).toBe(true); expect(s.onReserves).toBe(false); expect(s.reserve).toBe(1);
    const b = s.boost;
    fly(race, s, { boost: true, reserve: true }, 0.5, () => { expect(s.onReserves).toBe(true); expect(s.boosting).toBe(true); expect(s.boost).toBe(b); });
    const r = s.reserve; expect(r).toBeLessThan(1);
    fly(race, s, { boost: true }, 0.25); expect(s.onReserves).toBe(false); expect(s.reserve).toBe(r); expect(s.boost).toBeLessThan(b);
    // with a dry boost they still burn, and the boost may refill behind them
    s.boost = 0; s.boostIdle = FLIGHT.boostWait; fly(race, s, { reserve: true }, 0.5); expect(s.boost).toBeGreaterThan(0);
  });

  it('any drop can be used, an empty one says so once a press, a jam stops them, and last place burns them slower too', () => {
    const { race, ships: [s, o] } = start('vex', 'k7');
    s.reserve = 0.03; fly(race, s, { reserve: true }, 0.05); expect(s.onReserves).toBe(true);
    fly(race, s, { reserve: true }, 1); expect(s.reserve).toBeLessThan(0.006); expect(s.boosting).toBe(false);
    race.drainEvents(); fly(race, s, {}, 0.05); fly(race, s, { reserve: true }, 0.3);
    expect(race.drainEvents().filter(e => e.type === 'reserveEmpty')).toHaveLength(1);
    s.reserve = 1; s.jammed = 1; fly(race, s, { reserve: true }, 0.2); expect(s.onReserves).toBe(false); expect(s.reserve).toBe(1); s.jammed = 0;
    const burn = (ahead: number) => { s.reserve = 1; for (let i = 0; i < 60; i++) { hold(s); o.progress = s.progress + ahead; o.x = 30; race.step(DT, [ctl({ reserve: true }), idleControls()]); } return 1 - s.reserve; };
    burn(-900); const lead = burn(-900); burn(900); expect(burn(900) / lead).toBeCloseTo(LAST_PLACE.burn, 2);
  });
});

describe('tricks: a near miss, then Reserves (1.43.0)', () => {
  it('spin half a second, 7% faster, for 5% of boost, and burn the Reserves all the way round', () => {
    const { race, ships: [s] } = start('grokk'); s.boost = 0.4; s.boostIdle = 0; fly(race, s, {}, 0.1); race.drainEvents();
    miss(race, s); expect(s.trickOpen(race.time)).toBe(true);
    const v = s.v; fly(race, s, { reserve: true }, DT);
    const e = race.drainEvents().find(x => x.type === 'trick'); expect(e).toMatchObject({ boost: TRICK.boost });
    expect(s.boost).toBeCloseTo(0.45, 6); expect(s.v - v).toBeGreaterThan(s.st.maxSpeed * TRICK.speed * 0.99);
    expect(s.trickT).toBeCloseTo(TRICK.time, 2); expect(s.tricks).toBe(1);
    // let go at once: it finishes the spin on the Reserves
    let spun = 0; fly(race, s, {}, 1, () => { if (s.onReserves) spun += DT; });
    expect(spun).toBeCloseTo(TRICK.time, 1); expect(s.trickT).toBe(0); expect(s.onReserves).toBe(false);
  });

  it('the 7% comes on top of the near miss and the Reserves, and goes with the spin', () => {
    const run = (trick: boolean) => { const { race, ships: [s] } = start('vex'); fly(race, s, { reserve: true }, 3); if (trick) { fly(race, s, {}, DT); } miss(race, s); fly(race, s, { reserve: true }, 0.4); return { v: s.v, s, race }; };
    const a = run(true), b = run(false); expect(a.s.tricks).toBe(1); expect(b.s.tricks).toBe(0); // (held since before the near miss: no fresh press, no trick)
    expect(a.v - b.v).toBeGreaterThan(b.s.st.maxSpeed * 0.05);
    fly(a.race, a.s, { reserve: true }, 3); fly(b.race, b.s, { reserve: true }, 3); expect(Math.abs(a.s.v - b.s.v)).toBeLessThan(1);
  });

  it('one for each near miss, only while its rush lasts, and never without Reserves or in a jam', () => {
    const { race, ships: [s] } = start('vex'); const tap = () => { fly(race, s, {}, 0.02); fly(race, s, { reserve: true }, 0.02); return s.tricks; };
    expect(tap()).toBe(0); // no near miss
    miss(race, s); expect(tap()).toBe(1); expect(tap()).toBe(1); // the same one twice
    fly(race, s, {}, 1); miss(race, s); expect(tap()).toBe(2);
    miss(race, s); fly(race, s, {}, FLIGHT.rushTime + 0.05); expect(tap()).toBe(2); // too late
    miss(race, s); s.jammed = 0.5; expect(tap()).toBe(2); s.jammed = 0;
    miss(race, s); s.reserve = 0; expect(tap()).toBe(2);
  });

  it('a full boost takes no more, and the spin follows the stick, or turns the other way from last time', () => {
    const { race, ships: [s] } = start('vex'); s.boost = 1; miss(race, s); fly(race, s, { reserve: true, steerX: -1 }, DT);
    expect(s.boost).toBe(1); expect(s.trickDir).toBe(-1); expect(race.drainEvents().find(e => e.type === 'trick')).toMatchObject({ boost: 0 });
    fly(race, s, {}, 1); miss(race, s); fly(race, s, { reserve: true }, DT); expect(s.trickDir).toBe(1);
  });
});

describe('Reserves and tricks: rivals and online', () => {
  it('rivals spend nearly all of theirs over the race, some of it on tricks, and keep some for the last lap', () => {
    const race = new Race(track, 3), ids = QUICK_RACERS.map(r => r.id);
    ids.forEach(id => race.addShip(racer(id), shipStats(racer(id)), false));
    const pilots = race.ships.map(s => new AiPilot(s, 11)); let atLast: number[] = [];
    race.countdown = 0; for (let i = 0; i < 120 * 260 && !race.ships.every(s => s.finished); i++) { race.step(DT, pilots.map(p => p.update(race, DT))); for (const s of race.ships) if (s.lap === 2) atLast[s.id] ??= s.reserve; }
    atLast = atLast.filter(x => x !== undefined);
    expect(race.ships.every(s => s.finished)).toBe(true);
    for (const s of race.ships) expect(s.reserve).toBeLessThan(0.25);
    expect(atLast.reduce((a, b) => a + b, 0) / atLast.length).toBeGreaterThan(0.12);
    expect(race.ships.reduce((n, s) => n + s.tricks, 0)).toBeGreaterThan(3);
  });

  it('others see your Reserves and your spin online, and a lap gives the ship they see its charge back', () => {
    const { race, ships: [s] } = start('nyla'); miss(race, s); fly(race, s, { reserve: true }, 0.1);
    const f = encodeState(s).f; expect(f & FLAG.boost).toBeTruthy(); expect(f & FLAG.reserves).toBeTruthy(); expect(f & FLAG.trick).toBeTruthy();
    const far = start('nyla').ships[0], net = new RemoteShips(); far.remote = true;
    const see = (t: number, o: object) => { net.push('a', t, { id: 'a', k: 0, ...encodeState(s), ...o }); net.apply(far, 'a', t); };
    see(1000, {}); expect(far.boosting && far.onReserves).toBe(true); expect(far.tricks).toBe(1); expect(far.trickT).toBe(TRICK.time);
    see(1050, {}); expect(far.tricks).toBe(1); // still the same spin
    see(1700, { f: 0 }); see(1800, { f: FLAG.phasing }); expect(far.charges).toBe(2); see(1850, { f: FLAG.phasing }); expect(far.charges).toBe(2);
    see(3000, { f: 0, l: 1 }); expect(far.charges).toBe(3); expect(far.lap).toBe(1);
  });
});
