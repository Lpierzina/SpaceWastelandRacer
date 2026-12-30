import * as THREE from 'three';

const MAX = 400;

/** Pooled spark particles (no allocations per frame). */
export class Sparks {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3); private col = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3); private life = new Float32Array(MAX); private head = 0;
  constructor(tex: THREE.Texture) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, map: tex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.points.frustumCulled = false;
  }
  burst(at: THREE.Vector3, n: number, color: THREE.Color, speed: number, carry?: THREE.Vector3) {
    for (let k = 0; k < n; k++) {
      const i = this.head; this.head = (this.head + 1) % MAX;
      this.pos.set([at.x, at.y, at.z], i * 3);
      const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), v = speed * (0.3 + Math.random());
      this.vel.set([Math.sin(b) * Math.cos(a) * v + (carry?.x ?? 0), Math.cos(b) * v + (carry?.y ?? 0), Math.sin(b) * Math.sin(a) * v + (carry?.z ?? 0)], i * 3);
      const c = color.clone().offsetHSL(0, 0, (Math.random() - 0.5) * 0.2);
      this.col.set([c.r, c.g, c.b], i * 3); this.life[i] = 0.5 + Math.random() * 0.7;
    }
  }
  update(dt: number) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = Math.max(0, this.life[i]); const k = Math.exp(-2 * dt);
      this.vel[j] *= k; this.vel[j + 1] *= k; this.vel[j + 2] *= k;
      if (f <= 0) { this.col[j] = this.col[j + 1] = this.col[j + 2] = 0; } else { this.col[j] *= 0.985; this.col[j + 1] *= 0.97; this.col[j + 2] *= 0.97; }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

/** Streaks that rush past the camera; intensity follows speed. Lives in camera space. */
export class SpeedLines {
  readonly lines: THREE.LineSegments;
  private pos: Float32Array; private seeds: Float32Array; private n = 140;
  constructor() {
    this.pos = new Float32Array(this.n * 6); this.seeds = new Float32Array(this.n * 3);
    for (let i = 0; i < this.n; i++) { const a = Math.random() * Math.PI * 2, r = 16 + Math.random() * 34; this.seeds.set([Math.cos(a) * r, Math.sin(a) * r, -Math.random() * 200], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffc8f0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lines.frustumCulled = false;
  }
  update(dt: number, speed: number, boost: boolean, reserves = false) {
    (this.lines.material as THREE.LineBasicMaterial).color.set(reserves ? 0x7dffa8 : 0xffc8f0);
    const k = Math.max(0, (speed - 120) / 260) + (boost ? 0.4 : 0);
    (this.lines.material as THREE.LineBasicMaterial).opacity = Math.min(0.28, k * 0.22);
    const len = 2 + speed * 0.022 * (boost ? 1.8 : 1);
    for (let i = 0; i < this.n; i++) {
      const j = i * 3; this.seeds[j + 2] += speed * dt * 1.1;
      if (this.seeds[j + 2] > 2) this.seeds[j + 2] -= 200;
      const [x, y, z] = [this.seeds[j], this.seeds[j + 1], this.seeds[j + 2]];
      this.pos.set([x, y, z, x, y, z - len], i * 6);
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
