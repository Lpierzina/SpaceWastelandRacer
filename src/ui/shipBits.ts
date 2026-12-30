import { PART_LINES, PART_MARKS, markLabel, marksFitted, type Marks, type PartLine } from '../data/parts';
import { shows } from '../render/shipUpgrades';
import type { ShipKind, Stats } from '../data/racers';
import { shipArt } from '../render/shipMesh';
import type { Showcase, StageSpec } from '../render/showcase';

const STAT_KEYS: [keyof Stats, string][] = [['speed', 'SPEED'], ['armor', 'ARMOR'], ['handling', 'HANDLING'], ['boost', 'BOOST']];
const artCache = new Map<ShipKind, string>();

/** A ship's painted art as an image URL (for menu cards). */
export function shipImg(kind: ShipKind): string {
  let u = artCache.get(kind);
  if (!u) { u = shipArt(kind, 384).toDataURL(); artCache.set(kind, u); }
  return u;
}

/** how much of a ship has been upgraded, in a line: "⚙ 6 of 50 parts fitted" */
export const fittedLine = (m: Marks): string => {
  const n = marksFitted(m), all = PART_LINES.length * PART_MARKS;
  return `<div class="fitted${n ? '' : ' none'}">⚙ ${n ? `${n} of ${all} parts fitted` : 'Stock, no parts fitted'}</div>`;
};

/**
 * A part line for sale (the Garage, and between the races of an online Grand Prix): its ten marks, the next one with what
 * it does, and its price. `stock`: the highest mark for sale; `arrives`: when the next one comes in, if it isn't yet.
 */
export function partRow(line: PartLine, owned: number, money: string, o: { short: boolean; stock?: number; arrives?: string }): string {
  const t = line.tiers[owned], stock = o.stock ?? PART_MARKS, out = !!t && t.tier > stock;
  return `<div><div class="t">${line.label}</div><div class="d">${line.blurb}</div></div>
    <div class="pips marks">${line.tiers.map(p => `<b class="${p.tier <= owned ? 'on' : p.tier <= stock ? '' : 'out'}"></b>`).join('')}</div>
    <div class="d">${t ? `Next: ${markLabel(t.tier)} ${t.name}${t.regen ? ` (${t.regen} hull/s)` : ''}${shows(line.category, t.tier) ? ' <span class="look">NEW LOOK</span>' : ''}${out && o.arrives ? `<br><span class="dim">${o.arrives}</span>` : ''}` : 'Fully upgraded'}${owned ? `<br>Installed: ${markLabel(owned)} ${line.tiers[owned - 1].name}` : ''}</div>
    <div class="price ${t && (o.short || out) ? 'no' : ''}">${t ? (out ? 'NOT IN STOCK' : money) : 'MAX'}</div>`;
}

/** Stat bars (1..13). `next` previews an upgrade: the gain shows as a lighter bar and "a → b". */
export function statBars(s: Stats, next?: Stats): string {
  return STAT_KEYS.map(([k, l]) => {
    const now = Math.min(13, s[k]), nx = next ? Math.min(13, next[k]) : now;
    const f = (v: number) => String(Math.round(v * 10) / 10);
    return `<div class="stat"><span>${l} ${f(now)}${nx > now ? ` → ${f(nx)}` : ''}</span><div class="bar">${nx > now ? `<i class="next" style="width:${nx / 13 * 100}%"></i>` : ''}<i style="width:${now / 13 * 100}%"></i></div></div>`;
  }).join('');
}

/**
 * A card's stage: a still of its pilot and ship, or of a ship alone (the live 3D view moves in when the card has
 * focus: Showcase.attach). Without WebGL, the flat ship art. `w` x `h`: the still's size in pixels. A still not made
 * yet comes in when it is (Showcase.stillLater), so a screen of cards opens at once; `now` makes it first (the race
 * intro's one card).
 */
export function stageHtml(sc: Showcase | null, spec: StageSpec, cls = '', w = 360, h = 270, now = false): string {
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  let img: string;
  if (sc) {
    const s = now ? { url: sc.still(spec, w, h), key: '' } : sc.stillLater(spec, w, h);
    img = s.url ? `<img src="${s.url}" alt="">` : `<img data-still="${esc(s.key)}" alt="">`;
  } else img = `<img class="flat" src="${shipImg(spec.ship)}" alt="">`;
  return `<div class="stage ${spec.pilot ? 'pilot' : 'ship'} ${cls}">${img}</div>`;
}
