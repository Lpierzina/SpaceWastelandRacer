import { RACERS, type RacerDef, type ShipKind, type Stats } from './racers';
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

type RivalSpec = Pick<RacerDef, 'id' | 'name' | 'nick' | 'role' | 'color' | 'quote' | 'aiSkill' | 'aiAggro'> &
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
  rival('drone', {
    id: 'nine', name: 'Unit Nine', nick: 'NINE', role: 'Choir mind, port battery core', color: '#e6f5ff', faction: 'choir',
    shipName: 'Delta Nine', tune: { speed: 1, handling: -1 }, aiSkill: 0.82, aiAggro: 0.55,
    quote: 'The song has many voices. I am the ninth. I am still counting.',
    bio: 'A fire-control core from the Dauntless\'s port guns, rebuilt into a delta hull by K-7.',
  }),
  rival('drone', {
    id: 'twelve', name: 'Sister Twelve', nick: 'TWELVE', role: 'Choir mind, last of a battery', color: '#ff9ef0', faction: 'choir',
    shipName: 'Twelfth Voice', tune: { boost: 1, armor: -1 }, aiSkill: 0.8, aiAggro: 0.7,
    quote: 'Twelve guns. One of them is me. The others did not wake up.',
    bio: 'Woke in a gun battery off the Unbroken Oath. Races for salvage rights to that battery.',
  }),
];

/** every pilot who can be on a grid: the four legends, then the rivals */
export const ALL_RACERS: RacerDef[] = [...RACERS, ...RIVALS];
export const anyRacer = (id: string): RacerDef | undefined => ALL_RACERS.find(r => r.id === id);
export const rivalById = (id: string): RivalDef | undefined => RIVALS.find(r => r.id === id);
