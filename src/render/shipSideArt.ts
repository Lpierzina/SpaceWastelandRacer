import { SW } from './art/common.js';
import { SH } from './art/ships.js';
import type { ShipKind } from '../data/racers';

/**
 * The racing ships' flank art: what the hulls wear on every face that isn't seen from above (the top art is the
 * concept painting, render/art/ships.js). One canvas per look, in four quarters (see skin() in render/shipParts.ts):
 * the port and starboard flanks above, the faces to the front and the back below. Each quarter is drawn in art units,
 * `a` along the hull (the tail +) and `h` up, and reads the right way round from outside the ship.
 *
 * - Scrap Comet: weathered orange plating, seams and rivet rows, mismatched patches welded on, the registration
 *   stencil, a hazard band by the engine, soot behind it.
 * - Pink Phantom: magenta over a charcoal belly, white pinstripes, three small chevrons, clean panel lines, heat-blued
 *   nacelles, white leading edges, a white band on each fin tip.
 * - Iron Hauler: olive armour in layered plates, replacement plates welded on, hazard stripes on the plow and the pod
 *   fronts, stencils, scrapes and mud.
 * - Echo Drone: obsidian with a faint hex pattern and a cyan circuit trace round its skirt (it glows).
 * - Asteroid Bomber: bomb red knocked back to bare steel, hazard yellow round the drop cage, kill marks: rocks.
 * - Boost Junky: candy purple with lime flames, a white keyline, and a sponsor's sticker wherever one fits.
 *
 * A look can repaint the base colour (a rival's or your own livery), add a people's marking, and number the hull.
 */
export interface SideLook {
  /** the hull's base paint (a livery); stock paint if not given */
  base?: string;
  /** the people whose mark it wears (null: none); the hull's own people if not given */
  faction?: string | null;
  /** a rival's hull number and weathering (0: the legend's own) */
  seed?: number;
  /** Circuit 10's championship livery: the pilot's colour edged in gold, a violet sheen from the tail */
  finale?: string;
}

const W = 1024, H = 512, S = W / 640;
type Region = 'port' | 'star' | 'front' | 'back';
const REGIONS: Record<Region, { x: number; y: number; flip: number }> = {
  port: { x: 0, y: 0, flip: 1 }, star: { x: 512, y: 0, flip: -1 }, front: { x: 0, y: 256, flip: -1 }, back: { x: 512, y: 256, flip: 1 },
};
const FLANKS: Region[] = ['port', 'star'];
type Ctx = CanvasRenderingContext2D;

/** draw in a quarter: art units, `a` to the right on the port flank and the back (the left on the others), `h` up */
function into(c: Ctx, r: Region, fn: () => void) {
  const q = REGIONS[r];
  c.save(); c.beginPath(); c.rect(q.x, q.y, 512, 256); c.clip();
  c.setTransform(S * q.flip, 0, 0, -S, q.x + 256, q.y + 128);
  fn(); c.restore();
}
/** text the right way round in quarter r */
function label(c: Ctx, r: Region, text: string, a: number, h: number, size: number, color: string, font = '700', spacing = 0) {
  c.save(); c.translate(a, h); c.scale(REGIONS[r].flip, -1);
  c.font = `${font} ${size}px "DejaVu Sans Mono", monospace`; c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle';
  (c as Ctx & { letterSpacing?: string }).letterSpacing = `${spacing}px`;
  c.fillText(text, 0, 0); c.restore();
}
const poly = (c: Ctx, pts: [number, number][]) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); };
const line = (c: Ctx, a0: number, h0: number, a1: number, h1: number, col: string, w: number) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(a0, h0); c.lineTo(a1, h1); c.stroke(); };
function vgrad(c: Ctx, h0: number, h1: number, stops: string[]) { const g = c.createLinearGradient(0, h0, 0, h1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }
function hgrad(c: Ctx, a0: number, a1: number, stops: string[]) { const g = c.createLinearGradient(a0, 0, a1, 0); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }
/** a colour lightened (k > 0) or darkened (k < 0) */
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return `rgb(${ch.map(v => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))).join(',')})`;
}
function hazard(c: Ctx, pts: [number, number][], step: number, a = '#e8b42a', b = '#16120a') {
  c.save(); poly(c, pts); c.clip(); c.fillStyle = a; c.fill(); c.fillStyle = b;
  for (let i = -400; i < 400; i += step * 2) { c.beginPath(); c.moveTo(i, -200); c.lineTo(i + step, -200); c.lineTo(i + step + 400, 200); c.lineTo(i + 400, 200); c.fill(); }
  c.restore();
}
function weldRect(c: Ctx, a0: number, h0: number, a1: number, h1: number) { SH.weld(c, [[a0, h0], [a1, h0], [a1, h1], [a0, h1], [a0, h0]], 1.6); }
function rivetRow(c: Ctx, a0: number, h0: number, a1: number, h1: number, step: number, col = 'rgba(20,10,4,0.6)', r = 0.8) {
  const n = Math.max(1, Math.round(Math.hypot(a1 - a0, h1 - h0) / step)), pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) pts.push([a0 + (a1 - a0) * i / n, h0 + (h1 - h0) * i / n]);
  SH.rivets(c, pts, col, r);
}
function scratches(c: Ctx, seed: number, a0: number, a1: number, h0: number, h1: number, n: number, col: string, len: number) {
  const r = SW.rng(seed); c.strokeStyle = col; c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = a0 + r() * (a1 - a0), h = h0 + r() * (h1 - h0), an = (r() - 0.5) * 0.5, l = len * (0.3 + r());
    c.lineWidth = 0.25 + r() * 0.5; c.beginPath(); c.moveTo(a, h); c.lineTo(a + Math.cos(an) * l, h + Math.sin(an) * l); c.stroke();
  }
}

// ------------------------------------------------------------------------------------------------ weathering
/** noise layers per hull, in art units (`sa`/`sh` stretch along and up): grime, rust, chipped paint, streaks */
interface Layer { c: [number, number, number]; f: number; sa?: number; sh?: number; lo: number; hi: number; a: number; s: number }
const WEATHER: Record<ShipKind, Layer[]> = {
  scrap: [
    { c: [96, 116, 132], f: 0.09, lo: 0.6, hi: 0.63, a: 0.9, s: 1 },               // paint flaked to old primer
    { c: [80, 34, 12], f: 0.06, sa: 0.25, sh: 1.8, lo: 0.45, hi: 0.78, a: 0.7, s: 2 }, // rust streaks running aft
    { c: [150, 74, 26], f: 0.14, lo: 0.6, hi: 0.78, a: 0.5, s: 3 },               // rust bloom
    { c: [92, 168, 140], f: 0.1, lo: 0.68, hi: 0.74, a: 0.75, s: 4 },             // verdigris
    { c: [24, 14, 8], f: 0.035, lo: 0.45, hi: 0.95, a: 0.45, s: 5 },              // grime
  ],
  phantom: [
    { c: [60, 18, 48], f: 0.05, sa: 0.22, sh: 1.8, lo: 0.6, hi: 0.86, a: 0.3, s: 6 }, // exhaust grime, faint
    { c: [255, 236, 246], f: 0.22, lo: 0.76, hi: 0.8, a: 0.5, s: 7 },             // micro chips
  ],
  hauler: [
    { c: [62, 48, 28], f: 0.04, lo: 0.4, hi: 0.9, a: 0.55, s: 8 },                // mud
    { c: [150, 150, 140], f: 0.16, lo: 0.71, hi: 0.73, a: 0.75, s: 9 },           // chipped to bare steel
    { c: [28, 24, 16], f: 0.05, sa: 0.25, sh: 1.6, lo: 0.55, hi: 0.8, a: 0.55, s: 10 }, // oil streaks
    { c: [112, 60, 24], f: 0.15, lo: 0.7, hi: 0.78, a: 0.6, s: 11 },              // rust spots
  ],
  drone: [
    { c: [58, 64, 84], f: 0.07, lo: 0.55, hi: 0.8, a: 0.3, s: 12 },
    { c: [4, 4, 8], f: 0.06, sa: 0.25, sh: 1.6, lo: 0.6, hi: 0.85, a: 0.5, s: 13 },
  ],
  bomber: [
    { c: [128, 126, 120], f: 0.09, lo: 0.6, hi: 0.63, a: 0.95, s: 14 },            // knocked off to bare steel
    { c: [54, 18, 10], f: 0.06, sa: 0.25, sh: 1.7, lo: 0.45, hi: 0.8, a: 0.65, s: 15 }, // grime running aft
    { c: [150, 82, 44], f: 0.15, lo: 0.63, hi: 0.78, a: 0.5, s: 16 },             // rust
    { c: [24, 18, 16], f: 0.035, lo: 0.45, hi: 0.95, a: 0.5, s: 17 },             // soot
  ],
  junky: [
    { c: [36, 14, 56], f: 0.05, sa: 0.22, sh: 1.8, lo: 0.62, hi: 0.88, a: 0.3, s: 18 }, // a little soot
    { c: [255, 250, 255], f: 0.24, lo: 0.77, hi: 0.81, a: 0.5, s: 19 },           // stone chips
  ],
};
const weatherCache = new Map<ShipKind, HTMLCanvasElement>();
/** the weathering for a hull, at half the canvas's resolution (computed once a session; it is the slow part) */
function weather(kind: ShipKind): HTMLCanvasElement {
  const hit = weatherCache.get(kind); if (hit) return hit;
  const w = W / 2, h = H / 2, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const o = cv.getContext('2d')!, im = o.createImageData(w, h), D = im.data, layers = WEATHER[kind];
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const X = px * 2 + 1, Y = py * 2 + 1, q = Y < 256 ? (X < 512 ? REGIONS.port : REGIONS.star) : (X < 512 ? REGIONS.front : REGIONS.back);
    const A = (X - q.x - 256) / S * q.flip, Hh = -(Y - q.y - 128) / S + (q.y ? 300 : 0); // (the lower quarters get their own noise)
    let r = 0, g = 0, b = 0, a = 0;
    for (const L of layers) {
      const n = SW.fbm(A * L.f * (L.sa ?? 1) + 50, Hh * L.f * (L.sh ?? 1) + 50, L.s + (X >= 512 ? 31 : 0), 4);
      const al = SW.smooth(L.lo, L.hi, n) * L.a; if (al <= 0) continue;
      r = L.c[0] * al + r * (1 - al); g = L.c[1] * al + g * (1 - al); b = L.c[2] * al + b * (1 - al); a = al + a * (1 - al);
    }
    const i = (py * w + px) * 4;
    if (a > 0) { D[i] = r / a; D[i + 1] = g / a; D[i + 2] = b / a; D[i + 3] = a * 255; }
  }
  o.putImageData(im, 0, 0); weatherCache.set(kind, cv);
  return cv;
}

// ------------------------------------------------------------------------------------------------ peoples' marks
/** the hull's own people, when the look names none */
const OWN: Record<ShipKind, string> = { scrap: 'belt', phantom: 'coalitionGhost', hauler: 'thrask', drone: 'choir', bomber: 'deep', junky: 'pro' };

/** a people's mark, radius r, centred at (a, h) in quarter `reg` (all original emblems) */
function mark(c: Ctx, reg: Region, faction: string, a: number, h: number, r: number) {
  c.save(); c.translate(a, h); if (REGIONS[reg].flip < 0) c.scale(-1, 1);
  const cream = 'rgba(240,232,210,0.88)';
  switch (faction) {
    case 'belt': { // the Ring 9 crews: a ring with nine notches
      c.strokeStyle = cream; c.lineWidth = r * 0.22; c.beginPath(); c.arc(0, 0, r * 0.75, 0, Math.PI * 2); c.stroke();
      c.lineWidth = r * 0.16; for (let i = 0; i < 9; i++) { const an = (i / 9) * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(an) * r * 0.9, Math.sin(an) * r * 0.9); c.lineTo(Math.cos(an) * r * 1.2, Math.sin(an) * r * 1.2); c.stroke(); }
      c.fillStyle = cream; c.beginPath(); c.arc(0, 0, r * 0.22, 0, Math.PI * 2); c.fill(); break;
    }
    case 'coalition': SH.roundel(c, 0, 0, r, 0.9); break;
    case 'coalitionGhost': SH.roundel(c, 0, 0, r, 0.14); break; // painted over, showing through
    case 'thrask': { // the clan glyph: a peak on two roots
      c.strokeStyle = cream; c.lineWidth = r * 0.2; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(-r, -r * 0.7); c.lineTo(0, r); c.lineTo(r, -r * 0.7); c.closePath(); c.stroke();
      c.beginPath(); c.moveTo(-r * 0.5, -r * 0.7); c.quadraticCurveTo(-r * 0.8, -r * 1.3, -r * 0.3, -r * 1.6); c.moveTo(r * 0.5, -r * 0.7); c.quadraticCurveTo(r * 0.8, -r * 1.3, r * 0.3, -r * 1.6); c.stroke();
      c.fillStyle = cream; c.beginPath(); c.arc(0, -r * 0.1, r * 0.2, 0, Math.PI * 2); c.fill(); break;
    }
    case 'choir': { // three arcs spreading, an echo
      c.strokeStyle = 'rgba(120,240,255,0.95)'; c.lineWidth = r * 0.16;
      for (let i = 1; i <= 3; i++) { c.beginPath(); c.arc(-r * 0.9, 0, r * 0.55 * i, -0.7, 0.7); c.stroke(); }
      c.fillStyle = 'rgba(160,250,255,1)'; c.beginPath(); c.arc(-r * 0.9, 0, r * 0.18, 0, Math.PI * 2); c.fill(); break;
    }
    case 'deep': { // the Ashfall deep crews: one eye, a lamp lit in it, under a pick
      c.strokeStyle = cream; c.lineWidth = r * 0.18; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-r, -r * 0.2); c.quadraticCurveTo(0, r * 0.95, r, -r * 0.2); c.quadraticCurveTo(0, -r * 1.35, -r, -r * 0.2); c.stroke();
      c.beginPath(); c.moveTo(-r * 0.95, r * 0.72); c.quadraticCurveTo(0, r * 1.5, r * 0.95, r * 0.72); c.stroke();
      c.fillStyle = '#ffc040'; c.beginPath(); c.arc(0, -r * 0.2, r * 0.36, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(30,10,6,0.95)'; c.beginPath(); c.arc(0, -r * 0.2, r * 0.15, 0, Math.PI * 2); c.fill(); break;
    }
    case 'pro': { // the Pro Circuit: a winner's cup's worth of chequers in a ring
      c.strokeStyle = '#ffffff'; c.lineWidth = r * 0.16; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
      c.save(); c.beginPath(); c.arc(0, 0, r * 0.84, 0, Math.PI * 2); c.clip(); c.fillStyle = '#1c0a34'; c.fillRect(-r, -r, r * 2, r * 2); c.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) c.fillRect(-r + i * r * 0.5, -r + j * r * 0.5, r * 0.5, r * 0.5);
      c.restore(); break;
    }
    case 'halcyon': { // the works' gilt half-sun
      c.fillStyle = '#e8c25a'; c.beginPath(); c.arc(0, -r * 0.3, r * 0.6, 0, Math.PI); c.fill();
      c.strokeStyle = '#e8c25a'; c.lineWidth = r * 0.12;
      for (let i = 0; i <= 6; i++) { const an = (i / 6) * Math.PI; c.beginPath(); c.moveTo(Math.cos(an) * r * 0.75, -r * 0.3 + Math.sin(an) * r * 0.75); c.lineTo(Math.cos(an) * r * 1.15, -r * 0.3 + Math.sin(an) * r * 1.15); c.stroke(); }
      c.fillRect(-r * 1.1, -r * 0.55, r * 2.2, r * 0.14); break;
    }
  }
  c.restore();
}
/** Nyla's own mark: a four-point star */
function star(c: Ctx, a: number, h: number, r: number, col: string) {
  c.beginPath(); for (let i = 0; i < 8; i++) { const an = (i / 8) * Math.PI * 2, d = i % 2 ? r * 0.32 : r; c.lineTo(a + Math.sin(an) * d, h + Math.cos(an) * d); }
  c.closePath(); c.fillStyle = col; c.fill();
}

// ------------------------------------------------------------------------------------------------ the hulls
const STOCK: Record<ShipKind, string> = { scrap: '#c8692c', phantom: '#f24db0', hauler: '#5d6b3a', drone: '#181a24', bomber: '#c83a22', junky: '#8a3cf0' };

function scrap(c: Ctx, base: string, seed: number, reg: string) {
  for (const r of FLANKS) into(c, r, () => {
    c.fillStyle = vgrad(c, 22, -16, [shade(base, 0.12), base, shade(base, -0.5)]); c.fillRect(-160, -80, 320, 160);
    // seams and rivet rows: a hull from six wrecks, every panel a little different
    for (const a of [-100, -70, -40, -8, 24, 58, 86]) { line(c, a, -16, a, 20, 'rgba(30,12,4,0.55)', 0.7); line(c, a + 0.7, -16, a + 0.7, 20, 'rgba(255,210,170,0.18)', 0.4); rivetRow(c, a - 2, -14, a - 2, 18, 5); }
    line(c, -118, 3, 98, 3, 'rgba(30,12,4,0.5)', 0.6); rivetRow(c, -110, 4.5, 96, 4.5, 6, 'rgba(20,10,4,0.5)', 0.6);
    const flip = r === 'star';
    // mismatched replacement panels, welded or riveted on
    const patch = (a0: number, h0: number, w: number, hh: number, col: string, weld: boolean) => {
      c.fillStyle = col; c.fillRect(a0, h0, w, hh);
      c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(a0, h0, w, hh * 0.18);
      if (weld) weldRect(c, a0, h0, a0 + w, h0 + hh); else rivetRow(c, a0 + 1.5, h0 + hh - 1.5, a0 + w - 1.5, h0 + hh - 1.5, 3.5, 'rgba(20,10,4,0.7)', 0.7);
    };
    if (!flip) { patch(-6, 1, 22, 12, '#7d8a90', true); patch(48, 2, 14, 12, '#b87333', false); }
    else { patch(-26, 2, 18, 12, '#c9a23a', true); patch(-60, 2, 16, 10, '#7d8a90', false); }
    // the registration stencil, a step warning, the people's mark
    label(c, r, seed ? `BX-${10 + (seed % 89)}` : 'VX-77', -50, 9, 8, 'rgba(255,236,206,0.78)', '700', 0.5);
    label(c, r, 'NO STEP', -14, 12, 3, 'rgba(255,236,206,0.65)');
    if (reg) mark(c, r, reg, 32, -2, 5.5);
    // the hazard band round the engine, and soot running back from it
    hazard(c, [[84, -14], [96, -14], [96, 16], [84, 16]], 3);
    c.fillStyle = hgrad(c, 76, 102, ['rgba(10,6,4,0)', 'rgba(10,6,4,0.75)']); c.fillRect(76, -20, 30, 44);
    scratches(c, 40 + seed, -110, 90, -12, 16, 60, 'rgba(230,220,200,0.4)', 8);
    SH.dent(c, flip ? -30 : 10, 8, 4);
  });
  into(c, 'front', () => { // leading edges: paint worn to bare metal
    c.fillStyle = vgrad(c, 14, -14, [shade(base, -0.1), shade(base, -0.4)]); c.fillRect(-160, -80, 320, 160);
    SH.chips(c, (cc: Ctx) => cc.rect(-160, -10, 320, 20), [-160, -10, 320, 20], 90, 70 + seed, '#a8b0b4', 1.4);
  });
  into(c, 'back', () => { // trailing edges and the engine mount, sooted
    c.fillStyle = shade(base, -0.45); c.fillRect(-160, -80, 320, 160);
    for (const [x, rr] of [[0, 30], [86, 16]] as const) { const g = c.createRadialGradient(x, 0, 0, x, 0, rr); g.addColorStop(0, 'rgba(6,4,2,0.95)'); g.addColorStop(1, 'rgba(6,4,2,0)'); c.fillStyle = g; c.fillRect(x - rr, -rr, rr * 2, rr * 2); }
  });
}

function phantom(c: Ctx, base: string, seed: number, reg: string) {
  for (const r of FLANKS) into(c, r, () => {
    c.fillStyle = vgrad(c, 14, -6, [shade(base, 0.25), base, shade(base, -0.35)]); c.fillRect(-160, -80, 320, 160);
    // the charcoal belly under a white pinstripe; a second, finer stripe above
    c.fillStyle = '#26262c'; c.fillRect(-160, -80, 320, 76.5);
    line(c, -150, -3.2, 112, -3.2, '#f4f0f6', 0.9);
    c.fillStyle = '#f4f0f6'; poly(c, [[-140, 4.4], [100, 5.2], [100, 5.7], [-140, 4.8]]); c.fill();
    // clean panel lines, with small access panels and their fasteners
    for (const a of [-110, -72, -34, 6, 46, 84]) line(c, a, -3, a, 11, 'rgba(50,0,36,0.35)', 0.35);
    for (const [a, h] of [[-52, 7], [24, 7], [66, 1]] as const) { c.strokeStyle = 'rgba(50,0,36,0.4)'; c.lineWidth = 0.3; c.strokeRect(a, h - 2.5, 9, 5); SH.rivets(c, [[a + 1, h - 1.5], [a + 8, h - 1.5], [a + 1, h + 1.5], [a + 8, h + 1.5]], 'rgba(40,0,30,0.6)', 0.3); }
    // three chevrons, pointing at the nose
    c.strokeStyle = '#ffffff'; c.lineWidth = 0.9; c.lineJoin = 'miter';
    for (const a of [18, 24, 30]) { c.beginPath(); c.moveTo(a + 2.6, 4); c.lineTo(a, 1); c.lineTo(a + 2.6, -2); c.stroke(); }
    label(c, r, seed ? `NV-${10 + (seed % 89)}` : 'NV-01', -98, 1.5, 5.5, '#ffffff', '700', 0.6);
    // heat-blued nacelles
    c.fillStyle = hgrad(c, 92, 118, ['rgba(210,170,90,0)', 'rgba(210,170,90,0.45)', 'rgba(120,80,190,0.6)', 'rgba(40,60,140,0.75)']); c.fillRect(92, -14, 28, 24);
    // the fins (they stand from h 6 to 38): a white tip band; her star, or the people's mark
    c.fillStyle = '#f4f0f6'; poly(c, [[88, 33], [118, 33], [119, 40], [90, 40]]); c.fill();
    if (reg && reg !== 'coalitionGhost') mark(c, r, reg, 98, 20, 5);
    else { star(c, 98, 20, 5.5, '#ffffff'); if (reg) mark(c, r, reg, 84, 12, 4); }
  });
  into(c, 'front', () => { // white leading edges, a charcoal nose and intakes
    c.fillStyle = '#f2eef4'; c.fillRect(-160, -80, 320, 160);
    c.fillStyle = '#26262c'; c.fillRect(-17, -80, 34, 160);
  });
  into(c, 'back', () => {
    c.fillStyle = '#26262c'; c.fillRect(-160, -80, 320, 160);
    for (const x of [-9, 9]) { const g = c.createRadialGradient(x, -1, 0, x, -1, 16); g.addColorStop(0, 'rgba(60,70,160,0.9)'); g.addColorStop(0.6, 'rgba(140,90,190,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - 16, -17, 32, 32); }
  });
}

function hauler(c: Ctx, base: string, seed: number, reg: string) {
  for (const r of FLANKS) into(c, r, () => {
    c.fillStyle = vgrad(c, 24, -24, [shade(base, 0.22), base, shade(base, -0.45)]); c.fillRect(-160, -80, 320, 160);
    // layered armour: rows of plates, each catching the light on its top edge, bolted at the corners
    for (let row = 0; row < 3; row++) for (let a = -136; a < 116; a += 30) {
      const h0 = -22 + row * 15, off = row % 2 ? 15 : 0, a0 = a + off;
      c.fillStyle = (Math.floor(a0 / 30) + row) % 3 ? 'rgba(255,255,240,0.05)' : 'rgba(0,0,0,0.08)'; c.fillRect(a0 + 0.6, h0 + 0.6, 28.8, 13.8);
      c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 0.9; c.strokeRect(a0 + 0.6, h0 + 0.6, 28.8, 13.8);
      line(c, a0 + 1, h0 + 14, a0 + 29, h0 + 14, 'rgba(255,255,230,0.16)', 0.5);
      SH.rivets(c, [[a0 + 2.5, h0 + 2.5], [a0 + 27.5, h0 + 2.5], [a0 + 2.5, h0 + 12.5], [a0 + 27.5, h0 + 12.5]], 'rgba(0,0,0,0.6)', 0.9);
    }
    // replacement plates, welded on in another steel
    const flip = r === 'star';
    const repl = (a0: number, h0: number, w: number, hh: number, col: string) => { c.fillStyle = col; c.fillRect(a0, h0, w, hh); weldRect(c, a0, h0, a0 + w, h0 + hh); };
    if (!flip) repl(8, -12, 30, 20, '#6c7268'); else repl(-30, -6, 26, 18, '#7a5a3a');
    // hazard on the plow's cheeks and the pod fronts; stencils
    hazard(c, [[-140, -30], [-90, -30], [-90, 30], [-140, 30]], 5);
    hazard(c, [[-48, -22], [-36, -22], [-36, 16], [-48, 16]], 4);
    label(c, r, seed ? `HL ${10 + (seed % 89)}` : 'MARR 01', 52, 2, 9, 'rgba(236,232,206,0.85)', '900', 1);
    label(c, r, 'KEEP CLEAR', -70, 10, 4, 'rgba(236,232,206,0.8)', '700', 0.4);
    c.fillStyle = '#e8b42a'; poly(c, [[100, 2], [106, 12], [94, 12]]); c.fill(); label(c, r, '!', 100, 6.5, 6, '#16120a', '900');
    if (reg) mark(c, r, reg, -18, 2, 7);
    // scrapes from the debris it ploughs through, worst at the front; dents
    scratches(c, 80 + seed, -140, -20, -20, 22, 120, 'rgba(225,225,210,0.5)', 10);
    scratches(c, 81 + seed, -20, 110, -20, 22, 40, 'rgba(225,225,210,0.35)', 8);
    for (const [a, h, rr] of [[-60, 6, 5], [20, 14, 4], [70, -10, 6]] as const) SH.dent(c, a, h, rr);
  });
  into(c, 'front', () => { // the plow face: hazard stripes, scraped to bare steel along the blade
    hazard(c, [[-160, -80], [160, -80], [160, 80], [-160, 80]], 7);
    const g = c.createLinearGradient(0, -12, 0, -4); g.addColorStop(0, 'rgba(200,200,195,0.95)'); g.addColorStop(1, 'rgba(200,200,195,0)'); c.fillStyle = g; c.fillRect(-160, -14, 320, 10);
    scratches(c, 90 + seed, -100, 100, -14, 30, 160, 'rgba(235,235,225,0.6)', 7);
    for (const [a, h, rr] of [[-50, 4, 6], [30, -2, 5], [70, 10, 4]] as const) SH.dent(c, a, h, rr);
  });
  into(c, 'back', () => { // the engine plate: olive, sooted round the four thrusters
    c.fillStyle = shade(base, -0.35); c.fillRect(-160, -80, 320, 160);
    for (const x of [-54, -19, 19, 54]) { const g = c.createRadialGradient(x, -4, 0, x, -4, 18); g.addColorStop(0, 'rgba(8,6,4,0.95)'); g.addColorStop(1, 'rgba(8,6,4,0)'); c.fillStyle = g; c.fillRect(x - 18, -22, 36, 36); }
    hazard(c, [[-160, 9], [160, 9], [160, 13], [-160, 13]], 4);
  });
}

function drone(c: Ctx, base: string, seed: number, trace: string) {
  for (const r of [...FLANKS, 'front', 'back'] as Region[]) into(c, r, () => {
    c.fillStyle = vgrad(c, -2, -10, [shade(base, 0.12), base]); c.fillRect(-160, -80, 320, 160);
    // a faint hex pattern
    c.strokeStyle = 'rgba(120,140,190,0.12)'; c.lineWidth = 0.3;
    for (let a = -160; a < 160; a += 4.2) { c.beginPath(); for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3; c.lineTo(a + Math.cos(an) * 2, -6 + Math.sin(an) * 2); } c.closePath(); c.stroke(); }
    // the circuit trace round the skirt: a line with steps and nodes (it glows: the flank art is also its glow map)
    const rn = SW.rng(300 + seed + (r === 'star' ? 7 : 0));
    c.strokeStyle = trace; c.lineWidth = 0.55; c.beginPath(); let h = -6; c.moveTo(-160, h);
    for (let a = -160; a < 160; a += 6 + rn() * 10) { c.lineTo(a, h); if (rn() < 0.45) { h = h === -6 ? -4.6 : -6; c.lineTo(a + 1.4, h); } }
    c.lineTo(160, h); c.stroke();
    c.fillStyle = trace; for (let a = -150; a < 160; a += 14 + rn() * 18) { c.fillRect(a - 0.7, -8.2, 1.4, 1.4); }
  });
}

function bomber(c: Ctx, base: string, seed: number, reg: string) {
  for (const r of FLANKS) into(c, r, () => {
    c.fillStyle = vgrad(c, 28, -22, [shade(base, 0.16), base, shade(base, -0.55)]); c.fillRect(-160, -80, 320, 160);
    // heavy plates in two courses, riveted; a steel keel
    for (let row = 0; row < 2; row++) for (let a = -116; a < 100; a += 36) {
      const a0 = a + row * 18, h0 = -9 + row * 17;
      c.strokeStyle = 'rgba(24,6,2,0.6)'; c.lineWidth = 0.8; c.strokeRect(a0, h0, 36, 17); line(c, a0 + 0.8, h0 + 16.2, a0 + 35, h0 + 16.2, 'rgba(255,220,200,0.2)', 0.4);
      rivetRow(c, a0 + 2, h0 + 2, a0 + 34, h0 + 2, 5.4, 'rgba(20,6,2,0.6)', 0.7);
    }
    c.fillStyle = '#6a6e74'; c.fillRect(-160, -80, 320, 68); line(c, -160, -12, 160, -12, 'rgba(10,8,8,0.7)', 0.9); rivetRow(c, -112, -14, 100, -14, 6);
    // a steel replacement plate, welded on; a scoreboard of the rocks it has cracked
    const flip = r === 'star', p0 = flip ? -58 : -20;
    c.fillStyle = '#8a8e94'; c.fillRect(p0, -6, 26, 18); weldRect(c, p0, -6, p0 + 26, 12);
    c.fillStyle = 'rgba(248,232,206,0.85)';
    for (let i = 0; i < 11; i++) { const a = 14 + (i % 6) * 5, h = i < 6 ? 11 : 6; c.beginPath(); for (let k = 0; k < 7; k++) { const an = k / 7 * 6.283, d = 1.7 * (0.75 + ((i * 7 + k * 5) % 5) * 0.1); c.lineTo(a + Math.cos(an) * d, h + Math.sin(an) * d); } c.fill(); }
    label(c, r, seed ? `RB-${10 + (seed % 89)}` : 'RB-13', -84, 6, 8.5, 'rgba(248,232,206,0.85)', '900', 0.5);
    label(c, r, 'STAND WELL BACK', 28, 0, 3.4, 'rgba(248,232,206,0.85)', '700', 0.3);
    if (reg) mark(c, r, reg, flip ? -18 : -40, 3, 6);
    // hazard yellow round the tail and the fins' tips; soot behind
    hazard(c, [[70, -20], [84, -20], [84, 20], [70, 20]], 4); hazard(c, [[84, 42], [122, 42], [122, 52], [84, 52]], 4);
    c.fillStyle = hgrad(c, 82, 112, ['rgba(10,6,4,0)', 'rgba(10,6,4,0.7)']); c.fillRect(82, -20, 30, 36);
    scratches(c, 140 + seed, -115, 60, -14, 26, 110, 'rgba(230,226,220,0.5)', 9);
    for (const [a, h, rr] of [[-70, 12, 5], [-6, 2, 4], [44, -4, 6]] as const) SH.dent(c, a, h, rr);
  });
  into(c, 'front', () => { // beaten to bare steel by a working life among the rocks
    c.fillStyle = vgrad(c, 24, -20, [shade(base, -0.05), shade(base, -0.45)]); c.fillRect(-160, -80, 320, 160);
    SH.chips(c, (cc: Ctx) => cc.rect(-160, -24, 320, 50), [-160, -24, 320, 50], 160, 90 + seed, '#a4a6a8', 2);
  });
  into(c, 'back', () => {
    c.fillStyle = shade(base, -0.5); c.fillRect(-160, -80, 320, 160); hazard(c, [[-30, -18], [30, -18], [30, 18], [-30, 18]], 5);
    for (const x of [-60, 60]) { const g = c.createRadialGradient(x, 2, 0, x, 2, 26); g.addColorStop(0, 'rgba(6,4,2,0.95)'); g.addColorStop(1, 'rgba(6,4,2,0)'); c.fillStyle = g; c.fillRect(x - 26, -24, 52, 52); }
  });
}

function junky(c: Ctx, base: string, seed: number, reg: string) {
  const LIME = '#b4ff3c', INK = '#1c0a34';
  const sticker = (r: Region, a: number, h: number, w: number, t: string, bg: string, fg: string) => {
    c.fillStyle = bg; c.beginPath(); c.roundRect(a - w / 2, h - 2.6, w, 5.2, 1.2); c.fill(); label(c, r, t, a, h, 4.2, fg, '900', 0.2);
  };
  for (const r of FLANKS) into(c, r, () => {
    c.fillStyle = vgrad(c, 24, -22, [shade(base, 0.35), base, shade(base, -0.5)]); c.fillRect(-160, -80, 320, 160);
    // lime flames licking back off the nose, edged in white
    for (const [k, col] of [[1.6, '#ffffff'], [0, LIME]] as const) {
      c.fillStyle = col; c.beginPath(); c.moveTo(-170, 6 + k); c.lineTo(-96, 6 + k); c.quadraticCurveTo(-60, 8 + k, -34, 13 + k); c.quadraticCurveTo(-52, 5, -62, 3);
      c.quadraticCurveTo(-30, 3 + k, -6, 7 + k); c.quadraticCurveTo(-34, -2, -56, -3 - k * 0.4); c.quadraticCurveTo(-30, -5, -12, -4 - k); c.quadraticCurveTo(-50, -9 - k, -100, -7 - k); c.lineTo(-170, -7 - k); c.fill();
    }
    for (const a of [-78, -14, 24, 58]) line(c, a, -20, a, 24, 'rgba(20,0,46,0.4)', 0.4);
    // stickers, wherever there was room
    sticker(r, 8, 14, 17, 'GLUG', INK, LIME); sticker(r, 40, 16, 15, 'ZAPP', '#ff7a1a', '#ffffff'); sticker(r, 12, -12, 19, 'VRRM!', '#ffffff', '#6a22d0'); sticker(r, 40, -14, 16, 'FIZZ', '#ffd23a', INK);
    label(c, r, seed ? `PC ${10 + (seed % 89)}` : 'PC 88', 24, 2, 8.5, '#ffffff', '900', 0.4);
    if (reg) mark(c, r, reg, 52, 2, 5.5);
    // the rear wing's end plates (h 33 to 59): lime, the number on them
    c.fillStyle = LIME; c.fillRect(74, 31, 50, 34); c.fillStyle = INK; c.fillRect(74, 34.5, 50, 1.2); label(c, r, seed ? `${10 + (seed % 89)}` : '88', 99, 46.5, 15, INK, '900');
  });
  into(c, 'front', () => { // white leading edges on a dark chin
    c.fillStyle = vgrad(c, 20, -20, ['#ffffff', '#e8e0f4', shade(base, -0.3)]); c.fillRect(-160, -80, 320, 160); c.fillStyle = base; c.fillRect(-20, -80, 40, 160);
    c.fillStyle = LIME; c.fillRect(-160, 40, 320, 40);
  });
  into(c, 'back', () => {
    c.fillStyle = INK; c.fillRect(-160, -80, 320, 160); c.fillStyle = LIME; c.fillRect(-160, 40, 320, 40);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 34); g.addColorStop(0, 'rgba(10,8,14,0.95)'); g.addColorStop(1, 'rgba(10,8,14,0)'); c.fillStyle = g; c.fillRect(-34, -34, 68, 68);
  });
}

const cache = new Map<string, HTMLCanvasElement>();
/** the flank art for a hull in a look (cached: rivals in the same colours share it) */
export function sideArt(kind: ShipKind, look: SideLook = {}): HTMLCanvasElement {
  const reg = look.faction === undefined ? OWN[kind] : (look.faction ?? ''), seed = look.seed ?? 0;
  const key = `${kind}|${look.base ?? ''}|${reg}|${seed}|${look.finale ?? ''}`;
  const hit = cache.get(key); if (hit) return hit;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!, base = look.base ?? STOCK[kind];
  const noFx = SH.noFx, res = SH.res; SH.noFx = true; SH.res = 1.6;
  if (kind === 'scrap') scrap(c, base, seed, reg);
  else if (kind === 'phantom') phantom(c, base, seed, reg);
  else if (kind === 'hauler') hauler(c, base, seed, reg);
  else if (kind === 'bomber') bomber(c, base, seed, reg);
  else if (kind === 'junky') junky(c, base, seed, reg);
  else drone(c, STOCK.drone, seed, look.base ? shade(look.base, 0.2) : '#3ff0ff');
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(weather(kind), 0, 0, W, H); // grime, rust and chips over it all
  if (look.finale) for (const r of FLANKS) into(c, r, () => { // the championship band, edged in gold, and the Heart's violet from the tail
    c.fillStyle = '#e8c25a'; c.fillRect(-160, -1.6, 320, 5.2); c.fillStyle = look.finale!; c.fillRect(-160, -0.8, 320, 3.6);
    c.fillStyle = hgrad(c, 130, 20, ['rgba(150,80,255,0.55)', 'rgba(150,80,255,0)']); c.fillRect(20, -80, 140, 160);
  });
  SH.noFx = noFx; SH.res = res;
  if (cache.size >= 16) cache.delete(cache.keys().next().value!); // (a race's grid, and a few more: 2 MB each)
  cache.set(key, cv);
  return cv;
}
