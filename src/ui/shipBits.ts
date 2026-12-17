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
 * focus: Showcase.attach). Without WebGL, the flat ship art. `w` x `h`: the still's size in pixels.
 */
export function stageHtml(sc: Showcase | null, spec: StageSpec, cls = '', w = 360, h = 270): string {
  return `<div class="stage ${spec.pilot ? 'pilot' : 'ship'} ${cls}">${sc ? `<img src="${sc.still(spec, w, h)}" alt="">` : `<img class="flat" src="${shipImg(spec.ship)}" alt="">`}</div>`;
}
