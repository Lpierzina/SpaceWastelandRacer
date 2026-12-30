import { PART_LINES, PART_MARKS, noMarks, type PartCategory } from './parts';
import { QUICK_RACERS } from './racers';
import { anyRacer } from './rivals';
import { TRACKS } from './tracks';
import type { GpRow, GpRules } from '../net/protocol';

/**
 * The Grand Prix's rules as the game runs them itself (Quick Race › Grand Prix, game/grandPrix.ts). Online they come from
 * the server with its welcome, and are the same: SpaceWastersServer src/grandprix.mjs. Change both together.
 */
export const GP_RULES: GpRules = {
  races: 5,
  /** Formula 1's points for 1st, 2nd, … and some for the fastest lap of the race: nothing else scores */
  points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
  lapPoints: 3,
  /** the podium's credits */
  prizes: [1500, 1000, 500],
  /** credits for whoever is last in the standings after a race */
  underdog: 1000,
  /** parts cost what they do in the Garage */
  prices: Object.fromEntries(PART_LINES.map(l => [l.category, l.tiers.map(t => t.price)])) as Record<PartCategory, number[]>,
  flash: { near: 100, chain: 200, trick: 50, pass: 200, blown: 500, wreck: 1000 },
  flashMax: { near: 200, chain: 200, trick: 200, pass: 80, blown: 3, wreck: 20 },
  /** and on top, for the race's flashiest driver, the second and the third */
  stars: [3500, 1500, 500],
};
/** racers in a single-player Grand Prix, you included: a full room's worth */
export const GP_GRID = 8;

/** a Grand Prix flown against the AI: kept in the save between its races. Everyone's `id` is their racer id */
export interface GpRun {
  tracks: string[];
  /** races flown so far */
  race: number;
  /** your racer */
  me: string;
  rows: GpRow[];
}

/** a racer's line before the first race */
export function gpRow(racerId: string, slot: number): GpRow {
  const r = anyRacer(racerId)!;
  return { id: r.id, name: r.name, racer: r.id, slot, color: r.color, points: 0, money: 0, flash: 0, marks: noMarks(), places: [] };
}

/** a Grand Prix read back from a save: null if anything in it doesn't add up */
export function cleanGpRun(v: unknown): GpRun | null {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<GpRun>;
  const count = (x: unknown, max = 1e7): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= max;
  const { tracks, race, me, rows } = o;
  if (!Array.isArray(tracks) || tracks.length !== GP_RULES.races || !tracks.every(id => TRACKS.some(t => t.id === id))) return null;
  if (!count(race, GP_RULES.races - 1) || !Array.isArray(rows) || rows.length < 2 || rows.length > GP_GRID) return null;
  const out: GpRow[] = [];
  for (const [i, r] of rows.entries()) {
    if (!r || typeof r !== 'object' || !anyRacer(r.racer) || out.some(x => x.racer === r.racer)) return null;
    if (!count(r.points) || !count(r.money) || !count(r.flash)) return null;
    if (!Array.isArray(r.places) || r.places.length !== race || !r.places.every(p => count(p, GP_GRID))) return null;
    const row = gpRow(r.racer, i);
    for (const c of Object.keys(row.marks) as PartCategory[]) { const n = r.marks?.[c]; if (!count(n, PART_MARKS)) return null; row.marks[c] = n; }
    out.push({ ...row, points: r.points, money: r.money, flash: r.flash, places: [...r.places] });
  }
  if (!QUICK_RACERS.some(r => r.id === me) || !out.some(r => r.racer === me)) return null;
  return { tracks: [...tracks], race, me: me!, rows: out };
}
