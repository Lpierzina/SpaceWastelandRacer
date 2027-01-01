import { GP_GRID, GP_RULES, gpRow, type GpRun } from '../data/grandPrix';
import { PART_LINES, type PartCategory } from '../data/parts';
import { QUICK_RACERS, type RacerDef, type ShipKind } from '../data/racers';
import { RIVALS, anyRacer } from '../data/rivals';
import { TRACKS } from '../data/tracks';
import type { GpRow, GpRules, Move, Moves, NetGp, NetPlayer, NetRoom, ResultEntry, ServerMsg } from '../net/protocol';
import { inHull } from './campaign';

/** What the Grand Prix screens need of whoever runs it: a room's server (net/session.ts), or the game itself (SoloGp). */
export interface GpSession {
  /** flown against the AI, no room: it waits for you, and is kept in the save */
  readonly solo?: boolean;
  readonly me: string;
  readonly isHost: boolean;
  readonly rules: GpRules | null;
  readonly room: Pick<NetRoom, 'track' | 'players' | 'gp'> | null;
  readonly myRow: GpRow | null;
  readonly myPlayer: NetPlayer | null;
  readonly net: { serverNow(): number };
  /** the tracks to pick from (missing: all of them) */
  readonly trackIds?: readonly string[];
  setGpTracks(tracks: string[]): void;
  setReady(ready: boolean): void;
  buy(part: PartCategory): void;
}

const ALL_TRACKS: readonly string[] = TRACKS.map(t => t.id);
/** left and right through the track list */
export const nextTrack = (id: string, d: number, from = ALL_TRACKS) => from[(Math.max(0, from.indexOf(id)) + d + from.length) % from.length];
/** `n` tracks in a random order: all different while there are enough, and never the same one twice running */
export function shuffled(n: number, random = Math.random, from = ALL_TRACKS): string[] {
  const out: string[] = []; let left = [...from];
  while (out.length < n && from.length) {
    if (!left.length) left = from.length > 1 ? from.filter(t => t !== out[out.length - 1]) : [...from];
    out.push(left.splice(Math.floor(random() * left.length), 1)[0]);
  }
  return out;
}

export const noMoves = (): Moves => ({ near: 0, chain: 0, trick: 0, pass: 0, blown: 0, wreck: 0 });
/** what a racer's moves are worth */
export const flashOf = (m: Moves) => (Object.keys(GP_RULES.flash) as Move[]).reduce((n, k) => n + GP_RULES.flash[k] * m[k], 0);

/** the standings: points, then the most wins, second places and so on (as in Formula 1), then the last race's result */
export function standings(rows: GpRow[]): GpRow[] {
  const count = (r: GpRow, place: number) => r.places.filter(p => p === place).length;
  const last = (r: GpRow) => r.places[r.places.length - 1] || Infinity;
  return [...rows].sort((a, b) => {
    if (a.points !== b.points) return b.points - a.points;
    for (let p = 1; p <= rows.length; p++) { const d = count(b, p) - count(a, p); if (d) return d; }
    return (last(a) === last(b) ? 0 : last(a) - last(b)) || a.slot - b.slot;
  });
}

/** how keen a rival is on each line of parts (as the server's bots) */
const TASTE: Record<PartCategory, number> = { engine: 4, thrusters: 2, armor: 2, boost: 3, nanites: 1 };

/**
 * A Grand Prix against the AI, by the online one's rules: five races with the same rivals, Formula 1 points for places
 * and some for the fastest lap, credits for flashy flying to spend on parts between the races, all of it gone at the end. The rules and the sums only:
 * main.ts flies the races and the screens are the online ones (ui/gpScreens.ts).
 */
export class SoloGp implements GpSession {
  readonly solo = true;
  readonly isHost = true;
  readonly rules = GP_RULES;
  readonly net = { serverNow: () => Date.now() };
  /** the one under way (null: none, or one being set up) */
  run: GpRun | null = null;
  /** the tracks picked for the next one */
  tracks: string[];
  /** your racer: kept after the last race, for the podium */
  me = '';
  /** the race on the track: who has done what */
  private moves = new Map<string, Moves>();
  /** the run has changed: write it to the save */
  onSave: () => void = () => {};
  /** something on screen has changed */
  onRoom: () => void = () => {};
  /** on to the next race */
  onStart: () => void = () => {};

  constructor(public trackIds: readonly string[] = ALL_TRACKS, private random = Math.random) { this.tracks = shuffled(GP_RULES.races, random, trackIds); }

  /** the tracks to pick from have changed (the full game was unlocked): fresh picks for the next one. One under way stays as it is */
  setTracks(ids: readonly string[] = ALL_TRACKS) { if (ids === this.trackIds) return; this.trackIds = ids; this.tracks = shuffled(GP_RULES.races, this.random, ids); }

  /** carry on with one from the save (null: none to carry on with) */
  load(run: GpRun | null) { this.run = run; if (run) this.me = run.me; }

  /** a new one on the tracks picked, against the other five racers and two more pilots from the championship */
  begin(racerId: string) {
    const others = [...RIVALS], field = QUICK_RACERS.map(r => r.id).filter(id => id !== racerId);
    while (field.length < GP_GRID - 1) field.push(others.splice(Math.floor(this.random() * others.length), 1)[0].id);
    this.run = { tracks: [...this.tracks], race: 0, me: racerId, rows: [racerId, ...field].map(gpRow) };
    this.me = racerId;
    this.onSave();
  }

  /** the track of the race to fly next */
  get track() { return this.run ? this.run.tracks[Math.min(this.run.race, this.run.tracks.length - 1)] : this.tracks[0]; }
  get room() {
    const gp: NetGp = this.run ? this.view(this.run) : { race: 0, races: this.tracks.length, tracks: this.tracks, table: [] };
    return { track: this.track, players: this.myPlayer ? [this.myPlayer] : [], gp };
  }
  get myRow() { return this.run?.rows.find(r => r.id === this.me) ?? null; }
  get myPlayer(): NetPlayer | null { const r = this.myRow; return r && { id: r.id, name: r.name, racer: r.racer, slot: r.slot, ready: false }; }
  private view(run: GpRun): NetGp { return { race: run.race, races: run.tracks.length, tracks: run.tracks, table: standings(run.rows) }; }

  setGpTracks(tracks: string[]) { this.tracks = [...tracks]; this.onRoom(); }
  setReady(ready: boolean) { if (ready && this.run) this.onStart(); }
  buy(part: PartCategory) { const r = this.myRow; if (r && this.fit(r, part)) { this.onSave(); this.onRoom(); } }
  /** the next mark of a line, if the money is there */
  private fit(r: GpRow, part: PartCategory): boolean {
    const price = GP_RULES.prices[part][r.marks[part]];
    if (price === undefined || price > r.money) return false;
    r.money -= price; r.marks[part]++;
    return true;
  }
  /** the rivals spend what they have won, each on what they fancy */
  private rivalsShop(run: GpRun) {
    for (const r of run.rows) {
      if (r.id === run.me) continue;
      for (;;) {
        const can = PART_LINES.map(l => l.category).filter(c => GP_RULES.prices[c][r.marks[c]] <= r.money);
        if (!can.length) break;
        let k = this.random() * can.reduce((a, c) => a + TASTE[c], 0);
        this.fit(r, can.find(c => (k -= TASTE[c]) < 0) ?? can[0]);
      }
    }
  }

  /**
   * The race's grid (or the same one again, on a restart): everyone in a fresh order, as online, with the parts they
   * have. `hull`: the track's hull rule (Thrask Minor); parts go with the pilot.
   */
  grid(hull?: ShipKind): RacerDef[] {
    const left = [...this.run!.rows], out: RacerDef[] = [];
    this.moves.clear();
    while (left.length) {
      const r = left.splice(Math.floor(this.random() * left.length), 1)[0], d = anyRacer(r.racer)!;
      out.push({ ...(hull ? inHull(d, hull) : d), marks: { ...r.marks } });
      this.moves.set(r.id, noMoves());
    }
    return out;
  }

  /** a flashy move in the race on the track; false if it doesn't pay (the most of that kind for one race already has) */
  move(id: string, k: Move): boolean {
    const m = this.moves.get(id);
    if (!m || m[k] >= GP_RULES.flashMax[k]) return false;
    m[k]++;
    return true;
  }

  /** the race is over, `order` first to last (`lap`: their fastest): points and credits for everyone, the rivals' shopping, and what the results screen shows */
  finish(order: { id: string; time: number; lap?: number }[]): Extract<ServerMsg, { t: 'results' }> {
    const run = this.run!, track = this.track;
    const results: ResultEntry[] = order.map((o, i) => {
      const row = run.rows.find(r => r.id === o.id)!, moves = this.moves.get(o.id) ?? noMoves();
      return { id: o.id, name: row.name, racer: row.racer, place: i + 1, time: o.time, points: GP_RULES.points[i] ?? 0, prize: GP_RULES.prizes[i] ?? 0, flash: flashOf(moves), moves: { ...moves }, ...(o.lap ? { lap: o.lap } : {}) };
    });
    // level on flash, or on a lap time: whoever finished ahead (a sort keeps the order of equals)
    results.filter(r => r.flash).sort((a, b) => b.flash! - a.flash!).slice(0, GP_RULES.stars.length).forEach((r, i) => { r.flash! += GP_RULES.stars[i]; r.star = i + 1; });
    const quick = results.reduce<ResultEntry | null>((a, r) => ((r.lap ?? Infinity) < (a?.lap ?? Infinity) ? r : a), null);
    if (quick) { quick.fastest = true; quick.points! += GP_RULES.lapPoints; }
    for (const r of results) {
      const row = run.rows.find(x => x.id === r.id)!;
      row.points += r.points!; row.flash += r.flash!; row.money += r.prize! + r.flash!; row.places.push(r.place);
    }
    // the foot of the standings, with this race counted in
    const table = standings(run.rows), last = table[table.length - 1];
    results.find(r => r.id === last.id)!.underdog = GP_RULES.underdog; last.money += GP_RULES.underdog;
    run.race++;
    const final = run.race >= run.tracks.length;
    if (!final) this.rivalsShop(run);
    const view = this.view(run);
    const gp = { ...view, table: view.table.map(r => ({ ...r, marks: { ...r.marks }, places: [...r.places] })), final };
    if (final) this.run = null; // (the points, the credits and the parts go with it)
    this.onSave();
    return { t: 'results', race: gp.race, track, results, gp };
  }
}
