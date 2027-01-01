import type { Achievements, GhostStore, LeaderboardStanding, Platform, Presence, SaveStore, SteamHooks } from './types';
import { LocalAchievements } from './web';

/** API exposed by electron/preload.cjs via contextBridge. */
export interface DesktopBridge {
  readSave(): Promise<string | null>;
  writeSave(data: string): Promise<void>;
  /** the ghost file: this computer's copy and Steam Cloud's (older builds have neither) */
  readGhosts?(): Promise<(string | null)[]>;
  writeGhosts?(data: string): Promise<void>;
  quit(): void;
  setFullscreen(on: boolean): void;
  steamInfo(): { steam: boolean; deck: boolean; name: string };
  unlockAchievement(id: string): void;
  setPresence(p: Presence): void;
  submitTime(board: string, ms: number, details: number[]): Promise<LeaderboardStanding | null>;
  onOverlay(cb: (open: boolean) => void): void;
  showKeyboard?(r: { x: number; y: number; w: number; h: number }): boolean;
  onSuspend?(cb: () => void): void;
}

declare global { interface Window { spacewasteDesktop?: DesktopBridge } }

class FileSaveStore implements SaveStore {
  constructor(private b: DesktopBridge) {}
  load() { return this.b.readSave(); }
  save(d: string) { return this.b.writeSave(d); }
}

class FileGhostStore implements GhostStore {
  constructor(private b: DesktopBridge) {}
  async load() { try { return (await this.b.readGhosts?.()) ?? []; } catch { return []; } }
  async save(d: string) { try { await this.b.writeGhosts?.(d); } catch { /* disk full: the ghosts stay in memory */ } }
}

/** Mirrors achievements locally (for UI) and forwards them to Steam when the Steamworks adapter is active. */
class DesktopAchievements implements Achievements {
  private local: LocalAchievements;
  constructor(private b: DesktopBridge, onUnlock: (id: string) => void, steam: boolean) {
    this.local = new LocalAchievements(onUnlock);
    // anything earned while Steam was away (offline, or before the Steam build) reaches Steam now
    if (steam) for (const id of this.local.all()) b.unlockAchievement(id);
  }
  isUnlocked(id: string) { return this.local.isUnlocked(id); }
  unlock(id: string) { this.local.unlock(id); this.b.unlockAchievement(id); }
}

export function desktopPlatform(b: DesktopBridge, onUnlock: (id: string) => void): Platform {
  const s = b.steamInfo();
  const steam: SteamHooks | null = s.steam
    ? { presence: p => b.setPresence(p), submitTime: (board, ms, details) => b.submitTime(board, ms, details).catch(() => null), onOverlay: cb => b.onOverlay(cb), showKeyboard: r => b.showKeyboard?.(r) ?? false }
    : null;
  return {
    save: new FileSaveStore(b),
    ghosts: new FileGhostStore(b),
    achievements: new DesktopAchievements(b, onUnlock, s.steam),
    info: { kind: 'desktop', canQuit: true, steam: s.steam, deck: s.deck, playerName: s.name, quit: () => b.quit(), setFullscreen: on => b.setFullscreen(on),
      onSuspend: cb => b.onSuspend?.(cb) },
    steam, shop: null,
  };
}
