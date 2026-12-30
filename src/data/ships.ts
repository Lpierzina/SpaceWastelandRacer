import { QUICK_RACERS, RACERS, type RacerDef, type ShipKind } from './racers';
import type { FactionId } from './factions';

/**
 * Ships in the campaign. Everyone starts in a Scrapper (the Scrap Comet hull Vex made famous). Every other ship is
 * unlocked by passing its trial (a mission flown in a loaner that asks you to master the ship's ability), then bought
 * in the Hangar. A ship's stats and ability are its legend's: the Iron Hauler flies like Grokk's, with Ram Charge.
 * Each ship suits a track: there its ability charges an extra time each lap (see TrackDef.affinity).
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
  /** marker in `done` for a trial passed where it used to be flown (older saves) */
  legacyTrial?: string;
  /** on sale as soon as you enter this circuit (no trial needed): playing there is the unlock */
  sellsAt?: string;
  /** win any race at this circuit and the ship is yours, free */
  prizeAt?: string;
  /** where it shines (circuits not built yet name it in words) */
  suitedNote: string;
}

export const SHIPS: ShipDef[] = [
  { kind: 'scrap', owner: 'vex', faction: 'belt', price: 0, trial: 'c1-hook',
    suitedNote: 'Titan\'s Fall: the Comet Tail strings the pack out nose to tail, always someone to hook.' },
  { kind: 'bomber', owner: 'bomber', faction: 'deep', price: 4500, trial: 'c2-charge',
    suitedNote: 'Ashfall Belt: the ore lines and crusher gates squeeze the pack up behind you, right where the charges go.' },
  { kind: 'junky', owner: 'junky', faction: 'pro', price: 8000, trial: 'c3-juice',
    suitedNote: 'Halcyon Yards: the longest lap in the Championship, and a bottle for every straight in it.' },
  { kind: 'hauler', owner: 'grokk', faction: 'thrask', price: 6000, trial: 'c4-hauler', legacyTrial: 'v4:hauler-trial',
    suitedNote: 'Ashfall Belt: ore buckets, crusher jaws and the ash storm can\'t stop a Ram Charge.' },
  // The Echo Drone is K-7's own frame: on sale once you enter the Silent Choir (its sisters' graveyard), and given free to
  // whoever wins a race there. A Drone Trial passed at Jadeheart (older saves) still lets you buy one.
  { kind: 'drone', owner: 'k7', faction: 'choir', price: 10000, trial: 'c8-quiet', legacyTrial: 'v6:drone-trial', sellsAt: 'c8', prizeAt: 'c8',
    suitedNote: 'Veil Graveyard: the pack bunches up in the Dauntless Tunnel, and one EMP catches the lot.' },
  { kind: 'phantom', owner: 'nyla', faction: 'coalition', price: 28000, trial: 'c5-phantom', legacyTrial: 'v5:phantom-trial',
    suitedNote: 'Corvane Station: phase straight through the Hangar Run\'s blast doors and out of a tractor lock.' },
];

export const shipDef = (kind: ShipKind): ShipDef => SHIPS.find(s => s.kind === kind) ?? SHIPS[0];
/** the legend whose ship this is (stats, ability, painted art) */
export const shipOwner = (kind: ShipKind): RacerDef => QUICK_RACERS.find(r => r.ship === kind) ?? RACERS[0];
