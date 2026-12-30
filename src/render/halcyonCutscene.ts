import * as THREE from 'three';
import { Blasts, Particles } from './battle';
import { box, glowSprite } from './ashfall';
import { buildShip, type ShipModel } from './shipMesh';
import { holoSignTexture } from './textures';
import { halcyonMaterials, lineHull, warship, LINE_HULLS, ARC, GO, LIVERY, PLASMA_HOT, SPARK, WARN, WORK, type HalcyonMaterials } from './halcyon';
import { YARD_SUN } from './sky';
import { familyMaterials } from './capitalRegistry';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { CIRCUIT_SCENES, storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { blink, signal } from './comfort';

/**
 * Circuit 09's opener, "The Launch", in about 80 seconds (shot in 46 seconds of story time, slowed so each line can be
 * read). The yard over its ocean world; an assembly line of warships creeping along their docks; crates of batch-7
 * fire-control cores loaded onto two tugs that split for the two fleets. Then the race: under a crane's swinging
 * engine, past a welding arm, through a test engine's exhaust, into a construction tunnel, and out beside the warship
 * they have raced alongside all lap as it starts its launch: engines lighting, gantries swinging clear, warning lights,
 * the clamps closing the corridor under its hull. The final checkpoint is under the bow. The leaders accelerate through
 * as the corridor shuts; the last ship is shut out; the warship lifts away into open space. Captions are DOM
 * (ui/cutsceneUi.ts). Racing runs +Z along x = y = 0.
 */

const LENGTH = CIRCUIT_SCENES.c9.length;
/** the scene's own clock (see `beats` in data/circuitScenes.ts): the shots below are timed in it, to STORY_END */
const CLOCK = storyClock(CIRCUIT_SCENES.c9.beats), STORY_END = CLOCK(LENGTH);
const SHOT = { lines: 4.8, batch: 9.6, works: 14.4, tunnel: 19.2, launch: 24.0, corridor: 28.8, beat: 33.6, lift: 35.6, end: 40.0 };
/** the launch: warning and ignition, clamps closing, shut, lift */
const L = { warn: 24.4, retract: 24.8, close0: 26.0, close1: 34.4, lift: 35.0 };
const SHIP_LEN = 2400, SHIP_Z = 1200, CHECK_Z = 2200, HULL_H = SHIP_LEN * 0.1;
const LINE_Z = -9000, CRANE_Z = -3600, WELD_Z = -2900, TUNNEL = [-1500, -250];
const ENGINES = [{ x: -90, y: -50, z: -2400, at: 15.4 }, { x: 95, y: 55, z: -2050, at: 16.2 }];
/** the lead racer's distance down the course by scene time (straight lines between these) */
const LEAD: [number, number][] = [[14.4, -4600], [19.2, -1500], [24.0, -250], [28.8, 600], [33.6, 2050], [34.3, 2300], [40, 4400], [45.6, 6000]];
const RACE = [
  { kind: 'phantom' as const, livery: '#ff4fb0', x: 0, y: 0, lag: 0 }, { kind: 'phantom' as const, livery: '#f0d890', x: -36, y: 8, lag: 80 },
  { kind: 'drone' as const, livery: '#3ff0ff', x: 34, y: -6, lag: 150 }, { kind: 'scrap' as const, livery: undefined, x: -18, y: 12, lag: 230 },
  { kind: 'hauler' as const, livery: '#d8b060', x: 26, y: -12, lag: 420 },
];

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const window1 = (t: number, a: number, b: number, inS = 0.4, outS = 0.4) => Math.min(smooth((t - a) / inS), 1 - smooth((t - b + outS) / outS));
const banner = (text: string, color: string, w: number, h: number) =>
  new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: holoSignTexture(text, color), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
const leadZ = (t: number) => {
  if (t <= LEAD[0][0]) return LEAD[0][1];
  for (let i = 1; i < LEAD.length; i++) if (t <= LEAD[i][0]) { const [t0, z0] = LEAD[i - 1], [t1, z1] = LEAD[i]; return z0 + (z1 - z0) * (t - t0) / (t1 - t0); }
  return LEAD[LEAD.length - 1][1];
};
const SPARKC = new THREE.Color(SPARK), ARCC = new THREE.Color(ARC), HOT = new THREE.Color(PLASMA_HOT);

export class HalcyonCutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(52, 16 / 9, 1, 60000);
  readonly length = LENGTH;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  time = 0;
  /** story time: `time` slowed by CLOCK; everything in the scene moves on it */
  private st = 0;
  private rand = rng(9011);
  private sparks: Particles; private blasts: Blasts;
  private line: THREE.Group[] = []; private tugs: THREE.Group[] = [];
  private crane!: THREE.Group; private weld!: THREE.Group; private weldBeam!: THREE.Mesh; private plumes: { core: THREE.Mesh; edge: THREE.Mesh; nozzle: THREE.Sprite; at: number }[] = [];
  private ship!: THREE.Group; private flames: THREE.Sprite[] = []; private belly: THREE.Sprite[] = [];
  private clamps: THREE.Mesh[] = []; private clampLights: THREE.Sprite[] = []; private arms: { pivot: THREE.Group; side: number }[] = [];
  private gate: THREE.Sprite[] = [];
  private labels: Record<string, THREE.Mesh> = {};
  private racers: ShipModel[] = [];
  private lit = new Set<string>();

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', rand = this.rand, scene = this.scene;
    scene.background = sky; scene.environment = null;
    scene.fog = new THREE.FogExp2(0x081420, 0.00005);
    scene.add(new THREE.HemisphereLight(0xb8dcff, 0x10202a, 1.1));
    const key = new THREE.DirectionalLight(0xfff0d8, 2.8); key.position.copy(YARD_SUN).multiplyScalar(1000); scene.add(key);
    const rim = new THREE.DirectionalLight(0x5ad8ff, 0.9); rim.position.set(-0.5, -0.4, 0.7).normalize().multiplyScalar(1000); scene.add(rim);
    const mats: HalcyonMaterials = halcyonMaterials(env);
    this.sparks = new Particles(low ? 1400 : 2800, glow, true, 0.6); scene.add(this.sparks.points);
    this.blasts = new Blasts(glow, 40); scene.add(this.blasts.group);

    // the assembly line, far down the yard: warships in their dock frames, creeping along
    const fam = [familyMaterials('coalition'), familyMaterials('thrask')], primer = mats.primer.clone(); primer.userData.panel = 20;
    for (let i = 0; i < 3; i++) {
      const dock = new THREE.Group(); dock.position.set(-2400 + i * 2400, 0, LINE_Z - i * 300); scene.add(dock);
      for (const [y, z] of [[-200, -260], [-200, 260], [220, -260], [220, 260]]) dock.add(box(2200, 16, 16, mats.frame, 0, y, z));
      for (let x = -1100; x <= 1100; x += 220) { dock.add(box(14, 420, 14, mats.frame, x, 10, -260), box(14, 420, 14, mats.frame, x, 10, 260), box(14, 14, 520, mats.hazard, x, 220, 0)); const l = glowSprite(glow, WORK, 26, 0.9); l.position.set(x, 230, -260); dock.add(l); }
      // a Coalition hull, a Thrask hull still in primer, a Coalition hull: the same line builds for both fleets
      const M = i === 1 ? { ...fam[1], mats: { ...fam[1].mats, hull: primer, panel: primer } } : fam[0];
      const { ship } = lineHull(LINE_HULLS[i === 1 ? 1 : i === 0 ? 0 : 2], 1400, 460, 380, glow, rand, M, quality); dock.add(ship); this.line.push(ship);
    }
    // batch 7: a stack of fire-control core crates, and two tugs that take them to the two fleets
    const cores = new THREE.Group(); cores.position.set(0, -40, LINE_Z + 260); scene.add(cores);
    for (let i = 0; i < 18; i++) { const c = box(22, 14, 22, mats.dark, (i % 6 - 2.5) * 26, Math.floor(i / 6) * 16, ((i * 7) % 3 - 1) * 26); cores.add(c); const g = glowSprite(glow, LIVERY, 10, 0.8); g.position.copy(c.position).add(V(0, 0, 12)); cores.add(g); }
    for (const side of [-1, 1]) {
      const tug = new THREE.Group(); scene.add(tug); this.tugs.push(tug);
      tug.add(box(60, 26, 90, mats.hull), box(40, 18, 40, mats.dark, 0, -22, 0), box(62, 4, 92, side < 0 ? mats.livery : mats.primer, 0, 14, 0));
      const e = glowSprite(glow, side < 0 ? 0x7fc8ff : 0xff7a50, 50, 0.9); e.position.z = 50; tug.add(e);
    }

    // the works: hull frames round the track, a crane over it, a welding arm, two engines on test
    const ring = new THREE.TorusGeometry(170, 6, 6, 40), panel = mats.primer.clone(); panel.side = THREE.DoubleSide;
    for (let z = -4700; z < TUNNEL[0]; z += 160) {
      const r = new THREE.Mesh(ring, mats.frame); r.position.z = z; scene.add(r);
      if (rand() < 0.6) { const a0 = rand() * Math.PI * 2, p = new THREE.Mesh(new THREE.RingGeometry(172, 186, 16, 1, a0, 0.8 + rand()), panel); p.position.z = z + 40; scene.add(p); }
    }
    const crane = new THREE.Group(); crane.position.z = CRANE_Z; scene.add(crane);
    crane.add(box(560, 10, 12, mats.hazard, 0, 160, 0));
    for (const s of [-1, 1]) crane.add(box(12, 360, 12, mats.frame, s * 280, -20, 0));
    this.crane = new THREE.Group(); crane.add(this.crane);
    this.crane.add(box(18, 9, 16, mats.dark, 0, 154, 0), box(1.4, 104, 1.4, mats.dark, -14, 102, 0), box(1.4, 104, 1.4, mats.dark, 14, 102, 0));
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 60, 18), mats.hull); eng.rotation.z = Math.PI / 2; eng.position.y = 34; this.crane.add(eng);
    for (const bx of [-30, 30]) { const b = glowSprite(glow, WARN, 14, 1); b.position.set(bx, 14, 8); this.crane.add(b); }
    const weld = new THREE.Group(); weld.position.set(190, 20, WELD_Z); scene.add(weld); this.weld = weld;
    weld.add(box(12, 16, 12, mats.frame));
    const beamGeo = new THREE.CylinderGeometry(1.6, 1.6, 1, 8, 1, true); beamGeo.translate(0, 0.5, 0);
    this.weldBeam = new THREE.Mesh(beamGeo, mats.beam); this.weldBeam.scale.set(1, 380, 1); this.weldBeam.position.y = 8; weld.add(this.weldBeam);
    scene.add(box(30, 30, 30, mats.dark, 230, 20, WELD_Z));
    const coreGeo = new THREE.CylinderGeometry(14, 14, 1, 14, 1, true); coreGeo.rotateX(Math.PI / 2); coreGeo.translate(0, 0, 0.5);
    const edgeGeo = new THREE.CylinderGeometry(30, 30, 1, 20, 1, true); edgeGeo.rotateX(Math.PI / 2); edgeGeo.translate(0, 0, 0.5);
    for (const e of ENGINES) {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 50, 18), mats.hull); body.rotation.x = Math.PI / 2; body.position.set(e.x, e.y, e.z - 25); scene.add(body);
      const core = new THREE.Mesh(coreGeo, mats.core), edge = new THREE.Mesh(edgeGeo, mats.edge);
      for (const m of [core, edge]) { m.position.set(e.x, e.y, e.z); m.scale.z = 0.001; scene.add(m); }
      const nozzle = glowSprite(glow, PLASMA_HOT, 40, 0); nozzle.position.set(e.x, e.y, e.z + 6); scene.add(nozzle);
      this.plumes.push({ core, edge, nozzle, at: e.at });
    }
    // the construction tunnel
    const n = Math.ceil((TUNNEL[1] - TUNNEL[0]) / 30), side = 2 * 112 * Math.tan(Math.PI / 8) + 1;
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.hull, n * 8); let k = 0;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tl: number[] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) {
      const a = (j + 0.5) / 8 * Math.PI * 2, z = TUNNEL[0] + (i + 0.5) * 30;
      if (rand() < 0.07) continue;
      q.setFromAxisAngle(V(0, 0, 1), a);
      walls.setMatrixAt(k++, m4.compose(V(Math.cos(a) * 112, Math.sin(a) * 112, z), q, V(4, side, 31)));
      if (i % 2 === 0 && j % 2 === 0) tl.push(Math.cos(j / 8 * Math.PI * 2) * 104, Math.sin(j / 8 * Math.PI * 2) * 104, z);
    }
    walls.count = k; scene.add(walls);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tl, 3));
    scene.add(new THREE.Points(tg, new THREE.PointsMaterial({ color: WORK, size: 9, map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    for (const z of TUNNEL) { const r = new THREE.Mesh(new THREE.TorusGeometry(116, 5, 6, 40), mats.hazard); r.position.z = z; scene.add(r); }

    // the warship in its launch dock: hull along +Z, bow at the far end, belly over the corridor
    this.ship = warship(SHIP_LEN, mats.hull, mats, glow, rand); this.ship.rotation.y = -Math.PI / 2; scene.add(this.ship);
    for (const [x, y] of [[-0.3, -0.25], [0.3, -0.25], [-0.3, 0.25], [0.3, 0.25], [0, 0]]) {
      const f = glowSprite(glow, 0x9ae0ff, 300, 0); f.position.set(-SHIP_LEN * 0.5, y * HULL_H, x * SHIP_LEN * 0.14); this.ship.add(f); this.flames.push(f);
    }
    for (let x = -0.36; x <= 0.36; x += 0.06) for (const z of [-0.05, 0.05]) { const b = glowSprite(glow, WORK, 18, 0.9); b.position.set(x * SHIP_LEN, -HULL_H / 2 - 2, z * SHIP_LEN * 0.14 * 2); this.ship.add(b); this.belly.push(b); }
    // the clamps either side of the corridor, and their lights
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(18, 1, SHIP_LEN * 0.86), mats.hazard); c.position.set(s * 200, 0, SHIP_Z - 140); scene.add(c); this.clamps.push(c);
      for (let z = 300; z < CHECK_Z; z += 120) { const l = glowSprite(glow, WORK, 16, 1); l.position.set(s * 200, 0, z); scene.add(l); this.clampLights.push(l); }
    }
    // the gantries along the dock, holding the hull's flanks until it goes
    for (let z = 350; z < CHECK_Z; z += 380) for (const s of [-1, 1]) {
      const tw = box(20, 700, 20, mats.frame, s * 340, 120, z); scene.add(tw);
      const pivot = new THREE.Group(); pivot.position.set(s * 340, 220, z); scene.add(pivot);
      pivot.add(box(170, 14, 16, mats.hazard, -s * 85, 0, 0)); const l = glowSprite(glow, WORK, 22, 0.9); l.position.set(0, 360, 0); pivot.add(l);
      this.arms.push({ pivot, side: s });
    }
    // the final checkpoint: a frame of lights round the corridor under the bow
    for (let j = 0; j < 28; j++) { const sp = glowSprite(glow, GO, 14, 1); sp.position.z = CHECK_Z; scene.add(sp); this.gate.push(sp); }

    const lab = (id: string, text: string, color: string, w: number) => { const m = banner(text, color, w, w * 200 / 1024); scene.add(m); this.labels[id] = m; };
    lab('coal', 'BATCH 7 · SOLD TO: COALITION 7TH FLEET', '#7fc8ff', 300);
    lab('thrask', 'BATCH 7 · SOLD TO: THRASK HEGEMONY', '#ff8a5a', 300);
    lab('launch', 'LAUNCH SEQUENCE · CLAMPS CLOSING', '#ff4a3a', 700);
    lab('check', 'FINAL CHECKPOINT', '#6aff9a', 200);
    lab('closed', 'CORRIDOR CLOSED', '#ff4a3a', 200);
    lab('hull', 'HULL 7-VEIL-II-01 · BUYER: BOTH FLEETS', '#c0a8ff', 1400);

    for (const p of RACE) { const m = buildShip(p.kind, glow, env, p.livery); m.group.scale.setScalar(3.2); m.group.visible = false; scene.add(m.group); this.racers.push(m); }
    // dust in the yard's light
    const em: number[] = [];
    for (let i = 0; i < (low ? 1200 : 2400); i++) em.push((rand() - 0.5) * 14000, (rand() - 0.5) * 4000, (rand() - 0.6) * 22000);
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(em, 3));
    scene.add(new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xffd890, size: 3, map: glow, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.update(0, 800);
  }

  get done() { return this.time >= LENGTH; }

  /** the launch: belly height, the clamps' half-width, how far it has lifted (0..1) and how far forward it has gone */
  private launch(t: number) {
    const c = smooth((t - L.close0) / (L.close1 - L.close0)), f = Math.max(0, Math.min(1, (t - L.lift) / 6));
    return { belly: 70 + (24 - 70) * c, half: 200 + (46 - 200) * c, lift: f * f * 1800, ahead: f * f * 900, pitch: f * 0.12, c };
  }

  private shoot(t: number) {
    const cam = this.camera; let k: number;
    const lead = this.racers[0].group.position;
    if (t < SHOT.lines) { k = smooth(t / SHOT.lines); _v.set(2200, 1100, -3600).lerp(V(1100, 500, -6000), k); _w.set(-200, -900, -10400).lerp(V(0, -300, -9200), k); }
    else if (t < SHOT.batch) { k = smooth((t - SHOT.lines) / (SHOT.batch - SHOT.lines)); _v.set(-2600 + k * 3000, 300, LINE_Z + 900); _w.set(-2200 + k * 3000, 0, LINE_Z); }
    else if (t < SHOT.works) { k = smooth((t - SHOT.batch) / (SHOT.works - SHOT.batch)); _v.set(-80 + k * 80, 240 + k * 220, LINE_Z + 1000 + k * 600); _w.set(0, 0, LINE_Z + 100); }
    else if (t < SHOT.tunnel) {
      // chasing the pack through the works: under the crane, past the weld arm, along the exhaust
      k = smooth((t - SHOT.works) / (SHOT.tunnel - SHOT.works));
      _v.copy(lead).add(V(-70 + k * 40, 34 - k * 10, -210)); _w.copy(lead).add(V(0, 20, 320));
    }
    else if (t < SHOT.launch) {
      // inside the tunnel, low and fast; the mouth opens on the warship's stern
      k = smooth((t - SHOT.tunnel) / (SHOT.launch - SHOT.tunnel));
      _v.copy(lead).add(V(10, 12 + k * 20, -150 - k * 40)); _w.copy(lead).add(V(0, 20 + k * 120, 400));
    }
    else if (t < SHOT.corridor) {
      // the reveal, wide: the pack leaves the tunnel mouth under the whole warship as it wakes
      k = smooth((t - SHOT.launch) / (SHOT.corridor - SHOT.launch));
      _v.set(-1900 + k * 400, -520 + k * 140, -1300 + k * 1300); _w.set(0, 140 - k * 40, 800 + k * 500);
    }
    else if (t < SHOT.beat) {
      // down the corridor, the clamps closing, the checkpoint ahead under the bow
      k = smooth((t - SHOT.corridor) / (SHOT.beat - SHOT.corridor));
      _v.copy(lead).add(V(0, 12, -120 - k * 20)); _w.set(0, 16, CHECK_Z + 200);
    }
    else if (t < SHOT.lift) {
      // from beyond the checkpoint, looking back as they burst through it
      k = smooth((t - SHOT.beat) / (SHOT.lift - SHOT.beat));
      _v.set(60, 6, CHECK_Z + 520 - k * 60); _w.set(0, 12, CHECK_Z - 200);
    }
    else {
      // wide: the racers streaming out below, the warship lifting into open space
      k = smooth((t - SHOT.lift) / (STORY_END - SHOT.lift));
      _v.set(1400 + k * 400, -260 + k * 100, CHECK_Z + 1800 + k * 1200); _w.copy(this.ship.position).lerp(lead, 0.3);
    }
    cam.position.copy(_v); cam.lookAt(_w);
  }

  update(dt: number, viewH: number) {
    this.time += dt; const t = CLOCK(this.time); dt = t - this.st; this.st = t;
    this.updateYard(t, dt);
    this.updateWorks(t, dt);
    this.updateLaunch(t, dt);
    this.updateRace(t);
    this.updateLabels(t);
    this.blasts.update(dt);
    this.sparks.update(t, viewH);
    this.shoot(t);
  }

  /** the assembly line creeps on; the batch-7 tugs pull away from the core stack, one to each fleet */
  private updateYard(t: number, dt: number) {
    this.line.forEach((s, i) => { s.position.x = -500 + ((t * 30 + i * 300) % 1000); });
    const u = smooth((t - SHOT.batch - 0.8) / 3.6);
    this.tugs.forEach((g, i) => { const s = i ? 1 : -1; g.position.set(s * (60 + u * 900), -20 + u * 120, LINE_Z + 300 - u * 500); g.rotation.y = s * u * 0.6; });
    if (t > SHOT.lines && t < SHOT.works && this.rand() < dt * 30) {
      const ship = this.line[Math.floor(this.rand() * 3)]; const p = ship.localToWorld(_v.set((this.rand() - 0.5) * 1000, 80, (this.rand() - 0.5) * 180));
      this.sparks.emit(p, 30 + this.rand() * 30, SPARKC, t, 0.4);
    }
  }

  /** the works: the crane swings its engine across the track, the weld arm sweeps, the test engines fire in turn */
  private updateWorks(t: number, dt: number) {
    this.crane.position.x = 120 * Math.sin(t * 0.9 - 1.2);
    const aim = Math.PI + 0.55 * Math.sin(t * 1.4), on = Math.sin(t * 2.2) > -0.3;
    this.weld.rotation.z = aim - Math.PI / 2; this.weldBeam.visible = on;
    if (on && this.rand() < dt * 50) { const d = 8 + this.rand() * 380; this.sparks.emit(_v.set(190 + Math.cos(aim) * d, 20 + Math.sin(aim) * d, WELD_Z), 8 + this.rand() * 10, this.rand() < 0.5 ? SPARKC : ARCC, t, 0.5); }
    for (const p of this.plumes) {
      const u = t - p.at, len = u > 0 ? Math.min(1, u / 0.35) * 600 : 0;
      p.core.scale.z = p.edge.scale.z = Math.max(0.001, len);
      p.nozzle.material.opacity = u > 0 ? 1 : smooth((u + 1.2) / 1.2) * 0.8; p.nozzle.scale.setScalar(u > 0 ? 90 : 30);
      if (u > 0 && !this.lit.has(`e${p.at}`)) { this.lit.add(`e${p.at}`); this.onBlast?.(0.25, false); }
      if (u > 0 && this.rand() < dt * 20) this.sparks.emit(_v.copy(p.core.position).add(V(0, 0, this.rand() * len)), 30, HOT, t, 0.3);
    }
  }

  /** the launch sequence: warning lights, engines lighting, gantries swinging clear, the clamps closing, the lift */
  private updateLaunch(t: number, dt: number) {
    const st = this.launch(t), warn = t > L.warn, shut = t > L.close1;
    this.ship.position.set(0, st.belly + HULL_H / 2 + st.lift, SHIP_Z + st.ahead); this.ship.rotation.set(0, -Math.PI / 2, 0); this.ship.rotateZ(st.pitch);
    const burn = !warn ? 0 : t < L.close0 ? smooth((t - L.warn) / 1.6) * 0.5 : t < L.lift ? 0.6 + 0.1 * Math.sin(t * 30) : 1;
    for (const f of this.flames) { f.material.opacity = burn; f.scale.setScalar(200 + burn * 700); }
    if (warn && !this.lit.has('ign')) { this.lit.add('ign'); this.onClang?.(0.6); this.onBlast?.(0.3, false); }
    if (t > L.lift && !this.lit.has('lift')) { this.lit.add('lift'); this.onBlast?.(0.7, true); }
    const flash = Math.sin(t * blink(14)) > 0, col = !warn ? signal('go', WORK) : shut ? signal('stop', WARN) : flash ? signal('warn', WARN) : 0x401008;
    for (const b of this.belly) b.material.color.setHex(t > L.lift ? 0xe8f4ff : col);
    for (const c of this.clamps) { const s = Math.sign(c.position.x); c.position.x = s * (st.half + 9); c.scale.y = st.belly + 220; c.position.y = (st.belly - 220) / 2; }
    this.clampLights.forEach(l => { l.position.x = Math.sign(l.position.x) * (st.half - 1); l.position.y = st.belly - 8; l.material.color.setHex(col); });
    const e = smooth((t - L.retract) / 1.6);
    for (const a of this.arms) a.pivot.rotation.z = -a.side * Math.PI / 2 * e;
    // the checkpoint frame: green while it can be beaten, red once the corridor shuts
    const live = t < L.close1, h = st.half, top = st.belly, bot = -60, m = this.gate.length, per = 2 * h + 2 * (top - bot);
    this.gate.forEach((sp, j) => {
      let d = j / m * per, px: number, py: number;
      if (d < 2 * h) { px = -h + d; py = top - 3; } else if ((d -= 2 * h) < top - bot) { px = h; py = top - d; } else if ((d -= top - bot) < 2 * h) { px = h - d; py = bot; } else { d -= 2 * h; px = -h; py = bot + d; }
      sp.position.x = px; sp.position.y = py; sp.material.color.setHex(live ? signal('go', GO) : signal('stop', WARN)); sp.material.opacity = live ? 0.95 : flash ? 0.9 : 0.2;
    });
    if (st.c > 0.98 && !this.lit.has('shut')) { this.lit.add('shut'); this.onClang?.(1); this.blasts.flash(V(0, 0, CHECK_Z - 100), 0xffe0c0, 300, 0.3); }
    if (t > L.lift && this.rand() < dt * 40) this.sparks.emit(_v.set((this.rand() - 0.5) * 300, st.belly + this.rand() * 40, SHIP_Z + (this.rand() - 0.5) * SHIP_LEN * 0.8), 40, ARCC, t, 0.5);
  }

  /** the pack: down the works, through the tunnel, under the warship; the last ship is shut out of the corridor */
  private updateRace(t: number) {
    const show = t >= SHOT.works, z0 = leadZ(t);
    this.racers.forEach((m, i) => {
      const p = RACE[i], g = m.group; g.visible = show;
      if (!show) return;
      let z = z0 - p.lag, x = p.x, y = p.y;
      // in the works: the leaders dive under the crane's engine, then skim the exhaust's blue edge
      const cz = z - CRANE_Z; if (Math.abs(cz) < 300) y -= 18 * (1 - Math.abs(cz) / 300);
      const ez = z - ENGINES[0].z; if (ez > 0 && ez < 600) { const k = Math.min(1, ez / 120) * (1 - Math.max(0, (ez - 450) / 150)); x += (-90 + 34 - x) * k * 0.7; y += (-50 + 22 - y) * k * 0.7; }
      // in the corridor: squeezed down and in by the closing clamps
      const st = this.launch(t);
      if (z > 200 && z < CHECK_Z + 40) { x = Math.max(-st.half + 14, Math.min(st.half - 14, x * Math.min(1, st.half / 200))); y = Math.min(y, st.belly - 12); }
      // the last ship: too late. It brakes short of the shut corridor and hangs back
      if (i === RACE.length - 1 && t > L.close1 - 0.6) z = Math.min(z, CHECK_Z - 260 + (t - L.close1) * 15);
      g.position.set(x + Math.sin(t * 1.3 + i) * 3, y + Math.sin(t * 1.1 + i * 2) * 2, z);
      g.rotation.set(0, Math.PI, Math.sin(t * 1.5 + i) * 0.12);
      m.flames.forEach((f, k) => { const b = m.baseFlame[k]; f.scale.set(b, b, b * 7 * (0.9 + this.rand() * 0.2)); });
      for (const s of m.glows) this.sparks.emit(s.getWorldPosition(_w), 3, m.engineColor, t, 0.3);
    });
  }

  private updateLabels(t: number) {
    const Lb = this.labels, cam = this.camera.position;
    const put = (id: string, p: THREE.Vector3, o: number) => { const m = Lb[id]; m.position.copy(p); m.lookAt(cam); (m.material as THREE.MeshBasicMaterial).opacity = o; };
    const st = this.launch(t);
    put('coal', this.tugs[0].position.clone().add(V(0, 70, 0)), window1(t, SHOT.batch + 1.4, SHOT.works));
    put('thrask', this.tugs[1].position.clone().add(V(0, 70, 0)), window1(t, SHOT.batch + 1.8, SHOT.works));
    put('launch', V(-160, st.belly + 360, SHIP_Z - 500), window1(t, L.warn + 0.4, SHOT.corridor + 1.6));
    put('check', V(0, st.belly + 30, CHECK_Z), window1(t, SHOT.corridor + 0.6, L.close1));
    put('closed', V(0, st.belly + 30, CHECK_Z), window1(t, L.close1, SHOT.lift + 0.4));
    put('hull', this.ship.position.clone().add(V(-320, -80, 0)), window1(t, SHOT.lift + 1.0, SHOT.end + 1.0));
  }

  dispose() {
    disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]);
  }
}
