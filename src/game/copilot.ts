import { AiPilot } from './ai';
import type { Race, Ship } from './race';
import type { Route } from './track';
import { clamp } from '../core/rng';

/*
 * The co-pilot behind Flight help (core/flightHelp.ts; touch screens only): it works out the stick that would fly the ship
 * through the next gate and round what's in the way, and the player's own steering is drawn part of the way to it. Steer
 * clearly elsewhere and it lets go.
 */

/** how far the two sticks may differ before the co-pilot starts to let go, and where it has let go altogether */
export const LET_GO = { from: 0.7, to: 1.5 };
/**
 * It helps whoever steers. What counts is how far the stick is from where it has been lately (its average over `habit`
 * seconds), so neither a phone left alone nor one held a little crooked flies itself. `full`: how much of that, kept up
 * for a moment (`rise`, `fall`: seconds), earns all the help.
 */
export const EFFORT = { habit: 4, full: 0.2, rise: 0.25, fall: 1.2 };

/** the player's stick, drawn toward the co-pilot's. A centred stick is no objection. */
export function helped(px: number, py: number, cx: number, cy: number, pull: number): [number, number] {
  const own = Math.min(1, Math.hypot(px, py) / 0.5), apart = Math.hypot(cx - px, cy - py);
  const k = pull * (1 - own * clamp((apart - LET_GO.from) / (LET_GO.to - LET_GO.from), 0, 1));
  return [px + (cx - px) * k, py + (cy - py) * k];
}

/** Flies the rivals' line with a steady hand, and none of their tricks: no shoving, no short cuts, and the player's own way through a fork. */
export class CoPilot extends AiPilot {
  protected override get skill() { return 1; }
  protected override get aggro() { return 0; }
  protected override lean = 0.15;
  /** how much the player has been steering lately, 0..1 */
  private effort = 0;
  /** where the stick has been lately; it starts wherever the stick is found */
  private hx = NaN; private hy = NaN;
  constructor(ship: Ship) { super(ship, 1); }
  protected override nudge() { /* the player picks the fights */ }
  /** the route the ship is nearest to, whichever way it is going now */
  protected override chooseRoute(routes: Route[]): Route {
    const a = Math.atan2(this.ship.y, this.ship.x), off = (r: Route) => Math.abs(Math.atan2(Math.sin(r.mid - a), Math.cos(r.mid - a)));
    return routes.reduce((b, r) => (off(r) < off(b) ? r : b));
  }

  /** the player's steering for one step, with the help worked in */
  steer(race: Race, dt: number, x: number, y: number, pull: number): [number, number] {
    if (Number.isNaN(this.hx)) { this.hx = x; this.hy = y; }
    const sh = this.ship, h = 1 - Math.exp(-dt / EFFORT.habit), now = Math.min(1, Math.hypot(x - this.hx, y - this.hy));
    this.hx += (x - this.hx) * h; this.hy += (y - this.hy) * h;
    this.effort += (now - this.effort) * (1 - Math.exp(-dt / (now > this.effort ? EFFORT.rise : EFFORT.fall)));
    if (pull <= 0 || race.phase !== 'racing' || sh.finished || sh.respawn > 0) return [x, y];
    this.pick = null; // (asked afresh every step: the player may change their mind)
    const [cx, cy] = this.aim(race, dt);
    return helped(x, y, cx, cy, pull * Math.min(1, this.effort / EFFORT.full));
  }
}
