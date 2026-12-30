import { jam, type Ship } from '../game/race';
import { FLAG, type NetState } from './protocol';

interface Sample { t: number; d: NetState }

/**
 * Other players' ships. Their snapshots arrive about 20 times a second, stamped with the server's clock; each one is
 * drawn a little in the past (INTERP_DELAY_MS) and blended between the two snapshots either side of that moment, so
 * they move smoothly however the packets bunch up. Past the newest snapshot it carries on along the ship's heading
 * for a quarter of a second at most, then holds.
 */
export class RemoteShips {
  private buf = new Map<string, Sample[]>();

  push(id: string, t: number, d: NetState) {
    let b = this.buf.get(id);
    if (!b) { b = []; this.buf.set(id, b); }
    if (b.length && t <= b[b.length - 1].t) {
      // same server tick twice (it can't happen, but a newer sequence number wins), or out of order: drop it
      if (t === b[b.length - 1].t && d.k > b[b.length - 1].d.k) b[b.length - 1] = { t, d };
      return;
    }
    b.push({ t, d });
    if (b.length > 40) b.splice(0, b.length - 40);
  }

  has(id: string) { return (this.buf.get(id)?.length ?? 0) > 0; }
  forget(id: string) { this.buf.delete(id); }
  clear() { this.buf.clear(); }

  /** set `ship` to where player `id` was at server time `t` */
  apply(ship: Ship, id: string, t: number) {
    const b = this.buf.get(id);
    if (!b?.length) return;
    // drop what's too old to be needed (keep one sample before t)
    while (b.length > 2 && b[1].t <= t) b.shift();
    const a = b[0], c = b[1];
    let s: StateLike;
    if (c && t >= a.t) { const k = Math.min(1, (t - a.t) / Math.max(1, c.t - a.t)); s = lerp(a.d, c.d, k); }
    else if (t < a.t) s = a.d;
    else {
      // ahead of the newest: carry on along the heading for a moment
      const dt = Math.min(0.25, (t - a.t) / 1000), d = a.d;
      s = { ...d, p: d.p + d.v * Math.cos(d.yw) * Math.cos(d.pt) * dt, x: d.x + d.v * Math.sin(d.yw) * Math.cos(d.pt) * dt, y: d.y + d.v * Math.sin(d.pt) * dt };
    }
    ship.progress = s.p; ship.x = s.x; ship.y = s.y; ship.yaw = s.yw; ship.pitch = s.pt; ship.v = s.v;
    const lap = Math.max(0, Math.floor(s.l)); while (ship.lap < lap) { ship.lap++; ship.gainCharge(); }
    ship.lap = lap; ship.hull = Math.max(0, Math.min(1, s.h)) * ship.st.maxHull;
    const f = s.f;
    ship.boosting = (f & FLAG.boost) !== 0; ship.onReserves = (f & FLAG.reserves) !== 0;
    if (!(f & FLAG.trick)) ship.spun = false; else if (!ship.spun) { ship.spun = true; ship.startTrick(-ship.trickDir); } // it has started a spin
    // wrecked: drawn blinking out (the view hides a ship while respawn is high and blinks it below 2.6)
    ship.respawn = f & FLAG.wrecked ? Math.max(ship.respawn, 2) : 0;
    ship.jammed = f & FLAG.jammed ? Math.max(ship.jammed, 0.2) : 0;
    if (f & FLAG.jammed) ship.jamGuard = Math.max(ship.jamGuard, ship.jamShrug); // whoever jammed it, it shrugs off the next
    const active = (f & (FLAG.phasing | FLAG.ramming | FLAG.towing | FLAG.surge)) !== 0;
    if (active && ship.abilityT <= 0) ship.spendCharge();
    ship.abilityT = active ? Math.max(ship.abilityT, 0.2) : 0;
    if (active) ship.cooldown = ship.cooldownFull; // it starts when what we see is over (Race.cool)
    ship.vx = ship.vy = 0;
  }
}

type StateLike = Omit<NetState, 'id' | 'k'> & Partial<Pick<NetState, 'id' | 'k'>>;

function lerp(a: NetState, b: NetState, k: number): StateLike {
  const m = (x: number, y: number) => x + (y - x) * k;
  // a respawn jumps the ship back to its last gate: don't sweep it backwards along the track
  if (b.p < a.p - 30) return k < 0.5 ? a : b;
  return { p: m(a.p, b.p), x: m(a.x, b.x), y: m(a.y, b.y), yw: m(a.yw, b.yw), pt: m(a.pt, b.pt), v: m(a.v, b.v), l: k < 0.5 ? a.l : b.l, h: m(a.h, b.h), f: k < 0.5 ? a.f : b.f };
}

/** what an EMP from another player does to your ship (Race.useAbility does the same to rivals in a local race) */
export function applyEmp(sh: Ship): boolean {
  if (sh.phasing || sh.ramming || sh.finished || sh.respawn > 0 || sh.jamGuard > 0) return false;
  jam(sh);
  return true;
}
