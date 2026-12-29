import * as THREE from 'three';
import { CORE_DIR } from './sky';

const tailVert = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// tail: bright at the head (u = 1), fading to nothing; soft across its width; slight blue-white core, gold edges
// (max(0, ...): with Ultra's multisampling a pixel on the tail's edge is worked out just outside it, where these fall
// below 0; a power of that isn't a number on a graphics card, and the glow spread it into a black block)
const tailFrag = /* glsl */`
varying vec2 vUv;
uniform float uAlpha;
void main() {
  float along = pow(max(0.0, vUv.x), 1.6);
  float across = max(0.0, 1.0 - abs(vUv.y - 0.5) * 2.0);
  float core = pow(across, 6.0), soft = pow(across, 1.5);
  vec3 col = mix(vec3(1.0, 0.78, 0.42), vec3(0.85, 0.95, 1.0), core);
  gl_FragColor = vec4(col * (soft * 0.55 + core) * along * uAlpha, 1.0);
}`;

interface Comet { head: THREE.Sprite; tail: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; life: number; age: number; size: number; tailLen: number }

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _mid = new THREE.Vector3(), _m = new THREE.Matrix4(), _away = new THREE.Vector3();

/**
 * Comets sweeping across the sky. They live on a huge sphere that follows the camera (like the skybox),
 * so they read as far away; their tails point away from the distant star, as real comet tails do.
 */
export class Comets {
  readonly group = new THREE.Group();
  private comets: Comet[] = [];
  private spawnIn = 1;
  private readonly R = 4200;

  constructor(private glow: THREE.Texture, private max = 4) {}

  private spawn(cam: THREE.Vector3) {
    // start somewhere in the upper sky, travel across it
    const dir = new THREE.Vector3(Math.random() - 0.5, 0.15 + Math.random() * 0.7, Math.random() - 0.5).normalize();
    const side = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).cross(dir).normalize();
    const speed = 160 + Math.random() * 260;
    const size = 40 + Math.random() * 90;
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: 0xfff2d8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    head.scale.setScalar(size);
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: tailVert, fragmentShader: tailFrag, uniforms: { uAlpha: { value: 0 } },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    tail.frustumCulled = false; head.frustumCulled = false;
    this.group.add(tail, head);
    this.comets.push({ head, tail, pos: dir.multiplyScalar(this.R).add(cam), vel: side.multiplyScalar(speed), life: 9 + Math.random() * 8, age: 0, size, tailLen: size * (9 + Math.random() * 10) });
  }

  update(dt: number, camera: THREE.Camera) {
    const cam = camera.position;
    this.spawnIn -= dt;
    if (this.spawnIn <= 0 && this.comets.length < this.max) { this.spawn(cam); this.spawnIn = 2.5 + Math.random() * 5; }
    for (let i = this.comets.length - 1; i >= 0; i--) {
      const c = this.comets[i];
      c.age += dt;
      if (c.age > c.life) {
        this.group.remove(c.head, c.tail);
        c.head.material.dispose(); c.tail.geometry.dispose(); (c.tail.material as THREE.Material).dispose();
        this.comets.splice(i, 1); continue;
      }
      c.pos.addScaledVector(c.vel, dt);
      // keep it on the sky sphere around the camera
      _x.copy(c.pos).sub(cam).setLength(this.R); c.pos.copy(cam).add(_x);
      const fade = Math.min(1, c.age / 1.5, (c.life - c.age) / 2);
      c.head.position.copy(c.pos); c.head.material.opacity = fade;
      // tail: away from the star, a little trailing the motion
      _away.copy(c.pos).sub(cam).normalize().sub(CORE_DIR).normalize().multiplyScalar(0.8).addScaledVector(_y.copy(c.vel).normalize(), -0.4).normalize();
      _mid.copy(c.pos).addScaledVector(_away, c.tailLen * 0.5);
      // billboard the tail around its own axis so it always faces the camera
      _x.copy(_away).negate();                               // +x points to the head
      _z.copy(cam).sub(_mid).normalize();
      _y.crossVectors(_z, _x).normalize(); _z.crossVectors(_x, _y);
      _m.makeBasis(_x, _y, _z).scale(_y.set(c.tailLen, c.size * 0.55, 1)).setPosition(_mid);
      c.tail.matrixAutoUpdate = false; c.tail.matrix.copy(_m); c.tail.matrixWorldNeedsUpdate = true;
      (c.tail.material as THREE.ShaderMaterial).uniforms.uAlpha.value = fade * 0.9;
    }
  }

  dispose() { for (const c of this.comets) { c.head.material.dispose(); c.tail.geometry.dispose(); (c.tail.material as THREE.Material).dispose(); } this.comets = []; this.group.clear(); }
}

/** Gold dust drifting around the camera: tiny motes that stream past and sell the speed. */
export class GoldDust {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private readonly box = 260;
  constructor(glow: THREE.Texture, count = 700, color = 0xffc860) {
    this.pos = new Float32Array(count * 3);
    for (let i = 0; i < this.pos.length; i++) this.pos[i] = (Math.random() - 0.5) * this.box * 2;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 1.6, map: glow, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.points.frustumCulled = false;
  }
  /** keep every mote inside a box around the camera (wrapping), so the field is endless */
  update(camera: THREE.Camera) {
    const c = camera.position, B = this.box, p = this.pos;
    for (let i = 0; i < p.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const cc = k === 0 ? c.x : k === 1 ? c.y : c.z;
        const d = p[i + k] - cc;
        if (d > B || d < -B) p[i + k] = cc + ((((d + B) % (2 * B)) + 2 * B) % (2 * B)) - B;
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
  /** push every mote along by a world-space offset (the Ash Storm's wind) */
  drift(d: THREE.Vector3) {
    const p = this.pos;
    for (let i = 0; i < p.length; i += 3) { p[i] += d.x; p[i + 1] += d.y; p[i + 2] += d.z; }
  }
  dispose() { this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); }
}
