import * as THREE from 'three';

/** Soft round sprite used for glows, engine flames and particles. */
export function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!; const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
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
 * of their own; the bump map raises the panels and sinks the seams, so they catch the light.
 */
export function plateTextures(st: PlateStyle): { map: THREE.Texture; emissive: THREE.Texture; bump: THREE.Texture } {
  let s = st.seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const W = 512, H = 128 * PLATE_BANDS;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')!] as const; };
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

/** Yellow/black hazard stripes (hangar frames, gun deck edges). */
export function hazardTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!;
  x.fillStyle = '#16140f'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#e0a820';
  for (let i = -64; i < 128; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 16, 0); x.lineTo(i + 16 - 64, 64); x.lineTo(i - 64, 64); x.closePath(); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
