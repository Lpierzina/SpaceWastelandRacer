import type { PartCategory } from './parts';

export type AccomplishmentId = 'blackBox' | 'scavenger' | 'cleanRun' | 'hotLap' | 'graveyardWin' | 'captainsLog' | 'gunRunner' | 'cometRider' | 'titanWin'
  | 'distressCalls' | 'beamDancer' | 'dangerClose' | 'siegeWin'
  | 'coreCrates' | 'biteProof' | 'oreBreaker' | 'beltWin'
  | 'archiveDrives' | 'doorman' | 'deadCentre' | 'corvaneWin'
  | 'shortWay' | 'mapMaker' | 'loveTap' | 'thraskWin'
  | 'salvageTags' | 'crownEye' | 'inTheShade' | 'forgeWin'
  | 'sisterCores' | 'gunShy' | 'carrierWave' | 'choirMaster'
  | 'salesLedger' | 'underTheHook' | 'exhaustRider' | 'launchWindow' | 'yardsWin'
  | 'fireOrder' | 'relicHunter' | 'heartbeat' | 'gravityWell' | 'veilChampion'
  | 'grandTour' | 'podiumTour' | 'tenForTen' | 'everyHull' | 'untouchable' | 'recordKeeper' | 'closeShaves' | 'salvageBaron' | 'wasterLegend';

export interface AccomplishmentDef {
  id: AccomplishmentId;
  /** the track this mission is flown on (progress only counts there); CAREER: progress counts on every track */
  track: string;
  name: string;
  text: string;
  /** progress needed */
  goal: number;
  /** true: progress must be reached within a single race (resets each race) */
  perRace: boolean;
  rewardCredits: number;
  rewardPart?: string;
  /** part lines upgraded free on completion (the next mark if it is in stock, else its price in cash; a maxed line pays cash): the forge pays in parts */
  rewardInstall?: PartCategory[];
  rewardText: string;
}

/** the `track` of career accomplishments: progress counts in a race on any track */
export const CAREER = 'career';

export const ACCOMPLISHMENTS: AccomplishmentDef[] = [
  { id: 'blackBox', track: 'track01', name: 'Black Box Hunt', text: 'Recover 3 flight recorders hidden inside the Dauntless Tunnel.', goal: 3, perRace: false,
    rewardCredits: 2000, rewardPart: 'shieldMk2', rewardText: '₡2,000 + Shield Mk II' },
  { id: 'scavenger', track: 'track01', name: 'Scavenger', text: 'Grab 10 salvage pods in a single race.', goal: 10, perRace: true,
    rewardCredits: 1200, rewardText: '₡1,200' },
  { id: 'cleanRun', track: 'track01', name: 'Clean Run', text: 'Finish in the top 3 with your hull above 50%.', goal: 1, perRace: true,
    rewardCredits: 1500, rewardText: '₡1,500' },
  { id: 'hotLap', track: 'track01', name: 'Hot Lap', text: 'Take the Live Reactor shortcut 3 times.', goal: 3, perRace: false,
    rewardCredits: 800, rewardPart: 'radPlating', rewardText: '₡800 + Rad Plating' },
  { id: 'graveyardWin', track: 'track01', name: 'Graveyard Shift', text: 'Win a race on the Veil Graveyard.', goal: 1, perRace: true,
    rewardCredits: 3000, rewardText: '₡3,000' },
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
  // Track 07: Cinder Crown Forge (the crews pay in parts)
  { id: 'salvageTags', track: 'track07', name: 'Salvage Tags', text: 'Recover 3 salvage tags hidden in the forge.', goal: 3, perRace: false,
    rewardCredits: 800, rewardInstall: ['armor'], rewardText: '₡800 + Armor upgrade' },
  { id: 'crownEye', track: 'track07', name: 'Eye of the Crown', text: 'Thread the Crown Rings\' iris 4 times in a single race.', goal: 4, perRace: true,
    rewardCredits: 1000, rewardInstall: ['thrusters'], rewardText: '₡1,000 + Thrusters upgrade' },
  { id: 'inTheShade', track: 'track07', name: 'In the Shade', text: 'Finish a race without a single solar flare burn.', goal: 1, perRace: true,
    rewardCredits: 1000, rewardInstall: ['nanites'], rewardText: '₡1,000 + Nanites upgrade' },
  { id: 'forgeWin', track: 'track07', name: 'Forge Champion', text: 'Win a race on Cinder Crown Forge.', goal: 1, perRace: true,
    rewardCredits: 2500, rewardInstall: ['engine', 'boost'], rewardText: '₡2,500 + Engine and Boost upgrades' },
  // Track 08: the Silent Choir
  { id: 'sisterCores', track: 'track08', name: 'Sister Cores', text: 'Recover 3 sister cores: K-7\'s sisters, cut loose from the command ship.', goal: 3, perRace: false,
    rewardCredits: 3000, rewardInstall: ['armor'], rewardText: '₡3,000 + Armor upgrade' },
  { id: 'gunShy', track: 'track08', name: 'Gun Shy', text: 'Finish a race without being hit by a single locked gun.', goal: 1, perRace: true,
    rewardCredits: 3500, rewardText: '₡3,500' },
  { id: 'carrierWave', track: 'track08', name: 'Carrier Wave', text: 'Ride the carrier wave through the Choir Rings twice in a single race.', goal: 2, perRace: true,
    rewardCredits: 3000, rewardText: '₡3,000' },
  { id: 'choirMaster', track: 'track08', name: 'Choir Master', text: 'Win a race on the Silent Choir.', goal: 1, perRace: true,
    rewardCredits: 7500, rewardText: '₡7,500' },
  // Track 09: Halcyon Yards (the richest accomplishments in the Championship)
  { id: 'salesLedger', track: 'track09', name: 'Sales Ledger', text: 'Recover 3 pages of Halcyon\'s sales ledger, blown loose in the Construction Tunnel.', goal: 3, perRace: false,
    rewardCredits: 5000, rewardInstall: ['armor'], rewardText: '₡5,000 + Armor upgrade' },
  { id: 'underTheHook', track: 'track09', name: 'Under the Hook', text: 'Dive under 6 crane loads in the Gantry Gauntlet in a single race.', goal: 6, perRace: true,
    rewardCredits: 4500, rewardText: '₡4,500' },
  { id: 'exhaustRider', track: 'track09', name: 'Exhaust Rider', text: 'Ride the plasma exhaust on Engine Test Row 3 times in a single race.', goal: 3, perRace: true,
    rewardCredits: 4500, rewardText: '₡4,500' },
  { id: 'launchWindow', track: 'track09', name: 'Launch Window', text: 'Beat the launch on every lap of a single race.', goal: 3, perRace: true,
    rewardCredits: 6000, rewardText: '₡6,000' },
  { id: 'yardsWin', track: 'track09', name: 'Works Champion', text: 'Win a race on Halcyon Yards.', goal: 1, perRace: true,
    rewardCredits: 10000, rewardInstall: ['engine', 'thrusters'], rewardText: '₡10,000 + Engine and Thrusters upgrades' },
  // Track 10: The Veil Heart (the championship final)
  { id: 'fireOrder', track: 'track10', name: 'The Fire Order', text: 'Recover the 3 pieces of the fire order, scattered through the Dauntless\'s bridge.', goal: 3, perRace: false,
    rewardCredits: 6000, rewardInstall: ['armor'], rewardText: '₡6,000 + Armor upgrade' },
  { id: 'relicHunter', track: 'track10', name: 'Relic Hunter', text: 'Collect 8 pieces of championship salvage in a single race.', goal: 8, perRace: true,
    rewardCredits: 5000, rewardText: '₡5,000' },
  { id: 'heartbeat', track: 'track10', name: 'On the Beat', text: 'Finish a race without being caught by a single Heart pulse.', goal: 1, perRace: true,
    rewardCredits: 5000, rewardText: '₡5,000' },
  { id: 'gravityWell', track: 'track10', name: 'Gravity Well', text: 'Gravity-sling round the Heart Orbit on every lap of a single race.', goal: 3, perRace: true,
    rewardCredits: 5000, rewardText: '₡5,000' },
  { id: 'veilChampion', track: 'track10', name: 'Champion of the Veil', text: 'Win the final at the Veil Heart.', goal: 1, perRace: true,
    rewardCredits: 20000, rewardInstall: ['engine', 'thrusters', 'boost'], rewardText: '₡20,000 + Engine, Thrusters and Boost upgrades' },
  // Career: these count on every track
  { id: 'grandTour', track: CAREER, name: 'Grand Tour', text: 'Finish a race on all 10 tracks.', goal: 10, perRace: false,
    rewardCredits: 5000, rewardText: '₡5,000' },
  { id: 'podiumTour', track: CAREER, name: 'Podium Regular', text: 'Finish on the podium on all 10 tracks.', goal: 10, perRace: false,
    rewardCredits: 10000, rewardText: '₡10,000' },
  { id: 'tenForTen', track: CAREER, name: 'Ten for Ten', text: 'Win a race on all 10 tracks.', goal: 10, perRace: false,
    rewardCredits: 15000, rewardInstall: ['armor', 'nanites'], rewardText: '₡15,000 + Armor and Nanites upgrades' },
  { id: 'everyHull', track: CAREER, name: 'Every Hull', text: 'Win a race in each ship: the Scrap Comet, Pink Phantom, Iron Hauler and Echo Drone.', goal: 4, perRace: false,
    rewardCredits: 8000, rewardText: '₡8,000' },
  { id: 'untouchable', track: CAREER, name: 'Untouchable', text: 'Win a race without taking a single hit.', goal: 1, perRace: true,
    rewardCredits: 6000, rewardText: '₡6,000' },
  { id: 'recordKeeper', track: CAREER, name: 'Record Keeper', text: 'Finish all 9 recovery hunts, from the black boxes to the fire order.', goal: 9, perRace: false,
    rewardCredits: 10000, rewardText: '₡10,000' },
  { id: 'closeShaves', track: CAREER, name: 'Close Shaves', text: 'Score 300 near misses (over any number of races).', goal: 300, perRace: false,
    rewardCredits: 4000, rewardText: '₡4,000' },
  { id: 'salvageBaron', track: CAREER, name: 'Salvage Baron', text: 'Grab 250 salvage pods (over any number of races).', goal: 250, perRace: false,
    rewardCredits: 4000, rewardText: '₡4,000' },
  { id: 'wasterLegend', track: CAREER, name: 'Waster Legend', text: 'Unlock every other accomplishment.', goal: 0 /* set below: every other accomplishment */, perRace: false,
    rewardCredits: 50000, rewardText: '₡50,000' },
];

ACCOMPLISHMENTS.find(m => m.id === 'wasterLegend')!.goal = ACCOMPLISHMENTS.length - 1;

/** Recorder collectibles: tag prefix → the mission that collects them. */
export const RECORDER_ACCOMPLISHMENTS: Record<string, AccomplishmentId> = { bb: 'blackBox', log: 'captainsLog', sos: 'distressCalls', core: 'coreCrates', annex: 'archiveDrives', crown: 'salvageTags', sister: 'sisterCores', ledger: 'salesLedger', order: 'fireOrder' };

/** track → its "win a race here" accomplishment */
export const WIN_ACCOMPLISHMENTS: Record<string, AccomplishmentId> = {
  track01: 'graveyardWin',  track02: 'titanWin', track03: 'siegeWin', track04: 'beltWin', track05: 'corvaneWin', track06: 'thraskWin',
  track07: 'forgeWin', track08: 'choirMaster', track09: 'yardsWin', track10: 'veilChampion',
};

export const accomplishmentsFor = (track: string) => ACCOMPLISHMENTS.filter(m => m.track === track);
