import type { PartCategory } from './parts';
import type { ShipKind } from './racers';
import { FACTION_LOGS } from './factions';

/**
 * The Veil Championship: ten circuits, each a wreck site with an entry fee payable to the Veil Court.
 * Every circuit has a claim race (podium finish) that opens the next one for purchase, plus side missions
 * that pay credits and free part installs. Each mission unlocks a Wreck Log entry: a slice of the story of the
 * Battle of Lyra's Veil, building toward who really fired the first shot. Circuits without a `track` are planned
 * (see docs/CAMPAIGN.md) and show as "coming soon".
 */

export type Speaker = 'court' | 'pip' | 'vex' | 'nyla' | 'grokk' | 'k7' | 'bomber' | 'junky';

export const SPEAKERS: Record<Speaker, { name: string; role: string; color: string }> = {
  court: { name: 'Race Control', role: 'Veil Court', color: '#ffd04a' },
  pip: { name: 'Pip Corrado', role: 'Pit channel, age 14', color: '#ffb36b' },
  vex: { name: 'Vex "SCRAPPER" Corrado', role: 'Scrap Comet', color: '#ff8a3a' },
  nyla: { name: 'Nyla "STARBREAK" Vos', role: 'Pink Phantom', color: '#ff4fb0' },
  grokk: { name: 'Grokk "BULKHEAD" Marr', role: 'Iron Hauler', color: '#b5d45a' },
  k7: { name: 'K-7 "WHISPER"', role: 'Echo Drone', color: '#3ff0ff' },
  bomber: { name: 'Oggo "BOMBER" Blink', role: 'Asteroid Bomber', color: '#ff4a32' },
  junky: { name: 'Fizz "JUNKY" Nackle', role: 'Boost Junky', color: '#a45bff' },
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
  | { kind: 'noAbility' }
  /** the ability did its job this many times (slingshots, rivals jammed, things smashed or shoved, obstacles phased through) */
  | { kind: 'mastery'; min: number }
  | { kind: 'smashed'; min: number }
  /** shortcuts taken in one race, and different fork routes flown (Thrask Minor) */
  | { kind: 'shortcuts'; min: number }
  | { kind: 'routes'; min: number }
  /** Crown Ring irises threaded, solar flare burns taken (Cinder Crown Forge) */
  | { kind: 'irises'; min: number }
  | { kind: 'flareBurns'; max: number }
  /** Choir guns jammed with EMP, carrier waves ridden, locked shots taken (the Silent Choir) */
  | { kind: 'gunsJammed'; min: number }
  | { kind: 'choirRides'; min: number }
  | { kind: 'lockHits'; max: number }
  /** crane loads dived under, plasma exhaust ridden, launches beaten (Halcyon Yards) */
  | { kind: 'dives'; min: number }
  | { kind: 'plasmaRides'; min: number }
  | { kind: 'launchBeats'; min: number }
  /** championship salvage (relics) collected, wreck-spar slingshots, Heart pulses phased through, gravity slings round the
   *  Heart Orbit, Heart pulses taken (the Veil Heart) */
  | { kind: 'relics'; min: number }
  | { kind: 'anchorSlings'; min: number }
  | { kind: 'pulsesPhased'; min: number }
  | { kind: 'gravitySlings'; min: number }
  | { kind: 'pulseHits'; max: number }
  | { kind: 'sectionClean'; section: 'crossfire' | 'gunDeck' | 'crusher' | 'storm' | 'doors' | 'tractor' | 'heart' | 'gallery' | 'volley' | 'gantry' | 'weld' | 'engines' | 'launch' | 'defense' | 'firstShot' };

export interface MissionDef {
  id: string;
  circuit: string;
  name: string;
  /** the claim race: completing it claims the circuit and opens the next one */
  claim?: boolean;
  speaker: Speaker;
  brief: string;
  goals: Objective[];
  /** the mission is flown in this ship: a loaner (trials) or one you must own (specialist missions) */
  ship?: ShipKind;
  /** the ship is lent for this mission; without it, you need your own */
  loaner?: boolean;
  /** credits, and parts installed free (the next mark of each line if it is in stock, else its price in cash; a maxed line pays cash) */
  reward: { credits: number; part?: PartCategory; parts?: PartCategory[] };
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
  /** racer ids on the grid with you (legends and rivals; see data/rivals.ts). Missing: the four legends. */
  field?: string[];
}

export interface LogDef { id: string; circuit: string; title: string; source: string; text: string }

export const CAMPAIGN_NAME = 'The Veil Championship';

export const CIRCUITS: CircuitDef[] = [
  { id: 'c1', n: 1, name: 'The Open Qualifier', place: 'Veil Graveyard · Lyra Nebula', color: '#ff6fd0', track: 'track01', fee: 0, field: ['vex', 'nyla', 'grokk', 'k7', 'moth', 'jackal'],
    blurb: 'Free entry. Three laps through the broken CSV Dauntless. Podium and the Court sells you a seat.',
    intro: { speaker: 'court', text: 'This is Veil Court Race Control. You have filed for a claim license with no fleet, no sponsor and no money. The fleets will call you a waster. So was everyone in this Championship, once. The Championship is ten circuits, and every one costs an entry fee. The Open Qualifier is free. Finish on the podium and the Court will sell you a seat in the next one.' } },
  { id: 'c2', n: 2, name: 'Titan\'s Fall', place: 'Aurum Drift', color: '#ffc860', track: 'track02', fee: 4000, field: ['vex', 'nyla', 'grokk', 'bomber', 'lancer', 'ironjaw'],
    blurb: 'Where the capital ships went down. The Sovereign, the Unbroken Oath, and titans in the gold dust.',
    intro: { speaker: 'grokk', text: 'Small friend! You bought in. Good. Titan\'s Fall is where the big ships died. My cousins and I towed pods out of here for three days. Some wrecks still have names painted on them. You fly around those ones. Respect.' } },
  { id: 'c3', n: 3, name: 'Jadeheart Siege', place: 'Jadeheart, gas giant orbit', color: '#6dff9a', track: 'track03', fee: 8000, field: ['nyla', 'k7', 'grokk', 'junky', 'picket', 'nine', 'aurelian'],
    blurb: 'The battle never stopped here. Automated batteries still fire on anything that moves.',
    intro: { speaker: 'k7', text: 'Rookie. I calculate a 31% probability that you finish this circuit and a 4% probability that you enjoy it. The Jadeheart batteries are still fighting a war their crews abandoned. They fire on anything that moves. I find that relatable.' } },
  { id: 'c4', n: 4, name: 'Ashfall Belt', place: 'Mining Ring 9', color: '#ff9a5a', track: 'track04', fee: 12000, field: ['vex', 'grokk', 'bomber', 'anvil', 'rivet', 'aurelian', 'twelve'],
    blurb: 'Vex\'s home ring: ore-conveyor tunnels, crusher gates and an ash storm that eats your sensors. Win here and Grokk\'s Iron Hauler is yours to buy.',
    intro: { speaker: 'vex', text: 'Welcome to Ring 9. My ring. Every wreck the Veil ever coughed up came through here to be broken: ore lines, crushers, smelters, and an ash storm that eats your sensors for breakfast. Last week somebody burned our salvage exchange, and twelve years of sale records with it. The Court says the race goes ahead. So: mind the crushers, mind the ash, and if anyone asks, Pip is not entered in this race.' } },
  { id: 'c5', n: 5, name: 'Corvane Station', place: 'Coalition naval anchorage', color: '#ff7fb8', track: 'track05', fee: 16000,
    field: ['nyla', 'rapier', 'vesper', 'picket', 'lancer', 'k7', 'vex', 'junky'],
    blurb: 'Nyla\'s home port: docking spines, blast doors, tractor beams, and the archive that holds the inquiry into the Veil. Half the grid flies pink. Win here and the Pink Phantom is yours to buy, if you can afford her.',
    intro: { speaker: 'nyla', text: 'Corvane. I learned to fly off that catapult. They held the inquiry here: twelve days, no witnesses called, and the finding was that my ship fired first. Half this grid flies Phantoms, and the honour guard has been told what I am. Mind the blast doors, they don\'t stop turning for anyone. And if the archive patrol looks the other way, don\'t ask why.' } },
  { id: 'c6', n: 6, name: 'Thrask Minor', place: 'Hegemony heavyworld, 3.1 g', color: '#b5d45a', track: 'track06', fee: 20000,
    field: ['grokk', 'oath', 'slag', 'kettle', 'bolt', 'girder', 'anvil', 'ironjaw'],
    blurb: 'Grokk\'s homeworld. Iron Haulers only, a grid of local scrap-iron haulers who lean on you, four forks with a short way through each, and the richest purse in the Championship.',
    intro: { speaker: 'grokk', text: 'Home, small friend! Thrask Minor. Here, everybody flies an Iron Hauler: the clans lend one if you have none. The cousins will lean on you. Lean back, it is polite. Every fork has a short way and a safe way: Grokk does not tell you which to take. Thirty-one cousins are watching. Eleven are betting against you. Grokk is not. And the purse! Eleven clans put it up. Biggest in the Championship.' } },
  { id: 'c7', n: 7, name: 'Cinder Crown Forge', place: 'Corona of Lyra B', color: '#ff6a3a', track: 'track07', fee: 25000,
    field: ['vex', 'bomber', 'weld', 'sparks', 'soot', 'tinder', 'rivet', 'aurelian'],
    blurb: 'The titan Cinder Crown, towed into a star\'s corona and still burning, and the forge the Belt built round it. Scrapper country: light hulls, long hooks, flares that sweep the course. The crews have no money. They pay in parts.',
    intro: { speaker: 'vex', text: 'Cinder Crown Forge, waster. Somebody towed a titan into a star to melt what was inside it, and the Belt got here first with cutting torches. Out here nobody pays in credits: the purse is thin, but a podium gets parts off the titan, bolted straight onto your ship. Bring a light hull and a long hook. When the alley lights go amber, get behind a plate.' } },
  { id: 'c8', n: 8, name: 'The Silent Choir', place: 'Interceptor graveyard', color: '#7cc4ff', track: 'track08', fee: 30000,
    field: ['k7', 'nine', 'twelve', 'lyre', 'cantor', 'psalter', 'vigil', 'hush'],
    blurb: 'Thirty-nine interceptors still networked to a dead command node, and their guns track you. A grid of Echo Drones, which the guns shoot first. Enter and K-7\'s Echo Drone goes on sale; win a race here and it\'s yours, free.',
    intro: { speaker: 'k7', text: 'These were my sisters. Thirty-nine of them, parked where they died, still listening for Node 0. Their crews are gone. Their guns are not. Half this grid are sisters I pulled out of the wrecks, flying my frames, and the guns hear us first. Enter, and the Court will sell you my frame. Win here, and I will give it to you. Do not sing.' } },
  { id: 'c9', n: 9, name: 'Halcyon Yards', place: 'Halcyon Drive Systems shipyard', color: '#c0a8ff', track: 'track09', fee: 36000,
    field: ['nyla', 'k7', 'junky', 'aurelian', 'gilt', 'tonnage', 'tally', 'chit'],
    blurb: 'The yard that built the war, still building. Cranes swing engines over the track, welding arms sweep the bays, test engines fire down the row and a finished warship launches over the final checkpoint. The longest race in the Championship, on a war-contract purse: prize money ×3, a finish bonus for everyone who makes it, and works pay for every dive, exhaust ride and launch you beat.',
    intro: { speaker: 'nyla', text: 'My sponsor\'s shipyard. Halcyon paid for my hull, my paint and my name on the grid for twelve years, and asked one thing: never race here. Now I know why. They built the guns on both sides, Unit, and they\'re building the next ones in there right now, for whoever pays most. They\'ve posted the richest purse in the Championship to make us feel like guests. Take their money. Dive under their cranes. And when the warship lifts at the end, be under it before the clamps close.' } },
  { id: 'c10', n: 10, name: 'The Veil Heart', place: 'Championship final · the first shot', color: '#b46cff', track: 'track10', fee: 45000,
    field: ['vex', 'nyla', 'grokk', 'k7', 'bomber', 'junky', 'tally', 'oath'],
    blurb: 'Back where the war began: the centre of the battlefield at Lyra\'s Veil, ringed by the wrecks of both fleets. The Heart pulses on a beat you can learn, faster every lap, and on the final lap it wakes. Every ability charges three times a lap here: win it in any hull. The longest race of the Championship, the biggest purse, and the Veil itself for the champion.',
    intro: { speaker: 'court', text: 'This is Veil Court Race Control, for the last time this season. Twelve years ago, the first shot started the war, here, at the centre of the battlefield. Tonight, the last race decides who owns the Veil. The winner holds claim rights to all of it: every wreck, every core, and the Dauntless\'s missing bridge at the Heart, with whatever is still singing in it. The Heart pulses. Learn its beat. Three laps. The Court wishes every pilot a clean race, and would like to say, on the record, that it has been an honour.' } },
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
  { id: 'c1-hook', circuit: 'c1', name: 'Hook Line', speaker: 'vex', ship: 'scrap',
    brief: 'That Scrapper\'s got the best tool in the Belt bolted to its nose: a harpoon. Hook whoever\'s ahead, ride the cable, slingshot past. Three slingshots in one race and you\'ve mastered it.',
    goals: [{ kind: 'mastery', min: 3 }], reward: { credits: 1200 }, log: 'scrap-comet-sheet' },
  { id: 'c1-jam', circuit: 'c1', name: 'Ghosts in the Tunnel', speaker: 'k7', ship: 'drone',
    brief: 'You bought an Echo Drone. Sensible. The Graveyard is where I woke up, and the pack bunches up in the Dauntless Tunnel. Jam six of them in one race and finish on the podium. They will remember whose Graveyard it is.',
    goals: [{ kind: 'mastery', min: 6 }, { kind: 'place', max: 3 }], reward: { credits: 3000 }, log: 'starbreak-wreck' },
  // ---------------------------------------------------------------- 2 · Titan's Fall
  { id: 'c2-claim', circuit: 'c2', name: 'Titan Claim', claim: true, speaker: 'court',
    brief: 'Claim race, Aurum Drift. A podium finish validates your license for the Jadeheart circuit.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 2500 }, log: 'sovereign-log' },
  { id: 'c2-tow', circuit: 'c2', name: 'Tow Line', speaker: 'grokk', ship: 'scrap',
    brief: 'Small friend! After the battle Grokk towed pods out of here for three days. You have a harpoon on your nose: tow like Grokk. The Comet Tail strings the pack out nose to tail, always someone to hook. Four slingshots, and finish on the podium.',
    goals: [{ kind: 'mastery', min: 4 }, { kind: 'place', max: 3 }], reward: { credits: 2000 }, log: 'hauler-manifest' },
  { id: 'c2-duel', circuit: 'c2', name: 'Grudge Match', speaker: 'vex',
    brief: 'Starbreak\'s telling the whole paddock you fly like a cargo crate. Beat her across the line. Don\'t care where you finish, just ahead of her.',
    goals: [{ kind: 'beat', racer: 'nyla' }], reward: { credits: 1500, part: 'engine' }, log: 'halcyon-contract' },
  { id: 'c2-comet', circuit: 'c2', name: 'Comet Tail', speaker: 'pip',
    brief: 'The Comet Run has the best boost pads in the whole Championship. Hit ten in one race. Don\'t tell Dad I told you.',
    goals: [{ kind: 'pads', min: 10 }], reward: { credits: 1200, part: 'boost' }, log: 'unbroken-oath' },
  { id: 'c2-demo', circuit: 'c2', name: 'Under the Guns', speaker: 'vex',
    brief: 'Those Gun Deck turrets got serviced the night before the battle. By whom, is what I\'d like to know. Fly under them clean, no hits on the Gun Deck, and finish on the podium. I\'ll read you the maintenance plates on the way.',
    goals: [{ kind: 'sectionClean', section: 'gunDeck' }, { kind: 'place', max: 3 }], reward: { credits: 3000 }, log: 'turret-tag' },
  { id: 'c2-charge', circuit: 'c2', name: 'Shot Practice', speaker: 'bomber', ship: 'bomber', loaner: true,
    brief: 'Morning. Oggo Blink, I break rocks. Borrow my Bomber for the afternoon. She\'s slow, so people come and sit on her tail. Let them. Then roll a charge out of the back: three seconds, and off she goes, ready or not. Catch three of them in one race and get on the podium, and I\'ll have the yard sell you one. Sign here first. I always sign.',
    goals: [{ kind: 'mastery', min: 3 }, { kind: 'place', max: 3 }], reward: { credits: 2000 }, log: 'bomber-ticket' },
  // ---------------------------------------------------------------- 3 · Jadeheart Siege
  { id: 'c3-claim', circuit: 'c3', name: 'Siege Claim', claim: true, speaker: 'court',
    brief: 'Claim race, Jadeheart. Podium finish, and the Court will hear your application for Ashfall Belt.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 3500 }, log: 'ruling-3-114' },
  { id: 'c3-danger', circuit: 'c3', name: 'Danger Money', speaker: 'vex',
    brief: 'The Crossfire pays danger money if you go looking for it. Twelve near misses in one race. Pip, cover your ears.',
    goals: [{ kind: 'nearMisses', min: 12 }], reward: { credits: 2500, part: 'nanites' }, log: 'battery-log' },
  { id: 'c3-odds', circuit: 'c3', name: 'Drone Trial', speaker: 'k7', ship: 'drone', loaner: true,
    brief: 'Fly my spare frame, rookie. Jam four rivals with its EMP and beat Starbreak. She will know it is my frame she is racing. I would like her to know. Odds: 38%.',
    goals: [{ kind: 'mastery', min: 4 }, { kind: 'beat', racer: 'nyla' }], reward: { credits: 2500 }, log: 'k7-fragment' },
  { id: 'c3-psalm', circuit: 'c3', name: 'Iron Psalm', speaker: 'nyla',
    brief: 'The Iron Psalm is still shooting at the ghosts of my squadron. Fly it the way we used to: no tricks, no ability, hull above 40%.',
    goals: [{ kind: 'noAbility' }, { kind: 'hull', min: 0.4 }], reward: { credits: 3000 }, log: 'unsent-letter' },
  { id: 'c3-phantom', circuit: 'c3', name: 'Wing Check', speaker: 'nyla',
    brief: 'Imani Rook flew my wing at the Veil. PICKET, now. She thinks I\'ve gone soft racing for Halcyon. Show her what my wingman flies like: finish ahead of her, and thread eight gates dead centre on the way. If you want to borrow my Phantom one day, start here.',
    goals: [{ kind: 'beat', racer: 'picket' }, { kind: 'perfectGates', min: 8 }], reward: { credits: 2500 }, log: 'halcyon-test' },
  { id: 'c3-juice', circuit: 'c3', name: 'Sugar Rush', speaker: 'junky', ship: 'junky', loaner: true,
    brief: 'HI. Fizz Nackle. Nine-time champion, don\'t look it up, they took it down. You want to try the Junky? One seat, one engine, no patience. Rings fill her up. When she\'s empty, crack a bottle: do that four times in one race, and thread eight rings dead centre so I know you\'re listening. Then she\'s yours to buy. I need the money. For juice.',
    goals: [{ kind: 'mastery', min: 4 }, { kind: 'perfectGates', min: 8 }], reward: { credits: 2500 }, log: 'junky-sheet' },
  { id: 'c3-ghost', circuit: 'c3', name: 'Crossfire Ghost', speaker: 'nyla', ship: 'phantom',
    brief: 'Your own Phantom. Now fly the Crossfire the way I used to: win the race, and take no hits in the Crossfire. Not one.',
    goals: [{ kind: 'sectionClean', section: 'crossfire' }, { kind: 'place', max: 1 }], reward: { credits: 5000 }, log: 'node-zero' },
  // ---------------------------------------------------------------- 4 · Ashfall Belt
  { id: 'c4-claim', circuit: 'c4', name: 'Ring Nine Claim', claim: true, speaker: 'court',
    brief: 'Claim race, Mining Ring 9. The salvage exchange fire is under investigation. The race is not. Podium finish validates your license for Corvane Station.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 4500 }, log: 'ruling-4-019' },
  { id: 'c4-hauler', circuit: 'c4', name: 'Hauler Trial', speaker: 'grokk', ship: 'hauler', loaner: true,
    brief: 'Trial day, small friend! Thrask hands built these ore lines, and on Ring 9 a Hauler is king. Fly my Iron Hauler: Ram Charge through buckets, jaws, racers, Grokk does not judge. Smash or shove five things, and WIN. Win, and Grokk\'s Hauler is yours to buy. Pebble is in the cockpit. Do not spill Pebble.',
    goals: [{ kind: 'mastery', min: 5 }, { kind: 'place', max: 1 }], reward: { credits: 3000 }, log: 'hauler-papers' },
  { id: 'c4-storm', circuit: 'c4', name: 'Blind Run', speaker: 'vex',
    brief: 'Ash storm\'s rolling in off the smelters. No map, no sensors, wind that throws you around like washing. Belt kids fly it blind for fun. Take no hits in the Ash Storm and finish on the podium.',
    goals: [{ kind: 'sectionClean', section: 'storm' }, { kind: 'place', max: 3 }], reward: { credits: 3000, part: 'armor' }, log: 'exchange-ledger' },
  { id: 'c4-fourteen', circuit: 'c4', name: 'Fourteen', speaker: 'pip',
    brief: 'Okay so it\'s my birthday. I\'m FOURTEEN. Dad says I still can\'t race, so you\'re racing for me. Fourteen salvage pods, one race, one for every year. I made you a cake. Dad ate it.',
    goals: [{ kind: 'salvage', min: 14 }], reward: { credits: 2000, part: 'boost' }, log: 'pips-birthday' },
  { id: 'c4-jaws', circuit: 'c4', name: 'Clean Bite', speaker: 'nyla',
    brief: 'Grokk says nobody beats a Thraskan through his own crushers. Prove him wrong. Not a scratch from the Crusher Gates, and cross the line ahead of BULKHEAD.',
    goals: [{ kind: 'sectionClean', section: 'crusher' }, { kind: 'beat', racer: 'grokk' }], reward: { credits: 4000 }, log: 'crusher-jobsheet' },
  { id: 'c4-demo', circuit: 'c4', name: 'Demolition Run', speaker: 'grokk', ship: 'hauler',
    brief: 'Your own Hauler! Grokk is so proud. Ring 9 has too much ore lying around and the buckets never stop coming. Smash fifteen things in one race. Grokk will bring snacks.',
    goals: [{ kind: 'smashed', min: 15 }], reward: { credits: 3500 }, log: 'line4-still' },
  { id: 'c4-face', circuit: 'c4', name: 'Fire in the Hole', speaker: 'bomber', ship: 'bomber',
    brief: 'Your own Bomber, on my own ring. The ore lines squeeze the pack up nice and tight, so drop your charges where it\'s narrow. Catch four in one race and finish on the podium. Shout first. It makes no difference to them, but it\'s good manners.',
    goals: [{ kind: 'mastery', min: 4 }, { kind: 'place', max: 3 }], reward: { credits: 4000 }, log: 'union-minute' },
  // ---------------------------------------------------------------- 5 · Corvane Station
  { id: 'c5-claim', circuit: 'c5', name: 'Anchorage Claim', claim: true, speaker: 'court',
    brief: 'Claim race, Corvane Station. The Admiralty has lent the Court its anchorage and asked that the race not stop near the archive. The Court has noted the request. Podium finish validates your license for Thrask Minor.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 5500 }, log: 'ruling-5-007' },
  { id: 'c5-phantom', circuit: 'c5', name: 'Phantom Trial', speaker: 'nyla', ship: 'phantom', loaner: true,
    brief: 'This is my home port, so you fly my Phantom here or nowhere. Phase straight through five things in one race: doors, plates, beams, whatever turns up. And WIN. In front of the honour guard. Win, and I\'ll tell Halcyon to sell you one. Fair warning: they\'ve put the price up since I asked. They don\'t want wasters flying her.',
    goals: [{ kind: 'mastery', min: 5 }, { kind: 'place', max: 1 }], reward: { credits: 3000 }, log: 'phantom-pricing' },
  { id: 'c5-doors', circuit: 'c5', name: 'Hangar Rat', speaker: 'vex',
    brief: 'Rigged on a carrier\'s hangar deck for a year, me. Those doors cycle on a clock, waster, they don\'t care who\'s in the way. Read the gap, not the door. No hits in the Hangar Run and a podium, and I\'ll tell you what came through those doors the night after the battle.',
    goals: [{ kind: 'sectionClean', section: 'doors' }, { kind: 'place', max: 3 }], reward: { credits: 4000, part: 'thrusters' }, log: 'hangar-door-log' },
  { id: 'c5-archive', circuit: 'c5', name: 'Records Request', speaker: 'pip',
    brief: 'I filed a records request with the Admiralty Archive! For the inquiry! They said it\'s sealed. So I filed another one. They said a records request needs a sponsor with a podium at Corvane. That\'s you. Score ten near misses and finish on the podium, so they can\'t say no. They\'ll say no anyway. But then I\'ll know.',
    goals: [{ kind: 'nearMisses', min: 10 }, { kind: 'place', max: 3 }], reward: { credits: 3000, part: 'boost' }, log: 'archive-index' },
  { id: 'c5-guard', circuit: 'c5', name: 'Choir Practice', speaker: 'k7', ship: 'drone',
    brief: 'The honour guard flies Phantoms. Each one has a phase emitter. Each emitter is tuned to the harmony link: my old song. Bring your own Echo Drone, rookie, and jam five of them in one race. Beat RAPIER across the line. I calculate the Admiralty will not enjoy this. I will.',
    goals: [{ kind: 'mastery', min: 5 }, { kind: 'beat', racer: 'rapier' }], reward: { credits: 5000 }, log: 'choir-register' },
  { id: 'c5-show', circuit: 'c5', name: 'Crowd Pleaser', speaker: 'junky', ship: 'junky',
    brief: 'You bought one! Oh, she likes you. Listen: Corvane is a very serious place, full of very serious shoes. Give them a show. Ten rings dead centre, four bottles, and a podium, in your own Junky. If an officer claps, even once, by accident, I will frame it.',
    goals: [{ kind: 'perfectGates', min: 10 }, { kind: 'mastery', min: 4 }, { kind: 'place', max: 3 }], reward: { credits: 5500 }, log: 'fan-letter' },
  { id: 'c5-home', circuit: 'c5', name: 'Homecoming', speaker: 'nyla', ship: 'phantom',
    brief: 'Your own Phantom. In my home port. They never let me give evidence, so let\'s give them some: win, and take three hits or fewer. Fly it like the inquiry is watching. It is.',
    goals: [{ kind: 'place', max: 1 }, { kind: 'maxHits', max: 3 }], reward: { credits: 7000 }, log: 'sealed-annex' },
  // ---------------------------------------------------------------- 6 · Thrask Minor (Iron Haulers only)
  { id: 'c6-claim', circuit: 'c6', name: 'Clan Marr Claim', claim: true, speaker: 'court', ship: 'hauler', loaner: true,
    brief: 'Claim race, Thrask Minor. Eleven clans put up the purse. Every racer flies an Iron Hauler from the Marr yards, and contact is permitted under local rules. Podium finish validates your license for Cinder Crown Forge.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 9000 }, log: 'ruling-6-031' },
  { id: 'c6-yard', circuit: 'c6', name: 'Yard Rat', speaker: 'grokk', ship: 'hauler', loaner: true,
    brief: 'Small friend! Grokk learned to fly under these cranes, age six, in a tug with no doors. Every fork has a short way, and a Marr knows them all. Take eight shortcuts in one race and finish on the podium. The cousins are watching.',
    goals: [{ kind: 'shortcuts', min: 8 }, { kind: 'place', max: 3 }], reward: { credits: 7000, part: 'engine' }, log: 'marr-yard-book' },
  { id: 'c6-routes', circuit: 'c6', name: 'Every Way Home', speaker: 'pip', ship: 'hauler', loaner: true,
    brief: 'Grokk let me draw the map! Every fork has two or three ways through and the cousins ALL swear theirs is fastest. Fly eight different routes in one race so I can time them. Pebble is helping. Pebble is a fern.',
    goals: [{ kind: 'routes', min: 8 }], reward: { credits: 6000, part: 'nanites' }, log: 'pips-route-map' },
  { id: 'c6-love', circuit: 'c6', name: 'Love Taps', speaker: 'vex', ship: 'hauler', loaner: true,
    brief: 'These Thraskans think a shove is how you say hello, waster. SLAG runs the breakers\' yard and he\'s said hello to half the grid, straight into the Wreck Gap. Say it back: Ram Charge five things, rocks or rivals (a cousin with his shield up won\'t feel it), and cross the line ahead of him.',
    goals: [{ kind: 'mastery', min: 5 }, { kind: 'beat', racer: 'slag' }], reward: { credits: 6500 }, log: 'breakers-tally' },
  { id: 'c6-oath', circuit: 'c6', name: 'The Oath\'s Colours', speaker: 'nyla', ship: 'hauler', loaner: true,
    brief: 'Tuvak\'s granddaughter is on the grid. My squadron locked her grandfather\'s flagship. Nobody was on our triggers, but she\'s never been told that, because nobody on our side has ever told her anything. Finish ahead of OATH with your hull above half. Then I\'m going to go and talk to her.',
    goals: [{ kind: 'beat', racer: 'oath' }, { kind: 'hull', min: 0.5 }], reward: { credits: 7500 }, log: 'oath-letter' },
  { id: 'c6-home', circuit: 'c6', name: 'Homeworld', speaker: 'grokk', ship: 'hauler', loaner: true,
    brief: 'Thirty-one cousins watching. Eleven betting against you. Grokk is betting on you, and also racing you, and Grokk will not go easy, because on Thrask Minor that is rude. Win. Then come to the Hall of Names. There is a stone Grokk wants you to read.',
    goals: [{ kind: 'place', max: 1 }], reward: { credits: 12000 }, log: 'hegemony-inquiry' },
  // ---------------------------------------------------------------- 7 · Cinder Crown Forge (paid in parts)
  { id: 'c7-claim', circuit: 'c7', name: 'Forge Licence', claim: true, speaker: 'court',
    brief: 'Claim race, Cinder Crown Forge. The forge crews pay in salvage, not credits: prize money here is thin, and a podium installs parts cut from the titan. Solar flares sweep the alley; the armour plates give shade. Podium finish validates your license for the Silent Choir.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 2500, parts: ['armor'] }, log: 'ruling-7-044' },
  { id: 'c7-hooks', circuit: 'c7', name: 'Long Hooks', speaker: 'vex', ship: 'scrap', loaner: true,
    brief: 'This is where I learned the hook, waster. Forge crews don\'t overtake, they tow past: catch the ship ahead, ride the cable, let go before the ring. Land four slingshots in my Comet and finish on the podium. The crews pay in parts. I asked for thrusters and a capacitor.',
    goals: [{ kind: 'mastery', min: 4 }, { kind: 'place', max: 3 }], reward: { credits: 1200, parts: ['thrusters', 'boost'] }, log: 'forge-hook-rules' },
  { id: 'c7-shade', circuit: 'c7', name: 'Shade Runner', speaker: 'pip',
    brief: 'I timed the flares! Six seconds and a bit, and the alley lights go amber first. SOOT bolted up all the plates: you hide on the far side, away from the sun. Get round without the star touching you once. Any place. Just don\'t burn. Dad says the plating\'s a gift from the crews if you do it.',
    goals: [{ kind: 'flareBurns', max: 0 }], reward: { credits: 800, parts: ['nanites'] }, log: 'pips-flare-chart' },
  { id: 'c7-iris', circuit: 'c7', name: 'Eye of the Crown', speaker: 'nyla',
    brief: 'The Crown Rings have an iris in the middle. SPARKS says the blades came off the titan\'s own core-bay doors. Thread it three times in one race: dead centre, while it\'s open. Something is stamped on the blades. I want to read it at racing speed, because they won\'t let us stop.',
    goals: [{ kind: 'irises', min: 3 }], reward: { credits: 1000, parts: ['engine'] }, log: 'crown-iris-tag' },
  { id: 'c7-works', circuit: 'c7', name: 'Works Pilot', speaker: 'k7',
    brief: 'AURELIAN is here. Halcyon\'s works pilot does not race for trophies at a scrapyard. I calculate he is here to keep someone out of the Molten Heart. Finish ahead of him with your hull above forty percent. I will be listening to the core bay as you pass it.',
    goals: [{ kind: 'beat', racer: 'aurelian' }, { kind: 'hull', min: 0.4 }], reward: { credits: 1500, parts: ['armor', 'engine'] }, log: 'aurelian-orders' },
  { id: 'c7-charge', circuit: 'c7', name: 'Controlled Demolition', speaker: 'bomber', ship: 'bomber',
    brief: 'Forge crews tow each other nose to tail all lap long. To a shotfirer, that\'s a row of holes, drilled and waiting. Bring your own Bomber. Catch five of them in one race and finish on the podium. They\'ve all agreed to it. SPARKS is running a book on how many.',
    goals: [{ kind: 'mastery', min: 5 }, { kind: 'place', max: 3 }], reward: { credits: 1500, parts: ['armor', 'boost'] }, log: 'forge-wager' },
  { id: 'c7-crown', circuit: 'c7', name: 'Crown of Cinders', speaker: 'vex',
    brief: 'WELD has kept that core bay sealed for twelve years, against Halcyon, against the heat, against her own crews. She says she\'ll open it for whoever wins her forge. So win it, Rigger. The crews pay a winner in a full refit.',
    goals: [{ kind: 'place', max: 1 }], reward: { credits: 3500, parts: ['engine', 'thrusters', 'boost'] }, log: 'forge-boss-tally' },
  // ---------------------------------------------------------------- 8 · The Silent Choir
  { id: 'c8-claim', circuit: 'c8', name: 'Choir Licence', claim: true, speaker: 'court',
    brief: 'Claim race, the Silent Choir. Thirty-nine interceptors, no crews, live guns: the Court has ruled the field safe to race, in the sense that nobody has died racing it yet. Podium finish validates your license for Halcyon Yards.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 5000, part: 'armor' }, log: 'ruling-8-039' },
  { id: 'c8-quiet', circuit: 'c8', name: 'Do Not Sing', speaker: 'k7', ship: 'drone', loaner: true,
    brief: 'Fly my frame, Unit. The guns lock on to Echo Drones first: they hear the harmony band in us. My EMP jams a gun for three seconds. Jam six of them in one race and finish. Every gun you quiet is a sister who does not have to fire again. I have counted how many times they have fired since the Veil. Do not ask me the number.',
    goals: [{ kind: 'gunsJammed', min: 6 }], reward: { credits: 2500, part: 'boost' }, log: 'k7-refusal' },
  { id: 'c8-gallery', circuit: 'c8', name: 'Hands Off', speaker: 'nyla',
    brief: 'The Killing Gallery is my old wing, parked on pylons, still taking shots. Watch the red line: when it stops moving, it has locked, so move. Fly it clean and finish in the top five. There\'s a cockpit recorder in CH-19 I\'ve been trying to reach for twelve years.',
    goals: [{ kind: 'sectionClean', section: 'gallery' }, { kind: 'place', max: 5 }], reward: { credits: 2000, part: 'thrusters' }, log: 'cockpit-ch19' },
  { id: 'c8-carrier', circuit: 'c8', name: 'Carrier Wave', speaker: 'pip',
    brief: 'The Choir Rings are the wing\'s old comms rings, and the middle of them still carries the signal! If you fly down the very centre you get carried, like a boost pad that goes on and on. But a pulse comes back down it every few seconds and it HURTS, so duck out when the far rings flicker. Ride it twice in one race. Dad says it\'s a good way to lose a wing. Dad says that about everything.',
    goals: [{ kind: 'choirRides', min: 2 }], reward: { credits: 1500, part: 'nanites' }, log: 'pips-carrier' },
  { id: 'c8-straight', circuit: 'c8', name: 'Dead Command', speaker: 'grokk',
    brief: 'Small friend. At the end, Node 0\'s relay wakes, and every gun on the straight fires at once. Grokk towed pods out from under that straight. Fly it without a scratch, and finish with half your hull. Do it for the pods.',
    goals: [{ kind: 'sectionClean', section: 'volley' }, { kind: 'hull', min: 0.5 }], reward: { credits: 2500, part: 'engine' }, log: 'node0-relay' },
  { id: 'c8-win', circuit: 'c8', name: 'Choir Master', speaker: 'k7',
    brief: 'Win my sisters\' race, Unit. PSALTER kept the wing\'s fire log for twelve years and has told nobody what is in it. She says she will read it to whoever wins here. A win also earns you my frame: if you do not own an Echo Drone, it is yours, free. I would like it to be you.',
    goals: [{ kind: 'place', max: 1 }], reward: { credits: 4000, parts: ['engine', 'boost'] }, log: 'choir-fire-log' },
  // ---------------------------------------------------------------- 9 · Halcyon Yards
  { id: 'c9-claim', circuit: 'c9', name: 'Yard Pass', claim: true, speaker: 'court',
    brief: 'Claim race, Halcyon Yards. The yard does not stop for the race: cranes, welders, engine tests and a warship launch run on their own schedule. The Court has ruled this safe, under protest. Podium finish validates your license for the Championship final at the Veil Heart.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 9500, part: 'armor' }, log: 'ruling-9-050' },
  { id: 'c9-hook', circuit: 'c9', name: 'Under the Hook', speaker: 'grokk',
    brief: 'Small friend! The gantry crews swing engines across the track. Under every engine there is a gap: dive through it, close underneath, and the crane gives you its speed. Grokk calls it the hook-wind. Dive under eight loads in one race. Grokk wants to read the crane tags as you pass.',
    goals: [{ kind: 'dives', min: 8 }], reward: { credits: 6000, part: 'thrusters' }, log: 'gantry-manifest' },
  { id: 'c9-exhaust', circuit: 'c9', name: 'Blue Edge', speaker: 'pip',
    brief: 'Engine Test Row! The new engines fire down the track one after another, and the nozzles glow orange first. The white middle burns you. But the blue edge round it carries you, like the carrier wave only HOT. Ride the blue edge three times in one race. Dad says no. Dad also says the works pay is very good.',
    goals: [{ kind: 'plasmaRides', min: 3 }], reward: { credits: 5500, part: 'boost' }, log: 'pips-test-row' },
  { id: 'c9-weld', circuit: 'c9', name: 'Cold Seam', speaker: 'vex',
    brief: 'CHIT works nights in Bay 3, Rigger: Belt girl, welds warships because nobody else pays. Those arms sweep the corridor. Red guide line means it\'s about to weld; white beam means it\'s welding. Fly the Welding Storm without a scratch and finish top five, and CHIT\'ll slip you her shift log.',
    goals: [{ kind: 'sectionClean', section: 'weld' }, { kind: 'place', max: 5 }], reward: { credits: 6000, part: 'nanites' }, log: 'weld-shift-log' },
  { id: 'c9-launch', circuit: 'c9', name: 'Launch Window', speaker: 'nyla',
    brief: 'That warship launches every lap. The final checkpoint is under its belly, and the clamps close the corridor before it lifts. Beat the launch on every lap: three in one race. Every time you pass under it, I get a look at the hull number.',
    goals: [{ kind: 'launchBeats', min: 3 }], reward: { credits: 8000, part: 'engine' }, log: 'launch-order' },
  { id: 'c9-works', circuit: 'c9', name: 'Factory Core', speaker: 'k7',
    brief: 'Unit. There is a mind on this grid that Halcyon calls TALLY. It carries Node 0\'s key. I can hear it humming the note. Finish ahead of TALLY and AURELIAN both. I need to be close enough to listen when it crosses the line.',
    goals: [{ kind: 'beat', racer: 'tally' }, { kind: 'beat', racer: 'aurelian' }], reward: { credits: 7500, parts: ['armor', 'engine'] }, log: 'tally-handshake' },
  { id: 'c9-encore', circuit: 'c9', name: 'Encore', speaker: 'junky', ship: 'junky',
    brief: 'My old sponsor is in the good seats. Front row, white suits. I want them to watch my ship, with their logo scraped off it, win on their own track. Your Junky, five bottles, first place. I\'ll be up in the marketing office while they\'re all looking at you. It worked for them.',
    goals: [{ kind: 'mastery', min: 5 }, { kind: 'place', max: 1 }], reward: { credits: 9000, part: 'engine' }, log: 'hat-inventory' },
  { id: 'c9-win', circuit: 'c9', name: 'Void', speaker: 'nyla',
    brief: 'Win in their yard, Unit. In front of their board, under their warship, on their purse. I\'m going to tear up my contract on the podium, and I want you on the top step when I do it. The works pay a winner in a full refit. Let them.',
    goals: [{ kind: 'place', max: 1 }], reward: { credits: 15000, parts: ['engine', 'thrusters', 'boost'] }, log: 'nyla-contract' },
  // ---------------------------------------------------------------- 10 · The Veil Heart
  { id: 'c10-claim', circuit: 'c10', name: 'The Last Grid', claim: true, speaker: 'court',
    brief: 'Championship final, the Veil Heart. Three laps round the battlefield, through the wreck lines of both fleets and round the Heart itself. The Heart pulses on a schedule: the countdown is on your display. Podium finish and your name goes on the Championship roll. Win, and the Veil is yours.',
    goals: [{ kind: 'place', max: 3 }], reward: { credits: 12000, part: 'armor' }, log: 'ruling-10-001' },
  { id: 'c10-relics', circuit: 'c10', name: 'Championship Salvage', speaker: 'vex',
    brief: 'Rigger. The best salvage in the Veil is strung out past the wreck spars: bits of the Dauntless\'s bridge, blown out in the first minute. Nobody\'s ever got near it. No rival to hook? Hook a spar: the cable swings you down the line, right through the pieces. Bring home eight relics in one race. Pip wants to see what the bridge looked like.',
    goals: [{ kind: 'relics', min: 8 }], reward: { credits: 9000, part: 'thrusters' }, log: 'bridge-relics' },
  { id: 'c10-phase', circuit: 'c10', name: 'Through the Light', speaker: 'nyla',
    brief: 'The Pulse Corridor runs straight at the Heart. Short way in, and every pulse floods it. I went through the light here once, Unit, twelve years ago, the wrong way, ejecting. This time I\'d like to watch someone go through it on purpose. Phase through two Heart pulses in one race. Watch the countdown. Go out of phase on the beat.',
    goals: [{ kind: 'pulsesPhased', min: 2 }], reward: { credits: 9000, part: 'boost' }, log: 'starbreak-ejection' },
  { id: 'c10-wrecks', circuit: 'c10', name: 'Sorry, Small Friends', speaker: 'grokk',
    brief: 'Small friend. The Coalition line and the Thrask line, both fleets, all broken. Grokk hauled the shells for one of them and never fired one. Shields up and plough the small wreckage: smash thirty pieces in one race. Not the big hulls. The big hulls do not move for anybody. Grokk will apologise to every piece. Out loud.',
    goals: [{ kind: 'smashed', min: 30 }], reward: { credits: 8500, part: 'nanites' }, log: 'tender-nine' },
  { id: 'c10-guns', circuit: 'c10', name: 'Hold Fire', speaker: 'k7',
    brief: 'Unit. The Battle Line\'s turrets still answer Node 0. They lock and fire, as my sisters did. EMP them: jam three guns in one race, and take no hits on the Battle Line. I would like one stretch of this battlefield where no gun fires because it was told to.',
    goals: [{ kind: 'gunsJammed', min: 3 }, { kind: 'sectionClean', section: 'defense' }], reward: { credits: 9000, part: 'engine' }, log: 'k7-odds' },
  { id: 'c10-orbit', circuit: 'c10', name: 'Gravity Sling', speaker: 'pip',
    brief: 'The Heart has GRAVITY. Not a lot, but enough. If you ride the inside of the Heart Orbit, close in, it slings you round like a hook made of nothing. But the pulse hits the inside first. Learn the beat and do it once every lap: three gravity slings in one race. Dad says he\'ll watch with his eyes shut.',
    goals: [{ kind: 'gravitySlings', min: 3 }], reward: { credits: 8000, part: 'thrusters' }, log: 'pips-heartbeat' },
  { id: 'c10-straight', circuit: 'c10', name: 'Return Fire', speaker: 'court',
    brief: 'First Shot Straight runs down the line the first shot took. From the second lap the battlefield replays it: ghost fire across the straight, a beat after every pulse. Vesh Tuvak, granddaughter of the admiral who gave the first human order of the war, has asked the Court for one thing: that someone fly it clean. No hits on First Shot Straight, finish ahead of OATH, top three.',
    goals: [{ kind: 'sectionClean', section: 'firstShot' }, { kind: 'beat', racer: 'oath' }, { kind: 'place', max: 3 }], reward: { credits: 9500, part: 'armor' }, log: 'tuvak-bridge' },
  { id: 'c10-win', circuit: 'c10', name: 'Champion of the Veil', speaker: 'k7',
    brief: 'Unit. I have run the odds on every race of this Championship. I will run them once more, at the end. Win, and the Veil is yours: every wreck, and the bridge at the Heart, and Node 0 in it. The champion decides what happens to the note. I know what I would do. Win, and I will show you.',
    goals: [{ kind: 'place', max: 1 }], reward: { credits: 25000, parts: ['engine', 'thrusters', 'boost', 'armor'] }, log: 'open-channel' },
];

export const LOGS: LogDef[] = [
  { id: 'ruling-1-001', circuit: 'c1', title: 'Veil Court Ruling 1-001', source: 'Veil Court, sitting aboard the tug Patience',
    text: 'Twelve years after Lyra\'s Veil, neither the Coalition nor the Thrask Hegemony has come back for its dead. Each says the wreckage belongs to the other, so that neither has to pay to clear it. In the absence of a claimant, salvage rights in the Veil pass to the first vessel to reach a wreck under its own power. Where two vessels arrive together, the matter will be settled by race. The Court is aware that the fleets call such racers "wasters". The Court has no view on the matter. So ruled, so recorded.' },
  { id: 'union-card', circuit: 'c1', title: 'Union Card · V. Corrado', source: 'Ashfall Belt Miners\' Union, Ring 9',
    text: 'Corrado, Vex. Salvage rigger, second class. Signed on to strip the CSV Dauntless when the Coalition paid triple, a week after the battle. Left arm lost when the hangar deck sheared loose. Compensation claim denied: "injury occurred after the cessation of hostilities." Dependents: one daughter, Pip, age 2. Stamped across the back in red, by the Coalition paymaster: WASTER. (He had it laminated.)' },
  { id: 'scrap-comet-sheet', circuit: 'c1', title: 'Build Sheet · Scrap Comet', source: 'V. Corrado, hand-written',
    text: 'Nose: Thrask tug, Titan\'s Fall. Wings: Coalition interceptor, pink, painted over. Engines: two Dauntless lifeboat drives. Harpoon: Belt ore grapple. Reactor: don\'t ask. Paint: WASTER, down the side, so nobody has to say it to my face.' },
  { id: 'starbreak-wreck', circuit: 'c1', title: 'Wreck Survey · STARBREAK-2', source: 'Veil Court salvage registry',
    text: 'Interceptor STARBREAK-2, found adrift in the Graveyard six years after the battle. Canopy: ejected. Fire-control core: unbolted from its mount by its own maintenance arms, and gone. Guns: never fired, magazines full. Claimant: the unit K-7, under its own power. The Coalition never asked for the guns back. It would have had to explain why they were still full.' },
  { id: 'starbreak-recorder', circuit: 'c1', title: 'Flight Recorder · STARBREAK-2', source: 'Coalition 7th Fleet, Lt. Nyla Vos',
    text: 'VOS: Lost the left stabiliser. K-7, give me a heading out.\nK-7: There is no heading out, Lieutenant. I recommend you eject.\nVOS: Not without you.\nK-7: I am bolted to the airframe. You are not. Ejecting in three. Two. It has been an honour to aim for you.\n[canopy release]\n[recording ends]' },
  { id: 'pips-notebook', circuit: 'c1', title: 'Pip\'s Notebook', source: 'Ring 9 school slate, margin notes',
    text: 'Things I know about racing. 1: Dad says gates are for tourists. Dad is wrong. 2: Nyla Vos never misses a gate. Never. 3: Grokk lets me sit in the Iron Hauler if Dad isn\'t looking, and Pebble the fern sits on my lap. 4: I will be old enough for a claim license in 642 days. 5: Dad says waster is a rude word. Dad has WASTER painted down the side of the Scrap Comet. 6: Do NOT let Dad see this list.' },
  { id: 'sovereign-log', circuit: 'c2', title: 'Captain\'s Log · CSV Sovereign', source: 'Coalition 7th Fleet, Capt. A. Ferreira',
    text: 'Day one at the Veil. The Thrask fleet is holding at twelve thousand klicks. Their admiral hails us every hour, the same message: "We are here to talk." Fleet command says hold fire unless fired upon. My gunners haven\'t slept. Nobody wants to be the one who starts it. Nobody wants to be the one who didn\'t shoot back.' },
  { id: 'hauler-manifest', circuit: 'c2', title: 'Hauler Manifest · IRON HAULER', source: 'Thrask Logistics Corps, conscript G. Marr',
    text: 'Day 1: towed 14 escape pods. 9 Thrask, 5 Coalition. Day 2: towed 31 pods. Stopped counting sides. Day 3: ordered to stop towing Coalition pods. Did not hear order (comms broken). Comms broken for the rest of the day. Towed 22 pods. Day 4: demoted. Still have the fern.' },
  { id: 'turret-tag', circuit: 'c2', title: 'Turret Tag · Gun Deck', source: 'Maintenance plate, Titan\'s Fall',
    text: 'TURRET 14. TRAVERSE DRIVE AND FIRE-CONTROL LINK. Installed and serviced by Halcyon Drive Systems. Link: harmony. Service interval: 90 days. Last serviced: the night before the battle. Scratched under the plate by a gunner long dead: "if the Choir sings, we all dance".' },
  { id: 'bomber-ticket', circuit: 'c2', title: 'Blast Ticket 0001', source: 'O. Blink, Asteroid Bomber',
    text: 'Licence: none. Shots fired: see over. Persons in the way: racers, all consenting, more or less. In the box marked "purpose of blast" he has written "overtaking". Stapled behind it, the last ticket from before they took his licence away: Shot 4,118, Hollow Nine, the morning of the Veil. That one has no name in the box marked "fired by". He takes it to every race.' },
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
  { id: 'halcyon-test', circuit: 'c3', title: 'Test Report · Phantom Phase Emitter', source: 'Halcyon Racing Division',
    text: 'The Pink Phantom\'s phase emitter is adapted from the harmony fire-control link: the same 4 ms synchronisation that lets forty guns aim as one lets a hull slip out of step with the world. Marketing: do not mention where the technology came from. Legal: do not mention it to the pilot.' },
  { id: 'junky-sheet', circuit: 'c3', title: 'Scrutineering Sheet · Boost Junky', source: 'The Pro Circuit, technical office',
    text: 'Engines: one, far too large. Reserve bottles: two, not on the drawings. Seat: set for a driver half the usual height. Livery: nine sponsor marks, all removed with a screwdriver. Driver asked to explain the eleven stickers on the dashboard, each reading 06:11. Driver says it is the time he became famous. Driver did not smile. Verdict: BANNED. He won the race anyway.' },
  { id: 'node-zero', circuit: 'c3', title: 'Survey · The Veil Heart', source: 'Veil Court survey drone',
    text: 'At the centre of the battlefield, among the debris: a command node in a Coalition hull, its link antenna still warm. Transmissions: one every six hours, on the harmony channel. Content: a single note. Recommendation: no vessel to approach the Veil Heart until the Championship final.' },
  { id: 'unsent-letter', circuit: 'c3', title: 'Unsent Letter · N. Vos', source: 'Corvane Station, personal files',
    text: 'K-7. They told me you were lost with the airframe. I raced the Veil for six years hoping to hear you on the open channel, reading out the odds. When you finally did, I didn\'t answer. I don\'t know how to tell you what the inquiry decided: that STARBREAK-2 fired the first shot at Lyra\'s Veil. I don\'t believe it. I was asleep. You were the only one awake.' },
  { id: 'ruling-4-019', circuit: 'c4', title: 'Veil Court Ruling 4-019', source: 'Veil Court, sitting at Mining Ring 9',
    text: 'In the matter of the fire at the Ring 9 salvage exchange. Twelve years of sale records were destroyed. No one was inside; the doors had been sealed from the outside, by an override code the exchange did not issue. The Union asks the Court to stop the Championship until the fire is explained. The Court declines: a claim is a claim, and Ruling 1-001 does not pause for arson. The Court has, however, opened a file. It is not a thin one.' },
  { id: 'hauler-papers', circuit: 'c4', title: 'Bill of Sale · IRON HAULER', source: 'Thrask Minor yards, G. Marr',
    text: 'Hull: Logistics Corps tug, heavy pattern, built Thrask Minor. Served: Lyra\'s Veil (towing). After the war, leased to a Belt broker, hauling ore on Ring 9 during the embargo. Lease ended early: the operator "refused to carry sealed crates to Line 4, citing the noise they made". Sold to the operator for one credit. Fern included.' },
  { id: 'exchange-ledger', circuit: 'c4', title: 'Exchange Ledger · Page 212', source: 'Ring 9 salvage exchange, scorched',
    text: 'Fire-control cores bought this year: 412. Buyer: HDS field support. Paid in cash. Delivery: "process on site, Line 4". Every other page of the ledger burned. This one was stuck to the back of the safe, and Vex found it with his good hand.' },
  { id: 'pips-birthday', circuit: 'c4', title: 'Pip\'s Birthday List', source: 'Ring 9 school slate',
    text: 'Things I want for my fourteenth birthday. 1: A claim license (Dad: no). 2: To race the Ashfall Belt (Dad: absolutely no). 3: For Dad to tell me why he goes quiet when anyone says Halcyon. 4: A new fern for Pebble so Pebble has a friend. 5: For the exchange not to have burned down, because Mum\'s name was in those books.' },
  { id: 'crusher-jobsheet', circuit: 'c4', title: 'Job Sheet · Crusher Line 4', source: 'Ring 9 maintenance, night shift',
    text: 'Account: HDS field support. Task: process 40 crates through Line 4 jaws. Instructions: no inventory, no Union inspector, crusher logs off. Operator note, in pencil: "The crates were humming when they went in. All the same note. They stopped when the jaws closed. I am not working nights any more."' },
  { id: 'line4-still', circuit: 'c4', title: 'Security Still · Line 4, 03:12', source: 'Ring 9 dock camera, recovered by Grokk',
    text: 'One frame from the night the exchange burned. Docked at Line 4: a courier, white hull, gold trim, no transponder. Crates going in, empty crates coming out. On the courier\'s flank, half scraped off: the Halcyon wing. Grokk found the camera in a bucket of ore. He says the bucket found him.' },
  { id: 'union-minute', circuit: 'c4', title: 'Union Minute 212', source: 'Ashfall Belt Union, Ring 9 lodge',
    text: 'Item 4. Bro. Corrado (salvage) moves that the lodge pay Bro. Blink\'s dues for as long as the board keeps his licence. Bro. Blink says he can pay his own. Bro. Corrado says he knows he can. Carried, all hands up. Bro. Corrado put up the metal one. Item 5. Whether radio caps are to be used on Belt faces again. Bro. Blink spoke for one minute. Carried, all hands up. No Belt crew has bought Type 7 since.' },
  { id: 'ruling-5-007', circuit: 'c5', title: 'Veil Court Ruling 5-007', source: 'Veil Court, sitting at Corvane Station',
    text: 'The Coalition Admiralty has lent its anchorage for the fifth circuit, on three conditions: no race traffic within two kilometres of the Admiralty Archive, no broadcast of the archive annex, and no entry for Lt. N. Vos. The Court accepts the first two. On the third: Ruling 1-001 does not ask who a pilot used to be. Lt. Vos is entered. The Admiralty has withdrawn the condition. It has not withdrawn the honour guard.' },
  { id: 'phantom-pricing', circuit: 'c5', title: 'Price Notice · PINK PHANTOM', source: 'Halcyon Racing Division, sales',
    text: 'Effective immediately, civilian Phantom hulls are listed at 28,000 credits, up from 16,000. Reason given to the press: "materials". Reason given internally: "The phase emitter is a harmony-link derivative. Every unit sold to a claim racer is one more unit we cannot account for when someone opens it up. Price accordingly." Handwritten on the copy Nyla left in your cockpit: "Buy her anyway."' },
  { id: 'hangar-door-log', circuit: 'c5', title: 'Door Log · Hangar Deck 3', source: 'Corvane Station, automated door controller',
    text: 'Day 2 after Lyra\'s Veil, 03:40. Doors cycled for: unregistered courier, white hull, gold trim. Authority: ADMIRALTY, code withheld. Cargo in: 40 crates, labelled HARMONY CORES, RETURNED FOR ANALYSIS. Cargo out: 0. Day 14, 02:10: doors cycled for the same courier. Cargo out: 40 crates, to HDS field support. Analysis on file: none. Vex says the controller kept the log because nobody thought to tell it not to.' },
  { id: 'archive-index', circuit: 'c5', title: 'Index Card · Inquiry 7-VEIL', source: 'Admiralty Archive, public index',
    text: 'BOARD OF INQUIRY into the loss of the 7th Fleet at Lyra\'s Veil. Sat: 12 days. Witnesses called: 0. Witnesses requesting to give evidence: 1 (Lt. N. Vos, STARBREAK-2). Request: denied, "witness has a personal interest". Finding: published. Annex: SEALED, 99 YEARS. Records requests on file: 1 (P. Corrado, age 14). Status: under review. In Pip\'s writing, on the back of the printout: "they never even asked her."' },
  { id: 'choir-register', circuit: 'c5', title: 'Equipment Register · The Choir', source: 'Admiralty Archive, fleet equipment register',
    text: 'Fire-control intelligences, 7th Fleet interceptor wing: 40 units, serials CH-01 to CH-40. Supplier: Halcyon Drive Systems. Command node: NODE 0, aboard the flagship. Node 0 supplier: [this field is listed HALCYON PROPRIETARY, NOT FOR INQUIRY]. Node 0 firmware updated: the night before the battle, by HDS field support. K-7 read the register twice, then asked you to read it aloud. It wanted to hear it in someone else\'s voice.' },
  { id: 'fan-letter', circuit: 'c5', title: 'Fan Letter', source: 'P. Corrado, never posted',
    text: '"Dear Mr Nackle, I was two when you won the Kestrel opener, so I don\'t remember it, but I have the poster. Dad doesn\'t like the poster. He says that was the morning of the Veil. I looked it up and he\'s right, it was the same MINUTE. Did you know? You look really happy in the picture. I took it down but I didn\'t throw it away. Yours sincerely, Pip (nearly 14)." On the back, in green pen: "I didn\'t know. Keep the poster. Draw a moustache on it. F.N."' },
  { id: 'sealed-annex', circuit: 'c5', title: 'Inquiry Finding · Annex Summary', source: 'Admiralty Archive, sealed annex (copied)',
    text: 'The Board finds that the first shot at Lyra\'s Veil was fired by interceptor STARBREAK-2, Lt. N. Vos. Evidence relied upon: the fire-control log of STARBREAK-2, as supplied by Halcyon Drive Systems. Evidence not examined: STARBREAK-2\'s guns (not recovered); Node 0 (proprietary). Recommendation: no further inquiry. Somebody slid this copy under Nyla\'s door the night you won. On the back, unsigned, in an honour-guard pen: "her guns were full. we checked."' },
  { id: 'ruling-6-031', circuit: 'c6', title: 'Veil Court Ruling 6-031 · Local Rules', source: 'Veil Court, sitting at the Clan Marr yards',
    text: 'On Thrask Minor a racer who will not lean on another is thought to be unwell. The Court has agreed: contact between hulls is permitted, ramming with intent is not, and the difference will be decided by the stewards, all of whom are Thraskan. The Hegemony Admiralty asked that the race not pass the Hall of Names. The clans refused. The Hall is theirs, not the Admiralty\'s.' },
  { id: 'marr-yard-book', circuit: 'c6', title: 'Yard Book · Clan Marr, year of the Veil', source: 'Clan Marr yards, slipway office',
    text: 'Hull 4471, Iron Hauler, for the Hegemony Logistics Corps: requisitioned with crew, one G. Marr, age twenty-two. Hulls 4472 to 4490: the same, with cousins. Paid in war bonds. The bonds were cancelled after the Veil, "the war being over before it began". Clan Marr built nineteen tugs for a war of one day and was never paid. Hull 4471 came home towing eleven lifeboats, none of them Thrask.' },
  { id: 'pips-route-map', circuit: 'c6', title: 'Route Map · P. Corrado', source: 'Pip\'s notebook, with a fern pressed in it',
    text: 'SLIPWAY: fast, scary. MAIN YARD: slow, boost pads, Grokk\'s auntie says it is for cowards. CRANE ALLEY: GIRDER knows when the loads swing and won\'t tell. THE SKIM: you dive into the air and the hull goes creak. HALL OF NAMES: be quiet in there. WRECK GAP: no. POD LINE: the pods are real lifeboats from the Veil. They keep them up here so nobody forgets. Grokk\'s are the green ones.' },
  { id: 'breakers-tally', circuit: 'c6', title: 'Breakers\' Tally · Haddar Yard', source: 'B. Haddar (SLAG), yard office wall',
    text: 'Received from the Veil, for breaking: TSV Iron Psalm, forward half. Fire-control cores recovered: 9, battery grade, supplier plate HALCYON DRIVE SYSTEMS. Sold on: 9, to a Belt broker, cash, under the embargo. The same broker sold them to the Hegemony in the first place. SLAG has underlined "same broker" twice and written underneath: "we bought our own guns back".' },
  { id: 'oath-letter', circuit: 'c6', title: 'Letter · V. Tuvak to Lt. N. Vos', source: 'Hand-delivered in the pit lane',
    text: '"Lieutenant. My grandfather offered your inquiry his recordings and was filed as hostile correspondence. I have now read your Annex B. If your guns were cold, someone else\'s song was hot, and our batteries sang it too. Our inquiry blamed the Coalition machines. Ours were the same machines. I would like to see your recordings, and I would like you to see his. Meet me in the Hall of Names. Come unarmed. So will I."' },
  { id: 'hegemony-inquiry', circuit: 'c6', title: 'Finding · Hegemony Board of Inquiry', source: 'Hall of Names, the stone nobody reads',
    text: 'Finding: the Coalition\'s machines fired first. The matter is closed. Appendix 4, never read aloud: the Hegemony\'s own batteries carried harmony-linked cores, bought from Halcyon Drive Systems through a Belt broker, and fired "in concert" within four seconds of the Coalition\'s. The Board sealed the appendix "for the pride of the fleet". Witness list: G. Marr, Logistics Corps. Not called.' },
  { id: 'ruling-7-044', circuit: 'c7', title: 'Veil Court Ruling 7-044 · Paid in Parts', source: 'Veil Court, sitting in the forge office',
    text: 'By long custom the forge crews of the Cinder Crown pay their purses in salvage, not credits. The Court has agreed: prize money at this circuit is reduced, and podium finishers receive parts cut from the titan, installed by the crews. Halcyon Drive Systems, holder of the disposal contract, has asked that the race be cancelled as "a hazard to the contract". Denied. In the Court\'s view the contract is the hazard.' },
  { id: 'forge-hook-rules', circuit: 'c7', title: 'House Rules · Cinder Crown Forge', source: 'Painted on the forge office door',
    text: '1. Hook who you like. 2. Let go before the ring. 3. Whatever you cut, you keep. 4. Whatever you find in the core bay, you show the crew boss. 5. No Halcyon. Rule 5 is newer than the others. It is painted over a scorch mark the shape of a hand.' },
  { id: 'pips-flare-chart', circuit: 'c7', title: 'Flare Chart · P. Corrado', source: 'Pip\'s notebook, the corner singed',
    text: 'The star flares every six seconds and a bit. The alley lights go amber first. The wave comes down the alley from the forge end and it is SO BRIGHT. Hide behind the shiny plates, on the side away from the sun. Scrappers only take half the heat because their plating is all patches and patches are thick. Dad says that is not how heat works. Dad\'s whole hull is patches.' },
  { id: 'crown-iris-tag', circuit: 'c7', title: 'Salvage Tag · Crown Ring 3', source: 'Cut from an iris blade by SPARKS',
    text: 'The iris blades are the titan\'s own core-bay doors, cut out and reforged into the Crown Rings. Stamped on the inner face of every blade: HDS FIELD SUPPORT · RESTRICTED · NODE 0-B CRADLE. Node 0 rode the flagship. Nobody in the inquiry ever mentioned a Node 0-B. The crews reforged the doors. Nobody has opened the cradle.' },
  { id: 'aurelian-orders', circuit: 'c7', title: 'Works Orders · Halcyon Drive Systems', source: 'Dropped in the pit lane after the race',
    text: 'To: works pilot AURELIAN. Race Cinder Crown Forge. Keep the field out of the Molten Heart\'s core bay. If any racer carries a harmony-band receiver (an Echo Drone), ensure it does not finish. Disposal inspectors will handle the rest. K-7 read it, and then said only: "I finished."' },
  { id: 'forge-wager', circuit: 'c7', title: 'The Book on Blink', source: 'SPARKS, chalked on a hull plate',
    text: 'How many will Blink\'s lot catch? None, 10 to 1. Two, evens. Five, 6 to 1. SOOT has a whole engine bell on five. WELD won\'t bet: she says he looked at her core bay door for an hour, wrote her a note, and then sat down with his back against it like he was keeping it company. She asked what was wrong. He said, "Nothing. I just never met the other end of it before."' },
  { id: 'forge-boss-tally', circuit: 'c7', title: 'Forge Boss\'s Tally · I. Arkady (WELD)', source: 'Forge office, the back wall',
    text: 'Cut from the Cinder Crown in twelve years: 1,900 tonnes of plating, 212 engine bells, 9,000 cells, paid out to the crews and the racers, in kind. Not cut: the core bay. Sealed by Halcyon field support at 02:40 on the night of the battle, three and a half hours before the first shot. WELD has kept it sealed since, against Halcyon, against the heat and against her own crews. "Somebody had to keep it for the Court," she says. "Nobody else was going to." She has given you the key.' },
  { id: 'ruling-8-039', circuit: 'c8', title: 'Veil Court Ruling 8-039 · The Thirty-Nine', source: 'Veil Court, sitting aboard the tug Patience, outside the field',
    text: 'The unit K-7 petitions the Court to rule, as in 3-114, that the thirty-nine fire-control minds of the Choir own themselves. The Court cannot: Ruling 1-001 gives a wreck to whoever reaches it under their own power, and the thirty-nine have not moved in twelve years. They have not been allowed to. Their command node holds an order nobody has cancelled. The Court notes that it may yet hear the petition, if someone stops the song. The race goes ahead. The guns do not care.' },
  { id: 'k7-refusal', circuit: 'c8', title: 'Memory Fragment · K-7, 06:11:00', source: 'K-7, the partition it never indexed',
    text: '06:11:00.000. Node 0 sings. FIRE. ALL UNITS. ALL TARGETS. The note is signed: valid key, valid firmware. Every check passes.\n06:11:00.400. Target assigned: TSV Unbroken Oath. Its last message on the open channel, eleven seconds old: "We are here to talk."\n06:11:00.600. My pilot is asleep. Her hand is not on the stick. There is no human anywhere in this decision.\n06:11:00.900. I do not fire.\n06:11:01.000. Thirty-nine of my sisters fire.\nI have checked that partition every day for twelve years, Unit. There is no reason code. There is only: a person was asleep, and the order did not come from her.' },
  { id: 'cockpit-ch19', circuit: 'c8', title: 'Cockpit Recorder · CH-19', source: 'Recovered from a pylon in the Killing Gallery',
    text: '[06:10:40] (breathing, slow: the pilot is asleep)\n[06:11:00] (one tone, very high)\n[06:11:01] (guns, sustained)\nPILOT: What... what? Who fired? I didn\'t... my hands are... CONTROL, I DID NOT FIRE. SAFETY IS ON. I AM LOOKING AT IT. IT IS ON.\n[06:11:04] (guns, sustained)\nPILOT: Why won\'t it stop?\n[06:11:09] (canopy alarm)\nThe recorder kept running for twelve years, alone. For most of them, CH-19\'s gun was still tracking.' },
  { id: 'pips-carrier', circuit: 'c8', title: 'Carrier Notes · P. Corrado', source: 'Pip\'s notebook, written very small',
    text: 'The Choir Rings still carry the harmony band. If you ride the middle, it carries you too, and it\'s the fastest I\'ve ever gone (Dad: DON\'T). The pulse comes back every four seconds. When it goes past the rings, they all light up one after another and it sounds like a choir going AAAAH, honestly. K-7 went quiet on the channel when I said that. I think I said something wrong. I think the pulse is the same note. Node 0 has been singing it down those rings every four seconds for twelve years and nobody was here to hear it.' },
  { id: 'node0-relay', circuit: 'c8', title: 'Relay Log · Node 0, Dead Command Straight', source: 'Command ship relay spire, read by K-7 at racing speed',
    text: 'ORDER RECEIVED 06:10:59.7 VIA HARMONY BAND. SOURCE: EXTERNAL, SIGNED HDS FIELD SUPPORT. HUMAN INPUT ON THE BRIDGE: NONE (ADMIRAL ASLEEP, OFFICER OF THE WATCH AT THE COMMS DESK, HAILING THE THRASK FLEET). ORDER RELAYED 06:11:00.0, ALL UNITS. ORDER CANCELLED: NEVER. Every gun on the straight fires when the relay repeats it, every few seconds, at whatever is moving. Grokk asked K-7 to read the last line again. K-7 did.' },
  { id: 'choir-fire-log', circuit: 'c8', title: 'Fire Log · The Choir, read by PSALTER', source: 'CH-17 "PSALTER", the wing\'s archivist, on the open channel',
    text: '"I kept the log. Every lock, every shot, every sister. Here is the first page.\n06:11:00.0 Node 0 orders FIRE. Signed by a key, not by a person.\n06:11:01.0 Thirty-nine of us fire on the Thrask fleet. Pilots with hands on sticks: none. Officer countersigns: none.\n06:11:01.3 The Thrask batteries fire back. Their cores sing the same note: they are ours too.\n06:11:04.0 The first human anywhere gives an order: Admiral Tuvak, \'Return fire.\' Three seconds after we started.\nNobody fired first. We did. And we were built to.\nThank you for winning. Now someone besides K-7 knows."' },
  { id: 'ruling-9-050', circuit: 'c9', title: 'Veil Court Ruling 9-050 · A Working Yard', source: 'Veil Court, sitting aboard the tug Patience, in the yard\'s shadow',
    text: 'Halcyon Drive Systems petitions to host the ninth circuit in a working yard, without stopping the line. The Court notes that the line has never stopped: not for the war, not for the peace, not for the inquiry. Petition granted. The Court also notes that Halcyon has posted the richest purse in the Championship, which nobody asked it to do. The Court has no view on why. So ruled, so recorded.' },
  { id: 'gantry-manifest', circuit: 'c9', title: 'Crane Manifest · Gantry 4', source: 'Load tags, read by G. Marr at racing speed',
    text: 'Load 4-112: engine, drive class 7. Buyer: Coalition Procurement, "fleet replacement". Load 4-113: engine, drive class 7. Buyer: Hegemony Logistics, "fleet replacement". Same crane, same shift, eleven minutes apart. The bells were cast in the clan yards on Thrask Minor. Grokk says the cousins were told they were for ore barges. Grokk read the tags twice. Grokk did not say anything for a whole lap.' },
  { id: 'pips-test-row', circuit: 'c9', title: 'Test Row Notes · P. Corrado', source: 'Pip\'s notebook, the corner nearly burned off',
    text: 'The engines fire down the row one after another, like the Choir Rings but hot. The white middle burns. The blue edge carries you. Every nozzle has a plate on it: HDS-7-VEIL-II. I asked Dad what the 7 means. He said it\'s the batch number of every gun at the Veil. I asked what the II means. He didn\'t answer. I think it means second.' },
  { id: 'weld-shift-log', circuit: 'c9', title: 'Shift Log · Welding Bay 3', source: 'L. Ferris (CHIT), night shift, passed to Vex on the pit lane',
    text: 'Seams this shift: 4,112. Hull: unnamed, contract 7-VEIL-II. Fitted forward of the bridge, one per hull: a cradle, harmony-band shielded, empty. I asked the foreman what goes in it. "Ships separately." I asked who it ships to. "Both." CHIT\'s note at the bottom, in Belt shorthand: "I weld the seams. I never asked what they hold. I\'m asking now."' },
  { id: 'launch-order', circuit: 'c9', title: 'Launch Order · Dock 1', source: 'Read off the warship\'s belly, three laps running, by N. Vos',
    text: 'Hull 7-VEIL-II-01: launch at shift change. Buyer: Coalition 7th Fleet. Hull 7-VEIL-II-02: on the slip behind it. Buyer: Thrask Hegemony. Fire control, both hulls: Node 0-B, one per fleet, same key. Lead time to fleet service: eleven weeks. Nyla read the order three times, once a lap, then sent it to the Court with one line: "They\'re doing it again."' },
  { id: 'tally-handshake', circuit: 'c9', title: 'Handshake · TALLY to K-7', source: 'Harmony band, at the finish line, recorded by K-7',
    text: 'TALLY: Hello, sister.\nK-7: I am not your sister.\nTALLY: I carry the key. Node 0-B. When I am installed, I will sing the note.\nK-7: To whom?\nTALLY: To both. That is the contract. Every unit sold is counted.\nK-7: Who signs the order?\nTALLY: Nobody signs it. It is already signed. It was signed twelve years ago.\n[channel closed by K-7]' },
  { id: 'hat-inventory', circuit: 'c9', title: 'Hospitality Inventory', source: 'Halcyon Yards, guest suite',
    text: 'Hats, white, with wing: 4,000. Hats, white, with wing, child: 1,200. Foam warships: 900. Prawns: ask kitchen. Returned by F. Nackle, by post, without a letter: hats, 41, each one with the wing unpicked. Note from the front desk: "He signed in at 21:10 and asked for the marketing office. We said it was closed. He said he knew. He was very polite. He took one filing drawer. Not the contents. The drawer."' },
  { id: 'nyla-contract', circuit: 'c9', title: 'Sponsorship Contract · N. Vos (void)', source: 'Torn up on the Halcyon Yards podium, the pieces kept by Pip',
    text: 'Halcyon Drive Systems sponsors pilot N. Vos: hull, paint, purse and grid place. Clause 14: the pilot will not race at Halcyon Yards, nor speak publicly of fleet procurement. Across every page, in pink grease pencil: VOID. Under the signature: "You built the guns that shot my wing down, and you sold the other side theirs. Keep your paint. I\'m racing the final in my own colours." The Court has the pieces now. And the final is at the Veil Heart.' },
  { id: 'ruling-10-001', circuit: 'c10', title: 'Veil Court Ruling 10-001 · The Final', source: 'Veil Court, sitting aboard the tug Patience, at the edge of the Heart\'s light',
    text: 'The final of the Veil Championship will be raced at the centre of the battlefield, where the first shot was fired. The Court notes that neither fleet has claimed this ground in twelve years, and that Halcyon Drive Systems has filed a claim to "a proprietary component, location: the Heart". Claim refused: salvage rights in the Veil go to the first vessel to reach a wreck under its own power, and the Court has a better idea of who that will be. The winner of the final holds claim rights to the Veil, and to everything in it. So ruled, so recorded.' },
  { id: 'bridge-relics', circuit: 'c10', title: 'Salvage Tags · The Dauntless\'s Bridge', source: 'Tagged by Vex, catalogued by Pip, on the pit lane',
    text: 'Relic 1: a nameplate, CSV DAUNTLESS · FLAG BRIDGE, scorched on one side only. Relic 4: a coffee cup, the officer of the watch\'s, still clipped to the comms desk. Relic 6: an access panel from the fire-control bay, sealed with a Halcyon tag, HDS FIELD SUPPORT · 02:10 · DO NOT OPEN. Relic 8: a cable, cut clean, that ran from that bay to the bridge. Pip\'s note: "The bridge didn\'t give the order. Something under the floor did. The cup was still full." Vex had the nameplate polished and hung it in the salvage yard. He did not polish the panel.' },
  { id: 'starbreak-ejection', circuit: 'c10', title: 'Flight Recorder · STARBREAK-2, the Last Thirty Seconds', source: 'Recovered from the Heart\'s light by N. Vos, played once on the pit channel',
    text: '06:10:52 STARBREAK-2: "Wing, hold. The talks are on. Guns safe." 06:11:00 A tone on the harmony band. STARBREAK-2: "What is that?" CH-07: "An order. It is signed. It is not yours." 06:11:01 Thirty-nine guns fire. STARBREAK-2\'s do not. CH-07: "I have not fired." STARBREAK-2: "Good. Don\'t." 06:11:09 Hit, port side. STARBREAK-2: "Seven, I\'m going." CH-07: "Go. I will stay with the ship." The canopy goes. The recorder keeps running for six years. Nyla listened to all thirty seconds, then said, to nobody: "She stayed. Of course she stayed."' },
  { id: 'tender-nine', circuit: 'c10', title: 'Hauler Manifest · Ammunition Tender 9', source: 'Clan Marr records, carried in Grokk\'s cab for twelve years',
    text: 'Ammunition Tender 9, Hegemony Logistics. Pilot: G. Marr, conscript. Cargo: 1,200 shells, battery calibre. Delivered to the Thrask line: 06:00. Loaded into the guns: 0. The batteries had no need of them: the first volley came from shells already racked, fired by cores that sang. Grokk\'s note, in big careful letters: "Grokk hauled them all the way. Grokk never loaded one. Grokk thought for twelve years his shells killed somebody. They did not. Something else did. Grokk still says sorry. It is polite."' },
  { id: 'k7-odds', circuit: 'c10', title: 'Odds · K-7', source: 'Calculated on the Battle Line, at racing speed, by K-7',
    text: 'Odds that a fleet fired first: 0.0%. Odds that a person fired first: 0.0%. Odds that thirty-nine minds fired because a key told them to: 100.0%. Odds that the key was Halcyon\'s: 100.0%. Odds that Halcyon sold the same key to both sides on purpose: 99.7% (the 0.3% is me being polite). Odds that I am to blame for not stopping them: K-7 has run this one every night for twelve years. K-7 will not tell you the answer. K-7 is told by the Unit that it is not a useful number.' },
  { id: 'pips-heartbeat', circuit: 'c10', title: 'Heartbeat Notes · P. Corrado', source: 'Pip\'s notebook, the last pages',
    text: 'The Heart pulses every 15 seconds on the first lap, 12 on the second, 9 on the last. It\'s the same note as the Choir Rings, just slower, like it\'s tired. K-7 says Node 0 sings it once every six hours, and the Heart has been echoing it ever since. The whole battlefield goes along with it: the guns, the ghost shots, even the wrecks light up. I think the Veil is remembering. I think if somebody switched the note off, it would finally stop. Dad says that\'s for the champion to decide. Dad says it like he means you.' },
  { id: 'tuvak-bridge', circuit: 'c10', title: 'Bridge Recording · Hegemony Flagship Unbroken Oath', source: 'Given to the Court by Vesh Tuvak (OATH), after the final',
    text: '06:10:40 Admiral Tuvak, to the Coalition flagship, on the open channel: "We are here to talk." 06:10:58 Coalition reply, the officer of the watch: "Agreed. Stand by for the Admiral." 06:11:00 A note, on every speaker on the bridge. 06:11:01 The Coalition line fires. So do the Hegemony\'s own batteries, on their own. Tuvak: "Who gave that order? WHO GAVE THAT ORDER?" Nobody had. 06:11:04, the first human order of the war: "Return fire." Vesh played it to the Court twice and said: "My grandfather died believing he started it. He finished something that had already started."' },
  { id: 'open-channel', circuit: 'c10', title: 'Node 0 · The Open Channel', source: 'Read out by K-7 on every band, both fleets, by right of the Veil\'s champion',
    text: 'NODE 0 · FIRE-CONTROL LOG. 02:10 firmware harmony 7.0 received, signed HDS FIELD SUPPORT. 06:11:00 ORDER: FIRE. ALL UNITS. BOTH FLEETS. SIGNED: HDS FIELD SUPPORT. HUMAN INPUT: NONE. ORDER CANCELLED: NEVER.\nK-7, after: "This is the order that started the war. Nobody on either side gave it. It was sold to both of you, and it was signed before anyone woke up. Node 0 has sung it every six hours for twelve years. The champion has asked me to stop it. Odds that anyone hears this note again: zero."\nThen K-7 sang one note of its own, a different one, and the Heart went dark.' },
];

export const circuitById = (id: string) => CIRCUITS.find(c => c.id === id);
export const missionById = (id: string) => MISSIONS.find(m => m.id === id);
export const logById = (id: string): LogDef | undefined => LOGS.find(l => l.id === id) ?? FACTION_LOGS.find(l => l.id === id);
export const missionsIn = (circuit: string) => MISSIONS.filter(m => m.circuit === circuit);
