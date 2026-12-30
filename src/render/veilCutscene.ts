import * as THREE from 'three';
import { softBand, softEdge } from './sceneKit';
import { FACTIONS, Particles, fighterGeometry } from './battle';
import { buildCapital, buildFlagBridgePiece, familyMaterials, glowColor, type BuiltCapital } from './capitalRegistry';
import { battleLines, brokenHalf } from './capitalScene';
import { buildShip, type ShipModel } from './shipMesh';
import type { ShipKind } from '../data/racers';
import { raceNumber } from '../data/rivals';
import { shipOwner } from '../data/ships';
import { CORE_DIR } from './sky';
import { STRIPES, fragmentGeometry } from './fragments';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { CIRCUIT_SCENES, ENDING_SCENE, HEAR_AT, HEAR_LEN, storyClock } from '../data/circuitScenes';
import type { FactionId } from '../data/factions';
import { HearItScene } from './hearIt';
import type { CutscenePlayer } from './cutscene';

/**
 * Circuit 10's two cut-scenes, both set in the place where the war began: the battlefield of Lyra's Veil, twelve years
 * on. The two battle lines are rebuilt exactly where the opening cut-scene put them (same seed, same calls), but dead:
 * tilted, dark, drifting in a ring of debris round the Veil Heart, which sits where the talks were, between the lines.
 *
 * - VeilHeartCutscene, "The First Shot" (the circuit's opener): the graveyard, the Heart, the bridge and Node 0
 *   inside it, a pulse lighting the wrecks one by one and replaying the first volley as ghost fire, four racers diving
 *   in, and a great pulse to end on.
 * - EndingCutscene, "Who Fired First" (after winning the final): the champion and the Court's tug fly into the Heart;
 *   Node 0's log; the volley replayed; the log going out on the open channel; K-7's note and the Heart going dark;
 *   about twenty seconds somewhere else, where your own people hear it (render/hearIt.ts, "Who Hears It"); then the
 *   champion's own ship flying alone through the formation from the opening, out past the battle line and into open
 *   space. Both run on story clocks (data/circuitScenes.ts `beats`), slowed so every caption can be read.
 *
 * Captions are DOM (ui/cutsceneUi.ts). `onNote` lets the app play the notes and pulses.
 */

export type VeilSound = 'node' | 'k7' | 'pulse' | 'great';
const HEART = new THREE.Vector3(0, 80, 200);
const VIOLET = 0xb46cff, HOT = 0xf2dcff, GHOST = 0xe8d0ff, SIGNAL = 0x7ff6ff, K7 = 0x9dffb8;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const lerpV = (a: THREE.Vector3, b: THREE.Vector3, k: number, out: THREE.Vector3) => out.copy(a).lerp(b, k);
const additive = (color: number, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const sprite = (glow: THREE.Texture, color: number, scale: number, opacity = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(scale); return s;
};
const flatRing = (color: number, inner = 0.96) => { const i = 1 - (1 - inner) * 2.4, m = new THREE.Mesh(new THREE.RingGeometry(i, 1, 160, 6), softBand(additive(color, 0), i)); m.rotation.x = -Math.PI / 2; return m; };

interface Wreck {
  group: THREE.Group; faction: number; lights: BuiltCapital['lights'];
  /** this wreck's own (scorched) plating, lit violet as it wakes; its window strips; its channels, cold until then */
  mats: THREE.MeshStandardMaterial[]; windows: THREE.MeshBasicMaterial[]; accent: THREE.MeshBasicMaterial; accentC: THREE.Color;
  glows: { sp: THREE.Sprite; o: number }[]; aura: THREE.Sprite; turrets: THREE.Vector3[]; order: number; spin: THREE.Vector3;
}

/**
 * The battlefield both scenes share. `wake` (0..1 per wreck, by its order) lights the wrecks, `heart` (0..1) is the
 * Heart's brightness, `ghost` (0..1) the replayed volley.
 */
class Battlefield {
  readonly group = new THREE.Group();
  readonly wrecks: Wreck[] = [];
  readonly bow: THREE.Group; readonly stern: THREE.Group;
  readonly core: THREE.Mesh; readonly shells: THREE.Mesh[] = []; readonly halo: THREE.Sprite; readonly hot: THREE.Sprite;
  readonly bridge = new THREE.Group(); readonly node: THREE.Sprite; readonly nodeCore: THREE.Mesh;
  readonly light: THREE.PointLight;
  private tracers: THREE.LineSegments; private tracerCol: Float32Array; private tracerDelay: number[] = [];
  /** the debris disc: pieces of both fleets' hulls, four looks (Coalition white band, Thrask red) */
  private debris: THREE.InstancedMesh[]; private debrisState: { p: THREE.Vector3; r: THREE.Euler; spin: THREE.Vector3; s: number }[] = [];
  private fighters: THREE.InstancedMesh[] = []; private fighterState: { f: number; p: THREE.Vector3; r: THREE.Euler; spin: THREE.Vector3 }[][] = [[], []];
  /** rings: the Heart's pulse, Node 0's note, the open channel, K-7's note */
  readonly rings: { mesh: THREE.Mesh; t0: number; dur: number; r0: number; r1: number; peak: number }[] = [];

  private hulls: BuiltCapital[] = [];

  constructor(glow: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const g = this.group, low = quality === 'low';
    // the two battle lines, rebuilt through the opening's own layout from its stream (rng 1207), now twelve years dead
    const rand = rng(1207), lr = rng(1011);
    const fam = [familyMaterials('coalition', 'wrecked'), familyMaterials('thrask', 'wrecked')];
    const shared = new Set<THREE.Material>(fam.flatMap(m => Object.values(m.mats)));
    const lines = battleLines(rand, (id, len, f) => buildCapital(id, { glow, rand, quality, length: len, materials: fam[f], state: 'wrecked', windows: true, fragments: !low }));
    for (const { ship, faction: f, len } of lines) {
      const group = ship.group; this.hulls.push(ship);
      // what the Heart wakes: the plating (violet), the windows, the channels, the engines and the running lights as they were
      const mats = new Set<THREE.MeshStandardMaterial>(), windows: THREE.MeshBasicMaterial[] = [];
      const accentC = new THREE.Color(glowColor(ship.def.faction)), accent = new THREE.MeshBasicMaterial({ color: accentC.clone().multiplyScalar(0.1) });
      group.traverse(o => {
        const m = o as THREE.Mesh; if (!m.isMesh || m instanceof THREE.InstancedMesh) return;
        const mat = m.material as THREE.Material;
        if (mat === fam[f].mats.glow) m.material = accent;
        else if ((mat as THREE.MeshBasicMaterial).map === fam[f].windows) { const w = mat as THREE.MeshBasicMaterial; w.opacity = 0; windows.push(w); }
        else if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial && !shared.has(mat)) mats.add(mat as THREE.MeshStandardMaterial);
      });
      for (const m of mats) { m.emissive.setHex(0x2a1640); m.emissiveIntensity = 0.04; }
      for (const l of ship.lights) l.sp.visible = false; // the Belt's beacons: not what the Heart remembers
      const glows: Wreck['glows'] = [], lights: Wreck['lights'] = [];
      const big = Math.max(...ship.attach.engines.map(e => e.r), 1);
      for (const e of ship.attach.engines) if (e.r > big * 0.6) { const sp = sprite(glow, fam[f].engine, e.r * 3, 0); sp.position.copy(e.p); group.add(sp); glows.push({ sp, o: 0.9 }); }
      for (const l of ship.attach.lights) { const sp = sprite(glow, l.color, l.size, 0); sp.position.copy(l.p); group.add(sp); lights.push({ sp, ph: lr() * 6, rate: 1.1 + lr() * 1.4 }); }
      this.wrecks.push({ group, faction: f, lights, mats: [...mats], windows, accent, accentC, glows, aura: sprite(glow, VIOLET, len * 1.2, 0), turrets: ship.attach.guns, order: 0, spin: new THREE.Vector3() });
      g.add(group);
    }
    // the Dauntless, in two halves, where it broke (the bridge went into the Heart); the same hull as the opening's
    const half = (end: 'bow' | 'engines') => { const h = brokenHalf('coalition.dauntless', end, { glow, rand, quality, state: 'wrecked', materials: fam[0], fragments: !low }); this.hulls.push(h); return h; };
    const bow = half('bow'), stern = half('engines');
    this.bow = bow.group; this.stern = stern.group;
    this.bow.position.set(-380, -140, -1150); this.bow.rotation.set(0.12, 0.25, -0.22);
    this.stern.position.set(420, 40, -980); this.stern.rotation.set(-0.1, Math.PI - 0.32, 0.18);
    g.add(this.bow, this.stern);
    // dead and dark: not even the Belt's beacons
    for (const h of [bow, stern]) for (const l of h.lights) l.sp.visible = false;
    // wrecked: everything tilted and turned a little
    const wr = rng(1010);
    for (const w of this.wrecks) {
      w.group.rotation.x += (wr() - 0.5) * 0.5; w.group.rotation.z += (wr() - 0.5) * 0.4; w.group.rotation.y += (wr() - 0.5) * 0.5;
      w.group.position.y += (wr() - 0.5) * 300;
      w.spin.set((wr() - 0.5) * 0.004, (wr() - 0.5) * 0.004, (wr() - 0.5) * 0.004);
      w.aura.position.copy(w.group.position); g.add(w.aura);
    }
    // wake order: nearest the Heart first, alternating fleets
    [...this.wrecks].sort((a, b) => a.group.position.distanceTo(HEART) - b.group.position.distanceTo(HEART)).forEach((w, i) => { w.order = i; });
    for (const w of this.wrecks) w.group.updateMatrixWorld(true);

    // the Heart, where the talks were
    this.core = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), softEdge(additive(HOT, 0.95), 'ball')); this.core.position.copy(HEART); g.add(this.core);
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(170 + i * 130, 48, 24), softEdge(additive(VIOLET, 0.2 - i * 0.05), 'ball')); s.position.copy(HEART); g.add(s); this.shells.push(s); }
    this.halo = sprite(glow, VIOLET, 2600, 0.8); this.halo.position.copy(HEART); g.add(this.halo);
    this.hot = sprite(glow, HOT, 700, 0.9); this.hot.position.copy(HEART); g.add(this.hot);
    this.light = new THREE.PointLight(VIOLET, 6, 9000, 1.1); this.light.position.copy(HEART); g.add(this.light);
    // the Dauntless's bridge, torn off and turning slowly inside the light; Node 0 under its floor
    // (the same flag bridge the opening shows torn off the Dauntless's island, weathered, its window band lit violet by
    // the Heart; a wash of the Heart's colour on its plating so it reads inside the light)
    const piece = buildFlagBridgePiece({ glow, quality, state: 'wrecked', windows: 0xd8b8ff });
    piece.group.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.isMeshStandardMaterial) { m.emissive.setHex(0x301848); m.emissiveIntensity = 0.55; } });
    this.bridge.add(piece.group);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); this.bridge.add(o); return o; };
    this.nodeCore = add(new THREE.SphereGeometry(5, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, -24, 0) as THREE.Mesh;
    this.node = sprite(glow, 0xffffff, 60, 1); this.node.position.set(0, -24, 0); this.bridge.add(this.node);
    this.bridge.position.copy(HEART).add(_v.set(0, -60, 0)); g.add(this.bridge);

    // ghost tracers: the first volley, from the Coalition line's guns to the Thrask line's and back
    const coal = this.wrecks.filter(w => w.faction === 0), thr = this.wrecks.filter(w => w.faction === 1), n = low ? 30 : 60;
    const pos = new Float32Array(n * 6); this.tracerCol = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const a = (i % 2 ? thr : coal)[Math.floor(wr() * 4)], b = (i % 2 ? coal : thr)[Math.floor(wr() * 4)];
      const from = a.turrets[Math.floor(wr() * a.turrets.length)].clone().applyMatrix4(a.group.matrixWorld);
      const to = _v.set((wr() - 0.5) * 600, (wr() - 0.5) * 120, (wr() - 0.5) * 80).applyMatrix4(b.group.matrixWorld);
      pos.set([from.x, from.y, from.z, to.x, to.y, to.z], i * 6); this.tracerDelay.push(wr() * 0.5);
    }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.BufferAttribute(this.tracerCol, 3));
    this.tracers = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.tracers.frustumCulled = false; g.add(this.tracers);

    // the fighters, dead in their formation slots (the same slots as the opening), tumbling
    const fg = fighterGeometry(), per = low ? 10 : 18;
    this.fighters = FACTIONS.map(f => {
      const m = new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ color: f.hull, emissive: f.accent, emissiveIntensity: 0.02, metalness: 0.6, roughness: 0.5, flatShading: true }), per);
      m.frustumCulled = false; g.add(m); return m;
    });
    for (let f = 0; f < 2; f++) for (let i = 0; i < per; i++) {
      const row = Math.floor(i / 6), col = i % 6;
      const p = V(-1500 + col * 260 + row * 90, 80 + row * 70 - (f ? 0 : 40), f ? 1050 - row * 60 : -620 + row * 60);
      p.add(_v.set((wr() - 0.5) * 300, (wr() - 0.5) * 200, (wr() - 0.5) * 300));
      this.fighterState[f].push({ f, p, r: new THREE.Euler(wr() * 6, wr() * 6, wr() * 6), spin: V((wr() - 0.5) * 0.5, (wr() - 0.5) * 0.5, (wr() - 0.5) * 0.5) });
    }

    // millions of pieces (well, hundreds): a disc of debris round the Heart, thickest near the lines
    const nd = low ? 260 : 620;
    const dMat = new THREE.MeshStandardMaterial({ color: 0x6a6478, metalness: 0.5, roughness: 0.7, flatShading: true, vertexColors: true });
    // (the field detail: hundreds of pieces, none of them close; the full-detail slab alone is 480 triangles)
    const looks = [fragmentGeometry('section', STRIPES.coalition, 7, 'field'), fragmentGeometry('slab', STRIPES.thrask, 8, 'field'), fragmentGeometry('plate', STRIPES.coalition, 9, 'field'), fragmentGeometry('frame', STRIPES.thrask, 10, 'field')];
    this.debris = looks.map((geo, k) => { const m = new THREE.InstancedMesh(geo, dMat, Math.ceil((nd - k) / 4)); m.frustumCulled = false; g.add(m); return m; });
    for (let i = 0; i < nd; i++) {
      const a = wr() * Math.PI * 2, r = 400 + Math.pow(wr(), 0.7) * 6500;
      const p = V(Math.cos(a) * r * 1.2, (wr() - 0.5) * 500 * (0.4 + r / 6500), Math.sin(a) * r);
      this.debrisState.push({ p, r: new THREE.Euler(wr() * 6, wr() * 6, wr() * 6), spin: V((wr() - 0.5) * 0.3, (wr() - 0.5) * 0.3, (wr() - 0.5) * 0.3), s: 4 + Math.pow(wr(), 3) * 60 });
    }
    // dust, lit violet
    const nDust = low ? 2500 : 6000, dp = new Float32Array(nDust * 3);
    for (let i = 0; i < nDust; i++) { const a = wr() * Math.PI * 2, r = 200 + Math.pow(wr(), 0.6) * 7000; dp.set([Math.cos(a) * r, (wr() - 0.5) * 900, Math.sin(a) * r * 0.85], i * 3); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    g.add(new THREE.Points(dg, new THREE.PointsMaterial({ map: glow, color: 0xb89cff, size: 9, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })));
  }

  /** a ring going out from `at` (scene time), flat round the Heart */
  ring(color: number, t0: number, dur: number, r0: number, r1: number, peak = 0.9, inner = 0.96) {
    const mesh = flatRing(color, inner); mesh.position.copy(HEART); this.group.add(mesh);
    this.rings.push({ mesh, t0, dur, r0, r1, peak });
  }

  /** `inside`: the camera is in the light, by the bridge (0..1): the glow thins so the bridge and Node 0 show */
  update(t: number, dt: number, s: { heart: number; wake: (order: number) => number; ghost: number; sync?: number; inside?: number }) {
    const thin = 1 - (s.inside ?? 0) * 0.85;
    // the Heart
    const beat = 0.5 + 0.5 * Math.sin(t * 2.2);
    const k = s.heart;
    (this.core.material as THREE.MeshBasicMaterial).opacity = Math.min(1, k * (0.75 + 0.25 * beat)) * (1 - (s.inside ?? 0) * 0.92);
    this.core.scale.setScalar(0.6 + k * (0.45 + 0.06 * beat));
    this.shells.forEach((m, i) => { m.scale.setScalar(0.7 + k * 0.35 + 0.06 * Math.sin(t * 0.7 + i)); (m.material as THREE.MeshBasicMaterial).opacity = (0.12 - i * 0.03) * k * thin; m.rotation.y = t * (0.05 + i * 0.03); });
    this.halo.material.opacity = Math.min(1, k * 0.85) * thin; this.halo.scale.setScalar(1400 + k * 1800 + beat * 200 * k);
    this.hot.material.opacity = Math.min(1, k) * thin; this.hot.scale.setScalar(300 + k * 500);
    this.light.intensity = k * 7;
    for (const h of this.hulls) h.update(t);
    this.bridge.rotation.set(0.15, 0.4 + t * 0.04, -0.08);
    // the wrecks remember: lights and windows, by wake order
    for (const w of this.wrecks) {
      const a = s.wake(w.order);
      w.group.rotation.x += w.spin.x * dt; w.group.rotation.y += w.spin.y * dt; w.group.rotation.z += w.spin.z * dt;
      for (const m of w.mats) m.emissiveIntensity = 0.04 + a * 0.9;
      for (const m of w.windows) m.opacity = a;
      w.accent.color.copy(w.accentC).multiplyScalar(0.1 + a * 0.9);
      for (const gl of w.glows) gl.sp.material.opacity = gl.o * a;
      w.lights.forEach((l, i) => { l.sp.material.opacity = s.sync !== undefined ? a * s.sync : a * (Math.sin(t * l.rate * 6.283 + l.ph + i) > 0.3 ? 1 : 0.25); });
      w.aura.material.opacity = a * 0.16;
    }
    // ghost fire
    const gc = new THREE.Color(GHOST);
    for (let i = 0; i < this.tracerDelay.length; i++) {
      const e = 0.75 * s.ghost * (1 - this.tracerDelay[i] * 0.6) * (0.7 + 0.3 * Math.sin(t * 30 + i));
      const c = Math.max(0, e);
      this.tracerCol.set([gc.r * c, gc.g * c, gc.b * c, gc.r * c * 0.5, gc.g * c * 0.3, gc.b * c * 0.6], i * 6);
    }
    this.tracers.geometry.attributes.color.needsUpdate = true;
    // rings
    for (const r of this.rings) {
      const u = (t - r.t0) / r.dur, on = u > 0 && u < 1;
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = on ? r.peak * (1 - u) * Math.min(1, u * 8) : 0;
      r.mesh.scale.setScalar(r.r0 + (r.r1 - r.r0) * Math.max(0, Math.min(1, u)));
    }
    // drift
    this.debrisState.forEach((d, i) => {
      d.r.x += d.spin.x * dt; d.r.y += d.spin.y * dt; d.r.z += d.spin.z * dt;
      _m.compose(d.p, _q.setFromEuler(d.r), _s.setScalar(d.s)); this.debris[i % 4].setMatrixAt(i >> 2, _m);
    });
    for (const m of this.debris) m.instanceMatrix.needsUpdate = true;
    this.fighterState.forEach((list, f) => {
      list.forEach((d, i) => {
        d.r.x += d.spin.x * dt; d.r.y += d.spin.y * dt; d.r.z += d.spin.z * dt;
        _m.compose(d.p, _q.setFromEuler(d.r), _s.setScalar(1)); this.fighters[f].setMatrixAt(i, _m);
      });
      this.fighters[f].instanceMatrix.needsUpdate = true;
    });
  }
}

/** shared scene set-up: violet light from the Heart, the nebula behind */
function setUp(scene: THREE.Scene, sky: THREE.Texture) {
  scene.background = sky; scene.environment = null;
  scene.fog = new THREE.FogExp2(0x180a2c, 0.00003);
  const hemi = new THREE.HemisphereLight(0xc8a8ff, 0x140828, 1.0); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xf0d8ff, 2.0); key.position.copy(CORE_DIR).multiplyScalar(1000); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8060ff, 0.8); rim.position.set(-CORE_DIR.x, -0.3, -CORE_DIR.z).multiplyScalar(1000); scene.add(rim);
  return { hemi, key, rim };
}

// ------------------------------------------------------------------------------------------------------------------
/** "The First Shot": Circuit 10's opener (about 81 s; its shots are timed in its own 46-second story clock). */
const OPEN = CIRCUIT_SCENES.c10.length;
const OPEN_CLOCK = storyClock(CIRCUIT_SCENES.c10.beats), OPEN_END = OPEN_CLOCK(OPEN);
const O = { title: 0, ago: 4.6, lines: 9.4, ring: 14.2, heart: 19.0, bridge: 23.8, pulse: 28.6, racers: 33.4, end: 39.8, great: 41.0 };
const RACERS: { kind: ShipKind; livery?: string; off: THREE.Vector3; lag: number }[] = [
  { kind: 'phantom', off: V(0, 0, 0), lag: 0 }, { kind: 'scrap', off: V(-30, 10, 26), lag: 70 },
  { kind: 'drone', off: V(34, -8, -20), lag: 130 }, { kind: 'hauler', off: V(-14, -16, -40), lag: 220 },
];

export class VeilHeartCutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 60000);
  readonly length = OPEN;
  readonly look = 'heart' as const;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onNote: ((s: VeilSound) => void) | null = null;
  time = 0;
  private field: Battlefield;
  private racers: ShipModel[] = [];
  private trail: Particles;
  private greatRing: THREE.Mesh; private flood: THREE.Sprite;
  private cues = new Set<string>();

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low';
    setUp(this.scene, sky);
    this.field = new Battlefield(glow, quality); this.scene.add(this.field.group);
    // the Heart's beat through the scene: pulses at these times
    for (const p of [2.5, 11, 20.5, 30]) this.field.ring(VIOLET, p, 3.2, 150, 7000);
    for (const p of [25, 26.6]) this.field.ring(0xffffff, p, 1.2, 10, 160, 0.8, 0.9); // Node 0's note
    this.greatRing = flatRing(HOT, 0.9); this.greatRing.position.copy(HEART); this.scene.add(this.greatRing);
    this.flood = sprite(glow, VIOLET, 100, 0); this.flood.position.copy(HEART); this.scene.add(this.flood);
    this.trail = new Particles(low ? 900 : 1800, glow, true, 0.5); this.scene.add(this.trail.points);
    // the four legends into the final, in its livery
    for (const r of RACERS) { const o = shipOwner(r.kind), m = buildShip(r.kind, glow, env, r.livery, { color: o.color, number: raceNumber(o.id) }); m.group.scale.setScalar(4); m.group.visible = false; this.scene.add(m.group); this.racers.push(m); }
    this.update(0, 800);
  }
  get done() { return this.time >= OPEN; }
  /** story time: `time` slowed by OPEN_CLOCK; the scene moves and cues on it */
  private st = 0;

  private cue(id: string, at: number, fn: () => void) { if (this.st >= at && !this.cues.has(id)) { this.cues.add(id); fn(); } }

  update(dt: number, viewH: number) {
    this.time += dt; const t = OPEN_CLOCK(this.time); dt = t - this.st; this.st = t;
    for (const p of [2.5, 11, 20.5, 30]) this.cue(`p${p}`, p, () => this.onNote?.('pulse'));
    for (const p of [25, 26.6]) this.cue(`n${p}`, p, () => this.onNote?.('node'));
    this.cue('great', O.great, () => { this.onNote?.('great'); this.onBlast?.(0.6, true); });
    // the wrecks wake one by one after the pulse at 30, then stay lit; ghost fire a beat after each pulse from the second
    const wake = (order: number) => t < O.pulse + 1.2 ? 0 : Math.min(1, Math.max(0, (t - O.pulse - 1.2 - order * 0.45) / 0.5));
    const since = (p: number) => t - p;
    let ghost = 0;
    for (const p of [11, 20.5, 30]) { const e = since(p) - 0.8; if (e > 0 && e < 1.4) ghost = Math.max(ghost, 1 - e / 1.4); }
    if (t > O.ago + 2.2 && t < O.ago + 3.6) ghost = Math.max(ghost, 0.6 * (1 - (t - O.ago - 2.2) / 1.4)); // twelve years ago: the first volley
    const gk = Math.max(0, 1 - Math.abs(t - O.great) / 0.4), after = Math.max(0, t - O.great);
    const inside = t > O.bridge && t < O.pulse ? 1 : 0;
    this.field.update(t, dt, { inside, heart: 0.8 + (t > O.great ? 0.2 + Math.max(0, 0.6 - after * 0.2) : 0), wake, ghost: Math.max(ghost, t > O.great ? 0.7 * Math.max(0, 1 - after / 2.5) : 0) });
    // the great pulse
    const gu = after / 4.5;
    (this.greatRing.material as THREE.MeshBasicMaterial).opacity = t > O.great && gu < 1 ? (1 - gu) : 0; this.greatRing.scale.setScalar(200 + gu * 9000);
    this.flood.material.opacity = Math.min(0.8, gk * 1.2 + (t > O.great ? Math.max(0, 0.35 - after * 0.1) : 0)); this.flood.scale.setScalar(3000 + after * 4000);
    this.updateRacers(t);
    this.trail.update(t, viewH);
    this.updateCamera(t);
  }

  /** the racers: from the far side of the Coalition line, in toward the Heart, past the camera */
  private racerPos(t: number, i: number, out: THREE.Vector3) {
    const u = (t - O.racers) * 520 - RACERS[i].lag;
    return out.set(-3200 + u, 140 - u * 0.03, -600 + u * 0.18).add(RACERS[i].off).add(_w.set(0, Math.sin(t * 1.3 + i) * 4, Math.sin(t + i * 2) * 5));
  }
  private updateRacers(t: number) {
    const show = t > O.racers && t < O.end + 1.5;
    this.racers.forEach((m, i) => {
      m.group.visible = show; if (!show) return;
      this.racerPos(t, i, m.group.position);
      m.group.rotation.set(0, -Math.PI / 2 + 0.17, Math.sin(t * 1.4 + i) * 0.15);
      m.flames.forEach((f, k) => { const b = m.baseFlame[k]; f.scale.set(b, b, b * 7); });
      for (const s of m.glows) this.trail.emit(s.getWorldPosition(_v), 6, m.engineColor, t, 0.5);
    });
  }

  private updateCamera(t: number) {
    const cam = this.camera, look = _w;
    if (t < O.ago) { // far out: the battlefield and its light
      const k = smooth(t / O.ago); lerpV(V(-6400, 2600, -8200), V(-5200, 2000, -7000), k, cam.position); look.copy(HEART);
    } else if (t < O.lines) { // the opening's standoff angle, twelve years on
      const k = smooth((t - O.ago) / 4.8); lerpV(V(-2600, 1100, -4200), V(-1500, 750, -3700), k, cam.position); look.set(600 + k * 300, 100, 200);
    } else if (t < O.ring) { // between the lines, slowly round
      const k = (t - O.lines) / 4.8, a = -2.7 + k * 0.9; cam.position.set(Math.cos(a) * 2400, 520 - k * 160, Math.sin(a) * 700); look.set(0, 0, 0);
    } else if (t < O.heart) { // high above: the ring of wreckage
      const k = (t - O.ring) / 4.8, a = -1.9 + k * 0.4; cam.position.set(Math.cos(a) * 2600, 7200 - k * 600, Math.sin(a) * 2600); look.copy(HEART);
    } else if (t < O.bridge) { // into the light
      const k = smooth((t - O.heart) / 4.8); lerpV(V(-2600, 500, -1500), V(-700, 200, -200), k, cam.position); look.copy(HEART);
    } else if (t < O.pulse) { // the bridge, and Node 0 under its floor
      const k = (t - O.bridge) / 4.8, a = 2.2 + k * 0.7; cam.position.set(HEART.x + Math.cos(a) * 330, HEART.y - 20 + k * 30, HEART.z + Math.sin(a) * 330); look.copy(HEART).add(_v.set(0, -20, 0));
    } else if (t < O.racers) { // the pulse goes out; the wrecks remember
      const k = smooth((t - O.pulse) / 4.8); lerpV(V(-3600, 900, -3600), V(-3000, 700, -3000), k, cam.position); look.set(0, 0, -400);
    } else if (t < O.end) { // the racers, low past the camera toward the Heart
      const k = (t - O.racers) / 6.4; this.racerPos(t, 0, _v);
      cam.position.set(-1700 + k * 200, 120, -560); look.copy(_v).lerp(HEART, 0.35);
    } else { // pull back: the great pulse
      const k = smooth((t - O.end) / (OPEN_END - O.end)); lerpV(V(-2600, 900, -2400), V(-7200, 3600, -7600), k, cam.position); look.copy(HEART);
    }
    cam.up.set(0, 1, 0); cam.lookAt(look);
  }

  dispose() { disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]); }
}

// ------------------------------------------------------------------------------------------------------------------
/**
 * "Who Fired First": the end of the story, with the champion's own ship: about 111 s as it plays, its shots timed in a
 * 56-second story clock (END_CLOCK), which holds still while your people hear the log (HEAR_AT, for HEAR_LEN).
 */
const END = ENDING_SCENE.length, END_CLOCK = storyClock(ENDING_SCENE.beats);
const E = { arrive: 0, inside: 5.6, node: 10.6, wide: 20.6, channel: 25.8, k7: 30.8, dark: 33.2, alone: 35.8, close: 39.4, out: 41.4, gone: 46.8 };
/** the champion's path out: the Coalition fighters' formation row from the opening, flown along +X, then open space */
const ALONE_Z = -560, ALONE_Y = 60;

export class EndingCutscene implements CutscenePlayer {
  private world = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(50, 16 / 9, 1, 60000);
  readonly length = END;
  /** straight cuts in the Heart; from the moment the log is heard, one picture melts into the next */
  soft(t: number) { return t > HEAR_AT - 0.5 ? 0.6 : 0; }
  get look() { return this.hearing() ? 'warm' as const : 'heart' as const; }
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  onNote: ((s: VeilSound) => void) | null = null;
  /** the whole cut-scene's clock (captions run on it); `st` is the story's (END_CLOCK), which stops while your people hear it */
  time = 0;
  private st = 0;
  /** "Who Hears It": your people's twenty seconds or so, between the Heart going dark and the lone flight */
  private hear: HearItScene;
  private hearing() { return this.time >= HEAR_AT && this.time < HEAR_AT + HEAR_LEN; }
  get scene() { return this.hearing() ? this.hear.scene : this.world; }
  get camera() { return this.hearing() ? this.hear.camera : this.cam; }
  private field: Battlefield;
  private champ: ShipModel; private tug: ShipModel; private k7: ShipModel;
  private beacon: THREE.Sprite; private trail: Particles;
  private lights: ReturnType<typeof setUp>;
  private cues = new Set<string>();

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high', kind: ShipKind, livery?: string, faction?: FactionId | null) {
    const low = quality === 'low';
    this.hear = new HearItScene(glow, null, env, quality, faction);
    this.hear.onNote = n => this.onNote?.(n); this.hear.onClang = v => this.onClang?.(v);
    this.lights = setUp(this.world, sky);
    this.field = new Battlefield(glow, quality); this.world.add(this.field.group);
    for (const p of [1.5, 8]) this.field.ring(VIOLET, p, 3.2, 150, 6000);
    for (const p of [6.5, 8.2, 9.9, 11.6, 13.3, 15.0, 16.7, 18.4]) this.field.ring(0xffffff, p, 1.4, 10, 180, 0.85, 0.9); // Node 0, singing
    for (let i = 0; i < 4; i++) this.field.ring(SIGNAL, E.channel + 0.4 + i * 1.1, 4.2, 120, 9000, 0.7, 0.985); // the open channel
    this.field.ring(K7, E.k7 + 1.6, 3.6, 20, 2600, 0.95, 0.93); // K-7's note
    this.champ = buildShip(kind, glow, env, livery, { color: livery ?? shipOwner(kind).color, number: raceNumber('you') }); this.champ.group.scale.setScalar(4); this.world.add(this.champ.group);
    this.tug = buildShip('hauler', glow, env, '#9a948a'); this.tug.group.scale.setScalar(8); this.world.add(this.tug.group);
    this.k7 = buildShip('drone', glow, env); this.k7.group.scale.setScalar(3.6); this.world.add(this.k7.group);
    this.beacon = sprite(glow, 0xfff2e0, 120, 0); this.world.add(this.beacon);
    this.trail = new Particles(low ? 900 : 2000, glow, true, 0.5); this.world.add(this.trail.points);
    this.update(0, 800);
  }
  get done() { return this.time >= END; }
  private cue(id: string, at: number, fn: () => void) { if (this.st >= at && !this.cues.has(id)) { this.cues.add(id); fn(); } }

  /** how bright the Heart is: lit, then dimming after K-7's note, dark by E.alone */
  private heartK(t: number) { return t < E.dark ? 1 : Math.max(0.03, 1 - smooth((t - E.dark) / 2.4)); }

  /** where the champion is */
  private champPos(t: number, out: THREE.Vector3) {
    if (t < E.inside) { const k = smooth(t / E.inside); return lerpV(V(-1700, 260, -420), V(-300, 120, 120), k, out); }
    if (t < E.alone) return out.set(-230 + Math.sin(t * 0.4) * 10, 120 + Math.sin(t * 0.7) * 4, 140 + Math.cos(t * 0.4) * 10);
    // alone: out through the formation (the fighters' row), past where the battle line stood, and away
    const u = t - E.alone, x = -1900 + u * 420 + Math.max(0, u - 4) * Math.max(0, u - 4) * 40;
    return out.set(x, ALONE_Y + Math.sin(t * 0.9) * 6 + Math.max(0, u - 10) * 6, ALONE_Z + Math.sin(t * 0.5) * 12);
  }

  update(dt: number, viewH: number) {
    const T = (this.time += dt);
    if (this.hearing()) { this.hear.update(T - HEAR_AT - this.hear.time, viewH); return; }
    const t = END_CLOCK(T); dt = t - this.st; this.st = t;
    for (const p of [1.5, 8]) this.cue(`p${p}`, p, () => this.onNote?.('pulse'));
    this.cue('node', 6.5, () => this.onNote?.('node'));
    this.cue('k7', E.k7 + 1.6, () => this.onNote?.('k7'));
    // the volley, as the Veil remembers it (under the log), then the whole field lit for the open channel
    let ghost = 0;
    for (const p of [12.2, 21.4, 22.6]) { const e = t - p; if (e > 0 && e < 1.6) ghost = Math.max(ghost, 1 - e / 1.6); }
    const wake = (order: number) => {
      if (t < E.wide) return 0;
      const on = Math.min(1, Math.max(0, (t - E.wide - order * 0.25) / 0.5));
      return t < E.dark ? on : on * Math.max(0, 1 - (t - E.dark) / 2.2);
    };
    const sync = t > E.channel && t < E.dark ? (Math.sin((t - E.channel) * Math.PI * 1.8) > 0 ? 1 : 0.15) : undefined;
    const hk = this.heartK(t);
    const inside = t > E.inside && t < E.wide ? 1 : 0;
    this.field.update(t, dt, { heart: hk, wake, ghost, sync, inside });
    // Node 0 sings until K-7's note, then stops
    const nodeOn = t < E.k7 + 1.6 ? 1 : Math.max(0, 1 - (t - E.k7 - 1.6) / 0.6);
    this.field.node.material.opacity = nodeOn * (0.6 + 0.4 * Math.sin(t * 9)); this.field.node.scale.setScalar(40 + nodeOn * 30);
    (this.field.nodeCore.material as THREE.MeshBasicMaterial).color.setScalar(0.15 + 0.85 * nodeOn);
    // as the Heart dies, the light becomes the opening's: the nebula's own pink, no violet
    const dk = 1 - hk;
    this.lights.hemi.color.setHex(0xc8a8ff).lerp(_c.setHex(0xffa8e0), dk); this.lights.hemi.intensity = 1.0 + dk * 0.1;
    this.lights.key.color.setHex(0xf0d8ff).lerp(_c.setHex(0xffd0f0), dk); this.lights.key.intensity = 2.0 + dk * 0.4;
    this.updateShips(t, dt);
    this.trail.update(t, viewH);
    this.updateCamera(t);
  }

  private updateShips(t: number, _dt: number) {
    const c = this.champ.group, p = this.champPos(t, c.position);
    // facing: toward the Heart on the way in, along +X on the way out
    const yaw = t < E.inside ? -Math.PI / 2 - 0.36 : t < E.alone ? -Math.PI / 2 + Math.sin(t * 0.4) * 0.2 : -Math.PI / 2;
    c.rotation.set(0, yaw, Math.sin(t * 1.1) * 0.1);
    const burn = t < E.inside ? 0.8 : t < E.alone ? 0.25 : 1;
    this.champ.flames.forEach((f, k) => { const b = this.champ.baseFlame[k]; f.scale.set(b, b, b * 7 * burn); });
    if (burn > 0.5 || this.rand() < 0.3) for (const s of this.champ.glows) this.trail.emit(s.getWorldPosition(_v), t < E.alone ? 6 : 9, this.champ.engineColor, t, t < E.alone ? 0.5 : 1.2);
    // the beacon: so the lone ship can still be seen against the nebula from far off
    const far = p.distanceTo(this.cam.position);
    this.beacon.position.copy(p); this.beacon.material.opacity = t > E.alone ? Math.min(0.9, Math.max(0, (far - 500) / 1500)) : 0;
    this.beacon.scale.setScalar(60 + far * 0.02);
    // the Court's tug: follows the champion in, then holds station by the bridge
    const tk = smooth(t / (E.inside + 1.5));
    lerpV(V(-2100, 330, -560), V(-420, 220, 30), tk, this.tug.group.position); this.tug.group.rotation.set(0, -Math.PI / 2 - 0.3, 0);
    this.tug.flames.forEach((f, k) => { const b = this.tug.baseFlame[k]; f.scale.set(b, b, b * 7 * (t < E.inside ? 0.6 : 0.1)); });
    // K-7, waiting by the bridge
    this.k7.group.position.set(HEART.x + 150, HEART.y + 40 + Math.sin(t * 0.8) * 6, HEART.z - 120); this.k7.group.rotation.set(0, Math.PI * 0.75, 0);
    this.k7.group.visible = t > E.inside - 0.5 && t < E.alone + 1;
  }
  private rand = rng(5110);

  private updateCamera(t: number) {
    const cam = this.cam, look = _w, ship = this.champ.group.position;
    if (t < E.inside) { // chase: the champion and the tug, into the light
      _v.copy(ship).add(_s.set(-180, 70, -150)); cam.position.copy(_v); look.copy(HEART);
    } else if (t < E.node) { // inside: the bridge, Node 0 under the floor
      const k = (t - E.inside) / 5, a = 3.4 + k * 0.6; cam.position.set(HEART.x + Math.cos(a) * 360, HEART.y + 60 - k * 40, HEART.z + Math.sin(a) * 360); look.copy(HEART);
    } else if (t < E.wide) { // close on Node 0 (the log)
      const k = (t - E.node) / 10, a = 4.0 + k * 0.5; cam.position.set(HEART.x + Math.cos(a) * 250, HEART.y - 95 + k * 20, HEART.z + Math.sin(a) * 250); this.field.node.getWorldPosition(look);
    } else if (t < E.channel) { // wide: the volley, both lines at once
      const k = smooth((t - E.wide) / 5.2); lerpV(V(-3000, 1500, -900), V(-3300, 1300, 300), k, cam.position); look.set(0, 0, 200);
    } else if (t < E.k7) { // the open channel goes out over the whole field
      const k = (t - E.channel) / 5, a = -1.6 + k * 0.5; cam.position.set(Math.cos(a) * 4800, 4200 - k * 600, Math.sin(a) * 4800); look.copy(HEART);
    } else if (t < E.alone) { // K-7's note, and the Heart going dark
      const k = smooth((t - E.k7) / 5); lerpV(V(-700, 220, -500), V(-1200, 320, -900), k, cam.position); look.copy(HEART);
    } else if (t < E.close) { // the opening's angle, above and behind the Coalition line: one ship where the formation was
      const k = smooth((t - E.alone) / (E.close - E.alone)); lerpV(V(-2300, 520, -1700), V(-1500, 420, -1450), k, cam.position); look.copy(ship).add(_v.set(260, 0, 0));
    } else if (t < E.out) { // alongside: the dead fighters, the broken Dauntless going past
      _v.copy(ship).add(_s.set(-110, 40, -140)); cam.position.copy(_v); look.copy(ship).add(_s.set(300, 0, 60));
    } else if (t < E.gone) { // behind: past where the battle line stood, into open space
      const k = (t - E.out) / (E.gone - E.out);
      _v.copy(ship).add(_s.set(-260 - k * 300, 70 + k * 60, -60)); cam.position.copy(_v); look.copy(ship).add(_s.set(800, 0, 0));
    } else { // the camera stops; the ship goes on alone, until it is a star
      cam.position.copy(this.stop ??= this.cam.position.clone()); look.copy(ship);
    }
    cam.up.set(0, 1, 0); cam.lookAt(look);
  }
  private stop: THREE.Vector3 | undefined;

  dispose() { this.hear.dispose(); disposeTree(this.world, [this.glow, this.world.background as THREE.Texture, this.env]); }
}
const _c = new THREE.Color();
