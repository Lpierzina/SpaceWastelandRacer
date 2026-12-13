import type { Stats } from './racers';

export type PartCategory = 'engine' | 'thrusters' | 'armor' | 'boost' | 'nanites';

export interface PartTier { tier: 1 | 2 | 3; name: string; price: number; bonus: Partial<Stats>; regen?: number }
export interface PartLine { category: PartCategory; label: string; blurb: string; tiers: PartTier[] }

/** Garage catalogue. Tiers must be bought in order; the highest owned tier is equipped. */
export const PART_LINES: PartLine[] = [
  { category: 'engine', label: 'Engine', blurb: 'Raises top speed and acceleration.', tiers: [
    { tier: 1, name: 'Salvaged Ion Core', price: 1500, bonus: { speed: 1 } },
    { tier: 2, name: 'Fleet Surplus Drive', price: 4000, bonus: { speed: 2 } },
    { tier: 3, name: 'Halcyon Overdrive', price: 9000, bonus: { speed: 3 } },
  ] },
  { category: 'thrusters', label: 'Thrusters', blurb: 'Sharper steering around debris.', tiers: [
    { tier: 1, name: 'Tug Vector Jets', price: 1200, bonus: { handling: 1 } },
    { tier: 2, name: 'Interceptor Canards', price: 3500, bonus: { handling: 2 } },
    { tier: 3, name: 'Whisper Gyro Array', price: 8000, bonus: { handling: 3 } },
  ] },
  { category: 'armor', label: 'Armor Plating', blurb: 'More hull, less damage per hit.', tiers: [
    { tier: 1, name: 'Riveted Scrap Plates', price: 1000, bonus: { armor: 1 } },
    { tier: 2, name: 'Hegemony Hull Weave', price: 3000, bonus: { armor: 2 } },
    { tier: 3, name: 'Dauntless Bulkhead', price: 7500, bonus: { armor: 3 } },
  ] },
  { category: 'boost', label: 'Boost Capacitor', blurb: 'Bigger, stronger boost.', tiers: [
    { tier: 1, name: 'Cracked Capacitor', price: 1300, bonus: { boost: 1 } },
    { tier: 2, name: 'Twin-Cell Bank', price: 3800, bonus: { boost: 2 } },
    { tier: 3, name: 'Lyra Flux Coil', price: 8500, bonus: { boost: 3 } },
  ] },
  { category: 'nanites', label: 'Hull Repair Nanites', blurb: 'Slowly repairs your hull during a race.', tiers: [
    { tier: 1, name: 'Patch Swarm', price: 2000, bonus: {}, regen: 0.6 },
    { tier: 2, name: 'Weld Swarm', price: 5000, bonus: {}, regen: 1.2 },
    { tier: 3, name: 'Nanoweld Cloud', price: 10000, bonus: {}, regen: 2.2 },
  ] },
];

/** Special parts: earned from accomplishments and campaign missions, never sold. */
export const SPECIAL_PARTS: Record<string, { name: string; text: string }> = {
  shieldMk2: { name: 'Shield Mk II', text: 'Absorbs the first 3 debris hits each race.' },
  radPlating: { name: 'Rad Plating', text: 'Reactor shortcut drains 60% less hull.' },
};

export const partLine = (c: PartCategory): PartLine => PART_LINES.find(p => p.category === c)!;
