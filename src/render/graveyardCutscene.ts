import * as THREE from 'three';
import { Blasts, Particles } from './battle';
import { box, glowSprite } from './ashfall';
import { buildCapital, familyMaterials, type BuiltCapital } from './capitalRegistry';
import { brokenHalf, flankOver } from './capitalScene';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { CIRCUIT_SCENES, storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { softEdge } from './sceneKit';
import { Pack, V, along, gates, label, paintedName, showLabel, smooth, updateGates, win, type Gate } from './openerKit';

/**
 * Circuit 01's opener, "The Claim", in about 65 seconds (shot in 36 seconds of story time, slowed so each line can be
 * read). The Veil Graveyard twelve years on: the CSV Dauntless's two halves, dark, in the nebula, debris turning round
 * them. Far off, both fleets with their backs to it. The Veil Court's tug, the Patience, its gold beacon turning. Two
 * salvage scows reach the same wreck at the same moment, and the Court lights a line of race gates from the tug into
 * the Dauntless's broken end. The racers go, and the breach swallows them. Captions are DOM (ui/cutsceneUi.ts). Racing
 * runs +Z along x = y = 0.
 */

const LENGTH = CIRCUIT_SCENES.c1.length;
/** the scene's own clock (see `beats` in data/circuitScenes.ts): the shots below are timed in it, to STORY_END */
const CLOCK = storyClock(CIRCUIT_SCENES.c1.beats), STORY_END = CLOCK(LENGTH);
const SHOT = { hulk: 4.8, fleets: 9.4, tug: 14.0, ruling: 18.6, launch: 23.4, chase: 28.2, into: 32.9 };
/** the stern half lies along +Z from its broken end at BREACH; the bow half beyond it, turned away */
const BREACH = 2700, HULL_LEN = 1400, BEAM = 300, TUG = V(230, 60, 520);
const GATE_Z = [900, 1200, 1500, 1800, 2100, 2400];
const LEAD = along([[23.4, 560], [26.0, 820], [28.2, 1250], [32.9, 2350], [34.0, 2760], [36.4, 3400]]);
const RACE = [
  { kind: 'scrap' as const, livery: '#ff6fd0', x: 0, y: 0, lag: 0 }, { kind: 'phantom' as const, livery: '#f0d890', x: -30, y: 10, lag: 90 },
  { kind: 'hauler' as const, livery: '#d8b060', x: 28, y: -8, lag: 170 }, { kind: 'drone' as const, livery: '#3ff0ff', x: -8, y: -20, lag: 250 },
  { kind: 'scrap' as const, x: 34, y: 18, lag: 330 },
];
const GOLD = 0xffc860, PINK = 0xff6fd0;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class GraveyardCutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 40000);
  readonly length = LENGTH;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  time = 0;
  /** story time: `time` slowed by CLOCK; everything in the scene moves on it */
  private st = 0;
  private rand = rng(1001);
  private stern: THREE.Group; private bow: THREE.Group;
  private debris: { m: THREE.Mesh; spin: THREE.Vector3; v: THREE.Vector3 }[] = [];
  private fleets: { ship: BuiltCapital; dir: number }[] = [];
  private hulls: BuiltCapital[] = [];
  private tug = new THREE.Group(); private beacon: THREE.Sprite; private beam: THREE.Mesh;
  private scows: THREE.Group[] = [];
  private claim: THREE.Sprite;
  private gates: Gate[];
  private pack: Pack;
  private trails: Particles; private blasts: Blasts;
  private labels: Record<string, THREE.Mesh> = {};
  private fired = new Set<string>();

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', rand = this.rand, scene = this.scene;
    scene.background = sky; scene.environment = null;
    scene.fog = new THREE.FogExp2(0x200a24, 0.00007);
    scene.add(new THREE.HemisphereLight(0xffc8f0, 0x1a0a20, 0.9));
    const key = new THREE.DirectionalLight(0xfff0f8, 2.2); key.position.set(0.6, 0.5, -0.4).multiplyScalar(1000); scene.add(key);
    const rim = new THREE.DirectionalLight(PINK, 1.2); rim.position.set(-0.6, -0.2, 0.7).multiplyScalar(1000); scene.add(rim);
    this.trails = new Particles(low ? 800 : 1600, glow, true, 0.6); scene.add(this.trails.points);
    this.blasts = new Blasts(glow, 16); scene.add(this.blasts.group);

    // the Dauntless, in two halves: dark, cold burns, her name still on the stern
    // (registry hulls, twelve years wrecked: scorched, cold, her armour falling away, the Belt's salvage cuts in her flanks)
    const fam = familyMaterials('coalition', 'wrecked'), wm = fam.mats;
    const half = (end: 'bow' | 'engines') => brokenHalf('coalition.dauntless', end, { glow, rand, quality, length: HULL_LEN * 2, state: 'wrecked', materials: fam, fragments: false });
    const sternShip = half('engines'), bowShip = half('bow');
    this.hulls.push(sternShip, bowShip);
    this.stern = sternShip.group; this.bow = bowShip.group;
    // her name on the stern, on the flank facing the camera's side (-Z here, before she is turned into place)
    const flank = flankOver(this.stern, HULL_LEN * 0.55 - 290, HULL_LEN * 0.55 + 290, -10, 50, -1, -BEAM / 2);
    const name = paintedName('CSV DAUNTLESS', '#b8bcc4', 560); name.position.set(HULL_LEN * 0.55, 20, flank - 3); name.rotation.y = Math.PI; this.stern.add(name);
    this.stern.rotation.set(0.02, -Math.PI / 2, 0.06); this.stern.position.set(0, 0, BREACH); scene.add(this.stern);
    this.bow.rotation.set(-0.12, Math.PI / 2 + 0.5, -0.2); this.bow.position.set(-900, 260, BREACH + HULL_LEN + 900); scene.add(this.bow);
    // the breach: the broken end, black inside, a ragged ring of girders and a faint pink glow through it
    const hole = new THREE.Mesh(new THREE.CircleGeometry(84, 24), new THREE.MeshBasicMaterial({ color: 0x050208, fog: false })); hole.position.set(0, 0, BREACH - 2); hole.rotation.y = Math.PI; scene.add(hole);
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2, r = 92 + rand() * 30, g = box(8 + rand() * 10, 40 + rand() * 60, 8, wm.dark, Math.cos(a) * r, Math.sin(a) * r, BREACH - 6 - rand() * 20);
      g.rotation.z = a + (rand() - 0.5) * 0.6; scene.add(g);
    }
    const inner = glowSprite(glow, PINK, 160, 0.35); inner.position.set(0, 0, BREACH + 40); scene.add(inner);
    // debris, turning slowly round the wreck
    const plate = wm.panel;
    for (let i = 0; i < (low ? 60 : 140); i++) {
      const m = box(6 + rand() * 40, 2 + rand() * 6, 6 + rand() * 30, plate, (rand() - 0.5) * 1800, (rand() - 0.5) * 900, rand() * 4200 - 400);
      if (Math.hypot(m.position.x, m.position.y) < 110) m.position.x += m.position.x < 0 ? -160 : 160; // off the race line
      m.rotation.set(rand() * 6, rand() * 6, rand() * 6); scene.add(m);
      this.debris.push({ m, spin: V((rand() - 0.5) * 0.3, (rand() - 0.5) * 0.3, (rand() - 0.5) * 0.3), v: V((rand() - 0.5) * 4, (rand() - 0.5) * 4, (rand() - 0.5) * 4) });
    }

    // both fleets, far off, their backs to it
    for (const f of [0, 1]) {
      const ship = buildCapital(f ? 'thrask.dreadnought' : 'coalition.cruiser', { glow, rand, quality, length: 1800 });
      ship.group.position.set(f ? 3800 : -3800, f ? 600 : -300, 9000); ship.group.rotation.y = f ? -1.05 : -2.09; scene.add(ship.group); // bows (+X) away from the wreck
      this.fleets.push({ ship, dir: f ? 1 : -1 });
    }

    // the Patience: an old tug with a court beacon on its back
    const tm = new THREE.MeshStandardMaterial({ color: 0x7a6a58, roughness: 0.7, metalness: 0.5, envMap: env, envMapIntensity: 0.5 });
    const td = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.5, metalness: 0.7 });
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(30, 34, 130, 12), tm); drum.rotation.x = Math.PI / 2; this.tug.add(drum);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(30, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), tm); nose.rotation.x = -Math.PI / 2; nose.position.z = -65; this.tug.add(nose);
    this.tug.add(box(40, 22, 44, td, 0, 34, -18), box(42, 6, 46, tm, 0, 46, -18), box(8, 40, 8, td, 0, 44, 10));
    for (const s of [-1, 1]) this.tug.add(box(6, 6, 90, td, s * 38, 0, 10), box(6, 50, 6, td, s * 38, -20, 56)); // the towing frame
    this.tug.add(box(82, 6, 6, td, 0, -44, 56));
    const tname = paintedName('PATIENCE', '#ffd890', 90); tname.position.set(31, 4, 0); tname.rotation.y = Math.PI / 2; this.tug.add(tname);
    const glass = glowSprite(glow, 0xffe0a0, 30, 0.5); glass.position.set(0, 36, -42); this.tug.add(glass);
    for (const s of [-1, 1]) { this.tug.add(box(16, 16, 40, td, s * 44, -6, 50)); const e = glowSprite(glow, 0xffb060, 34, 0.8); e.position.set(s * 44, -6, 74); this.tug.add(e); }
    for (let i = 0; i < 6; i++) { const w = glowSprite(glow, 0xffe0a0, 6, 0.9); w.position.set(-36, 30 - (i % 2) * 8, -40 + i * 12); this.tug.add(w); }
    this.beacon = glowSprite(glow, GOLD, 50, 1); this.beacon.position.set(0, 68, 10); this.tug.add(this.beacon);
    this.beam = new THREE.Mesh(new THREE.ConeGeometry(30, 400, 48, 1, true), softEdge(new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 'beam'));
    this.beam.geometry.translate(0, -200, 0); this.beam.position.set(0, 68, 10); this.tug.add(this.beam);
    this.tug.position.copy(TUG); this.tug.rotation.y = 0.5; scene.add(this.tug);

    // two salvage scows racing to the same piece of wreck
    for (const s of [-1, 1]) {
      const g = new THREE.Group(), c = s < 0 ? 0x9ab0c8 : 0xc89a6a;
      const hm = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.5 });
      g.add(box(30, 14, 46, hm), box(20, 8, 16, td, 0, 10, -8), box(36, 4, 10, td, 0, -9, 18));
      const e = glowSprite(glow, s < 0 ? 0x7fc8ff : 0xff8a50, 26, 0.9); e.position.z = 28; g.add(e);
      scene.add(g); this.scows.push(g);
    }
    this.claim = glowSprite(glow, GOLD, 60, 0); this.claim.position.set(0, 160, 1300); scene.add(this.claim);

    this.gates = gates(scene, glow, GATE_Z, 70, PINK);
    this.pack = new Pack(scene, glow, env, RACE, rand);

    const lab = (id: string, text: string, color: string, w: number) => { const m = label(text, color, w); scene.add(m); this.labels[id] = m; };
    lab('coal', 'COALITION 7TH FLEET · "THRASK DEBRIS"', '#7fc8ff', 1600);
    lab('thrask', 'THRASK HEGEMONY · "COALITION DEBRIS"', '#ff8a5a', 1600);
    lab('tug', 'VEIL COURT · TUG PATIENCE', '#ffc860', 220);
    lab('ruling', 'RULING 1-001 · FIRST SHIP TO THE WRECK OWNS IT', '#ffc860', 560);
    lab('race', 'TWO AT ONCE · SETTLED BY RACE', '#ff6fd0', 320);
    lab('waster', 'WASTERS', '#ff4a3a', 200);

    // dust lit pink by the nebula
    const em: number[] = [];
    for (let i = 0; i < (low ? 1500 : 3000); i++) em.push((rand() - 0.5) * 8000, (rand() - 0.5) * 3000, (rand() - 0.3) * 12000);
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(em, 3));
    scene.add(new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xffb0e0, size: 3, map: glow, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.update(0, 800);
  }

  get done() { return this.time >= LENGTH; }

  update(dt: number, viewH: number) {
    this.time += dt; const t = CLOCK(this.time); dt = t - this.st; this.st = t;
    for (const d of this.debris) { d.m.rotation.x += d.spin.x * dt; d.m.rotation.y += d.spin.y * dt; d.m.rotation.z += d.spin.z * dt; d.m.position.addScaledVector(d.v, dt); }
    this.stern.rotation.z = 0.06 + Math.sin(t * 0.05) * 0.01;
    this.bow.rotation.y = Math.PI / 2 + 0.5 + t * 0.004;
    // the odd emergency light, still blinking on the wreck
    for (const h of this.hulls) { h.update(t); for (const l of h.lights) l.sp.material.opacity = Math.sin(t * l.rate * 6.283 + l.ph) > 0.7 ? 0.9 : 0.05; }
    // the fleets turn away and go
    for (const f of this.fleets) { const g = f.ship.group; g.position.z += dt * 30; g.position.x += f.dir * dt * 18; for (const l of f.ship.lights) l.sp.material.opacity = 0.5 + 0.5 * Math.sin(t * l.rate + l.ph); }
    // the tug's beacon turns; its beam sweeps
    this.beacon.material.opacity = 0.6 + 0.4 * Math.sin(t * 6);
    this.beam.rotation.set(Math.PI / 2 - 0.2, 0, t * 1.4);
    // the scows, the ruling, the gates
    const u = smooth((t - SHOT.ruling + 0.6) / 3.4);
    this.scows.forEach((g, i) => { const s = i ? 1 : -1; g.position.set(s * (900 - u * 720), 160 + (1 - u) * 80 * s, 1300 + (1 - u) * 300); g.rotation.y = s * 0.9 * (1 - u) + Math.PI; });
    const ruling = t > SHOT.ruling + 2.6;
    if (ruling && !this.fired.has('claim')) { this.fired.add('claim'); this.blasts.flash(this.claim.position, GOLD, 260, 0.6); this.onClang?.(0.4); }
    this.claim.material.opacity = ruling ? 0.6 + 0.4 * Math.sin(t * 9) : 0;
    this.gates.forEach((g, i) => { g.at = SHOT.ruling + 3.4 + i * 0.28; });
    for (const g of this.gates) if (t > g.at && !this.fired.has(`g${g.z}`)) { this.fired.add(`g${g.z}`); this.onClang?.(0.15); }
    updateGates(this.gates, t);
    // the racers go
    const show = t > SHOT.launch, lead = LEAD(t);
    this.pack.update(t, show, lead, this.trails, (i, z, d) => { if (z > BREACH - 300) { const k = smooth((z - BREACH + 300) / 300); d.set(-RACE[i].x * k * 0.7, -RACE[i].y * k * 0.7); } });
    // past the breach a ship is inside the hull: hidden behind the dark
    this.pack.models.forEach(m => { if (m.group.position.z > BREACH + 10) m.group.visible = false; });
    if (t > SHOT.launch && !this.fired.has('go')) { this.fired.add('go'); this.onBlast?.(0.25, false); }
    this.updateLabels(t);
    this.blasts.update(dt); this.trails.update(t, viewH);
    this.shoot(t);
  }

  private updateLabels(t: number) {
    const L = this.labels, cam = this.camera.position;
    showLabel(L.coal, _v.copy(this.fleets[0].ship.group.position).add(V(0, 700, 0)), cam, win(t, SHOT.fleets + 0.8, SHOT.tug));
    showLabel(L.thrask, _v.copy(this.fleets[1].ship.group.position).add(V(0, 700, 0)), cam, win(t, SHOT.fleets + 1.4, SHOT.tug));
    showLabel(L.tug, _v.copy(TUG).add(V(0, 130, 0)), cam, win(t, SHOT.tug + 0.6, SHOT.ruling));
    showLabel(L.ruling, V(0, 300, 1300), cam, win(t, SHOT.ruling + 2.8, SHOT.launch + 0.4));
    showLabel(L.race, V(0, 170, 1300), cam, win(t, SHOT.ruling + 3.4, SHOT.launch + 0.4));
    showLabel(L.waster, _v.copy(this.pack.lead).add(V(0, 50, 60)), cam, win(t, SHOT.launch + 1.4, SHOT.chase - 0.2));
  }

  private shoot(t: number) {
    const cam = this.camera; let k: number;
    const lead = this.pack.lead;
    if (t < SHOT.hulk) {
      // drifting in on the Dauntless from far off, the bow half beyond it
      k = smooth(t / SHOT.hulk); _v.set(-1000 + k * 300, 420 - k * 120, 500 + k * 600); _w.set(-150, 0, BREACH + 600);
    } else if (t < SHOT.fleets) {
      // along her flank, close: the name, the cold burns
      k = smooth((t - SHOT.hulk) / (SHOT.fleets - SHOT.hulk)); _v.set(BEAM / 2 + 520, 60 - k * 30, BREACH + 100 + k * 600); _w.set(BEAM / 2, -10, BREACH + 650 + k * 400);
    } else if (t < SHOT.tug) {
      // low along her broken flank, then craning up over the hull: the two fleets beyond it, turning away
      k = smooth((t - SHOT.fleets) / (SHOT.tug - SHOT.fleets)); _v.set(-430 + k * 400, 110 + k * 480, BREACH + 220 + k * 420);
      _w.set(-120 + k * 120, 40 + k * 180, BREACH + 2600 + k * 6600);
    } else if (t < SHOT.ruling) {
      // round the tug
      k = smooth((t - SHOT.tug) / (SHOT.ruling - SHOT.tug)); const a = -0.6 + k * 1.3;
      _v.set(TUG.x + Math.sin(a) * 260, TUG.y + 60, TUG.z + Math.cos(a) * 260 - 60); _w.copy(TUG).add(V(0, 20, 0));
    } else if (t < SHOT.launch) {
      // the scows arrive together; the ruling, and the gates light toward the breach
      k = smooth((t - SHOT.ruling) / (SHOT.launch - SHOT.ruling)); _v.set(120, 260 - k * 120, 300 - k * 100); _w.set(0, 160 - k * 140, 1300 + k * 900);
    } else if (t < SHOT.chase) {
      // low beside the line as the pack launches past the tug
      k = smooth((t - SHOT.launch) / (SHOT.chase - SHOT.launch)); _v.set(-200, -50, 1050 + k * 200); _w.copy(lead).add(V(0, 0, 40));
    } else if (t < SHOT.into) {
      // behind the leader, down the gates, the breach growing
      k = smooth((t - SHOT.chase) / (SHOT.into - SHOT.chase)); _v.copy(lead).add(V(-20 + k * 20, 26 - k * 8, -150)); _w.copy(lead).add(V(0, 10, 400));
    } else {
      // wide: the last of them into the dark
      k = smooth((t - SHOT.into) / (STORY_END - SHOT.into)); _v.set(620 - k * 120, 180 + k * 60, BREACH - 900 - k * 200); _w.set(0, 0, BREACH);
    }
    cam.position.copy(_v); cam.lookAt(_w);
  }

  dispose() {
    disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]);
  }
}
