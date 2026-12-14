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

/** Cash paid instead of a free part install when that part line is already maxed out. */
export const MAXED_PART_CREDITS = 2500;

/**
 * Install the next tier of each part line given, free (rewards paid in parts). A line that is already maxed pays
 * MAXED_PART_CREDITS instead. Pure: returns new `owned`, the names of the parts installed, and the cash paid out.
 */
export function installParts(owned: SaveData['owned'], cats: PartCategory[]): { owned: SaveData['owned']; names: string[]; credits: number } {
  const out = { ...owned }, names: string[] = [];
  let credits = 0;
  for (const cat of cats) {
    const line = PART_LINES.find(l => l.category === cat)!, t = line.tiers[out[cat] ?? 0];
    if (t) { out[cat] = t.tier; names.push(t.name); } else credits += MAXED_PART_CREDITS;
  }
  return { owned: out, names, credits };
}

/**
 * The forge prize (a track with TrackDef.partsPurse: Cinder Crown Forge). The crews pay in what they cut: a win
 * installs two parts, second or third one. The parts go to the lines you have upgraded least (ties in catalogue order).
 */
export function forgePrize(owned: SaveData['owned'], place: number): PartCategory[] {
  const n = place === 1 ? 2 : place <= 3 ? 1 : 0, picks: PartCategory[] = [], lvl = { ...owned };
  for (let i = 0; i < n; i++) {
    const open = PART_LINES.filter(l => (lvl[l.category] ?? 0) < l.tiers.length);
    const pick = (open.length ? open : PART_LINES).reduce((a, b) => ((lvl[b.category] ?? 0) < (lvl[a.category] ?? 0) ? b : a));
    picks.push(pick.category); lvl[pick.category] = (lvl[pick.category] ?? 0) + 1;
  }
  return picks;
}
