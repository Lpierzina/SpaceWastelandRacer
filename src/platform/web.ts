import type { Achievements, GhostStore, Platform, PlatformInfo, SaveStore } from './types';

// Storage keys keep the game's old name (SpaceWaste Racer) so existing saves still load.
const KEY = 'spacewaste-racer/save';

export class LocalSaveStore implements SaveStore {
  async load() { try { return localStorage.getItem(KEY); } catch { return null; } }
  async save(data: string) { try { localStorage.setItem(KEY, data); } catch { /* storage full or blocked */ } }
}

/** the best-lap ghosts: a key of their own, so the save stays small */
export class LocalGhostStore implements GhostStore {
  constructor(private key = 'spacewaste-racer/ghosts') {}
  async load() { try { return [localStorage.getItem(this.key)]; } catch { return []; } }
  async save(data: string) { try { localStorage.setItem(this.key, data); } catch { /* storage full or blocked: the ghosts stay in memory */ } }
}

/** Browser stand-in for Steam achievements: remembered locally, announced through a callback. */
export class LocalAchievements implements Achievements {
  private got: Set<string>;
  constructor(private onUnlock: (id: string) => void, private key = 'spacewaste-racer/achievements') {
    let ids: string[] = []; try { ids = JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { /* ignore */ }
    this.got = new Set(ids);
  }
  isUnlocked(id: string) { return this.got.has(id); }
  all() { return [...this.got]; }
  unlock(id: string) {
    if (this.got.has(id)) return; this.got.add(id);
    try { localStorage.setItem(this.key, JSON.stringify([...this.got])); } catch { /* ignore */ }
    this.onUnlock(id);
  }
}

export function webPlatform(onUnlock: (id: string) => void): Platform {
  const info: PlatformInfo = {
    kind: 'web', canQuit: false, steam: false, deck: false, playerName: '', quit() { /* browsers cannot quit */ },
    setFullscreen(on) { if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen?.(); },
  };
  return { save: new LocalSaveStore(), ghosts: new LocalGhostStore(), achievements: new LocalAchievements(onUnlock), info, steam: null, shop: null };
}
