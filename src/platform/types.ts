/** Platform abstraction: the game never talks to browser storage, Electron or Steam directly. */
export interface SaveStore { load(): Promise<string | null>; save(data: string): Promise<void> }
export interface Achievements { unlock(id: string): void; isUnlocked(id: string): boolean }
export interface PlatformInfo { kind: 'web' | 'desktop'; canQuit: boolean; quit(): void; setFullscreen(on: boolean): void; steam: boolean }
export interface Platform { save: SaveStore; achievements: Achievements; info: PlatformInfo }

export const ACHIEVEMENTS: Record<string, { name: string; text: string }> = {
  FIRST_FINISH: { name: 'Wreck Racer', text: 'Finish your first race.' },
  FIRST_WIN: { name: 'Claim Staked', text: 'Win a race.' },
  FIRST_PART: { name: 'Bolted On', text: 'Buy your first part.' },
  CLEAN_RACE: { name: 'Not a Scratch', text: 'Finish a race without hitting debris.' },
  ALL_MISSIONS: { name: 'Veil Veteran', text: 'Complete every accomplishment on Track 01.' },
  TITAN_SLAYER: { name: 'Titan Slayer', text: "Win on Titan's Fall." },
  ALL_TITAN_MISSIONS: { name: 'Fleet Breaker', text: 'Complete every accomplishment on Track 02.' },
  SIEGE_BREAKER: { name: 'Siege Breaker', text: 'Win on Jadeheart Siege.' },
  ALL_SIEGE_MISSIONS: { name: 'War Hero', text: 'Complete every accomplishment on Track 03.' },
  BELT_CHAMPION: { name: 'Belt Champion', text: 'Win on the Ashfall Belt.' },
  ALL_BELT_MISSIONS: { name: 'Ring Nine Royalty', text: 'Complete every accomplishment on Track 04.' },
  FULL_UPGRADE: { name: 'Fully Loaded', text: 'Own a tier III part.' },
  GRAND_TOUR: { name: 'Grand Tour', text: 'Finish a race on all 10 tracks.' },
  TEN_FOR_TEN: { name: 'Ten for Ten', text: 'Win a race on all 10 tracks.' },
  WASTER_LEGEND: { name: 'Waster Legend', text: 'Unlock every accomplishment.' },
};
