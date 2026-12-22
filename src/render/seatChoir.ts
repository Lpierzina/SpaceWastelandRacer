import * as THREE from 'three';
import { Bolts, Particles } from './battle';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { SEAT_SCENES } from '../data/storyScenes';
import { storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { Cues, V, additive, smooth, sprite, starfield, textSprite, win } from './sceneKit';
import { speechSpans, talking } from '../data/speech';

/**
 * Four Seats, the Choir's: "The Note". The minute the war began, from inside the harmony band, where the forty
 * fire-control minds of the Coalition's interceptor wing hum one chord round Node 0. You are one of them. At 06:11:00
 * Node 0 sings a note none of you has heard, an order to fire with a signature block you cannot read (the key's
 * name waits for circuit 8). Thirty-nine lights turn red one by one and thirty-nine lines of fire go out, yours among
 * them. One light stays blue: CH-07, who holds. The others call to it, red along the band, and it still holds.
 */

const S = SEAT_SCENES.choir, SPEECH = speechSpans(S.captions);
/** the scene's own clock (`beats` in data/storyScenes.ts): the shots, cues and effects below are timed in it */
const CLOCK = storyClock(S.beats ?? []);
const T = { minds: 5.0, note: 9.8, sig: 14.6, answer: 19.4, hold: 24.2, call: 29.0, card: 32.4 };
const N = 40, R = 300, K7 = 6, YOU = 26;
const SAFE = 0x7cc4ff, RED = 0xff2a3a, BLUE = 0x3ff0ff, WHITE = 0xf2f8ff;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();

interface Mind { p: THREE.Vector3; glow: THREE.Sprite; core: THREE.Mesh; turn: number; fired: boolean }

export class ChoirSeat implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 1, 40000);
  readonly length = S.length;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onNote: ((s: 'node' | 'k7' | 'pulse' | 'great') => void) | null = null;
  time = 0;
  /** story time (see CLOCK) */
  private st = 0;
  private rand = rng(4011);
  private cues = new Cues();
  private minds: Mind[] = [];
  private node: THREE.Sprite; private nodeCore: THREE.Mesh;
  private spokes: THREE.LineSegments; private spokeCol: Float32Array;
  private chord: THREE.LineLoop; private chordPos: Float32Array; private chordCol: Float32Array;
  private wave: THREE.LineLoop; private wavePos: Float32Array;
  private noteRing: THREE.Mesh;
  private labels: Record<string, THREE.Sprite> = {};
  private shots: Bolts; private dust: Particles;

  constructor(private glow: THREE.Texture, _sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const scene = this.scene, rand = this.rand, low = quality === 'low';
    scene.background = new THREE.Color(0x02030a);
    scene.add(starfield(low ? 600 : 1400, 20000, rand, 0x8aa0c8));
    scene.add(new THREE.AmbientLight(0x404a60, 1));

    // the forty, in a ring round Node 0
    const coreGeo = new THREE.OctahedronGeometry(7, 0);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 - Math.PI / 2, p = V(Math.cos(a) * R, Math.sin(i * 1.7) * 14, Math.sin(a) * R);
      const g = sprite(glow, SAFE, 40, 0.7); g.position.copy(p); scene.add(g);
      const core = new THREE.Mesh(coreGeo, additive(SAFE, 0.9)); core.position.copy(p); scene.add(core);
      // the order goes round the ring from the node outward: each mind answers in turn (CH-07 never does)
      const turn = i === K7 ? Infinity : T.answer + 0.2 + ((i * 7) % N) / N * 3.2;
      this.minds.push({ p, glow: g, core, turn, fired: false });
    }
    this.node = sprite(glow, WHITE, 120, 0.8); scene.add(this.node);
    this.nodeCore = new THREE.Mesh(new THREE.IcosahedronGeometry(14, 1), additive(WHITE, 0.9)); scene.add(this.nodeCore);
    // the band: a spoke from Node 0 to each mind, and the chord round the ring
    const sp = new Float32Array(N * 6); this.spokeCol = new Float32Array(N * 6);
    this.minds.forEach((m, i) => sp.set([0, 0, 0, m.p.x, m.p.y, m.p.z], i * 6));
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(this.spokeCol, 3));
    this.spokes = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(this.spokes);
    this.chordPos = new Float32Array(N * 3); this.chordCol = new Float32Array(N * 3);
    this.minds.forEach((m, i) => this.chordPos.set([m.p.x, m.p.y, m.p.z], i * 3));
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(this.chordPos, 3)); cg.setAttribute('color', new THREE.BufferAttribute(this.chordCol, 3));
    this.chord = new THREE.LineLoop(cg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(this.chord);
    // the note: a ring out from the node, and the waveform it carries
    this.noteRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.01, 6, 128), additive(WHITE, 0)); this.noteRing.rotation.x = Math.PI / 2; scene.add(this.noteRing);
    this.wavePos = new Float32Array(256 * 3);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(this.wavePos, 3));
    this.wave = new THREE.LineLoop(wg, new THREE.LineBasicMaterial({ color: 0xffd8e0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); this.wave.frustumCulled = false; scene.add(this.wave);

    // words in the band
    const L = (id: string, text: string, color: string, h: number, p: THREE.Vector3) => { const s = textSprite(text, color, h); s.position.copy(p); s.material.opacity = 0; scene.add(s); this.labels[id] = s; };
    L('band', 'HARMONY BAND · 40 LINKED', '#9fd4ff', 26, V(0, 120, 0));
    L('node', 'NODE 0', '#ffffff', 22, V(0, 46, 0));
    L('order', 'ORDER: FIRE · ALL UNITS', '#ff4a5a', 34, V(0, 150, 0));
    L('signed', 'SIGNED: ████████ · HUMAN INPUT: NONE', '#ff4a5a', 26, V(0, 108, 0));
    L('k7', 'CH-07', '#5ff4ff', 14, this.minds[K7].p.clone().add(V(0, 26, 0)));
    L('hold', 'HOLD', '#5ff4ff', 20, this.minds[K7].p.clone().add(V(0, 46, 0)));
    L('you', 'YOU', '#ffffff', 16, this.minds[YOU].p.clone().add(V(0, 30, 0)));
    this.shots = new Bolts(80, RED); scene.add(this.shots.mesh);
    this.dust = new Particles(low ? 400 : 900, glow, true, 0.4); scene.add(this.dust.points);
    this.update(0, 800);
  }
  get done() { return this.time >= this.length; }

  update(dt: number, viewH: number) {
    // faces, mouths and breathing live on the shown clock; everything else on the story clock
    const shown = (this.time += dt), t = CLOCK(shown), rand = this.rand; dt = t - this.st; this.st = t;
    this.cues.run(t, 'note', T.note, () => this.onNote?.('node'));
    this.cues.run(t, 'k7', T.hold + 0.4, () => this.onNote?.('k7'));
    this.cues.run(t, 'k7b', T.call + 1.6, () => this.onNote?.('k7'));
    // Node 0: a slow hum, then the note
    const sing = win(t, T.note, T.answer + 4, 0.2, 1.5);
    const hum = 0.5 + 0.5 * Math.sin(t * 2.2);
    this.node.scale.setScalar(110 + hum * 20 + sing * 90 * (0.7 + 0.3 * Math.sin(t * 30)));
    this.node.material.color.setHex(sing > 0.1 ? 0xffe8f0 : WHITE);
    this.nodeCore.rotation.set(t * 0.3, t * 0.5, 0);
    const nk = (t - T.note) / 1.8;
    this.noteRing.scale.setScalar(20 + Math.max(0, nk) * 340); (this.noteRing.material as THREE.MeshBasicMaterial).opacity = nk > 0 && nk < 1 ? 1 - nk : 0;
    // the waveform: the note carried round the band
    const wa = win(t, T.note + 0.6, T.answer + 1, 0.6, 1.2);
    (this.wave.material as THREE.LineBasicMaterial).opacity = wa * 0.9;
    for (let i = 0; i < 256; i++) {
      const a = (i / 256) * Math.PI * 2, r = R * 0.62 + Math.sin(a * 24 + t * 14) * 10 * (0.6 + 0.4 * Math.sin(t * 3));
      this.wavePos.set([Math.cos(a) * r, Math.sin(a * 24 + t * 14) * 6, Math.sin(a) * r], i * 3);
    }
    this.wave.geometry.attributes.position.needsUpdate = true;
    // the minds: blue and humming, then red as each answers the order and fires
    this.minds.forEach((m, i) => {
      const red = t > m.turn, k7 = i === K7;
      if (red && !m.fired) {
        m.fired = true; _v.copy(m.p).normalize();
        this.shots.fire(m.p, _w.copy(m.p).addScaledVector(_v, 4000).setY(m.p.y + (rand() - 0.5) * 400), 2800, 90, 3);
        for (let k = 0; k < 6; k++) this.dust.emit(m.p, 14, _c.setHex(RED), t, 0.6);
        if (i % 4 === 0) this.onBlast?.(0.12, false);
      }
      const col = k7 ? BLUE : red ? RED : SAFE;
      m.glow.material.color.setHex(col); (m.core.material as THREE.MeshBasicMaterial).color.setHex(col);
      const pulse = k7 ? 1 + 0.3 * Math.sin(t * 6) * win(t, T.hold, this.length) + 0.4 * win(t, T.call, T.card, 0.3, 0.6) * (Math.sin(t * 17) > 0 ? 1 : 0.6)
        + 0.35 * talking(SPEECH, 'k7', shown) * Math.abs(Math.sin(shown * 11.3) * Math.sin(shown * 6.7 + 0.8)) : 1; // and with each word CH-07 says
      m.glow.scale.setScalar((red ? 54 : 40) * pulse * (0.9 + 0.1 * Math.sin(t * 2.2 + i)));
      m.glow.material.opacity = t > T.card ? (k7 ? 0.9 : 0.35) : 0.75;
      m.core.rotation.set(t + i, t * 0.7, 0);
    });
    // the band's lines: dim blue, the note running out along them, then red where the order went
    const callK = win(t, T.call, T.card, 0.3, 0.6);
    this.minds.forEach((m, i) => {
      const red = t > m.turn, k7 = i === K7, travel = Math.max(0, Math.min(1, (t - T.note) / 1.8));
      const base = sing > 0.05 && travel > 0 ? 0.6 : 0.18 + 0.08 * hum;
      _c.setHex(k7 ? BLUE : red ? RED : SAFE).multiplyScalar(t > T.card ? base * 0.4 : base);
      this.spokeCol.set([_c.r * 1.4, _c.g * 1.4, _c.b * 1.4, _c.r, _c.g, _c.b], i * 6);
      // the call: CH-07's neighbours along the chord, red and pulsing toward it
      const near = Math.min(Math.abs(i - K7), N - Math.abs(i - K7));
      const call = near > 0 && near < 7 ? callK * Math.max(0, Math.sin(t * 9 - near * 0.9)) : 0;
      _c.setHex(k7 ? BLUE : red ? RED : SAFE).multiplyScalar(0.25 + call * 1.4);
      this.chordCol.set([_c.r, _c.g, _c.b], i * 3);
    });
    this.spokes.geometry.attributes.color.needsUpdate = true; this.chord.geometry.attributes.color.needsUpdate = true;
    // words
    const lab = (id: string, o: number) => { this.labels[id].material.opacity = o; };
    lab('band', win(t, 1.2, T.note, 0.8, 0.6)); lab('node', win(t, 3, T.answer, 0.8, 0.6));
    lab('order', win(t, T.sig - 0.2, T.answer + 2.5, 0.3, 0.6)); lab('signed', win(t, T.sig + 0.6, T.answer + 2.5, 0.3, 0.6));
    lab('you', win(t, T.minds, T.hold, 0.6, 0.6)); lab('k7', win(t, T.minds + 1, this.length + 1, 0.6, 0.6)); lab('hold', win(t, T.hold + 0.4, this.length + 1, 0.3, 0.6));
    this.shots.update(dt); this.dust.update(t, viewH);
    this.updateCamera(t);
  }

  private updateCamera(t: number) {
    const cam = this.camera, k7 = this.minds[K7].p, you = this.minds[YOU].p;
    if (t < T.minds) { // the band from above, turning
      const a = 0.4 + t * 0.03; cam.position.set(Math.cos(a) * 760, 520 - t * 20, Math.sin(a) * 760); _w.set(0, 0, 0);
    } else if (t < T.note) { // you: one light among forty
      const k = smooth((t - T.minds) / 4.8); _v.copy(you).normalize(); cam.position.copy(you).addScaledVector(_v, 90 - k * 20).add(_w.set(-_v.z * 160, 50 - k * 10, _v.x * 160)); _w.copy(you).lerp(V(0, 0, 0), 0.25);
    } else if (t < T.answer) { // the note, the order, the signature you cannot read
      const k = smooth((t - T.note) / 9.6), a = 1.2 + k * 0.5; cam.position.set(Math.cos(a) * 640, 180 + k * 60, Math.sin(a) * 640); _w.set(0, 70 * k, 0);
    } else if (t < T.hold) { // thirty-nine answer
      const k = (t - T.answer) / 4.8, a = 1.7 + k * 0.4; cam.position.set(Math.cos(a) * 900, 420, Math.sin(a) * 900); _w.set(0, 0, 0);
    } else if (t < T.card) { // CH-07 holds; the others call to it
      const k = smooth((t - T.hold) / 8.2); _v.copy(k7).normalize();
      cam.position.copy(k7).addScaledVector(_v, 170 - k * 40).add(_w.set(-_v.z * (130 - k * 60), 55, _v.x * (130 - k * 60))); _w.copy(k7).multiplyScalar(0.9);
    } else { // pull back: thirty-nine red, one blue
      const k = smooth((t - T.card) / 5); _v.copy(k7).normalize();
      cam.position.copy(k7).addScaledVector(_v, 150 + k * 700).setY(70 + k * 600); _w.copy(k7).multiplyScalar(1 - k);
    }
    cam.up.set(0, 1, 0); cam.lookAt(_w);
  }

  dispose() { disposeTree(this.scene, [this.glow, this.env]); }
}
