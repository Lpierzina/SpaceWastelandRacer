import * as THREE from 'three';
import { rng } from '../core/rng';

/**
 * Nebula banks: big soft cloud sprites hung at depth round a scene, so a camera move has something to parallax
 * against (the sky texture behind them never moves). Gas is additive and tinted (the nebula's magentas and violets);
 * dust is drawn normally and dark, so it lays lanes across the glow and the ships behind it. A bank fades out as the
 * camera comes near it (from 0.9 of its size down to 0.35), so a shot can fly through one without a wall of fog.
 */

const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** a value-noise fBm cloud with a ragged edge, white with the density in alpha (tinted by the sprite material) */
function cloud(seed: number, N = 128): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const ctx = c.getContext('2d')!, img = ctx.createImageData(N, N), d = img.data;
  const hash = (i: number, j: number, o: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + o * 74.7 + seed * 13.13) * 43758.5453; return s - Math.floor(s); };
  const noise = (x: number, y: number, o: number) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash(i, j, o), b = hash(i + 1, j, o), cc = hash(i, j + 1, o), dd = hash(i + 1, j + 1, o);
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + dd) * u * v;
  };
  const fbm = (x: number, y: number, o: number) => { let s = 0, w = 0.5, f = 1; for (let k = 0; k < 4; k++) { s += w * noise(x * f, y * f, o + k); w *= 0.5; f *= 2.03; } return s / 0.94; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, r = Math.hypot(u - 0.5, v - 0.5) * 2;
    const den = fbm(u * 4, v * 4, 0), edge = fbm(u * 3 + 7, v * 3 + 3, 9);
    const mask = 1 - smooth(0.35, 1, r + (edge - 0.5) * 0.55);
    const a = Math.min(1, Math.max(0, (den - 0.32) * 1.9)) * mask;
    const i = (y * N + x) * 4, lum = 200 + 55 * Math.min(1, den);
    d[i] = d[i + 1] = d[i + 2] = lum; d[i + 3] = Math.round(a * 255);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

let textures: THREE.Texture[] | null = null;
/** the three cloud textures, made once a page and shared (a scene's dispose must keep them) */
export function nebulaTextures(): THREE.Texture[] {
  if (!textures) textures = [11, 23, 37].map(s => { const t = new THREE.CanvasTexture(cloud(s)); t.colorSpace = THREE.SRGBColorSpace; return t; });
  return textures;
}

export interface BankSpec { p: THREE.Vector3; size: number; color: number; opacity: number; dust?: boolean }

export class NebulaBanks {
  readonly group = new THREE.Group();
  private list: { sp: THREE.Sprite; base: number }[] = [];
  /**
   * `count` banks in a shell round `center` (radius `radius`, heights within ±`spreadY`), gas tinted from `gas` and a
   * share `dustShare` of them dust; `extra` banks go exactly where a shot needs them (foreground parallax, a lane).
   */
  constructor(o: { count: number; center: THREE.Vector3; radius: [number, number]; spreadY: number; size: [number, number]; seed: number;
    gas: number[]; dust?: number; dustShare?: number; opacity?: [number, number]; extra?: BankSpec[] }) {
    const rand = rng(o.seed), tex = nebulaTextures(), specs: BankSpec[] = [...(o.extra ?? [])];
    const [o0, o1] = o.opacity ?? [0.18, 0.34];
    for (let i = 0; i < o.count; i++) {
      const a = rand() * Math.PI * 2, r = o.radius[0] + rand() * (o.radius[1] - o.radius[0]);
      const dust = rand() < (o.dustShare ?? 0.25);
      specs.push({ p: new THREE.Vector3(o.center.x + Math.cos(a) * r, o.center.y + (rand() * 2 - 1) * o.spreadY, o.center.z + Math.sin(a) * r),
        size: o.size[0] + rand() * (o.size[1] - o.size[0]), color: dust ? (o.dust ?? 0x120818) : o.gas[Math.floor(rand() * o.gas.length)],
        opacity: dust ? o1 * 1.6 : o0 + rand() * (o1 - o0), dust });
    }
    specs.forEach((s, i) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex[i % tex.length], color: s.color, transparent: true, depthWrite: false, fog: false,
        blending: s.dust ? THREE.NormalBlending : THREE.AdditiveBlending, rotation: rand() * Math.PI * 2, opacity: s.opacity }));
      sp.position.copy(s.p); sp.scale.setScalar(s.size); sp.renderOrder = s.dust ? -1 : 0;
      this.group.add(sp); this.list.push({ sp, base: s.opacity });
    });
  }
  /** fade the banks the camera is close to; `k` scales them all (0 hides the nebula's clouds) */
  update(camera: THREE.Camera, k = 1) {
    for (const b of this.list) {
      const s = b.sp.scale.x, f = smooth(0.35 * s, 0.9 * s, b.sp.position.distanceTo(camera.position)) * k;
      b.sp.material.opacity = b.base * f; b.sp.visible = f > 0.003;
    }
  }
}
