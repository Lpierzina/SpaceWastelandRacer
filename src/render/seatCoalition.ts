import * as THREE from 'three';
import { Blasts, Bolts, FACTIONS, Particles } from './battle';
import { buildCapital, familyMaterials } from './capitalRegistry';
import { interceptorGeometry, EYE_AT } from './choir';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { SEAT_SCENES } from '../data/storyScenes';
import { storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { NYLA, animateCharacter, character, restPose, rigOf } from './characters';
import { speechSpans, talking } from '../data/speech';
import { Cues, PropKit, Screen, V, additive, block, greebles, lampMats, lerpV, smooth, sprite, std } from './sceneKit';
import { comfort } from './comfort';

/**
 * Four Seats, the Coalition's: "Guns Safe". The minute the war began, from STARBREAK-2's cockpit. Nyla tells her wing
 * to hold, guns safe. At 06:11:00 a note on every speaker: an order, signed, not hers (the signature is hidden: that
 * waits for circuit 8). The wing's eyes go red and thirty-nine guns fire past her canopy while her own HUD still says
 * SAFETY ON, and K-7's eye on the dash stays blue. The Thrask answer; STARBREAK-2 is hit; Nyla ejects; K-7 stays.
 * Last shot: the empty cockpit and the blue eye.
 */

const S = SEAT_SCENES.coalition, SPEECH = speechSpans(S.captions);
/** the scene's own clock (`beats` in data/storyScenes.ts): the shots, cues and effects below are timed in it */
const CLOCK = storyClock(S.beats ?? []);
const T = { note: 10.2, k7: 14.8, volley: 19.6, reply: 22.6, hit: 24.6, eject: 29.4, empty: 34.4 };
const EYE_SAFE = 0x7cc4ff, EYE_RED = 0xff2a3a, EYE_BLUE = 0x3ff0ff;
/** the interior is built at human scale and fitted into the canopy */
const CAB = V(0, 1.6, -4.5), CAB_K = 2.4;
const FLAG = V(0, 300, 2100);
const THRASK = [V(-1600, 150, -7800), V(1500, -260, -9000), V(-200, 500, -10500)];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();

interface Wingmate { home: THREE.Vector3; eye: THREE.Sprite; delay: number; next: number; dead: boolean }

export class CoalitionSeat implements CutscenePlayer {
  readonly ambience = 'cockpit' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 60000);
  readonly length = S.length;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onNote: ((s: 'node' | 'k7' | 'pulse' | 'great') => void) | null = null;
  time = 0;
  /** story time (see CLOCK) */
  private st = 0;
  private rand = rng(6110);
  private cues = new Cues();
  private hull: THREE.Mesh; private wing: THREE.InstancedMesh; private mates: Wingmate[] = [];
  private cab = new THREE.Group(); private pilot: THREE.Group; private hud: Screen; private side: Screen;
  private k7Eye: THREE.Sprite; private k7Ring: THREE.Mesh; private cabLight: THREE.PointLight; private alarm: THREE.PointLight;
  private noteRing: THREE.Mesh;
  /** the warning lamps on the consoles: dark until the order comes, then blinking red */
  private warn: THREE.MeshBasicMaterial;
  private bolts: Bolts; private reply: Bolts; private blasts: Blasts; private sparks: Particles;
  private canopy: THREE.Mesh; private pod = new THREE.Group(); private podFlame: THREE.Sprite;
  private shake = 0; private hudState = '';

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', scene = this.scene, rand = this.rand;
    scene.background = sky;
    scene.add(new THREE.HemisphereLight(0xffc8e8, 0x14081c, 0.9));
    const key = new THREE.DirectionalLight(0xffe0f0, 2.2); key.position.set(-0.5, 0.7, 0.4).normalize().multiplyScalar(1000); scene.add(key);

    // the wing: STARBREAK-2 at the origin, the rest in ranks round her, noses toward the Thrask fleet (-Z)
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b8, roughness: 0.45, metalness: 0.8, flatShading: true, envMap: env, envMapIntensity: 0.8 });
    const geo = interceptorGeometry();
    this.hull = new THREE.Mesh(geo, hullMat); scene.add(this.hull);
    const homes: THREE.Vector3[] = [];
    for (let r = -1; r <= 1; r++) for (let c = -3; c <= 3; c++) if (r || c) homes.push(V(c * 100 + (rand() - 0.5) * 20, (rand() - 0.5) * 40 + (c % 2) * 18, r * 220 + (rand() - 0.5) * 30));
    this.wing = new THREE.InstancedMesh(geo, hullMat, homes.length); scene.add(this.wing);
    homes.forEach((home, i) => {
      this.wing.setMatrixAt(i, _m.makeTranslation(home.x, home.y, home.z));
      const eye = sprite(glow, EYE_SAFE, 7, 0.5); eye.position.copy(home).add(EYE_AT); scene.add(eye);
      this.mates.push({ home, eye, delay: rand() * 1.6, next: 0, dead: false });
    });
    // the flagship behind (Node 0 on her spine), the Thrask fleet ahead, waiting to talk
    // (registry hulls: the CSV Dauntless; the Unbroken Oath between two dreadnoughts)
    const flag = buildCapital('coalition.dauntless', { glow, rand, quality, length: 2400 }), tfam = familyMaterials('thrask');
    flag.group.position.copy(FLAG); flag.group.rotation.y = Math.PI / 2; scene.add(flag.group);
    THRASK.forEach((p, i) => {
      const t = buildCapital(i === 1 ? 'thrask.unbroken-oath' : 'thrask.dreadnought', { glow, rand, quality, length: 2000 + i * 400, materials: tfam });
      t.group.position.copy(p); t.group.rotation.y = Math.PI / 2 + (i - 1) * 0.25; scene.add(t.group);
    });
    this.noteRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 96), additive(0xeaf6ff, 0)); this.noteRing.rotation.x = Math.PI / 2; scene.add(this.noteRing);

    // the cockpit
    const cab = this.cab, dark = std(0x1c2028, 0.7, 0.5), trim = std(0x3a4250, 0.5, 0.7);
    cab.add(block(0.8, 1.3, 0.16, dark, 0, 0.75, 0.42)); // seat back
    cab.add(block(0.8, 0.14, 0.7, dark, 0, 0.32, 0.1));
    this.pilot = character(NYLA, { seated: true }); cab.add(this.pilot);
    { const r = rigOf(this.pilot); r.shR.rotation.x = 0.75; r.elR.rotation.x = 0.7; r.shL.rotation.set(0.55, 0, 0.25); r.elL.rotation.x = 0.9; restPose(this.pilot); } // right hand on the stick, left on the throttle
    cab.add(block(1.5, 0.5, 0.5, trim, 0, 0.72, -0.95)); // the dash
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.45, 6), trim); stick.position.set(0, 0.55, -0.35); cab.add(stick);
    for (const z of [-0.55, 0.3]) { const arch = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.03, 6, 24, Math.PI), trim); arch.position.set(0, 0.85, z); cab.add(arch); }
    for (const s of [-1, 1]) cab.add(block(0.06, 0.06, 1.6, trim, s * 0.8, 0.85, -0.1));
    this.hud = new Screen(0.62, 0.3); this.hud.mesh.position.set(-0.18, 1.0, -0.72); this.hud.mesh.rotation.x = -0.5; cab.add(this.hud.mesh);
    this.side = new Screen(0.34, 0.24, '#020a0c', 256); this.side.mesh.position.set(0.4, 0.99, -0.72); this.side.mesh.rotation.set(-0.5, -0.25, 0); cab.add(this.side.mesh);
    this.k7Eye = sprite(glow, EYE_BLUE, 0.14, 0.95); this.k7Eye.position.set(0.64, 1.04, -0.66); cab.add(this.k7Eye);
    this.k7Ring = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 32), additive(EYE_BLUE, 0.9)); this.k7Ring.position.set(0.64, 1.04, -0.69); this.k7Ring.rotation.set(-0.5, -0.25, 0); cab.add(this.k7Ring);
    // the cockpit's furniture: the tub's sides up to the sill, side consoles with their toggles and lamps, the throttle,
    // a glare shield over the screens, dials, pedals, the yellow ejection handle and the seat's pads and rails (its own seed: the
    // scene's stream is untouched)
    {
      const dr = rng(6111), kit = new PropKit(), panel = std(0x262c36, 0.6, 0.6), black = std(0x101216, 0.8, 0.3), metal = std(0x5a6474, 0.4, 0.8);
      const [blue, green, amber, warn] = lampMats(0x5fd0ff, 0x7dffb0, 0xffb040, 0x301014); this.warn = warn;
      for (const s of [-1, 1]) {
        kit.box(dark, 0.05, 0.62, 1.9, s * 0.8, 0.52, -0.15);
        kit.box(panel, 0.26, 0.14, 0.9, s * 0.6, 0.6, -0.2); kit.box(black, 0.27, 0.02, 0.92, s * 0.6, 0.67, -0.2);
        for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
          const x = s * (0.51 + c * 0.075), z = -0.55 + r * 0.17;
          kit.box(metal, 0.014, 0.035, 0.014, x, 0.695, z, s * 0.3);
          kit.box([blue, green, amber, warn][(r + c) % 4], 0.022, 0.006, 0.022, x, 0.683, z + 0.05);
        }
      }
      greebles(kit, [panel, black, metal], dr, 34, 1.4, 0.42, 0, 0.72, -0.7, 0.07, [[-0.75, 0.5, -0.5, 0.95], [0.5, 0.5, 0.75, 0.95], [-0.55, 0.8, 0.75, 1]]); // clear of the dials and screens
      for (const x of [-0.62, 0.62]) for (const y of [0.82, 0.62]) { kit.cyl(black, 0.05, 0.05, 0.02, 12, x, y, -0.69, Math.PI / 2); kit.cyl(green, 0.04, 0.04, 0.004, 12, x, y, -0.678, Math.PI / 2); }
      kit.box(black, 1.38, 0.035, 0.28, 0, 1.2, -0.86, 0.12); kit.box(metal, 1.38, 0.02, 0.02, 0, 1.19, -0.72); // glare shield
      kit.box(metal, 0.08, 0.04, 0.22, -0.52, 0.69, -0.12); kit.run(metal, V(-0.52, 0.7, -0.12), V(-0.5, 0.86, -0.06), 0.03); kit.box(black, 0.06, 0.07, 0.11, -0.5, 0.88, -0.05); // throttle
      kit.box(black, 0.06, 0.1, 0.07, 0, 0.82, -0.35); kit.box(warn, 0.022, 0.012, 0.022, 0, 0.875, -0.36); // the stick's grip and trigger
      kit.box(black, 1.5, 0.03, 1.8, 0, 0.21, -0.2); for (const s of [-1, 1]) kit.box(metal, 0.12, 0.04, 0.2, s * 0.16, 0.3, -0.85, -0.5); // floor, pedals
      const yellow = std(0xe0b020, 0.5, 0.4);
      kit.add(yellow, new THREE.TorusGeometry(0.07, 0.013, 6, 16), 0, 0.42, -0.27, 0.3);
      // the seat back's face: padded panels, and the ejection rails up its sides, striped
      const pad = std(0x4a5262, 0.85, 0.2);
      for (let r = 0; r < 3; r++) for (const x of [-0.17, 0.17]) kit.box(pad, 0.3, 0.3, 0.05, x, 0.55 + r * 0.32, 0.325);
      for (const x of [-0.37, 0.37]) for (let i = 0; i < 9; i++) kit.box(i % 2 ? black : yellow, 0.05, 0.14, 0.07, x, 0.18 + i * 0.14, 0.33);
      cab.add(kit.build());
    }
    this.cabLight = new THREE.PointLight(0x8fd8ff, 0.8, 4, 1.4); this.cabLight.position.set(0, 1.1, -0.6); cab.add(this.cabLight);
    this.alarm = new THREE.PointLight(0xff2030, 0, 5, 1.2); this.alarm.position.set(0, 1.6, 0.2); cab.add(this.alarm);
    this.canopy = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x18222e, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.25, envMap: env, depthWrite: false }));
    this.canopy.scale.set(1, 0.7, 1.4); this.canopy.position.set(0, 0.85, -0.1); this.canopy.visible = false; cab.add(this.canopy);
    cab.position.copy(CAB); cab.scale.setScalar(CAB_K); scene.add(cab);
    // the pod: the pilot's seat, rocketing clear
    this.pod.add(block(0.9, 1.4, 0.9, std(0x3a3e48, 0.5, 0.6))); this.podFlame = sprite(glow, 0xffb070, 2.2, 0); this.podFlame.position.y = -1; this.pod.add(this.podFlame);
    this.pod.scale.setScalar(CAB_K); this.pod.visible = false; scene.add(this.pod);

    this.bolts = new Bolts(240, EYE_RED); scene.add(this.bolts.mesh);
    this.reply = new Bolts(160, FACTIONS[1].laser); scene.add(this.reply.mesh);
    this.blasts = new Blasts(glow, 80); scene.add(this.blasts.group);
    this.sparks = new Particles(low ? 500 : 1000, glow, true, 0.4); scene.add(this.sparks.points);
    this.update(0, 800);
  }
  get done() { return this.time >= this.length; }

  private setHud(state: string) {
    if (state === this.hudState) return; this.hudState = state;
    const green = '#7dffb0', red = '#ff4050', blue = '#8fe8ff';
    if (state === 'calm') this.hud.lines([{ text: 'STARBREAK-2 · WING 7', size: 26, color: blue }, { text: 'STAND DOWN 05:58', size: 30, color: blue }, { text: 'GUNS SAFE', size: 46, color: green }], blue);
    else if (state === 'order') this.hud.lines([{ text: 'ORDER RECEIVED · NODE 0', size: 26, color: red }, { text: 'FIRE · ALL UNITS', size: 40, color: red }, { text: 'SIGNED ████████', size: 30, color: red }, { text: 'SAFETY ON', size: 30, color: green }], red);
    else if (state === 'volley') this.hud.lines([{ text: 'WING 7: 39 UNITS FIRING', size: 26, color: red }, { text: 'PILOT INPUT: NONE', size: 30, color: red }, { text: 'SAFETY ON', size: 52, color: green }], green);
    else if (state === 'hit') this.hud.lines([{ text: 'HULL BREACH · PORT', size: 40, color: red }, { text: 'EJECT', size: 64, color: red }], red);
    const s = this.side;
    if (state === 'calm' || state === 'order') s.lines([{ text: 'CH-07', size: 40, color: '#5ff4ff' }, { text: state === 'order' ? 'NOT YOUR ORDER' : 'ONLINE', size: 26, color: '#5ff4ff' }], '#5ff4ff');
    else s.lines([{ text: 'CH-07', size: 40, color: '#5ff4ff' }, { text: 'HAVE NOT FIRED', size: 26, color: '#5ff4ff' }], '#5ff4ff');
  }

  update(dt: number, viewH: number) {
    // faces, mouths and breathing live on the shown clock; everything else on the story clock
    const shown = (this.time += dt), t = CLOCK(shown), rand = this.rand; dt = t - this.st; this.st = t;
    this.cues.run(t, 'note', T.note, () => this.onNote?.('node'));
    this.cues.run(t, 'k7', T.k7 + 2.4, () => this.onNote?.('k7'));
    this.cues.run(t, 'hit', T.hit, () => { this.onBlast?.(1, true); this.shake = 1; this.blasts.boom(V(-14, 2, -2), 40); });
    this.cues.run(t, 'eject', T.eject + 0.6, () => this.onBlast?.(0.5, false));
    this.setHud(t < T.note ? 'calm' : t < T.volley ? 'order' : t < T.hit ? 'volley' : 'hit');
    this.warn.color.setHex(t < T.note ? 0x301014 : comfort.calm || Math.sin(shown * 9) > 0 ? 0xff3040 : 0x401014);

    // Node 0's note: a ring of light out from the flagship, across the wing
    const nk = (t - T.note) / 2.2;
    this.noteRing.position.copy(FLAG).setY(40); this.noteRing.scale.setScalar(60 + Math.max(0, nk) * 3200);
    (this.noteRing.material as THREE.MeshBasicMaterial).opacity = nk > 0 && nk < 1 ? (1 - nk) * 0.9 : 0;
    // the wing: eyes blue, then red as the order reaches each, then firing on the Thrask fleet
    for (const [i, m] of this.mates.entries()) {
      const red = t > T.note + 0.5 + m.delay;
      m.eye.material.color.setHex(red ? EYE_RED : EYE_SAFE); m.eye.material.opacity = m.dead ? 0 : red ? 0.95 : 0.55; m.eye.scale.setScalar(red ? 10 : 7);
      if (!m.dead && t > T.volley && t > m.next && t < T.empty + 6) {
        m.next = t + 0.35 + rand() * 0.5;
        _v.copy(m.home).add(_s.set(0, -1.8, -16));
        const to = THRASK[i % 3].clone().add(_s.set((rand() - 0.5) * 1200, (rand() - 0.5) * 300, 0)); // its own: the impact lands later
        this.bolts.fire(_v, to, 2600, 40, 1.4, 1, () => { if (rand() < 0.3) this.blasts.boom(to, 60 + rand() * 80); });
        this.blasts.flash(_v, 0xff6070, 6, 0.08);
      }
    }
    // the Thrask answer: fire back into the wing; a few wingmates burn
    if (t > T.reply && t < this.length && rand() < dt * 18) {
      const m = this.mates[Math.floor(rand() * this.mates.length)], from = THRASK[Math.floor(rand() * 3)].clone().add(_s.set((rand() - 0.5) * 800, 0, 0));
      const to = m.home.clone().add(_s.set((rand() - 0.5) * 60, (rand() - 0.5) * 30, (rand() - 0.5) * 60));
      this.reply.fire(from, to, 3000, 60, 2, 1, () => {
        this.blasts.boom(to, 22); this.onBlast?.(Math.min(0.5, 30 / (to.distanceTo(this.camera.position) + 1)), false);
        if (!m.dead && rand() < 0.25) { m.dead = true; this.wing.setMatrixAt(this.mates.indexOf(m), _m.makeTranslation(m.home.x, m.home.y - 4, m.home.z).multiply(new THREE.Matrix4().makeRotationZ(0.6))); this.wing.instanceMatrix.needsUpdate = true; }
      });
    }
    // STARBREAK-2: hit, then drifting, the pilot gone
    const drift = Math.max(0, t - T.hit);
    this.hull.position.set(-drift * 1.2, -drift * 0.6, drift * 0.5); this.hull.rotation.set(drift * 0.02, drift * 0.015, drift * 0.06);
    this.cab.position.copy(CAB).applyEuler(this.hull.rotation).add(this.hull.position); this.cab.rotation.copy(this.hull.rotation); this.cab.updateMatrixWorld(true);
    if (t > T.hit && t < T.empty + 4 && rand() < dt * 30) { this.hull.localToWorld(_v.set(-2.5, 0.5, (rand() - 0.5) * 8)); this.sparks.emit(_v, 2 + rand() * 2, new THREE.Color(0xffa040), t, 0.7); }
    this.alarm.intensity = t > T.hit ? (Math.sin(t * 12) > 0 ? 2.4 : 0.3) : 0;
    this.cabLight.color.setHex(t > T.note ? 0xffb0c0 : 0x8fd8ff);
    // K-7's eye: steady blue, flaring with each word it says (and bright, alone, at the end); Nyla's face as she talks
    const speak = talking(SPEECH, 'k7', shown), words = 0.55 + 0.45 * Math.abs(Math.sin(shown * 11.3) * Math.sin(shown * 6.7 + 0.8));
    this.k7Eye.scale.setScalar(0.14 + 0.06 * Math.max(speak * words, t > T.empty ? 0.8 : 0));
    animateCharacter(this.pilot, shown, { talk: talking(SPEECH, 'nyla', shown), hands: 0 });
    // eject: the canopy off, the seat away, the cockpit empty
    const ej = t - T.eject - 0.6;
    this.pilot.visible = ej < 0;
    this.pod.visible = ej > 0 && ej < 5;
    if (ej > 0) { this.cab.localToWorld(this.pod.position.set(ej * 0.6, 1 + ej * 3.2 + ej * ej * 1.2, 0.2 - ej * 1.5)); this.pod.rotation.set(ej * 0.4, 0, ej * 0.3); this.podFlame.material.opacity = Math.max(0, 1 - ej / 3); }
    // the pilot breathes; the helmet turns to the dash when the note plays
    this.pilot.rotation.y = t > T.note && t < T.k7 + 3 ? -0.35 * smooth((t - T.note) / 0.8) : 0;
    this.pilot.position.y = Math.sin(t * 1.3) * 0.006;

    this.bolts.update(dt); this.reply.update(dt); this.blasts.update(dt); this.sparks.update(t, viewH);
    this.shake = Math.max(0, this.shake - dt * 0.8);
    this.updateCamera(t);
  }

  private updateCamera(t: number) {
    const cam = this.camera, look = _w;
    let inside = true;
    if (t < T.note) { // over the shoulder, dawn: the wing holding station ahead
      const k = smooth(t / T.note); this.cab.localToWorld(cam.position.copy(lerpV(V(0.55, 1.7, 1.25), V(0.4, 1.55, 0.95), k, _v))); this.cab.localToWorld(look.set(-0.1, 1.0, -5));
    } else if (t < T.k7) { // the note: from the dash, K-7's view of her as she turns to it ("What is that?")
      const k = smooth((t - T.note) / 4.6); this.cab.localToWorld(cam.position.copy(lerpV(V(0.52, 1.26, -0.68), V(0.4, 1.22, -0.56), k, _v)));
      this.pilot.updateMatrixWorld(true); rigOf(this.pilot).head.localToWorld(look.set(0, 0.11, -0.02));
    } else if (t < T.volley) { // K-7 on the dash
      const k = smooth((t - T.k7) / 4.8); this.cab.localToWorld(cam.position.copy(lerpV(V(0.15, 1.35, -0.15), V(0.3, 1.2, -0.4), k, _v))); this.cab.localToWorld(look.set(0.5, 1.0, -0.7));
    } else if (t < T.volley + 2.4) { // through the canopy: thirty-nine guns
      this.cab.localToWorld(cam.position.set(0, 1.5, 0.5)); this.cab.localToWorld(look.set(0, 1.0, -6));
    } else if (t < T.hit) { // outside, alongside: the wing firing, STARBREAK-2 silent among them
      inside = false; const k = (t - T.volley - 2.4) / 2.6; cam.position.set(-34 + k * 8, 9, 46 - k * 6); look.set(4, 0, -60);
    } else if (t < T.eject) { // hit: the cockpit, alarms
      this.cab.localToWorld(cam.position.set(-0.4, 1.5, 0.7)); this.cab.localToWorld(look.set(0.2, 0.9, -0.8));
    } else if (t < T.empty) { // the ejection, from outside
      inside = false; const k = smooth((t - T.eject) / 4.4); _v.copy(this.hull.position); cam.position.copy(_v).add(_s.set(46 - k * 4, 6 + k * 4, 30)); look.copy(_v).add(_s.set(0, 8 + k * 5, -2));
    } else { // the empty cockpit and the blue eye
      const k = smooth((t - T.empty) / 5); this.cab.localToWorld(cam.position.copy(lerpV(V(0, 2.6, 0.9), V(0.2, 1.7, -0.1), k, _v))); this.cab.localToWorld(look.set(0.35, 0.95, -0.65));
    }
    this.hull.visible = !inside || t > T.empty; this.canopy.visible = inside && t < T.eject + 0.6;
    if (this.shake > 0) cam.position.add(_s.set((this.rand() - 0.5), (this.rand() - 0.5), (this.rand() - 0.5)).multiplyScalar(this.shake * (inside ? 0.25 : 3)));
    cam.near = inside ? 0.05 : 1; cam.updateProjectionMatrix();
    cam.up.set(0, 1, 0); cam.lookAt(look);
  }

  dispose() { disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]); }
}
