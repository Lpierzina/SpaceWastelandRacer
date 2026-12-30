import type { RacerDef, Stats, PerkId } from '../data/racers';
import { PART_LINES, type Marks } from '../data/parts';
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
  /** share of its speed a ship keeps when it hits debris head on, and when it scrapes past (a light hull is knocked
   *  about more: 1.26.0, see shipStats) */
  crashKeep: number;
  scrapeKeep: number;
  /** a full bar lasts boostSeconds / FLIGHT.boostBurn seconds; a boost raises top speed by the share boostPower */
  boostSeconds: number;
  boostPower: number;
  /** how much faster still the ship is on its Reserves than on its boost, a share of top speed (RESERVES in race.ts) */
  reservePower: number;
  regen: number;
  shieldHits: number;
  reactorDrain: number;
  perk: PerkId;
}

/** a racer's stats with the parts fitted to their ship */
export function effectiveStats(racer: RacerDef, owned?: Marks): Stats {
  const s = { ...racer.stats };
  if (owned) for (const line of PART_LINES) {
    const tier = owned[line.category] ?? 0;
    const t = line.tiers[tier - 1];
    if (t) for (const k of Object.keys(t.bonus) as (keyof Stats)[]) s[k] += t.bonus[k] ?? 0;
  }
  return s;
}

/**
 * Convert 1..13 racer stats into flight-model numbers, with the parts the racer comes with (`marks`). `save`: a campaign
 * race, with the parts you have fitted to this ship (unless the racer brings their own: a ship on loan), and your specials.
 */
export function shipStats(racer: RacerDef, save?: Pick<SaveData, 'owned' | 'specials'>): ShipStats {
  const marks = racer.marks ?? save?.owned[racer.ship], s = effectiveStats(racer, marks);
  const nan = marks && PART_LINES.find(l => l.category === 'nanites')!.tiers[marks.nanites - 1];
  return {
    stats: s,
    maxSpeed: 205 + s.speed * 11,
    accel: 70 + s.speed * 6,
    lateral: 95 + s.handling * 16,
    turn: 0.95 + s.handling * 0.085,
    maxHull: 60 + s.armor * 8,
    damageMult: Math.max(0.45, 1.3 - s.armor * 0.06),
    // armour keeps a ship moving through contact: the Scrap Comet (6) keeps what every ship kept before 1.26.0 (72 % in a
    // crash, 94 % in a scrape), the Pink Phantom (2) 64 % and 90 %, the Iron Hauler (10) 80 % and 97 %
    crashKeep: Math.min(0.8, Math.max(0.6, 0.6 + s.armor * 0.02)),
    scrapeKeep: Math.min(0.97, Math.max(0.88, 0.88 + s.armor * 0.01)),
    boostSeconds: 2.2 + s.boost * 0.25,
    boostPower: 0.28 + s.boost * 0.03, // (0.02 a point before 1.33.0)
    reservePower: 0.12 + s.boost * 0.015,
    regen: nan?.regen ?? 0,
    shieldHits: save?.specials.includes('shieldMk2') ? 3 : 0,
    reactorDrain: save?.specials.includes('radPlating') ? 3.2 : 8,
    perk: racer.perk,
  };
}
