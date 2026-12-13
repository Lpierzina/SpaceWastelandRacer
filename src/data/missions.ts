export type MissionId = 'blackBox' | 'scavenger' | 'cleanRun' | 'hotLap';

export interface MissionDef {
  id: MissionId;
  name: string;
  text: string;
  /** progress needed */
  goal: number;
  /** true: progress must be reached within a single race (resets each race) */
  perRace: boolean;
  rewardCredits: number;
  rewardPart?: string;
  rewardText: string;
}

export const MISSIONS: MissionDef[] = [
  { id: 'blackBox', name: 'Black Box Hunt', text: 'Recover 3 flight recorders hidden inside the Dauntless Tunnel.', goal: 3, perRace: false,
    rewardCredits: 2000, rewardPart: 'shieldMk2', rewardText: '₡2,000 + Shield Mk II' },
  { id: 'scavenger', name: 'Scavenger', text: 'Grab 10 salvage pods in a single race.', goal: 10, perRace: true,
    rewardCredits: 1200, rewardText: '₡1,200' },
  { id: 'cleanRun', name: 'Clean Run', text: 'Finish in the top 3 with your hull above 50%.', goal: 1, perRace: true,
    rewardCredits: 1500, rewardText: '₡1,500' },
  { id: 'hotLap', name: 'Hot Lap', text: 'Take the Live Reactor shortcut 3 times.', goal: 3, perRace: false,
    rewardCredits: 800, rewardPart: 'radPlating', rewardText: '₡800 + Rad Plating' },
];

export const PRIZES = [5000, 3000, 1500, 250];
export const SALVAGE_VALUE = 60;
