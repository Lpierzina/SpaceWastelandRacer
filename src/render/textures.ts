import * as THREE from 'three';

/** Soft round sprite used for glows, engine flames and particles. */
export function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!; const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/**
 * The cut-scenes' glow: a hot core and a long tail that reaches nothing smoothly. (glowTexture's straight falloff stops
 * at a visible rim, which reads as a flat disc on anything that stands still on screen.)
 */
export function softGlowTexture(): THREE.Texture {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d')!, g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (let i = 0; i <= 32; i++) { const r = i / 32, a = 0.72 * Math.exp(-((r * 4.6) ** 2)) + 0.3 * (1 - r) ** 3.2; g.addColorStop(r, `rgba(255,255,255,${Math.min(1, a).toFixed(4)})`); }
  x.fillStyle = g; x.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Hull panels with random lit windows, used for wrecks and the Dauntless tunnel. */
export function windowTexture(seed = 1, base = '#2a1c38', warm = false): { map: THREE.Texture; emissive: THREE.Texture } {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const W = 256, H = 256;
  const a = document.createElement('canvas'); a.width = W; a.height = H; const ax = a.getContext('2d')!;
  const e = document.createElement('canvas'); e.width = W; e.height = H; const ex = e.getContext('2d')!;
  ax.fillStyle = base; ax.fillRect(0, 0, W, H); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { ax.fillStyle = warm ? `rgba(${20 + r() * 50},${18 + r() * 40},${14 + r() * 30},0.5)` : `rgba(${10 + r() * 50},${5 + r() * 25},${20 + r() * 50},0.5)`; ax.fillRect(r() * W, r() * H, 20 + r() * 80, 10 + r() * 40); }
  ax.strokeStyle = 'rgba(0,0,0,0.45)'; ax.lineWidth = 1;
  for (let x = 0; x < W; x += 32) { ax.beginPath(); ax.moveTo(x, 0); ax.lineTo(x, H); ax.stroke(); }
  for (let y = 0; y < H; y += 16) { ax.beginPath(); ax.moveTo(0, y); ax.lineTo(W, y); ax.stroke(); }
  for (let y = 6; y < H; y += 16) for (let x = 3; x < W; x += 8) if (r() < 0.16) {
    const col = warm ? (r() < 0.85 ? '#ffd890' : '#ff9a50') : r() < 0.8 ? '#ffcf8a' : '#8ae8ff'; ex.fillStyle = col; ex.fillRect(x, y, 4, 3); ax.fillStyle = col; ax.fillRect(x, y, 4, 3);
  }
  for (let i = 0; i < 6; i++) { const x = r() * W, y = r() * H, g = ax.createRadialGradient(x, y, 0, x, y, 40); g.addColorStop(0, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ax.fillStyle = g; ax.fillRect(x - 40, y - 40, 80, 80); }
  const m = new THREE.CanvasTexture(a), em = new THREE.CanvasTexture(e);
  for (const t of [m, em]) { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  return { map: m, emissive: em };
}

/** How a plated wall looks (see plateTextures): its window lights, trim, scorch, rust and damage. */
export interface PlateStyle {
  seed: number;
  /** share of window slots that are lit, 0 to 1 */
  windows: number;
  /** colours the lit windows take */
  winColors: string[];
  /** the lit trim near both long edges */
  trim: string;
  /** scorch marks per tile */
  scorch: number;
  /** rust streaks per tile, running from the seams */
  rust?: number;
  /** a faint light of the plates' own, so the panels still show in a dark place: the brightest panel's colour */
  glow: string;
  /** torn, burnt-through patches per tile, with ember edges */
  tears?: number;
  /** the colour of the torn edges */
  ember?: string;
}

/** a plate tile is this many wall segments long: each segment shows one band of it (see plateBands) */
export const PLATE_BANDS = 4;

/**
 * A wall of hull plating for a slab whose width (u) runs across it and whose length runs along v, at about 5 pixels
 * to a metre: one tile is 90 m across and four 24 m wall segments long, with a frame rib across it at every segment
 * line, so the bands can follow one another in any order. Staggered panels in slightly different greys (the
 * material's colour tints them), dark seams with rivets, scorch, rows of window lights along the decks, a lit trim
 * near both long edges and, if asked, torn patches with ember edges. The emissive map gives the panels a faint light
 * of their own; the bump map raises the panels and sinks the seams, so they catch the light. `hi`: twice the resolution.
 */
export function plateTextures(st: PlateStyle, hi = false): { map: THREE.Texture; emissive: THREE.Texture; bump: THREE.Texture } {
  let s = st.seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const W = 512, H = 128 * PLATE_BANDS, k = hi ? 2 : 1;
  const mk = () => { const c = document.createElement('canvas'); c.width = W * k; c.height = H * k; const x = c.getContext('2d')!; x.setTransform(k, 0, 0, k, 0, 0); return [c, x] as const; };
  const [a, ax] = mk(), [e, ex] = mk(), [b, bx] = mk();
  ax.fillStyle = '#9a9a9a'; ax.fillRect(0, 0, W, H); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H); bx.fillStyle = '#808080'; bx.fillRect(0, 0, W, H);
  const wrapped = (f: (dy: number) => void) => { for (const dy of [-H, 0, H]) f(dy); };
  // bands across the width (decks), each split into panels along the length, staggered band to band
  const edges = [0, 0.055, 0.19, 0.31, 0.45, 0.58, 0.72, 0.86, 0.94, 1].map(u => Math.round(u * W));
  for (let i = 0; i < edges.length - 1; i++) {
    const x0 = edges[i], x1 = edges[i + 1], n = (x1 - x0 < 40 ? 4 : 2) * PLATE_BANDS, len = H / n, off = Math.round(r() * len);
    for (let k = 0; k < n; k++) {
      const y0 = off + k * len, g = 120 + Math.round(r() * 95), bump = 150 + Math.round(r() * 40);
      wrapped(dy => {
        ax.fillStyle = `rgb(${g},${g},${g + 4})`; ax.fillRect(x0, y0 + dy, x1 - x0, len);
        ex.globalAlpha = (g - 100) / 115; ex.fillStyle = st.glow; ex.fillRect(x0 + 1, y0 + dy + 1, x1 - x0 - 2, len - 2); ex.globalAlpha = 1;
        bx.fillStyle = `rgb(${bump},${bump},${bump})`; bx.fillRect(x0 + 2, y0 + dy + 2, x1 - x0 - 4, len - 4);
      });
      // the seam across the band, with a row of rivets
      wrapped(dy => {
        const y = Math.round(y0 + dy);
        ax.fillStyle = 'rgba(20,20,24,0.85)'; ax.fillRect(x0, y - 1, x1 - x0, 2); bx.fillStyle = '#000'; bx.fillRect(x0, y - 1, x1 - x0, 2); ex.fillStyle = '#000'; ex.fillRect(x0, y - 1, x1 - x0, 2);
        for (let x = x0 + 4; x < x1 - 2; x += 7) { ax.fillStyle = 'rgba(230,230,235,0.55)'; ax.fillRect(x, y + 3, 1.5, 1.5); bx.fillStyle = '#fff'; bx.fillRect(x, y + 3, 1.5, 1.5); }
      });
    }
    // the seam along the band
    ax.fillStyle = 'rgba(16,16,20,0.9)'; ax.fillRect(x0 - 1, 0, 2, H); bx.fillStyle = '#000'; bx.fillRect(x0 - 1, 0, 2, H); ex.fillStyle = '#000'; ex.fillRect(x0 - 1, 0, 2, H);
  }
  // rust running from the seams, and scorch
  for (let i = 0; i < (st.rust ?? 0); i++) {
    const x = r() * W, y = r() * H, len = 10 + r() * 50, th = 2 + r() * 3;
    const g = ax.createLinearGradient(x, y, x + len, y); g.addColorStop(0, 'rgba(120,60,24,0.55)'); g.addColorStop(1, 'rgba(120,60,24,0)');
    ax.fillStyle = g; wrapped(dy => ax.fillRect(x, y + dy, len, th));
  }
  for (let i = 0; i < st.scorch; i++) {
    const x = r() * W, y = r() * H, rad = 10 + r() * 34;
    wrapped(dy => {
      for (const [cx, c] of [[ax, 'rgba(8,6,10,0.8)'], [ex, 'rgba(0,0,0,0.75)']] as const) {
        const g = cx.createRadialGradient(x, y + dy, 0, x, y + dy, rad); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
        cx.fillStyle = g; cx.fillRect(x - rad, y + dy - rad, rad * 2, rad * 2);
      }
    });
  }
  // frame ribs across the full width at every segment line: a dark channel with a lit lip, standing proud
  for (let k = 0; k < PLATE_BANDS; k++) {
    const y = k * 128;
    wrapped(dy => {
      ax.fillStyle = '#1c1c22'; ax.fillRect(0, y + dy - 4, W, 8); ax.fillStyle = 'rgba(210,210,220,0.6)'; ax.fillRect(0, y + dy - 4, W, 1.5);
      bx.fillStyle = '#e0e0e0'; bx.fillRect(0, y + dy - 3, W, 6); ex.fillStyle = '#000'; ex.fillRect(0, y + dy - 4, W, 8);
    });
  }
  // torn patches: a jagged hole into the dark frame behind, with an ember rim and soot around it
  for (let i = 0; i < (st.tears ?? 0); i++) {
    const cx = (0.18 + r() * 0.64) * W, cy = 20 + r() * (H - 40), rx = 9 + r() * 16, ry = 6 + r() * 10, pts: [number, number][] = [];
    for (let k = 0; k < 13; k++) { const t = (k / 13) * Math.PI * 2, j = 0.5 + r() * 0.65; pts.push([Math.cos(t) * rx * j, Math.sin(t) * ry * j]); }
    const path = (sc: number) => { const pa = new Path2D(); pts.forEach(([px, py], k) => k ? pa.lineTo(cx + px * sc, cy + py * sc) : pa.moveTo(cx + px * sc, cy + py * sc)); pa.closePath(); return pa; };
    const soot = ax.createRadialGradient(cx, cy, 0, cx, cy, rx * 2); soot.addColorStop(0, 'rgba(6,4,8,0.85)'); soot.addColorStop(1, 'rgba(6,4,8,0)');
    ax.fillStyle = soot; ax.fillRect(cx - rx * 2, cy - rx * 2, rx * 4, rx * 4);
    const esoot = ex.createRadialGradient(cx, cy, 0, cx, cy, rx * 2); esoot.addColorStop(0, 'rgba(0,0,0,0.9)'); esoot.addColorStop(1, 'rgba(0,0,0,0)');
    ex.fillStyle = esoot; ex.fillRect(cx - rx * 2, cy - rx * 2, rx * 4, rx * 4);
    ax.fillStyle = '#060508'; ax.fill(path(1)); bx.fillStyle = '#000'; bx.fill(path(1));
    ax.fillStyle = '#26242c'; for (let k = -1; k <= 1; k++) ax.fillRect(cx + k * rx * 0.4 - 1, cy - ry * 0.55, 2, ry * 1.1); // frame ribs showing through
    ex.strokeStyle = st.ember ?? '#c85a20'; ex.lineWidth = 1.2; ex.globalAlpha = 0.85; ex.stroke(path(1)); ex.globalAlpha = 1;
    ax.strokeStyle = st.ember ?? '#c85a20'; ax.lineWidth = 1; ax.stroke(path(1));
  }
  // window lights: rows along the length on the middle decks, a slot every 8 px
  for (const u of [0.25, 0.38, 0.515, 0.65, 0.79]) {
    const x = Math.round(u * W);
    for (let y = 8; y < H; y += 8) {
      if (y % 128 < 8 || y % 128 > 120) continue; // not on the ribs
      ax.fillStyle = '#18181c'; ax.fillRect(x, y, 6, 4); bx.fillStyle = '#202020'; bx.fillRect(x, y, 6, 4); ex.fillStyle = '#000'; ex.fillRect(x, y, 6, 4);
      if (r() < st.windows) { const c = st.winColors[Math.floor(r() * st.winColors.length)]; ex.fillStyle = c; ex.fillRect(x, y, 6, 4); ax.fillStyle = c; ax.fillRect(x + 1, y + 1, 4, 2); }
    }
  }
  // the trim: a lit line near each long edge, with a dark channel either side
  for (const u of [0.035, 0.905]) {
    const x = Math.round(u * W);
    ax.fillStyle = '#1a1a1e'; ax.fillRect(x - 3, 0, 9, H); bx.fillStyle = '#101010'; bx.fillRect(x - 3, 0, 9, H); ex.fillStyle = '#000'; ex.fillRect(x - 3, 0, 9, H);
    ex.fillStyle = st.trim; ex.fillRect(x, 0, 3, H); ax.fillStyle = st.trim; ax.fillRect(x, 0, 3, H);
  }
  const map = new THREE.CanvasTexture(a), em = new THREE.CanvasTexture(e), bump = new THREE.CanvasTexture(b);
  for (const t of [map, em]) t.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, em, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1, 1 / PLATE_BANDS); }
  return { map, emissive: em, bump };
}

/**
 * Let each instance of an instanced mesh show its own band of a plate tile (see plateTextures): the instance's number,
 * hashed, picks the band, so neighbouring wall segments don't repeat one another. One draw call still draws them all.
 */
export function plateBands(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_INSTANCING
  uint plateH = uint(gl_InstanceID) * 2654435761u; plateH ^= plateH >> 13u; plateH *= 2246822519u; plateH ^= plateH >> 16u;
  float plateBand = float(plateH % ${PLATE_BANDS}u) / ${PLATE_BANDS}.0;
  #ifdef USE_MAP
    vMapUv.y += plateBand;
  #endif
  #ifdef USE_EMISSIVEMAP
    vEmissiveMapUv.y += plateBand;
  #endif
  #ifdef USE_BUMPMAP
    vBumpMapUv.y += plateBand;
  #endif
#endif`);
  };
  m.customProgramCacheKey = () => 'plateBands';
  return m;
}

/** How a ship's or station's inside walls look (see hallTextures). */
export interface HallStyle {
  seed: number;
  /** the light strips down both edges of each wall */
  trim: string;
  /** the ceiling lamps, one per segment */
  lamp: string;
  /** a faint light of the panels' own, so they show in the dark: the brightest panel's colour */
  glow: string;
  /** small status lights along the strips and beside the hatches */
  status: string[];
  /** scorch marks per tile */
  scorch: number;
  /** torn, burnt-through patches per tile, with ember edges (a wreck), and their colour */
  tears?: number; ember?: string;
  /** the colour of the deck marking painted by each frame */
  stencil?: string;
  /** share of the lamps that still work (a wreck: some are dead) */
  lampsOn?: number;
}

/**
 * The inside walls of a ship, a hangar or a station hall, for a slab whose width (u) runs across it and whose length runs
 * along v (as plateTextures, and banded the same way: one tile is PLATE_BANDS wall segments long and each segment shows
 * one band, see plateBands). Each band is one bay between two bulkhead frames: a heavy frame across the wall at every
 * segment line with gusset knees at both edges; inset wall panels in slightly different tones with bevelled edges;
 * conduit runs along the length with their clamps; vent grilles; a hatch in a hazard-striped frame with a status light;
 * a painted deck marking by the frame; a ceiling lamp; lit strips down both edges; and, for a wreck, scorch, dead lamps
 * and torn patches. `hi`: draw at twice the resolution (High and Ultra), for walls the camera passes a few metres from.
 */
export function hallTextures(st: HallStyle, hi = false): { map: THREE.Texture; emissive: THREE.Texture; bump: THREE.Texture } {
  let s = st.seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const W = 512, B = 128, H = B * PLATE_BANDS, k = hi ? 2 : 1;
  const mk = () => { const c = document.createElement('canvas'); c.width = W * k; c.height = H * k; const x = c.getContext('2d')!; x.setTransform(k, 0, 0, k, 0, 0); return [c, x] as const; };
  const [a, ax] = mk(), [e, ex] = mk(), [b, bx] = mk();
  ax.fillStyle = '#8a8a8e'; ax.fillRect(0, 0, W, H); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H); bx.fillStyle = '#808080'; bx.fillRect(0, 0, W, H);
  // bays across the wall: two gutters at the edges (the light strips run there), six bays of panels between
  const edges = [0, 0.07, 0.2, 0.355, 0.5, 0.645, 0.8, 0.93, 1].map(u => Math.round(u * W));
  for (let i = 1; i < edges.length - 2; i++) {
    const x0 = edges[i] + 2, x1 = edges[i + 1] - 2, n = 2 * PLATE_BANDS, len = H / n;
    for (let j = 0; j < n; j++) {
      const y0 = j * len + 7, y1 = (j + 1) * len - 7; if (y1 - y0 < 8) continue;
      const g = 112 + Math.round(r() * 80), bump = 168 + Math.round(r() * 30);
      ax.fillStyle = `rgb(${g},${g},${g + 3})`; ax.fillRect(x0, y0, x1 - x0, y1 - y0);
      ax.fillStyle = 'rgba(255,255,255,0.22)'; ax.fillRect(x0, y0, x1 - x0, 1.5); ax.fillRect(x0, y0, 1.5, y1 - y0); // bevel catching the light
      ax.fillStyle = 'rgba(0,0,0,0.45)'; ax.fillRect(x0, y1 - 1.5, x1 - x0, 1.5); ax.fillRect(x1 - 1.5, y0, 1.5, y1 - y0);
      ex.globalAlpha = (g - 100) / 140; ex.fillStyle = st.glow; ex.fillRect(x0, y0, x1 - x0, y1 - y0); ex.globalAlpha = 1;
      bx.fillStyle = `rgb(${bump},${bump},${bump})`; bx.fillRect(x0, y0, x1 - x0, y1 - y0);
      // corner fasteners
      for (const [fx, fy] of [[x0 + 3, y0 + 3], [x1 - 5, y0 + 3], [x0 + 3, y1 - 5], [x1 - 5, y1 - 5]]) { ax.fillStyle = 'rgba(220,220,225,0.6)'; ax.fillRect(fx, fy, 2, 2); bx.fillStyle = '#fff'; bx.fillRect(fx, fy, 2, 2); }
    }
  }
  // the gutters: dark channels with the light strips, and status lights now and then
  for (const [x0, x1, u] of [[0, edges[1], 0.035], [edges[7], W, 0.965]] as const) {
    ax.fillStyle = '#26262c'; ax.fillRect(x0, 0, x1 - x0, H); bx.fillStyle = '#404040'; bx.fillRect(x0, 0, x1 - x0, H);
    const x = Math.round(u * W) - 2;
    ax.fillStyle = st.trim; ax.fillRect(x, 0, 4, H); ex.fillStyle = st.trim; ex.fillRect(x, 0, 4, H);
    for (let y = 20; y < H; y += 32) if (r() < 0.5) { const c = st.status[Math.floor(r() * st.status.length)]; const sx = x + (u < 0.5 ? 10 : -10); ex.fillStyle = c; ex.fillRect(sx, y, 3, 3); ax.fillStyle = c; ax.fillRect(sx, y, 3, 3); }
  }
  // conduits along the length: a pair on one side, one on the other, each a rounded pipe with clamps
  for (const u of [0.103, 0.127, 0.885]) {
    const x = Math.round(u * W), wpx = 7;
    const ga = ax.createLinearGradient(x, 0, x + wpx, 0); ga.addColorStop(0, '#2a2a30'); ga.addColorStop(0.45, '#b8b8bc'); ga.addColorStop(1, '#202024');
    ax.fillStyle = ga; ax.fillRect(x, 0, wpx, H);
    const gb = bx.createLinearGradient(x, 0, x + wpx, 0); gb.addColorStop(0, '#606060'); gb.addColorStop(0.5, '#ffffff'); gb.addColorStop(1, '#606060');
    bx.fillStyle = gb; bx.fillRect(x, 0, wpx, H); ex.fillStyle = '#000'; ex.fillRect(x, 0, wpx, H);
    for (let y = 10; y < H; y += 32) { ax.fillStyle = '#18181c'; ax.fillRect(x - 2, y, wpx + 4, 3); bx.fillStyle = '#f0f0f0'; bx.fillRect(x - 2, y, wpx + 4, 3); }
  }
  // per bay (band): a vent grille or two, a hatch in a hazard frame with its status light, a lamp, the deck code
  for (let k2 = 0; k2 < PLATE_BANDS; k2++) {
    const y0 = k2 * B;
    for (let v = 0; v < 1 + Math.round(r()); v++) {
      const gx = edges[2 + Math.floor(r() * 4)] + 8 + r() * 30, gy = y0 + 18 + r() * 80;
      ax.fillStyle = '#141418'; ax.fillRect(gx, gy, 34, 18); bx.fillStyle = '#202020'; bx.fillRect(gx, gy, 34, 18); ex.fillStyle = '#000'; ex.fillRect(gx, gy, 34, 18);
      for (let sl = 0; sl < 6; sl++) { ax.fillStyle = '#5a5a60'; ax.fillRect(gx + 2, gy + 2 + sl * 2.7, 30, 1.2); bx.fillStyle = '#a0a0a0'; bx.fillRect(gx + 2, gy + 2 + sl * 2.7, 30, 1.2); }
    }
    // the hatch
    const bay = 2 + Math.floor(r() * 4), hx = edges[bay] + (edges[bay + 1] - edges[bay] - 40) / 2, hy = y0 + 30 + r() * 30;
    const hz = ax.createPattern((() => { const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d')!; x.fillStyle = '#1a1712'; x.fillRect(0, 0, 12, 12); x.fillStyle = '#d8a020'; x.beginPath(); x.moveTo(0, 0); x.lineTo(6, 0); x.lineTo(0, 6); x.fill(); x.beginPath(); x.moveTo(12, 0); x.lineTo(12, 6); x.lineTo(6, 12); x.lineTo(0, 12); x.fill(); return c; })(), 'repeat')!;
    ax.fillStyle = hz; ax.fillRect(hx, hy, 40, 52);
    ax.fillStyle = '#3a3a40'; ax.fillRect(hx + 4, hy + 4, 32, 44); ax.fillStyle = 'rgba(255,255,255,0.2)'; ax.fillRect(hx + 4, hy + 4, 32, 1.5);
    ax.fillStyle = '#202024'; ax.fillRect(hx + 18, hy + 6, 4, 40); // the split between the doors
    bx.fillStyle = '#e8e8e8'; bx.fillRect(hx, hy, 40, 52); bx.fillStyle = '#909090'; bx.fillRect(hx + 4, hy + 4, 32, 44); bx.fillStyle = '#303030'; bx.fillRect(hx + 18, hy + 6, 4, 40);
    ex.fillStyle = '#000'; ex.fillRect(hx, hy, 40, 52);
    const sc = st.status[Math.floor(r() * st.status.length)]; ex.fillStyle = sc; ex.fillRect(hx + 44, hy + 6, 4, 4); ax.fillStyle = sc; ax.fillRect(hx + 44, hy + 6, 4, 4);
    // the ceiling lamp: a lit panel across the middle bays, with a soft spill
    if (r() < (st.lampsOn ?? 1)) {
      const lx = edges[3] + 6, lw = edges[5] - edges[3] - 12, ly = y0 + 96;
      const spill = ex.createRadialGradient(lx + lw / 2, ly + 4, 0, lx + lw / 2, ly + 4, lw * 0.7); spill.addColorStop(0, st.lamp + '55'); spill.addColorStop(1, st.lamp + '00');
      ex.fillStyle = spill; ex.fillRect(lx - lw * 0.2, ly - lw * 0.5, lw * 1.4, lw);
      ex.fillStyle = st.lamp; ex.fillRect(lx, ly, lw, 8); ax.fillStyle = st.lamp; ax.fillRect(lx, ly, lw, 8);
    } else { ax.fillStyle = '#2a2a2e'; ax.fillRect(edges[3] + 6, y0 + 96, edges[5] - edges[3] - 12, 8); }
    if (st.stencil) {
      // a painted deck marking by the frame: a block and a run of bars (no letters: the far wall shows this mirrored)
      ax.fillStyle = st.stencil; ax.globalAlpha = 0.5;
      const mx = edges[1] + 30, my = y0 + 14, bars = 2 + Math.floor(r() * 4);
      ax.fillRect(mx, my, 16, 16);
      for (let q = 0; q < bars; q++) ax.fillRect(mx + 22 + q * 7, my + 3, 4, 10);
      ax.globalAlpha = 1;
    }
  }
  // scorch, and torn patches with ember rims (wrecks)
  for (let i = 0; i < st.scorch; i++) {
    const x = r() * W, y = r() * H, rad = 12 + r() * 40;
    for (const dy of [-H, 0, H]) for (const [cx, c] of [[ax, 'rgba(8,6,10,0.78)'], [ex, 'rgba(0,0,0,0.8)']] as const) {
      const g = cx.createRadialGradient(x, y + dy, 0, x, y + dy, rad); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
      cx.fillStyle = g; cx.fillRect(x - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
  // torn patches: a jagged hole with soot round it and only a few edges still glowing, so it reads as damage, not a decal
  for (let i = 0; i < (st.tears ?? 0); i++) {
    const cx = (0.25 + r() * 0.5) * W, cy = 24 + r() * (H - 48), rx = 7 + r() * 9, ry = 5 + r() * 6, pts: [number, number][] = [];
    for (let q = 0; q < 13; q++) { const t = (q / 13) * Math.PI * 2, j = 0.5 + r() * 0.65; pts.push([Math.cos(t) * rx * j, Math.sin(t) * ry * j]); }
    for (const [cx2, c] of [[ax, 'rgba(6,4,8,0.85)'], [ex, 'rgba(0,0,0,0.9)']] as const) {
      const g = cx2.createRadialGradient(cx, cy, 0, cx, cy, rx * 2.4); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
      cx2.fillStyle = g; cx2.fillRect(cx - rx * 2.4, cy - rx * 2.4, rx * 4.8, rx * 4.8);
    }
    const pa = new Path2D(); pts.forEach(([px, py], q) => q ? pa.lineTo(cx + px, cy + py) : pa.moveTo(cx + px, cy + py)); pa.closePath();
    ax.fillStyle = '#060508'; ax.fill(pa); bx.fillStyle = '#000'; bx.fill(pa); ex.fillStyle = '#000'; ex.fill(pa);
    ex.strokeStyle = st.ember ?? '#c85a20'; ex.lineWidth = 0.9; ex.globalAlpha = 0.7;
    for (let q = 0; q < pts.length; q++) if (r() < 0.45) { const [x0, y0] = pts[q], [x1, y1] = pts[(q + 1) % pts.length]; ex.beginPath(); ex.moveTo(cx + x0, cy + y0); ex.lineTo(cx + x1, cy + y1); ex.stroke(); }
    ex.globalAlpha = 1;
  }
  // bulkhead frames across the full width at every segment line, standing proud, with gusset knees at both edges
  for (let k2 = 0; k2 <= PLATE_BANDS; k2++) {
    const y = k2 * B;
    ax.fillStyle = '#1c1c22'; ax.fillRect(0, y - 6, W, 12); ax.fillStyle = 'rgba(215,215,225,0.55)'; ax.fillRect(0, y - 6, W, 1.5); ax.fillRect(0, y + 4.5, W, 1);
    bx.fillStyle = '#f4f4f4'; bx.fillRect(0, y - 5, W, 10); ex.fillStyle = '#000'; ex.fillRect(0, y - 6, W, 12);
    for (const [x, dir] of [[edges[1], 1], [edges[7], -1]] as const) for (const sy of [-1, 1]) {
      const pa = new Path2D(); pa.moveTo(x, y); pa.lineTo(x + dir * 26, y); pa.lineTo(x, y + sy * 26); pa.closePath();
      ax.fillStyle = '#2c2c32'; ax.fill(pa); bx.fillStyle = '#d8d8d8'; bx.fill(pa); ex.fillStyle = '#000'; ex.fill(pa);
    }
  }
  const map = new THREE.CanvasTexture(a), em = new THREE.CanvasTexture(e), bump = new THREE.CanvasTexture(b);
  for (const t of [map, em]) t.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, em, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1, 1 / PLATE_BANDS); }
  return { map, emissive: em, bump };
}

/** what a plated or hall wall's material needs besides its look: its colour, how bright its own light is, the scene's
 * reflections, `plain` (Low: no bump map) and `hi` (High and Ultra: textures at twice the resolution) */
export interface WallLook {
  color: THREE.ColorRepresentation; glow: number; env: THREE.Texture | null; plain?: boolean; hi?: boolean; bumpScale?: number; roughness?: number; metalness?: number;
  /** how many times the tile repeats across the wall (a wall much wider than 90 m keeps its plates the usual size) */
  across?: number;
}

function wallMaterial(t: { map: THREE.Texture; emissive: THREE.Texture; bump: THREE.Texture }, o: WallLook) {
  if (o.plain) t.bump.dispose();
  for (const x of [t.map, t.emissive, t.bump]) x.repeat.x = o.across ?? 1;
  const m = plateBands(new THREE.MeshStandardMaterial({ color: o.color, map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: o.glow,
    bumpMap: o.plain ? null : t.bump, bumpScale: o.bumpScale ?? 1.3, roughness: o.roughness ?? 0.58, metalness: o.metalness ?? 0.55, envMap: o.env, envMapIntensity: 0.45 }));
  m.userData.noDetail = true; // (its own panels: no procedural plating on top)
  return m;
}
/** A banded material of hull plating (plateTextures) for instanced wall slabs: u across the wall, v along it. */
export function plateMaterial(st: PlateStyle, o: WallLook) { return wallMaterial(plateTextures(st, o.hi), o); }
/** A banded material of inside walls (hallTextures) for instanced wall slabs: u across the wall, v along it. */
export function hallMaterial(st: HallStyle, o: WallLook) { return wallMaterial(hallTextures(st, o.hi), o); }

/**
 * The same plated or hall wall (plateMaterial, hallMaterial, plateBands) for a slab of another width: its maps cloned
 * (they share the images, so nothing is uploaded twice) and repeated `across` times over the slab's width, so a wall
 * three times as wide keeps its plates the usual size. `color`: a new tint.
 */
export function wallVariant(m: THREE.MeshStandardMaterial, across: number, color?: THREE.ColorRepresentation) {
  const v = m.clone();
  for (const k of ['map', 'emissiveMap', 'bumpMap'] as const) {
    const t = m[k]; if (!t) continue;
    const c = t.clone(); c.repeat.x = t.repeat.x * across; v[k] = c;
  }
  if (color !== undefined) v.color.set(color);
  return plateBands(v);
}

export function checkerTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 16; const x = c.getContext('2d')!;
  for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#ffffff' : '#111111'; x.fillRect(i * 8, j * 8, 8, 8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; return t;
}

/** Square checkered flag (the finish curtain): white squares on black, meant for additive blending. */
export function flagTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#fff';
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) x.fillRect(i * 16, j * 16, 16, 16);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6); t.magFilter = THREE.NearestFilter; return t;
}

/** Holo sign text on black with checkered end caps (the finish banner), for additive blending. */
export function bannerTexture(text: string, color: string): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 200; const x = c.getContext('2d')!;
  x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 200);
  for (const ox of [0, 944]) for (let i = 0; i < 2; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) { x.fillStyle = '#fff'; x.fillRect(ox + i * 40, j * 40, 40, 40); }
  x.strokeStyle = color; x.lineWidth = 6; x.strokeRect(92, 14, 840, 172);
  x.font = '900 112px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = color; x.shadowBlur = 24; x.fillStyle = color; x.fillText(text, 512, 106, 800);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/**
 * A cut-scene's floating read-out, on black for additive blending: fine letters between two corner brackets, a thin rule
 * under them and the faint lines of a projector. (The race's banner has chequered ends, which burn out white in a close shot.)
 */
export function holoSignTexture(text: string, color: string): THREE.Texture {
  const W = 1024, H = 200, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  const face = '600 104px "SW Title", system-ui, sans-serif'; x.font = face; x.textAlign = 'center'; x.textBaseline = 'middle';
  const sp = x as CanvasRenderingContext2D & { letterSpacing?: string }; if ('letterSpacing' in x) sp.letterSpacing = '10px';
  const w = Math.min(W - 120, x.measureText(text).width), l = W / 2 - w / 2 - 34, r = W / 2 + w / 2 + 34;
  x.globalAlpha = 0.1; x.fillStyle = color; x.fillRect(l, 26, r - l, H - 52);
  x.globalAlpha = 0.85; x.strokeStyle = color; x.lineWidth = 4;
  for (const [ex, s] of [[l, 1], [r, -1]]) { x.beginPath(); x.moveTo(ex + s * 24, 26); x.lineTo(ex, 26); x.lineTo(ex, H - 26); x.lineTo(ex + s * 24, H - 26); x.stroke(); }
  x.shadowColor = color; x.shadowBlur = 10; x.fillStyle = color; x.globalAlpha = 0.92; x.fillText(text, W / 2 + 5, 100, W - 120); x.shadowBlur = 0;
  x.globalAlpha = 0.5; x.fillRect(l + 40, H - 28, r - l - 80, 2);
  x.globalAlpha = 0.22; x.fillStyle = '#000'; for (let y = 0; y < H; y += 5) x.fillRect(0, y, W, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Yellow/black hazard stripes (hangar frames, gun deck edges). */
export function hazardTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!;
  x.fillStyle = '#16140f'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#e0a820';
  for (let i = -64; i < 128; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 16, 0); x.lineTo(i + 16 - 64, 64); x.lineTo(i - 64, 64); x.closePath(); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
