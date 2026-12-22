import * as THREE from 'three';
import { Blasts, Bolts, FACTIONS, Particles } from './battle';
import { buildCapital, familyMaterials, type BuiltCapital } from './capitalRegistry';
import { interceptorGeometry } from './choir';
import { buildShip, type ShipModel } from './shipMesh';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { SEAT_SCENES } from '../data/storyScenes';
import { storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { GROKK, TUVAK, animateCharacter, animateFace, character, crewLook } from './characters';
import { speechSpans, talking } from '../data/speech';
import { Cues, PropKit, Screen, V, block, greebles, lampMats, lerpV, smooth, sprite, std } from './sceneKit';
import { comfort } from './comfort';

/**
 * Four Seats, the Thrask Hegemony's: "Flag of Parley". The minute the war began, from the bridge of the Unbroken Oath.
 * Admiral Tuvak on the open channel; the Coalition's answer; then a note on every speaker, and the Coalition line
 * fires, and so do the Oath's own batteries, with nobody's hand on them (which is the part the Hegemony sealed).
 * "Who gave that order?" Then the first human order of the war: "Return fire", one torpedo. Then Ammunition Tender 9,
 * Grokk in a hold of 1,200 shells he never loads, and Grokk towing both sides' lifeboats out of the wreckage.
 */

const S = SEAT_SCENES.thrask, SPEECH = speechSpans(S.captions);
/** the scene's own clock (`beats` in data/storyScenes.ts): the shots, cues and effects below are timed in it */
const CLOCK = storyClock(S.beats ?? []);
const T = { talk: 5.0, agreed: 10.0, note: 14.6, fire: 19.2, who: 24.0, ret: 28.8, tender: 33.4, tow: 38.4, card: 43.0 };
/** where the Coalition line sits, seen through the bridge window (-Z) */
const COAL = [V(-1500, 120, -7000), V(1300, 300, -8200), V(-200, -280, -9600)];
/** the Oath, seen from outside for the torpedo, and Tender 9's tow, far from the bridge set */
const OATH = V(0, -4000, 0), TOW = V(0, 6000, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const AMBER = '#ffb050', RED = '#ff4a3a';

export class ThraskSeat implements CutscenePlayer {
  readonly ambience = 'interior' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 60000);
  readonly length = S.length;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  onNote: ((s: 'node' | 'k7' | 'pulse' | 'great') => void) | null = null;
  time = 0;
  /** story time (see CLOCK) */
  private st = 0;
  private rand = rng(7120);
  private cues = new Cues();
  private bridge = new THREE.Group(); private tuvak: THREE.Group; private crew: THREE.Group[] = [];
  private screens: Screen[] = []; private main: Screen; private speakers: THREE.Sprite[] = [];
  private warm: THREE.PointLight; private alarm: THREE.PointLight; private flashL: THREE.PointLight;
  private coal: BuiltCapital[] = []; private wing: THREE.InstancedMesh; private wingPos: THREE.Vector3[] = [];
  private in: Bolts; private out: Bolts; private blasts: Blasts; private fire: Particles;
  private oath: BuiltCapital; private torp: THREE.Sprite; private torpTrail: Particles;
  private hold = new THREE.Group(); private grokk: THREE.Group; private holdLight: THREE.PointLight; private manifest: Screen;
  private tender: ShipModel; private boats: { m: THREE.Mesh; off: THREE.Vector3 }[] = []; private lines: THREE.LineSegments; private linePos: Float32Array;
  private wrecks = new THREE.Group();
  private state = ''; private shake = 0;

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', scene = this.scene, rand = this.rand;
    scene.background = sky;
    scene.add(new THREE.HemisphereLight(0xffc0b0, 0x1a0c0a, 0.7));
    const key = new THREE.DirectionalLight(0xffd8c8, 1.8); key.position.set(0.4, 0.6, 0.6).normalize().multiplyScalar(1000); scene.add(key);

    // the bridge: a long dark room, a window the width of the front wall onto the Coalition line
    const b = this.bridge, wall = std(0x2e1c18, 0.8, 0.3), iron = std(0x4a3430, 0.6, 0.6), brass = std(0x8a6a3a, 0.4, 0.8);
    b.add(block(18, 0.2, 12, wall, 0, -0.1, 0)); b.add(block(18, 0.2, 12, wall, 0, 5.1, 0));
    for (const s of [-1, 1]) b.add(block(0.3, 5.2, 12, wall, s * 9, 2.5, 0));
    b.add(block(18, 5.2, 0.3, wall, 0, 2.5, 6));
    b.add(block(18, 1.0, 0.4, iron, 0, 0.5, -6)); b.add(block(18, 0.8, 0.4, iron, 0, 4.7, -6)); // window sill and head
    for (let i = -4; i <= 4; i++) b.add(block(0.18, 3.4, 0.3, iron, i * 2, 2.7, -6)); // mullions
    b.add(block(4, 0.3, 3, brass, 0, 0.15, 0.5)); // the admiral's dais
    // consoles in two arcs, crew at them, screens on top
    for (const [x, z, ry] of [[-6, -3.6, 0.3], [-3.2, -4.4, 0.12], [3.2, -4.4, -0.12], [6, -3.6, -0.3], [-5.5, 2.6, 0.9], [5.5, 2.6, -0.9]] as const) {
      const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = ry; b.add(c);
      c.add(block(2.2, 1.0, 0.8, iron, 0, 0.5, 0));
      const sc = new Screen(1.6, 0.6, '#140604', 384); sc.mesh.position.set(0, 1.25, 0.1); sc.mesh.rotation.x = -0.45; sc.mesh.rotation.y = Math.PI; c.add(sc.mesh); this.screens.push(sc);
      const p = character(crewLook('thrask', rand), { seated: true }); p.position.set(0, 0, 0.9); c.add(p); this.crew.push(p);
    }
    // the walls: iron ribs, a brass band, pipes under the ceiling beams, the clans' banners, the hatch aft, wall consoles
    // and lockers, the plates between them worked with junction boxes and vents (its own seed: the scene's stream is
    // untouched)
    {
      const dr = rng(5131), red = std(0x7a1c14, 0.85, 0.1), soot = std(0x1c100e, 0.85, 0.3), cloth = std(0x4a120e, 0.9, 0.05);
      const [ember, amber, green] = lampMats(0xff5030, 0xffb040, 0x8aff9a);
      const top = new PropKit();
      for (const z of [-4.5, -2.5, 1.5, 3.5]) top.box(iron, 18, 0.35, 0.3, 0, 4.82, z);
      b.add(top.build());
      // a wall, its face down local +Z: `len` long, a hatch in the middle or not, banners at `flags`
      const wall = (len: number, hatch: boolean, flags: number[], px: number, pz: number, ry: number) => {
        const kit = new PropKit(), out: [number, number, number, number][] = [];
        if (hatch) {
          kit.box(iron, 2.8, 0.35, 0.3, 0, 3.5, 0.15); for (const s of [-1, 1]) kit.box(iron, 0.35, 3.5, 0.3, s * 1.22, 1.75, 0.15);
          kit.box(soot, 2.1, 3.3, 0.08, 0, 1.65, 0.04); kit.add(brass, new THREE.TorusGeometry(0.32, 0.05, 6, 16), 0, 1.7, 0.14); for (const r of [0, Math.PI / 2]) kit.box(brass, 0.62, 0.05, 0.04, 0, 1.7, 0.14, 0, 0, r); kit.box(iron, 0.12, 0.12, 0.08, 0, 1.7, 0.12); // the hatch wheel
          for (const y of [0.6, 2.8]) kit.box(iron, 2.1, 0.12, 0.1, 0, y, 0.1);
          kit.box(ember, 0.9, 0.16, 0.04, 0, 3.86, 0.12); out.push([-1.5, 0, 1.5, 4.1]);
        }
        for (let x = -len / 2 + 1; x < len / 2; x += 2) if (!hatch || Math.abs(x) > 1.6) kit.box(iron, 0.32, 5, 0.32, x, 2.5, 0.16);
        for (const y of [1.25, 3.95]) kit.box(brass, len, 0.1, 0.08, 0, y, 0.05);
        for (const [y, z] of [[4.55, 0.32], [4.3, 0.5]]) kit.run(iron, V(-len / 2, y, z), V(len / 2, y, z), 0.16, 8);
        for (const x of flags) {
          kit.box(brass, 1.5, 0.07, 0.07, x, 4.42, 0.42);
          kit.box(red, 1.15, 2.7, 0.04, x, 3.05, 0.42); kit.box(cloth, 1.15, 0.14, 0.045, x, 1.75, 0.43);
          kit.box(brass, 0.55, 0.55, 0.03, x, 3.25, 0.45, 0, 0, Math.PI / 4); kit.box(soot, 0.3, 0.3, 0.035, x, 3.25, 0.47, 0, 0, Math.PI / 4);
          out.push([x - 0.7, 1.6, x + 0.7, 4.5]);
        }
        // wall consoles and lockers along the deck, lamps along their tops
        for (let x = -len / 2 + 2; x < len / 2 - 1; x += 4) if (!hatch || Math.abs(x) > 2.2) {
          const lk = dr() < 0.5;
          kit.box(lk ? soot : iron, 1.5, lk ? 1.9 : 1.0, 0.5, x, lk ? 0.95 : 0.5, 0.27);
          if (!lk) for (let i = 0; i < 6; i++) kit.box([ember, amber, green][Math.floor(dr() * 3)], 0.08, 0.05, 0.03, x - 0.5 + i * 0.2, 0.86, 0.53);
          else for (const dx of [-0.37, 0.37]) kit.box(iron, 0.7, 1.8, 0.03, x + dx, 0.95, 0.53);
          out.push([x - 0.8, 0, x + 0.8, lk ? 1.95 : 1.05]);
        }
        greebles(kit, [iron, soot, brass], dr, Math.round(len * 3.5), len - 0.6, 3.6, 0, 2.5, 0, 0.32, out);
        const g = kit.build(); g.position.set(px, 0, pz); g.rotation.y = ry; b.add(g);
      };
      wall(18, true, [-6.1, -3.1, 3.1, 6.1], 0, 5.85, Math.PI);
      for (const s of [-1, 1]) wall(12, false, [s * 3], s * 8.85, 0, -s * Math.PI / 2);
    }
    this.main = new Screen(5, 1.2, '#100404'); this.main.mesh.position.set(0, 4.0, -5.7); b.add(this.main.mesh);
    this.tuvak = character(TUVAK); this.tuvak.position.set(0, 0.3, 0.6); b.add(this.tuvak);
    for (let i = -3; i <= 3; i += 2) { const sp = sprite(glow, 0xffffff, 0.5, 0.1); sp.position.set(i * 2, 4.95, -1); b.add(sp); this.speakers.push(sp); }
    this.warm = new THREE.PointLight(0xff9a60, 22, 20, 1.6); this.warm.position.set(0, 4.5, 1); b.add(this.warm);
    this.alarm = new THREE.PointLight(0xff2010, 0, 22, 1.4); this.alarm.position.set(0, 4.6, -2); b.add(this.alarm);
    this.flashL = new THREE.PointLight(0xffe0c0, 0, 30, 1.2); this.flashL.position.set(0, 3, -8); b.add(this.flashL);
    scene.add(b);

    // out of the window: the Coalition line and its fighter wing, guns on the Oath
    // (registry hulls: the Dauntless between two line cruisers)
    const cfam = familyMaterials('coalition');
    COAL.forEach((p, i) => {
      const c = buildCapital(i === 1 ? 'coalition.dauntless' : 'coalition.cruiser', { glow, rand, quality, length: 1800 + i * 300, materials: cfam });
      c.group.position.copy(p); c.group.rotation.y = -Math.PI / 2 + (i - 1) * 0.2; scene.add(c.group); this.coal.push(c);
    });
    const hull = new THREE.MeshStandardMaterial({ color: 0x9aa4b8, roughness: 0.45, metalness: 0.8, flatShading: true, envMap: env, envMapIntensity: 0.8 });
    this.wing = new THREE.InstancedMesh(interceptorGeometry(), hull, 24); scene.add(this.wing);
    for (let i = 0; i < 24; i++) {
      const p = V((i % 8 - 3.5) * 220 + (rand() - 0.5) * 60, (Math.floor(i / 8) - 1) * 160 + (rand() - 0.5) * 60, -3600 - Math.floor(i / 8) * 300);
      this.wingPos.push(p); this.wing.setMatrixAt(i, _m.compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)), _s.set(3, 3, 3)));
    }
    this.in = new Bolts(200, 0xff2a3a); scene.add(this.in.mesh);
    this.out = new Bolts(200, FACTIONS[1].laser); scene.add(this.out.mesh);
    this.blasts = new Blasts(glow, 90); scene.add(this.blasts.group);
    this.fire = new Particles(low ? 600 : 1200, glow, true, 0.8); scene.add(this.fire.points);

    // the Oath from outside, for the torpedo
    this.oath = buildCapital('thrask.unbroken-oath', { glow, rand, quality, length: 2400 });
    this.oath.group.position.copy(OATH); this.oath.group.rotation.y = Math.PI / 2; scene.add(this.oath.group);
    this.torp = sprite(glow, 0xfff0d0, 60, 0); scene.add(this.torp);
    this.torpTrail = new Particles(low ? 300 : 600, glow, true, 1.2); scene.add(this.torpTrail.points);

    // Ammunition Tender 9's hold: racks of shells, Grokk among them
    const h = this.hold, shellMat = std(0xb08a3a, 0.35, 0.9), rack = std(0x3a3a34, 0.7, 0.6);
    h.add(block(10, 0.2, 22, std(0x2a2a26, 0.9, 0.3), 0, -0.1, 0)); h.add(block(10, 0.2, 22, std(0x1e1e1a, 0.9, 0.3), 0, 4.6, 0));
    for (const s of [-1, 1]) { h.add(block(0.2, 4.7, 22, std(0x24302a, 0.9, 0.3), s * 5, 2.3, 0)); h.add(block(10, 4.7, 0.2, std(0x24302a, 0.9, 0.3), 0, 2.3, s * 11)); }
    const shellGeo = new THREE.CylinderGeometry(0.05, 0.16, 1.1, 8); shellGeo.translate(0, 0.55, 0);
    const shells = new THREE.InstancedMesh(shellGeo, shellMat, low ? 240 : 480); let n = 0;
    for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 40 && n < shells.count; i++) {
      shells.setMatrixAt(n++, _m.makeTranslation(s * (4.3 - (i % 2) * 0.42), row * 1.35 + 0.15, -9.5 + Math.floor(i / 2) * 0.95));
      if (row === 0 && i % 2 === 0) h.add(block(0.9, 0.06, 0.9, rack, s * 4.1, row * 1.35 + 1.4, -9.5 + Math.floor(i / 2) * 0.95));
    }
    h.add(shells);
    this.grokk = character(GROKK, { scale: 1.08 }); this.grokk.position.set(0.6, 0, -2); this.grokk.rotation.y = Math.PI * 0.85; h.add(this.grokk);
    this.manifest = new Screen(2.4, 1.0, '#04100a'); this.manifest.mesh.position.set(-2.6, 2.6, -10.8); h.add(this.manifest.mesh);
    this.manifest.lines([{ text: 'AMMUNITION TENDER 9', size: 34, color: '#8aff9a' }, { text: 'SHELLS ABOARD: 1,200', size: 40, color: '#8aff9a' }, { text: 'LOADED: 0', size: 48, color: '#ffd060' }], '#8aff9a');
    this.holdLight = new THREE.PointLight(0xff8040, 10, 18, 1.4); this.holdLight.position.set(0, 4, -6); h.add(this.holdLight);
    const holdLamp = new THREE.PointLight(0xc8ffd0, 6, 14, 1.5); holdLamp.position.set(0, 4.2, 2); h.add(holdLamp);
    h.position.set(0, 3000, 0); h.visible = false; scene.add(h); h.updateMatrixWorld(true);

    // the tow: Tender 9 hauling lifeboats of both colours out of the wreckage
    this.tender = buildShip('hauler', glow, env, '#5a8a4a'); this.tender.group.scale.setScalar(6); this.tender.group.position.copy(TOW); scene.add(this.tender.group);
    const boatGeo = new THREE.CapsuleGeometry(2.2, 5, 4, 10); boatGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const blue = i % 2 === 0, m = new THREE.Mesh(boatGeo, std(blue ? 0x6a8ab8 : 0xa05a48, 0.5, 0.5, blue ? 0x0a1830 : 0x300a06));
      const sp = sprite(glow, blue ? 0x8fd8ff : 0xff7a50, 8, 0.8); m.add(sp);
      this.boats.push({ m, off: V((rand() - 0.5) * 50, (rand() - 0.5) * 24, 40 + i * 16 + rand() * 6) }); scene.add(m);
    }
    this.linePos = new Float32Array(10 * 6);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xa8ffb0, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.lines.frustumCulled = false; scene.add(this.lines);
    const wm = std(0x3a3436, 0.8, 0.5);
    for (let i = 0; i < 40; i++) {
      const m = block(6 + rand() * 30, 3 + rand() * 10, 6 + rand() * 30, wm); m.position.set((rand() - 0.5) * 900, (rand() - 0.5) * 300, (rand() - 0.5) * 900 - 200); m.rotation.set(rand() * 3, rand() * 3, rand() * 3); this.wrecks.add(m);
    }
    this.wrecks.position.copy(TOW); scene.add(this.wrecks);
    this.update(0, 800);
  }
  get done() { return this.time >= this.length; }

  private setScreens(state: string) {
    if (state === this.state) return; this.state = state;
    const words: Record<string, [string, string, string]> = {
      calm: ['OPEN CHANNEL', 'PARLEY · HOLD FIRE', AMBER], talk: ['OPEN CHANNEL', 'COALITION 7TH FLEET', AMBER],
      note: ['UNKNOWN SIGNAL', 'HARMONY BAND', RED], fire: ['BATTERIES FIRING', 'NO ORDER GIVEN', RED], ret: ['TORPEDO ONE', 'AWAY', RED],
    };
    const [a, c, col] = words[state];
    this.screens.forEach((s, i) => s.lines([{ text: a, size: 46, color: col }, { text: i % 2 ? c : state === 'fire' ? 'MANUAL: NONE' : c, size: 36, color: col }], col));
    const main: Record<string, string> = { calm: 'PARLEY · LYRA\'S VEIL', talk: 'OPEN CHANNEL · TRANSMITTING', note: '06:11:00 · SIGNAL ON ALL SPEAKERS', fire: '06:11:01 · BATTERIES 1–12 FIRING · NO ORDER', ret: '06:11:04 · RETURN FIRE · ADMIRAL TUVAK' };
    this.main.lines([{ text: main[state], size: 44, color: col, align: 'center' }], col);
  }

  update(dt: number, viewH: number) {
    // faces, mouths and breathing live on the shown clock; everything else on the story clock
    const shown = (this.time += dt), t = CLOCK(shown), rand = this.rand; dt = t - this.st; this.st = t;
    this.cues.run(t, 'note', T.note, () => this.onNote?.('node'));
    this.cues.run(t, 'torp', T.ret + 1.4, () => this.onBlast?.(0.6, false));
    this.cues.run(t, 'boom', T.ret + 4.0, () => this.onBlast?.(0.9, true));
    this.cues.run(t, 'clang', T.tender + 0.3, () => this.onClang?.(0.5));
    this.setScreens(t < T.talk ? 'calm' : t < T.note ? 'talk' : t < T.fire ? 'note' : t < T.ret ? 'fire' : 'ret');
    // the note: every speaker on the bridge lights at once
    const noteOn = t > T.note && t < T.fire ? 0.6 + 0.4 * Math.sin(t * 40) : 0;
    for (const sp of this.speakers) { sp.material.opacity = 0.1 + noteOn; sp.scale.setScalar(0.5 + noteOn * 0.8); }
    // the guns: the Coalition line at the Oath, and the Oath's own batteries, nobody's hand on them
    if (t > T.fire && t < T.tender && rand() < dt * 22) {
      const from = this.wingPos[Math.floor(rand() * this.wingPos.length)].clone();
      const to = V((rand() - 0.5) * 90, -14 + (rand() - 0.5) * 30, -70 - rand() * 60);
      this.in.fire(from, to, 2400, 80, 3, 1, () => { this.blasts.boom(to, 12); this.flashL.intensity = 40 * comfort.flash; this.shake = Math.max(this.shake, 0.35); this.onBlast?.(0.4, false); });
    }
    if (t > T.fire + 0.3 && t < T.tender && rand() < dt * 16) {
      const from = V((rand() - 0.5) * 120, -24 - rand() * 8, -30), to = COAL[Math.floor(rand() * 3)].clone().add(_s.set((rand() - 0.5) * 900, (rand() - 0.5) * 200, 0));
      this.out.fire(from, to, 2600, 70, 4, 1, () => { if (rand() < 0.4) this.blasts.boom(to, 90); });
      this.blasts.flash(from, 0xffa060, 14, 0.1);
    }
    this.flashL.intensity = Math.max(0, this.flashL.intensity - dt * 120);
    this.alarm.intensity = t > T.fire && t < T.tender ? (Math.sin(t * 9) > 0 ? 30 : 4) : 0;
    this.warm.intensity = t > T.fire ? 10 : 30;
    // the crew turn from their consoles; Tuvak steps down to the window, then turns
    this.crew.forEach((c, i) => { c.rotation.y = t > T.note + 0.5 + i * 0.2 ? Math.sin(t * 3 + i) * 0.15 + (i % 2 ? 0.5 : -0.5) * smooth((t - T.note - 0.5) / 1) : 0; });
    const walk = smooth((t - T.talk) / 4) * 2.4;
    this.tuvak.position.set(0, walk > 0.3 ? 0 : 0.3, 0.6 - walk);
    this.tuvak.rotation.y = t > T.who ? Math.sin((t - T.who) * 2.2) * 0.25 * Math.max(0, 1 - (t - T.who) / 3) : 0;
    // the torpedo: out of the Oath's bow, toward the Coalition flagship
    const tk = (t - T.ret - 1.4) / 2.6;
    this.torp.material.opacity = tk > 0 && tk < 1 ? 1 : 0;
    if (tk > 0 && tk < 1) {
      lerpV(V(0, 60, -1300).add(OATH), V(-1600, 500, -6200).add(OATH), tk * tk, this.torp.position);
      this.torpTrail.emit(this.torp.position, 40, new THREE.Color(0xffc080), t, 1.4);
    }
    if (t > T.ret + 4 && t < T.ret + 4.1) this.blasts.boom(V(-1600, 500, -6200).add(OATH), 1100);
    // Tender 9: Grokk in the hold, the battle shaking it
    this.holdLight.intensity = 6 + (Math.sin(t * 7) * Math.sin(t * 2.3) > 0.3 ? 30 : 0);
    this.grokk.rotation.y = Math.PI * 0.85 + Math.sin(t * 0.7) * 0.1;
    // faces: the Admiral as he speaks, everyone blinking
    animateCharacter(this.tuvak, shown, { talk: talking(SPEECH, 'tuvak', shown) }); animateCharacter(this.grokk, shown, { hands: 0 });
    for (const c of this.crew) animateFace(c, t);
    // the tow
    const u = t - T.tow;
    this.tender.group.position.copy(TOW).add(_v.set(0, 0, -u * 26)); this.tender.group.rotation.set(0, 0, Math.sin(t * 0.6) * 0.05);
    this.tender.flames.forEach((f, k) => { const bf = this.tender.baseFlame[k]; f.scale.set(bf, bf, bf * 5); });
    this.boats.forEach((bt, i) => {
      bt.m.position.copy(this.tender.group.position).add(_v.copy(bt.off).add(_s.set(Math.sin(t * 0.7 + i) * 3, Math.cos(t * 0.5 + i) * 2, 0)));
      bt.m.rotation.set(Math.sin(t * 0.4 + i) * 0.2, 0, Math.sin(t * 0.3 + i) * 0.3);
      this.linePos.set([this.tender.group.position.x, this.tender.group.position.y - 4, this.tender.group.position.z + 30, bt.m.position.x, bt.m.position.y, bt.m.position.z - 6], i * 6);
    });
    this.lines.geometry.attributes.position.needsUpdate = true;
    if (rand() < dt * 20) { this.wrecks.localToWorld(_w.set((rand() - 0.5) * 800, (rand() - 0.5) * 200, (rand() - 0.5) * 800)); this.fire.emit(_w, 30 + rand() * 40, new THREE.Color(0xff8a40), t, 2); }

    this.in.update(dt); this.out.update(dt); this.blasts.update(dt); this.fire.update(t, viewH); this.torpTrail.update(t, viewH);
    this.shake = Math.max(0, this.shake - dt * 1.5);
    this.updateCamera(t);
  }

  private updateCamera(t: number) {
    const cam = this.camera, look = _w;
    let scene: 'bridge' | 'out' | 'hold' | 'tow' = 'bridge';
    if (t < T.agreed) { // wide on the bridge: the admiral, the window, the line beyond
      const k = smooth(t / T.agreed); cam.position.copy(lerpV(V(-6.5, 3.6, 5.2), V(-4.2, 2.6, 4), k, _v)); look.set(0, 2.2, -6);
    } else if (t < T.note) { // the window: the Coalition line, the wing, waiting
      const k = smooth((t - T.agreed) / 4.6); cam.position.copy(lerpV(V(1.5, 1.8, 0), V(0.8, 1.9, -2.5), k, _v)); look.set(0, 2.4, -60);
    } else if (t < T.fire) { // the note: the speakers, the crew turning
      const k = smooth((t - T.note) / 4.6); cam.position.copy(lerpV(V(5.5, 2.2, 3.6), V(4.2, 2.5, 2.2), k, _v)); look.set(-2, 2.6, -2);
    } else if (t < T.who) { // the window: their guns, and ours, firing on their own
      const k = (t - T.fire) / 4.8; cam.position.set(-1.2 + k * 0.6, 2.0, -3.2); look.set(0, 1.4, -60);
    } else if (t < T.ret) { // Tuvak: pushing in on his face as he shouts
      const k = smooth((t - T.who) / 4.8); cam.position.copy(lerpV(V(0.5, 2.0, -4.4), V(0.2, 1.97, -2.95), k, _v)); look.set(0, 1.85 + 0.03 * k, -1.8); // his face, at Thraskan height
    } else if (t < T.tender) { // outside: the torpedo
      scene = 'out'; const k = smooth((t - T.ret) / 4.6);
      cam.position.copy(OATH).add(lerpV(V(900, 600, 3400), V(300, 800, 3800), k, _v)); look.copy(OATH).add(_s.set(-300 - k * 900, 150, -1600 - k * 2600));
    } else if (t < T.tow) { // the hold: 1,200 shells, none loaded
      scene = 'hold'; const k = smooth((t - T.tender) / 5);
      this.hold.localToWorld(cam.position.copy(lerpV(V(-1.8, 2.6, 6), V(-1.4, 2.2, 2.6), k, _v))); this.hold.localToWorld(look.set(0.4, 1.8, -4));
    } else { // the tow: lifeboats of both colours
      scene = 'tow'; const k = smooth((t - T.tow) / 9.6), p = this.tender.group.position;
      cam.position.copy(p).add(lerpV(V(160, 70, 60), V(220, 120, 260), k, _v)); look.copy(p).add(_s.set(0, 0, 90));
    }
    this.bridge.visible = scene === 'bridge'; this.hold.visible = scene === 'hold';
    if (this.shake > 0 && scene === 'bridge') cam.position.add(_s.set(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(this.shake * 0.3));
    cam.near = scene === 'bridge' || scene === 'hold' ? 0.1 : 2; cam.updateProjectionMatrix();
    cam.up.set(0, 1, 0); cam.lookAt(look);
  }

  dispose() { disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]); }
}
