import { ABILITY, BOOST_PAD, DAREDEVIL, FLIGHT, GHOST_LINE, Race, SALVAGE_SPEED, idleControls, steerToward, type Controls, type Ship } from './race';
import { CHOIR, LOCK, PLASMA, Track, WELL, type Fork, type Obstacle, type Route } from './track';
import { clamp } from '../core/rng';

/** How the coach flies a track in a ship: found by trying (tools/coach), each in the real race rules. */
export interface CoachStyle {
  /** what a near miss, a salvage pod and the Ghost Line are worth going out of the way for (1: what the rules make them worth) */
  near: number; pod: number; line: number;
  /** how far past contact it aims when it threads debris, as a share of the near-miss margin */
  margin: number;
  /** the least it keeps clear of debris, units past contact */
  clear: number;
  /** the bar starts a boost from here */
  boost: number;
  /** whether it takes the short cuts inside a section (the reactor's hot lane, the carrier channel...) */
  lanes: boolean;
  /** the route through each fork, by its index */
  routes: number[];
}
/** as well as the rules let it */
export const SHARP: CoachStyle = { near: 1, pod: 1, line: 1, margin: 0.6, clear: 2, boost: 0.6, lanes: true, routes: [] };
/**
 * For a person: as quick in hands that shake and lag a little (tools/coach), with half the knocks. It keeps 6 units clear of
 * debris where the sharp line keeps 2, so it mostly passes just outside a near miss, and inside it in an Asteroid Bomber (9).
 */
export const STEADY: CoachStyle = { ...SHARP, near: 0.6, margin: 1.05, clear: 6 };

/** and for a hull that can't afford to skim anything: well clear of debris, near misses left alone */
export const WIDE = { near: 0, margin: 1.6, clear: 9 };

/** one point worth flying to: `ds` units on from where the line was worked out */
interface Point { ds: number; x: number; y: number; id: number; gain: number }
/** the way to a point from the one before: it starts at (x0, y0), `d0` units on, and bends into the slope (ex, ey) */
export interface Leg extends Point { d0: number; x0: number; y0: number; ex: number; ey: number; bx: number; by: number; k: number }
/** something to keep clear of, or to pass close by: where it will be when the ship gets there */
interface Block { ds: number; x: number; y: number; r: number; key: number; cost: number; pays: boolean }
/** the blocks at one distance. A wall is a great many of them, so those get sorted into squares of the cross-section */
interface Plane { ds: number; all: Block[]; grid: Map<number, Block[]> | null }
const SQUARE = 12, NONE: Block[] = [];
const square = (x: number, y: number) => Math.floor((x + 120) / SQUARE) * 64 + Math.floor((y + 120) / SQUARE);
/** the blocks of a plane that may be within `reach` of their edge at (x, y) */
function blocksAt(p: Plane, x: number, y: number, reach: number): Block[] {
  if (p.all.length < 14) return p.all;
  if (!p.grid) {
    p.grid = new Map();
    for (const o of p.all) { const m = o.r + reach; for (let i = Math.floor((o.x - m + 120) / SQUARE); i <= Math.floor((o.x + m + 120) / SQUARE); i++) for (let j = Math.floor((o.y - m + 120) / SQUARE); j <= Math.floor((o.y + m + 120) / SQUARE); j++) { const k = i * 64 + j, c = p.grid.get(k); if (c) c.push(o); else p.grid.set(k, [o]); } }
  }
  return p.grid.get(square(x, y)) ?? NONE;
}

/** limits of the look ahead: units, s, points, how far a single leg may reach (units), and how often it is worked out, s */
const AHEAD = { min: 420, time: 1.7, max: 900, points: 150, leg: 300, every: 0.1 };
/** what things cost, s: a crash, a small rock to a ram plow, a missed ring, a pulse or a gun's shot, a wall, a second in a flare or in plasma */
const COST = { crash: 3, plow: 0.12, ring: 0.6, zap: 1.3, wall: 0.6, burn: 1.5 };
/**
 * How it holds the line: the nose takes about `turn` s to come round to a new direction, and `swing` is how much of a turn
 * it may ask for at once; it looks `look` s ahead on the line, and pulls back onto it at `hold` (1/s) with a stick gain of `gain`.
 */
export const HANDS = { turn: 0.2, swing: 1.3, every: 0.1, look: 0.14, hold: 5, gain: 8 };

/**
 * The coach of the Time Trial training: it flies alone, and as well as the rules let it. Ten times a second it works out the line
 * for the next second or two: of all the ways through the points worth flying to (the rings, pods, pads, and close past
 * each piece of debris), the quickest, counting what each is worth in time, the short cuts and the tracks' machines included.
 */
export class Coach {
  /** the line ahead, from the progress `from` on */
  path: Leg[] = []; from = 0;
  private due = 0; private seen: Obstacle[] = []; private spin = -10; private held = false; private use = false;
  /** how far off the line it holds: for flying it as a person would (tools/coach) */
  protected shake: [number, number] = [0, 0];
  protected hands = HANDS;
  constructor(readonly ship: Ship, readonly style: CoachStyle = SHARP) {}

  /** the route it takes through a fork */
  route(f: Fork): Route { return f.routes[this.style.routes[f.id] ?? -1] ?? f.routes.reduce((a, b) => (b.mult > a.mult ? b : a)); }

  update(race: Race, _dt: number): Controls {
    const sh = this.ship, c = idleControls(); c.throttle = 1;
    if (race.time >= this.due || sh.progress < this.from || sh.progress > this.from + 500) { this.due = race.time + this.hands.every; this.think(race); }
    [c.steerX, c.steerY] = this.stick(race);
    c.boost = sh.boosting && !sh.onReserves ? sh.boost > 0.006 : sh.boost >= this.style.boost;
    c.reserve = this.spare(race);
    const want = this.fire(race); c.perk = want && !this.use; this.use = want;
    return c;
  }

  /** where the line is `u` units from where it was worked out, and its slope there */
  protected on(u: number): [number, number, number, number] | null {
    const p = this.path.find(q => q.ds > u) ?? this.path[this.path.length - 1]; if (!p) return null;
    const d = u - p.d0, w = Math.exp(-d * p.k);
    return [p.x0 + p.ex * d + p.bx * (1 - w), p.y0 + p.ey * d + p.by * (1 - w), p.ex + p.bx * p.k * w, p.ey + p.by * p.k * w];
  }
  /** the stick that holds the line as it bends */
  protected stick(race: Race): [number, number] {
    const sh = this.ship, tr = race.track, v = Math.max(120, sh.v), rate = v * (sh.route?.mult ?? 1), at = sh.progress - this.from, p = this.on(at);
    if (!p) { const [x, y] = tr.lineAt(sh.progress + v * 0.4); return steerToward(tr, sh, x, y, 0.4); }
    const q = this.on(at + rate * this.hands.look)!; // (the nose lags the stick)
    return steerToward(tr, sh, sh.x + (q[2] * v + (p[0] + this.shake[0] - sh.x) * this.hands.hold), sh.y + (q[3] * v + (p[1] + this.shake[1] - sh.y) * this.hands.hold), 1, 0, this.hands.gain);
  }

  /** the Reserves: a spin for every near miss while there are any; what is left burns on the way home */
  protected spare(race: Race): boolean {
    const sh = this.ship, left = race.laps * race.track.length - sh.progress, home = left / Math.max(sh.v, 150) < sh.reserve * sh.st.boostSeconds / FLIGHT.boostBurn + 0.5;
    if (home) return this.held = sh.reserve > 0.005;
    if (this.spinNow(race) && this.spin !== sh.comboTime && race.time - sh.comboTime > 0.1) { this.spin = sh.comboTime; return !this.held && (this.held = true); }
    return this.held = false;
  }

  /** a spin to be had, and worth it: a Boost Junky keeps its spins for an open bottle, which makes them up to nearly four times as strong (1.53.0) */
  protected spinNow(race: Race): boolean { const sh = this.ship; return sh.trickOpen(race.time) && (sh.ability !== 'juiceUp' || sh.juice > 0); }

  /** the ability, alone on the track: as often as there is a charge, at its moment */
  protected fire(race: Race): boolean {
    const sh = this.ship, tr = race.track;
    if (race.phase !== 'racing' || race.time < 1 || !sh.abilityReady) return false;
    switch (sh.ability) {
      case 'towHook': return tr.anchors.length > 0 && !!tr.nextAnchor(sh.progress, 140, ABILITY.towHook.range - 60);
      case 'empPulse': return tr.guns.length > 0 && !sh.racer.kin && tr.guns.some(g => { const d = tr.delta(sh.progress, g.s), L = race.gunLocks[g.id]; return d > 0 && d < LOCK.jamRange * 0.8 && L.target === sh && L.jammedUntil <= race.time; });
      case 'phaseDash': return this.clearRun(race);
      case 'bombDrop': case 'ramCharge': return true;
      case 'juiceUp': return sh.boost < 1 - ABILITY.juiceUp.boost;
    }
  }
  /** a Phase Dash from here (the ship barely steers while it runs) would take it through the rings it passes, and round no bend */
  private clearRun(race: Race): boolean {
    const sh = this.ship, tr = race.track, D = ABILITY.phaseDash, v = Math.max(150, sh.v), far = Math.max(sh.v, sh.st.maxSpeed) * D.topMul * D.time * 1.1, sx = sh.latVx / v, sy = sh.latVy / v;
    for (let d = 0; d <= far; d += 60) { const [kx, ky] = tr.curveAt(sh.progress + d); if (Math.hypot(kx, ky) > 0.0015) return false; }
    if (tr.forks.length && tr.nextFork(sh.progress, far + 200)) return false;
    for (const g of tr.gates) { const d = tr.delta(sh.progress, g.s); if (d > 0 && d < far && Math.hypot(sh.x + sx * Math.min(d, 120) - g.cx, sh.y + sy * Math.min(d, 120) - g.cy) > tr.def.gateRadius * 0.6) return false; }
    return true;
  }

  // ---------------------------------------------------------------- the line ahead
  /** work out the line from where the ship is now */
  private think(race: Race) { const w = this.working(race); while (!w.next().done); }
  /** the same, a little at a time, for a game that has a frame to draw (game/trainer.ts) */
  protected *working(race: Race): Generator<void, void, void> {
    const sh = this.ship, at0 = sh.progress, tr = race.track, st = sh.st, R = tr.def.radius, W = this.style, now = race.time, L = tr.length;
    const fk = tr.forkAt(at0), v = Math.max(150, sh.v), rate = v * (fk ? Track.routeAt(fk, sh.x, sh.y).mult : 1), H = clamp(rate * AHEAD.time, AHEAD.min, AHEAD.max);
    const wide = st.perk === 'daredevil' ? DAREDEVIL.margin : FLIGHT.nearMissMargin, clear = W.clear, aimAt = wide * W.margin, sw = tr.wrap(at0), effect = v * sh.abilityT;
    const slopeX = sh.latVx / v, slopeY = sh.latVy / v;
    /** how far from straight on the ship can be `ds` units on */
    const off = (ds: number, x: number, y: number) => Math.hypot(x - sh.x - slopeX * ds * 0.4, y - sh.y - slopeY * ds * 0.4) - 24 - ds * 0.5;
    // the debris ahead, where it will be when the ship gets there
    const O: Block[] = [];
    for (const o of tr.obstaclesNear(at0 + H / 2, H / 2 + 6, this.seen)) {
      const ds = tr.delta(sw, o.s); if (ds < 2 || race.smashed.has(o.id)) continue;
      const t = now + ds / rate, echo = o.echo !== undefined, live = (at: number) => (echo ? Track.echoLive(o, sh.lap, at) : Track.solid(o, at));
      const on = live(t); if (!on && !((o.pulse || echo) && (live(t - 0.2) || live(t + 0.2)))) continue;
      const [x, y] = tr.obstaclePos(o, t), r = Race.reach(o); if (off(ds, x, y) > r + wide) continue;
      const key = o.group ?? o.id, ghostly = sh.phasing && ds < effect, past = ghostly || (sh.ramming && !o.massive && ds < effect);
      O.push({ ds, x, y, r, key, cost: past ? 0 : st.perk === 'ramPlow' && o.small ? COST.plow : COST.crash, pays: on && !ghostly && !sh.nearSeen.has(key) });
    }
    yield;
    O.sort((a, b) => a.ds - b.ds);
    const planes: Plane[] = [], many = new Map<number, number>();
    for (const o of O) { const p = planes[planes.length - 1]; if (p && o.ds - p.ds < 0.01) p.all.push(o); else planes.push({ ds: o.ds, all: [o], grid: null }); many.set(o.key, (many.get(o.key) ?? 0) + 1); }
    // the guns that have a line on us (frozen: it will fire along it)
    const guns = tr.guns.filter(g => { const d = tr.delta(sw, g.s), G = race.gunLocks[g.id]; return d > 0 && d < H && G.locked && G.jammedUntil <= now + d / rate && Track.pulseState(g.pulse, now + d / rate).on; }).map(g => ({ ds: tr.delta(sw, g.s), g }));
    // the points worth flying to
    const P: Point[] = [{ ds: 0, x: sh.x, y: sh.y, id: -1, gain: 0 }];
    const old = new Set(this.path.map(p => p.id)), cells = new Set<number>(), lim = R - 11;
    const routeAt = (ds: number) => { const f = tr.forkAt(at0 + ds); return f ? (f === fk ? Track.routeAt(f, sh.x, sh.y) : this.route(f)) : null; };
    const put = (ds: number, x: number, y: number, gain: number, id: number, must = false) => {
      if (ds < 8 || ds > H) return;
      if (!must) {
        if (P.length >= AHEAD.points || off(ds, x, y) > 0 || Math.hypot(x, y) > lim) return;
        const cell = Math.round(ds / 14) * 10000 + Math.round((x + 100) / 6) * 100 + Math.round((y + 100) / 6);
        if (!gain && cells.has(cell)) return;
        let lo = 0, hi = planes.length; while (lo < hi) { const m = (lo + hi) >> 1; if (planes[m].ds < ds - 6) lo = m + 1; else hi = m; }
        for (; lo < planes.length && planes[lo].ds < ds + 6; lo++) for (const o of blocksAt(planes[lo], x, y, wide)) if (o.cost > 1 && (o.x - x) ** 2 + (o.y - y) ** 2 < (o.r + clear * 0.8) ** 2) return;
        if (tr.forks.length) { const rt = routeAt(ds); if (rt) { const f = tr.forkAt(at0 + ds)!; if (Track.routeAt(f, x, y) !== rt) return; } }
        if (!gain) cells.add(cell);
      }
      P.push({ ds, x, y, id, gain: gain + (old.has(id) ? 0.03 : 0) });
    };
    const left = Math.max(0, race.laps * L - at0) / 380, rings: Point[] = [];
    for (let i = 0; i < tr.gates.length; i++) { const g = tr.gates[i], ds = tr.delta(sw, g.s); if (ds > 0 && ds < H) { rings.push({ ds, x: g.cx, y: g.cy, id: 1e7 + i, gain: 0.02 }); put(ds, g.cx, g.cy, 0.02, 1e7 + i); } }
    for (const p of tr.pickups) {
      const ds = tr.delta(sw, p.s); if (ds <= 0 || ds >= H) continue;
      const gain = p.kind === 'salvage' ? (sh.podStack < SALVAGE_SPEED.max ? SALVAGE_SPEED.per * left * 0.7 * W.pod : 0) : p.kind === 'boostPad' ? BOOST_PAD.boost * 2.4 + 0.12 : 0;
      if (gain > 0 && !sh.collected.has(`${sh.lap + (sw + ds >= L ? 1 : 0)}:${p.id}`)) put(ds, p.x, p.y, gain, 2e7 + p.id);
    }
    // openings: the blast doors', the Crown Rings' irises, the holes in the spine's frames
    for (const d of tr.doors) {
      const ds = tr.delta(sw, d.s); if (ds <= 0 || ds >= H) continue;
      const t = now + ds / rate, a = Track.doorAngle(d, t), rr = R * (d.iris ? 0.42 : 0.34);
      if (d.iris) put(ds, Math.cos(a) * rr, Math.sin(a) * rr, 0.01, 6e7 + d.id * 4); else for (const [i, k] of [0.9, 1.3, 1.7].entries()) put(ds, Math.cos(a) * rr * k, Math.sin(a) * rr * k, 0.3, 6e7 + d.id * 4 + i);
      if (d.iris && !(d.irisPulse && [-0.2, 0, 0.2].some(k => Track.pulseState(d.irisPulse!, t + k).on))) put(ds, 0, 0, 0.4, 6e7 + d.id * 4 + 3);
    }
    for (const b of tr.bulkheads) { const ds = tr.delta(sw, b.s); if (ds > 0 && ds < H && routeAt(ds)?.index === b.route) put(ds, b.x, b.y, 0.05, 7e7 + b.id, true); }
    for (const g of tr.gantries) { const ds = tr.delta(sw, g.s); if (ds > 0 && ds < H) put(ds, Track.gantryX(g, now + ds / rate), g.y - g.h - 10, 0.3, 8e7 + g.id); }
    // close past each piece of debris
    for (const o of O) if (o.pays && o.cost && many.get(o.key)! < 60) for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + o.key, d = o.r + aimAt; put(o.ds, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, 0, 3e7 + o.key * 6 + k); }
    // the sections where being in the right part of the tube is a short cut, or a burn
    const zone = this.zones(race, now, rate, H);
    for (let k = Math.ceil(at0 / 80); k * 80 < at0 + H; k++) {
      const s = k * 80, ds = s - at0, rt = routeAt(ds), [lx, ly] = rt ? [Math.cos(rt.mid) * R * 0.55, Math.sin(rt.mid) * R * 0.55] : tr.lineAt(s);
      put(ds, lx, ly, 0, 5e7 + k * 10);
      if (k % 2) for (let i = 0; i < 5; i++) put(ds, lx + Math.cos(i * 1.257) * 26, ly + Math.sin(i * 1.257) * 26, 0, 5e7 + k * 10 + 1 + i);
      if (zone) for (const [i, [x, y]] of zone.spots(s).entries()) put(ds, x, y, 0, 9e7 + k * 20 + i);
    }
    { const rt = routeAt(H - 1), [x, y] = rt ? [Math.cos(rt.mid) * R * 0.55, Math.sin(rt.mid) * R * 0.55] : tr.lineAt(at0 + H); P.push({ ds: H, x, y, id: 4e7, gain: 0 }); }
    yield;
    P.sort((a, b) => a.ds - b.ds);
    // the quickest way through them, leg by leg
    const n = P.length, best = new Float64Array(n).fill(-1e9), from = new Int16Array(n).fill(-1), sx = new Float64Array(n), sy = new Float64Array(n), last = new Float64Array(n), chain = new Int8Array(n);
    best[0] = 0; sx[0] = slopeX; sy[0] = slopeY; last[0] = Math.max(-FLIGHT.comboWindow, sh.comboTime - now); chain[0] = now - sh.comboTime < FLIGHT.comboWindow ? sh.combo : 0;
    const share = Race.rushShare(sh, 1) * st.maxSpeed / v, bar = st.boostSeconds / FLIGHT.boostBurn * st.boostPower * st.maxSpeed / v;
    const reach = tr.def.gateRadius * 0.8, ghost = st.perk === 'ghostLine', swing = sh.turn * this.hands.turn * this.hands.swing, back = -rate * this.hands.turn;
    let o0 = 0;
    for (let i = 0; i < n - 1; i++) {
      if (best[i] < -1e8) continue;
      if (i % 3 === 2) yield;
      const a = P[i];
      while (o0 < planes.length && planes[o0].ds <= a.ds) o0++;
      for (let j = i + 1; j < n; j++) {
        const b = P[j], ds = b.ds - a.ds; if (ds < 10) continue; if (ds > AHEAD.leg) break;
        const mx = (b.x - a.x) / ds, my = (b.y - a.y) / ds, m2 = mx * mx + my * my; if (m2 > 0.3) continue;
        // the nose comes round over `turn` seconds, so a leg starts the way the last one ended and bends into its own direction
        const tt = ds / rate, end = Math.exp(-tt / this.hands.turn), k = this.hands.turn * (1 - end) / tt, ex = (mx - sx[i] * k) / (1 - k), ey = (my - sy[i] * k) / (1 - k), turn = Math.hypot(ex - sx[i], ey - sy[i]);
        if (turn > swing) continue;
        const bx = -(sx[i] - ex) * back, by = -(sy[i] - ey) * back;
        let val = best[i] + b.gain - tt * m2 * 0.5 - turn * turn * 0.25;
        if (val + 1.2 < best[j]) continue;
        for (const g of rings) if (g.ds > a.ds && g.ds <= b.ds + 0.01) { const u = g.ds - a.ds, w = 1 - Math.exp(u / back); if (Math.hypot(a.x + ex * u + bx * w - g.x, a.y + ey * u + by * w - g.y) > reach) val -= COST.ring; }
        for (const { ds: gd, g } of guns) if (gd > a.ds && gd <= b.ds) { const u = gd - a.ds, w = 1 - Math.exp(u / back); if (tr.gunMiss(g, race.gunLocks[g.id].aim, a.x + ex * u + bx * w, a.y + ey * u + by * w) < LOCK.width + FLIGHT.shipHitRadius + 5) val -= COST.zap; }
        let t0 = last[i], ch = chain[i];
        flight: for (let q = o0; q < planes.length; q++) {
          const pl = planes[q]; if (pl.ds > b.ds + 0.01) break;
          const u = pl.ds - a.ds, w = 1 - Math.exp(u / back), x = a.x + ex * u + bx * w, y = a.y + ey * u + by * w, at = pl.ds / rate;
          for (const o of blocksAt(pl, x, y, wide)) {
            const d2 = (x - o.x) ** 2 + (y - o.y) ** 2; if (d2 > (o.r + wide) ** 2) continue;
            const d = Math.sqrt(d2);
            if (d < o.r + clear) { val -= o.cost * (d < o.r ? 1 : (o.r + clear - d) / clear); if (val + 1.2 < best[j]) break flight; }
            if (o.pays && d >= o.r && d < o.r + wide * 0.92) {
              const since = at - t0; if (since < 0.02) continue;
              ch = since < FLIGHT.comboWindow ? Math.min(FLIGHT.maxCombo, ch + 1) : 1; t0 = at;
              val += W.near * (share * Math.min(FLIGHT.rushTime, since) + FLIGHT.nearMissBoost * (1 + 0.15 * (ch - 1)) * bar);
            }
          }
        }
        if (zone) { const m = Math.ceil(ds / 30); for (let q = 1; q <= m; q++) { const u = ds * q / m, w = 1 - Math.exp(u / back); val += zone.worth(a.ds + u, a.x + ex * u + bx * w, a.y + ey * u + by * w, ds / m); } }
        if (ghost && val + 0.03 > best[j]) { let on = 0; for (let q = 1; q <= 4; q++) { const u = ds * q / 4, w = 1 - Math.exp(u / back), [lx, ly] = tr.lineAt(at0 + a.ds + u); if (Math.hypot(a.x + ex * u + bx * w - lx, a.y + ey * u + by * w - ly) < GHOST_LINE.on + 1) on++; } val += W.line * (GHOST_LINE.speed - 1) * tt * on / 4; }
        if (val > best[j]) { best[j] = val; from[j] = i; sx[j] = ex + (sx[i] - ex) * end; sy[j] = ey + (sy[i] - ey) * end; last[j] = t0; chain[j] = ch; }
      }
    }
    let end = n - 1; if (best[end] < -1e8) { end = 0; for (let j = 1; j < n; j++) if (best[j] > -1e8 && P[j].ds > P[end].ds) end = j; }
    const way: Leg[] = [], k = -1 / back;
    for (let j = end; j > 0; j = from[j]) {
      const i = from[j], a = P[i], b = P[j], ds = b.ds - a.ds, q = (1 - Math.exp(-ds * k)) / (ds * k), ex = ((b.x - a.x) / ds - sx[i] * q) / (1 - q), ey = ((b.y - a.y) / ds - sy[i] * q) / (1 - q);
      way.push({ ...b, d0: a.ds, x0: a.x, y0: a.y, ex, ey, bx: (sx[i] - ex) / k, by: (sy[i] - ey) / k, k });
    }
    this.path = way.reverse(); this.from = at0;
  }

  /**
   * The sections ahead where it matters which part of the tube the ship is in: the reactor's hot lane, the carrier channel,
   * the Heart's inner lane and the edge of a plasma lane all carry it (a short cut), and their pulses, the flares and the
   * launch corridor's walls cost. Null where there are none.
   */
  private zones(race: Race, now: number, rate: number, H: number): { spots: (s: number) => [number, number][]; worth: (ds: number, x: number, y: number, len: number) => number } | null {
    const sh = this.ship, at0 = sh.progress, lap = sh.lap, safe = sh.phasing || sh.ramming, tr = race.track, R = tr.def.radius, s0 = tr.wrap(at0), L = tr.length;
    const ahead = (a: number, b: number) => { const d = tr.delta(s0, a); return (d > 0 && d < H) || (s0 >= a && s0 <= b) || (s0 + L >= a && s0 + L <= b); };
    const lanes = tr.sections.filter(x => (x.kind === 'reactor' || x.kind === 'well') && ahead(x.s0, x.s1)), choirs = tr.choirs.filter(c => ahead(c.s0, c.s1));
    const engines = tr.engines.filter(e => ahead(e.s, e.s + e.len)), flares = tr.flares.some(f => ahead(f.s0, f.s1)), launches = tr.launches.filter(l => ahead(l.s0, l.s1));
    if (!lanes.length && !choirs.length && !engines.length && !flares && !launches.length) return null;
    // which way the lane is, every 40 units (it takes some working out)
    const dirs = new Map<number, [number, number, number, boolean] | null>();
    const lane = (s: number) => {
      const key = Math.round(s / 40); let d = dirs.get(key);
      if (d === undefined) {
        const w = tr.wrap(key * 40), x = lanes.find(q => w >= q.s0 && w <= q.s1);
        if (!x) d = null; else if (x.kind === 'well') { const [hx, hy] = tr.heartDir(w); d = [hx, hy, WELL.lane, true]; } else d = [tr.innerSign(w), 0, 0.42, false];
        dirs.set(key, d);
      }
      return d;
    };
    return {
      spots: s => {
        const out: [number, number][] = []; if (!this.style.lanes) return out;
        const d = lane(s), w = tr.wrap(s), t = now + (s - at0) / rate;
        if (d) for (const [k, side] of [[0.2, 0], [0.3, 0.25], [0.3, -0.25], [0.08, 0]]) out.push([(d[0] * (d[2] + k) - d[1] * side) * R, (d[1] * (d[2] + k) + d[0] * side) * R]);
        for (const c of choirs) if (w >= c.s0 && w <= c.s1) for (const [x, y] of [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]] as const) out.push([x, y]);
        for (const e of engines) if (w >= e.s && w <= e.s + e.len && Track.plasmaReach(e, t, w - e.s)) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, rr = PLASMA.core + PLASMA.edge * 0.55; out.push([e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr]); }
        return out;
      },
      worth: (ds, x, y, len) => {
        const s = at0 + ds, w = tr.wrap(s), t = now + ds / rate, tt = len / rate, d = lanes.length ? lane(s) : null; let val = 0;
        const go = this.style.lanes ? 1 : 0;
        if (d && x * d[0] + y * d[1] > R * (d[2] + 0.03)) {
          if (!d[3]) val += go * tt * (1 - 1 / 1.45);
          else { const hs = Track.heartState(lap, t); val += go * tt * (1 - 1 / WELL.mult); if ((hs.on || hs.next < 0.15) && !safe) val -= COST.zap * tt * 4; }
        }
        for (const c of choirs) if (w >= c.s0 && w <= c.s1) {
          const r = Math.hypot(x, y); if (r > CHOIR.r + 2) continue;
          if (r < CHOIR.r - 1) val += go * tt * (1 - 1 / CHOIR.mult);
          const z = tr.choirAt(s, t); if (z?.on && w > z.hot0 - 40 && w < z.hot1 + 40) val -= COST.zap / 3;
        }
        for (const e of engines) {
          const u = w - e.s; if (u < 0 || u > e.len) continue;
          const r = Math.hypot(x - e.x, y - e.y); if (r > PLASMA.core + PLASMA.edge || !(Track.plasmaReach(e, t, u) || Track.plasmaReach(e, t + 0.15, u))) continue;
          if (r < PLASMA.core + 2) val -= COST.burn * tt + 0.1; else if (Track.plasmaReach(e, t, u)) val += go * tt * (1.5 - 1 / PLASMA.mult);
        }
        if (flares) {
          for (const k of [0, 0.15]) if (tr.flareAt(s, t + k)?.hot && !tr.shaded(s, x, y)) { val -= COST.burn * tt; break; }
          for (const p of tr.plates) { if (w < p.s0 - 6 || w > p.s1) continue; const c = Math.cos(p.angle), sn = Math.sin(p.angle), along = x * c + y * sn - p.d, perp = -x * sn + y * c; if (Math.abs(along) < 11 && Math.abs(perp) < p.half + 5) val -= COST.wall; }
        }
        for (const l of launches) if (w >= l.s0 && w <= l.s1) { const q = Track.launchState(l, t); if (y > q.ceil * R - 13 || Math.abs(x) > q.half * R - 13) val -= COST.wall; }
        return val;
      },
    };
  }
}
