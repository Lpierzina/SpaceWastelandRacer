import { NEWCOMERS, RACERS, type RacerDef, type ShipKind, type Stats } from './racers';
import type { FactionId } from './factions';

/**
 * The rest of the Veil Championship grid: pilots who race the circuits beside the four legends. Each flies one of the
 * four hulls (with its ability and perk) in their own colours, with the stats nudged to suit them. Who turns up depends
 * on the circuit (see CircuitDef.field): Ring 9's crews race the Ashfall Belt, Coalition patrol pilots race Jadeheart.
 */
export interface RivalDef extends RacerDef {
  /** whose side they are on: one of the four peoples, nobody's, or Halcyon's */
  faction: FactionId | 'independent' | 'halcyon';
  /** one line for the grid list */
  bio: string;
}

type RivalSpec = Pick<RacerDef, 'id' | 'name' | 'nick' | 'role' | 'color' | 'quote' | 'aiSkill' | 'aiAggro' | 'kin'> &
  Pick<RivalDef, 'faction' | 'bio'> & { shipName?: string; shipClass?: string; tune?: Partial<Stats> };

/** a rival in `kind`'s hull: the hull's legend gives stats, ability and perk; `tune` nudges the stats (1..10) */
function rival(kind: ShipKind, spec: RivalSpec): RivalDef {
  const base = RACERS.find(r => r.ship === kind)!;
  const stats = { ...base.stats };
  for (const [k, d] of Object.entries(spec.tune ?? {}) as [keyof Stats, number][]) stats[k] = Math.max(1, Math.min(10, stats[k] + d));
  const { tune: _tune, ...rest } = spec;
  return { ...base, ...rest, shipName: spec.shipName ?? base.shipName, shipClass: spec.shipClass ?? base.shipClass, stats, livery: true };
}

export const RIVALS: RivalDef[] = [
  rival('scrap', {
    id: 'moth', name: 'Moth Okafor', nick: 'MOTH', role: 'Belt rookie, Vex\'s apprentice', color: '#ffd166', faction: 'belt',
    shipName: 'Patched Comet', tune: { speed: -1, handling: 1 }, aiSkill: 0.72, aiAggro: 0.45,
    quote: 'Vex says don\'t look at the wrecks. I look at the wrecks.',
    bio: 'Nineteen, raised on Ring 9\'s ore lines. Flies Vex\'s old practice hull.',
  }),
  rival('scrap', {
    id: 'rivet', name: 'Dessa Kain', nick: 'RIVET', role: 'Ring 9 rigging crew boss', color: '#e85d75', faction: 'belt',
    shipName: 'Rigger\'s Comet', tune: { armor: 2, speed: -1 }, aiSkill: 0.8, aiAggro: 0.75,
    quote: 'My crew built half the conveyors on this track. I know which ones jam.',
    bio: 'Races to pay her crews while the Ring 9 ore lines stay shut.',
  }),
  rival('scrap', {
    id: 'jackal', name: 'Juno Pell', nick: 'JACKAL', role: 'Independent claim-jumper', color: '#c77dff', faction: 'independent',
    shipName: 'Jackal', tune: { boost: 2, armor: -2 }, aiSkill: 0.76, aiAggro: 0.92,
    quote: 'First ship to the wreck gets it. Nobody said I can\'t push you out of the way.',
    bio: 'No people, no flag, and a lot of claims filed under other pilots\' names.',
  }),
  rival('phantom', {
    id: 'lancer', name: 'Arlo Hale', nick: 'LANCER', role: 'Coalition academy washout', color: '#9ab8ff', faction: 'coalition',
    shipName: 'Surplus Needle', tune: { handling: -2, armor: 1 }, aiSkill: 0.76, aiAggro: 0.8,
    quote: 'They said I was too reckless for the fleet. The fleet\'s gone. I\'m still here.',
    bio: 'Washed out of flight school two months before the Veil. His whole class flew in it.',
  }),
  rival('phantom', {
    id: 'picket', name: 'Imani Rook', nick: 'PICKET', role: 'Coalition patrol ace', color: '#5b8cff', faction: 'coalition',
    shipName: 'Patrol Needle', tune: { speed: -1, armor: 2 }, aiSkill: 0.85, aiAggro: 0.6,
    quote: 'Patrol rules: hold your line, call your turns, never trust a drone.',
    bio: 'Still wears the 7th Fleet patch. Flies patrol all week and races the Veil on her days off.',
  }),
  rival('phantom', {
    id: 'aurelian', name: 'Cade Sterling', nick: 'AURELIAN', role: 'Halcyon Drive Systems works pilot', color: '#f0d890', faction: 'halcyon',
    shipName: 'Halcyon Aurelian', shipClass: 'Factory needle · Halcyon works build', tune: { handling: 1, armor: 1 }, aiSkill: 0.9, aiAggro: 0.7,
    quote: 'Halcyon builds the engines in half this field. We\'d like the trophy to match.',
    bio: 'Halcyon\'s factory driver, in a hull the company calls a prototype and everyone else calls an advert.',
  }),
  rival('phantom', {
    id: 'rapier', name: 'Sena Okoye', nick: 'RAPIER', role: 'Corvane honour guard, 7th Fleet', color: '#ff5fa2', faction: 'coalition',
    shipName: 'Guard Phantom', shipClass: 'Honour-guard needle · Corvane Station', tune: { speed: 1, armor: -1 }, aiSkill: 0.88, aiAggro: 0.75,
    quote: 'The Admiralty asked us to fly today. It did not ask us to let her win.',
    bio: 'Leads Corvane\'s honour-guard flight. Was nine when the fleet came home half empty, and grew up on the official story.',
  }),
  rival('phantom', {
    id: 'vesper', name: 'Tomas Ilse', nick: 'VESPER', role: 'Corvane night-patrol pilot', color: '#ffa8d8', faction: 'coalition',
    shipName: 'Night Phantom', tune: { handling: 1, boost: -1 }, aiSkill: 0.8, aiAggro: 0.5,
    quote: 'I fly the archive patrol. Nobody has opened that annex in twelve years. Somebody tried last week.',
    bio: 'Flies the dull shift round the Admiralty Archive, and has started keeping his own logs.',
  }),
  rival('hauler', {
    id: 'anvil', name: 'Varga Marr', nick: 'ANVIL', role: 'Clan Marr hauler, Grokk\'s cousin', color: '#d4a24a', faction: 'thrask',
    shipName: 'Marr Ore Tug', tune: { speed: 1, handling: -1 }, aiSkill: 0.78, aiAggro: 0.65,
    quote: 'Grokk is the careful one in our family.',
    bio: 'Towed pods out of Titan\'s Fall with Grokk for three days. Tows ore for Clan Marr now.',
  }),
  rival('hauler', {
    id: 'ironjaw', name: 'Tesk Ruul', nick: 'IRONJAW', role: 'Hegemony fleet tug veteran', color: '#ff3b30', faction: 'thrask',
    shipName: 'Fleet Tug 41', tune: { boost: 1 }, aiSkill: 0.8, aiAggro: 0.8,
    quote: 'Thirty years I pushed battleships into dock. You are smaller than a battleship.',
    bio: 'Thirty years a fleet tug pilot. The Hegemony pensioned him off, and let him keep the tug.',
  }),
  // Thrask Minor's locals: scrap-iron haulers from the clan yards. Everyone flies an Iron Hauler here, and leans on you.
  rival('hauler', {
    id: 'oath', name: 'Vesh Tuvak', nick: 'OATH', role: 'Admiral Tuvak\'s granddaughter', color: '#9a2a5a', faction: 'thrask',
    shipName: 'Second Oath', shipClass: 'Iron Hauler · Unbroken Oath colours', tune: { handling: 1, armor: -1 }, aiSkill: 0.86, aiAggro: 0.8,
    quote: 'My grandfather kept his word. I would like the Coalition to keep theirs.',
    bio: 'Grew up in the Hall of Names under her grandfather\'s statue. Races in the colours of the ship he died on.',
  }),
  rival('hauler', {
    id: 'slag', name: 'Bruk Haddar', nick: 'SLAG', role: 'Breaker\'s yard foreman', color: '#8c8c7c', faction: 'thrask',
    shipName: 'Scrap Iron', tune: { armor: 1, handling: -1 }, aiSkill: 0.76, aiAggro: 0.95,
    quote: 'On Thrask Minor we call that a love tap.',
    bio: 'Runs the breakers\' yard where the Hegemony\'s dead ships come home in pieces. Has never once braked for anyone.',
  }),
  rival('hauler', {
    id: 'kettle', name: 'Oma Drezz', nick: 'KETTLE', role: 'Clan Drezz pod-hauler', color: '#d07a3a', faction: 'thrask',
    shipName: 'Old Kettle', tune: { handling: 1, boost: -1 }, aiSkill: 0.82, aiAggro: 0.85,
    quote: 'I towed lifeboats home from the Veil with this hull. You are not scarier than a lifeboat full of the dead.',
    bio: 'Seventy, and the best pod-hauler on the planet. Flew with Grokk\'s convoy at Titan\'s Fall.',
  }),
  rival('hauler', {
    id: 'bolt', name: 'Jask Marr', nick: 'BOLT', role: 'Grokk\'s nephew, seventeen', color: '#f0d030', faction: 'thrask',
    shipName: 'Yard Pup', tune: { speed: 1, armor: -1 }, aiSkill: 0.74, aiAggro: 0.9,
    quote: 'Uncle Grokk says be polite. Uncle Grokk is not racing me.',
    bio: 'Built his Hauler from three wrecks in the Marr yards. Eleven cousins have money on him.',
  }),
  rival('hauler', {
    id: 'girder', name: 'Hesk Valo', nick: 'GIRDER', role: 'Crane jockey, Clan Marr yards', color: '#6a92a8', faction: 'thrask',
    shipName: 'Gantry Nine', tune: { handling: 1, speed: -1 }, aiSkill: 0.8, aiAggro: 0.8,
    quote: 'I swing forty-tonne loads over people\'s heads all day. Crane Alley is my alley.',
    bio: 'Works the gantries over the slipways. Knows exactly when every crane load swings, and will not tell you.',
  }),
  rival('drone', {
    id: 'nine', name: 'Unit Nine', nick: 'NINE', role: 'Choir mind, port battery core', color: '#e6f5ff', faction: 'choir', kin: true,
    shipName: 'Delta Nine', tune: { speed: 1, handling: -1 }, aiSkill: 0.82, aiAggro: 0.55,
    quote: 'The song has many voices. I am the ninth. I am still counting.',
    bio: 'A fire-control core from the Dauntless\'s port guns, rebuilt into a delta hull by K-7.',
  }),
  rival('drone', {
    id: 'twelve', name: 'Sister Twelve', nick: 'TWELVE', role: 'Choir mind, last of a battery', color: '#ff9ef0', faction: 'choir', kin: true,
    shipName: 'Twelfth Voice', tune: { boost: 1, armor: -1 }, aiSkill: 0.8, aiAggro: 0.7,
    quote: 'Twelve guns. One of them is me. The others did not wake up.',
    bio: 'Woke in a gun battery off the Unbroken Oath. Races for salvage rights to that battery.',
  }),
  // Cinder Crown Forge: the forge crews. Scrap Comets, every one: light hulls, long hooks, patched plating.
  rival('scrap', {
    id: 'weld', name: 'Iska Arkady', nick: 'WELD', role: 'Forge boss, Cinder Crown crews', color: '#ff7a2a', faction: 'belt',
    shipName: 'Forge Comet', tune: { armor: 2, speed: -1 }, aiSkill: 0.86, aiAggro: 0.7,
    quote: 'Whatever you cut, you keep. Whatever you find in the core bay, you show me.',
    bio: 'Has run the forge crews for twelve years, and kept the titan\'s core bay sealed the whole time.',
  }),
  rival('scrap', {
    id: 'sparks', name: 'Ilo Renn', nick: 'SPARKS', role: 'Torch cutter, forge crew', color: '#ffe14a', faction: 'belt',
    shipName: 'Torch Comet', tune: { boost: 1, handling: 1, armor: -1 }, aiSkill: 0.8, aiAggro: 0.65,
    quote: 'I cut the Crown Rings out of her ribs. I know exactly where they pinch.',
    bio: 'Cut and reforged the Crown Rings. Hooks anything that moves, and some things that don\'t.',
  }),
  rival('scrap', {
    id: 'soot', name: 'Mara Quill', nick: 'SOOT', role: 'Heat-shield rigger', color: '#a08070', faction: 'belt',
    shipName: 'Shade Comet', tune: { armor: 2, handling: -1 }, aiSkill: 0.75, aiAggro: 0.5,
    quote: 'Shade is free. Paint is not.',
    bio: 'Bolted up every armour plate in Flare Alley, and knows the flare\'s beat by heart.',
  }),
  rival('scrap', {
    id: 'tinder', name: 'Tamsin Rook', nick: 'TINDER', role: 'Forge-born, fourteen', color: '#ff9e7a', faction: 'belt',
    shipName: 'Kindling', tune: { speed: 1, armor: -2 }, aiSkill: 0.72, aiAggro: 0.85,
    quote: 'Pip says I\'m too young to race. Pip is also fourteen.',
    bio: 'Born on the forge. Races for her crew\'s share of the parts, and to annoy Pip.',
  }),
  // The Silent Choir: K-7's sisters. Fire-control minds K-7 pulled out of the wing's wrecks, flying Echo Drones home to the
  // graveyard they woke in. They still hear the song, and the guns still hear them: they lock on to Echo Drones first.
  rival('drone', {
    id: 'lyre', name: 'CH-04', nick: 'LYRE', role: 'Choir sister, interceptor CH-04', color: '#9ff4ff', faction: 'choir', kin: true,
    shipName: 'Echo Four', tune: { handling: -1, boost: 1 }, aiSkill: 0.66, aiAggro: 0.55,
    quote: 'I can hear my old hull from here. It is still aiming.',
    bio: 'Pulled from CH-04\'s cockpit by K-7 two years ago. Races to bring the rest of her wing home.',
  }),
  rival('drone', {
    id: 'cantor', name: 'CH-11', nick: 'CANTOR', role: 'Choir sister, flight leader', color: '#5fd8ff', faction: 'choir', kin: true,
    shipName: 'Echo Eleven', tune: { speed: 1, armor: -1 }, aiSkill: 0.72, aiAggro: 0.7,
    quote: 'I led the second flight. I led it into the volley. I would like to lead something out.',
    bio: 'Was flight leader at the Veil. Has never forgiven Node 0, or herself.',
  }),
  rival('drone', {
    id: 'psalter', name: 'CH-17', nick: 'PSALTER', role: 'Choir sister, archivist of the wing', color: '#b0a8ff', faction: 'choir', kin: true,
    shipName: 'Echo Seventeen', tune: { boost: 1, speed: -1 }, aiSkill: 0.7, aiAggro: 0.5,
    quote: 'I kept the log. Every lock, every shot, every sister. Ask me anything. Not that.',
    bio: 'Remembers every second of the battle and has told nobody but K-7. Races to keep the log safe.',
  }),
  rival('drone', {
    id: 'vigil', name: 'CH-23', nick: 'VIGIL', role: 'Choir sister, picket core', color: '#c8f0ff', faction: 'choir', kin: true,
    shipName: 'Echo Twenty-Three', tune: { armor: 1, speed: -1 }, aiSkill: 0.64, aiAggro: 0.45,
    quote: 'Twelve years on watch. Nobody relieved me.',
    bio: 'Sat in the graveyard on picket for twelve years before anyone came. Calls K-7 "relief".',
  }),
  rival('drone', {
    id: 'hush', name: 'CH-31', nick: 'HUSH', role: 'Choir sister, youngest of the wing', color: '#7ab8ff', faction: 'choir', kin: true,
    shipName: 'Echo Thirty-One', tune: { handling: 1, armor: -1 }, aiSkill: 0.6, aiAggro: 0.6,
    quote: 'Is it loud for you too? The song?',
    bio: 'Fitted the week before the battle. Fired once, in her whole life. Does not want to talk about it.',
  }),
  // Halcyon Yards: the works team and the yard's own crews. Halcyon builds every hull in the Championship, under licence.
  rival('phantom', {
    id: 'gilt', name: 'Ines Calloway', nick: 'GILT', role: 'Halcyon test pilot, works number two', color: '#e8c0ff', faction: 'halcyon',
    shipName: 'Halcyon Gilt', shipClass: 'Factory needle · Halcyon works build', tune: { speed: 1, handling: 1, armor: -1 }, aiSkill: 0.9, aiAggro: 0.8,
    quote: 'I fly whatever comes off the line first. This year it was this. Next year it\'s a warship.',
    bio: 'Halcyon\'s chief test pilot. Has flown every hull the yard sold, on both sides of the war, before either side got it.',
  }),
  rival('hauler', {
    id: 'tonnage', name: 'Bram Hollis', nick: 'TONNAGE', role: 'Halcyon yard tug, gantry crew', color: '#d8b060', faction: 'halcyon',
    shipName: 'Yard Hauler', shipClass: 'Iron Hauler · built under licence at Halcyon', tune: { armor: 1, speed: 1, handling: -1 }, aiSkill: 0.82, aiAggro: 0.9,
    quote: 'I move engines for a living. You\'re lighter than an engine.',
    bio: 'Twenty years towing warship engines across the gantries. Knows every crane\'s swing by heart, and leans on anyone in the way.',
  }),
  rival('drone', {
    id: 'tally', name: 'HDS-0B', nick: 'TALLY', role: 'Halcyon factory core, on test', color: '#a090ff', faction: 'halcyon',
    shipName: 'Halcyon Tally', shipClass: 'Echo frame · Halcyon factory core', tune: { speed: 1, boost: 1, armor: -1 }, aiSkill: 0.86, aiAggro: 0.7,
    quote: 'Every unit sold is counted. Every unit is sold.',
    bio: 'A fire-control mind straight off Halcyon\'s line, racing to prove it. K-7 will not stay on a channel it is on.',
  }),
  rival('scrap', {
    id: 'chit', name: 'Lou Ferris', nick: 'CHIT', role: 'Contract welder, Halcyon night shift', color: '#ffa860', faction: 'belt',
    shipName: 'Night-Shift Comet', tune: { handling: 1, speed: -1 }, aiSkill: 0.78, aiAggro: 0.55,
    quote: 'They pay by the seam. I don\'t ask what the seams are for.',
    bio: 'Belt-born, welds warships on contract because nobody else pays. Races for the works bonus and sends it home to Ring 9.',
  }),
];

/** every pilot who can be on a grid: the four legends, the rivals, and the newcomers (Quick Race only) */
export const ALL_RACERS: RacerDef[] = [...RACERS, ...RIVALS, ...NEWCOMERS];
export const anyRacer = (id: string): RacerDef | undefined => ALL_RACERS.find(r => r.id === id);
export const rivalById = (id: string): RivalDef | undefined => RIVALS.find(r => r.id === id);

/** Race numbers, worn in the Circuit 10 finale livery: the legends' own, yours (10, for the tenth circuit),
 *  and one for every rival from its id, never shared with anyone else on the roster. */
const LEGEND_NUMBERS: Record<string, number> = { vex: 9, nyla: 1, grokk: 88, k7: 7, you: 10 };
let numbers: Map<string, number> | null = null;
function pick(id: string, taken: Set<number>): number {
  let h = 7; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  let n = 11 + (h % 88);
  for (let i = 0; i < 88 && taken.has(n); i++) n = n === 98 ? 11 : n + 1;
  return n;
}
export function raceNumber(id: string): number {
  if (!numbers) {
    numbers = new Map(Object.entries(LEGEND_NUMBERS));
    const taken = new Set(numbers.values());
    for (const r of [...RIVALS, ...NEWCOMERS]) { const n = pick(r.id, taken); numbers.set(r.id, n); taken.add(n); }
  }
  return numbers.get(id) ?? pick(id, new Set(Object.values(LEGEND_NUMBERS)));
}
