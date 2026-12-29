import { fitted, installParts, partStock } from './economy';
import { ACCOMPLISHMENTS, CAREER, RECORDER_ACCOMPLISHMENTS, type AccomplishmentDef } from '../data/accomplishments';
import type { ShipKind } from '../data/racers';
import { SHIPS } from '../data/ships';
import type { SaveData } from '../core/save';

export interface RaceSummary {
  /** track the race was flown on: only that track's accomplishments progress */
  trackId: string;
  place: number;
  hullFrac: number;
  salvage: number;
  /** recorder tags collected (black boxes on Track 01, captain's logs on Track 02) */
  blackBoxes: string[];
  shortcuts: number;
  /** boost pads hit and Gun Deck hits taken (Track 02 accomplishments) */
  pads?: number;
  gunDeckHits?: number;
  finished?: boolean;
  /** hits taken in the Crossfire and near misses scored (Track 03 accomplishments) */
  crossfireHits?: number;
  nearMisses?: number;
  /** hits taken in the Crusher Gates, debris smashed (Track 04 accomplishments) */
  crusherHits?: number;
  smashed?: number;
  /** hits taken in the Hangar Run's blast doors, gates threaded dead centre (Track 05 accomplishments) */
  doorsHits?: number;
  perfectGates?: number;
  /** fork routes flown (`fork:route`) and rivals shoved with Ram Charge (Track 06 accomplishments) */
  routes?: string[];
  shoves?: number;
  /** Crown Ring irises threaded, flare burns taken, hits in the Molten Heart (Track 07 accomplishments) */
  irises?: number;
  flareBurns?: number;
  heartHits?: number;
  /** locked-gun hits taken, carrier waves ridden (Track 08 accomplishments) */
  lockHits?: number;
  choirRides?: number;
  /** crane loads dived under, plasma exhaust ridden, launches beaten (Track 09 accomplishments) */
  dives?: number;
  plasmaRides?: number;
  launchBeats?: number;
  /** championship salvage collected, Heart pulses taken, gravity slings round the Heart Orbit (Track 10 accomplishments) */
  relics?: number;
  pulseHits?: number;
  gravitySlings?: number;
  /** the ship flown and the hits taken (career accomplishments: Every Hull, Untouchable) */
  ship?: ShipKind;
  /** the ship free parts go on (economy.fitsTo); the one flown, if not given */
  fitTo?: ShipKind;
  hits?: number;
}

const RECORDER_IDS = new Set<string>(Object.values(RECORDER_ACCOMPLISHMENTS));
/** add one entry to a career set (tracks raced, ships won in) and return its size */
const addFound = (mp: { found?: string[] }, item: string) => { const found = new Set([...(mp.found ?? []), item]); mp.found = [...found]; return found.size; };

const collect = (found: string[] | undefined, got: string[], prefix: string) => new Set([...(found ?? []), ...got.filter(t => t.startsWith(prefix))]);

/** Apply a finished race to accomplishment progress. Pure: returns a new save and the accomplishments completed this time. */
export function applyAccomplishments(save: SaveData, r: RaceSummary): { save: SaveData; completed: AccomplishmentDef[] } {
  const accomplishments = structuredClone(save.accomplishments);
  const fitTo = r.fitTo ?? r.ship ?? 'scrap';
  let credits = save.credits, owned = save.owned[fitTo];
  const specials = [...save.specials];
  const completed: AccomplishmentDef[] = [];
  for (const m of ACCOMPLISHMENTS) {
    const mp = accomplishments[m.id];
    if (mp.done || (m.track !== r.trackId && m.track !== CAREER)) continue;
    const finished = r.finished !== false;
    switch (m.id) {
      case 'blackBox': case 'captainsLog': case 'distressCalls': case 'coreCrates': case 'archiveDrives': case 'salvageTags': case 'sisterCores': case 'salesLedger': case 'fireOrder': {
        const prefix = Object.keys(RECORDER_ACCOMPLISHMENTS).find(k => RECORDER_ACCOMPLISHMENTS[k] === m.id)!;
        const found = collect(mp.found, r.blackBoxes, prefix);
        mp.found = [...found];
        mp.progress = found.size;
        break;
      }
      case 'gunRunner': mp.progress = r.finished !== false && (r.gunDeckHits ?? 1) === 0 ? 1 : mp.progress; break;
      case 'cometRider': mp.progress = Math.max(mp.progress, r.pads ?? 0); break;
      case 'graveyardWin': case 'titanWin': case 'siegeWin': case 'beltWin': case 'corvaneWin': case 'thraskWin': case 'forgeWin': case 'choirMaster': case 'yardsWin': case 'veilChampion': mp.progress = r.place === 1 ? 1 : mp.progress; break;
      case 'beamDancer': mp.progress = r.finished !== false && (r.crossfireHits ?? 1) === 0 ? 1 : mp.progress; break;
      case 'dangerClose': mp.progress = Math.max(mp.progress, r.nearMisses ?? 0); break;
      case 'biteProof': mp.progress = r.finished !== false && (r.crusherHits ?? 1) === 0 ? 1 : mp.progress; break;
      case 'doorman': mp.progress = r.finished !== false && (r.doorsHits ?? 1) === 0 ? 1 : mp.progress; break;
      case 'deadCentre': mp.progress = Math.max(mp.progress, r.perfectGates ?? 0); break;
      case 'oreBreaker': mp.progress = Math.max(mp.progress, r.smashed ?? 0); break;
      case 'scavenger': mp.progress = Math.max(mp.progress, r.salvage); break;
      case 'cleanRun': mp.progress = r.place <= 3 && r.hullFrac > 0.5 ? 1 : mp.progress; break;
      case 'hotLap': mp.progress += r.shortcuts; break;
      case 'shortWay': mp.progress = Math.max(mp.progress, r.shortcuts); break;
      case 'loveTap': mp.progress = Math.max(mp.progress, r.shoves ?? 0); break;
      case 'crownEye': mp.progress = Math.max(mp.progress, r.irises ?? 0); break;
      case 'gunShy': mp.progress = r.finished !== false && (r.lockHits ?? 1) === 0 ? 1 : mp.progress; break;
      case 'carrierWave': mp.progress = Math.max(mp.progress, r.choirRides ?? 0); break;
      case 'underTheHook': mp.progress = Math.max(mp.progress, r.dives ?? 0); break;
      case 'exhaustRider': mp.progress = Math.max(mp.progress, r.plasmaRides ?? 0); break;
      case 'launchWindow': mp.progress = Math.max(mp.progress, r.launchBeats ?? 0); break;
      case 'relicHunter': mp.progress = Math.max(mp.progress, r.relics ?? 0); break;
      case 'heartbeat': mp.progress = r.finished !== false && (r.pulseHits ?? 1) === 0 ? 1 : mp.progress; break;
      case 'gravityWell': mp.progress = Math.max(mp.progress, r.gravitySlings ?? 0); break;
      case 'inTheShade': mp.progress = r.finished !== false && (r.flareBurns ?? 1) === 0 ? 1 : mp.progress; break;
      // career: count on every track
      case 'grandTour': if (finished) mp.progress = addFound(mp, r.trackId); break;
      case 'podiumTour': if (finished && r.place <= 3) mp.progress = addFound(mp, r.trackId); break;
      case 'tenForTen': if (finished && r.place === 1) mp.progress = addFound(mp, r.trackId); break;
      // (the four campaign ships: a newcomer's is not one of them)
      case 'everyHull': if (finished && r.place === 1 && r.ship && SHIPS.some(s => s.kind === r.ship)) mp.progress = addFound(mp, r.ship); break;
      case 'untouchable': mp.progress = finished && r.place === 1 && r.hits === 0 ? 1 : mp.progress; break;
      case 'closeShaves': mp.progress += r.nearMisses ?? 0; break;
      case 'salvageBaron': mp.progress += r.salvage; break;
      // these two read the others, so they come last in the list and see this race's unlocks
      case 'recordKeeper': mp.progress = ACCOMPLISHMENTS.filter(o => RECORDER_IDS.has(o.id) && accomplishments[o.id].done).length; break;
      case 'wasterLegend': mp.progress = ACCOMPLISHMENTS.filter(o => o.id !== m.id && accomplishments[o.id].done).length; break;
      case 'mapMaker': { const found = new Set([...(mp.found ?? []), ...(r.routes ?? [])]); mp.found = [...found]; mp.progress = found.size; break; }
    }
    if (mp.progress >= m.goal) {
      mp.progress = m.goal;
      mp.done = true;
      credits += m.rewardCredits;
      if (m.rewardInstall) { const inst = installParts(owned, m.rewardInstall, partStock(save)); owned = inst.owned; credits += inst.credits; }
      if (m.rewardPart && !specials.includes(m.rewardPart)) specials.push(m.rewardPart);
      completed.push(m);
    }
  }
  return { save: fitted({ ...save, accomplishments, credits, specials }, fitTo, owned), completed };
}
