import * as THREE from 'three';
import type { Track } from '../game/track';

/**
 * The pieces the track cards' models are made of (render/trackModel.ts): the lap at model size, and a kit that bakes
 * hundreds of small parts (girders, rocks, turrets) into three meshes, so a whole track is a handful of draw calls.
 */

/** the longer side of every track's model */
export const SPAN = 10;
/** half the road's width in the model. Wider than life, or a tube 140 units across would be a hair on a lap of 4,500 */
export const W = 0.285;
/** the climbs and dives reach about this far from lowest to highest, raised up to TALLEST times so they can be seen */
const RISE = 1.35, TALLEST = 4.2;

const wrap = (i: number, n: number) => ((i % n) + n) % n;

/** The lap at model size: the race's own centreline, with a level-headed frame at every step of it. */
export class MiniPath {
  /** samples round the lap */
  readonly n = 480;
  readonly P: THREE.Vector3[] = []; readonly R: THREE.Vector3[] = []; readonly U: THREE.Vector3[] = []; readonly T: THREE.Vector3[] = [];
  /** model units for one unit of the race's world, and the lap's length in model units */
  readonly k: number; readonly len: number; readonly lift: number;
  /** the height of the lowest stretch of road */
  readonly low: number; readonly high: number;
  private cx: number; private cy: number; private cz: number;
  constructor(readonly track: Track) {
    const n = this.n, p = new THREE.Vector3(), box = new THREE.Box3();
    for (let i = 0; i < n; i++) { const v = track.pointAt((i / n) * track.length, new THREE.Vector3()); this.P.push(v); box.expandByPoint(v); }
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    this.k = SPAN / Math.max(size.x, size.z); this.cx = mid.x; this.cy = mid.y; this.cz = mid.z;
    this.lift = Math.min(TALLEST, Math.max(1, RISE / Math.max(0.01, size.y * this.k)));
    for (const v of this.P) this.scale(v);
    this.low = Math.min(...this.P.map(v => v.y)); this.high = Math.max(...this.P.map(v => v.y));
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const t = p.copy(this.P[wrap(i + 2, n)]).sub(this.P[wrap(i - 2, n)]).normalize().clone(), r = new THREE.Vector3().crossVectors(t, up).normalize();
      this.T.push(t); this.R.push(r); this.U.push(new THREE.Vector3().crossVectors(r, t).normalize());
    }
    let len = 0; for (let i = 0; i < n; i++) len += this.P[i].distanceTo(this.P[wrap(i + 1, n)]);
    this.len = len;
  }
  /** a place in the race's world, in the model (v is changed) */
  scale(v: THREE.Vector3) { return v.set((v.x - this.cx) * this.k, (v.y - this.cy) * this.k * this.lift, (v.z - this.cz) * this.k); }
  private mix(a: THREE.Vector3[], s: number, out: THREE.Vector3) { const f = wrap(s / this.track.length, 1) * this.n, i = Math.floor(f) % this.n; return out.copy(a[i]).lerp(a[wrap(i + 1, this.n)], f - Math.floor(f)); }
  /** where the race's (s, x, y) is, with x and y in road half-widths */
  at(s: number, x: number, y: number, out: THREE.Vector3) {
    this.mix(this.P, s, out);
    return out.addScaledVector(this.mix(this.R, s, _a), x * W).addScaledVector(this.mix(this.U, s, _a), y * W);
  }
  /** a part standing at (s, x, y): its x to starboard, y up, z astern, turned by (rx, ry, rz) and sized in half-widths */
  pose(s: number, x: number, y: number, sx: number, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Matrix4().makeBasis(this.mix(this.R, s, _x), this.mix(this.U, s, _y), this.mix(this.T, s, _z).negate());
    m.setPosition(this.at(s, x, y, _p));
    return m.multiply(_m.compose(ZERO, _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx * W, sy * W, sz * W)));
  }
}
const _a = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), ZERO = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

/** shapes parts are stamped from: unit size, flat-faced */
type Shape = 'box' | 'rock' | 'rock2' | 'cyl' | 'cone' | 'dart' | 'ball' | 'dome' | 'hex' | 'wedge' | 'ring' | 'hoop' | 'spar' | 'bell';
const shapes = new Map<Shape, { p: Float32Array; n: Float32Array }>();
function lumpy(seed: number) {
  const g = new THREE.IcosahedronGeometry(0.5, 0), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.78 + 0.34 * Math.abs(Math.sin(v.x * 9.1 * seed + v.y * 7.3 + v.z * 5.7 * seed)); p.setXYZ(i, v.x * k * 1.15, v.y * k * 0.85, v.z * k); }
  return g;
}
const MAKE: Record<Shape, () => THREE.BufferGeometry> = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  rock: () => lumpy(1), rock2: () => lumpy(1.7),
  cyl: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cone: () => new THREE.ConeGeometry(0.5, 1, 10),
  /** a small fighter or racer, nose to -z */
  dart: () => { const g = new THREE.ConeGeometry(0.5, 1, 4, 1).rotateY(Math.PI / 4).rotateX(-Math.PI / 2); return g.scale(1, 0.34, 1); },
  ball: () => new THREE.IcosahedronGeometry(0.5, 2),
  dome: () => new THREE.SphereGeometry(0.5, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2),
  hex: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  wedge: () => new THREE.CylinderGeometry(0.28, 0.5, 1, 4, 1).rotateY(Math.PI / 4),
  /** rings round the road, in the plane across it, 1 in radius */
  ring: () => new THREE.TorusGeometry(1, 0.085, 6, 36), hoop: () => new THREE.TorusGeometry(1, 0.03, 5, 36),
  /** a length of girder along z: four rails and their crossings */
  spar: () => {
    const parts: number[] = [], box = (x: number, y: number, z: number, w: number, h: number, d: number, rx = 0) => { const b = new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z).toNonIndexed(); parts.push(...(b.attributes.position.array as Float32Array)); };
    for (const x of [-0.4, 0.4]) for (const y of [-0.4, 0.4]) box(x, y, 0, 0.16, 0.16, 1);
    for (let i = 0; i < 4; i++) for (const x of [-0.4, 0.4]) box(x, 0, -0.375 + i * 0.25, 0.1, 0.9, 0.035, i % 2 ? 0.28 : -0.28);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(parts, 3)); return g;
  },
  /** an engine bell, mouth to -z */
  bell: () => new THREE.CylinderGeometry(0.5, 0.26, 1, 12, 1, true).rotateX(-Math.PI / 2),
};
function shape(k: Shape) {
  let s = shapes.get(k);
  if (!s) {
    let g = MAKE[k](); if (g.index) g = g.toNonIndexed();
    g.computeVertexNormals(); // (no shared corners: a flat face each, the look of cut plate and broken rock)
    s = { p: g.attributes.position.array as Float32Array, n: g.attributes.normal.array as Float32Array }; shapes.set(k, s);
  }
  return s;
}

/** solid: lit metal and rock. lit: lamps and hot metal, in their own colour. haze: light in the air, see-through */
export type Look = 'solid' | 'lit' | 'haze';
export interface MiniMats { solid: THREE.MeshStandardMaterial; lit: THREE.MeshBasicMaterial; haze: THREE.MeshBasicMaterial; glint: THREE.ShaderMaterial }

/** the materials every track's model shares */
export function miniMats(glow: THREE.Texture): MiniMats {
  return {
    solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.42, side: THREE.DoubleSide }),
    lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    haze: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    glint: glintMaterial(glow),
  };
}

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color();

/** Collects parts, then bakes them: one mesh for each look. */
export class MiniKit {
  private buf: Record<Look, { p: number[]; n: number[]; c: number[] }> = { solid: { p: [], n: [], c: [] }, lit: { p: [], n: [], c: [] }, haze: { p: [], n: [], c: [] } };
  constructor(readonly path: MiniPath, readonly mats: MiniMats, readonly glints: Glints) {}
  /** stamp a shape. `color` times `k`: above 1 a lamp is brighter, below 1 a haze is thinner */
  add(look: Look, s: Shape, m: THREE.Matrix4, color: THREE.ColorRepresentation, k = 1) {
    const g = shape(s), b = this.buf[look], e = m.elements;
    _nm.getNormalMatrix(m); _c.set(color).multiplyScalar(k);
    for (let i = 0; i < g.p.length; i += 3) {
      const x = g.p[i], y = g.p[i + 1], z = g.p[i + 2];
      b.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      if (look === 'solid') { _n.set(g.n[i], g.n[i + 1], g.n[i + 2]).applyMatrix3(_nm).normalize(); b.n.push(_n.x, _n.y, _n.z); }
      b.c.push(_c.r, _c.g, _c.b);
    }
  }
  /** a glow in the air at (s, x, y), `size` in road half-widths */
  glow(s: number, x: number, y: number, size: number, color: THREE.ColorRepresentation, k = 1) { this.glints.add(this.path.at(s, x, y, _v), size * W, color, k); }
  /** a girder, beam or pipe between two places */
  strut(look: Look, a: THREE.Vector3, b: THREE.Vector3, thick: number, color: THREE.ColorRepresentation, k = 1, s: Shape = 'box') {
    const d = _v.copy(b).sub(a), len = d.length(); if (len < 1e-4) return;
    _q.setFromUnitVectors(_z.set(0, 1, 0), d.divideScalar(len));
    this.add(look, s, new THREE.Matrix4().compose(_p.copy(a).add(b).multiplyScalar(0.5), _q, _s.set(thick * W, len, thick * W)), color, k);
  }
  /** an arch over the road at s (a ring for the whole circle), from angle a0 to a1 (0 to starboard, PI / 2 overhead) */
  arch(look: Look, s: number, r: number, thick: number, deep: number, color: THREE.ColorRepresentation, a0 = 0, a1 = Math.PI, n = 9, k = 1, cy = 0) {
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + 0.5) / n) * (a1 - a0), w = (r * Math.abs(a1 - a0)) / n * 1.1;
      this.add(look, 'box', this.path.pose(s, Math.cos(a) * r, Math.sin(a) * r + cy, thick, w, deep, 0, 0, a), color, k);
    }
  }
  /** the baked meshes, under one group */
  build(): THREE.Group {
    const out = new THREE.Group();
    for (const look of ['solid', 'lit', 'haze'] as const) {
      const b = this.buf[look]; if (!b.p.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      if (look === 'solid') g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      const m = new THREE.Mesh(g, this.mats[look]); if (look === 'haze') m.renderOrder = 3;
      out.add(m);
    }
    return out;
  }
}

/** glows facing the camera, all drawn at once: size in model units, a colour each */
function glintMaterial(glow: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: glow } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute vec4 place; attribute vec3 tint; varying vec2 vUv; varying vec3 vC;
      void main() { vUv = uv; vC = tint; vec4 p = modelViewMatrix * vec4(place.xyz, 1.0); p.xy += position.xy * place.w; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vC;
      void main() { float a = texture2D(map, vUv).a; gl_FragColor = vec4(vC, a);
        #include <colorspace_fragment>
      }`,
  });
}
export class Glints {
  private at: number[] = []; private tint: number[] = [];
  private geo: THREE.InstancedBufferGeometry | null = null;
  add(p: THREE.Vector3, size: number, color: THREE.ColorRepresentation, k = 1) { _c.set(color).multiplyScalar(k); this.at.push(p.x, p.y, p.z, size); this.tint.push(_c.r, _c.g, _c.b); return this.at.length / 4 - 1; }
  /** move one made before build(), or change its size */
  set(i: number, p: THREE.Vector3 | null, size?: number) {
    const a = this.geo?.getAttribute('place') as THREE.InstancedBufferAttribute | undefined; if (!a) return;
    if (p) a.setXYZ(i, p.x, p.y, p.z); if (size !== undefined) a.setW(i, size);
    a.needsUpdate = true;
  }
  build(mat: THREE.ShaderMaterial): THREE.Mesh {
    const q = new THREE.PlaneGeometry(1, 1), g = this.geo = new THREE.InstancedBufferGeometry();
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    g.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(this.at), 4)); g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(this.tint), 3));
    g.instanceCount = this.at.length / 4;
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 4; return m;
  }
}
