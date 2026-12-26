export type ShipKind = 'scrap' | 'phantom' | 'hauler' | 'drone';
export type PerkId = 'salvageMagnet' | 'slipstream' | 'ramPlow' | 'ghostLine';
/** Each racer's signature move: fired with the ability button, twice per lap (see Race.useAbility). */
export type AbilityId = 'towHook' | 'phaseDash' | 'ramCharge' | 'empPulse';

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
  /** a Choir sister (The Silent Choir): she will not jam the guns of her own wing with an EMP, and they hear her first */
  kin?: boolean;
}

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
    stats: { speed: 9, armor: 2, handling: 6, boost: 6 },
    perk: 'slipstream', perkName: 'Slipstream', perkText: 'Boost recharges while drafting close behind another ship.',
    ability: 'phaseDash', abilityName: 'Phase Dash', abilityShort: 'DASH',
    abilityText: 'Shift out of phase for 1.6s: a burst of speed straight through debris, lasers and ships. The ship barely steers: save it for the straights.',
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
    stats: { speed: 8, armor: 4, handling: 10, boost: 6 },
    perk: 'ghostLine', perkName: 'Ghost Line', perkText: 'Always sees the ideal racing line through the next gates, and flies 5% faster while on it.',
    ability: 'empPulse', abilityName: 'EMP Pulse', abilityShort: 'EMP',
    abilityText: 'Jam every rival close by: no boost and sluggish engines for 2.6s.',
    quote: 'Optimal line calculated. Probability you keep up: 3.2%.',
    aiSkill: 0.94, aiAggro: 0.7,
  },
];

export const racerById = (id: string): RacerDef => RACERS.find(r => r.id === id) ?? RACERS[0];
