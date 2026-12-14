import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The people of the story scenes, built from parts at human scale (a human stands about 1.8 units tall, a Thraskan
 * about 2.25): a jointed body (hips, spine, neck, head, shoulders, elbows, hips, knees) so scenes can sit people
 * down, turn heads and raise arms, and a head with a painted face (brows, lips, scars, stubble) and real eyes, nose,
 * ears and hair on it.
 *
 * - humans: the Coalition (navy and grey uniforms, Nyla Vos in her white-and-pink flight suit), the Belt (work gear,
 *   Vex Corrado in his orange jacket, goggles and prosthetic left arm);
 * - Thraskans: big, grey-green, tusked, brow-ridged, gold rings in their ears and a black topknot (Grokk Marr with his
 *   hazard vest and riveted head plate, Admiral Tuvak in red and gold);
 * - K-7: black, smooth, a cyan visor band, a mouth grille, cables for a neck, an antenna and a cracked forehead.
 *
 * Faces are drawn on a canvas wrapped round the head: a point at yaw `a` (radians toward the character's right) and
 * pitch `e` lands at canvas x = W (0.75 - a / 2pi), y = H (1/2 - e / pi), the way Three's sphere UVs run. The front
 * of every character is -Z, like the old silhouettes they replace.
 */

export type People = 'human' | 'thrask' | 'k7';
export type HairStyle = 'swept' | 'short' | 'messy' | 'bun' | 'buzz' | 'none';
export type Outfit = 'flight' | 'jacket' | 'uniform' | 'work' | 'vest' | 'robe' | 'eva' | 'k7';

export interface Look {
  people: People;
  skin: number; eyes: number;
  hair: number; style: HairStyle; brows?: number;
  outfit: Outfit; main: number; accent: number; legs?: number; boots?: number; trim?: number;
  /** Nyla: shaved right side, in this colour */ undercut?: number;
  scar?: boolean; stubble?: boolean; goggles?: boolean; prosthetic?: boolean;
  /** a beard, in this colour */ beard?: number;
  /** Thraskans */ plate?: boolean; topknot?: number; rings?: boolean;
  /** shoulder width and limb thickness, about 1 */ build?: number;
  /** a skin with spots (Thraskans) or freckles (humans), 0..1 */ marks?: number;
  /** 0..1, grey in the hair and lines in the face */ age?: number;
  feminine?: boolean;
  /** a hero's figure: taller, longer legs, an hourglass build, and a hand-on-hip stance when standing */ hero?: boolean;
}

export interface Rig {
  hips: THREE.Group; spine: THREE.Group; neck: THREE.Group; head: THREE.Group;
  shL: THREE.Group; shR: THREE.Group; elL: THREE.Group; elR: THREE.Group;
  hipL: THREE.Group; hipR: THREE.Group; knL: THREE.Group; knR: THREE.Group;
  /** standing hip height, for pose() */ stand: number;
  /** stands hand on hip, chin up */ hero?: boolean;
}

// ------------------------------------------------------------------------------------------------ the cast
export const NYLA: Look = {
  people: 'human', skin: 0xf2cdb8, eyes: 0x6a7ad8, hair: 0xeeeaf6, brows: 0xc8bcc8, style: 'swept', undercut: 0xff5aa8,
  outfit: 'flight', main: 0xeef1f6, accent: 0xff4fa8, legs: 0xeef1f6, boots: 0x2a2e38, trim: 0x8a92a4, scar: true, feminine: true, hero: true, build: 0.96,
};
export const VEX: Look = {
  people: 'human', skin: 0xc8916a, eyes: 0x5a3a1e, hair: 0x3a2618, style: 'messy', outfit: 'jacket', main: 0xe0701e, accent: 0x2a2a2e,
  legs: 0x3e3a36, boots: 0x2a1e16, trim: 0xb08040, goggles: true, prosthetic: true, stubble: true, build: 1.02,
};
export const GROKK: Look = {
  people: 'thrask', skin: 0x74846a, eyes: 0xffb030, hair: 0x101012, style: 'none', outfit: 'vest', main: 0xf2c020, accent: 0x141414,
  legs: 0x3a3830, boots: 0x1e1c1a, trim: 0xd8a830, plate: true, topknot: 0x0c0c0e, rings: true, marks: 0.6,
};
export const TUVAK: Look = {
  people: 'thrask', skin: 0x66745e, eyes: 0xffc060, hair: 0x9a9a96, style: 'none', outfit: 'uniform', main: 0x5a1a18, accent: 0xd8a830,
  legs: 0x2a1614, boots: 0x161210, trim: 0xd8a830, topknot: 0x9a9a96, rings: true, marks: 0.4, age: 0.7, beard: 0xb8b4ac,
};
export const K7: Look = {
  people: 'k7', skin: 0x0c0e14, eyes: 0x3ff0ff, hair: 0, style: 'none', outfit: 'k7', main: 0x14161c, accent: 0x3ff0ff, legs: 0x14161c, boots: 0x0a0a0e,
};
/** someone in a pressure suit: helmet on, gold visor */
export const EVA = (main = 0xd8d0c2, accent = 0xff8a30): Look => ({
  people: 'human', skin: 0xd8a888, eyes: 0x3a2a1a, hair: 0x2a1a10, style: 'short', outfit: 'eva', main, accent, legs: main, boots: 0x3a3a3e, trim: 0xc9a24a, build: 1.25,
});

const SKINS = [0xf2cdb8, 0xe0b090, 0xc8916a, 0xa06a48, 0x7a4e34, 0x5a3826];
const HAIRS = [0x1a1210, 0x3a2618, 0x6a4a2a, 0xb08850, 0x2a2a2e, 0x8a3a1e, 0xc8c0b8];
const STYLES: HairStyle[] = ['short', 'short', 'buzz', 'messy', 'bun', 'swept'];
const pick = <T,>(a: readonly T[], r: () => number) => a[Math.floor(r() * a.length) % a.length];

/** a member of a people, in the clothes they would wear for `role` */
export function crewLook(people: 'coalition' | 'belt' | 'thrask', rand: () => number, main?: number): Look {
  if (people === 'thrask') {
    return { people: 'thrask', skin: pick([0x74846a, 0x66745e, 0x7a7c64, 0x5e6e5a], rand), eyes: pick([0xffb030, 0xffd060, 0xff8a30], rand), hair: 0x101012, style: 'none',
      outfit: 'uniform', main: main ?? pick([0x3a1a18, 0x2a1614, 0x4a2a1e], rand), accent: 0xd8a830, legs: 0x1e1412, boots: 0x161210, trim: 0xb08a30,
      topknot: rand() < 0.8 ? 0x101012 : 0x8a8a86, rings: rand() < 0.7, plate: rand() < 0.25, marks: 0.3 + rand() * 0.5, age: rand() * 0.6 };
  }
  const fem = rand() < 0.5, style = pick(STYLES, rand);
  const base = { people: 'human' as const, skin: pick(SKINS, rand), eyes: pick([0x3a2a1a, 0x4a6a8a, 0x3a5a3a, 0x5a3a1e], rand), hair: pick(HAIRS, rand),
    style: fem && style === 'buzz' ? 'bun' as const : style, feminine: fem, build: fem ? 0.92 : 1 + rand() * 0.1, stubble: !fem && rand() < 0.3, marks: rand() < 0.2 ? 0.5 : 0, age: rand() * 0.7 };
  if (people === 'coalition') return { ...base, outfit: 'uniform', main: main ?? pick([0x1a2236, 0x3a4252, 0x4a5262], rand), accent: 0xd8b060, legs: 0x1a1e28, boots: 0x101216, trim: 0x5aa8c0 };
  return { ...base, outfit: 'work', main: main ?? pick([0x9a5a2a, 0xb06a30, 0x6a4a30, 0x4a4a46, 0xd07030], rand), accent: 0xf0e060, legs: pick([0x3e3a36, 0x2e3440, 0x4a3a2a], rand), boots: 0x2a1e16, trim: 0x8a8a86 };
}

// ------------------------------------------------------------------------------------------------ shared pieces
const cache = new Map<string, THREE.BufferGeometry>();
const geo = (k: string, make: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) { g = make(); cache.set(k, g); } return g; };
const SPH = () => geo('sph', () => new THREE.SphereGeometry(1, 18, 12));
const SPH_LO = () => geo('sphlo', () => new THREE.SphereGeometry(1, 10, 6));
/** a limb segment hanging down from its joint: radius 1 at the top, 0.78 at the bottom, length 1 */
/** the same, flaring: 0.82 at the top, 1 at the bottom (forearms, boot shafts) */
const LIMB_REV = () => geo('limbrev', () => new THREE.CylinderGeometry(0.82, 1, 1, 12, 1).translate(0, -0.5, 0));
const LIMB = () => geo('limb', () => new THREE.CylinderGeometry(1, 0.78, 1, 12, 1).translate(0, -0.5, 0));
const CYL = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 10, 1));
const BOX = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const RING_THIN = () => geo('ringthin', () => new THREE.TorusGeometry(1, 0.035, 6, 32).rotateX(Math.PI / 2));
const RING = () => geo('ring', () => new THREE.TorusGeometry(1, 0.14, 6, 28).rotateX(Math.PI / 2));
const CONE = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 8));
/** a boot: toe forward (-Z), sole at y = 0 */
const BOOT = () => geo('boot', () => {
  const g = new THREE.CylinderGeometry(1, 1, 1, 10, 1).rotateX(Math.PI / 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setY(i, (p.getY(i) * (z < 0 ? 0.75 : 1) + 1) * 0.5); }
  g.computeVertexNormals(); return g;
});
/** the torso: a lathe from the waist (y 0) to the base of the neck (y 0.5), uniform in v so clothes can be painted */
const TORSO = (fem: boolean, hero = false) => geo('torso' + fem + hero, () => {
  const r = hero ? [0.122, 0.098, 0.1, 0.118, 0.14, 0.156, 0.16, 0.152, 0.126, 0.07, 0.001] : fem ? [0.118, 0.108, 0.112, 0.128, 0.142, 0.152, 0.156, 0.15, 0.126, 0.07, 0.001] : [0.128, 0.124, 0.13, 0.142, 0.155, 0.163, 0.165, 0.158, 0.13, 0.07, 0.001];
  const g = new THREE.LatheGeometry(r.map((x, i) => new THREE.Vector2(x, i * 0.05)), hero ? 40 : 22);
  if (hero) { // the chest, shaped out of the front of the torso so it stays one smooth surface
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k); if (z >= 0) continue; // the front is -Z
      let b = 0; for (const s of [-1, 1]) b += Math.exp(-((x - s * 0.055) ** 2 / 0.0022 + (y - 0.305) ** 2 / 0.0055));
      p.setZ(k, z + 0.068 * Math.min(1, b) * (z / Math.hypot(x, z)));
    }
    g.computeVertexNormals();
  }
  return g;
});

/** the head's shape on a unit sphere: a narrower jaw, a chin, a longer back of the skull (Thraskans: a wide jaw) */
function shape(v: THREE.Vector3, thrask: boolean) {
  if (v.y < 0) {
    const d = -v.y;
    v.x *= thrask ? 1 + 0.22 * d : 1 - 0.2 * Math.pow(d, 1.3);
    if (thrask) v.y *= 1 + 0.15 * d; // a heavy, low jaw
    if (v.z < 0) v.z *= 1 + (thrask ? 0.12 : 0.1) * d;
  }
  if (v.z > 0) v.z *= 1.08;
  if (thrask && v.y > 0.2 && v.z < 0) v.y *= 0.9; // a low forehead
  return v;
}
const HEAD = (thrask: boolean) => geo('head' + thrask, () => {
  const g = new THREE.SphereGeometry(1, 32, 22), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { shape(v.fromBufferAttribute(p, i), thrask); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
});
const CAP = (thrask: boolean, theta: number) => geo(`cap${thrask}${theta}`, () => {
  const g = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI * theta), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { shape(v.fromBufferAttribute(p, i), thrask); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
});

const mats = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: number, rough = 0.7, metal = 0.05, extra?: THREE.MeshStandardMaterialParameters, key = '') {
  const k = `${color}|${rough}|${metal}|${key}`; let m = mats.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }); m.userData.noDetail = true; painted(m, !extra?.emissiveMap); mats.set(k, m); }
  return m;
}
/**
 * The hand-painted look: light baked in from above (tops of heads and shoulders brighter, undersides darker, whatever
 * the scene's lights do) and a little of the colour always showing, so characters read in dark rooms.
 */
function painted(m: THREE.MeshStandardMaterial, cap = true) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCWN;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvCWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCWN;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.6, 1.08, smoothstep(-0.75, 0.9, normalize(vCWN).y));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.07;');
    // keep lit surfaces under the bloom threshold (0.72): a soft knee from 0.42 that never passes 0.62, so white
    // suits, hair, tusks and steel read as bright paint instead of glowing; only real lights (glow materials) bloom
    if (cap) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{
      float lum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      if (lum > 0.42) outgoingLight *= (0.42 + 0.2 * (1.0 - exp(-(lum - 0.42) / 0.2))) / lum;
    }
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => cap ? 'painted2c' : 'painted2';
}
const glowMat = (color: number) => { const k = `glow${color}`; let m = mats.get(k) as unknown as THREE.MeshBasicMaterial | undefined;
  if (!m) { m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), toneMapped: false }); m.userData.noDetail = true; mats.set(k, m as unknown as THREE.MeshStandardMaterial); } return m; };

function part(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); parent.add(o); return o;
}
const joint = (parent: THREE.Object3D, x: number, y: number, z = 0) => { const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j; };

// ------------------------------------------------------------------------------------------------ painting
/** a colour for the canvas (sRGB), `k` times as bright */
const css = (c: number, k = 1) => { const o = new THREE.Color().setHex(c, THREE.LinearSRGBColorSpace).multiplyScalar(k); return `rgb(${Math.min(255, o.r * 255) | 0},${Math.min(255, o.g * 255) | 0},${Math.min(255, o.b * 255) | 0})`; };
const texCache = new Map<string, THREE.CanvasTexture>();
function canvasTex(key: string, w: number, h: number, draw: (x: CanvasRenderingContext2D, w: number, h: number) => void) {
  let t = texCache.get(key); if (t) return t;
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(key, t); return t;
}
const lcg = (seed: number) => { let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/** the skin of the head, with the face painted on it */
function faceTexture(l: Look) {
  const key = 'face' + JSON.stringify(l);
  return canvasTex(key, 1024, 512, (x, W, H) => {
    const P = (a: number, e: number): [number, number] => [W * (0.75 - a / (Math.PI * 2)), H * (0.5 - e / Math.PI)];
    const r = lcg(l.skin ^ l.hair ^ (l.eyes << 3));
    const thrask = l.people === 'thrask';
    x.fillStyle = css(l.skin); x.fillRect(0, 0, W, H);
    const blob = (a: number, e: number, rx: number, ry: number, col: string, alpha: number) => {
      const [cx, cy] = P(a, e), gr = x.createRadialGradient(cx, cy, 0, cx, cy, 1);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.save(); x.translate(cx, cy); x.scale(rx * W / (Math.PI * 2), ry * H / Math.PI); x.globalAlpha = alpha; x.fillStyle = gr; x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill(); x.restore();
    };
    // spots, freckles, mottling
    const marks = l.marks ?? 0;
    for (let i = 0; i < (thrask ? 160 : 90) * marks; i++) blob((r() - 0.5) * 6, (r() - 0.4) * 2.2, 0.03 + r() * (thrask ? 0.08 : 0.025), 0.03 + r() * (thrask ? 0.07 : 0.025), css(l.skin, thrask ? 0.78 : 0.75), 0.35);
    // shape: warm cheeks, shade under the brow, round the eyes, under the jaw
    blob(0.5, -0.2, 0.3, 0.22, thrask ? css(l.skin, 0.85) : 'rgb(220,110,100)', thrask ? 0.4 : 0.22);
    blob(-0.5, -0.2, 0.3, 0.22, thrask ? css(l.skin, 0.85) : 'rgb(220,110,100)', thrask ? 0.4 : 0.22);
    for (const s of [-1, 1]) blob(s * 0.33, 0.06, 0.2, 0.13, css(l.skin, thrask ? 0.55 : 0.7), 0.6);
    blob(0, -1.1, 1.4, 0.4, css(l.skin, 0.8), 0.4);
    // age lines
    const age = l.age ?? 0;
    if (age > 0.3) {
      x.strokeStyle = css(l.skin, 0.62); x.lineWidth = 2; x.globalAlpha = age * 0.8;
      for (const s of [-1, 1]) { x.beginPath(); x.moveTo(...P(s * 0.2, -0.17)); x.quadraticCurveTo(...P(s * 0.3, -0.35), ...P(s * 0.25, -0.52)); x.stroke();
        for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(...P(s * 0.56, 0.08 - k * 0.05)); x.lineTo(...P(s * 0.66, 0.1 - k * 0.07)); x.stroke(); } }
      for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(...P(-0.3, 0.42 + k * 0.06)); x.quadraticCurveTo(...P(0, 0.45 + k * 0.06), ...P(0.3, 0.42 + k * 0.06)); x.stroke(); }
      x.globalAlpha = 1;
    }
    // stubble: a dark grain on the jaw and lip
    if (l.stubble) {
      for (let i = 0; i < 2600; i++) {
        const a = (r() - 0.5) * 2.4, e = -0.3 - r() * 0.75; if (Math.abs(a) < 0.25 && e > -0.36) continue;
        const [px, py] = P(a, e); x.fillStyle = `rgba(30,20,14,${0.25 + r() * 0.35})`; x.fillRect(px, py, 2, 2);
      }
      for (let i = 0; i < 300; i++) { const [px, py] = P((r() - 0.5) * 0.45, -0.3 - r() * 0.06); x.fillStyle = 'rgba(30,20,14,0.45)'; x.fillRect(px, py, 2, 2); }
    }
    // hair painted on the scalp under the cap (no bald seams), down to a hairline with sideburns
    const hairCol = (l.age ?? 0) > 0.55 && !thrask ? 0xa8a49e : l.hair;
    if (l.style !== 'none') {
      const line: [number, number][] = [[0, 0.55], [0.6, 0.52], [0.9, 0.35], [1.3, 0.05], [1.6, 0.15], [2.0, -0.25], [Math.PI, -0.35]];
      const edge = (aa: number) => { for (let i = 1; i < line.length; i++) if (aa <= line[i][0]) { const [a0, e0] = line[i - 1], [a1, e1] = line[i]; return e0 + (e1 - e0) * (aa - a0) / (a1 - a0); } return -0.35; };
      x.fillStyle = css(hairCol, 0.8);
      for (let px = 0; px < W; px += 2) {
        let a = (0.75 - px / W) * Math.PI * 2; a = ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
        x.fillRect(px, 0, 2, P(0, edge(Math.abs(a)))[1]);
      }
      for (let i = 0; i < 1800; i++) { const a = (r() - 0.5) * Math.PI * 2, e = 0.45 + r() * 0.6; const [px, py] = P(a, e); x.fillStyle = `rgba(0,0,0,${r() * 0.15})`; x.fillRect(px, py, 2, 2); }
    }
    if (l.undercut !== undefined) { // the shaved right side, dyed
      blob(1.55, 0.35, 0.7, 0.42, css(l.undercut, 0.7), 0.85);
      for (let i = 0; i < 9000; i++) { const a = 1.0 + r() * 1.2, e = 0.0 + r() * 0.7; if (((a - 1.6) / 0.65) ** 2 + ((e - 0.35) / 0.38) ** 2 > 1) continue; const [px, py] = P(a, e); x.fillStyle = css(l.undercut, 0.6 + r() * 0.6); x.fillRect(px, py, 2, 2); }
    }
    // brows
    const browCol = css(l.brows ?? hairCol, thrask ? 0.35 : 0.85);
    x.strokeStyle = browCol; x.lineCap = 'round';
    for (const s of [-1, 1]) {
      x.lineWidth = thrask ? 13 : l.feminine ? 6 : 9;
      if (l.hero) { x.beginPath(); x.moveTo(...P(s * 0.13, 0.2)); x.quadraticCurveTo(...P(s * 0.3, 0.35), ...P(s * 0.54, 0.27)); x.stroke(); continue; } // high, sharp arches
      x.beginPath(); x.moveTo(...P(s * 0.14, 0.21)); x.quadraticCurveTo(...P(s * 0.33, thrask ? 0.27 : 0.29), ...P(s * 0.52, l.feminine ? 0.22 : 0.2)); x.stroke();
    }
    // the scar through the right brow (Nyla)
    if (l.scar) {
      x.strokeStyle = 'rgba(250,200,200,0.95)'; x.lineWidth = 5; x.beginPath(); x.moveTo(...P(0.25, 0.36)); x.lineTo(...P(0.4, 0.07)); x.stroke();
      x.strokeStyle = 'rgba(160,60,70,0.6)'; x.lineWidth = 2; x.beginPath(); x.moveTo(...P(0.255, 0.35)); x.lineTo(...P(0.405, 0.08)); x.stroke();
    }
    if (thrask) { // battle scars and clan marks
      x.strokeStyle = css(l.skin, 1.3); x.lineWidth = 4;
      x.beginPath(); x.moveTo(...P(-0.62, 0.3)); x.lineTo(...P(-0.42, -0.3)); x.stroke();
      x.strokeStyle = css(0x101010); x.lineWidth = 6; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(...P(s * 0.6, -0.05)); x.lineTo(...P(s * 0.85, -0.12)); x.stroke(); }
    }
    // lips and mouth
    const lip = thrask ? css(l.skin, 0.5) : l.feminine ? 'rgb(196,104,118)' : css(l.skin, 0.72);
    const [ml, my] = P(0.21, -0.43), [mr] = P(-0.21, -0.43), [, mu] = P(0, -0.38), [, md] = P(0, l.hero ? -0.56 : -0.52);
    x.fillStyle = lip; x.beginPath(); x.moveTo(ml, my); x.quadraticCurveTo((ml + mr) / 2, mu - 4, mr, my); x.quadraticCurveTo((ml + mr) / 2, md, ml, my); x.fill();
    if (l.hero) { // a half smile, one corner up, and colour in the cheeks
      x.strokeStyle = 'rgba(90,30,40,0.8)'; x.lineWidth = 3; x.beginPath(); x.moveTo(...P(-0.19, -0.44)); x.quadraticCurveTo(...P(-0.25, -0.43), ...P(-0.28, -0.37)); x.stroke();
      for (const s of [-1, 1]) blob(s * 0.42, -0.2, 0.16, 0.1, 'rgb(230,120,130)', 0.22);
    }
    x.strokeStyle = thrask ? 'rgba(10,10,10,0.8)' : 'rgba(70,24,24,0.75)'; x.lineWidth = 3; x.beginPath(); x.moveTo(ml, my); x.quadraticCurveTo((ml + mr) / 2, my + 3, mr, my); x.stroke();
    // under the nose
    for (const s of [-1, 1]) blob(s * 0.07, -0.25, 0.045, 0.03, 'rgb(40,20,16)', 0.6);
    if (l.feminine) for (const s of [-1, 1]) { x.strokeStyle = 'rgba(20,10,10,0.9)'; x.lineWidth = 3; x.beginPath(); x.moveTo(...P(s * 0.2, 0.1)); x.quadraticCurveTo(...P(s * 0.33, 0.17), ...P(s * 0.5, 0.11)); x.stroke(); }
  });
}

/** clothes on the torso lathe: u = 0.5 is the front, the canvas's top is the collar */
function torsoTexture(l: Look) {
  return canvasTex('torso' + JSON.stringify(l), 512, 256, (x, W, H) => {
    const U = (u: number) => u * W, Vy = (v: number) => H * (1 - v);
    const r = lcg(l.main ^ l.accent);
    x.fillStyle = css(l.main); x.fillRect(0, 0, W, H);
    // fabric: soft folds
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.07})`; x.fillRect(r() * W, r() * H, 4 + r() * 40, 2 + r() * 10); }
    const zip = (col: string, w = 3) => { x.fillStyle = col; x.fillRect(U(0.5) - w / 2, Vy(0.98), w, H); };
    const collar = (col: string, v = 0.88) => { x.fillStyle = col; x.fillRect(0, 0, W, Vy(v)); };
    switch (l.outfit) {
      case 'flight': {
        x.fillStyle = css(l.trim ?? 0x8a92a4); x.fillRect(U(0.2), Vy(0.7), U(0.08), H); x.fillRect(U(0.72), Vy(0.7), U(0.08), H); // side panels
        x.fillStyle = css(l.accent); x.save(); x.translate(U(0.5), Vy(0.55)); x.rotate(-0.5); x.fillRect(-W * 0.2, -6, W * 0.4, 12); x.restore(); // the chest stripe
        x.fillRect(U(0.1), Vy(0.92), U(0.06), H * 0.2); x.fillRect(U(0.84), Vy(0.92), U(0.06), H * 0.2);
        x.fillStyle = '#2e323c'; x.fillRect(U(0.41), 0, 9, H); x.fillRect(U(0.59) - 9, 0, 9, H); // harness
        x.fillRect(0, Vy(0.18), W, 10);
        x.fillStyle = css(l.accent); x.fillRect(U(0.56), Vy(0.78), 22, 16); x.fillStyle = '#fff'; x.fillRect(U(0.56) + 4, Vy(0.78) + 4, 14, 3); // badge
        zip('#9aa0aa'); collar('#2e323c');
        break;
      }
      case 'jacket': {
        x.fillStyle = css(l.accent); x.fillRect(U(0.465), 0, U(0.07), H); // the shirt in the open front
        x.fillStyle = css(l.main, 0.75); x.fillRect(U(0.43), 0, 4, H); x.fillRect(U(0.57) - 4, 0, 4, H);
        for (const u of [0.36, 0.6]) { x.fillStyle = css(l.main, 0.7); x.fillRect(U(u), Vy(0.7), U(0.05), H * 0.16); x.fillStyle = css(l.trim ?? 0xb08040); x.fillRect(U(u) + 6, Vy(0.7) + 4, 4, 4); } // pockets
        x.fillStyle = css(l.main, 0.72); x.fillRect(0, Vy(0.12), W, H * 0.12); // hem band
        x.fillStyle = '#3a3a40'; x.fillRect(U(0.3), Vy(0.9), 26, 18); x.fillStyle = '#e0e0d0'; x.font = 'bold 12px monospace'; x.fillText('B9', U(0.3) + 4, Vy(0.9) + 14); // a union patch
        for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(30,20,10,${r() * 0.25})`; x.beginPath(); x.arc(r() * W, r() * H, 2 + r() * 8, 0, 7); x.fill(); } // wear
        collar(css(l.main, 0.65), 0.9);
        break;
      }
      case 'vest': {
        x.fillStyle = css(l.skin); x.fillRect(0, 0, W, H);
        const top = 0.8;
        x.save(); x.beginPath(); x.rect(0, Vy(top), W, H); x.clip();
        x.fillStyle = css(l.main); x.fillRect(0, 0, W, H);
        x.fillStyle = css(l.accent); for (let i = -10; i < 30; i++) { x.beginPath(); const o = i * 34; x.moveTo(o, H); x.lineTo(o + 17, H); x.lineTo(o + 17 + H * 0.6, 0); x.lineTo(o + H * 0.6, 0); x.fill(); }
        x.fillStyle = '#c8c8c0'; x.fillRect(0, Vy(0.35), W, 8); // the reflective band
        x.fillStyle = css(l.skin); x.fillRect(U(0.46), 0, U(0.08), H); // open at the front
        x.fillStyle = '#1a1a1a'; for (const u of [0.455, 0.545]) x.fillRect(U(u) - 3, 0, 6, H);
        for (let i = 0; i < 50; i++) { x.fillStyle = `rgba(40,30,10,${r() * 0.35})`; x.beginPath(); x.arc(r() * W, Vy(top) + r() * H, 2 + r() * 6, 0, 7); x.fill(); }
        x.restore();
        break;
      }
      case 'uniform': {
        x.fillStyle = css(l.main, 1.15); x.fillRect(U(0.3), Vy(0.85), U(0.4), H * 0.04); // yoke
        x.fillStyle = css(l.accent); for (const u of [0.46, 0.54]) for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(U(u), Vy(0.75 - k * 0.15), 4, 0, 7); x.fill(); } // buttons
        x.fillRect(U(0.6), Vy(0.8), 30, 6); x.fillStyle = css(l.trim ?? l.accent); x.fillRect(U(0.6), Vy(0.8) + 8, 30, 4); // ribbons
        x.fillStyle = css(l.main, 0.6); x.fillRect(0, Vy(0.1), W, H * 0.1); // belt
        x.fillStyle = css(l.accent); x.fillRect(U(0.49), Vy(0.1), 12, H * 0.1);
        collar(css(l.accent, 0.8), 0.9);
        break;
      }
      case 'work': {
        x.fillStyle = css(l.accent); x.fillRect(0, Vy(0.5), W, 9); x.fillRect(0, Vy(0.62), W, 5); // hi-vis bands
        x.fillStyle = css(l.main, 0.7); x.fillRect(U(0.35), Vy(0.85), U(0.3), H * 0.25); // the bib
        x.fillStyle = '#2a2a2a'; x.fillRect(U(0.42), Vy(0.8), U(0.16), 14);
        for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(20,14,8,${r() * 0.3})`; x.beginPath(); x.arc(r() * W, r() * H, 2 + r() * 7, 0, 7); x.fill(); }
        collar(css(l.main, 0.6), 0.92);
        break;
      }
      case 'eva': {
        for (let v = 0.15; v < 0.9; v += 0.18) { x.fillStyle = css(l.main, 0.82); x.fillRect(0, Vy(v), W, 4); } // quilting
        x.fillStyle = css(l.accent); x.fillRect(U(0.3), Vy(0.65), U(0.4), 8);
        x.fillStyle = '#3a3e46'; x.fillRect(U(0.4), Vy(0.6), U(0.2), H * 0.22); // the chest pack
        x.fillStyle = '#6aff8a'; x.fillRect(U(0.43), Vy(0.55), 8, 6); x.fillStyle = '#ffb030'; x.fillRect(U(0.47), Vy(0.55), 8, 6);
        collar('#8a8e96', 0.94);
        break;
      }
      case 'k7': {
        x.strokeStyle = css(l.accent, 0.9); x.lineWidth = 2;
        for (const [a, b, c, d] of [[0.3, 0.9, 0.4, 0.5], [0.7, 0.9, 0.6, 0.5], [0.4, 0.5, 0.6, 0.5], [0.5, 0.5, 0.5, 0.1], [0.1, 0.6, 0.25, 0.3], [0.9, 0.6, 0.75, 0.3]]) { x.beginPath(); x.moveTo(U(a), Vy(b)); x.lineTo(U(c), Vy(d)); x.stroke(); }
        x.fillStyle = css(l.accent); x.beginPath(); x.arc(U(0.5), Vy(0.65), 8, 0, 7); x.fill();
        break;
      }
      case 'robe': break;
    }
  });
}
/** the hazard stripes of a vest, or the lit seams of K-7, need their own emissive map */
function k7Emissive(l: Look) {
  return canvasTex('k7e', 512, 256, (x, W, H) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    const t = torsoTexture(l).image as HTMLCanvasElement; x.drawImage(t, 0, 0);
    const d = x.getImageData(0, 0, W, H); const p = d.data;
    for (let i = 0; i < p.length; i += 4) { if (p[i + 2] < 120) { p[i] = p[i + 1] = p[i + 2] = 0; } }
    x.putImageData(d, 0, 0);
  });
}

// ------------------------------------------------------------------------------------------------ the head
function head(l: Look, h: THREE.Group) {
  const thrask = l.people === 'thrask', k7 = l.people === 'k7';
  // the skull's size, and where its centre sits above the top of the neck
  const S = (thrask ? new THREE.Vector3(0.125, 0.125, 0.13) : k7 ? new THREE.Vector3(0.098, 0.128, 0.11) : new THREE.Vector3(l.feminine ? 0.088 : 0.094, 0.116, 0.104)).multiplyScalar(thrask ? 1.08 : 1.16);
  const cy = thrask ? 0.11 : 0.12;
  const at = (a: number, e: number, out = 1) => shape(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)), thrask)
    .multiply(S).multiplyScalar(out).add(new THREE.Vector3(0, cy, 0));

  if (k7) {
    const shell = mat(0x0c0e14, 0.22, 0.7, undefined, 'k7shell');
    part(HEAD(false), shell, h, 0, cy, 0, S.x, S.y, S.z);
    const band = new THREE.Mesh(geo('visor', () => new THREE.CylinderGeometry(1, 1, 1, 36, 1, true, Math.PI - 1.25, 2.5)), glowMat(l.accent));
    band.position.set(0, cy + 0.02, 0); band.scale.set(S.x * 1.03, 0.026, S.z * 1.0); h.add(band);
    const dark = mat(0x1e222a, 0.5, 0.8, undefined, 'k7grille');
    for (let i = 0; i < 4; i++) part(BOX(), dark, h, 0, cy - 0.055 - i * 0.011, -S.z * 0.86, 0.05 - i * 0.006, 0.005, 0.02);
    // the crack in the forehead, its seam glowing
    const seam = glowMat(l.accent);
    const crack = [[0.12, 0.66], [0.2, 0.55], [0.14, 0.46], [0.22, 0.36]].map(([ca, ce]) => at(ca, ce, 1.004));
    for (let i = 1; i < crack.length; i++) {
      const p = crack[i - 1], q = crack[i], s = new THREE.Mesh(BOX(), seam);
      s.position.copy(p).add(q).multiplyScalar(0.5); s.scale.set(0.004, 0.004, p.distanceTo(q)); s.lookAt(q); h.add(s);
    }
    // the antenna
    const ant = mat(0x2a2e36, 0.4, 0.8, undefined, 'k7ant');
    part(CYL(), ant, h, S.x * 0.75, cy + S.y * 0.95, 0.02, 0.004, 0.09, 0.004, 0, 0, -0.25);
    part(SPH_LO(), glowMat(l.accent), h, S.x * 0.75 + 0.011, cy + S.y * 0.95 + 0.045, 0.02, 0.007);
    part(CYL(), ant, h, S.x * 0.92, cy + 0.02, 0, 0.022, 0.012, 0.022, 0, 0, Math.PI / 2); // ear plates
    part(CYL(), ant, h, -S.x * 0.92, cy + 0.02, 0, 0.022, 0.012, 0.022, 0, 0, Math.PI / 2);
    return;
  }

  const skin = mat(0xffffff, thrask ? 0.75 : 0.55, 0, { map: faceTexture(l) }, 'face' + JSON.stringify(l));
  part(HEAD(thrask), skin, h, 0, cy, 0, S.x, S.y, S.z);
  const plain = mat(l.skin, thrask ? 0.75 : 0.55, 0);
  /** a full beard over the jaw and cheeks, and a moustache that droops past the mouth */
  const beard = (color: number) => {
    const bm = mat(color, 0.85, 0, undefined, 'beard');
    const g = geo('beard' + thrask, () => { const b = new THREE.SphereGeometry(1, 20, 10, Math.PI, Math.PI, Math.PI * 0.56, Math.PI * 0.4), p = b.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { shape(v.fromBufferAttribute(p, i), thrask); p.setXYZ(i, v.x, v.y * 1.12, v.z); } b.computeVertexNormals(); return b; });
    if (thrask) { // a long chin beard hanging under the jaw, bound in gold, and whiskers along the cheeks
      const j = at(0, -0.6, 0.86);
      part(SPH(), bm, h, 0, j.y - 0.065, j.z - 0.04, S.x * 0.55, 0.07, 0.06);
      part(CONE(), bm, h, 0, j.y - 0.16, j.z - 0.04, 0.042, 0.12, 0.038, Math.PI);
      part(RING(), mat(0xe8b840, 0.25, 0.6, { emissive: 0x3a2808 }, 'gold'), h, 0, j.y - 0.14, j.z - 0.04, 0.03, 0.25, 0.028);
      return;
    }
    const m = new THREE.Mesh(g, bm); m.position.y = cy; m.scale.set(S.x * 1.1, S.y * 1.08, S.z * 1.15); h.add(m);
    for (const s of [-1, 1]) { const q = at(s * 0.16, -0.3, 1.04); part(SPH(), bm, h, q.x, q.y - 0.012, q.z, 0.05, 0.016, 0.022, 0, 0, s * 0.55); }
  };
  // eyes: white, iris, pupil, and a lid of skin over the top
  const white = mat(thrask ? 0xd8c890 : 0xf4f0ea, 0.2, 0), iris = mat(l.eyes, 0.25, 0, { emissive: thrask ? l.eyes : 0, emissiveIntensity: thrask ? 0.35 : 0 }, 'iris'), pupil = mat(0x060606, 0.1, 0);
  const er = thrask ? 0.015 : 0.0175;
  for (const s of [-1, 1]) {
    const c = at(s * (thrask ? 0.36 : 0.33), 0.06, thrask ? 0.95 : 0.93);
    const eye = new THREE.Group(); eye.position.copy(c); h.add(eye);
    part(SPH(), white, eye, 0, 0, 0, er);
    part(SPH_LO(), iris, eye, 0, 0, -er * 0.72, er * 0.62, er * 0.62, er * 0.4);
    part(SPH_LO(), pupil, eye, 0, 0, -er * 0.95, er * 0.28, er * 0.28, er * 0.12);
    const lid = new THREE.Mesh(geo('lid', () => new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.3)), plain);
    lid.scale.setScalar(er * 1.1); lid.rotation.x = thrask ? -0.45 : -0.25; eye.add(lid);
    if (l.hero) { lid.material = mat(0x24141c, 0.5, 0, undefined, 'liner'); lid.rotation.x = -0.12; lid.rotation.z = s * 0.18; } // dark liner, swept up at the outer corner
    if (thrask) part(BOX(), plain, h, c.x, c.y + 0.02, c.z + 0.002, 0.066, 0.022, 0.04, 0.3, 0, s * 0.2); // the brow ridge
    else if (!l.feminine) part(BOX(), plain, h, c.x, c.y + 0.021, c.z + 0.008, 0.044, 0.011, 0.022, 0.3, 0, s * 0.12);
  }
  // nose
  const nz = at(0, -0.14, 1);
  if (thrask) part(SPH_LO(), plain, h, 0, nz.y, nz.z + 0.006, 0.03, 0.02, 0.022);
  else { part(CONE(), plain, h, 0, nz.y + 0.004, nz.z + 0.006, 0.016, 0.06, l.feminine ? 0.013 : 0.018, -1.75); part(SPH_LO(), plain, h, 0, nz.y - 0.014, nz.z - 0.008, l.feminine ? 0.012 : 0.016, 0.012, 0.012); }
  // ears
  for (const s of [-1, 1]) {
    const e = at(s * 1.5, 0.0, 0.98);
    if (thrask) {
      part(CONE(), plain, h, e.x + s * 0.045, e.y + 0.03, e.z + 0.014, 0.027, 0.12, 0.009, 0.15, 0, -s * 1.15);
      if (l.rings) { const gold = mat(0xe8b840, 0.25, 0.6, { emissive: 0x3a2808 }, 'gold'); for (let k = 0; k < 2; k++) part(RING(), gold, h, e.x + s * (0.03 + k * 0.016), e.y - 0.006 + k * 0.01, e.z + 0.012, 0.012, 0.08, 0.012, 0, 0, Math.PI / 2); }
    } else part(SPH_LO(), plain, h, e.x + s * 0.006, e.y - 0.006, e.z + 0.008, 0.012, 0.028, 0.02);
  }
  if (thrask) {
    // the underbite: a heavy lower jaw pushed out past the upper lip, and tusks up out of it
    const jaw = at(0, -0.6, 0.86); part(SPH(), plain, h, jaw.x, jaw.y, jaw.z - 0.012, S.x * 0.78, 0.055, 0.085);
    const ivory = mat(0xece0c4, 0.35, 0);
    for (const s of [-1, 1]) {
      const t = jaw.clone().add(new THREE.Vector3(s * S.x * 0.52, 0.02, -0.075)), tusk = new THREE.Mesh(CONE(), ivory), dir = new THREE.Vector3(s * 0.28, 0.9, -0.3).normalize();
      tusk.scale.set(0.02, 0.09, 0.02); tusk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); tusk.position.copy(t).addScaledVector(dir, 0.034); h.add(tusk);
    }
    if (l.beard !== undefined) beard(l.beard);
    if (l.plate) { // a riveted steel plate over the crown
      const steel = mat(0xa0a4ac, 0.35, 0.5, undefined, 'plate');
      const p = new THREE.Mesh(CAP(true, 0.3), steel); p.position.y = cy; p.scale.copy(S).multiplyScalar(1.06); p.rotation.x = 0.12; h.add(p);
      const dark = mat(0x3a3e46, 0.4, 0.9, undefined, 'rivet');
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, th = 0.28 * Math.PI;
        const v = shape(new THREE.Vector3(Math.sin(a) * Math.sin(th), Math.cos(th), -Math.cos(a) * Math.sin(th)), true).multiply(S).multiplyScalar(1.07);
        v.applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.12); part(SPH_LO(), dark, h, v.x, v.y + cy, v.z, 0.006);
      }
    }
    if (l.topknot !== undefined) {
      const k = mat(l.topknot, 0.55, 0.05);
      part(CYL(), k, h, 0, cy + S.y * 0.9, S.z * 0.5, 0.022, 0.05, 0.022, 0.5);
      part(SPH(), k, h, 0, cy + S.y * 1.05, S.z * 0.72, 0.03, 0.045, 0.03, 0.9);
      part(LIMB(), k, h, 0, cy + S.y * 1.0, S.z * 0.85, 0.02, 0.16, 0.02, 0.35); // the tail
      part(RING(), mat(0xe8b840, 0.25, 0.6, { emissive: 0x3a2808 }, 'gold'), h, 0, cy + S.y * 0.95, S.z * 0.6, 0.024, 0.15, 0.024, 0.5);
    }
    return;
  }
  // hair
  const hairCol = (l.age ?? 0) > 0.55 ? 0xa8a49e : l.hair;
  const hm = mat(hairCol, l.style === 'swept' ? 0.38 : 0.7, l.style === 'swept' ? 0.15 : 0.02, undefined, 'hair');
  const cap = (theta: number, k: number, rx: number, rz = 0, dx = 0) => { const c = new THREE.Mesh(CAP(false, theta), hm); c.position.set(dx, cy, 0); c.scale.copy(S).multiplyScalar(k); c.rotation.set(rx, 0, rz); h.add(c); return c; };
  switch (l.style) {
    case 'swept': // long on top, swept over to the left, the right side shaved
      cap(0.4, 1.08, 0.22, 0.26, -0.006); cap(0.33, 1.14, 0.05, 0.5, -0.012); cap(0.24, 1.19, -0.15, 0.62, -0.018); // layers, swept to the left
      { const q = at(-0.42, 0.42, 1.05); part(SPH(), hm, h, q.x, q.y - 0.02, q.z, 0.02, 0.06, 0.012, 0.15, 0.3, -0.35); } // the fringe, down past the left brow
      break;
    case 'short': cap(0.42, 1.06, 0.3); break;
    case 'bun': cap(0.48, 1.06, 0.3); part(SPH(), hm, h, 0, cy + 0.04, S.z * 1.05, 0.04); break;
    case 'messy': {
      cap(0.44, 1.08, 0.25);
      const r = lcg(l.hair + 7);
      for (let i = 0; i < 14; i++) { const q = at((r() - 0.5) * 2.6, 0.5 + r() * 0.5, 1.04);
        part(CONE(), hm, h, q.x, q.y, q.z, 0.018, 0.05 + r() * 0.03, 0.018, (r() - 0.5) * 1.6, 0, (r() - 0.5) * 1.6); }
      break;
    }
    default: break;
  }
  if (l.beard !== undefined) beard(l.beard);
  if (l.goggles) { // pushed up on the forehead, a strap round the head
    const brass = mat(l.trim ?? 0xb08040, 0.3, 0.55, undefined, 'brass'), lens = glowMat(0xffa030), strap = mat(0x2a1e16, 0.8, 0);
    const band = new THREE.Mesh(RING_THIN(), strap); band.position.set(0, cy + 0.075, 0.005); band.scale.set(S.x * 1.03, 0.4, S.z * 1.05); band.rotation.x = -0.22; h.add(band);
    for (const s of [-1, 1]) {
      const c = at(s * 0.32, 0.6, 1.06), n = c.clone().sub(new THREE.Vector3(0, cy, 0)).normalize();
      const g = new THREE.Group(); g.position.copy(c); g.lookAt(c.clone().add(n)); h.add(g);
      part(CYL(), brass, g, 0, 0, 0.01, 0.026, 0.026, 0.026, Math.PI / 2);
      part(CYL(), lens, g, 0, 0, 0.024, 0.02, 0.004, 0.02, Math.PI / 2);
    }
  }
}

// ------------------------------------------------------------------------------------------------ the body
/**
 * A character, standing at the origin facing -Z (`seated`: sitting on something 0.48 high). The returned group's
 * `userData.rig` holds its joints (see pose()). `crowd`: merged into a few meshes for an audience (no joints).
 */
export function character(l: Look, opts: { seated?: boolean; scale?: number; crowd?: boolean } = {}): THREE.Group {
  const root = new THREE.Group();
  const thrask = l.people === 'thrask', k7 = l.people === 'k7', eva = l.outfit === 'eva', fem = !!l.feminine;
  // heroic proportions: a big chest and shoulders, thick arms, big hands and boots, short legs; Thraskans more so
  const hero = !!l.hero && !thrask, H = thrask ? 1.2 : hero ? 1.06 : 1, W = (l.build ?? 1) * (thrask ? 1.42 : k7 ? 1.08 : 1), T = (l.build ?? 1) * (thrask ? 1.55 : k7 ? 1.1 : 1) * (eva ? 1.22 : 1);
  const LT = Math.min(T, 1.45);
  const body = new THREE.Group(); body.scale.setScalar(H); root.add(body);

  const cloth = eva ? 0.75 : l.outfit === 'flight' ? 0.5 : 0.82, mtl = k7 ? 0.55 : 0.05;
  const main = mat(0xffffff, cloth, mtl,
    { map: torsoTexture(l), ...(k7 ? { emissiveMap: k7Emissive(l), emissive: 0xffffff, emissiveIntensity: 1.2 } : {}) }, 'torso' + JSON.stringify(l));
  const sleeve = mat(l.outfit === 'vest' ? l.skin : l.main, cloth, mtl);
  const legsM = mat(l.legs ?? l.main, 0.82, mtl), bootM = mat(l.boots ?? 0x222222, 0.6, 0.15);
  const skinM = mat(l.skin, thrask ? 0.75 : 0.55, k7 ? 0.6 : 0);
  const gloves = l.outfit === 'flight' || eva ? mat(eva ? 0x8a8e96 : 0x2e323c, 0.6, 0.1) : k7 ? mat(0x1e222a, 0.4, 0.6) : l.outfit === 'uniform' && !thrask ? mat(0x24262c, 0.6, 0.05, undefined, 'uglove') : skinM;
  const accent = mat(l.accent, 0.5, 0.1), trim = mat(new THREE.Color(l.trim ?? l.accent).multiplyScalar(0.7).getHex(), 0.55, 0.35, undefined, 'trim');
    // armour colours: the plate itself, and the edge it is trimmed in
  const plate = thrask ? mat(l.outfit === 'vest' ? 0x8a8e96 : 0x4a3a34, 0.4, 0.5, undefined, 'tplate') : k7 ? mat(0x181a22, 0.3, 0.6, undefined, 'kplate')
    : l.outfit === 'uniform' ? mat(0x7a808c, 0.5, 0.4, undefined, 'cplate') : l.outfit === 'flight' ? mat(l.main, 0.45, 0.1, undefined, 'fplate')
    : l.outfit === 'work' ? mat(0x3a3a3c, 0.8, 0.05, undefined, 'pad') : mat(0x9a9ea6, 0.35, 0.5, undefined, 'mplate');
  const edge = l.outfit === 'flight' ? accent : l.outfit === 'work' ? mat(l.accent, 0.5, 0, undefined, 'hivis') : k7 ? mat(0x1e6a74, 0.4, 0.3, { emissive: 0x0a5a64 }, 'kedge') : trim;

  const thigh = hero ? 0.45 : 0.4, shin = hero ? 0.42 : 0.38, stand = 0.86 + (thigh - 0.4) + (shin - 0.38);
  const hips = joint(body, 0, stand);
  part(SPH(), legsM, hips, 0, -0.01, 0, 0.165 * W * (hero ? 1.12 : 1), 0.115, 0.12 * LT * (hero ? 1.08 : 1));
  const spine = joint(hips, 0, 0.04);
  part(TORSO(fem, hero), main, spine, 0, 0, 0, 1.34 * W * (fem ? 0.94 : 1), 1, 0.8 * Math.min(T * 1.05, 1.5));
  // the belt: wide, with a big buckle
  part(RING(), k7 ? accent : mat(0x2a2420, 0.6, 0.2, undefined, 'belt'), spine, 0, 0.02, 0, 0.168 * W, 0.42, 0.125 * LT);
  part(BOX(), k7 ? glowMat(l.accent) : trim, spine, 0, 0.02, -0.12 * LT - 0.005, 0.07, 0.055, 0.02);
  if (l.outfit === 'jacket') { // the collar, turned up, and pouches
    for (const s of [-1, 1]) part(BOX(), mat(l.main, 0.8, 0.05, undefined, 'collar'), spine, s * 0.065, 0.47, -0.02, 0.08, 0.085, 0.018, 0.2, s * 0.6, 0);
    for (const s of [-1, 1]) part(BOX(), mat(0x4a3a2a, 0.8, 0, undefined, 'pouch'), spine, s * 0.14, 0.035, -0.11, 0.06, 0.09, 0.05);
  }
  if (eva) { part(BOX(), mat(l.main, 0.7, 0.1, undefined, 'pack'), spine, 0, 0.27, 0.17 * T, 0.32, 0.4, 0.15); part(CYL(), accent, spine, 0.1, 0.42, 0.21 * T, 0.025, 0.12, 0.025); }

  const neck = joint(spine, 0, 0.47);
  if (k7) { // cables for a neck
    const cable = mat(0x1a1c22, 0.5, 0.6, undefined, 'cable');
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; part(CYL(), cable, neck, Math.sin(a) * 0.028, 0.045, Math.cos(a) * 0.024, 0.011, 0.11, 0.011, Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15); }
    part(CYL(), glowMat(l.accent), neck, 0, 0.045, 0, 0.013, 0.11, 0.013);
  } else part(CYL(), skinM, neck, 0, thrask ? 0.02 : 0.04, 0, 0.05 * (thrask ? 1.8 : 1), thrask ? 0.07 : 0.1, 0.052 * (thrask ? 1.6 : 1));
  if (l.outfit === 'flight' || eva) part(RING(), mat(0x2e323c, 0.5, 0.4, undefined, 'neckring'), neck, 0, 0.0, 0, 0.068, 0.3, 0.068);
  const hd = joint(neck, 0, thrask ? 0.0 : 0.06);
  if (eva) { // helmet over the head, gold visor
    const shell = mat(l.main, 0.5, 0.15, undefined, 'helmet');
    part(SPH(), shell, hd, 0, 0.13, 0.01, 0.185, 0.19, 0.19);
    part(SPH(), mat(0xc9a24a, 0.12, 0.6, { emissive: 0x3a2a08 }, 'visor'), hd, 0, 0.13, -0.04, 0.155, 0.13, 0.155);
    part(BOX(), accent, hd, 0, 0.31, 0.0, 0.045, 0.035, 0.18);
    part(SPH_LO(), glowMat(0xfff0d0), hd, 0.145, 0.2, -0.07, 0.02);
  } else head(l, hd);

  /** a layered shoulder plate, tilted out over the arm, trimmed round its edge, with rivets */
  const pauldron = (parent: THREE.Object3D, s: number, size: number, rivets = true) => {
    const g = new THREE.Group(); g.position.set(s * size * 0.18, size * 0.15, 0); g.rotation.z = -s * 0.42; parent.add(g);
    const dome = geo('dome', () => new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5));
    part(dome, plate, g, 0, 0, 0, size * 1.1, size * 0.75, size);
    part(RING_THIN(), edge, g, 0, 0, 0, size * 1.12, size * 1.2, size * 1.02);
    part(dome, plate, g, s * size * 0.12, -size * 0.32, 0, size * 1.02, size * 0.5, size * 0.92);
    part(RING_THIN(), edge, g, s * size * 0.12, -size * 0.32, 0, size * 1.04, size * 1.0, size * 0.94);
    if (rivets) for (let i = 0; i < 5; i++) { const a = Math.PI * (0.65 + i * 0.175); part(SPH_LO(), edge, g, Math.cos(a) * size * 0.9 * -s * -1, size * 0.18, Math.sin(a) * size * 0.85, size * 0.07); }
  };
  const bracer = (parent: THREE.Object3D, r: number) => {
    part(LIMB_REV(), plate, parent, 0, -0.07, 0, r * 1.18, 0.15, r * 1.18);
    part(RING_THIN(), edge, parent, 0, -0.075, 0, r * 1.15, 1.2, r * 1.15); part(RING_THIN(), edge, parent, 0, -0.215, 0, r * 1.36, 1.2, r * 1.36);
  };
  /** a big hand: a palm block, a fist of fingers, a thumb */
  const hand = (parent: THREE.Object3D, s: number, m: THREE.Material, k: number) => {
    part(BOX(), m, parent, 0, -0.27, 0, 0.07 * k, 0.07 * k, 0.05 * k);
    part(SPH(), m, parent, 0, -0.31 * (0.95 + 0.05 * k), -0.006, 0.04 * k, 0.04 * k, 0.03 * k);
    part(SPH(), m, parent, s * -0.03 * k, -0.27, -0.022 * k, 0.016 * k, 0.034 * k, 0.016 * k, 0.3, 0, s * 0.5);
  };

  // arms: shoulder joint at the top of the arm; the upper arm, elbow, forearm and hand hang from it
  const arm = (s: number) => {
    const sh = joint(spine, s * 0.235 * W, 0.41);
    const metal = l.prosthetic && s < 0, steel = mat(0xa8acb4, 0.3, 0.5, undefined, 'prosthetic'), dark = mat(0x3a3c42, 0.5, 0.4, undefined, 'pdark');
    part(SPH(), metal ? dark : sleeve, sh, 0, -0.015, 0, 0.068 * T, 0.07 * T, 0.068 * T);
    part(LIMB(), metal ? steel : sleeve, sh, 0, 0, 0, (metal ? 0.055 : 0.06) * T, 0.27, (metal ? 0.055 : 0.06) * T);
    const pad = thrask ? 0.13 : k7 ? 0.1 : l.outfit === 'uniform' ? 0.085 : l.outfit === 'flight' ? 0.07 : l.outfit === 'work' && s < 0 ? 0.075 : metal ? 0.095 : 0;
    if (pad) pauldron(sh, s, pad * Math.min(W, 1.3), !fem && l.outfit !== 'flight');
    if (metal) part(BOX(), mat(l.main, 0.6, 0.2, undefined, 'pjoint'), sh, s * 0.05, -0.13, 0, 0.012, 0.18, 0.05); // an orange strut
    if (l.outfit === 'flight') part(BOX(), accent, sh, s * 0.06 * T, -0.14, 0, 0.007, 0.22, 0.028);
    const el = joint(sh, 0, -0.27);
    part(SPH(), metal ? mat(l.main, 0.6, 0.3, undefined, 'pjoint') : sleeve, el, 0, 0, 0, 0.056 * T);
    const fore = l.outfit === 'vest' ? skinM : sleeve;
    // forearms widen toward the wrist (the heroic look)
    part(LIMB_REV(), metal ? steel : fore, el, 0, 0, 0, (metal ? 0.058 : 0.052) * T, 0.24, (metal ? 0.058 : 0.052) * T);
    if (metal) { // pistons, plates and a big steel fist
      part(CYL(), dark, el, s * 0.045, -0.12, -0.02, 0.01, 0.2, 0.01);
      part(CYL(), dark, el, -s * 0.045, -0.12, 0.02, 0.01, 0.2, 0.01);
      part(RING(), mat(l.main, 0.6, 0.3, undefined, 'pjoint'), el, 0, -0.06, 0, 0.06, 0.3, 0.06);
      part(BOX(), steel, el, 0, -0.15, -0.055, 0.06, 0.12, 0.012);
      hand(el, s, steel, 1.25);
      for (let i = 0; i < 4; i++) part(BOX(), dark, el, -0.027 + i * 0.018, -0.335, -0.03, 0.012, 0.022, 0.012);
    } else {
      if (thrask || k7) bracer(el, 0.052 * T);
      if (l.outfit === 'jacket') part(RING(), mat(l.main, 0.7, 0, undefined, 'cuff'), el, 0, -0.22, 0, 0.06 * T, 0.5, 0.06 * T);
      if (l.outfit === 'work') part(RING(), mat(l.accent, 0.4, 0, undefined, 'hivisr'), el, 0, -0.12, 0, 0.058 * T, 0.4, 0.058 * T);
      hand(el, s, gloves, T * (fem ? 0.95 : 1.1));
    }
    sh.rotation.z = s * 0.1; el.rotation.x = 0.2;
    return { sh, el };
  };
  const R = arm(1), L = arm(-1);

  // legs: short and solid, big boots
  const leg = (s: number) => {
    const hp = joint(hips, s * 0.095 * W, -0.04);
    part(LIMB(), legsM, hp, 0, 0, 0, 0.085 * LT, thigh, 0.088 * LT);
    if (l.outfit === 'flight') part(BOX(), accent, hp, s * 0.08, -0.18, 0, 0.007, 0.3, 0.032);
    if (l.outfit === 'work' || l.outfit === 'jacket') part(BOX(), mat(0x2a2420, 0.8, 0, undefined, 'tpocket'), hp, s * 0.085, -0.2, 0, 0.014, 0.1, 0.08);
    if (thrask) { // tassets: plates hanging over the thighs
      part(BOX(), plate, hp, s * 0.02, -0.08, -0.06 * LT, 0.15 * LT, 0.16, 0.02, 0.12);
      part(BOX(), edge, hp, s * 0.02, -0.16, -0.07 * LT, 0.15 * LT, 0.014, 0.022, 0.12);
    }
    const kn = joint(hp, 0, -thigh);
    part(SPH(), legsM, kn, 0, 0, 0, 0.066 * LT);
    if (thrask || k7 || l.outfit === 'work' || eva) { const kp = geo('dome', () => new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)); part(kp, plate, kn, 0, 0, -0.03 * LT, 0.07 * LT, 0.06, 0.07 * LT, -Math.PI / 2); }
    part(LIMB(), legsM, kn, 0, 0, 0, 0.064 * LT, shin - 0.02, 0.066 * LT);
    const ft = joint(kn, 0, -shin);
    part(LIMB_REV(), bootM, ft, 0, 0.13, 0, 0.066 * LT, 0.15, 0.068 * LT); // the boot's shaft, flaring to the cuff
    part(RING_THIN(), k7 ? edge : mat(l.boots ?? 0x222222, 0.5, 0.3, undefined, 'bootcuff'), ft, 0, 0.13, 0, 0.082 * LT, 1.6, 0.084 * LT);
    part(BOOT(), bootM, ft, 0, -0.08, -0.045, 0.072 * LT, 0.1, 0.16 * Math.min(LT, 1.3));
    return { hp, kn };
  };
  const LR = leg(1), LL = leg(-1);

  const rig: Rig = { hips, spine, neck, head: hd, shL: L.sh, shR: R.sh, elL: L.el, elR: R.el, hipL: LL.hp, hipR: LR.hp, knL: LL.kn, knR: LR.kn, stand, hero };
  root.userData.rig = rig;
  pose(root, opts.seated ? 1 : 0);
  root.traverse(o => { o.userData.noDetail = true; o.userData.noGreeble = true; });
  if (opts.scale) root.scale.setScalar(opts.scale);
  return opts.crowd ? bake(root) : root;
}

/** the rig of a character built by character() */
export const rigOf = (g: THREE.Object3D) => g.userData.rig as Rig;

/** sit = 0 standing .. 1 seated (thighs forward, knees bent, hips down to 0.5) */
export function pose(g: THREE.Object3D, sit: number) {
  const r = rigOf(g); if (!r) return;
  const k = Math.min(1, Math.max(0, sit));
  r.hips.position.y = r.stand + (0.48 - r.stand) * k;
  r.hips.position.z = 0.06 * k;
  for (const h of [r.hipL, r.hipR]) h.rotation.x = 1.5 * k;
  for (const n of [r.knL, r.knR]) n.rotation.x = -1.5 * k;
  r.spine.rotation.x = 0.06 * k;
  for (const s of [r.shL, r.shR]) s.rotation.x = 0.35 * k;
  for (const e of [r.elL, r.elR]) e.rotation.x = 0.18 + 0.55 * k;
  if (r.hero) { // standing tall: left hand on the hip, chin up, feet apart
    const st = 1 - k;
    r.shL.rotation.z = -0.1 - 0.42 * st; r.elL.rotation.z = 1.25 * st; r.elL.rotation.x = 0.18 + 0.55 * k - 0.1 * st; r.elL.rotation.y = -0.4 * st;
    r.neck.rotation.x = -0.1 * st; r.spine.rotation.x = 0.06 * k - 0.04 * st;
    r.hipL.rotation.z = -0.07 * st; r.hipR.rotation.z = 0.07 * st;
  }
}

/** a crowd member: the whole figure merged into one mesh per material */
function bake(root: THREE.Group) {
  root.updateMatrixWorld(true);
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  root.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const list = by.get(m.material as THREE.Material) ?? []; list.push(g.index ? g.toNonIndexed() : g); by.set(m.material as THREE.Material, list);
  });
  const out = new THREE.Group();
  for (const [m, gs] of by) {
    for (const g of gs) { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); }
    const merged = mergeGeometries(gs); if (!merged) continue;
    const mesh = new THREE.Mesh(merged, m); mesh.userData.noDetail = true; mesh.userData.noGreeble = true; out.add(mesh);
  }
  out.userData.noDetail = true;
  return out;
}

/** turn a character's head (yaw, pitch in radians) */
export function look(g: THREE.Object3D, yaw: number, pitch = 0) {
  const r = rigOf(g); if (!r) return;
  r.neck.rotation.set(pitch * 0.4, yaw * 0.4, 0); r.head.rotation.set(pitch * 0.6, yaw * 0.6, 0);
}
