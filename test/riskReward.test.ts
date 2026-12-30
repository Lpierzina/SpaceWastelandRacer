import { describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACKS } from '../src/data/tracks';
import { ABILITY, CHARGES, BOOST_PAD, FLIGHT, GATE_MISS, GHOST_LINE, RING_BOOST, Race, SALVAGE_SPEED, SLIPSTREAM, idleControls, steerToward, type Ship } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { QUICK_RACERS, RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';

const racer = (id: string) => QUICK_RACERS.find(r => r.id === id)!;
const tracks = new Map<string, Track>();
const track = (id: string) => { if (!tracks.has(id)) tracks.set(id, new Track(TRACKS.find(t => t.id === id)!)); return tracks.get(id)!; };
function start(tr: Track, ...ids: string[]) {
  const race = new Race(tr, 3), ships = ids.map((id, i) => race.addShip(racer(id), shipStats(racer(id)), i === 0));
  race.countdown = 0.01; race.step(0.02, ships.map(() => idleControls())); race.drainEvents();
  return { race, ships };
}
const put = (tr: Track, sh: Ship, s: number, x = 0, y = 0) => { sh.progress = s; sh.x = x; sh.y = y; sh.resetHeading(); sh.nextGate = Math.max(0, tr.gates.findIndex(g => g.s > s)); };
const collide = (race: Race, sh: Ship) => (race as unknown as { collideDebris(s: Ship): void }).collideDebris(sh);

describe('salvage at stake (1.29.0, gentler since 1.30.0)', () => {
  const tr = track('track01');
  const rock = tr.obstacles.find(o => !o.hidden && !o.pulse && !o.massive && o.r > 6 && o.s > 500 && !tr.obstacles.some(p => p !== o && Math.abs(p.s - o.s) < 18))!;
  /** meet the rock `off` contact distances from its centre, with 14 pods aboard */
  const meet = (id: string, off: number, prep?: (race: Race, sh: Ship) => void) => {
    const { race, ships: [sh] } = start(tr, id), [ox, oy] = tr.obstaclePos(rock, race.time);
    put(tr, sh, rock.s, ox + Race.reach(rock) * off, oy); sh.v = 200; sh.podStack = 14; prep?.(race, sh); race.drainEvents();
    collide(race, sh);
    return { sh, hit: race.drainEvents().find(e => e.type === 'hit') as { smashed: boolean; scrape?: boolean; spilled?: number } | undefined };
  };

  it('a crash spills half the pods, 5% less for each point of armour above 5 and 5% more for each below (1.37.0), and says how many; an Echo Drone never loses more than 5', () => {
    const crash = (id: string, pods: number) => { const { sh, hit } = meet(id, 0, (_, s) => { s.podStack = pods; }); expect(hit).toMatchObject({ smashed: false, scrape: false }); expect(sh.podStack).toBe(pods - hit!.spilled!); return hit!.spilled; };
    for (const [id, share, lost] of [['nyla', 0.65, [13, 6, 3, 0, 0]], ['junky', 0.5, [10, 5, 2, 0, 0]], ['vex', 0.45, [9, 4, 2, 0, 0]], ['bomber', 0.4, [8, 4, 2, 0, 0]], ['grokk', 0.25, [5, 2, 1, 0, 0]]] as const) {
      expect(Race.spillShare(start(tr, id).ships[0]), id).toBeCloseTo(share); expect([20, 10, 5, 1, 0].map(n => crash(id, n)), id).toEqual(lost);
    }
    expect([20, 13, 10, 6, 1, 0].map(n => crash('k7', n))).toEqual([5, 5, 5, 3, 0, 0]); // (55%, and at most 5)
  });
  it('a crash that breaches the hull counts once; a breach on its own spills the same', () => {
    for (const [id, kept] of [['vex', 11], ['nyla', 7], ['grokk', 15], ['k7', 15]] as const) {
      const { race, ships: [sh] } = start(tr, id), [ox, oy] = tr.obstaclePos(rock, race.time);
      put(tr, sh, rock.s - 3, ox, oy); sh.v = 200; sh.podStack = 20; sh.hull = 1;
      const ev: string[] = []; for (let i = 0; i < 20 && sh.respawn <= 0; i++) { race.step(1 / 60, [idleControls()]); ev.push(...race.drainEvents().map(e => e.type)); }
      expect(ev).toContain('hit'); expect(ev).toContain('destroyed'); expect(sh.podStack).toBe(kept);
      const b = start(tr, id), s2 = b.ships[0]; put(tr, s2, tr.gates[2].s + 5); s2.podStack = 20; s2.hull = 0; b.race.step(1 / 60, [idleControls()]);
      expect(b.race.drainEvents().find(e => e.type === 'destroyed')).toMatchObject({ spilled: 20 - kept }); expect(s2.podStack).toBe(kept);
    }
  });
  it('a scrape spills a tenth, 5% less for each point of armour above 5 and 5% more for each below: none from a heavy hull (1.37.0)', () => {
    const scrape = (id: string, pods: number, hull?: number) => { const { sh, hit } = meet(id, (1 + FLIGHT.scrapeFraction) / 2, (_, s) => { s.podStack = pods; if (hull) s.hull = hull; }); expect(hit).toMatchObject({ scrape: true, smashed: false }); expect(sh.podStack).toBe(pods - hit!.spilled!); return hit!.spilled; };
    for (const [id, lost] of [['nyla', [5, 2, 0]], ['k7', [3, 1, 0]], ['junky', [2, 1, 0]], ['vex', [1, 0, 0]], ['bomber', [0, 0, 0]]] as const) expect([20, 10, 3].map(n => scrape(id, n)), id).toEqual(lost);
    expect(Race.spillShare(start(tr, 'grokk').ships[0], true)).toBe(0);
    expect(scrape('nyla', 20, 0.5)).toBe(0); // it breaches the hull: the breach spills its own, larger share, once
  });
  it('better armour from the Garage saves more of it', () => {
    const base = racer('vex'), share = (armor: number, sc?: boolean) => Race.spillShare({ st: shipStats({ ...base, stats: { ...base.stats, armor } }) } as Ship, sc);
    expect([1, 5, 10, 14, 20].map(a => +share(a).toFixed(2))).toEqual([0.7, 0.5, 0.25, 0.05, 0]); expect([1, 5, 7, 14].map(a => +share(a, true).toFixed(2))).toEqual([0.3, 0.1, 0, 0]);
  });
  it('bumping another ship or the wall costs none', () => {
    const { race, ships: [a, b] } = start(tr, 'nyla', 'grokk'); put(tr, a, tr.gates[2].s + 5); put(tr, b, tr.gates[2].s + 5); b.x = a.x + 4; a.podStack = b.podStack = 20;
    race.step(1 / 60, [idleControls(), idleControls()]); expect(race.drainEvents().map(e => e.type)).toContain('shipBump'); expect([a.podStack, b.podStack]).toEqual([20, 20]);
  });
  it('so does a crash a Shield Mk II takes, debris a Ram Charge smashes, and debris a Phase Dash passes through', () => {
    const shielded = meet('vex', 0, (_, sh) => { sh.shield = 1; });
    expect(shielded.hit).toMatchObject({ smashed: false, spilled: 0 });
    expect(shielded.sh.podStack).toBe(14); expect(shielded.sh.shield).toBe(0);
    for (const id of ['grokk', 'nyla']) expect(meet(id, 0, (race, sh) => { expect(race.useAbility(sh)).toBe(true); }).sh.podStack).toBe(14);
  });
  it('every track has enough pods to fill the stack in a lap', () => {
    for (const d of TRACKS) expect(track(d.id).pickups.filter(p => p.kind === 'salvage').length, d.id).toBeGreaterThan(SALVAGE_SPEED.max * 1.5);
  });
});

describe('the rush from a near miss (1.31.0)', () => {
  const at = (tr: Track) => tr.gates[2].s + 5;
  it('flies 25% over top speed for a second, and 1% more for each point of handling (1.37.0), then settles', () => {
    const tr = track('track01');
    for (const [id, up] of [['vex', 1.31], ['nyla', 1.31], ['grokk', 1.28], ['k7', 1.35], ['junky', 1.3]] as const) {
      const { race, ships: [sh] } = start(tr, id), top = sh.st.maxSpeed;
      /** the ship's change of speed in one step, `since` seconds after a near miss, flying at `v` */
      const dv = (since: number, v: number, combo = 1) => { put(tr, sh, at(tr)); const [lx, ly] = tr.lineAt(at(tr)); sh.x = lx > 0 ? lx - 25 : lx + 25; sh.y = ly; /* off K-7's line */ sh.podStack = 0; sh.burst = 0; sh.combo = combo; sh.comboTime = race.time - since; sh.v = v; race.step(1 / 60, [{ ...idleControls(), throttle: 1 }]); race.drainEvents(); return sh.v - v; };
      expect(dv(0.1, top * (up - 0.01)), id).toBeGreaterThan(0); expect(dv(0.9, top * (up - 0.01)), id).toBeGreaterThan(0);
      expect(dv(0.1, top * (up + 0.01)), id).toBeLessThan(0); // and no more than that
      expect(dv(1.1, top * (up - 0.01)), id).toBeLessThan(0);
      expect(dv(0.1, top * (up - 0.01), 0), id).toBeLessThan(0); // a crash (combo 0) ends it at once
    }
  });
  /** near misses with the first `n` pieces of debris that stand alone, `gap` seconds apart, from top speed */
  const chain = (id: string, n: number) => {
    const tr = track('track01'), { race, ships: [sh] } = start(tr, id);
    const alone = tr.obstacles.filter(o => !o.hidden && !o.pulse && o.s > 300 && !tr.obstacles.some(p => p !== o && Math.abs(p.s - o.s) < 18)).slice(0, n);
    expect(alone.length).toBe(n); sh.v = sh.st.maxSpeed; const v: number[] = [];
    for (const o of alone) {
      const [ox, oy] = tr.obstaclePos(o, race.time); put(tr, sh, o.s); sh.x = ox + Race.reach(o) + FLIGHT.nearMissMargin / 2; sh.y = oy;
      collide(race, sh); v.push(sh.v / sh.st.maxSpeed); race.time += 0.3;
    }
    expect(sh.nearMisses).toBe(n); return v;
  };
  it('the speed comes at once, and a chain keeps it up instead of piling it on', () => {
    for (const [id, up] of [['vex', 1.31], ['grokk', 1.28]] as const) chain(id, 6).forEach((v, i) => expect(v).toBeCloseTo(up + 0.02 * i));
  });
});

describe('the boost bar (1.31.0)', () => {
  /** fly on the spot (nothing near) for `secs`, with the boost held or not */
  const hold = (id: string, boost: number, on: boolean, secs: number) => {
    const tr = track('track01'), { race, ships: [sh] } = start(tr, id), s = tr.gates[2].s + 5; sh.boost = boost;
    const fly = (held: boolean, t: number) => { for (let i = 0; i < Math.round(t * 60); i++) { put(tr, sh, s); sh.grace = 1; race.step(1 / 60, [{ ...idleControls(), throttle: 1, boost: held }]); race.drainEvents(); } };
    fly(on, secs); return { sh, fly };
  };
  it('drains a quarter slower than before 1.31.0, and 10 % slower again since 1.33.0', () => {
    expect(FLIGHT.boostBurn).toBeCloseTo(0.75 * 0.9, 6);
    for (const id of ['vex', 'nyla', 'grokk', 'k7']) {
      const { sh } = hold(id, 1, true, 1);
      expect(1 - sh.boost, id).toBeCloseTo(0.675 / sh.st.boostSeconds, 3);
    }
  });
  it('refills a little by itself, but only three seconds after the last boost', () => {
    const { sh, fly } = hold('vex', 0.6, true, 0.5), left = sh.boost;
    fly(false, 2.9); expect(sh.boost).toBe(left);
    fly(false, 2.1); expect(sh.boost - left).toBeCloseTo(2 * FLIGHT.boostRecharge, 2);
    fly(true, 0.1); const again = sh.boost; // a tap starts the wait again
    fly(false, 2.9); expect(sh.boost).toBe(again);
  });
  it('refills 8% a second, and a missed gate leaves it alone (1.33.0)', () => {
    expect(FLIGHT.boostRecharge).toBe(0.08);
    const tr = track('track01'), g = tr.gates[2], pass = (off: number) => {
      const { race, ships: [sh] } = start(tr, 'vex'); put(tr, sh, g.s - 1); sh.nextGate = 2; sh.grace = 1; sh.x = g.cx + off; sh.y = g.cy; sh.boost = 0.5; sh.boostIdle = 0; sh.v = 200;
      race.step(1 / 60, [{ ...idleControls(), throttle: 1 }]); return sh;
    };
    const miss = pass(tr.def.gateRadius + 5), hit = pass(0);
    expect(miss.missedGates).toBe(1); expect(miss.boost).toBe(0.5); expect(hit.missedGates).toBe(0); expect(hit.boost).toBeGreaterThan(0.5);
    expect(miss.v / hit.v).toBeCloseTo(GATE_MISS.speed, 2); // the speed it costs is as before
  });
  it('Slipstream fills it 7% a second behind another ship, mid-boost too (1.33.0)', () => {
    const tr = track('track01'), s = tr.gates[2].s + 5, draft = (id: string, on: boolean, gap: number) => {
      const race = new Race(tr), me = race.addShip(racer(id), shipStats(racer(id)), true), other = race.addShip(racer('grokk'), shipStats(racer('grokk')), false);
      const rear = race.addShip(racer('grokk'), shipStats(racer('grokk')), false); // (someone else is last: last place burns slower, 1.36.0)
      race.countdown = 0.01; race.step(0.02, [idleControls(), idleControls(), idleControls()]); me.boost = 0.6; me.boostIdle = 0;
      for (let i = 0; i < 60; i++) { put(tr, me, s); put(tr, other, s + gap); put(tr, rear, s - 600); me.grace = other.grace = rear.grace = 1; race.updateOrder(); race.step(1 / 60, [{ ...idleControls(), throttle: 1, boost: on }, idleControls(), idleControls()]); race.drainEvents(); }
      return me.boost - 0.6;
    };
    expect(SLIPSTREAM.boost).toBe(0.07); expect(draft('nyla', false, 60)).toBeCloseTo(0.07, 3); expect(draft('nyla', false, 400)).toBe(0); expect(draft('vex', false, 60)).toBe(0);
    expect(draft('nyla', true, 60)).toBeCloseTo(0.07 - 0.675 / shipStats(racer('nyla')).boostSeconds, 3);
  });
  it('each point of the boost stat is 3 % more top speed and 0.37 seconds more (1.33.0)', () => {
    const at = (boost: number) => shipStats({ ...racer('vex'), stats: { ...racer('vex').stats, boost } });
    expect(at(9).boostPower - at(8).boostPower).toBeCloseTo(0.03, 6); expect((at(9).boostSeconds - at(8).boostSeconds) / FLIGHT.boostBurn).toBeCloseTo(0.37, 3);
    for (const [id, power] of [['vex', 0.52], ['nyla', 0.43], ['grokk', 0.49], ['k7', 0.46]] as const) {
      expect(shipStats(racer(id)).boostPower, id).toBeCloseTo(power, 6);
      const { sh, fly } = hold(id, 1, false, 0); sh.v = sh.st.maxSpeed; fly(true, 3); expect(sh.v / sh.st.maxSpeed, id).toBeGreaterThan(1 + power - 0.01); expect(sh.v / sh.st.maxSpeed, id).toBeLessThan(1 + power + 0.01);
    }
  });
  it('a boost arrow or a slingshot never slows a ship that is faster than it can push', () => {
    const tr = track('track01'), pad = tr.pickups.find(p => p.kind === 'boostPad')!;
    const arrow = (v: number) => {
      const { race, ships: [sh] } = start(tr, 'vex'); put(tr, sh, pad.s); sh.x = pad.x; sh.y = pad.y; sh.v = sh.st.maxSpeed * v;
      (race as unknown as { collectPickups(s: Ship): void }).collectPickups(sh); expect(sh.pads).toBe(1); return sh.v / sh.st.maxSpeed;
    };
    expect(arrow(1)).toBeCloseTo(1 + BOOST_PAD.shove / shipStats(racer('vex')).maxSpeed, 4); expect(arrow(1.4)).toBeCloseTo(BOOST_PAD.cap, 4); expect(arrow(1.52)).toBeCloseTo(1.52, 4);
    const sling = (v: number) => {
      const { race, ships: [me, prey] } = start(tr, 'vex', 'grokk'); put(tr, me, 600); put(tr, prey, 610); me.v = me.st.maxSpeed * v; me.hookTarget = prey; me.abilityT = 1; race.drainEvents();
      (race as unknown as { updateAbility(s: Ship, dt: number): void }).updateAbility(me, 1 / 60); expect(race.drainEvents().map(e => e.type)).toContain('hookSling'); return me.v / me.st.maxSpeed;
    };
    expect(sling(1.4)).toBeCloseTo(1.5, 4); expect(sling(1.9)).toBeCloseTo(1.9, 4);
  });
  it('rings and pads give a quarter of what they did before 1.31.0', () => {
    expect(RING_BOOST).toMatchObject({ base: 0.07 / 4, perfect: 0.03 / 4, last: 4 });
    const tr = track('track01'), { race, ships: [sh] } = start(tr, 'vex'), pad = tr.pickups.find(p => p.kind === 'boostPad')!;
    put(tr, sh, pad.s); sh.x = pad.x; sh.y = pad.y; sh.boost = 0.2;
    (race as unknown as { collectPickups(s: Ship): void }).collectPickups(sh);
    expect(sh.pads).toBe(1); expect(sh.boost).toBeCloseTo(0.2 + 0.3 / 4, 4);
  });
  it('AI pilots save it up and spend it in one go', () => {
    const tr = track('track02'), race = new Race(tr), pilots = RACERS.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 11 + i));
    race.countdown = 0.01; const was = pilots.map(() => false), goes = pilots.map(() => 0), secs = pilots.map(() => 0);
    for (let i = 0; i < 60 * 60; i++) {
      race.step(1 / 60, pilots.map(p => p.update(race, 1 / 60))); race.drainEvents();
      race.ships.forEach((s, k) => { if (s.boosting) { secs[k] += 1 / 60; if (!was[k]) goes[k]++; } was[k] = s.boosting; });
    }
    goes.forEach((n, k) => { expect(n).toBeGreaterThan(1); expect(secs[k] / n).toBeGreaterThan(1.5); }); // before, about 0.2 s at a time
  });
});

describe('Phase Dash is for the straights (1.29.0)', () => {
  const peak = (tr: Track, s: number, len: number) => { let m = 0; for (let d = 0; d <= len; d += 20) m = Math.max(m, Math.hypot(...tr.curveAt(s + d))); return m; };
  /** how far out (a share of the tunnel's radius) a pilot aiming down the middle ends up during a dash from s */
  const wide = (tr: Track, s: number, dash: boolean) => {
    const { race, ships: [sh] } = start(tr, 'nyla'); put(tr, sh, s); sh.v = sh.st.maxSpeed; let out = 0;
    if (dash) expect(race.useAbility(sh)).toBe(true);
    for (let i = 0; i < ABILITY.phaseDash.time * 60; i++) {
      sh.grace = 1; // no knocks from debris in the run without a dash
      const [steerX, steerY] = steerToward(tr, sh, 0, 0, 0.6); race.step(1 / 60, [{ ...idleControls(), throttle: 1, steerX, steerY }]); race.drainEvents();
      out = Math.max(out, Math.hypot(sh.x, sh.y) / tr.def.radius);
    }
    return out;
  };
  const spots = (want: (k: number) => boolean) => ['track01', 'track03', 'track04'].flatMap(id => { const tr = track(id), r: [Track, number][] = []; for (let s = 300; s < tr.length - 1200 && r.length < 6; s += 90) if (want(peak(tr, s, 700)) ) r.push([tr, s]); return r; });
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

  it('runs true on a straight, and wide in a hard bend that is easy without it', () => {
    const straight = spots(k => k < 0.0006), hard = spots(k => k > 0.003);
    expect(straight.length).toBeGreaterThan(3); expect(hard.length).toBeGreaterThan(3);
    expect(mean(straight.map(([t, s]) => wide(t, s, true)))).toBeLessThan(0.12);
    expect(mean(hard.map(([t, s]) => wide(t, s, false)))).toBeLessThan(0.2);
    expect(mean(hard.map(([t, s]) => wide(t, s, true)))).toBeGreaterThan(0.4); // (1.41.0: a shorter dash, so not as far)
  });

  it('steering comes back when it ends', () => {
    const tr = track('track01'), { race, ships: [sh] } = start(tr, 'nyla');
    const full = sh.turn; expect(race.useAbility(sh)).toBe(true);
    expect(sh.turn).toBeCloseTo(full * ABILITY.phaseDash.turnMul);
    for (let i = 0; i < (ABILITY.phaseDash.time + 0.1) * 60; i++) race.step(1 / 60, [idleControls()]);
    expect(sh.turn).toBe(full);
  });

  it('AI pilots only start one with no real bend ahead, and still use most of theirs', () => {
    let used = 0, had = 0;
    for (const id of ['track01', 'track05', 'track09']) {
      const tr = track(id), race = new Race(tr, 3), pilots = ['nyla', 'nyla', 'vex', 'grokk'].map((r, i) => new AiPilot(race.addShip(racer(r), shipStats(racer(r)), false), 40 + i));
      race.countdown = 0.01; const uses = race.ships.map(() => 0);
      for (let i = 0; i < 60 * 300 && race.phase !== 'done'; i++) {
        race.step(1 / 60, pilots.map(p => p.update(race, 1 / 60))); race.drainEvents();
        race.ships.forEach((sh, k) => { if (sh.ability === 'phaseDash' && sh.abilityUses > uses[k]) { uses[k] = sh.abilityUses; expect(peak(tr, sh.progress, 450), `${id} at ${Math.round(sh.progress)}`).toBeLessThan(0.0021); } });
      }
      used += uses[0] + uses[1]; had += 2 * (CHARGES.most + (tr.def.laps - 1) * CHARGES.lap); // (the cooldown brings more: not one of these is left lying)
    }
    expect(used / had).toBeGreaterThan(1.2);
  });
});

describe('the Ghost Line (1.30.0)', () => {
  it('runs through every gate\'s centre', () => {
    for (const d of TRACKS) { const tr = track(d.id); for (const g of tr.gates) { const [x, y] = tr.lineAt(g.s - 0.01); expect(Math.hypot(x - g.cx, y - g.cy), `${d.id} gate ${g.index}`).toBeLessThan(0.1); } }
  });

  /** between two gates, on the line with no debris, salvage or boost pad near */
  const quiet = (tr: Track) => { for (let i = 2; i < tr.gates.length - 1; i++) { const m = (tr.gates[i].s + tr.gates[i + 1].s) / 2; if (!tr.obstacles.some(o => Math.abs(o.s - m) < 40) && !tr.pickups.some(p => Math.abs(p.s - m) < 40)) return m; } throw new Error('no quiet spot'); };
  /** fly `secs` held `off` units from the line (no boost), and return the ship */
  const hold = (id: string, off: number, secs = 3) => {
    const tr = track('track01'), { race, ships: [sh] } = start(tr, id), at = quiet(tr), [x, y] = tr.lineAt(at); sh.v = sh.st.maxSpeed;
    for (let i = 0; i < secs * 60; i++) { put(tr, sh, at, x + off, y); sh.podStack = 0; race.step(1 / 60, [{ ...idleControls(), throttle: 1 }]); race.drainEvents(); }
    return sh;
  };
  it('on the line, K-7 is 5% faster; off it, or without the perk, no faster', () => {
    const on = hold('k7', 0), off = hold('k7', 20), vex = hold('vex', 0);
    expect(on.onLine).toBe(true); expect(on.v / on.st.maxSpeed).toBeCloseTo(1.05, 2);
    expect(off.onLine).toBe(false); expect(off.v / off.st.maxSpeed).toBeCloseTo(1, 2);
    expect(vex.onLine).toBe(false); expect(vex.v / vex.st.maxSpeed).toBeCloseTo(1, 2);
  });
  it('takes hold close to the line and lets go a little further out, so it doesn\'t flicker', () => {
    const mid = (GHOST_LINE.on + GHOST_LINE.off) / 2;
    expect(hold('k7', mid).onLine).toBe(false);
    const tr = track('track01'), { race, ships: [sh] } = start(tr, 'k7'), at = quiet(tr), [x, y] = tr.lineAt(at);
    const step = (off: number) => { put(tr, sh, at, x + off, y); sh.v = 0; race.step(1 / 600, [idleControls()]); return sh.onLine; };
    expect(step(2)).toBe(true); expect(step(mid)).toBe(true); expect(step(GHOST_LINE.off + 1)).toBe(false); expect(step(mid)).toBe(false);
  });
});
