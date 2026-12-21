import * as THREE from 'three';
import { Particles } from './battle';
import { beltMaterials, oreBarge, ring9Station, type SetPiece } from './ashfall';
import { brokenHalf, hullTop, namedRand } from './capitalScene';
import { buildCapital, familyMaterials, type BuiltCapital } from './capitalRegistry';
import { buildShip, type ShipModel } from './shipMesh';
import { halcyonCourier, type CourierModel } from './courier';
import { CORE_DIR } from './sky';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { SEAT_SCENES } from '../data/storyScenes';
import type { CutscenePlayer } from './cutscene';
import { EVA, VEX, animateCharacter, character } from './characters';
import { Cues, Screen, V, block, lerpV, smooth, sprite, std } from './sceneKit';
import { comfort, blink } from './comfort';

/**
 * Four Seats, the Ashfall Belt's: "Three Systems Away". The Belt was not at the Veil. At 06:11:00 Vex Corrado, hauling
 * ore round Mining Ring 9 with both arms, hears one high note squeal out of every radio on the ring, and the sky toward
 * the Veil flickers for an hour. A week later the Belt goes in to strip the Dauntless for the fleets, triple pay and
 * no insurance; Vex cuts a fire-control core out of her that is still humming the note; a plate shifts (off screen:
 * he keeps the core, he loses the arm). At the dock a white courier with no transponder pays cash for every crate.
 */

const S = SEAT_SCENES.belt;
const T = { vex: 5.0, note: 9.8, sky: 14.6, week: 19.4, core: 24.2, plate: 29.0, dock: 33.8, card: 38.6 };
/** Vex's ore hauler, holding off the ring; the Dauntless's halves, a week later, somewhere else entirely */
const CAB = V(260, -120, 760), DAUNT = V(30000, 0, 0), SITE = V(30000 + 300, 200, 160), DOCK = V(-520, -260, 320);
const VEIL = V(-9000, 1500, -7000);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector3();
const SPARK = new THREE.Color(0xffc070);

export class BeltSeat implements CutscenePlayer {
  readonly ambience = 'interior' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 80000);
  readonly length = S.length;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  onNote: ((s: 'node' | 'k7' | 'pulse' | 'great') => void) | null = null;
  time = 0;
  private rand = rng(9013);
  private cues = new Cues();
  private ring: SetPiece; private barges: { g: THREE.Group; v: number }[] = []; private hauler: BuiltCapital;
  private cab = new THREE.Group(); private vex: THREE.Group; private radio: Screen; private radioGlow: THREE.Sprite; private cabLight: THREE.PointLight;
  private flashes: { sp: THREE.Sprite; next: number; t: number }[] = [];
  private crews: { m: ShipModel; p: THREE.Vector3; light: THREE.Sprite }[] = [];
  private site = new THREE.Group(); private worker: THREE.Group; private core: THREE.Mesh; private coreGlow: THREE.Sprite; private plate: THREE.Mesh; private torch: THREE.Sprite;
  private courier: CourierModel; private crates: { m: THREE.Mesh; glow: THREE.Sprite; p0: THREE.Vector3; at: number }[] = [];
  private sparks: Particles;
  private shake = 0; private radioState = '';

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', scene = this.scene, rand = this.rand;
    scene.background = sky;
    scene.add(new THREE.HemisphereLight(0xffc89a, 0x1c0f08, 1.1));
    const key = new THREE.DirectionalLight(0xffcf9a, 2.4); key.position.copy(CORE_DIR).multiplyScalar(1000); scene.add(key);
    const mats = beltMaterials(env);
    this.ring = ring9Station(mats, glow, rand, true); scene.add(this.ring.group);
    for (const [x, y, z, v, len] of [[-900, 300, -400, 14, 240], [900, 160, 300, -10, 300], [-300, -420, 600, 8, 200]] as const) {
      const g = oreBarge(len, mats, glow, rand); g.position.set(x, y, z); g.rotation.y = v > 0 ? 0 : Math.PI; scene.add(g); this.barges.push({ g, v });
    }
    // one of the ring's big ore haulers, holding station behind it (her own seed: the scene's stream is untouched)
    this.hauler = buildCapital('belt.hauler', { glow, rand: namedRand('Ring 9 Ore'), quality, length: 600, materials: familyMaterials('belt'), fragments: false });
    this.hauler.group.position.set(-1750, -560, 60); this.hauler.group.rotation.y = 0.55; scene.add(this.hauler.group);
    // the far sky toward the Veil: flashes, three systems away
    for (let i = 0; i < 9; i++) {
      const sp = sprite(glow, i % 2 ? 0xffc0e8 : 0xffffff, 2400 + rand() * 1600, 0); sp.position.copy(VEIL).add(V((rand() - 0.5) * 4000, (rand() - 0.5) * 1200, (rand() - 0.5) * 1500)); scene.add(sp);
      this.flashes.push({ sp, next: T.note + 0.8 + rand() * 2, t: -9 });
    }

    // Vex's cab: a hauler's cockpit off the ring, the radio on the dash
    const cab = this.cab, dark = std(0x2a221c, 0.8, 0.4), steel = std(0x5a4a3a, 0.6, 0.6);
    cab.add(block(3.2, 0.15, 3, dark, 0, 0, 0)); cab.add(block(3.2, 0.15, 3, dark, 0, 2.4, 0));
    for (const s of [-1, 1]) cab.add(block(0.15, 2.4, 3, dark, s * 1.6, 1.2, 0));
    cab.add(block(3.2, 2.4, 0.15, dark, 0, 1.2, 1.5));
    cab.add(block(3.2, 0.6, 0.15, steel, 0, 0.3, -1.5)); cab.add(block(3.2, 0.25, 0.15, steel, 0, 2.3, -1.5));
    for (const x of [-0.8, 0.8]) cab.add(block(0.1, 1.6, 0.15, steel, x, 1.4, -1.5));
    cab.add(block(2.6, 0.6, 0.5, steel, 0, 0.8, -1.1));
    this.vex = character(VEX, { seated: true }); this.vex.position.set(-0.3, 0, -0.1); cab.add(this.vex);
    this.radio = new Screen(0.7, 0.32, '#120802', 384); this.radio.mesh.position.set(0.7, 1.18, -0.95); this.radio.mesh.rotation.x = -0.5; cab.add(this.radio.mesh);
    this.radioGlow = sprite(glow, 0xffb050, 0.4, 0.6); this.radioGlow.position.set(0.7, 1.22, -0.9); cab.add(this.radioGlow);
    this.cabLight = new THREE.PointLight(0xffa060, 4, 5, 1.4); this.cabLight.position.set(0.3, 1.8, -0.4); cab.add(this.cabLight);
    _v.copy(CAB).negate().normalize(); cab.rotation.y = Math.atan2(-_v.x, -_v.z); cab.position.copy(CAB); cab.scale.setScalar(4); scene.add(cab); cab.updateMatrixWorld(true);

    // a week later: the Dauntless in two halves, Belt crews swarming her
    // (the registry's CSV Dauntless: a week dead, so battle damage rather than twelve years of it; the fires are out
    // and nothing aboard is powered)
    const half = (end: 'bow' | 'engines') => {
      const h = brokenHalf('coalition.dauntless', end, { glow, rand, quality, length: 2800, state: 'damaged', powered: false });
      h.group.traverse(o => { if (o instanceof THREE.Sprite) o.visible = false; });
      return h.group;
    };
    const bow = half('bow'); bow.position.copy(DAUNT).add(V(80, 0, 0)); bow.rotation.set(0.06, 0.1, 0.18); scene.add(bow);
    const stern = half('engines'); stern.position.copy(DAUNT).add(V(-200, -80, 60)); stern.rotation.set(-0.05, Math.PI + 0.2, -0.12); scene.add(stern);
    for (let i = 0; i < 6; i++) {
      const m = buildShip(i % 3 ? 'scrap' : 'hauler', glow, env); m.group.scale.setScalar(3); scene.add(m.group);
      const x = DAUNT.x + 150 + i * 170 + rand() * 60, z = (rand() - 0.5) * 260; // over the bow half's back
      const p = V(x, hullTop(bow, x, z, 160) + 40 + rand() * 40, z);
      const light = sprite(glow, 0xfff0c0, 90, 0.8); scene.add(light);
      this.crews.push({ m, p, light });
    }
    // the work site on the hull: Vex in his suit, the core, the plate above him
    const hullPlate = std(0x4a4646, 0.7, 0.6);
    this.site.add(block(30, 1, 24, hullPlate, 0, -0.5, 0));
    this.site.add(block(4, 1.2, 4, std(0x1a1a1c, 0.9, 0.3), 0, -0.2, -1)); // the hole cut in the hull
    this.worker = character(EVA(0xd8d0c2, 0xe0701e)); this.worker.position.set(-1.2, 0, 0.4); this.worker.rotation.y = -0.9; this.site.add(this.worker); // Vex, suited up
    this.core = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 1.1), new THREE.MeshStandardMaterial({ color: 0x2e3034, roughness: 0.4, metalness: 0.85, emissive: 0x0a3a40 })); this.core.position.set(0, 0.3, -1); this.site.add(this.core);
    this.coreGlow = sprite(glow, 0x3ff0ff, 1.6, 0.8); this.coreGlow.position.set(0, 0.5, -1); this.site.add(this.coreGlow);
    this.torch = sprite(glow, 0xfff0c0, 0.6, 0); this.torch.position.set(-0.6, 0.6, -0.6); this.site.add(this.torch);
    this.plate = block(7, 0.4, 5, hullPlate); this.plate.geometry.translate(0, 0, 2.5); this.plate.position.set(-1, 4.6, -3.5); this.plate.rotation.x = -1.1; this.site.add(this.plate);
    this.site.position.set(SITE.x, hullTop(bow, SITE.x, SITE.z, SITE.y) + 1, SITE.z); this.site.scale.setScalar(2); scene.add(this.site); this.site.updateMatrixWorld(true); // on her back

    // the dock: Halcyon's courier, no transponder, crates going aboard
    this.courier = halcyonCourier(glow, env); this.courier.group.position.copy(DOCK); this.courier.group.rotation.y = 0.4; scene.add(this.courier.group);
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x2e3034, roughness: 0.45, metalness: 0.85 });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(13, 10, 11), crateMat), g = sprite(glow, 0x3ff0ff, 18, 0.6);
      const p0 = DOCK.clone().add(V(-30 + i * 18, -70, 80 + (i % 2) * 20)); m.position.copy(p0); scene.add(m, g);
      this.crates.push({ m, glow: g, p0, at: T.dock + 0.6 + i * 0.55 });
    }
    this.sparks = new Particles(low ? 600 : 1200, glow, true, 0.3); scene.add(this.sparks.points);
    this.update(0, 800);
  }
  get done() { return this.time >= this.length; }

  private setRadio(state: string) {
    if (state === this.radioState) return; this.radioState = state;
    if (state === 'calm') this.radio.lines([{ text: 'RING 9 TRAFFIC · CH 3', size: 30, color: '#ffb050' }, { text: 'ORE LINE 4 · CLEAR', size: 36, color: '#ffb050' }], '#ffb050');
    else this.radio.lines([{ text: 'CH 1–40: ONE TONE', size: 32, color: '#ff6a40' }, { text: '◢◣◢◣◢◣◢◣◢◣◢◣', size: 44, color: '#ffffff' }], '#ff6a40');
  }

  update(dt: number, viewH: number) {
    const t = (this.time += dt), rand = this.rand;
    this.cues.run(t, 'note', T.note, () => this.onNote?.('node'));
    this.cues.run(t, 'plate', T.plate + 1.2, () => { this.onClang?.(1); this.onBlast?.(0.4, true); this.shake = 1; });
    this.cues.run(t, 'hum', T.core + 1.2, () => this.onNote?.('node'));
    this.setRadio(t > T.note && t < T.week ? 'tone' : 'calm');
    this.ring.update(t, dt);
    for (const b of this.barges) b.g.position.x += b.v * dt;
    for (const l of this.hauler.lights) l.sp.material.opacity = Math.sin(t * l.rate * 3 + l.ph) > 0 ? 1 : 0.2;
    // the radio squeals; Vex turns to it
    const tone = t > T.note && t < T.week ? 1 : 0;
    this.radioGlow.scale.setScalar(0.22 + tone * (0.14 + 0.08 * Math.sin(t * 40))); this.radioGlow.material.color.setHex(tone ? 0xffffff : 0xffb050);
    this.vex.rotation.y = tone ? -0.6 * smooth((t - T.note) / 0.6) : 0;
    animateCharacter(this.vex, t, { hands: 0, look: tone ? [0.5, 0.05] : undefined });
    this.cabLight.color.setHex(tone ? 0xffd8c0 : 0xffa060);
    // the far sky flickers toward the Veil, for an hour
    for (const f of this.flashes) {
      if (t > f.next && t < T.week) { f.t = t; f.next = t + 0.4 + rand() * 1.6; }
      const e = t - f.t; f.sp.material.opacity = e > 0 && e < 0.6 ? (1 - e / 0.6) * 0.9 * comfort.flash : 0;
    }
    // the crews at the Dauntless: cutting lights and sparks
    this.crews.forEach((c, i) => {
      c.m.group.position.copy(c.p).add(_v.set(Math.sin(t * 0.3 + i) * 10, Math.sin(t * 0.5 + i) * 6, 0)); c.m.group.rotation.set(0.6, Math.PI / 2 + i, 0.2);
      c.light.position.copy(c.m.group.position).add(_v.set(0, -30, 0)); c.light.material.opacity = Math.sin(t * blink(25) + i * 3) > 0 ? 0.9 : 0.4;
      if (t > T.week && t < T.core && rand() < dt * 30) this.sparks.emit(c.light.position, 6 + rand() * 6, SPARK, t, 0.6);
    });
    // the core: humming the note; the torch cutting it free
    const hum = t > T.core ? 0.6 + 0.4 * Math.sin(t * 22) : 0.6;
    this.coreGlow.scale.setScalar(1.4 + hum * 0.8);
    const cutting = t > T.core && t < T.plate + 1.2;
    this.torch.material.opacity = cutting ? (Math.sin(t * blink(50)) > 0 ? 1 : 0.6) : 0;
    if (cutting && rand() < dt * 40) { this.site.localToWorld(_v.set(-0.6 + (rand() - 0.5) * 0.4, 0.6, -0.6)); this.sparks.emit(_v, 0.6 + rand() * 0.6, SPARK, t, 0.5); }
    this.worker.rotation.x = cutting ? 0.25 : 0;
    // the plate: shifts, swings down beside him (what it did is left off screen)
    const pk = smooth((t - T.plate - 0.6) / 0.6);
    this.plate.rotation.x = -1.1 + pk * 1.1; this.plate.position.y = 4.6 - pk * 3.4;
    if (t > T.plate + 1.2) { this.worker.position.set(-1.6, -0.5, 0.9); this.worker.rotation.set(0.4, -0.9, 0.5); this.core.position.set(-0.9, 0.5, 1.4); this.coreGlow.position.set(-0.9, 0.7, 1.4); }
    // the dock: crates float into the courier's cradle; the courier leaves toward the sun
    const hold = _w.copy(this.courier.group.position).add(_s.set(-4, -16, 0));
    for (const c of this.crates) {
      const k = smooth((t - c.at) / 1.6);
      c.m.position.copy(c.p0).lerp(hold, k); c.m.visible = k < 0.98; c.glow.position.copy(c.m.position); c.glow.material.opacity = c.m.visible ? 0.6 + 0.3 * Math.sin(t * 12) : 0;
    }
    this.courier.cargo.visible = t > T.dock + 3.4;
    const go = Math.max(0, t - T.card);
    this.courier.group.position.copy(DOCK).addScaledVector(CORE_DIR, go * go * 40);
    this.courier.flames.forEach(f => { f.scale.set(6, 4, 4 * (go > 0 ? 3 : 0.4)); });
    this.sparks.update(t, viewH);
    this.shake = Math.max(0, this.shake - dt * 1.4);
    this.updateCamera(t);
  }

  private updateCamera(t: number) {
    const cam = this.camera, look = _w;
    let near = 1;
    if (t < T.vex) { // Ring 9 in the ash, under the red sun
      const k = smooth(t / T.vex); cam.position.copy(lerpV(V(900, 260, 1500), V(700, 160, 1250), k, _v)); look.set(0, -40, 0);
    } else if (t < T.note) { // Vex's cab: both arms, the ring out of the window
      near = 0.1; const k = smooth((t - T.vex) / 4.8); this.cab.localToWorld(cam.position.copy(lerpV(V(0.9, 1.7, 1.2), V(0.7, 1.6, 0.9), k, _v))); this.cab.localToWorld(look.set(-0.4, 1.1, -3));
    } else if (t < T.sky) { // the radio squeals
      near = 0.1; const k = smooth((t - T.note) / 4.8); this.cab.localToWorld(cam.position.copy(lerpV(V(-0.2, 1.5, 0.3), V(0, 1.45, 0.05), k, _v))); this.cab.localToWorld(look.set(0.6, 1.15, -0.95));
    } else if (t < T.week) { // the sky toward the Veil flickering, three systems away
      const k = smooth((t - T.sky) / 4.8); cam.position.copy(lerpV(V(700, 560, 1100), V(640, 600, 980), k, _v)); look.copy(VEIL).setY(VEIL.y * 0.4);
    } else if (t < T.core) { // a week later: the Dauntless, the Belt's crews on her
      const k = smooth((t - T.week) / 4.8); cam.position.copy(DAUNT).add(lerpV(V(1800, 700, 1500), V(1500, 520, 1200), k, _v)); look.copy(DAUNT).add(_s.set(300, 60, 0));
    } else if (t < T.dock) { // the work site: the core, the torch, the plate
      near = 0.1; const k = smooth((t - T.core) / 9.6); this.site.localToWorld(cam.position.copy(lerpV(V(4.2, 3.6, 4.6), V(3.2, 3.0, 3.8), k, _v))); this.site.localToWorld(look.set(-0.6, 0.6, -0.4));
    } else { // the dock, and the courier leaving
      const k = smooth((t - T.dock) / 10); cam.position.copy(DOCK).add(lerpV(V(160, 30, 260), V(240, 80, 340), k, _v)); look.copy(this.courier.group.position).lerp(DOCK, 0.5);
    }
    if (this.shake > 0) cam.position.add(_s.set(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(this.shake * (near < 1 ? 0.6 : 4)));
    cam.near = near; cam.updateProjectionMatrix();
    cam.up.set(0, 1, 0); cam.lookAt(look);
  }

  dispose() { disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]); }
}
