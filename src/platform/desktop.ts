import type { Achievements, Platform, SaveStore } from './types';
import { LocalAchievements } from './web';

/** API exposed by electron/preload.cjs via contextBridge. */
export interface DesktopBridge {
  readSave(): Promise<string | null>;
  writeSave(data: string): Promise<void>;
  quit(): void;
  setFullscreen(on: boolean): void;
  steamAvailable(): boolean;
  unlockAchievement(id: string): void;
}

declare global { interface Window { spacewasteDesktop?: DesktopBridge } }

class FileSaveStore implements SaveStore {
  constructor(private b: DesktopBridge) {}
  load() { return this.b.readSave(); }
  save(d: string) { return this.b.writeSave(d); }
}

/** Mirrors achievements locally (for UI) and forwards them to Steam when the Steamworks adapter is active. */
class DesktopAchievements implements Achievements {
  private local: LocalAchievements;
  constructor(private b: DesktopBridge, onUnlock: (id: string) => void) { this.local = new LocalAchievements(onUnlock); }
  isUnlocked(id: string) { return this.local.isUnlocked(id); }
  unlock(id: string) { this.local.unlock(id); this.b.unlockAchievement(id); }
}

export function desktopPlatform(b: DesktopBridge, onUnlock: (id: string) => void): Platform {
  return {
    save: new FileSaveStore(b),
    achievements: new DesktopAchievements(b, onUnlock),
    info: { kind: 'desktop', canQuit: true, steam: b.steamAvailable(), quit: () => b.quit(), setFullscreen: on => b.setFullscreen(on) },
  };
}
