import { describe, expect, it } from 'vitest';
import { FLIGHT_HELP, FLIGHT_HELPS, flightHelp, type FlightHelp } from '../src/core/flightHelp';
import { defaultSave, deserialize, serialize } from '../src/core/save';
import { clamp, rng } from '../src/core/rng';
import { CoPilot, helped } from '../src/game/copilot';
import { FLIGHT, Race, curveDrift, idleControls, type Ship } from '../src/game/race';
import { shipStats } from '../src/game/stats';
import { Track } from '../src/game/track';
import { RACERS } from '../src/data/racers';
import { TRACKS } from '../src/data/tracks';

/**
 * A hand holding a phone: it sees the next ring and leans toward it, 0.38 s late, a few units off, no faster than a wrist
 * turns, with a shake in it, and small tilts are lost in the dead zone. It knows nothing of bends but to lean into them.
 */
function phoneHand(race: Race, sh: Ship, seed: number) {
  const tr = race.track, r = rng(seed * 31 + 7), queue: [number, number][] = [], shake = 0.14;
  let x = 0, y = 0, jx = 0, jy = 0, jt = 0, nx = 0, ny = 0, nt = 0, bend = 0.5;
  const dead = (v: number, d: number) => { const a = Math.min(1, Math.abs(v)); return a <= d ? 0 : Math.sign(v) * ((a - d) / (1 - d)) ** 1.15; };
  return (dt: number): [number, number] => {
    const g = tr.gates[sh.nextGate], d = clamp(tr.delta(sh.progress, g.s), 25, sh.v * 1.1);
    nt -= dt; if (nt <= 0) { nt = 0.7 + r() * 0.6; nx = (r() - 0.5) * 30; ny = (r() - 0.5) * 30; bend = 0.2 + r() * 0.7; }
    const [bx, by] = curveDrift(tr, sh);
    queue.push([clamp((Math.atan((g.cx + nx - sh.x) / d) - sh.yaw) * 3 + bend * bx / sh.turn, -1, 1), clamp((Math.atan((g.cy + ny - sh.y) / d) - sh.pitch) * 3 + bend * by / (sh.turn * FLIGHT.pitchRate), -1, 1)]);
    const [wx, wy] = queue.length > 46 ? queue.shift()! : [0, 0], m = 3.2 * dt;
    x += clamp(wx - x, -m, m); y += clamp(wy - y, -m, m);
    jt -= dt; if (jt <= 0) { jt = 0.35; jx = (r() - 0.5) * 2 * shake; jy = (r() - 0.5) * 2 * shake; }
    return [dead(x + jx, 0.1), dead(y + jy, 0.18)];
  };
}

/** the share of the rings flown through over one lap a race, with a hand on the stick or a stick held still */
function rings(track: Track, set: FlightHelp, races: number, held?: [number, number]) {
  const { pull, slack } = FLIGHT_HELP[set]; let hit = 0, missed = 0;
  for (let seed = 1; seed <= races; seed++) {
    const race = new Race(track, 1), st = shipStats(RACERS[0]), sh = race.addShip(RACERS[0], { ...st, maxSpeed: st.maxSpeed * 0.9, accel: st.accel * 0.9 }, true);
    sh.assist = true; sh.gateSlack = slack; race.countdown = 0;
    const hand = held ? () => held : phoneHand(race, sh, seed), co = new CoPilot(sh);
    for (let i = 0; i < 120 * 200 && !sh.finished; i++) {
      const [x, y] = hand(1 / 120), [steerX, steerY] = co.steer(race, 1 / 120, x, y, pull);
      race.step(1 / 120, [{ ...idleControls(), throttle: 1, steerX, steerY }]);
      for (const e of race.drainEvents()) if (e.type === 'gate') hit++; else if (e.type === 'missGate') missed++;
    }
  }
  return hit / (hit + missed);
}

describe('flight help: who gets it', () => {
  it('only a player steering by touch, and never in the desktop game', () => {
    for (const set of FLIGHT_HELPS) {
      expect(flightHelp(set, 'touch', 'android')).toBe(FLIGHT_HELP[set]);
      expect(flightHelp(set, 'touch', 'web')).toBe(FLIGHT_HELP[set]);
      for (const device of ['kbd', 'pad', 'touch'] as const) expect(flightHelp(set, device, 'desktop')).toEqual({ label: 'OFF', pull: 0, slack: 0 });
      for (const kind of ['web', 'android'] as const) for (const device of ['kbd', 'pad'] as const) expect(flightHelp(set, device, kind).pull + flightHelp(set, device, kind).slack).toBe(0);
    }
  });
  it('without it the stick is the player\'s to the last digit, and a ring is as wide as it was', () => {
    const race = new Race(new Track(TRACKS[0]), 1), sh = race.addShip(RACERS[0], shipStats(RACERS[0]), true), co = new CoPilot(sh);
    race.countdown = 0; expect(sh.gateSlack).toBe(0);
    for (let i = 0; i < 1200; i++) {
      const x = Math.sin(i / 37) * 0.8, y = Math.cos(i / 53) * 0.6;
      expect(co.steer(race, 1 / 120, x, y, 0)).toEqual([x, y]);
      race.step(1 / 120, [{ ...idleControls(), throttle: 1, steerX: x, steerY: y }]);
    }
  });
  it('is on to begin with, also in saves from before it, and a setting it doesn\'t know is the default', () => {
    const d = defaultSave(); expect(d.settings.flightHelp).toBe('full');
    const old = JSON.parse(serialize(d)); delete old.settings.flightHelp;
    expect(deserialize(JSON.stringify(old)).settings.flightHelp).toBe('full');
    for (const [saved, read] of [['light', 'light'], ['off', 'off'], ['toString', 'full'], [3, 'full']]) {
      old.settings.flightHelp = saved; expect(deserialize(JSON.stringify(old)).settings.flightHelp).toBe(read);
    }
  });
});

describe('flight help: the player still flies', () => {
  it('draws the stick part of the way, and lets go of one held clearly elsewhere', () => {
    expect(helped(0.4, 0, 0.6, 0.2, 0.5)).toEqual([0.5, 0.1]);
    expect(helped(-1, 0, 0.8, 0, 0.5)).toEqual([-1, 0]);
    const [x] = helped(-0.5, 0, 0.5, 0, 0.5); expect(x).toBeLessThan(-0.1); // (in between: some of it, never past the middle)
  });
  it.each([['lying still', 0, 0], ['held a little crooked', 0.2, 0], ['held nose up', 0, 0.15]] as const)('steers nothing at all for a phone %s', (_what, x, y) => {
    const track = new Track(TRACKS[0]), race = new Race(track, 1), sh = race.addShip(RACERS[0], shipStats(RACERS[0]), true), co = new CoPilot(sh);
    race.countdown = 0; let changed = 0;
    for (let i = 0; i < 120 * 40; i++) {
      const [steerX, steerY] = co.steer(race, 1 / 120, x, y, FLIGHT_HELP.full.pull); if (steerX !== x || steerY !== y) changed++;
      race.step(1 / 120, [{ ...idleControls(), throttle: 1, steerX, steerY }]); race.drainEvents();
    }
    expect(changed).toBe(0);
    expect(rings(track, 'full', 1, [x, y])).toBeLessThan(0.5); // (a ship sliding along the wall clips a wider ring now and then)
  });
});

describe('flight help: a hand on a phone reaches the rings', () => {
  it.each(TRACKS.map(t => [t.label, t] as const))('%s', (_label, def) => {
    const track = new Track(def), off = rings(track, 'off', 4), light = rings(track, 'light', 4), full = rings(track, 'full', 4);
    console.log(def.id, `rings: off ${(off * 100).toFixed(0)}%, light ${(light * 100).toFixed(0)}%, full ${(full * 100).toFixed(0)}%`);
    expect(full).toBeGreaterThan(0.93);
    expect(full).toBeGreaterThanOrEqual(off - 0.01); expect(light).toBeGreaterThanOrEqual(off - 0.03);
  });
});
