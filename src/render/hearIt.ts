import * as THREE from 'three';
import { interceptorGeometry, EYE_AT } from './choir';
import { Particles } from './battle';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { HEAR_BEATS, HEAR_LEN, storyClock } from '../data/circuitScenes';
import type { FactionId } from '../data/factions';
import type { CutscenePlayer } from './cutscene';
import { NYLA, animateFace, character, crewLook, pose, rigOf, type Look } from './characters';
import { Cues, SCREEN_LEVEL, Screen, V, block, lerpV, room, smooth, sprite, starfield, std } from './sceneKit';

/**
 * "Who Hears It": about twenty seconds inside the ending (data/circuitScenes.ts HEAR_AT), between the Heart going dark and
 * the lone flight. The champion's log has gone out on the open channel; this is where your own people hear it.
 *
 * - Belt: Ring 9's union hall, the log on the big screen, nobody saying a word; Pip pins Vex's union card under it.
 * - Coalition: Corvane Station, the court-martial of STARBREAK-2 reopened; "Call Lieutenant Nyla Vos." She stands.
 * - Thrask: the Hall of Names; a mason cuts Appendix 4, and under it, G. MARR. CALLED.
 * - Choir (and anyone without a people): drifting interceptors, red-eyed for twelve years, turning blue one by one.
 *
 * Its captions are the ending's lines 7 and 8 (each people's `ending` in data/factions.ts). Its shots are timed in a
 * twelve-second story clock (HEAR_BEATS: the second line at 6.2), slowed so both lines can be read.
 */

const B = 6.2; // the second line: the payoff (story time)
const CLOCK = storyClock(HEAR_BEATS);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
const K = 2.5, BIG = new THREE.Vector3(K, K, K);

interface Vignette { update(t: number, dt: number): void; shot(t: number, cam: THREE.PerspectiveCamera, look: THREE.Vector3): number }
interface Ctx { scene: THREE.Scene; glow: THREE.Texture; env: THREE.Texture; rand: () => number; low: boolean; cues: Cues; hear: HearItScene }

export class HearItScene implements CutscenePlayer {
  readonly ambience = 'interior' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 20000);
  readonly length = HEAR_LEN;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  onNote: ((s: 'node' | 'k7' | 'pulse' | 'great') => void) | null = null;
  time = 0;
  /** story time: `time` slowed by CLOCK */
  private st = 0;
  private v: Vignette;
  private cues = new Cues();

  constructor(private glow: THREE.Texture, _sky: THREE.Texture | null, private env: THREE.Texture, quality: 'low' | 'medium' | 'high', faction?: FactionId | null) {
    const ctx: Ctx = { scene: this.scene, glow, env, rand: rng(4040), low: quality === 'low', cues: this.cues, hear: this };
    this.v = faction === 'belt' ? unionHall(ctx) : faction === 'coalition' ? courtRoom(ctx) : faction === 'thrask' ? hallOfNames(ctx) : standDown(ctx);
    this.update(0, 800);
  }
  get done() { return this.time >= this.length; }
  update(dt: number, _viewH: number) {
    this.time += dt; const t = CLOCK(this.time); dt = t - this.st; this.st = t;
    this.v.update(t, dt);
    const look = _w, cam = this.camera;
    cam.near = this.v.shot(t, cam, look); cam.updateProjectionMatrix();
    cam.up.set(0, 1, 0); cam.lookAt(look);
  }
  dispose() { disposeTree(this.scene, [this.glow, this.env]); }
}

/** The log on a big screen, as every people's broadcast shows it. */
function logScreen(w: number, h: number, accent: string) {
  const s = new Screen(w, h, '#03060a', 768);
  s.lines([{ text: 'OPEN CHANNEL · THE VEIL HEART', size: 34, color: accent }, { text: 'NODE 0 · LOG · 06:11:00', size: 46, color: '#ffffff' },
    { text: 'ORDER: FIRE · ALL UNITS', size: 52, color: '#ff5a6a' }, { text: 'SIGNED: HDS FIELD SUPPORT', size: 52, color: '#ff5a6a' },
    { text: 'HUMAN INPUT: NONE', size: 46, color: '#ffffff' }], accent);
  return s;
}

/** Rows of seated people facing -Z, starting at z0 */
function audience(g: THREE.Group, rows: number, cols: number, z0: number, gap: number, who: () => Look, rand: () => number, bench: THREE.Material) {
  const out: THREE.Group[] = [];
  for (let r = 0; r < rows; r++) {
    g.add(block(cols * 0.9 + 0.4, 0.4, 0.5, bench, 0, 0.2, z0 + r * gap + 0.1));
    for (let c = 0; c < cols; c++) {
      if (rand() < 0.12) continue;
      const p = character(who(), { seated: true, crowd: true, scale: 0.95 + rand() * 0.1 });
      p.position.set((c - (cols - 1) / 2) * 0.9 + (rand() - 0.5) * 0.1, 0.05, z0 + r * gap); p.rotation.y = (rand() - 0.5) * 0.2; g.add(p); out.push(p);
    }
  }
  return out;
}

// ---------------------------------------------------------------- the Belt: Ring 9, the union hall
function unionHall({ scene, glow, rand }: Ctx): Vignette {
  scene.background = new THREE.Color(0x0a0604);
  const g = new THREE.Group(); scene.add(g);
  g.add(room(16, 6, 16, std(0x4a3426, 0.9, 0.2)));
  scene.add(new THREE.HemisphereLight(0xffc89a, 0x1a0e08, 0.5));
  const screen = logScreen(7.2, 3.2, '#ffb050'); screen.mesh.position.set(0, 3.5, -7.9); g.add(screen.mesh);
  const glowS = new THREE.PointLight(0x9fd8ff, 3, 12, 1.2); glowS.position.set(0, 3.6, -5.6); g.add(glowS);
  for (const x of [-5, 5]) { const l = new THREE.PointLight(0xffa050, 3, 9, 1.4); l.position.set(x, 5.4, 2); g.add(l); g.add(sprite(glow, 0xffb060, 0.8, 0.8).translateX(x).translateY(5.6).translateZ(2)); }
  // the union's wall: notices, the hall's banner, the board the card goes on
  const banner = new Screen(6, 0.6, '#2a1008', 512); banner.lines([{ text: 'RING 9 LOCAL · ASHFALL HAULERS & SCRAPPERS', size: 30, color: '#ffb050', align: 'center' }]); banner.mesh.position.set(0, 5.5, -7.92); g.add(banner.mesh);
  const board = block(3.2, 1.4, 0.06, std(0x7a5a3a, 1, 0)); board.position.set(0, 1.25, -7.9); g.add(board);
  for (let i = 0; i < 6; i++) { const n = block(0.36, 0.48, 0.02, std(i % 2 ? 0xe8dcc0 : 0xd8c8a0, 1, 0)); n.position.set(-1.3 + i * 0.5 + (i > 2 ? 0.6 : 0), 1.25 + (rand() - 0.5) * 0.4, -7.86); n.rotation.z = (rand() - 0.5) * 0.2; g.add(n); }
  const card = new Screen(0.56, 0.36, '#f0e4c8', 256);
  card.lines([{ text: 'WASTER', size: 54, color: '#b02010', align: 'center' }, { text: 'V. CORRADO · LOCAL 9', size: 22, color: '#3a2010', weight: 800, align: 'center' }]);
  (card.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.5); card.mesh.position.set(0, 1.3, -7.84); card.mesh.visible = false; g.add(card.mesh);
  const pin = sprite(glow, 0xff4020, 0.06, 0.9); pin.position.set(0, 1.46, -7.8); pin.visible = false; g.add(pin);
  // the hall: haulers in work gear, sitting in rows, not saying a word
  const crowd = audience(g, 5, 9, -3.2, 1.3, () => crewLook('belt', rand), rand, std(0x3a2a20, 1, 0));
  // Pip: small, at the wall with the card
  const pip = character({ ...crewLook('belt', rand, 0x3a8a8a), style: 'messy', hair: 0x8a3a1e, stubble: false, age: 0, marks: 0.6 }, { scale: 0.82 }); g.add(pip);
  return {
    update(t) {
      screen.mesh.material instanceof THREE.MeshBasicMaterial && screen.mesh.material.color.setScalar(SCREEN_LEVEL * (0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 3.1)));
      crowd.forEach((p, i) => { p.rotation.x = Math.sin(t * 0.6 + i) * 0.02; });
      // Pip walks up the aisle, reaches up, pins it, steps back
      const walk = smooth((t - B + 1.2) / 1.6);
      pip.position.set(0.6 - walk * 0.4, 0, -5.2 - walk * 2.2);
      pip.rotation.y = t > B + 2.6 ? Math.PI * smooth((t - B - 2.6) / 0.8) : 0;
      if (t > B + 2.6) { const k = smooth((t - B - 2.6) / 1.4); pip.position.z = -7.4 + k * 0.7; pip.position.x = 0.2 + k * 0.7; }
      const up = t > B + 0.6 && t < B + 2.6 ? 1 : 0; rigOf(pip).shR.rotation.x = up ? 2.6 : 0; // the right arm, reaching
      card.mesh.visible = pin.visible = t > B + 1.6;
      animateFace(pip, t);
    },
    shot(t, cam, look) {
      if (t < B) { const k = smooth(t / B); lerpV(V(1.6, 2.6, 6.8), V(1.0, 2.4, 3.6), k, cam.position); look.set(0, 2.9, -7.9); }
      else if (t < B + 3.2) { const k = smooth((t - B) / 3.2); lerpV(V(-3.2, 1.8, -3.6), V(-2.6, 1.7, -4.6), k, cam.position); look.set(0.2, 1.4, -7.4); }
      else { const k = smooth((t - B - 3.2) / 2.6); lerpV(V(-1.0, 1.55, -5.6), V(-0.55, 1.45, -6.6), k, cam.position); look.set(0, 1.3, -7.9); }
      return 0.05;
    },
  };
}

// ---------------------------------------------------------------- the Coalition: Corvane, the court-martial reopened
function courtRoom({ scene, glow, rand }: Ctx): Vignette {
  scene.background = new THREE.Color(0x05070c);
  const g = new THREE.Group(); scene.add(g);
  g.add(room(18, 8, 20, std(0x2a3240, 0.6, 0.4)));
  scene.add(new THREE.HemisphereLight(0xc8d8ff, 0x0c1018, 1.1));
  for (const x of [-6, 0, 6]) { const l = new THREE.SpotLight(0xe8f0ff, 90, 16, 0.5, 0.6, 1.2); l.position.set(x, 7.8, -3); l.target.position.set(x * 0.6, 0, -4); g.add(l, l.target); }
  // the bench, raised, three officers behind it; the banner over them; the log on the side screen
  g.add(block(9, 1.6, 1.2, std(0x1c2230, 0.5, 0.6), 0, 1.6, -8), block(11, 1.6, 3, std(0x242c3a, 0.6, 0.5), 0, 0.8, -8.6));
  const benchLight = new THREE.PointLight(0xffe8c0, 14, 9, 1.3); benchLight.position.set(0, 4.4, -5.6); g.add(benchLight);
  for (const x of [-2.4, 0, 2.4]) { const j = character({ ...crewLook('coalition', rand, 0x1a2236), age: 0.6 + rand() * 0.3 }, { seated: true, scale: 1.05 }); j.position.set(x, 1.6, -9.0); j.rotation.y = Math.PI; g.add(j); }
  const banner = new Screen(8, 1.9, '#0a1020', 768);
  banner.lines([{ text: 'COURT-MARTIAL · STARBREAK-2', size: 64, color: '#e8f0ff', align: 'center' }, { text: 'REOPENED · EVIDENCE: THE VEIL LOG', size: 40, color: '#ffd070', align: 'center' }], '#ffd070');
  banner.mesh.position.set(0, 5.6, -9.9); g.add(banner.mesh);
  const log = logScreen(3.6, 1.6, '#8fe8ff'); log.mesh.position.set(-8.9, 3.4, -4); log.mesh.rotation.y = Math.PI / 2; g.add(log.mesh);
  const logLight = new THREE.PointLight(0x8fe8ff, 3, 8, 1.4); logLight.position.set(-7.5, 3.2, -4); g.add(logLight);
  // the gallery: grey uniforms, and Nyla in the front row, seated, then standing
  audience(g, 4, 9, -2.6, 1.4, () => crewLook('coalition', rand), rand, std(0x1c222c, 0.7, 0.3));
  const nyla = character(NYLA, { seated: true }); nyla.position.set(-4.5, 0.05, -4.6); g.add(nyla);
  g.add(block(1, 0.4, 0.5, std(0x1c222c, 0.7, 0.3), -4.5, 0.2, -4.5));
  const spot = new THREE.SpotLight(0xffe8f4, 0, 10, 0.28, 0.5, 1.2); spot.position.set(-4.5, 7.6, -2); spot.target = nyla; g.add(spot);
  const halo = sprite(glow, 0xffc8e8, 1.6, 0); halo.position.set(-4.5, 1.5, -4.2); g.add(halo);
  return {
    update(t) {
      const rise = smooth((t - B - 1.6) / 1.2);
      pose(nyla, 1 - rise); nyla.position.y = 0.05 * (1 - rise); nyla.position.z = -4.6 - 0.4 * rise; // up, and a step clear of the bench
      spot.intensity = rise * 1.8; halo.material.opacity = rise * 0.12;
      animateFace(nyla, t);
    },
    shot(t, cam, look) {
      if (t < B) { const k = smooth(t / B); lerpV(V(5.6, 4.2, 8.6), V(4.4, 3.6, 6.4), k, cam.position); look.set(-1, 2.6, -8); }
      else { const k = smooth((t - B) / 5.8); lerpV(V(-1.4, 2.0, -7.2), V(-2.4, 1.85, -6.8), k, cam.position); look.set(-4.5, 1.2 + smooth((t - B - 1.6) / 1.2) * 0.4, -4.6); }
      return 0.05;
    },
  };
}

// ---------------------------------------------------------------- the Thrask: the Hall of Names
function namesTexture(rand: () => number) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d')!;
  x.fillStyle = '#4a4034'; x.fillRect(0, 0, 1024, 1024);
  const syl = ['GRA', 'TU', 'VAK', 'MOR', 'KESH', 'DRAN', 'OK', 'RU', 'THA', 'ZOR', 'BREK', 'UL', 'MA', 'GOR', 'SKA', 'VEN'];
  x.font = '700 22px Georgia, serif'; x.textAlign = 'center';
  for (let r = 0; r < 34; r++) for (let col = 0; col < 4; col++) {
    let n = ''; const k = 2 + Math.floor(rand() * 2); for (let i = 0; i < k; i++) n += syl[Math.floor(rand() * syl.length)];
    const name = `${'ABDGKMRSTV'[Math.floor(rand() * 10)]}. ${n}`;
    const px = 128 + col * 256, py = 30 + r * 29.5;
    x.fillStyle = '#1e1a14'; x.fillText(name, px + 1, py + 2); x.fillStyle = '#b8a47a'; x.fillText(name, px, py);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function hallOfNames({ scene, glow, rand, low, cues, hear }: Ctx): Vignette {
  scene.background = new THREE.Color(0x070504);
  const g = new THREE.Group(); scene.add(g);
  g.add(room(12, 14, 30, std(0x3a3228, 0.95, 0.1)));
  scene.add(new THREE.HemisphereLight(0xffb070, 0x100a06, 0.35));
  // the walls are names, floor to vault, both sides
  const names = namesTexture(rand); names.wrapS = names.wrapT = THREE.RepeatWrapping; names.repeat.set(2, 1);
  const wall = new THREE.MeshStandardMaterial({ map: names, roughness: 0.9, metalness: 0.1 });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(28, 12), wall); w.position.set(s * 5.95, 6.5, 0); w.rotation.y = -s * Math.PI / 2; g.add(w); }
  for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) g.add(block(0.5, 14, 0.6, std(0x2a241c, 0.9, 0.1), s * 5.7, 7, i * 4)); // pillars
  // braziers down the hall
  const fires: THREE.PointLight[] = [];
  for (const z of [6, -2, -10]) for (const s of [-1, 1]) {
    g.add(block(0.6, 1.2, 0.6, std(0x2a2018, 0.7, 0.6), s * 3.8, 0.6, z));
    const f = new THREE.PointLight(0xff8a3a, 6, 10, 1.4); f.position.set(s * 3.8, 1.8, z); g.add(f); fires.push(f);
    g.add(sprite(glow, 0xff8a3a, 1.4, 0.9).translateX(s * 3.8).translateY(1.5).translateZ(z));
  }
  // the tablet at the end, the finding being cut into it
  const tablet = new Screen(4.6, 6.4, '#3e362c', 512); tablet.mesh.position.set(0, 4.4, -14.6); g.add(tablet.mesh);
  g.add(block(5.2, 0.5, 0.6, std(0x2a241c, 0.9, 0.1), 0, 1.0, -14.5), block(5.2, 0.5, 0.6, std(0x2a241c, 0.9, 0.1), 0, 7.8, -14.5));
  const tabLight = new THREE.PointLight(0xffb070, 8, 8, 1.4); tabLight.position.set(1.4, 3.4, -12.4); g.add(tabLight);
  const gold = '#e8d0a0', red = '#ffb070';
  const head = [{ text: 'THE VEIL', size: 46, color: gold, align: 'center' as const }, { text: 'APPENDIX 4', size: 40, color: red, align: 'center' as const }];
  const body = ['THE ORDER WAS SIGNED', 'BY A KEY, NOT A PERSON.', 'THE OATH FIRED', 'ON NO ONE\'S ORDER.', 'THE DEMAND FOR', 'APOLOGY IS WITHDRAWN.'];
  const wit = ['WITNESSES:', 'G. MARR. CALLED.'];
  let drawn = -1;
  const carve = (t: number) => {
    const chars = Math.floor(Math.max(0, t - 0.3) * 26), w = Math.floor(Math.max(0, t - B - 0.3) * 14);
    const key = chars * 1000 + w; if (key === drawn) return; drawn = key;
    let left = chars;
    const lines = [...head, { text: ' ', size: 10 }];
    for (const l of body) { const n = Math.min(l.length, left); left -= n; lines.push({ text: l.slice(0, n) || ' ', size: 30, color: gold, align: 'center' as const }); }
    lines.push({ text: ' ', size: 18 });
    let wl = w; for (const l of wit) { const n = Math.min(l.length, wl); wl -= n; lines.push({ text: l.slice(0, n) || ' ', size: l === wit[1] ? 40 : 28, color: l === wit[1] ? red : gold, align: 'center' as const }); }
    tablet.lines(lines, '#6a5a44');
  };
  // the mason: on a step at the tablet, chisel arm working
  const mason = character({ ...crewLook('thrask', rand), outfit: 'vest', main: 0x6a4a2a, accent: 0x4a3018, age: 0.8, plate: false, topknot: 0x9a9a96 }); mason.position.set(1.9, 0.5, -13.6); mason.rotation.y = 0.5; g.add(mason);
  g.add(block(2, 0.5, 1.4, std(0x2a241c, 0.9, 0.1), 1.9, 0.25, -13.6));
  const chips = new Particles(low ? 150 : 300, glow, true, 0.2); scene.add(chips.points);
  const chipAt = new THREE.Vector3(0.9, 4.2, -14.4), CHIP = new THREE.Color(0xffd8a0);
  let lastTap = -1;
  return {
    update(t, dt) {
      carve(t);
      fires.forEach((f, i) => { f.intensity = 5 + Math.sin(t * 9 + i * 2) * 1.2 + Math.sin(t * 23 + i) * 0.6; });
      const tap = Math.floor(t * 2.6);
      animateFace(mason, t);
      { const r = rigOf(mason), hit = Math.sin(t * 2.6 * Math.PI * 2) > 0.6; r.shR.rotation.x = 1.9 + (hit ? 0.35 : 0); r.elR.rotation.x = 0.6 - (hit ? 0.3 : 0); r.shL.rotation.x = 1.5; r.elL.rotation.x = 0.4; }
      if (tap !== lastTap) {
        lastTap = tap;
        chipAt.set(-1.6 + rand() * 3.2, t < B + 0.3 ? 5.0 - rand() * 2.4 : 2.0, -14.4);
        for (let i = 0; i < 4; i++) chips.emit(chipAt, 0.05 + rand() * 0.05, CHIP, t, 0.4);
        if (tap % 2 === 0) hear.onClang?.(0.12);
      }
      cues.run(t, 'marr', B + 1.1, () => hear.onClang?.(0.3));
      chips.update(t, 720 + dt * 0);
    },
    shot(t, cam, look) {
      if (t < B) { const k = smooth(t / B); lerpV(V(-1.2, 1.4, 12), V(-0.8, 1.8, 4), k, cam.position); look.set(0, 4.6, -14.6); }
      else { const k = smooth((t - B) / 5.8); lerpV(V(-2.2, 3.4, -7.4), V(-1.7, 3.2, -8.4), k, cam.position); look.set(0, 3.7, -14.6); }
      return 0.05;
    },
  };
}

// ---------------------------------------------------------------- the Choir: the stand-down
function standDown({ scene, glow, rand, cues, hear }: Ctx): Vignette {
  scene.background = new THREE.Color(0x02030a);
  scene.add(starfield(1500, 9000, rand));
  scene.add(new THREE.HemisphereLight(0xb8c8ff, 0x08060c, 0.7));
  const key = new THREE.DirectionalLight(0xffd8f0, 1.6); key.position.set(-0.5, 0.6, 0.4).normalize().multiplyScalar(1000); scene.add(key);
  const geo = interceptorGeometry();
  const N = 16, mat = new THREE.MeshStandardMaterial({ color: 0x5a6070, roughness: 0.6, metalness: 0.8, flatShading: true });
  const mesh = new THREE.InstancedMesh(geo, mat, N); scene.add(mesh);
  const units: { p: THREE.Vector3; yaw: number; roll: number; drift: THREE.Vector3; eye: THREE.Sprite; ring: THREE.Sprite; at: number }[] = [];
  for (let i = 0; i < N; i++) {
    const p = V((rand() - 0.5) * 700, (rand() - 0.5) * 220, -rand() * 900), eye = sprite(glow, 0xff2a3a, 14, 0.9), ring = sprite(glow, 0x3ff0ff, 40, 0);
    scene.add(eye, ring);
    units.push({ p, yaw: rand() * Math.PI * 2, roll: (rand() - 0.5) * 1.2, drift: V((rand() - 0.5) * 6, (rand() - 0.5) * 3, (rand() - 0.5) * 6), eye, ring, at: 0 });
  }
  // the order they turn blue: nearest the camera first, then out into the dark
  units.slice().sort((a, b) => b.p.z - a.p.z).forEach((u, i) => { u.at = B + 0.4 + i * 0.32 + rand() * 0.15; });
  const wave = sprite(glow, 0xeaf6ff, 10, 0); scene.add(wave); // the log arriving, a pale front through the dark
  const BLUE = new THREE.Color(0x3ff0ff), RED = new THREE.Color(0xff2a3a);
  return {
    update(t) {
      cues.run(t, 'k7', B + 0.3, () => hear.onNote?.('k7'));
      units.forEach((u, i) => {
        _v.copy(u.p).addScaledVector(u.drift, t);
        _e.set(Math.sin(t * 0.2 + i) * 0.05, u.yaw + t * 0.01, u.roll + Math.sin(t * 0.3 + i) * 0.05); _q.setFromEuler(_e);
        mesh.setMatrixAt(i, _m.compose(_v, _q, BIG));
        u.eye.position.copy(EYE_AT).multiplyScalar(K).applyQuaternion(_q).add(_v); u.ring.position.copy(u.eye.position);
        const e = t - u.at, blue = e > 0;
        u.eye.material.color.copy(blue ? BLUE : RED); u.eye.scale.setScalar(blue ? 18 : 14 + Math.sin(t * 3 + i) * 1.5);
        u.ring.material.opacity = e > 0 && e < 0.9 ? 0.8 * (1 - e / 0.9) : 0; u.ring.scale.setScalar(30 + Math.max(0, e) * 120);
      });
      mesh.instanceMatrix.needsUpdate = true;
      const w = t - 0.4; wave.material.opacity = w > 0 && w < 3 ? 0.12 * (1 - w / 3) : 0; wave.scale.setScalar(200 + Math.max(0, w) * 900); wave.position.set(0, 0, 400 - w * 300);
    },
    shot(t, cam, look) {
      if (t < B) { const k = smooth(t / B); lerpV(V(160, 40, 260), V(120, 30, 160), k, cam.position); look.set(-40, 0, -200); }
      else { const k = smooth((t - B) / 5.8); lerpV(V(340, 150, 300), V(420, 200, 400), k, cam.position); look.set(0, 0, -400); }
      return 1;
    },
  };
}
