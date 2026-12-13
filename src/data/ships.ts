import { RACERS, type RacerDef, type ShipKind } from './racers';
import type { FactionId } from './factions';

/**
 * Ships in the campaign. Everyone starts in a Scrapper (the Scrap Comet hull Vex made famous). Every other ship is
 * unlocked by passing its trial (a mission flown in a loaner that asks you to master the ship's ability), then bought
 * in the Hangar. A ship's stats and ability are its legend's: the Iron Hauler flies like Grokk's, with Ram Charge.
 * Each ship suits a track: there its ability charges twice per lap (see TrackDef.affinity).
 */
export interface ShipDef {
  kind: ShipKind;
  /** the racer who made it famous (stats, ability, art) */
  owner: string;
  faction: FactionId;
  /** campaign price once its trial is passed (0: you start with it) */
  price: number;
  /** mission id of its trial */
  trial: string;
  /** where it shines (circuits not built yet name it in words) */
  suitedNote: string;
}

export const SHIPS: ShipDef[] = [
  { kind: 'scrap', owner: 'vex', faction: 'belt', price: 0, trial: 'c1-hook',
    suitedNote: 'Ashfall Belt (circuit 4): nose-to-tail ore tunnels, always someone to hook.' },
  { kind: 'hauler', owner: 'grokk', faction: 'thrask', price: 6000, trial: 'c2-tow',
    suitedNote: 'Titan\'s Fall: the Gun Deck\'s barrels and the Hull Shatter can\'t touch a Ram Charge.' },
  { kind: 'drone', owner: 'k7', faction: 'choir', price: 10000, trial: 'c3-odds',
    suitedNote: 'Veil Graveyard: the pack bunches up in the Dauntless Tunnel, and one EMP catches the lot.' },
  { kind: 'phantom', owner: 'nyla', faction: 'coalition', price: 16000, trial: 'c3-phantom',
    suitedNote: 'Jadeheart Siege: phase straight through the Crossfire\'s beams.' },
];

export const shipDef = (kind: ShipKind): ShipDef => SHIPS.find(s => s.kind === kind) ?? SHIPS[0];
/** the legend whose ship this is (stats, ability, painted art) */
export const shipOwner = (kind: ShipKind): RacerDef => RACERS.find(r => r.ship === kind) ?? RACERS[0];
