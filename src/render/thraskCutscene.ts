import * as THREE from 'three';
import { lens } from './openerKit';
import { Particles } from './battle';
import { box, glowSprite } from './ashfall';
import { thraskMaterials, CLAN, AMBER, type ThraskMaterials } from './thrask';
import { buildCapital, familyMaterials, type BuiltCapital } from './capitalRegistry';
import { halcyonCourier, type CourierModel } from './courier';
import { buildShip, type ShipModel } from './shipMesh';
import { holoSignTexture } from './textures';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { CIRCUIT_SCENES, storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { comfort } from './comfort';

/**
 * Circuit 06's opener, "Heavy Iron", in about 77 seconds (shot in 42 seconds of story time, slowed so each line can be
 * read): Grokk's world and where it sat in the war. Thrask Minor from high up, its air thick enough to crush a hull;
 * the Clan Marr yards, haulers on the slipways under welding light; a grey convoy of drafted haulers leaving for a
 * Hegemony warship; a young Grokk alone in his green tug, guns flashing far off; three days of towing lifeboats out of
 * the wreck (blue ones and red ones on the same line); the Hall of Names, the admiral's statue and the inquiry's
 * finding; the Halcyon courier loading crates into a Hegemony hull under a sealed appendix; then the locals racing
 * through the clan's green gates, shoving each other. Captions are DOM (ui/cutsceneUi.ts).
 */

const LENGTH = CIRCUIT_SCENES.c6.length;
/** the scene's own clock (see `beats` in data/circuitScenes.ts): the shots below are timed in it, to STORY_END */
const CLOCK = storyClock(CIRCUIT_SCENES.c6.beats), STORY_END = CLOCK(LENGTH);
/** when each shot starts */
const SHOT = { yards: 4.6, slip: 9.2, muster: 13.8, wait: 18.4, tow: 23.0, hall: 27.6, broker: 32.2, race: 37.0 };
const T_CONVOY = 14.2, T_GATES = 37.2;
/** the yards: five slipways side by side along X, each running along Z */
const SLIPS = [-900, -450, 0, 450, 900], SLIP_LEN = 520;
const MUSTER = new THREE.Vector3(0, 520, -2900);
const WAIT = new THREE.Vector3(3200, 400, -600);
const TOW = new THREE.Vector3(-3200, 200, 800), TOW_V = 34;
const HALL = new THREE.Vector3(0, -700, 3000);
const BROKER = new THREE.Vector3(3600, -200, 3000);
const RX = -5200, RY = 0, GATES = [400, 660, 920, 1180, 1440, 1700, 1960, 2220], RACE_Z = 900, RACE_V = 330;
/** the locals: Grokk in his own colours, then the clans' haulers in theirs */
const RACERS: { livery?: string; x: number; y: number; lag: number }[] = [
  { x: 0, y: 0, lag: 0 }, { livery: '#8c8c7c', x: 26, y: 8, lag: -40 }, { livery: '#9a2a5a', x: -30, y: -6, lag: -95 },
  { livery: '#f0d030', x: 10, y: 26, lag: -150 }, { livery: '#d07a3a', x: -14, y: -26, lag: -210 }, { livery: '#6a92a8', x: 32, y: -16, lag: -270 },
];
/** pairs that lean into each other, and when */
const SHOVES: { a: number; b: number; at: number }[] = [{ a: 1, b: 0, at: 38.6 }, { a: 4, b: 2, at: 39.6 }, { a: 3, b: 5, at: 40.6 }];

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3();
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SPARK = new THREE.Color(0xffe0a0), CLANC = new THREE.Color(CLAN), BLUE = new THREE.Color(0x6fb8ff), RED = new THREE.Color(0xff4a3a);

const banner = (text: string, color: string, w: number, h: number) =>
  new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: holoSignTexture(text, color), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
const fade = (m: THREE.Mesh, o: number) => { (m.material as THREE.MeshBasicMaterial).opacity = o; };

interface Gantry { g: THREE.Group; z0: number; ph: number; torch: THREE.Sprite }
interface Convoy { model: ShipModel; off: THREE.Vector3; at: number }
interface Lifeboat { g: THREE.Group; light: THREE.Sprite; blue: boolean; ph: number }

export class ThraskCutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 40000);
  readonly length = LENGTH;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  /** two haulers trading paint (0..1 loudness) */
  onClang: ((volume: number) => void) | null = null;
  time = 0;
  /** story time: `time` slowed by CLOCK; everything in the scene moves on it */
  private st = 0;
  private rand = rng(6310);
  private mats: ThraskMaterials;
  private sparks: Particles;
  private gantries: Gantry[] = [];
  private yardLights: { sp: THREE.Sprite; ph: number }[] = [];
  private warship: BuiltCapital; private broker: BuiltCapital;
  private convoy: Convoy[] = [];
  private grokk: ShipModel; private tug: ShipModel;
  private flashes: { sp: THREE.Sprite; at: number; size: number }[] = [];
  private boats: Lifeboat[] = []; private cable: THREE.LineSegments;
  private wreck: { m: THREE.Mesh; spin: THREE.Vector3 }[] = [];
  private finding: THREE.Mesh; private statueEye: THREE.Sprite;
  private courier: CourierModel; private crates = new THREE.Group(); private appendix: THREE.Mesh; private fireControl: THREE.Mesh;
  private gates: { mat: THREE.MeshBasicMaterial; beacons: THREE.Sprite[]; flash: THREE.Sprite; lit: boolean; at: number; g: THREE.Group }[] = [];
  private racers: ShipModel[] = []; private shoved = new Set<number>();

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', rand = this.rand, scene = this.scene;
    scene.background = sky; scene.environment = null;
    scene.fog = new THREE.FogExp2(0x3a2616, 0.00008);
    scene.add(new THREE.HemisphereLight(0xffe2b8, 0x2a1408, 1.2));
    const key = new THREE.DirectionalLight(0xffe6c0, 2.5); key.position.set(0.4, 0.7, 0.6).normalize().multiplyScalar(1000); scene.add(key);
    const rim = new THREE.DirectionalLight(0xc8f07a, 0.8); rim.position.set(-0.7, 0.2, -0.6).normalize().multiplyScalar(1000); scene.add(rim);
    this.mats = thraskMaterials(env);
    this.sparks = new Particles(low ? 1200 : 2400, glow, true, 0.6);
    scene.add(this.sparks.points);

    this.buildYards(low);
    // during the war: a Hegemony dreadnought takes the drafted haulers; a battery cruiser takes Halcyon's crates
    const cm = familyMaterials('thrask');
    this.warship = buildCapital('thrask.dreadnought', { glow, rand, quality, length: 1500, materials: cm });
    this.warship.group.position.copy(MUSTER); this.warship.group.rotation.y = 0.35; scene.add(this.warship.group);
    for (let i = 0; i < (low ? 4 : 7); i++) {
      const model = buildShip('hauler', glow, env, i % 3 ? '#6e6a66' : '#585450'); model.group.scale.setScalar(5); scene.add(model.group);
      this.convoy.push({ model, off: V((i % 3 - 1) * 70, (i % 2) * 40 - 20, i * 55), at: T_CONVOY + i * 0.35 });
    }
    this.grokk = buildShip('hauler', glow, env); this.grokk.group.scale.setScalar(5); scene.add(this.grokk.group);
    for (let i = 0; i < 9; i++) {
      const sp = glowSprite(glow, i % 2 ? 0xff6a3a : 0xbfe0ff, 1, 0); sp.position.copy(WAIT).add(V((rand() - 0.5) * 7000, (rand() - 0.3) * 1800, -5000 - rand() * 4000));
      scene.add(sp); this.flashes.push({ sp, at: SHOT.wait + 0.4 + i * 0.5 + rand() * 0.3, size: 500 + rand() * 900 });
    }
    this.tug = buildShip('hauler', glow, env); this.tug.group.scale.setScalar(5); scene.add(this.tug.group);
    this.cable = this.buildTow(low);
    this.finding = this.buildHall(low);
    this.statueEye = glowSprite(glow, AMBER, 30, 0.8); this.statueEye.position.copy(HALL).add(V(0, 250, -120)); scene.add(this.statueEye);
    this.broker = buildCapital('thrask.cruiser', { glow, rand, quality, length: 1300, materials: cm });
    this.broker.group.position.copy(BROKER); this.broker.group.rotation.y = -0.2; scene.add(this.broker.group);
    this.courier = halcyonCourier(glow, env); this.courier.group.position.copy(BROKER).add(V(40, -190, 220)); this.courier.group.rotation.y = -0.2; scene.add(this.courier.group);
    this.buildCrates();
    this.fireControl = banner('FIRE CONTROL · HALCYON', '#3ff0ff', 260, 50); this.fireControl.position.copy(BROKER).add(V(-40, 40, 300)); scene.add(this.fireControl);
    this.appendix = banner('APPENDIX 4 · SEALED', '#ff4040', 240, 46); this.appendix.position.copy(BROKER).add(V(-40, -40, 310)); scene.add(this.appendix);
    this.buildGates();
    for (const r of RACERS) {
      const model = buildShip('hauler', glow, env, r.livery); model.group.scale.setScalar(4); model.group.visible = false; scene.add(model.group);
      this.racers.push(model);
    }
    // dust and grit hanging in the heavy air
    const dust: number[] = [];
    for (let i = 0; i < (low ? 1400 : 2800); i++) dust.push((rand() - 0.5) * 14000, (rand() - 0.5) * 3000, (rand() - 0.5) * 9000);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dust, 3));
    scene.add(new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xe0b080, size: 3, map: glow, transparent: true, opacity: 0.5, depthWrite: false })));
    this.shoot(0);
  }

  get done() { return this.time >= LENGTH; }

  /** The Clan Marr yards: five slipways on a deck, a hauler on each, gantries riding the rails with a welder apiece. */
  private buildYards(low: boolean) {
    const g = new THREE.Group(), m = this.mats;
    g.add(box(2400, 40, SLIP_LEN + 300, m.iron, 0, -120, 0));
    g.add(box(2400, 14, 30, m.hazard, 0, -94, SLIP_LEN / 2 + 150));
    SLIPS.forEach((x, i) => {
      g.add(box(150, 20, SLIP_LEN, m.dark, x, -92, 0));
      for (const side of [-1, 1]) {
        g.add(box(16, 16, SLIP_LEN, m.rust, x + side * 110, 60, 0));
        for (const z of [-SLIP_LEN / 2, 0, SLIP_LEN / 2]) g.add(box(14, 180, 14, m.dark, x + side * 110, -20, z));
        for (const z of [-SLIP_LEN / 2, SLIP_LEN / 2]) {
          const l = glowSprite(this.glow, i % 2 ? CLAN : AMBER, 26); l.position.set(x + side * 110, 74, z); g.add(l);
          this.yardLights.push({ sp: l, ph: this.rand() * 6 });
        }
      }
      // the hull on the slip, nose out to the open end; the middle one is half-plated
      if (!(low && i % 2)) {
        const ship = buildShip('hauler', this.glow, this.env, i === 2 ? undefined : ['#6e6a66', '#8a7a60', undefined, '#5a6a4a', '#7a6a5a'][i]);
        ship.group.scale.setScalar(11); ship.group.position.set(x, -30, 0); ship.group.rotation.y = Math.PI;
        for (const f of ship.flames) f.visible = false;
        for (const s of ship.glows) s.visible = false;
        g.add(ship.group);
      }
      const gan = new THREE.Group(); gan.position.set(x, 60, 0);
      gan.add(box(240, 18, 22, m.hazard), box(20, 30, 30, m.dark, 0, -20, 0), box(4, 60, 4, m.dark, 0, -55, 0));
      const torch = glowSprite(this.glow, 0xfff0c0, 30, 0); torch.position.set(0, -86, 0); gan.add(torch);
      g.add(gan); this.gantries.push({ g: gan, z0: 0, ph: i * 1.3, torch });
    });
    const sign = banner('CLAN MARR YARDS', '#b5d45a', 520, 100); sign.position.set(0, 230, SLIP_LEN / 2 + 120); g.add(sign);
    g.add(box(14, 260, 14, m.dark, -250, 110, SLIP_LEN / 2 + 110), box(14, 260, 14, m.dark, 250, 110, SLIP_LEN / 2 + 110));
    this.scene.add(g);
  }

  /** The tow: six lifeboats on a line behind Grokk's tug, blue and red, and the wreck they came out of. */
  private buildTow(low: boolean) {
    const pod = new THREE.CapsuleGeometry(7, 16, 4, 10); pod.rotateZ(Math.PI / 2);
    const white = new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.5, metalness: 0.4, envMap: this.env, envMapIntensity: 0.5 });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(), blue = i % 2 === 0;
      g.add(new THREE.Mesh(pod, white));
      const band = box(6, 15.5, 15.5, new THREE.MeshBasicMaterial({ color: blue ? 0x4f9cff : 0xd83a2a })); g.add(band);
      const light = glowSprite(this.glow, blue ? 0x6fb8ff : 0xff4a3a, 22, 0.9); light.position.set(0, 10, 0); g.add(light);
      g.scale.setScalar(1.6); this.scene.add(g);
      this.boats.push({ g, light, blue, ph: this.rand() * 6 });
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 2 * 3), 3));
    const cable = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xc8f07a, transparent: true, opacity: 0.85 }));
    cable.frustumCulled = false; this.scene.add(cable);
    const rand = this.rand, m = this.mats;
    for (let i = 0; i < (low ? 30 : 60); i++) {
      const s = 10 + rand() * 50, piece = box(s * (1 + rand()), s * 0.3, s * (0.5 + rand()), rand() < 0.5 ? m.rust : m.dark);
      piece.position.copy(TOW).add(V((rand() - 0.2) * 1600, (rand() - 0.5) * 600, -200 - rand() * 900));
      piece.rotation.set(rand() * 6, rand() * 6, rand() * 6); this.scene.add(piece);
      this.wreck.push({ m: piece, spin: V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.3) });
    }
    // a broken Hegemony hull and a broken Coalition one, side by side behind the field
    for (const [dx, col] of [[300, 0x6a5a5e], [900, 0xa4acb4]] as const) {
      const hull = new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, metalness: 0.6, flatShading: true, envMap: this.env, envMapIntensity: 0.4 });
      const half = box(600, 120, 140, hull); half.position.copy(TOW).add(V(dx, 60, -1200)); half.rotation.set(0.2, 0.5 + dx * 0.001, 0.4); this.scene.add(half);
      const fire = glowSprite(this.glow, 0xff7030, 160, 0.6); fire.position.copy(half.position).add(V(-280, 0, 60)); this.scene.add(fire);
    }
    return cable;
  }

  /** The Hall of Names: an iron floor, arches, rows of name stones, Admiral Tuvak on her plinth, and the finding. */
  private buildHall(low: boolean) {
    const g = new THREE.Group(), m = this.mats; g.position.copy(HALL);
    g.add(box(900, 20, 700, m.dark, 0, -10, 0));
    for (let i = -3; i <= 3; i++) {
      if (low && i % 2) continue;
      g.add(box(30, 300, 30, m.iron, i * 130, 150, -280));
    }
    g.add(box(900, 30, 40, m.rust, 0, 310, -280));
    for (let r = 0; r < 4; r++) for (let c = -5; c <= 5; c++) {
      const st = box(30, 70 + ((c * 7 + r * 3) % 4) * 6, 10, m.stone, c * 70, 38, 100 + r * 60 - 40); st.rotation.y = 0.04 * c; g.add(st);
    }
    // the admiral: plinth, long coat, arm raised toward the gate she never came back through
    g.add(box(120, 60, 120, m.dark, 0, 30, -120), box(60, 110, 40, m.iron, 0, 115, -120), box(44, 40, 34, m.iron, 0, 190, -120), box(20, 80, 20, m.iron, 36, 210, -110));
    g.add(box(30, 30, 30, m.iron, 0, 225, -120));
    const lamp = glowSprite(this.glow, AMBER, 260, 0.45); lamp.position.set(0, 120, 0); g.add(lamp);
    this.scene.add(g);
    const finding = banner('FINDING · COALITION MACHINES FIRED FIRST', '#ffb040', 420, 82);
    finding.position.copy(HALL).add(V(0, 380, -270)); this.scene.add(finding);
    return finding;
  }

  /** forty crates of the cyan kind, going from the courier's hold into the warship's belly */
  private buildCrates() {
    const crate = new THREE.MeshStandardMaterial({ color: 0x2e3034, roughness: 0.45, metalness: 0.85 });
    for (let i = 0; i < 8; i++) {
      const c = box(13, 10, 11, crate, (i % 4) * 16 - 24, 0, (i < 4 ? -6 : 8));
      const s = glowSprite(this.glow, 0x3ff0ff, 16, 0.6); s.position.set(0, 1, 0); c.add(s);
      this.crates.add(c);
    }
    this.crates.scale.setScalar(2); this.scene.add(this.crates);
  }

  /** The clan's race gates, dark until they light green one after another. */
  private buildGates() {
    const geo = new THREE.TorusGeometry(70, 3.2, 8, 64), strut = new THREE.BoxGeometry(7, 7, 24);
    GATES.forEach((z, i) => {
      const g = new THREE.Group(); g.position.set(RX, RY, z);
      const mat = new THREE.MeshBasicMaterial({ color: 0x2a2218 }); g.add(new THREE.Mesh(geo, mat));
      const beacons: THREE.Sprite[] = [];
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2, s = new THREE.Mesh(strut, this.mats.hazard); s.position.set(Math.cos(a) * 75, Math.sin(a) * 75, 0); g.add(s);
        const b = glowSprite(this.glow, AMBER, 26, 0); b.position.set(Math.cos(a) * 75, Math.sin(a) * 75, 6); g.add(b); beacons.push(b);
      }
      const flash = glowSprite(this.glow, 0xe0ff9a, 300, 0); g.add(flash);
      g.visible = false; this.scene.add(g);
      this.gates.push({ mat, beacons, flash, lit: false, at: T_GATES + i * 0.2, g });
    });
  }

  /** Place the camera for time t: one move per shot. */
  private shoot(t: number) {
    const cam = this.camera;
    let k: number, fov = 50;
    if (t < SHOT.yards) { k = smooth(t / SHOT.yards); _v.set(-500, 2600, 3600).lerp(V(-300, 1500, 2300), k); _w.set(0, -900 + k * 700, 0); }
    else if (t < SHOT.slip) { k = smooth((t - SHOT.yards) / (SHOT.slip - SHOT.yards)); _v.set(-1500, 420, 1100).lerp(V(900, 380, 1000), k); _w.set(_v.x * 0.6, -40, 0); }
    else if (t < SHOT.muster) {
      k = smooth((t - SHOT.slip) / (SHOT.muster - SHOT.slip));
      // easing back from the hull on the slip, then tilting up to the yard's sign from in front of it (it faces +Z)
      _v.set(140, 40, 520).lerp(V(150, 70, 780), k); _w.set(0, 0, 0).lerp(V(0, 210, 380), smooth((k - 0.5) * 2));
    }
    else if (t < SHOT.wait) { k = smooth((t - SHOT.muster) / (SHOT.wait - SHOT.muster)); const lead = this.convoy[0].model.group.position; _v.copy(lead).add(V(620 - k * 440, 60 - k * 40, 330 - k * 90)); _w.copy(lead).lerp(MUSTER, 0.04 + k * 0.2); } // up from the slips beside them, the warship growing ahead
    else if (t < SHOT.tow) { k = smooth((t - SHOT.wait) / (SHOT.tow - SHOT.wait)); _v.copy(WAIT).add(V(-280, 100, 400)).lerp(_a.copy(WAIT).add(V(-60, 30, 120)), k); _w.copy(WAIT).add(V(40, 30 - k * 22, -200)); fov = 40; } // a slow push in on the tug, alone
    else if (t < SHOT.hall) {
      k = smooth((t - SHOT.tow) / (SHOT.hall - SHOT.tow));
      const lead = this.tug.group.position;
      _v.copy(lead).add(V(-120 - k * 200, 90, 260 - k * 40)); _w.copy(lead).add(V(-170, 0, 0));
    }
    else if (t < SHOT.broker) { k = smooth((t - SHOT.hall) / (SHOT.broker - SHOT.hall)); _v.copy(HALL).add(V(-160, 150, 640)).lerp(_a.copy(HALL).add(V(50, 120, 420)), k); _w.copy(HALL).add(V(0, 170 + k * 70, -160)); }
    else if (t < SHOT.race) { k = smooth((t - SHOT.broker) / (SHOT.race - SHOT.broker)); _v.copy(BROKER).add(V(-500, -60, 1000)).lerp(_a.copy(BROKER).add(V(-260, -20, 820)), k); _w.copy(BROKER).add(V(0, -80, 200)); }
    else { k = smooth((t - SHOT.race) / (STORY_END - SHOT.race)); _v.set(RX + 90, RY + 40, 2150).lerp(V(RX + 110, RY + 46, 2230), k); _w.set(RX, RY, 1100).lerp(V(RX, RY - 4, 2000), smooth((t - SHOT.race) / 4.2)); }
    lens(cam, fov); cam.position.copy(_v);
    cam.lookAt(_w);
  }

  update(dt: number, viewH: number) {
    this.time += dt; const t = CLOCK(this.time); dt = t - this.st; this.st = t;
    this.updateYards(t);
    for (const s of [this.warship, this.broker]) for (const l of s.lights) l.sp.material.opacity = Math.sin(t * l.rate * 3 + l.ph) > 0 ? 1 : 0.2;
    this.updateConvoy(t);
    this.updateWait(t);
    this.updateTow(t, dt);
    fade(this.finding, t < SHOT.hall + 0.8 ? 0 : Math.min(1, (t - SHOT.hall - 0.8) * 2) * (Math.sin(t * 9) > -0.85 ? 1 : 0.5));
    this.statueEye.material.opacity = 0.5 + 0.3 * Math.sin(t * 1.3);
    this.updateBroker(t);
    this.updateRace(t, dt);
    this.sparks.update(t, viewH);
    this.shoot(t);
  }

  /** gantries ride up and down their slips; each welder spits sparks while it works */
  private updateYards(t: number) {
    for (const l of this.yardLights) l.sp.material.opacity = Math.sin(t * 2 + l.ph) > -0.4 ? 1 : 0.3;
    if (t > SHOT.muster) return;
    for (const gn of this.gantries) {
      gn.g.position.z = Math.sin(t * 0.35 + gn.ph) * (SLIP_LEN / 2 - 60);
      const on = Math.sin(t * 3 + gn.ph * 2) > 0.1;
      gn.torch.material.opacity = on ? 0.7 + this.rand() * 0.3 : 0;
      if (on) for (let i = 0; i < 2; i++) {
        gn.torch.getWorldPosition(_w).add(V((this.rand() - 0.5) * 16, (this.rand() - 0.5) * 8, (this.rand() - 0.5) * 16));
        this.sparks.emit(_w, 4 + this.rand() * 5, SPARK, t, 0.35 + this.rand() * 0.3);
      }
    }
  }

  /** the drafted haulers lift off the yards in grey and fall in under the warship */
  private updateConvoy(t: number) {
    for (const c of this.convoy) {
      const g = c.model.group, u = t - c.at;
      g.visible = u > 0 && t < SHOT.wait;
      if (!g.visible) continue;
      const k = smooth(u / 4.6);
      _v.set(c.off.x * 1.5, 80, 300 + c.off.z).lerp(_a.copy(MUSTER).add(V(c.off.x, c.off.y - 160, 500 + c.off.z)), k);
      g.position.copy(_v);
      g.rotation.set(0.2 * (1 - k), 0, 0);
      c.model.flames.forEach((f, i) => { const b = c.model.baseFlame[i]; f.scale.set(b, b, b * (4 + 4 * (1 - k)) * (0.9 + this.rand() * 0.2)); });
    }
  }

  /** Grokk's tug holding station, engines ticking over, while the guns light the dark far off */
  private updateWait(t: number) {
    const g = this.grokk.group, on = t >= SHOT.wait - 0.2 && t < SHOT.tow;
    g.visible = on;
    if (on) {
      g.position.copy(WAIT).add(V(0, Math.sin(t * 0.8) * 3, 0));
      g.rotation.set(0, Math.PI + 0.15, Math.sin(t * 0.6) * 0.05);
      this.grokk.flames.forEach((f, i) => { const b = this.grokk.baseFlame[i]; f.scale.set(b, b, b * 1.5); });
    }
    for (const f of this.flashes) {
      const u = t - f.at;
      f.sp.visible = on && u > 0;
      if (!f.sp.visible) continue;
      if (u < 0.05 && !f.sp.userData.boomed) { f.sp.userData.boomed = true; this.onBlast?.(0.08, false); }
      const p = (u % 2.6), o = p < 0.6 ? 1 - p / 0.6 : 0;
      f.sp.material.opacity = o * comfort.flash; f.sp.scale.setScalar(f.size * (0.5 + p));
    }
  }

  /** the tug crawls out of the wreck with its string of lifeboats; each boat swings on its cable */
  private updateTow(t: number, dt: number) {
    const on = t >= SHOT.tow - 0.2 && t < SHOT.hall;
    const g = this.tug.group; g.visible = on; this.cable.visible = on;
    for (const b of this.boats) b.g.visible = on;
    for (const w of this.wreck) { w.m.visible = on; w.m.rotation.x += w.spin.x * dt; w.m.rotation.y += w.spin.y * dt; }
    if (!on) return;
    const u = t - SHOT.tow;
    g.position.copy(TOW).add(V(u * TOW_V, Math.sin(u * 0.7) * 4, 0));
    g.rotation.set(0, -Math.PI / 2, Math.sin(u * 0.9) * 0.04);
    this.tug.flames.forEach((f, i) => { const b = this.tug.baseFlame[i]; f.scale.set(b, b, b * 5 * (0.9 + this.rand() * 0.2)); });
    for (const s of this.tug.glows) this.sparks.emit(s.getWorldPosition(_w), 6, CLANC, t, 0.5);
    const pos = this.cable.geometry.attributes.position as THREE.BufferAttribute;
    _a.copy(g.position).add(V(-40, 0, 0));
    this.boats.forEach((b, i) => {
      const lag = 50 * (i + 1);
      b.g.position.copy(g.position).add(V(-40 - lag, Math.sin(u * 1.1 + i) * 10 - i * 2, Math.sin(u * 0.8 + i * 1.7) * 14));
      b.g.rotation.set(Math.sin(u + i) * 0.2, 0, Math.sin(u * 0.7 + i) * 0.15);
      b.light.material.opacity = Math.sin(t * 4 + b.ph) > 0 ? 1 : 0.25;
      pos.setXYZ(i * 2, _a.x, _a.y, _a.z);
      _a.copy(b.g.position).add(V(16, 0, 0));
      pos.setXYZ(i * 2 + 1, _a.x, _a.y, _a.z);
      _a.copy(b.g.position).add(V(-16, 0, 0));
      if (this.rand() < 0.05) this.sparks.emit(b.g.position, 8, b.blue ? BLUE : RED, t, 0.6);
    });
    pos.needsUpdate = true;
  }

  /** the courier's crates float up into the warship's belly; then the appendix is stamped */
  private updateBroker(t: number) {
    const on = t >= SHOT.broker - 0.2 && t < SHOT.race;
    this.courier.group.visible = on; this.broker.group.visible = on;
    const u = (t - SHOT.broker) / 3.2;
    this.crates.visible = on && u < 1;
    this.crates.position.copy(this.courier.group.position).add(V(0, 20, 0)).lerp(_a.copy(BROKER).add(V(40, -60, 60)), smooth(u));
    this.courier.crateGlows.forEach((s, i) => { s.material.opacity = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(t * 5 + i * 1.7)); });
    this.courier.flames.forEach(f => f.scale.set(4, 4, 4));
    fade(this.fireControl, on ? Math.min(1, Math.max(0, (t - SHOT.broker - 0.5) * 2)) : 0);
    fade(this.appendix, on && t > SHOT.broker + 2.6 ? Math.min(1, (t - SHOT.broker - 2.6) * 3) * (Math.sin(t * 8) > -0.7 ? 1 : 0.5) : 0);
  }

  /** the gates light green; the locals come through, leaning on each other the way they do at home */
  private updateRace(t: number, dt: number) {
    const show = t >= SHOT.race;
    for (const g of this.gates) {
      g.g.visible = show;
      if (!show) continue;
      if (!g.lit && t >= g.at) { g.lit = true; g.mat.color.setHex(CLAN); g.flash.material.opacity = comfort.flash; }
      g.flash.material.opacity = Math.max(0, g.flash.material.opacity - dt * 2.5);
      for (const b of g.beacons) b.material.opacity = g.lit ? (Math.sin(t * 6 + g.at * 3) > -0.2 ? 1 : 0.4) : 0;
    }
    this.racers.forEach((m, i) => {
      const r = RACERS[i], u = t - SHOT.race, g = m.group;
      g.visible = show;
      if (!show) return;
      let x = r.x + Math.sin(u * 1.4 + i) * 4, y = r.y + Math.sin(u * 1.1 + i * 2) * 3, roll = Math.sin(u * 1.6 + i) * 0.15;
      for (const s of SHOVES) {
        const w = t - s.at; if (w < -0.6 || w > 0.8) continue;
        const me = i === s.a ? 1 : i === s.b ? -1 : 0; if (!me) continue;
        const into = RACERS[s.b].x - RACERS[s.a].x, dir = Math.sign(into) || 1;
        // the shover leans in, the shoved one gets knocked out wide
        const lean = w < 0 ? smooth((w + 0.6) / 0.6) : 1 - smooth(w / 0.8);
        if (me > 0) { x += dir * Math.abs(into) * 0.55 * lean; roll += dir * 0.5 * lean; }
        else if (w > 0) { x += dir * 26 * Math.sin(Math.min(1, w / 0.8) * Math.PI); roll -= dir * 0.4 * (1 - w / 0.8); }
        if (me > 0 && w >= 0 && !this.shoved.has(s.at)) {
          this.shoved.add(s.at); this.onClang?.(0.6);
          _w.set(RX + (x + RACERS[s.b].x) / 2, RY + y, RACE_Z + r.lag + u * RACE_V);
          for (let k = 0; k < 24; k++) this.sparks.emit(_v.copy(_w).add(V((this.rand() - 0.5) * 20, (this.rand() - 0.5) * 12, (this.rand() - 0.5) * 30)), 4 + this.rand() * 6, SPARK, t, 0.5);
        }
      }
      g.position.set(RX + x, RY + y, RACE_Z + r.lag + u * RACE_V);
      g.rotation.set(0, Math.PI, roll);
      m.flames.forEach((f, k) => { const b = m.baseFlame[k]; f.scale.set(b, b, b * 7 * (0.9 + this.rand() * 0.2)); });
      for (const s of m.glows) this.sparks.emit(s.getWorldPosition(_w), 4, m.engineColor, t, 0.35);
    });
  }

  dispose() {
    disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]);
  }
}
