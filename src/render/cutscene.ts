import * as THREE from 'three';
import type { Ambience } from '../core/audio';
import { Blasts, Bolts, FACTIONS, Particles, fighterGeometry, shipMaterials } from './battle';
import { capitalMaterials, coalitionCapital, detailTitanHalf, thraskCapital, type CapitalShip } from './capitalShips';
import { titanHalf, type WreckMaterials } from './titans';
import { buildShip, type ShipModel } from './shipMesh';
import { CORE_DIR } from './sky';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';

/**
 * The campaign opener: the Battle of Lyra's Veil, twelve years ago, in about 36 seconds.
 * Two fleets face each other; the Coalition fighters all fire at once; the battle erupts; Nyla Vos ejects from
 * STARBREAK-2 and leaves K-7 behind; the flagship Dauntless breaks in two; then the drifting wreckage that the
 * salvagers will race for. Built from the same warships, fighters, bolts and blasts as the Jadeheart battle.
 * Captions and the letterbox are DOM (see ui/cutsceneUi.ts); this class only owns the 3D scene and camera.
 */

export { CUTSCENE_CAPTIONS, CUTSCENE_LENGTH, type Caption } from '../data/cutsceneScript';
import { CUTSCENE_LENGTH } from '../data/cutsceneScript';

const T_VOLLEY = 8.8, T_HIT = 16.3, T_EJECT = 17.0, T_BREAK = 22.2;
/** the Thrask torpedo (the bomb) launches here and detonates against the Dauntless at T_BREAK */
const T_TORP = 19.7;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const _s = new THREE.Vector3(), _e = new THREE.Euler();
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const lerpV = (a: THREE.Vector3, b: THREE.Vector3, k: number, out: THREE.Vector3) => out.copy(a).lerp(b, k);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** What the app needs from a cut-scene: its scene and camera, a clock, and hooks for sound and the flash. */
export interface CutscenePlayer {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  /** seconds, for the caption timing and the fades */
  readonly length: number;
  readonly time: number;
  readonly done: boolean;
  /** an explosion: 0..1 loudness; `big` also flashes the screen */
  onBlast: ((volume: number, big: boolean) => void) | null;
  /** a heavy machine slamming (0..1 loudness) */
  onClang?: ((volume: number) => void) | null;
  /** the room the scene is in, for its ambient bed (space by default); engines tagged `userData.engine` are heard as they pass */
  readonly ambience?: Ambience;
  /** the Veil Heart's sounds: Node 0's note, K-7's note, a pulse, the great pulse */
  onNote?: ((sound: 'node' | 'k7' | 'pulse' | 'great') => void) | null;
  update(dt: number, viewH: number): void;
  dispose(): void;
}

interface Capital { group: THREE.Group; faction: number; len: number; turrets: THREE.Vector3[]; next: number; salvo: number; lights: CapitalShip['lights'] }
/** a point-defence turret that throws up flak: position local to `obj` */
interface FlakSource { obj: THREE.Object3D; p: THREE.Vector3; faction: number }
interface Missile { p0: THREE.Vector3; p1: THREE.Vector3; p2: THREE.Vector3; k: number; dur: number; cut: number; faction: number }
interface Fighter { faction: number; slot: THREE.Vector3; c: THREE.Vector3; r: THREE.Vector3; w: THREE.Vector3; ph: THREE.Vector3; next: number; pos: THREE.Vector3; prev: THREE.Vector3 }

export class Cutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly length = CUTSCENE_LENGTH;
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 30000);
  /** an explosion: 0..1 loudness by size and distance (sound, and the UI flash for the big one) */
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  time = 0;
  private rand = rng(1207);
  private caps: Capital[] = [];
  private bolts: Bolts[]; private small: Bolts[];
  private blasts: Blasts; private smoke: Particles; private fire: Particles;
  private fighters: Fighter[] = [];
  private fighterMeshes: THREE.InstancedMesh[];
  private bow: THREE.Group; private stern: THREE.Group; private dauntless = new THREE.Group();
  private chunks: THREE.InstancedMesh; private chunkState: { p: THREE.Vector3; v: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3; s: number }[] = [];
  private nyla: ShipModel; private pod: THREE.Group; private podLight: THREE.Sprite;
  private nylaPos = new THREE.Vector3(); private podPos = new THREE.Vector3();
  private shake = 0; private broke = false; private hit = false;
  private fx = { nextChain: T_BREAK - 2, smokeT: 0, flakT: 0 };
  private low: boolean;
  private flak: Particles; private flakSrc: FlakSource[] = []; private missiles: Missile[] = [];
  /** the bomb: a Thrask heavy torpedo, then a nuclear flash, a plasma bubble and two shockwave rings */
  private torp = { p0: new THREE.Vector3(), p1: new THREE.Vector3(), p2: new THREE.Vector3(), pos: new THREE.Vector3(), launched: false };
  private torpHead: THREE.Sprite;
  private nuke: { core: THREE.Sprite; bubble: THREE.Mesh; ring: THREE.Mesh; wave: THREE.Mesh; light: THREE.PointLight };

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', rand = this.rand; this.low = low;
    this.scene.background = sky; this.scene.environment = null;
    this.scene.add(new THREE.HemisphereLight(0xffa8e0, 0x1a0830, 1.1));
    const key = new THREE.DirectionalLight(0xffd0f0, 2.4); key.position.copy(CORE_DIR).multiplyScalar(1000); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x60e8ff, 1.1); rim.position.set(-CORE_DIR.x, -0.3, -CORE_DIR.z).multiplyScalar(1000); this.scene.add(rim);
    this.bolts = FACTIONS.map(f => new Bolts(low ? 90 : 200, f.laser));
    this.small = FACTIONS.map(f => new Bolts(low ? 80 : 160, f.laser));
    this.blasts = new Blasts(glow, low ? 60 : 120);
    this.smoke = new Particles(low ? 1500 : 3500, glow, false, 3.5);
    this.fire = new Particles(low ? 600 : 1400, glow, true, -0.4);
    this.flak = new Particles(low ? 700 : 1800, glow, true, 0.8);
    for (const b of [...this.bolts, ...this.small]) this.scene.add(b.mesh);
    this.scene.add(this.blasts.group, this.smoke.points, this.fire.points, this.flak.points);
    // two battle lines, broadside to broadside, both steaming along +X
    const mats = FACTIONS.map((f, i) => capitalMaterials(f, 300 + i * 17));
    for (let f = 0; f < 2; f++) for (let i = 0; i < 5; i++) {
      if (f === 0 && i === 2) continue; // the Dauntless holds the centre of the Coalition line
      const len = f ? 750 + rand() * 600 : 650 + rand() * 650;
      const ship = f ? thraskCapital(len, FACTIONS[1], mats[1], glow, rand, low) : coalitionCapital(len, FACTIONS[0], mats[0], glow, rand, low);
      const group = ship.group;
      group.position.set((i - 2) * 1700 + (rand() - 0.5) * 500, (rand() - 0.5) * 700, f ? 1500 + rand() * 500 : -1600 - rand() * 500);
      group.rotation.x = (rand() - 0.5) * 0.12;
      this.scene.add(group);
      this.caps.push({ group, faction: f, len, turrets: ship.turrets, next: rand(), salvo: 1 + rand() * 3, lights: ship.lights });
      for (const p of ship.pd) this.flakSrc.push({ obj: group, p, faction: f });
    }
    // CSV Dauntless: two titan halves back to back; the cut faces and fires inside stay hidden until it breaks
    const dm = shipMaterials(FACTIONS[0], 911);
    const wm: WreckMaterials = { hull: dm.hull, plate: dm.dark, dark: dm.dark, burn: new THREE.MeshBasicMaterial({ color: 0xff7a30 }) };
    this.bow = titanHalf(1100, 300, 'bow', wm, glow, rand); this.stern = titanHalf(1100, 300, 'engines', wm, glow, rand);
    this.stern.rotation.y = Math.PI;
    const dmc = capitalMaterials(FACTIONS[0], 911);
    for (const [half, end] of [[this.bow, 'bow'], [this.stern, 'engines']] as const) for (const p of detailTitanHalf(half, 1100, 300, end, dmc, glow, rand, low)) this.flakSrc.push({ obj: half, p, faction: 0 });
    this.dauntless.add(this.bow, this.stern); this.dauntless.position.set(0, -60, -1050); this.scene.add(this.dauntless);
    this.caps.push({ group: this.dauntless, faction: 0, len: 2200, turrets: [V(500, 220, 0), V(-300, 220, 0), V(900, 200, 0), V(-800, 200, 0)], next: 0.5, salvo: 99, lights: [] });
    // the bomb
    this.torpHead = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xd8f0ff, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.torpHead.visible = false; this.scene.add(this.torpHead);
    const add = (o: THREE.Object3D) => { o.visible = false; this.scene.add(o); return o; };
    const glowMat = (c: number) => new THREE.MeshBasicMaterial({ color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.nuke = {
      core: add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))) as THREE.Sprite,
      bubble: add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), glowMat(0xfff0e0))) as THREE.Mesh,
      ring: add(new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 160), glowMat(0xa8e4ff))) as THREE.Mesh,
      wave: add(new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 128), glowMat(0xffd8b0))) as THREE.Mesh,
      light: new THREE.PointLight(0xfff2e0, 0, 9000, 1.2),
    };
    this.nuke.ring.rotation.set(-Math.PI / 2 + 0.28, 0, 0.12);
    this.scene.add(this.nuke.light);
    // fighters: in formation in front of their fleets until the volley, then a dogfight between the lines
    const fg = fighterGeometry(), per = low ? 10 : 18;
    this.fighterMeshes = FACTIONS.map(f => {
      const m = new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ color: f.hull, emissive: f.accent, emissiveIntensity: 0.3, metalness: 0.6, roughness: 0.4, flatShading: true }), per);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; this.scene.add(m); return m;
    });
    for (let f = 0; f < 2; f++) for (let i = 0; i < per; i++) {
      const row = Math.floor(i / 6), col = i % 6;
      const slot = V(-1500 + col * 260 + row * 90, 80 + row * 70 - (f ? 0 : 40), f ? 1050 - row * 60 : -620 + row * 60);
      this.fighters.push({ faction: f, slot, c: V((rand() - 0.5) * 3000, (rand() - 0.3) * 600, (rand() - 0.5) * 1400), r: V(250 + rand() * 450, 80 + rand() * 160, 150 + rand() * 350),
        w: V(0.25 + rand() * 0.35, 0.3 + rand() * 0.4, 0.25 + rand() * 0.35), ph: V(rand() * 6, rand() * 6, rand() * 6), next: rand() * 2, pos: slot.clone(), prev: slot.clone() });
    }
    // drifting debris thrown out when the Dauntless breaks
    this.chunks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), wm.plate, low ? 30 : 60);
    this.chunks.count = 0; this.chunks.frustumCulled = false; this.scene.add(this.chunks);
    // STARBREAK-2 (Nyla's interceptor, K-7 aboard) and her escape pod
    this.nyla = buildShip('phantom', glow, env); this.scene.add(this.nyla.group);
    this.pod = new THREE.Group();
    const podBody = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 2.8, 4, 12), new THREE.MeshStandardMaterial({ color: 0xe8e0f0, metalness: 0.4, roughness: 0.4, emissive: 0x402030, emissiveIntensity: 0.4 }));
    podBody.rotation.z = Math.PI / 2; this.pod.add(podBody);
    this.podLight = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff3050, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.podLight.scale.setScalar(9); this.podLight.position.y = 1.8; this.pod.add(this.podLight); this.pod.visible = false; this.scene.add(this.pod);
    this.camera.position.set(-1800, 900, -3600); this.camera.lookAt(0, 0, 0);
  }

  get done() { return this.time >= CUTSCENE_LENGTH; }

  /** Battle intensity over time: silent standoff, the volley, all-out battle, then dying away. */
  private intensity(t: number) { return t < T_VOLLEY ? 0 : t < T_VOLLEY + 1.2 ? 0.3 : t < 26 ? 1 : Math.max(0, 1 - (t - 26) / 3); }

  private hullPoint(c: Capital, out: THREE.Vector3) {
    return out.set((this.rand() - 0.5) * c.len * 0.8, (this.rand() - 0.5) * c.len * 0.06, (this.rand() - 0.5) * c.len * 0.1).applyMatrix4(c.group.matrixWorld);
  }

  private blast(p: THREE.Vector3, size: number) {
    this.blasts.boom(p, size);
    for (let i = 0; i < 3; i++) this.smoke.emit(_w.copy(p).add(_a.set(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(size * 0.4)), size * 0.7, SMOKE, this.time, 3 + this.rand() * 2);
    const d = p.distanceTo(this.camera.position);
    if (d < 1500) this.shake = Math.min(1.5, this.shake + (1 - d / 1500) * size / 200);
    this.onBlast?.(Math.min(1, size / 180) * Math.max(0, 1 - d / 6000), size > 400);
  }

  update(dt: number, viewH: number) {
    const t0 = this.time, t = (this.time += dt), rand = this.rand, heat = this.intensity(t);
    // both battle lines drift along +X; once the guns fall silent they limp away for home
    const leave = t > 25 ? Math.min(1, (t - 25) / 3) * 260 : 0;
    for (const c of this.caps) { if (c.group !== this.dauntless) c.group.position.x += dt * (12 + leave); c.group.updateMatrixWorld(); }
    // running lights blink
    for (const c of this.caps) for (const l of c.lights) l.sp.material.opacity = Math.sin(t * l.rate * 6.283 + l.ph) > 0.55 ? 1 : 0.1;
    // flak: point-defence turrets fill the gap between the lines with bursts (thicker while the torpedo is inbound)
    if (heat > 0) {
      this.fx.flakT += dt * (this.low ? 90 : 230) * heat * (t > T_TORP && t < T_BREAK ? 2.2 : 1);
      while (this.fx.flakT >= 1) { this.fx.flakT--; this.flakBurst(t); }
    }
    this.updateMissiles(t, dt, heat);
    this.updateTorpedo(t, t0);
    // capital ships trade fire
    for (const c of this.caps) {
      if (heat <= 0 || (c.group === this.dauntless && this.broke)) continue;
      if ((c.next -= dt * heat) > 0) continue;
      c.next = 0.35 + rand() * 0.7;
      const enemies = this.caps.filter(o => o.faction !== c.faction); const e = enemies[Math.floor(rand() * enemies.length)];
      const from = c.turrets[Math.floor(rand() * c.turrets.length)].clone().applyMatrix4(c.group.matrixWorld);
      const to = this.hullPoint(e, new THREE.Vector3()), hit = rand() < 0.55;
      if (!hit) to.add(_a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(500));
      this.bolts[c.faction].fire(from, to, 3000, 120 + rand() * 80, 4, hit ? 1 : 1.6, hit ? () => this.blast(to, 50 + rand() * 80) : undefined);
      this.blasts.flash(from, FACTIONS[c.faction].laser, 50, 0.15);
    }
    // the Dauntless takes a pounding, then breaks in two
    if (!this.broke && t > this.fx.nextChain && t < T_BREAK) {
      this.fx.nextChain = t + 0.12 + rand() * 0.2;
      this.blast(_v.set((rand() - 0.5) * 900, (rand() - 0.2) * 150, (rand() - 0.5) * 200).add(this.dauntless.position), 90 + rand() * 120);
    }
    if (!this.broke && t >= T_BREAK) {
      this.broke = true;
      const seam = this.dauntless.position;
      this.detonate(seam);
      this.blast(seam, 900); this.blasts.flash(seam, 0xffffff, 1600, 0.5);
      for (let i = 0; i < 6; i++) this.blast(_v.set((rand() - 0.5) * 200, (rand() - 0.5) * 200, (rand() - 0.5) * 300).add(seam), 250 + rand() * 250);
      for (let i = 0; i < this.chunks.instanceMatrix.count; i++) {
        const dir = _a.set(rand() - 0.5, (rand() - 0.5) * 0.7, rand() - 0.5).normalize();
        this.chunkState.push({ p: seam.clone().addScaledVector(dir, 40), v: dir.clone().multiplyScalar(60 + rand() * 160), rot: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6), spin: V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(1.5), s: 8 + rand() * 30 });
      }
      this.chunks.count = this.chunkState.length;
    }
    if (this.broke) {
      const k = t - T_BREAK;
      this.bow.position.x = k * 55 + k * k * 4; this.bow.position.y = -k * 8; this.bow.rotation.z = k * 0.05; this.bow.rotation.x = k * 0.02;
      this.stern.position.x = -(k * 40 + k * k * 3); this.stern.position.y = k * 5; this.stern.rotation.z = k * 0.04; this.stern.rotation.x = -k * 0.015;
      this.dauntless.updateMatrixWorld(true);
      // fire and smoke pouring from both broken ends
      if ((this.fx.smokeT -= dt) <= 0) {
        this.fx.smokeT = 0.05;
        for (const half of [this.bow, this.stern]) {
          _v.set(4 + rand() * 20, (rand() - 0.5) * 150, (rand() - 0.5) * 240).applyMatrix4(half.matrixWorld); // the broken end is at local x = 0
          this.smoke.emit(_v, 26 + rand() * 30, SMOKE, t, 3 + rand() * 3);
          if (rand() < 0.6) this.fire.emit(_v, 14 + rand() * 18, FIRE, t, 0.5 + rand() * 0.4);
        }
      }
      for (let i = 0; i < this.chunkState.length; i++) {
        const c = this.chunkState[i]; c.p.addScaledVector(c.v, dt); c.rot.x += c.spin.x * dt; c.rot.y += c.spin.y * dt;
        this.chunks.setMatrixAt(i, _m.compose(c.p, _q.setFromEuler(c.rot), _s.setScalar(c.s)));
      }
      this.chunks.instanceMatrix.needsUpdate = true;
    }
    this.updateFighters(t, t0, dt, heat);
    this.updateNyla(t, dt);
    for (const b of [...this.bolts, ...this.small]) b.update(dt);
    this.blasts.update(dt);
    this.updateNuke(t);
    this.smoke.update(t, viewH); this.fire.update(t, viewH); this.flak.update(t, viewH);
    this.updateCamera(t, dt);
  }

  /** one flak burst: a bright pop and a dark puff out in front of a point-defence turret, sometimes with its tracer */
  private flakBurst(t: number) {
    const rand = this.rand, src = this.flakSrc[Math.floor(rand() * this.flakSrc.length)];
    if (!src || (src.faction === 1 && rand() < 0.6)) return; // the Coalition line throws up most of the flak
    const from = src.p.clone().applyMatrix4(src.obj.matrixWorld), out = src.faction ? -1 : 1;
    const p = _w.set(from.x + (rand() - 0.5) * 600, from.y + (rand() - 0.2) * 450, from.z + out * (160 + rand() * 700));
    if (this.torp.launched && rand() < 0.5) p.copy(this.torp.pos).add(_a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(260));
    this.flak.emit(p, 50 + rand() * 55, src.faction ? FLAK_RED : FLAK, t, 0.25 + rand() * 0.25);
    this.flak.emit(p, 18 + rand() * 12, FLAK_CORE, t, 0.12);
    this.smoke.emit(p, 12 + rand() * 10, FLAK_SMOKE, t, 1.3 + rand() * 1.1);
    if (rand() < 0.3) this.small[src.faction].fire(from, p.clone(), 2600, 12, 0.6, 1);
  }

  /** Thrask missile salvos on smoke trails; the flak screen kills some of them short of their target */
  private updateMissiles(t: number, dt: number, heat: number) {
    const rand = this.rand;
    if (heat > 0.5) for (const c of this.caps) {
      if (c.faction !== 1 || (c.salvo -= dt) > 0) continue;
      c.salvo = 2.2 + rand() * 2.5;
      const targets = this.caps.filter(o => o.faction === 0 && !(o.group === this.dauntless && this.broke));
      for (let i = 0, n = 3 + Math.floor(rand() * 3); i < n; i++) {
        const e = targets[Math.floor(rand() * targets.length)]; if (!e) break;
        const p0 = c.turrets[Math.floor(rand() * c.turrets.length)].clone().applyMatrix4(c.group.matrixWorld), p2 = this.hullPoint(e, new THREE.Vector3());
        const p1 = p0.clone().lerp(p2, 0.5).add(_a.set((rand() - 0.5) * 900, 250 + rand() * 500, (rand() - 0.5) * 400));
        this.missiles.push({ p0, p1, p2, k: -i * 0.06, dur: 1.8 + rand() * 0.9, cut: rand() < 0.4 ? 0.5 + rand() * 0.35 : 2, faction: 1 });
      }
    }
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i]; m.k += dt / m.dur;
      if (m.k < 0) continue;
      const k = Math.min(1, m.k), u = 1 - k;
      _v.set(0, 0, 0).addScaledVector(m.p0, u * u).addScaledVector(m.p1, 2 * u * k).addScaledVector(m.p2, k * k);
      this.smoke.emit(_v, 4 + rand() * 3, TRAIL, t, 1.4 + rand());
      this.fire.emit(_v, 6, FIRE, t, 0.08);
      if (m.k >= m.cut) { this.blasts.boom(_v.clone(), 36); this.flak.emit(_v, 30, FLAK, t, 0.3); this.missiles.splice(i, 1); }
      else if (m.k >= 1) { this.blast(m.p2, 60 + rand() * 60); this.missiles.splice(i, 1); }
    }
  }

  /** the bomb: a heavy torpedo off the Thrask flagship, arcing over the Dauntless and diving into its spine */
  private updateTorpedo(t: number, t0: number) {
    const T = this.torp, rand = this.rand;
    if (t0 < T_TORP && t >= T_TORP) {
      const flag = this.caps.filter(c => c.faction === 1).sort((a, b) => Math.abs(a.group.position.x) - Math.abs(b.group.position.x))[0];
      flag.group.localToWorld(T.p0.set(flag.len * 0.5, 0, 0));
      T.p2.copy(this.dauntless.position).add(_a.set(40, 60, 120));
      T.p1.copy(T.p0).lerp(T.p2, 0.45).add(_a.set(700, 1100, -300));
      T.launched = true; this.torpHead.visible = true; this.blasts.flash(T.p0, 0xd8f0ff, 160, 0.4);
    }
    if (!T.launched) return;
    const k = Math.min(1, (t - T_TORP) / (T_BREAK - T_TORP)), e = k * k * (0.4 + 0.6 * k), u = 1 - e;
    T.pos.set(0, 0, 0).addScaledVector(T.p0, u * u).addScaledVector(T.p1, 2 * u * e).addScaledVector(T.p2, e * e);
    this.torpHead.position.copy(T.pos); this.torpHead.scale.setScalar(150 + Math.sin(t * 40) * 30);
    for (let i = 0; i < 3; i++) this.smoke.emit(_v.copy(T.pos).add(_a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(18)), 26 + rand() * 14, TRAIL, t, 2.8 + rand());
    this.fire.emit(T.pos, 60, TORP, t, 0.16); this.flak.emit(T.pos, 40, FLAK_CORE, t, 0.25);
    if (t >= T_BREAK) { T.launched = false; this.torpHead.visible = false; }
  }

  /** nuclear detonation against the Dauntless: blinding core, plasma bubble, shockwave rings, a light that floods the fleets */
  private detonate(at: THREE.Vector3) {
    const N = this.nuke;
    for (const o of [N.core, N.bubble, N.ring, N.wave]) { o.visible = true; o.position.copy(at); }
    N.light.position.copy(at).add(_a.set(0, 120, -200));
    this.shake = 1.5;
  }

  private updateNuke(t: number) {
    const N = this.nuke, k = t - T_BREAK;
    if (k < 0 || !N.core.visible) return;
    if (k > 4) { for (const o of [N.core, N.bubble, N.ring, N.wave]) o.visible = false; N.light.intensity = 0; return; }
    const fade = (x: number) => Math.max(0, Math.min(1, x));
    N.core.scale.setScalar(2600 * fade(k / 0.12) + 400); N.core.material.opacity = fade(1 - k / 1.4);
    N.bubble.scale.setScalar(60 + 900 * (1 - Math.exp(-k * 2.4)));
    (N.bubble.material as THREE.MeshBasicMaterial).opacity = 0.75 * Math.pow(fade(1 - k / 2), 1.6);
    (N.bubble.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.95 - k * 0.15, 0.85 - k * 0.3);
    N.ring.scale.setScalar(80 + 4600 * (1 - Math.exp(-k * 1.05)));
    (N.ring.material as THREE.MeshBasicMaterial).opacity = 0.95 * fade(1 - k / 3.4);
    N.wave.quaternion.copy(this.camera.quaternion);
    N.wave.scale.setScalar(50 + 2800 * (1 - Math.exp(-k * 1.7)));
    (N.wave.material as THREE.MeshBasicMaterial).opacity = 0.6 * fade(1 - k / 1.8);
    N.light.intensity = k < 0.08 ? (k / 0.08) * 9000 : 9000 * Math.exp(-(k - 0.08) * 2.6);
  }

  private updateFighters(t: number, t0: number, dt: number, heat: number) {
    const rand = this.rand, mix = smooth((t - T_VOLLEY - 0.4) / 2.2);
    const counts = [0, 0];
    for (const f of this.fighters) {
      f.prev.copy(f.pos);
      _v.copy(f.slot); _v.x += t * 40;
      _w.set(f.c.x + t * 60 + Math.sin(f.w.x * t + f.ph.x) * f.r.x, f.c.y + Math.sin(f.w.y * t + f.ph.y) * f.r.y, f.c.z + Math.cos(f.w.z * t + f.ph.z) * f.r.z);
      f.pos.copy(_v).lerp(_w, mix);
      // the first shot: every Coalition fighter fires at the same instant ("when Node 0 sang, we all aimed together")
      if (f.faction === 0 && t0 < T_VOLLEY && t >= T_VOLLEY) {
        const e = this.caps.filter(c => c.faction === 1)[Math.floor(rand() * 5)];
        const to = this.hullPoint(e, new THREE.Vector3());
        this.small[0].fire(f.pos.clone(), to, 2600, 60, 2.4, 1, rand() < 0.5 ? () => this.blast(to, 60 + rand() * 50) : undefined);
        this.blasts.flash(f.pos, 0xbff4ff, 26, 0.25);
      }
      if (heat > 0.5 && (f.next -= dt) <= 0) {
        f.next = 0.25 + rand() * 0.6;
        const foes = this.fighters.filter(o => o.faction !== f.faction), o = foes[Math.floor(rand() * foes.length)];
        this.small[f.faction].fire(f.pos.clone(), o.pos.clone().add(_a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(60)), 1800, 26, 1.1, 1.4);
      }
      _a.copy(f.pos).sub(f.prev); if (_a.lengthSq() < 1e-6) _a.set(1, 0, 0);
      _m.lookAt(_w.set(0, 0, 0), _a.negate(), _s.set(0, 1, 0)); _q.setFromRotationMatrix(_m);
      const mesh = this.fighterMeshes[f.faction];
      mesh.setMatrixAt(counts[f.faction]++, _m.compose(f.pos, _q, _s.setScalar(2.2)));
    }
    for (const m of this.fighterMeshes) m.instanceMatrix.needsUpdate = true;
  }

  /** STARBREAK-2: weaving through fire, hit, the canopy blows and the pod goes up; the interceptor tumbles away. */
  private updateNyla(t: number, dt: number) {
    const g = this.nyla.group, rand = this.rand;
    g.visible = t > 13 && t < 21;
    if (!g.visible) return;
    const u = Math.min(t, T_EJECT) - 13;
    this.nylaPos.set(-900 + u * 140, 380 + Math.sin(u * 1.7) * 6, -300 + Math.sin(u * 1.1) * 10);
    if (t > T_EJECT) { const k = t - T_EJECT; this.nylaPos.x += k * 120; this.nylaPos.y -= k * k * 6; this.nylaPos.z += k * 18; }
    g.position.copy(this.nylaPos);
    // nose along +X (the model's nose is -Z), banking through the weave; a tumble after the hit
    const bank = Math.cos(u * 1.7) * 0.5, tumble = t > T_HIT ? (t - T_HIT) : 0;
    g.quaternion.setFromEuler(_e.set(tumble * 0.9, -Math.PI / 2 + tumble * 0.4, bank + tumble * 2.2));
    const thrust = t > T_HIT ? 0.2 : 1;
    this.nyla.flames.forEach((f, i) => { const b = this.nyla.baseFlame[i]; f.scale.set(b, b, b * (2 + thrust * 6) * (0.9 + rand() * 0.2)); });
    // Thrask fire streaking past her, then the hit
    if (t < T_HIT && rand() < dt * 9) {
      const from = _a.set(this.nylaPos.x + 200 + rand() * 300, this.nylaPos.y + (rand() - 0.5) * 80, this.nylaPos.z + 400 + rand() * 200).clone();
      this.small[1].fire(from, this.nylaPos.clone().add(_v.set(rand() * 40, (rand() - 0.5) * 30, (rand() - 0.5) * 30)), 900, 18, 0.9, 1.5);
    }
    if (!this.hit && t >= T_HIT) {
      this.hit = true; this.blasts.flash(this.nylaPos, 0xffffff, 40, 0.25); this.blasts.boom(this.nylaPos.clone().add(V(-3, 1, 2)), 22);
      this.onBlast?.(0.5, false); this.shake = Math.min(1.5, this.shake + 0.6);
    }
    if (t > T_HIT) {
      if (rand() < 0.5) this.smoke.emit(_v.copy(this.nylaPos).add(V(-6, 0, 0)), 1.6 + rand() * 1.4, SMOKE, t, 1.4);
      if (rand() < 0.4) this.fire.emit(_v.copy(this.nylaPos), 1.2 + rand(), FIRE, t, 0.25);
    }
    // the pod: up and away, its beacon blinking
    this.pod.visible = t >= T_EJECT;
    if (t >= T_EJECT) {
      const k = t - T_EJECT;
      if (k < dt * 1.5) { this.podPos.copy(this.nylaPos).add(V(0, 2, 0)); this.blasts.flash(this.podPos, 0xffffff, 14, 0.2); }
      this.podPos.x += dt * Math.max(25, 70 - k * 30); this.podPos.y += dt * 16; this.podPos.z -= dt * 6;
      this.pod.position.copy(this.podPos); this.pod.rotation.z += dt * 0.8;
      this.podLight.material.opacity = Math.sin(k * 12) > 0 ? 1 : 0.15;
    }
  }

  /** Shot list: each shot eases the camera between two poses. */
  private updateCamera(t: number, dt: number) {
    const cam = this.camera, look = _a;
    if (t < 5) { // the standoff: behind the Coalition line, the Thrask fleet across the gap
      const k = smooth(t / 5); lerpV(V(-2600, 1100, -4200), V(-1500, 750, -3700), k, cam.position); look.set(600 + k * 300, 100, 200);
    } else if (t < 9.6) { // above and behind the Coalition line: the Dauntless, the fighters in formation, the volley
      const k = smooth((t - 5) / 4.6); lerpV(V(-2400, 900, -3300), V(-1300, 700, -2900), k, cam.position); look.set(200 + k * 200, 0, -300);
    } else if (t < 14) { // the battle erupts: a slow orbit between the lines
      const k = (t - 9.6) / 4.4, a = -2.7 + k * 0.9; cam.position.set(Math.cos(a) * 2300, 520 - k * 160, Math.sin(a) * 650); look.set(0, 0, -100);
    } else if (t < 19.6) { // STARBREAK-2: chase her, then stay with the pod as the interceptor tumbles away with K-7
      const u = Math.min(t, T_EJECT) - 13;
      cam.position.set(-900 + u * 140 - 34, 380 + 9, -300 - 20);
      if (t > T_EJECT) { const k = smooth((t - T_EJECT) / 1.4); _w.copy(this.podPos).add(_v.set(-26, 5, -22)); cam.position.lerp(_w, k); }
      const k = smooth((t - T_EJECT) / 1.0);
      look.copy(this.nylaPos).add(_v.set(20, 0, 0)).lerp(this.podPos, t > T_EJECT ? k * 0.75 : 0);
    } else if (t < 25.2) { // the Dauntless breaks
      const k = smooth((t - 19.6) / 5.6); lerpV(V(-1600, 700, -3500), V(-900, 420, -3200), k, cam.position); look.set(0, -60, -1050);
    } else if (t < 31) { // the aftermath: the halves drift apart in fire and smoke while the fleets limp away
      const k = smooth((t - 25.2) / 5.8); lerpV(V(-2300, 250, -3600), V(-1700, 380, -3500), k, cam.position); look.set(k * 150, -40, -1050);
    } else { // pull away into the nebula
      const k = smooth((t - 31) / 5.5); lerpV(V(-1700, 380, -3500), V(-3200, 1800, -6400), k, cam.position); look.set(0, 0, -1050);
    }
    if (this.shake > 0.01) { cam.position.x += (Math.random() - 0.5) * this.shake * 14; cam.position.y += (Math.random() - 0.5) * this.shake * 14; }
    this.shake *= Math.exp(-4 * dt);
    cam.up.set(0, 1, 0); cam.lookAt(look);
    cam.fov = t >= 13 && t < 19.6 ? 58 : 50; cam.updateProjectionMatrix();
  }

  resize(aspect: number) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  /** Free the scene (the shared glow sprite, sky and environment map belong to the view and are kept). */
  dispose() { disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]); }
}

const SMOKE = new THREE.Color(0.4, 0.38, 0.4), FIRE = new THREE.Color(1, 0.55, 0.22);
const FLAK_CORE = new THREE.Color(1, 1, 0.95), FLAK = new THREE.Color(1, 0.74, 0.42), FLAK_RED = new THREE.Color(1, 0.5, 0.34), FLAK_SMOKE = new THREE.Color(0.16, 0.14, 0.16);
const TRAIL = new THREE.Color(0.62, 0.6, 0.64), TORP = new THREE.Color(0.75, 0.9, 1);
