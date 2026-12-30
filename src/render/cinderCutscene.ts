import * as THREE from 'three';
import { Particles } from './battle';
import { box, glowSprite } from './ashfall';
import { buildCapital, familyMaterials, type BuiltCapital } from './capitalRegistry';
import { hullTop, namedRand } from './capitalScene';
import { halcyonCourier, type CourierModel } from './courier';
import { buildShip, type ShipModel } from './shipMesh';
import { holoSignTexture } from './textures';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { CIRCUIT_SCENES, storyClock } from '../data/circuitScenes';
import { STAR_DIR } from './sky';
import type { CutscenePlayer } from './cutscene';

/**
 * Circuit 07's opener, "Long Hooks", in about 79 seconds (shot in 45 seconds of story time, slowed so each line can be
 * read). The forge from afar: the titan Cinder Crown burning in front of the star, the scrappers' truss ring arcing
 * round it. Twelve years back: tugs dragging the titan, lights out, toward the corona, a white Halcyon courier
 * alongside and the contract stamped PAID IN FULL. Now: the hull glowing, crews cutting it up, an engine bell and
 * plating floating off to a Scrap Comet as pay. A flare sweeping down the alley while a Scrapper hides behind an armour
 * plate. Then the Scrappers racing, and the pass: Vex's Comet harpoons the gold Halcyon works ship ahead, reels in on
 * the glowing cable, swings out and lets go, slingshotting past. The pack goes through the forge rings toward the star.
 * Captions are DOM (ui/cutsceneUi.ts).
 */

const LENGTH = CIRCUIT_SCENES.c7.length;
/** the scene's own clock (see `beats` in data/circuitScenes.ts): the shots below are timed in it, to STORY_END */
const CLOCK = storyClock(CIRCUIT_SCENES.c7.beats), STORY_END = CLOCK(LENGTH);
/** when each shot starts */
const SHOT = { tow: 4.6, contract: 9.2, burn: 13.8, pay: 18.4, flare: 23.0, hooks: 27.6, pass: 32.6, rings: 39.2 };
const TITAN = new THREE.Vector3(0, 0, 0);
const TOWP = new THREE.Vector3(7000, 400, 3000), TOW_DIR = STAR_DIR.clone().setY(0).normalize(), TOW_V = 60;
/** square to the tow, level: the titan's starboard side */
const PERP = new THREE.Vector3(-TOW_DIR.z, 0, TOW_DIR.x);
const FLARE = new THREE.Vector3(-4200, -300, 3800);
/** the race heads toward the star (-Z), so the last shot has the pack silhouetted against it */
const RX = -9000, RZ = 6000, RACE_V = 330;
/** the Scrappers in their colours (Vex first), and Halcyon's works pilot in gold */
const PACK: { kind: 'scrap' | 'phantom'; livery?: string; x: number; y: number; lag: number }[] = [
  { kind: 'scrap', x: -20, y: 0, lag: 0 }, // Vex
  { kind: 'phantom', livery: '#f0d890', x: -20, y: 4, lag: 130 }, // AURELIAN, ahead
  { kind: 'scrap', livery: '#ff7a2a', x: 34, y: -10, lag: -90 }, { kind: 'scrap', livery: '#ffe14a', x: -50, y: 18, lag: -170 },
  { kind: 'scrap', livery: '#a08070', x: 10, y: -26, lag: -240 }, { kind: 'scrap', livery: '#ff9e7a', x: 50, y: 20, lag: -320 },
];
/** the hook pass, in seconds after SHOT.pass: fire, catch, reel in, let go */
const HOOK = { fire: 1.0, hit: 1.35, release: 3.4, clear: 5.6 };
const RINGS = [1200, 1700, 2200, 2700, 3200, 3700];

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3();
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SPARK = new THREE.Color(0xffe0a0), EMBERC = new THREE.Color(0xff7a30), CABLE = new THREE.Color(0xffc080);
/** the titan as it is now: burnt black, its decks still lit by fire */
/** the Cinder Crown: a Coalition titan, the same hull then and now (the same seed builds the same ship) */
const CROWN_LEN = 2600; // (the same hull as Field Support's and Titan's Fall's: namedRand)

const banner = (text: string, color: string, w: number, h: number) =>
  new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: holoSignTexture(text, color), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
const fade = (m: THREE.Mesh, o: number) => { (m.material as THREE.MeshBasicMaterial).opacity = o; };

export class CinderCutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 60000);
  readonly length = LENGTH;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  time = 0;
  /** story time: `time` slowed by CLOCK; everything in the scene moves on it */
  private st = 0;
  private rand = rng(7310);
  private sparks: Particles;
  private wreck: BuiltCapital; private salvager: BuiltCapital; private fires: { sp: THREE.Sprite; ph: number }[] = []; private torches: THREE.Vector3[] = [];
  private truss = new THREE.Group();
  private towed: BuiltCapital; private tugs: ShipModel[] = []; private towCable: THREE.LineSegments; private courier: CourierModel;
  private contract: THREE.Mesh; private paid: THREE.Mesh;
  private pay: { m: THREE.Object3D; from: THREE.Vector3; label: THREE.Mesh; at: number }[] = []; private payee: ShipModel;
  private plate: THREE.Group; private hider: ShipModel; private wave: THREE.Mesh; private waveCore: THREE.Mesh; private alleyLights: THREE.Sprite[] = [];
  private pack: ShipModel[] = [];
  private hookLine: THREE.Line; private hookHead: THREE.Sprite; private beads: THREE.Points; private hooked = false; private released = false;
  private rings: { g: THREE.Group; glow: THREE.Sprite }[] = [];

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', rand = this.rand, scene = this.scene;
    scene.background = sky; scene.environment = null;
    scene.fog = new THREE.FogExp2(0x2a0e06, 0.00004);
    scene.add(new THREE.HemisphereLight(0xffc8a0, 0x200806, 1.0));
    // the star: key light from its direction
    const sun = new THREE.DirectionalLight(0xffd0a0, 3.2); sun.position.copy(STAR_DIR).multiplyScalar(1000); scene.add(sun);
    const fill = new THREE.DirectionalLight(0xff6a3a, 0.6); fill.position.set(-0.5, -0.3, 0.8).normalize().multiplyScalar(1000); scene.add(fill);
    this.sparks = new Particles(low ? 1400 : 2800, glow, true, 0.6);
    scene.add(this.sparks.points);

    // the titan as it is now, burning, and the forge's truss ring round the star behind it
    // (the registry's Coalition titan, twelve years wrecked and being cut up: salvage marks, beacons, plates drifting off)
    this.wreck = buildCapital('coalition.battleship', { glow, rand: namedRand('Cinder Crown'), quality, length: CROWN_LEN, state: 'wrecked', materials: familyMaterials('coalition', 'wrecked') });
    // the crews' torches: on the hull's back, found before she is turned into place
    for (let i = 0; i < 10; i++) { const x = (rand() - 0.5) * CROWN_LEN * 0.85, z = (rand() - 0.5) * CROWN_LEN * 0.1; this.torches.push(V(x, hullTop(this.wreck.group, x, z, 160) + 4, z)); }
    this.wreck.group.position.copy(TITAN); this.wreck.group.rotation.set(0.12, -0.6, 0.18); scene.add(this.wreck.group);
    for (let i = 0; i < (low ? 16 : 30); i++) {
      const sp = glowSprite(glow, rand() < 0.35 ? 0xffe8b0 : 0xff6a2a, 140 + rand() * 260, 0.8); sp.position.set((rand() - 0.5) * 2600, (rand() - 0.5) * 300, (rand() - 0.5) * 360);
      this.wreck.group.add(sp); this.fires.push({ sp, ph: rand() * 6 });
    }
    // a Belt salvage mothership standing off her back, cranes out: the cutting crews' ship
    this.salvager = buildCapital('belt.salvage', { glow, rand, quality, length: 640, materials: familyMaterials('belt') });
    this.salvager.group.position.set(260, 620, -520); this.salvager.group.rotation.set(0.05, -0.75, 0.1); scene.add(this.salvager.group);
    this.buildTruss(low);

    // twelve years back: the titan, intact and dark, dragged toward the star by tugs; the Halcyon courier alongside
    this.towed = buildCapital('coalition.battleship', { glow, rand: namedRand('Cinder Crown'), quality, length: CROWN_LEN, powered: false }); // lights out: nobody aboard
    scene.add(this.towed.group);
    for (let i = 0; i < 3; i++) { const m = buildShip('hauler', glow, env, '#6e6a66'); m.group.scale.setScalar(9); scene.add(m.group); this.tugs.push(m); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(new Array(18).fill(0), 3));
    this.towCable = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.towCable.frustumCulled = false; scene.add(this.towCable);
    this.courier = halcyonCourier(glow, env); this.courier.group.scale.setScalar(1.6); scene.add(this.courier.group);
    this.contract = banner('HDS DISPOSAL CONTRACT · FIRE-CONTROL CORES', '#3ff0ff', 520, 70); scene.add(this.contract);
    this.paid = banner('PAID IN FULL', '#ff4040', 300, 70); scene.add(this.paid);

    // the crews' pay: an engine bell, a stack of plating, a rack of cells, floating off the hull to a Scrap Comet
    this.payee = buildShip('scrap', glow, env); this.payee.group.scale.setScalar(5); scene.add(this.payee.group);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(18, 46, 70, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x8a7060, metalness: 0.8, roughness: 0.4, side: THREE.DoubleSide, emissive: 0x401000 }));
    const plates = new THREE.Group(); for (let i = 0; i < 4; i++) plates.add(box(80, 6, 50, new THREE.MeshStandardMaterial({ color: 0x9a8a7a, metalness: 0.7, roughness: 0.5 }), 0, i * 9, 0));
    const cells = new THREE.Group(); for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 30, 10), new THREE.MeshBasicMaterial({ color: 0x7ae0ff })); c.position.set((i % 3 - 1) * 16, 0, (Math.floor(i / 3) - 0.5) * 16); cells.add(c); }
    [[bell, 'ENGINE BELL'], [plates, 'PLATING'], [cells, 'CELLS']].forEach(([m, name], i) => {
      const from = V(-260 + i * 200, 520, 520), label = banner(name as string, '#ffb060', 150, 36);
      scene.add(m as THREE.Object3D, label); this.pay.push({ m: m as THREE.Object3D, from, label, at: SHOT.pay + 0.4 + i * 0.9 });
    });

    // Flare Alley: an armour plate, a Scrapper tucked in behind it, and the wave of light coming down the alley
    this.plate = new THREE.Group(); this.plate.position.copy(FLARE); scene.add(this.plate);
    this.plate.add(box(14, 220, 1400, new THREE.MeshStandardMaterial({ color: 0xb8a898, metalness: 0.9, roughness: 0.3, emissive: 0x401a08 })));
    this.plate.add(box(60, 14, 1400, new THREE.MeshStandardMaterial({ color: 0x2a2220, metalness: 0.7, roughness: 0.6 }), 30, -110, 0));
    for (let z = -650; z <= 650; z += 130) { const l = glowSprite(glow, 0xffa040, 36, 1); l.position.set(-12, 110, z); this.plate.add(l); this.alleyLights.push(l); }
    this.hider = buildShip('scrap', glow, env, '#a08070'); this.hider.group.scale.setScalar(5); this.plate.add(this.hider.group);
    this.hider.group.position.set(-70, 0, 200); // tucked in on the shade side (-X)
    // soft-edged light (the glow texture on every face), not a slab: the shot now lingers on it as it passes
    this.wave = new THREE.Mesh(new THREE.PlaneGeometry(1600, 900), new THREE.MeshBasicMaterial({ color: 0xffe8b0, map: glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.waveCore = new THREE.Mesh(new THREE.BoxGeometry(1400, 800, 300), new THREE.MeshBasicMaterial({ color: 0xff9a40, map: glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.wave.position.set(820, 0, 0); this.waveCore.position.set(740, 0, 150); // on the sun side of the plate (+X)
    const waveG = new THREE.Group(); waveG.add(this.wave, this.waveCore); this.plate.add(waveG); waveG.userData.isWave = true; this.waveG = waveG;

    // the race: Scrappers and the gold works ship, heading for the star through the forge rings
    for (const p of PACK) { const m = buildShip(p.kind, glow, env, p.livery); m.group.scale.setScalar(4); m.group.visible = false; scene.add(m.group); this.pack.push(m); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(new Array(6).fill(0), 3));
    this.hookLine = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xffc080, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.hookLine.frustumCulled = false; this.hookLine.visible = false; scene.add(this.hookLine);
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(new Array(24 * 3).fill(0), 3));
    this.beads = new THREE.Points(bg, new THREE.PointsMaterial({ color: 0xffd090, size: 7, map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.beads.frustumCulled = false; this.beads.visible = false; scene.add(this.beads);
    this.hookHead = glowSprite(glow, 0xffe0a0, 22, 1); this.hookHead.visible = false; scene.add(this.hookHead);
    for (const d of RINGS) {
      const g = new THREE.Group(); g.position.set(RX, 0, RZ - d); scene.add(g);
      g.add(new THREE.Mesh(new THREE.TorusGeometry(150, 12, 8, 40), new THREE.MeshStandardMaterial({ color: 0x3a2a22, metalness: 0.7, roughness: 0.6, emissive: 0x200800 })));
      g.add(new THREE.Mesh(new THREE.TorusGeometry(150, 3, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffa040 })));
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, sp = new THREE.Mesh(new THREE.ConeGeometry(8, 60, 5), new THREE.MeshStandardMaterial({ color: 0x3a2a22, metalness: 0.7 })); sp.position.set(Math.cos(a) * 190, Math.sin(a) * 190, 0); sp.rotation.z = a - Math.PI / 2; g.add(sp); }
      const gl = glowSprite(glow, 0xff7a30, 420, 0.25); g.add(gl); g.visible = false; this.rings.push({ g, glow: gl });
    }
    // embers drifting everywhere
    const em: number[] = [];
    for (let i = 0; i < (low ? 1600 : 3200); i++) em.push((rand() - 0.5) * 24000, (rand() - 0.5) * 5000, (rand() - 0.5) * 16000);
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(em, 3));
    scene.add(new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xff9050, size: 4, map: glow, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.shoot(0);
  }
  private waveG: THREE.Group;

  get done() { return this.time >= LENGTH; }

  /** the forge's frame: a broken lattice ring standing round the star, far behind the titan */
  private buildTruss(low: boolean) {
    const g = this.truss, R = 9000, span = Math.PI * 1.5, seg = low ? 60 : 110;
    g.position.copy(STAR_DIR).multiplyScalar(26000); g.quaternion.setFromUnitVectors(V(0, 0, 1), STAR_DIR.clone().negate());
    const mat = new THREE.MeshBasicMaterial({ color: 0x1e120c, fog: false }), unit = new THREE.BoxGeometry(1, 1, 1);
    const inst = new THREE.InstancedMesh(unit, mat, seg * 5); let k = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
    const strut = (a: THREE.Vector3, b: THREE.Vector3, w: number) => { D.subVectors(b, a); const l = D.length(); D.normalize(); q.setFromUnitVectors(V(0, 1, 0), D); inst.setMatrixAt(k++, m.compose(_v.addVectors(a, b).multiplyScalar(0.5), q, s.set(w, l, w))); };
    const pt = (a: number, dr: number, dz: number, o: THREE.Vector3) => o.set(Math.cos(a) * (R + dr), Math.sin(a) * (R + dr), dz);
    const lights: number[] = [];
    for (let i = 0; i < seg; i++) {
      const a0 = -0.6 + i / seg * span, a1 = -0.6 + (i + 1) / seg * span;
      for (const dr of [-200, 200]) strut(pt(a0, dr, 0, A), pt(a1, dr, 0, B), 60);
      strut(pt(a0, -200, 0, A), pt(a1, 200, 0, B), 26); strut(pt(a0, 200, 0, A), pt(a1, -200, 0, B), 26);
      strut(pt(a0, -200, 0, A), pt(a0, 200, 0, B), 26);
      if (i % 3 === 0) { pt(a0, 0, 0, A); lights.push(A.x, A.y, A.z); }
    }
    inst.count = k; g.add(inst);
    const lgeo = new THREE.BufferGeometry(); lgeo.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
    g.add(new THREE.Points(lgeo, new THREE.PointsMaterial({ color: 0xffa040, size: 260, map: this.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
    this.scene.add(g);
  }

  /** the camera, shot by shot */
  private shoot(t: number) {
    const cam = this.camera;
    let k: number;
    if (t < SHOT.tow) { k = smooth(t / SHOT.tow); _v.set(-2600, 900, 5200).lerp(V(-1600, 500, 3600), k); _w.copy(STAR_DIR).multiplyScalar(4000).lerp(TITAN, 0.4 + k * 0.3); }
    else if (t < SHOT.contract) {
      // the tow: side-on to the dark titan, the tugs and their cables out ahead of it, the star beyond
      k = smooth((t - SHOT.tow) / (SHOT.contract - SHOT.tow));
      const p = this.towed.group.position;
      _v.copy(p).addScaledVector(PERP, 2900 - k * 500).addScaledVector(TOW_DIR, -900 + k * 700).add(V(0, 700 - k * 200, 0)); _w.copy(p).addScaledVector(TOW_DIR, 900);
    }
    else if (t < SHOT.burn) {
      // the contract: past the Halcyon courier's shoulder, the titan behind it
      k = smooth((t - SHOT.contract) / (SHOT.burn - SHOT.contract));
      const cp = this.courier.group.position;
      _v.copy(cp).addScaledVector(PERP, -1000 + k * 200).addScaledVector(TOW_DIR, -500).add(V(0, 160, 0)); _w.copy(cp).add(V(0, 120, 0)).addScaledVector(PERP, 200);
    }
    else if (t < SHOT.pay) { k = smooth((t - SHOT.burn) / (SHOT.pay - SHOT.burn)); _v.set(-1700, 420, 1300).lerp(V(900, 360, 1200), k); _w.set(-200 + k * 300, 0, 0); }
    else if (t < SHOT.flare) { k = smooth((t - SHOT.pay) / (SHOT.flare - SHOT.pay)); _v.set(-420, 700, 1260).lerp(V(-220, 660, 1180), k); _w.set(-60 + k * 100, 540, 640); }
    else if (t < SHOT.hooks) { k = smooth((t - SHOT.flare) / (SHOT.hooks - SHOT.flare)); _v.copy(FLARE).add(V(-150 - k * 90, 250 + k * 110, -420 + k * 40)); _w.copy(FLARE).add(V(120 - k * 60, -k * 40, 500)); } // rising over the plate's shade as the wave goes by
    else if (t < SHOT.pass) {
      // the Scrappers from in front, coming at the camera, the star behind the camera lighting them
      k = smooth((t - SHOT.hooks) / (SHOT.pass - SHOT.hooks));
      const lead = this.pack[0].group.position;
      _v.copy(lead).add(V(110 - k * 40, 36, -300 + k * 60)); _w.copy(lead).add(V(0, 0, 80));
    }
    else if (t < SHOT.rings) {
      // the pass: a chase camera behind Vex that swings out to the side as the cable pulls him round
      const u = t - SHOT.pass, lead = this.pack[0].group.position;
      const swing = smooth((u - HOOK.hit) / 2.2) * (1 - smooth((u - HOOK.clear) / 1.0) * 0.4);
      const mid = _a.copy(lead).lerp(this.pack[1].group.position, 0.5);
      _v.copy(mid).add(V(-30 - swing * 70, 24 + swing * 8, 150 - swing * 20)); _w.copy(mid).add(V(0, 2, -60));
    }
    else { k = smooth((t - SHOT.rings) / (STORY_END - SHOT.rings)); const lead = this.pack[0].group.position; _v.copy(lead).add(V(40 - k * 30, 60 + k * 30, 380 + k * 300)); _w.copy(lead).add(V(0, 0, -900)); }
    cam.position.copy(_v);
    cam.lookAt(_w);
  }

  update(dt: number, viewH: number) {
    this.time += dt; const t = CLOCK(this.time); dt = t - this.st; this.st = t;
    this.updateTitan(t);
    this.updateTow(t);
    this.updatePay(t);
    this.updateFlare(t);
    this.updateRace(t);
    this.sparks.update(t, viewH);
    this.shoot(t);
  }

  /** the burning titan (now): fires breathe, crews' torches spark along the hull */
  private updateTitan(t: number) {
    const now = t < SHOT.tow || (t >= SHOT.burn && t < SHOT.flare);
    this.wreck.group.visible = now; this.truss.visible = now; this.salvager.group.visible = now;
    if (!now) return;
    this.wreck.update(t); this.salvager.update(t);
    for (const l of this.salvager.lights) l.sp.material.opacity = Math.sin(t * l.rate * 3 + l.ph) > -0.3 ? 1 : 0.3;
    for (const f of this.fires) f.sp.material.opacity = 0.55 + 0.3 * Math.sin(t * 1.7 + f.ph);
    for (const l of this.wreck.lights) l.sp.material.opacity = Math.sin(t * l.rate * 3 + l.ph) > 0 ? 1 : 0.2;
    if (t >= SHOT.burn) for (const p of this.torches) {
      if (this.rand() > 0.5) continue;
      this.wreck.group.localToWorld(_w.copy(p)).add(V((this.rand() - 0.5) * 20, (this.rand() - 0.5) * 10, (this.rand() - 0.5) * 20));
      this.sparks.emit(_w, 6 + this.rand() * 10, this.rand() < 0.5 ? SPARK : EMBERC, t, 0.5 + this.rand() * 0.4);
    }
  }

  /** twelve years back: the dark titan dragged toward the star by three tugs; the contract, then PAID IN FULL */
  private updateTow(t: number) {
    const on = t >= SHOT.tow - 0.2 && t < SHOT.burn;
    this.towed.group.visible = on; this.towCable.visible = on; this.courier.group.visible = on;
    for (const m of this.tugs) m.group.visible = on;
    fade(this.contract, on && t > SHOT.contract ? Math.min(1, (t - SHOT.contract) * 2) : 0);
    fade(this.paid, on && t > SHOT.contract + 2.2 ? Math.min(1, (t - SHOT.contract - 2.2) * 4) * (Math.sin(t * 8) > -0.7 ? 1 : 0.5) : 0);
    if (!on) return;
    const u = t - SHOT.tow, g = this.towed.group;
    g.position.copy(TOWP).addScaledVector(TOW_DIR, u * TOW_V);
    g.quaternion.setFromUnitVectors(V(1, 0, 0), TOW_DIR); // bow (+X) toward the star
    const bow = _a.copy(g.position).addScaledVector(TOW_DIR, 1300);
    const pos = this.towCable.geometry.attributes.position as THREE.BufferAttribute;
    this.tugs.forEach((m, i) => {
      const side = (i - 1) * 260, tg = m.group;
      tg.position.copy(bow).addScaledVector(TOW_DIR, 900).addScaledVector(PERP, side).add(V(0, (i % 2) * 80 - 40, 0));
      tg.quaternion.setFromUnitVectors(V(0, 0, -1), TOW_DIR);
      m.flames.forEach((f, k) => { const b = m.baseFlame[k]; f.scale.set(b, b, b * 6 * (0.9 + this.rand() * 0.2)); });
      pos.setXYZ(i * 2, tg.position.x, tg.position.y, tg.position.z); pos.setXYZ(i * 2 + 1, bow.x, bow.y, bow.z);
    });
    pos.needsUpdate = true;
    this.courier.group.position.copy(g.position).addScaledVector(PERP, -700).add(V(0, 220, 0)).addScaledVector(TOW_DIR, 300);
    this.courier.group.quaternion.setFromUnitVectors(V(0, 0, -1), TOW_DIR);
    this.courier.crateGlows.forEach((s, i) => { s.material.opacity = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(t * 5 + i * 1.7)); });
    const cp = this.courier.group.position;
    this.contract.position.copy(cp).add(V(0, 200, 0)); this.contract.lookAt(this.camera.position);
    this.paid.position.copy(cp).add(V(0, 120, 0)); this.paid.lookAt(this.camera.position);
  }

  /** the crews' pay floats off the hull to a waiting Scrap Comet, each piece labelled */
  private updatePay(t: number) {
    const on = t >= SHOT.pay - 0.2 && t < SHOT.flare;
    this.payee.group.visible = on;
    this.payee.group.position.set(90, 580, 780); this.payee.group.rotation.set(0, Math.PI * 0.85, Math.sin(t) * 0.05);
    this.payee.flames.forEach((f, i) => { const b = this.payee.baseFlame[i]; f.scale.set(b, b, b * 1.4); });
    for (const p of this.pay) {
      p.m.visible = on;
      const u = smooth((t - p.at) / 2.6);
      p.m.position.copy(p.from).lerp(this.payee.group.position, u * 0.82); p.m.rotation.set(t * 0.3, t * 0.4, 0);
      p.label.position.copy(p.m.position).add(V(0, 60, 0)); p.label.lookAt(this.camera.position);
      fade(p.label, on && t > p.at ? Math.min(1, (t - p.at) * 2) * (1 - smooth((t - p.at - 2.6) / 0.6)) : 0);
    }
  }

  /** the alley lights blink amber, then the flare's wave sweeps down the sun side of the plate; the Scrapper in the shade waits it out */
  private updateFlare(t: number) {
    const on = t >= SHOT.flare - 0.2 && t < SHOT.hooks;
    this.plate.visible = on;
    if (!on) return;
    const u = t - SHOT.flare, warn = u < 1.4, sweep = (u - 1.4) / 2.0;
    for (const l of this.alleyLights) { l.material.color.setHex(warn ? 0xffb020 : 0xff3020); l.material.opacity = Math.sin(t * (warn ? 12 + u * 14 : 20)) > 0 ? 1 : 0.2; }
    const live = sweep > 0 && sweep < 1.3;
    (this.wave.material as THREE.MeshBasicMaterial).opacity = live ? 0.85 : 0; (this.waveCore.material as THREE.MeshBasicMaterial).opacity = live ? 0.5 : 0;
    this.waveG.position.z = 900 - sweep * 1800;
    if (live && this.rand() < 0.6) this.sparks.emit(_w.copy(this.plate.position).add(V(10, (this.rand() - 0.5) * 200, this.waveG.position.z)), 14, SPARK, t, 0.5);
    if (live && !this.waveG.userData.boomed) { this.waveG.userData.boomed = true; this.onBlast?.(0.25, false); }
    this.hider.group.rotation.set(0, Math.PI, Math.sin(t * 2) * 0.04);
    this.hider.flames.forEach((f, i) => { const b = this.hider.baseFlame[i]; f.scale.set(b, b, b * 1.2); });
  }

  /** the Scrappers racing toward the star; Vex hooks AURELIAN, reels in, swings out and slingshots past */
  private updateRace(t: number) {
    const show = t >= SHOT.hooks;
    const u0 = t - SHOT.hooks, base = RZ - u0 * RACE_V;
    const pu = t - SHOT.pass;
    this.pack.forEach((m, i) => {
      const p = PACK[i], g = m.group; g.visible = show;
      if (!show) return;
      let x = p.x + Math.sin(u0 * 1.3 + i) * 5, y = p.y + Math.sin(u0 * 1.1 + i * 2) * 4, lag = p.lag, roll = Math.sin(u0 * 1.5 + i) * 0.12, thrust = 7;
      if (i === 0 && pu > 0) {
        // Vex: close the gap on the cable, swing out round, let go and pass
        const reel = smooth((pu - HOOK.hit) / (HOOK.release - HOOK.hit)), past = smooth((pu - HOOK.release) / (HOOK.clear - HOOK.release));
        lag = p.lag + reel * 100 + past * 120; // 0 → 100 behind the target's 130 → 250, well past it
        x = p.x + Math.sin(reel * Math.PI * 0.5) * 60 * (1 - past * 0.7);
        roll += -reel * 0.6 * (1 - past) + past * 0.25 * (1 - past);
        thrust = pu > HOOK.release && pu < HOOK.clear ? 14 : 7;
      }
      if (i === 1 && pu > HOOK.release) { x = p.x - smooth((pu - HOOK.release) / 1.2) * 14; roll -= 0.3 * Math.sin(Math.min(1, (pu - HOOK.release) / 1.2) * Math.PI); }
      g.position.set(RX + x, y, base - lag);
      g.rotation.set(0, 0, roll);
      m.flames.forEach((f, k) => { const b = m.baseFlame[k]; f.scale.set(b, b, b * thrust * (0.9 + this.rand() * 0.2)); });
      for (const s of m.glows) this.sparks.emit(s.getWorldPosition(_w), 4, m.engineColor, t, 0.35);
    });
    for (const r of this.rings) { r.g.visible = show && t >= SHOT.pass; r.glow.material.opacity = 0.2 + 0.1 * Math.sin(t * 3); }
    // the hook: the head flies out, then a taut glowing cable with beads streaming toward the target, then gone
    const vex = this.pack[0].group.position, tgt = this.pack[1].group.position;
    const flying = show && pu >= HOOK.fire && pu < HOOK.hit, taut = show && pu >= HOOK.hit && pu < HOOK.release;
    this.hookHead.visible = flying || taut; this.hookLine.visible = flying || taut; this.beads.visible = taut;
    if (flying || taut) {
      const f = flying ? smooth((pu - HOOK.fire) / (HOOK.hit - HOOK.fire)) : 1;
      _a.copy(vex).add(V(0, 0, -10)); _w.copy(_a).lerp(tgt, f);
      this.hookHead.position.copy(_w); this.hookHead.scale.setScalar(taut ? 26 : 18);
      const lp = this.hookLine.geometry.attributes.position as THREE.BufferAttribute;
      lp.setXYZ(0, _a.x, _a.y, _a.z); lp.setXYZ(1, _w.x, _w.y, _w.z); lp.needsUpdate = true;
      (this.hookLine.material as THREE.LineBasicMaterial).color.copy(CABLE).multiplyScalar(taut ? 1.4 + 0.4 * Math.sin(t * 30) : 1);
      if (taut) {
        const bp = this.beads.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < 24; i++) { const s = ((i / 24) + t * 1.6) % 1; _v.copy(_a).lerp(_w, s); bp.setXYZ(i, _v.x, _v.y, _v.z); }
        bp.needsUpdate = true;
      }
    }
    if (show && pu >= HOOK.hit && !this.hooked) {
      this.hooked = true; this.onClang?.(0.7);
      for (let i = 0; i < 30; i++) this.sparks.emit(_v.copy(tgt).add(V((this.rand() - 0.5) * 16, (this.rand() - 0.5) * 10, (this.rand() - 0.5) * 16)), 4 + this.rand() * 6, SPARK, t, 0.5);
    }
    if (show && pu >= HOOK.release && !this.released) {
      this.released = true; this.onBlast?.(0.15, false);
      for (let i = 0; i < 40; i++) this.sparks.emit(_v.copy(vex).add(V((this.rand() - 0.5) * 30, (this.rand() - 0.5) * 20, 20 + this.rand() * 40)), 6 + this.rand() * 8, CABLE, t, 0.6);
    }
  }

  dispose() {
    disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]);
  }
}
