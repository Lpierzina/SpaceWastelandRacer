import { ABILITY, CHARGES, steerToward, type Controls, type Race, type Ship } from './race';
import { CHOIR, FORK, LOCK, PLASMA, Track, WELL, type Obstacle, type Route } from './track';
import { clamp, rng } from '../core/rng';

/** the sharpest bend (rad per unit) an AI pilot will start a Phase Dash into: the ship barely steers while it runs */
const DASH_BEND = 0.0015;

/**
 * Per-ship AI brain: follows gate centres, dodges debris, boosts on straights, fires its ability at a sensible moment
 * (or before long), and rubber-bands lightly. Flies the same free-flight model as the player.
 */
export class AiPilot {
  /** how sharp and how pushy it flies, 0..1 */
  protected get skill() { return this.ship.racer.aiSkill; }
  protected get aggro() { return this.ship.racer.aiAggro; }
  /** how far it already leans to the gate after the next one as it reaches the next: 0.5 is halfway */
  protected lean = 0.5;
  private near: Obstacle[] = [];
  private rand: () => number;
  private wobble = 0;
  private wobbleT = 0;
  /** when the ability came ready (-1: it isn't), and how long it waits for its moment before any will do, s */
  private readyAt = -1; private useBy = 0; private rest = 0; private perkWas = false;
  /** the near miss it last thought about spinning for, and how long after it the spin comes, s (Infinity: not for this one) */
  private trickFor = -10; private trickIn = Infinity; private burning = false;
  private c: Controls = { steerX: 0, steerY: 0, throttle: 1, brake: 0, boost: false, perk: false, reserve: false };
  /** fork route picked for the coming fork (key: fork and lap) */
  protected pick: { key: number; route: Route } | null = null;
  /** leaning on a rival: seconds left of the shove, and of the pause before the next one */
  private nudgeT = 0; private nudgeCool = 0; private mark: Ship | null = null;
  /** a Crown Ring's iris: the ring (by lap) the pilot committed to threading, or passing by the opening */
  private ring: { key: number; iris: boolean } | null = null;
  /** the Silent Choir: whether to sidestep the gun locked on us (decided once per shot), and whether to ride the carrier channel this lap */
  private dodge: { key: number; go: boolean } | null = null;
  private ride: { key: number; go: boolean } | null = null;
  /** the last bomb met: whether the pilot saw it in time */
  private bomb: { id: number; go: boolean } | null = null;
  /** rubber-band to the player (off for bots in online races: there is no one player to keep close to) */
  band = true;
  constructor(readonly ship: Ship, seed: number) { this.rand = rng(seed); }

  /** the stick that flies its line: the next gates and openings, round whatever is in the way */
  protected aim(race: Race, dt: number): [number, number] {
    const sh = this.ship, tr = race.track, skill = this.skill, aggro = this.aggro, R = tr.def.radius;
    const look = 40 + sh.v * 0.6;
    // aim between the next gate center and the one after, based on distance
    const g = tr.gates[sh.nextGate], g2 = tr.gates[(sh.nextGate + 1) % tr.gates.length];
    const dg = tr.delta(sh.progress, g.s);
    const blend = clamp(1 - dg / 400, 0, 1) * this.lean;
    let tx = g.cx + (g2.cx - g.cx) * blend, ty = g.cy + (g2.cy - g.cy) * blend;
    // reactor shortcut: aggressive pilots cut the corner when healthy
    const sec = tr.sectionAt(sh.progress + 120);
    if (sec?.kind === 'reactor' && aggro > 0.65 && sh.hullFrac > 0.55) { const sgn = tr.innerSign(sh.progress); tx = sgn * R * 0.6; ty = 0; }
    // blast doors: aim for where the opening will be when we get there
    const nd = !sh.ramming ? tr.nextDoor(sh.progress, 60 + sh.v * 0.9) : null;
    const door = nd && (!sh.phasing || sh.abilityT < nd.dist / Math.max(80, sh.v) + 0.15) ? nd : null; // out of phase by the time it gets there
    if (door) { // a gate first: fly the gate (off-centre, already leaning to the door's line), then the door
      const d = door.door, at = race.time + door.dist / Math.max(80, sh.v);
      // a Crown Ring's iris: the sharp, bold pilots thread the middle if it will be open when they get there
      // decide once, at the edge of the run-in, and stick to it: swerving out of the middle late is how the ring gets you
      const key = Math.floor(sh.progress / tr.length) * 1000 + d.id;
      if (d.iris && d.irisPulse && door.dist < 240 && this.ring?.key !== key)
        this.ring = { key, iris: skill + aggro > 1.4 && sh.hullFrac > 0.45 && ![-0.35, -0.15, 0, 0.15, 0.35].some(k => Track.pulseState(d.irisPulse!, at + k).on) };
      const iris = !!d.iris && this.ring?.key === key && this.ring.iris;
      let dx = 0, dy = 0;
      if (!iris) { const a = Track.doorAngle(d, at), rr = d.iris ? R * 0.42 : R * (0.34 + (1 - skill) * 0.1); dx = Math.cos(a) * rr; dy = Math.sin(a) * rr; }
      if (door.dist < dg) { tx = dx; ty = dy; }
      else if (d.iris) { // the ring is just past the gate: take the gate on the ring's side
        const ox = dx - g.cx, oy = dy - g.cy, m = Math.hypot(ox, oy), k = Math.min(1, tr.def.gateRadius * 0.7 / Math.max(1, m));
        tx = g.cx + ox * k; ty = g.cy + oy * k;
      }
    }
    // solar flare alley: with a flare coming or on, get into the shade of the plates (lean on the far side of the tube)
    const fl = tr.flares.length ? tr.flareAt(sh.progress, race.time) : null;
    if (fl && (fl.on || fl.charge > 0.25 - skill * 0.2)) {
      const f = fl.flare, c = Math.cos(f.angle), sn = Math.sin(f.angle), along = tx * c + ty * sn, perp = -tx * sn + ty * c;
      const a2 = Math.min(along, R * 0.3 - 18), p2 = clamp(perp, -R * 0.42 + 10, R * 0.42 - 10);
      tx = c * a2 - sn * p2; ty = sn * a2 + c * p2;
    }
    // the Silent Choir: a gun locked on us, and the carrier channel
    if (tr.guns.length) [tx, ty] = this.sidestep(race, tx, ty);
    if (tr.choirs.length) [tx, ty] = this.carrier(race, tx, ty);
    // Halcyon Yards: crane loads, welding beams, plasma lanes, the launch corridor
    if (tr.gantries.length || tr.welds.length || tr.engines.length || tr.launches.length) [tx, ty] = this.yards(race, tx, ty);
    // the Veil Heart: the orbit's inner lane, out of it when a pulse is due
    if (tr.def.heart) [tx, ty] = this.heart(race, tx, ty);
    // forks: pick a route on the way in (aggressive and healthy pilots take the short ones), then fly down it
    let route: Route | null = null;
    const nf = tr.forks.length ? tr.nextFork(sh.progress, 700) : null;
    if (nf) {
      if (nf.dist <= 0) route = Track.routeAt(nf.fork, sh.x, sh.y);
      else {
        const key = nf.fork.id * 1000 + Math.floor((sh.progress + nf.dist) / tr.length);
        if (this.pick?.key !== key) this.pick = { key, route: this.chooseRoute(nf.fork.routes) };
        if (nf.dist < 260 || tr.delta(sh.progress, g.s) > nf.dist) route = this.pick.route;
      }
      if (route) { const rr = (FORK.hub + R) * 0.5; tx = Math.cos(route.mid) * rr; ty = Math.sin(route.mid) * rr; }
      // the titan's spine: line up with the hole in the next bulkhead frame
      const bh = route && tr.bulkheads.length ? tr.nextBulkhead(sh.progress, 90 + sh.v * 0.8, nf.fork.id, route.index) : null;
      if (bh) { tx = bh.bh.x; ty = bh.bh.y; }
    }
    // debris avoidance (nothing to dodge while out of phase or shields-up)
    const sw = tr.wrap(sh.progress);
    if (!sh.phasing) for (const o of tr.obstaclesNear(sh.progress + look * 0.5, look * 0.5, this.near)) {
      if (race.smashed.has(o.id)) continue;
      if (sh.ramming && !o.massive) continue; // shields up: only the great hulls are worth going round
      const ahead = tr.delta(sw, o.s); if (ahead < 0) continue;
      // a battle echo: only dodged if it will be firing when we get there (and the pilot has learnt the rhythm)
      if (o.echo !== undefined) { const at = race.time + ahead / Math.max(80, sh.v); if (![-0.3, 0, 0.3].some(k => Track.echoLive(o, sh.lap, at + k))) continue; }
      if (sh.racer.perk === 'ramPlow' && o.small) continue;
      if (o.door && tr.def.theme === 'cinder') continue; // the Crown Rings turn: aimed for above, by where the opening will be
      if (o.gantry || o.weld) continue; // the yard's moving machines: planned for above, by where they will be
      const [ox, oy] = tr.obstaclePos(o, race.time);
      const clear = o.r + 9 + (1 - skill) * 4;
      const dx = tx - ox, dy = ty - oy, d = Math.hypot(dx, dy);
      if (d < clear) {
        const k = (clear - d) / Math.max(d, 0.5);
        const sideX = d > 0.5 ? dx : (sh.x >= ox ? 1 : -1), sideY = d > 0.5 ? dy : 0;
        tx += sideX * k * 1.2; ty += sideY * k * 1.2;
      }
    }
    // a bomb hanging in the way: a sharp pilot sees it in time and swings round it (decided once for each)
    for (const b of race.bombs) {
      const ahead = b.progress - sh.progress;
      if (b.owner === sh || sh.phasing || sh.ramming || ahead < 0 || ahead > sh.v * 0.9) continue;
      if (this.bomb?.id !== b.id) this.bomb = { id: b.id, go: this.rand() < skill * 0.55 };
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy), clear = 26;
      if (this.bomb.go && d < clear) { const ux = d > 0.5 ? dx / d : sh.x >= b.x ? 1 : -1, uy = d > 0.5 ? dy / d : 0; tx = b.x + ux * clear; ty = b.y + uy * clear; }
    }
    // lean on a rival alongside: aggressive pilots (every local on a brawl track) shove you toward the debris
    this.nudge(race, dt, route);
    if (this.mark) { tx = this.mark.x + (this.mark.x - sh.x) * 0.4; ty = this.mark.y + (this.mark.y - sh.y) * 0.4; }
    const lim = R - 12; const tr2 = Math.hypot(tx, ty); if (tr2 > lim) { tx *= lim / tr2; ty *= lim / tr2; }
    // human-ish imprecision
    this.wobbleT -= dt; if (this.wobbleT <= 0) { this.wobbleT = 0.6 + this.rand(); this.wobble = (this.rand() - 0.5) * (1 - skill) * 55; }
    const precise = route?.style === 'ribs' || (door?.door.iris && tx === 0 && ty === 0);
    tx += this.wobble * (precise ? 0.05 : route ? 0.3 : 1);
    if (route && route.style !== 'ribs') [tx, ty] = Track.intoRoute(route, tx, ty, R); // stay in the route, clear of its walls
    return steerToward(tr, sh, tx, ty, 0.36 + (1 - skill) * 0.4);
  }

  update(race: Race, dt: number): Controls {
    const sh = this.ship, tr = race.track, skill = this.skill, aggro = this.aggro;
    [this.c.steerX, this.c.steerY] = this.aim(race, dt);
    this.c.throttle = 1; this.c.brake = 0;
    const straight = tr.curvature(sh.progress, 220) < 0.08;
    // save up, then spend it in one go: a bar that isn't being used refills only after a pause (FLIGHT.boostWait)
    this.c.boost = (sh.boosting && !sh.onReserves ? sh.boost > 0.03 : sh.boost > 0.55 - aggro * 0.25 && straight) && !this.nursing(race);
    this.c.reserve = this.wantReserves(race, straight);
    // ability: a press is one step of the button going down
    const want = this.wantAbility(race);
    this.c.perk = want && !this.perkWas; this.perkWas = want;
    // rubber band relative to the player (light touch)
    const p = race.ships.find(s => s.isPlayer);
    let band = 0;
    if (p && this.band) { const gap = sh.progress - p.progress; band = gap < -350 ? 0.06 : gap > 450 ? -0.06 : 0; }
    sh.aiSpeed = 0.88 + skill * 0.1 + band;
    return this.c;
  }

  /**
   * A gun that has picked us: once its aim freezes (or nearly), get off the line before we reach it. Whether the pilot
   * reacts is decided once per shot, by skill (the Choir's sisters are slow to react: they keep listening).
   */
  private sidestep(race: Race, tx: number, ty: number): [number, number] {
    const sh = this.ship, tr = race.track, ng = tr.nextGun(sh.progress, 60 + sh.v * 1.5);
    if (!ng || sh.phasing || sh.ramming) return [tx, ty];
    const g = ng.gun, L = race.gunLocks[g.id], st = Track.pulseState(g.pulse, race.time);
    if (L.target !== sh || L.jammedUntil > race.time || !(L.locked || st.charge > LOCK.freeze - 0.15)) return [tx, ty];
    const key = g.id * 100000 + L.cycle;
    if (this.dodge?.key !== key) this.dodge = { key, go: this.rand() < this.skill * this.skill * 0.9 };
    if (!this.dodge.go) return [tx, ty];
    const [ox, oy] = tr.gunMount(g), nx = -Math.sin(L.aim), ny = Math.cos(L.aim);
    const side = nx * (sh.x - ox) + ny * (sh.y - oy) >= 0 ? 1 : -1, off = nx * (tx - ox) + ny * (ty - oy), want = side * 20;
    if (off * side >= 18) return [tx, ty];
    return [tx + nx * (want - off), ty + ny * (want - off)];
  }

  /**
   * The Choir Rings: on the way in, the bold pilots work out whether a pulse would catch them in the channel and ride it
   * if not (or ride anyway and duck out); in it, a pulse coming straight at them is a reason to step out of the channel.
   */
  private carrier(race: Race, tx: number, ty: number): [number, number] {
    const sh = this.ship, tr = race.track, ch = tr.choirs[0], w = tr.wrap(sh.progress), d = tr.delta(w, ch.s0);
    const inSec = w >= ch.s0 && w <= ch.s1;
    if (!inSec && (d < 0 || d > 320)) return [tx, ty];
    const key = Math.floor((sh.progress + Math.max(0, d)) / tr.length);
    const len = ch.s1 - ch.s0, rate = Math.max(120, sh.v) * CHOIR.mult;
    if (this.ride?.key !== key) {
      const skill = this.skill, aggro = this.aggro;
      let clear = true;
      const t0 = race.time + Math.max(0, d) / Math.max(120, sh.v);
      for (let t = t0; t < t0 + len / rate && clear; t += 0.05) {
        const p = ch.s0 + (t - t0) * rate, st = Track.pulseState(ch.pulse, t);
        if (!st.on) continue;
        const front = ch.s1 - (len + CHOIR.band) * (st.u / ch.pulse.on);
        if (p > front - 60 && p < front + CHOIR.band + 60) clear = false;
      }
      this.ride = { key, go: skill + aggro > 1.25 && sh.hullFrac > 0.4 && (clear || this.rand() < aggro * 0.5) };
    }
    if (!this.ride.go) return [tx, ty];
    const cz = tr.choirAt(sh.progress, race.time);
    const duck = inSec && !!cz?.on && cz.front > w - 30 && cz.front - w < (rate + CHOIR.sweep) * (0.3 + (1 - this.skill) * 0.2);
    if (duck) { const r = Math.hypot(sh.x, sh.y) || 1, rr = CHOIR.r + 16; return [sh.x / r * rr, sh.y / r * rr]; }
    return [0, 0];
  }

  /**
   * Halcyon Yards. Crane loads: go under where the load will be when we get there (the bold ones skim it for the DIVE).
   * Welding beams: if the arm will be welding as we pass, stay on our side of where its beam will be. Plasma lanes:
   * lit or about to light, get out of the core; the bold ride the edge. The launch corridor: under the belly, inside the clamps.
   */
  private yards(race: Race, tx: number, ty: number): [number, number] {
    const sh = this.ship, tr = race.track, R = tr.def.radius, skill = this.skill, aggro = this.aggro, v = Math.max(80, sh.v);
    if (sh.phasing) return [tx, ty];
    const ng = tr.nextGantry(sh.progress, 70 + v * 1.1);
    if (ng) {
      const g = ng.g, at = race.time + Math.max(0, ng.dist) / v, gx = Track.gantryX(g, at), bottom = g.y - g.h;
      if (Math.abs(tx - gx) < g.w + 14 && ty > bottom - 12) ty = Math.max(-R + 16, bottom - 11 - (1 - skill) * 8 - (aggro > 0.6 ? 0 : 5));
    }
    const nw = tr.nextWeld(sh.progress, 60 + v);
    if (nw) {
      const w = nw.w, at = race.time + Math.max(0, nw.dist) / v;
      if ([-0.3, 0, 0.3].some(k => Track.pulseState(w.pulse, at + k).on || Track.pulseState(w.pulse, at + k).charge > 0.6)) {
        const [ox, oy] = tr.weldMount(w), a = Track.weldAim(w, at), nx = -Math.sin(a), ny = Math.cos(a);
        const side = nx * (sh.x - ox) + ny * (sh.y - oy) >= 0 ? 1 : -1, off = nx * (tx - ox) + ny * (ty - oy), want = side * (22 + (1 - skill) * 6);
        if (off * side < Math.abs(want)) { tx += nx * (want - off); ty += ny * (want - off); }
      }
    }
    if (tr.engines.length) for (const e of tr.enginesAt(sh.progress, 60 + v * 0.6)) {
      const now = Track.pulseState(e.pulse, race.time), soon = Track.pulseState(e.pulse, race.time + 0.5);
      if (!now.on && !soon.on && soon.charge < 0.5) continue;
      const ride = skill + aggro > 1.3 && sh.hullFrac > 0.35;
      const r = Math.hypot(tx - e.x, ty - e.y), want = ride ? PLASMA.core + PLASMA.edge * 0.55 : PLASMA.core + PLASMA.edge + 10;
      if (r < want || (ride && r < want + 30)) { const ux = r > 0.5 ? (tx - e.x) / r : 1, uy = r > 0.5 ? (ty - e.y) / r : 0; tx = e.x + ux * want; ty = e.y + uy * want; }
    }
    const l = tr.launches.length ? tr.launchAt(sh.progress, v * 1.2) : null;
    if (l) {
      const st = Track.launchState(l, race.time + 0.7), half = st.half * R - 16;
      ty = Math.min(ty, st.ceil * R - 16); tx = clamp(tx, -half, half);
    }
    return [tx, ty];
  }

  /**
   * The Veil Heart's Heart Orbit: the inner lane on the Heart's side is quicker (and a sling if you hold it), but a pulse
   * slams it. Ride it while the Heart is quiet; with a pulse due, get out to the outer side (or stay, out of phase).
   */
  private heart(race: Race, tx: number, ty: number): [number, number] {
    const sh = this.ship, tr = race.track, R = tr.def.radius, skill = this.skill, aggro = this.aggro;
    const w = tr.sections.find(x => x.kind === 'well'); if (!w) return [tx, ty];
    const p = tr.wrap(sh.progress), d = tr.delta(p, w.s0), inSec = p >= w.s0 && p <= w.s1;
    if (!inSec && (d < 0 || d > 200)) return [tx, ty];
    const hs = Track.heartState(sh.lap, race.time), phase = sh.phasing || (sh.ability === 'phaseDash' && sh.abilityReady);
    const due = hs.on || hs.next < 0.9 + (1 - skill) * 0.8;
    const [hx, hy] = tr.heartDir(inSec ? sh.progress : w.s0 + tr.length * Math.floor(sh.progress / tr.length));
    const ride = sh.hullFrac > 0.3 && skill + aggro > 1.0 && (!due || phase);
    const along = ride ? R * (WELL.lane + 0.2) : -R * 0.2 * (1 - skill * 0.3);
    return [tx * 0.3 + hx * along, ty * 0.3 + hy * along];
  }

  /** Score each route: how short it is against how risky, by temperament and hull; a little noise so the field splits. */
  protected chooseRoute(routes: Route[]): Route {
    const sh = this.ship, aggro = this.aggro;
    let best = routes[0], bestScore = -Infinity;
    for (const rt of routes) {
      const risk = rt.risk * (sh.racer.perk === 'ramPlow' && rt.style === 'scrap' ? 0.5 : 1) * (rt.style === 'pulse' && sh.ability === 'phaseDash' ? 0.25 : 1);
      const score = rt.mult - risk * (0.25 + 0.6 * (1 - aggro)) - (sh.hullFrac < 0.45 ? risk * 0.8 : 0) + (this.rand() - 0.5) * 0.3;
      if (score > bestScore) { bestScore = score; best = rt; }
    }
    return best;
  }

  /**
   * Shoving: with a rival right alongside (and no wall between you), an aggressive pilot steers into them for a moment,
   * then backs off before trying again. Every pilot does it on a brawl track (TrackDef.brawl), the hotheads anywhere.
   */
  protected nudge(race: Race, dt: number, route: Route | null) {
    const sh = this.ship, tr = race.track, aggro = this.aggro;
    this.nudgeT -= dt; this.nudgeCool -= dt;
    if (this.mark && (this.nudgeT <= 0 || this.mark.respawn > 0 || Math.abs(this.mark.progress - sh.progress) > 30)) { this.mark = null; this.nudgeCool = (tr.def.brawl ? 1.2 : 2.5) + this.rand() * 2; }
    if (this.mark || this.nudgeCool > 0 || sh.phasing || race.time < 4) return;
    if (aggro < (tr.def.brawl ? 0.45 : 0.8)) return;
    const nf = tr.forks.length ? tr.nextFork(sh.progress, 160) : null;
    if (nf && nf.dist > -40) return; // not into a wall nose
    const ahead = tr.sectionAt(sh.progress + 80)?.kind;
    if (ahead === 'doors' || ahead === 'rings') return;
    for (const o of race.ships) {
      if (o === sh || o.respawn > 0 || o.finished || o.phasing) continue;
      if (Math.abs(o.progress - sh.progress) > 18 || Math.hypot(o.x - sh.x, o.y - sh.y) > 34) continue;
      if (route && nf && Track.routeAt(nf.fork, o.x, o.y) !== route) continue; // a wall between you
      if (this.rand() > aggro) { this.nudgeCool = 0.8; return; }
      this.mark = o; this.nudgeT = 0.5 + this.rand() * 0.4; return;
    }
  }

  /** nothing worse than an easy bend for as far as a Phase Dash started now would go */
  private straight(race: Race): boolean {
    const sh = this.ship, D = ABILITY.phaseDash, far = Math.max(sh.v, sh.st.maxSpeed) * D.topMul * D.time;
    for (let d = 0; d <= far; d += 60) { const [kx, ky] = race.track.curveAt(sh.progress + d); if (Math.hypot(kx, ky) > DASH_BEND) return false; }
    return true;
  }

  /** Phase Dash timing on the Veil Heart: a pulse within half a second, and we're where it hits (corridor or inner lane). */
  private pulseDue(race: Race): boolean {
    const sh = this.ship, tr = race.track, hs = Track.heartState(sh.lap, race.time);
    if (!(hs.next < 0.45 || hs.on)) return false;
    const fk = tr.forkAt(sh.progress);
    if (fk && Track.routeAt(fk, sh.x, sh.y).style === 'pulse') return true;
    if (tr.sectionAt(sh.progress)?.kind !== 'well') return false;
    const [hx, hy] = tr.heartDir(sh.progress);
    return sh.x * hx + sh.y * hy > tr.def.radius * WELL.lane;
  }

  /** a broken hull: no boosting, bring it home... unless there is no place left to lose */
  private nursing(race: Race) { return this.ship.hullFrac <= 0.25 && !race.isLast(this.ship); }

  /**
   * The Reserves: some of them go on spins in the rush of a near miss (the better and bolder the pilot, the oftener, and
   * oftener still on a fresh Juice Up), the rest on the straights, spread over the race so that there's some left for the
   * last lap: best once the boost is low.
   */
  private wantReserves(race: Race, straight: boolean): boolean {
    const sh = this.ship, { skill, aggro } = this;
    const left = clamp(1 - sh.progress / (race.laps * race.track.length), 0, 1);
    if (race.phase !== 'racing' || sh.finished || (this.nursing(race) && left > 0.25)) return this.burning = false; // (nursing a wreck home, until the end is in sight)
    if (sh.trickOpen(race.time) && sh.reserve > left * 0.6) {
      if (this.trickFor !== sh.comboTime) { this.trickFor = sh.comboTime; this.trickIn = this.rand() < skill * 0.5 + aggro * 0.2 + sh.juice * 2 ? 0.15 + this.rand() * 0.4 : Infinity; }
      if (this.trickIn < Infinity) { this.burning = false; return race.time - sh.comboTime > this.trickIn; } // (off until then: it takes a fresh press)
    }
    this.burning = straight && (left < 0.2 ? sh.reserve > 0.005 : this.burning ? sh.reserve > left - 0.05 : sh.reserve > left + 0.15) && (this.burning || sh.boost < 0.35 || left < 0.25 || sh.reserve > left + 0.3);
    return this.burning;
  }

  /**
   * Should the ship fire its ability now? Each racer looks for its own kind of moment, and takes a breath after each use.
   * With every charge in hand the cooldown brings nothing, so then any moment will do before long; the same when what is
   * left of the race is only just enough to spend them.
   */
  private wantAbility(race: Race): boolean {
    const sh = this.ship, tr = race.track;
    // nobody fires in the opening seconds (the grid is bunched up; it would just be chaos)
    if (race.phase !== 'racing' || race.time < 8 || !sh.abilityReady) { this.readyAt = -1; return false; }
    // the better the pilot, the less time it gives away (up to 2 s at a skill of 0.9, 3.5 s at 0.6)
    if (this.readyAt < 0) { this.readyAt = race.time; this.useBy = 0.5 + this.rand() * (1 + (1 - this.skill) * 5); this.rest = 1.5 + this.rand() * 4; }
    const full = sh.charges >= CHARGES.most, A = ABILITY[sh.ability], waited = race.time - this.readyAt;
    const ending = race.laps * tr.length - sh.progress < sh.charges * ((('time' in A) ? A.time : 0) + 5) * Math.max(sh.v, 100);
    if (waited < this.rest && !full && !ending) return false;
    const late = waited > this.useBy && (full || ending);
    const rivals = race.ships.filter(o => o !== sh && o.respawn <= 0 && !o.finished);
    const gap = (o: Ship) => o.progress - sh.progress;
    switch (sh.ability) {
      case 'towHook':
        // (where there are wreck spars to sling round, the last charge is kept for one)
        if (rivals.some(o => gap(o) > 70 && gap(o) < ABILITY.towHook.range - 40) && (!tr.anchors.length || sh.charges > 1)) return true;
        // the Veil Heart: nobody to hook, so hook a wreck spar and sling down the salvage line
        return tr.anchors.length > 0 && !!tr.nextAnchor(sh.progress, 140, ABILITY.towHook.range - 60);
      case 'empPulse': {
        // the Silent Choir: jam the gun that has us, or a stretch of guns
        if (tr.guns.length && race.time > 6 && !sh.racer.kin) {
          const guns = tr.guns.filter(g => { const d = tr.delta(sh.progress, g.s); return d > 0 && d < LOCK.jamRange * 0.8; });
          if (guns.some(g => race.gunLocks[g.id].target === sh && race.gunLocks[g.id].jammedUntil <= race.time) && (guns.length >= 2 || late)) return true;
        }
        const close = rivals.filter(o => Math.abs(gap(o)) < ABILITY.empPulse.range * 0.75 && o.jamGuard <= 0).length;
        return race.time > 12 && (close >= 2 || (close >= 1 && late));
      }
      case 'phaseDash': {
        if (tr.def.heart && this.pulseDue(race)) return true; // the Heart is about to slam the corridor (or the lane) we're in
        if (tr.def.heart && this.pick?.route.style === 'pulse') { // saving it for the corridor
          const nf = tr.nextFork(sh.progress, 2500);
          if (nf && (nf.dist > 0 || Track.routeAt(nf.fork, sh.x, sh.y).style === 'pulse')) return false;
        }
        const k = tr.sectionAt(sh.progress + 120)?.kind;
        const want = rivals.some(o => gap(o) > 0 && gap(o) < 40 && Math.hypot(o.x - sh.x, o.y - sh.y) < 16) // blocked: phase through
          || k === 'doors' || k === 'tractor' || k === 'rings' || k === 'heart' || k === 'gantry' || k === 'weld' || k === 'launch' // made for this
          || late;
        return want && this.straight(race); // it barely steers while it runs
      }
      // someone close enough behind to fly into it, or before long for the speed alone
      case 'bombDrop': return late || rivals.some(o => gap(o) < -40 && gap(o) > -260 && Math.hypot(o.x - sh.x, o.y - sh.y) < 24);
      // once the bar has room for all of the bottle, or before long for the speed alone
      case 'juiceUp': return sh.boost < 1 - ABILITY.juiceUp.boost || (late && sh.boost < 0.9);
      case 'ramCharge': {
        if (rivals.some(o => gap(o) > -6 && gap(o) < 45 && Math.hypot(o.x - sh.x, o.y - sh.y) < 22)) return true; // someone to shove
        return late || tr.sectionAt(sh.progress + 150)?.kind === 'wreckfield'; // the wreck lines: plough the small stuff
      }
    }
  }
}
