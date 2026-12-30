import * as THREE from 'three';
import { Blasts, Particles } from './battle';
import { CORE_DIR } from './sky';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { SEAT_SCENES } from '../data/storyScenes';
import { storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { OGGO, animateCharacter, bakeFigure, character, crewLook, restPose, rigOf } from './characters';
import { Cues, PropKit, V, block, lampMats, lerpV, smooth, sprite, std, win } from './sceneKit';
import { LOST, arches, capCrate, chargedFace, firingBox, heading, lampString, mineRock, mineRockHead, shotKey, shotPage, tallyBoard } from './mineKit';
import { beltMaterials, oreBarge } from './ashfall';
import { lumpyRockGeometry } from './fragments';
import { comfort } from './comfort';

/**
 * The deep crews' Seat: "Shot 4,118". 06:11:00 on the deep level of Hollow Nine, a rock three systems from the Veil.
 * Oggo Blink has the key in his hand and eleven on the shift. One high note comes out of every radio cap on the face,
 * the key has not turned, and the whole face comes down. Nine lamps walk out of the dust. The licensing board asks who
 * fired it; he leaves the line blank.
 */

const S = SEAT_SCENES.deep;
const CLOCK = storyClock(S.beats ?? []);
const T = { crew: 5, key: 10, note: 15, run: 20, fall: 23.6, dust: 28, book: 33.4, tags: 39 };
/** the asteroid from outside, and the licensing board's desk: each somewhere else entirely */
const ROCK_AT = V(9000, 0, 0), DESK = V(0, -60, 0);
const Z0 = 18, Z1 = -22, W = 9, H = 4.6;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const DUST = [0x4a3c30, 0x3a2f27, 0x5a4a3a].map(c => new THREE.Color(c)), SPARK = new THREE.Color(0xffb060);

interface Hand { g: THREE.Group; p: THREE.Vector3; yaw: number; ph: number; lamp: THREE.Sprite; v: number }

export class DeepSeat implements CutscenePlayer {
  readonly ambience = 'interior' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.05, 60000);
  readonly length = S.length;
  onBlast: ((volume: number, big: boolean, flash?: number) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  onNote: ((s: 'node' | 'k7' | 'pulse' | 'great') => void) | null = null;
  time = 0;
  private st = 0;
  private rand = rng(4118);
  private cues = new Cues();
  private sun: THREE.DirectionalLight; private hemi: THREE.HemisphereLight;
  private rock: ReturnType<typeof mineRockHead>; private barge: THREE.Group;
  private mine = new THREE.Group(); private bulbs: ReturnType<typeof lampString>;
  private caps: { at: THREE.Vector3; halo: THREE.Sprite }[] = []; private capMat: THREE.MeshBasicMaterial;
  private oggo: THREE.Group; private box: ReturnType<typeof firingBox>; private key: THREE.Group;
  private crew: Hand[] = []; private walkers: { g: THREE.Group; lamp: THREE.Sprite; from: THREE.Vector3; to: THREE.Vector3; at: number }[] = [];
  private faceL: THREE.PointLight; private warm: THREE.PointLight[] = []; private tagL: THREE.PointLight;
  private chunks: THREE.InstancedMesh; private bits: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; s: number }[] = [];
  private dust: Particles; private sparks: Particles; private blasts: Blasts;
  private page: ReturnType<typeof shotPage>; private stamp: THREE.Group;
  private shake = 0; private fog = new THREE.FogExp2(0x1a1410, 0);

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, private quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', scene = this.scene, rand = this.rand;
    scene.background = sky; scene.fog = this.fog;
    this.hemi = new THREE.HemisphereLight(0xffd8b0, 0x2a1a10, 0.42); scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffc890, 2.6); sun.position.copy(CORE_DIR).add(V(0.4, 0.5, 0.9)).multiplyScalar(1000); scene.add(sun);
    // outside: the rock, its headworks lit, an ore barge standing off
    this.rock = mineRockHead(glow, env, 340, rng(4119), !low); this.rock.group.position.copy(ROCK_AT); this.rock.group.rotation.set(0.32, 0.5, -0.1); scene.add(this.rock.group);
    this.barge = oreBarge(150, beltMaterials(env), glow, rng(4120)); this.barge.position.copy(ROCK_AT).add(V(-330, 260, 260)); this.barge.rotation.y = 0.3; scene.add(this.barge);

    // the deep level: a heading, arches, lamps, the drilled face
    const m = this.mine; scene.add(m);
    const stone = mineRock(env, !low); m.add(heading(Z0, Z1, W, H, rng(4121), stone));
    const kit = new PropKit(), steel = std(0x6a625a, 0.55, 0.65), wood = std(0x6a4e34, 0.95, 0.03), duct = std(0xb09030, 0.8, 0.15), dark = std(0x1c1815, 0.8, 0.4), brass = std(0xb08a3a, 0.35, 0.8);
    arches(kit, Z0, Z1, W, H, 4, { steel, wood, duct });
    for (const x of [-0.62, 0.62]) kit.run(steel, V(x, 0.1, Z0), V(x, 0.1, Z1 + 5), 0.09); // the ore tub's rails
    for (let z = Z0; z > Z1 + 5; z -= 0.9) kit.box(wood, 1.7, 0.08, 0.2, 0, 0.04, z);
    const faceCaps = chargedFace(kit, Z1, W, dark, brass);
    // the drill rig, backed off the face
    kit.box(duct, 1.3, 0.8, 2.6, 3.1, 0.75, -14.5); kit.box(dark, 1.5, 0.5, 2.9, 3.1, 0.32, -14.5); kit.box(steel, 1.0, 0.9, 0.9, 3.1, 1.5, -13.7);
    for (const y of [1.4, 1.75]) { kit.run(steel, V(2.9, y, -15.6), V(2.4, y + 0.5, -17.6), 0.14, 8); kit.run(steel, V(2.4, y + 0.2, -16.8), V(2.4, y + 0.9, -18.6), 0.07, 8); }
    for (let i = 0; i < 40; i++) { const z = Z0 - rand() * 38, sd = rand() < 0.5 ? -1 : 1; kit.add(dark, lumpyRockGeometry(i), sd * (3.3 + rand() * 0.9), 0.05, z, rand() * 3, rand() * 3, 0, 0.1 + rand() * 0.22, 0.1 + rand() * 0.16, 0.1 + rand() * 0.22); }
    this.bulbs = lampString(m, glow, kit, dark, Array.from({ length: 10 }, (_, i) => V(-1.5 + (i % 2) * 0.2, H * 0.86, Z0 - 2 - i * 3.9)));
    m.add(kit.build());
    for (const [x, z, r, a, b] of [[-3.3, -13.2, 0.4, 'CAPS', 'TYPE 7 · 24'], [-3.4, -12.3, 0.2, 'CAPS', 'TYPE 7 · 24'], [-3.2, -12.7, 0.1, 'CORD', '200 M'], [3.4, -8.6, -0.5, 'WATER', 'LEVEL 9']] as const) {
      const c = capCrate(a, b); c.position.set(x, z === -12.7 ? 0.75 : 0.25, z); c.rotation.y = r + (x < 0 ? Math.PI / 2 - 0.4 : -Math.PI / 2 + 0.4); m.add(c);
    }
    // a light on every cap: amber while they wait
    this.capMat = lampMats(0xffb040)[0];
    const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 6), this.capMat, faceCaps.length); faceCaps.forEach((p, i) => leds.setMatrixAt(i, _m.makeTranslation(p.x, p.y, p.z))); m.add(leds);
    for (const p of faceCaps) { const halo = sprite(glow, 0xffb040, 0.22, 0.6); halo.position.copy(p); m.add(halo); this.caps.push({ at: p, halo }); }
    this.faceL = new THREE.PointLight(0xffb060, 9, 13, 1.5); this.faceL.position.set(0, 2.6, Z1 + 3.4); m.add(this.faceL);
    for (const [x, y, z, i] of [[-1.2, 3.5, -11.4, 26], [-1.4, 3.6, -2, 18]] as const) { const l = new THREE.PointLight(0xffc080, i, 13, 1.4); l.position.set(x, y, z); m.add(l); this.warm.push(l); }

    // Oggo at the firing box, the key in his hand
    this.box = firingBox(); this.box.group.position.set(0.62, 0, -13.1); this.box.group.rotation.y = Math.PI - 0.5; m.add(this.box.group);
    this.oggo = character(OGGO); m.add(this.oggo);
    const r = rigOf(this.oggo); this.key = shotKey(1.7); this.key.position.set(0.055, -0.33, 0.01); this.key.rotation.set(0, 0, Math.PI); r.elL.add(this.key);
    r.shL.rotation.x = 0.62; r.shL.rotation.z = -0.05; r.elL.rotation.x = 1.5; r.elL.rotation.z = 0.28; restPose(this.oggo);
    // his shift: at the face, packing the last holes; they run
    const nCrew = low ? 6 : 10;
    for (let i = 0; i < nCrew; i++) {
      const g = character({ ...crewLook('belt', rng(4200 + i), [0x8a4a2a, 0x6a5a3a, 0x7a3a2a][i % 3]), cap: 'hard', capColor: 0xe0b020, outfit: 'work' }, { scale: 0.95 + (i % 3) * 0.04 });
      const col = i % 5, p = V(-2.9 + col * 1.45 + (rand() - 0.5) * 0.4, 0, Z1 + 1.9 + Math.floor(i / 5) * 1.7 + rand() * 0.6), yaw = (rand() - 0.5) * 0.9 + (i > 4 ? 0.8 - (i % 3) : 0);
      const c = rigOf(g); if (i < 5) { c.shR.rotation.x = 1.7 + rand() * 0.6; c.elR.rotation.x = 0.5; if (i % 2) { c.shL.rotation.x = 1.4; c.elL.rotation.x = 0.7; } } restPose(g);
      g.position.copy(p); g.rotation.y = yaw; m.add(g);
      const lamp = sprite(glow, 0xfff0d0, 0.26, 0.9); m.add(lamp);
      this.crew.push({ g, p, yaw, ph: rand() * 6, lamp, v: 4.1 + rand() * 1.3 });
    }
    // the ones who come out of the dust, already grey with it
    for (let i = 0; i < 9; i++) {
      const src = character({ ...crewLook('belt', rng(4300 + i), 0x4a4038), cap: 'hard', capColor: 0x7a6a4a, outfit: 'work' }, { scale: 0.96 + (i % 3) * 0.03 });
      const c = rigOf(src); c.hipL.rotation.x = 0.3; c.hipR.rotation.x = -0.25; c.knR.rotation.x = -0.3; if (i % 4 === 1) { c.shR.rotation.x = 1.9; c.elR.rotation.x = 1.4; }
      src.updateMatrixWorld(true); const g = bakeFigure(src); m.add(g);
      const lamp = sprite(glow, 0xfff0d0, 0.9, 0); m.add(lamp);
      const x = -2.6 + (i % 5) * 1.25 + rand() * 0.4;
      this.walkers.push({ g, lamp, from: V(x, 0, -9 - rand() * 2), to: V(x * 0.9, 0, i < 6 ? 0.4 - (i % 3) * 1.3 : -1.2 + (i - 6) * 0.7), at: i < 6 ? T.dust - 3.6 + i * 0.35 : T.dust + 0.7 + (i - 6) * 1.25 });
    }
    // the way out: the tally board, two tags still on it, one lamp
    const board = tallyBoard(); board.position.set(-3.98, 1.72, -9.2); board.rotation.y = Math.PI / 2; m.add(board);
    const after = tallyBoard(LOST); after.position.set(-3.98, 1.72, 9); after.rotation.y = Math.PI / 2; m.add(after);
    m.add(block(0.12, 1.75, 3.2, std(0x3a2e26, 0.95, 0.05), -4.1, 1.7, -9.2), block(0.12, 1.75, 3.2, std(0x3a2e26, 0.95, 0.05), -4.1, 1.7, 9));
    this.tagL = new THREE.PointLight(0xffc890, 0, 7, 1.4); this.tagL.position.set(-2.3, 2.9, 8.2); m.add(this.tagL);
    // rock thrown off the face
    this.chunks = new THREE.InstancedMesh(lumpyRockGeometry(5), new THREE.MeshStandardMaterial({ color: 0x5a4a3e, roughness: 0.95, metalness: 0.03, flatShading: true }), low ? 60 : 150); this.chunks.frustumCulled = false; this.chunks.visible = false; m.add(this.chunks);
    for (let i = 0; i < this.chunks.count; i++) this.bits.push({ p: V((rand() - 0.5) * 7, 0.4 + rand() * 3.4, Z1 + 0.6 + rand() * 0.8), v: V((rand() - 0.5) * 6, 1 + rand() * 5, 6 + rand() * 15), r: new THREE.Euler(rand() * 6, rand() * 6, 0), s: 0.08 + rand() ** 3 * 0.6 });
    this.dust = new Particles(low ? 500 : 1400, glow, false, 1.6).drifting().maxScreen(0.9); m.add(this.dust.points);
    this.sparks = new Particles(low ? 200 : 500, glow, true, 0.2).drifting(); m.add(this.sparks.points);
    this.blasts = new Blasts(glow, 40); m.add(this.blasts.group);

    // the licensing board's desk: the shot book, open; a pen; a stamp
    const d = new THREE.Group(); d.position.copy(DESK); scene.add(d);
    const dk = new PropKit(), oak = std(0x4a3222, 0.78, 0.1), leather = std(0x2a1a14, 0.9, 0.05), paper = std(0xc8b890, 0.95, 0);
    dk.box(oak, 3.4, 0.1, 2, 0, -0.05, 0); dk.box(leather, 1.5, 0.03, 0.98, -0.28, 0.015, 0); dk.box(paper, 0.7, 0.03, 0.9, -0.66, 0.04, 0); dk.box(paper, 0.7, 0.03, 0.9, 0.08, 0.04, 0); // the book, both pages
    for (let i = 0; i < 9; i++) dk.box(std(0x5a4a3a, 1, 0), 0.5 - (i % 3) * 0.08, 0.002, 0.012, -0.68, 0.057, -0.34 + i * 0.08); // the page before, filled in
    dk.box(std(0x9a2018, 0.8, 0.1), 0.42, 0.03, 0.3, 0.98, 0.015, -0.46, 0, 0.3, 0); // an ink pad
    d.add(dk.build());
    this.page = shotPage(0.66, 0.84); this.page.s.mesh.rotation.x = -Math.PI / 2; this.page.s.mesh.position.set(0.08, 0.0565, 0); d.add(this.page.s.mesh);
    const pen = new PropKit(); pen.cyl(std(0x14100e, 0.3, 0.5), 0.012, 0.012, 0.3, 10, 0, 0, 0, 0, 0, Math.PI / 2); pen.cyl(brass, 0.012, 0.002, 0.05, 10, 0.17, 0, 0, 0, 0, Math.PI / 2); const pg = pen.build(); pg.position.set(0.32, 0.075, 0.28); pg.rotation.y = 0.5; d.add(pg);
    const k2 = shotKey(1); k2.position.set(0.62, 0.02, 0.2); k2.rotation.set(-Math.PI / 2, 0, 0.7); d.add(k2);
    this.stamp = new THREE.Group(); const sk = new PropKit(); sk.box(oak, 0.42, 0.05, 0.16, 0, 0.025, 0); sk.cyl(oak, 0.03, 0.045, 0.2, 12, 0, 0.15, 0); sk.add(oak, new THREE.SphereGeometry(0.05, 12, 10), 0, 0.27, 0); this.stamp.add(sk.build()); d.add(this.stamp);
    const lamp = new THREE.SpotLight(0xffe0b0, 11, 6, 0.62, 0.8, 1.3); lamp.position.set(-1.1, 2.3, -0.9); lamp.target.position.set(0.05, 0, 0); d.add(lamp, lamp.target);
    this.update(0, 800);
  }
  get done() { return this.time >= this.length; }

  update(dt: number, viewH: number) {
    const shown = (this.time += dt), t = CLOCK(shown), rand = this.rand; dt = t - this.st; this.st = t;
    this.cues.run(t, 'note', T.note, () => { this.onNote?.('node'); this.box.dial.lines([{ text: 'SAFE', size: 62, color: '#8aff7a', align: 'center', weight: 900 }, { text: 'KEY OUT', size: 24, color: '#ffb050', align: 'center' }], '#ff3a2a'); });
    for (const [i, at] of [0, 0.35, 0.8].entries()) this.cues.run(t, `fall${i}`, T.fall + at, () => { this.onBlast?.(1 - i * 0.2, i === 0, 0.6); this.shake = 1.3 - i * 0.2; for (let k = 0; k < 7; k++) this.blasts.boom(_v.set((rand() - 0.5) * 6, 0.8 + rand() * 2.6, Z1 + 0.9), 2.2 + rand() * 2); });
    this.cues.run(t, 'stamp', T.book + 2.0, () => this.onClang?.(0.55));

    // outside (its sun stays outside)
    this.sun.intensity = t < T.crew ? 3.4 : 0; this.hemi.intensity = t < T.crew ? 0.3 : t > T.fall && t < T.book ? 0.4 : 0.85;
    for (const l of this.rock.lights) l.s.material.opacity = l.rate ? (Math.sin(t * l.rate) > 0 ? 1 : 0.15) : 0.85;
    this.barge.position.x += dt * 9;

    // the caps: amber, waiting; the note, all of them red at once
    const note = t > T.note && t < T.fall, hot = note ? smooth((t - T.note) / 0.25) : 0, throb = note ? 0.75 + 0.25 * Math.sin((t - T.note) * (comfort.calm ? 9 : 26)) : 1, up = t < T.fall;
    this.capMat.color.setHex(hot > 0.5 ? 0xff2a1a : 0xffb040).multiplyScalar(hot > 0.5 ? 1.8 * throb : 1);
    this.caps.forEach((c, i) => { c.halo.visible = up; c.halo.material.color.setHex(hot > 0.5 ? 0xff2a1a : 0xffb040); c.halo.scale.setScalar(hot > 0.5 ? 0.62 * throb : 0.18 + (Math.sin(t * 1.6 + i) > 0.86 ? 0.1 : 0)); c.halo.material.opacity = hot > 0.5 ? 0.9 : 0.5; });
    this.faceL.color.setHex(hot > 0.5 ? 0xff3018 : t > T.fall ? 0xff8a40 : 0xffb060); this.faceL.intensity = hot > 0.5 ? 26 * throb : t > T.fall ? 120 * Math.max(0, 1 - (t - T.fall) / 1.6) * comfort.flash : 14;
    // the lamps go out from the face back, as the blast goes by
    this.bulbs.forEach(b => {
      const out = t > T.fall + 0.25 + (b.p.z - Z1) * 0.045 && b.p.z < 11, k = out ? 0 : 1;
      b.bulb.material.color.setHex(0xffc070).multiplyScalar(0.05 + 1.55 * k); b.halo.material.opacity = 0.5 * k;
    });
    this.warm.forEach((l, i) => { l.intensity = (i ? 18 : 26) * (t > T.fall + 0.6 + i * 0.5 ? 0 : 1); });
    this.tagL.intensity = t > T.dust ? 11 : 0;

    // his shift: packing, stopping dead at the note, then running
    const gone = t > T.dust - 1.2;
    this.crew.forEach((c, i) => {
      c.g.visible = c.lamp.visible = !gone && t > T.crew - 1; if (!c.g.visible) return;
      const go = Math.max(0, t - T.run - 0.35 - (i % 5) * 0.14), r = rigOf(c.g), turn = smooth((t - T.run - 0.2 - (i % 5) * 0.12) / 0.4);
      c.g.position.set(c.p.x * (1 - 0.35 * smooth(go / 2)), 0, c.p.z + go * c.v * 1.35); c.g.rotation.y = c.yaw + (Math.PI - c.yaw) * turn;
      if (turn < 0.05) animateCharacter(c.g, t + c.ph, note ? { look: [Math.sin(i * 2.3) * 0.7, 0.1] } : { body: 1 });
      else { // running, all out
        const a = (t + c.ph) * 11.5, sw = Math.sin(a); r.hipL.rotation.x = 0.35 + sw * 0.95; r.hipR.rotation.x = 0.35 - sw * 0.95; r.knL.rotation.x = -0.35 - Math.max(0, -Math.cos(a)) * 1.3; r.knR.rotation.x = -0.35 - Math.max(0, Math.cos(a)) * 1.3;
        r.shL.rotation.x = -sw * 0.9; r.shR.rotation.x = sw * 0.9; r.elL.rotation.x = r.elR.rotation.x = 1.5; r.spine.rotation.x = -0.28; c.g.position.y = Math.abs(Math.cos(a)) * 0.07;
      }
      r.head.getWorldPosition(_v); _w.set(-Math.sin(c.g.rotation.y), 0, -Math.cos(c.g.rotation.y)); c.lamp.position.copy(_v).addScaledVector(_w, 0.2); c.lamp.position.y += 0.17;
      c.lamp.material.opacity = 0.1 + 0.85 * smooth((_w.dot(_s.copy(this.camera.position).sub(_v).normalize()) + 0.1) / 0.6); // a lamp seen from behind is only its spill
    });

    // Oggo: at the box with the key; then roaring at them to run; at the count; and years of looking at two tags
    const o = this.oggo, r = rigOf(o);
    if (t < T.run) {
      o.position.set(0.18, 0, -12.6); o.rotation.y = -0.12;
      animateCharacter(o, shown, { talk: win(shown, 13.4, 19.3, 0.2, 0.3), gaze: note ? this.key.getWorldPosition(_s) : _s.set(0.4, 1.6, -17), hands: 0 });
    } else if (t < T.dust) {
      const run = Math.max(0, t - T.fall + 0.9); o.position.set(-0.5, 0, -12.2 + run * 3.6); o.rotation.y = Math.PI - 0.15 + (run > 0 ? 0 : Math.sin(t * 5) * 0.18);
      animateCharacter(o, shown, { talk: win(shown, 27.9, 31.8, 0.1, 0.3), look: [0, 0.05], hands: 0 });
      r.shR.rotation.x = 1.5 + Math.sin(t * 9) * 0.4; r.shR.rotation.z = 0.5; r.elR.rotation.x = 0.5; r.spine.rotation.x = -0.16; // waving them past
    } else if (t < T.book) {
      o.position.set(-1.15, 0, 5.4); o.rotation.y = -0.1; animateCharacter(o, shown, { look: [-0.12 + Math.sin(t * 0.9) * 0.2, 0], hands: 0 });
      const n = Math.min(1, Math.max(0, ((t - T.dust) % 1.25) / 0.5)); r.shR.rotation.x = 0.95 + 0.12 * Math.sin(n * Math.PI); r.elR.rotation.x = 0.75; // counting them out
    } else {
      o.position.set(-2.35, 0, 9.05); o.rotation.y = -Math.PI / 2 + 0.12; animateCharacter(o, shown, { gaze: this.key.getWorldPosition(_s), hands: 0 });
    }

    // the dust: rolled down the heading, then hanging
    if (t > T.fall + 0.35 && t < T.dust - 0.6 && dt > 0) for (let i = 0; i < (this.quality === 'low' ? 5 : 12); i++) {
      const e0 = t - T.fall - 0.35, front = Math.min(24, e0 * e0 * 3.2); _v.set((rand() - 0.5) * 7, 0.2 + rand() * 3.6, Z1 + 0.6 + rand() * front); this.dust.emit(_v, 1.4 + rand() * 2.2, DUST[i % 3], t, 2.2 + rand() * 2, _w.set((rand() - 0.5) * 1.2, 0.4, 3 + rand() * 5));
      if (i % 3 === 0) this.sparks.emit(_v, 0.05 + rand() * 0.07, SPARK, t, 0.8, _w.set((rand() - 0.5) * 7, rand() * 5, 8 + rand() * 9));
    }
    if (t > T.dust && t < T.book && dt > 0 && rand() < dt * 16) this.dust.emit(_v.set((rand() - 0.5) * 7, 0.3 + rand() * 3, -10 + rand() * 12), 2.6, DUST[1], t, 3.4, _w.set(0, 0.1, 0.5));
    this.dust.update(t, viewH, dt); this.sparks.update(t, viewH, dt); this.blasts.update(dt);
    this.fog.density = t > T.fall + 0.6 && t < T.book ? 0.11 * smooth((t - T.fall - 0.6) / 1.6) : 0;
    const e = t - T.fall; this.chunks.visible = e > 0 && t < T.dust;
    if (this.chunks.visible) { this.bits.forEach((b, i) => {
      const y = Math.max(0.05, b.p.y + b.v.y * e - 4.9 * e * e), z = b.p.z + b.v.z * Math.min(e, 1.8); _q.setFromEuler(_e.set(b.r.x + e * 7, b.r.y + e * 5, 0)); this.chunks.setMatrixAt(i, _m.compose(_v.set(b.p.x + b.v.x * e, y, z), _q, _w.setScalar(b.s)));
    }); this.chunks.instanceMatrix.needsUpdate = true; }

    // nine lamps, coming out of it
    this.walkers.forEach((w, i) => {
      const on = t > T.dust - 0.1 && t < T.book; w.g.visible = w.lamp.visible = on; if (!on) return;
      const k = smooth((t - w.at) / 3.4), a = t * 3.4 + i; lerpV(w.from, w.to, k, w.g.position); w.g.position.y = (1 - k) * 0.03 * Math.abs(Math.sin(a)); w.g.rotation.set(0, Math.PI, Math.sin(a) * 0.05 * (1 - k));
      w.lamp.position.copy(w.g.position).add(_v.set(0, 1.76, 0.34)); w.lamp.scale.setScalar(0.34 + (1 - k) * 0.5); w.lamp.material.opacity = 0.95 * smooth((t - w.at) / 1.4);
    });

    // the desk: the stamp comes down on it, and goes; the last line stays blank
    const q = t - T.book, down = q < 2 ? smooth((q - 1.6) / 0.4) : 1 - smooth((q - 2.35) / 0.7);
    this.stamp.position.set(0.16 + (1 - down) * 0.5, 0.06 + (1 - down) * 0.55, -0.0 + (1 - down) * -0.35); this.stamp.rotation.y = 0.16;
    this.page.draw({ by: 0, clear: false, stamp: q > 2.0 });
    this.shake = Math.max(0, this.shake - dt * 0.55);
    this.updateCamera(t);
  }

  private updateCamera(t: number) {
    const cam = this.camera, look = _w; let near = 0.05, fov = 46;
    if (t < T.crew) { // the rock, its headworks lit
      const k = smooth(t / T.crew); near = 2; fov = 40; cam.position.copy(ROCK_AT).add(lerpV(V(-260, 420, 700), V(-130, 372, 520), k, _v)); look.copy(ROCK_AT).add(_s.set(20, 262, 40));
    } else if (t < T.key) { // eleven tallies; then past the board to the eleven lamps they belong to
      const k = (t - T.crew) / (T.key - T.crew), pan = smooth((k - 0.34) / 0.5); fov = 44;
      lerpV(V(-2.05, 1.72, -9.0), V(-1.5, 1.78, -9.4), k, cam.position); look.set(-4, 1.72, -9.2).lerp(_s.set(0.3, 1.45, -19), pan);
    } else if (t < T.note) { // Oggo and the key
      const k = smooth((t - T.key) / 5); fov = 33; lerpV(V(0.75, 1.62, -14.75), V(0.52, 1.6, -14.45), k, cam.position); look.set(0.16, 1.47, -12.6);
    } else if (t < T.note + 2.5) { // every cap on the face, red at once
      const k = smooth((t - T.note) / 2.5); fov = 42; lerpV(V(1.5, 1.35, -15.2), V(1.2, 1.4, -15.8), k, cam.position); look.set(-0.5, 1.9, Z1);
    } else if (t < T.run) { // and the key, in his hand
      const k = smooth((t - T.note - 2.5) / 2.5); fov = 26; this.key.getWorldPosition(_s); cam.position.copy(_s).add(lerpV(V(0.5, 0.2, -1.15), V(0.36, 0.16, -0.95), k, _v)); look.copy(_s).add(_v.set(-0.05, 0.1, 0));
    } else if (t < T.fall) { // run
      const k = smooth((t - T.run) / 3.6); fov = 50; lerpV(V(1.3, 1.05, -8.0), V(1.1, 1.0, -7.4), k, cam.position); look.set(-0.4, 1.45, -14);
    } else if (t < T.dust) { // the face comes down
      const k = smooth((t - T.fall) / 4.4); fov = 52; lerpV(V(0.8, 1.5, -5.5), V(0.6, 1.45, -2.6), k, cam.position); look.set(0, 1.9, Z1);
    } else if (t < T.book) { // counting lamps
      const k = smooth((t - T.dust) / 5.4); fov = 40; lerpV(V(0.55, 1.72, 7.6), V(0.35, 1.68, 6.9), k, cam.position); look.set(-0.45, 1.5, -4);
    } else if (t < T.tags) { // the line he will not fill in
      const k = smooth((t - T.book) / 5.6); fov = 36; cam.position.copy(DESK).add(lerpV(V(-0.42, 1.25, 1.15), V(0.06, 0.62, 0.62), k, _v)); look.copy(DESK).add(lerpV(V(0.02, 0, -0.02), V(0.1, 0.03, 0.2), k, _s));
    } else { // the key, and two tags nobody took down
      const k = smooth((t - T.tags) / 6.2); fov = 34; lerpV(V(-0.7, 1.72, 9.75), V(-0.98, 1.66, 9.55), k, cam.position); look.set(-2.6, 1.5, 9.02);
    }
    if (this.shake > 0 && t < T.book) cam.position.add(_s.set(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(this.shake * 0.22));
    cam.near = near; cam.fov = fov; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.lookAt(look);
  }

  dispose() { disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]); }
}
