import * as THREE from 'three';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { buildShip } from './shipMesh';
import { FACTIONS, type FactionId } from '../data/factions';
import type { ShipKind } from '../data/racers';
import type { Caption } from '../data/cutsceneScript';
import type { CutscenePlayer } from './cutscene';
import { GROKK, K7, NYLA, VEX, animateCharacter, character, crewLook, look, rigOf } from './characters';
import { Cues, PropKit, SCREEN_LEVEL, Screen, V, additive, block, greebles, lerpV, room, seams, smooth, sprite, starfield, std, win } from './sceneKit';
import { beltWorkshop, controlAssembly, engineeringBay, flightDeck, lampShade, lampsFor, type Lamps } from './mentorRooms';
import { comfort } from './comfort';

/**
 * The debrief: after you claim circuits 1 to 9, your mentor talks you through what you brought back, in their own place
 * (data/mentorScenes.ts has the words). Five shots: the place, the mentor (the first line), the mentor in their place from
 * another side, still talking to you (the second), the thing they keep your logs on (the third), and a close one for the
 * look ahead (the fourth).
 *
 * - Belt: Ring 9's union hall after hours. Vex pins every log on the noticeboard; the Scrap Comet is in the bay; Pip on a crate.
 * - Coalition: Hangar 3, Corvane Station. Nyla beside her Pink Phantom, the ocean world in the hangar mouth; she tapes every
 *   page to the inside of her locker door.
 * - Thrask: the Clan Marr yards on Thrask Minor. The Iron Hauler up on blocks, cousins at work, thunder; a tow tag on the
 *   yard chain for every circuit.
 * - Choir: the harmony band, where the forty once sang. A ring of forty lights in the dark; one more turns blue each time.
 *
 * In every place the newest log arrives (pinned, taped, hung, lit) in the third shot.
 */

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const lerpA = (a: number, b: number, k: number) => a + (b - a) * k;

interface Shot { a: THREE.Vector3; b: THREE.Vector3; /** a point, or how far below the mentor's eyes to aim */ look: THREE.Vector3 | number }
interface Place {
  mentor: THREE.Group;
  /** what the mentor is looking at while busy */
  busy: THREE.Vector3;
  /** the place, the mentor, the mentor from another side, the logs, close */
  shots: [Shot, Shot, Shot, Shot, Shot];
  /** others in the place whose faces live */
  others: THREE.Group[];
  update(t: number, dt: number): void;
  /** the newest log arrives */
  reveal(): void;
  ambience: 'space' | 'interior';
}
interface Ctx {
  scene: THREE.Scene; glow: THREE.Texture; sky: THREE.Texture | null; env: THREE.Texture; rand: () => number; low: boolean; lamps: Lamps;
  /** how many circuits are claimed, this one included */ n: number;
  /** log titles, c1 up to this one */ titles: string[];
  ms: MentorScene;
}

export class MentorScene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 20000);
  readonly length: number;
  readonly ambience: 'space' | 'interior';
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  onNote: ((s: 'node' | 'k7' | 'pulse' | 'great') => void) | null = null;
  time = 0;
  private p: Place;
  private cues = new Cues();
  /** shot starts: the place, the mentor (line 1), the other side (line 2), the logs (line 3), close (line 4) */
  private cuts: number[];
  private lines: Caption[];
  private yaw: [number, number];

  constructor(private glow: THREE.Texture, sky: THREE.Texture | null, private env: THREE.Texture, quality: 'low' | 'medium' | 'high',
    faction: FactionId, circuit: number, caps: Caption[], length: number) {
    this.length = length;
    this.lines = caps.filter(c => !c.big);
    const at = (i: number, d: number) => (this.lines[i]?.t0 ?? d) - 0.25;
    this.cuts = [0, at(0, 4.4), at(1, 10), at(2, 16), at(3, 22)];
    const f = FACTIONS.find(x => x.id === faction)!;
    const titles = Array.from({ length: circuit }, (_, i) => f.circuits[`c${i + 1}`]?.log.title ?? '');
    const ctx: Ctx = { scene: this.scene, glow, sky, env, rand: rng(9000 + circuit * 17), low: quality === 'low', lamps: lampsFor(quality), n: circuit, titles, ms: this };
    this.p = faction === 'coalition' ? hangar3(ctx) : faction === 'thrask' ? yards(ctx) : faction === 'choir' ? band(ctx) : unionHall(ctx);
    this.ambience = this.p.ambience;
    // the mentor faces their work, then turns (the short way round) to where you stand in the second shot
    const at0 = this.p.mentor.position, face = (to: THREE.Vector3) => Math.atan2(-(to.x - at0.x), -(to.z - at0.z));
    const y0 = face(this.p.busy); let y1 = face(this.p.shots[1].b);
    while (y1 - y0 > Math.PI) y1 -= Math.PI * 2; while (y0 - y1 > Math.PI) y1 += Math.PI * 2;
    this.yaw = [y0, y1];
    this.update(0, 800);
  }
  get done() { return this.time >= this.length; }

  /** 0..1: how hard the mentor is talking at t (each line, eased in and out) */
  private talk(t: number) { let k = 0; for (const l of this.lines) k = Math.max(k, win(t, l.t0 + 0.1, l.t1 - 0.2, 0.25, 0.3)); return k; }

  update(dt: number, _viewH: number) {
    const t = (this.time += dt), p = this.p, cam = this.camera;
    this.cues.run(t, 'reveal', this.cuts[3] + 1.0, () => p.reveal());
    p.update(t, dt);
    // the mentor: busy, then turned to you
    const talk = this.talk(t), turn = smooth((t - this.cuts[1] + 1.4) / 1.3);
    p.mentor.rotation.y = lerpA(this.yaw[0], this.yaw[1], turn);
    for (const o of p.others) animateCharacter(o, t + 7, { body: 0 }); // (their scenes pose them: the face alone)
    // the shot
    let i = 0; while (i < 4 && t >= this.cuts[i + 1]) i++;
    const s = p.shots[i], end = i < 4 ? this.cuts[i + 1] : this.length;
    lerpV(s.a, s.b, smooth((t - this.cuts[i]) / Math.max(0.5, end - this.cuts[i])), cam.position);
    rigOf(p.mentor).head.getWorldPosition(_v);
    if (typeof s.look === 'number') _w.set(_v.x, _v.y + 0.06 - s.look, _v.z); else _w.copy(s.look);
    cam.near = 0.05; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.lookAt(_w);
    // the mentor breathes, talks with their hands in their own manner, and looks at what they're doing, then at you
    // (from the other side, still at you: where the camera stood for the first line)
    animateCharacter(p.mentor, t, { talk, gaze: t < this.cuts[1] - 1.4 || i === 3 ? p.busy : i === 2 ? p.shots[1].b : cam.position });
  }
  dispose() { disposeTree(this.scene, [this.glow, this.env]); }
}

/** a race ship parked: engines cold, `len` long, its belly on y = 0 */
function parked(kind: ShipKind, glow: THREE.Texture, env: THREE.Texture, len: number, engines = false) {
  const m = buildShip(kind, glow, env);
  if (!engines) { for (const f of m.flames) f.visible = false; for (const s of m.glows) s.visible = false; }
  // nav lights sized for a ship at racing distance are blobs this close, and the lit trim blooms; a cold engine's throat is dark
  m.lit.color.multiplyScalar(engines ? 0.6 : 0.3);
  const box = new THREE.Box3().setFromObject(m.group), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const k = len / Math.max(sz.x, sz.z, 1e-3);
  m.group.traverse(o => {
    if (o instanceof THREE.Sprite && !m.glows.includes(o)) o.scale.setScalar(0.22 / k); // about a hand across
    const mat = (o as THREE.Mesh).material;
    if (!engines && mat instanceof THREE.MeshBasicMaterial && !mat.toneMapped && (o as THREE.Mesh).geometry?.type === 'CircleGeometry') mat.color.multiplyScalar(0.12);
    // a mirror-smooth canopy catches the hangar lights in a pinpoint the bloom turns into a flare; a little haze on it
    if (mat instanceof THREE.MeshStandardMaterial && mat.roughness < 0.2) { mat.roughness = 0.4; mat.envMapIntensity *= 0.5; }
  });
  m.group.position.set(-c.x, -box.min.y, -c.z);
  const holder = new THREE.Group(); holder.add(m.group); holder.scale.setScalar(k);
  return holder;
}

/** a log as each people keeps it: a card, a page, a tag; `n` its circuit, `title` the log's */
function logCard(w: number, h: number, n: number, title: string, bg: string, ink: string, accent: string, px = 256) {
  const s = new Screen(w, h, bg, px);
  const [a, b] = title.split(' · ');
  s.lines([{ text: `C${String(n).padStart(2, '0')}`, size: Math.round(px * 0.17), color: accent, weight: 900 }, { text: a ?? '', size: Math.round(px * 0.1), color: ink, weight: 800 },
    { text: b ?? '', size: Math.round(px * 0.085), color: ink, weight: 600 }]);
  (s.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.62);
  return s;
}

// ---------------------------------------------------------------- the Belt: Ring 9, the union hall, after hours
function unionHall({ scene, glow, env, rand, low, lamps, n, titles, ms }: Ctx): Place {
  scene.background = new THREE.Color(0x0a0604);
  const g = new THREE.Group(); scene.add(g);
  g.add(room(18, 6.5, 18, std(0x4a3426, 0.9, 0.2)));
  scene.add(new THREE.HemisphereLight(0xffc89a, 0x2a1a10, 0.85));
  for (const [x, z] of [[-5, 3], [4, 3], [5, -4], [-1, -5]]) { const l = new THREE.PointLight(0xffa050, 6, 12, 1.4); l.position.set(x, 5.9, z); g.add(l); g.add(sprite(glow, 0xffb060, 0.6, 0.7).translateX(x).translateY(5.98).translateZ(z)); lampShade(g, x, z); }
  const banner = new Screen(7, 0.62, '#2a1008', 512); banner.lines([{ text: 'RING 9 LOCAL · ASHFALL HAULERS & SCRAPPERS', size: 30, color: '#ffb050', align: 'center' }]);
  banner.mesh.position.set(-1.6, 5.7, -8.92); g.add(banner.mesh);
  // the big screen, dark after hours but for the union's standing notice
  const big = new Screen(4.6, 2.2, '#03060a', 512);
  big.lines([{ text: 'LOCAL 9 · NOTICE', size: 30, color: '#ffb050' }, { text: 'NO CREW CUTS A HULL', size: 40, color: '#ffffff' }, { text: 'AT THE VEIL UNTIL', size: 40, color: '#ffffff' }, { text: 'THE FLEET PAYS ITS HURT.', size: 40, color: '#ff8a5a' }], '#ffb050');
  big.mesh.position.set(-8.92, 3.6, -2.5); big.mesh.rotation.y = Math.PI / 2; g.add(big.mesh);
  // benches, empty now
  const bench = std(0x3a2a20, 1, 0);
  for (let i = 0; i < 4; i++) g.add(block(4.2, 0.42, 0.5, bench, -4.6, 0.21, 2.2 + i * 1.4));
  // the noticeboard: a card for every log you bring back
  g.add(block(4.4, 2.8, 0.08, std(0x8a6440, 1, 0), -1.6, 2.15, -8.9));
  const head = new Screen(3.2, 0.36, '#e8dcc0', 512); head.lines([{ text: 'WHAT THE VEIL SAYS · BROUGHT IN', size: 34, color: '#7a1a10', align: 'center', weight: 900 }]);
  (head.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.55); head.mesh.position.set(-1.6, 3.25, -8.84); head.mesh.rotation.z = -0.02; g.add(head.mesh);
  const lamp = new THREE.SpotLight(0xffd8a0, 40, 7, 0.6, 0.5, 1.3); lamp.position.set(-1.6, 5.2, -6.2); lamp.target.position.set(-1.6, 2, -8.9); g.add(lamp, lamp.target);
  // the board's frame and the old notices pinned under the logs (rosters, claim forms, a wanted hull); round it on the
  // wall: the union's posters, a fuse box, a clock, a pipe run (their own seed: the place's stream is untouched)
  {
    const dr = rng(4401), kit = new PropKit(), frame = std(0x3a2416, 0.9, 0.2), ink = std(0x2a2018, 1, 0), pipe = std(0x5a4a3a, 0.6, 0.6);
    const papers = [0xc8bc9c, 0xb0a888, 0xd8c8a0, 0x9a8a70].map(c => std(c, 1, 0)), heads = [std(0x8a2a18, 0.9, 0.1), std(0x2a4a6a, 0.9, 0.1)];
    for (const s of [-1, 1]) { kit.box(frame, 4.64, 0.12, 0.1, -1.6, 2.15 + s * 1.46, -8.85); kit.box(frame, 0.12, 3.04, 0.1, -1.6 + s * 2.26, 2.15, -8.85); }
    for (let i = 0; i < 34; i++) {
      const w = 0.26 + dr() * 0.4, h = 0.3 + dr() * 0.42, x = -1.6 + (dr() - 0.5) * 3.9, y = 2.1 + (dr() - 0.5) * 2.2, r = (dr() - 0.5) * 0.24, z = -8.857 + i * 0.0003;
      kit.box(papers[Math.floor(dr() * 4)], w, h, 0.004, x, y, z, 0, 0, r);
      const off = (d: number) => [x - Math.sin(r) * d, y + Math.cos(r) * d] as const; // a point up the paper's own middle
      if (dr() < 0.4) { const [hx, hy] = off(h * 0.36); kit.box(heads[Math.floor(dr() * 2)], w * 0.86, h * 0.12, 0.005, hx, hy, z, 0, 0, r); }
      for (let l = 0; l < 3; l++) { const [lx, ly] = off(h * (0.14 - l * 0.14)); kit.box(ink, w * 0.7, 0.012, 0.005, lx, ly, z, 0, 0, r); }
      const [px, py] = off(h * 0.44); kit.box(heads[i % 2], 0.03, 0.03, 0.02, px, py, z + 0.006);
    }
    for (const [x, c] of [[-5.0, 0], [-6.2, 1]] as const) { // posters
      kit.box(papers[2], 0.9, 1.3, 0.01, x, 2.5, -8.94); kit.box(heads[c], 0.8, 0.3, 0.012, x, 2.95, -8.94);
      for (let l = 0; l < 5; l++) kit.box(ink, 0.6 - (l % 2) * 0.2, 0.04, 0.012, x, 2.55 - l * 0.13, -8.94);
    }
    kit.box(std(0x4a4a44, 0.6, 0.6), 0.6, 0.8, 0.22, 1.6, 2.2, -8.88); kit.run(pipe, V(1.6, 2.6, -8.9), V(1.6, 4.4, -8.9), 0.06, 6); // fuse box
    kit.cyl(frame, 0.32, 0.32, 0.08, 20, 1.6, 4.0, -8.94, Math.PI / 2); kit.cyl(papers[0], 0.27, 0.27, 0.09, 20, 1.6, 4.0, -8.94, Math.PI / 2); // the clock
    kit.box(ink, 0.03, 0.2, 0.02, 1.6, 4.07, -8.88); kit.box(ink, 0.15, 0.03, 0.02, 1.66, 4.0, -8.88, 0, 0, 0.3);
    for (const y of [4.5, 4.7]) kit.run(pipe, V(-8.9, y, -8.84), V(8.9, y, -8.84), 0.12, 8);
    g.add(kit.build());
  }
  const cards: THREE.Object3D[] = [];
  titles.forEach((title, i) => {
    const c = logCard(1.05, 0.62, i + 1, title, i % 2 ? '#efe4c8' : '#e4d6b2', '#2a1a10', '#b02010');
    c.mesh.position.set(-2.95 + (i % 3) * 1.35, 2.78 - Math.floor(i / 3) * 0.7 + (rand() - 0.5) * 0.05, -8.82 + i * 0.001);
    c.mesh.rotation.z = (rand() - 0.5) * 0.08; g.add(c.mesh);
    const pin = sprite(glow, 0xff4020, 0.07, 0.9); pin.position.set(0, 0.28, 0.02); c.mesh.add(pin);
    cards.push(c.mesh);
  });
  const newest = cards[n - 1]; newest.visible = false;
  // the bay: the Scrap Comet up on stands, a work light on it
  const comet = parked('scrap', glow, env, 6.2); comet.position.set(4.6, 0.75, -4.2); comet.rotation.y = -0.75; g.add(comet);
  for (const x of [3.6, 5.6]) g.add(block(0.5, 0.75, 0.5, std(0x5a4a3a, 0.7, 0.5), x, 0.375, -4.2 + (x - 4.6) * 0.6));
  const work = new THREE.SpotLight(0xffe8c8, 60, 12, 0.5, 0.6, 1.2); work.position.set(2.6, 6, -1.6); work.target = comet; g.add(work);
  if (!low) g.add(block(2.4, 1.2, 1.2, std(0x6a5a46, 0.8, 0.4), 7.2, 0.6, -6.8), block(1.2, 0.8, 1.0, std(0x8a5a2a, 0.8, 0.3), 6.6, 1.6, -6.6)); // salvage crates
  // Vex, and Pip on a crate swinging her heels
  const vex = character(VEX); vex.position.set(0.5, 0, -2.6); g.add(vex);
  g.add(block(0.8, 0.55, 0.7, std(0x8a6a3a, 0.8, 0.2), -0.6, 0.275, -2.4));
  const pip = character({ ...crewLook('belt', rng(77), 0x3a8a8a), style: 'messy', hair: 0x8a3a1e, stubble: false, age: 0, marks: 0.6, feminine: true }, { seated: true, scale: 0.82 });
  pip.position.set(-0.6, 0.17, -2.4); pip.rotation.y = -2.5; g.add(pip);
  const pr = rigOf(pip);
  const shop = beltWorkshop(g, comet, lamps);
  return {
    mentor: vex, busy: V(-1.6, 2.2, -8.9), others: [pip], ambience: 'interior',
    shots: [
      { a: V(5.4, 3.4, 7.4), b: V(3.4, 2.5, 4.4), look: V(-0.4, 1.7, -4.6) },
      { a: V(-0.1, 1.62, 0.15), b: V(-0.3, 1.6, -0.3), look: 0.3 },
      { a: V(2.05, 1.45, 0.05), b: V(1.75, 1.42, -0.3), look: V(0.05, 1.4, -2.5) }, // Vex and Pip from the bay side, the hall's back wall beyond
      { a: V(-0.8, 2.2, -3.5), b: V(-1.2, 2.15, -4.0), look: V(-1.6, 2.1, -8.9) },
      { a: V(0.05, 1.7, -1.1), b: V(0.15, 1.7, -1.4), look: 0.1 },
    ],
    update(t) {
      shop.update(t);
      pr.knL.rotation.x = -1.5 + Math.sin(t * 2.2) * 0.25; pr.knR.rotation.x = -1.5 + Math.sin(t * 2.2 + 2.4) * 0.25;
      look(pip, -0.35 + Math.sin(t * 0.4) * 0.1, 0.25);
    },
    reveal() { newest.visible = true; ms.onClang?.(0.14); },
  };
}

// ---------------------------------------------------------------- the Coalition: Hangar 3, Corvane Station
function oceanWorld(rand: () => number) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d')!;
  const sea = x.createLinearGradient(0, 0, 0, 512); sea.addColorStop(0, '#1a4a8a'); sea.addColorStop(0.5, '#1e6ab0'); sea.addColorStop(1, '#14427a');
  x.fillStyle = sea; x.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(${90 + rand() * 40},${110 + rand() * 30},70,0.85)`; x.beginPath(); x.ellipse(rand() * 1024, 120 + rand() * 280, 8 + rand() * 30, 4 + rand() * 14, rand() * 3, 0, Math.PI * 2); x.fill(); }
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,255,255,${0.12 + rand() * 0.25})`; x.beginPath(); x.ellipse(rand() * 1024, rand() * 512, 20 + rand() * 90, 3 + rand() * 9, (rand() - 0.5) * 0.4, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function hangar3({ scene, glow, sky, env, rand, low, lamps, n, titles, ms }: Ctx): Place {
  scene.background = sky ?? new THREE.Color(0x02040a);
  const g = new THREE.Group(); scene.add(g);
  const wall = std(0x2a3240, 0.55, 0.5);
  // the deck, the roof and the side walls; the hangar mouth (-Z) open on the ocean world behind a pressure field
  g.add(block(26, 0.2, 26, std(0x1e242e, 0.85, 0.3), 0, -0.1, 0), block(26, 0.3, 26, wall, 0, 10, 0)); // a deck worn matte: polished, it threw the lights back as glare
  for (const s of [-1, 1]) g.add(block(0.3, 10, 26, wall, s * 13, 5, 0));
  g.add(block(26, 10, 0.3, wall, 0, 5, 13));
  g.add(block(26, 1.4, 0.8, std(0x3a4252, 0.5, 0.6), 0, 9.3, -12.6));
  for (const x of [-12, 12]) g.add(block(2, 10, 0.8, std(0x3a4252, 0.5, 0.6), x, 5, -12.6));
  const field = new THREE.Mesh(new THREE.PlaneGeometry(22, 8.6), additive(0x8fd8ff, 0.05)); field.position.set(0, 4.3, -12.5); g.add(field);
  for (let i = 0; i < 9; i++) g.add(block(0.4, 0.04, 2.4, new THREE.MeshBasicMaterial({ color: 0x8fd8ff }), -8 + i * 2, 0.02, -11.2)); // edge lights
  // the world lights itself (a sun in the scene would light the hangar too, and glare off the deck)
  const planet = new THREE.Mesh(new THREE.SphereGeometry(260, 48, 32), new THREE.MeshBasicMaterial({ map: oceanWorld(rand), color: 0xc8d8e8, fog: false }));
  planet.position.set(80, -250, -520); planet.rotation.z = 0.3; scene.add(planet);
  const atmo = sprite(glow, 0x6ab8ff, 700, 0.25); atmo.position.copy(planet.position); scene.add(atmo);
  scene.add(new THREE.HemisphereLight(0xc8d8ff, 0x0c1018, 1.0));
  for (const x of [-6, 0, 6]) { const l = new THREE.SpotLight(0xe8f0ff, 32, 18, 0.55, 0.6, 1.2); l.position.set(x, 9.6, -2); l.target.position.set(x * 0.6, 0, -3); g.add(l, l.target); }
  const stencil = new Screen(5, 1.1, '#1a2030', 512); stencil.lines([{ text: 'HANGAR 3', size: 72, color: '#e8f0ff', align: 'center', weight: 900 }]);
  stencil.mesh.position.set(-12.84, 6.8, -2); stencil.mesh.rotation.y = Math.PI / 2; g.add(stencil.mesh);
  // the pad and the Pink Phantom
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.16, 40), std(0x2a2e38, 0.4, 0.7)); pad.position.set(2.2, 0.08, -5.2); g.add(pad);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.05, 6, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff4fb0 })); ring.position.set(2.2, 0.17, -5.2); g.add(ring);
  const phantom = parked('phantom', glow, env, 7.4); phantom.position.set(2.2, 0.55, -5.2); phantom.rotation.y = Math.PI * 0.72; g.add(phantom);
  const PINK = new THREE.Color(0xff4fb0);
  const pinkL = new THREE.PointLight(0xff4fb0, 3, 7, 1.4); pinkL.position.set(2.2, 0.6, -5.2); g.add(pinkL);
  // a deck crew in grey at the far end, not looking
  const crew: THREE.Group[] = [];
  if (!low) for (let i = 0; i < 2; i++) { const c = character(crewLook('coalition', rand, 0x4a5262)); c.position.set(-7 + i * 1.3, 0, -8.6 + i * 0.4); c.rotation.y = 0.6 + i * 0.5; g.add(c); crew.push(c); }
  // her locker, door open: a page for every log you bring back, taped inside
  const lx = -4.4, lz = -3.6;
  // the lockers either side of hers, vents and handles and name cards; hers a shell, open on a shelf, her helmet, a
  // flight suit on its hook and her boots; a bench before them (their own seed: the place's stream is untouched)
  {
    const kit = new PropKit(), steel = std(0x5a6474, 0.45, 0.7), dark = std(0x161a22, 0.8, 0.3), white = std(0xe4e6ee, 0.5, 0.2), pink = std(0xff4fb0, 0.5, 0.3);
    for (const dx of [-3.06, -2.04, -1.02, 1.02]) {
      const x = lx + dx; kit.box(steel, 0.98, 2.2, 0.62, x, 1.1, lz);
      for (let v = 0; v < 4; v++) for (const y of [1.86, 0.24]) kit.box(dark, 0.6, 0.025, 0.01, x, y + v * 0.06, lz + 0.315);
      kit.box(dark, 0.04, 0.24, 0.05, x + 0.37, 1.1, lz + 0.33); kit.box(white, 0.3, 0.08, 0.006, x, 1.56, lz + 0.313);
      kit.box(dark, 0.015, 2.2, 0.01, x - 0.49, 1.1, lz + 0.312); // the gap between doors
    }
    kit.box(steel, 1.0, 2.2, 0.03, lx, 1.1, lz - 0.295); for (const s of [-1, 1]) kit.box(steel, 0.03, 2.2, 0.62, lx + s * 0.485, 1.1, lz);
    kit.box(steel, 1.0, 0.04, 0.62, lx, 2.18, lz); kit.box(steel, 1.0, 0.08, 0.62, lx, 0.04, lz);
    kit.box(dark, 0.94, 2.1, 0.01, lx, 1.1, lz - 0.275); kit.box(steel, 0.94, 0.03, 0.56, lx, 1.72, lz); // its back, the shelf
    kit.add(white, new THREE.SphereGeometry(0.15, 14, 10), lx - 0.12, 1.89, lz); kit.box(dark, 0.22, 0.09, 0.04, lx - 0.12, 1.9, lz + 0.13); kit.box(pink, 0.03, 0.2, 0.3, lx - 0.12, 1.97, lz, 0.3);
    kit.box(steel, 0.04, 0.04, 0.2, lx + 0.12, 1.6, lz - 0.17); kit.box(white, 0.44, 0.9, 0.12, lx + 0.12, 1.12, lz - 0.08); kit.box(pink, 0.44, 0.06, 0.125, lx + 0.12, 1.32, lz - 0.08); // the suit
    for (const x of [-0.2, -0.02]) kit.box(dark, 0.14, 0.22, 0.28, lx + x, 0.19, lz + 0.05); // boots
    kit.box(steel, 2.6, 0.06, 0.4, lx - 1.3, 0.45, lz + 1.55); for (const x of [-2.4, -0.2]) kit.box(dark, 0.06, 0.42, 0.32, lx + x, 0.21, lz + 1.55);
    g.add(kit.build());
  }
  const door = new THREE.Group(); door.position.set(lx - 0.5, 0, lz + 0.31); door.rotation.y = -1.75; g.add(door); // hinged on its left edge, swung out
  door.add(block(0.98, 2.12, 0.04, std(0x6a7484, 0.45, 0.7), 0.49, 1.1, 0));
  { // the door's inside: a rim, and its vents
    const kit = new PropKit(), rim = std(0x5a6474, 0.45, 0.7), dark = std(0x161a22, 0.8, 0.3);
    for (const s of [-1, 1]) { kit.box(rim, 0.98, 0.05, 0.03, 0.49, 1.1 + s * 1.035, -0.03); kit.box(rim, 0.05, 2.12, 0.03, 0.49 + s * 0.465, 1.1, -0.03); }
    for (let v = 0; v < 4; v++) for (const y of [1.98, 0.14]) kit.box(dark, 0.6, 0.025, 0.01, 0.49, y + v * 0.045, -0.024);
    door.add(kit.build());
  }
  const inside = new THREE.Group(); inside.position.set(0.49, 1.1, -0.025); inside.rotation.y = Math.PI; door.add(inside);
  const pages: THREE.Object3D[] = [];
  titles.forEach((title, i) => {
    const pg = logCard(0.29, 0.38, i + 1, title, '#f4f4f0', '#1a2236', '#c0206a', 192);
    pg.mesh.position.set(-0.31 + (i % 3) * 0.31, 0.55 - Math.floor(i / 3) * 0.42, 0.003 + i * 0.0005); pg.mesh.rotation.z = (rand() - 0.5) * 0.1; inside.add(pg.mesh);
    const tape = block(0.1, 0.035, 0.002, new THREE.MeshBasicMaterial({ color: 0xd8d0b0, transparent: true, opacity: 0.7 }), 0, 0.18, 0.002); tape.rotation.z = 0.3; pg.mesh.add(tape);
    pages.push(pg.mesh);
  });
  const name = new Screen(0.8, 0.16, '#5a6474', 256); name.lines([{ text: 'LT N. VOS · STARBREAK', size: 26, color: '#ff4fb0', align: 'center', weight: 900 }]);
  (name.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.6); name.mesh.position.set(0, -0.78, 0.003); inside.add(name.mesh);
  const lockL = new THREE.PointLight(0xffe8f0, 2.5, 3, 1.4); lockL.position.set(lx + 0.4, 1.9, lz + 1.4); g.add(lockL);
  const newest = pages[n - 1]; newest.visible = false;
  const nyla = character(NYLA); nyla.position.set(-1.6, 0, -3.0); g.add(nyla);
  const deck = flightDeck(g, glow, lamps);
  return {
    mentor: nyla, busy: V(2.2, 1.4, -5.2), others: crew, ambience: 'interior',
    shots: [
      { a: V(6.4, 4.2, 6.4), b: V(4.6, 3.0, 4.0), look: V(-0.2, 1.8, -6) },
      { a: V(-3.3, 1.68, -1.4), b: V(-3.55, 1.68, -1.75), look: 0.3 },
      { a: V(-0.7, 1.55, -0.2), b: V(-0.95, 1.5, -0.65), look: 0.28 }, // her profile against the hangar mouth
      { a: V(-2.45, 1.24, -2.05), b: V(-2.6, 1.2, -2.38), look: V(-4.99, 1.14, -2.81) },
      { a: V(-2.6, 1.76, -2.3), b: V(-2.75, 1.76, -2.45), look: 0.1 },
    ],
    update(t) {
      deck.update(t);
      crew.forEach((c, i) => { c.rotation.y = 0.6 + i * 0.5 + Math.sin(t * 0.3 + i) * 0.3; });
      ring.material.color.copy(PINK).multiplyScalar(0.8 + 0.2 * Math.sin(t * 2));
    },
    reveal() { newest.visible = true; ms.onClang?.(0.05); },
  };
}

// ---------------------------------------------------------------- the Thrask: the Clan Marr yards, Thrask Minor
function yards({ scene, glow, sky, env, rand, low, lamps, n, titles, ms }: Ctx): Place {
  scene.background = sky ?? new THREE.Color(0x1a0e08);
  scene.fog = new THREE.Fog(0x4a3020, 30, 140);
  const g = new THREE.Group(); scene.add(g);
  g.add(block(300, 0.2, 300, std(0x3a2c22, 0.95, 0.2), 0, -0.1, 0));
  const hemi = new THREE.HemisphereLight(0xffc890, 0x2a1a10, 1.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd0a0, 2.4); sun.position.set(0.5, 0.6, 0.6).normalize().multiplyScalar(100); scene.add(sun);
  // the yard wall, iron, ribbed; the chain of tow tags on it
  const iron = std(0x4a3e34, 0.8, 0.6);
  g.add(block(40, 4.2, 0.8, iron, 0, 2.1, -11));
  for (let i = -5; i <= 5; i++) g.add(block(0.7, 4.6, 1.2, std(0x3a3028, 0.8, 0.6), i * 4, 2.3, -10.6));
  const sigil = new Screen(3, 3, '#3a3028', 256);
  sigil.lines([{ text: 'MARR', size: 70, color: '#e0b020', align: 'center', weight: 900 }, { text: 'HAULERS', size: 34, color: '#c8a050', align: 'center' }, { text: 'SINCE THE IRON WAR', size: 20, color: '#a08050', align: 'center' }], '#e0b020');
  // the wall worked: plate seams, rivet rows, welded patches, rust runs, a pipe along its top, and the family's own old
  // chain of tags, rusted blank, past the end of yours (their own seed: the place's stream is untouched)
  {
    const dr = rng(4403), kit = new PropKit(), seam = std(0x2a221c, 0.9, 0.4), rivet = std(0x6a5a4a, 0.6, 0.7), rust = std(0x6a3018, 0.95, 0.2);
    const patches = [std(0x54463a, 0.8, 0.6), std(0x3e342c, 0.85, 0.5), std(0x5a4030, 0.9, 0.4)], sig: [number, number, number, number] = [4.7, 0.9, 7.3, 3.7];
    seams(kit, seam, 40, 4.2, 0, 2.1, -10.6, 1.4, 0.05, [sig]);
    for (const y of [0.35, 3.9]) for (let x = -19.8; x < 20; x += 0.3) if (x < sig[0] || x > sig[2]) kit.box(rivet, 0.05, 0.05, 0.04, x, y, -10.58);
    greebles(kit, patches, dr, 70, 39, 3.6, 0, 2.1, -10.6, 0.55, [sig]);
    for (let i = 0; i < 26; i++) { const x = (dr() - 0.5) * 38, h = 0.6 + dr() * 1.8; if (x > sig[0] - 0.2 && x < sig[2] + 0.2) continue; kit.box(rust, 0.05 + dr() * 0.1, h, 0.012, x, 3.9 - h / 2, -10.59); }
    kit.run(rivet, V(-20, 4.0, -10.35), V(20, 4.0, -10.35), 0.22, 8);
    const old = (u: number) => V(0.6 + 3.4 * u, 3.4 - 0.35 * 4 * u * (1 - u), -9.95);
    for (let i = 0; i <= 18; i++) { const p = old(i / 18); kit.add(rust, new THREE.TorusGeometry(0.05, 0.016, 4, 8), p.x, p.y, p.z, 0, i % 2 ? Math.PI / 2 : 0); }
    for (let i = 1; i < 7; i++) { const p = old(i / 7); kit.box(rust, 0.4, 0.5, 0.02, p.x, p.y - 0.35, p.z + 0.03, 0, 0, (dr() - 0.5) * 0.2); }
    g.add(kit.build());
  }
  sigil.mesh.position.set(6, 2.3, -10.58); sigil.mesh.scale.setScalar(0.8); g.add(sigil.mesh);
  // the chain: a catenary between two hooks, a tag on each link-drop
  const cx0 = -7.6, cx1 = -0.4, cy = 3.3, cz = -9.92, sag = 0.6;
  const chainAt = (u: number) => V(cx0 + (cx1 - cx0) * u, cy - sag * 4 * u * (1 - u), cz);
  const linkMat = std(0x6a665e, 0.75, 0.7);
  for (let i = 0; i <= 40; i++) { const p = chainAt(i / 40), l = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 4, 8), linkMat); l.position.copy(p); l.rotation.y = i % 2 ? Math.PI / 2 : 0; g.add(l); }
  for (const u of [0, 1]) { const p = chainAt(u); g.add(block(0.14, 0.3, 0.14, linkMat, p.x, p.y + 0.1, p.z)); }
  const tags: THREE.Object3D[] = [];
  titles.forEach((title, i) => {
    const p = chainAt((i + 1) / 10), hold = new THREE.Group(); hold.position.copy(p); g.add(hold);
    const s = logCard(0.5, 0.6, i + 1, title, '#6a6258', '#1a1610', '#ffd060', 192); s.mesh.position.set(0, -0.4, 0.03); hold.add(s.mesh);
    hold.add(block(0.02, 0.12, 0.02, linkMat, 0, -0.06, 0.02));
    tags.push(hold);
  });
  const tagL = new THREE.PointLight(0xffc070, 5, 6, 1.4); tagL.position.set(-4, 3.8, -8.6); g.add(tagL);
  const tagAt = chainAt(n / 10).add(V(0, -0.5, 0));
  const newest = tags[n - 1]; newest.visible = false;
  // the cranes over the wall
  const crane = std(0x8a6a2a, 0.7, 0.6);
  for (const x of [-12, 14]) {
    g.add(block(1.2, 22, 1.2, crane, x, 11, -16), block(1.2, 22, 1.2, crane, x + 3, 11, -16));
    for (let y = 2; y < 22; y += 2.4) g.add(block(3, 0.2, 0.2, crane, x + 1.5, y, -16));
    g.add(block(18, 1.2, 1.4, crane, x + 1.5 - 6, 22.4, -16));
  }
  // the Iron Hauler up on blocks, a cousin welding at its plow
  const hauler = parked('hauler', glow, env, 8.4); hauler.position.set(3.6, 1.1, -5.4); hauler.rotation.y = 0.95; g.add(hauler);
  for (const [x, z] of [[2.2, -4.4], [5, -6.4], [2.8, -6.8], [4.4, -4]]) g.add(block(1, 1.1, 1, std(0x5a4a3a, 0.9, 0.3), x, 0.55, z));
  const cousins: THREE.Group[] = [];
  const cousin = (x: number, z: number, yaw: number, main: number) => {
    const c = character({ ...crewLook('thrask', rand), outfit: 'vest', main, accent: 0x2a2018, plate: false, rings: false }); c.position.set(x, 0, z); c.rotation.y = yaw; g.add(c); cousins.push(c); return c;
  };
  const welder = cousin(6.6, -2.6, -2.2, 0x5a5a32);
  if (!low) cousin(-9, -7.4, 0.4, 0x6a4a2a);
  const arc = new THREE.PointLight(0xb8d8ff, 0, 6, 1.5); arc.position.set(5.9, 1.5, -3.2); g.add(arc);
  const arcS = sprite(glow, 0xd8ecff, 0.5, 0); arcS.position.copy(arc.position); g.add(arcS);
  const grokk = character(GROKK); grokk.position.set(-0.8, 0, -2.8); g.add(grokk);
  const wr = rigOf(welder);
  const bay = engineeringBay(g, hauler, glow, lamps);
  let flash = 0, rolled = false;
  return {
    mentor: grokk, busy: V(3.6, 1.8, -5.4), others: cousins, ambience: 'interior',
    shots: [
      { a: V(7.6, 5.0, 9.4), b: V(5.0, 3.6, 6.4), look: V(0, 2.2, -6) },
      { a: V(-2.9, 2.0, -1.2), b: V(-3.1, 2.0, -1.5), look: 0.35 },
      { a: V(-1.75, 0.9, -0.3), b: V(-1.6, 0.98, -0.65), look: 0.1 }, // low, the cranes over him
      { a: tagAt.clone().add(V(1.1, 0.15, 3.6)), b: tagAt.clone().add(V(0.7, 0.1, 3.1)), look: tagAt },
      { a: V(-2.1, 2.15, -1.9), b: V(-2.2, 2.12, -2.1), look: 0.12 },
    ],
    update(t, dt) {
      bay.update(t);
      wr.shR.rotation.x = 1.3; wr.elR.rotation.x = 0.5; wr.shL.rotation.x = 1.0; look(welder, 0, -0.3);
      // the arc welder sputters (with Reduce flashing it holds steady while it burns)
      const on = Math.sin(t * 1.1) > -0.2 && (comfort.calm || Math.sin(t * 37) * Math.sin(t * 13.3) > -0.3);
      arc.intensity = on ? (comfort.calm ? 2.4 : 3 + Math.sin(t * 61) * 1.5) : 0; arcS.material.opacity = on ? 0.9 : 0;
      // thunder: a far flash, the roll a beat later
      flash = Math.max(0, flash - dt * 3);
      if (t > 1.4 && t < 1.5 && flash === 0) flash = 1;
      if (t > 2.4 && !rolled) { rolled = true; ms.onBlast?.(0.06, false); }
      hemi.intensity = 1.0 + flash * 1.6 * comfort.flash;
    },
    reveal() { newest.visible = true; ms.onClang?.(0.2); },
  };
}

// ---------------------------------------------------------------- the Choir: the harmony band
function band({ scene, glow, sky, env, rand, n, titles, ms }: Ctx): Place {
  scene.background = sky ?? new THREE.Color(0x02030a);
  if (!sky) scene.add(starfield(1500, 9000, rand));
  scene.add(new THREE.HemisphereLight(0x9ab8ff, 0x08060c, 0.8));
  const key = new THREE.DirectionalLight(0xd8f0ff, 1.4); key.position.set(0.4, 0.8, 0.6).normalize().multiplyScalar(100); scene.add(key);
  const g = new THREE.Group(); scene.add(g);
  // the disc K-7 stands on, lit from under
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.1, 0.16, 48), std(0x1a1e28, 0.3, 0.8)); disc.position.y = -0.08; g.add(disc);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.04, 6, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3ff0ff })); g.add(rim);
  const under = new THREE.PointLight(0x3ff0ff, 3, 5, 1.4); under.position.set(0, 0.6, 0.8); g.add(under);
  // the forty: a ring of lights round the disc. Dark red is a mind still silent; blue, one that has heard
  const N = 40, R = 11, BLUE = 0x3ff0ff, EMBER = 0x5a1820;
  const nodes: { core: THREE.Mesh; halo: THREE.Sprite }[] = [];
  const at = (i: number) => { const a = (i - 4) * (Math.PI * 2 / N); return V(Math.sin(a) * R, 1.8 + Math.sin(a * 3) * 0.6, -Math.cos(a) * R); };
  for (let i = 0; i < N; i++) {
    const p = at(i), lit = i < n - 1;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), new THREE.MeshBasicMaterial({ color: lit ? BLUE : EMBER })); core.position.copy(p); g.add(core);
    const halo = sprite(glow, lit ? BLUE : EMBER, lit ? 1.1 : 0.8, lit ? 0.8 : 0.5); halo.position.copy(p); g.add(halo);
    nodes.push({ core, halo });
  }
  const pts: THREE.Vector3[] = []; for (let i = 0; i <= 160; i++) pts.push(at(i / 4));
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2a5a6a, transparent: true, opacity: 0.35 })));
  // the Echo Drone hanging off the disc's edge, engines idling
  const drone = parked('drone', glow, env, 4.6); drone.position.set(-4.4, 0.2, 0.4); drone.rotation.y = 0.9; g.add(drone);
  // the log, floating
  const last = titles[n - 1] ?? '';
  const log = new Screen(1.8, 0.9, '#020a10', 512);
  log.lines([{ text: `LOG RECEIVED · C${String(n).padStart(2, '0')}`, size: 34, color: '#3ff0ff' }, { text: last.split(' · ')[0] ?? '', size: 40, color: '#ffffff' }, { text: last.split(' · ')[1] ?? '', size: 32, color: '#9adfff' }], '#3ff0ff');
  log.mesh.position.set(-1.9, 2.1, -1.2); log.mesh.rotation.y = 0.5; g.add(log.mesh);
  const k7 = character(K7); g.add(k7);
  const hall = controlAssembly(g, drone, glow);
  const newest = nodes[n - 1], nAt = at(n - 1);
  let litAt = -1;
  return {
    mentor: k7, busy: log.mesh.position, others: [], ambience: 'space',
    shots: [
      { a: V(6, 7.5, 18), b: V(4, 4.4, 12), look: V(0, 1.2, -2) },
      { a: V(0.7, 1.66, 2.9), b: V(0.45, 1.66, 2.3), look: 0.3 },
      { a: V(2.3, 0.95, 1.5), b: V(1.95, 1.05, 1.1), look: 0.25 }, // low, the forty behind
      { a: V(1.4, 1.9, 2.6), b: V(1.0, 1.95, 2.0), look: nAt },
      { a: V(0.3, 1.7, 1.3), b: V(0.22, 1.7, 0.95), look: 0.1 },
    ],
    update(t) {
      hall.update(t);
      drone.position.y = 0.2 + Math.sin(t * 1.3) * 0.06; drone.rotation.z = Math.sin(t * 0.9) * 0.03;
      (log.mesh.material as THREE.MeshBasicMaterial).color.setScalar(SCREEN_LEVEL * (0.9 + 0.1 * Math.sin(t * 5)));
      log.mesh.position.y = 2.1 + Math.sin(t * 0.8) * 0.04;
      nodes.forEach((nd, i) => { if (i < n - 1) nd.halo.scale.setScalar(1.1 + Math.sin(t * 2 + i) * 0.1); });
      if (litAt >= 0) { const e = t - litAt; newest.halo.scale.setScalar(1.1 + Math.max(0, 3.5 - e * 2.5)); newest.core.scale.setScalar(1 + Math.max(0, 1 - e) * 0.8); }
    },
    reveal() {
      litAt = ms.time; (newest.core.material as THREE.MeshBasicMaterial).color.setHex(BLUE); newest.halo.material.color.setHex(BLUE); newest.halo.material.opacity = 0.95;
      ms.onNote?.('k7');
    },
  };
}
