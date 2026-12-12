import { MISSIONS, type MissionDef } from '../data/missions';
import type { SaveData } from '../core/save';

export interface RaceSummary {
  place: number;
  hullFrac: number;
  salvage: number;
  blackBoxes: string[];
  shortcuts: number;
}

/** Apply a finished race to mission progress. Pure: returns a new save and the missions completed this time. */
export function applyMissions(save: SaveData, r: RaceSummary): { save: SaveData; completed: MissionDef[] } {
  const missions = structuredClone(save.missions);
  let credits = save.credits;
  const specials = [...save.specials];
  const completed: MissionDef[] = [];
  for (const m of MISSIONS) {
    const mp = missions[m.id];
    if (mp.done) continue;
    switch (m.id) {
      case 'blackBox': {
        const found = new Set([...(mp.found ?? []), ...r.blackBoxes]);
        mp.found = [...found];
        mp.progress = found.size;
        break;
      }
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
