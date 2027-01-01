import * as THREE from 'three';
import type { Fork, Section, Track } from '../game/track';
import { sectionColor } from '../data/trackTypes';
import { buildCapital, familyMaterials, type CapitalBuildOpts, type CapitalFaction, type CapitalMaterials } from './capitalRegistry';
import { comfort } from './comfort';
import { MiniKit, W, type MiniPath } from './miniKit';
import type { ThemePalette } from './themes';
import type { ModelShared, Mover } from './trackModel';

/**
 * The miniatures on a track's model (render/trackModel.ts): for every kind of section the thing you meet there, and the
 * wrecks, stations and worlds beside the track. Placed from the race's own data wherever it has the thing itself: the
 * same rocks, guns, doors, crane loads and interceptors, drawn larger than life.
 */
export interface Mini {
  track: Track; path: MiniPath; kit: MiniKit; theme: ThemePalette; rand: () => number; movers: Mover[]; group: THREE.Group; shared: ModelShared;
  own: { dispose(): void }[]; floor: number; aside: (f: Fork, mid: number, u: number) => [number, number]; color: THREE.Color;
  /** far-out things the picture must not cut off */
  reach: THREE.Vector3[];
  /** for the in-race map: nothing so bright or so round that it hides a racer's dot, or looks like one */
  bare: boolean;
}

const TAU = Math.PI * 2;
/** the race's tube is this wide in the model, in road half-widths: places inside it are scaled by it */
const TUBE = 1.3;
/** hull plate of each side in the war, a little lighter than the real ships': these are seen very small */
const PLATE = { coalition: 0x8ea4b8, thrask: 0x8a6e60, choir: 0x3a4152, belt: 0x94897a, steel: 0x7c8494, dark: 0x343a48 };

const v = new THREE.Vector3(), w = new THREE.Vector3();

/** a matrix in a part's own frame (half-widths) */
function at(x: number, y: number, z: number, sx: number, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}
/** something that moves: its own little kit, standing at (s, x, y); the group handed back is free to turn and slide */
function moving(m: Mini, s: number, x: number, y: number, fill: (k: MiniKit) => void): THREE.Group {
  const k = new MiniKit(m.path, m.shared.mats, m.kit.glints); fill(k);
  const inner = k.build(), holder = new THREE.Group(); holder.add(inner); holder.applyMatrix4(m.path.pose(s, x, y, 1)); m.group.add(holder);
  inner.children.forEach(c => m.own.push((c as THREE.Mesh).geometry));
  return inner;
}
/** how long a section is, and every `gap` half-widths along it */
const lengthOf = (m: Mini, sec: { s0: number; s1: number }) => m.track.wrap(sec.s1 - sec.s0);
function each(m: Mini, sec: { s0: number; s1: number }, gap: number, fn: (s: number, u: number, i: number) => void, from = 0, to = 1) {
  const L = lengthOf(m, sec) * (to - from), n = Math.max(1, Math.round((L * m.path.k) / (gap * W)));
  for (let i = 0; i < n; i++) { const u = from + ((i + 0.5) / n) * (to - from); fn(sec.s0 + u * lengthOf(m, sec), u, i); }
}
const spots = (m: Mini, sec: Section, gap: number) => { const out: number[] = []; each(m, sec, gap, s => out.push(s)); return out; };
const pick = <T>(m: Mini, a: readonly T[]) => a[Math.floor(m.rand() * a.length) % a.length];
const between = (m: Mini, a: number, b: number) => a + m.rand() * (b - a);
const inside = (m: Mini, sec: Section, s: number) => { const d = m.track.wrap(s - sec.s0); return d <= lengthOf(m, sec); };
/** a race's (x, y) in the tube, in the model */
const tube = (m: Mini, x: number) => (x / m.track.def.radius) * TUBE;

/** the debris of a section: the race's own biggest pieces, and more drifting wide of the tube */
function debris(m: Mini, sec: Section, o: { inside?: number; outside?: number; colors?: number[]; size?: number; plates?: number; wide?: number; light?: number; flat?: number } = {}) {
  const { kit, path, track } = m, colors = o.colors ?? m.theme.debris, size = o.size ?? 1, light = o.light ?? 1.9;
  const one = (s: number, x: number, y: number, r: number, plate: boolean) => {
    const turn: [number, number, number] = [m.rand() * TAU, m.rand() * TAU, m.rand() * TAU], c = pick(m, colors);
    if (plate) kit.add('solid', m.rand() < 0.4 ? 'spar' : 'box', path.pose(s, x, y, r * between(m, 0.8, 1.5), r * 0.22, r * between(m, 0.7, 1.4), ...turn), c, light);
    else kit.add('solid', m.rand() < 0.5 ? 'rock' : 'rock2', path.pose(s, x, y, r * between(m, 0.9, 1.3), r, r, ...turn), c, light);
  };
  const real = track.obstacles.filter(b => !b.belt && inside(m, sec, b.s)).sort((a, b) => b.r - a.r).slice(0, o.inside ?? 34);
  for (const b of real) one(b.s, tube(m, b.x), tube(m, b.y) + 0.15, Math.min(0.5, Math.max(0.15, tube(m, b.r) * 1.7)) * size, b.kind !== 'chunk' || m.rand() < (o.plates ?? 0));
  const n = o.outside ?? 60, L = lengthOf(m, sec);
  for (let i = 0; i < n; i++) {
    const a = m.rand() * TAU, r = 1.75 + (o.wide ?? 2.4) * m.rand() ** 1.5;
    one(sec.s0 + m.rand() * L, Math.cos(a) * r, Math.sin(a) * r * (o.flat ?? 0.75), between(m, 0.16, 0.62) * size * (m.rand() < 0.08 ? 1.7 : 1), m.rand() < (o.plates ?? 0.15));
  }
}

/** a broken hull round the road, open along the top so the road shows: plated flanks and keel, ribs, lamps, torn ends */
function hullTunnel(m: Mini, sec: Section, o: { hull: number; trim: number; lamp: string | number; roof?: number; from?: number; to?: number; tower?: boolean }) {
  const { kit, path } = m, from = o.from ?? 0, to = o.to ?? 1, shade = () => between(m, 0.78, 1.12);
  each(m, sec, 0.62, (s, u) => {
    const end = Math.min(u - from, to - u), torn = end < 0.07 && m.rand() < 0.45, step = 0.6;
    for (const x of [-1, 1]) {
      if (torn && m.rand() < 0.6) continue;
      kit.add('solid', 'box', path.pose(s, x * 1.62, 0.05, 0.14, 0.95, step, 0, 0, 0), o.hull, shade());
      kit.add('solid', 'box', path.pose(s, x * 1.42, 0.86, 0.13, 0.82, step, 0, 0, x * 0.5), o.hull, shade() * 1.1);
      kit.add('solid', 'box', path.pose(s, x * 1.25, -0.66, 0.9, 0.16, step, 0, 0, x * 0.62), o.hull, shade() * 0.8);
      if (m.rand() < 0.5) kit.add('solid', 'box', path.pose(s, x * between(m, 1.72, 1.8), between(m, -0.2, 0.3), 0.16, between(m, 0.14, 0.4), step * 0.6), o.trim, shade());
      if (m.rand() < 0.75) kit.add('lit', 'box', path.pose(s, x * 1.71, between(m, -0.1, 0.35), 0.03, 0.06, step * between(m, 0.3, 0.8)), o.lamp, between(m, 0.5, 1.2));
    }
    kit.add('solid', 'box', path.pose(s, 0, -0.92, 1.5, 0.3, step), o.hull, shade() * 0.7);
    if (!torn && m.rand() < (o.roof ?? 0.3)) { const a = between(m, 0.9, TAU / 2 - 0.9); kit.add('solid', 'box', path.pose(s, Math.cos(a) * 1.5, Math.sin(a) * 1.5 + 0.1, 0.1, 0.62, step, 0, 0, a), o.hull, shade()); }
  }, from, to);
  each(m, sec, 1.5, s => kit.arch('solid', s, 1.56, 0.16, 0.14, o.trim, 0.12, Math.PI - 0.12, 9, 1, 0.1), from, to);
  // torn ends: bent frames and the glow of the break
  for (const u of [from, to]) {
    const s = sec.s0 + u * lengthOf(m, sec), out = u === from ? 1 : -1;
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + m.rand() * 0.4; kit.add('solid', 'box', path.pose(s, Math.cos(a) * 1.55, Math.sin(a) * 1.4, 0.1, 0.1, between(m, 0.5, 1.3), between(m, -0.5, 0.5), out * between(m, -0.3, 0.5), a), o.trim, 0.8); }
    for (const x of [-1, 1]) kit.glow(s, x * 1.5, -0.3, 1.7, o.lamp, 0.6);
  }
  if (o.tower) { // her bridge, leaning, on the outside
    const s = sec.s0 + lengthOf(m, sec) * 0.42;
    kit.add('solid', 'box', path.pose(s, 2.15, 0.9, 0.9, 0.7, 2.1, 0, 0.08, -0.22), o.hull); kit.add('solid', 'box', path.pose(s, 2.45, 1.55, 0.6, 0.75, 1.1, 0, 0.08, -0.22), o.hull, 1.15);
    kit.add('solid', 'cyl', path.pose(s, 2.75, 2.4, 0.06, 1.1, 0.06, 0.2, 0, -0.3), o.trim); kit.add('lit', 'box', path.pose(s, 2.4, 1.72, 0.64, 0.08, 1.12, 0, 0.08, -0.22), o.lamp, 0.8);
  }
}

/** a gun turret at angle `a` round the tube, `r` out, its barrels laid across the road */
function turret(m: Mini, s: number, a: number, r: number, size: number, hull: number, light: THREE.ColorRepresentation, k = 1) {
  const { kit, path } = m, x = Math.cos(a) * r, y = Math.sin(a) * r + 0.1, q = a + Math.PI / 2;
  const base = path.pose(s, x, y, size, size, size, 0, 0, q), add = (look: 'solid' | 'lit', sh: 'box' | 'cyl' | 'hex' | 'dome', lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, c: THREE.ColorRepresentation, kk = 1, rx = 0) => kit.add(look, sh, base.clone().multiply(at(lx, ly, lz, sx, sy, sz, rx)), c, kk);
  add('solid', 'hex', 0, 0, 0, 1.15, 0.3, 1.15, PLATE.dark); add('solid', 'box', 0, 0.34, 0.08, 0.72, 0.46, 0.8, hull);
  for (const b of [-0.18, 0.18]) { add('solid', 'cyl', b, 0.46, -0.72, 0.13, 1.1, 0.13, hull, 0.8, Math.PI / 2); add('lit', 'cyl', b, 0.46, -1.27, 0.09, 0.05, 0.09, light, k, Math.PI / 2); }
  add('lit', 'box', 0, 0.6, 0.2, 0.3, 0.08, 0.2, light, k);
}

/** beams of light across the tube, each at s and angle a, c off its middle: shown and hidden by `on` */
function beams(m: Mini, list: { s: number; a: number; c: number; color: THREE.ColorRepresentation }[], thick: number, on: (t: number, i: number) => boolean) {
  const meshes = list.map(b => {
    const o = moving(m, b.s, 0, 0.1, k => {
      const dx = Math.cos(b.a), dy = Math.sin(b.a), px = -dy * b.c, py = dx * b.c;
      k.add('haze', 'box', at(px, py, 0, 3.6, thick * 3.4, thick * 3.4, 0, 0, b.a), b.color, 0.28); k.add('lit', 'box', at(px, py, 0, 3.6, thick, thick, 0, 0, b.a), b.color, 1.2);
    });
    return o;
  });
  m.movers.push(t => meshes.forEach((o, i) => { o.visible = on(t, i); }));
}
/** lights that blink stay slow with Reduce flashing on */
const pulse = (t: number, rate: number, ph: number) => 0.5 + 0.5 * Math.sin(t * (comfort.calm ? Math.min(rate, 1.5) : rate) + ph);

/** puffs of cloud hugging the road */
function cloud(m: Mini, sec: Section, colors: THREE.ColorRepresentation[], o: { n?: number; size?: number; k?: number; wide?: number } = {}) {
  const L = lengthOf(m, sec), n = o.n ?? 46, size = o.size ?? 4.2;
  for (let i = 0; i < n; i++) { const a = m.rand() * TAU, r = (o.wide ?? 1.9) * Math.sqrt(m.rand()); m.kit.glow(sec.s0 + ((i + m.rand()) / n) * L, Math.cos(a) * r, Math.sin(a) * r * 0.7, size * between(m, 0.55, 1.25), pick(m, colors), (o.k ?? 0.17) * between(m, 0.6, 1.2)); }
}
/** rings round the road, lit in turn the way the race runs */
function hoops(m: Mini, sec: Section, gap: number, r: number, color: THREE.ColorRepresentation, o: { frame?: number; thick?: number; run?: boolean } = {}) {
  const spots: { s: number; i: number }[] = [];
  each(m, sec, gap, s => {
    if (o.frame !== undefined) { m.kit.arch('solid', s, r + 0.12, 0.2 * (o.thick ?? 1), 0.24, o.frame, 0, TAU, 14); for (const a of [0.25, 0.75, 1.25, 1.75]) m.kit.add('solid', 'box', m.path.pose(s, Math.cos(a * Math.PI) * (r + 0.26), Math.sin(a * Math.PI) * (r + 0.26), 0.34, 0.5, 0.42, 0, 0, a * Math.PI), PLATE.dark, 1.4); }
    m.kit.add('lit', 'hoop', m.path.pose(s, 0, 0, r), color, 0.9);
    spots.push({ s, i: m.kit.glints.add(m.path.at(s, 0, r * 0.98, v), 0, color, 1) });
  });
  if (o.run !== false) m.movers.push(t => spots.forEach((p, i) => m.kit.glints.set(p.i, null, W * 2.6 * Math.max(0, 1 - Math.abs((((t * 0.9) % 1.6) - i / spots.length) * 5)))));
}

/** one ship from the big-warship registry at model size: `len` in half-widths, its bow along the frame's x */
function capital(m: Mini, id: string, len: number, place: THREE.Matrix4, o: Partial<CapitalBuildOpts> = {}) {
  const state = o.state ?? 'wrecked', fac = id.split('.')[0] as CapitalFaction;
  const b = buildCapital(id, { glow: m.shared.glow, quality: 'low', lod: false, fragments: false, salvaged: false, length: 100, state, rand: m.rand, materials: materials(m.shared, fac, state), ...o });
  const holder = new THREE.Group(); holder.add(b.group); b.group.scale.setScalar(len / 100); holder.applyMatrix4(place); m.group.add(holder);
  m.own.push({ dispose: () => free(holder) });
  return b;
}
/** let a warship go: what is only its own (the plate is every wreck's of its side) */
function free(root: THREE.Object3D) { root.traverse(o => { const q = o as THREE.Mesh; if (!(o instanceof THREE.Sprite)) q.geometry?.dispose(); for (const mat of [q.material].flat()) if (mat && !kept.has(mat)) mat.dispose(); }); }
const kept = new WeakSet<THREE.Material>();
const sets = new WeakMap<ModelShared, Map<string, CapitalMaterials>>();
function materials(shared: ModelShared, fac: CapitalFaction, state: 'intact' | 'damaged' | 'wrecked') {
  let s = sets.get(shared); if (!s) { s = new Map(); sets.set(shared, s); }
  const key = `${fac}|${state}`; let c = s.get(key);
  if (!c) { c = familyMaterials(fac, state); for (const k of ['hull', 'panel', 'trim', 'paint'] as const) { const mat = c.mats[k] as THREE.MeshStandardMaterial; mat.color?.multiplyScalar(state === 'wrecked' ? 1.55 : 1.25); mat.metalness = Math.min(mat.metalness, 0.35); } Object.values(c.mats).forEach(q => kept.add(q as THREE.Material)); s.set(key, c); }
  return c;
}

// ---------------------------------------------------------------- what each kind of section is
type Maker = (m: Mini, sec: Section) => void | Generator<void>;
const LOOKS: Record<string, Maker> = {
  shards: (m, sec) => debris(m, sec, { inside: 40, outside: 90 }),
  plating: (m, sec) => debris(m, sec, { inside: 40, outside: 70, plates: 0.75, colors: [0x5a6a7c, 0x4a5666, 0x6e5d40, 0x384250], size: 1.15 }),
  flak: (m, sec) => {
    debris(m, sec, { inside: 30, outside: 40, plates: 0.4 });
    each(m, sec, 1.1, s => { const a = m.rand() * TAU, r = between(m, 1.3, 3); m.kit.glow(s, Math.cos(a) * r, Math.sin(a) * r, between(m, 0.9, 2), pick(m, ['#ffb060', '#ff8030', '#ffe0a0']), 0.85); });
  },
  tailings: (m, sec) => { debris(m, sec, { inside: 46, outside: 110, light: 2.1 }); cloud(m, sec, [m.theme.dustColor ?? '#c8a070'], { n: 16, k: 0.08 }); },
  *boneyard(m, sec) {
    debris(m, sec, { inside: 30, outside: 46, plates: 0.6, colors: [0x7a5a3a, 0x6a5a48, 0x8a4a2a, 0x4a4038] });
    for (const [i, s] of spots(m, sec, 4.6).entries()) { yield; const x = i % 2 ? 1 : -1; capital(m, i % 2 ? 'thrask.dreadnought' : 'thrask.cruiser', 6.4, m.path.pose(s, x * between(m, 3.1, 3.7), between(m, -0.9, 0.7), 1, 1, 1, between(m, -0.5, 0.5), Math.PI / 2 + between(m, -0.7, 0.7), between(m, -0.4, 0.4)), { half: i % 3 ? 'bow' : 'stern' }); }
  },
  spines: (m, sec) => each(m, sec, 2.1, (s, _u, i) => { // a naval dock's docking spines, reaching in from both sides
    const x = i % 2 ? 1 : -1, len = between(m, 2.2, 3.2);
    m.kit.add('solid', 'spar', m.path.pose(s, x * (1.5 + len / 2), 0.1, 0.5, 0.5, len, 0, Math.PI / 2), PLATE.coalition); m.kit.add('solid', 'box', m.path.pose(s, x * 1.55, 0.1, 0.3, 0.75, 0.8), PLATE.steel, 1.2);
    m.kit.add('lit', 'box', m.path.pose(s, x * 1.38, 0.3, 0.05, 0.16, 0.6), sectionColor(sec), 1); m.kit.glow(s, x * (1.5 + len), 0.3, 1.1, i % 3 ? '#9fd8ff' : '#ff7fb8', 0.9);
    if (i % 2 === 0) for (const z of [-0.5, 0.5]) m.kit.add('solid', 'box', m.path.pose(s, x * (2.3 + len * 0.3), 0.8, 0.5, 0.5, 0.35, 0, z), PLATE.coalition, 0.9);
  }),
  // wrecks' tunnels and halls
  *tunnel(m, sec) { // the Dauntless: the road runs through her waist, her bow and stern lie either side of it
    hullTunnel(m, sec, { hull: 0x7d7498, trim: 0xc08ab8, lamp: '#ff8fd8', tower: true });
    const a = m.path.at(sec.s0, 0, 0, new THREE.Vector3()), b = m.path.at(sec.s1, 0, 0, new THREE.Vector3()), d = b.clone().sub(a).normalize();
    for (const bow of [true, false]) { yield; const p = (bow ? b : a).clone().addScaledVector(d, (bow ? 1 : -1) * 1.1 * W); p.y -= (bow ? 0.9 : 1.9) * W; capital(m, 'coalition.dauntless', 15, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d), new THREE.Vector3(W, W, W)), { half: bow ? 'bow' : 'stern' }); }
  },
  hangar: (m, sec) => { hullTunnel(m, sec, { hull: 0x8d8878, trim: 0xd0a860, lamp: '#ffd27a', roof: 0.55 }); each(m, sec, 3, (s, _u, i) => m.kit.add('solid', 'dart', m.path.pose(s, i % 2 ? 1.1 : -1.1, 0.25, 0.36, 0.6, 0.6), 0xd8d0c0)); },
  frigate: (m, sec) => { hullTunnel(m, sec, { hull: 0x8a6c5c, trim: 0xc87840, lamp: '#ffb070', tower: true }); },
  conveyor: (m, sec) => {
    const k = m.kit;
    each(m, sec, 1.3, (s, _u, i) => { // an ore line: open frames, the belt overhead, its buckets going round
      k.arch('solid', s, 1.55, 0.14, 0.14, 0xb0803a, -0.5, Math.PI + 0.5, 11); if (i % 2) for (const x of [-1, 1]) k.add('lit', 'box', m.path.pose(s, x * 1.5, 0.6, 0.06, 0.14, 0.14), '#ffd040', 1.2);
      for (const x of [-1, 1]) k.add('solid', 'box', m.path.pose(s, x * 1.62, -0.35, 0.12, 0.5, 1.25), PLATE.belt, 0.8);
    });
    const buckets: { o: THREE.Group; u: number; x: number }[] = [];
    for (const x of [-0.75, 0.75]) for (let i = 0; i < 7; i++) buckets.push({ x, u: i / 7, o: moving(m, 0, 0, 0, q => { q.add('solid', 'box', at(0, 0, 0, 0.42, 0.3, 0.5), 0xd09038); q.add('solid', 'rock', at(0, 0.2, 0, 0.4, 0.3, 0.44), 0x8a6a48, 1.5); }) });
    const L = lengthOf(m, sec), mat = new THREE.Matrix4();
    m.movers.push(t => { for (const b of buckets) { const u = (b.u + (b.x > 0 ? t : -t) * 0.045 + 10) % 1; mat.copy(m.path.pose(sec.s0 + u * L, b.x, 1.28, 1)); b.o.parent!.matrixAutoUpdate = false; b.o.parent!.matrix.copy(mat); } });
  },
  archive: (m, sec) => { hullTunnel(m, sec, { hull: 0x6a7c98, trim: 0xb8d8f0, lamp: '#9fd8ff', roof: 0.5 }); each(m, sec, 1.5, s => { for (const x of [-1, 1]) m.kit.add('lit', 'box', m.path.pose(s, x * 1.2, 0.5, 0.05, 0.7, 0.3), '#7cc8ff', 0.7); }); },
  yardTunnel: (m, sec) => { hullTunnel(m, sec, { hull: 0x9a9a94, trim: 0xe0a848, lamp: '#ffd890', roof: 0.12 }); each(m, sec, 2.4, (s, _u, i) => m.kit.add('solid', 'spar', m.path.pose(s, (i % 2 ? 1 : -1) * 2.1, 0.2, 0.4, 0.4, 2.2), 0xe0a040)); },
  bridge: (m, sec) => hullTunnel(m, sec, { hull: 0x7c86a8, trim: 0xb0a0e0, lamp: '#c890ff', roof: 0.45, tower: true }),
  veil: (m, sec) => { cloud(m, sec, ['#ff5cb8', '#c03aff', '#ff8ad8', '#7a3aff'], { n: 64, size: 5, k: 0.2, wide: 2.4 }); debris(m, sec, { inside: 10, outside: 14 }); },
  cloud: (m, sec) => { cloud(m, sec, ['#3ee08a', '#9dffc8', '#1f9a68', '#d0ffe0'], { n: 60, size: 5.2, k: 0.17, wide: 2.6 }); },
  storm: (m, sec) => {
    cloud(m, sec, ['#c89868', '#9a7050', '#e0b890'], { n: 52, size: 5, k: 0.15, wide: 2.5 }); debris(m, sec, { inside: 16, outside: 30, size: 0.7 });
    const L = lengthOf(m, sec), dust = Array.from({ length: 60 }, () => ({ u: m.rand(), a: m.rand() * TAU, r: between(m, 0.5, 2.6), i: m.kit.glints.add(v.set(0, 0, 0), W * 0.3, '#ffe0b8', 0.9) }));
    m.movers.push(t => { for (const d of dust) { const a = d.a + t * 0.7, u = (d.u + t * 0.03) % 1; m.kit.glints.set(d.i, m.path.at(sec.s0 + u * L, Math.cos(a) * d.r, Math.sin(a) * d.r * 0.7, v)); } });
  },
  // boost straights: coils, rails and a comet's tail
  ionRail: (m, sec) => { hoops(m, sec, 1.5, 1.5, '#9ffcff', { frame: 0x5a7c9a }); each(m, sec, 0.8, s => { for (const x of [-1, 1]) m.kit.glow(s, x, 0.15, 0.8, '#8ff6ff', 0.55); }); },
  massDriver: (m, sec) => { hoops(m, sec, 1.35, 1.52, '#7ad8ff', { frame: 0xa07850, thick: 1.5 }); each(m, sec, 1, s => { for (const x of [-1, 1]) m.kit.add('solid', 'box', m.path.pose(s, x * 1.75, -0.9, 0.3, 0.3, 1.02), PLATE.belt); }); },
  catapult: (m, sec) => { hoops(m, sec, 1.5, 1.5, '#ff6fb8', { frame: PLATE.coalition }); each(m, sec, 1, s => { for (const x of [-1, 1]) m.kit.add('solid', 'box', m.path.pose(s, x * 1.3, -0.5, 0.2, 0.24, 1.02), PLATE.steel, 1.2); }); },
  towRail: (m, sec) => {
    each(m, sec, 2.4, s => { m.kit.add('solid', 'box', m.path.pose(s, -1.8, 0.5, 0.24, 2.8, 0.24), 0xa0743a); m.kit.add('solid', 'box', m.path.pose(s, -0.9, 1.85, 2, 0.2, 0.22), 0xa0743a); m.kit.add('lit', 'box', m.path.pose(s, 0, 1.72, 0.2, 0.08, 0.2), '#b5d45a', 1.2); });
    each(m, sec, 1, s => { m.kit.add('solid', 'box', m.path.pose(s, 0, 1.95, 0.3, 0.14, 1.02), PLATE.steel, 1.2); m.kit.add('lit', 'box', m.path.pose(s, 0, 2.04, 0.1, 0.03, 1.02), '#b5d45a', 1); });
    const L = lengthOf(m, sec), cars = [0, 0.33, 0.66].map(u => ({ u, o: moving(m, 0, 0, 0, q => { q.add('solid', 'box', at(0, 0, 0, 0.5, 0.3, 0.8), 0xd08838); q.add('solid', 'cyl', at(0, -0.4, 0, 0.07, 0.6, 0.07), PLATE.steel); q.add('lit', 'box', at(0, 0.02, -0.42, 0.3, 0.12, 0.04), '#fff0a0', 1.2); }) }));
    m.movers.push(t => { for (const c of cars) { const g = c.o.parent!; g.matrixAutoUpdate = false; g.matrix.copy(m.path.pose(sec.s0 + ((c.u + t * 0.07) % 1) * L, 0, 1.75, 1)); } });
  },
  corona: (m, sec) => { hoops(m, sec, 2.3, 1.5, '#ffd080', { run: true }); each(m, sec, 1.5, s => { const a = m.rand() * TAU; m.kit.glow(s, Math.cos(a) * 1.8, Math.sin(a) * 1.8, 2.2, pick(m, ['#ffb040', '#ff7030']), 0.4); }); },
  comet: (m, sec) => { // the comet flies alongside, its tail over the road
    const s0 = sec.s0 + lengthOf(m, sec) * 0.9; hoops(m, sec, 2.2, 1.5, '#cfeaff');
    m.kit.add('solid', 'rock', m.path.pose(s0, 2.9, 0.9, 1.5), 0xb8d8f0, 1.3); m.kit.glow(s0, 2.9, 0.9, 5.4, '#bfe6ff', 0.8);
    for (let i = 0; i < 54; i++) { const u = m.rand(), r = 0.3 + u * 1.5, a = m.rand() * TAU; m.kit.glow(sec.s0 + lengthOf(m, sec) * (0.88 - u * 0.86), 2.9 - u * 1.4 + Math.cos(a) * r, 0.9 - u * 0.5 + Math.sin(a) * r, between(m, 1, 2.8), pick(m, ['#cfeaff', '#7fc0ff', '#ffffff']), 0.2 * (1.2 - u)); }
  },
  ring: (m, sec) => { // through the planet's ring: a wide flat band of ice and rock
    hoops(m, sec, 2.4, 1.5, '#e4f2ff'); const L = lengthOf(m, sec);
    for (let i = 0; i < 420; i++) { const x = between(m, -1, 1) * 5.4, c = pick(m, [0xe8e0d0, 0xb8c8c0, 0x98a8a0, 0xf4f0e8]), r = between(m, 0.05, 0.2); if (Math.abs(x) < 1.25 && m.rand() < 0.85) continue; m.kit.add('solid', 'rock', m.path.pose(sec.s0 + between(m, -0.08, 1.08) * L, x, between(m, -0.16, 0.16), r, r, r, m.rand() * 6, m.rand() * 6), c, 1.1); }
  },
  // reactors: a caged core beside the road, leaking over it
  reactor: (m, sec) => core(m, sec, '#ff7040', '#ffd0a0', 0x6a5a68),
  driveCore: (m, sec) => core(m, sec, '#4aa8ff', '#e0f4ff', 0x7a8090),
  smelter: (m, sec) => {
    core(m, sec, '#ff5a20', '#ffe0a0', 0x8a6a4a);
    each(m, sec, 1, s => { for (const x of [-1, 1]) m.kit.add('lit', 'box', m.path.pose(s, x * 1.5, -0.55, 0.34, 0.1, 1.05), '#ff6a20', between(m, 0.7, 1.2)); });
  },
  gunDeck: (m, sec) => guns(m, sec, 0x8a8f98, '#ffb040'),
  picket: (m, sec) => guns(m, sec, PLATE.coalition, '#ff8fc8'),
  crossfire: (m, sec) => {
    const red = '#ff4860', green = '#6dff8a', list: { s: number; a: number; c: number; color: string }[] = [];
    each(m, sec, 1.9, (s, _u, i) => { const a = between(m, 0.15, 0.9) * (i % 2 ? 1 : -1) + (i % 2 ? 0 : Math.PI); turret(m, s, a, 1.85, 0.62, i % 2 ? PLATE.coalition : PLATE.thrask, i % 2 ? green : red, 1.2); list.push({ s, a, c: between(m, -0.3, 0.3), color: i % 2 ? green : red }); });
    beams(m, list, 0.05, (t, i) => pulse(t, 1.7, i * 1.9) > 0.45);
    debris(m, sec, { inside: 6, outside: 18, plates: 0.5 });
  },
  crusher: (m, sec) => {
    const jaws = m.track.crushers.filter(c => inside(m, sec, c.s)), step = Math.max(1, Math.ceil(jaws.length / 7));
    jaws.filter((_, i) => i % step === 0).forEach((c, i) => {
      const s = c.s; m.kit.arch('solid', s, 1.75, 0.3, 0.5, 0xa07038, 0, TAU, 14); m.kit.add('lit', 'box', m.path.pose(s, 0, 1.92, 0.5, 0.1, 0.54), '#ffb020', 1.3);
      const pair = [-1, 1].map(side => moving(m, s, 0, 0.1, k => { const q = new THREE.Matrix4().makeRotationZ(c.angle); k.add('solid', 'box', q.clone().multiply(at(side * 1.15, 0, 0, 0.9, 2, 0.5)), PLATE.belt, 1.05); for (let j = -2; j <= 2; j++) k.add('solid', 'wedge', q.clone().multiply(at(side * 0.66, j * 0.4, 0, 0.4, 0.36, 0.5, 0, 0, side * Math.PI / 2)), 0xd08a30); k.add('lit', 'box', q.clone().multiply(at(side * 1.1, 0, 0.27, 0.12, 1.7, 0.02)), '#ffb020', 0.9); }));
      const ax = Math.cos(c.angle), ay = Math.sin(c.angle);
      m.movers.push(t => { const k = THREE.MathUtils.smoothstep(pulse(t, 1.5, i * 1.3), 0.15, 0.85) * 0.55; pair.forEach((o, j) => { const d = (j ? 1 : -1) * k; o.position.set(ax * d, ay * d, 0); }); });
    });
  },
  doors: (m, sec) => {
    const list = m.track.doors.filter(d => inside(m, sec, d.s)), step = Math.max(1, Math.ceil(list.length / 6));
    each(m, sec, 1, s => { for (const x of [-1, 1]) m.kit.add('solid', 'box', m.path.pose(s, x * 1.7, -0.3, 0.16, 1.1, 1.02), PLATE.coalition, between(m, 0.75, 1.05)); });
    list.filter((_, i) => i % step === 0).forEach((d, i) => {
      for (const x of [-1, 1]) m.kit.add('solid', 'box', m.path.pose(d.s, x * 1.75, 0.2, 0.42, 3.1, 0.5), PLATE.coalition); m.kit.add('solid', 'box', m.path.pose(d.s, 0, 1.75, 3.9, 0.42, 0.5), PLATE.coalition, 1.1); m.kit.add('solid', 'box', m.path.pose(d.s, 0, -1.3, 3.9, 0.3, 0.5), PLATE.steel, 0.8);
      m.kit.add('lit', 'box', m.path.pose(d.s, 0, 1.75, 2.6, 0.12, 0.54), '#ff9a5a', 1.2);
      const leaf = [-1, 1].map(side => moving(m, d.s, 0, 0.2, k => { k.add('solid', 'box', at(side * 0.78, 0, 0, 1.5, 2.7, 0.14), PLATE.steel, 1.15); k.add('lit', 'box', at(side * 0.07, 0, 0, 0.07, 2.5, 0.16), '#ff9a5a', 1.1); k.add('solid', 'box', at(side * 0.8, 0.5, 0, 1, 0.16, 0.2), PLATE.coalition); }));
      m.movers.push(t => { const k = THREE.MathUtils.smoothstep(pulse(t, 1.1, i * 1.7), 0.2, 0.75) * 1.25 + 0.05; leaf.forEach((o, j) => { o.position.x = (j ? 1 : -1) * k; }); });
    });
  },
  tractor: (m, sec) => {
    const c = sectionColor(sec), list = m.track.tractors.filter(d => inside(m, sec, d.s)), step = Math.max(1, Math.ceil(list.length / 8));
    list.filter((_, i) => i % step === 0).forEach(d => {
      const x = Math.cos(d.angle), y = Math.sin(d.angle), r = 2.4;
      m.kit.add('solid', 'hex', m.path.pose(d.s, x * r, y * r + 0.1, 0.9, 0.6, 0.9, 0, 0, d.angle + Math.PI / 2), PLATE.coalition); m.kit.add('solid', 'dome', m.path.pose(d.s, x * (r - 0.3), y * (r - 0.3) + 0.1, 1.1, 0.6, 1.1, 0, 0, d.angle + Math.PI / 2), PLATE.steel, 1.2);
      m.kit.add('haze', 'cone', m.path.pose(d.s, x * 1.05, y * 1.05 + 0.1, 1.5, 2.3, 1.5, 0, 0, d.angle - Math.PI / 2), c, 0.16); m.kit.glow(d.s, x * (r - 0.5), y * (r - 0.5) + 0.1, 1.5, c, 0.95);
    });
    debris(m, sec, { inside: 8, outside: 12, plates: 0.8 });
  },
  fork: (m, sec) => forks(m, sec),
  // Cinder Crown Forge
  rings: (m, sec) => {
    const list = m.track.doors.filter(d => inside(m, sec, d.s)), all = list.length ? list : [];
    all.forEach((d, i) => {
      const o = moving(m, d.s, 0, 0.1, k => { for (let j = 0; j < 20; j++) { const a = (j / 20) * TAU; k.add('solid', 'box', at(Math.cos(a) * 2.3, Math.sin(a) * 2.3, 0, 0.5, 0.78, 0.62, 0, 0, a), j % 5 ? 0x8a6a58 : 0xc88848, j % 2 ? 1 : 0.85); if (j % 2) k.add('solid', 'box', at(Math.cos(a) * 2.68, Math.sin(a) * 2.68, 0, 0.34, 0.34, 0.36, 0, 0, a), 0x9a7a60); if (j % 5 === 0) k.add('lit', 'box', at(Math.cos(a) * 2.02, Math.sin(a) * 2.02, 0, 0.08, 0.5, 0.5, 0, 0, a), '#ffb040', 1.3); } for (let j = 0; j < 4; j++) { const a = (j / 4) * TAU + 0.4; k.add('solid', 'box', at(Math.cos(a) * 1.72, Math.sin(a) * 1.72, 0, 0.8, 0.2, 0.24, 0, 0, a), 0x6a5248); } });
      m.kit.add('lit', 'hoop', m.path.pose(d.s, 0, 0.1, 1.42), '#ffc040', 1.2); m.kit.glow(d.s, 0, 0.1, 5.5, '#ff8a30', 0.3);
      m.movers.push(t => { o.rotation.z = t * (i % 2 ? -0.28 : 0.28); });
    });
  },
  flare: (m, sec) => {
    for (const p of m.track.plates.filter(p => inside(m, sec, p.s0))) { const s = (p.s0 + p.s1) / 2, r = 1.55, len = Math.max(0.9, (m.track.wrap(p.s1 - p.s0) * m.path.k) / W); m.kit.add('solid', 'box', m.path.pose(s, Math.cos(p.angle) * r, Math.sin(p.angle) * r, 0.16, 1.5, len, 0, 0, p.angle), 0xb08a60, 1.1); m.kit.add('lit', 'box', m.path.pose(s, Math.cos(p.angle) * (r + 0.1), Math.sin(p.angle) * (r + 0.1), 0.03, 1.5, len, 0, 0, p.angle), '#ffd070', 0.9); }
    const L = lengthOf(m, sec), fl = m.track.flares.filter(f => inside(m, sec, f.s0)), a = fl[0]?.angle ?? 0, puffs = Array.from({ length: 34 }, (_, i) => ({ u: i / 34, r: between(m, 0.4, 2.6), i: m.kit.glints.add(v.set(0, 0, 0), 0, pick(m, ['#ffd070', '#ff8a30', '#fff0c0']), 0.5) }));
    m.movers.push(t => { const front = (t * 0.16) % 1.35; for (const p of puffs) { const d = front - p.u, k = d > 0 && d < 0.3 ? 1 - d / 0.3 : 0; m.kit.glints.set(p.i, m.path.at(sec.s0 + p.u * L, Math.cos(a) * p.r, Math.sin(a) * p.r, v), W * 4.5 * k); } });
  },
  heart: (m, sec) => { // the titan's heart: still molten, in the cage that held it
    const s = sec.s0 + lengthOf(m, sec) * 0.5;
    each(m, sec, 2.2, (q, _u, i) => { m.kit.arch('solid', q, 1.9, 0.26, 0.34, 0x8a5a44, i % 2 ? 0.2 : -0.4, i % 2 ? Math.PI + 0.4 : Math.PI - 0.2, 12); m.kit.glow(q, 0, -0.8, 3, '#ff5a1a', 0.5); });
    each(m, sec, 0.8, q => { const a = between(m, Math.PI, TAU), r = between(m, 1.4, 2); m.kit.add('lit', 'rock', m.path.pose(q, Math.cos(a) * r, Math.sin(a) * r, between(m, 0.3, 0.7), undefined, undefined, m.rand() * 6, m.rand() * 6), pick(m, ['#ff4a10', '#ff8a20', '#c02a08']), 1); });
    ball(m, s, 3.5, 0.2, 2.9, '#ff6a20', '#ffe0a0', 0x7a4a38);
  },
  // the Silent Choir
  formation: (m, sec) => {
    for (const f of m.track.interceptors.filter(f => inside(m, sec, f.s))) {
      const x = tube(m, f.x) * 1.35, y = tube(m, f.y) * 1.35 + 0.15;
      m.kit.add('solid', 'dart', m.path.pose(f.s, x, y, 0.55, 0.8, 0.95, 0, 0, f.roll), 0x6a7488); m.kit.add('solid', 'box', m.path.pose(f.s, x, y, 0.95, 0.05, 0.22, 0, 0, f.roll), 0x525c70); m.kit.add('lit', 'box', m.path.pose(f.s, x, y + 0.02, 0.09, 0.12, 0.3, 0, 0, f.roll), f.gun !== undefined ? '#ff4050' : '#6a8ab8', 1.2);
    }
  },
  gallery: (m, sec) => lockGuns(m, sec),
  cathedral: (m, sec) => { // the command ship's hollow nave: pointed arches, blue light between them
    each(m, sec, 1.25, (s, _u, i) => {
      for (const x of [-1, 1]) { m.kit.add('solid', 'box', m.path.pose(s, x * 1.75, 0.25, 0.24, 2.5, 0.28), 0x5a6a88); m.kit.add('solid', 'box', m.path.pose(s, x * 0.95, 2.18, 0.2, 2.15, 0.26, 0, 0, x * 0.86), 0x66789a); m.kit.add('solid', 'box', m.path.pose(s, x * 2.15, -0.2, 0.9, 0.2, 0.24, 0, 0, x * 0.8), 0x46536c); m.kit.add('lit', 'box', m.path.pose(s, x * 1.6, 0.3, 0.05, 1.9, 0.07), '#8fc4ff', i % 2 ? 0.55 : 1); }
      m.kit.add('lit', 'box', m.path.pose(s, 0, 2.8, 0.12, 0.12, 0.3), '#d0e8ff', 1.1);
    });
    each(m, sec, 2.5, s => m.kit.glow(s, 0, 1.2, 4, '#5a9aff', 0.22)); m.kit.add('solid', 'box', m.path.pose(sec.s0 + lengthOf(m, sec) * 0.96, 2.6, 1.4, 1, 3.6, 1), 0x46536c);
  },
  choir: (m, sec) => hoops(m, sec, 1.1, 1.5, '#7cc4ff', { frame: 0x3e4a60, thick: 0.8 }),
  volley: (m, sec) => lockGuns(m, sec),
  // Halcyon Yards
  gantry: (m, sec) => {
    const list = m.track.gantries.filter(g => inside(m, sec, g.s)), step = Math.max(1, Math.ceil(list.length / 7));
    list.filter((_, i) => i % step === 0).forEach((g, i) => {
      for (const x of [-1, 1]) { m.kit.add('solid', 'spar', m.path.pose(g.s, x * 2.3, 0.6, 0.42, 0.42, 3.9, Math.PI / 2), 0xe8a838); m.kit.add('solid', 'box', m.path.pose(g.s, x * 2.3, -1.35, 0.8, 0.24, 1), PLATE.steel); }
      m.kit.add('solid', 'spar', m.path.pose(g.s, 0, 2.6, 0.46, 0.46, 5.4, 0, Math.PI / 2), 0xe8a838); m.kit.glow(g.s, 2.3, 2.8, 1, '#ffb040', 1); m.kit.glow(g.s, -2.3, 2.8, 1, '#ffb040', 1);
      const o = moving(m, g.s, 0, 2.5, k => { k.add('solid', 'box', at(0, 0, 0, 0.5, 0.3, 0.6), 0xd06a30); k.add('solid', 'cyl', at(0, -0.8, 0, 0.05, 1.5, 0.05), PLATE.steel); if (g.load === 'engine') { k.add('solid', 'cyl', at(0, -1.75, 0, 0.75, 1.2, 0.75, Math.PI / 2), 0x98a0ac); k.add('lit', 'cyl', at(0, -1.75, -0.6, 0.5, 0.05, 0.5, Math.PI / 2), '#5ad8ff', 1); } else k.add('solid', 'box', at(0, -1.7, 0, 1.4, 0.6, 1), 0x98a0ac); });
      m.movers.push(t => { o.position.x = Math.sin(t * 0.75 + i * 1.4) * 1.5; });
    });
  },
  weld: (m, sec) => {
    const list = m.track.welds.filter(g => inside(m, sec, g.s)), step = Math.max(1, Math.ceil(list.length / 9));
    each(m, sec, 1.7, s => m.kit.arch('solid', s, 2.1, 0.14, 0.2, PLATE.steel, -0.6, Math.PI + 0.6, 12, 0.9));
    list.filter((_, i) => i % step === 0).forEach((g, i) => {
      const a = g.angle, x = Math.cos(a), y = Math.sin(a), p = m.path.at(g.s, x * 2.1, y * 2.1, new THREE.Vector3()), q = m.path.at(g.s + 40, x * 1.55, y * 1.55 + 0.3, new THREE.Vector3()), r = m.path.at(g.s + 10, x * 0.95, y * 0.95 + 0.1, new THREE.Vector3());
      m.kit.strut('solid', p, q, 0.26, 0xf0a030); m.kit.strut('solid', q, r, 0.18, 0xf0a030, 0.85); m.kit.add('solid', 'ball', m.path.pose(g.s, x * 2.1, y * 2.1, 0.6), PLATE.dark, 1.5);
      const spark = m.kit.glints.add(r, 0, '#cfeeff', 1.5), halo = m.kit.glints.add(r, 0, '#5aa8ff', 0.6);
      m.movers.push(t => { const on = pulse(t, 2.1, i * 2.3) > 0.42 ? 1 : 0, k = on * (comfort.calm ? 0.6 : 0.75 + 0.25 * Math.sin(t * 31 + i)); m.kit.glints.set(spark, null, W * 1.5 * k); m.kit.glints.set(halo, null, W * 4 * k); });
    });
  },
  engines: (m, sec) => {
    const list = m.track.engines.filter(e => inside(m, sec, e.s)), step = Math.max(1, Math.ceil(list.length / 9));
    list.filter((_, i) => i % step === 0).forEach((e, i) => {
      const a = Math.atan2(e.y, e.x), r = 2, x = Math.cos(a) * r, y = Math.sin(a) * r + 0.15, len = Math.min(5, Math.max(2.4, (e.len * m.path.k) / W));
      m.kit.add('solid', 'cyl', m.path.pose(e.s, x, y, 0.95, 1.3, 0.95, Math.PI / 2), 0x9098a4); m.kit.add('solid', 'bell', m.path.pose(e.s + (1.1 * W) / m.path.k, x, y, 1.05, 1.05, 0.9), 0x6a5a50, 1.3); m.kit.add('solid', 'box', m.path.pose(e.s, x * 1.3, y * 1.3, 0.3, 1.1, 0.9, 0, 0, a + Math.PI / 2), 0xe0a040);
      m.kit.add('lit', 'cyl', m.path.pose(e.s + (1.45 * W) / m.path.k, x, y, 0.8, 0.06, 0.8, Math.PI / 2), '#bff4ff', 1.2);
      const o = moving(m, e.s + (1.5 * W) / m.path.k, x, y, k => { k.add('haze', 'cone', at(0, 0, -len / 2, 1, len, 1, -Math.PI / 2), '#3ab8ff', 0.3); k.add('haze', 'cone', at(0, 0, -len * 0.36, 0.55, len * 0.72, 0.55, -Math.PI / 2), '#c0f4ff', 0.4); });
      m.movers.push(t => { const k = THREE.MathUtils.smoothstep(pulse(t, 1.2, i * 1.9), 0.25, 0.5); o.scale.set(0.3 + 0.7 * k, 0.3 + 0.7 * k, Math.max(0.02, k)); });
    });
  },
  launch: (m, sec) => {
    const s = sec.s0 + lengthOf(m, sec) * 0.5, long = (lengthOf(m, sec) * m.path.k) / W;
    capital(m, 'coalition.battleship', Math.min(17, long * 0.9), m.path.pose(s, 0, 3.3, 1, 1, 1, 0, Math.PI / 2, 0), { state: 'intact', powered: true });
    each(m, sec, 3.2, (q, _u, i) => { for (const x of [-1, 1]) { m.kit.add('solid', 'spar', m.path.pose(q, x * 2.9, 1.4, 0.4, 0.4, 4.6, Math.PI / 2), i % 2 ? 0xe0a040 : PLATE.steel); m.kit.add('solid', 'box', m.path.pose(q, x * 2.3, 3, 1.3, 0.2, 0.3), 0xe0a040); m.kit.glow(q, x * 2.9, 3.8, 1, x > 0 ? '#ff5a3a' : '#ffd890', 0.9); } });
  },
  // the Veil Heart
  coalitionLine: (m, sec) => line(m, sec, 'coalition'),
  thraskLine: (m, sec) => line(m, sec, 'thrask'),
  wreckfield: (m, sec) => line(m, sec, 'coalition'),
  defense: (m, sec) => { each(m, sec, 1.9, (s, _u, i) => turret(m, s, (i % 2 ? 0.35 : Math.PI - 0.35) + between(m, -0.3, 0.3), 1.9, 0.7, i % 3 ? PLATE.coalition : PLATE.thrask, '#ff4050', 1.3)); debris(m, sec, { inside: 14, outside: 24, plates: 0.6 }); },
  well: (m, sec) => { // the Heart pulls here: streamers bending in toward it
    const h = m.track.def.heart; if (!h) return; const c = m.path.scale(new THREE.Vector3(...h)), L = lengthOf(m, sec);
    const dust = Array.from({ length: 110 }, () => ({ u: m.rand(), k: m.rand(), x: between(m, -1.3, 1.3), i: m.kit.glints.add(v.set(0, 0, 0), W * between(m, 0.25, 0.7), pick(m, ['#b46cff', '#ff8ae0', '#e0c8ff']), 0.8) }));
    m.movers.push(t => { for (const d of dust) { const k = (d.k + t * 0.05) % 1, e = k * k; m.path.at(sec.s0 + (d.u + k * 0.25) * L, d.x, 0.1, v).lerp(c, e * 0.9); m.kit.glints.set(d.i, v); } });
    hoops(m, sec, 3, 1.5, '#b46cff', { run: false });
  },
  firstShot: (m, sec) => {
    const list: { s: number; a: number; c: number; color: string }[] = [];
    each(m, sec, 1.7, (s, _u, i) => { const a = (i % 2 ? 0.25 : Math.PI - 0.25) + between(m, -0.25, 0.25); turret(m, s, a, 1.95, 0.62, i % 2 ? PLATE.coalition : PLATE.thrask, i % 2 ? '#7ad0ff' : '#ff6a40', 1.2); list.push({ s, a, c: between(m, -0.25, 0.25), color: i % 2 ? '#7ad0ff' : '#ff6a40' }); });
    beams(m, list, 0.05, (t, i) => pulse(t, 1.6, i * 2.1) > 0.5);
  },
};

/** put a section's miniature on the model */
export function* addSection(m: Mini, sec: Section): Generator<void> { const g = (LOOKS[sec.theme ?? ''] ?? LOOKS[sec.kind])?.(m, sec); if (g) yield* g; }
/** every section look there is one for (a test holds the tracks to it) */
export const hasMini = (sec: { kind: string; theme?: string }) => !!(LOOKS[sec.theme ?? ''] ?? LOOKS[sec.kind]);

/** a glowing core in a cage, `r` across, at (s, x, y) */
function ball(m: Mini, s: number, x: number, y: number, r: number, hot: string, white: string, frame: number) {
  if (m.bare) { m.kit.add('lit', 'box', m.path.pose(s, x, y, r * 0.26, r * 0.26, r * 0.26, 0.6, 0.6), hot, 0.9); m.kit.glow(s, x, y, r * 2.6, hot, 0.3); } // (a spark in its cage: a ball would pass for a racer)
  else { m.kit.add('lit', 'ball', m.path.pose(s, x, y, r * 0.62), hot, 1); m.kit.glow(s, x, y, r * 1.5, white, 0.9); m.kit.glow(s, x, y, r * 3.6, hot, 0.55); }
  const o = moving(m, s, x, y, k => { for (const [rx, ry] of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]]) for (let i = 0; i < 14; i++) { if ((i + rx) % 5 === 3) continue; const a = (i / 14) * TAU, q = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0)); k.add('solid', 'box', q.multiply(at(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, 0, 0.16, r * 0.235, 0.2, 0, 0, a)), frame, 1.3); } });
  m.movers.push(t => { o.rotation.set(0.35, t * 0.25, 0.2); });
}
/** a leaking reactor: its core inside the bend, hoops over the road, the air glowing */
function core(m: Mini, sec: Section, hot: string, white: string, frame: number) {
  const s = sec.s0 + lengthOf(m, sec) * 0.5, [kx] = m.track.curveAt(s), x = (kx >= 0 ? 1 : -1) * 3.3;
  ball(m, s, x, 0.5, 2.6, hot, white, frame);
  each(m, sec, 2.1, (q, _u, i) => { m.kit.arch('solid', q, 1.6, 0.16, 0.22, frame, i % 2 ? -0.5 : 0.1, i % 2 ? Math.PI - 0.3 : Math.PI + 0.6, 10, 1.3); m.kit.glow(q, Math.sign(x) * 0.8, 0.2, 2.6, hot, 0.35); });
  for (const d of [-0.16, 0.16]) m.kit.strut('solid', m.path.at(s + d * lengthOf(m, sec), x * 0.45, -0.2, v).clone(), m.path.at(s + d * 0.4 * lengthOf(m, sec), x * 0.86, 0.3, w).clone(), 0.18, frame, 1.3);
  debris(m, sec, { inside: 10, outside: 16, plates: 0.6 });
}
/** a deck of guns beside the road, their barrels over it */
function guns(m: Mini, sec: Section, hull: number, light: string) {
  const side = m.track.curveAt(sec.s0 + lengthOf(m, sec) / 2)[0] >= 0 ? -1 : 1;
  each(m, sec, 0.9, s => { m.kit.add('solid', 'box', m.path.pose(s, side * 2.35, -0.35, 1.5, 0.5, 0.88), hull, between(m, 0.72, 1)); m.kit.add('solid', 'box', m.path.pose(s, side * 2.75, 0.2, 0.8, between(m, 0.4, 0.9), 0.88), hull, between(m, 0.85, 1.1)); if (m.rand() < 0.7) m.kit.add('lit', 'box', m.path.pose(s, side * 2.33, 0.3, 0.04, 0.07, 0.6), light, 0.8); });
  each(m, sec, 1.9, (s, _u, i) => { turret(m, s, side > 0 ? 0.12 : Math.PI - 0.12, 2.15, 0.85, hull, light, 1.2); if (i % 2) turret(m, s, side > 0 ? Math.PI - 0.2 : 0.2, 2, 0.6, hull, light, 1.2); });
  debris(m, sec, { inside: 8, outside: 14, plates: 0.6 });
}
/** the Choir's guns, each where it hangs in the race, their sights laid on the road */
function lockGuns(m: Mini, sec: Section) {
  const list = m.track.guns.filter(g => inside(m, sec, g.s)), step = Math.max(1, Math.ceil(list.length / 22)), c = '#ff2a3a';
  const shown = list.filter((_, i) => i % step === 0); shown.forEach(g => { turret(m, g.s, g.angle, 1.85, 0.9, 0x76829a, c, 1.5); m.kit.glow(g.s, Math.cos(g.angle) * 1.2, Math.sin(g.angle) * 1.2 + 0.1, 1.1, c, 0.8); });
  beams(m, shown.filter((_, i) => i % 2 === 0).map(g => ({ s: g.s, a: g.angle, c: 0, color: c })), 0.025, (t, i) => pulse(t, 1.4, i * 2.7) > 0.6);
  each(m, sec, 2.2, s => { for (const x of [-1, 1]) m.kit.add('solid', 'box', m.path.pose(s, x * 1.75, -0.55, 0.14, 0.3, 2.24), 0x5a6884, 1); });
}
/** a fleet's dead: its wrecks either side of the road, its plate and rock between */
function* line(m: Mini, sec: Section, fleet: 'coalition' | 'thrask'): Generator<void> {
  const colors = fleet === 'coalition' ? [0x5a6a7c, 0x4a5666, 0x708498, 0x38424e] : [0x6e5040, 0x5a4238, 0x8a5030, 0x42322c];
  debris(m, sec, { inside: 30, outside: 70, plates: 0.6, colors, size: 1.1, wide: 3.2 });
  const ids = fleet === 'coalition' ? ['coalition.battleship', 'coalition.cruiser', 'coalition.frigate'] : ['thrask.cruiser', 'thrask.unbroken-oath', 'thrask.dreadnought'];
  for (const [i, s] of spots(m, sec, 6.4).entries()) { yield; const x = i % 2 ? 1 : -1; capital(m, ids[i % 3], i % 3 === 0 ? 12 : 8.5, m.path.pose(s, x * between(m, 3.8, 4.6), between(m, -0.8, 1), 1, 1, 1, between(m, -0.6, 0.6), Math.PI / 2 + between(m, -0.6, 0.6), between(m, -0.35, 0.35)), { half: i % 2 ? 'bow' : 'stern' }); }
}
/** what each way through a fork is: put beside its own strand of road */
function forks(m: Mini, sec: Section) {
  const f = m.track.forks.find(f => f.name === sec.name); if (!f) return;
  const L = lengthOf(m, sec), k = m.kit;
  for (const r of f.routes) {
    const put = (gap: number, fn: (s: number, x: number, y: number, i: number) => void) => each(m, sec, gap, (s, u, i) => { const [x, y] = m.aside(f, r.mid, u); fn(s, x, y, i); }, 0.14, 0.86);
    const rocks = (n: number, colors: readonly number[], plates: number) => { for (let i = 0; i < n; i++) { const u = between(m, 0.15, 0.85), [x, y] = m.aside(f, r.mid, u), a = m.rand() * TAU, q = between(m, 0.75, 1.5), z = between(m, 0.14, 0.36); k.add('solid', m.rand() < plates ? 'box' : 'rock', m.path.pose(sec.s0 + u * L, x + Math.cos(a) * q, y + Math.sin(a) * q * 0.7, z * 1.3, z * (m.rand() < plates ? 0.3 : 1), z, m.rand() * 6, m.rand() * 6), pick(m, colors), 1.9); } };
    if (r.style === 'scrap') rocks(30, m.theme.debris, 0.55);
    else if (r.style === 'clear') put(1.1, (s, x, y) => { for (const q of [-1, 1]) k.glow(s, x + q * 0.56, y + 0.1, 0.6, '#8ff2ff', 0.7); });
    else if (r.style === 'heavy') { put(0.9, (s, x, y) => k.glow(s, x + between(m, -0.6, 0.6), y + between(m, -0.5, 0.3), between(m, 2, 3.4), pick(m, ['#d89048', '#a86a30']), 0.22)); }
    else if (r.style === 'crane') put(2, (s, x, y) => { for (const q of [-1, 1]) k.add('solid', 'box', m.path.pose(s, x + q * 0.85, y + 0.5, 0.14, 1.6, 0.14), 0xe0a040); k.add('solid', 'box', m.path.pose(s, x, y + 1.3, 1.9, 0.16, 0.2), 0xe0a040); k.add('solid', 'box', m.path.pose(s, x + between(m, -0.4, 0.4), y + 0.85, 0.4, 0.36, 0.5), PLATE.steel); });
    else if (r.style === 'pods') put(0.7, (s, x, y) => { const a = m.rand() * TAU; k.add('solid', 'cyl', m.path.pose(s, x + Math.cos(a) * 0.85, y + Math.sin(a) * 0.7 + 0.1, 0.28, 0.46, 0.28, m.rand() * 6, m.rand() * 6), 0xd8d0e0); k.glow(s, x + Math.cos(a) * 0.85, y + Math.sin(a) * 0.7 + 0.1, 0.7, '#c89aff', 0.6); });
    else if (r.style === 'hall') put(1.2, (s, x, y, i) => { for (let j = 0; j < 8; j++) { const a = ((j + 0.5) / 8) * Math.PI; k.add('solid', 'box', m.path.pose(s, x + Math.cos(a) * 0.95, y + Math.sin(a) * 0.95, 0.15, 0.4, 0.3, 0, 0, a), 0xb09060); } if (i % 2) for (const q of [-1, 1]) { k.add('solid', 'wedge', m.path.pose(s, x + q * 0.98, y + 0.25, 0.3, 1, 0.3), 0xc8a870); k.add('solid', 'ball', m.path.pose(s, x + q * 0.98, y + 0.86, 0.26), 0xc8a870); } });
    else if (r.style === 'ribs') put(1.15, (s, x, y) => { for (let i = 0; i < 9; i++) { const a = -0.5 + (i / 8) * (Math.PI + 1); k.add('solid', 'box', m.path.pose(s, x + Math.cos(a) * 0.95, y + Math.sin(a) * 0.95 + 0.1, 0.14, 0.42, 0.2, 0, 0, a), 0xa07a64, 1.15); } });
    else put(1.3, (s, x, y) => k.add('lit', 'hoop', m.path.pose(s, x, y + 0.05, 0.85), '#d070ff', 0.9));
  }
}

// ---------------------------------------------------------------- what stands beside a track
/** wrecks, stations and worlds, one at a time */
export function* addLandmarks(m: Mini): Generator<void> {
  const { track, path } = m, def = track.def, pts = def.points.length, sOf = (i: number) => { const p = v.set(...def.points[Math.floor(i) % pts]); let best = 0, d = Infinity; for (let q = 0; q < path.n; q++) { const e = track.pointAt((q / path.n) * track.length, w).distanceToSquared(p); if (e < d) { d = e; best = (q / path.n) * track.length; } } return best + (i - Math.floor(i)) * (track.length / pts); };
  for (const t of track.titans) {
    const id = t.def.hull ?? 'coalition.battleship', len = (t.def.length * path.k) / W;
    if (t.def.kind === 'split') for (const side of [-1, 1]) { m.reach.push(path.at(t.s, side * (2.1 + len * 0.36), 0, new THREE.Vector3())); capital(m, id, len * 0.9, path.pose(t.s, side * 2.1, -0.25, side, 1, side).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(between(m, -0.12, 0.12), between(m, -0.1, 0.1), between(m, -0.08, 0.08)))), { half: side > 0 ? 'bow' : 'stern' }); yield; }
    else { // far off the track: drawn smaller, and low, so they never hide the road
      const x = (t.def.side ?? 1) * ((t.def.offset ?? 1000) * path.k / W), y = between(m, -2.6, -1.4), yaw = between(m, -0.5, 0.5);
      for (const side of [-1, 1]) { capital(m, id, len * 0.42, path.pose(t.s, x, y, 1).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 + yaw)).multiply(at(side * len * 0.02, 0, 0, 1, 1, 1, between(m, -0.25, 0.25), 0, side * 0.12)), { half: side > 0 ? 'bow' : 'stern' }); yield; }
    }
  }
  if (def.station) { // the mining ring the track threads
    const s = sOf(def.station.at), o = moving(m, s, 0, 0.1, k => {
      for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, x = Math.cos(a) * 4, y = Math.sin(a) * 4; k.add('solid', 'box', at(x, y, 0, 0.55, 0.68, 1, 0, 0, a), i % 4 ? 0x8a7a66 : 0xb87838, i % 2 ? 1 : 0.85); k.add('lit', 'box', at(Math.cos(a) * 4.29, Math.sin(a) * 4.29, 0, 0.03, 0.34, 0.3, 0, 0, a), i % 3 ? '#ffd090' : '#ff9a40', 1); if (i % 5 === 0) k.add('solid', 'hex', at(Math.cos(a) * 4.6, Math.sin(a) * 4.6, 0, 0.8, 0.8, 0.8, Math.PI / 2, 0, 0), 0x6a5c4c, 1.3); }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.add('solid', 'spar', new THREE.Matrix4().makeRotationZ(a).multiply(at(2.85, 0, 0, 0.3, 0.3, 2, 0, Math.PI / 2)), 0x9a8468); }
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; k.add('solid', 'box', at(Math.cos(a) * 1.8, Math.sin(a) * 1.8, 0, 0.2, 0.6, 0.5, 0, 0, a), 0xa08868); }
    });
    for (const x of [-4.9, 4.9]) m.reach.push(path.at(s, x, 0, new THREE.Vector3()));
    m.movers.push(t => { o.rotation.z = t * 0.12; });
  }
  if (def.anchorage) { // Corvane: a tall spindle beside the track, its docks reaching out
    const s = sOf(def.anchorage.at), x = (track.curveAt(s)[0] >= 0 ? 1 : -1) * 5, c = PLATE.coalition;
    const o = moving(m, s, x, 0.4, k => {
      k.add('solid', 'cyl', at(0, 0, 0, 0.9, 7.5, 0.9), c); k.add('solid', 'cone', at(0, 4.6, 0, 0.8, 1.8, 0.8), c, 1.1); k.add('solid', 'cone', at(0, -4.4, 0, 0.9, 1.4, 0.9, Math.PI), c, 0.8);
      for (const [y, r] of [[1.9, 2.4], [0, 3.1], [-1.9, 2]]) for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; k.add('solid', 'box', at(Math.cos(a) * r, y, Math.sin(a) * r, 0.5, 0.42, r * 0.28, 0, -a, 0), c, i % 2 ? 1.05 : 0.9); k.add('lit', 'box', at(Math.cos(a) * (r + 0.26), y, Math.sin(a) * (r + 0.26), 0.03, 0.14, r * 0.16, 0, -a, 0), i % 4 ? '#bfe4ff' : '#ff7fc8', 1.1); if (i % 6 === 0) k.add('solid', 'box', at(Math.cos(a) * r / 2, y, Math.sin(a) * r / 2, r, 0.16, 0.22, 0, -a, 0), c, 0.9); }
    });
    m.movers.push(t => { o.rotation.y = t * 0.1; }); for (const y of [5.9, 2.4, -1.6]) m.kit.glow(s, x, y, 2.4, y > 5 ? '#ff7fc8' : '#9fd0ff', 0.55);
  }
  if (def.yards) { const s = sOf(def.yards.at); for (const d of [-0.022, -0.008, 0.02]) { const q = s + d * track.length; for (const x of [-1, 1]) { m.kit.add('solid', 'spar', path.pose(q, x * 2.5, 0.6, 0.5, 0.5, 4, Math.PI / 2), 0xb07838); m.kit.glow(q, x * 2.5, 2.8, 1.1, '#ffb040', 1); for (let i = 0; i < 9; i++) m.kit.add('solid', 'box', path.pose(q + 40 + (i % 3) * 78, x * (3.1 + (i % 2) * 0.52), -0.5 + Math.floor(i / 3) * 0.42 * (m.rand() < 0.85 ? 1 : 0), 0.48, 0.38, 0.62), pick(m, [0x8a5a30, 0x6a7a4a, 0x7a4a3a, 0x5a5a64, 0xa07838]), 1.25); } m.kit.add('solid', 'spar', path.pose(q, 0, 2.5, 0.5, 0.5, 5.6, 0, Math.PI / 2), 0xb07838); } }
  yield;
  world(m);
}

/** the world a track flies over, or the Heart at the middle of the last one */
function world(m: Mini) {
  const { track, floor, path } = m, t = track.def.theme;
  const globe = (r: number, top: number, map: THREE.Texture, o: { glow: THREE.ColorRepresentation; shade?: number; spin?: number; lit?: boolean; x?: number; z?: number }) => {
    const g = new THREE.SphereGeometry(r, 64, 40), mat = o.lit ? new THREE.MeshBasicMaterial({ map, color: m.bare ? 0x5c4038 : 0xd0a890, toneMapped: false }) : new THREE.MeshStandardMaterial({ map, color: new THREE.Color(o.shade ?? 0x8c8c8c).multiplyScalar(m.bare ? 0.42 : 1), roughness: 1, metalness: 0, envMapIntensity: 0.15 });
    const ball = new THREE.Mesh(g, mat); const axis = new THREE.Group(); axis.add(ball); axis.position.set(o.x ?? 0, top - r, o.z ?? 0); axis.rotation.set(-1.05, 0, 0.22); m.group.add(axis); m.own.push(g, mat, map); m.movers.push(s => { ball.rotation.y = s * (o.spin ?? 0.012); });
    // its air, seen at the rim
    const hazeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, toneMapped: false, uniforms: { tint: { value: new THREE.Color(o.glow) } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 tint; varying vec3 vN; varying vec3 vV; void main() { float f = clamp(-dot(vN, vV) / max(1e-6, length(vN) * length(vV)) * 3.4, 0.0, 1.0); f = f * f * 0.5; gl_FragColor = vec4(tint * f, f); }' });
    const air = new THREE.Mesh(g, hazeMat); air.scale.setScalar(1.05); air.position.copy(axis.position); air.renderOrder = -1; m.group.add(air); m.own.push(hazeMat);
  };
  if (t === 'gasGiant') globe(7.4, floor + 0.35, bands(m, ['#1d5a3c', '#3f9a68', '#9fd8a8', '#2a7a58', '#d8f0c8', '#174a38', '#62b888'], 11), { glow: '#3ad88a', shade: 0x6a7a70, spin: 0.02 });
  else if (t === 'thrask') globe(8.2, floor + 0.3, rocky(m, ['#6a4428', '#8a5c34', '#a8784a', '#4a2e1c', '#c09058']), { glow: '#e0905a', shade: 0x7c7470 });
  else if (t === 'cinder') globe(8.5, floor - 1.9, star(m), { glow: '#ff7a28', lit: true, spin: 0.02 });
  const heart = track.def.heart;
  if (heart) {
    const c = path.scale(new THREE.Vector3(...heart)), k = m.kit, mm = new THREE.Matrix4();
    k.add('lit', 'ball', mm.makeScale(0.5, 0.5, 0.5).setPosition(c), '#fff4ff', 1.1); k.glints.add(c, 1.9, '#f0d0ff', 1); k.glints.add(c, 4.2, '#9a4aff', 0.8); k.glints.add(c, 8.5, '#6a2ad0', 0.3);
    const rings: THREE.Mesh[] = [];
    for (const [r, a, b, col] of [[0.95, 0.5, 0.2, '#e0b0ff'], [1.25, -0.4, 0.5, '#ff8ae0'], [1.55, 0.15, -0.6, '#a070ff']] as const) { const g = new THREE.TorusGeometry(r, 0.014, 6, 90), mat = new THREE.MeshBasicMaterial({ color: col, toneMapped: false }), o = new THREE.Mesh(g, mat); o.position.copy(c); o.rotation.set(Math.PI / 2 + a, b, 0); m.group.add(o); m.own.push(g, mat); rings.push(o); }
    for (let i = 0; i < 26; i++) { const a = m.rand() * TAU, e = between(m, -0.9, 0.9), q = w.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).clone(), l = between(m, 0.55, 1.25); k.strut('haze', c.clone().addScaledVector(q, 0.4), c.clone().addScaledVector(q, l), 0.07, pick(m, ['#e8c8ff', '#b46cff']), 0.55, 'cone'); }
    m.movers.push(s => rings.forEach((o, i) => { o.rotation.z = s * (0.2 + i * 0.1) * (i % 2 ? -1 : 1); }));
  }
}

function paint(w0: number, h0: number, fn: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w0; c.height = h0; fn(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
/** a gas giant's bands (or a star's face), torn by the wind between them */
function bands(m: Mini, colors: string[], n: number, rough = 1) {
  return paint(1024, 512, x => {
    for (let i = 0; i < n; i++) { x.fillStyle = colors[i % colors.length]; x.fillRect(0, (i / n) * 512, 1024, 512 / n + 1); }
    for (let i = 0; i < 1500; i++) { const y = m.rand() * 512, l = (20 + m.rand() * 150) / rough, px = m.rand() * 1024; x.globalAlpha = 0.1 + m.rand() * 0.28; x.fillStyle = pick(m, colors); for (const o of [0, -1024]) { x.beginPath(); x.ellipse(px + o, y, l, (1 + m.rand() * 5) * rough, 0, 0, TAU); x.fill(); } }
    for (let i = 0; i < 9; i++) { const y = 120 + m.rand() * 280, px = 60 + m.rand() * 900, r = 8 + m.rand() * 22; x.globalAlpha = 0.5; x.fillStyle = colors[4 % colors.length]; x.beginPath(); x.ellipse(px, y, r * 1.8, r * 0.8, 0, 0, TAU); x.fill(); x.globalAlpha = 0.6; x.fillStyle = colors[0]; x.beginPath(); x.ellipse(px, y, r, r * 0.4, 0, 0, TAU); x.fill(); }
  });
}
/** a star's face: bright grains packed close, dark lanes between, a few spots */
function star(m: Mini) {
  return paint(1024, 512, x => {
    x.fillStyle = '#a8340a'; x.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 5200; i++) { const px = m.rand() * 1024, y = m.rand() * 512, r = 1.5 + m.rand() * 4.5; x.globalAlpha = 0.16 + m.rand() * 0.4; x.fillStyle = pick(m, ['#ff8a20', '#ffb640', '#ff6a14', '#ffdc80', '#d84810']); for (const o of px < 20 ? [0, 1024] : px > 1004 ? [0, -1024] : [0]) { x.beginPath(); x.ellipse(px + o, y, r * 1.3, r * 0.8, m.rand() * 3, 0, TAU); x.fill(); } }
    for (let i = 0; i < 14; i++) { const px = 40 + m.rand() * 944, y = 130 + m.rand() * 260, r = 6 + m.rand() * 16; x.globalAlpha = 0.5; x.fillStyle = '#6a1a04'; x.beginPath(); x.ellipse(px, y, r * 1.5, r, m.rand(), 0, TAU); x.fill(); }
  });
}
/** a dry world: plains, craters, ridges */
function rocky(m: Mini, colors: string[]) {
  return paint(1024, 512, x => {
    x.fillStyle = colors[1]; x.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 900; i++) { const r = 6 + m.rand() * 60 * m.rand(), px = m.rand() * 1024, y = m.rand() * 512; x.globalAlpha = 0.1 + m.rand() * 0.2; x.fillStyle = pick(m, colors); for (const o of [0, -1024, 1024]) { x.beginPath(); x.ellipse(px + o, y, r * 1.5, r, m.rand() * 3, 0, TAU); x.fill(); } }
    for (let i = 0; i < 150; i++) { const r = 2 + m.rand() * m.rand() * 20, px = m.rand() * 1024, y = 50 + m.rand() * 412; x.globalAlpha = 0.5; x.fillStyle = '#2e1a0e'; x.beginPath(); x.arc(px, y, r, 0, TAU); x.fill(); x.globalAlpha = 0.55; x.strokeStyle = '#d8a870'; x.lineWidth = Math.max(1, r * 0.16); x.beginPath(); x.arc(px, y, r, 2.4, 5.4); x.stroke(); }
  });
}
