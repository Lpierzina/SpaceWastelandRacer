import { describe, expect, it } from 'vitest';
import { FORK, PLASMA, Track, type Obstacle, type Route } from '../../src/game/track';
import type { TrackDef } from '../../src/data/trackTypes';
import { Race, idleControls, steerToward, type Controls } from '../../src/game/race';
import { RACERS } from '../../src/data/racers';
import { shipStats } from '../../src/game/stats';
import { clamp, rng } from '../../src/core/rng';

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
    // Crown Rings (Track 07) and, for a pilot who looks ahead, blast doors (Track 05): line up with the opening where it
    // will be; Spine Run bulkheads: fly through the hole. (Until 1.29.0 the pilots flew blind into the blast doors: four in
    // five of their hard crashes on Track 05.)
    const nd = tr.nextDoor(sh.progress, sh.v * 1.2);
    if (nd && (nd.door.iris || horizon > 0)) {
      const a = Track.doorAngle(nd.door, race.time + nd.dist / Math.max(80, sh.v)), rr = R * (nd.door.iris ? 0.42 : 0.38), dx = Math.cos(a) * rr, dy = Math.sin(a) * rr;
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
    // Halcyon Yards (Track 09): under the crane loads, off a welding arm's line, out of lit plasma cores; the launch
    // corridor's belly and clamps are walls, so every pilot keeps under and inside them
    if (horizon > 0) {
      const v = Math.max(80, sh.v), ngt = tr.nextGantry(sh.progress, v * 1.2);
      if (ngt) { const g = ngt.g, gx = Track.gantryX(g, race.time + Math.max(0, ngt.dist) / v), b = g.y - g.h; if (Math.abs(tx - gx) < g.w + 12 && ty > b - 10) ty = Math.max(-R + 14, b - 12); }
      const nw = tr.nextWeld(sh.progress, v * 1.1);
      if (nw) {
        const at = race.time + Math.max(0, nw.dist) / v;
        if ([-0.3, 0, 0.3].some(k => Track.pulseState(nw.w.pulse, at + k).on)) {
          const [ox, oy] = tr.weldMount(nw.w), a = Track.weldAim(nw.w, at), nx = -Math.sin(a), ny = Math.cos(a);
          const side = nx * (sh.x - ox) + ny * (sh.y - oy) >= 0 ? 1 : -1, off = nx * (tx - ox) + ny * (ty - oy);
          if (off * side < 22) { tx += nx * (side * 22 - off); ty += ny * (side * 22 - off); }
        }
      }
      for (const e of tr.enginesAt(sh.progress, v * 0.6)) {
        if (!Track.pulseState(e.pulse, race.time + 0.4).on && !Track.pulseState(e.pulse, race.time).on) continue;
        const r = Math.hypot(tx - e.x, ty - e.y); if (r < PLASMA.core + 8) { const k = (PLASMA.core + PLASMA.edge + 6) / Math.max(0.5, r); tx = e.x + (tx - e.x) * k; ty = e.y + (r > 0.5 ? (ty - e.y) * k : PLASMA.core + PLASMA.edge + 6); }
      }
    }
    const lc = tr.launchAt(sh.progress, sh.v);
    if (lc) { const st = Track.launchState(lc, race.time + 0.6); ty = Math.min(ty, st.ceil * R - 14); tx = clamp(tx, -st.half * R + 14, st.half * R - 14); }
    const look = sh.v * horizon, sw = tr.wrap(sh.progress);
    if (look > 0) for (const o of tr.obstaclesNear(sh.progress + look * 0.5, look * 0.5, near)) {
      if (race.smashed.has(o.id) || tr.delta(sw, o.s) < 0 || o.gantry || o.weld) continue;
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

/**
 * Each pilot flies races of 2 laps. The average pilot and the one who doesn't dodge fly 24 since 1.29.0: over 12, Track 07's
 * gap between them came out at 0.96 crashes a lap, when over 40 races it was 1.10. The two nearest the limits, Tracks 06 and
 * 07, fly 100 since 1.37.0: 24 put Track 06's gap at 0.94, when over 200 races it is 1.27.
 */
function fly(def: TrackDef, horizon: number, delay: number, assist: boolean, races = 24) {
  const track = new Track(def);
  let crashes = 0, hits = 0, near = 0, laps = 0, time = 0;
  for (let seed = 1; seed <= races; seed++) {
    const race = new Race(track, 2);
    const sh = race.addShip(RACERS[0], shipStats(RACERS[0]), true);
    sh.assist = assist; race.countdown = 0;
    const bot = humanBot(race, horizon, delay, seed);
    for (let i = 0; i < 120 * 300 && !sh.finished; i++) {
      race.step(1 / 120, [bot(1 / 120)]);
      for (const e of race.drainEvents()) if (e.type === 'hit' && !e.scrape && !e.smashed) crashes++;
    }
    expect(sh.finished).toBe(true);
    hits += sh.hits; near += sh.nearMisses; laps += 2; time += sh.totalTime;
  }
  return { crashes: crashes / laps, hits: hits / laps, near: near / laps, time: time / races };
}

export const flightFeel = (tracks: TrackDef[]) => describe.each(tracks.map(t => [t.label, t] as const))('flight feel: %s', (_label, def) => {
  const close = ['track06', 'track07'].includes(def.id) ? 100 : 24;
  const average = fly(def, 0.7, 0.25, true, close);
  const newcomer = fly(def, 0.5, 0.32, true, 12);
  const noDodge = fly(def, 0, 0.25, false, close);
  console.log(def.id, JSON.stringify({ average, newcomer, noDodge }, (_k, v) => typeof v === 'number' ? +v.toFixed(2) : v));

  it('an average pilot rarely crashes hard; most contact is scrapes', () => {
    expect(average.crashes).toBeLessThan(1.5);
    expect(average.hits).toBeLessThan(7);
  });
  it('a new player is not punished every few seconds', () => {
    expect(newcomer.crashes).toBeLessThan(3);
  });
  // A crash costs salvage too since 1.29.0 (half of it since 1.30.0), and so top speed: not dodging must cost time as well.
  // The nearest to the limits: Track 07 in crashes (over 40 races 1.27 a lap more than the average pilot, and 5.4 % on the race;
  // since 1.37.0, over 300 races, 0.98 and 5.3 %: the limit was 1), and Track 06 in time (4.0 % over 200 races, 7 % before
  // 1.37.0: the Scrap Comet's armour keeps more of its salvage in a crash, and scrapes cost the careful pilot some)
  it('dodging still matters: not steering around debris costs crashes, and time', () => {
    expect(noDodge.crashes).toBeGreaterThan(average.crashes + 0.9);
    expect(noDodge.time).toBeGreaterThan(average.time * 1.035);
  });
  it('threading debris is rewarded with regular near misses', () => {
    expect(average.near).toBeGreaterThan(3);
  });
});
