import * as THREE from 'three';
import { greeble } from './greeble';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Faction } from './battle';
import { windowTexture } from './textures';

/**
 * Detailed capital ships for the opening cut-scene. Two original designs:
 * - Coalition carrier: a ribbed, segmented spine, an armoured prow, two flight pods with launch bays,
 *   a stepped superstructure and command tower, rows of point-defence (flak) turrets and a six-nozzle engine block.
 * - Thrask warship: a long octagonal hull with a needle bow, three swept blades with teeth and glowing slits,
 *   overlapping armour scales, a burning "eye" at the bow and a ring of engines.
 * Every part is merged into one mesh per material, so a ship is a handful of draw calls however busy it looks.
 * Local frame: bow along +X, Y up, beam along Z.
 */

type MatKey = 'hull' | 'plate' | 'dark' | 'accent';
export type CapitalMats = Record<MatKey, THREE.Material>;

export function capitalMaterials(f: Faction, seed: number): CapitalMats {
  const { map, emissive } = windowTexture(seed, f.base, f.warm);
  return {
    hull: new THREE.MeshStandardMaterial({ color: f.hull, map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.62, metalness: 0.5, fog: false }),
    plate: new THREE.MeshStandardMaterial({ color: new THREE.Color(f.hull).multiplyScalar(0.72), roughness: 0.55, metalness: 0.65, fog: false }),
    dark: new THREE.MeshStandardMaterial({ color: new THREE.Color(f.hull).multiplyScalar(0.36), roughness: 0.5, metalness: 0.75, fog: false }),
    accent: new THREE.MeshBasicMaterial({ color: new THREE.Color(f.accent).multiplyScalar(1.5), fog: false }),
  };
}

export interface CapitalShip {
  group: THREE.Group;
  /** main gun muzzles and point-defence (flak) turrets, local */
  turrets: THREE.Vector3[]; pd: THREE.Vector3[];
  /** blinking running lights */
  lights: { sp: THREE.Sprite; ph: number; rate: number }[];
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const TILE = 150; // world units per repeat of the window texture

/** Box whose UVs are scaled to its size, so window rows keep the same spacing on every part of the hull. */
function uvBox(w: number, h: number, d: number, off: number) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / TILE + off, uv.getY(k) * dims[f][1] / TILE); }
  return g;
}

class Kit {
  readonly parts: Record<MatKey, THREE.BufferGeometry[]> = { hull: [], plate: [], dark: [], accent: [] };
  constructor(private rand: () => number) {}
  add(mat: MatKey, g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(1, 1, 1)));
    this.parts[mat].push(g); return g;
  }
  box(mat: MatKey, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    return this.add(mat, uvBox(w, h, d, this.rand()), x, y, z, rx, ry, rz);
  }
  /** cylinder lying along X */
  cylX(mat: MatKey, r0: number, r1: number, len: number, x: number, y: number, z: number, seg = 10, rx = 0) {
    return this.add(mat, new THREE.CylinderGeometry(r1, r0, len, seg), x, y, z, rx, 0, -Math.PI / 2);
  }
  build(mats: CapitalMats): THREE.Group {
    const g = new THREE.Group();
    for (const k of Object.keys(this.parts) as MatKey[]) {
      const list = this.parts[k]; if (!list.length) continue;
      const merged = mergeGeometries(list.map(p => (p.index ? p.toNonIndexed() : p)));
      for (const p of list) p.dispose();
      if (merged) g.add(new THREE.Mesh(merged, mats[k]));
    }
    return g;
  }
}

function sprite(glow: THREE.Texture, color: number, size: number, x: number, y: number, z: number, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity }));
  s.position.set(x, y, z); s.scale.setScalar(size); return s;
}

/** small point-defence turret: a base and two thin barrels, pointing `dir` (+1 up, -1 down) */
function pdTurret(kit: Kit, B: number, x: number, y: number, z: number, dir: number, rand: () => number) {
  const s = B * 0.05;
  kit.box('dark', s * 1.4, s * 0.8, s * 1.4, x, y, z);
  const a = rand() * Math.PI * 2, tilt = 0.3 + rand() * 0.5;
  for (const k of [-1, 1]) kit.box('dark', s * 2.2, s * 0.22, s * 0.22, x + Math.cos(a) * s, y + dir * s * 0.6, z + Math.sin(a) * s + k * s * 0.35, 0, -a, dir * tilt);
}

/** big twin-gun main battery */
function mainTurret(kit: Kit, B: number, H: number, x: number, y: number, z: number, aim: number, flip = 1) {
  kit.add('dark', new THREE.CylinderGeometry(B * 0.11, B * 0.13, H * 0.12, 10), x, y, z, flip < 0 ? Math.PI : 0);
  kit.box('plate', B * 0.2, H * 0.1, B * 0.16, x, y + flip * H * 0.08, z);
  for (const k of [-1, 1]) kit.box('dark', B * 0.34, B * 0.035, B * 0.035, x + Math.cos(aim) * B * 0.18, y + flip * H * 0.1, z - Math.sin(aim) * B * 0.18 + k * B * 0.05, 0, aim, 0.06 * flip);
}

/** Coalition carrier. len: overall length. */
export function coalitionCapital(len: number, f: Faction, mats: CapitalMats, glow: THREE.Texture, rand: () => number, low: boolean): CapitalShip {
  const kit = new Kit(rand), L = len, B = L * 0.12, H = L * 0.08;
  const turrets: THREE.Vector3[] = [], pd: THREE.Vector3[] = [];
  // segmented spine with heavy ribs between the segments
  const x0 = -0.42 * L, x1 = 0.28 * L, nSeg = 6, seg = (x1 - x0) / nSeg;
  for (let i = 0; i < nSeg; i++) {
    const cx = x0 + (i + 0.5) * seg;
    kit.box('hull', seg * 0.94, H, B, cx, 0, 0);
    kit.box('plate', seg * 0.78, H * 0.1, B * 0.72, cx, H * 0.55, 0);                 // dorsal armour
    kit.box('plate', seg * 0.7, H * 0.55, B * 0.06, cx, -H * 0.05, B * 0.52);         // side armour belts
    kit.box('plate', seg * 0.7, H * 0.55, B * 0.06, cx, -H * 0.05, -B * 0.52);
    if (i > 0) kit.box('dark', seg * 0.07, H * 1.14, B * 1.1, x0 + i * seg, 0, 0);    // ribs
  }
  // armoured prow: a wide, flat head stepped in layers, ending in a blunt wedge
  kit.box('hull', 0.16 * L, H * 1.12, B * 1.32, 0.36 * L, 0, 0);
  kit.box('plate', 0.13 * L, H * 0.14, B * 1.16, 0.355 * L, H * 0.62, 0);
  kit.box('plate', 0.1 * L, H * 0.12, B * 0.9, 0.35 * L, H * 0.74, 0);
  for (const s of [-1, 1]) kit.box('plate', 0.14 * L, H * 0.8, B * 0.08, 0.36 * L, -H * 0.04, s * B * 0.7);
  const nose = new THREE.ConeGeometry(B * 0.93, 0.11 * L, 4); nose.rotateY(Math.PI / 4); nose.scale((H * 1.12) / (B * 1.32), 1, 1); // flat wedge
  kit.add('hull', nose, 0.495 * L, 0, 0, 0, 0, -Math.PI / 2);
  kit.box('dark', 0.02 * L, H * 0.5, B * 1.0, 0.445 * L, -H * 0.2, 0);                // prow ventral intake
  // flight pods on both flanks, with launch bays and runway lights
  const podB = B * 0.42, podH = H * 0.62, pX0 = -0.22 * L, pX1 = 0.33 * L, podLen = pX1 - pX0, podZ = B / 2 + podB / 2 + B * 0.2, pc = (pX0 + pX1) / 2;
  for (const s of [-1, 1]) {
    kit.box('hull', podLen, podH, podB, pc, -H * 0.06, s * podZ);
    kit.box('plate', podLen * 0.92, podH * 0.12, podB * 0.62, pc, -H * 0.06 + podH * 0.56, s * podZ);
    kit.box('plate', podLen * 0.92, podH * 0.12, podB * 0.62, pc, -H * 0.06 - podH * 0.56, s * podZ);
    for (let i = 1; i < 6; i++) kit.box('dark', podLen * 0.025, podH * 1.1, podB * 1.08, pX0 + i * podLen / 6, -H * 0.06, s * podZ);
    kit.box('dark', podLen * 0.03, podH * 0.74, podB * 0.84, pX1 + podLen * 0.005, -H * 0.12, s * podZ);  // bay mouth
    kit.box('accent', podLen * 0.004, podH * 0.06, podB * 0.7, pX1 + podLen * 0.022, -H * 0.4, s * podZ); // bay floor lights
    for (let i = 0; i < 14; i++) kit.box('accent', B * 0.02, B * 0.02, B * 0.02, pX0 + podLen * (0.1 + i * 0.058), -H * 0.06 - podH * 0.3, s * (podZ + podB / 2 + 0.6));
    for (const k of [0.15, 0.5, 0.85]) kit.box('dark', podLen * 0.07, H * 0.28, podZ - B / 2 - podB / 2 + B * 0.04, pX0 + k * podLen, -H * 0.04, s * (B / 2 + (podZ - podB / 2 - B / 2) / 2));
  }
  // superstructure: stepped decks, the command tower, masts and a sensor dish
  kit.box('hull', 0.36 * L, H * 0.34, B * 0.56, -0.05 * L, H * 0.66, 0);
  kit.box('hull', 0.2 * L, H * 0.3, B * 0.4, -0.12 * L, H * 0.96, 0);
  kit.box('hull', 0.05 * L, H * 0.8, B * 0.2, -0.22 * L, H * 1.3, 0);
  kit.box('hull', 0.08 * L, H * 0.16, B * 0.32, -0.215 * L, H * 1.74, 0);
  kit.box('accent', 0.08 * L + 0.4, H * 0.025, B * 0.322, -0.215 * L, H * 1.72, 0);  // bridge windows
  for (const k of [-1, 1]) kit.add('dark', new THREE.CylinderGeometry(B * 0.008, B * 0.012, H * 0.9, 5), -0.23 * L, H * 2.2, k * B * 0.06);
  kit.add('dark', new THREE.CylinderGeometry(B * 0.09, B * 0.05, B * 0.02, 12), -0.19 * L, H * 1.9, 0, 0.5, 0, 0.3);
  // keel
  kit.box('dark', 0.75 * L, H * 0.24, B * 0.55, -0.05 * L, -H * 0.6, 0);
  // engine block: six nozzles in two rows, with glow
  kit.box('hull', 0.1 * L, H * 1.06, B * 1.06, -0.47 * L, 0, 0);
  kit.box('plate', 0.03 * L, H * 1.12, B * 1.12, -0.43 * L, 0, 0);
  const g = kit;
  const lights: CapitalShip['lights'] = [];
  const extras: THREE.Object3D[] = [];
  for (const yy of [-1, 1]) for (const zz of [-1, 0, 1]) {
    const y = yy * H * 0.24, z = zz * B * 0.3;
    g.cylX('dark', B * 0.11, B * 0.15, B * 0.26, -0.52 * L - B * 0.13, y, z, 12);
    extras.push(sprite(glow, f.engine, B * 0.6, -0.52 * L - B * 0.34, y, z, 0.95));
  }
  // main batteries on the spine, flak turrets everywhere
  for (let i = 0; i < 3; i++) { const x = 0.2 * L - i * 0.1 * L; mainTurret(kit, B, H, x, H * 0.62, 0, 0.3 - rand() * 0.6); turrets.push(new THREE.Vector3(x + B * 0.35, H * 0.72, 0)); }
  for (let i = 0; i < 2; i++) { const x = 0.12 * L - i * 0.2 * L; mainTurret(kit, B, H, x, -H * 0.74, 0, rand() - 0.5, -1); turrets.push(new THREE.Vector3(x + B * 0.35, -H * 0.84, 0)); }
  const nPd = low ? 14 : 24;
  for (let i = 0; i < nPd; i++) {
    const where = rand();
    let x: number, y: number, z: number, dir = 1;
    if (where < 0.4) { x = x0 + rand() * (x1 - x0); y = H * 0.62; z = (rand() < 0.5 ? -1 : 1) * B * (0.28 + rand() * 0.12); }
    else if (where < 0.75) { const s = rand() < 0.5 ? -1 : 1; x = pX0 + rand() * podLen; y = -H * 0.06 + podH * 0.62; z = s * podZ; }
    else { const s = rand() < 0.5 ? -1 : 1; x = pX0 + rand() * podLen; y = -H * 0.06 - podH * 0.62; z = s * podZ; dir = -1; }
    pdTurret(kit, B, x, y, z, dir, rand);
    pd.push(new THREE.Vector3(x, y + dir * B * 0.04, z));
  }
  // greebles: vents, plates and boxes over every surface
  const nG = low ? 70 : 150;
  for (let i = 0; i < nG; i++) {
    const r = rand(), w = B * (0.04 + rand() * 0.16), h = B * (0.02 + rand() * 0.05), d = B * (0.04 + rand() * 0.14);
    const m: MatKey = rand() < 0.6 ? 'plate' : 'dark';
    if (r < 0.45) kit.box(m, w, h, d, x0 + rand() * (x1 - x0), H * 0.5 + h / 2 + H * 0.1, (rand() - 0.5) * B * 0.9);
    else if (r < 0.7) { const s = rand() < 0.5 ? -1 : 1; kit.box(m, w, d, h, x0 + rand() * (x1 - x0), (rand() - 0.5) * H * 0.8, s * (B / 2 + B * 0.06 + h / 2)); }
    else { const s = rand() < 0.5 ? -1 : 1; kit.box(m, w, h, d, pX0 + rand() * podLen, -H * 0.06 + podH / 2 + h / 2 + podH * 0.06, s * podZ + (rand() - 0.5) * podB * 0.7); }
  }
  const group = kit.build(mats);
  group.add(greeble(group, { count: low ? 240 : 560, size: B * 0.05, seed: Math.floor(rand() * 1e4), lights: 0.16, lightColors: [f.accent, 0xffd08a, 0xffffff] }));
  for (const e of extras) group.add(e);
  // running lights: pod tips, tower top, the stern, the prow
  const L0 = [[pX1, -H * 0.06 + podH * 0.5, podZ], [pX1, -H * 0.06 + podH * 0.5, -podZ], [-0.23 * L, H * 2.65, 0], [-0.52 * L, H * 0.6, B * 0.5], [-0.52 * L, H * 0.6, -B * 0.5], [0.44 * L, H * 0.7, B * 0.6], [0.44 * L, H * 0.7, -B * 0.6]];
  L0.forEach(([x, y, z], i) => { const sp = sprite(glow, i === 2 ? 0xff4040 : i % 2 ? 0xffffff : f.accent, B * 0.22, x, y, z); group.add(sp); lights.push({ sp, ph: rand() * 6, rate: 1.2 + rand() * 1.5 }); });
  group.userData.engine = { kind: 'big', ref: len * 0.6 };
  return { group, turrets, pd, lights };
}

/** Thrask Hegemony warship. len: overall length. */
export function thraskCapital(len: number, f: Faction, mats: CapitalMats, glow: THREE.Texture, rand: () => number, low: boolean): CapitalShip {
  const kit = new Kit(rand), L = len, R = L * 0.06;
  const turrets: THREE.Vector3[] = [], pd: THREE.Vector3[] = [];
  // hull: an octagonal tube with a needle bow and a flared stern
  kit.cylX('hull', R * 1.05, R, 0.62 * L, 0, 0, 0, 8, Math.PI / 8);
  const bow = new THREE.ConeGeometry(R, 0.3 * L, 8); kit.add('hull', bow, 0.46 * L, 0, 0, Math.PI / 8, 0, -Math.PI / 2);
  kit.cylX('plate', R * 1.35, R * 1.08, 0.1 * L, -0.36 * L, 0, 0, 8, Math.PI / 8);
  kit.cylX('dark', R * 1.12, R * 1.36, 0.04 * L, -0.43 * L, 0, 0, 8, Math.PI / 8);
  // armour scales: overlapping plates down the hull, eight around
  for (let i = 0; i < 9; i++) for (let a = 0; a < 8; a++) {
    if (low && a % 2) continue;
    const ang = a * Math.PI / 4 + (i % 2) * Math.PI / 8, x = -0.28 * L + i * 0.068 * L;
    const g = uvBox(0.07 * L, R * 0.14, R * 0.72, rand());
    g.translate(0, R * 1.02, 0); g.rotateZ(-0.08); g.rotateX(ang);
    kit.add('plate', g, x, 0, 0);
  }
  // three swept blades with teeth on the outer edge and glowing slits near the root
  for (let b = 0; b < 3; b++) {
    const ang = Math.PI / 2 + b * Math.PI * 2 / 3;
    const parts: [MatKey, THREE.BufferGeometry][] = [];
    // a swept, tapering blade: long at the root, short and raked back at the tip
    const sh = new THREE.Shape([new THREE.Vector2(-0.3 * L, R * 0.9), new THREE.Vector2(0.16 * L, R * 0.9), new THREE.Vector2(-0.02 * L, R * 3.5), new THREE.Vector2(-0.36 * L, R * 3.7)]);
    const blade = new THREE.ExtrudeGeometry(sh, { depth: R * 0.16, bevelEnabled: false }); blade.translate(0, 0, -R * 0.08);
    const uvb = blade.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uvb.count; i++) uvb.setXY(i, uvb.getX(i) / TILE, uvb.getY(i) / TILE);
    parts.push(['plate', blade]);
    const rib = uvBox(0.4 * L, R * 0.16, R * 0.3, rand()); rib.translate(-0.1 * L, R * 1.0, 0); parts.push(['dark', rib]);
    const edge = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.02 * L, R * 3.5), new THREE.Vector2(-0.36 * L, R * 3.7), new THREE.Vector2(-0.36 * L, R * 3.85), new THREE.Vector2(-0.01 * L, R * 3.62)]), { depth: R * 0.3, bevelEnabled: false });
    edge.translate(0, 0, -R * 0.15); parts.push(['dark', edge]);
    const slit = uvBox(0.3 * L, R * 0.08, R * 0.2, 0); slit.translate(-0.08 * L, R * 1.45, 0); parts.push(['accent', slit]);
    const slit2 = uvBox(0.16 * L, R * 0.06, R * 0.2, 0); slit2.translate(-0.17 * L, R * 2.7, 0); parts.push(['accent', slit2]);
    for (let t = 0; t < 5; t++) { const tooth = new THREE.ConeGeometry(R * 0.13, R * 0.7, 4); tooth.rotateZ(0.5); tooth.translate(-0.3 * L + t * 0.065 * L, R * (3.95 - t * 0.04), 0); parts.push(['dark', tooth]); }
    const tip = new THREE.ConeGeometry(R * 0.22, 0.14 * L, 4); tip.rotateZ(-Math.PI / 2); tip.translate(0.2 * L, R * 1.2, 0); parts.push(['hull', tip]);
    for (const [m, g] of parts) { g.rotateX(ang); kit.add(m, g, 0, 0, 0); }
    // blade-tip guns and flak along the blade
    const cy = Math.cos(ang), sz = Math.sin(ang);
    turrets.push(new THREE.Vector3(0.27 * L, R * 1.2 * cy, R * 1.2 * sz));
    for (let k = 0; k < (low ? 2 : 4); k++) pd.push(new THREE.Vector3(-0.3 * L + k * 0.07 * L, R * 3.7 * cy, R * 3.7 * sz));
  }
  // dorsal and ventral gun pods on the hull
  for (let i = 0; i < 4; i++) {
    const x = 0.2 * L - i * 0.13 * L, a = i % 2 ? Math.PI / 6 : -Math.PI / 6 + Math.PI;
    const pod = uvBox(R * 0.7, R * 0.5, R * 0.7, rand()); pod.translate(0, R * 1.3, 0); pod.rotateX(a); kit.add('dark', pod, x, 0, 0);
    const barrel = uvBox(R * 1.4, R * 0.12, R * 0.12, 0); barrel.translate(R * 0.7, R * 1.45, 0); barrel.rotateX(a); kit.add('dark', barrel, x, 0, 0);
    turrets.push(new THREE.Vector3(x + R * 1.4, Math.cos(a) * R * 1.45, Math.sin(a) * R * 1.45));
  }
  // the eye: a burning ring and core near the bow
  kit.add('accent', new THREE.TorusGeometry(R * 0.74, R * 0.09, 6, 24), 0.4 * L, 0, 0, 0, Math.PI / 2, 0);
  const group = kit.build(mats);
  group.add(greeble(group, { count: low ? 200 : 460, size: R * 0.09, seed: Math.floor(rand() * 1e4), lights: 0.14, lightColors: [f.accent, 0xff7040] }));
  group.add(sprite(glow, 0xff3020, R * 2.6, 0.41 * L, 0, 0, 0.9));
  // engine ring
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, y = Math.cos(a) * R * 0.85, z = Math.sin(a) * R * 0.85;
    group.add(sprite(glow, f.engine, R * 1.3, -0.46 * L, y, z, 0.9));
  }
  group.add(sprite(glow, 0xffc080, R * 1.6, -0.46 * L, 0, 0, 0.9));
  const lights: CapitalShip['lights'] = [];
  for (let b = 0; b < 3; b++) {
    const ang = Math.PI / 2 + b * Math.PI * 2 / 3, sp = sprite(glow, 0xff3a2a, R * 0.9, -0.36 * L, R * 3.8 * Math.cos(ang), R * 3.8 * Math.sin(ang));
    group.add(sp); lights.push({ sp, ph: b * 0.7, rate: 1.6 });
  }
  group.userData.engine = { kind: 'big', ref: len * 0.6 };
  return { group, turrets, pd, lights };
}

/**
 * Extra detail for one half of the CSV Dauntless (a titan half: local x from the cut at 0 to `len`, beam along Z):
 * ribs, flight-pod sections, flak turrets and greebles. Returns flak turret positions (local).
 */
export function detailTitanHalf(half: THREE.Group, len: number, beam: number, end: 'bow' | 'engines', mats: CapitalMats, glow: THREE.Texture, rand: () => number, low: boolean) {
  const kit = new Kit(rand), H = beam * 0.62, pd: THREE.Vector3[] = [];
  for (let i = 1; i < 9; i++) kit.box('dark', len * 0.018, H * 1.08, beam * 1.06, i * len / 9, 0, 0);
  const podB = beam * 0.34, podH = H * 0.56, podZ = beam / 2 + podB / 2 + beam * 0.14, p0 = len * 0.12, p1 = len * 0.86;
  for (const s of [-1, 1]) {
    kit.box('hull', p1 - p0, podH, podB, (p0 + p1) / 2, -H * 0.05, s * podZ);
    for (let i = 1; i < 6; i++) kit.box('dark', len * 0.016, podH * 1.1, podB * 1.08, p0 + i * (p1 - p0) / 6, -H * 0.05, s * podZ);
    for (const k of [0.2, 0.55, 0.85]) kit.box('dark', len * 0.04, H * 0.24, podZ - beam / 2, p0 + k * (p1 - p0), -H * 0.05, s * (beam / 2 + (podZ - beam / 2) / 2 - podB * 0.2));
    if (end === 'bow') {
      kit.box('dark', len * 0.012, podH * 0.72, podB * 0.82, p1 + len * 0.004, -H * 0.1, s * podZ);
      kit.box('accent', len * 0.003, podH * 0.06, podB * 0.7, p1 + len * 0.012, -H * 0.35, s * podZ);
    }
    for (let i = 0; i < 12; i++) kit.box('accent', beam * 0.02, beam * 0.02, beam * 0.02, p0 + (p1 - p0) * (0.06 + i * 0.08), -H * 0.05 - podH * 0.25, s * (podZ + podB / 2 + 0.6));
  }
  const n = low ? 10 : 18;
  for (let i = 0; i < n; i++) {
    const x = len * (0.08 + rand() * 0.84), top = rand() < 0.6, z = top ? (rand() - 0.5) * beam * 0.7 : (rand() < 0.5 ? -1 : 1) * podZ;
    const y = top ? H * 0.5 + beam * 0.02 : -H * 0.05 + podH * 0.55;
    pdTurret(kit, beam * 0.9, x, y, z, 1, rand); pd.push(new THREE.Vector3(x, y + beam * 0.04, z));
  }
  for (let i = 0; i < (low ? 40 : 90); i++) {
    const s = rand() < 0.5 ? -1 : 1, w = beam * (0.04 + rand() * 0.14);
    kit.box(rand() < 0.6 ? 'plate' : 'dark', w, beam * (0.02 + rand() * 0.04), w * (0.6 + rand()), len * (0.05 + rand() * 0.9), -H * 0.05 + podH / 2 + beam * 0.02, s * podZ + (rand() - 0.5) * podB * 0.7);
  }
  const g = kit.build(mats);
  half.add(g);
  const light = sprite(glow, 0xffffff, beam * 0.16, end === 'bow' ? len : len * 0.5, H * 0.55, 0); half.add(light);
  return pd;
}
