import { PART_LINES, type PartCategory, type PartTier } from '../data/parts';
import { PRIZES } from '../data/prizes';
import type { SaveData } from '../core/save';

export function nextTier(save: SaveData, cat: PartCategory): PartTier | null {
  const line = PART_LINES.find(l => l.category === cat)!;
  return line.tiers[save.owned[cat] ?? 0] ?? null;
}

export type BuyResult = { ok: true; save: SaveData; part: PartTier } | { ok: false; reason: 'maxed' | 'credits' };

/** Buy the next tier of a part line. Returns a new save object; the input is not modified. */
export function buyNext(save: SaveData, cat: PartCategory): BuyResult {
  const t = nextTier(save, cat);
  if (!t) return { ok: false, reason: 'maxed' };
  if (save.credits < t.price) return { ok: false, reason: 'credits' };
  return { ok: true, part: t, save: { ...save, credits: save.credits - t.price, owned: { ...save.owned, [cat]: t.tier } } };
}

/** prize money for a place; `purse` multiplies it (a track's TrackDef.purse: Thrask Minor pays the most) */
export const prizeFor = (place: number, purse = 1): number => Math.round((PRIZES[place - 1] ?? PRIZES[PRIZES.length - 1]) * purse);
