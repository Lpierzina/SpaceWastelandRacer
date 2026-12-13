import type { PartCategory } from './parts';

/**
 * The Veil Championship: ten circuits, each a wreck site with an entry fee payable to the Veil Court.
 * Every circuit has a claim race (podium finish) that opens the next one for purchase, plus side missions
 * that pay credits and free part installs. Each mission unlocks a Wreck Log entry: a slice of the story of the
 * Battle of Lyra's Veil, building toward who really fired the first shot. Circuits without a `track` are planned
 * (see docs/CAMPAIGN.md) and show as "coming soon".
 */

export type Speaker = 'court' | 'pip' | 'vex' | 'nyla' | 'grokk' | 'k7';

export const SPEAKERS: Record<Speaker, { name: string; role: string; color: string }> = {
  court: { name: 'Race Control', role: 'Veil Court', color: '#ffd04a' },
  pip: { name: 'Pip Corrado', role: 'Pit channel, age 14', color: '#ffb36b' },
  vex: { name: 'Vex "SCRAPPER" Corrado', role: 'Scrap Comet', color: '#ff8a3a' },
  nyla: { name: 'Nyla "STARBREAK" Vos', role: 'Pink Phantom', color: '#ff4fb0' },
  grokk: { name: 'Grokk "BULKHEAD" Marr', role: 'Iron Hauler', color: '#b5d45a' },
  k7: { name: 'K-7 "WHISPER"', role: 'Echo Drone', color: '#3ff0ff' },
};

/** What a mission asks for. Every goal must be met in the same race, and the race must be finished. */
export type Objective =
  | { kind: 'place'; max: number }
  | { kind: 'salvage'; min: number }
  | { kind: 'nearMisses'; min: number }
  | { kind: 'perfectGates'; min: number }
  | { kind: 'pads'; min: number }
  | { kind: 'combo'; min: number }
  | { kind: 'maxHits'; max: number }
  | { kind: 'hull'; min: number }
  | { kind: 'beat'; racer: string }
  | { kind: 'noAbility' };

export interface MissionDef {
  id: string;
  circuit: string;
  name: string;
  /** the claim race: completing it claims the circuit and opens the next one */
  claim?: boolean;
  speaker: Speaker;
  brief: string;
  goals: Objective[];
  /** the mission is flown in this racer's ship */
  pilot?: string;
  reward: { credits: number; part?: PartCategory };
  /** Wreck Log entry unlocked on completion */
  log: string;
}

export interface CircuitDef {
  id: string;
  n: number;
  name: string;
  place: string;
  color: string;
  /** track id; planned circuits have none yet */
  track?: string;
  fee: number;
  blurb: string;
  /** the briefing when you buy in */
  intro: { speaker: Speaker; text: string };
}

export interface LogDef { id: string; circuit: string; title: string; source: string; text: string }

export const CAMPAIGN_NAME = 'The Veil Championship';

export const CIRCUITS: CircuitDef[] = [
  { id: 'c1', n: 1, name: 'The Open Qualifier', place: 'Veil Graveyard · Lyra Nebula', color: '#ff6fd0', track: 'track01', fee: 0,
    blurb: 'Free entry. Three laps through the broken CSV Dauntless. Podium and the Court sells you a seat.',
    intro: { speaker: 'court', text: 'This is Veil Court Race Control. You have filed for a claim license with no fleet, no sponsor and no money. The fleets will call you a waster. So was everyone in this Championship, once. The Championship is ten circuits, and every one costs an entry fee. The Open Qualifier is free. Finish on the podium and the Court will sell you a seat in the next one.' } },
  { id: 'c2', n: 2, name: 'Titan\'s Fall', place: 'Aurum Drift', color: '#ffc860', track: 'track02', fee: 4000,
    blurb: 'Where the capital ships went down. The Sovereign, the Unbroken Oath, and titans in the gold dust.',
    intro: { speaker: 'grokk', text: 'Small friend! You bought in. Good. Titan\'s Fall is where the big ships died. My cousins and I towed pods out of here for three days. Some wrecks still have names painted on them. You fly around those ones. Respect.' } },
  { id: 'c3', n: 3, name: 'Jadeheart Siege', place: 'Jadeheart, gas giant orbit', color: '#6dff9a', track: 'track03', fee: 8000,
    blurb: 'The battle never stopped here. Automated batteries still fire on anything that moves.',
    intro: { speaker: 'k7', text: 'Rookie. I calculate a 31% probability that you finish this circuit and a 4% probability that you enjoy it. The Jadeheart batteries are still fighting a war their crews abandoned. They fire on anything that moves. I find that relatable.' } },
  { id: 'c4', n: 4, name: 'Ashfall Belt', place: 'Mining Ring 9', color: '#ff9a5a', fee: 12000,
    blurb: 'Vex\'s home ring: ore-conveyor tunnels, crusher gates and ash storms that eat your sensors.',
    intro: { speaker: 'vex', text: 'Welcome to Ring 9. Mind the crushers, mind the ash, and if anyone asks, Pip is not entered in this race.' } },
  { id: 'c5', n: 5, name: 'Corvane Station', place: 'Coalition naval anchorage', color: '#ff7fb8', fee: 16000,
    blurb: 'Nyla\'s home port: docking spines, a hangar run, and the archive that holds the inquiry into the Veil.',
    intro: { speaker: 'nyla', text: 'They held the inquiry here. Twelve days, no witnesses called. Race well and the archive guards look the other way.' } },
  { id: 'c6', n: 6, name: 'Thrask Minor', place: 'Hegemony heavyworld, 3.1 g', color: '#b5d45a', fee: 20000,
    blurb: 'Grokk\'s homeworld. A low-orbit run through crushing air and his family\'s hauler yards.',
    intro: { speaker: 'grokk', text: 'Thirty-one cousins will be watching. Eleven of them are betting against you. I am not.' } },
  { id: 'c7', n: 7, name: 'Cinder Crown Forge', place: 'Corona of Lyra B', color: '#ff6a3a', fee: 25000,
    blurb: 'The titan Cinder Crown, towed into a star\'s corona and still burning. Solar flares sweep the course.',
    intro: { speaker: 'court', text: 'Someone towed a titan into a star to melt down what was inside it. The Court would like to know who.' } },
  { id: 'c8', n: 8, name: 'The Silent Choir', place: 'Interceptor graveyard', color: '#7cc4ff', fee: 30000,
    blurb: 'Thirty-nine interceptors still networked to a dead command node. Their turrets track you.',
    intro: { speaker: 'k7', text: 'These were my sisters. They are still listening for Node 0. Do not sing.' } },
  { id: 'c9', n: 9, name: 'Halcyon Yards', place: 'Halcyon Drive Systems shipyard', color: '#c0a8ff', fee: 36000,
    blurb: 'A live shipyard: construction gantries, a moving assembly line, and the people who sold guns to both sides.',
    intro: { speaker: 'nyla', text: 'My sponsor\'s shipyard. They asked me not to race here. That is why we are racing here.' } },
  { id: 'c10', n: 10, name: 'The Veil Heart', place: 'Championship final · the first shot', color: '#ffffff', fee: 45000,
    blurb: 'The centre of the battlefield, where the first shot was fired. Win here and you win the Veil.',
    intro: { speaker: 'court', text: 'Championship final. The winner holds claim rights to the Veil itself, and everything it remembers.' } },
];

export const MISSIONS: MissionDef[] = [
  // ---------------------------------------------------------------- 1 · The Open Qualifier
  { id: 'c1-claim', circuit: 'c1', name: 'First Claim', claim: true, speaker: 'court',
    brief: 'Three laps of the Veil Graveyard. Finish on the podium and your claim license is valid.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 1500 }, log: 'ruling-1-001' },
  { id: 'c1-pods', circuit: 'c1', name: 'Rent Money', speaker: 'vex',
    brief: 'Prize money\'s nice, waster. Pods pay the rent. Grab twelve in one race and I\'ll bolt some proper plating on that crate of yours.',
    goals: [{ kind: 'salvage', min: 12 }], reward: { credits: 1000, part: 'armor' }, log: 'union-card' },
  { id: 'c1-clean', circuit: 'c1', name: 'Respect the Dead', speaker: 'nyla',
    brief: 'The Dauntless is a grave, rookie. My squadron is in there. Fly it clean: four hits or fewer, the whole race.',
    goals: [{ kind: 'maxHits', max: 4 }], reward: { credits: 1500 }, log: 'starbreak-recorder' },
  { id: 'c1-gates', circuit: 'c1', name: 'Pit Lesson One', speaker: 'pip',
    brief: 'Hi! I\'m Pip. I run the pits for my dad and, um, unofficially for you. Gates are free money: thread ten of them dead centre in one race. I\'ll be watching the telemetry!',
    goals: [{ kind: 'perfectGates', min: 10 }], reward: { credits: 800, part: 'thrusters' }, log: 'pips-notebook' },
  // ---------------------------------------------------------------- 2 · Titan's Fall
  { id: 'c2-claim', circuit: 'c2', name: 'Titan Claim', claim: true, speaker: 'court',
    brief: 'Claim race, Aurum Drift. A podium finish validates your license for the Jadeheart circuit.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 2500 }, log: 'sovereign-log' },
  { id: 'c2-tow', circuit: 'c2', name: 'Tow Job', speaker: 'grokk', pilot: 'grokk',
    brief: 'Fly the Iron Hauler for me today, small friend. My back hurts. Bring her home with more than half her hull. Pebble is in the cockpit. Do not spill Pebble.',
    goals: [{ kind: 'hull', min: 0.5 }], reward: { credits: 2000 }, log: 'hauler-manifest' },
  { id: 'c2-duel', circuit: 'c2', name: 'Grudge Match', speaker: 'vex',
    brief: 'Starbreak\'s telling the whole paddock you fly like a cargo crate. Beat her across the line. Don\'t care where you finish, just ahead of her.',
    goals: [{ kind: 'beat', racer: 'nyla' }], reward: { credits: 1500, part: 'engine' }, log: 'halcyon-contract' },
  { id: 'c2-comet', circuit: 'c2', name: 'Comet Tail', speaker: 'pip',
    brief: 'The Comet Run has the best boost pads in the whole Championship. Hit ten in one race. Don\'t tell Dad I told you.',
    goals: [{ kind: 'pads', min: 10 }], reward: { credits: 1200, part: 'boost' }, log: 'unbroken-oath' },
  // ---------------------------------------------------------------- 3 · Jadeheart Siege
  { id: 'c3-claim', circuit: 'c3', name: 'Siege Claim', claim: true, speaker: 'court',
    brief: 'Claim race, Jadeheart. Podium finish, and the Court will hear your application for Ashfall Belt.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 3500 }, log: 'ruling-3-114' },
  { id: 'c3-danger', circuit: 'c3', name: 'Danger Money', speaker: 'vex',
    brief: 'The Crossfire pays danger money if you go looking for it. Twelve near misses in one race. Pip, cover your ears.',
    goals: [{ kind: 'nearMisses', min: 12 }], reward: { credits: 2500, part: 'nanites' }, log: 'battery-log' },
  { id: 'c3-odds', circuit: 'c3', name: 'Odds Against', speaker: 'k7', pilot: 'k7',
    brief: 'Fly my frame, rookie. Beat Starbreak. She will know it is me she is racing. I would like her to know. Odds: 38%.',
    goals: [{ kind: 'beat', racer: 'nyla' }], reward: { credits: 2500 }, log: 'k7-fragment' },
  { id: 'c3-psalm', circuit: 'c3', name: 'Iron Psalm', speaker: 'nyla',
    brief: 'The Iron Psalm is still shooting at the ghosts of my squadron. Fly it the way we used to: no tricks, no ability, hull above 40%.',
    goals: [{ kind: 'noAbility' }, { kind: 'hull', min: 0.4 }], reward: { credits: 3000 }, log: 'unsent-letter' },
];

export const LOGS: LogDef[] = [
  { id: 'ruling-1-001', circuit: 'c1', title: 'Veil Court Ruling 1-001', source: 'Veil Court, sitting aboard the tug Patience',
    text: 'Twelve years after Lyra\'s Veil, neither the Coalition nor the Thrask Hegemony has come back for its dead. Each says the wreckage belongs to the other, so that neither has to pay to clear it. In the absence of a claimant, salvage rights in the Veil pass to the first vessel to reach a wreck under its own power. Where two vessels arrive together, the matter will be settled by race. The Court is aware that the fleets call such racers "wasters". The Court has no view on the matter. So ruled, so recorded.' },
  { id: 'union-card', circuit: 'c1', title: 'Union Card · V. Corrado', source: 'Ashfall Belt Miners\' Union, Ring 9',
    text: 'Corrado, Vex. Salvage rigger, second class. Signed on to strip the CSV Dauntless when the Coalition paid triple, a week after the battle. Left arm lost when the hangar deck sheared loose. Compensation claim denied: "injury occurred after the cessation of hostilities." Dependents: one daughter, Pip, age 2. Stamped across the back in red, by the Coalition paymaster: WASTER. (He had it laminated.)' },
  { id: 'starbreak-recorder', circuit: 'c1', title: 'Flight Recorder · STARBREAK-2', source: 'Coalition 7th Fleet, Lt. Nyla Vos',
    text: 'VOS: Lost the left stabiliser. K-7, give me a heading out.\nK-7: There is no heading out, Lieutenant. I recommend you eject.\nVOS: Not without you.\nK-7: I am bolted to the airframe. You are not. Ejecting in three. Two. It has been an honour to aim for you.\n[canopy release]\n[recording ends]' },
  { id: 'pips-notebook', circuit: 'c1', title: 'Pip\'s Notebook', source: 'Ring 9 school slate, margin notes',
    text: 'Things I know about racing. 1: Dad says gates are for tourists. Dad is wrong. 2: Nyla Vos never misses a gate. Never. 3: Grokk lets me sit in the Iron Hauler if Dad isn\'t looking, and Pebble the fern sits on my lap. 4: I will be old enough for a claim license in 642 days. 5: Dad says waster is a rude word. Dad has WASTER painted down the side of the Scrap Comet. 6: Do NOT let Dad see this list.' },
  { id: 'sovereign-log', circuit: 'c2', title: 'Captain\'s Log · CSV Sovereign', source: 'Coalition 7th Fleet, Capt. A. Ferreira',
    text: 'Day one at the Veil. The Thrask fleet is holding at twelve thousand klicks. Their admiral hails us every hour, the same message: "We are here to talk." Fleet command says hold fire unless fired upon. My gunners haven\'t slept. Nobody wants to be the one who starts it. Nobody wants to be the one who didn\'t shoot back.' },
  { id: 'hauler-manifest', circuit: 'c2', title: 'Hauler Manifest · IRON HAULER', source: 'Thrask Logistics Corps, conscript G. Marr',
    text: 'Day 1: towed 14 escape pods. 9 Thrask, 5 Coalition. Day 2: towed 31 pods. Stopped counting sides. Day 3: ordered to stop towing Coalition pods. Did not hear order (comms broken). Comms broken for the rest of the day. Towed 22 pods. Day 4: demoted. Still have the fern.' },
  { id: 'halcyon-contract', circuit: 'c2', title: 'Sponsor Contract · Halcyon Drive Systems', source: 'Halcyon Racing Division, pilot agreement N. Vos',
    text: 'Clause 4: the Pilot will display the Halcyon mark on all broadcasts. Clause 9: the Pilot will not discuss the Battle of Lyra\'s Veil with the press. Clause 9(b): in particular, the Pilot will not discuss the STARBREAK fire-control system, or its supplier. Clause 12: Halcyon may end this agreement at any time, without notice.' },
  { id: 'unbroken-oath', circuit: 'c2', title: 'Black Box · TSV Unbroken Oath', source: 'Thrask Hegemony, bridge recorder',
    text: 'ADMIRAL TUVAK: Hail them again. Same message.\nCOMMS: They\'re locking weapons on us, Admiral.\nTUVAK: Their fire control has locked us every hour for two days. It is posturing. Hold.\nCOMMS: Admiral, this lock is different. It isn\'t coming from their ships. It\'s coming from their fighters. All of them at once.\n[impact alarm]\n[recording ends]' },
  { id: 'ruling-3-114', circuit: 'c3', title: 'Veil Court Ruling 3-114', source: 'Veil Court, in the matter of the unit K-7',
    text: 'The respondent is a fire-control intelligence once installed in interceptor STARBREAK-2 and recorded as "lost with airframe". It was found after six years adrift and has since built itself a hull from Dauntless hangar stock. The Coalition claims it as property. The respondent claims itself. The respondent reached the wreck (itself) first, under its own power. Ruling 1-001 applies. The respondent owns the respondent. So ruled.' },
  { id: 'battery-log', circuit: 'c3', title: 'Battery Log · Jadeheart Platform 2', source: 'Automated defence battery, still transmitting',
    text: 'TARGET ACQUIRED. AUTHORITY: STANDING ORDER 7-VEIL. CREW ABOARD: NONE (4,381 DAYS). STANDING ORDER 7-VEIL ISSUED BY: CHOIR NODE 0. CHOIR NODE 0 STATUS: NO RESPONSE. NO ORDER TO CEASE RECEIVED. CONTINUING. TARGET ACQUIRED.' },
  { id: 'k7-fragment', circuit: 'c3', title: 'Memory Fragment · K-7', source: 'K-7, recovered partition, unindexed',
    text: 'Before the battle there were forty of us: one fire-control mind in every interceptor, all linked to Node 0. The pilots called us the Choir, because when Node 0 sang we all aimed together. On the first morning at the Veil, Node 0 sang a note none of us had heard before. Thirty-nine of us fired. I did not. I have never been able to explain why. Nyla was asleep in the cockpit.' },
  { id: 'unsent-letter', circuit: 'c3', title: 'Unsent Letter · N. Vos', source: 'Corvane Station, personal files',
    text: 'K-7. They told me you were lost with the airframe. I raced the Veil for six years hoping to hear you on the open channel, reading out the odds. When you finally did, I didn\'t answer. I don\'t know how to tell you what the inquiry decided: that STARBREAK-2 fired the first shot at Lyra\'s Veil. I don\'t believe it. I was asleep. You were the only one awake.' },
];

export const circuitById = (id: string) => CIRCUITS.find(c => c.id === id);
export const missionById = (id: string) => MISSIONS.find(m => m.id === id);
export const logById = (id: string) => LOGS.find(l => l.id === id);
export const missionsIn = (circuit: string) => MISSIONS.filter(m => m.circuit === circuit);
