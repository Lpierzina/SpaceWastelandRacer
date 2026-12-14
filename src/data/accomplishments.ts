export type AccomplishmentId = 'blackBox' | 'scavenger' | 'cleanRun' | 'hotLap' | 'captainsLog' | 'gunRunner' | 'cometRider' | 'titanWin'
  | 'distressCalls' | 'beamDancer' | 'dangerClose' | 'siegeWin'
  | 'coreCrates' | 'biteProof' | 'oreBreaker' | 'beltWin'
  | 'archiveDrives' | 'doorman' | 'deadCentre' | 'corvaneWin'
  | 'shortWay' | 'mapMaker' | 'loveTap' | 'thraskWin';

export interface AccomplishmentDef {
  id: AccomplishmentId;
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

export const ACCOMPLISHMENTS: AccomplishmentDef[] = [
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
  // Track 03: Jadeheart Siege
  { id: 'distressCalls', track: 'track03', name: 'Distress Calls', text: 'Recover 3 distress beacons from the crippled frigate in Frigate Breach.', goal: 3, perRace: false,
    rewardCredits: 2500, rewardText: '₡2,500' },
  { id: 'beamDancer', track: 'track03', name: 'Beam Dancer', text: 'Finish a race without taking a single hit in the Crossfire.', goal: 1, perRace: true,
    rewardCredits: 1800, rewardText: '₡1,800' },
  { id: 'dangerClose', track: 'track03', name: 'Danger Close', text: 'Score 15 near misses in a single race.', goal: 15, perRace: true,
    rewardCredits: 1500, rewardText: '₡1,500' },
  { id: 'siegeWin', track: 'track03', name: 'Siege Breaker', text: 'Win a race on Jadeheart Siege.', goal: 1, perRace: true,
    rewardCredits: 4000, rewardText: '₡4,000' },
  // Track 04: Ashfall Belt
  { id: 'coreCrates', track: 'track04', name: 'Core Crates', text: 'Recover 3 fire-control core crates that fell off the Ore Line.', goal: 3, perRace: false,
    rewardCredits: 2500, rewardText: '₡2,500' },
  { id: 'biteProof', track: 'track04', name: 'Bite Proof', text: 'Finish a race without a single hit in the Crusher Gates.', goal: 1, perRace: true,
    rewardCredits: 1800, rewardText: '₡1,800' },
  { id: 'oreBreaker', track: 'track04', name: 'Ore Breaker', text: 'Smash 20 ore buckets or pieces of debris in a single race.', goal: 20, perRace: true,
    rewardCredits: 1500, rewardText: '₡1,500' },
  { id: 'beltWin', track: 'track04', name: 'Belt Champion', text: 'Win a race on the Ashfall Belt.', goal: 1, perRace: true,
    rewardCredits: 4000, rewardText: '₡4,000' },
  // Track 05: Corvane Station
  { id: 'archiveDrives', track: 'track05', name: 'Archive Drives', text: 'Recover 3 archive drives spilling out of the Admiralty Archive.', goal: 3, perRace: false,
    rewardCredits: 3000, rewardText: '₡3,000' },
  { id: 'doorman', track: 'track05', name: 'Doorman', text: 'Finish a race without touching a single blast door in the Hangar Run.', goal: 1, perRace: true,
    rewardCredits: 2000, rewardText: '₡2,000' },
  { id: 'deadCentre', track: 'track05', name: 'Dead Centre', text: 'Fly through 14 gates dead centre in a single race.', goal: 14, perRace: true,
    rewardCredits: 1800, rewardText: '₡1,800' },
  { id: 'corvaneWin', track: 'track05', name: 'Home Port', text: 'Win a race on Corvane Station.', goal: 1, perRace: true,
    rewardCredits: 5000, rewardText: '₡5,000' },
  // Track 06: Thrask Minor
  { id: 'shortWay', track: 'track06', name: 'The Short Way', text: 'Take 10 shortcuts through the forks in a single race.', goal: 10, perRace: true,
    rewardCredits: 3000, rewardText: '₡3,000' },
  { id: 'mapMaker', track: 'track06', name: 'Map Maker', text: 'Fly all 10 routes through Thrask Minor\'s four forks (over any number of races).', goal: 10, perRace: false,
    rewardCredits: 3500, rewardText: '₡3,500' },
  { id: 'loveTap', track: 'track06', name: 'Love Tap', text: 'Shove 5 rivals with Ram Charge in a single race.', goal: 5, perRace: true,
    rewardCredits: 2500, rewardText: '₡2,500' },
  { id: 'thraskWin', track: 'track06', name: 'Homeworld Hero', text: 'Win a race on Thrask Minor.', goal: 1, perRace: true,
    rewardCredits: 7000, rewardText: '₡7,000' },
];

/** Recorder collectibles: tag prefix → the mission that collects them. */
export const RECORDER_ACCOMPLISHMENTS: Record<string, AccomplishmentId> = { bb: 'blackBox', log: 'captainsLog', sos: 'distressCalls', core: 'coreCrates', annex: 'archiveDrives' };

export const accomplishmentsFor = (track: string) => ACCOMPLISHMENTS.filter(m => m.track === track);
