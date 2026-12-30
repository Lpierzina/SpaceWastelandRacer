import * as THREE from 'three';
import type { Particles } from './battle';
import { buildShip, type ShipModel } from './shipMesh';
import { holoSignTexture } from './textures';
import type { ShipKind } from '../data/racers';
import { comfort } from './comfort';

/**
 * Pieces shared by the openers of circuits 1-3 (render/graveyardCutscene.ts, titansCutscene.ts, jadeheartCutscene.ts):
 * a pack of racers flying +Z down x = y = 0, race gates that light in turn, floating labels, names painted on hulls.
 * These scenes work at the battle scenes' scale (hundreds of units), like the openers of circuits 4-10.
 */

export const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** 0 before `a`, 1 from a + inS to b - outS, 0 after `b` */
export const win = (t: number, a: number, b: number, inS = 0.4, outS = 0.4) => Math.min(smooth((t - a) / inS), 1 - smooth((t - b + outS) / outS));
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A piecewise-straight path through [time, value] points (held flat before the first and after the last). */
export function along(points: [number, number][]) {
  return (t: number) => {
    if (t <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) if (t <= points[i][0]) { const [t0, z0] = points[i - 1], [t1, z1] = points[i]; return z0 + (z1 - z0) * (t - t0) / (t1 - t0); }
    return points[points.length - 1][1];
  };
}

/** change the lens (degrees from top to bottom of the window): long for something far off, wide for something close */
export function lens(cam: THREE.PerspectiveCamera, fov: number) { if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); } }

/** A floating read-out that turns to face the camera; starts hidden. */
export function label(text: string, color: string, w: number) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, w * 200 / 1024), new THREE.MeshBasicMaterial({ map: holoSignTexture(text, color), transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
}
export function showLabel(m: THREE.Mesh, p: THREE.Vector3, cam: THREE.Vector3, opacity: number) {
  m.position.copy(p); m.lookAt(cam); (m.material as THREE.MeshBasicMaterial).opacity = opacity; m.visible = opacity > 0.01;
}

/** A name painted down a hull in big worn letters (a plane: place and turn it to lie on the hull side). */
export function paintedName(text: string, color: string, w: number) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const x = c.getContext('2d')!;
  x.font = '900 190px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
  x.fillText(text, 1024, 136, 1960);
  // worn: scratch it back to bare metal in streaks
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) { const px = (i * 7919) % 2048, py = (i * 104729) % 256; x.globalAlpha = 0.25 + ((i * 31) % 50) / 100; x.fillRect(px, py, 6 + (i % 40), 2 + (i % 5)); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, w / 8), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, metalness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}

export interface Gate { ring: THREE.Mesh; mat: THREE.MeshBasicMaterial; beacons: THREE.Sprite[]; z: number; at: number }
/** Race gates down the line at these z: a ring with four beacons; each lights at `at` (set later), a flash on the way */
export function gates(scene: THREE.Scene, glow: THREE.Texture, zs: number[], radius: number, color: number): Gate[] {
  const geo = new THREE.TorusGeometry(radius, 2.4, 6, 48);
  return zs.map(z => {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const ring = new THREE.Mesh(geo, mat); ring.position.z = z; scene.add(ring);
    const beacons = [0, 1, 2, 3].map(i => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      const a = i * Math.PI / 2 + Math.PI / 4; sp.position.set(Math.cos(a) * radius, Math.sin(a) * radius, z); sp.scale.setScalar(18); scene.add(sp); return sp;
    });
    return { ring, mat, beacons, z, at: Infinity };
  });
}
export function updateGates(gs: Gate[], t: number) {
  for (const g of gs) {
    const u = t - g.at, on = u >= 0 ? 1 : 0, flash = u >= 0 ? Math.max(0, 1 - u / 0.5) * comfort.flash : 0;
    g.mat.opacity = 0.15 + on * 0.6 + flash * 0.4;
    for (const b of g.beacons) { b.material.opacity = 0.1 + on * 0.8; b.scale.setScalar(18 + flash * 40); }
  }
}

export interface PackRacer { kind: ShipKind; livery?: string; x: number; y: number; lag: number }
/** The racers: shown from `from`, the leader at `lead(t)` down +Z and the rest `lag` behind it, bobbing a little. */
export class Pack {
  readonly models: ShipModel[] = [];
  constructor(scene: THREE.Scene, glow: THREE.Texture, env: THREE.Texture, private racers: PackRacer[], private rand: () => number, scale = 3.2) {
    for (const r of racers) { const m = buildShip(r.kind, glow, env, r.livery); m.group.scale.setScalar(scale); m.group.visible = false; m.group.userData.engine = { kind: 'small', ref: 60 }; scene.add(m.group); this.models.push(m); } // heard as they pass the camera
  }
  get lead() { return this.models[0].group.position; }
  /** `shift(i, z)`: extra (dx, dy) for racer i at z (a weave, a dive) */
  update(t: number, show: boolean, leadZ: number, trails: Particles | null, shift?: (i: number, z: number, out: THREE.Vector2) => void) {
    const d = new THREE.Vector2(), w = new THREE.Vector3();
    this.models.forEach((m, i) => {
      const r = this.racers[i], g = m.group; g.visible = show;
      if (!show) return;
      const z = leadZ - r.lag; d.set(0, 0); shift?.(i, z, d);
      g.position.set(r.x + d.x + Math.sin(t * 1.3 + i) * 3, r.y + d.y + Math.sin(t * 1.1 + i * 2) * 2, z);
      g.rotation.set(0, Math.PI, Math.sin(t * 1.5 + i) * 0.12 - d.x * 0.004);
      m.flames.forEach((f, k) => { const b = m.baseFlame[k]; f.scale.set(b, b, b * 7 * (0.9 + this.rand() * 0.2)); });
      if (trails) for (const s of m.glows) trails.emit(s.getWorldPosition(w), 3, m.engineColor, t, 0.3);
    });
  }
}
