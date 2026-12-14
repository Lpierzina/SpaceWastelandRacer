import { describe, expect, it } from 'vitest';
import { FORK, Track, type Obstacle, type Route } from '../src/game/track';
import { TRACKS } from '../src/data/tracks';
import type { TrackDef } from '../src/data/trackTypes';
import { Race, idleControls, steerToward, type Controls } from '../src/game/race';
import { RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { clamp, rng } from '../src/core/rng';

/**
 * Guards the "fun to fly" balance. A simulated pilot with human limits (sees debris only `horizon` seconds ahead,
 * reacts after `delay` seconds, imprecise aim) races each track in free flight. Before the flight-feel pass, such
 * a pilot hit 10-17 pieces of debris per lap, every one a half-speed crash.
 */
function humanBot(race: Race, horizon: number, delay: number, seed: number) {
  const sh = race.ships[0], tr = race.track, R = tr.def.radius, rand = rng(seed);
  const near: Obstacle[] = [], queue: Controls[] = [], lag = Math.round(delay * 120);
  let noise = 0, noiseT = 0;
  return (dt: number): Controls => {
    const g = tr.gates[sh.nextGate];
    let tx = g.cx, ty = g.cy;
    // forks (Track 06): take the shortest route, the hardest one, and fly down the middle of it
    const nf = tr.nextFork(sh.progress, 300);
    let route: Route | null = null;
    if (nf) {
      route = nf.dist <= 0 ? Track.routeAt(nf.fork, sh.x, sh.y) : nf.fork.routes.reduce((a, b) => (b.mult > a.mult ? b : a));
      const rr = (FORK.hub + R) / 2; tx = Math.cos(route.mid) * rr; ty = Math.sin(route.mid) * rr;
    }
    // Crown Rings (Track 07): line up with the opening where it will be; Spine Run bulkheads: fly through the hole
    const nd = tr.nextDoor(sh.progress, sh.v * 1.2);
    if (nd?.door.iris) {
      const a = Track.doorAngle(nd.door, race.time + nd.dist / Math.max(80, sh.v)), dx = Math.cos(a) * R * 0.42, dy = Math.sin(a) * R * 0.42;
      if (nd.dist < tr.delta(sh.progress, g.s)) { tx = dx; ty = dy; }
      else { const k = Math.min(1, tr.def.gateRadius * 0.7 / Math.max(1, Math.hypot(dx - g.cx, dy - g.cy))); tx = g.cx + (dx - g.cx) * k; ty = g.cy + (dy - g.cy) * k; }
    }
    if (route) { const fk = tr.forks.indexOf(nf!.fork), bh = tr.nextBulkhead(sh.progress, sh.v * 1.2, fk, nf!.fork.routes.indexOf(route)); if (bh) { tx = bh.bh.x; ty = bh.bh.y; } }
    // Solar Flare Alley: in the shade of the plates when the warning sounds
    const fl = tr.flares.length ? tr.flareAt(sh.progress, race.time) : null;
    if (fl && (fl.on || fl.charge > 0.2)) {
      const c = Math.cos(fl.flare.angle), sn = Math.sin(fl.flare.angle), along = Math.min(tx * c + ty * sn, R * 0.3 - 18), perp = clamp(-tx * sn + ty * c, -R * 0.42 + 10, R * 0.42 - 10);
      tx = c * along - sn * perp; ty = sn * along + c * perp;
    }
    // The Silent Choir (Track 08): a gun locked on you: sidestep its line (a human sees the red line freeze)
    const ng = tr.guns.length ? tr.nextGun(sh.progress, sh.v * 1.3) : null;
    if (ng && horizon > 0) {
      const L = race.gunLocks[ng.gun.id];
      if (L.target === sh && L.locked && L.jammedUntil <= race.time) {
        const [ox, oy] = tr.gunMount(ng.gun), nx = -Math.sin(L.aim), ny = Math.cos(L.aim);
        const side = nx * (sh.x - ox) + ny * (sh.y - oy) >= 0 ? 1 : -1, off = nx * (tx - ox) + ny * (ty - oy);
        if (off * side < 18) { tx += nx * (side * 20 - off); ty += ny * (side * 20 - off); }
      }
    }
    const look = sh.v * horizon, sw = tr.wrap(sh.progress);
    if (look > 0) for (const o of tr.obstaclesNear(sh.progress + look * 0.5, look * 0.5, near)) {
      if (race.smashed.has(o.id) || tr.delta(sw, o.s) < 0) continue;
      const [ox, oy] = tr.obstaclePos(o, race.time);
      const clear = o.r + 8, dx = tx - ox, dy = ty - oy, d = Math.hypot(dx, dy);
      if (d < clear) { const k = (clear - d) / Math.max(d, 0.5); tx += (d > 0.5 ? dx : (sh.x >= ox ? 1 : -1)) * k * 1.2; ty += (d > 0.5 ? dy : 0) * k * 1.2; }
    }
    const lim = R - 9, t2 = Math.hypot(tx, ty); if (t2 > lim) { tx *= lim / t2; ty *= lim / t2; }
    if (route) [tx, ty] = Track.intoRoute(route, tx, ty, R);
    noiseT -= dt; if (noiseT <= 0) { noiseT = 0.5 + rand(); noise = (rand() - 0.5) * 8; }
    // a human holds the stick where the nose should point (no twitchy corrections) and anticipates their own lag
    const [sx, sy] = steerToward(tr, sh, tx + noise, ty, 0.45, delay, 0);
    queue.push({ ...idleControls(), throttle: 1, steerX: clamp(sx, -1, 1), steerY: clamp(sy, -1, 1) });
    return queue.length > lag ? queue.shift()! : idleControls();
  };
}

function fly(def: TrackDef, horizon: number, delay: number, assist: boolean) {
  const track = new Track(def);
  let crashes = 0, hits = 0, near = 0, laps = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const race = new Race(track, 2);
    const sh = race.addShip(RACERS[0], shipStats(RACERS[0]), true);
    sh.assist = assist; race.countdown = 0;
    const bot = humanBot(race, horizon, delay, seed);
    for (let i = 0; i < 120 * 300 && !sh.finished; i++) {
      race.step(1 / 120, [bot(1 / 120)]);
      for (const e of race.drainEvents()) if (e.type === 'hit' && !e.scrape && !e.smashed) crashes++;
    }
    expect(sh.finished).toBe(true);
    hits += sh.hits; near += sh.nearMisses; laps += 2;
  }
  return { crashes: crashes / laps, hits: hits / laps, near: near / laps };
}

describe.each(TRACKS.map(t => [t.label, t] as const))('flight feel: %s', (_label, def) => {
  const average = fly(def, 0.7, 0.25, true);
  const newcomer = fly(def, 0.5, 0.32, true);
  const noDodge = fly(def, 0, 0.25, false);
  console.log(def.id, JSON.stringify({ average, newcomer, noDodge }, (_k, v) => typeof v === 'number' ? +v.toFixed(2) : v));

  it('an average pilot rarely crashes hard; most contact is scrapes', () => {
    expect(average.crashes).toBeLessThan(1.5);
    expect(average.hits).toBeLessThan(7);
  });
  it('a new player is not punished every few seconds', () => {
    expect(newcomer.crashes).toBeLessThan(3);
  });
  it('dodging still matters: not steering around debris costs more crashes', () => {
    expect(noDodge.crashes).toBeGreaterThan(average.crashes + 1);
  });
  it('threading debris is rewarded with regular near misses', () => {
    expect(average.near).toBeGreaterThan(3);
  });
});
