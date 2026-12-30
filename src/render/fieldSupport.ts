import * as THREE from 'three';
import { buildCapital, familyMaterials } from './capitalRegistry';
import { halcyonCourier, type CourierModel } from './courier';
import { holoSignTexture } from './textures';
import { rng } from '../core/rng';
import { namedRand } from './capitalScene';
import { disposeTree } from './dispose';
import { FIELD_SUPPORT } from '../data/storyScenes';
import { storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { EVA, character } from './characters';
import { Cues, PropKit, Screen, V, additive, block, greebles, lampMats, lerpV, seams, smooth, sprite, std } from './sceneKit';

/**
 * "Field Support, 02:10": Halcyon at work four hours before the talks (plays once circuit 7 is claimed). A white
 * courier with every light off sits in the dark between the two fleets. A gloved hand puts a key card in a slot:
 * HDS FIELD SUPPORT, firmware harmony 7.0, to every linked core, both fleets, and the fleets' hulls tick blue one by
 * one as it lands. At 02:40 the same suit seals the Cinder Crown's core bay over Node 0-B. Then the courier slides
 * away, still dark. Nobody's face is ever shown.
 */

const S = FIELD_SUPPORT;
/** the scene's own clock (`beats` in data/storyScenes.ts): the shots, cues and effects below are timed in it */
const CLOCK = storyClock(S.beats ?? []);
const T = { near: 5.0, card: 9.8, ticks: 12.6, crown: 14.6, bay: 16.4, leave: 19.4, logo: 24.2 };
/** the Coalition line on +Z, the Hegemony's on -Z, the courier between them; the close-up sets far off on their own */
const COAL_Z = 3600, THRASK_Z = -3600;
const CROWN = V(-2400, 120, 3900);
const HAND = V(0, 6000, 0), BAY = V(0, -6000, 0);
const TICK = 0x3ff0ff, ZERO_B = 0xe8d8ff;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector3();

export class FieldSupportScene implements CutscenePlayer {
  readonly ambience = 'interior' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(48, 16 / 9, 1, 60000);
  readonly length = S.length;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  onNote: ((s: 'node' | 'k7' | 'pulse' | 'great') => void) | null = null;
  time = 0;
  /** story time (see CLOCK) */
  private st = 0;
  private rand = rng(2100);
  private cues = new Cues();
  private courier: CourierModel; private hatch: THREE.Sprite;
  private ticks: { sp: THREE.Sprite; at: number }[] = [];
  private hand = new THREE.Group(); private desk = new THREE.Group(); private card: THREE.Group; private panel: Screen; private led: THREE.Sprite;
  private bay = new THREE.Group(); private doors: THREE.Mesh[] = []; private zeroB: THREE.Sprite; private zeroCore: THREE.Mesh; private suit: THREE.Group; private stamp: THREE.Mesh;
  private panelState = ''; private panelK = -1;

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const scene = this.scene, rand = this.rand;
    scene.background = sky;
    // night: the nebula's light only, dim and cold
    scene.add(new THREE.HemisphereLight(0x8a90c8, 0x08060e, 0.55));
    const key = new THREE.DirectionalLight(0xc8c0ff, 1.1); key.position.set(-0.6, 0.5, 0.3).normalize().multiplyScalar(1000); scene.add(key);

    // the two fleets, waiting for the talks, broadside to each other; every hull gets cores that will tick blue
    // (registry hulls: the Dauntless and the Unbroken Oath hold the centres of their lines)
    const lines: [number, boolean][] = [[COAL_Z, true], [THRASK_Z, false]], fam = [familyMaterials('coalition'), familyMaterials('thrask')];
    for (const [z, coal] of lines) {
      for (let i = 0; i < 5; i++) {
        let len = 1800 + rand() * 900; const x = (i - 2) * 2400 + (rand() - 0.5) * 400, y = (rand() - 0.5) * 500;
        if (coal && i === 0) continue; // the Cinder Crown takes that place
        const flag = i === 2; if (flag) len = 2400;
        const id = coal ? (flag ? 'coalition.dauntless' : 'coalition.cruiser') : flag ? 'thrask.unbroken-oath' : 'thrask.dreadnought';
        // (02:10 in: the Dauntless's flag bridge was torn away in the first minute)
        const ship = buildCapital(id, { glow, rand, quality, length: len, materials: fam[coal ? 0 : 1], ...(coal && flag ? { bridge: false } : {}) });
        ship.group.position.set(x, y, z + (rand() - 0.5) * 600); ship.group.rotation.y = coal ? Math.PI / 2 : -Math.PI / 2; scene.add(ship.group);
        this.addTicks(ship.group.position, len);
      }
    }
    // the Cinder Crown: the Coalition titan the forge later burns (the same seed and length build the same hull there)
    const crown = buildCapital('coalition.battleship', { glow, rand: namedRand('Cinder Crown'), quality, length: 2600, materials: fam[0] });
    crown.group.position.copy(CROWN); crown.group.rotation.y = Math.PI / 2; scene.add(crown.group);
    this.addTicks(CROWN, 2600);
    this.ticks.sort((a, b) => a.at - b.at).forEach((k, i) => { k.at = T.card + 3.0 + i * (1.6 / this.ticks.length) + rand() * 0.2; });

    // the courier, every light off: no wing tips, no engine glow, the HALCYON panels barely catching the nebula
    this.courier = halcyonCourier(glow, env); this.courier.group.scale.setScalar(1.4); scene.add(this.courier.group);
    this.courier.group.traverse(o => {
      if (o instanceof THREE.Sprite) o.visible = false;
      else if (o instanceof THREE.Mesh && (o.material as THREE.MeshBasicMaterial).blending === THREE.AdditiveBlending) (o.material as THREE.MeshBasicMaterial).opacity = 0.12;
      else if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) { o.material.emissiveIntensity = 0; o.material.roughness = Math.max(o.material.roughness, 0.5); o.material.envMapIntensity = Math.min(o.material.envMapIntensity, 0.35); }
    });
    this.courier.flames.forEach(f => (f.visible = false));
    this.hatch = sprite(glow, 0xff3030, 9, 0); scene.add(this.hatch); // one red work light in the open hatch

    // the key card: inside the courier, a panel, a slot, a gloved hand
    const desk = this.desk, dark = std(0x1a1c22, 0.8, 0.5), trim = std(0x6a6040, 0.4, 0.9);
    desk.add(block(2.4, 0.08, 1.2, dark, 0, 0, 0), block(2.4, 1.4, 0.08, dark, 0, 0.7, -0.6));
    this.panel = new Screen(1.2, 0.68, '#05070a', 512); this.panel.mesh.position.set(-0.25, 0.85, -0.55); desk.add(this.panel.mesh);
    desk.add(block(0.5, 0.18, 0.12, trim, 0.75, 0.42, -0.52)); // the slot housing
    desk.add(block(0.32, 0.02, 0.13, new THREE.MeshBasicMaterial({ color: 0x000000 }), 0.75, 0.47, -0.52));
    this.led = sprite(glow, 0xff3020, 0.07, 0.9); this.led.position.set(0.95, 0.56, -0.45); desk.add(this.led);
    const glove = std(0x2a2a2e, 0.85, 0.15), cuff = std(0xc9a24a, 0.35, 0.9);
    const hand = this.hand;
    hand.add(block(0.2, 0.06, 0.22, glove, 0, 0, 0));
    for (let i = 0; i < 4; i++) hand.add(block(0.04, 0.045, 0.14, glove, -0.075 + i * 0.05, -0.005, -0.17));
    const thumb = block(0.05, 0.045, 0.12, glove, -0.12, 0.01, -0.05); thumb.rotation.y = 0.6; hand.add(thumb);
    hand.add(block(0.24, 0.1, 0.12, cuff, 0, 0.01, 0.16), block(0.2, 0.09, 0.5, glove, 0, 0.01, 0.46));
    this.card = new THREE.Group();
    const cardFace = new THREE.MeshBasicMaterial({ map: holoSignTexture('HDS · FIELD SUPPORT', '#f0d890'), toneMapped: false });
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.008, 0.19), [std(0xe8e2d4, 0.4, 0.2), std(0xe8e2d4, 0.4, 0.2), cardFace, std(0xe8e2d4, 0.4, 0.2), std(0xe8e2d4, 0.4, 0.2), std(0xe8e2d4, 0.4, 0.2)]);
    this.card.add(c); this.card.position.set(0, -0.04, -0.3); hand.add(this.card);
    desk.add(hand);
    const deskLight = new THREE.PointLight(0x8fd8ff, 1.2, 4, 1.4); deskLight.position.set(-0.2, 1.1, 0.4); desk.add(deskLight);
    const work = new THREE.PointLight(0xffe0c0, 2.4, 3, 1.4); work.position.set(0.9, 1.0, 0.4); desk.add(work);
    desk.position.copy(HAND); scene.add(desk); desk.updateMatrixWorld(true);

    // the Cinder Crown's core bay: a recess in the hull, the cradle, Node 0-B's light, two doors; a suit at the panel
    const bay = this.bay, hull = std(0x8a92a4, 0.5, 0.8), inner = std(0x2a2e38, 0.7, 0.6);
    for (const [x, y, w, h] of [[-24, 0, 32, 50], [24, 0, 32, 50], [0, 15.5, 16, 19], [0, -15.5, 16, 19]] as const) bay.add(block(w, h, 1.2, hull, x, y, 0.1));
    for (const y of [-14, -8, 8, 14]) bay.add(block(64, 0.5, 0.6, trim, 0, y, 0.9)); // ribs along the hull
    bay.add(block(16, 12, 0.5, inner, 0, 0, -6)); for (const s of [-1, 1]) { bay.add(block(0.5, 12, 6, inner, s * 8, 0, -3)); bay.add(block(16, 0.5, 6, inner, 0, s * 6, -3)); }
    bay.add(block(6, 0.6, 3, trim, 0, -2.2, -3.6)); // the cradle
    this.zeroCore = new THREE.Mesh(new THREE.OctahedronGeometry(1.4), new THREE.MeshBasicMaterial({ color: ZERO_B, toneMapped: false })); this.zeroCore.position.set(0, -0.2, -3.6); bay.add(this.zeroCore);
    this.zeroB = sprite(glow, 0xc8a0ff, 12, 0.9); this.zeroB.position.set(0, -0.2, -3); bay.add(this.zeroB);
    const bayLight = new THREE.PointLight(0xc8a0ff, 30, 30, 1.6); bayLight.position.set(0, 0, -1); bay.add(bayLight);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.4), new THREE.MeshBasicMaterial({ map: holoSignTexture('NODE 0-B CRADLE', '#ffb050'), transparent: true, toneMapped: false }));
    label.position.set(0, 7.4, 0.75); bay.add(label);
    for (const s of [-1, 1]) {
      const d = block(8.2, 12.4, 0.6, std(0x6a7284, 0.5, 0.85)); d.geometry.translate(-s * 4.1, 0, 0); d.position.set(s * 8, 0, 0.35); bay.add(d); this.doors.push(d);
    }
    this.stamp = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.6), additive(0xff5040, 0)); (this.stamp.material as THREE.MeshBasicMaterial).map = holoSignTexture('SEALED 02:40 · HDS', '#ff6a50'); this.stamp.position.set(0, 0, 0.8); bay.add(this.stamp);
    this.suit = character(EVA(0xd8d0c2, 0xffb050), { scale: 2.2 });
    this.suit.position.set(13, -5, 2.4); this.suit.rotation.y = -Math.PI / 2 - 0.5; bay.add(this.suit);
    // the hull round the bay: plate seams and blisters, hazard stripes round the opening; inside, the cradle's arms and
    // clamps, cables from the core to the back wall, pipes down the walls, lamps in the corners; the service panel the
    // suit is at (its own seed: the scene's stream is untouched)
    {
      const dr = rng(2101), kit = new PropKit(), dk = std(0x3a404c, 0.6, 0.8), yel = std(0xd8a020, 0.6, 0.3), blk = std(0x14161a, 0.8, 0.3);
      const [violet, amber, red] = lampMats(0xe0c8ff, 0xffb050, 0xff3030), hole: [number, number, number, number] = [-8.6, -6.6, 8.6, 6.6];
      seams(kit, dk, 76, 48, 0, 0, 0.7, 4, 0.14, [hole]);
      greebles(kit, [hull, dk, trim], dr, 150, 74, 46, 0, 0, 0.7, 1.3, [hole, [-5.6, 6.5, 5.6, 8.3], [10, -9, 14.5, 1]]);
      for (let i = 0; i < 18; i++) { // hazard stripes round the opening
        const u = -8.5 + i; kit.box(i % 2 ? blk : yel, 1, 0.5, 0.1, u + 0.5, 6.35, 0.75); kit.box(i % 2 ? yel : blk, 1, 0.5, 0.1, u + 0.5, -6.35, 0.75);
      }
      for (let i = 0; i < 12; i++) for (const s of [-1, 1]) kit.box((i + (s > 0 ? 1 : 0)) % 2 ? blk : yel, 0.5, 1, 0.1, s * 8.35, -5.5 + i, 0.75);
      for (const x of [-2.4, 2.4]) for (const z of [-4.6, -2.6]) { // the cradle's arms, clamped to the core
        kit.run(trim, V(x, -1.9, z), V(x * 0.3, -0.4, -3.6 + (z + 3.6) * 0.35), 0.28); kit.box(blk, 0.5, 0.4, 0.5, x * 0.3, -0.4, -3.6 + (z + 3.6) * 0.35);
      }
      for (let i = 0; i < 6; i++) kit.run(blk, V(-1.2 + i * 0.5, 0.8, -3.6), V(-5 + i * 2, 2 + dr() * 3, -5.7), 0.16, 6); // cables to the back wall
      for (const s of [-1, 1]) { for (const z of [-5, -3.2, -1.4]) kit.run(dk, V(s * 7.6, -5.7, z), V(s * 7.6, 5.7, z), 0.4, 8); }
      greebles(kit, [dk, inner, trim], dr, 40, 15, 11, 0, 0, -5.75, 0.6, [[-2.5, -2.5, 2.5, 1.5]]);
      for (const x of [-7.4, 7.4]) for (const y of [-5.4, 5.4]) kit.box(violet, 0.5, 0.3, 0.12, x, y, -5.7);
      kit.box(dk, 3.2, 4, 0.5, 12.2, -3.8, 0.95); kit.box(blk, 2.6, 1.4, 0.1, 12.2, -3, 1.25); // the service panel
      for (let i = 0; i < 8; i++) kit.box(i < 2 ? red : amber, 0.22, 0.14, 0.06, 11.3 + (i % 4) * 0.6, -4.6 - Math.floor(i / 4) * 0.5, 1.22);
      bay.add(kit.build());
    }
    const lamp = sprite(glow, 0xfff0d0, 2.2, 0.8); lamp.position.set(12.4, -0.6, 3); bay.add(lamp); // the suit's helmet lamp, the only light it shows
    bay.position.copy(BAY); scene.add(bay); bay.updateMatrixWorld(true);
    this.update(0, 800);
  }
  get done() { return this.time >= this.length; }

  private addTicks(at: THREE.Vector3, len: number) {
    for (let i = 0; i < 4; i++) {
      const sp = sprite(this.glow, TICK, 240, 0); sp.position.copy(at).add(_v.set((i / 3 - 0.5) * len * 0.7, 40 + this.rand() * 60, 0)); this.scene.add(sp);
      this.ticks.push({ sp, at: Math.abs(sp.position.x) + Math.abs(sp.position.z) * 0.2 });
    }
  }

  private setPanel(state: string, k: number) {
    if (state === this.panelState && Math.abs(k - this.panelK) < 0.02) return;
    this.panelState = state; this.panelK = k;
    const gold = '#f0d890', blue = '#8fe8ff', green = '#7dffb0';
    if (state === 'wait') this.panel.lines([{ text: 'HDS FIELD SUPPORT', size: 40, color: gold }, { text: 'INSERT KEY', size: 34, color: blue }], gold);
    else {
      const pct = Math.round(k * 100);
      this.panel.lines([{ text: 'HDS FIELD SUPPORT · KEY OK', size: 30, color: gold }, { text: 'PUSH: harmony 7.0', size: 34, color: blue },
        { text: 'TARGETS: 7TH FLEET · HEGEMONY', size: 26, color: blue }, { text: k < 1 ? `CORES ${Math.round(k * 1040)} / 1040 · ${pct}%` : 'CORES 1040 / 1040 · DONE', size: 26, color: k < 1 ? blue : green }], gold);
      this.panel.bar(this.panel.H - 46, k, k < 1 ? '#3ff0ff' : green);
    }
  }

  update(dt: number, _viewH: number) {
    const t = CLOCK((this.time += dt)); dt = t - this.st; this.st = t;
    this.cues.run(t, 'slot', T.card + 1.3, () => this.onClang?.(0.25));
    this.cues.run(t, 'seal', T.bay + 1.9, () => this.onClang?.(0.8));
    // the courier: still, dark, then sliding away along the gap between the fleets
    const go = Math.max(0, t - T.leave);
    this.courier.group.position.set(-go * go * 9 - go * 30, Math.sin(t * 0.3) * 2, 0); this.courier.group.rotation.set(0, Math.PI, Math.sin(t * 0.4) * 0.02);
    this.courier.group.localToWorld(this.hatch.position.set(-12, 2, 13.5));
    this.hatch.material.opacity = t < T.leave ? 0.5 + 0.2 * Math.sin(t * 3) : Math.max(0, 0.5 - go);
    // the card goes in; the upload runs; the light goes green
    const ins = smooth((t - T.card - 0.2) / 1.1);
    this.hand.position.set(0.75 + 0.05 * (1 - ins), 0.5 + 0.06 * (1 - ins), -0.05 + 0.5 * (1 - ins)); this.hand.rotation.set(-0.15, 0, 0);
    const up = Math.min(1, Math.max(0, (t - T.card - 1.6) / 2.6));
    this.setPanel(t < T.card + 1.4 ? 'wait' : 'push', up);
    this.led.material.color.setHex(t > T.card + 1.4 ? (up < 1 ? (Math.sin(t * 20) > 0 ? 0xffd040 : 0x403010) : 0x40ff80) : 0xff3020);
    // the cores tick blue as the push lands (and stay lit, dimmer, for the rest of the night)
    for (const k of this.ticks) { const e = t - k.at; k.sp.material.opacity = e < 0 ? 0 : e < 0.5 ? 1 : 0.35 + 0.1 * Math.sin(t * 2 + k.at * 7); }
    // the core bay: Node 0-B humming in the cradle, then the doors close over it
    const shut = smooth((t - T.bay - 0.4) / 1.5);
    this.doors.forEach((d, i) => { d.scale.x = Math.max(0.001, shut); d.position.x = (i ? 1 : -1) * 8; });
    const lit = 1 - shut * 0.96;
    this.zeroB.material.opacity = lit * (0.7 + 0.2 * Math.sin(t * 9)); (this.zeroCore.material as THREE.MeshBasicMaterial).color.setHex(ZERO_B).multiplyScalar(0.2 + 0.8 * lit);
    (this.stamp.material as THREE.MeshBasicMaterial).opacity = smooth((t - T.bay - 2.1) / 0.3) * 0.9;
    this.suit.rotation.z = Math.sin(t * 0.7) * 0.03;
    this.updateCamera(t);
  }

  private updateCamera(t: number) {
    const cam = this.camera, look = _w, cour = this.courier.group.position;
    let near = 1;
    if (t < T.near) { // the gap between the fleets: two lines of lights, and something dark in the middle
      const k = smooth(t / T.near); cam.position.copy(lerpV(V(5200, 1400, -400), V(3600, 900, -200), k, _v)); look.set(0, 0, 0);
    } else if (t < T.card) { // close: the courier, no lights at all, one red work light in the hatch
      const k = smooth((t - T.near) / 4.8); cam.position.copy(lerpV(V(160, 30, -190), V(120, 10, -150), k, _v)); look.copy(cour).add(_s.set(-10, -6, 0));
    } else if (t < T.ticks) { // the key card
      near = 0.02; const k = smooth((t - T.card) / 2.8); this.desk.localToWorld(cam.position.copy(lerpV(V(-0.1, 1.15, 1.25), V(-0.1, 1.05, 1.0), k, _v))); this.desk.localToWorld(look.set(0.18, 0.66, -0.45));
    } else if (t < T.crown) { // both fleets ticking blue
      const k = smooth((t - T.ticks) / 2); cam.position.copy(lerpV(V(7400, 2600, 0), V(7000, 2300, 300), k, _v)); look.set(-600, 0, 0);
    } else if (t < T.bay) { // the Cinder Crown, the courier's suit on its way across
      const k = smooth((t - T.crown) / 1.8); cam.position.copy(CROWN).add(lerpV(V(1400, -300, -2600), V(1100, -200, -2300), k, _v)); look.copy(CROWN).add(_s.set(400, 0, 0));
    } else if (t < T.leave) { // the core bay, 02:40
      near = 0.2; const k = smooth((t - T.bay) / 3); this.bay.localToWorld(cam.position.copy(lerpV(V(-12, 4, 34), V(-8, 2, 26), k, _v))); this.bay.localToWorld(look.set(1, -0.5, -1));
    } else if (t < T.logo) { // the courier leaves, dark, along the gap
      const k = smooth((t - T.leave) / 4.8); cam.position.copy(lerpV(V(-200, 140, -500), V(-260, 200, -620), k, _v)); look.copy(cour);
    } else { // the logo going past in the dark, and gone
      cam.position.set(-820, 16, -150); look.copy(cour).lerp(_s.set(-820, 0, 0), 0.3);
    }
    cam.near = near; cam.updateProjectionMatrix();
    cam.up.set(0, 1, 0); cam.lookAt(look);
  }

  dispose() { disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]); }
}
