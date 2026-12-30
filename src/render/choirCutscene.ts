import * as THREE from 'three';
import { Blasts, Bolts, FACTIONS, Particles } from './battle';
import { glowSprite } from './ashfall';
import { buildCapital, familyMaterials, type BuiltCapital } from './capitalRegistry';
import { brokenHalf, hullTop } from './capitalScene';
import { buildShip, type ShipModel } from './shipMesh';
import { holoSignTexture } from './textures';
import { interceptorGeometry, EYE_AT } from './choir';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { CIRCUIT_SCENES, storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { blink } from './comfort';

/**
 * Circuit 08's opener, "The First Volley", in about 82 seconds (shot in 46 seconds of story time, slowed so each line
 * can be read): who shot first, shown. The graveyard today, then twelve years back to the morning of the talks: forty
 * interceptors stood down beside their flagship, guns safe, pilots asleep. At 06:11:00 Node 0, on the flagship's spine,
 * wakes and sings: a ring of light sweeps the wing, and the banner says what the order was and who signed it (a key,
 * not a person). Thirty-nine targeting eyes turn red and their sight lines reach out to the Thrask fleet, hailing on
 * the open channel; one eye, CH-07's, stays blue. At 06:11:01 the thirty-nine fire with nobody's hand on a stick, and
 * CH-07 does not. The Thrask ships burn, and three seconds later the first human order of the battle comes: return
 * fire. Then now: the same thirty-nine, dark and drifting, until racers come through the ranks and the eyes wake and
 * turn toward them, Echo Drones first; one gun locks a drone and fires. Captions are DOM (ui/cutsceneUi.ts).
 */

const LENGTH = CIRCUIT_SCENES.c8.length;
/** the scene's own clock (see `beats` in data/circuitScenes.ts): the shots below are timed in it, to STORY_END */
const CLOCK = storyClock(CIRCUIT_SCENES.c8.beats), STORY_END = CLOCK(LENGTH);
const SHOT = { then: 4.6, node: 9.4, turn: 14.2, volley: 18.8, reply: 23.6, now: 28.2, race: 33.0, end: 40.4 };
/** the moment of the volley, in scene time */
const FIRE_AT = SHOT.volley + 0.6;
const COLS = 8, ROWS = 5, N = COLS * ROWS, K7 = 6; // CH-07 is the seventh in the front rank
const FLAG = new THREE.Vector3(0, 260, 1900), NODE = new THREE.Vector3(0, 720, 1500);
const THRASK = [new THREE.Vector3(-1500, 200, -9000), new THREE.Vector3(1700, -300, -10500)];
const EYE_RED = 0xff2a3a, EYE_BLUE = 0x3ff0ff, SAFE = 0x7cc4ff;
/** the race through the graveyard today: racers heading +Z, down the gaps between the columns */
const RACE = [
  { kind: 'drone' as const, livery: '#5fd8ff', x: 0, y: 6, lag: 0 }, { kind: 'drone' as const, livery: '#9ff4ff', x: 100, y: -8, lag: 70 },
  { kind: 'scrap' as const, livery: undefined, x: -100, y: 4, lag: 120 }, { kind: 'drone' as const, livery: '#b0a8ff', x: 0, y: -14, lag: 190 },
  { kind: 'drone' as const, livery: '#7ab8ff', x: 200, y: 10, lag: 260 },
];
const RACE_V = 300, RACE_Z0 = -1500;
/** the gun that takes a shot at a drone in the race, and when (seconds after SHOT.race) */
const GUN = 21, LOCK = { track: 1.6, lock: 3.0, fire: 4.0 }, VICTIM = 1;

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SPARK = new THREE.Color(0xff8090), SONGC = new THREE.Color(0xbfe6ff);

const banner = (text: string, color: string, w: number, h: number) =>
  new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: holoSignTexture(text, color), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
const fade = (m: THREE.Mesh, o: number) => { (m.material as THREE.MeshBasicMaterial).opacity = o; };
const window1 = (t: number, a: number, b: number, inS = 0.4, outS = 0.4) => Math.min(smooth((t - a) / inS), 1 - smooth((t - b + outS) / outS));

interface Unit { home: THREE.Vector3; aim: THREE.Vector3; drift: THREE.Euler; eye: THREE.Sprite; target: THREE.Vector3; serial: number; delay: number }

export class ChoirCutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 60000);
  readonly length = LENGTH;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  time = 0;
  /** story time: `time` slowed by CLOCK; everything in the scene moves on it */
  private st = 0;
  private rand = rng(8011);
  private sparks: Particles; private bolts: Bolts; private replyBolts: Bolts; private shot: Bolts; private blasts: Blasts;
  private hull: THREE.MeshStandardMaterial; private wing: THREE.InstancedMesh; private units: Unit[] = [];
  private sight: THREE.LineSegments; private sightPos: Float32Array; private sightCol: Float32Array;
  private flagThen: BuiltCapital; private flagNow = new THREE.Group(); private thrask: BuiltCapital[] = [];
  private wreck: BuiltCapital[] = [];
  /** Node 0, on the flagship's back */
  private nodeP = NODE.clone();
  private node: THREE.Sprite; private nodeRing: THREE.Mesh;
  private labels: Record<string, THREE.Mesh> = {};
  private racers: ShipModel[] = []; private lockLine: THREE.Line; private downed = false;
  private fired = false; private replied = false; private hitT: { at: number; p: THREE.Vector3 }[] = [];

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', rand = this.rand, scene = this.scene;
    scene.background = sky; scene.environment = null;
    scene.fog = new THREE.FogExp2(0x070c18, 0.00006);
    scene.add(new THREE.HemisphereLight(0xa8c8ff, 0x080a14, 1.0));
    const key = new THREE.DirectionalLight(0xd8e8ff, 2.6); key.position.set(-0.4, 0.6, 0.7).normalize().multiplyScalar(1000); scene.add(key);
    const rim = new THREE.DirectionalLight(0x5f8cff, 1.0); rim.position.set(0.6, -0.2, -0.8).normalize().multiplyScalar(1000); scene.add(rim);
    this.sparks = new Particles(low ? 1200 : 2400, glow, true, 0.6); scene.add(this.sparks.points);
    this.bolts = new Bolts(200, EYE_RED); scene.add(this.bolts.mesh);
    this.replyBolts = new Bolts(160, FACTIONS[1].laser); scene.add(this.replyBolts.mesh);
    this.shot = new Bolts(8, 0xfff0f0); scene.add(this.shot.mesh);
    this.blasts = new Blasts(glow, 90); scene.add(this.blasts.group);

    // the wing: forty interceptors in ranks, noses toward the Thrask fleet (-Z), the flagship behind them
    this.hull = new THREE.MeshStandardMaterial({ color: 0x8a94a8, roughness: 0.45, metalness: 0.8, flatShading: true, envMap: env, envMapIntensity: 0.8 });
    this.wing = new THREE.InstancedMesh(interceptorGeometry(), this.hull, N); scene.add(this.wing);
    const serials = Array.from({ length: 40 }, (_, i) => i + 1);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c, home = V((c - 3.5) * 100, (rand() - 0.5) * 50 + (c % 2) * 20, (r - 2) * 200 + (rand() - 0.5) * 30);
      const tgt = THRASK[c < COLS / 2 ? 0 : 1].clone().add(V((rand() - 0.5) * 1400, (rand() - 0.5) * 300, (rand() - 0.5) * 500));
      const eye = glowSprite(glow, i === K7 ? EYE_BLUE : SAFE, 10, 0.3); scene.add(eye);
      this.units.push({ home, aim: tgt.clone().sub(home).normalize(), drift: new THREE.Euler((rand() - 0.5) * 0.8, (rand() - 0.5) * 1.2, rand() * Math.PI * 2),
        eye, target: tgt, serial: serials[i], delay: (r * COLS + ((c * 5) % COLS)) / N * 2.2 });
    }
    this.sightPos = new Float32Array(N * 6); this.sightCol = new Float32Array(N * 6);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(this.sightPos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(this.sightCol, 3));
    this.sight = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.sight.frustumCulled = false; scene.add(this.sight);

    // the flagship: lit and whole (then), dark and broken-backed (now). Node 0 rides its spine.
    // (both the CSV Dauntless from the capital-ship registry: the same seed builds the same ship, then and now)
    // (this scene looks straight down on her deck under a high key light: her plate is toned down so the deck keeps its
    // detail and Node 0's red reads against it)
    const ff = familyMaterials('coalition');
    for (const m of [ff.mats.hull, ff.mats.panel, ff.mats.trim, ff.mats.dark]) (m as THREE.MeshStandardMaterial).color.multiplyScalar(0.6);
    this.flagThen = buildCapital('coalition.dauntless', { glow, rand: rng(81), quality, length: 2400, materials: ff });
    this.flagThen.group.position.copy(FLAG); this.flagThen.group.rotation.y = Math.PI / 2; scene.add(this.flagThen.group);
    this.nodeP.y = hullTop(this.flagThen.group, NODE.x, NODE.z, NODE.y - 300) + 160; // over her bridge, clear of the deck
    // now: her back broken, the two halves drifting apart, cold, the Belt's salvage cuts in her flanks
    const wf = familyMaterials('coalition', 'wrecked');
    for (const end of ['engines', 'bow'] as const) {
      const h = brokenHalf('coalition.dauntless', end, { glow, rand: rng(81), quality, length: 2400, state: 'wrecked', materials: wf });
      h.group.rotation.y = end === 'bow' ? 0 : Math.PI; // both run out from the break, the stern back along -X
      if (end === 'bow') { h.group.position.set(60, -40, 30); h.group.rotation.set(0.05, 0.12, -0.18); }
      this.flagNow.add(h.group); this.wreck.push(h);
    }
    this.flagNow.position.copy(FLAG); this.flagNow.rotation.set(0.08, Math.PI / 2 + 0.06, 0.22); scene.add(this.flagNow);
    this.node = glowSprite(glow, SAFE, 160, 0.4); this.node.position.copy(this.nodeP); scene.add(this.node);
    this.nodeRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 6, 64), new THREE.MeshBasicMaterial({ color: 0xe0f2ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.nodeRing.position.copy(this.nodeP); this.nodeRing.rotation.x = Math.PI / 2; scene.add(this.nodeRing);

    // the Thrask fleet, out ahead, waiting to talk: the Unbroken Oath and a dreadnought
    const tfam = familyMaterials('thrask');
    THRASK.forEach((p, i) => {
      const t = buildCapital(i ? 'thrask.dreadnought' : 'thrask.unbroken-oath', { glow, rand, quality, length: i ? 2000 : 2400, materials: tfam });
      t.group.position.copy(p); t.group.rotation.y = Math.PI / 2 + (i ? 0.3 : -0.2); scene.add(t.group); this.thrask.push(t);
    });

    // the banners: time stamps over the wing, as the fire log has them
    const L = (id: string, text: string, color: string, w: number) => { const m = banner(text, color, w, 56); scene.add(m); this.labels[id] = m; };
    L('safe', '05:58 · STAND DOWN · GUNS SAFE · PILOTS ASLEEP', '#7cc4ff', 640);
    L('order', 'NODE 0 · 06:11:00 · ORDER: FIRE · ALL TARGETS', '#ff4050', 640);
    L('signed', 'SIGNED: HDS FIELD SUPPORT · HUMAN INPUT: NONE', '#ffd04a', 640);
    L('hands', '06:11:00.6 · PILOT HANDS ON STICKS: 0', '#ff8090', 560);
    L('fire', '06:11:01 · 39 UNITS FIRE', '#ff4050', 460);
    L('refused', 'CH-07 · VOLLEY REFUSED', '#3ff0ff', 300);
    L('human', '06:11:04 · FIRST HUMAN ORDER: "RETURN FIRE"', '#ff9a50', 640);
    L('now', 'TWELVE YEARS LATER', '#bfe6ff', 360);

    // the race today: Echo Drones and a Scrapper through the ranks; and the gun's lock line
    for (const p of RACE) { const m = buildShip(p.kind, glow, env, p.livery); m.group.scale.setScalar(3.4); m.group.visible = false; scene.add(m.group); this.racers.push(m); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(new Array(6).fill(0), 3));
    this.lockLine = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: EYE_RED, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.lockLine.frustumCulled = false; this.lockLine.visible = false; scene.add(this.lockLine);

    // dust and the far dead of the battle
    const em: number[] = [];
    for (let i = 0; i < (low ? 1400 : 2800); i++) em.push((rand() - 0.5) * 20000, (rand() - 0.5) * 6000, (rand() - 0.5) * 24000);
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(em, 3));
    scene.add(new THREE.Points(eg, new THREE.PointsMaterial({ color: 0x9ab8e8, size: 3, map: glow, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.place(0);
    this.shoot(0);
  }

  get done() { return this.time >= LENGTH; }
  private get then() { return this.st >= SHOT.then && this.st < SHOT.now; }

  /** the camera, shot by shot */
  private shoot(t: number) {
    const cam = this.camera; let k: number;
    const k7 = this.units[K7].home;
    if (t < SHOT.then) { k = smooth(t / SHOT.then); _v.set(-820, 420, -1250).lerp(V(-560, 260, -950), k); _w.set(0, 40, 300); }
    else if (t < SHOT.node) {
      // along the front rank, low: cockpits shut, eyes calm blue
      k = smooth((t - SHOT.then) / (SHOT.node - SHOT.then));
      _v.set(-330 + k * 200, 34, -520 + k * 20); _w.set(-150 + k * 180, 4, -400);
    }
    else if (t < SHOT.turn) {
      // up to the flagship's spine: Node 0 wakes and the note sweeps out over the wing
      k = smooth((t - SHOT.node) / (SHOT.turn - SHOT.node));
      _v.set(900 - k * 300, 1100 - k * 200, 400 + k * 200); _w.copy(this.nodeP).lerp(V(0, 0, -200), smooth((t - SHOT.node - 1.8) / 2.5));
    }
    else if (t < SHOT.volley) {
      // over the wing's shoulder toward the Thrask fleet: the eyes go red and the sight lines reach out
      k = smooth((t - SHOT.turn) / (SHOT.volley - SHOT.turn));
      _v.set(140, 240 - k * 60, 900 - k * 200); _w.set(0, -40, -5000);
    }
    else if (t < SHOT.reply) {
      const u = t - SHOT.volley;
      if (u < 2.9) { k = smooth(u / 2.9); _v.set(-60, 150 - k * 40, 620 - k * 120); _w.set(0, -30, -5000); }
      else {
        // CH-07, close: blue eye, cold guns, its sisters firing past it
        k = smooth((u - 2.9) / (SHOT.reply - SHOT.volley - 2.9));
        _v.copy(k7).add(V(70 - k * 20, 26, -110 + k * 20)); _w.copy(k7).add(V(0, 0, -20));
      }
    }
    else if (t < SHOT.now) {
      // from the Thrask line: their ships burning, and their reply going back down the line at the wing
      k = smooth((t - SHOT.reply) / (SHOT.now - SHOT.reply));
      _v.copy(THRASK[0]).add(V(900 - k * 200, 520, -2400 + k * 300)); _w.copy(THRASK[0]).lerp(V(0, 0, 0), 0.35 + k * 0.2);
    }
    else if (t < SHOT.race) {
      // now: low through the dark ranks, the eyes dim
      k = smooth((t - SHOT.now) / (SHOT.race - SHOT.now));
      _v.set(-260 + k * 120, 40, -900 + k * 500); _w.set(60, 0, 300);
    }
    else if (t < SHOT.end) {
      // the race: chasing the drones down a gap in the ranks; the eyes turn to follow; a gun locks a drone and fires
      const lead = this.racers[0].group.position, u = t - SHOT.race;
      const side = smooth((u - 2.4) / 1.6);
      _v.copy(lead).add(V(-40 - side * 110, 30 + side * 10, -150 + side * 40)); _w.copy(lead).add(V(side * 40, 0, 200));
    }
    else { k = smooth((t - SHOT.end) / (STORY_END - SHOT.end)); const lead = this.racers[0].group.position; _v.copy(lead).add(V(30, 70 + k * 120, -260 - k * 400)); _w.copy(lead).add(V(0, 60, 1200)); }
    cam.position.copy(_v); cam.lookAt(_w);
  }

  update(dt: number, viewH: number) {
    this.time += dt; const t = CLOCK(this.time); dt = t - this.st; this.st = t;
    this.place(t);
    this.updateSong(t);
    this.updateVolley(t, dt);
    this.updateRace(t);
    this.updateLabels(t);
    this.bolts.update(dt); this.replyBolts.update(dt); this.shot.update(dt); this.blasts.update(dt);
    this.sparks.update(t, viewH);
    this.shoot(t);
  }

  /** where every interceptor points, how its eye looks, and its sight line: calm, turning, firing (then); dark, waking for racers (now) */
  private place(t: number) {
    const then = this.then, racing = t >= SHOT.race;
    this.flagThen.group.visible = then; this.flagNow.visible = !then;
    if (!then) for (const h of this.wreck) { h.update(t); for (const l of h.lights) l.sp.material.opacity = Math.sin(t * l.rate * 6.283 + l.ph) > 0.7 ? 0.9 : 0.05; }
    for (const s of this.thrask) s.group.visible = then;
    this.hull.color.setHex(then ? 0x8a94a8 : 0x4a5262);
    const col = new THREE.Color();
    this.units.forEach((u, i) => {
      // aim: straight ahead until the order, then a turn onto its target (CH-07 holds); now: adrift, or tracking a racer
      const turn = then && i !== K7 ? smooth((t - SHOT.turn - u.delay * 0.6) / 1.2) : 0;
      let watch: THREE.Vector3 | null = null;
      if (!then && racing) {
        const r = this.racers.find(m => m.group.visible && Math.abs(m.group.position.z - u.home.z) < 520 && m.group.position.z < u.home.z + 160);
        if (r) watch = r.group.position;
      }
      if (then) {
        _a.set(0, 0, -1).lerp(u.aim, turn).normalize();
        _q.setFromUnitVectors(V(0, 0, -1), _a);
      } else {
        _q.setFromEuler(u.drift);
        if (watch) { const k = smooth((t - SHOT.race) / 0.8); _a.copy(watch).sub(u.home).normalize(); const qa = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), _a); _q.slerp(qa, 0.7 * k); }
      }
      const bob = Math.sin(t * 0.5 + i) * (then ? 1.5 : 4);
      _v.copy(u.home).add(V(0, bob, 0));
      this.wing.setMatrixAt(i, _m.compose(_v, _q, _s.setScalar(1)));
      u.eye.position.copy(EYE_AT).applyQuaternion(_q).add(_v);
      // the eye
      let c = SAFE, op = 0.35, size = 10;
      if (then) {
        if (i === K7) { c = EYE_BLUE; op = 0.8; size = 14; }
        else if (t > SHOT.node + 1.2 + u.delay * 0.4 && t < SHOT.now) { c = EYE_RED; op = 0.55 + turn * 0.45; size = 10 + turn * 10; }
      } else {
        c = i === K7 ? 0x223040 : EYE_RED; op = watch ? 0.9 : 0.18 + 0.1 * Math.sin(t * 1.3 + i); size = watch ? 13 : 7;
      }
      u.eye.material.color.setHex(c); u.eye.material.opacity = op; u.eye.scale.setScalar(size);
      // its sight line: to its target (then, once turned), or to the racer it is watching (now)
      const e = u.eye.position, to = then ? u.target : watch;
      const on = then ? (i !== K7 && turn > 0.05 && t < FIRE_AT + 3.5 ? turn : 0) : watch ? 0.7 : 0;
      this.sightPos.set([e.x, e.y, e.z], i * 6);
      if (on > 0 && to) { _w.copy(to).sub(e); const len = then ? Math.min(1, on * 1.4) : 1; this.sightPos.set([e.x + _w.x * len, e.y + _w.y * len, e.z + _w.z * len], i * 6 + 3); }
      else this.sightPos.set([e.x, e.y, e.z], i * 6 + 3);
      col.setHex(EYE_RED).multiplyScalar(on * 0.55);
      this.sightCol.set([col.r, col.g, col.b, col.r * 0.15, col.g * 0.15, col.b * 0.15], i * 6);
    });
    this.wing.instanceMatrix.needsUpdate = true;
    this.sight.geometry.attributes.position.needsUpdate = true; this.sight.geometry.attributes.color.needsUpdate = true;
  }

  /** Node 0 wakes: its eye goes from calm blue to red, and the note sweeps out across the wing as a widening ring */
  private updateSong(t: number) {
    const then = this.then; this.node.visible = then; this.nodeRing.visible = then;
    if (!then) return;
    const u = t - SHOT.node, woke = u > 0.6;
    this.node.material.color.setHex(woke ? EYE_RED : SAFE);
    this.node.material.opacity = woke ? 0.85 + 0.15 * Math.sin(t * 20) : 0.4; this.node.scale.setScalar(woke ? 260 + Math.max(0, 1 - (u - 0.6)) * 300 : 160);
    const ring = (u - 1.0) / 2.6, live = ring > 0 && ring < 1;
    (this.nodeRing.material as THREE.MeshBasicMaterial).opacity = live ? 0.8 * (1 - ring) : 0;
    this.nodeRing.scale.setScalar(60 + ring * 2600);
    if (live && !this.nodeRing.userData.sung) { this.nodeRing.userData.sung = true; this.onClang?.(0.25); }
    if (live && this.rand() < 0.5) { const a = this.rand() * Math.PI * 2, r = 60 + ring * 2600; this.sparks.emit(_v.copy(this.nodeP).add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), 20, SONGC, t, 0.6); }
  }

  /** 06:11:01: thirty-nine guns fire on the Thrask line (not CH-07); the Thrask ships burn; three seconds on, they fire back */
  private updateVolley(t: number, dt: number) {
    this.bolts.mesh.visible = this.replyBolts.mesh.visible = this.then;
    if (!this.then) return;
    const u = t - FIRE_AT;
    if (u > 0 && u < 3.2 && this.rand() < dt * 60) {
      for (let n = 0; n < 4; n++) {
        const i = Math.floor(this.rand() * N); if (i === K7) continue;
        const un = this.units[i]; _a.copy(un.target).add(V((this.rand() - 0.5) * 200, (this.rand() - 0.5) * 80, 0));
        this.bolts.fire(un.eye.position, _a, 2600, 160, 3.2);
        this.blasts.flash(un.eye.position, EYE_RED, 30, 0.12);
        this.hitT.push({ at: t + un.eye.position.distanceTo(_a) / 2600, p: _a.clone() });
      }
    }
    if (u > 0 && !this.fired) { this.fired = true; this.onBlast?.(0.6, true); }
    for (let i = this.hitT.length - 1; i >= 0; i--) {
      const h = this.hitT[i]; if (h.at > t) continue;
      this.hitT.splice(i, 1);
      if (this.rand() < 0.4) { this.blasts.boom(h.p, 220 + this.rand() * 260); this.onBlast?.(0.2, false); }
    }
    for (const s of this.thrask) for (const l of s.lights) l.sp.material.opacity = Math.sin(t * l.rate * 3 + l.ph) > 0 ? 1 : 0.2;
    // the reply: the first human order, three seconds after the volley
    const r = t - (FIRE_AT + 3.0);
    if (r > 0 && !this.replied) { this.replied = true; this.onBlast?.(0.4, false); }
    if (r > 0 && this.rand() < dt * 30) {
      const s = this.thrask[Math.floor(this.rand() * 2)], tur = s.turrets[Math.floor(this.rand() * s.turrets.length)];
      if (tur) {
        s.group.localToWorld(_v.copy(tur));
        _a.set((this.rand() - 0.5) * 900, (this.rand() - 0.5) * 200, (this.rand() - 0.5) * 900).add(this.rand() < 0.5 ? FLAG : V(0, 0, 0));
        this.replyBolts.fire(_v, _a, 2400, 200, 5);
      }
    }
  }

  /** now: racers through the ranks; the eyes wake and follow them; one gun tracks a drone, locks, fires */
  private updateRace(t: number) {
    const show = t >= SHOT.race, u = t - SHOT.race;
    this.racers.forEach((m, i) => {
      const p = RACE[i], g = m.group;
      g.visible = show && !(i === VICTIM && this.downed);
      if (!g.visible) return;
      g.position.set(p.x + Math.sin(u * 1.2 + i) * 6, p.y + Math.sin(u * 1.1 + i * 2) * 4, RACE_Z0 + u * RACE_V - p.lag);
      g.rotation.set(0, Math.PI, Math.sin(u * 1.5 + i) * 0.15); // nose +Z
      m.flames.forEach((f, k) => { const b = m.baseFlame[k]; f.scale.set(b, b, b * 7 * (0.9 + this.rand() * 0.2)); });
      for (const s of m.glows) this.sparks.emit(s.getWorldPosition(_w), 3, m.engineColor, t, 0.3);
    });
    // the gun: CH-22's hull, tracking the second drone; the red line sweeps, freezes (locked), blinks, fires
    const gun = this.units[GUN], victim = this.racers[VICTIM].group.position;
    const tracking = show && u > LOCK.track && u < LOCK.fire + 0.3 && !this.downed;
    this.lockLine.visible = tracking;
    if (tracking) {
      const locked = u > LOCK.lock;
      if (!locked || !this.lockLine.userData.frozen) this.lockLine.userData.frozen = locked ? victim.clone().add(V(0, 0, 40)) : null;
      const to: THREE.Vector3 = this.lockLine.userData.frozen ?? _w.copy(victim).add(V(Math.sin(u * 5) * 30 * (1 - (u - LOCK.track) / 1.4), 0, 0));
      const lp = this.lockLine.geometry.attributes.position as THREE.BufferAttribute, e = gun.eye.position;
      _a.copy(to).sub(e).multiplyScalar(1.6).add(e);
      lp.setXYZ(0, e.x, e.y, e.z); lp.setXYZ(1, _a.x, _a.y, _a.z); lp.needsUpdate = true;
      (this.lockLine.material as THREE.LineBasicMaterial).opacity = locked ? (Math.sin(t * blink(40)) > 0 ? 1 : 0.3) : 0.6;
      gun.eye.scale.setScalar(locked ? 30 : 24); gun.eye.material.opacity = 1;
    }
    if (show && u > LOCK.fire && !this.downed) {
      this.downed = true;
      const e = gun.eye.position; this.shot.fire(e, victim, 4000, 260, 6);
      this.blasts.flash(e, 0xffffff, 60, 0.2);
      this.blasts.boom(victim.clone(), 140); this.onBlast?.(0.5, false);
      for (let i = 0; i < 40; i++) this.sparks.emit(_v.copy(victim).add(V((this.rand() - 0.5) * 30, (this.rand() - 0.5) * 20, (this.rand() - 0.5) * 30)), 6 + this.rand() * 8, SPARK, t, 0.7);
    }
  }

  /** the time stamps, as the fire log has them, hung over the wing */
  private updateLabels(t: number) {
    const L = this.labels, cam = this.camera.position;
    const put = (id: string, p: THREE.Vector3, o: number) => { const m = L[id]; m.position.copy(p); m.lookAt(cam); fade(m, o); };
    put('safe', V(-60, 34, -430), window1(t, SHOT.then + 0.8, SHOT.node));
    put('order', V(0, this.nodeP.y + 220, NODE.z - 200), window1(t, SHOT.node + 0.8, SHOT.turn));
    put('signed', V(0, this.nodeP.y + 150, NODE.z - 200), window1(t, SHOT.node + 2.0, SHOT.turn));
    put('hands', V(140, 140, 400), window1(t, SHOT.turn + 1.2, SHOT.volley));
    put('fire', V(-60, 110, 300), window1(t, FIRE_AT, SHOT.volley + 2.9));
    put('refused', this.units[K7].home.clone().add(V(0, 24, -20)), window1(t, SHOT.volley + 3.1, SHOT.reply));
    put('human', THRASK[0].clone().add(V(0, 900, 700)), window1(t, SHOT.reply + 0.6, SHOT.now));
    put('now', V(-40, 50, -150), window1(t, SHOT.now + 0.4, SHOT.race - 0.6)); // ahead of the camera's push, not in its path
    for (const id of ['refused']) L[id].scale.setScalar(0.12);
    L.safe.scale.setScalar(0.16); L.hands.scale.setScalar(0.5); L.fire.scale.setScalar(0.5); L.now.scale.setScalar(0.45);
    L.human.scale.setScalar(2.6); L.order.scale.setScalar(1.2); L.signed.scale.setScalar(1.2);
  }

  dispose() {
    disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]);
  }
}
