import * as THREE from 'three';
import type { Ship } from '../game/race';
import type { ShipKind } from '../data/racers';
import type { Quality } from '../core/save';
import type { ShipModel } from './shipMesh';
import { lens, LENS_PARS, LENS_FADE } from './lens';

/**
 * Each hull's own engines, boost and wear in a race (visual only: the race never reads any of this).
 *
 * - Scrap Comet: a ragged orange flame that sputters, puffs of oily smoke, the odd backfire; on boost it throws a
 *   shower of sparks and bangs.
 * - Pink Phantom: two long, steady needle flames with shock diamonds; on boost (and in hard turns) vapour streams
 *   off its wing tips.
 * - Iron Hauler: four short, fat plumes and heavy smoke; on boost a shock ring kicks out behind it and the flames burn
 *   blue-white.
 * - Echo Drone: three short ion jets that shed rings; on boost the rings come fast and its lit edges flare.
 * - Asteroid Bomber: two wide furnace flames, soot, and grit shaken off its rocks; on boost it sheds embers.
 * - Boost Junky: one great lime torch that licks out of its headers too; on boost they all spit fire.
 *
 * Every ship shows its damage: sparks from about 70% hull, smoke from 50%, fire and a coughing engine from 25%, the
 * paint scorched darker as it goes, and a hot flash where it's hit.
 */

/** per hull: flame width and length, how much it flickers, how it banks (gain on turn rate, the most it rolls, how
 *  fast it settles), and how much it bobs on its thrusters */
export interface FlightStyle { w: number; l: number; flicker: number; roll: number; rollMax: number; rollRate: number; bob: number }
export const STYLE: Record<ShipKind, FlightStyle> = {
  scrap: { w: 1, l: 1, flicker: 0.35, roll: 0.45, rollMax: 0.95, rollRate: 8, bob: 0.05 },
  phantom: { w: 0.7, l: 1.4, flicker: 0.05, roll: 0.62, rollMax: 1.25, rollRate: 11, bob: 0 },
  hauler: { w: 1.3, l: 0.78, flicker: 0.14, roll: 0.24, rollMax: 0.42, rollRate: 3.5, bob: 0.08 },
  drone: { w: 0.8, l: 0.55, flicker: 0.04, roll: 0.13, rollMax: 0.26, rollRate: 6, bob: 0.22 },
  bomber: { w: 1.15, l: 0.85, flicker: 0.24, roll: 0.42, rollMax: 0.85, rollRate: 7, bob: 0.06 },
  junky: { w: 0.7, l: 0.82, flicker: 0.12, roll: 0.36, rollMax: 0.7, rollRate: 6, bob: 0 },
};

/** a soft, lumpy puff for smoke */
function puffTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) {
    const px = 22 + r() * 20, py = 22 + r() * 20, rad = 10 + r() * 12;
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const VERT = /* glsl */ `
uniform float scale;
attribute float size; attribute float alpha; attribute vec3 tint;
varying vec3 vC; varying float vA;
void main() {
  vC = tint; vA = alpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = alpha <= 0.0 ? 0.0 : min(480.0, size * scale / max(0.5, -mv.z));
}`;
const FRAG = /* glsl */ `
uniform sampler2D map; ${LENS_PARS}
varying vec3 vC; varying float vA;
void main() {
  float a = texture2D(map, gl_PointCoord).a * vA;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vC, a);
  ${LENS_FADE}
}`;

/** pooled particles with their own size, colour and fade (no allocations per frame) */
class Particles {
  readonly points: THREE.Points;
  private head = 0;
  private pos: Float32Array; private vel: Float32Array; private tint: Float32Array; private alpha: Float32Array; private size: Float32Array;
  private life: Float32Array; private max: Float32Array; private s0: Float32Array; private grow: Float32Array; private a0: Float32Array; private drag: Float32Array;
  private mat: THREE.ShaderMaterial;
  /** `smoke`: fades in, then out (else bright at birth, fading out) */
  constructor(tex: THREE.Texture, private n: number, additive: boolean, private smoke: boolean) {
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.tint = new Float32Array(n * 3);
    this.alpha = new Float32Array(n); this.size = new Float32Array(n); this.life = new Float32Array(n); this.max = new Float32Array(n);
    this.s0 = new Float32Array(n); this.grow = new Float32Array(n); this.a0 = new Float32Array(n); this.drag = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, scale: { value: 400 }, uLens: lens }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
  }
  /** `drag` slows the particle's whole velocity, the ship's speed it inherits included: keep it small (this is space) */
  emit(p: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, size: number, life: number, grow = 1, alpha = 1, drag = 0.1) {
    const i = this.head; this.head = (this.head + 1) % this.n;
    const j = i * 3;
    this.pos[j] = p.x; this.pos[j + 1] = p.y; this.pos[j + 2] = p.z;
    this.vel[j] = v.x; this.vel[j + 1] = v.y; this.vel[j + 2] = v.z;
    this.tint[j] = c.r; this.tint[j + 1] = c.g; this.tint[j + 2] = c.b;
    this.life[i] = this.max[i] = life; this.s0[i] = this.size[i] = size; this.grow[i] = grow; this.a0[i] = alpha; this.drag[i] = drag;
    this.alpha[i] = this.smoke ? 0 : alpha;
  }
  update(dt: number, scale: number) {
    this.mat.uniforms.scale.value = scale;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const j = i * 3, k = Math.exp(-this.drag[i] * dt);
      this.vel[j] *= k; this.vel[j + 1] *= k; this.vel[j + 2] *= k;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const u = 1 - Math.max(0, this.life[i]) / this.max[i];
      this.size[i] = this.s0[i] * (1 + this.grow[i] * u);
      this.alpha[i] = this.life[i] <= 0 ? 0 : this.a0[i] * (this.smoke ? Math.min(1, u * 6) * (1 - u) : (1 - u) * (1 - u * 0.3));
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.tint.needsUpdate = a.alpha.needsUpdate = a.size.needsUpdate = true;
  }
  dispose() { this.points.geometry.dispose(); this.mat.dispose(); }
}

interface Ring { mesh: THREE.Mesh; t: number; at: THREE.Vector3 }
interface Per {
  ship: Ship; m: ShipModel; st: FlightStyle;
  prev: THREE.Vector3; vel: THREE.Vector3; seen: boolean; wasBoost: boolean;
  /** what's owed to each kind of particle (see many()), the time to the next backfire, a bang's flash */ acc: Record<string, number>; backfire: number; bang: number;
  /** a sputter in progress (the flame drops out), a hit's hot flash, damage (0..1, eased) */ cough: number; flash: number; dmg: number;
  rings: Ring[]; paint: { color: THREE.Color; emissive: THREE.Color; ei: number }[]; lit: THREE.Color; core: THREE.MeshBasicMaterial[]; coreBase: THREE.Color[];
  /** the flames' and glows' own colours, and how far they are to the Reserves' green now, 0..1 */
  flame: THREE.Color[]; glow: THREE.Color[]; green: number;
  diamonds: THREE.SpriteMaterial | null; hurt: THREE.Vector3[];
  /** the stick a moment ago (for the manoeuvring thrusters' puffs) */ yawWas: number; pitchWas: number; rcsCool: number;
}

const _w = new THREE.Vector3(), _v = new THREE.Vector3(), _r = new THREE.Vector3(), _a = new THREE.Vector3(), _back = new THREE.Vector3(), _up = new THREE.Vector3(), _c = new THREE.Color();
/** what burns when it's the Reserves */
const RESERVES = new THREE.Color(0x12e650), RESERVES_CORE = new THREE.Color(0x35ff78);
const SMOKE = new THREE.Color(0x9a8c80), OILY = new THREE.Color(0x4a423c), BLACK = new THREE.Color(0x0e0a08), FIRE = new THREE.Color(0xff7a20), EMBER = new THREE.Color(0xd83a10);
/** the manoeuvring thrusters' puffs, per hull */
const RCS: Record<ShipKind, number> = { scrap: 0xfff0d8, phantom: 0xffe0f4, hauler: 0xfff4e0, drone: 0x7ff0ff, bomber: 0xffe8c8, junky: 0xe6ffc0 };
const SPARK = new THREE.Color(0xffd070), WHITE = new THREE.Color(0xffffff), HOT = new THREE.Color(0xbfe4ff), FLASH = new THREE.Color(0xff6020), SCORCH = new THREE.Color(0x1c1612);

export class ShipFx {
  readonly group = new THREE.Group();
  private glow: Particles; private smoke: Particles;
  private per: Per[] = [];
  private ringGeo = new THREE.TorusGeometry(1, 0.07, 6, 28);
  private shock = new THREE.TorusGeometry(1, 0.12, 6, 40);
  private waves: { mesh: THREE.Mesh; t: number }[] = [];
  /** emission per second, by graphics quality */
  private rate = 1;

  constructor(glowTex: THREE.Texture, quality: Quality) {
    this.rate = quality === 'low' ? 0.35 : quality === 'medium' ? 0.7 : quality === 'ultra' ? 1.4 : 1;
    this.glow = new Particles(glowTex, quality === 'low' ? 500 : quality === 'ultra' ? 2200 : 1400, true, false);
    this.smoke = new Particles(puffTexture(), quality === 'low' ? 300 : quality === 'ultra' ? 1200 : 800, false, true);
    // after the flames and glows (drawn in front of them, so smoke isn't washed out by an engine's bloom)
    this.glow.points.renderOrder = 2; this.smoke.points.renderOrder = 3;
    this.group.add(this.smoke.points, this.glow.points);
  }

  setShips(list: { ship: Ship; model: ShipModel }[]) {
    for (const p of this.per) for (const r of p.rings) { r.mesh.removeFromParent(); (r.mesh.material as THREE.Material).dispose(); }
    for (const w of this.waves) { w.mesh.removeFromParent(); (w.mesh.material as THREE.Material).dispose(); } // (rings ride in a ship's group)
    this.waves = [];
    this.per = list.map(({ ship, model: m }) => {
      const core = m.flames.map(f => (f.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial);
      const dia = m.flames[0]?.children.find(c => (c as THREE.Sprite).isSprite) as THREE.Sprite | undefined;
      const [tl, tr] = m.tips;
      return {
        ship, m, st: STYLE[m.kind], prev: new THREE.Vector3(), vel: new THREE.Vector3(), seen: false, wasBoost: false,
        acc: {}, backfire: 3 + Math.random() * 5, bang: 0, cough: 0, flash: 0, dmg: 0, rings: [],
        paint: m.paint.map(p => ({ color: p.color.clone(), emissive: p.emissive.clone(), ei: p.emissiveIntensity })),
        lit: m.lit.color.clone(), core, coreBase: core.map(c => c.color.clone()), green: 0,
        flame: m.flames.map(f => (f.material as THREE.MeshBasicMaterial).color.clone()), glow: m.glows.map(g => g.material.color.clone()),
        diamonds: dia ? dia.material : null,
        // where it smokes and burns from when damaged: the hull's own hurt points (render/shipDetail.ts), else out along each wing
        hurt: m.hurt.length >= 2 ? m.hurt : [tl.clone().multiplyScalar(0.45).setY(0.6), tr.clone().multiplyScalar(0.3).setY(0.5)],
        yawWas: 0, pitchWas: 0, rcsCool: 0,
      };
    });
  }

  /** a hit: the hull flashes hot where it was struck */
  hit(ship: Ship, strength: number) { const p = this.per.find(q => q.ship === ship); if (p) p.flash = Math.min(1, p.flash + 0.45 + strength * 0.5); }

  /** a mining charge going off (the Bomber's Bomb Drop): balls of fire rolling out, then black smoke that hangs where it was */
  bomb(at: THREE.Vector3) {
    const dir = () => { _v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5); if (_v.lengthSq() < 1e-6) _v.set(0, 1, 0); return _a.copy(at).addScaledVector(_v.normalize(), 2 + Math.random() * 4); };
    const out = (v: number) => _v.multiplyScalar(v * (0.35 + Math.random() * 0.65));
    for (let k = 0; k < 34 * this.rate; k++) this.glow.emit(dir(), out(62), k % 3 ? FIRE : EMBER, 5 + Math.random() * 6, 0.45 + Math.random() * 0.45, 0.9, 0.55, 3.2);
    for (let k = 0; k < 24 * this.rate; k++) this.smoke.emit(dir(), out(44), k % 4 ? BLACK : OILY, 6 + Math.random() * 5, 1.1 + Math.random() * 0.9, 1.6, 0.8, 2.6);
  }

  /** after the ships are placed for this frame. `thrust`: how hard the engines burn (0..~2.5) */
  update(dt: number, camera: THREE.PerspectiveCamera, viewHeight: number, thrustOf: (s: Ship) => number) {
    for (const p of this.per) this.ship(p, dt, camera, thrustOf(p.ship));
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.t += dt;
      const u = w.t / 0.5; w.mesh.scale.setScalar(2.2 + u * 5.5); w.mesh.position.z += dt * 22; (w.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - u);
      if (u >= 1) { w.mesh.removeFromParent(); (w.mesh.material as THREE.Material).dispose(); this.waves.splice(i, 1); }
    }
    const scale = viewHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.glow.update(dt, scale); this.smoke.update(dt, scale);
  }

  private ship(p: Per, dt: number, camera: THREE.PerspectiveCamera, thrust: number) {
    const { ship: sh, m, st } = p, g = m.group;
    // how it's moving (for what it leaves behind): from where it was drawn last frame
    if (p.seen && dt > 0) {
      _v.copy(g.position).sub(p.prev).divideScalar(dt);
      if (_v.lengthSq() > 2000 * 2000) _v.set(0, 0, 0); // a respawn or a jump
      p.vel.lerp(_v, 1 - Math.exp(-12 * dt));
    }
    p.prev.copy(g.position); p.seen = true;
    const boost = (sh.boosting || (sh.abilityT > 0 && sh.racer.ability !== 'phaseDash')) && sh.respawn <= 0;
    const on = g.visible && sh.respawn <= 0;
    // damage: eased toward the hull's state; scorch the paint and flash where hit
    p.dmg += (Math.max(0, 1 - sh.hullFrac) - p.dmg) * (1 - Math.exp(-3 * dt));
    p.flash = Math.max(0, p.flash - dt * 3.2);
    const scorch = Math.max(0, p.dmg - 0.15) * 0.62;
    m.paint.forEach((mat, i) => {
      const b = p.paint[i];
      mat.color.copy(b.color).lerp(SCORCH, scorch);
      mat.emissive.copy(b.emissive).lerp(FLASH, p.flash); mat.emissiveIntensity = b.ei * (1 - scorch * 0.7) + p.flash * 1.1;
    });
    p.green += ((boost && sh.onReserves ? 1 : 0) - p.green) * (1 - Math.exp(-14 * dt)); if (p.green < 0.004) p.green = 0;
    m.lit.color.copy(p.lit).lerp(RESERVES, p.green * 0.85).multiplyScalar(boost ? (m.kind === 'drone' ? 1.9 : 1.6) : 1); // the lit trim flares on boost
    // the flames: each hull its own shape; a damaged engine (and every Scrap Comet now and then) coughs
    p.cough = Math.max(0, p.cough - dt);
    const coughs = (m.kind === 'scrap' ? 0.5 : 0) + Math.max(0, p.dmg - 0.7) * 6;
    if (on && thrust > 0.2 && p.cough <= 0 && Math.random() < 1 - Math.exp(-coughs * dt)) p.cough = 0.05 + Math.random() * 0.1;
    const fl = p.cough > 0 ? 0.35 : 1;
    const wb = boost ? (m.kind === 'hauler' ? 1.45 : 1.3) : 1;
    m.flames.forEach((f, i) => {
      const b = m.baseFlame[i], jit = 1 - st.flicker * 0.5 + Math.random() * st.flicker;
      f.scale.set(b * st.w * wb, b * st.w * wb, b * st.l * (2 + thrust * 7) * jit * fl);
      p.core[i].color.copy(p.coreBase[i]).lerp(m.kind === 'hauler' ? HOT : WHITE, boost ? 0.75 : 0).lerp(RESERVES_CORE, p.green);
    });
    // on the Reserves everything it burns is green (p.green), and its lit trim with it
    m.flames.forEach((f, i) => (f.material as THREE.MeshBasicMaterial).color.copy(p.flame[i]).lerp(RESERVES, p.green));
    m.glows.forEach((gl, i) => gl.material.color.copy(p.glow[i]).lerp(RESERVES, p.green));
    const tint = (c: THREE.Color) => (p.green > 0.5 ? RESERVES : c);
    p.bang = Math.max(0, p.bang - dt);
    m.glows.forEach((gl, i) => gl.scale.setScalar(m.baseFlame[i] * st.w * (3 + thrust * 3) * fl * (1 + p.bang * 12)));
    if (p.diamonds) p.diamonds.opacity = boost ? 1 : 0.55 + Math.random() * 0.1;
    // the Drone's rings drift back off its jets
    for (let i = p.rings.length - 1; i >= 0; i--) {
      const r = p.rings[i]; r.t += dt; const u = r.t / 0.5;
      r.mesh.position.copy(r.at).setZ(r.at.z + u * 9); r.mesh.scale.setScalar(0.5 + u * 1.6);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - u);
      if (u >= 1) { r.mesh.removeFromParent(); (r.mesh.material as THREE.Material).dispose(); p.rings.splice(i, 1); }
    }
    const started = boost && !p.wasBoost; p.wasBoost = boost;
    if (!on || g.position.distanceToSquared(camera.position) > 700 * 700) return; // gone, or too far to see: flames only
    const rate = this.rate;
    _back.set(0, 0, 1).applyQuaternion(g.quaternion); _up.set(0, 1, 0).applyQuaternion(g.quaternion);
    // how many to emit this frame for a rate per second (the same count at any frame rate) ...
    const many = (key: string, perSec: number) => { const a = (p.acc[key] ?? 0) + perSec * rate * dt; const n = Math.floor(a); p.acc[key] = a - n; return n; };
    // ... each from a point in the ship's own space, spread back along the path it flew this frame (so no gaps)
    const from = (local: THREE.Vector3) => g.localToWorld(_w.copy(local)).addScaledVector(p.vel, -dt * Math.random());
    // a particle's velocity: most of the ship's own (so it hangs behind it a moment), pushed back off the engine, scattered
    const carry = (k: number, spread: number, back = 0) => _v.copy(p.vel).multiplyScalar(k).addScaledVector(_back, back)
      .add(_r.set((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread));
    const any = () => m.nozzles[(Math.random() * m.nozzles.length) | 0];
    switch (m.kind) {
      case 'scrap': {
        // oily smoke, and every few seconds a backfire (more often on boost): a bang of flame, sparks and black smoke
        for (let k = many('puff', 11); k > 0; k--) this.smoke.emit(from(m.nozzles[0]), carry(0.88, 4, 12), SMOKE, 1.8, 0.85, 2.8, 0.6);
        p.backfire -= dt;
        if (started || p.backfire <= 0) {
          p.backfire = boost ? 0.6 + Math.random() * 1.2 : 3 + Math.random() * 6; p.bang = 0.12;
          const at = _a.copy(from(m.nozzles[0]));
          for (let k = 0; k < 14 * rate; k++) this.glow.emit(at, carry(0.84, 40, 25), SPARK, 0.4, 0.45, 0, 1, 0.4);
          for (let k = 0; k < 4; k++) this.smoke.emit(at, carry(0.86, 8, 10), BLACK, 2.2, 1, 2.4, 0.8);
        }
        if (boost) for (let k = many('spark', 90); k > 0; k--) this.glow.emit(from(any()), carry(0.84, 18, 30), tint(SPARK), 0.35, 0.4, 0, 1, 0.4);
        break;
      }
      case 'phantom': {
        // vapour off the wing tips on boost, and in hard turns
        const turn = Math.abs(sh.yawRate);
        if (boost || turn > 0.9) {
          const a = boost ? 0.7 : Math.min(0.5, (turn - 0.9) * 0.8);
          _c.set(boost ? (p.green > 0.5 ? 0x7dffa8 : 0xff8ad8) : 0xe8e0ff);
          for (let k = many('trail', 80); k > 0; k--) for (const tip of m.tips) this.glow.emit(from(tip), carry(0.97, 1, 0), _c, 0.55, 0.45, 0.3, a);
        }
        if (started) { p.bang = 0.1; for (const n of m.nozzles) this.glow.emit(from(n), carry(0.9, 0, 4), _c.set(0xffc0f0), 4, 0.16, 1, 1); }
        break;
      }
      case 'hauler': {
        // heavy smoke off its engines; on boost a shock ring (it rides with the ship, so the camera never flies into
        // it), a cloud of black smoke and embers
        for (let k = many('puff', 16); k > 0; k--) this.smoke.emit(from(any()), carry(0.9, 5, 10), OILY, 2.4, 1, 2.6, 0.65);
        if (started) {
          const ring = new THREE.Mesh(this.shock, new THREE.MeshBasicMaterial({ color: sh.onReserves ? RESERVES : 0xff9a40, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
          ring.position.set(0, m.nozzles[0].y, m.nozzles[0].z + 1); g.add(ring); this.waves.push({ mesh: ring, t: 0 });
          for (const n of m.nozzles) for (let k = 0; k < 2; k++) this.smoke.emit(from(n), carry(0.85, 10, 8), BLACK, 2.6, 1.1, 2, 0.75);
        }
        if (boost) for (let k = many('spark', 30); k > 0; k--) this.glow.emit(from(any()), carry(0.86, 10, 20), tint(FIRE), 0.45, 0.5, 0, 1, 0.4);
        break;
      }
      case 'drone': {
        for (let k = many('ring', boost ? 14 : 3.5); k > 0; k--) {
          const at = any();
          const r = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: tint(m.engineColor).clone().multiplyScalar(1.3), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
          r.position.copy(at); g.add(r); p.rings.push({ mesh: r, t: 0, at: at.clone() });
        }
        if (boost) for (let k = many('spark', 30); k > 0; k--) this.glow.emit(from(m.nozzles[1] ?? m.nozzles[0]), carry(0.9, 6, 14), tint(m.engineColor), 0.5, 0.35, 0, 1, 0.4);
        break;
      }
      case 'bomber': {
        // soot off both engines, a little grit off the rocks; embers by the shovelful on boost
        for (let k = many('puff', 12); k > 0; k--) this.smoke.emit(from(any()), carry(0.89, 5, 11), OILY, 1.9, 0.9, 2.6, 0.5);
        for (let k = many('grit', boost ? 9 : 2.5); k > 0; k--) this.smoke.emit(from(_a.set((Math.random() - 0.5) * 2.4, 1.3, (Math.random() - 0.5) * 3)), carry(0.95, 4, 3), SMOKE, 0.32, 0.8, 0.4, 0.9);
        if (started) for (const n of m.nozzles) for (let k = 0; k < 7 * rate; k++) this.glow.emit(from(n), carry(0.85, 26, 22), FIRE, 0.7, 0.5, 0, 1, 0.4);
        if (boost) for (let k = many('spark', 60); k > 0; k--) this.glow.emit(from(any()), carry(0.86, 13, 24), tint(Math.random() < 0.5 ? FIRE : SPARK), 0.42, 0.55, 0, 1, 0.4);
        break;
      }
      case 'junky': {
        // the headers (four a side, render/shipDetail.ts) lick flame in turn, and all spit at once when the boost is hit
        const lick = (hot: number) => {
          const s = Math.random() < 0.5 ? -1 : 1, i = (Math.random() * 4) | 0;
          this.glow.emit(from(_a.set(s * 1.6, 1.5, 1.98 + i * 0.5)), carry(0.96, 2, 8).addScaledVector(_up, 7 + hot * 6), Math.random() < 0.6 ? m.engineColor : FIRE, 0.42 + hot * 0.4, 0.16 + hot * 0.08, 0.6, 0.9);
        };
        for (let k = many('lick', boost ? 120 : 14 + thrust * 14); k > 0; k--) lick(boost ? 1 : 0);
        if (started) { p.bang = 0.12; for (let k = 0; k < 20 * rate; k++) lick(1.4); this.glow.emit(from(m.nozzles[0]), carry(0.9, 0, 4), m.engineColor, 6, 0.2, 1, 1); }
        if (boost) for (let k = many('spark', 50); k > 0; k--) this.glow.emit(from(m.nozzles[0]), carry(0.86, 14, 30), tint(m.engineColor), 0.45, 0.4, 0, 1, 0.4);
        break;
      }
    }
    // the manoeuvring thrusters: a puff from the nose's side ports when the turn is thrown, from the tail's top ports
    // when the nose is pulled up or the ship rolls hard (each kind its own colour; the Drone's cyan)
    if (dt > 0 && m.rcs.length) {
      const dy = (sh.yawRate - p.yawWas) / dt, dp = (sh.pitchRate - p.pitchWas) / dt;
      p.yawWas = sh.yawRate; p.pitchWas = sh.pitchRate; p.rcsCool = Math.max(0, p.rcsCool - dt);
      const thr = 4 * (sh.st.turn || 1);
      if (p.rcsCool <= 0 && (Math.abs(dy) > thr || Math.abs(dp) > thr * 0.85)) {
        p.rcsCool = 0.12; _c.set(RCS[m.kind]);
        for (const r of m.rcs) {
          const fire = r.axis === 'yaw' ? r.d.x * dy < 0 && Math.abs(dy) > thr : r.d.y > 0.3 && (dp > thr * 0.85 || -Math.sign(r.p.x) * dy > thr * 1.4);
          if (!fire) continue;
          _a.copy(r.d).applyQuaternion(g.quaternion);
          for (let k = 0; k < 3; k++) this.glow.emit(from(r.p), carry(0.97, 1.5, 0).addScaledVector(_a, 9 + k * 3), _c, 0.45 - k * 0.08, 0.2, 1.6, 0.8);
        }
      }
    }
    // damage: sparks from about 70% hull, smoke from 50%, fire from 25%
    const d = 1 - sh.hullFrac;
    if (d > 0.3) for (let k = many('hurtSpark', 2.2 * d); k > 0; k--) {
      const at = _a.copy(from(p.hurt[(Math.random() * 2) | 0]));
      for (let j = 0; j < 5; j++) this.glow.emit(at, carry(0.92, 26, 0).addScaledVector(_up, 6), SPARK, 0.3, 0.35, 0, 1, 0.4);
    }
    if (d > 0.5) for (let k = many('hurtSmoke', 40 * (d - 0.4)); k > 0; k--) this.smoke.emit(from(p.hurt[0]), carry(0.96, 3, 6).addScaledVector(_up, 3), d > 0.75 ? BLACK : OILY, 1.8, 1.1, 3.4, 0.85);
    if (d > 0.75) for (let k = many('fire', 34); k > 0; k--) this.glow.emit(from(p.hurt[0]), carry(0.97, 3, 4).addScaledVector(_up, 2), FIRE, 1.3 + Math.random() * 0.8, 0.26, 0.5, 0.95);
  }

  dispose() {
    this.setShips([]);
    this.glow.dispose(); this.smoke.dispose(); this.ringGeo.dispose(); this.shock.dispose();
  }
}
