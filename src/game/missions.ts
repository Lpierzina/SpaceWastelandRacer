import { MISSIONS, RECORDER_MISSIONS, type MissionDef } from '../data/missions';
import type { SaveData } from '../core/save';

export interface RaceSummary {
  /** track the race was flown on: only that track's missions progress */
  trackId: string;
  place: number;
  hullFrac: number;
  salvage: number;
  /** recorder tags collected (black boxes on Track 01, captain's logs on Track 02) */
  blackBoxes: string[];
  shortcuts: number;
  /** boost pads hit and Gun Deck hits taken (Track 02 missions) */
  pads?: number;
  gunDeckHits?: number;
  finished?: boolean;
  /** hits taken in the Crossfire and near misses scored (Track 03 missions) */
  crossfireHits?: number;
  nearMisses?: number;
}

const collect = (found: string[] | undefined, got: string[], prefix: string) => new Set([...(found ?? []), ...got.filter(t => t.startsWith(prefix))]);

/** Apply a finished race to mission progress. Pure: returns a new save and the missions completed this time. */
export function applyMissions(save: SaveData, r: RaceSummary): { save: SaveData; completed: MissionDef[] } {
  const missions = structuredClone(save.missions);
  let credits = save.credits;
  const specials = [...save.specials];
  const completed: MissionDef[] = [];
  for (const m of MISSIONS) {
    const mp = missions[m.id];
    if (mp.done || m.track !== r.trackId) continue;
    switch (m.id) {
      case 'blackBox': case 'captainsLog': case 'distressCalls': {
        const prefix = Object.keys(RECORDER_MISSIONS).find(k => RECORDER_MISSIONS[k] === m.id)!;
        const found = collect(mp.found, r.blackBoxes, prefix);
        mp.found = [...found];
        mp.progress = found.size;
        break;
      }
      case 'gunRunner': mp.progress = r.finished !== false && (r.gunDeckHits ?? 1) === 0 ? 1 : mp.progress; break;
      case 'cometRider': mp.progress = Math.max(mp.progress, r.pads ?? 0); break;
      case 'titanWin': case 'siegeWin': mp.progress = r.place === 1 ? 1 : mp.progress; break;
      case 'beamDancer': mp.progress = r.finished !== false && (r.crossfireHits ?? 1) === 0 ? 1 : mp.progress; break;
      case 'dangerClose': mp.progress = Math.max(mp.progress, r.nearMisses ?? 0); break;
      case 'scavenger': mp.progress = Math.max(mp.progress, r.salvage); break;
      case 'cleanRun': mp.progress = r.place <= 3 && r.hullFrac > 0.5 ? 1 : mp.progress; break;
      case 'hotLap': mp.progress += r.shortcuts; break;
    }
    if (mp.progress >= m.goal) {
      mp.progress = m.goal;
      mp.done = true;
      credits += m.rewardCredits;
      if (m.rewardPart && !specials.includes(m.rewardPart)) specials.push(m.rewardPart);
      completed.push(m);
    }
  }
  return { save: { ...save, missions, credits, specials }, completed };
}
