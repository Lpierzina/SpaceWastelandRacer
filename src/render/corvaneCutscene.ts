import * as THREE from 'three';
import { softEdge } from './sceneKit';
import { greeble } from './greeble';
import { Particles } from './battle';
import { box, glowSprite, type SetPiece } from './ashfall';
import { corvaneHub, corvaneMaterials, NAVY_LIGHT, PINK, type CorvaneMaterials } from './corvane';
import { buildCapital, familyMaterials } from './capitalRegistry';
import { halcyonCourier, type CourierModel } from './courier';
import { buildShip, type ShipModel } from './shipMesh';
import { holoSignTexture, hazardTexture } from './textures';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { CIRCUIT_SCENES, storyClock } from '../data/circuitScenes';
import type { ShipKind } from '../data/racers';
import type { CutscenePlayer } from './cutscene';
import { comfort } from './comfort';

/**
 * Circuit 05's opener, "The Inquiry", in about 66 seconds (shot in 38 seconds of story time, slowed so each line can be
 * read): Corvane Station over its ocean world, the 7th Fleet at anchor with half its berths empty; the Admiralty
 * Archive, its windows going dark one day at a time; Nyla's Phantom alone on a pad under the finding; the white Halcyon
 * courier loading forty humming crates at Hangar 3 and slipping away; the annex door coming down, sealed for 99 years;
 * then the honour guard's pink Phantoms thrown off the launch catapult, and the race gates lighting up with Nyla in
 * front. Captions are DOM (ui/cutsceneUi.ts).
 */

const LENGTH = CIRCUIT_SCENES.c5.length;
/** the scene's own clock (see `beats` in data/circuitScenes.ts): the shots below are timed in it, to STORY_END */
const CLOCK = storyClock(CIRCUIT_SCENES.c5.beats), STORY_END = CLOCK(LENGTH);
/** when each shot starts */
const SHOT = { berths: 4.6, archive: 9.2, pad: 14.0, courier: 18.4, annex: 23.2, catapult: 28.0, gates: 33.6 };
const T_LOAD = 18.8, T_LAUNCH = 21.4, T_DOOR = 24.0, T_SHUT = 25.4, T_CAT = 28.5, T_GATES = 33.8, T_RACE = 33.8;
/** the fleet's berths run along +X; the archive and Hangar 3 hang below the hub on either side */
const BERTH = new THREE.Vector3(1400, 250, -700), BERTH_STEP = 420, BERTHS = 6;
const ARCH = new THREE.Vector3(-1100, -380, 500), ANNEX = ARCH.clone().add(new THREE.Vector3(300, 10, 0));
const PAD = ARCH.clone().add(new THREE.Vector3(-60, -95, 300));
const HANG = new THREE.Vector3(1000, -320, 700), DOCK = HANG.clone().add(new THREE.Vector3(0, -12, 175));
const CAT_Y = 260, CAT_Z0 = 900, CAT_Z1 = 2500;
const GATES = [2700, 2960, 3220, 3480, 3740, 4000, 4260, 4520];
const RACE_Z = 3250, RACE_V = 390;
const GUARD = ['#ff5fa2', '#ffa8d8', '#ff7fc8', '#ff4f9a', '#ffb6dd'];
const RACERS: { kind: ShipKind; livery?: string; x: number; y: number; lag: number }[] = [
  { kind: 'phantom', x: 4, y: 6, lag: 0 }, { kind: 'phantom', livery: '#ff5fa2', x: -28, y: -10, lag: -90 },
  { kind: 'scrap', x: 30, y: 14, lag: -160 }, { kind: 'phantom', livery: '#ffa8d8', x: -12, y: 24, lag: -230 }, { kind: 'drone', x: 24, y: -18, lag: -300 },
];

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const GOLD = new THREE.Color(0xffd890), PINKC = new THREE.Color(PINK);

const banner = (text: string, color: string, w: number, h: number) =>
  new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: holoSignTexture(text, color), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));

interface Racer { model: ShipModel; x: number; y: number; lag: number }
interface Guard { model: ShipModel; x: number; y: number; at: number }

export class CorvaneCutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 40000);
  readonly length = LENGTH;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  /** the annex door slamming home (0..1 loudness) */
  onClang: ((volume: number) => void) | null = null;
  time = 0;
  /** story time: `time` slowed by CLOCK; everything in the scene moves on it */
  private st = 0;
  private rand = rng(5150);
  private mats: CorvaneMaterials;
  private hub: SetPiece;
  private berthLights: { sp: THREE.Sprite; ph: number }[] = [];
  private windows: THREE.Sprite[] = [];
  private spot: THREE.Mesh; private finding: THREE.Mesh;
  private courier: CourierModel; private courierVel = 0; private crates = new THREE.Group();
  private door: THREE.Mesh; private lockLights: THREE.Sprite[] = []; private sealed: THREE.Mesh; private proprietary: THREE.Mesh; private slammed = false;
  private coils: THREE.Sprite[] = [];
  private guard: Guard[] = []; private launched = new Set<Guard>();
  private gates: { mat: THREE.MeshBasicMaterial; beacons: THREE.Sprite[]; flash: THREE.Sprite; lit: boolean; at: number; g: THREE.Group }[] = [];
  private racers: Racer[] = [];
  private trails: Particles;

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', rand = this.rand, scene = this.scene;
    scene.background = sky; scene.environment = null;
    scene.fog = new THREE.FogExp2(0x0a1226, 0.00007);
    scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x081428, 1.15));
    const key = new THREE.DirectionalLight(0xf2f6ff, 2.6); key.position.set(0.45, 0.55, 0.7).normalize().multiplyScalar(1000); scene.add(key);
    const rim = new THREE.DirectionalLight(0xff8fd0, 1.0); rim.position.set(-0.75, 0.32, -0.58).normalize().multiplyScalar(1000); scene.add(rim);
    const mats = this.mats = corvaneMaterials(env);
    this.trails = new Particles(low ? 900 : 1800, glow, true, 0.4);
    scene.add(this.trails.points);

    this.hub = corvaneHub(mats, glow, rand, low); scene.add(this.hub.group);
    this.buildBerths(quality);
    this.buildArchive();
    this.spot = this.buildPad();
    this.finding = banner('FINDING · STARBREAK-2 FIRED FIRST', '#ff5a5a', 150, 29); this.finding.position.copy(PAD).add(V(0, 62, -30)); scene.add(this.finding);
    this.buildHangar();
    this.courier = halcyonCourier(glow, env); this.courier.group.position.copy(DOCK); scene.add(this.courier.group);
    this.door = this.buildAnnex();
    this.sealed = banner('SEALED · 99 YEARS', '#ff4040', 120, 23); this.sealed.position.copy(ANNEX).add(V(0, 26, 82)); scene.add(this.sealed);
    this.proprietary = banner('NODE 0 · PROPRIETARY', '#f0d890', 110, 21); this.proprietary.position.copy(ANNEX).add(V(0, -30, 82)); scene.add(this.proprietary);
    this.buildCatapult();
    this.buildGates();
    GUARD.forEach((c, i) => {
      const model = buildShip('phantom', glow, env, c); model.group.scale.setScalar(3); model.group.visible = false; scene.add(model.group);
      this.guard.push({ model, x: (i % 2 ? 1 : -1) * (8 + i * 6), y: CAT_Y + (i % 3 - 1) * 10, at: T_CAT + i * 0.55 });
    });
    for (const r of RACERS) {
      const model = buildShip(r.kind, glow, env, r.livery); model.group.scale.setScalar(4); model.group.visible = false; scene.add(model.group);
      this.racers.push({ model, x: r.x, y: r.y + CAT_Y, lag: r.lag });
    }
    // traffic lights and dust round the anchorage
    const dust: number[] = [];
    for (let i = 0; i < (low ? 1200 : 2400); i++) dust.push((rand() - 0.5) * 7000, (rand() - 0.5) * 2600, (rand() - 0.3) * 7000);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dust, 3));
    scene.add(new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xbfd4ff, size: 2, map: glow, transparent: true, opacity: 0.55, depthWrite: false })));
    this.shoot(0);
  }

  get done() { return this.time >= LENGTH; }

  /** The fleet at anchor: six berths along a spine, every other one empty, its clamps open and blinking red. */
  private buildBerths(quality: 'low' | 'medium' | 'high') {
    const g = new THREE.Group(), rand = this.rand, cm = familyMaterials('coalition'), low = quality === 'low';
    const len = (BERTHS - 1) * BERTH_STEP + 400;
    g.add(box(len, 26, 26, this.mats.panel, BERTH.x + len / 2 - 200, BERTH.y - 120, BERTH.z));
    for (let i = 0; i < BERTHS; i++) {
      const x = BERTH.x + i * BERTH_STEP, full = i % 2 === 0;
      for (const side of [-1, 1]) {
        const arm = box(14, 120, 14, this.mats.dark, x + side * 60, BERTH.y - 60, BERTH.z); g.add(arm);
        const l = glowSprite(this.glow, full ? NAVY_LIGHT : 0xff3030, 26); l.position.set(x + side * 60, BERTH.y, BERTH.z + 10); g.add(l);
        this.berthLights.push({ sp: l, ph: full ? -1 : rand() * 6 });
      }
      if (full && !(low && i === 4)) {
        const ship = buildCapital('coalition.frigate', { glow: this.glow, rand, quality, length: 330, materials: cm }); // the fleet's frigates, at anchor
        ship.group.position.set(x, BERTH.y + 20, BERTH.z); ship.group.rotation.y = Math.PI / 2; g.add(ship.group);
      } else {
        const tag = banner('VACANT', '#ff5050', 80, 15); tag.position.set(x, BERTH.y - 20, BERTH.z + 40); g.add(tag);
      }
    }
    this.scene.add(g);
  }

  /** The Admiralty Archive: a long slab on a girder below the hub, twelve lit windows across its face. */
  private buildArchive() {
    const g = new THREE.Group(); g.position.copy(ARCH);
    g.add(box(420, 190, 220, this.mats.hull), box(440, 14, 240, this.mats.dark, 0, 100, 0), box(440, 14, 240, this.mats.dark, 0, -100, 0));
    g.add(box(30, 700, 30, this.mats.dark, 120, 440, -60));
    for (let i = 0; i < 12; i++) {
      const w = glowSprite(this.glow, 0xffd0e8, 30, 0.95); w.position.set(-176 + i * 32, 10, 114); g.add(w); this.windows.push(w);
      g.add(box(20, 30, 2, this.mats.dark, -176 + i * 32, 10, 111));
    }
    const sign = banner('ADMIRALTY ARCHIVE', '#9fd8ff', 220, 42); sign.position.set(0, 62, 113); g.add(sign);
    g.add(greeble(g, { count: 320, size: 4.5, seed: 12, lights: 0.14 }));
    this.scene.add(g);
  }

  /** A landing pad off the archive: Nyla's Phantom, alone under a spotlight. */
  private buildPad() {
    const g = new THREE.Group(); g.position.copy(PAD);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(34, 37, 5, 40), this.mats.panel); disc.position.y = -9; g.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(35, 1.1, 6, 48), this.mats.pink); rim.rotation.x = Math.PI / 2; rim.position.y = -6.5; g.add(rim);
    g.add(box(12, 12, 140, this.mats.dark, -20, -9, -100));
    const nyla = buildShip('phantom', this.glow, this.env); nyla.group.scale.setScalar(4.5); nyla.group.rotation.y = 0.6; g.add(nyla.group);
    for (const f of nyla.flames) f.visible = false;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(38, 150, 48, 1, true), softEdge(new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 'beam'));
    cone.position.y = 66; g.add(cone);
    g.add(greeble(g, { count: 320, size: 4.5, seed: 8, lights: 0.14 }));
    this.scene.add(g);
    return cone;
  }

  /** Hangar 3: a box with its mouth open toward the dock; crates wait inside to be carried out. */
  private buildHangar() {
    const g = new THREE.Group(); g.position.copy(HANG);
    g.add(box(280, 20, 200, this.mats.hull, 0, 80, 0), box(280, 20, 200, this.mats.hull, 0, -80, 0), box(20, 180, 200, this.mats.hull, -140, 0, 0), box(20, 180, 200, this.mats.hull, 140, 0, 0), box(280, 180, 20, this.mats.dark, 0, 0, -100));
    for (const x of [-120, 120]) for (const y of [-68, 68]) { const l = glowSprite(this.glow, 0xffc070, 22); l.position.set(x, y, 104); g.add(l); }
    const sign = banner('HANGAR 3', '#ffb070', 120, 23); sign.position.set(0, 106, 104); g.add(sign);
    g.add(greeble(g, { count: 320, size: 4.5, seed: 11, lights: 0.14 }));
    this.scene.add(g);
    const crate = new THREE.MeshStandardMaterial({ color: 0x2e3034, roughness: 0.45, metalness: 0.85 });
    for (let i = 0; i < 8; i++) {
      const c = box(13, 10, 11, crate, (i % 4) * 16 - 24, -60, (i < 4 ? -6 : 8) + 40);
      const s = glowSprite(this.glow, 0x3ff0ff, 16, 0.6); s.position.set(0, 1, 0); c.add(s);
      this.crates.add(c);
    }
    this.crates.position.copy(HANG); this.scene.add(this.crates);
  }

  /** The annex off the archive's end, and its door, which starts high and open. */
  private buildAnnex() {
    const g = new THREE.Group(); g.position.copy(ANNEX);
    g.add(box(30, 150, 160, this.mats.hull, -60, 0, 0), box(30, 150, 160, this.mats.hull, 60, 0, 0), box(150, 26, 160, this.mats.hull, 0, 62, 0), box(150, 20, 160, this.mats.hull, 0, -65, 0), box(100, 110, 10, this.mats.dark, 0, -2, -40));
    const inside = glowSprite(this.glow, 0x7cc4ff, 90, 0.5); inside.position.set(0, 0, 0); g.add(inside);
    for (const x of [-52, 52]) { const l = glowSprite(this.glow, 0xff2020, 18, 0); l.position.set(x, 50, 84); g.add(l); this.lockLights.push(l); }
    g.add(greeble(g, { count: 320, size: 4.5, seed: 10, lights: 0.14 }));
    this.scene.add(g);
    const stripes = hazardTexture(); stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping; stripes.repeat.set(4, 4);
    const door = box(96, 106, 8, new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6, metalness: 0.5 })); door.position.copy(ANNEX).add(V(0, 108, 74)); this.scene.add(door);
    return door;
  }

  /** The launch catapult: coil rings with chasing pink lights, and rails. */
  private buildCatapult() {
    const g = new THREE.Group();
    for (let z = CAT_Z0, i = 0; z <= CAT_Z1; z += 80, i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(46, 3, 6, 32), i % 2 ? this.mats.pink : this.mats.panel); ring.position.set(0, CAT_Y, z); g.add(ring);
      for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, l = glowSprite(this.glow, PINK, 16, 0.3); l.position.set(Math.cos(a) * 46, CAT_Y + Math.sin(a) * 46, z); g.add(l); this.coils.push(l); }
    }
    for (const x of [-30, 30]) g.add(box(6, 6, CAT_Z1 - CAT_Z0, this.mats.dark, x, CAT_Y - 48, (CAT_Z0 + CAT_Z1) / 2));
    g.add(box(8, 300, 8, this.mats.dark, 0, CAT_Y - 200, CAT_Z0));
    g.add(greeble(g, { count: 320, size: 4.5, seed: 13, lights: 0.14 }));
    this.scene.add(g);
  }

  /** Race gates beyond the catapult, dark until Race Control lights them. */
  private buildGates() {
    const geo = new THREE.TorusGeometry(70, 2.6, 8, 64), strut = new THREE.BoxGeometry(5, 5, 22);
    GATES.forEach((z, i) => {
      const g = new THREE.Group(); g.position.set(0, CAT_Y, z);
      const mat = new THREE.MeshBasicMaterial({ color: 0x1a2036 }); g.add(new THREE.Mesh(geo, mat));
      const beacons: THREE.Sprite[] = [];
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2, s = new THREE.Mesh(strut, this.mats.dark); s.position.set(Math.cos(a) * 74, Math.sin(a) * 74, 0); g.add(s);
        const b = glowSprite(this.glow, PINK, 26, 0); b.position.set(Math.cos(a) * 74, Math.sin(a) * 74, 6); g.add(b); beacons.push(b);
      }
      const flash = glowSprite(this.glow, 0xffc8e8, 300, 0); g.add(flash);
      g.visible = false; this.scene.add(g);
      this.gates.push({ mat, beacons, flash, lit: false, at: T_GATES + i * 0.2, g });
    });
  }

  /** Place the camera for time t: one move per shot. */
  private shoot(t: number) {
    const cam = this.camera;
    let k: number;
    if (t < SHOT.berths) { k = smooth(t / SHOT.berths); _v.set(-2600, 900, 3300).lerp(V(-1900, 600, 2500), k); _w.set(0, 40, 0); }
    else if (t < SHOT.archive) { k = (t - SHOT.berths) / (SHOT.archive - SHOT.berths); _v.set(BERTH.x - 300 + k * 1900, BERTH.y + 170, BERTH.z + 560); _w.set(_v.x + 360, BERTH.y - 10, BERTH.z); }
    else if (t < SHOT.pad) { k = smooth((t - SHOT.archive) / (SHOT.pad - SHOT.archive)); _v.copy(ARCH).add(V(260, 80, 900)).lerp(_a.copy(ARCH).add(V(90, 20, 560)), k); _w.copy(ARCH).add(V(0, 10, 0)); }
    else if (t < SHOT.courier) { k = smooth((t - SHOT.pad) / (SHOT.courier - SHOT.pad)); _v.copy(PAD).add(V(-95, 22, 115)).lerp(_a.copy(PAD).add(V(40, 14, 125)), k); _w.copy(PAD).add(V(0, 20, 0)); }
    else if (t < SHOT.annex) {
      k = smooth((t - SHOT.courier) / (SHOT.annex - SHOT.courier));
      _v.copy(DOCK).add(V(-300, 70, 360)).lerp(_a.copy(DOCK).add(V(-180, 40, 300)), k);
      _w.copy(DOCK).add(V(0, -10, 0)).lerp(this.courier.group.position, smooth((t - T_LAUNCH) / 1.2));
    }
    else if (t < SHOT.catapult) { k = smooth((t - SHOT.annex) / (SHOT.catapult - SHOT.annex)); _v.copy(ANNEX).add(V(-50, 10, 330)).lerp(_a.copy(ANNEX).add(V(0, 0, 250)), k); _w.copy(ANNEX).add(V(0, 0, 60)); }
    else if (t < SHOT.gates) {
      // beside the catapult's rings, panning as the honour guard's Phantoms streak past one by one
      k = smooth((t - SHOT.catapult) / (SHOT.gates - SHOT.catapult));
      _v.set(150, CAT_Y + 60, CAT_Z0 + 480).lerp(V(120, CAT_Y + 34, CAT_Z0 + 900), k);
      _w.set(0, CAT_Y, CAT_Z0 + 40).lerp(V(0, CAT_Y + 4, CAT_Z1), k);
    }
    else { k = smooth((t - SHOT.gates) / (STORY_END - SHOT.gates)); _v.set(70, CAT_Y + 30, 4900).lerp(V(92, CAT_Y + 36, 4960), k); _w.set(0, CAT_Y, 3000).lerp(V(0, CAT_Y - 4, 4300), smooth((t - SHOT.gates) / 4.2)); }
    cam.position.copy(_v);
    cam.lookAt(_w);
  }

  update(dt: number, viewH: number) {
    this.time += dt; const t = CLOCK(this.time); dt = t - this.st; this.st = t;
    this.hub.update(t, dt);
    for (const b of this.berthLights) b.sp.material.opacity = b.ph < 0 ? 0.9 : (Math.sin(t * 4 + b.ph) > 0 ? 1 : 0.15);
    // twelve days: the archive's windows go dark one by one
    const dark = t < SHOT.archive ? 0 : Math.floor((t - SHOT.archive - 0.6) / 0.33);
    this.windows.forEach((w, i) => { w.material.opacity = i < dark ? 0.06 : 0.95; });
    (this.spot.material as THREE.MeshBasicMaterial).opacity = 0.1 + 0.03 * Math.sin(t * 2.2);
    const fm = this.finding.material as THREE.MeshBasicMaterial;
    fm.opacity = t < SHOT.pad + 0.6 ? 0 : Math.min(1, (t - SHOT.pad - 0.6) * 2) * (Math.sin(t * 9) > -0.8 ? 1 : 0.5);
    this.updateCourier(t, dt);
    this.updateAnnex(t);
    this.updateCatapult(t);
    this.updateGates(t, dt);
    this.trails.update(t, viewH);
    this.shoot(t);
  }

  /** Crates float out of the hangar into the courier's cradle, then it leaves with its lights off. */
  private updateCourier(t: number, dt: number) {
    const c = this.courier, g = c.group;
    const u = smooth((t - T_LOAD) / (T_LAUNCH - T_LOAD - 0.4));
    this.crates.visible = t < T_LAUNCH - 0.3;
    this.crates.position.copy(HANG).lerp(_a.copy(DOCK).add(V(0, 40, -40)), u);
    c.cargo.visible = t >= T_LAUNCH - 0.3;
    c.crateGlows.forEach((s, i) => { s.material.opacity = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(t * 5 + i * 1.7)); });
    g.visible = t < SHOT.annex;
    let thrust = 0.2;
    if (t >= T_LAUNCH && g.visible) {
      const w = t - T_LAUNCH;
      this.courierVel = w < 1.2 ? 12 + w * 30 : 48 + (w - 1.2) ** 2 * 300;
      thrust = w < 1.2 ? 0.5 : 1;
      _v.copy(X).lerp(_a.set(0.8, 0.3, 0.5).normalize(), smooth(w / 2.5)).normalize();
      g.position.addScaledVector(_v, this.courierVel * dt);
      g.quaternion.setFromUnitVectors(X, _v);
      if (w > 0.8) for (const f of c.glows) this.trails.emit(f.getWorldPosition(_w), 10, GOLD, t, 0.9);
    }
    c.flames.forEach(f => { f.scale.set((4 + thrust * 30) * (0.9 + this.rand() * 0.2), 4, 4); });
    c.glows.forEach(s => s.scale.setScalar(10 + thrust * 16));
  }

  /** The annex door comes down; red locks; the stencils light. */
  private updateAnnex(t: number) {
    const k = smooth((t - T_DOOR) / (T_SHUT - T_DOOR));
    this.door.position.y = ANNEX.y + 108 - k * 110;
    if (t >= T_SHUT && !this.slammed) { this.slammed = true; this.onClang?.(1); }
    for (const l of this.lockLights) l.material.opacity = t >= T_SHUT ? (Math.sin(t * 5) > -0.3 ? 1 : 0.4) : 0;
    (this.sealed.material as THREE.MeshBasicMaterial).opacity = t < T_SHUT + 0.3 ? 0 : Math.min(1, (t - T_SHUT - 0.3) * 3);
    (this.proprietary.material as THREE.MeshBasicMaterial).opacity = t < T_SHUT + 1.2 ? 0 : Math.min(1, (t - T_SHUT - 1.2) * 2);
  }

  /** Coil lights chase down the catapult; the honour guard is thrown off it one by one. */
  private updateCatapult(t: number) {
    const per = 4, chase = (t * 18) % ((CAT_Z1 - CAT_Z0) / 80 + 1);
    this.coils.forEach((l, i) => { const ring = Math.floor(i / per); l.material.opacity = Math.abs(ring - chase) < 1.5 ? 1 : 0.25; });
    for (const gd of this.guard) {
      const u = t - gd.at, g = gd.model.group;
      g.visible = u > 0 && t < SHOT.gates;
      if (!g.visible) continue;
      if (!this.launched.has(gd)) { this.launched.add(gd); this.onBlast?.(0.25, false); }
      g.position.set(gd.x, gd.y, CAT_Z0 + 60 + 80 * u + 300 * u * u);
      g.rotation.set(0, Math.PI, Math.sin(u * 3) * 0.1);
      gd.model.flames.forEach((f, i) => { const b = gd.model.baseFlame[i]; f.scale.set(b, b, b * 9 * (0.9 + this.rand() * 0.2)); });
      for (const s of gd.model.glows) this.trails.emit(s.getWorldPosition(_w), 5, PINKC, t, 0.5);
    }
  }

  /** Race Control lights the gates; the grid comes through with Nyla in front. */
  private updateGates(t: number, dt: number) {
    const show = t >= SHOT.gates;
    for (const g of this.gates) {
      g.g.visible = show;
      if (!show) continue;
      if (!g.lit && t >= g.at) { g.lit = true; g.mat.color.setHex(0xff7fc8); g.flash.material.opacity = comfort.flash; }
      g.flash.material.opacity = Math.max(0, g.flash.material.opacity - dt * 2.5);
      for (const b of g.beacons) b.material.opacity = g.lit ? (Math.sin(t * 6 + g.at * 3) > -0.2 ? 1 : 0.4) : 0;
    }
    for (const r of this.racers) {
      const u = t - T_RACE, g = r.model.group;
      g.visible = u > 0;
      if (!g.visible) continue;
      g.position.set(r.x + Math.sin(u * 2 + r.lag) * 4, r.y + Math.sin(u * 1.6 + r.lag) * 3, RACE_Z + r.lag + u * RACE_V);
      g.rotation.set(0, Math.PI, Math.sin(u * 2 + r.lag) * 0.25);
      r.model.flames.forEach((f, i) => { const b = r.model.baseFlame[i]; f.scale.set(b, b, b * 8 * (0.9 + this.rand() * 0.2)); });
      for (const s of r.model.glows) this.trails.emit(s.getWorldPosition(_w), 4, r.model.engineColor, t, 0.4);
    }
  }

  dispose() {
    disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]);
  }
}
