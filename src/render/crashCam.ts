import * as THREE from 'three';
import type { Track } from '../game/track';
import { FORK, PLASMA, Track as TrackMath, type Obstacle } from '../game/track';
import type { Quality } from '../core/save';
import type { ShipModel } from './shipMesh';
import type { ShipKind } from '../data/racers';
import { rng } from '../core/rng';
import { comfort } from './comfort';
import type { WreckPass } from '../core/wreckSound';
import { fragmentGeometry } from './fragments';
import { cutShip, disposeChunks, shipMaterials, type Chunk } from './shipBreak';

/**
 * The crash cam: when your ship is destroyed, the picture cuts to a low, close camera in front of it and time slows
 * down. For a beat the hull holds, light breaking through its seams; then it goes: a flash, a fireball, a shock ring,
 * and the ship itself coming apart into its own nose, cockpit, wings and engines, tumbling past the lens with their torn
 * edges glowing. When you respawn, the picture cuts back to the race.
 *
 * It is a picture only. The race runs on at full speed underneath (you were out for those three seconds anyway), so
 * it costs no time, changes no result, and is the same online. Everything in it is a function of the time since the
 * crash, worked out before the race starts: at the crash itself there is nothing to build, compile or upload.
 *
 * Settings › Crash cam turns it off (your ship then blinks where it stopped, as before 1.34.0).
 */

/** seconds on the clock: how long the hull holds before it goes, and a second blast in the engines after that */
export const CRASH = { hold: 0.3, engines: 1.15 };

/** how fast time runs in the shot, `t` real seconds in (1: real time) */
export function crashRate(t: number): number {
  if (t < CRASH.hold) return 0.35; // the hull holding
  const u = t - CRASH.hold;
  if (u < 0.09) return 1; // it goes
  const k = Math.min(1, (u - 0.09) / 0.3);
  return 1 + (0.2 - 1) * (k * k * (3 - 2 * k)); // and time all but stops
}
/** the shot's own time (slowed), `t` real seconds in */
const STEP = 1 / 120, CLOCK: number[] = [0];
for (let i = 0; i < 12 * 120; i++) CLOCK.push(CLOCK[i] + crashRate((i + 0.5) * STEP) * STEP);
export function crashClock(t: number): number {
  const u = Math.max(0, t) / STEP, i = Math.min(CLOCK.length - 2, Math.floor(u));
  return CLOCK[i] + (CLOCK[i + 1] - CLOCK[i]) * (u - i);
}
/** when the hull goes, and when the engines do, on the shot's own time */
const T0 = crashClock(CRASH.hold), T1 = crashClock(CRASH.engines);

const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// ------------------------------------------------------------------------------------------------ the camera
/** a way of filming it: the camera's bearing from the nose (0 dead ahead, + to starboard), how far it swings during the
 *  shot, its height over the ship (below is heroic), its distance at the start and at the end */
export interface CrashAngle { a: number; swing: number; h: number; r0: number; r1: number }
/** how much further back it stands for each hull (the Hauler is half as big again as the others) */
export const STAND: Record<ShipKind, number> = { scrap: 1, phantom: 1, hauler: 1.42, drone: 1.12, bomber: 1.08, junky: 1.1 };
const stand = (g: CrashAngle, k: number): CrashAngle => ({ ...g, h: g.h * k, r0: g.r0 * k, r1: g.r1 * k });
const both = (a: Omit<CrashAngle, 'a' | 'swing'> & { a: number; swing: number }): CrashAngle[] => [a, { ...a, a: -a.a, swing: -a.swing }];
/** in the order they are wanted: low off the bow first, then what is left when something is in the way */
export const ANGLES: CrashAngle[] = [
  ...both({ a: 0.62, swing: 0.55, h: -5.4, r0: 13.5, r1: 21 }),
  ...both({ a: 1.05, swing: -0.5, h: -5, r0: 13.5, r1: 20 }),
  ...both({ a: 0.7, swing: 0.5, h: -2.2, r0: 13, r1: 18 }),
  ...both({ a: 2.4, swing: -0.5, h: -4.6, r0: 14, r1: 20 }),
  ...both({ a: 0.75, swing: 0.5, h: 5, r0: 13.5, r1: 19 }),
  ...both({ a: 2.3, swing: -0.5, h: 5, r0: 14, r1: 20 }),
];
/** what the wreck keeps of its speed along the track, on the shot's own time (units a second), and how soon that fades */
const DRIFT = 34, FADE = 1.6;
const drift = (te: number) => DRIFT * (1 - Math.exp(-FADE * te)) / FADE;
/** the camera `t` seconds in, round the wreck: along the track, to starboard, up */
export function crashEye(g: CrashAngle, t: number): [number, number, number] {
  const u = smooth(0, 3, t) * 0.6 + Math.min(1, t / 3) * 0.4, a = g.a + g.swing * u, r = g.r0 + (g.r1 - g.r0) * smooth(CRASH.hold, 2.2, t);
  return [Math.cos(a) * r, Math.sin(a) * r, g.h * (1 - 0.25 * u)];
}

const _near: Obstacle[] = [];
/**
 * How clear a shot is: the least room (units; below 0: something is in the way) between the camera, or its view of the
 * ship, and the wreckage of the track, its walls, its rings and the dividers of a fork, over the whole shot. `s`, `x`, `y`: where
 * the ship went. Worked out on the track's straightened-out map (along it, across it), the way the race sees it.
 */
export function shotRoom(track: Track, time: number, s: number, x: number, y: number, g: CrashAngle): number {
  const R = track.def.radius, fork = track.forkAt(s), route = fork && TrackMath.routeAt(fork, x, y);
  let room = Infinity;
  for (const t of [0, 0.75, 1.5, 2.25, 3]) {
    const [f, r, u] = crashEye(g, t), cs = f + drift(crashClock(t)) * 0.9, cx = x + r, cy = y + u, d = Math.hypot(cx, cy);
    room = Math.min(room, R - 2 - d);
    // (a ring's lit rim right by the lens is all you would see)
    for (const o of track.gates) { const os = track.delta(s, o.s); if (Math.abs(os) < 70) room = Math.min(room, Math.hypot(Math.hypot(cx - o.cx, cy - o.cy) - track.def.gateRadius, os - cs) - 6); }
    // (a crane load swinging past close by, and the glow it carries, would fill the picture)
    for (const q of track.gantries) { const os = track.delta(s, q.s) - cs; if (Math.abs(os) < 50) room = Math.min(room, Math.hypot(Math.max(0, Math.abs(cx - TrackMath.gantryX(q, time + t)) - q.w), Math.max(0, Math.abs(cy - q.y) - q.h), Math.max(0, Math.abs(os) - 12)) - 14); }
    // (nor from inside an engine's test lane: the whole picture goes blue when it lights)
    for (const e of track.engines) { const d = track.delta(e.s, s) + cs; if (d > -4 && d < e.len + 4) room = Math.min(room, Math.hypot(cx - e.x, cy - e.y) - PLASMA.core - PLASMA.edge); }
    if (fork && route) {
      if (TrackMath.routeAt(fork, cx, cy) !== route) room = Math.min(room, -8);
      room = Math.min(room, d - FORK.hub - 2);
      for (const a of fork.dividers) { // (a divider runs out from the hub along its angle)
        const along = cx * Math.cos(a) + cy * Math.sin(a), off = Math.abs(cy * Math.cos(a) - cx * Math.sin(a));
        if (along > 0) room = Math.min(room, off - FORK.wall - 1.5);
      }
    }
    // the line from the camera to within 7 units of the ship (what it hit is always right beside it) must be free too
    const ts = drift(crashClock(t)) * 0.9, dx = x - cx, dy = y - cy, ds = ts - cs, L = Math.hypot(dx, dy, ds) || 1, end = Math.max(0.2, 1 - 7 / L);
    const clear = (ox: number, oy: number, os: number, r: number) => {
      const k = Math.min(end, Math.max(0, ((ox - cx) * dx + (oy - cy) * dy + (os - cs) * ds) / (L * L)));
      room = Math.min(room, Math.hypot(ox - cx - dx * k, oy - cy - dy * k, os - cs - ds * k) - r);
    };
    for (const o of track.obstaclesNear(s, 60, _near)) {
      if (!TrackMath.solid(o, time)) continue;
      const [ox, oy] = track.obstaclePos(o, time + t); clear(ox, oy, track.delta(s, o.s), o.r * 1.15);
    }
    for (const o of track.pickups) { const os = track.delta(s, o.s); if (Math.abs(os) < 60) clear(o.x, o.y, os, 3.5); } // (they glow)
  }
  return room;
}
/** the first angle with room to spare, else the roomiest there is; `size`: how far back it stands (STAND) */
export function pickAngle(track: Track, time: number, s: number, x: number, y: number, flip = false, size = 1): CrashAngle {
  let best = stand(ANGLES[0], size), most = -Infinity;
  for (let i = 0; i < ANGLES.length; i++) {
    const g = stand(ANGLES[flip ? i ^ 1 : i], size), room = shotRoom(track, time, s, x, y, g);
    if (room >= 2) return g;
    if (room > most) { most = room; best = g; }
  }
  return best;
}

// ------------------------------------------------------------------------------------------------ fire, smoke, sparks
/** soft noise for the fire, tiling: 128 square, no canvas needed */
function noiseTexture(): THREE.DataTexture {
  const n = 128, data = new Uint8Array(n * n * 4), r = rng(4242), grid = (g: number) => Array.from({ length: g * g }, () => r());
  const octs = [4, 8, 16, 32].map(g => ({ g, v: grid(g) }));
  const at = (o: { g: number; v: number[] }, x: number, y: number) => {
    const u = x / n * o.g, v = y / n * o.g, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, sa = a * a * (3 - 2 * a), sb = b * b * (3 - 2 * b);
    const q = (p: number, w: number) => o.v[(w % o.g) * o.g + (p % o.g)];
    return (q(i, j) * (1 - sa) + q(i + 1, j) * sa) * (1 - sb) + (q(i, j + 1) * (1 - sa) + q(i + 1, j + 1) * sa) * sb;
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = at(octs[0], x, y) * 0.45 + at(octs[1], x, y) * 0.28 + at(octs[2], x, y) * 0.17 + at(octs[3], x, y) * 0.1, k = (y * n + x) * 4;
    data[k] = data[k + 1] = data[k + 2] = Math.round(Math.min(1, Math.max(0, (v - 0.5) * 1.7 + 0.5)) * 255); data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** the end of each shader: the screen's own tone mapping and colours when there is no post-processing (Low) */
const OUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
/**
 * A puff: fire that burns out into smoke, all from its age. Its edge is eaten away by the noise as it goes, so it
 * breaks into wisps instead of fading like a lamp. Blended premultiplied: fire adds light, smoke covers.
 */
const PUFF_V = /* glsl */ `
uniform float uT;
attribute vec3 aO; attribute vec3 aV; attribute vec4 aB; attribute vec4 aS; // born, life, size, growth; seeds x y, spin, fire
varying vec2 vQ; varying vec3 vS; varying vec2 vK;
void main() {
  float age = uT - aB.x, u = age / aB.y;
  if (age < 0.0 || u >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = aO + aV * (1.0 - exp(-2.4 * age)) / 2.4;
  float s = aB.z * (1.0 + aB.w * (1.0 - exp(-3.0 * u))) * smoothstep(0.0, 0.05, u + 0.012), a = aS.z * (0.4 + age), c = cos(a), n = sin(a);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  mv.xy += mat2(c, n, -n, c) * position.xy * s;
  vQ = position.xy; vS = vec3(aS.xy, u); vK = vec2(smoothstep(1.5, 7.0, -mv.z), aS.w); // (thin right by the lens)
  gl_Position = projectionMatrix * mv;
}`;
const PUFF_F = /* glsl */ `
uniform sampler2D uMap; uniform float uGlow;
varying vec2 vQ; varying vec3 vS; varying vec2 vK;
void main() {
  float r = length(vQ); if (r >= 1.0) discard;
  float u = vS.z, n = texture2D(uMap, vQ * 0.3 + vS.xy).r, m = texture2D(uMap, vQ * 0.75 - vS.yx + u * 0.12).r;
  float body = 1.0 - r + (n - 0.5) * 1.25 + (m - 0.5) * 0.65, cut = 0.12 + 0.75 * u * u;
  float d = smoothstep(cut, cut + 0.4, body) * (1.0 - smoothstep(0.7, 1.0, r)) * (1.0 - smoothstep(0.7, 1.0, u)) * vK.x;
  float h = vK.y * clamp(1.2 - u * 2.1, 0.0, 1.0) * clamp(body * 0.8 + 0.12, 0.0, 1.0);
  vec3 hot = mix(vec3(0.3, 0.03, 0.005), vec3(0.95, 0.24, 0.03), smoothstep(0.08, 0.42, h));
  hot = mix(hot, vec3(1.5, 0.95, 0.42), smoothstep(0.5, 0.95, h));
  vec3 smoke = mix(vec3(0.035, 0.03, 0.033), vec3(0.11, 0.09, 0.085), n * (1.0 - r * 0.6));
  float lit = smoothstep(0.0, 0.2, h), cover = mix(0.5, 0.8, lit) * d;
  gl_FragColor = vec4(mix(smoke * cover, hot * d * uGlow, lit), cover);
  ${OUT}
}`;
/** a spark: a streak along the way it flies, white to orange to red as it cools */
const SPARK_V = /* glsl */ `
uniform float uT; uniform float uTail;
attribute vec3 aO; attribute vec3 aV; attribute vec4 aB; // born, life, width, heat
varying vec2 vQ; varying float vH;
void main() {
  float age = uT - aB.x, u = age / aB.y;
  if (age < 0.0 || u >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float g = (1.0 - exp(-1.1 * age)) / 1.1, g0 = (1.0 - exp(-1.1 * max(0.0, age - uTail))) / 1.1;
  vec4 a = modelViewMatrix * vec4(aO + aV * g, 1.0), b = modelViewMatrix * vec4(aO + aV * g0, 1.0);
  if (a.z > -1.0 || b.z > -1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 d = a.xy / -a.z - b.xy / -b.z; float l = length(d); d = l > 1e-5 ? d / l : vec2(1.0, 0.0);
  float w = aB.z * (1.0 - u * 0.6);
  vec4 c = position.y > 0.0 ? a : b; c.xy += vec2(-d.y, d.x) * position.x * w + d * position.y * w;
  vQ = position.xy; vH = aB.w * (1.0 - u) * smoothstep(1.0, 5.0, -a.z);
  gl_Position = projectionMatrix * c;
}`;
const SPARK_F = /* glsl */ `
uniform float uGlow;
varying vec2 vQ; varying float vH;
void main() {
  float e = clamp((1.0 - abs(vQ.x)) * 1.6, 0.0, 1.0) * smoothstep(-1.0, 0.6, vQ.y) * (1.0 - smoothstep(0.85, 1.0, vQ.y));
  vec3 c = mix(vec3(0.9, 0.12, 0.02), vec3(2.0, 0.8, 0.2), smoothstep(0.05, 0.45, vH));
  c = mix(c, vec3(2.6, 2.1, 1.4), smoothstep(0.55, 0.95, vH));
  gl_FragColor = vec4(c * uGlow, e * smoothstep(0.0, 0.25, vH));
  ${OUT}
}`;
/** the shock: a thin ring of light with ragged rays, laid flat through the ship */
const RING_V = /* glsl */ `varying vec2 vQ; varying float vD; void main() { vQ = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
const RING_F = /* glsl */ `
uniform sampler2D uMap; uniform float uA; uniform vec3 uCol;
varying vec2 vQ; varying float vD;
void main() {
  float r = length(vQ); if (r >= 1.0 || r < 0.3) discard;
  float n = texture2D(uMap, vec2(atan(vQ.y, vQ.x) * 0.9549, r * 0.35)).r;
  float band = smoothstep(0.3, 0.93, r) * (0.18 + 0.5 * n) * step(r, 0.95) + smoothstep(0.86, 0.94, r) * (1.0 - smoothstep(0.94, 1.0, r));
  gl_FragColor = vec4(uCol, band * uA * smoothstep(5.0, 16.0, vD)); // (gone before it passes through the lens)
  ${OUT}
}`;

/** quads drawn many times over, each with its own numbers */
class Quads {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private n = 0; private a: Record<string, THREE.InstancedBufferAttribute> = {};
  constructor(private max: number, sizes: Record<string, number>, mat: THREE.ShaderMaterial) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [k, s] of Object.entries(sizes)) g.setAttribute(k, this.a[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s));
    g.instanceCount = 0; this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false;
  }
  add(v: Record<string, number[]>) { if (this.n >= this.max) return; for (const [k, x] of Object.entries(v)) this.a[k].set(x, this.n * this.a[k].itemSize); this.n++; }
  reset() { this.n = 0; }
  done() { this.mesh.geometry.instanceCount = this.n; for (const k in this.a) this.a[k].needsUpdate = true; }
}

// ------------------------------------------------------------------------------------------------ the shot
/** a piece: where its middle is on the ship, how it flies (v0: as set out; v: steered clear of this shot's camera), how it turns */
interface Piece { obj: THREE.Group; at: THREE.Vector3; v0: THREE.Vector3; v: THREE.Vector3; axis: THREE.Vector3; rate: number; size: number }
interface Bit { at: THREE.Vector3; v: THREE.Vector3; axis: THREE.Vector3; rate: number; s: THREE.Vector3; born: number }

/** how much fire and debris each preset gets (big soft puffs over the whole picture are what costs a laptop) */
const AMOUNT: Record<Quality, number> = { low: 0.4, medium: 0.7, high: 1, ultra: 1.25 };
const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();

/** cut hulls, by kind and detail: every ship of a kind comes apart the same way, so each is only cut once */
const cuts = new Map<string, Chunk[]>();

/** where the camera is this frame, for the view to use */
export interface CrashView { pos: THREE.Vector3; at: THREE.Vector3; up: THREE.Vector3; fov: number }

export class CrashCam {
  /** everything drawn: `wreck` moves with the ship's own frame, the rest is laid out in it */
  readonly group = new THREE.Group();
  private wreck = new THREE.Group();
  private pieces: Piece[] = []; private bits: Bit[] = [];
  private chips: THREE.InstancedMesh | null = null;
  private noise = noiseTexture();
  private inside: THREE.MeshStandardMaterial; private edge = new THREE.MeshBasicMaterial({ color: 0xff8030, toneMapped: false, side: THREE.DoubleSide });
  private puffs: Quads; private sparks: Quads; private ring: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private flash: THREE.Sprite;
  private chipMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.55 });
  private chipGeo = fragmentGeometry('plate', [1.2, 1.15, 1.1], 3, 'field');
  private job: Generator<void, Chunk[]> | null = null; private jobKey = '';
  private model: ShipModel | null = null; private fine = true; private amount = 1;
  /** seconds into the shot; below 0: not on */
  private t = -1;
  private g: CrashAngle = ANGLES[0];
  private from = new THREE.Vector3(); private fwd = new THREE.Vector3(); private right = new THREE.Vector3(); private up = new THREE.Vector3(); private go = 1;
  private crashes = 0;
  private view: CrashView = { pos: new THREE.Vector3(), at: new THREE.Vector3(), up: new THREE.Vector3(), fov: 46 };
  /** the pieces are built and their shaders are ready to draw (see `warm`) */
  state: 'none' | 'cutting' | 'built' | 'ready' = 'none';

  constructor(glow: THREE.Texture, readonly quality: Quality) {
    this.fine = quality !== 'low'; this.amount = AMOUNT[quality];
    this.inside = new THREE.MeshStandardMaterial({ color: 0x1d1714, roughness: 0.85, metalness: 0.35, emissive: 0xff5a18, emissiveMap: this.noise, emissiveIntensity: 1 });
    this.inside.userData.noDetail = this.chipMat.userData.noDetail = true;
    const uT = { value: 0 }, uGlow = { value: 1 }, uMap = { value: this.noise };
    this.puffs = new Quads(Math.round(130 * this.amount) + 40, { aO: 3, aV: 3, aB: 4, aS: 4 }, new THREE.ShaderMaterial({
      uniforms: { uT, uGlow, uMap }, vertexShader: PUFF_V, fragmentShader: PUFF_F, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.sparks = new Quads(Math.round(260 * this.amount) + 40, { aO: 3, aV: 3, aB: 4 }, new THREE.ShaderMaterial({
      uniforms: { uT, uGlow, uTail: { value: 0.02 } }, vertexShader: SPARK_V, fragmentShader: SPARK_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 24, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uMap, uA: { value: 0 }, uCol: { value: new THREE.Color(1.6, 0.95, 0.5) } }, vertexShader: RING_V, fragmentShader: RING_F,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffd8a8, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false }));
    this.ring.frustumCulled = this.flash.frustumCulled = false;
    this.ring.renderOrder = 4; this.puffs.mesh.renderOrder = 5; this.sparks.mesh.renderOrder = 6; this.flash.renderOrder = 7;
    this.wreck.add(this.ring, this.puffs.mesh, this.sparks.mesh, this.flash);
    this.group.add(this.wreck); this.group.visible = false;
  }

  /** what comes close to the camera in this shot, for its sound: the nearest pieces and splinters, when and on which side */
  passes: WreckPass[] = [];
  private findPasses(): WreckPass[] {
    const near = (at: THREE.Vector3, v: THREE.Vector3, size: number, born: number, chip: boolean): { p: WreckPass; at: THREE.Vector3; v: THREE.Vector3; born: number } =>
      ({ p: { at: 0, pan: 0, size, near: Infinity, ...(chip ? { chip } : {}) }, at, v, born });
    const all = [...this.pieces.map(p => near(p.at, p.v, p.size, T0, false)), ...this.bits.map(b => near(b.at, b.v, 0.3, b.born, true))];
    const was = this.t, base = new THREE.Vector3(), side = new THREE.Vector3(), END = 2.4;
    for (let t = CRASH.hold + 0.04; t < END; t += 0.04) {
      this.t = t; const eye = this.look(false), te = crashClock(t);
      base.copy(this.from).addScaledVector(this.fwd, drift(te) * this.go); side.copy(eye.at).sub(eye.pos).cross(eye.up).normalize();
      for (const q of all) {
        if (te <= q.born) continue;
        const d = _v.copy(q.at).addScaledVector(q.v, te - q.born).applyQuaternion(this.wreck.quaternion).add(base).sub(eye.pos), l = d.length(), n = l - (q.p.chip ? 0 : q.p.size);
        if (n < q.p.near) { q.p.near = n; q.p.at = t; q.p.pan = d.dot(side) / (l || 1); }
      }
    }
    this.t = was;
    const pick = (chip: boolean, most: number, within: number) => all.map(q => q.p).filter(p => !!p.chip === chip && p.near < within && p.at < END - 0.08).sort((a, b) => a.near - b.near).slice(0, most);
    return [...pick(false, 5, 16), ...pick(true, 6, 14)];
  }
  /** seconds into the shot, or -1 */
  get time() { return this.t; }
  get on() { return this.t >= 0; }
  /** how fast time runs in the shot now (for the race's own loose sparks) */
  get rate() { return this.on ? crashRate(this.t) : 1; }

  /** the ship you fly this race (null: none): its pieces are cut over the next frames (`prepare`) */
  setShip(model: ShipModel | null, env: THREE.Texture | null) {
    this.stop(); this.clear(); this.model = model; this.job = null; this.crashes = 0;
    this.state = model ? 'cutting' : 'none'; if (!model) return;
    this.inside.envMap = this.chipMat.envMap = env; this.inside.envMapIntensity = 0.4;
    this.jobKey = `${model.kind}${this.fine ? '' : '-'}${model.fit && `:${model.fit}`}`;
    // (a ship with parts on is a shape of its own: only the last one is kept, or every upgrade would leave its pieces behind)
    for (const [k, c] of cuts) if (k.includes(':') && k !== this.jobKey) { cuts.delete(k); disposeChunks(c); }
    if (!cuts.has(this.jobKey)) this.job = cutShip(model, this.fine);
  }
  /** cut a little more of the ship (about `ms` a call); true on the call that finishes the shot */
  prepare(ms = 2): boolean {
    if (this.state !== 'cutting' || !this.model) return false;
    const until = performance.now() + ms;
    while (this.job) {
      const r = this.job.next();
      if (r.done) { cuts.set(this.jobKey, r.value); this.job = null; return false; } // (built on the next frame)
      if (performance.now() > until) return false;
    }
    this.build(cuts.get(this.jobKey)!, this.model); this.state = 'built';
    return true;
  }

  private clear() {
    for (const p of this.pieces) p.obj.removeFromParent();
    this.pieces = []; this.bits = [];
    if (this.chips) { this.chips.removeFromParent(); this.chips.dispose(); this.chips = null; }
  }

  /** set the whole shot out: how every piece flies, every puff of fire and every spark */
  private build(chunks: Chunk[], model: ShipModel) {
    const mats = shipMaterials(model, this.fine), r = rng(71 + model.kind.length * 13), rr = (a: number, b: number) => a + (b - a) * r();
    const any = (out: THREE.Vector3) => { const z = rr(-1, 1), a = rr(0, Math.PI * 2), q = Math.sqrt(1 - z * z); return out.set(q * Math.cos(a), z, q * Math.sin(a)); };
    const core = new THREE.Vector3(0, -0.5, 1.2);
    for (const c of chunks) {
      const obj = new THREE.Group();
      for (const p of c.parts) obj.add(new THREE.Mesh(p.geo, mats[p.slot]));
      if (c.inside) obj.add(new THREE.Mesh(c.inside, this.inside));
      if (c.edge) obj.add(new THREE.Mesh(c.edge, this.edge));
      const d = _v.copy(c.at).sub(core), far = d.length(); if (far > 1e-3) d.divideScalar(far); else d.copy(UP);
      // thrown out from the middle: the small and the far-out faster; a little lift, so the hull opens up over the lens
      const v = d.clone().multiplyScalar(rr(5, 8) + 7 / Math.max(1.4, c.size) + far * 0.55).add(any(_w).multiplyScalar(2)); v.y += rr(0, 3);
      this.pieces.push({ obj, at: c.at.clone(), v0: v, v: v.clone(), axis: any(new THREE.Vector3()).normalize(), rate: rr(2, 5.5) * (c.size > 3 ? 0.65 : 1) * (r() < 0.5 ? -1 : 1), size: c.size });
      this.wreck.add(obj);
    }
    // splinters of plating, in the ship's own paint and bare metal
    const n = Math.round(64 * this.amount), chips = new THREE.InstancedMesh(this.chipGeo, this.chipMat, n);
    chips.frustumCulled = false; const main = this.paintOf(model), col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const p = chunks[Math.floor(r() * chunks.length)], late = r() < 0.25, s = 0.1 + r() * r() * 0.5;
      const at = p.at.clone().add(any(_v).multiplyScalar(p.size * 0.35)), d = _w.copy(at).sub(core).normalize().add(any(_v).multiplyScalar(0.55)).normalize();
      this.bits.push({ at, v: d.clone().multiplyScalar(rr(8, 34)), axis: any(new THREE.Vector3()).normalize(), rate: rr(6, 22), s: new THREE.Vector3(s * rr(0.7, 1.6), s, s * rr(0.6, 1.5)), born: late ? T1 : T0 });
      chips.setColorAt(i, r() < 0.55 ? col.copy(main).multiplyScalar(rr(0.6, 1.1)) : col.setHex(0x6c6e74).multiplyScalar(rr(0.35, 1)));
    }
    this.chips = chips; this.wreck.add(chips);
    this.fires(chunks, r, STAND[model.kind]);
  }

  /** the hull's main colour, for its splinters */
  private paintOf(model: ShipModel) { return new THREE.Color({ scrap: 0xa8683a, phantom: 0xe0409a, hauler: 0x9a8a3a, drone: 0x2a2f3c, bomber: 0xb83a24, junky: 0x7a34d8 }[model.kind]).multiply(model.paint[0].color); }

  /** steer any piece that would hit this shot's camera past it (a near miss is what makes the shot) */
  private clearLens() {
    const eye = new THREE.Vector3(), off = new THREE.Vector3(), inv = this.wreck.quaternion.clone().invert();
    for (const p of this.pieces) {
      p.v.copy(p.v0);
      for (let pass = 0; pass < 8; pass++) {
        let near = Infinity;
        for (let t = CRASH.hold; t < 3.2; t += 0.12) {
          const [f, x, y] = crashEye(this.g, t), te = crashClock(t);
          eye.set(0, 0, 0).addScaledVector(this.fwd, f - drift(te) * this.go * 0.1).addScaledVector(this.right, x).addScaledVector(this.up, y).applyQuaternion(inv);
          const d = _v.copy(p.at).addScaledVector(p.v, te - T0).sub(eye), l = d.length();
          if (l - p.size < near) { near = l - p.size; off.copy(d).divideScalar(l || 1); }
        }
        if (near > 1.4) break;
        p.v.addScaledVector(off, 3);
      }
    }
  }

  /** `big`: the fireball grows with the hull */
  private fires(chunks: Chunk[], r: () => number, big: number) {
    const rr = (a: number, b: number) => a + (b - a) * r(), k = this.amount, P = this.puffs, S = this.sparks;
    const dir = (): [number, number, number] => { const z = rr(-1, 1), a = rr(0, Math.PI * 2), q = Math.sqrt(1 - z * z); return [q * Math.cos(a), z, q * Math.sin(a)]; };
    P.reset(); S.reset();
    const puff = (o: number[], v: number[], born: number, life: number, size: number, grow: number, fire: number) => P.add({ aO: o, aV: v, aB: [born, life, size, grow], aS: [r(), r(), rr(-1.2, 1.2), fire] });
    const spark = (o: number[], v: number[], born: number, life: number, w: number, heat: number) => S.add({ aO: o, aV: v, aB: [born, life, w, heat] });
    const reach = (c: Chunk) => { const d = dir(); return [c.at.x + d[0] * c.size * 0.4, c.at.y + d[1] * c.size * 0.3, c.at.z + d[2] * c.size * 0.4]; };
    // the hull holding: jets of fire and sparks through its seams
    for (let i = 0; i < 9 * k; i++) { const c = chunks[Math.floor(r() * chunks.length)], d = dir(); puff(reach(c), [d[0] * 9, Math.abs(d[1]) * 9, d[2] * 9], rr(0, T0 * 0.8), rr(0.1, 0.2), rr(0.5, 1.1), 1, 1); }
    for (let i = 0; i < 40 * k; i++) { const c = chunks[Math.floor(r() * chunks.length)], d = dir(), v = rr(12, 34); spark(reach(c), [d[0] * v, d[1] * v, d[2] * v], rr(0, T0), rr(0.1, 0.35), rr(0.02, 0.05), rr(0.7, 1)); }
    // it goes: a fireball from the middle out, burning down to smoke
    for (let i = 0; i < 34 * k; i++) {
      const d = dir(), v = rr(3, 17) * big, o = rr(0.2, 1.8) * big;
      puff([d[0] * o * 1.6, d[1] * o * 0.7, 1 + d[2] * o * 1.6], [d[0] * v, d[1] * v * 0.8 + 2, d[2] * v], T0 + rr(0, 0.03), rr(0.2, 0.62), rr(0.9, 2.1) * big, rr(0.7, 1.5), rr(0.75, 1));
    }
    for (let i = 0; i < 16 * k; i++) { const d = dir(), v = rr(3, 14) * big; puff([d[0] * 1.5, d[1], d[2] * 1.5], [d[0] * v, d[1] * v + 2, d[2] * v], T0 + rr(0.03, 0.12), rr(0.5, 1), rr(1.1, 2.1) * big, rr(1.2, 2), rr(0, 0.35)); }
    for (let i = 0; i < 150 * k; i++) { const d = dir(), v = rr(18, 95); spark([d[0] * 1.5, d[1], d[2] * 1.5], [d[0] * v, d[1] * v, d[2] * v], T0 + rr(0, 0.02), rr(0.2, 0.95), rr(0.025, 0.075), rr(0.75, 1)); }
    // the engines, a second later
    const tail = chunks.reduce((a, c) => (c.at.z > a.at.z ? c : a), chunks[0]), tp = this.pieces[chunks.indexOf(tail)];
    const at = _v.copy(tail.at).addScaledVector(tp.v0, T1 - T0).toArray(), tv = tp.v0;
    for (let i = 0; i < 14 * k; i++) { const d = dir(), v = rr(3, 18); puff([at[0] + d[0], at[1] + d[1] * 0.6, at[2] + d[2]], [d[0] * v + tv.x * 0.7, d[1] * v + tv.y * 0.7, d[2] * v + tv.z * 0.7], T1 + rr(0, 0.02), rr(0.2, 0.5), rr(0.8, 1.7), rr(0.8, 1.5), 1); }
    for (let i = 0; i < 60 * k; i++) { const d = dir(), v = rr(14, 60); spark([at[0], at[1], at[2]], [d[0] * v + tv.x, d[1] * v + tv.y, d[2] * v + tv.z], T1 + rr(0, 0.015), rr(0.15, 0.5), rr(0.02, 0.06), 1); }
    // every piece trails fire, then smoke
    chunks.forEach((c, i) => {
      const p = this.pieces[i];
      for (let j = 0; j < 5 * k; j++) {
        const u = (j + r()) / (5 * k), te = 0.03 + u * 0.55, d = dir();
        puff([c.at.x + p.v0.x * te + d[0] * c.size * 0.2, c.at.y + p.v0.y * te + d[1] * c.size * 0.2, c.at.z + p.v0.z * te + d[2] * c.size * 0.2],
          [p.v0.x * 0.75 + d[0] * 2, p.v0.y * 0.75 + d[1] * 2, p.v0.z * 0.75 + d[2] * 2], T0 + te, rr(0.18, 0.42), rr(0.45, 0.95) * Math.min(1.3, c.size / 2.4), rr(1, 1.8), 1 - u * 0.7);
      }
    });
    P.done(); S.done();
  }

  /**
   * Your ship is gone: start the shot. `ship`: its drawn frame at that moment; `s`, `x`, `y`: where it is on the
   * track; `fwd`, `up`: the way it was going, and the track's up (the camera keeps to those, however the ship is banked).
   */
  start(track: Track, time: number, ship: THREE.Object3D, s: number, x: number, y: number, fwd: THREE.Vector3, up: THREE.Vector3) {
    if (this.state !== 'ready' && this.state !== 'built') return false;
    // from port one time, from starboard the next, if both are clear
    this.g = pickAngle(track, time, s, x, y, this.crashes++ % 2 === 1, STAND[this.model!.kind]);
    this.t = 0; this.from.copy(ship.position); this.wreck.quaternion.copy(ship.quaternion);
    this.fwd.copy(fwd).normalize(); this.up.copy(up); this.right.crossVectors(this.fwd, this.up).normalize(); this.up.crossVectors(this.right, this.fwd);
    // it flew into something: it goes less far on
    this.go = track.obstaclesNear(s + 14, 16, _near).some(o => { const [ox, oy] = track.obstaclePos(o, time); return Math.hypot(ox - x, oy - y) < o.r + 4; }) ? 0.35 : 1;
    this.clearLens(); this.group.visible = true; this.pose(); this.passes = this.findPasses();
    return true;
  }
  stop() { this.t = -1; this.group.visible = false; }

  update(dt: number) { if (this.on) { this.t += dt; this.pose(); } }

  private pose() {
    const t = this.t, te = crashClock(t), out = Math.max(0, te - T0), hold = Math.min(1, t / CRASH.hold);
    this.wreck.position.copy(this.from).addScaledVector(this.fwd, drift(te) * this.go);
    for (const p of this.pieces) {
      // holding: straining apart at the seams, shaking; then flying
      const strain = t < CRASH.hold ? hold * hold * 0.012 : 0.012;
      p.obj.position.copy(p.at).addScaledVector(p.v, out + strain * (0.35 + 0.65 * Math.min(1, out * 40 + 0.4)));
      if (t < CRASH.hold) p.obj.position.y += Math.sin(t * 190 + p.at.z * 3) * 0.035 * hold;
      p.obj.quaternion.setFromAxisAngle(p.axis, p.rate * (out + strain * 0.4));
    }
    const chips = this.chips;
    if (chips) {
      this.bits.forEach((b, i) => {
        const u = te - b.born; if (u <= 0) { chips.setMatrixAt(i, _m.makeScale(0, 0, 0)); return; }
        chips.setMatrixAt(i, _m.compose(_v.copy(b.at).addScaledVector(b.v, u), _q.setFromAxisAngle(b.axis, b.rate * u), b.s));
      });
      chips.instanceMatrix.needsUpdate = true;
    }
    const calm = comfort.flash;
    // torn metal: white-hot as it gives way, cooling to a dull red; the insides burn with it
    const heat = t < CRASH.hold ? hold : Math.exp(-out * 2.6);
    this.edge.color.setRGB(0.25 + 2.6 * heat, 0.04 + 1.5 * heat * heat, 0.015 + 0.7 * heat * heat * heat).multiplyScalar(0.45 + 0.55 * calm);
    this.inside.emissiveIntensity = (0.25 + 2.2 * heat) * (0.5 + 0.5 * calm);
    this.puffs.mesh.material.uniforms.uT.value = te; // (shared with the sparks)
    this.puffs.mesh.material.uniforms.uGlow.value = 0.55 + 0.45 * calm;
    this.sparks.mesh.material.uniforms.uTail.value = 0.012 + 0.02 * crashRate(t);
    const ro = Math.max(0, out), ra = ro > 0 ? Math.max(0, 1 - ro / 0.34) : 0;
    this.ring.visible = ra > 0; this.ring.scale.setScalar(1 + 62 * (1 - Math.exp(-3.4 * ro))); this.ring.material.uniforms.uA.value = ra * ra * 0.6 * calm;
    this.ring.quaternion.copy(_q.copy(this.wreck.quaternion).invert()).multiply(_q2.setFromUnitVectors(UP, _v.copy(this.up).addScaledVector(this.right, 0.35).addScaledVector(this.fwd, 0.18).normalize()));
    // the flash: one, gone in a few frames; the engines' is smaller
    const f0 = t < CRASH.hold ? 0 : Math.exp(-(t - CRASH.hold) * 17), f1 = t < CRASH.engines ? 0 : 0.3 * Math.exp(-(t - CRASH.engines) * 12), f = Math.max(f0, f1);
    this.flash.visible = f > 0.01; this.flash.material.opacity = f * 0.8 * calm; this.flash.scale.setScalar(12 + 20 * f);
    if (f1 > f0) { const p = this.tail(); this.flash.position.copy(p.obj.position); } else this.flash.position.set(0, 0, 1);
  }
  private tail() { return this.pieces.reduce((a, p) => (p.at.z > a.at.z ? p : a), this.pieces[0]); }

  /** where the camera is now; `shake`: whether it may shake (Settings) */
  look(shake: boolean): CrashView {
    const t = this.t, v = this.view, [f, x, y] = crashEye(this.g, t), c = _v.copy(this.from).addScaledVector(this.fwd, drift(crashClock(t)) * this.go * 0.9);
    v.pos.copy(c).addScaledVector(this.fwd, f).addScaledVector(this.right, x).addScaledVector(this.up, y);
    v.at.copy(c).addScaledVector(this.up, 0.7 + 2.2 * smooth(CRASH.hold, 1.6, t));
    const jolt = shake ? (t < CRASH.hold ? 0.05 * (t / CRASH.hold) : 0.55 * Math.exp(-(t - CRASH.hold) * 5) + (t > CRASH.engines ? 0.16 * Math.exp(-(t - CRASH.engines) * 5) : 0)) : 0;
    if (jolt > 0.003) for (const [d, p] of [[this.right, 41], [this.up, 53]] as const) { const o = (Math.sin(t * p) + Math.sin(t * p * 1.73 + 2)) * 0.5 * jolt; v.pos.addScaledVector(d, o); v.at.addScaledVector(d, o * 0.6); }
    // leaning a little, coming level as the pieces spread
    v.up.copy(this.up).addScaledVector(this.right, Math.sign(this.g.a) * (0.2 - 0.14 * smooth(0, 3, t))).normalize();
    v.fov = 44 + 5 * smooth(CRASH.hold, 0.9, t);
    return v;
  }

  /** draw it once where it can't be seen, so that every buffer is on the card and every shader is linked before it is needed */
  warm(camera: THREE.Camera) {
    this.wreck.position.copy(camera.position).addScaledVector(camera.getWorldDirection(_v), -400);
    for (const p of this.pieces) p.obj.traverse(o => { o.frustumCulled = false; });
    this.ring.visible = this.flash.visible = true; this.group.visible = true;
  }
  warmed() { for (const p of this.pieces) p.obj.traverse(o => { o.frustumCulled = true; }); this.group.visible = false; this.state = 'ready'; }

  dispose() {
    this.stop(); this.clear(); this.puffs.mesh.geometry.dispose(); this.puffs.mesh.material.dispose(); this.sparks.mesh.geometry.dispose(); this.sparks.mesh.material.dispose();
    this.ring.geometry.dispose(); this.ring.material.dispose(); this.flash.material.dispose(); this.inside.dispose(); this.edge.dispose(); this.chipMat.dispose(); this.chipGeo.dispose(); this.noise.dispose();
  }
}

/** let go of the cut hulls (their pieces are shared by every race flown with that ship) */
export function dropCuts() { for (const c of cuts.values()) disposeChunks(c); cuts.clear(); }
