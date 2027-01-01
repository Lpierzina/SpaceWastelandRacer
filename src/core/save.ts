import type { VoiceMode } from '../net/voice';
import { PART_MARKS, marksPrice, noMarks, type Marks, type PartCategory } from '../data/parts';
import type { Difficulty } from '../game/difficulty';
import { WIN_ACCOMPLISHMENTS, type AccomplishmentId } from '../data/accomplishments';
import { HULLS, type ShipKind } from '../data/racers';
import { cleanGpRun, type GpRun } from '../data/grandPrix';
import type { FactionId } from '../data/factions';
import { FLIGHT_HELP, type FlightHelp } from './flightHelp';
import { defaultBindings, sanitizeBindings, type Bindings } from './bindings';

export const SAVE_VERSION = 10;

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
/** the graphics presets, lightest first */
export const QUALITIES: readonly Quality[] = ['low', 'medium', 'high', 'ultra'];
/**
 * the highest fixed resolution: 130 % of the screen's, each way (1.69 times the pixels), for a graphics card with room to
 * spare where AUTO holds 100 % because the processor sets the pace. The view lowers it to what AUTO itself may reach
 * (never more than two pixels drawn per screen pixel, nor over 100 % on a handheld).
 */
export const RES_FIXED_MAX = 1.3;
/** the highest fixed scale on offer, in 10 % steps, when the view can draw at most `viewMax` (at least 100 %) */
export const resolutionTop = (viewMax: number) => Math.max(1, Math.min(RES_FIXED_MAX, Math.floor(viewMax * 10 + 1e-6) / 10));
/**
 * One step of the Resolution setting, left (d < 0) or right: 50 % … 100 %, AUTO, 110 % … `top`. AUTO sits between
 * 100 % and 110 %, so stepping off it either way lands next to the screen's own resolution, never on the heaviest.
 */
export function stepResolution(auto: boolean, scale: number, d: number, top: number): { auto: boolean; scale: number } {
  const r = Math.round(Math.min(scale, top) * 10) / 10;
  if (auto) return d < 0 ? { auto: false, scale: 1 } : top > 1 ? { auto: false, scale: 1.1 } : { auto: true, scale };
  if ((d > 0 && r === 1) || (d < 0 && r === 1.1)) return { auto: true, scale };
  return { auto: false, scale: Math.min(top, Math.max(0.5, Math.round((r + Math.sign(d) * 0.1) * 10) / 10)) };
}

export interface Settings {
  master: number; music: number; sfx: number;
  quality: Quality; resolutionScale: number;
  /** the resolution follows the graphics card: lower when it can't keep up, higher (up to twice the screen's) when it
   *  can; resolutionScale is used when this is off */
  autoResolution: boolean;
  fullscreen: boolean; cameraShake: boolean; invertY: boolean;
  /** phones/tablets: steer by tilting the device, or with the on-screen thumb stick */
  touchSteer: 'tilt' | 'stick'; tiltSensitivity: number;
  /** phones/tablets only: how much a co-pilot helps your steering toward the rings (game/copilot.ts) */
  flightHelp: FlightHelp;
  /** gentle nudge away from debris you are about to clip */
  steeringAssist: boolean;
  /** every racer's top speed and acceleration are scaled by this: 0.8 relaxed, 0.9 standard, 1 full */
  raceSpeed: number;
  /** HUD pace notes for the bends ahead and heads-ups before hazard sections */
  cornerCalls: boolean;
  /** controller rumble (and phone vibration) on near misses, hits and bumps */
  vibration: boolean;
  /** how hard the AI rivals race (the player's ship is never changed) */
  difficulty: Difficulty;
  /** the short camera intro before a race: over the grid, round your ship, your pilot's card (skippable) */
  raceIntro: boolean;
  /** your ship breaking up in slow motion when it is destroyed, until it respawns (render/crashCam.ts) */
  crashCam: boolean;
  /** the race controls' keys and buttons (Settings › Controls) */
  bindings: Bindings;
  /** dims and slows every flash: explosions, lightning, the Veil Heart's pulse, the finish (Settings › Accessibility) */
  reduceFlashing: boolean;
  /** signals told apart by colour alone also differ in a colour-blind-safe way: blue / yellow / vermilion, not green / amber / red */
  colourSignals: boolean;
  /** every text in the menus and the HUD, scaled: 1, 1.15 or 1.3 */
  textScale: number;
  /** the see-through ghost of your best lap: in Time Trials ('trial'), in every Quick Race too ('all'), or never.
   *  Never in the campaign or online. Laps are recorded either way */
  ghost: GhostSetting;
  /** Time Trial training: the coach's line, cues and debrief (game/trainer.ts) */
  training: boolean;
  /** voice chat in a private room: an open microphone, or one that is on while the talk key is held; which microphone
   *  ('' = the system's own choice); and whether the game turns itself down while a friend talks */
  voiceMode: VoiceMode; voiceMic: string; voiceDuck: boolean;
}

export type GhostSetting = 'off' | 'trial' | 'all';
export const GHOST_SETTINGS: readonly { value: GhostSetting; label: string }[] = [
  { value: 'off', label: 'OFF' }, { value: 'trial', label: 'TIME TRIALS' }, { value: 'all', label: 'ALL QUICK RACES' }];

/** the text sizes, smallest first */
export const TEXT_SCALES = [{ value: 1, label: 'STANDARD' }, { value: 1.15, label: 'LARGE' }, { value: 1.3, label: 'LARGEST' }] as const;

/** the race speed settings, slowest first */
export const RACE_SPEEDS = [{ value: 0.8, label: 'RELAXED' }, { value: 0.9, label: 'STANDARD' }, { value: 1, label: 'FULL' }] as const;

export interface AccomplishmentProgress { progress: number; done: boolean; found?: string[] }

/** Campaign progress (the Veil Championship). */
export interface CampaignSave {
  /** the opening cut-scene and the explainer have been shown once */
  introSeen: boolean;
  /** circuits whose entry fee has been paid */
  entered: string[];
  /** completed campaign mission ids */
  done: string[];
  /** wreck logs (story slices) unlocked, in the order they were found */
  logs: string[];
  /** wreck logs not opened yet */
  unread: string[];
  /** the people your pilot comes from (chosen before the opening; null until then) */
  faction: FactionId | null;
  /** ships you own (everyone starts with the Scrapper) */
  ships: ShipKind[];
  /** the ship you fly when a mission doesn't name one */
  ship: ShipKind;
  /** circuit cut-scenes already shown (circuit ids); the opening is `introSeen` */
  scenes: string[];
}

const SHIP_KINDS: ShipKind[] = ['scrap', 'phantom', 'hauler', 'drone'];
/** marker in `done` for a pilot who passed the Iron Hauler's trial when it was flown at Titan's Fall (saves before v5) */
export const HAULER_V4_TRIAL = 'v4:hauler-trial';
/** marker in `done` for a pilot who passed the Pink Phantom's trial when it was flown at Jadeheart (saves before v6) */
export const PHANTOM_V5_TRIAL = 'v5:phantom-trial';
/** marker in `done` for a pilot who passed the Echo Drone's trial at Jadeheart (saves before v7): they can still buy one */
export const DRONE_V6_TRIAL = 'v6:drone-trial';
const FACTION_IDS: FactionId[] = ['belt', 'coalition', 'thrask', 'choir', 'deep', 'pro'];

export type QuickMode = 'race' | 'gp' | 'trial';

export interface SaveData {
  version: number;
  credits: number;
  /** the part marks on each ship: every ship is upgraded on its own, from stock (one set for all of them before v9).
   *  They work in the campaign only (1.39.0), so only a ship you own there has any */
  owned: Record<ShipKind, Marks>;
  specials: string[];
  accomplishments: Record<AccomplishmentId, AccomplishmentProgress>;
  campaign: CampaignSave;
  bestLaps: Record<string, number>;
  bestRaces: Record<string, number>;
  lastRacer: string;
  lastTrack: string;
  /** Quick Race: a race against the grid, a Grand Prix, or a Time Trial (you and your ghost); the one picked last */
  quickMode: QuickMode;
  /** Quick Race's Grand Prix: the one under way (null: none), and how many have been flown to the end, and won */
  grandPrix: { run: GpRun | null; flown: number; won: number };
  stats: { races: number; wins: number; podiums: number; debrisHits: number };
  settings: Settings;
  /** one-time cards already shown ('howto': the How to play card before the first race) */
  tips: string[];
  /** multiplayer: your name, the racer you last flew online, and the server address ('' = the hosted server) */
  net: { name: string; racer: string; server: string; races: number; wins: number;
    /** Grands Prix flown to the end, and won */
    gps: number; gpWins: number };
}

export const defaultSettings = (): Settings => ({
  master: 0.8, music: 0.6, sfx: 0.8, quality: 'medium', resolutionScale: 1, autoResolution: true,
  fullscreen: false, cameraShake: true, invertY: false,
  touchSteer: 'tilt', tiltSensitivity: 1, flightHelp: 'full',
  steeringAssist: true,
  raceSpeed: 0.9, cornerCalls: true, vibration: true, difficulty: 'normal', raceIntro: true, crashCam: true,
  bindings: defaultBindings(), reduceFlashing: false, colourSignals: false, textScale: 1, ghost: 'trial', training: false,
  voiceMode: 'open', voiceMic: '', voiceDuck: true,
});

/** every ship as it comes, no parts fitted */
export const stockShips = () => Object.fromEntries(HULLS.map(k => [k, noMarks()])) as SaveData['owned'];

export const defaultSave = (): SaveData => ({
  version: SAVE_VERSION,
  credits: 2000,
  owned: stockShips(),
  specials: [],
  accomplishments: {
    blackBox: { progress: 0, done: false, found: [] },
    scavenger: { progress: 0, done: false },
    cleanRun: { progress: 0, done: false },
    hotLap: { progress: 0, done: false },
    graveyardWin: { progress: 0, done: false },
    captainsLog: { progress: 0, done: false, found: [] },
    gunRunner: { progress: 0, done: false },
    cometRider: { progress: 0, done: false },
    titanWin: { progress: 0, done: false },
    distressCalls: { progress: 0, done: false, found: [] },
    beamDancer: { progress: 0, done: false },
    shortWay: { progress: 0, done: false }, mapMaker: { progress: 0, done: false, found: [] }, loveTap: { progress: 0, done: false }, thraskWin: { progress: 0, done: false },
    salvageTags: { progress: 0, done: false, found: [] }, crownEye: { progress: 0, done: false }, inTheShade: { progress: 0, done: false }, forgeWin: { progress: 0, done: false },
    sisterCores: { progress: 0, done: false, found: [] }, gunShy: { progress: 0, done: false }, carrierWave: { progress: 0, done: false }, choirMaster: { progress: 0, done: false },
    salesLedger: { progress: 0, done: false, found: [] }, underTheHook: { progress: 0, done: false }, exhaustRider: { progress: 0, done: false }, launchWindow: { progress: 0, done: false }, yardsWin: { progress: 0, done: false },
    fireOrder: { progress: 0, done: false, found: [] }, relicHunter: { progress: 0, done: false }, heartbeat: { progress: 0, done: false }, gravityWell: { progress: 0, done: false }, veilChampion: { progress: 0, done: false },
    dangerClose: { progress: 0, done: false },
    siegeWin: { progress: 0, done: false },
    coreCrates: { progress: 0, done: false, found: [] },
    biteProof: { progress: 0, done: false },
    oreBreaker: { progress: 0, done: false },
    beltWin: { progress: 0, done: false },
    archiveDrives: { progress: 0, done: false, found: [] },
    doorman: { progress: 0, done: false },
    deadCentre: { progress: 0, done: false },
    corvaneWin: { progress: 0, done: false },
    grandTour: { progress: 0, done: false, found: [] },
    podiumTour: { progress: 0, done: false, found: [] },
    tenForTen: { progress: 0, done: false, found: [] },
    everyHull: { progress: 0, done: false, found: [] },
    untouchable: { progress: 0, done: false },
    recordKeeper: { progress: 0, done: false },
    closeShaves: { progress: 0, done: false },
    salvageBaron: { progress: 0, done: false },
    wasterLegend: { progress: 0, done: false },
  },
  campaign: { introSeen: false, entered: [], done: [], logs: [], unread: [], faction: null, ships: ['scrap'], ship: 'scrap', scenes: [] },
  bestLaps: {},
  bestRaces: {},
  lastRacer: 'vex',
  lastTrack: 'track01',
  quickMode: 'race',
  grandPrix: { run: null, flown: 0, won: 0 },
  stats: { races: 0, wins: 0, podiums: 0, debrisHits: 0 },
  settings: defaultSettings(),
  tips: [],
  net: { name: '', racer: 'vex', server: '', races: 0, wins: 0, gps: 0, gpWins: 0 },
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
    const owned = noMarks();
    for (const p of r.parts as string[]) {
      const [cat, tier] = String(p).split(':');
      if (cat in owned) owned[cat as PartCategory] = Math.max(owned[cat as PartCategory], Number(tier) || 0);
    }
    r.owned = owned;
    delete r.parts;
  }
  // v2 called accomplishments "missions" (campaign missions are something else since v3)
  if (r.missions && !r.accomplishments) { r.accomplishments = r.missions; delete r.missions; }
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x: unknown): x is string => typeof x === 'string') : []);
  const c = (r.campaign ?? {}) as Record<string, unknown>;
  const out: SaveData = {
    ...base,
    ...r,
    version: SAVE_VERSION,
    credits: Number.isFinite(r.credits) ? Math.max(0, Math.floor(r.credits)) : base.credits,
    owned: base.owned,
    specials: Array.isArray(r.specials) ? r.specials.filter((x: unknown) => typeof x === 'string') : [],
    accomplishments: { ...base.accomplishments, ...(r.accomplishments ?? {}) },
    campaign: migrateCampaign(c, strings, Number(r.version) || 0),
    bestLaps: { ...(r.bestLaps ?? {}) },
    bestRaces: { ...(r.bestRaces ?? {}) },
    stats: { ...base.stats, ...(r.stats ?? {}) },
    settings: { ...base.settings, ...(r.settings ?? {}) },
    tips: strings(r.tips),
    net: migrateNet(r.net, base.net),
  };
  // saves from before the career accomplishments: start them from what the pilot has already done (a best lap on a
  // track for Grand Tour, a track's win accomplishment for Ten for Ten and Podium Regular); they pay out after the next race
  const acc = out.accomplishments;
  const backfill = (id: AccomplishmentId, tracks: string[]) => {
    const p = acc[id] = { ...acc[id] };
    if (p.done || (p.found?.length ?? 0) > 0 || !tracks.length) return;
    p.found = [...new Set(tracks)]; p.progress = p.found.length;
  };
  backfill('grandTour', Object.keys(out.bestLaps));
  const won = Object.entries(WIN_ACCOMPLISHMENTS).filter(([, id]) => acc[id]?.done).map(([t]) => t);
  backfill('tenForTen', won); backfill('podiumTour', won);
  // saves before v8 had three tiers per part line (+1, +2, +3); now ten marks of +0.4: keep at least the stats they had
  const V8_MARK = [0, 3, 5, 8], version = Number(r.version) || 0;
  const marks = (from: unknown): Marks => {
    const m = noMarks(), f = (from && typeof from === 'object' ? from : {}) as Record<string, unknown>;
    for (const cat of Object.keys(m) as PartCategory[]) {
      const t = Math.max(0, Math.floor(Number(f[cat]) || 0));
      m[cat] = Math.min(PART_MARKS, version < 8 ? V8_MARK[Math.min(3, t)] : t);
    }
    return m;
  };
  // v9: every ship has parts of its own. The one set that fitted them all stays on the ship you fly in the campaign, and
  // the others start from stock.
  if (version < 9) out.owned = { ...stockShips(), [out.campaign.ship]: marks(r.owned) };
  else out.owned = Object.fromEntries(HULLS.map(k => [k, marks(r.owned?.[k])])) as SaveData['owned'];
  // v10: parts work in the campaign only. What was fitted to a ship you don't have there (for Quick Races) is refunded in full.
  for (const k of HULLS) if (!out.campaign.ships.includes(k)) { out.credits += marksPrice(out.owned[k]); out.owned[k] = noMarks(); }
  delete (out as { lastShip?: unknown }).lastShip; // (v9: which ship the Garage opened on)
  // saves from before race speed existed fly at the new default (standard); anything unknown does too
  if (!RACE_SPEEDS.some(x => x.value === out.settings.raceSpeed)) out.settings.raceSpeed = base.settings.raceSpeed;
  out.settings.cornerCalls = out.settings.cornerCalls !== false;
  out.settings.vibration = out.settings.vibration !== false;
  out.settings.raceIntro = out.settings.raceIntro !== false;
  out.settings.crashCam = out.settings.crashCam !== false; // (new in 1.34.0: on)
  if (!['easy', 'normal', 'hard'].includes(out.settings.difficulty)) out.settings.difficulty = 'normal';
  // saves from before the accessibility options get the defaults; anything broken in them does too
  out.settings.bindings = sanitizeBindings(out.settings.bindings);
  out.settings.reduceFlashing = out.settings.reduceFlashing === true;
  out.settings.colourSignals = out.settings.colourSignals === true;
  if (!TEXT_SCALES.some(x => x.value === out.settings.textScale)) out.settings.textScale = 1;
  // saves from before ghosts show them in Time Trials
  if (!GHOST_SETTINGS.some(x => x.value === out.settings.ghost)) out.settings.ghost = 'trial';
  out.settings.training = out.settings.training === true; // (new in 1.52.0: off)
  // (new in 1.51.0)
  if (out.settings.voiceMode !== 'hold') out.settings.voiceMode = 'open';
  if (typeof out.settings.voiceMic !== 'string' || out.settings.voiceMic.length > 200) out.settings.voiceMic = '';
  out.settings.voiceDuck = out.settings.voiceDuck !== false;
  // (new in 1.47.0: saves from before it get the default)
  if (!Object.hasOwn(FLIGHT_HELP, out.settings.flightHelp)) out.settings.flightHelp = 'full';
  if (out.quickMode !== 'trial' && out.quickMode !== 'gp') out.quickMode = 'race';
  // (new in 1.40.0; one that doesn't add up is dropped)
  out.grandPrix = { run: cleanGpRun(r.grandPrix?.run), flown: count(r.grandPrix?.flown), won: count(r.grandPrix?.won) };
  // graphics: an unknown preset is medium; the scale in 10 % steps from 50 to 130 %; saves from before automatic
  // resolution get it if they never moved the scale off 100 %, and keep the scale they chose if they did
  if (!QUALITIES.includes(out.settings.quality)) out.settings.quality = 'medium';
  const rs = Number(out.settings.resolutionScale);
  out.settings.resolutionScale = Number.isFinite(rs) ? Math.min(RES_FIXED_MAX, Math.max(0.5, Math.round(rs * 10) / 10)) : 1;
  const ar = (r.settings as Partial<Settings> | undefined)?.autoResolution;
  out.settings.autoResolution = typeof ar === 'boolean' ? ar : out.settings.resolutionScale === 1;
  return out;
}

const count = (x: unknown) => (Number.isFinite(x) ? Math.max(0, Math.floor(x as number)) : 0);

function migrateNet(v: unknown, base: SaveData['net']): SaveData['net'] {
  const n = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const str = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');
  return { name: str(n.name, 16), racer: str(n.racer, 16) || base.racer, server: str(n.server, 200), races: count(n.races), wins: count(n.wins), gps: count(n.gps), gpWins: count(n.gpWins) };
}

/**
 * v4 added factions and ships; older campaigns pick a faction next time and own just the Scrapper.
 * v5 moved the Iron Hauler's trial to the Ashfall Belt (c2-tow is now the Tow Line): a v4 pilot who passed the old
 * trial keeps the right to buy her (HAULER_V4_TRIAL), and circuit cut-scenes are remembered in `scenes`.
 * v6 moved the Pink Phantom's trial to Corvane Station (c3-phantom is now Wing Check): a v5 pilot who passed the old
 * trial keeps the right to buy her (PHANTOM_V5_TRIAL), at the new price.
 */
function migrateCampaign(c: Record<string, unknown>, strings: (v: unknown) => string[], version: number): CampaignSave {
  const ships = strings(c.ships).filter((k): k is ShipKind => SHIP_KINDS.includes(k as ShipKind));
  if (!ships.includes('scrap')) ships.unshift('scrap');
  const ship = ships.includes(c.ship as ShipKind) ? c.ship as ShipKind : 'scrap';
  const faction = FACTION_IDS.includes(c.faction as FactionId) ? c.faction as FactionId : null;
  const done = strings(c.done);
  if (version < 5 && done.includes('c2-tow') && !done.includes(HAULER_V4_TRIAL)) done.push(HAULER_V4_TRIAL);
  if (version < 6 && done.includes('c3-phantom') && !done.includes(PHANTOM_V5_TRIAL)) done.push(PHANTOM_V5_TRIAL);
  if (version < 7 && done.includes('c3-odds') && !done.includes(DRONE_V6_TRIAL)) done.push(DRONE_V6_TRIAL);
  return { introSeen: c.introSeen === true, entered: strings(c.entered), done, logs: strings(c.logs), unread: strings(c.unread), faction, ships: [...new Set(ships)], ship, scenes: strings(c.scenes) };
}

export const serialize = (s: SaveData) => JSON.stringify(s);
export function deserialize(text: string | null): SaveData {
  if (!text) return defaultSave();
  try { return migrate(JSON.parse(text)); } catch { return defaultSave(); }
}

/** a save file's text (Settings › Save data › Import), if it is one: a JSON object with a numeric version and credits */
export function parseSave(text: string): SaveData | null {
  try {
    const raw = JSON.parse(text) as Record<string, unknown>;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || typeof raw.version !== 'number' || typeof raw.credits !== 'number') return null;
    return deserialize(text);
  } catch { return null; }
}
