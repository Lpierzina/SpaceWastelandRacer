import { disposeTree } from './dispose';
import { greeble } from './greeble';
import * as THREE from 'three';
import { SH, SHIPS } from './art/ships.js';
import type { ShipKind } from '../data/racers';

/** concept-art units -> world units */
export const K = 0.045;
type Poly = [number, number][];
interface Part { poly: Poly; depth: number; y: number }
interface ShipShape { parts: Part[]; engines: [number, number, number][]; engineColor: number; canopy: [number, number, number, number, number]; side: number }

const rect = (x: number, y: number, w: number, h: number): Poly => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const mirror = (p: Poly): Poly => p.map(([x, y]) => [-x, y] as [number, number]).reverse();

// Silhouettes match the polygons in the concept painter (docs/concept/concept/ships.js).
const SHAPES: Record<ShipKind, ShipShape> = {
  scrap: {
    parts: [
      { poly: [[0, -122], [20, -84], [28, 38], [22, 100], [-22, 100], [-28, 38], [-20, -84]], depth: 34, y: 0 },
      { poly: [[-24, -12], [-140, 38], [-152, 70], [-120, 72], [-26, 58]], depth: 9, y: 6 },
      { poly: [[24, -2], [96, 20], [102, 58], [26, 56]], depth: 9, y: 6 },
      { poly: rect(76, 22, 20, 50), depth: 20, y: 4 },
      { poly: rect(-20, 92, 40, 18), depth: 26, y: 2 },
    ],
    engines: [[0, 110, 1], [86, 72, 0.5]], engineColor: 0xff8a30, canopy: [0, -64, 11, 24, 0x46c2b0], side: 0x5a2a14,
  },
  phantom: {
    parts: [
      { poly: [[0, -150], [9, -70], [16, 50], [12, 112], [-12, 112], [-16, 50], [-9, -70]], depth: 24, y: 0 },
      { poly: [[12, -4], [112, 88], [118, 104], [14, 70]], depth: 6, y: 6 },
      { poly: mirror([[12, -4], [112, 88], [118, 104], [14, 70]]), depth: 6, y: 6 },
      { poly: [[8, -56], [34, -34], [34, -28], [9, -38]], depth: 4, y: 10 },
      { poly: mirror([[8, -56], [34, -34], [34, -28], [9, -38]]), depth: 4, y: 10 },
    ],
    engines: [[-9, 114, 0.55], [9, 114, 0.55]], engineColor: 0xff4fd0, canopy: [0, -52, 7, 28, 0x9a4ad8], side: 0x6a1050,
  },
  hauler: {
    parts: [
      { poly: rect(-70, -96, 140, 210), depth: 46, y: 0 },
      { poly: [[-90, -92], [90, -92], [64, -136], [-64, -136]], depth: 26, y: 4 },
      { poly: rect(68, -46, 36, 140), depth: 36, y: 2 },
      { poly: rect(-104, -46, 36, 140), depth: 36, y: 2 },
    ],
    engines: [[-54, 118, 0.6], [-19, 118, 0.6], [19, 118, 0.6], [54, 118, 0.6]], engineColor: 0xff9a40, canopy: [0, -70, 30, 9, 0x40e0ff], side: 0x2a3418,
  },
  drone: {
    parts: [
      { poly: [[0, -116], [152, 72], [112, 86], [0, 52], [-112, 86], [-152, 72]], depth: 10, y: 0 },
      { poly: [[0, -100], [14, -20], [10, 50], [-10, 50], [-14, -20]], depth: 22, y: 0 },
    ],
    engines: [[-40, 56, 0.55], [0, 56, 0.65], [40, 56, 0.55]], engineColor: 0x3ff0ff, canopy: [0, -36, 11, 11, 0x3ff0ff], side: 0x101219,
  },
};

const textureCache = new Map<ShipKind, HTMLCanvasElement>();

/** Paint the concept artwork (with patina) into a canvas. Also used for menu thumbnails. */
export function shipArt(kind: ShipKind, size = 512): HTMLCanvasElement {
  const key = kind; const cached = textureCache.get(key); if (cached && cached.width === size) return cached;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d')!;
  SH.noFx = true; SH.res = 1.8;
  x.translate(size / 2, size / 2); x.scale(size / 320, size / 320);
  SHIPS[({ scrap: 'scrap', phantom: 'phantom', hauler: 'hauler', drone: 'drone' } as const)[kind]].draw(x);
  SH.noFx = false; SH.res = 0;
  textureCache.set(key, c);
  return c;
}

export interface ShipModel { group: THREE.Group; flames: THREE.Mesh[]; glows: THREE.Sprite[]; baseFlame: number[]; engineColor: THREE.Color }

/** `livery`: a colour to paint over the stock art (your campaign ship, so it stands apart from the legend's). */
export function buildShip(kind: ShipKind, glowTex: THREE.Texture, env: THREE.Texture | null, livery?: string): ShipModel {
  const shape = SHAPES[kind];
  const tex = new THREE.CanvasTexture(shipArt(kind));
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  tex.repeat.set(1 / (320 * K), 1 / (320 * K)); tex.offset.set(0.5, 0.5);
  const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.35, envMap: env, envMapIntensity: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 });
  const side = new THREE.MeshStandardMaterial({ color: shape.side, roughness: 0.6, metalness: 0.5, envMap: env, envMapIntensity: 0.5 });
  if (livery) {
    const lc = new THREE.Color(livery);
    top.color.set(0xffffff).lerp(lc, 0.45);
    side.color.copy(lc).multiplyScalar(0.45); side.emissive.copy(lc); side.emissiveIntensity = 0.35;
  }
  const group = new THREE.Group();
  const hull = new THREE.Group(); group.add(hull);
  for (const p of shape.parts) {
    const s = new THREE.Shape(p.poly.map(([x, y]) => new THREE.Vector2(x * K, -y * K)));
    const depth = p.depth * K;
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.18, bevelSize: 0.08, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2); // shape plane -> horizontal, extrusion goes up
    geo.translate(0, p.y * K - depth / 2, 0);
    const m = new THREE.Mesh(geo, [top, side]);
    hull.add(m);
  }
  const [cx, cy, rx, ry, col] = shape.canopy;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: col, roughness: 0.08, metalness: 0.1, envMap: env, envMapIntensity: 1.4, emissive: col, emissiveIntensity: kind === 'drone' ? 2.5 : 0.35, transparent: true, opacity: 0.92 }));
  dome.scale.set(rx * K, (kind === 'hauler' ? 6 : 10) * K, ry * K); dome.position.set(cx * K, 0.9, cy * K);
  hull.add(dome);
  // machinery: a little on top, more on the belly
  const seed = { scrap: 3, phantom: 5, hauler: 7, drone: 11 }[kind];
  hull.add(greeble(hull, { count: kind === 'hauler' ? 30 : 14, size: 0.32, seed, lights: 0.1, facing: new THREE.Vector3(0, 1, 0), minDot: 0.7, color: shape.side }));
  hull.add(greeble(hull, { count: kind === 'hauler' ? 40 : 24, size: 0.4, seed: seed + 1, lights: 0.15, facing: new THREE.Vector3(0, -1, 0), minDot: 0.6 }));
  // navigation lights at the tips: red to port, green to starboard, white on the tail
  let minX = Infinity, maxX = -Infinity, tipL = 0, tipR = 0, tail = 0;
  for (const p of shape.parts) for (const [x, y] of p.poly) { if (x < minX) { minX = x; tipL = y; } if (x > maxX) { maxX = x; tipR = y; } tail = Math.max(tail, y); }
  for (const [x, y, c] of [[minX, tipL, 0xff3030], [maxX, tipR, 0x30ff70], [0, tail, 0xffffff]] as const) {
    const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    n.position.set(x * K, 0.5, y * K); n.scale.setScalar(0.9); group.add(n);
  }
  const color = new THREE.Color(shape.engineColor);
  // unit cone: base at z=0, tip at z=+1 (points backwards)
  const flameGeo = new THREE.ConeGeometry(0.8, 1, 14, 1, true); flameGeo.rotateX(Math.PI / 2); flameGeo.translate(0, 0, 0.5);
  const flames: THREE.Mesh[] = [], glows: THREE.Sprite[] = [], baseFlame: number[] = [];
  for (const [ex, ey, sz] of shape.engines) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(sz * 0.9, sz * 1.1, 1.2, 12, 1, true), side);
    nozzle.rotation.x = Math.PI / 2; nozzle.position.set(ex * K, 0.2, ey * K); hull.add(nozzle);
    // the nozzle's lip and its glowing throat
    const lip = new THREE.Mesh(new THREE.TorusGeometry(sz * 1.05, sz * 0.14, 6, 16), side); lip.position.set(ex * K, 0.2, ey * K + 0.6); hull.add(lip);
    const throat = new THREE.Mesh(new THREE.CircleGeometry(sz * 0.85, 16), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2.4), toneMapped: false }));
    throat.position.set(ex * K, 0.2, ey * K + 0.35); hull.add(throat);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.position.set(ex * K, 0.2, ey * K + 0.4); glow.scale.setScalar(sz * 4); group.add(glow); glows.push(glow);
    const flame = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(0xffffff), 0.3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.75 }));
    flame.position.set(ex * K, 0.2, ey * K + 0.5); flame.scale.set(sz, sz, 1); group.add(flame); flames.push(flame); baseFlame.push(sz);
  }
  group.userData.engine = { kind: 'small', ref: 6 };
  return { group, flames, glows, baseFlame, engineColor: color };
}

/** Free a ship's GPU resources. Textures shared between ships (glow sprite, environment map) are left alone. */
export function disposeShip(model: ShipModel, shared: (THREE.Texture | null)[]) { disposeTree(model.group, shared); }
