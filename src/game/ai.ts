import { ABILITY, steerToward, type Controls, type Race, type Ship } from './race';
import { FORK, Track, type Obstacle, type Route } from './track';
import { clamp, rng } from '../core/rng';

/**
 * Per-ship AI brain: follows gate centres, dodges debris, boosts on straights, fires its ability at a
 * sensible moment once a lap, and rubber-bands lightly. Flies the same free-flight model as the player.
 */
export class AiPilot {
  private near: Obstacle[] = [];
  private rand: () => number;
  private wobble = 0;
  private wobbleT = 0;
  /** ability planning: the share of the charge (lap, or half lap on a suited track) by which to use it anyway */
  private planLap = -1; private useBy = 0.7; private perkWas = false;
  private c: Controls = { steerX: 0, steerY: 0, throttle: 1, brake: 0, boost: false, perk: false };
  /** fork route picked for the coming fork (key: fork and lap) */
  private pick: { key: number; route: Route } | null = null;
  /** leaning on a rival: seconds left of the shove, and of the pause before the next one */
  private nudgeT = 0; private nudgeCool = 0; private mark: Ship | null = null;
  constructor(readonly ship: Ship, seed: number) { this.rand = rng(seed); }

  update(race: Race, dt: number): Controls {
    const sh = this.ship, tr = race.track, skill = sh.racer.aiSkill, aggro = sh.racer.aiAggro, R = tr.def.radius;
    const look = 40 + sh.v * 0.6;
    // aim between the next gate center and the one after, based on distance
    const g = tr.gates[sh.nextGate], g2 = tr.gates[(sh.nextGate + 1) % tr.gates.length];
    const dg = tr.delta(sh.progress, g.s);
    const blend = clamp(1 - dg / 400, 0, 1) * 0.5;
    let tx = g.cx + (g2.cx - g.cx) * blend, ty = g.cy + (g2.cy - g.cy) * blend;
    // reactor shortcut: aggressive pilots cut the corner when healthy
    const sec = tr.sectionAt(sh.progress + 120);
    if (sec?.kind === 'reactor' && aggro > 0.65 && sh.hullFrac > 0.55) { const sgn = tr.innerSign(sh.progress); tx = sgn * R * 0.6; ty = 0; }
    // blast doors: aim for where the opening will be when we get there
    const door = !sh.phasing && !sh.ramming ? tr.nextDoor(sh.progress, 60 + sh.v * 0.9) : null;
    if (door && door.dist < dg) { // a gate first: fly the gate, then the door
      const a = Track.doorAngle(door.door, race.time + door.dist / Math.max(80, sh.v)), rr = R * (0.34 + (1 - skill) * 0.1);
      tx = Math.cos(a) * rr; ty = Math.sin(a) * rr;
    }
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
    }
    // debris avoidance (nothing to dodge while out of phase or shields-up)
    const sw = tr.wrap(sh.progress);
    if (!sh.phasing && !sh.ramming) for (const o of tr.obstaclesNear(sh.progress + look * 0.5, look * 0.5, this.near)) {
      if (race.smashed.has(o.id)) continue;
      const ahead = tr.delta(sw, o.s); if (ahead < 0) continue;
      if (sh.racer.perk === 'ramPlow' && o.small) continue;
      const [ox, oy] = tr.obstaclePos(o, race.time);
      const clear = o.r + 9 + (1 - skill) * 4;
      const dx = tx - ox, dy = ty - oy, d = Math.hypot(dx, dy);
      if (d < clear) {
        const k = (clear - d) / Math.max(d, 0.5);
        const sideX = d > 0.5 ? dx : (sh.x >= ox ? 1 : -1), sideY = d > 0.5 ? dy : 0;
        tx += sideX * k * 1.2; ty += sideY * k * 1.2;
      }
    }
    // lean on a rival alongside: aggressive pilots (every local on a brawl track) shove you toward the debris
    this.nudge(race, dt, route);
    if (this.mark) { tx = this.mark.x + (this.mark.x - sh.x) * 0.4; ty = this.mark.y + (this.mark.y - sh.y) * 0.4; }
    const lim = R - 12; const tr2 = Math.hypot(tx, ty); if (tr2 > lim) { tx *= lim / tr2; ty *= lim / tr2; }
    // human-ish imprecision
    this.wobbleT -= dt; if (this.wobbleT <= 0) { this.wobbleT = 0.6 + this.rand(); this.wobble = (this.rand() - 0.5) * (1 - skill) * 55; }
    tx += this.wobble * (route ? 0.3 : 1);
    if (route) [tx, ty] = Track.intoRoute(route, tx, ty, R); // stay in the route, clear of its walls
    [this.c.steerX, this.c.steerY] = steerToward(tr, sh, tx, ty, 0.36 + (1 - skill) * 0.4);
    this.c.throttle = 1; this.c.brake = 0;
    const straight = tr.curvature(sh.progress, 220) < 0.08;
    this.c.boost = sh.boost > 0.35 - aggro * 0.2 && (straight || sh.boosting) && sh.hullFrac > 0.25;
    // ability: a press is one step of the button going down
    const want = this.wantAbility(race);
    this.c.perk = want && !this.perkWas; this.perkWas = want;
    // rubber band relative to the player (light touch)
    const p = race.ships.find(s => s.isPlayer);
    let band = 0;
    if (p) { const gap = sh.progress - p.progress; band = gap < -350 ? 0.06 : gap > 450 ? -0.06 : 0; }
    sh.aiSpeed = 0.88 + skill * 0.1 + band;
    return this.c;
  }

  /** Score each route: how short it is against how risky, by temperament and hull; a little noise so the field splits. */
  private chooseRoute(routes: Route[]): Route {
    const sh = this.ship, aggro = sh.racer.aiAggro;
    let best = routes[0], bestScore = -Infinity;
    for (const rt of routes) {
      const risk = rt.risk * (sh.racer.perk === 'ramPlow' && rt.style === 'scrap' ? 0.5 : 1);
      const score = rt.mult - risk * (0.25 + 0.6 * (1 - aggro)) - (sh.hullFrac < 0.45 ? risk * 0.8 : 0) + (this.rand() - 0.5) * 0.3;
      if (score > bestScore) { bestScore = score; best = rt; }
    }
    return best;
  }

  /**
   * Shoving: with a rival right alongside (and no wall between you), an aggressive pilot steers into them for a moment,
   * then backs off before trying again. Every pilot does it on a brawl track (TrackDef.brawl), the hotheads anywhere.
   */
  private nudge(race: Race, dt: number, route: Route | null) {
    const sh = this.ship, tr = race.track, aggro = sh.racer.aiAggro;
    this.nudgeT -= dt; this.nudgeCool -= dt;
    if (this.mark && (this.nudgeT <= 0 || this.mark.respawn > 0 || Math.abs(this.mark.progress - sh.progress) > 30)) { this.mark = null; this.nudgeCool = (tr.def.brawl ? 1.2 : 2.5) + this.rand() * 2; }
    if (this.mark || this.nudgeCool > 0 || sh.phasing || race.time < 4) return;
    if (aggro < (tr.def.brawl ? 0.45 : 0.8)) return;
    const nf = tr.forks.length ? tr.nextFork(sh.progress, 160) : null;
    if (nf && nf.dist > -40) return; // not into a wall nose
    if (tr.sectionAt(sh.progress + 80)?.kind === 'doors') return;
    for (const o of race.ships) {
      if (o === sh || o.respawn > 0 || o.finished || o.phasing) continue;
      if (Math.abs(o.progress - sh.progress) > 18 || Math.hypot(o.x - sh.x, o.y - sh.y) > 34) continue;
      if (route && nf && Track.routeAt(nf.fork, o.x, o.y) !== route) continue; // a wall between you
      if (this.rand() > aggro) { this.nudgeCool = 0.8; return; }
      this.mark = o; this.nudgeT = 0.5 + this.rand() * 0.4; return;
    }
  }

  /** Should the ship fire its ability now? Each racer looks for its own kind of moment, and uses it late in the lap anyway. */
  private wantAbility(race: Race): boolean {
    const sh = this.ship, tr = race.track, L = tr.length;
    // nobody fires in the opening seconds (the grid is bunched up; it would just be chaos)
    if (race.phase !== 'racing' || race.time < 8 || !sh.abilityReady) return false;
    const slot = sh.abilitySlot, span = L / sh.abilityPerLap;
    if (this.planLap !== slot) { this.planLap = slot; this.useBy = 0.4 + this.rand() * 0.5; }
    const late = (sh.progress - slot * span) / span > this.useBy;
    const rivals = race.ships.filter(o => o !== sh && o.respawn <= 0 && !o.finished);
    const gap = (o: Ship) => o.progress - sh.progress;
    switch (sh.ability) {
      case 'towHook': return rivals.some(o => gap(o) > 70 && gap(o) < ABILITY.towHook.range - 40);
      case 'empPulse': {
        const n = rivals.filter(o => Math.abs(gap(o)) < ABILITY.empPulse.range * 0.75).length;
        return race.time > 12 && (n >= 2 || (n >= 1 && late));
      }
      case 'phaseDash': {
        if (rivals.some(o => gap(o) > 0 && gap(o) < 40 && Math.hypot(o.x - sh.x, o.y - sh.y) < 16)) return true; // blocked: phase through
        const k = tr.sectionAt(sh.progress + 120)?.kind;
        if ((k === 'doors' || k === 'tractor') && (late || sh.abilityPerLap > 1)) return true; // made for this
        return late && tr.curvature(sh.progress, 250) < 0.1;
      }
      case 'ramCharge': {
        if (rivals.some(o => gap(o) > -6 && gap(o) < 45 && Math.hypot(o.x - sh.x, o.y - sh.y) < 22)) return true; // someone to shove
        const sec = tr.sectionAt(sh.progress + 150), k = sec?.kind;
        return late && (k === 'shards' || k === 'fork' || k === 'gunDeck' || k === 'crossfire' || k === 'crusher' || k === 'doors' || sec?.theme === 'conveyor');
      }
    }
  }
}
