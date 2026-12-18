// The multiplayer wire protocol, shared with the SpaceWasters server (github.com/Lpierzina/SpaceWastersServer,
// docs/PROTOCOL.md there). Every message is one JSON text frame { t: type, ...fields }.
import type { Ship } from '../game/race';
import type { Difficulty } from '../game/difficulty';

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
export const FLAG = { boost: 1, wrecked: 2, phasing: 4, ramming: 8, jammed: 16, finished: 32, towing: 64 } as const;

/** a racer in a room: a player, or a bot (`bot`) the host's game flies */
export interface NetPlayer { id: string; name: string; racer: string; slot: number; ready: boolean; bot?: boolean }
export type RoomPhase = 'lobby' | 'countdown' | 'racing';
/** `bots`, `botLevel`: what the host asked for (the bots that fit are in `players`) */
export interface NetRoom { code: string; public: boolean; host: string; phase: RoomPhase; track: string; race: number; players: NetPlayer[]; bots?: number; botLevel?: BotLevel }
/** one ship's state on the wire: progress, cross-section position, yaw, pitch, speed, laps, hull 0–1, flags */
export interface StateData { p: number; x: number; y: number; yw: number; pt: number; v: number; l: number; h: number; f: number }
export interface NetState extends StateData { id: string; k: number }
export interface ResultEntry { id: string; name: string; racer: string; place: number; time: number | null; bot?: boolean }

export type ServerMsg =
  | { t: 'welcome'; id: string; name: string; v: number; s: number; tracks: string[]; racers: string[]; roomSize: number }
  | { t: 'pong'; c: number; s: number }
  | { t: 'room'; room: NetRoom | null }
  | { t: 'left'; id: string }
  | { t: 'start'; race: number; track: string; startAt: number; s: number; grid: string[]; room: NetRoom }
  | { t: 'states'; s: number; race: number; p: NetState[] }
  /** `to`: the effect hit a bot this game flies (the host's game only) */
  | { t: 'fx'; kind: 'emp' | 'ram'; from: string; a: number; b: number; to?: string }
  | { t: 'finished'; id: string; time: number; place: number }
  | { t: 'results'; race: number; track: string; results: ResultEntry[] }
  | { t: 'error'; code: string; msg: string };

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** what this game says about its own ship, 20 times a second */
export function encodeState(sh: Ship): StateData {
  let f = 0;
  if (sh.boosting) f |= FLAG.boost;
  if (sh.respawn > 0) f |= FLAG.wrecked;
  if (sh.phasing) f |= FLAG.phasing;
  if (sh.ramming) f |= FLAG.ramming;
  if (sh.jammed > 0) f |= FLAG.jammed;
  if (sh.finished) f |= FLAG.finished;
  if (sh.abilityT > 0 && (sh.hookTarget || sh.hookAnchor)) f |= FLAG.towing;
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
