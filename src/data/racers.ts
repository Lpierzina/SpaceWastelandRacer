export type ShipKind = 'scrap' | 'phantom' | 'hauler' | 'drone';
export type PerkId = 'salvageMagnet' | 'slipstream' | 'ramPlow' | 'ghostLine';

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
  quote: string;
  /** AI driving skill, 0..1 */
  aiSkill: number;
  /** AI aggression: how late it brakes and how often it boosts, 0..1 */
  aiAggro: number;
}

export const RACERS: RacerDef[] = [
  {
    id: 'vex', name: 'Vex Corrado', nick: 'SCRAPPER', role: 'Belt-born salvager', color: '#ff8a3a',
    ship: 'scrap', shipName: 'Scrap Comet', shipClass: 'Junker · balanced all-rounder',
    stats: { speed: 6, armor: 6, handling: 6, boost: 7 },
    perk: 'salvageMagnet', perkName: 'Salvage Magnet', perkText: '+25% credits from salvage pods, and a wider pickup radius.',
    quote: 'Every wreck out there is free parts if you\'re brave enough to grab them mid-race.',
    aiSkill: 0.84, aiAggro: 0.6,
  },
  {
    id: 'nyla', name: 'Nyla Vos', nick: 'STARBREAK', role: 'Ex-Coalition interceptor ace', color: '#ff4fb0',
    ship: 'phantom', shipName: 'Pink Phantom', shipClass: 'Needle · top speed, paper armor',
    stats: { speed: 10, armor: 3, handling: 7, boost: 8 },
    perk: 'slipstream', perkName: 'Slipstream', perkText: 'Boost recharges while drafting close behind another ship.',
    quote: 'I flew these skies when the Dauntless was still in one piece. I know every gap.',
    aiSkill: 0.9, aiAggro: 0.85,
  },
  {
    id: 'grokk', name: 'Grokk Marr', nick: 'BULKHEAD', role: 'Thraskan heavy hauler', color: '#b5d45a',
    ship: 'hauler', shipName: 'Iron Hauler', shipClass: 'Bruiser · ram plow, heavy armor',
    stats: { speed: 5, armor: 10, handling: 3, boost: 5 },
    perk: 'ramPlow', perkName: 'Ram Plow', perkText: 'Smashes small debris with no hull damage and barely slows down.',
    quote: 'Debris goes around Grokk? No. Grokk goes THROUGH debris.',
    aiSkill: 0.8, aiAggro: 0.5,
  },
  {
    id: 'k7', name: 'K-7', nick: 'WHISPER', role: 'Rogue targeting AI', color: '#3ff0ff',
    ship: 'drone', shipName: 'Echo Drone', shipClass: 'Delta · precision handling',
    stats: { speed: 7, armor: 4, handling: 10, boost: 6 },
    perk: 'ghostLine', perkName: 'Ghost Line', perkText: 'Press the perk button to show the ideal racing line for 5s (once per lap).',
    quote: 'Optimal line calculated. Probability you keep up: 3.2%.',
    aiSkill: 0.94, aiAggro: 0.7,
  },
];

export const racerById = (id: string): RacerDef => RACERS.find(r => r.id === id) ?? RACERS[0];
