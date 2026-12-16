import { PART_LINES, PART_MARKS, type PartCategory, type PartTier } from '../data/parts';
import { CIRCUITS } from '../data/campaign';
import { PRIZES } from '../data/prizes';
import type { SaveData } from '../core/save';

/** wins that bring the next mark into stock for pilots who race outside the Championship */
export const WINS_PER_MARK = 4;

/**
 * The highest mark the shipyards sell (and the forge or a mission can install): one more with each circuit of the
 * Championship you buy into, or with every WINS_PER_MARK race wins anywhere. Mk I is always in stock.
 */
export function partStock(save: Pick<SaveData, 'campaign' | 'stats'>): number {
  const reach = Math.max(1, ...save.campaign.entered.map(id => CIRCUITS.find(c => c.id === id)?.n ?? 1));
  return Math.min(PART_MARKS, Math.max(reach, 1 + Math.floor((save.stats.wins ?? 0) / WINS_PER_MARK)));
}

export function nextTier(save: Pick<SaveData, 'owned'>, cat: PartCategory): PartTier | null {
  const line = PART_LINES.find(l => l.category === cat)!;
  return line.tiers[save.owned[cat] ?? 0] ?? null;
}

export type BuyResult = { ok: true; save: SaveData; part: PartTier } | { ok: false; reason: 'maxed' | 'stock' | 'credits' };

/** Buy the next mark of a part line, if it is in stock. Returns a new save object; the input is not modified. */
export function buyNext(save: SaveData, cat: PartCategory): BuyResult {
  const t = nextTier(save, cat);
  if (!t) return { ok: false, reason: 'maxed' };
  if (t.tier > partStock(save)) return { ok: false, reason: 'stock' };
  if (save.credits < t.price) return { ok: false, reason: 'credits' };
  return { ok: true, part: t, save: { ...save, credits: save.credits - t.price, owned: { ...save.owned, [cat]: t.tier } } };
}

/** Every part line back to stock (no marks). Credits, ships, specials and the campaign are kept; nothing is refunded. */
export const resetParts = (save: SaveData): SaveData => ({ ...save, owned: Object.fromEntries(PART_LINES.map(l => [l.category, 0])) as SaveData['owned'] });

/** prize money for a place; `purse` multiplies it (a track's TrackDef.purse: Thrask Minor pays the most) */
export const prizeFor = (place: number, purse = 1): number => Math.round((PRIZES[place - 1] ?? PRIZES[PRIZES.length - 1]) * purse);

/** Cash paid instead of a free part install when that part line is already maxed out. */
export const MAXED_PART_CREDITS = 6000;

/**
 * Install the next mark of each part line given, free (rewards paid in parts). A mark not in stock yet (above `stock`)
 * pays its price in cash instead, so you can buy it when it arrives; a line that is already maxed pays
 * MAXED_PART_CREDITS. Pure: returns new `owned`, the names of the parts installed, and the cash paid out.
 */
export function installParts(owned: SaveData['owned'], cats: PartCategory[], stock = PART_MARKS): { owned: SaveData['owned']; names: string[]; credits: number } {
  const out = { ...owned }, names: string[] = [];
  let credits = 0;
  for (const cat of cats) {
    const line = PART_LINES.find(l => l.category === cat)!, t = line.tiers[out[cat] ?? 0];
    if (!t) credits += MAXED_PART_CREDITS;
    else if (t.tier > stock) credits += t.price;
    else { out[cat] = t.tier; names.push(t.name); }
  }
  return { owned: out, names, credits };
}

/**
 * The forge prize (a track with TrackDef.partsPurse: Cinder Crown Forge). The crews pay in what they cut: a win
 * installs two parts, second or third one. The parts go to the lines you have upgraded least among those with a mark
 * in stock (ties in catalogue order); with none, they pay cash (see installParts).
 */
export function forgePrize(owned: SaveData['owned'], place: number, stock = PART_MARKS): PartCategory[] {
  const n = place === 1 ? 2 : place <= 3 ? 1 : 0, picks: PartCategory[] = [], lvl = { ...owned };
  for (let i = 0; i < n; i++) {
    const open = PART_LINES.filter(l => (lvl[l.category] ?? 0) < Math.min(l.tiers.length, stock));
    const pick = (open.length ? open : PART_LINES).reduce((a, b) => ((lvl[b.category] ?? 0) < (lvl[a.category] ?? 0) ? b : a));
    picks.push(pick.category); lvl[pick.category] = (lvl[pick.category] ?? 0) + 1;
  }
  return picks;
}
