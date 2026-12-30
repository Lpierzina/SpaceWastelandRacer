import * as THREE from 'three';
import fizzFace from '../assets/portraits/junky.webp';
import { Particles } from './battle';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { SEAT_SCENES } from '../data/storyScenes';
import { storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { FIZZ, animateCharacter, character, crewLook, restPose, rigOf } from './characters';
import { Cues, PropKit, Screen, V, lerpV, smooth, sprite, std, win } from './sceneKit';
import { type Crowd, bigScreen, boards, grandstand, kestrelRing, mast, startGantry } from './arenaKit';
import { buildShip, type ShipModel } from './shipMesh';
import type { ShipKind } from '../data/racers';
import { comfort } from './comfort';

/**
 * The Pro Circuit's Seat: "Lights Out". The Kestrel Ring, live to nine systems, on the morning of the Veil. The sponsor
 * has moved the start from 06:00 to 06:11. At 06:11:00 a note that is not the start beep comes out of every speaker in
 * the place; twenty drivers floor it, a rookie goblin wins from last, and nobody watching is told that a war has begun.
 */

const S = SEAT_SCENES.pro;
const CLOCK = storyClock(S.beats ?? []);
const T = { grid: 5, seat: 10, note: 14.6, go: 19.6, box: 25.4, win: 30.8, wall: 37 };
/** a cut inside a shot */
const C = { board: 7.4, lamps: 12.3, ears: 17, behind: 21.1, chase: 22.3, slip: 28.3, sky: 34 };
/** the Ring from outside; the commentary box over the back of the grid; the feed room */
const RING_AT = V(0, 4000, 15000), BOX = V(0, 7.6, -19), WALL = V(0, -400, 0);
const GANTRY = 64, ROAD = 8.6;
const KINDS: ShipKind[] = ['phantom', 'scrap', 'hauler', 'drone', 'bomber', 'phantom', 'scrap', 'junky'];
const PAINT = ['#c8323c', '#2f6ab8', '#e8b030', '#3a8a6a', '#d8dce4', '#e07028', '#5a5f6e', '#8a2a4a', '#2a9aa8', '#c0a070'];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const FLASH = new THREE.Color(0xeaf4ff), WAR = [0xff7a40, 0x7ab8ff, 0xffd0a0];

function road() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d')!, r = rng(77);
  x.fillStyle = '#24272e'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5200; i++) { const g = 26 + r() * 34; x.fillStyle = `rgba(${g},${g + 2},${g + 7},0.55)`; x.fillRect(r() * 512, r() * 512, 1 + r() * 2.5, 1 + r() * 2.5); }
  x.strokeStyle = 'rgba(10,11,14,0.8)'; x.lineWidth = 3; for (const y of [0, 256]) { x.beginPath(); x.moveTo(0, y + 2); x.lineTo(512, y + 2); x.stroke(); }
  for (let i = 0; i < 9; i++) { x.strokeStyle = 'rgba(8,8,10,0.35)'; x.lineWidth = 10 + r() * 14; const u = 90 + r() * 330; x.beginPath(); x.moveTo(u, 0); x.lineTo(u + (r() - 0.5) * 20, 512); x.stroke(); } // scorched by launches
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 9); t.anisotropy = 8; return t;
}

export class ProSeat implements CutscenePlayer {
  readonly ambience = 'interior' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.05, 60000);
  readonly length = S.length;
  onBlast: ((volume: number, big: boolean, flash?: number) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  onNote: ((s: 'node' | 'k7' | 'pulse' | 'great') => void) | null = null;
  time = 0;
  private st = 0;
  private rand = rng(611);
  private cues = new Cues();
  private ring: ReturnType<typeof kestrelRing>;
  private stands: Crowd[] = []; private gantry: ReturnType<typeof startGantry>; private big: ReturnType<typeof bigScreen>; private side: ReturnType<typeof bigScreen>[] = [];
  private grid: { m: ShipModel; k: number; x: number; z: number; a: number; lag: number }[] = [];
  private fizz: THREE.Group; private champ: THREE.Group; private pod: THREE.Group; private redL: THREE.PointLight; private keyL: THREE.PointLight;
  private box: THREE.Group; private talkers: THREE.Group[] = []; private runner: THREE.Group; private slip: Screen;
  private podium: THREE.Group; private confetti: THREE.InstancedMesh; private bits: { p: THREE.Vector3; r: THREE.Vector3; v: number }[] = [];
  private war: { s: THREE.Sprite; ph: number }[] = [];
  private feeds: Screen[] = []; private face = new Image(); private faceIn = false; private drawn = '';
  private flashes: Particles;

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', scene = this.scene, rand = this.rand; scene.background = sky;
    scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x2a2630, 0.75));
    const sun = new THREE.DirectionalLight(0xfff2e0, 1.9); sun.position.set(-40, 90, -30); scene.add(sun);
    this.ring = kestrelRing(1500, glow, env, rng(612)); this.ring.group.position.copy(RING_AT); this.ring.group.rotation.set(-0.95, 0.42, 0); scene.add(this.ring.group);

    // the straight: road, grid boxes, walls of boards, stands both sides, floodlights
    const kit = new PropKit(), white = std(0xe8eaee, 0.7, 0.1), steel = std(0x9aa0ac, 0.45, 0.7), dark = std(0x1a1d24, 0.8, 0.4), lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf4f8ff).multiplyScalar(1.15) });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(ROAD * 2 + 0.6, 180).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: road(), roughness: 0.62, metalness: 0.25, envMap: env, envMapIntensity: 0.5 })); strip.position.z = 60; scene.add(strip);
    kit.box(dark, 60, 0.6, 190, 0, -0.42, 58);
    for (let i = 0; i < 20; i++) { const x = i % 2 ? 3.4 : -3.4, z = this.slot(i); kit.box(white, 3.6, 0.012, 0.12, x, 0.008, z + 3.5); for (const s of [-1, 1]) kit.box(white, 0.1, 0.012, 1.7, x + s * 1.75, 0.008, z + 2.7); }
    for (const s of [-1, 1]) kit.box(white, 0.16, 0.012, 180, s * (ROAD - 0.35), 0.008, 60);
    for (let i = 0; i < 24; i++) kit.box(i % 2 ? white : dark, 0.7, 0.014, 0.7, -ROAD + 0.75 + (i % 12) * 1.4 + (i > 11 ? 0.7 : 0), 0.01, GANTRY - 1.6 + (i > 11 ? 0.7 : 0)); // the line
    for (const s of [-1, 1]) {
      const st = grandstand(108, low ? 7 : 13, rng(620 + s), low ? 2.2 : 1); st.group.position.set(s * 12.4, 0, 48); st.group.rotation.y = -s * Math.PI / 2; scene.add(st.group); this.stands.push(st);
      const b = boards(132, 1.05, 18, s > 0 ? 0 : 3); b.group.position.set(s * (ROAD + 0.35), 0, 50); b.group.rotation.y = -s * Math.PI / 2; scene.add(b.group);
      for (const z of [-14, 30, 74, 108]) mast(kit, steel, lit, s * 26, 0, z, 17, -s * 2.2);
    }
    for (const s of [-1, 1]) for (let z = -8; z < 110; z += 6) { kit.box(steel, 0.08, 2.6, 0.08, s * (ROAD + 0.75), 1.3, z); } // the catch fence
    for (const s of [-1, 1]) for (const y of [1.6, 2.1, 2.6]) kit.run(steel, V(s * (ROAD + 0.75), y, -8), V(s * (ROAD + 0.75), y, 110), 0.025);
    // the back of the grid: a third stand, and the box's legs
    const bs = grandstand(24, low ? 6 : 10, rng(633), low ? 2.2 : 1); bs.group.position.set(0, 0, -25); scene.add(bs.group); this.stands.push(bs);
    for (const s of [-1, 1]) for (const z of [-20.8, -17.2]) kit.run(steel, V(s * 3, 0, z), V(s * 3, 7.6, z), 0.2);
    scene.add(kit.build());
    this.gantry = startGantry(ROAD * 2 + 2.6, 7.2, glow); this.gantry.group.position.z = GANTRY; scene.add(this.gantry.group);
    this.big = bigScreen(26, 11.5, 1024); this.big.group.position.set(0, 18.5, 84); this.big.group.rotation.y = Math.PI; scene.add(this.big.group);
    for (const s of [-1, 1]) { const b = bigScreen(9, 5.2, 512); b.group.position.set(s * 20, 14, 88); b.group.rotation.y = Math.PI + s * 0.5; scene.add(b.group); this.side.push(b); }

    // the field: twenty, Fizz last
    const seen: ShipModel[] = [];
    for (let i = 0; i < 20; i++) {
      if (low && i > 3 && i < 14 && i % 2) continue;
      const mine = i === 19, m = buildShip(mine ? 'junky' : KINDS[i % KINDS.length], glow, env, mine ? undefined : PAINT[(i * 3) % PAINT.length]); seen.push(m);
      const b = new THREE.Box3().setFromObject(m.group), sz = b.getSize(new THREE.Vector3()), k = 4.7 / Math.max(sz.x, sz.z);
      m.group.scale.setScalar(k); m.lit.color.multiplyScalar(0.5); m.group.traverse(o => { if (o instanceof THREE.Sprite && !m.glows.includes(o)) o.scale.setScalar(0.2 / k); });
      scene.add(m.group); this.grid.push({ m, k, x: i % 2 ? 3.4 : -3.4, z: this.slot(i), a: mine ? 27 : 17 + rand() * 5, lag: mine ? 0.1 : 0.25 + rand() * 0.4 });
    }

    // Fizz's cockpit, open to the lights; Fizz in it, far too big a grin for twentieth
    this.pod = new THREE.Group(); this.pod.position.set(3.4, 0.55, this.slot(19)); this.pod.rotation.y = Math.PI; scene.add(this.pod); // (turned: he faces up the road)
    const pk = new PropKit(), shell = std(0x7a30d8, 0.35, 0.45), lime = std(0xb4ff3c, 0.5, 0.2), seat = std(0x1c1626, 0.9, 0.05), panel = std(0x20222c, 0.6, 0.5);
    for (const s of [-1, 1]) { pk.box(shell, 0.12, 0.42, 2.0, s * 0.56, 0.52, -0.25, 0, 0, s * 0.12); pk.box(lime, 0.03, 0.05, 2.0, s * 0.53, 0.75, -0.25); pk.box(panel, 0.2, 0.06, 0.7, s * 0.42, 0.52, -0.3); for (let i = 0; i < 5; i++) pk.box(i % 2 ? lime : steel, 0.03, 0.03, 0.03, s * 0.42, 0.56, -0.56 + i * 0.11); }
    pk.box(seat, 0.5, 0.8, 0.14, 0, 0.7, 0.36, 0.12); for (const s of [-1, 1]) pk.box(lime, 0.03, 0.74, 0.02, s * 0.2, 0.72, 0.28, 0.12); pk.box(seat, 0.62, 0.14, 0.6, 0, 0.28, 0.05); pk.box(seat, 0.36, 0.26, 0.14, 0, 1.34, 0.42); pk.box(shell, 1.1, 0.7, 0.14, 0, 0.75, 0.56);
    pk.cyl(steel, 0.03, 0.03, 0.72, 8, -0.36, 1.5, 0.6); pk.cyl(steel, 0.03, 0.03, 0.72, 8, 0.36, 1.5, 0.6); pk.cyl(steel, 0.03, 0.03, 0.78, 8, 0, 1.85, 0.6, 0, 0, Math.PI / 2); // the roll bar
    pk.box(panel, 1.0, 0.2, 0.3, 0, 0.6, -0.92, 0.3); pk.box(lime, 1.02, 0.02, 0.02, 0, 0.71, -0.84); pk.cyl(panel, 0.03, 0.03, 0.34, 8, 0, 0.62, -0.62, 1.1); pk.cyl(seat, 0.025, 0.025, 0.34, 8, 0, 0.72, -0.5, 0, 0, Math.PI / 2); for (const s of [-1, 1]) pk.cyl(seat, 0.03, 0.03, 0.13, 8, s * 0.17, 0.75, -0.5);
    this.pod.add(pk.build());
    const d = new Screen(0.5, 0.13, '#0a0612', 384); d.lines([{ text: 'P20 · FUEL 100 · COILS HOT', size: 34, color: '#b4ff3c', align: 'center', weight: 800 }]); d.mesh.position.set(0, 0.715, -0.9); d.mesh.rotation.x = -1.1; this.pod.add(d.mesh);
    this.fizz = character(FIZZ, { seated: true }); scene.add(this.fizz); this.champ = character(FIZZ); scene.add(this.champ);
    const fr = rigOf(this.fizz); fr.hipL.rotation.x = fr.hipR.rotation.x = 1.45; fr.knL.rotation.x = fr.knR.rotation.x = -0.9; fr.shL.rotation.x = fr.shR.rotation.x = 0.85; fr.elL.rotation.x = fr.elR.rotation.x = 0.75; restPose(this.fizz);
    this.redL = new THREE.PointLight(0xff2a18, 0, 14, 1.2); scene.add(this.redL); this.keyL = new THREE.PointLight(0xfff0e0, 0, 9, 1.4); scene.add(this.keyL);

    // the commentary box, over the back of the grid
    this.box = new THREE.Group(); this.box.position.copy(BOX); scene.add(this.box);
    const bk = new PropKit(), trim = std(0xc81e2a, 0.6, 0.3), desk = std(0x3a3f4c, 0.78, 0.1), foam = std(0x101114, 0.95, 0), carpet = std(0x252833, 0.95, 0.05);
    bk.box(carpet, 6.4, 0.12, 4.4, 0, 0, 0); bk.box(dark, 6.4, 0.2, 4.4, 0, 2.9, 0); for (const s of [-1, 1]) { bk.box(carpet, 0.14, 2.9, 4.4, s * 3.2, 1.45, 0); for (let i = 0; i < 6; i++) bk.box(foam, 0.06, 0.4, 0.55, s * 3.1, 1.5 + (i % 2) * 0.5, -1.6 + Math.floor(i / 2) * 0.7); }
    bk.box(carpet, 6.4, 2.9, 0.14, 0, 1.45, -2.2); bk.box(desk, 5.4, 0.08, 0.9, 0, 0.86, 1.25); bk.box(dark, 5.4, 0.8, 0.08, 0, 0.45, 1.6); bk.box(trim, 5.4, 0.05, 0.03, 0, 0.86, 0.79);
    for (const x of [-3.1, -1.05, 1.05, 3.1]) bk.box(steel, 0.07, 2.0, 0.07, x, 1.9, 2.15); bk.box(steel, 6.3, 0.08, 0.08, 0, 0.92, 2.15);
    for (const x of [-1.15, 1.15]) { bk.cyl(steel, 0.012, 0.012, 0.42, 6, x + 0.24, 1.08, 1.2, -0.5); bk.cyl(foam, 0.045, 0.045, 0.12, 10, x + 0.24, 1.29, 1.08, -0.9); bk.box(foam, 0.34, 0.02, 0.24, x - 0.34, 0.91, 1.1, 0, 0.2, 0); bk.cyl(white, 0.045, 0.04, 0.1, 12, x + 0.5, 0.95, 1.3); }
    this.box.add(bk.build());
    for (const [x, tx] of [[-1.15, 'P1'], [1.15, 'P2']] as const) { const m = new Screen(0.7, 0.42, '#060a12', 320); m.lines([{ text: 'KESTREL RING · LAP 3', size: 26, color: '#ffffff', weight: 900 }, { text: `${tx} VOLKOVA +0.4`, size: 24, color: '#ffd060' }, { text: 'P9 NACKLE  ▲ 11', size: 28, color: '#b4ff3c', weight: 900 }], '#c81e2a'); m.mesh.position.set(x - 0.28, 1.16, 1.45); m.mesh.rotation.y = Math.PI; m.mesh.rotation.x = 0; this.box.add(m.mesh); }
    const live = new Screen(0.8, 0.24, '#c81e2a', 256); live.lines([{ text: 'ON AIR', size: 46, color: '#ffffff', align: 'center', weight: 900 }]); live.mesh.position.set(0, 2.62, 2.0); live.mesh.rotation.y = Math.PI; this.box.add(live.mesh);
    [0x2a3a5a, 0x5a2a34].forEach((c, i) => { const g = character({ ...crewLook('coalition', rng(640 + i * 3), c), cap: 'headset', rank: undefined, kit: undefined }, { seated: true }); g.position.set(i ? 1.15 : -1.15, 0.06, 0.55); g.rotation.y = Math.PI + (i ? 0.12 : -0.12); this.box.add(g); this.talkers.push(g); });
    this.runner = character({ ...crewLook('coalition', rng(655), 0x16181e), cap: undefined, rank: undefined, kit: undefined }); restPose(this.runner); this.box.add(this.runner);
    const r = rigOf(this.runner); r.shR.rotation.x = 1.15; r.elR.rotation.x = 0.35; restPose(this.runner);
    this.slip = new Screen(0.34, 0.2, '#f2ead8', 512); this.slip.lines([{ text: 'FROM THE SPONSOR', size: 30, color: '#8a1a20', align: 'center', weight: 900 }, { text: 'STAY WITH THE RACE.', size: 46, color: '#15161a', align: 'center', weight: 900 }, { text: 'Whatever else comes in.', size: 32, color: '#3a3c44', align: 'center', weight: 600 }]);
    (this.slip.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.62); this.slip.mesh.rotation.set(-Math.PI / 2, 0, Math.PI); this.box.add(this.slip.mesh);
    const bl = new THREE.PointLight(0xffe2c0, 7, 7, 1.4); bl.position.set(0, 2.5, 0.3); this.box.add(bl);

    // the winner's step, confetti; far off over the stands, two fleets
    this.podium = new THREE.Group(); this.podium.position.set(0, 0, 36); scene.add(this.podium);
    const wk = new PropKit(); wk.cyl(white, 1.25, 1.4, 0.5, 40, 0, 0.25, 0); wk.cyl(trim, 1.28, 1.28, 0.08, 40, 0, 0.46, 0); wk.cyl(dark, 1.8, 2.0, 0.22, 40, 0, 0.11, 0); this.podium.add(wk.build());
    const one = new Screen(0.9, 0.36, '#e8eaee', 256); one.lines([{ text: '1', size: 74, color: '#c81e2a', align: 'center', weight: 900 }]); one.mesh.position.set(0, 0.24, -1.41); one.mesh.rotation.y = Math.PI; (one.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.55); this.podium.add(one.mesh);
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.045), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5, metalness: 0.2 }), low ? 160 : 520); this.confetti.frustumCulled = false; scene.add(this.confetti);
    const cc = new THREE.Color(); for (let i = 0; i < this.confetti.count; i++) { this.bits.push({ p: V((rand() - 0.5) * 11, rand() * 9, 30 + rand() * 12), r: V(rand() * 6, rand() * 6, rand() * 6), v: 0.7 + rand() * 0.7 }); this.confetti.setColorAt(i, cc.setHex([0xb4ff3c, 0x7a30d8, 0xffc020, 0xffffff, 0xc81e2a][i % 5])); }
    for (let i = 0; i < 26; i++) { const s = sprite(glow, WAR[i % 3], 60 + rand() * 150, 0); s.position.set(700 + (rand() - 0.5) * 1500 + (i % 2 ? 400 : -400), 3200 + (rand() - 0.5) * 420, 6400); scene.add(s); this.war.push({ s, ph: rand() * 20 }); }

    // the feed room: nine screens, one picture
    const w = new THREE.Group(); w.position.copy(WALL); scene.add(w);
    const fk = new PropKit(); fk.box(dark, 9, 5.4, 0.3, 0, 2.2, -0.32); fk.box(desk, 7.2, 0.1, 1.1, 0, -0.1, 2.3); fk.box(dark, 7.2, 1.3, 0.1, 0, -0.75, 2.0); fk.box(carpet, 14, 0.1, 9, 0, -1.4, 2);
    for (let i = 0; i < 60; i++) fk.box([steel, lime, trim, desk][i % 4 && i % 7 ? 0 : i % 4], 0.05, 0.03, 0.05, -3.2 + (i % 20) * 0.335, -0.03, 1.98 + Math.floor(i / 20) * 0.17);
    for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * 2.12, y = 2.2 + (1 - Math.floor(i / 3)) * 1.3, s = new Screen(1.98, 1.16, '#0a0c12', low ? 320 : 512); s.mesh.position.set(x, y, 0); w.add(s.mesh); this.feeds.push(s); for (const e of [-1, 1]) { fk.box(steel, 2.08, 0.04, 0.12, x, y + e * 0.6, -0.04); fk.box(steel, 0.04, 1.24, 0.12, x + e * 1.02, y, -0.04); } }
    w.add(fk.build());
    const off = new Screen(1.1, 0.32, '#07080b', 384); off.lines([{ text: 'FEED 10 · THE VEIL', size: 34, color: '#8a93a4', align: 'center', weight: 800 }, { text: 'HELD BY REQUEST', size: 34, color: '#ff5a4a', align: 'center', weight: 900 }], '#3a3f4c'); off.mesh.position.set(0, 0.3, 1.95); off.mesh.rotation.x = -0.25; w.add(off.mesh);
    const wl = new THREE.PointLight(0x9fc4ff, 9, 12, 1.4); wl.position.set(0, 2.4, 2.6); w.add(wl);
    this.face.onload = () => { this.faceIn = true; }; this.face.src = fizzFace;
    this.flashes = new Particles(low ? 80 : 220, glow, true, 0.1); scene.add(this.flashes.points);
    this.update(0, 800);
  }
  private slot(i: number) { return 57 - Math.floor(i / 2) * 5.6 - (i % 2) * 2.8; }
  get done() { return this.time >= this.length; }

  /** what the big screens carry; the crowd sees the same lie as everyone else */
  private paint(t: number) {
    const mode = t < C.board + 0.9 ? 'six' : t < T.note ? 'eleven' : t < T.go ? 'note' : t < T.win ? 'race' : 'won', tick = mode === 'note' ? Math.floor(t * 15) : 0, key = `${mode}${tick}${this.faceIn}`;
    if (key !== this.drawn) {
      this.drawn = key;
      for (const b of [this.big, ...this.side]) {
        const s = b.s, x = s.ctx, W = s.W, H = s.H;
        if (mode === 'note') { // one high note: the same wave on every screen in the place
          x.fillStyle = '#05070c'; x.fillRect(0, 0, W, H); x.strokeStyle = '#ffffff'; x.lineWidth = H * 0.018; x.shadowColor = '#8fd8ff'; x.shadowBlur = 18; x.beginPath();
          for (let i = 0; i <= 160; i++) { const u = i / 160, y = H * (0.5 + 0.3 * Math.sin(u * 60 + t * 40) * Math.sin(u * Math.PI)); if (i) x.lineTo(u * W, y); else x.moveTo(0, y); } x.stroke(); x.shadowBlur = 0;
          x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.font = `900 ${H * 0.12}px system-ui, sans-serif`; x.fillText('06:11:00', W / 2, H * 0.16); s.refresh();
        } else if (mode === 'won') this.feed(s, 'WINNER · FIZZ NACKLE', 'P20 → P1 · KESTREL RING');
        else if (mode === 'race') s.lines([{ text: 'LIVE · NINE SYSTEMS', size: H * 0.12, color: '#ff6a5a', align: 'center', weight: 900 }, { text: 'KESTREL RING', size: H * 0.24, color: '#ffffff', align: 'center', weight: 900 }, { text: 'LAP 3 / 12', size: H * 0.16, color: '#ffd060', align: 'center', weight: 800 }]);
        else s.lines([{ text: 'KESTREL RING · START', size: H * 0.1, color: '#9fb4d0', align: 'center', weight: 800 }, { text: mode === 'six' ? '06:00' : '06:11', size: H * 0.4, color: mode === 'six' ? '#ffffff' : '#ffd060', align: 'center', weight: 900 }, { text: mode === 'six' ? 'ON SCHEDULE' : 'MOVED AT THE SPONSOR\'S REQUEST', size: H * 0.08, color: mode === 'six' ? '#8aff9a' : '#ffd060', align: 'center', weight: 800 }]);
      }
    }
    if (t > T.win && t < T.win + 0.5 || (t > T.wall - 0.2 && !this.feeds[0].mesh.userData.done && this.faceIn)) { this.feeds.forEach(s => { this.feed(s, 'FIZZ NACKLE WINS', 'KESTREL RING · LIVE TO NINE SYSTEMS'); s.mesh.userData.done = this.faceIn; }); }
  }
  /** the picture every channel carried: his face, a LIVE bug, a strap */
  private feed(s: Screen, name: string, sub: string) {
    const x = s.ctx, W = s.W, H = s.H, g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#3a2a6a'); g.addColorStop(1, '#142a4a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (this.faceIn) { const k = Math.max(W / this.face.width, H / this.face.height) * 0.92; x.drawImage(this.face, (W - this.face.width * k) / 2, H * 0.02, this.face.width * k, this.face.height * k); }
    x.fillStyle = '#c81e2a'; x.fillRect(W * 0.04, H * 0.06, W * 0.17, H * 0.12); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `900 ${H * 0.09}px system-ui, sans-serif`; x.fillText('LIVE', W * 0.125, H * 0.152);
    x.fillStyle = 'rgba(8,10,18,0.86)'; x.fillRect(0, H * 0.76, W, H * 0.24); x.fillStyle = '#b4ff3c'; x.fillRect(0, H * 0.76, W, H * 0.014);
    x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = `900 ${H * 0.105}px system-ui, sans-serif`; x.fillText(name, W * 0.05, H * 0.875, W * 0.9); x.fillStyle = '#c8d0e0'; x.font = `700 ${H * 0.06}px system-ui, sans-serif`; x.fillText(sub, W * 0.05, H * 0.955, W * 0.9); s.refresh();
  }

  update(dt: number, viewH: number) {
    const shown = (this.time += dt), t = CLOCK(shown), rand = this.rand; dt = t - this.st; this.st = t;
    for (let i = 0; i < 5; i++) this.cues.run(t, `lamp${i}`, T.seat + 0.8 + i * 0.8, () => this.onNote?.('pulse'));
    this.cues.run(t, 'note', T.note, () => this.onNote?.('node'));
    this.cues.run(t, 'go', T.go + 0.15, () => this.onBlast?.(0.8, false, 0.15));
    this.cues.run(t, 'slip', C.slip, () => this.onClang?.(0.16));
    this.cues.run(t, 'won', T.win, () => this.onNote?.('great'));
    this.paint(t);
    this.ring.update(t, 0.07);

    const lamps = t < T.seat + 0.8 ? 0 : t < T.go ? Math.min(5, 1 + Math.floor((t - T.seat - 0.8) / 0.8)) : 0, note = t > T.note && t < T.go;
    this.gantry.set(lamps);
    // the crowd: happy, then stock still while it sounds, then on their feet
    const joy = t < T.note ? 0.45 : note ? 0 : t < T.win ? 0.8 : 1; this.stands.forEach((s, i) => s.update(t + i, joy));
    for (const b of [this.big, ...this.side]) for (const c of b.cones) c.position.z = -0.12 + (note ? 0.09 * Math.sin(t * 70) : 0.02 * Math.sin(t * 9));
    if (dt > 0 && !note && t > T.grid && t < T.wall) for (let i = 0; i < (joy > 0.7 ? 3 : 1); i++) if (rand() < 0.5 * comfort.flash + 0.1) {
      const s = this.stands[Math.floor(rand() * 3)], p = s.seats[Math.floor(rand() * s.seats.length)]; this.flashes.emit(s.group.localToWorld(_v.copy(p).add(_w.set(0, 1.15, 0.2))), 0.7 + rand() * 0.7, FLASH, t, 0.16);
    }
    this.flashes.update(t, viewH, dt);

    // the field: on the grid; gone; and, from the box, coming round again
    const u = t - T.go, inBox = t > T.box && t < T.win, seat = (t > T.seat && t < T.note) || (t > C.ears && t < T.go);
    this.grid.forEach((c, i) => {
      const g = c.m.group, mine = i === this.grid.length - 1; let z = c.z, y = 0.62 + 0.03 * Math.sin(t * 2.4 + i), x = c.x;
      if (inBox) { const q = ((t - T.box) * 46 + i * 9 + (i % 3) * 3) % 260; z = q - 40; x = c.x * 0.8 + Math.sin(i * 2.4) * 1.6; y = 1.1 + (i % 3) * 0.5; }
      else if (u > 0) { const e = Math.max(0, u - c.lag), q = t - C.chase; z = c.z + 0.5 * c.a * e * e; y += 0.5 * smooth(e / 0.8) + (i % 4) * 0.14;
        if (q > 0) { z = mine ? -9 + q * 12 + q * q * 7 : 6 + (19 - i) * 3.4 + q * 13; x = mine ? c.x - 3.2 * smooth(q / 0.9) + 3.4 * smooth((q - 1.5) / 0.9) : c.x * 1.25 + Math.sin(i * 2.4 + q) * 0.7; y = mine ? 1.5 + 0.7 * Math.sin(q * 2.2) : 1.1 + (i % 4) * 0.55; } }
      g.position.set(x, y, z); g.rotation.set(u > 0 && u < 1.6 && !inBox ? -0.07 * Math.sin(Math.min(1, u) * Math.PI) : 0, 0, mine && t > C.chase && t < T.box ? -0.5 * Math.cos((t - C.chase) * 2.6) : 0);
      g.visible = t > T.grid - 0.2 && t < T.win && !(mine && seat);
      const burn = u > 0 || inBox ? 1.5 : note ? 0.25 : 0.25 + 0.1 * Math.sin(t * 20 + i); c.m.flames.forEach((f, k) => { f.scale.y = c.m.baseFlame[k] * burn; });
    });

    // Fizz: strapped in; what the note does to those ears; on the step
    const won = t > T.win; this.pod.visible = this.fizz.visible = seat; this.champ.visible = won && t < T.wall; this.podium.visible = won;
    if (seat) {
      const fz = this.fizz, wide = t > C.ears;
      fz.position.set(3.4, 0.55 + 0.02 * Math.sin(t * 13), this.slot(19) + 0.02); fz.rotation.y = Math.PI;
      animateCharacter(fz, shown, wide ? { look: [Math.sin((t - C.ears) * 3.4) * 0.6, 0.06], body: 1, hands: 0 } : { gaze: _s.set(0, 6.5, GANTRY), body: 1, hands: 0 });
    } else if (won) {
      const fz = this.champ, r = rigOf(fz);
      fz.position.set(0, 0.5 + 0.1 * Math.abs(Math.sin(t * 4.2)), 36); fz.rotation.y = 0; animateCharacter(fz, shown, { talk: win(t, T.win, C.sky, 0.2, 0.4), look: [Math.sin(t * 1.4) * 0.35, 0.12], hands: 0 });
      r.shR.rotation.x = 2.85 + Math.sin(t * 7) * 0.1; r.elR.rotation.x = 0.2; r.shL.rotation.x = 2.5 + Math.sin(t * 7 + 1) * 0.14; r.shL.rotation.z = -0.4; r.elL.rotation.x = 0.35;
    }
    this.redL.position.set(2.0, 2.6, this.slot(19) + 3.2); this.redL.intensity = seat ? lamps * 1.5 : 0; this.keyL.position.set(won ? -1.6 : 4.6, won ? 3.2 : 2.6, won ? 32.6 : this.slot(19) + 2.2); this.keyL.intensity = seat ? 7 : won && t < T.wall ? 20 : 0;

    // the box: two people paid to talk, and a slip of paper
    this.box.visible = inBox || t < T.box; if (inBox) {
      this.talkers.forEach((g, i) => animateCharacter(g, shown, { talk: i ? 0 : win(t, T.box, C.slip - 0.4, 0.2, 0.3), look: i ? [t > 27 ? -0.5 : 0.1, 0] : [t > C.slip - 0.7 ? 0.35 : 0, t > C.slip - 0.7 ? -0.3 : 0], hands: 0.5 }));
      const k = smooth((t - T.box - 0.9) / 1.5); this.runner.position.set(0.12, 0.06, -1.7 + k * 1.75); this.runner.rotation.y = Math.PI; animateCharacter(this.runner, shown, { look: [0, -0.25], hands: 0 }); this.runner.visible = t < C.slip + 0.1;
      this.slip.mesh.position.set(-0.28, 0.915, 1.02); this.slip.mesh.visible = t > C.slip - 0.5;
    }

    this.confetti.visible = won && t < T.wall; if (this.confetti.visible) { this.bits.forEach((b, i) => { b.p.y -= dt * b.v; if (b.p.y < 0) b.p.y += 9; _q.setFromEuler(_e.set(b.r.x + t * 3.1, b.r.y + t * 2.3, b.r.z)); this.confetti.setMatrixAt(i, _m.compose(_v.copy(b.p).add(_w.set(Math.sin(t * 1.5 + b.r.x) * 0.3, 0, 0)), _q, _s.setScalar(1))); }); this.confetti.instanceMatrix.needsUpdate = true; }
    for (const w of this.war) { const f = Math.sin(t * 3.1 + w.ph) * Math.sin(t * 7.3 + w.ph * 2); w.s.material.opacity = t > T.win && t < T.wall ? Math.max(0, f) ** 2 * 0.9 : 0; }
    this.updateCamera(t);
  }

  private updateCamera(t: number) {
    const cam = this.camera, look = _w, Z = this.slot(19); let near = 0.05, fov = 44;
    if (t < T.grid) { // the Ring, live
      const k = smooth(t / T.grid); near = 20; fov = 38; cam.position.copy(RING_AT).add(lerpV(V(-900, 1500, -4300), V(-500, 1150, -3500), k, _v)); look.copy(RING_AT).add(_s.set(0, -60, 0));
    } else if (t < C.board) { // twentieth
      const k = smooth((t - T.grid) / (C.board - T.grid)); fov = 42; lerpV(V(6.4, 1.15, Z - 8.5), V(5.4, 1.5, Z - 6.2), k, cam.position); look.set(-0.6, 4.6, 46);
    } else if (t < T.seat) { // the board: moved, by eleven minutes
      const k = smooth((t - C.board) / (T.seat - C.board)); fov = 34; lerpV(V(-3.4, 3.2, 28), V(-2.6, 4.2, 33), k, cam.position); look.set(0, 14.6, 84);
    } else if (t < C.lamps) { // Fizz
      const k = smooth((t - T.seat) / (C.lamps - T.seat)); fov = 33; lerpV(V(4.2, 1.8, Z + 1.95), V(4.05, 1.76, Z + 1.7), k, cam.position); look.set(3.36, 1.42, Z);
    } else if (t < T.note) { // the lights, over his shoulder
      const k = smooth((t - C.lamps) / (T.note - C.lamps)); fov = 30; lerpV(V(4.1, 2.95, Z - 3.1), V(4.0, 2.9, Z - 2.7), k, cam.position); look.set(0.9, 4.1, GANTRY);
    } else if (t < C.ears) { // every speaker in the place
      const k = smooth((t - T.note) / (C.ears - T.note)); fov = 40; lerpV(V(4.2, 9.2, 67.5), V(5.2, 10.4, 69), k, cam.position); look.set(10.4, 17.6, 84);
    } else if (t < T.go) { // it isn't the beep
      const k = smooth((t - C.ears) / (T.go - C.ears)); fov = 26; lerpV(V(2.75, 1.6, Z + 1.95), V(2.85, 1.58, Z + 1.7), k, cam.position); look.set(3.4, 1.5, Z);
    } else if (t < C.chase) { // twenty of them, over the lens
      const k = (t - T.go) / (C.chase - T.go); fov = 46; cam.position.set(0.5, 0.42, 34 + k * 2); look.set(0.1, 1.5 + k * 0.6, 10);
      if (t > C.behind) { cam.position.set(-1.2, 0.5, 31); look.set(0.4, 2.4, 60); } // and gone
    } else if (t < T.box) { // from last
      const me = this.grid[this.grid.length - 1].m.group.position, k = smooth((t - C.chase) / (T.box - C.chase)); fov = 56; cam.position.set(me.x + 0.9, me.y + 1.35, me.z - 6.8 + k * 1.2); look.set(me.x * 0.5, me.y + 0.8, me.z + 22);
    } else if (t < C.slip) { // the box
      const k = smooth((t - T.box) / (C.slip - T.box)); fov = 46; cam.position.copy(BOX).add(lerpV(V(2.1, 1.95, -1.9), V(1.7, 1.85, -1.55), k, _v)); look.copy(BOX).add(_s.set(-0.6, 0.95, 3));
    } else if (t < T.win) { // the slip
      const k = smooth((t - C.slip) / (T.win - C.slip)); fov = 30; cam.position.copy(BOX).add(lerpV(V(-0.1, 1.75, 0.42), V(-0.2, 1.58, 0.56), k, _v)); look.copy(BOX).add(_s.set(-0.27, 0.92, 1.06));
    } else if (t < T.wall) { // Fizz wins; and, a long way over his head
      const k = smooth((t - T.win) / (C.sky - T.win)), up = smooth((t - C.sky + 0.5) / 2.4); fov = 36; lerpV(V(-1.3, 0.8, 32.2), V(-0.8, 0.95, 32.7), k, cam.position); cam.position.y += up * 1.6; look.set(-0.1, 1.45, 36).lerp(_s.set(3.2, 17.5, 64), up);
    } else { // everybody was watching
      const k = smooth((t - T.wall) / 5.6); fov = 40; cam.position.copy(WALL).add(lerpV(V(0, 2.2, 2.2), V(0.5, 1.75, 7.0), k, _v)); look.copy(WALL).add(lerpV(V(0, 2.2, 0), V(0, 1.75, 0), k, _s));
    }
    cam.near = near; cam.fov = fov; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.lookAt(look);
  }

  dispose() { this.face.onload = null; disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]); }
}
