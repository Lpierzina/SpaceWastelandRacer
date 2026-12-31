/** Platform abstraction: the game never talks to browser storage, Electron or Steam directly. */
export interface SaveStore { load(): Promise<string | null>; save(data: string): Promise<void> }
/** the best-lap ghosts, kept apart from the save: load() gives every copy there is (this device's, Steam Cloud's) */
export interface GhostStore { load(): Promise<(string | null)[]>; save(data: string): Promise<void> }
export interface Achievements { unlock(id: string): void; isUnlocked(id: string): boolean }
export interface PlatformInfo {
  kind: 'web' | 'desktop' | 'android'; canQuit: boolean; quit(): void; setFullscreen(on: boolean): void;
  /** Steam is running and the game is connected to it */
  steam: boolean;
  /** running on a Steam Deck */
  deck: boolean;
  /** the player's Steam name ('' without Steam) */
  playerName: string;
  /** cb() when the machine goes to sleep or locks (the desktop build; a browser only hides the page) */
  onSuspend?(cb: () => void): void;
  /** the phone's own back button or gesture (the Android app, like the three below) */
  onBack?(cb: () => void): void;
  /** on a track or off it: the app holds the screen the way up it is, for tilt steering */
  racing?(on: boolean): void;
  /** leaves the app, still loaded, for whatever the phone showed before */
  leave?(): void;
  /** writes a file where the player says (without it, the browser's download) */
  saveFile?(name: string, text: string): void;
}
/** what your Steam friends see you doing: a token from steam/rich_presence_english.vdf, the values it fills in, and plain text */
export interface Presence { display: string; params: Record<string, string>; text: string }
/** where you stand on a Steam leaderboard after posting a time */
export interface LeaderboardStanding { rank: number; total: number; best: number; improved: boolean }
/** Steam features beyond achievements and the save (only on the desktop build, with Steam running) */
export interface SteamHooks {
  presence(p: Presence): void;
  /** posts a time in ms (lower is better; your best is kept) */
  submitTime(board: string, ms: number, details: number[]): Promise<LeaderboardStanding | null>;
  /** cb(true) when the Steam overlay opens */
  onOverlay(cb: (open: boolean) => void): void;
  /** Steam's floating keyboard over a text box (window pixels); false where Steam can't show one (away from a Steam Deck
   *  and Big Picture) */
  showKeyboard(r: { x: number; y: number; w: number; h: number }): boolean;
}
/** what the phone app's shop knows about the full game */
export interface ShopState {
  owned: boolean;
  /** paid for in a way that takes a while (cash over a counter, a parent's approval): the shop unlocks it once that is done */
  pending: boolean;
  /** as the shop words it, in the player's own money ('': not known yet) */
  price: string;
  /** how the last thing asked of the shop went: '' (fine, or the player changed their mind), still at it, out of reach,
   *  refused, or a restore that found no purchase */
  note: '' | 'busy' | 'offline' | 'failed' | 'nothing';
}
/** The full game for sale inside a free app: the Android app from Google Play. */
export interface Shop {
  state(): ShopState;
  buy(): void;
  /** look again for a purchase made on this account (the app also does so each time it is opened) */
  restore(): void;
  /** cb() when state() has changed */
  onChange(cb: () => void): void;
}
/** `shop`: null where there is nothing to buy (the browser, Steam, the phone's full test app) */
export interface Platform { shop: Shop | null; save: SaveStore; ghosts: GhostStore; achievements: Achievements; info: PlatformInfo; steam: SteamHooks | null }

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
  GRAVEYARD_SHIFT: { name: 'Graveyard Shift', text: 'Win on the Veil Graveyard.' },
  HOME_PORT: { name: 'Home Port', text: 'Win on Corvane Station.' },
  ALL_CORVANE_MISSIONS: { name: 'Admiralty Cleared', text: 'Complete every accomplishment on Track 05.' },
  HOMEWORLD_HERO: { name: 'Homeworld Hero', text: 'Win on Thrask Minor.' },
  ALL_THRASK_MISSIONS: { name: 'Clan Honour', text: 'Complete every accomplishment on Track 06.' },
  FORGE_CHAMPION: { name: 'Forge Champion', text: 'Win on Cinder Crown Forge.' },
  ALL_FORGE_MISSIONS: { name: 'Forged in Fire', text: 'Complete every accomplishment on Track 07.' },
  CHOIR_MASTER: { name: 'Choir Master', text: 'Win on the Silent Choir.' },
  ALL_CHOIR_MISSIONS: { name: 'Sister Song', text: 'Complete every accomplishment on Track 08.' },
  WORKS_CHAMPION: { name: 'Works Champion', text: 'Win on Halcyon Yards.' },
  ALL_YARDS_MISSIONS: { name: 'Works Inspector', text: 'Complete every accomplishment on Track 09.' },
  VEIL_CHAMPION: { name: 'Champion of the Veil', text: 'Win the final at the Veil Heart.' },
  ALL_VEIL_MISSIONS: { name: 'Heart of the Veil', text: 'Complete every accomplishment on Track 10.' },
  FULL_UPGRADE: { name: 'Fully Loaded', text: 'Own a Mk X part.' },
  GRAND_TOUR: { name: 'Grand Tour', text: 'Finish a race on all 10 tracks.' },
  TEN_FOR_TEN: { name: 'Ten for Ten', text: 'Win a race on all 10 tracks.' },
  WASTER_LEGEND: { name: 'Waster Legend', text: 'Unlock every accomplishment.' },
};

/** per track: [track id, all-accomplishments achievement, win achievement] */
export const TRACK_ACHIEVEMENTS: [string, string, string][] = [
  ['track01', 'ALL_MISSIONS', 'GRAVEYARD_SHIFT'], ['track02', 'ALL_TITAN_MISSIONS', 'TITAN_SLAYER'], ['track03', 'ALL_SIEGE_MISSIONS', 'SIEGE_BREAKER'],
  ['track04', 'ALL_BELT_MISSIONS', 'BELT_CHAMPION'], ['track05', 'ALL_CORVANE_MISSIONS', 'HOME_PORT'], ['track06', 'ALL_THRASK_MISSIONS', 'HOMEWORLD_HERO'],
  ['track07', 'ALL_FORGE_MISSIONS', 'FORGE_CHAMPION'], ['track08', 'ALL_CHOIR_MISSIONS', 'CHOIR_MASTER'], ['track09', 'ALL_YARDS_MISSIONS', 'WORKS_CHAMPION'],
  ['track10', 'ALL_VEIL_MISSIONS', 'VEIL_CHAMPION'],
];
