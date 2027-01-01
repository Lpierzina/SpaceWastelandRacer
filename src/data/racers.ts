import type { Marks } from './parts';

export type ShipKind = 'scrap' | 'phantom' | 'hauler' | 'drone' | 'bomber' | 'junky';
/** every hull a player can fly */
export const HULLS: readonly ShipKind[] = ['scrap', 'phantom', 'hauler', 'drone', 'bomber', 'junky'];
export type PerkId = 'salvageMagnet' | 'slipstream' | 'ramPlow' | 'ghostLine' | 'daredevil' | 'ringRush';
/** Each racer's signature move: fired with the ability button, on charges that come back with time (see CHARGES and Race.useAbility). */
export type AbilityId = 'towHook' | 'phaseDash' | 'ramCharge' | 'empPulse' | 'bombDrop' | 'juiceUp';

export interface Stats { speed: number; armor: number; handling: number; boost: number }

export interface RacerDef {
  id: string;
  name: string;
  nick: string;
  role: string;
  color: string;
  ship: ShipKind;
  shipName: string;
  shipClass: string;
  stats: Stats;
  perk: PerkId;
  perkName: string;
  perkText: string;
  ability: AbilityId;
  abilityName: string;
  /** short label for buttons and the HUD */
  abilityShort: string;
  abilityText: string;
  quote: string;
  /** AI driving skill, 0..1 */
  aiSkill: number;
  /** AI aggression: how late it brakes and how often it boosts, 0..1 */
  aiAggro: number;
  /** paint the hull in `color` (rivals and your campaign ship), so it stands apart from the legend who made it famous */
  livery?: boolean;
  /** the people whose mark a liveried hull wears on its flanks (visual only: render/shipSideArt.ts) */
  faction?: string;
  /** the parts fitted to this hull, to show on it (your own ship: render/shipUpgrades.ts) */
  marks?: Marks;
  /** a Choir sister (The Silent Choir): she will not jam the guns of her own wing with an EMP, and they hear her first */
  kin?: boolean;
}

/** the four legends: the campaign's ships and mentors, and the default grid */
export const RACERS: RacerDef[] = [
  {
    id: 'vex', name: 'Vex Corrado', nick: 'SCRAPPER', role: 'Belt-born salvager', color: '#ff8a3a',
    ship: 'scrap', shipName: 'Scrap Comet', shipClass: 'Junker · balanced all-rounder',
    stats: { speed: 6, armor: 6, handling: 6, boost: 8 },
    perk: 'salvageMagnet', perkName: 'Salvage Magnet', perkText: '+25% credits from salvage pods, and a wider pickup radius.',
    ability: 'towHook', abilityName: 'Tow Hook', abilityShort: 'HOOK',
    abilityText: 'Harpoon the racer ahead (in range), reel in on the cable and slingshot past.',
    quote: 'Every wreck out there is free parts if you\'re brave enough to grab them mid-race.',
    aiSkill: 0.84, aiAggro: 0.6,
  },
  {
    id: 'nyla', name: 'Nyla Vos', nick: 'STARBREAK', role: 'Ex-Coalition interceptor ace', color: '#ff4fb0',
    ship: 'phantom', shipName: 'Pink Phantom', shipClass: 'Needle · top speed, paper armor',
    stats: { speed: 9, armor: 2, handling: 6, boost: 5 },
    perk: 'slipstream', perkName: 'Slipstream', perkText: 'Boost recharges while drafting close behind another ship.',
    ability: 'phaseDash', abilityName: 'Phase Dash', abilityShort: 'DASH',
    abilityText: 'Shift out of phase for 1.2s: a burst of speed straight through debris, lasers and ships. The ship barely steers: save it for the straights.',
    quote: 'I flew these skies when the Dauntless was still in one piece. I know every gap.',
    aiSkill: 0.9, aiAggro: 0.85,
  },
  {
    id: 'grokk', name: 'Grokk Marr', nick: 'BULKHEAD', role: 'Thraskan heavy hauler', color: '#b5d45a',
    ship: 'hauler', shipName: 'Iron Hauler', shipClass: 'Bruiser · ram plow, heavy armor',
    stats: { speed: 5, armor: 10, handling: 3, boost: 7 },
    perk: 'ramPlow', perkName: 'Ram Plow', perkText: 'Smashes small debris with no hull damage and barely slows down.',
    ability: 'ramCharge', abilityName: 'Ram Charge', abilityShort: 'RAM',
    abilityText: '10s of shields-up charging: smash any debris in the way and shove rivals off their line.',
    quote: 'Debris goes around Grokk? No. Grokk goes THROUGH debris.',
    aiSkill: 0.8, aiAggro: 0.5,
  },
  {
    id: 'k7', name: 'K-7', nick: 'WHISPER', role: 'Rogue targeting AI', color: '#3ff0ff',
    ship: 'drone', shipName: 'Echo Drone', shipClass: 'Delta · precision handling, keeps hold of its salvage',
    stats: { speed: 9, armor: 4, handling: 10, boost: 6 },
    perk: 'ghostLine', perkName: 'Ghost Line', perkText: 'Always sees the ideal racing line through the next gates, and flies 7% faster while on it.',
    ability: 'empPulse', abilityName: 'EMP Pulse', abilityShort: 'EMP',
    abilityText: 'Jam every rival close by: no boost and sluggish engines for 1.3s.',
    quote: 'Optimal line calculated. Probability you keep up: 3.2%.',
    aiSkill: 0.94, aiAggro: 0.7,
  },
];

/**
 * Racers for Quick Race and Time Trial (1.35.0), online races (1.39.0) and the campaign (1.41.0), where each leads a
 * people of their own. They are kept apart from the four in RACERS because servers from before 1.39.0 know only those.
 */
export const NEWCOMERS: RacerDef[] = [
  {
    id: 'bomber', name: 'Oggo Blink', nick: 'BOMBER', role: 'One-eyed Belt scrapper', color: '#ff4a32',
    ship: 'bomber', shipName: 'Asteroid Bomber', shipClass: 'Rock breaker · lives for near misses',
    stats: { speed: 4, armor: 7, handling: 8, boost: 10 },
    perk: 'daredevil', perkName: 'Daredevil', perkText: 'Near misses count from half as far again, and kick harder: +40% speed for a second, not +25%.',
    ability: 'bombDrop', abilityName: 'Bomb Drop', abilityShort: 'BOMB',
    abilityText: 'Roll a mining charge out of the tail: it blows when a rival runs into it, or after 3s. You get +10% speed for 3s.',
    quote: 'Two eyes just means twice as much to blink. I only need the one to see you behind me.',
    aiSkill: 0.88, aiAggro: 0.75,
  },
  {
    id: 'junky', name: 'Fizz Nackle', nick: 'JUNKY', role: 'Pro Circuit goblin', color: '#a45bff',
    ship: 'junky', shipName: 'Boost Junky', shipClass: 'Pro dragster · one big engine, always thirsty',
    stats: { speed: 7, armor: 5, handling: 5, boost: 4 },
    perk: 'ringRush', perkName: 'Ring Rush', perkText: 'Rings give 75% more boost. The bar refills itself 75% faster, and starts after 2s, not 3.',
    ability: 'juiceUp', abilityName: 'Juice Up', abilityShort: 'JUICE',
    abilityText: 'Crack a bottle: 50% of your boost back, and +20% speed that wears off to +5% over 5s. A trick meanwhile adds that much speed again.',
    quote: 'The doctors said less boost. So I got new doctors.',
    aiSkill: 0.88, aiAggro: 0.9,
  },
];
/** everyone you can fly in Quick Race, Time Trial and online */
export const QUICK_RACERS: RacerDef[] = [...RACERS, ...NEWCOMERS];

export const racerById = (id: string): RacerDef => QUICK_RACERS.find(r => r.id === id) ?? RACERS[0];
