import type { Stats } from './racers';

export type PartCategory = 'engine' | 'thrusters' | 'armor' | 'boost' | 'nanites';
/** the marks fitted to one ship: the highest per part line (0 = stock). Every ship has its own (since 1.38.0). They work in
 *  the campaign, and online in a Grand Prix, which has parts of its own (since 1.39.0); every other race is flown stock */
export type Marks = Record<PartCategory, number>;
export const noMarks = (): Marks => ({ engine: 0, thrusters: 0, armor: 0, boost: 0, nanites: 0 });
export const marksFitted = (m: Marks): number => Object.values(m).reduce((a, n) => a + n, 0);

export interface PartTier { tier: number; name: string; price: number; bonus: Partial<Stats>; regen?: number }
export interface PartLine { category: PartCategory; label: string; blurb: string; tiers: PartTier[] }

/** marks per part line (Mk I to Mk X): one comes into stock with each circuit of the Championship (see economy.partStock) */
export const PART_MARKS = 10;
/** stat gained per mark: Mk X is +4 */
export const MARK_BONUS = 0.4;
export const markLabel = (tier: number) => `Mk ${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][tier - 1] ?? tier}`;

/** a mark's price: cheap at the Qualifier, about what a late circuit's win pays at the top; `mult` sets each line's cost */
const price = (k: number, mult: number) => Math.round(mult * (900 + 300 * k + 230 * k * k) / 100) * 100;
const line = (category: PartCategory, label: string, blurb: string, mult: number, names: string[], mark: (k: number) => Pick<PartTier, 'bonus' | 'regen'>): PartLine =>
  ({ category, label, blurb, tiers: names.map((name, i) => ({ tier: i + 1, name, price: price(i + 1, mult), ...mark(i + 1) })) });
const stat = (key: keyof Stats) => (k: number) => ({ bonus: { [key]: Math.round(k * MARK_BONUS * 10) / 10 } });

/** Garage catalogue. Marks are bought for one ship, in order, as they come into stock; the highest is the one fitted. */
export const PART_LINES: PartLine[] = [
  line('engine', 'Engine', 'Raises top speed and acceleration.', 1, ['Salvaged Ion Core', 'Rebored Ion Core', 'Ore Barge Drive', 'Fleet Surplus Drive', 'Ring 9 Forge Drive',
    'Thrask Pressure Core', 'Honour Guard Drive', 'Cinder-Tempered Drive', 'Yard Prototype Drive', 'Halcyon Overdrive'], stat('speed')),
  line('thrusters', 'Thrusters', 'Sharper steering, and more speed from near misses.', 0.85, ['Tug Vector Jets', 'Patched Vector Jets', 'Scow Trim Fins', 'Interceptor Canards', 'Rigger Gimbals',
    'Hegemony Ram Vanes', 'Phantom Canards', 'Forge-Cut Vanes', 'Echo Drone Gyros', 'Whisper Gyro Array'], stat('handling')),
  line('armor', 'Armor Plating', 'More hull, less damage, and less salvage lost in a hit.', 0.75, ['Riveted Scrap Plates', 'Doubled Scrap Plates', 'Ore Barge Plating', 'Hegemony Hull Weave', 'Crusher Jaw Steel',
    'Titan Hull Offcuts', 'Blast Door Steel', 'Crown Ring Alloy', 'Sovereign Gun Deck Plate', 'Dauntless Bulkhead'], stat('armor')),
  line('boost', 'Boost Capacitor', 'Bigger, stronger boost.', 0.9, ['Cracked Capacitor', 'Taped Capacitor', 'Scow Cell Stack', 'Twin-Cell Bank', 'Ash Storm Accumulator',
    'Hegemony Surge Bank', 'Phase-Line Capacitor', 'Flare-Charged Cells', 'Choir Pulse Bank', 'Lyra Flux Coil'], stat('boost')),
  line('nanites', 'Hull Repair Nanites', 'Slowly repairs your hull during a race.', 1.2, ['Patch Swarm', 'Rivet Swarm', 'Seal Swarm', 'Weld Swarm', 'Rigger Swarm',
    'Hegemony Mend Swarm', 'Navy Repair Cloud', 'Forge Swarm', 'Echo Swarm', 'Nanoweld Cloud'], k => ({ bonus: {}, regen: Math.round(k * 0.25 * 100) / 100 })),
];

/** Special parts: earned from accomplishments and campaign missions, never sold. */
export const SPECIAL_PARTS: Record<string, { name: string; text: string }> = {
  shieldMk2: { name: 'Shield Mk II', text: 'Absorbs the first 3 debris hits each race.' },
  radPlating: { name: 'Rad Plating', text: 'Reactor shortcut drains 60% less hull.' },
};

/** what a ship's marks cost to buy, all together */
export const marksPrice = (m: Marks): number => PART_LINES.reduce((a, l) => a + l.tiers.slice(0, m[l.category]).reduce((b, t) => b + t.price, 0), 0);

export const partLine = (c: PartCategory): PartLine => PART_LINES.find(p => p.category === c)!;
