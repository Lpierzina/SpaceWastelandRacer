import type { Controls, Race, Ship } from './race';
import type { Obstacle } from './track';
import { clamp, rng } from '../core/rng';

/** Per-ship AI brain: follows gate centers, dodges debris, boosts on straights, rubber-bands lightly. */
export class AiPilot {
  private near: Obstacle[] = [];
  private rand: () => number;
  private wobble = 0;
  private wobbleT = 0;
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
    // debris avoidance
    const sw = tr.wrap(sh.progress);
    for (const o of tr.obstaclesNear(sh.progress + look * 0.5, look * 0.5, this.near)) {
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
    const lim = R - 9; const tr2 = Math.hypot(tx, ty); if (tr2 > lim) { tx *= lim / tr2; ty *= lim / tr2; }
    // human-ish imprecision
    this.wobbleT -= dt; if (this.wobbleT <= 0) { this.wobbleT = 0.6 + this.rand(); this.wobble = (this.rand() - 0.5) * (1 - skill) * 30; }
    tx += this.wobble;
    const kp = 0.05 + skill * 0.05, kd = 0.06;
    this.c.steerX = clamp((tx - sh.x) * kp - sh.vx * kd, -1, 1);
    this.c.steerY = clamp((ty - sh.y) * kp - sh.vy * kd, -1, 1);
    this.c.throttle = 1; this.c.brake = 0;
    const straight = tr.curvature(sh.progress, 220) < 0.08;
    this.c.boost = sh.boost > 0.35 - aggro * 0.2 && (straight || sh.boosting) && sh.hullFrac > 0.25;
    // rubber band relative to the player (light touch)
    const p = race.ships.find(s => s.isPlayer);
    let band = 0;
    if (p) { const gap = sh.progress - p.progress; band = gap < -350 ? 0.06 : gap > 450 ? -0.06 : 0; }
    sh.aiSpeed = 0.88 + skill * 0.1 + band;
    return this.c;
  }
}
