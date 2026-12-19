import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The people of the story scenes, built from parts at human scale (a human stands about 1.8 units tall, a Thraskan
 * about 2.25): a jointed body (hips, spine, neck, head, shoulders, elbows, hips, knees) so scenes can sit people
 * down, turn heads and raise arms, and a head with its face carved in (brow, eye sockets, cheekbones, nose, lips,
 * chin), painted (brows, lips, scars, stubble), with real eyes and lids, ears, and a shell of hair over it.
 *
 * - humans: the Coalition (navy and grey uniforms; Nyla Vos, white hair with a pink undercut, in her white, pink and
 *   black striped flight suit, her purple-visored helmet in her hand), the Belt (work gear; Vex Corrado, messy hair and
 *   stubble, goggles pushed up, in his fur-collared bomber and harness, with a teal-and-gold cyber left forearm);
 * - Thraskans: big, grey-green, tusked, brow-ridged, most with gold rings in their ears and a topknot (Grokk Marr: bald,
 *   big pointed ears, an olive armoured vest with hazard straps and the Thrask sigil on his chest plate, pouches and a
 *   wrench; Admiral Tuvak in red and gold);
 * - K-7: slim and dark, a helmet head with a cyan visor band, cyan light lines down the body, "K-7" on the chest, an
 *   antenna and a cracked forehead.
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
  /** Nyla: shaved left side, in this colour */ undercut?: number;
  scar?: boolean; stubble?: boolean; goggles?: boolean; prosthetic?: boolean;
  /** a beard, in this colour */ beard?: number;
  /** Thraskans */ plate?: boolean; topknot?: number; rings?: boolean;
  /** shoulder width and limb thickness, about 1 */ build?: number;
  /** a skin with spots (Thraskans) or freckles (humans), 0..1 */ marks?: number;
  /** 0..1, grey in the hair and lines in the face */ age?: number;
  /** a closed-mouth grin, 0..1 (Vex) */ smile?: number;
  /** goggle lenses, in this colour */ lens?: number;
  /** a shearling collar turned out over the jacket, in this colour (Vex) */ fur?: number;
  /** a prosthetic forearm in these colours: shell, joints */ cyber?: [number, number];
  /** a leather strap across the chest, and knee pads, in this colour */ harness?: number;
  /** carries her flight helmet when standing: the visor's colour (Nyla) */ helmet?: number;
  /** Thraskans: long ears swept out, the clan sigil on a chest plate, a wrench at the belt (Grokk) */ ears?: boolean; sigil?: boolean; wrench?: boolean;
  feminine?: boolean;
  /** an admiral's dress: a half-cape with a gold hem, a ribbon rack and an order star, a sash, a gold aiguillette (Tuvak) */ admiral?: boolean;
  /** a salvage crew's suit number, stencilled on the back (pressure suits) */ crewNo?: string;
  /** a hero's figure: taller, longer legs, an hourglass build, and a hand-on-hip stance when standing */ hero?: boolean;
}

export interface Rig {
  hips: THREE.Group; spine: THREE.Group; neck: THREE.Group; head: THREE.Group;
  shL: THREE.Group; shR: THREE.Group; elL: THREE.Group; elR: THREE.Group;
  hipL: THREE.Group; hipR: THREE.Group; knL: THREE.Group; knR: THREE.Group;
  /** standing hip height, for pose() */ stand: number;
  /** stands hand on hip, chin up */ hero?: boolean;
  /** how they stand when not seated: weight on one leg (most), squared up with fists out (Grokk), upright (K-7) */
  stance?: 'relaxed' | 'brute' | 'stiff';
  /** a helmet carried in the hand, put away when seated */ helmet?: THREE.Object3D;
  /** the face's moving parts (animateFace) */ face?: Face;
}

/** What moves in a face: lids that blink, a mouth that opens (the Thraskan jaw with it), K-7's visor band. */
export interface Face {
  lids: THREE.Object3D[]; mouth: THREE.Object3D | null; jaw: THREE.Object3D | null; jawY: number;
  band: THREE.MeshBasicMaterial | null; bandBase: THREE.Color | null;
  /** each face's own rhythm, so a crowd does not blink as one */ seed: number;
}

// ------------------------------------------------------------------------------------------------ the cast
export const NYLA: Look = {
  people: 'human', skin: 0xeec8b0, eyes: 0x6a7ad8, hair: 0xf2eef8, brows: 0xc8bcc8, style: 'swept', undercut: 0xff4fa8,
  outfit: 'flight', main: 0xeceef2, accent: 0xff3fa0, legs: 0xeceef2, boots: 0x18181e, trim: 0x1c1c24, scar: true, feminine: true, hero: true, build: 0.96, helmet: 0x8a3ad8,
};
export const VEX: Look = {
  people: 'human', skin: 0xc8916a, eyes: 0x5a3a1e, hair: 0x4a2e1a, style: 'messy', outfit: 'jacket', main: 0xa8541e, accent: 0x3a3028,
  legs: 0x4a3c2e, boots: 0x6a4224, trim: 0xc89a40, goggles: true, lens: 0x3ad8c8, prosthetic: true, cyber: [0x2a9a94, 0xc8a040], stubble: true, smile: 0.8,
  fur: 0xe2d2b4, harness: 0x5a3a24, build: 0.98,
};
export const GROKK: Look = {
  people: 'thrask', skin: 0x5e8c3a, eyes: 0xffb030, hair: 0x101012, style: 'none', outfit: 'vest', main: 0x6a6c3c, accent: 0x18160e,
  legs: 0x3a3229, boots: 0x3a2a1e, trim: 0xe0b020, marks: 0.6, ears: true, sigil: true, wrench: true, harness: 0x3a2a1c,
};
export const TUVAK: Look = {
  people: 'thrask', skin: 0x66745e, eyes: 0xffc060, hair: 0x9a9a96, style: 'none', outfit: 'uniform', main: 0x5a1a18, accent: 0xd8a830,
  legs: 0x2a1614, boots: 0x161210, trim: 0xd8a830, topknot: 0x9a9a96, rings: true, marks: 0.4, age: 0.7, beard: 0xb8b4ac, admiral: true,
};
export const K7: Look = {
  people: 'k7', skin: 0x2c2f37, eyes: 0x3ff0ff, hair: 0, style: 'none', outfit: 'k7', main: 0x24262d, accent: 0x3ff0ff, legs: 0x24262d, boots: 0x17181c,
};
/** someone in a pressure suit: helmet on, gold visor */
export const EVA = (main = 0xd8d0c2, accent = 0xff8a30, crewNo = 'R9-07'): Look => ({
  people: 'human', skin: 0xd8a888, eyes: 0x3a2a1a, hair: 0x2a1a10, style: 'short', outfit: 'eva', main, accent, legs: main, boots: 0x3a3a3e, trim: 0xc9a24a, build: 1.25, crewNo,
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
/** a straight tapering segment hanging from its joint: radius 1 at the top, 0.78 at the bottom, length 1 */
const LIMB = () => geo('limb', () => new THREE.CylinderGeometry(1, 0.78, 1, 12, 1).translate(0, -0.5, 0));
const CYL = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 10, 1));
const BOX = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const RING_THIN = () => geo('ringthin', () => new THREE.TorusGeometry(1, 0.035, 6, 32).rotateX(Math.PI / 2));
const RING = () => geo('ring', () => new THREE.TorusGeometry(1, 0.14, 6, 28).rotateX(Math.PI / 2));
const CONE = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 8));
/** a cone with a bent tip and a hollow on one face: an ear */
const CONE_FLAT = () => geo('coneflat', () => {
  const g = new THREE.ConeGeometry(1, 1, 12, 4), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.5, z = p.getZ(i); p.setZ(i, (z > 0 ? z * 0.35 : z) + 0.25 * y * y); }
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

/** K-7's torso: a narrow, segmented waist under a broad, flat chest */
const TORSO_K7 = () => geo('torsok7', () => {
  const r = [0.085, 0.068, 0.07, 0.096, 0.13, 0.15, 0.156, 0.152, 0.13, 0.066, 0.001];
  return new THREE.LatheGeometry(r.map((x, i) => new THREE.Vector2(x, i * 0.05)), 28);
});
/** a thick ring, lumpy like sheepskin */
const FUR = () => geo('fur', () => {
  const g = new THREE.TorusGeometry(1, 0.28, 10, 40).rotateX(Math.PI / 2), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const a = Math.atan2(v.z, v.x), n = 1 + 0.08 * Math.sin(a * 23) * Math.sin(v.y * 40) + 0.05 * Math.sin(a * 41 + 1);
    const c = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); v.sub(c).multiplyScalar(n).add(c); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
});

/**
 * A limb segment hanging from its joint (y 0) down to y = -1, turned on a lathe: `radii` from the joint down (1 = the
 * limb's nominal radius), and muscles or folds that push its front (side -1, toward -Z) or back (side 1) out:
 * [where along it 0..1, how long, how much, side]. Closed at both ends, so it reads without a joint over it.
 */
const SEG = (key: string, radii: number[], bulges: [number, number, number, number][] = [], around = 18) => geo('seg' + key, () => {
  const n = radii.length, pts = [new THREE.Vector2(0.0001, -1)];
  for (let i = n - 1; i >= 0; i--) pts.push(new THREE.Vector2(radii[i], -i / (n - 1)));
  pts.push(new THREE.Vector2(0.0001, 0));
  const g = new THREE.LatheGeometry(pts, around), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < 1e-3) continue;
    const t = -p.getY(i); let k = 1;
    for (const [bt, bw, amt, side] of bulges) k += amt * Math.exp(-(((t - bt) / bw) ** 2)) * Math.max(0, (z / r) * side) ** 1.5;
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals(); return g;
});
/** the shapes of arms and legs, bare or in clothes */
const LIMB_SHAPES = {
  /** a bare or close-fitting upper arm: the shoulder's round, the biceps in front, the triceps behind */
  arm: () => SEG('arm', [0.94, 1.04, 1.05, 1.0, 0.94, 0.86, 0.78, 0.72], [[0.5, 0.22, 0.12, -1], [0.38, 0.25, 0.08, 1]]),
  /** a forearm: full below the elbow, slim at the wrist */
  fore: () => SEG('fore', [0.84, 0.97, 1.0, 0.95, 0.86, 0.76, 0.67, 0.62], [[0.25, 0.25, 0.06, -1]]),
  /** a sleeve: roomy, a fold gathered behind the elbow */
  sleeve: () => SEG('sleeve', [0.98, 1.04, 1.06, 1.04, 1.0, 0.95, 0.9, 0.86], [[0.5, 0.22, 0.06, -1], [0.62, 0.18, 0.06, 1]]),
  /** a sleeve's forearm, gathered into the cuff */
  cuffed: () => SEG('cuffed', [0.9, 0.98, 1.0, 0.97, 0.92, 0.86, 0.8, 0.78], [[0.3, 0.25, 0.05, -1]]),
  /** a bare or close-fitting thigh */
  thigh: () => SEG('thigh', [1.0, 1.02, 0.99, 0.94, 0.87, 0.8, 0.74, 0.7], [[0.38, 0.3, 0.07, -1], [0.3, 0.3, 0.05, 1]]),
  /** a shin and its calf */
  shin: () => SEG('shin', [0.74, 0.82, 0.87, 0.84, 0.76, 0.67, 0.6, 0.56], [[0.3, 0.2, 0.2, 1]]),
  /** baggy work trousers, over the thigh */
  cargo: () => SEG('cargo', [1.04, 1.08, 1.08, 1.05, 1.0, 0.94, 0.88, 0.84], [[0.45, 0.2, 0.04, -1]]),
  /** and over the shin, straight down into the boot */
  cargoShin: () => SEG('cargoshin', [0.84, 0.92, 0.95, 0.94, 0.9, 0.86, 0.84, 0.84], [[0.35, 0.3, 0.08, 1]]),
  /** K-7's armour shells: narrow at the joints, flat-sided */
  k7arm: () => SEG('k7arm', [0.62, 0.92, 1.0, 0.98, 0.92, 0.82, 0.6], [[0.45, 0.3, 0.06, -1]], 10),
  k7fore: () => SEG('k7fore', [0.58, 0.9, 1.0, 0.96, 0.86, 0.72, 0.55], [], 10),
  k7thigh: () => SEG('k7thigh', [0.7, 1.0, 1.0, 0.95, 0.86, 0.72, 0.52], [[0.4, 0.3, 0.08, -1]], 10),
  k7shin: () => SEG('k7shin', [0.52, 0.86, 0.96, 0.92, 0.8, 0.64, 0.5], [[0.3, 0.25, 0.15, -1]], 10),
  /** a boot's shaft, from its cuff down to the ankle */
  shaft: () => SEG('shaft', [1.1, 1.04, 1.0, 0.97, 0.96, 0.98]),
};

export type Grip = 'relaxed' | 'fist' | 'grip' | 'flat';
/**
 * A hand hanging from the wrist (y 0), fingers down, palm toward the body (-X for the right hand, s = 1), thumb
 * forward: palm, four fingers in three joints each, and a thumb, curled for `grip`, merged into one mesh. About a
 * human hand at scale 1 (19 cm wrist to fingertip). `thick`: a Thraskan's or a glove's fingers; `slim`: K-7's.
 * `knuckles`: just a ball at every joint, for a machine hand's second colour.
 */
const HAND = (s: number, grip: Grip, fingers: 'thick' | 'slim' | 'normal' = 'normal', knuckles = false) => geo(`hand${s}${grip}${fingers}${knuckles}`, () => {
  const out: THREE.BufferGeometry[] = [], rk = fingers === 'thick' ? 1.3 : fingers === 'slim' ? 0.7 : 1;
  const piece = (g: THREE.BufferGeometry, m: THREE.Matrix4) => { const x = g.index ? g.toNonIndexed() : g; x.applyMatrix4(m); for (const k of Object.keys(x.attributes)) if (k !== 'position' && k !== 'normal') x.deleteAttribute(k); out.push(x); };
  const seg = (r: number, len: number, m: THREE.Matrix4) => {
    if (knuckles) piece(new THREE.SphereGeometry(r * 1.18, 8, 6), m);
    else piece(new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 3, 8).translate(0, -len / 2, 0), m);
  };
  const M = () => new THREE.Matrix4(), rx = (a: number) => M().makeRotationX(a), rz = (a: number) => M().makeRotationZ(a), tr = (x: number, y: number, z: number) => M().makeTranslation(x, y, z);
  const fist = grip === 'fist';
  // the palm: thin across, its back a little rounded; a fist balls it up
  if (!knuckles) piece(new THREE.SphereGeometry(1, 12, 8).scale(0.021 * rk, fist ? 0.04 : 0.047, 0.04).translate(0, fist ? -0.04 : -0.045, 0), M());
  const curl = { relaxed: [0.3, 0.45, 0.3], fist: [1.5, 1.65, 1.1], grip: [0.85, 1.0, 0.6], flat: [0.08, 0.1, 0.06] }[grip];
  const len = [[0.04, 0.025, 0.02], [0.044, 0.028, 0.021], [0.041, 0.026, 0.02], [0.032, 0.02, 0.017]];
  const rad = [0.0095, 0.0098, 0.0093, 0.0082];
  for (let i = 0; i < 4; i++) {
    let m = tr(0, fist ? -0.07 : -0.086, -0.029 + i * 0.0195).multiply(rx(0.07 * (1.5 - i))); // index in front, fanned a little
    for (let j = 0; j < 3; j++) {
      m = m.clone().multiply(rz(-s * curl[j] * (1 - 0.06 * i * (grip === 'relaxed' ? -1 : 0))));
      seg(rad[i] * rk * (1 - j * 0.08), len[i][j], m);
      m = m.clone().multiply(tr(0, -len[i][j], 0));
    }
  }
  // the thumb, from the heel of the palm: forward and in; across the knuckles in a fist
  let t = tr(-s * 0.012 * rk, -0.028, -0.034).multiply(rx(fist ? 1.15 : grip === 'grip' ? 0.9 : 0.55)).multiply(rz(-s * (fist ? 0.85 : grip === 'grip' ? 0.6 : 0.3)));
  for (const [l, a] of [[0.032, 0], [0.026, fist ? 0.6 : 0.3]] as const) { t = t.multiply(rz(-s * a)); seg(0.011 * rk, l, t.clone()); t = t.clone().multiply(tr(0, -l, 0)); }
  const g = mergeGeometries(out)!; g.computeVertexNormals(); return g;
});

/** a wrap or gauntlet over the lower forearm, following its taper */
const WRAP = () => SEG('wrap', [1.0, 0.97, 0.92, 0.86, 0.8, 0.76]);
/** half a sphere: shoulder plates, knee pads */
const DOME = () => geo('dome', () => new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5));

/** a boot's foot: toe forward (-Z), sole at y 0, unit length, for scaling to size */
const FOOT = () => geo('foot', () => {
  const g = new THREE.SphereGeometry(0.5, 22, 12), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i); const z = p.getZ(i);
    const toe = Math.max(0, -z / 0.5);
    y = Math.max(y, -0.3); // the sole, flat
    y = (y + 0.3) * (1 - 0.42 * toe * toe); // the toe lower than the instep
    x *= 1 - 0.18 * Math.max(0, z / 0.5); // a narrower heel
    p.setXYZ(i, x * 0.92, y / 0.8, z * (z < 0 ? 1.12 : 0.88));
  }
  g.computeVertexNormals(); return g;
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
/** where a point of the unit sphere sits round the head: `a` from the front towards the right (+X), `e` up from the eyes' line */
const angles = (v: THREE.Vector3): [number, number] => [Math.atan2(v.x, -v.z), Math.asin(THREE.MathUtils.clamp(v.y, -1, 1))];
const dirOf = (a: number, e: number) => new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
const smooth = THREE.MathUtils.smoothstep;
/** a soft round rise, 1 at (a0, e0), falling away over `wa` round the head and `we` up and down */
const bump = (a: number, e: number, a0: number, e0: number, wa: number, we: number) => Math.exp(-(((a - a0) / wa) ** 2) - ((e - e0) / we) ** 2);
/** whose face a head carries: a man's, a woman's, a Thraskan's, or none (K-7) */
type FaceKind = 'm' | 'f' | 't' | 'k';
/**
 * The face carved into the front of the head, as a scale out from its centre at (a, e): a brow ridge over both
 * eyes, the eye sockets under it, cheekbones, a nose running down from between the brows to a tip with its wings,
 * the lips, and a chin. They sit where the face texture paints the brows, eyes and lips.
 */
function carve(a: number, e: number, f: FaceKind) {
  if (f === 'k' || Math.abs(a) > 1.3) return 1;
  const t = f === 't', w = f === 'f';
  let d = Math.exp(-((a / (t ? 0.75 : 0.62)) ** 4)) * Math.exp(-(((e - (t ? 0.15 + 0.12 * Math.abs(a) : 0.21 - 0.14 * a * a)) / (t ? 0.09 : 0.065)) ** 2)) * (t ? 0.12 : w ? 0.02 : 0.042); // the brow (a Thraskan's in a scowl, low between the eyes)
  for (const s of [-1, 1]) {
    d -= bump(a, e, s * (t ? 0.36 : 0.33), 0.05, t ? 0.19 : 0.16, 0.1) * (t ? 0.075 : 0.055); // the eye sockets
    d += bump(a, e, s * 0.52, -0.15, 0.2, 0.12) * (t ? 0.07 : w ? 0.045 : 0.035); // the cheekbones
    d += bump(a, e, s * (t ? 0.15 : 0.085), t ? -0.13 : -0.17, t ? 0.075 : 0.05, t ? 0.06 : 0.045) * (t ? 0.09 : 0.06); // the nose's wings
  }
  // the nose: a ridge from between the brows that rises to the tip, steep underneath
  const tip = t ? -0.12 : -0.15, top = 0.16;
  const along = e >= tip ? (e > top ? Math.exp(-(((e - top) / 0.06) ** 2)) * 0.2 : 0.2 + 0.8 * smooth(top - e, 0, top - tip)) : Math.exp(-(((e - tip) / (t ? 0.06 : 0.042)) ** 2));
  const wide = (t ? 0.13 : w ? 0.055 : 0.065) * (0.7 + 0.3 * along);
  d += Math.exp(-((a / wide) ** 2)) * along * (t ? 0.17 : w ? 0.15 : 0.18);
  d += bump(a, e, 0, -0.42, 0.21, 0.055) * (t ? 0.02 : w ? 0.035 : 0.03); // the lips
  d -= bump(a, e, 0, -0.53, 0.2, 0.035) * 0.014; // the dip under the lower lip
  d += bump(a, e, 0, -0.68, t ? 0.4 : w ? 0.17 : 0.22, 0.1) * (t ? 0.03 : w ? 0.03 : 0.05); // the chin
  if (f === 'm') for (const s of [-1, 1]) { d -= bump(a, e, s * 0.45, -0.38, 0.16, 0.12) * 0.03; d += bump(a, e, s * 0.72, -0.55, 0.18, 0.14) * 0.03; } // hollow under the cheekbones, the angle of the jaw
  return 1 + d;
}
/**
 * A head: a sphere with its rows and columns drawn in towards the face, so the carved features have the vertices
 * to hold them, shaped, then carved. Its texture still wraps by angle, so the paint lands on the carving.
 */
const HEAD = (f: FaceKind, lo = false) => geo(`head${f}${lo}`, () => {
  const g = new THREE.SphereGeometry(1, lo ? 48 : 96, lo ? 36 : 72), p = g.attributes.position, uv = g.attributes.uv, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let [a, e] = angles(v);
    if (Math.abs(e) < Math.PI / 2 - 1e-4) { // (the poles stay put)
      const a2 = a - 0.3 * Math.sin(2 * a), th = Math.PI / 2 - e, e2 = Math.PI / 2 - (th - 0.25 * Math.sin(2 * th)); // denser at the front and round the eyes' line
      uv.setXY(i, uv.getX(i) - (a2 - a) / (Math.PI * 2), uv.getY(i) + (e2 - e) / Math.PI);
      a = a2; e = e2; v.copy(dirOf(a, e));
    }
    shape(v, f === 't').multiplyScalar(carve(a, e, f)); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
});
/** the hairline: how far down the hair comes at each angle round the head (forehead, temples, sideburns, over the ear, the nape), with each style's fringe and shaved side */
function hairline(style: HairStyle, a: number) {
  const A = Math.abs(a), L: [number, number][] = [[0, 0.55], [0.55, 0.5], [0.95, 0.32], [1.22, -0.1], [1.36, -0.08], [1.5, 0.2], [1.75, 0.16], [2.1, -0.28], [Math.PI, -0.4]];
  let e = -0.4;
  for (let i = 1; i < L.length; i++) if (A <= L[i][0]) { const [a0, e0] = L[i - 1], [a1, e1] = L[i]; e = e0 + (e1 - e0) * (A - a0) / (a1 - a0); break; }
  if (style === 'messy') e -= 0.25 * Math.max(0, Math.sin(5.2 * a + 0.9)) ** 1.5 * Math.max(0, 1 - A / 1.0); // locks down over the forehead
  if (style === 'swept') {
    e = THREE.MathUtils.lerp(e, 0.8, smooth(-a, 0.75, 1.05) * smooth(a, -2.75, -2.35)); // the left side shaved up to the crown
    e -= 0.44 * Math.exp(-(((a - 0.4) / 0.24) ** 2)); // the fringe, down past the right brow
  }
  return e;
}
/** the crown Nyla's hair is combed out from (back, left, high), and two directions across it */
const SWEEP_W = new THREE.Vector3(-0.45, 0.75, 0.5).normalize(), SWEEP_U = new THREE.Vector3(0, 0, -1).projectOnPlane(SWEEP_W).normalize(), SWEEP_V = SWEEP_W.clone().cross(SWEEP_U);
/**
 * How far out the hair stands from the skull, as a scale on the head's shape (inside the skin below the hairline),
 * and how light it is there (dark down between the curls and the combed strands), for a point on the unit sphere.
 */
function hairAt(style: HairStyle, v: THREE.Vector3): [number, number] {
  const [a, e] = angles(v), on = smooth(e - hairline(style, a), -0.05, 0.12);
  let th = 0.04, c = 1;
  if (style === 'messy') { // thick loose curls in clumps, fuller on top
    const n = Math.sin(9 * v.x + 1.3) * Math.sin(8 * v.y + 0.4) * Math.sin(9 * v.z + 2.1);
    const m = Math.sin(23 * v.x + 5 * v.y) * Math.sin(21 * v.z - 4 * v.y + 1) * Math.sin(19 * v.y + 3 * v.x);
    const k = 1 - Math.abs(Math.sin(31 * v.x - 12 * v.z + 2) * Math.sin(29 * v.y + 9 * v.x)); // ridges between the locks
    th = 0.11 + 0.15 * smooth(e, 0.05, 0.8) + 0.06 * n + 0.035 * m + 0.02 * k;
    c = 0.45 + 0.55 * smooth(0.5 + 0.4 * n + 0.45 * m + 0.25 * k, 0.15, 1.05);
  } else if (style === 'swept') { // combed from the crown up and over to the right, piled on that side, a quiff at the front, the fringe thick
    const az = Math.atan2(v.dot(SWEEP_V), v.dot(SWEEP_U)); // the strands run out from the crown, so they are lines of one angle round it
    const g = Math.sin(26 * az + 2 * Math.sin(5 * az)), g2 = Math.sin(83 * az);
    th = 0.05 + 0.05 * smooth(a, -0.9, 1.3) + 0.07 * bump(a, e, 0.2, 0.72, 0.55, 0.3) + 0.04 * bump(a, e, 0.4, 0.25, 0.25, 0.25) + 0.01 * g;
    c = 0.76 + 0.12 * g + 0.1 * g2;
  } else if (style === 'short') th = 0.045 + 0.01 * Math.sin(13 * v.x) * Math.sin(11 * v.z + 2 * v.y);
  else if (style === 'bun') th = 0.035;
  return [0.965 + (th + 0.035) * on, c * (0.7 + 0.3 * on)];
}
const hairOut = (style: HairStyle, v: THREE.Vector3) => hairAt(style, v)[0];
const HAIR = (style: HairStyle, lo: boolean) => geo(`hair${style}${lo}`, () => {
  let g: THREE.BufferGeometry = new THREE.SphereGeometry(1, lo ? 40 : 84, lo ? 28 : 60);
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g); // one surface, no seam in its shading
  const p = g.attributes.position, v = new THREE.Vector3(), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const [r, c] = hairAt(style, v); shape(v, false).multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z); col.fill(c, i * 3, i * 3 + 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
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
    if (l.undercut !== undefined) { // the shaved left side, dyed
      blob(-1.6, 0.4, 0.75, 0.45, css(l.undercut, 0.7), 0.85);
      for (let i = 0; i < 12000; i++) { const a = -1.0 - r() * 1.3, e = 0.0 + r() * 0.8; if (((a + 1.65) / 0.68) ** 2 + ((e - 0.4) / 0.42) ** 2 > 1) continue; const [px, py] = P(a, e); x.fillStyle = css(l.undercut, 0.6 + r() * 0.6); x.fillRect(px, py, 2, 2); }
    }
    // brows
    const browCol = css(l.brows ?? hairCol, thrask ? 0.35 : 0.85);
    x.strokeStyle = browCol; x.lineCap = 'round';
    for (const s of [-1, 1]) {
      x.lineWidth = thrask ? 13 : l.feminine ? 6 : 9;
      if (l.hero) { x.beginPath(); x.moveTo(...P(s * 0.13, 0.2)); x.quadraticCurveTo(...P(s * 0.3, 0.35), ...P(s * 0.54, 0.27)); x.stroke(); continue; } // high, sharp arches
      if (thrask) { x.beginPath(); x.moveTo(...P(s * 0.12, 0.15)); x.quadraticCurveTo(...P(s * 0.3, 0.23), ...P(s * 0.56, 0.27)); x.stroke(); continue; } // a scowl, down between the eyes
      x.beginPath(); x.moveTo(...P(s * 0.14, 0.21)); x.quadraticCurveTo(...P(s * 0.33, 0.29), ...P(s * 0.52, l.feminine ? 0.22 : 0.2)); x.stroke();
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
    const sm = l.smile ?? 0; // a grin: the corners up and out, the line between them a curve
    const [ml, my] = P(0.21 + sm * 0.05, -0.43 + sm * 0.05), [mr] = P(-0.21 - sm * 0.05, -0.43 + sm * 0.05), [, mu] = P(0, -0.38), [, md] = P(0, l.hero ? -0.56 : -0.52);
    x.fillStyle = lip; x.beginPath(); x.moveTo(ml, my); x.quadraticCurveTo((ml + mr) / 2, mu - 4 + sm * 10, mr, my); x.quadraticCurveTo((ml + mr) / 2, md + sm * 6, ml, my); x.fill();
    if (sm > 0) { // laugh lines from the nose to the corners, and the cheeks pushed up
      x.strokeStyle = css(l.skin, 0.68); x.lineWidth = 3; x.globalAlpha = 0.75 * sm;
      for (const s of [-1, 1]) { x.beginPath(); x.moveTo(...P(s * 0.15, -0.26)); x.quadraticCurveTo(...P(s * 0.3, -0.33), ...P(s * 0.3, -0.44)); x.stroke(); }
      x.globalAlpha = 1;
      for (const s of [-1, 1]) blob(s * 0.4, -0.12, 0.18, 0.1, css(l.skin, 1.12), 0.5 * sm);
    }
    if (l.hero) { // a half smile, one corner up, and colour in the cheeks
      x.strokeStyle = 'rgba(90,30,40,0.8)'; x.lineWidth = 3; x.beginPath(); x.moveTo(...P(-0.19, -0.44)); x.quadraticCurveTo(...P(-0.25, -0.43), ...P(-0.28, -0.37)); x.stroke();
      for (const s of [-1, 1]) blob(s * 0.42, -0.2, 0.16, 0.1, 'rgb(230,120,130)', 0.22);
    }
    x.strokeStyle = thrask ? 'rgba(10,10,10,0.8)' : 'rgba(70,24,24,0.75)'; x.lineWidth = 3; x.beginPath(); x.moveTo(ml, my); x.quadraticCurveTo((ml + mr) / 2, my + 3 + sm * 16, mr, my); x.stroke();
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
        // white, cut across with a wide pink band and a black one from the right shoulder to the left hip, black flanks
        const band = (u0: number, v0: number, col: string, w: number) => { x.fillStyle = col; x.save(); x.translate(U(u0), Vy(v0)); x.rotate(0.62); x.fillRect(-W * 0.24, -w / 2, W * 0.48, w); x.restore(); };
        for (const o of [0, 0.5]) { band(0.5 + o, 0.5, css(l.trim ?? 0x1c1c24), 46); band(0.53 + o, 0.42, css(l.accent), 30); band(0.47 + o, 0.6, css(l.accent), 9); }
        x.fillStyle = css(l.trim ?? 0x1c1c24); x.fillRect(U(0.22), Vy(0.75), U(0.07), H); x.fillRect(U(0.71), Vy(0.75), U(0.07), H); // black flanks
        x.fillStyle = css(l.accent); x.fillRect(U(0.29), Vy(0.75), 4, H); x.fillRect(U(0.71) - 4, Vy(0.75), 4, H);
        x.fillStyle = '#2e323c'; x.fillRect(0, Vy(0.18), W, 10); // the belt line
        x.fillStyle = css(l.accent); x.fillRect(U(0.56), Vy(0.8), 22, 16); x.fillStyle = '#fff'; x.fillRect(U(0.56) + 4, Vy(0.8) + 4, 14, 3); // badge
        zip('#9aa0aa'); collar(css(l.trim ?? 0x1c1c24));
        break;
      }
      case 'jacket': {
        // a leather bomber, patched and worn, open over a dark shirt, with a strap across the chest
        for (let i = 0; i < 9; i++) { x.fillStyle = css(l.main, 0.72 + r() * 0.45); const px = r() * W, py = r() * H; x.fillRect(px, py, 30 + r() * 50, 20 + r() * 40);
          x.strokeStyle = 'rgba(40,20,8,0.5)'; x.lineWidth = 1; x.setLineDash([3, 3]); x.strokeRect(px, py, 30, 20); x.setLineDash([]); } // patches, stitched
        x.fillStyle = css(l.main, 0.85); x.fillRect(0, Vy(0.98), W, H * 0.16); // the yoke
        x.fillStyle = css(l.accent); x.fillRect(U(0.455), 0, U(0.09), H); // the shirt in the open front
        x.fillStyle = css(l.main, 0.6); x.fillRect(U(0.44), 0, 5, H); x.fillRect(U(0.56) - 5, 0, 5, H);
        for (const u of [0.37, 0.6]) { x.fillStyle = css(l.main, 0.66); x.fillRect(U(u), Vy(0.62), U(0.05), H * 0.16); x.fillStyle = css(l.trim ?? 0xb08040); x.fillRect(U(u) + 6, Vy(0.62) + 4, 4, 4); } // pockets
        x.fillStyle = css(l.main, 0.62); x.fillRect(0, Vy(0.12), W, H * 0.12); // the knitted hem
        for (let k = 0; k < W; k += 6) { x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(k, Vy(0.12), 2, H * 0.12); }
        if (l.harness !== undefined) { // the strap from the right shoulder to the left hip, a ring where it crosses
          x.strokeStyle = css(l.harness); x.lineWidth = 16; x.beginPath(); x.moveTo(U(0.4), 0); x.lineTo(U(0.6), H); x.stroke();
          x.strokeStyle = 'rgba(255,220,160,0.35)'; x.lineWidth = 1; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(U(0.4) - 6, 0); x.lineTo(U(0.6) - 6, H); x.moveTo(U(0.4) + 6, 0); x.lineTo(U(0.6) + 6, H); x.stroke(); x.setLineDash([]);
          x.strokeStyle = css(l.trim ?? 0xb08040); x.lineWidth = 4; x.beginPath(); x.arc(U(0.5), Vy(0.5), 9, 0, 7); x.stroke();
          x.strokeStyle = css(l.harness); x.lineWidth = 16; for (const o of [0, -W]) { x.beginPath(); x.moveTo(U(0.9) + o, 0); x.lineTo(U(1.1) + o, H); x.stroke(); } // over the back
        }
        x.fillStyle = '#3a3a40'; x.fillRect(U(0.3), Vy(0.86), 26, 18); x.fillStyle = '#e0e0d0'; x.font = 'bold 12px monospace'; x.fillText('B9', U(0.3) + 4, Vy(0.86) + 14); // a union patch
        x.fillStyle = css(0xc84a1e); x.beginPath(); x.moveTo(U(0.66), Vy(0.86)); x.lineTo(U(0.66) + 22, Vy(0.86)); x.lineTo(U(0.66) + 11, Vy(0.86) + 18); x.fill(); // the Belt's triangle
        for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(30,16,6,${r() * 0.3})`; x.beginPath(); x.arc(r() * W, r() * H, 2 + r() * 8, 0, 7); x.fill(); } // wear
        for (let i = 0; i < 25; i++) { x.fillStyle = `rgba(255,220,170,${r() * 0.12})`; x.fillRect(r() * W, r() * H, 10 + r() * 30, 2); } // scuffs
        collar(css(l.main, 0.65), 0.92);
        break;
      }
      case 'vest': {
        if (l.sigil) { // an armoured work vest over a dark shirt: olive plates, hazard straps over the shoulders, rust
          x.fillStyle = '#2e2a24'; x.fillRect(0, 0, W, H);
          x.fillStyle = css(l.main); x.fillRect(0, Vy(0.92), W, H * 0.92);
          x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 2; // plate seams, riveted
          for (const v of [0.35, 0.62]) { x.beginPath(); x.moveTo(0, Vy(v)); x.lineTo(W, Vy(v)); x.stroke(); }
          for (const u of [0.12, 0.3, 0.7, 0.88]) { x.beginPath(); x.moveTo(U(u), Vy(0.92)); x.lineTo(U(u), H); x.stroke(); }
          for (const v of [0.33, 0.6]) for (let u = 0.02; u < 1; u += 0.05) { x.fillStyle = 'rgba(20,20,10,0.6)'; x.beginPath(); x.arc(U(u), Vy(v), 2.2, 0, 7); x.fill(); }
          for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(${110 + r() * 50},${50 + r() * 30},20,${r() * 0.45})`; x.beginPath(); x.arc(r() * W, Vy(0.92) + r() * H, 1 + r() * 6, 0, 7); x.fill(); } // rust
          for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(200,200,170,${r() * 0.25})`; x.fillRect(r() * W, Vy(0.92) + r() * H, 3 + r() * 8, 2); } // scraped paint
          const hazard = (u0: number, w: number, v0: number, v1: number) => { x.save(); x.beginPath(); x.rect(U(u0), Vy(v1), U(w), Vy(v0) - Vy(v1)); x.clip();
            x.fillStyle = css(l.trim ?? 0xe0b020); x.fillRect(0, 0, W, H); x.fillStyle = css(l.accent);
            for (let i = -20; i < 40; i++) { x.beginPath(); const o = i * 18; x.moveTo(o, H); x.lineTo(o + 9, H); x.lineTo(o + 9 + H, 0); x.lineTo(o + H, 0); x.fill(); } x.restore(); };
          for (const u of [0.37, 0.57, 0.87, 0.07]) hazard(u, 0.06, 0.55, 1); // straps over the shoulders, front and back
          hazard(0, 1, 0.84, 0.92); // the collar band
          x.fillStyle = '#1e1a14'; x.fillRect(0, Vy(0.12), W, H * 0.12); // the belt line
          break;
        }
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
        if (l.admiral) {
          // the sash, gold edged in dark red, from the right shoulder down to the left hip
          x.lineCap = 'butt';
          for (const [w, c] of [[26, css(l.main, 0.5)], [20, css(l.accent)], [4, css(l.main, 0.55)]] as const) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(U(0.37), Vy(0.99)); x.lineTo(U(0.63), Vy(0.08)); x.stroke(); }
          // the ribbon rack, three rows of three, over the left breast; the order's star below it
          const rib = ['#d8b040', '#8a1a1a', '#2a5a9a', '#e8e0d0', '#3a7a3a', '#c84a1a', '#6a2a7a', '#c8a030', '#1a1a1a'];
          rib.forEach((c, i) => { const rx = U(0.585) + (i % 3) * 13, ry = Vy(0.86) + Math.floor(i / 3) * 8; x.fillStyle = c; x.fillRect(rx, ry, 12, 7); x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(rx + 5, ry, 2, 7); });
          const sx = U(0.615), sy = Vy(0.6);
          x.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, rr = i % 2 ? 5 : 13; x.lineTo(sx + Math.sin(a) * rr, sy - Math.cos(a) * rr); }
          x.closePath(); x.fillStyle = css(l.accent, 1.15); x.fill(); x.fillStyle = '#8a1a1a'; x.beginPath(); x.arc(sx, sy, 4, 0, 7); x.fill();
          // gold braid round the hem
          x.fillStyle = css(l.accent); x.fillRect(0, Vy(0.2), W, 5);
        }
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
        // a hazard band round the chest: the crew's colour, chevroned in black
        x.save(); x.beginPath(); x.rect(0, Vy(0.7), W, 14); x.clip(); x.fillStyle = css(l.accent); x.fillRect(0, Vy(0.7), W, 14);
        x.fillStyle = '#1a1a1a'; for (let i = -2; i < 40; i++) { const o = i * 22; x.beginPath(); x.moveTo(o, Vy(0.7)); x.lineTo(o + 8, Vy(0.7)); x.lineTo(o + 15, Vy(0.7) + 14); x.lineTo(o + 7, Vy(0.7) + 14); x.fill(); }
        x.restore();
        x.fillStyle = '#3a3e46'; x.fillRect(U(0.4), Vy(0.6), U(0.2), H * 0.22); // the chest pack
        if (l.crewNo) { // the crew patch over the left breast
          x.fillStyle = '#ece6da'; x.fillRect(U(0.6), Vy(0.88), 44, 16); x.strokeStyle = css(l.accent); x.lineWidth = 2; x.strokeRect(U(0.6), Vy(0.88), 44, 16);
          x.fillStyle = '#22242a'; x.font = 'bold 12px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(l.crewNo, U(0.6) + 22, Vy(0.88) + 9);
        }
        for (let i = 0; i < 45; i++) { x.fillStyle = `rgba(60,48,36,${r() * 0.22})`; x.beginPath(); x.arc(r() * W, r() * H, 2 + r() * 7, 0, 7); x.fill(); } // grime from the yards
        x.fillStyle = '#6aff8a'; x.fillRect(U(0.43), Vy(0.55), 8, 6); x.fillStyle = '#ffb030'; x.fillRect(U(0.47), Vy(0.55), 8, 6);
        collar('#8a8e96', 0.94);
        break;
      }
      case 'k7': {
        // armour plates (a shade lighter, dark seams), the lit lines along their edges, the name on the left breast
        x.fillStyle = css(l.main, 1.5);
        for (const [u0, u1] of [[0.36, 0.49], [0.51, 0.64]]) { x.beginPath(); x.moveTo(U(u0), Vy(0.92)); x.lineTo(U(u1), Vy(0.92)); x.lineTo(U(u1), Vy(0.58)); x.lineTo(U((u0 + u1) / 2), Vy(0.5)); x.lineTo(U(u0), Vy(0.6)); x.fill(); }
        for (let v = 0.1; v < 0.45; v += 0.07) { x.fillRect(U(0.43), Vy(v + 0.05), U(0.14), H * 0.05); } // the segmented belly
        x.fillRect(U(0.86), Vy(0.92), U(0.28) - W, H * 0.5); x.fillRect(U(0.86) - W, Vy(0.92), U(0.28), H * 0.5); // the back plate (wraps)
        x.strokeStyle = css(l.accent, 0.9); x.lineWidth = 2.5;
        for (const [a, b, c, d] of [[0.35, 0.92, 0.35, 0.62], [0.35, 0.62, 0.42, 0.52], [0.65, 0.92, 0.65, 0.62], [0.65, 0.62, 0.58, 0.52], [0.42, 0.52, 0.58, 0.52], [0.5, 0.52, 0.5, 0.08],
          [0.22, 0.85, 0.22, 0.25], [0.78, 0.85, 0.78, 0.25], [0.22, 0.25, 0.3, 0.12], [0.78, 0.25, 0.7, 0.12]]) { x.beginPath(); x.moveTo(U(a), Vy(b)); x.lineTo(U(c), Vy(d)); x.stroke(); }
        x.fillStyle = '#9a9ea8'; x.font = 'bold 15px sans-serif'; x.fillText('K-7', U(0.545), Vy(0.78));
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
    for (let i = 0; i < p.length; i += 4) { if (p[i + 2] < 120 || p[i] > 120) { p[i] = p[i + 1] = p[i + 2] = 0; } } // only the cyan lines light up
    x.putImageData(d, 0, 0);
  });
}

/** Nyla's legs: the suit's pink and black bands, wound round the thigh; the shin black down into the boot */
function legTexture(l: Look, shin: boolean) {
  return canvasTex(`leg${shin}` + JSON.stringify(l), 256, 256, (x, W, H) => {
    x.fillStyle = css(l.legs ?? l.main); x.fillRect(0, 0, W, H);
    const band = (v: number, col: string, w: number) => { x.fillStyle = col; x.save(); x.translate(0, H * (1 - v)); x.rotate(0.5); x.fillRect(-20, -w / 2, W * 1.3, w); x.restore(); };
    if (shin) { band(0.75, css(l.accent), 10); x.fillStyle = css(l.trim ?? 0x1c1c24); x.fillRect(0, H * 0.72, W, H * 0.28); }
    else { band(0.95, css(l.trim ?? 0x1c1c24), 44); band(0.62, css(l.accent), 34); band(0.4, css(l.trim ?? 0x1c1c24), 12); }
  });
}
/** Grokk's chest plate: the clan glyph (the bow of a hauler, two tusks) painted on riveted olive steel */
function sigilTexture(l: Look) {
  return canvasTex('sigil' + l.main, 128, 96, (x, W, H) => {
    const r = lcg(l.main);
    x.fillStyle = css(l.main, 1.15); x.fillRect(0, 0, W, H);
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(${100 + r() * 60},${50 + r() * 30},20,${r() * 0.4})`; x.beginPath(); x.arc(r() * W, r() * H, 1 + r() * 5, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 3; x.strokeRect(3, 3, W - 6, H - 6);
    for (const [px, py] of [[9, 9], [W - 9, 9], [9, H - 9], [W - 9, H - 9]]) { x.fillStyle = '#2a2a1e'; x.beginPath(); x.arc(px, py, 3, 0, 7); x.fill(); }
    x.save(); x.translate(W / 2, H / 2 - 6); x.scale(1.6, 1.6); x.strokeStyle = 'rgba(240,235,205,0.92)'; x.lineWidth = 2.5; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(-12, 10); x.lineTo(0, -12); x.lineTo(12, 10); x.closePath(); x.stroke();
    x.beginPath(); x.moveTo(-6, 10); x.quadraticCurveTo(-10, 18, -4, 22); x.moveTo(6, 10); x.quadraticCurveTo(10, 18, 4, 22); x.stroke();
    x.fillStyle = 'rgba(240,235,205,0.92)'; x.beginPath(); x.arc(0, 2, 2.5, 0, 7); x.fill(); x.restore();
  });
}

// ------------------------------------------------------------------------------------------------ the head
function head(l: Look, h: THREE.Group, lo = false) {
  const thrask = l.people === 'thrask', k7 = l.people === 'k7', fk: FaceKind = k7 ? 'k' : thrask ? 't' : l.feminine ? 'f' : 'm';
  // the skull's size, and where its centre sits above the top of the neck
  const S = (thrask ? new THREE.Vector3(0.125, 0.125, 0.13) : k7 ? new THREE.Vector3(0.098, 0.128, 0.11) : new THREE.Vector3(l.feminine ? 0.088 : 0.094, 0.116, 0.104)).multiplyScalar(thrask ? 1.08 : 1.16);
  const cy = thrask ? 0.11 : 0.12;
  /** a point on the face, at (a, e), `out` times as far from the head's centre as the skin */
  const at = (a: number, e: number, out = 1) => shape(dirOf(a, e), thrask).multiplyScalar(carve(a, e, fk)).multiply(S).multiplyScalar(out).add(new THREE.Vector3(0, cy, 0));

  if (k7) { // a smooth helmet of a head: a black glass visor round the face with the cyan band lit inside it
    const shell = mat(l.skin, 0.28, 0.5, undefined, 'k7shell');
    part(HEAD('k', lo), shell, h, 0, cy, 0, S.x, S.y, S.z);
    part(CAP(false, 0.5), shell, h, 0, cy + 0.004, 0.004, S.x * 1.03, S.y * 1.04, S.z * 1.04); // the crown, a shell over the skull
    const glass = mat(0x04050a, 0.06, 0.9, undefined, 'k7glass');
    const visor = new THREE.Mesh(geo('k7visor', () => new THREE.CylinderGeometry(1, 0.92, 1, 40, 1, true, Math.PI - 1.45, 2.9)), glass);
    visor.position.set(0, cy + 0.012, 0); visor.scale.set(S.x * 1.05, 0.07, S.z * 1.05); h.add(visor);
    const bandMat = glowMat(l.accent).clone(); // its own: it brightens as K-7 speaks
    const band = new THREE.Mesh(geo('visor', () => new THREE.CylinderGeometry(1, 1, 1, 36, 1, true, Math.PI - 1.25, 2.5)), bandMat);
    h.userData.face = { lids: [], mouth: null, jaw: null, jawY: 0, band: bandMat, bandBase: bandMat.color.clone(), seed: 0.7 } satisfies Face;
    band.position.set(0, cy + 0.016, 0); band.scale.set(S.x * 1.065, 0.014, S.z * 1.065); h.add(band);
    // the crack in the forehead, its seam glowing
    const seam = glowMat(l.accent);
    const crack = [[0.16, 0.7], [0.22, 0.6], [0.17, 0.5], [0.23, 0.42]].map(([ca, ce]) => at(ca, ce, 1.045));
    for (let i = 1; i < crack.length; i++) {
      const p = crack[i - 1], q = crack[i], c = new THREE.Mesh(BOX(), seam);
      c.position.copy(p).add(q).multiplyScalar(0.5); c.scale.set(0.003, 0.003, p.distanceTo(q)); c.lookAt(q); h.add(c);
    }
    // ear discs, the right one carrying the antenna
    const ant = mat(0x2a2e36, 0.35, 0.8, undefined, 'k7ant');
    for (const s of [-1, 1]) { part(CYL(), ant, h, s * S.x * 1.0, cy + 0.01, 0.005, 0.032, 0.02, 0.032, 0, 0, Math.PI / 2); part(CYL(), glowMat(l.accent), h, s * S.x * 1.0 + s * 0.011, cy + 0.01, 0.005, 0.014, 0.004, 0.014, 0, 0, Math.PI / 2); }
    part(CYL(), ant, h, S.x * 1.02, cy + 0.1, 0.01, 0.005, 0.17, 0.005);
    part(SPH_LO(), glowMat(l.accent), h, S.x * 1.02, cy + 0.19, 0.01, 0.008);
    return;
  }

  const skin = mat(0xffffff, thrask ? 0.75 : 0.55, 0, { map: faceTexture(l) }, 'face' + JSON.stringify(l));
  part(HEAD(fk, lo), skin, h, 0, cy, 0, S.x, S.y, S.z);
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
  const face: Face = { lids: [], mouth: null, jaw: null, jawY: 0, band: null, bandBase: null, seed: (l.skin % 997) / 97 + (l.eyes % 89) / 31 };
  h.userData.face = face;
  // the mouth, open: a dark hollow behind the painted lips, shown only while talking
  // (a Thraskan's sits above the underbite, out over the lower jaw, and shows as the jaw drops)
  { const m = thrask ? at(0, -0.4, 1.0) : at(0, -0.44, 0.985); face.mouth = part(SPH_LO(), mat(0x2a0b0e, 0.9, 0, undefined, 'mouth'), h, m.x, m.y, m.z - (thrask ? 0.02 : 0), S.x * (thrask ? 0.42 : 0.2), 0.002, thrask ? 0.02 : 0.01, -0.44); face.mouth.visible = false; }
  // eyes: white, iris, pupil, and a lid of skin over the top
  const white = mat(thrask ? 0xd8c890 : 0xe2dad2, 0.25, 0), iris = mat(l.eyes, 0.25, 0, { emissive: thrask ? l.eyes : 0, emissiveIntensity: thrask ? 0.35 : 0 }, 'iris'), pupil = mat(0x060606, 0.1, 0);
  const er = thrask ? 0.015 : 0.0175;
  for (const s of [-1, 1]) {
    const c = at(s * (thrask ? 0.36 : 0.33), 0.06, thrask ? 0.95 : 0.93);
    const eye = new THREE.Group(); eye.position.copy(c); h.add(eye);
    part(SPH(), white, eye, 0, 0, 0, er);
    part(SPH_LO(), iris, eye, 0, 0, -er * 0.72, er * 0.7, er * 0.7, er * 0.4);
    part(SPH_LO(), pupil, eye, 0, 0, -er * 0.97, er * 0.3, er * 0.3, er * 0.12);
    const lid = new THREE.Mesh(geo('lid', () => new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.3)), plain);
    lid.scale.setScalar(er * 1.1); lid.rotation.x = thrask ? -0.45 : -0.3; if (thrask) lid.rotation.z = s * 0.35; eye.add(lid);
    const low = new THREE.Mesh(geo('lidlow', () => new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.32)), plain); // the lower lid: the eye shows as an almond, not a ball
    low.scale.setScalar(er * 1.08); low.rotation.x = Math.PI + (thrask ? 0.2 : 0.3); eye.add(low);
    if (l.hero) { lid.material = mat(0x24141c, 0.5, 0, undefined, 'liner'); lid.rotation.x = -0.12; lid.rotation.z = s * 0.18; } // dark liner, swept up at the outer corner
    // the blink: a skin hemisphere that rolls down over the eye (hidden while the eye is open)
    const blink = new THREE.Mesh(geo('blink', () => new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), plain);
    blink.scale.setScalar(er * 1.14); blink.rotation.x = 0.75; blink.visible = false; eye.add(blink); face.lids.push(blink);
  }
  // ears
  for (const s of [-1, 1]) {
    const e = at(s * 1.5, 0.0, 0.98);
    if (thrask) {
      if (l.ears) { const ear = part(CONE(), plain, h, e.x + s * 0.085, e.y + 0.035, e.z + 0.02, 0.05, 0.2, 0.016, 0.25, s * 0.25, -s * 1.3); ear.geometry = CONE_FLAT(); }
      else part(CONE(), plain, h, e.x + s * 0.045, e.y + 0.03, e.z + 0.014, 0.027, 0.12, 0.009, 0.15, 0, -s * 1.15);
      if (l.rings) { const gold = mat(0xe8b840, 0.25, 0.6, { emissive: 0x3a2808 }, 'gold'); for (let k = 0; k < 2; k++) part(RING(), gold, h, e.x + s * (0.03 + k * 0.016), e.y - 0.006 + k * 0.01, e.z + 0.012, 0.012, 0.08, 0.012, 0, 0, Math.PI / 2); }
    } else part(SPH_LO(), plain, h, e.x + s * 0.006, e.y - 0.006, e.z + 0.008, 0.012, 0.028, 0.02);
  }
  if (thrask) {
    // the underbite: a heavy lower jaw pushed out past the upper lip, and tusks up out of it
    const jaw = at(0, -0.6, 0.86); face.jaw = part(SPH(), plain, h, jaw.x, jaw.y + 0.006, jaw.z - 0.004, S.x * 0.68, 0.042, 0.072); face.jawY = jaw.y;
    const ivory = mat(0xece0c4, 0.35, 0);
    for (const s of [-1, 1]) {
      const t = jaw.clone().add(new THREE.Vector3(s * S.x * 0.48, 0.015, -0.07)), tusk = new THREE.Mesh(CONE(), ivory), dir = new THREE.Vector3(s * 0.28, 0.9, -0.3).normalize();
      tusk.scale.set(0.017, 0.066, 0.017); tusk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); tusk.position.copy(t).addScaledVector(dir, 0.026); h.add(tusk);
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
  if (l.style !== 'none' && l.style !== 'buzz') { const hr = new THREE.Mesh(HAIR(l.style, lo), mat(hairCol, l.style === 'swept' ? 0.38 : 0.7, l.style === 'swept' ? 0.15 : 0.02, { vertexColors: true }, 'hairv')); hr.position.y = cy; hr.scale.copy(S); h.add(hr); } // a shell of hair over the painted scalp
  if (l.style === 'bun') part(SPH(), hm, h, 0, cy + 0.04, S.z * 1.07, 0.04);
  if (l.beard !== undefined) beard(l.beard);
  if (l.goggles) { // pushed up on the hair over the forehead, a strap round the head that lies on the hair
    const brass = mat(l.trim ?? 0xb08040, 0.3, 0.55, undefined, 'brass'), strap = mat(0x2a1e16, 0.8, 0);
    const lens = l.lens !== undefined ? mat(l.lens, 0.08, 0.4, { emissive: l.lens, emissiveIntensity: 0.45 }, 'lens') : glowMat(0xffa030);
    const onHair = (a: number, e: number, lift: number) => { const d = dirOf(a, e); return shape(d.clone(), false).multiplyScalar(hairOut(l.style, d) + lift).multiply(S).add(new THREE.Vector3(0, cy, 0)); };
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2 - Math.PI; return onHair(a, 0.4 + 0.24 * Math.cos(a), 0.012); }), true);
    const band = new THREE.Mesh(new THREE.TubeGeometry(path, 80, 0.0055, 6, true), strap); h.add(band);
    for (const s of [-1, 1]) {
      const c = onHair(s * 0.25, 0.64, 0.045), n = c.clone().sub(new THREE.Vector3(0, cy, 0)).normalize();
      const g = new THREE.Group(); g.position.copy(c); g.lookAt(c.clone().add(n).add(new THREE.Vector3(0, -0.5, -0.4))); h.add(g); // tipped forward, the lenses catching the light
      part(CYL(), brass, g, 0, 0, 0.0, 0.026, 0.028, 0.026, Math.PI / 2);
      part(SPH_LO(), lens, g, 0, 0, 0.013, 0.021, 0.021, 0.008);
    }
    part(BOX(), brass, h, ...onHair(0, 0.66, 0.04).toArray() as [number, number, number], 0.03, 0.007, 0.009); // the bridge between the lenses
  }
}

// ------------------------------------------------------------------------------------------------ the body
/**
 * A character, standing at the origin facing -Z (`seated`: sitting on something 0.48 high). The returned group's
 * `userData.rig` holds its joints (see pose()). `crowd`: merged into a few meshes for an audience (no joints).
 */
export function character(l: Look, opts: { seated?: boolean; scale?: number; crowd?: boolean } = {}): THREE.Group {
  const root = new THREE.Group();
  const thrask = l.people === 'thrask', k7 = l.people === 'k7', eva = l.outfit === 'eva', fem = !!l.feminine, flight = l.outfit === 'flight';
  // heroic proportions: a big chest and shoulders, thick arms, big hands and boots, short legs; Thraskans more so; K-7 tall and spare
  const hero = !!l.hero && !thrask, H = thrask ? 1.2 : hero ? 1.06 : k7 ? 1.05 : 1;
  const W = (l.build ?? 1) * (thrask ? 1.42 : k7 ? 0.9 : 1), T = (l.build ?? 1) * (thrask ? 1.55 : k7 ? 0.66 : 1) * (eva ? 1.22 : 1);
  const LT = Math.min(T, 1.45);
  const body = new THREE.Group(); body.scale.setScalar(H); root.add(body);

  const cloth = eva ? 0.75 : flight ? 0.5 : 0.82, mtl = k7 ? 0.55 : 0.05;
  const main = mat(0xffffff, cloth, mtl,
    { map: torsoTexture(l), ...(k7 ? { emissiveMap: k7Emissive(l), emissive: 0xffffff, emissiveIntensity: 1.2 } : {}) }, 'torso' + JSON.stringify(l));
  const shirt = mat(0x2e2a24, 0.85, 0.05, undefined, 'shirt');
  const sleeve = l.sigil ? shirt : mat(l.outfit === 'vest' ? l.skin : l.main, cloth, mtl);
  const legsM = mat(l.legs ?? l.main, 0.82, mtl), bootM = mat(l.boots ?? 0x222222, 0.6, 0.15);
  // her suit's bands wrap the legs too
  const thighM = flight ? mat(0xffffff, 0.5, 0.05, { map: legTexture(l, false) }, 'thigh' + JSON.stringify(l)) : legsM;
  const shinM = flight ? mat(0xffffff, 0.5, 0.05, { map: legTexture(l, true) }, 'shin' + JSON.stringify(l)) : legsM;
  const skinM = mat(l.skin, thrask ? 0.75 : 0.55, k7 ? 0.6 : 0);
  const gloves = flight ? mat(l.trim ?? 0x2e323c, 0.6, 0.1, undefined, 'fglove') : eva ? mat(0x8a8e96, 0.6, 0.1) : k7 ? mat(0x1e222a, 0.4, 0.6) : l.outfit === 'uniform' && !thrask ? mat(0x24262c, 0.6, 0.05, undefined, 'uglove') : skinM;
  const accent = mat(l.accent, 0.5, 0.1), trim = mat(new THREE.Color(l.trim ?? l.accent).multiplyScalar(0.7).getHex(), 0.55, 0.35, undefined, 'trim');
  const leather = mat(l.harness ?? 0x3a2a1c, 0.75, 0.05, undefined, 'leather');
  const lit = glowMat(l.accent);
    // armour colours: the plate itself, and the edge it is trimmed in
  const plate = thrask ? (l.sigil ? mat(0x767a46, 0.5, 0.35, undefined, 'oplate') : mat(l.outfit === 'vest' ? 0x8a8e96 : 0x4a3a34, 0.4, 0.5, undefined, 'tplate')) : k7 ? mat(0x3a3d46, 0.3, 0.5, undefined, 'kplate')
    : l.outfit === 'uniform' ? mat(0x7a808c, 0.5, 0.4, undefined, 'cplate') : flight ? mat(l.main, 0.45, 0.1, undefined, 'fplate')
    : l.outfit === 'work' ? mat(0x3a3a3c, 0.8, 0.05, undefined, 'pad') : mat(0x9a9ea6, 0.35, 0.5, undefined, 'mplate');
  const edge = flight ? accent : l.outfit === 'work' ? mat(l.accent, 0.5, 0, undefined, 'hivis') : k7 ? mat(0x1e6a74, 0.4, 0.3, { emissive: 0x0a5a64 }, 'kedge') : trim;
  /** K-7's lit seams: a thin glowing strip */
  const strip = (parent: THREE.Object3D, x: number, y: number, z: number, len: number, rz = 0) => part(BOX(), lit, parent, x, y, z, 0.006, len, 0.006, 0, 0, rz);

  const thigh = hero ? 0.45 : k7 ? 0.44 : 0.4, shin = hero ? 0.42 : k7 ? 0.41 : 0.38, stand = 0.86 + (thigh - 0.4) + (shin - 0.38);
  const hips = joint(body, 0, stand);
  part(SPH(), k7 ? plate : legsM, hips, 0, -0.01, 0, 0.165 * W * (hero ? 1.12 : 1), 0.115, 0.12 * LT * (hero ? 1.08 : 1));
  const spine = joint(hips, 0, 0.04);
  part(k7 ? TORSO_K7() : TORSO(fem, hero), main, spine, 0, 0, 0, 1.34 * W * (fem ? 0.94 : 1), 1, 0.8 * Math.min(T * 1.05, 1.5));
  if (k7) { // a belly of three armoured segments over a dark spine, lit between them
    part(CYL(), mat(0x15161a, 0.4, 0.7, undefined, 'k7core'), spine, 0, 0.07, 0.01, 0.06, 0.16, 0.04);
    for (let i = 0; i < 3; i++) {
      part(CYL(), plate, spine, 0, 0.012 + i * 0.042, -0.006, 0.088 - i * 0.004, 0.032, 0.054);
      if (i) part(BOX(), lit, spine, 0, i * 0.042 - 0.009, -0.058, 0.05, 0.003, 0.004);
    }
  } else { // the belt: wide, with a big buckle
    part(RING(), mat(0x2a2420, 0.6, 0.2, undefined, 'belt'), spine, 0, 0.02, 0, 0.168 * W, 0.42, 0.125 * LT);
    part(BOX(), trim, spine, 0, 0.02, -0.12 * LT - 0.005, 0.07, 0.055, 0.02);
  }
  if (l.outfit === 'jacket') {
    if (l.fur !== undefined) { // the shearling collar turned out over the shoulders, and its lapels
      const fur = mat(l.fur, 0.95, 0, undefined, 'fur');
      part(FUR(), fur, spine, 0, 0.43, 0.005, 0.125 * W, 0.22, 0.1 * Math.min(T * 1.05, 1.5));
      for (const s of [-1, 1]) part(SPH(), fur, spine, s * 0.07, 0.37, -0.118 * Math.min(T * 1.05, 1.5), 0.055, 0.095, 0.022, 0.15, s * 0.45, -s * 0.4);
    } else for (const s of [-1, 1]) part(BOX(), mat(l.main, 0.8, 0.05, undefined, 'collar'), spine, s * 0.065, 0.47, -0.02, 0.08, 0.085, 0.018, 0.2, s * 0.6, 0); // the collar, turned up
    const front = -0.165 * 0.8 * Math.min(T * 1.05, 1.5), jk = mat(l.main, 0.8, 0.05, undefined, 'lapel');
    for (const s of [-1, 1]) part(BOX(), jk, spine, s * 0.047, 0.3, front + 0.004, 0.045, 0.2, 0.012, 0.12, s * 0.42, -s * 0.12); // the open front's lapels
    part(RING(), mat(new THREE.Color(l.main).multiplyScalar(0.7).getHex(), 0.9, 0, undefined, 'waistband'), spine, 0, 0.07, 0, 0.158 * W, 0.45, 0.124 * LT); // the knitted waistband
    // pouches round the belt, and a holster-bag on the right hip
    const pouch = mat(0x5a4430, 0.8, 0, undefined, 'pouch');
    for (const a of [-0.55, 0.55, -1.05]) part(BOX(), pouch, spine, Math.sin(a) * 0.165 * W, 0.0, -Math.cos(a) * 0.128 * LT, 0.06, 0.075, 0.045, 0, -a, 0);
    part(BOX(), pouch, spine, 0.175 * W, -0.06, -0.02, 0.04, 0.12, 0.09, 0, 0, 0.05);
  }
  if (l.sigil) { // the clan sigil on a riveted chest plate, pouches round the belt, a wrench hung off it
    const front = -0.165 * 0.8 * Math.min(T * 1.05, 1.5);
    part(BOX(), mat(0xffffff, 0.55, 0.3, { map: sigilTexture(l) }, 'sigil' + l.main), spine, 0, 0.3, front - 0.012, 0.26, 0.2, 0.035, -0.05);
    const pouch = mat(0x5e4e32, 0.85, 0, undefined, 'kpouch');
    for (const a of [-1.0, -0.5, 0.5, 1.0, 2.2, -2.2]) part(BOX(), pouch, spine, Math.sin(a) * 0.17 * W, -0.02, -Math.cos(a) * 0.135 * LT, 0.075, 0.09, 0.05, 0, -a, 0);
    const steel = mat(0xb0b4ba, 0.3, 0.8, undefined, 'wrench'), w = joint(spine, -0.06 * W, -0.04, -0.13 * LT - 0.03);
    w.rotation.z = 0.12;
    part(BOX(), steel, w, 0, -0.11, 0, 0.022, 0.2, 0.01);
    for (const [y, rz] of [[-0.23, Math.PI * 1.25], [0.015, Math.PI * 0.25]] as const) {
      const head = new THREE.Mesh(geo('wrenchhead', () => new THREE.TorusGeometry(0.03, 0.011, 6, 14, Math.PI * 1.5)), steel);
      head.position.set(0, y, 0); head.rotation.z = rz; w.add(head);
    }
  }
  if (eva) { // the life-support pack: a shell with a hazard-coloured lid, twin air tanks, status lights, a hose up to the helmet
    const z = 0.17 * T, tank = mat(0x9aa0a8, 0.3, 0.75, undefined, 'tank');
    part(BOX(), mat(l.main, 0.7, 0.1, undefined, 'pack'), spine, 0, 0.27, z, 0.32, 0.4, 0.15);
    part(BOX(), accent, spine, 0, 0.475, z, 0.33, 0.035, 0.16);
    for (const s of [-1, 1]) {
      part(CYL(), tank, spine, s * 0.085, 0.27, z + 0.09, 0.048, 0.32, 0.048);
      for (const y of [0.11, 0.43]) part(SPH_LO(), tank, spine, s * 0.085, y, z + 0.09, 0.048, 0.03, 0.048);
      part(RING(), mat(0x2a2c30, 0.5, 0.4, undefined, 'tankband'), spine, s * 0.085, 0.27, z + 0.09, 0.05, 0.25, 0.05);
    }
    for (let i = 0; i < 3; i++) part(BOX(), glowMat([0x6aff8a, 0x6aff8a, 0xffb030][i]), spine, -0.04 + i * 0.04, 0.12, z - 0.077 + 0.155, 0.022, 0.012, 0.004);
    const hose = new THREE.Mesh(geo('hose', () => new THREE.TorusGeometry(0.12, 0.016, 6, 14, Math.PI * 0.75)), mat(0x2a2c30, 0.6, 0.2, undefined, 'hose'));
    hose.position.set(0.13, 0.42, z * 0.55); hose.rotation.set(0, Math.PI / 2, 0.3); spine.add(hose);
    // the tool belt: pouches, and a cutting torch on the right hip, its tip lit
    const pouch = mat(0x4a4a44, 0.85, 0.05, undefined, 'evapouch');
    for (const a of [-0.9, -0.5, 0.5]) part(BOX(), pouch, spine, Math.sin(a) * 0.2 * W, 0.0, -Math.cos(a) * 0.15 * LT, 0.07, 0.08, 0.05, 0, -a, 0);
    part(CYL(), tank, spine, 0.21 * W, -0.02, -0.06, 0.016, 0.16, 0.016, 0.25, 0, 0.1);
    part(SPH_LO(), glowMat(0x9fe8ff), spine, 0.215 * W, -0.1, -0.04, 0.012);
  }
  if (l.admiral) { // the half-cape off the shoulders, hemmed in gold; the aiguillette's gold loops across the right breast
    const capeM = mat(new THREE.Color(l.main).multiplyScalar(0.62).getHex(), 0.8, 0.05, { side: THREE.DoubleSide }, 'cape');
    const gold = mat(0xe8b840, 0.25, 0.6, { emissive: 0x3a2808 }, 'gold');
    const cape = new THREE.Group(); cape.position.set(0, 0.46, 0.02); cape.rotation.x = -0.12; spine.add(cape);
    // pleated: the folds deepen toward the hem
    const pleat = (g: THREE.BufferGeometry, depth?: number) => { const p = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.x, v.z), k = 1 + 0.09 * (depth ?? -v.y) * Math.sin(a * 9); p.setXYZ(i, v.x * k, v.y, v.z * k); }
      g.computeVertexNormals(); return g; };
    part(geo('cape', () => pleat(new THREE.CylinderGeometry(1, 1.3, 1, 48, 6, true, -1.3, 2.6).translate(0, -0.5, 0))), capeM, cape, 0, 0, 0, 0.27 * W, 0.92, 0.2 * T);
    part(geo('capehem', () => pleat(new THREE.CylinderGeometry(1.29, 1.31, 1, 48, 1, true, -1.3, 2.6).translate(0, -0.5, 0), 0.97)), gold, cape, 0, -0.875, 0, 0.272 * W, 0.045, 0.202 * T);
    part(CYL(), gold, cape, 0, 0.0, -0.02, 0.24 * W, 0.025, 0.17 * T); // the gold collar it hangs from
    const front = -0.165 * 0.8 * Math.min(T * 1.05, 1.5);
    for (const [r, y] of [[0.075, 0.33], [0.055, 0.35]]) {
      const loop = new THREE.Mesh(geo('aig', () => new THREE.TorusGeometry(1, 0.11, 6, 18, Math.PI)), gold);
      loop.position.set(0.12 * W, y, front - 0.01); loop.rotation.set(0.15, 0, Math.PI - 0.35); loop.scale.setScalar(r); spine.add(loop);
    }
  }

  const neck = joint(spine, 0, 0.47);
  if (k7) { // cables for a neck round a lit core
    const cable = mat(0x1a1c22, 0.5, 0.6, undefined, 'cable');
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; part(CYL(), cable, neck, Math.sin(a) * 0.024, 0.045, Math.cos(a) * 0.02, 0.009, 0.11, 0.009, Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15); }
    part(CYL(), lit, neck, 0, 0.045, 0, 0.011, 0.11, 0.011);
    for (let i = 0; i < 3; i++) part(RING(), plate, neck, 0, 0.01 + i * 0.035, 0, 0.034, 0.25, 0.03);
  } else part(CYL(), skinM, neck, 0, thrask ? 0.02 : 0.04, 0, 0.05 * (thrask ? 1.8 : 1), thrask ? 0.07 : 0.1, 0.052 * (thrask ? 1.6 : 1));
  if (flight || eva) part(RING(), mat(0x2e323c, 0.5, 0.4, undefined, 'neckring'), neck, 0, 0.0, 0, 0.068, 0.3, 0.068);
  const hd = joint(neck, 0, thrask ? 0.0 : 0.06);
  if (eva) { // helmet over the head, gold visor
    const shell = mat(l.main, 0.5, 0.15, undefined, 'helmet');
    part(SPH(), shell, hd, 0, 0.13, 0.01, 0.185, 0.19, 0.19);
    part(SPH(), mat(0xc9a24a, 0.12, 0.6, { emissive: 0x3a2a08 }, 'visor'), hd, 0, 0.13, -0.04, 0.155, 0.13, 0.155);
    part(BOX(), accent, hd, 0, 0.31, 0.0, 0.045, 0.035, 0.18);
    part(RING(), accent, hd, 0, 0.13, 0.015, 0.188, 0.22, 0.193); // the hazard band round the crown
    const lampBox = mat(0x3a3c42, 0.5, 0.4, undefined, 'lamp');
    for (const sd of [-1, 1]) { part(BOX(), lampBox, hd, sd * 0.165, 0.2, -0.05, 0.035, 0.04, 0.05); part(SPH_LO(), glowMat(0xfff0d0), hd, sd * 0.17, 0.2, -0.078, 0.018); } // twin lamps
    part(CYL(), lampBox, hd, -0.12, 0.33, 0.06, 0.004, 0.14, 0.004); part(SPH_LO(), glowMat(l.accent), hd, -0.12, 0.40, 0.06, 0.008); // the antenna
  } else head(l, hd, !!opts.crowd);

  /** a shoulder plate: a low shell over the top of the shoulder, tilted out, a second lame under it, trimmed and riveted */
  const pauldron = (parent: THREE.Object3D, s: number, size: number, rivets = true) => {
    const g = new THREE.Group(); g.position.set(s * size * 0.2, size * 0.3, 0); g.rotation.z = -s * 0.5; parent.add(g);
    const m = flight ? mat(l.trim ?? 0x1c1c24, 0.45, 0.15, undefined, 'fpad') : plate;
    part(DOME(), m, g, 0, 0, 0, size * 1.12, size * 0.52, size * 1.05);
    part(RING_THIN(), edge, g, 0, 0, 0, size * 1.14, size * 1.3, size * 1.07);
    if (!flight) {
      part(DOME(), m, g, s * size * 0.16, -size * 0.3, 0, size * 1.02, size * 0.42, size * 0.96);
      part(RING_THIN(), edge, g, s * size * 0.16, -size * 0.3, 0, size * 1.04, size * 1.1, size * 0.98);
    }
    if (rivets) for (let i = 0; i < 5; i++) { const a = Math.PI * (0.65 + i * 0.175); part(SPH_LO(), edge, g, Math.cos(a) * size * 0.95 * s, size * 0.14, Math.sin(a) * size * 0.9, size * 0.06); }
  };
  // hands: Grokk's are fists; Nyla's right holds her helmet and her left sits on her hip
  const gripOf = (s: number): Grip => l.sigil ? 'fist' : l.helmet !== undefined ? (s > 0 ? 'grip' : 'flat') : 'relaxed';
  const hand = (parent: THREE.Object3D, s: number, m: THREE.Material, k: number, fingers: 'thick' | 'slim' | 'normal' = 'normal', knuckles?: THREE.Material) => {
    const wr = joint(parent, 0, -FA);
    part(HAND(s, gripOf(s), fingers), m, wr, 0, 0, 0, k);
    if (knuckles) part(HAND(s, gripOf(s), fingers, true), knuckles, wr, 0, 0, 0, k);
    return wr;
  };
  const core = mat(0x15161a, 0.4, 0.7, undefined, 'k7core');
  /** K-7's joints: a hinge drum across the limb, its rim lit */
  const hinge = (parent: THREE.Object3D, r: number) => {
    part(CYL(), core, parent, 0, 0, 0, r, r * 1.7, r, 0, 0, Math.PI / 2);
    part(SPH(), plate, parent, 0, 0, 0, r * 0.95);
    for (const s of [-1, 1]) part(RING_THIN(), lit, parent, s * r * 0.86, 0, 0, r * 0.62, 0.6, r * 0.62, 0, 0, Math.PI / 2);
  };

  // arms: shoulder joint at the top of the arm; the upper arm, elbow, forearm and hand hang from it
  const UA = 0.27, FA = 0.235;
  const arm = (s: number) => {
    const sh = joint(spine, s * 0.235 * W, 0.41);
    // the prosthetic: Vex's is teal and gold from the elbow down, his sleeve rolled back over it
    const metal = !!l.prosthetic && s < 0, cyber = metal && !!l.cyber, upperMetal = metal && !cyber;
    const steel = cyber ? mat(l.cyber![0], 0.3, 0.6, undefined, 'cybershell') : mat(0xa8acb4, 0.3, 0.5, undefined, 'prosthetic');
    const joints = cyber ? mat(l.cyber![1], 0.25, 0.75, undefined, 'cybergold') : mat(l.main, 0.6, 0.3, undefined, 'pjoint');
    const dark = mat(0x3a3c42, 0.5, 0.4, undefined, 'pdark');
    // in clothes, the sleeves are roomy; a flight suit and bare arms show the muscle
    const clothed = !k7 && !flight && l.outfit !== 'vest', sleeved = clothed || !!l.sigil;
    if (k7) {
      part(CYL(), core, sh, 0, -UA / 2, 0, 0.014, UA, 0.014);
      part(LIMB_SHAPES.k7arm(), plate, sh, 0, -0.035, 0, 0.04, UA - 0.075, 0.037);
      part(SPH(), plate, sh, s * 0.008, 0.0, 0, 0.05, 0.044, 0.05); // a round shoulder cap
      strip(sh, s * 0.04, -0.14, 0, 0.15);
    } else {
      part(upperMetal ? LIMB_SHAPES.arm() : sleeved ? LIMB_SHAPES.sleeve() : LIMB_SHAPES.arm(), upperMetal ? steel : sleeve, sh, 0, 0, 0, 0.056 * T, UA, 0.056 * T);
      part(SPH(), upperMetal ? dark : sleeve, sh, 0, -0.012, 0, 0.061 * T * (sleeved ? 1.07 : 1), 0.064 * T, 0.061 * T * (sleeved ? 1.07 : 1));
    }
    const pad = thrask ? 0.13 : k7 ? 0 : l.outfit === 'uniform' ? 0.08 : flight ? 0.062 : l.outfit === 'work' && s < 0 ? 0.075 : upperMetal ? 0.095 : 0;
    if (pad) pauldron(sh, s, pad * Math.min(W, 1.3), !fem && !flight);
    if (upperMetal) part(BOX(), joints, sh, s * 0.05, -0.13, 0, 0.012, 0.18, 0.05); // an orange strut
    if (flight) part(BOX(), accent, sh, s * 0.058 * T, -0.15, 0, 0.007, 0.2, 0.026);
    const el = joint(sh, 0, -UA);
    if (k7) hinge(el, 0.026);
    else part(SPH(), metal ? joints : sleeve, el, 0, 0, 0, 0.046 * T * (sleeved ? 1.1 : 1));
    const fore = l.outfit === 'vest' ? skinM : sleeve;
    if (metal) { // the machine forearm: a shell over pistons, bands, a plate, and a metal hand with gold knuckles
      part(LIMB_SHAPES.fore(), steel, el, 0, 0, 0, 0.058 * T, FA, 0.058 * T);
      part(CYL(), dark, el, s * 0.047, -0.12, -0.02, 0.01, 0.2, 0.01);
      part(CYL(), dark, el, -s * 0.047, -0.12, 0.02, 0.01, 0.2, 0.01);
      part(RING(), joints, el, 0, -0.06, 0, 0.058, 0.3, 0.058);
      if (cyber) { part(RING(), joints, el, 0, -0.205, 0, 0.045, 0.3, 0.045); part(RING(), mat(l.main, 0.75, 0, undefined, 'cuff'), el, 0, 0.015, 0, 0.066 * T, 0.7, 0.066 * T); }
      part(BOX(), steel, el, 0, -0.14, -0.052, 0.05, 0.11, 0.012);
      hand(el, s, steel, 1.08 * T, 'normal', joints);
    } else if (k7) {
      part(CYL(), core, el, 0, -FA / 2, 0, 0.012, FA, 0.012);
      part(LIMB_SHAPES.k7fore(), plate, el, 0, -0.03, 0, 0.036, FA - 0.06, 0.034);
      strip(el, s * 0.033, -0.12, 0, 0.13); strip(el, 0, -0.12, -0.032, 0.1);
      part(RING(), plate, el, 0, -FA + 0.005, 0, 0.026, 0.3, 0.026); // the wrist
      hand(el, s, mat(0x1e222a, 0.4, 0.6, undefined, 'k7hand'), 0.95, 'slim', plate);
    } else {
      part(clothed ? LIMB_SHAPES.cuffed() : LIMB_SHAPES.fore(), fore, el, 0, 0, 0, 0.054 * T, FA, 0.054 * T);
      const over = (shape: () => THREE.BufferGeometry, m: THREE.Material, top: number, len: number, r: number) => part(shape(), m, el, 0, -top, 0, r * T, len, r * T);
      if (l.sigil) { // leather wrist wraps, buckled
        over(WRAP, leather, 0.1, 0.13, 0.058);
        part(RING_THIN(), mat(0x8a7a50, 0.4, 0.6, undefined, 'buckle'), el, 0, -0.14, 0, 0.05 * T, 0.6, 0.05 * T);
      } else if (thrask) { over(WRAP, plate, 0.08, 0.15, 0.06); part(RING_THIN(), edge, el, 0, -0.08, 0, 0.056 * T, 1.2, 0.056 * T); part(RING_THIN(), edge, el, 0, -0.225, 0, 0.042 * T, 1.2, 0.042 * T); }
      if (l.outfit === 'jacket') part(RING(), mat(l.main, 0.7, 0, undefined, 'cuff'), el, 0, -FA + 0.025, 0, 0.051 * T, 0.6, 0.051 * T); // knitted cuffs
      if (flight) over(WRAP, gloves, 0.11, 0.125, 0.057); // gauntlets
      if (l.outfit === 'work') part(RING(), mat(l.accent, 0.4, 0, undefined, 'hivisr'), el, 0, -0.12, 0, 0.051 * T, 0.4, 0.051 * T);
      hand(el, s, gloves, thrask ? T * 0.86 : eva ? 1.18 : fem ? 0.92 : 1, thrask || eva ? 'thick' : 'normal');
    }
    sh.rotation.z = s * 0.1; el.rotation.x = 0.2;
    return { sh, el };
  };
  const R = arm(1), L = arm(-1);
  // Nyla's helmet, carried in her right hand while she stands
  let helmet: THREE.Group | undefined;
  if (l.helmet !== undefined) {
    helmet = new THREE.Group(); helmet.position.set(0.1, -0.36, -0.03); helmet.rotation.set(0.2, -0.7, 0.15); R.el.add(helmet);
    part(SPH(), mat(l.main, 0.3, 0.15, undefined, 'hshell'), helmet, 0, 0, 0, 0.13, 0.14, 0.145);
    part(RING(), accent, helmet, 0, 0.0, 0.0, 0.133, 0.3, 0.148, 0, 0, Math.PI / 2); // the stripe over the crown
    const vis = new THREE.Mesh(geo('hvisor', () => new THREE.SphereGeometry(1, 20, 10, Math.PI * 1.5 - 0.85, 1.7, Math.PI * 0.3, Math.PI * 0.32)), mat(l.helmet, 0.05, 0.5, { emissive: l.helmet, emissiveIntensity: 0.3 }, 'hvisor'));
    vis.scale.set(0.136, 0.146, 0.152); helmet.add(vis);
    part(BOX(), gloves, helmet, 0, -0.09, -0.07, 0.11, 0.04, 0.06, 0.3); // the chin bar
  }

  // legs: a suit hugs the leg, work trousers are baggy and tucked into the boots
  const leg = (s: number) => {
    const hp = joint(hips, s * 0.095 * W, -0.04);
    const tight = flight;
    if (k7) {
      part(CYL(), core, hp, 0, -thigh / 2, 0, 0.018, thigh, 0.018);
      part(LIMB_SHAPES.k7thigh(), plate, hp, 0, -0.02, 0, 0.062, thigh - 0.06, 0.058);
      strip(hp, s * 0.058, -0.2, 0, 0.26);
    } else part(tight ? LIMB_SHAPES.thigh() : LIMB_SHAPES.cargo(), thighM, hp, 0, 0, 0, 0.088 * LT, thigh, 0.09 * LT);
    if (l.outfit === 'work' || l.outfit === 'jacket') { // a cargo pocket on the outside of the thigh, its flap buttoned
      const pk = mat(new THREE.Color(l.legs ?? l.main).multiplyScalar(0.82).getHex(), 0.85, 0, undefined, 'tpocket');
      part(BOX(), pk, hp, s * 0.1 * LT, -0.21, 0.005, 0.02, 0.11, 0.085, 0, 0, s * 0.06);
      part(BOX(), pk, hp, s * 0.103 * LT, -0.158, 0.005, 0.024, 0.028, 0.09, 0, 0, s * 0.06);
      part(SPH_LO(), trim, hp, s * 0.116 * LT, -0.165, -0.015, 0.006);
    }
    if (thrask && !l.sigil) { // tassets: plates hanging over the thighs
      part(BOX(), plate, hp, s * 0.02, -0.08, -0.07 * LT, 0.15 * LT, 0.16, 0.02, 0.12);
      part(BOX(), edge, hp, s * 0.02, -0.16, -0.08 * LT, 0.15 * LT, 0.014, 0.022, 0.12);
    }
    if (l.sigil) { part(BOX(), mat(0x5e4e32, 0.85, 0, undefined, 'kpouch'), hp, s * 0.105 * LT, -0.17, -0.02, 0.05, 0.1, 0.08); part(RING(), leather, hp, 0, -0.2, 0, 0.1 * LT, 0.25, 0.102 * LT); }
    const kn = joint(hp, 0, -thigh);
    if (k7) hinge(kn, 0.036);
    else part(SPH(), flight ? shinM : legsM, kn, 0, 0, 0, (tight ? 0.062 : 0.072) * LT);
    const kneePad = l.sigil ? mat(0x4a3a28, 0.7, 0.1, undefined, 'kneeleather') : thrask || l.outfit === 'work' || eva ? plate : l.outfit === 'jacket' && l.harness !== undefined ? mat(0x8a6244, 0.62, 0.05, undefined, 'kneetan') : null;
    if (kneePad) { part(DOME(), kneePad, kn, 0, -0.018, -0.058 * LT, 0.05 * LT, 0.026, 0.074 * LT, -Math.PI / 2); part(RING_THIN(), mat(0x2a2420, 0.7, 0.1, undefined, 'padedge'), kn, 0, -0.018, -0.058 * LT, 0.052 * LT, 0.8, 0.076 * LT, -Math.PI / 2); }
    if (k7) {
      part(CYL(), core, kn, 0, -shin / 2, 0, 0.016, shin, 0.016);
      part(LIMB_SHAPES.k7shin(), plate, kn, 0, -0.03, 0, 0.056, shin - 0.08, 0.05);
      strip(kn, 0, -0.17, -0.05, 0.22); strip(kn, s * 0.044, -0.17, 0, 0.2);
    } else part(tight ? LIMB_SHAPES.shin() : LIMB_SHAPES.cargoShin(), shinM, kn, 0, 0, 0, (tight ? 0.07 : 0.085) * LT, shin, (tight ? 0.07 : 0.085) * LT);
    const ft = joint(kn, 0, -shin);
    // boots: a shaft up the shin (a flight suit's to mid-calf), a cuff, the foot and its sole
    const sh = tight ? 0.27 : k7 ? 0.08 : 0.15, br = (tight ? 0.066 : k7 ? 0.05 : 0.079) * LT;
    if (!k7) part(LIMB_SHAPES.shaft(), bootM, ft, 0, sh - 0.02, 0, br, sh + 0.02, br * 1.02);
    part(RING_THIN(), k7 ? lit : flight ? accent : mat(l.boots ?? 0x222222, 0.5, 0.3, undefined, 'bootcuff'), ft, 0, sh - 0.02, 0, br * 1.12, k7 ? 0.3 : 2.2, br * 1.14);
    if (l.outfit === 'jacket') part(RING(), bootM, ft, 0, sh - 0.035, 0, br * 1.06, 0.35, br * 1.08); // the cuff turned down
    if (l.sigil) for (const y of [0.02, 0.08]) part(RING(), leather, ft, 0, y, 0, br * 1.06, 0.3, br * 1.08); // straps
    const fl = 0.27 * Math.min(LT, 1.3) * (fem ? 0.92 : 1), fw = (k7 ? 0.075 : 0.098) * Math.min(LT, 1.35) * (fem ? 0.9 : 1);
    part(FOOT(), bootM, ft, 0, -0.072, -0.055 * Math.min(LT, 1.3), fw, 0.115, fl);
    part(FOOT(), mat(0x17140f, 0.9, 0, undefined, 'sole'), ft, 0, -0.082, -0.055 * Math.min(LT, 1.3), fw * 1.08, 0.022, fl * 1.04);
    if (k7) strip(ft, 0, -0.01, -0.12, 0.08, Math.PI / 2);
    return { hp, kn };
  };
  const LR = leg(1), LL = leg(-1);

  const rig: Rig = { hips, spine, neck, head: hd, shL: L.sh, shR: R.sh, elL: L.el, elR: R.el, hipL: LL.hp, hipR: LR.hp, knL: LL.kn, knR: LR.kn, stand, hero, helmet, face: hd.userData.face,
    stance: hero ? undefined : l.sigil ? 'brute' : k7 ? 'stiff' : 'relaxed' };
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
  if (r.helmet) r.helmet.visible = k < 0.5;
  const st = 1 - k;
  if (r.stance === 'brute') { // squared up: feet wide, arms out from the body, elbows bent, fists ready
    r.shL.rotation.z = -0.1 - 0.2 * st; r.shR.rotation.z = 0.1 + 0.2 * st;
    for (const e of [r.elL, r.elR]) e.rotation.x = 0.18 + 0.55 * k + 0.25 * st;
    r.hipL.rotation.z = -0.09 * st; r.hipR.rotation.z = 0.09 * st;
  } else if (r.stance === 'relaxed') { // weight on the right leg, the left eased out, hips and shoulders tilted against each other
    r.hips.rotation.z = 0.035 * st; r.spine.rotation.z = -0.045 * st; r.neck.rotation.z = 0.02 * st;
    r.hipR.rotation.z = -0.02 * st; r.hipL.rotation.z = -0.07 * st; r.knL.rotation.x = -0.12 * st - 1.5 * k; r.hipL.rotation.x = 1.5 * k + 0.07 * st;
    r.shL.rotation.z = -0.1 - 0.02 * st; r.shR.rotation.z = 0.1 + 0.03 * st;
  } else if (r.stance === 'stiff') { // upright, arms straight at its sides
    r.shL.rotation.z = -0.07; r.shR.rotation.z = 0.07;
    for (const e of [r.elL, r.elR]) e.rotation.x = 0.06 + 0.67 * k;
  }
  if (r.hero) { // standing tall: left hand on the hip, chin up, feet apart
    r.shL.rotation.z = -0.1 - 0.42 * st; r.elL.rotation.z = 1.25 * st; r.elL.rotation.x = 0.18 + 0.55 * k - 0.1 * st; r.elL.rotation.y = -0.4 * st;
    r.neck.rotation.x = -0.1 * st; r.spine.rotation.x = 0.06 * k - 0.04 * st;
    r.hipL.rotation.z = -0.07 * st; r.hipR.rotation.z = 0.07 * st;
  }
}

/** a crowd member: the whole figure merged into one mesh per material */
function bake(root: THREE.Group) {
  root.updateMatrixWorld(true);
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  root.traverseVisible(o => { // (not the hidden parts: a carried helmet put away, closed lids, a shut mouth)
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const list = by.get(m.material as THREE.Material) ?? []; list.push(g.index ? g.toNonIndexed() : g); by.set(m.material as THREE.Material, list);
  });
  const out = new THREE.Group();
  for (const [m, gs] of by) {
    for (const g of gs) {
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      // every part needs the same three, or the merge fails and drops the whole material's parts
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    const merged = mergeGeometries(gs); if (!merged) continue;
    const mesh = new THREE.Mesh(merged, m); mesh.userData.noDetail = true; mesh.userData.noGreeble = true; out.add(mesh);
  }
  out.userData.noDetail = true;
  return out;
}

/**
 * Bring a face to life at time t (seconds): a blink every few seconds, each face on its own rhythm, and while `talk`
 * (0..1) the mouth opening and closing in syllables, the Thraskan jaw working with it. K-7 has no mouth: its visor
 * band breathes slowly, and flares and flickers as it speaks. Depends on t alone, so a replayed scene plays the same.
 */
export function animateFace(g: THREE.Object3D, t: number, talk = 0) {
  const f = rigOf(g)?.face; if (!f) return;
  const syl = talk > 0 ? talk * Math.min(1, Math.max(0, 0.5 * Math.sin(t * 14.3 + f.seed) + 0.4 * Math.sin(t * 8.3 + f.seed * 2.3) + 0.35)) : 0;
  if (f.band && f.bandBase) f.band.color.copy(f.bandBase).multiplyScalar(0.85 + 0.15 * Math.sin(t * 1.3 + f.seed) + syl * 1.3 + (talk > 0 ? 0.25 * talk : 0));
  const every = 2.8 + (f.seed % 1.9), ph = (t + f.seed * 3.7) % every, b = ph < 0.17 ? Math.sin((ph / 0.17) * Math.PI) : 0;
  for (const l of f.lids) { l.visible = b > 0.03; l.rotation.x = 0.75 - 1.55 * b; }
  if (f.mouth) { f.mouth.visible = syl > 0.04; f.mouth.scale.y = 0.002 + (f.jaw ? 0.016 : 0.009) * syl; }
  if (f.jaw) f.jaw.position.y = f.jawY - 0.024 * syl;
}

/** turn a character's head (yaw, pitch in radians) */
export function look(g: THREE.Object3D, yaw: number, pitch = 0) {
  const r = rigOf(g); if (!r) return;
  r.neck.rotation.set(pitch * 0.4, yaw * 0.4, 0); r.head.rotation.set(pitch * 0.6, yaw * 0.6, 0);
}
