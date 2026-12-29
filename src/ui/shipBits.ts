import { PART_LINES, PART_MARKS, marksFitted, type Marks } from '../data/parts';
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
