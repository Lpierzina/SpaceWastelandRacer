import type { RacerDef, Stats, PerkId } from '../data/racers';
import { PART_LINES } from '../data/parts';
import type { SaveData } from '../core/save';

export interface ShipStats {
  stats: Stats;
  maxSpeed: number;
  accel: number;
  lateral: number;
  /** free flight: how fast the nose turns at full stick, rad/s */
  turn: number;
  maxHull: number;
  damageMult: number;
  boostSeconds: number;
  boostPower: number;
  regen: number;
  shieldHits: number;
  reactorDrain: number;
  perk: PerkId;
}

export function effectiveStats(racer: RacerDef, owned?: SaveData['owned']): Stats {
  const s = { ...racer.stats };
  if (owned) for (const line of PART_LINES) {
    const tier = owned[line.category] ?? 0;
    const t = line.tiers[tier - 1];
    if (t) for (const k of Object.keys(t.bonus) as (keyof Stats)[]) s[k] += t.bonus[k] ?? 0;
  }
  return s;
}

/** Convert 1..13 racer stats into flight-model numbers. */
export function shipStats(racer: RacerDef, save?: Pick<SaveData, 'owned' | 'specials'>): ShipStats {
  const s = effectiveStats(racer, save?.owned);
  const nan = save ? PART_LINES.find(l => l.category === 'nanites')!.tiers[(save.owned.nanites ?? 0) - 1] : undefined;
  return {
    stats: s,
    maxSpeed: 205 + s.speed * 11,
    accel: 70 + s.speed * 6,
    lateral: 95 + s.handling * 16,
    turn: 0.95 + s.handling * 0.085,
    maxHull: 60 + s.armor * 8,
    damageMult: Math.max(0.45, 1.3 - s.armor * 0.06),
    boostSeconds: 2.2 + s.boost * 0.25,
    boostPower: 0.28 + s.boost * 0.02,
    regen: nan?.regen ?? 0,
    shieldHits: save?.specials.includes('shieldMk2') ? 3 : 0,
    reactorDrain: save?.specials.includes('radPlating') ? 3.2 : 8,
    perk: racer.perk,
  };
}
