import * as THREE from 'three';
import { Blasts, Bolts, Particles } from './battle';
import { box, glowSprite } from './ashfall';
import { Screen, softEdge } from './sceneKit';
import { buildCapital } from './capitalRegistry';
import { FRAGMENT_KINDS, STRIPES, fragmentGeometry } from './fragments';
import { PLANET_DIR } from './sky';
import { rng } from '../core/rng';
import { disposeTree } from './dispose';
import { CIRCUIT_SCENES, storyClock } from '../data/circuitScenes';
import type { CutscenePlayer } from './cutscene';
import { Pack, V, along, label, lens, showLabel, smooth, win } from './openerKit';
import { blink as blinkRate } from './comfort';

/**
 * Circuit 03's opener, "Standing Order", in about 66 seconds (shot in 38 seconds of story time, slowed so each line can
 * be read). Jadeheart's orbit: the gas giant behind, the siege's defence platforms still on station with no one aboard.
 * A derelict drifts across their line and they take it apart. One platform's console: the standing order, issued by
 * Choir Node 0, never cancelled. A single note comes in from the Veil Heart, and every battery's eye turns to it at
 * once. Then the racers go through the crossfire. Captions are DOM (ui/cutsceneUi.ts). Racing runs +Z along x = y = 0;
 * the planet is behind the start (-Z).
 */

const LENGTH = CIRCUIT_SCENES.c3.length;
/** the scene's own clock (see `beats` in data/circuitScenes.ts): the shots below are timed in it, to STORY_END */
const CLOCK = storyClock(CIRCUIT_SCENES.c3.beats), STORY_END = CLOCK(LENGTH);
const SHOT = { orbit: 4.8, platforms: 9.4, fire: 14.0, order: 18.6, note: 23.4, race: 28.2, end: 33.8 };
const PLATFORMS = [V(330, 70, 300), V(-350, -50, 900), V(320, -90, 1500), V(-330, 110, 2100)];
/** the console the camera reads, on the first platform's face toward the line */
const CONSOLE = V(PLATFORMS[0].x - 56.5, PLATFORMS[0].y + 4, PLATFORMS[0].z);
/** where the note comes from: the Veil Heart, far off */
const NOTE_SRC = V(-9000, 1200, 6000), T_NOTE = 24.0, NOTE_SPEED = 4500, NOTE_HELD = 4.0;
const LEAD = along([[27.6, -500], [33.8, 1700], [38.4, 3300]]);
const RACE = [
  { kind: 'drone' as const, livery: '#6dff9a', x: 0, y: 0, lag: 0 }, { kind: 'phantom' as const, livery: '#ff4fb0', x: 26, y: 10, lag: 85 },
  { kind: 'scrap' as const, x: -28, y: -6, lag: 160 }, { kind: 'hauler' as const, livery: '#d8b060', x: 10, y: -18, lag: 240 },
];
const RED = 0xff3a2a, JADE = 0x6dff9a, VIOLET = 0xb46cff;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3();

interface Platform { g: THREE.Group; guns: THREE.Group[]; eye: THREE.Sprite; next: number; heard: number; done: boolean }

export class JadeheartCutscene implements CutscenePlayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.5, 60000);
  readonly length = LENGTH;
  readonly look = 'dim' as const;
  onBlast: ((volume: number, big: boolean) => void) | null = null;
  onClang: ((volume: number) => void) | null = null;
  onNote: ((sound: 'node' | 'k7' | 'pulse' | 'great') => void) | null = null;
  time = 0;
  /** story time: `time` slowed by CLOCK; everything in the scene moves on it */
  private st = 0;
  private rand = rng(3003);
  private platforms: Platform[] = [];
  private derelict = new THREE.Group(); private pieces: { m: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3 }[] = []; private derelictHit = false;
  private screen: Screen; private screenBlink = -1;
  private wave: THREE.Mesh; private ring: THREE.Mesh;
  private pack: Pack;
  private bolts: Bolts; private blasts: Blasts; private sparks: Particles; private trails: Particles;
  private labels: Record<string, THREE.Mesh> = {};
  private fired = new Set<string>();

  constructor(private glow: THREE.Texture, sky: THREE.Texture, private env: THREE.Texture, quality: 'low' | 'medium' | 'high') {
    const low = quality === 'low', rand = this.rand, scene = this.scene;
    scene.background = sky; scene.environment = null;
    scene.fog = new THREE.FogExp2(0x0a2018, 0.00005);
    scene.add(new THREE.HemisphereLight(0xc8ffe0, 0x0a1a10, 1.0));
    const key = new THREE.DirectionalLight(0xe8fff0, 2.0); key.position.copy(PLANET_DIR).multiplyScalar(-1000).add(V(0, 600, 0)); scene.add(key);
    const bounce = new THREE.DirectionalLight(JADE, 1.1); bounce.position.copy(PLANET_DIR).multiplyScalar(1000); scene.add(bounce); // the planet's light
    this.trails = new Particles(low ? 700 : 1400, glow, true, 0.6); scene.add(this.trails.points);
    this.sparks = new Particles(low ? 500 : 1000, glow, true, 1.2); scene.add(this.sparks.points);
    this.bolts = new Bolts(60, RED); scene.add(this.bolts.mesh);
    this.blasts = new Blasts(glow, 30); scene.add(this.blasts.group);

    // the platforms: a hub, a ring, arms, two turrets and a red eye. Nobody aboard
    const hull = new THREE.MeshStandardMaterial({ color: 0x5a6a62, roughness: 0.6, metalness: 0.6, envMap: env, envMapIntensity: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x24302a, roughness: 0.5, metalness: 0.7 });
    const barrelGeo = new THREE.CylinderGeometry(2.6, 3.4, 1, 10); barrelGeo.rotateX(Math.PI / 2); barrelGeo.translate(0, 0, 0.5);
    for (const p of PLATFORMS) {
      const g = new THREE.Group(); g.position.copy(p); scene.add(g);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(56, 56, 46, 12), hull); g.add(hub);
      g.add(box(130, 12, 20, dark, 0, -30, 0), box(20, 12, 130, dark, 0, -30, 0));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(92, 5, 6, 32), dark); ring.rotation.x = Math.PI / 2; ring.position.y = -30; g.add(ring);
      for (let i = 0; i < 6; i++) { const w = glowSprite(glow, 0xff6040, 6, 0.7); const a = i / 6 * Math.PI * 2; w.position.set(Math.cos(a) * 92, -30, Math.sin(a) * 92); g.add(w); }
      const guns: THREE.Group[] = [];
      for (const s of [-1, 1]) {
        const gun = new THREE.Group(); gun.position.set(0, 30, s * 26); g.add(gun);
        gun.add(box(26, 14, 22, dark));
        for (const k of [-1, 1]) { const b = new THREE.Mesh(barrelGeo, hull); b.scale.z = 70; b.position.set(k * 6, 2, 0); gun.add(b); }
        guns.push(gun);
      }
      const eye = glowSprite(glow, RED, 30, 0.9); eye.position.set(-Math.sign(p.x) * 54, 18, 40); g.add(eye); // beside the console, not behind it
      this.platforms.push({ g, guns, eye, next: 0, heard: Infinity, done: false });
    }
    // the battery console, on the first platform's face toward the line
    this.screen = new Screen(34, 24, '#0a0302', 640);
    this.drawConsole(true);
    this.screen.mesh.position.copy(CONSOLE); this.screen.mesh.rotation.y = -Math.PI / 2; scene.add(this.screen.mesh);
    scene.add(box(2, 28, 38, dark, CONSOLE.x + 1.4, CONSOLE.y, CONSOLE.z));

    // a derelict drifting across the guns' line
    const dm = new THREE.MeshStandardMaterial({ color: 0x8a7a68, roughness: 0.7, metalness: 0.4 });
    this.derelict.add(buildCapital('belt.hauler', { glow, rand, quality, length: 240, state: 'damaged' }).group);
    // what is left of it afterwards
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(fragmentGeometry(FRAGMENT_KINDS[i % 4], STRIPES.plain, 40 + i, 'field'), dm); m.scale.setScalar(3 + rand() * 6); m.visible = false; scene.add(m);
      const v = V(rand() - 0.5, rand() - 0.5, rand() - 0.5); this.pieces.push({ m, v: v.multiplyScalar((24 + rand() * 46) / Math.max(0.2, v.length())), w: V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(3) });
    }
    scene.add(this.derelict);

    // the note: a violet shell rolling out from the Veil Heart
    this.wave = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), softEdge(new THREE.MeshBasicMaterial({ color: VIOLET, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 'rim'));
    this.wave.position.copy(NOTE_SRC); scene.add(this.wave);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.0025, 6, 200), new THREE.MeshBasicMaterial({ color: 0xd8b0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.ring.position.copy(NOTE_SRC).setY(0); this.ring.rotation.x = Math.PI / 2; scene.add(this.ring);

    this.pack = new Pack(scene, glow, env, RACE, rand);
    const lab = (id: string, text: string, color: string, w: number) => { const m = label(text, color, w); scene.add(m); this.labels[id] = m; };
    lab('crew', 'CREW ABOARD: NONE', '#ff6a4a', 260);
    lab('note', 'FROM THE VEIL HEART · ONE NOTE', '#c8a0ff', 520);

    // haze from the cloud tops, lit jade
    const em: number[] = [];
    for (let i = 0; i < (low ? 1500 : 3500); i++) em.push((rand() - 0.5) * 9000, -300 - rand() * 1600, (rand() - 0.5) * 12000);
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(em, 3));
    scene.add(new THREE.Points(eg, new THREE.PointsMaterial({ color: JADE, size: 6, map: glow, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.update(0, 800);
  }

  get done() { return this.time >= LENGTH; }

  private drawConsole(lit: boolean) {
    this.screen.lines([
      { text: 'JADEHEART DEFENCE PLATFORM 2', size: 28, color: '#ffb060' },
      { text: lit ? 'TARGET ACQUIRED' : ' ', size: 40, color: '#ff4a3a' },
      { text: 'AUTHORITY: STANDING ORDER 7-VEIL', size: 26, color: '#ff8a6a' },
      { text: 'ISSUED BY: CHOIR NODE 0', size: 26, color: '#ff8a6a' },
      { text: 'CREW ABOARD: NONE (4,381 DAYS)', size: 24, color: '#c87a6a' },
      { text: 'NODE 0 STATUS: NO RESPONSE', size: 24, color: '#c87a6a' },
      { text: 'NO ORDER TO CEASE RECEIVED · CONTINUING', size: 26, color: '#ff4a3a' },
    ], '#5a1a10');
  }

  /** aim a platform's guns at a world point */
  private aim(p: Platform, at: THREE.Vector3) {
    for (const gun of p.guns) { gun.getWorldPosition(_a); gun.lookAt(at); }
  }
  private shot(p: Platform, at: THREE.Vector3, t: number, loud = 0.15) {
    const gun = p.guns[Math.floor(this.rand() * 2)];
    gun.localToWorld(_v.set(0, 2, 72));
    this.bolts.fire(_v, at, 2600, 60, 3, 1.3);
    this.blasts.flash(_v, 0xff6a40, 30, 0.15);
    this.sparks.emit(_v, 20, new THREE.Color(RED), t, 0.3);
    this.onBlast?.(loud, false);
  }

  update(dt: number, viewH: number) {
    this.time += dt; const t = CLOCK(this.time), rand = this.rand; dt = t - this.st; this.st = t;
    // the derelict drifts across the line, until the batteries see it
    const dz = 1200, dx = -900 + (t - SHOT.platforms) * 140;
    if (!this.derelictHit) { this.derelict.position.set(dx, 40, dz); this.derelict.rotation.set(t * 0.05, t * 0.11, 0.2); }
    const firing = t > SHOT.fire && !this.derelictHit;
    for (const p of this.platforms) {
      // after the note: turned toward where it came from
      if (t > p.heard && !p.done) { this.aim(p, NOTE_SRC); p.eye.material.opacity = 1; p.eye.material.color.setHex(t < p.heard + 1.4 && Math.sin(t * blinkRate(30)) > 0 ? 0xffffff : VIOLET); continue; }
      p.eye.material.color.setHex(RED); p.eye.material.opacity = 0.6 + 0.4 * Math.sin(t * 5 + p.g.position.z);
      if (firing) {
        this.aim(p, this.derelict.position);
        if (t > p.next) { p.next = t + 0.25 + rand() * 0.35; this.shot(p, _w.copy(this.derelict.position).add(V((rand() - 0.5) * 40, (rand() - 0.5) * 20, (rand() - 0.5) * 30)), t); }
      } else if (t > SHOT.race) {
        // the race: crossfire through the line, just ahead of whoever is near
        const lead = this.pack.lead, near = Math.abs(p.g.position.z - lead.z) < 900;
        _w.set(-Math.sign(p.g.position.x) * 400, (rand() - 0.5) * 60, lead.z + 120 + rand() * 200);
        this.aim(p, _w);
        if (near && t > p.next) { p.next = t + 0.4 + rand() * 0.5; this.shot(p, _w, t, 0.1); }
      } else this.aim(p, _w.set(-Math.sign(p.g.position.x) * 2000, 200, p.g.position.z + 600 * Math.sin(t * 0.3 + p.g.position.z)));
    }
    // the derelict goes up
    if (firing && t > SHOT.fire + 2.6) {
      this.derelictHit = true; this.blasts.boom(this.derelict.position, 150); this.onBlast?.(0.8, false);
      for (let i = 0; i < 40; i++) this.sparks.emit(_v.copy(this.derelict.position).add(V((rand() - 0.5) * 80, (rand() - 0.5) * 60, (rand() - 0.5) * 60)), 30 + rand() * 30, new THREE.Color(0xff8a40), t, 1.2);
      this.derelict.visible = false;
      for (const p of this.pieces) { p.m.visible = true; p.m.position.copy(this.derelict.position).addScaledVector(p.v, 0.3); p.m.rotation.set(rand() * 6, rand() * 6, rand() * 6); }
    }
    if (this.derelictHit) for (const p of this.pieces) { p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += p.w.x * dt; p.m.rotation.y += p.w.y * dt; }
    // the console: TARGET ACQUIRED blinks
    const blink = Math.floor(t * 2.5) % 2;
    if (t > SHOT.order - 0.5 && t < SHOT.note + 1 && blink !== this.screenBlink) { this.screenBlink = blink; this.drawConsole(blink === 0); }
    // the note rolls out from the Veil Heart; each battery hears it as it passes, and turns to it
    const r = Math.max(0, (t - T_NOTE) * NOTE_SPEED);
    const fade = t > T_NOTE ? Math.max(0, 1 - (t - T_NOTE) / 5) : 0;
    this.wave.scale.setScalar(Math.max(1, r)); (this.wave.material as THREE.MeshBasicMaterial).opacity = 0.022 * fade;
    this.ring.scale.setScalar(Math.max(1, r)); (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * fade;
    if (t > T_NOTE && !this.fired.has('note')) { this.fired.add('note'); this.onNote?.('node'); }
    for (const p of this.platforms) {
      if (p.heard === Infinity && r > p.g.position.distanceTo(NOTE_SRC)) p.heard = t;
      if (t > T_NOTE + NOTE_HELD) p.done = true; // the note passes; back to the war
    }
    // the racers
    const show = t > SHOT.race - 0.6;
    this.pack.update(t, show, LEAD(t), this.trails, (i, z, d) => { d.x += Math.sin(z * 0.004 + i) * 22; d.y += Math.cos(z * 0.003 + i * 2) * 14; });
    const cam = this.camera.position;
    showLabel(this.labels.crew, V(-60, 200, 1000), cam, win(t, SHOT.platforms + 0.8, SHOT.fire));
    showLabel(this.labels.note, V(-300, 340, 1300), cam, win(t, T_NOTE + 0.4, SHOT.race - 0.3));
    this.bolts.update(dt); this.blasts.update(dt); this.sparks.update(t, viewH); this.trails.update(t, viewH);
    this.shoot(t);
  }

  private shoot(t: number) {
    const cam = this.camera; let k: number, fov = 50;
    const lead = this.pack.lead;
    if (t < SHOT.orbit) {
      // out over the platforms, the gas giant filling the sky behind them
      k = smooth(t / SHOT.orbit); _v.set(500 - k * 200, 300 - k * 80, 3200 - k * 500); _w.set(0, -100, -2000);
    } else if (t < SHOT.platforms) {
      // past the first platform, close: empty, lit, turning its guns
      k = smooth((t - SHOT.orbit) / (SHOT.platforms - SHOT.orbit)); _v.set(140 + k * 40, 120 - k * 30, 80 + k * 260); _w.copy(PLATFORMS[0]);
    } else if (t < SHOT.fire) {
      // low beside the line of platforms, rising along it; the derelict drifting in
      k = smooth((t - SHOT.platforms) / (SHOT.fire - SHOT.platforms)); _v.set(-120 + k * 140, 110 + k * 190, -420 + k * 440); _w.set(-260 + k * 210, 10, 1300 + k * 100); fov = 27;
    } else if (t < SHOT.order) {
      // the batteries take it apart: round behind the nearest platform as they fire
      k = smooth((t - SHOT.fire) / (SHOT.order - SHOT.fire)); _v.set(320 - k * 160, 170 + k * 60, 420 + k * 260); _w.copy(this.derelict.position).lerp(V(-300, 40, 1200), 0.2); fov = 30;
    } else if (t < SHOT.note) {
      // the console
      k = smooth((t - SHOT.order) / (SHOT.note - SHOT.order)); _v.copy(CONSOLE).add(V(-70 + k * 40, 12 - k * 10, -20 + k * 20)); _w.copy(CONSOLE);
    } else if (t < SHOT.race) {
      // pull back: the note rolls through, and every eye turns at once
      k = smooth((t - SHOT.note) / (SHOT.race - SHOT.note)); _v.set(-60 + k * 200, 140 + k * 260, -200 - k * 500); _w.set(-100, 0, 1200); fov = 36;
    } else if (t < SHOT.end) {
      // through the crossfire behind the leader
      k = smooth((t - SHOT.race) / (SHOT.end - SHOT.race)); _v.copy(lead).add(V(26 - k * 20, 22, -160)); _w.copy(lead).add(V(0, 12, 400));
    } else {
      // ahead of them, looking back: the pack, the batteries, the planet
      k = smooth((t - SHOT.end) / (STORY_END - SHOT.end)); _v.set(-160 + k * 40, 60 + k * 30, 3600 - k * 100); _w.copy(lead).add(V(0, 20, -200));
    }
    lens(cam, fov); cam.position.copy(_v); cam.lookAt(_w);
  }

  dispose() {
    disposeTree(this.scene, [this.glow, this.scene.background as THREE.Texture, this.env]);
  }
}
