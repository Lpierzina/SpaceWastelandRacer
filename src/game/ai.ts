import { ABILITY, steerToward, type Controls, type Race, type Ship } from './race';
import { Track, type Obstacle } from './track';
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
    const lim = R - 12; const tr2 = Math.hypot(tx, ty); if (tr2 > lim) { tx *= lim / tr2; ty *= lim / tr2; }
    // human-ish imprecision
    this.wobbleT -= dt; if (this.wobbleT <= 0) { this.wobbleT = 0.6 + this.rand(); this.wobble = (this.rand() - 0.5) * (1 - skill) * 55; }
    tx += this.wobble;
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
        return late && (k === 'shards' || k === 'gunDeck' || k === 'crossfire' || k === 'crusher' || k === 'doors' || sec?.theme === 'conveyor');
      }
    }
  }
}
