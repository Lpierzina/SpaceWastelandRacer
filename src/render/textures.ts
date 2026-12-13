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
