import { describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACKS } from '../src/data/tracks';
import { ABILITY, FLIGHT, GHOST_LINE, Race, SALVAGE_SPEED, idleControls, steerToward, type Ship } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';

const racer = (id: string) => RACERS.find(r => r.id === id)!;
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

  it('a crash spills half the pods, and says how many; an Echo Drone never loses more than 5, nor more than the others', () => {
    const crash = (id: string, pods: number) => { const { sh, hit } = meet(id, 0, (_, s) => { s.podStack = pods; }); expect(hit).toMatchObject({ smashed: false, scrape: false }); expect(sh.podStack).toBe(pods - hit!.spilled!); return hit!.spilled; };
    for (const id of ['vex', 'nyla', 'grokk']) expect([20, 13, 6, 1, 0].map(n => crash(id, n)), id).toEqual([10, 6, 3, 0, 0]);
    expect([20, 13, 10, 6, 1, 0].map(n => crash('k7', n))).toEqual([5, 5, 5, 3, 0, 0]);
  });
  it('a crash that breaches the hull counts once; a breach on its own spills the same', () => {
    for (const [id, kept] of [['vex', 10], ['k7', 15]] as const) {
      const { race, ships: [sh] } = start(tr, id), [ox, oy] = tr.obstaclePos(rock, race.time);
      put(tr, sh, rock.s - 3, ox, oy); sh.v = 200; sh.podStack = 20; sh.hull = 1;
      const ev: string[] = []; for (let i = 0; i < 20 && sh.respawn <= 0; i++) { race.step(1 / 60, [idleControls()]); ev.push(...race.drainEvents().map(e => e.type)); }
      expect(ev).toContain('hit'); expect(ev).toContain('destroyed'); expect(sh.podStack).toBe(kept);
      const b = start(tr, id), s2 = b.ships[0]; put(tr, s2, tr.gates[2].s + 5); s2.podStack = 20; s2.hull = 0; b.race.step(1 / 60, [idleControls()]);
      expect(b.race.drainEvents().find(e => e.type === 'destroyed')).toMatchObject({ spilled: 20 - kept }); expect(s2.podStack).toBe(kept);
    }
  });
  it('a scrape keeps them', () => {
    const { sh, hit } = meet('vex', (1 + FLIGHT.scrapeFraction) / 2);
    expect(hit).toMatchObject({ scrape: true, spilled: 0 });
    expect(sh.podStack).toBe(14);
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

describe('near-miss burst (1.29.0)', () => {
  it('raises top speed half as much again for one second, then settles', () => {
    const tr = track('track01'), { race, ships: [sh] } = start(tr, 'vex');
    const at = tr.gates[2].s + 5, base = sh.st.maxSpeed, burst = base * 0.08;
    /** the ship's change of speed in one step, `since` seconds after a near miss, flying at `v` */
    const dv = (since: number, v: number) => { put(tr, sh, at); sh.podStack = 0; sh.burst = burst; sh.comboTime = race.time - since; sh.v = v; race.step(1 / 60, [{ ...idleControls(), throttle: 1 }]); race.drainEvents(); return sh.v - v; };
    const v = base + burst * 1.25; // between the settled top speed and the first second's
    expect(dv(0.1, v)).toBeGreaterThan(0); expect(dv(0.9, v)).toBeGreaterThan(0);
    expect(dv(1.1, v)).toBeLessThan(0);
    expect(FLIGHT.surge).toBe(1.5); expect(FLIGHT.surgeTime).toBe(1);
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
    expect(mean(hard.map(([t, s]) => wide(t, s, true)))).toBeGreaterThan(0.5);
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
        race.ships.forEach((sh, k) => { if (sh.ability === 'phaseDash' && sh.abilityUses > uses[k]) { uses[k] = sh.abilityUses; expect(peak(tr, sh.progress, 600), `${id} at ${Math.round(sh.progress)}`).toBeLessThan(0.0021); } });
      }
      used += uses[0] + uses[1]; had += 2 * tr.def.laps * (tr.def.affinity === 'phaseDash' ? 3 : 2);
    }
    expect(used / had).toBeGreaterThan(0.75);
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
