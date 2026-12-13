export type MissionId = 'blackBox' | 'scavenger' | 'cleanRun' | 'hotLap' | 'captainsLog' | 'gunRunner' | 'cometRider' | 'titanWin';

export interface MissionDef {
  id: MissionId;
  /** the track this mission is flown on (progress only counts there) */
  track: string;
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
  { id: 'blackBox', track: 'track01', name: 'Black Box Hunt', text: 'Recover 3 flight recorders hidden inside the Dauntless Tunnel.', goal: 3, perRace: false,
    rewardCredits: 2000, rewardPart: 'shieldMk2', rewardText: '₡2,000 + Shield Mk II' },
  { id: 'scavenger', track: 'track01', name: 'Scavenger', text: 'Grab 10 salvage pods in a single race.', goal: 10, perRace: true,
    rewardCredits: 1200, rewardText: '₡1,200' },
  { id: 'cleanRun', track: 'track01', name: 'Clean Run', text: 'Finish in the top 3 with your hull above 50%.', goal: 1, perRace: true,
    rewardCredits: 1500, rewardText: '₡1,500' },
  { id: 'hotLap', track: 'track01', name: 'Hot Lap', text: 'Take the Live Reactor shortcut 3 times.', goal: 3, perRace: false,
    rewardCredits: 800, rewardPart: 'radPlating', rewardText: '₡800 + Rad Plating' },
  // Track 02: Titan's Fall
  { id: 'captainsLog', track: 'track02', name: 'Captain\'s Logs', text: 'Recover 3 captain\'s logs drifting in the carrier\'s Hangar Bay.', goal: 3, perRace: false,
    rewardCredits: 2500, rewardText: '₡2,500' },
  { id: 'gunRunner', track: 'track02', name: 'Gun Runner', text: 'Finish a race without touching a single Gun Deck cannon or debris there.', goal: 1, perRace: true,
    rewardCredits: 1800, rewardText: '₡1,800' },
  { id: 'cometRider', track: 'track02', name: 'Comet Rider', text: 'Hit 12 boost pads in a single race.', goal: 12, perRace: true,
    rewardCredits: 1500, rewardText: '₡1,500' },
  { id: 'titanWin', track: 'track02', name: 'Titan Slayer', text: 'Win a race on Titan\'s Fall.', goal: 1, perRace: true,
    rewardCredits: 4000, rewardText: '₡4,000' },
];

export const missionsFor = (track: string) => MISSIONS.filter(m => m.track === track);

export const PRIZES = [5000, 3000, 1500, 250];
export const SALVAGE_VALUE = 60;
