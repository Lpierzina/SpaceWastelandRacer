import { PART_LINES, PART_MARKS, type Marks, type PartCategory, type PartTier } from '../data/parts';
import type { ShipKind } from '../data/racers';
import { CIRCUITS } from '../data/campaign';
import { PRIZES } from '../data/prizes';
import { stockShips, type SaveData } from '../core/save';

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

/** the next mark of a part line for one of your ships (null: fully upgraded) */
export function nextTier(save: Pick<SaveData, 'owned'>, ship: ShipKind, cat: PartCategory): PartTier | null {
  const line = PART_LINES.find(l => l.category === cat)!;
  return line.tiers[save.owned[ship][cat]] ?? null;
}

export type BuyResult = { ok: true; save: SaveData; part: PartTier } | { ok: false; reason: 'maxed' | 'stock' | 'credits' };

/** a ship's parts changed (a new save object) */
export const fitted = (save: SaveData, ship: ShipKind, marks: Marks): SaveData => ({ ...save, owned: { ...save.owned, [ship]: marks } });

/** Buy the next mark of a part line for one ship (it fits no other), if it is in stock. Returns a new save object; the input is not modified. */
export function buyNext(save: SaveData, ship: ShipKind, cat: PartCategory): BuyResult {
  const t = nextTier(save, ship, cat);
  if (!t) return { ok: false, reason: 'maxed' };
  if (t.tier > partStock(save)) return { ok: false, reason: 'stock' };
  if (save.credits < t.price) return { ok: false, reason: 'credits' };
  return { ok: true, part: t, save: fitted({ ...save, credits: save.credits - t.price }, ship, { ...save.owned[ship], [cat]: t.tier }) };
}

/** Every ship back to stock (no marks). Credits, ships, specials and the campaign are kept; nothing is refunded. */
export const resetParts = (save: SaveData): SaveData => ({ ...save, owned: stockShips() });

/** prize money for a place; `purse` multiplies it (a track's TrackDef.purse: Thrask Minor pays the most) */
export const prizeFor = (place: number, purse = 1): number => Math.round((PRIZES[place - 1] ?? PRIZES[PRIZES.length - 1]) * purse);

/** Cash paid instead of a free part install when that part line is already maxed out. */
export const MAXED_PART_CREDITS = 6000;

/**
 * The ship free parts go on (missions, accomplishments, the forge): the one you flew in the campaign. After a mission
 * flown on loan, in a ship that isn't yours, or a Quick Race (where parts do nothing), they go on your campaign ship.
 */
export const fitsTo = (save: Pick<SaveData, 'campaign'>, flown: ShipKind, mission: boolean): ShipKind =>
  (mission && save.campaign.ships.includes(flown) ? flown : save.campaign.ship);

/**
 * Install the next mark of each part line given, free (rewards paid in parts). A mark not in stock yet (above `stock`)
 * pays its price in cash instead, so you can buy it when it arrives; a line that is already maxed pays
 * MAXED_PART_CREDITS. Pure: returns the ship's new marks, the names of the parts installed, and the cash paid out.
 */
export function installParts(owned: Marks, cats: PartCategory[], stock = PART_MARKS): { owned: Marks; names: string[]; credits: number } {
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
 * installs two parts, second or third one. The parts go on one ship (`owned`: its marks), to the lines upgraded least
 * among those with a mark in stock (ties in catalogue order); with none, they pay cash (see installParts).
 */
export function forgePrize(owned: Marks, place: number, stock = PART_MARKS): PartCategory[] {
  const n = place === 1 ? 2 : place <= 3 ? 1 : 0, picks: PartCategory[] = [], lvl = { ...owned };
  for (let i = 0; i < n; i++) {
    const open = PART_LINES.filter(l => (lvl[l.category] ?? 0) < Math.min(l.tiers.length, stock));
    const pick = (open.length ? open : PART_LINES).reduce((a, b) => ((lvl[b.category] ?? 0) < (lvl[a.category] ?? 0) ? b : a));
    picks.push(pick.category); lvl[pick.category] = (lvl[pick.category] ?? 0) + 1;
  }
  return picks;
}
