import type { PartCategory } from '../data/parts';
import type { MissionId } from '../data/missions';

export const SAVE_VERSION = 2;

export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  master: number; music: number; sfx: number;
  quality: Quality; resolutionScale: number;
  fullscreen: boolean; cameraShake: boolean; invertY: boolean;
  /** phones/tablets: steer by tilting the device, or with the on-screen thumb stick */
  touchSteer: 'tilt' | 'stick'; tiltSensitivity: number;
  /** gentle nudge away from debris you are about to clip */
  steeringAssist: boolean;
}

export interface MissionProgress { progress: number; done: boolean; found?: string[] }

export interface SaveData {
  version: number;
  credits: number;
  /** highest owned tier per part line (0 = stock) */
  owned: Record<PartCategory, number>;
  specials: string[];
  missions: Record<MissionId, MissionProgress>;
  bestLaps: Record<string, number>;
  bestRaces: Record<string, number>;
  lastRacer: string;
  lastTrack: string;
  stats: { races: number; wins: number; podiums: number; debrisHits: number };
  settings: Settings;
}

export const defaultSettings = (): Settings => ({
  master: 0.8, music: 0.6, sfx: 0.8, quality: 'medium', resolutionScale: 1,
  fullscreen: false, cameraShake: true, invertY: false,
  touchSteer: 'tilt', tiltSensitivity: 1,
  steeringAssist: true,
});

export const defaultSave = (): SaveData => ({
  version: SAVE_VERSION,
  credits: 2000,
  owned: { engine: 0, thrusters: 0, armor: 0, boost: 0, nanites: 0 },
  specials: [],
  missions: {
    blackBox: { progress: 0, done: false, found: [] },
    scavenger: { progress: 0, done: false },
    cleanRun: { progress: 0, done: false },
    hotLap: { progress: 0, done: false },
    captainsLog: { progress: 0, done: false, found: [] },
    gunRunner: { progress: 0, done: false },
    cometRider: { progress: 0, done: false },
    titanWin: { progress: 0, done: false },
    distressCalls: { progress: 0, done: false, found: [] },
    beamDancer: { progress: 0, done: false },
    dangerClose: { progress: 0, done: false },
    siegeWin: { progress: 0, done: false },
  },
  bestLaps: {},
  bestRaces: {},
  lastRacer: 'vex',
  lastTrack: 'track01',
  stats: { races: 0, wins: 0, podiums: 0, debrisHits: 0 },
  settings: defaultSettings(),
});

/**
 * Bring any older save up to the current version. Unknown or corrupt data falls back to a fresh save
 * so a bad file can never brick the game.
 */
export function migrate(raw: unknown): SaveData {
  const base = defaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, any>;
  // v1 stored parts as a flat list of strings like "engine:2"
  if (r.version === 1 && Array.isArray(r.parts)) {
    const owned = { ...base.owned };
    for (const p of r.parts as string[]) {
      const [cat, tier] = String(p).split(':');
      if (cat in owned) owned[cat as PartCategory] = Math.max(owned[cat as PartCategory], Number(tier) || 0);
    }
    r.owned = owned;
    delete r.parts;
  }
  const out: SaveData = {
    ...base,
    ...r,
    version: SAVE_VERSION,
    credits: Number.isFinite(r.credits) ? Math.max(0, Math.floor(r.credits)) : base.credits,
    owned: { ...base.owned, ...(r.owned ?? {}) },
    specials: Array.isArray(r.specials) ? r.specials.filter((x: unknown) => typeof x === 'string') : [],
    missions: { ...base.missions, ...(r.missions ?? {}) },
    bestLaps: { ...(r.bestLaps ?? {}) },
    bestRaces: { ...(r.bestRaces ?? {}) },
    stats: { ...base.stats, ...(r.stats ?? {}) },
    settings: { ...base.settings, ...(r.settings ?? {}) },
  };
  return out;
}

export const serialize = (s: SaveData) => JSON.stringify(s);
export function deserialize(text: string | null): SaveData {
  if (!text) return defaultSave();
  try { return migrate(JSON.parse(text)); } catch { return defaultSave(); }
}
