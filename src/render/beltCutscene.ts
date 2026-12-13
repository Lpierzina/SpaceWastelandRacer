import * as THREE from 'three';
import { Blasts, Particles } from './battle';
import { beltMaterials, beltTexture, box, glowSprite, lumpyRock, oreBarge, ring9Station, rockMaterial, ROCK_COLORS, type BeltMaterials, type SetPiece } from './ashfall';
import { buildShip, type ShipModel } from './shipMesh';
import { CORE_DIR } from './sky';
import { bannerTexture, windowTexture } from './textures';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { CIRCUIT_SCENES } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';

/**
 * Circuit 04's opener, "Ring Nine", in about 36 seconds: Mining Ring 9 turning in the ash; wreck salvage riding an
 * ore line into a Thrask crusher; a dock stacked with humming fire-control core crates; a white-gold Halcyon courier
 * taking them away; the salvage exchange going up in flames with the ash storm rolling in behind it; then the race
 * gates lighting up into the ring and three racers going through. Captions are DOM (ui/cutsceneUi.ts).
 */

const LENGTH = CIRCUIT_SCENES.c4.length;
/** when each shot starts */
const SHOT = { line: 7.6, cores: 13.9, courier: 18.6, fire: 23.4, gates: 28.2 };
const T_LAUNCH = 19.3, T_FIRE = 24.1, T_GATES = 28.7, T_RACE = 30.2, RACE_Z = 2300, RACE_V = 380;
/** the ore line runs along +X into the crusher hall; the exchange hangs off the ring on a pair of girders */
const LINE_Y = -40, LINE_Z = -260, LINE_X0 = -1900, LINE_X1 = -600, CRUSH_X = -556;
const EX = new THREE.Vector3(700, -380, 120);
const DOCK = new THREE.Vector3(250, -34, 150).add(EX);
const GATES = [1800, 1560, 1320, 1080, 840, 600, 360, 0, -320, -640];
const RACERS: { kind: 'hauler' | 'scrap' | 'phantom'; x: number; y: number; lag: number }[] = [
  { kind: 'hauler', x: 6, y: -8, lag: 0 }, { kind: 'scrap', x: -30, y: 12, lag: 90 }, { kind: 'phantom', x: 30, y: 20, lag: 170 },
];

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const FIRE = [new THREE.Color(0xff7a20), new THREE.Color(0xffb040), new THREE.Color(0xff4a10)];
const SMOKE = new THREE.Color(0x2e2620), GOLD = new THREE.Color(0xffd890), SPARK = new THREE.Color(0xffc070);

/** distance from p to the segment ab */
function segDist(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  _a.subVectors(b, a); const k = Math.min(1, Math.max(0, _v.subVectors(p, a).dot(_a) / _a.lengthSq()));
  return _w.copy(a).addScaledVector(_a, k).distanceTo(p);
}

/** A beam of square section from a to b. */
function beam(a: THREE.Vector3, b: THREE.Vector3, w: number, mat: THREE.Material) {
  const len = a.distanceTo(b), m = box(len, w, w, mat);
  m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(X, _v.subVectors(b, a).normalize());
  return m;
}

interface Courier { group: THREE.Group; flames: THREE.Mesh[]; glows: THREE.Sprite[]; cargo: THREE.Group; vel: number }
interface Racer { kind: string; model: ShipModel; x: number; y: number; lag: number }

export class BeltCutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 30000);
  readonly length = LENGTH;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  /** a crusher slamming shut (0..1 loudness) */
  onClang: ((volume: number) => void) | null = null;
  time = 0;
  private rand = rng(4409);
  private mats: BeltMaterials;
  private ring: SetPiece;
  private barges: { g: THREE.Group; v: number }[] = [];
  private belt: THREE.Texture; private buckets: THREE.Group[] = [];
  private jaws: THREE.Group[] = []; private crushLights: THREE.Sprite[] = []; private crushFlash: THREE.Sprite; private shut = false;
  private crates: THREE.Group; private crateGlows: THREE.Sprite[] = [];
  private courier: Courier;
  private exchange = new THREE.Group(); private exMat: THREE.MeshStandardMaterial; private exFires: THREE.Sprite[] = []; private exLight: THREE.PointLight;
  private chunks: { m: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3 }[] = [];
  private storm = new THREE.Group(); private stormMats: { m: THREE.SpriteMaterial; o: number }[] = []; private lightning: { sp: THREE.Sprite; next: number; t: number }[] = [];
  private gates: { mat: THREE.MeshBasicMaterial; beacons: THREE.Sprite[]; flash: THREE.Sprite; lit: boolean; at: number }[] = [];
  private racers: Racer[] = [];
  private blasts: Blasts; private fire: Particles; private smoke: Particles; private trails: Particles;
  private booms = [
    { t: T_FIRE, p: V(0, 20, 90), size: 440, big: true }, { t: T_FIRE + 0.22, p: V(-80, 50, 60), size: 260, big: false },
    { t: T_FIRE + 0.5, p: V(70, -10, 85), size: 220, big: false }, { t: T_FIRE + 0.9, p: V(10, 90, 0), size: 180, big: false },
  ];
  private shake = 0;

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', rand = this.rand, scene = this.scene;
    scene.background = sky; scene.environment = null;
    scene.fog = new THREE.FogExp2(0x24170f, 0.00016);
    scene.add(new THREE.HemisphereLight(0xffc89a, 0x1c0f08, 1.1));
    const key = new THREE.DirectionalLight(0xffcf9a, 2.4); key.position.copy(CORE_DIR).multiplyScalar(1000); scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fd4ff, 1.05); rim.position.set(-0.5, 0.2, 0.84).normalize().multiplyScalar(1000); scene.add(rim);
    const mats = this.mats = beltMaterials(env);
    this.blasts = new Blasts(glow, 30);
    // the fireballs go off against the exchange's walls: draw them over it rather than clipped flat by it
    for (const c of this.blasts.group.children) (c as THREE.Sprite).material.depthTest = false;
    this.fire = new Particles(low ? 700 : 1400, glow, true, -0.3);
    this.smoke = new Particles(low ? 900 : 2000, glow, false, 1.6);
    this.trails = new Particles(low ? 900 : 1800, glow, true, 0.4);
    scene.add(this.blasts.group, this.fire.points, this.smoke.points, this.trails.points);

    // Mining Ring 9 (its exchange is built here instead, so it can burn on cue)
    this.ring = ring9Station(mats, glow, rand, false); scene.add(this.ring.group);
    this.buildRocks(low ? 45 : 80);
    for (const [x, y, z, v, len] of [[-1300, 420, -560, 16, 240], [1100, 260, -980, -11, 300], [-500, -620, 900, 9, 200]] as const) {
      const g = oreBarge(len, mats, glow, rand); g.position.set(x, y, z); g.rotation.y = v > 0 ? 0 : Math.PI; scene.add(g); this.barges.push({ g, v });
    }
    this.belt = this.buildLine();
    this.crushFlash = glowSprite(glow, 0xffd0a0, 160, 0); this.crushFlash.position.set(CRUSH_X - 60, LINE_Y + 10, LINE_Z); scene.add(this.crushFlash);
    this.exMat = this.buildExchange();
    this.exLight = new THREE.PointLight(0xff7a30, 0, 700, 1); this.exLight.position.copy(EX).add(V(0, 20, 110)); scene.add(this.exLight);
    this.crates = this.buildCrates();
    this.courier = this.buildCourier();
    this.buildStorm();
    this.buildGates();
    for (const r of RACERS) {
      const model = buildShip(r.kind, glow, env); model.group.scale.setScalar(3); model.group.visible = false; scene.add(model.group);
      this.racers.push({ ...r, model });
    }
    // ash grit hanging everywhere
    const grit: number[] = [];
    for (let i = 0; i < (low ? 1500 : 3000); i++) grit.push((rand() - 0.5) * 5000, (rand() - 0.5) * 2400, (rand() - 0.3) * 5200);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(grit, 3));
    scene.add(new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xc8b4a0, size: 2.2, map: glow, transparent: true, opacity: 0.7, depthWrite: false })));
    this.shoot(0);
  }

  get done() { return this.time >= LENGTH; }

  /** Rocks of the belt: kept off every camera's line of sight to its subject. */
  private buildRocks(count: number) {
    const rand = this.rand;
    const lines: [THREE.Vector3, THREE.Vector3][] = [
      [V(-1500, 420, 2700), V(0, 0, 0)], [V(-760, 170, 1350), V(0, 0, 0)], [V(0, 0, 2600), V(0, 0, -900)], [V(110, 36, 2040), V(0, 0, 0)],
      [V(-1100, 40, -110), V(CRUSH_X, LINE_Y, LINE_Z)], [V(LINE_X0 - 200, LINE_Y, LINE_Z), V(CRUSH_X + 200, LINE_Y, LINE_Z)],
      [EX.clone().add(V(-470, 150, 600)), EX], [DOCK.clone().add(V(-130, 34, 170)), DOCK], [EX.clone().add(V(-150, 30, 420)), EX], [DOCK, DOCK.clone().addScaledVector(CORE_DIR, 4000)],
      [V(-1700, -40, -260), V(0, 0, 0)],
    ];
    const mesh = new THREE.InstancedMesh(lumpyRock(), rockMaterial(this.env), count);
    const col = new THREE.Color(), rigs: number[] = [], p = new THREE.Vector3();
    let n = 0;
    for (let tries = 0; n < count && tries < 4000; tries++) {
      // mostly spread in the belt's plane, a few above and below
      const a = rand() * Math.PI * 2, d = 900 + Math.pow(rand(), 0.8) * 3800;
      p.set(Math.cos(a) * d, (rand() - 0.5) * 900 + (rand() - 0.5) * d * 0.25, Math.sin(a) * d);
      const size = 30 + Math.pow(rand(), 2) * 260 * (0.5 + d / 3200);
      if (lines.some(([a0, b0]) => segDist(p, a0, b0) < size * 1.4 + 160)) continue;
      _q.setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
      mesh.setMatrixAt(n, _m.compose(p, _q, _s.set(size * (0.8 + rand() * 0.5), size * (0.6 + rand() * 0.4), size * (0.8 + rand() * 0.5))));
      mesh.setColorAt(n, col.setHex(ROCK_COLORS[Math.floor(rand() * ROCK_COLORS.length)]));
      if (size > 90 && rand() < 0.5) for (let k = 0; k < 4; k++) rigs.push(p.x + (rand() - 0.5) * size, p.y + size * 0.7, p.z + (rand() - 0.5) * size);
      n++;
    }
    mesh.count = n;
    // the rock the ore line is cut from, with its mining rig
    const src = new THREE.Mesh(lumpyRock(), rockMaterial(this.env)); src.material.color.setHex(0x6e5644);
    src.position.set(LINE_X0 - 150, LINE_Y + 20, LINE_Z - 30); src.scale.set(190, 160, 210); this.scene.add(src);
    for (let k = 0; k < 6; k++) rigs.push(LINE_X0 - 150 + (rand() - 0.5) * 200, LINE_Y + 150 + rand() * 30, LINE_Z - 30 + (rand() - 0.5) * 200);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rigs, 3));
    this.scene.add(mesh, new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffb060, size: 18, map: this.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  }

  /** The ore line: a belt on a truss, lamps and hazard arches, buckets of wreck salvage, the crusher at the end. */
  private buildLine(): THREE.Texture {
    const mats = this.mats, g = new THREE.Group(), len = LINE_X1 - LINE_X0, cx = (LINE_X0 + LINE_X1) / 2, rand = this.rand;
    g.add(box(len, 6, 6, mats.steel, cx, LINE_Y - 6, LINE_Z - 25), box(len, 6, 6, mats.steel, cx, LINE_Y - 6, LINE_Z + 25), box(len, 9, 9, mats.rust, cx, LINE_Y - 50, LINE_Z));
    for (let x = LINE_X0; x < LINE_X1; x += 60) {
      g.add(box(5, 5, 52, mats.rust, x, LINE_Y - 9, LINE_Z));
      for (const z of [-25, 25]) g.add(beam(V(x, LINE_Y - 9, LINE_Z + z), V(x + 30, LINE_Y - 50, LINE_Z), 3.5, mats.steel), beam(V(x + 60, LINE_Y - 9, LINE_Z + z), V(x + 30, LINE_Y - 50, LINE_Z), 3.5, mats.steel));
    }
    for (let x = LINE_X0 + 80, i = 0; x < LINE_X1 - 40; x += 160, i++) {
      if (i % 2 === 0) {
        g.add(box(6, 46, 6, mats.hazard, x, LINE_Y + 20, LINE_Z - 33), box(6, 46, 6, mats.hazard, x, LINE_Y + 20, LINE_Z + 33), box(6, 6, 72, mats.hazard, x, LINE_Y + 44, LINE_Z));
        const l = glowSprite(this.glow, 0xffa040, 30); l.position.set(x, LINE_Y + 50, LINE_Z); g.add(l);
      } else {
        const z = LINE_Z + (i % 4 === 1 ? 40 : -40);
        g.add(box(4, 60, 4, mats.steel, x, LINE_Y + 22, z));
        const l = glowSprite(this.glow, 0xffb060, 36); l.position.set(x, LINE_Y + 54, z); g.add(l);
      }
    }
    const tex = beltTexture(); tex.repeat.set(1, len / 40);
    const geo = new THREE.PlaneGeometry(44, len); geo.rotateZ(-Math.PI / 2); geo.rotateX(-Math.PI / 2);
    const belt = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.1, emissiveMap: tex, emissive: 0x332010 }));
    belt.position.set(cx, LINE_Y - 2, LINE_Z); g.add(belt);
    // buckets of salvage: Coalition hull plate, Thrask armour, girders, and now and then a core crate
    const hullGrey = new THREE.MeshStandardMaterial({ color: 0x8a9098, roughness: 0.5, metalness: 0.7, envMap: this.env, envMapIntensity: 0.6 });
    const thraskRed = new THREE.MeshStandardMaterial({ color: 0x7a3426, roughness: 0.6, metalness: 0.6, envMap: this.env, envMapIntensity: 0.5 });
    const crate = new THREE.MeshStandardMaterial({ color: 0x2e3034, roughness: 0.5, metalness: 0.8 });
    for (let i = 0; i < 12; i++) {
      const b = new THREE.Group();
      b.add(box(30, 3, 32, mats.steel, 0, 1.5, 0), box(3, 16, 32, mats.rust, 13.5, 9, 0), box(3, 16, 32, mats.rust, -13.5, 9, 0), box(30, 16, 3, mats.rust, 0, 9, 14.5), box(30, 16, 3, mats.rust, 0, 9, -14.5));
      const kind = i % 4;
      if (kind === 3) {
        b.add(box(14, 10, 14, crate, 0, 16, 0)); const c = glowSprite(this.glow, 0x3ff0ff, 18, 0.8); c.position.y = 22; b.add(c);
      } else {
        for (let k = 0; k < 3; k++) {
          const m = box(10 + rand() * 14, 3 + rand() * 5, 8 + rand() * 12, kind === 1 ? thraskRed : k === 2 ? mats.steel : hullGrey, (rand() - 0.5) * 8, 14 + k * 3, (rand() - 0.5) * 8);
          m.rotation.set((rand() - 0.5) * 0.9, rand() * 3, (rand() - 0.5) * 0.9); b.add(m);
        }
      }
      b.position.set(0, LINE_Y, LINE_Z); g.add(b); this.buckets.push(b);
    }
    // the crusher: a heavy frame around the belt's end, jaws closing from either side, the crusher hall behind
    g.add(box(120, 40, 140, mats.steel, CRUSH_X, LINE_Y + 96, LINE_Z), box(120, 40, 140, mats.steel, CRUSH_X, LINE_Y - 76, LINE_Z));
    g.add(box(120, 212, 16, mats.rust, CRUSH_X, LINE_Y + 10, LINE_Z - 70), box(120, 212, 16, mats.rust, CRUSH_X, LINE_Y + 10, LINE_Z + 70));
    g.add(box(8, 8, 140, mats.hazard, CRUSH_X - 62, LINE_Y + 74, LINE_Z), box(8, 8, 140, mats.hazard, CRUSH_X - 62, LINE_Y - 54, LINE_Z));
    const hall = box(220, 300, 260, mats.hull, CRUSH_X + 170, LINE_Y + 40, LINE_Z); g.add(hall);
    g.add(box(60, 60, 60, mats.rust, CRUSH_X + 170, LINE_Y + 220, LINE_Z), box(30, 140, 30, mats.steel, CRUSH_X + 220, LINE_Y + 250, LINE_Z - 60));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(110, 21), new THREE.MeshBasicMaterial({ map: bannerTexture('LINE 4', '#ffb040'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sign.position.set(CRUSH_X - 61, LINE_Y + 96, LINE_Z); sign.rotation.y = -Math.PI / 2; g.add(sign);
    const jawMat = [mats.hazard, mats.hazard, mats.rust, mats.rust, mats.steel, mats.steel];
    const tooth = new THREE.ConeGeometry(3, 8, 4);
    for (const dir of [1, -1]) {
      const j = new THREE.Group(); j.add(box(90, 100, 62, jawMat, 0, 0, dir * 31));
      g.add(box(104, 118, 56, mats.rust, CRUSH_X, LINE_Y + 10, LINE_Z + dir * 106));
      for (let x = -40; x <= 40; x += 10) for (const y of [-30, 0, 30]) { const t = new THREE.Mesh(tooth, mats.steel); t.position.set(x, y, -dir * 3); t.rotation.x = dir * Math.PI / 2; j.add(t); }
      j.position.set(CRUSH_X, LINE_Y + 10, LINE_Z); g.add(j); this.jaws.push(j);
    }
    for (const [y, z] of [[LINE_Y + 96, LINE_Z - 72], [LINE_Y + 96, LINE_Z + 72], [LINE_Y - 76, LINE_Z - 72], [LINE_Y - 76, LINE_Z + 72]]) {
      const l = glowSprite(this.glow, 0x40ff80, 24); l.position.set(CRUSH_X - 64, y, z); g.add(l); this.crushLights.push(l);
    }
    this.scene.add(g);
    return tex;
  }

  /** The salvage exchange: a lit block on two girders off the ring, its dock out front, a Thrask barge alongside. */
  private buildExchange() {
    const mats = this.mats, g = this.exchange; g.position.copy(EX);
    const { map, emissive } = windowTexture(41, '#2c2620', true); map.repeat.set(6, 3); emissive.repeat.set(6, 3);
    const win = new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.3, roughness: 0.6, metalness: 0.5 });
    g.add(box(200, 110, 150, win), box(110, 50, 90, mats.steel, 0, 80, -10), box(4, 90, 4, mats.steel, 60, 150, -20));
    const blink = glowSprite(this.glow, 0xff3020, 24); blink.position.set(60, 198, -20); g.add(blink);
    g.add(box(240, 8, 130, mats.rust, 0, -50, 135), box(240, 4, 4, mats.hazard, 0, -46, 200));
    for (let x = -110; x <= 110; x += 44) { const l = glowSprite(this.glow, 0xffa040, 14); l.position.set(x, -42, 200); g.add(l); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(150, 29), new THREE.MeshBasicMaterial({ map: bannerTexture('SALVAGE EXCHANGE', '#ffb040'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sign.position.set(0, 28, 76); g.add(sign);
    // girders up to the ring
    g.add(beam(V(-70, 55, -20), V(-330, 230, -110), 10, mats.rust), beam(V(-20, 55, -50), V(-250, 300, -130), 8, mats.steel));
    for (let i = 0; i < 12; i++) {
      const f = glowSprite(this.glow, i % 2 ? 0xff6a20 : 0xffa040, 18 + this.rand() * 34, 0); f.position.set((this.rand() - 0.5) * 190, (this.rand() - 0.4) * 100, 74 + this.rand() * 6); g.add(f); this.exFires.push(f);
    }
    this.scene.add(g);
    const barge = oreBarge(260, mats, this.glow, this.rand); barge.position.copy(EX).add(V(-330, -40, 140)); this.scene.add(barge);
    return win;
  }

  /** Twelve sealed crates of fire-control cores on the dock, humming. */
  private buildCrates() {
    const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x2e3034, roughness: 0.45, metalness: 0.85, envMap: this.env, envMapIntensity: 0.7 });
    const band = new THREE.MeshBasicMaterial({ color: 0x3ff0ff });
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const x = -54 + c * 30, z = 100 + r * 28;
      g.add(box(20, 15, 20, mat, x, -38.5, z), box(20.6, 1.6, 20.6, band, x, -36, z));
      const s = glowSprite(this.glow, 0x3ff0ff, 26, 0.5); s.position.set(x, -30, z); g.add(s); this.crateGlows.push(s);
    }
    g.position.copy(EX); this.scene.add(g);
    return g;
  }

  /** The Halcyon courier: a pearl-white, gold-trimmed hull, two engines, a cradle under the belly for cargo. Nose along +X. */
  private buildCourier(): Courier {
    const env = this.env, g = new THREE.Group();
    const pearl = new THREE.MeshStandardMaterial({ color: 0xd8d0c2, roughness: 0.32, metalness: 0.35, envMap: env, envMapIntensity: 0.7 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.3, metalness: 1, envMap: env, envMapIntensity: 1, emissive: 0x1a1004 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14), pearl); body.scale.set(50, 8.5, 13); g.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(5.5, 36, 16), pearl); nose.rotation.z = -Math.PI / 2; nose.position.x = 60; g.add(nose);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.05, metalness: 0.3, envMap: env, envMapIntensity: 1.6, emissive: 0x5a4010, emissiveIntensity: 0.4 }));
    canopy.scale.set(14, 4.5, 6.5); canopy.position.set(22, 6.5, 0); g.add(canopy);
    for (const side of [1, -1]) {
      const sh = new THREE.Shape([V(14, 0, 0), V(-30, 0, 0), V(-46, 50, 0), V(-34, 52, 0)].map(p => new THREE.Vector2(p.x, p.y * side)));
      const wg = new THREE.ExtrudeGeometry(sh, { depth: 2, bevelEnabled: false }); wg.rotateX(Math.PI / 2);
      const w = new THREE.Mesh(wg, pearl); w.position.y = 0; g.add(w);
      g.add(beam(V(14, 0.5, 0), V(-34, 0.5, 52 * side), 1.6, gold));
      const tip = glowSprite(this.glow, side > 0 ? 0x40ff80 : 0xff3020, 10); tip.position.set(-40, 1, 52 * side); g.add(tip);
    }
    for (const x of [12, -18]) { const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 32), gold); r.rotation.y = Math.PI / 2; const k = Math.sqrt(1 - (x / 50) ** 2); r.scale.set(13.2 * k, 8.7 * k, 1); r.position.x = x; g.add(r); }
    const logo = new THREE.MeshBasicMaterial({ map: bannerTexture('HALCYON', '#f0d890'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const side of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(36, 7), logo); p.position.set(0, 2, 12.4 * side); if (side < 0) p.rotation.y = Math.PI; g.add(p); }
    const flameGeo = new THREE.ConeGeometry(0.8, 1, 12, 1, true); flameGeo.rotateZ(Math.PI / 2); flameGeo.translate(-0.5, 0, 0);
    const flames: THREE.Mesh[] = [], glows: THREE.Sprite[] = [];
    for (const z of [10, -10]) {
      const n = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4, 30, 16), pearl); n.rotation.z = Math.PI / 2; n.position.set(-38, 0, z); g.add(n);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.6, 8, 20), gold); lip.rotation.y = Math.PI / 2; lip.position.set(-53, 0, z); g.add(lip);
      const s = glowSprite(this.glow, 0xffd890, 16); s.position.set(-55, 0, z); g.add(s); glows.push(s);
      const f = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xfff0c8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
      f.position.set(-54, 0, z); f.scale.set(6, 4, 4); g.add(f); flames.push(f);
    }
    // the cradle and its cargo (loaded during the cut to the courier)
    const cargo = new THREE.Group();
    cargo.add(box(64, 2, 2, gold, -4, -12, 11), box(64, 2, 2, gold, -4, -12, -11));
    const crate = new THREE.MeshStandardMaterial({ color: 0x2e3034, roughness: 0.45, metalness: 0.85 });
    for (let i = 0; i < 4; i++) {
      for (const z of [-6, 6]) { cargo.add(box(13, 10, 11, crate, -26 + i * 15, -17, z)); }
      const s = glowSprite(this.glow, 0x3ff0ff, 18, 0.6); s.position.set(-26 + i * 15, -16, 0); cargo.add(s); this.crateGlows.push(s);
    }
    cargo.visible = false; g.add(cargo);
    g.position.copy(DOCK); this.scene.add(g);
    return { group: g, flames, glows, cargo, vel: 0 };
  }

  /** The ash storm: a wall of dark cloud far behind the ring, lit from inside by lightning. */
  private buildStorm() {
    const rand = this.rand, ash = [0x2a221c, 0x3a2e26, 0x1e1814, 0x46382e, 0x30261e];
    for (let i = 0; i < 80; i++) {
      const sp = glowSprite(this.glow, ash[Math.floor(rand() * ash.length)], 500 + rand() * 900, 0, false);
      sp.position.set(-2000 + rand() * 4800, -1300 + rand() * 2300, -1500 + (rand() - 0.5) * 700);
      this.storm.add(sp); this.stormMats.push({ m: sp.material, o: 0.5 + rand() * 0.4 });
    }
    for (let i = 0; i < 14; i++) {
      const sp = glowSprite(this.glow, rand() < 0.6 ? 0xffe2c0 : 0xffa860, 400 + rand() * 500, 0);
      sp.position.set(-1600 + rand() * 4000, -900 + rand() * 1500, -1300 + (rand() - 0.5) * 500);
      this.storm.add(sp); this.lightning.push({ sp, next: SHOT.fire + rand() * 3, t: 0 });
    }
    this.storm.visible = false; this.scene.add(this.storm);
  }

  /** Race gates from the camera's side into the ring and out the far side, dark until Race Control lights them. */
  private buildGates() {
    const geo = new THREE.TorusGeometry(70, 2.6, 8, 64), strut = new THREE.BoxGeometry(5, 5, 22);
    GATES.forEach((z, i) => {
      const g = new THREE.Group(); g.position.set(0, 0, z);
      const mat = new THREE.MeshBasicMaterial({ color: 0x2a1a10 }); g.add(new THREE.Mesh(geo, mat));
      const beacons: THREE.Sprite[] = [];
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2, s = new THREE.Mesh(strut, this.mats.steel); s.position.set(Math.cos(a) * 74, Math.sin(a) * 74, 0); g.add(s);
        const b = glowSprite(this.glow, 0xff9a3a, 26, 0); b.position.set(Math.cos(a) * 74, Math.sin(a) * 74, 6); g.add(b); beacons.push(b);
      }
      const flash = glowSprite(this.glow, 0xffc070, 300, 0); g.add(flash);
      g.visible = false; this.scene.add(g);
      this.gates.push({ mat, beacons, flash, lit: false, at: T_GATES + i * 0.22 });
    });
  }

  /** Place the camera for time t: one move per shot, plus shake. */
  private shoot(t: number) {
    const cam = this.camera;
    let k: number;
    if (t < SHOT.line) { k = smooth(t / SHOT.line); _v.set(-1500, 420, 2700).lerp(V(-760, 170, 1350), k); _w.set(0, 60, 0).lerp(V(0, -40, 0), k); }
    else if (t < SHOT.cores) { k = (t - SHOT.line) / (SHOT.cores - SHOT.line); _v.set(-1080, 40, -110).lerp(V(-870, 14, -150), k); _w.set(CRUSH_X, LINE_Y, LINE_Z - 10).lerp(V(CRUSH_X - 40, LINE_Y - 8, LINE_Z), k); }
    else if (t < SHOT.courier) { k = smooth((t - SHOT.cores) / (SHOT.courier - SHOT.cores)); _v.copy(EX).add(V(-150, 30, 380)).lerp(_a.copy(EX).add(V(-70, 0, 300)), k); _w.copy(EX).add(V(-6, -42, 130)).lerp(_a.copy(EX).add(V(6, -46, 132)), k); }
    else if (t < SHOT.fire) { k = (t - SHOT.courier) / (SHOT.fire - SHOT.courier); _v.copy(DOCK).add(V(-130, 34, 170)).lerp(_a.copy(DOCK).add(V(-40, 50, 230)), smooth(k)); _w.copy(this.courier.group.position).lerp(DOCK, Math.max(0, 0.5 - k)); }
    else if (t < SHOT.gates) { k = smooth((t - SHOT.fire) / (SHOT.gates - SHOT.fire)); _v.copy(EX).add(V(-470, 150, 600)).lerp(_a.copy(EX).add(V(-360, 100, 470)), k); _w.copy(EX).add(V(0, 10, 0)); }
    else { k = smooth((t - SHOT.gates) / (LENGTH - SHOT.gates)); _v.set(96, 30, 1990).lerp(V(110, 36, 2040), k); _w.set(0, 0, 1100).lerp(V(0, -4, 0), smooth((t - SHOT.gates) / 3.5)); }
    cam.position.copy(_v);
    if (this.shake > 0.01) cam.position.add(_a.set(Math.sin(t * 91) * 1.3, Math.sin(t * 77 + 1), Math.sin(t * 83 + 2)).multiplyScalar(this.shake * 14));
    cam.lookAt(_w);
  }

  update(dt: number, viewH: number) {
    const t0 = this.time, t = (this.time += dt), rand = this.rand;
    this.ring.update(t, dt);
    for (const b of this.barges) b.g.position.x += b.v * dt;
    this.updateLine(t, dt);
    // crates hum
    this.crateGlows.forEach((s, i) => { s.material.opacity = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(t * 5 + i * 1.7)); });
    this.crates.visible = t < SHOT.courier;
    this.updateCourier(t, dt);
    this.updateFire(t0, t, dt);
    this.updateGates(t, dt);
    this.lightning.forEach(l => {
      if (t > l.next) { l.t = 0.16; l.next = t + 0.6 + rand() * 2.2; }
      l.t = Math.max(0, l.t - dt); l.sp.material.opacity = l.t > 0 ? (rand() < 0.7 ? 0.9 : 0.3) * (l.t / 0.16) : 0;
    });
    this.blasts.update(dt);
    this.fire.update(t, viewH); this.smoke.update(t, viewH); this.trails.update(t, viewH);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.shoot(t);
  }

  private updateLine(t: number, dt: number) {
    const span = LINE_X1 - LINE_X0 + 30, speed = 46;
    this.belt.offset.y -= speed * dt / 40;
    this.buckets.forEach((b, i) => { b.position.x = LINE_X0 + 10 + ((i * span / 12 + t * speed) % span); });
    // the jaws: from 8.3 s they slam every 2.4 s, accelerating in, holding, then grinding back open
    const u = t < 8.3 ? -1 : (t - 8.3) % 2.4;
    let open = 1;
    if (u >= 0 && u < 0.35) open = 1 - (u / 0.35) ** 2;
    else if (u >= 0.35 && u < 0.8) open = 0;
    else if (u >= 0.8 && u < 1.4) open = (u - 0.8) / 0.6;
    const gap = 6 + 52 * open;
    this.jaws[0].position.z = LINE_Z + gap; this.jaws[1].position.z = LINE_Z - gap;
    const shut = open === 0;
    const col = shut ? 0xff3020 : u >= 0 && u < 0.35 ? (Math.sin(t * 30) > 0 ? 0xffb020 : 0x402000) : 0x40ff80;
    for (const l of this.crushLights) l.material.color.setHex(col);
    if (shut && !this.shut) {
      this.crushFlash.material.opacity = 1;
      for (let i = 0; i < 18; i++) this.fire.emit(_v.set(CRUSH_X - 50 + (this.rand() - 0.5) * 20, LINE_Y + 8 + (this.rand() - 0.5) * 40, LINE_Z + (this.rand() - 0.5) * 60), 6 + this.rand() * 10, SPARK, t, 0.4 + this.rand() * 0.4);
      for (let i = 0; i < 6; i++) this.smoke.emit(_v.set(CRUSH_X - 70 - this.rand() * 40, LINE_Y + 10 + this.rand() * 40, LINE_Z + (this.rand() - 0.5) * 80), 40 + this.rand() * 30, SMOKE, t, 2 + this.rand());
      if (t >= SHOT.line && t < SHOT.cores) { this.shake = Math.min(0.5, this.shake + 0.25); this.onClang?.(0.9); }
    }
    this.shut = shut;
    this.crushFlash.material.opacity = Math.max(0, this.crushFlash.material.opacity - dt * 3.5);
  }

  /** Docked with its engines ticking over, then off the dock and away toward the sun. */
  private updateCourier(t: number, dt: number) {
    const c = this.courier, g = c.group;
    g.visible = t < SHOT.fire; c.cargo.visible = t >= SHOT.courier;
    let thrust = 0.25;
    if (t >= T_LAUNCH && t < SHOT.fire) {
      const u = t - T_LAUNCH;
      c.vel = u < 1.6 ? 10 + u * 26 : 52 + (u - 1.6) ** 2 * 320;
      thrust = u < 1.6 ? 0.5 : 1;
      _v.copy(X).lerp(_a.copy(CORE_DIR).add(V(0, -0.15, 0.25)).normalize(), smooth(u / 3.2)).normalize();
      g.position.addScaledVector(_v, c.vel * dt);
      _q.setFromUnitVectors(X, _v); g.quaternion.copy(_q).multiply(new THREE.Quaternion().setFromAxisAngle(X, -smooth(u / 2) * 0.35));
      if (u > 1) for (const f of c.glows) this.trails.emit(f.getWorldPosition(_w), 10, GOLD, t, 0.9);
    }
    c.flames.forEach(f => { const b = 4; f.scale.set((4 + thrust * 30) * (0.9 + this.rand() * 0.2), b, b); });
    c.glows.forEach(s => s.scale.setScalar(10 + thrust * 16));
  }

  /** The exchange goes up: three blasts, then fire on every face, smoke, chunks flying, the lights going out. */
  private updateFire(t0: number, t: number, dt: number) {
    const rand = this.rand;
    for (const b of this.booms) if (t0 < b.t && t >= b.t) {
      const p = _v.copy(EX).add(b.p);
      this.blasts.boom(p, b.size);
      for (let i = 0; i < 10; i++) this.smoke.emit(_w.copy(p).add(_a.set(rand() - 0.5, rand() - 0.2, rand() - 0.5).multiplyScalar(b.size * 0.8)), b.size * 0.25, SMOKE, t, 3 + rand() * 2);
      this.shake = Math.min(1.4, this.shake + b.size / 250);
      this.onBlast?.(Math.min(1, b.size / 200), b.big);
      for (let i = 0; i < (b.big ? 50 : 16); i++) this.fire.emit(_w.copy(p).add(_a.set(rand() - 0.5, rand() - 0.4, rand() - 0.3).multiplyScalar(b.size * 0.7)), 20 + rand() * 40, FIRE[Math.floor(rand() * 3)], t, 0.6 + rand() * 0.8);
      if (b.big) {
        this.exMat.emissiveIntensity = 0.15; this.exMat.color.setHex(0x3a3028);
        for (let i = 0; i < 16; i++) {
          const m = box(6 + rand() * 16, 4 + rand() * 10, 6 + rand() * 14, i % 3 ? this.mats.rust : this.exMat);
          m.position.copy(p); this.scene.add(m);
          this.chunks.push({ m, v: V(rand() - 0.5, rand() - 0.2, rand() * 0.8 + 0.2).normalize().multiplyScalar(80 + rand() * 200), spin: V(rand() * 4, rand() * 4, rand() * 4) });
        }
      }
    }
    for (const c of this.chunks) { c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += c.spin.x * dt; c.m.rotation.y += c.spin.y * dt; }
    const burning = t >= T_FIRE;
    this.exFires.forEach((f, i) => { f.material.opacity = burning ? 0.5 + 0.5 * Math.abs(Math.sin(t * (7 + i) + i)) : 0; });
    this.exLight.intensity = burning ? 110 + Math.sin(t * 23) * 30 + Math.sin(t * 9) * 20 : 0;
    if (burning && t < SHOT.gates) {
      const n = Math.round(dt * 70) + (rand() < (dt * 70) % 1 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        _v.copy(EX).add(_a.set((rand() - 0.5) * 200, (rand() - 0.3) * 110, 60 + rand() * 30));
        this.fire.emit(_v, 14 + rand() * 26, FIRE[Math.floor(rand() * 3)], t, 0.5 + rand() * 0.6);
        if (rand() < 0.5) this.smoke.emit(_w.copy(_v).add(_a.set((rand() - 0.5) * 60, 30 + rand() * 160, rand() * 60)), 30 + rand() * 40, SMOKE, t, 2.5 + rand() * 2);
      }
    }
    // the storm rolls in behind it
    this.storm.visible = t >= SHOT.fire;
    if (this.storm.visible) {
      const k = smooth((t - SHOT.fire) / 2.5);
      this.storm.position.z = (t - SHOT.fire) * 45;
      for (const s of this.stormMats) s.m.opacity = s.o * k;
    }
  }

  /** Race Control lights the gates one after another, into the ring; then the racers go through. */
  private updateGates(t: number, dt: number) {
    const show = t >= SHOT.gates;
    for (const g of this.gates) {
      g.flash.parent!.visible = show;
      if (!show) continue;
      if (!g.lit && t >= g.at) { g.lit = true; g.mat.color.setHex(0xff9a3a); g.flash.material.opacity = 1; }
      g.flash.material.opacity = Math.max(0, g.flash.material.opacity - dt * 2.5);
      for (const b of g.beacons) b.material.opacity = g.lit ? (Math.sin(t * 6 + g.at * 3) > -0.2 ? 1 : 0.4) : 0;
    }
    for (const r of this.racers) {
      const u = t - T_RACE, g = r.model.group;
      g.visible = u > 0;
      if (!g.visible) continue;
      g.position.set(r.x + Math.sin(u * 2 + r.lag) * 4, r.y + Math.sin(u * 1.6 + r.lag) * 3, RACE_Z + r.lag - u * RACE_V);
      g.rotation.set(0, 0, Math.sin(u * 2 + r.lag) * 0.25);
      r.model.flames.forEach((f, i) => { const b = r.model.baseFlame[i]; f.scale.set(b, b, b * 8 * (0.9 + this.rand() * 0.2)); });
      for (const s of r.model.glows) this.trails.emit(s.getWorldPosition(_w), 4, r.model.engineColor, t, 0.4);
    }
  }

  dispose() {
    disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]);
  }
}
