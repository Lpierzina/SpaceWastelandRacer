// The multiplayer wire protocol, shared with the SpaceWasters server (github.com/Lpierzina/SpaceWastersServer,
// docs/PROTOCOL.md there). Every message is one JSON text frame { t: type, ...fields }.
import type { Ship } from '../game/race';
import type { Difficulty } from '../game/difficulty';
import type { Marks, PartCategory } from '../data/parts';
import type { VoiceSignal } from './voice';

/** must be one the server accepts (it takes 1 and 2); otherwise it refuses with error "version". 2: bots */
export const PROTOCOL_VERSION = 2;
/** the hosted server; `?server=` in the page address or Multiplayer › Server overrides it */
export const DEFAULT_SERVER = 'wss://spacewastersserver.shadw.app';
/** how far behind the live state other players' ships are drawn, so there are always two snapshots to blend */
export const INTERP_DELAY_MS = 130;
/** ship states sent per second */
export const SEND_HZ = 20;
/** colours by room slot (0–7): a player keeps theirs for as long as they stay in the room */
export const SLOT_COLORS = ['#3ff0ff', '#ff4fb0', '#ffd04a', '#7dff6a', '#ff8a3a', '#b98bff', '#ff5a5a', '#f2f2f2'];
export const NAME_MAX = 16;
/** bots a host can ask for (a room holds 8 racers, the host included) */
export const BOT_MAX = 7;
/** bot skill: the same three levels as the game's own difficulty */
export type BotLevel = Difficulty;

/** state flags (`f`) */
export const FLAG = { boost: 1, wrecked: 2, phasing: 4, ramming: 8, jammed: 16, finished: 32, towing: 64,
  /** a burst of speed from an ability: a bomb just dropped, a reserve bottle cracked (1.39.0) */
  surge: 128,
  /** its boost is its Reserves (1.43.0; an older game sees a boost), and the spin of a trick */
  reserves: 256, trick: 512 } as const;

/** a racer in a room: a player, or a bot (`bot`) the host's game flies */
export interface NetPlayer { id: string; name: string; racer: string; slot: number; ready: boolean; bot?: boolean;
  /** in the room's voice chat (1.51.0): a number that is new each time they join it, and whether their microphone is on */
  voice?: number; mic?: boolean }
/** `shop`: between two races of a Grand Prix */
export type RoomPhase = 'lobby' | 'countdown' | 'racing' | 'shop';
/** one race, or a Grand Prix: five with the same racers, points as in Formula 1, and parts bought with the money won */
export type RoomFormat = 'race' | 'gp';
/** a racer's line in a Grand Prix's standings; `places`: in each race so far (0: too far behind to count); `gone`: they left; `color`: their own (against the AI), not their seat's */
export interface GpRow { id: string; name: string; racer: string; slot: number; color?: string; points: number; money: number; flash: number; marks: Marks; places: number[]; bot?: boolean; gone?: boolean }
/** a Grand Prix: the race being flown, or the last one flown (from 1; 0 before the first), its tracks, and the standings, best first */
export interface NetGp { race: number; races: number; tracks: string[]; table: GpRow[];
  /** in the shop, on the server's clock: when the next race starts whoever is ready (missing: you're the only player, take your time) */
  shopEndsAt?: number }
/** the server's Grand Prix rules, sent with its welcome (an older server sends none, and can't run one) */
export interface GpRules { races: number; points: number[]; prizes: number[]; prices: Record<PartCategory, number[]>;
  /** credits for each flashy move, the most of each that pay in a race, and the bonuses for a race's flashiest driver, the second and the third (`prizes`: the podium's) */
  flash: Moves; flashMax: Moves; stars: number[];
  /** points for the fastest lap of a race, and credits for whoever has the fewest points after it */
  lapPoints: number; underdog: number }
/** the rules as they come: a server from before 1.4.0 rewards the one flashiest driver, no tricks, no fastest lap and no underdog */
export type SentGpRules = Omit<GpRules, 'flash' | 'flashMax' | 'stars' | 'lapPoints' | 'underdog'> & Partial<Pick<GpRules, 'stars' | 'lapPoints' | 'underdog'>>
  & { flash: Partial<Moves>; flashMax: Partial<Moves>; flashiest?: number };
export const fullRules = (r: SentGpRules): GpRules => {
  const none: Moves = { near: 0, chain: 0, trick: 0, pass: 0, blown: 0, wreck: 0 };
  return { races: r.races, points: r.points, prizes: r.prizes, prices: r.prices, flash: { ...none, ...r.flash }, flashMax: { ...none, ...r.flashMax },
    stars: r.stars ?? (r.flashiest ? [r.flashiest] : []), lapPoints: r.lapPoints ?? 0, underdog: r.underdog ?? 0 };
};
/** flashy flying in a Grand Prix: near misses (`chain`: from the FLASH_CHAIN-th in a row), tricks, overtakes, blowing up, wrecking a rival */
export type Move = 'near' | 'chain' | 'trick' | 'pass' | 'blown' | 'wreck';
export type Moves = Record<Move, number>;
export const FLASH_CHAIN = 3;
/** `bots`, `botLevel`: what the host asked for (the bots that fit are in `players`); `gp` when `format` is a Grand Prix */
export interface NetRoom { code: string; public: boolean; host: string; phase: RoomPhase; track: string; race: number; players: NetPlayer[]; bots?: number; botLevel?: BotLevel; format?: RoomFormat; gp?: NetGp }
/** one ship's state on the wire: progress, cross-section position, yaw, pitch, speed, laps, hull 0–1, flags */
export interface StateData { p: number; x: number; y: number; yw: number; pt: number; v: number; l: number; h: number; f: number }
export interface NetState extends StateData { id: string; k: number }
export interface ResultEntry { id: string; name: string; racer: string; place: number; time: number | null; bot?: boolean;
  /** a Grand Prix race: what the place earned (with the points for the race's `fastest` lap, if it was theirs) */
  points?: number; prize?: number;
  /** ... their quickest lap, seconds (missing: none flown) */
  lap?: number; fastest?: boolean;
  /** ... credits for flashy flying (`star`: 1 to 3, the race's flashiest drivers, whose bonuses are in it; an older server marks the `flashiest` only), and what they did for them */
  flash?: number; star?: number; flashiest?: boolean; moves?: Moves;
  /** ... credits for having the fewest points in the standings after it */
  underdog?: number }

export type ServerMsg =
  | { t: 'welcome'; id: string; name: string; v: number; s: number; tracks: string[]; racers: string[]; roomSize: number; gp?: SentGpRules; voice?: { ice: RTCIceServer[] } }
  /** voice chat: from another player's game, to connect to it (net/voice.ts) */
  | { t: 'voice'; from: string; n: number; d: VoiceSignal }
  | { t: 'pong'; c: number; s: number }
  | { t: 'room'; room: NetRoom | null }
  | { t: 'left'; id: string }
  | { t: 'start'; race: number; track: string; startAt: number; s: number; grid: string[]; room: NetRoom }
  | { t: 'states'; s: number; race: number; p: NetState[] }
  /** `to`: the effect hit a bot this game flies (the host's game only) */
  /** Grand Prix: a rival blew up, and it was your doing */
  | { t: 'flash'; race: number; k: 'wreck'; who: string }
  | { t: 'fx'; kind: 'emp' | 'ram' | 'bomb' | 'bombhit'; from: string; a: number; b: number; c?: number; to?: string }
  | { t: 'finished'; id: string; time: number; place: number }
  | { t: 'results'; race: number; track: string; results: ResultEntry[]; gp?: NetGp & { final: boolean } }
  | { t: 'error'; code: string; msg: string };

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** what this game says about its own ship, 20 times a second */
export function encodeState(sh: Ship): StateData {
  let f = 0;
  if (sh.boosting) f |= FLAG.boost;
  if (sh.onReserves) f |= FLAG.reserves;
  if (sh.trickT > 0) f |= FLAG.trick;
  if (sh.respawn > 0) f |= FLAG.wrecked;
  if (sh.phasing) f |= FLAG.phasing;
  if (sh.ramming) f |= FLAG.ramming;
  if (sh.jammed > 0) f |= FLAG.jammed;
  if (sh.finished) f |= FLAG.finished;
  if (sh.abilityT > 0 && (sh.hookTarget || sh.hookAnchor)) f |= FLAG.towing;
  if (sh.abilityT > 0 && (sh.ability === 'bombDrop' || sh.ability === 'juiceUp')) f |= FLAG.surge;
  return { p: r1(sh.progress), x: r1(sh.x), y: r1(sh.y), yw: r3(sh.yaw), pt: r3(sh.pitch), v: r1(sh.v), l: sh.lap, h: r3(sh.hullFrac), f };
}

/** a player name as the server will keep it: letters, digits, space, . _ - */
export function cleanName(v: string): string {
  return v.replace(/[^A-Za-z0-9 ._-]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
}

/**
 * The server address to use: `?server=` in the page address, else the one saved in Multiplayer › Server, else the hosted
 * one. A bare host gets wss:// (ws:// for localhost); http(s):// becomes ws(s)://.
 */
export function serverUrl(saved: string, search = ''): string {
  const fromPage = new URLSearchParams(search).get('server');
  return normalizeServer(fromPage || saved) || DEFAULT_SERVER;
}
export function normalizeServer(v: string): string {
  let s = v.trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) s = s.replace(/^http/i, 'ws');
  if (!/^wss?:\/\//i.test(s)) s = (/^(localhost|127\.|\[::1\])/i.test(s) ? 'ws://' : 'wss://') + s;
  return s.replace(/\/+$/, '');
}
