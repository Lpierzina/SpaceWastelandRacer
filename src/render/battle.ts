import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Track } from '../game/track';
import type { Quality } from '../core/save';
import { rng } from '../core/rng';
import { buildCapital, familyMaterials, type BuiltCapital } from './capitalRegistry';
import { PLANET_DIR } from './sky';
import { disposeTree } from './dispose';
import { comfort } from './comfort';

/**
 * Jadeheart Siege: a space battle that keeps going while you race. Purely visual: two fleets of capital ships
 * trade turbolaser fire, beams and missile salvos; fighters dogfight near the track; stray shots streak across
 * the course; lightning flickers on the gas giant. Nothing here touches the race simulation.
 */

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const _cd = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);

export interface Faction { laser: number; engine: number; hull: number; accent: number; base: string; warm: boolean }
export const FACTIONS: Faction[] = [
  { laser: 0x8fe8ff, engine: 0x7fc8ff, hull: 0xa4acb4, accent: 0x6fd0ff, base: '#263038', warm: false }, // Coalition
  { laser: 0xff4a3a, engine: 0xff7a40, hull: 0x6a5a5e, accent: 0xff5030, base: '#2a1e22', warm: true },  // Hegemony
];

// ------------------------------------------------------------------ particles (missile smoke, exhaust)
const pVert = /* glsl */`
attribute float aBirth; attribute float aSize; attribute float aLife; attribute vec3 aColor;
uniform float uTime; uniform float uViewH; uniform float uGrow; uniform float uMax; uniform float uNear;
varying float vA; varying vec3 vC;
void main() {
  float age = uTime - aBirth, k = age / aLife;
  vA = (k < 0.0 || k > 1.0) ? 0.0 : (1.0 - k) * min(1.0, age * 10.0);
  vC = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  if (uNear > 0.0) vA *= smoothstep(uNear * 0.35, uNear, -mv.z);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vA > 0.0 ? min(uMax * uViewH, aSize * (1.0 + k * uGrow) * projectionMatrix[1][1] * uViewH * 0.5 / max(1.0, -mv.z)) : 0.0;
}`;
const pFrag = /* glsl */`
uniform sampler2D uMap; varying float vA; varying vec3 vC;
void main() { float a = texture2D(uMap, gl_PointCoord).a * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC, a); }`;

export class Particles {
  readonly points: THREE.Points;
  private head = 0;
  private pos: Float32Array; private birth: Float32Array; private size: Float32Array; private life: Float32Array; private col: Float32Array;
  private mat: THREE.ShaderMaterial;
  constructor(private max: number, glow: THREE.Texture, additive: boolean, grow: number) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.birth = new Float32Array(max).fill(-1e9); this.size = new Float32Array(max);
    this.life = new Float32Array(max).fill(1); this.col = new Float32Array(max * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aBirth', new THREE.BufferAttribute(this.birth, 1));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.ShaderMaterial({ vertexShader: pVert, fragmentShader: pFrag, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTime: { value: 0 }, uViewH: { value: 800 }, uGrow: { value: grow }, uMax: { value: 10 }, uNear: { value: 0 }, uMap: { value: glow } } });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
  }
  /** cap a particle's size on screen at this fraction of the view's height (a puff right by the camera stays a puff) */
  maxScreen(frac: number) { this.mat.uniforms.uMax.value = frac; return this; }
  /** fade out what comes nearer the camera than `d` (a cloud the lens flies through, instead of blobs over the frame) */
  nearFade(d: number) { this.mat.uniforms.uNear.value = d; return this; }
  /** let each particle move at the velocity it is emitted with (update's dt moves them): venting gas, sparks */
  drifting() { this.vel = new Float32Array(this.max * 3); return this; }
  private vel: Float32Array | null = null;
  emit(p: THREE.Vector3, size: number, color: THREE.Color, time: number, life: number, v?: THREE.Vector3) {
    const i = this.head; this.head = (this.head + 1) % this.max;
    this.pos.set([p.x, p.y, p.z], i * 3); this.col.set([color.r, color.g, color.b], i * 3);
    this.birth[i] = time; this.size[i] = size; this.life[i] = life;
    if (this.vel) this.vel.set(v ? [v.x, v.y, v.z] : [0, 0, 0], i * 3);
  }
  update(time: number, viewH: number, dt = 0) {
    if (this.vel && dt) { const p = this.pos, v = this.vel; for (let i = 0; i < p.length; i++) p[i] += v[i] * dt; }
    this.mat.uniforms.uTime.value = time; this.mat.uniforms.uViewH.value = viewH;
    for (const k of ['position', 'aBirth', 'aSize', 'aLife', 'aColor']) this.points.geometry.attributes[k].needsUpdate = true;
  }
}

// ------------------------------------------------------------------ laser bolts
interface Bolt { p: THREE.Vector3; d: THREE.Vector3; speed: number; life: number; len: number; w: number; onEnd?: () => void }
export class Bolts {
  readonly mesh: THREE.InstancedMesh;
  private list: Bolt[] = [];
  constructor(private max: number, color: number) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0;
  }
  fire(from: THREE.Vector3, to: THREE.Vector3, speed: number, len: number, w: number, overshoot = 1, onEnd?: () => void) {
    if (this.list.length >= this.max) return;
    const d = to.clone().sub(from), dist = d.length(); d.divideScalar(dist || 1);
    this.list.push({ p: from.clone(), d, speed, life: dist / speed * overshoot, len, w, onEnd });
  }
  update(dt: number) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i]; b.life -= dt;
      if (b.life <= 0) { b.onEnd?.(); this.list.splice(i, 1); continue; }
      b.p.addScaledVector(b.d, b.speed * dt);
    }
    for (const b of this.list) {
      _q.setFromUnitVectors(Z, b.d); _v.copy(b.p).addScaledVector(b.d, -b.len / 2);
      this.mesh.setMatrixAt(n++, _m.compose(_v, _q, _s.set(b.w, b.w, b.len)));
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ explosions
interface Blast { sp: THREE.Sprite; age: number; life: number; size: number; grow: number; flash: boolean }
export class Blasts {
  readonly group = new THREE.Group();
  private free: THREE.Sprite[] = []; private live: Blast[] = [];
  constructor(glow: THREE.Texture, n: number) {
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
      sp.visible = false; this.group.add(sp); this.free.push(sp);
    }
  }
  private take(p: THREE.Vector3, color: number, size: number, life: number, grow: number, flash: boolean) {
    const sp = this.free.pop(); if (!sp) return;
    sp.visible = true; sp.position.copy(p); sp.material.color.setHex(color);
    this.live.push({ sp, age: 0, life, size, grow, flash });
  }
  /** a fireball with a white flash */
  boom(p: THREE.Vector3, size: number) {
    this.take(p, 0xffffff, size * 0.9, 0.22, 0.8, true);
    this.take(p, 0xff8a30, size, 0.9 + size / 300, 1.6, false);
  }
  /** a short glow (muzzle flash, beam charge, lightning) */
  flash(p: THREE.Vector3, color: number, size: number, life: number) { this.take(p, color, size, life, 0, true); }
  update(dt: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const b = this.live[i]; b.age += dt; const k = b.age / b.life;
      if (k >= 1) { b.sp.visible = false; this.free.push(b.sp); this.live.splice(i, 1); continue; }
      b.sp.scale.setScalar(b.size * (0.5 + k * b.grow));
      b.sp.material.opacity = b.flash ? (1 - k) * comfort.flash : (1 - k) * (1 - k) * 1.2;
    }
  }
}

// ------------------------------------------------------------------ capital ships
interface Capital { group: THREE.Group; faction: number; len: number; base: THREE.Vector3; heading: THREE.Vector3; turrets: THREE.Vector3[];
  phase: number; nextShot: number; nextBeam: number; nextSalvo: number }

// ------------------------------------------------------------------ fighters
interface Pair { anchor: THREE.Vector3; amp: THREE.Vector3; freq: THREE.Vector3; ph: THREE.Vector3; leader: number; burst: number; nextShot: number; dead: number; t0: number }

export function fighterGeometry() {
  const body = new THREE.ConeGeometry(1.1, 7, 5); body.rotateX(Math.PI / 2);                 // nose along +Z
  const wing = new THREE.BoxGeometry(8, 0.3, 2.4); wing.translate(0, 0, -1.2);
  const fin = new THREE.BoxGeometry(0.3, 1.8, 1.6); fin.translate(0, 0.9, -2.2);
  const g = mergeGeometries([body.toNonIndexed(), wing.toNonIndexed(), fin.toNonIndexed()])!;
  body.dispose(); wing.dispose(); fin.dispose();
  return g;
}

export class Battle {
  readonly group = new THREE.Group();
  /** called for every explosion: world position and size (the view adds camera shake and sound for close ones) */
  onBlast: ((p: THREE.Vector3, size: number) => void) | null = null;
  private rand: () => number;
  private caps: Capital[] = [];
  private hulls: BuiltCapital[] = [];
  private bolts: Bolts[]; private small: Bolts[];
  private blasts: Blasts;
  private smoke: Particles; private exhaust: Particles;
  private missiles: { p0: THREE.Vector3; p1: THREE.Vector3; p2: THREE.Vector3; t: number; dur: number; f: number; size: number; emit: number }[] = [];
  private beams: { mesh: THREE.Mesh; core: THREE.Mesh; from: () => THREE.Vector3; to: THREE.Vector3; t: number; dur: number; f: number; nextHit: number }[] = [];
  private beamPool: { mesh: THREE.Mesh; core: THREE.Mesh }[] = [];
  private pairs: Pair[] = [];
  private fighters: THREE.InstancedMesh[];
  private time = 0;
  private nextStray = 1; private nextStrayMissile = 4; private nextLightning = 1;
  private colors: THREE.Color[] = FACTIONS.map(f => new THREE.Color(f.laser));
  private smokeCol = new THREE.Color(0.42, 0.42, 0.4); private fireCol = new THREE.Color(1.0, 0.6, 0.25);

  constructor(private track: Track, private glow: THREE.Texture, quality: Quality) {
    this.rand = rng(track.def.seed + 501);
    const low = quality === 'low';
    this.bolts = FACTIONS.map(f => new Bolts(low ? 60 : 140, f.laser));
    this.small = FACTIONS.map(f => new Bolts(low ? 40 : 90, f.laser));
    this.blasts = new Blasts(glow, low ? 40 : 80);
    this.smoke = new Particles(low ? 1200 : 3000, glow, false, 3.5);
    this.exhaust = new Particles(low ? 400 : 900, glow, true, -0.6);
    for (const b of [...this.bolts, ...this.small]) this.group.add(b.mesh);
    this.group.add(this.blasts.group, this.smoke.points, this.exhaust.points);
    this.buildFleets(low ? 3 : 4);
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
      const geo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); geo.translate(0, 0.5, 0);
      const mesh = new THREE.Mesh(geo, mat), core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
      mesh.visible = core.visible = false; mesh.frustumCulled = core.frustumCulled = false;
      this.group.add(mesh, core); this.beamPool.push({ mesh, core });
    }
    const fg = fighterGeometry();
    this.fighters = FACTIONS.map(f => {
      const m = new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ color: f.hull, emissive: f.accent, emissiveIntensity: 0.25, metalness: 0.6, roughness: 0.4, flatShading: true }), 12);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; this.group.add(m); return m;
    });
    for (let i = 0; i < (low ? 3 : 6); i++) this.pairs.push(this.newPair(0, i * 900));
  }

  private buildFleets(perSide: number) {
    const tr = this.track, rand = this.rand, c = tr.centroid;
    let extent = 0; const p = new THREE.Vector3();
    for (let s = 0; s < tr.length; s += 100) extent = Math.max(extent, tr.pointAt(s, p).distanceTo(c));
    const fwd = new THREE.Vector3(PLANET_DIR.x, 0, PLANET_DIR.z).normalize(), side = new THREE.Vector3().crossVectors(Y, fwd).normalize();
    // registry hulls (the same ships as the story scenes): Coalition cruisers and battleships against Thrask cruisers and
    // dreadnoughts, low detail at this range; the second ship of each line has already taken hits
    const fam = [familyMaterials('coalition'), familyMaterials('thrask')];
    for (let f = 0; f < 2; f++) for (let i = 0; i < perSide; i++) {
      const len = 700 + rand() * 900, big = len > 1150;
      const id = f ? (big ? 'thrask.dreadnought' : 'thrask.cruiser') : (big ? 'coalition.battleship' : 'coalition.cruiser');
      const ship = buildCapital(id, { glow: this.glow, rand, quality: 'low', length: len, materials: fam[f], state: i === 1 ? 'damaged' : 'intact' });
      ship.group.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; for (const x of m ? (Array.isArray(m) ? m : [m]) : []) (x as THREE.MeshBasicMaterial).fog = false; }); // a backdrop: never fogged out
      this.hulls.push(ship);
      const group = ship.group, turrets = ship.turrets.length ? ship.turrets : [new THREE.Vector3(len * 0.3, 0, 0)];
      const base = c.clone().addScaledVector(side, (f ? -1 : 1) * (extent + 350 + rand() * 900))
        .addScaledVector(fwd, (i - (perSide - 1) / 2) * 1700 + (rand() - 0.5) * 600).add(_v.set(0, 280 + rand() * 900, 0));
      const heading = fwd.clone().applyAxisAngle(Y, (rand() - 0.5) * 0.5).normalize(); // both battle lines steam the same way, broadside to broadside
      group.position.copy(base); group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), heading);
      group.rotateX((rand() - 0.5) * 0.15);
      this.group.add(group);
      this.caps.push({ group, faction: f, len, base, heading, turrets, phase: rand() * 6, nextShot: rand(), nextBeam: 3 + rand() * 10, nextSalvo: 2 + rand() * 8 });
    }
  }

  private enemyOf(c: Capital) { const list = this.caps.filter(o => o.faction !== c.faction); return list[Math.floor(this.rand() * list.length)]; }
  private hullPoint(c: Capital, out: THREE.Vector3) {
    return out.set((this.rand() - 0.5) * c.len * 0.8, (this.rand() - 0.5) * c.len * 0.08, (this.rand() - 0.5) * c.len * 0.12).applyMatrix4(c.group.matrixWorld);
  }

  private blast(p: THREE.Vector3, size: number) {
    this.blasts.boom(p, size);
    for (let i = 0; i < 4; i++) this.smoke.emit(_w.copy(p).add(_a.set(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(size * 0.4)), size * 0.7, this.smokeCol, this.time, 3 + this.rand() * 2);
    this.onBlast?.(p, size);
  }

  // ---------------------------------------------------------------- fighters
  private newPair(focusS: number, ahead = 0): Pair {
    const rand = this.rand, tr = this.track, R = tr.def.radius;
    const s = focusS + 600 + ahead + rand() * 1200, a = rand() * Math.PI * 2, d = R + 160 + rand() * 420;
    const anchor = tr.toWorld(s, Math.cos(a) * d, Math.sin(a) * d * 0.5 + 80 + rand() * 120, new THREE.Vector3());
    return { anchor, amp: new THREE.Vector3(180 + rand() * 180, 60 + rand() * 90, 180 + rand() * 180), freq: new THREE.Vector3(0.7 + rand() * 0.5, 0.9 + rand() * 0.6, 0.6 + rand() * 0.5),
      ph: new THREE.Vector3(rand() * 6, rand() * 6, rand() * 6), leader: rand() < 0.5 ? 0 : 1, burst: 0, nextShot: 1 + rand() * 2, dead: 0, t0: this.time };
  }
  private pairPos(p: Pair, t: number, out: THREE.Vector3) {
    return out.set(p.amp.x * Math.sin(p.freq.x * t + p.ph.x), p.amp.y * Math.sin(p.freq.y * t + p.ph.y), p.amp.z * Math.sin(p.freq.z * t + p.ph.z)).add(p.anchor);
  }

  update(dt: number, camera: THREE.Camera, focusS: number, viewH: number) {
    const rand = this.rand, t = (this.time += dt);
    // capital ships drift in their battle lines and fire
    for (const h of this.hulls) h.update(t); // running lights, and the fires on the ships already hit
    for (const c of this.caps) {
      c.group.position.copy(c.base).addScaledVector(c.heading, Math.sin(t * 0.025 + c.phase) * 260).add(_v.set(0, Math.sin(t * 0.11 + c.phase) * 18, 0));
      c.group.updateMatrixWorld();
      if ((c.nextShot -= dt) <= 0) {
        c.nextShot = 0.3 + rand() * 0.9;
        const e = this.enemyOf(c), hit = rand() < 0.55;
        const from = c.turrets[Math.floor(rand() * c.turrets.length)].clone().applyMatrix4(c.group.matrixWorld);
        const to = this.hullPoint(e, new THREE.Vector3()); if (!hit) to.add(_v.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(e.len * 1.2));
        const len = 120 + rand() * 80;
        for (let k = 0; k < 2; k++) {
          const off = _a.set(0, k * 6, 0);
          this.bolts[c.faction].fire(from.clone().add(off), to.clone().add(off), 3200, len, 3.6, hit ? 1 : 1.6, hit && k === 0 ? () => this.blast(to, 40 + rand() * 60) : undefined);
        }
        this.blasts.flash(from, FACTIONS[c.faction].laser, 40, 0.15);
      }
      if ((c.nextBeam -= dt) <= 0) {
        c.nextBeam = 9 + rand() * 10;
        const slot = this.beamPool.find(b => !b.mesh.visible);
        if (slot) {
          const e = this.enemyOf(c), tur = c.turrets[0];
          const to = this.hullPoint(e, new THREE.Vector3());
          slot.mesh.visible = slot.core.visible = true;
          (slot.mesh.material as THREE.MeshBasicMaterial).color.set(FACTIONS[c.faction].laser).multiplyScalar(1.6);
          this.beams.push({ ...slot, from: () => _b.copy(tur).applyMatrix4(c.group.matrixWorld), to, t: -0.6, dur: 1.6, f: c.faction, nextHit: 0 });
        }
      }
      if ((c.nextSalvo -= dt) <= 0) {
        c.nextSalvo = 6 + rand() * 8;
        const e = this.enemyOf(c), n = 4 + Math.floor(rand() * 3);
        for (let k = 0; k < n; k++) {
          const p0 = this.hullPoint(c, new THREE.Vector3()), p2 = this.hullPoint(e, new THREE.Vector3());
          const p1 = p0.clone().lerp(p2, 0.35).add(_v.set(rand() - 0.5, 0.6 + rand() * 0.6, rand() - 0.5).multiplyScalar(1400));
          this.missiles.push({ p0, p1, p2, t: -k * 0.18, dur: 3.2 + rand() * 1.4, f: c.faction, size: 50 + rand() * 40, emit: 0 });
        }
      }
    }
    // stray fire across the race course, so the battle is all around you
    const tr = this.track, R = tr.def.radius;
    if ((this.nextStray -= dt) <= 0) {
      this.nextStray = 0.45 + rand() * 0.9;
      const s = focusS + 250 + rand() * 900, a = rand() * Math.PI * 2, d = R + 30 + rand() * 200;
      const q = tr.toWorld(s, Math.cos(a) * d, Math.abs(Math.sin(a)) * d * 0.7 + 30, new THREE.Vector3());
      tr.rightAt(s, _a); tr.tangentAt(s, _b);
      const dir = _a.clone().multiplyScalar(rand() < 0.5 ? 1 : -1).addScaledVector(_b, (rand() - 0.5) * 0.9).add(_v.set(0, (rand() - 0.5) * 0.5, 0)).normalize();
      const f = rand() < 0.5 ? 0 : 1;
      for (let k = 0; k < (rand() < 0.5 ? 2 : 1); k++) {
        const from = q.clone().addScaledVector(dir, -2600 - k * 120), to = q.clone().addScaledVector(dir, 2600 - k * 120);
        this.bolts[f].fire(from, to, 3600, 170, 3.2);
      }
    }
    if ((this.nextStrayMissile -= dt) <= 0) {
      this.nextStrayMissile = 5 + rand() * 6;
      const c = this.caps[Math.floor(rand() * this.caps.length)], a = rand() * Math.PI * 2, d = R + 60 + rand() * 160;
      const p2 = tr.toWorld(focusS + 1300 + rand() * 700, Math.cos(a) * d, Math.abs(Math.sin(a)) * d * 0.6 + 40, new THREE.Vector3());
      const p0 = this.hullPoint(c, new THREE.Vector3()), p1 = p0.clone().lerp(p2, 0.5).add(_v.set(0, 900, 0));
      this.missiles.push({ p0, p1, p2, t: 0, dur: 2.6, f: c.faction, size: 70 + rand() * 30, emit: 0 });
    }
    // missiles: curved flight with a smoke trail
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i]; m.t += dt / m.dur;
      if (m.t < 0) continue;
      if (m.t >= 1) { this.blast(m.p2, m.size); this.missiles.splice(i, 1); continue; }
      const e = m.t * m.t * (1.6 - 0.6 * m.t), u = 1 - e;
      _v.copy(m.p0).multiplyScalar(u * u).addScaledVector(m.p1, 2 * u * e).addScaledVector(m.p2, e * e);
      this.exhaust.emit(_v, 26, this.fireCol, t, 0.12);
      if ((m.emit -= dt) <= 0) { m.emit = 0.035; this.smoke.emit(_v, 14, this.smokeCol, t, 2.2 + rand()); }
    }
    // heavy beams: charge, fire, impacts
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]; b.t += dt;
      const from = b.from();
      if (b.t < 0) { if (rand() < 0.4) this.blasts.flash(from, FACTIONS[b.f].laser, 60 + (b.t + 0.6) * 120, 0.08); continue; }
      if (b.t > b.dur) { b.mesh.visible = b.core.visible = false; this.beams.splice(i, 1); this.blast(b.to, 220); continue; }
      const dir = _w.copy(b.to).sub(from), len = dir.length(); dir.divideScalar(len);
      const env = Math.min(1, b.t * 6, (b.dur - b.t) * 4), w = (6 + Math.sin(t * 70) * 1.5) * env;
      _q.setFromUnitVectors(Y, dir);
      b.mesh.position.copy(from); b.mesh.quaternion.copy(_q); b.mesh.scale.set(w * 2.2, len, w * 2.2);
      b.core.position.copy(from); b.core.quaternion.copy(_q); b.core.scale.set(w * 0.6, len, w * 0.6);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * env;
      if ((b.nextHit -= dt) <= 0) { b.nextHit = 0.18; this.blasts.boom(_a.copy(b.to).add(_v.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(40)), 70 + rand() * 50); }
    }
    // fighters dogfight in pairs near the track; a pair that falls behind is moved ahead again
    const camDir = camera.getWorldDirection(_cd), counts = [0, 0];
    for (let i = 0; i < this.pairs.length; i++) {
      let p = this.pairs[i];
      _v.copy(p.anchor).sub(camera.position);
      if (_v.length() > 3200 || _v.dot(camDir) < -500) { p = this.pairs[i] = this.newPair(focusS); }
      const lt = t - p.t0;
      if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0) this.pairs[i] = this.newPair(focusS); continue; }
      for (const [who, lag] of [[p.leader, 0], [1 - p.leader, 0.55]] as const) {
        const pos = this.pairPos(p, lt - lag, new THREE.Vector3()), ahead = this.pairPos(p, lt - lag + 0.05, _b);
        const vel = ahead.sub(pos).normalize();
        _q.setFromUnitVectors(Z, vel);
        this.fighters[who].setMatrixAt(counts[who]++, _m.compose(pos, _q, _s.setScalar(1.3)));
        this.exhaust.emit(_w.copy(pos).addScaledVector(vel, -5), 7, this.colors[who], t, 0.25);
        if (lag > 0 && (p.nextShot -= dt) <= 0) {
          const target = this.pairPos(p, lt + 0.08, new THREE.Vector3());
          this.small[who].fire(pos.clone().addScaledVector(vel, 4), target, 1500, 22, 0.9, 1.3);
          if (++p.burst >= 6) {
            p.burst = 0; p.nextShot = 0.8 + rand() * 1.2;
            if (rand() < 0.14) { this.blast(this.pairPos(p, lt, new THREE.Vector3()), 30 + rand() * 20); p.dead = 1.5; }
          } else p.nextShot = 0.09;
        }
      }
    }
    this.fighters.forEach((m, i) => { m.count = counts[i]; m.instanceMatrix.needsUpdate = true; });
    // lightning on the gas giant (placed far away along its direction, so it sits on the planet's disc)
    if ((this.nextLightning -= dt) <= 0) {
      this.nextLightning = 0.5 + rand() * 1.8;
      const t1 = _a.crossVectors(PLANET_DIR, Y).normalize(), t2 = _b.crossVectors(t1, PLANET_DIR);
      const r = Math.sqrt(rand()) * 0.4, ang = rand() * Math.PI * 2;
      const dir = _v.copy(PLANET_DIR).addScaledVector(t1, Math.cos(ang) * r).addScaledVector(t2, Math.sin(ang) * r).normalize();
      const p = _w.copy(camera.position).addScaledVector(dir, 8200);
      this.blasts.flash(p, 0xc8ffe0, 250 + rand() * 450, 0.12);
      if (rand() < 0.5) this.blasts.flash(p, 0xe8fff0, 180 + rand() * 300, 0.25);
    }
    for (const b of [...this.bolts, ...this.small]) b.update(dt);
    this.blasts.update(dt);
    this.smoke.update(t, viewH); this.exhaust.update(t, viewH);
  }

  dispose() { disposeTree(this.group, [this.glow]); }
}
