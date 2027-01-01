import * as THREE from 'three';
import { GHOST_LINE } from '../game/race';
import type { Track } from '../game/track';
import { LINE, type Spot } from '../game/trainer';
import { comfort } from './comfort';

const GOLD = 0xffc83a, _p = new THREE.Vector3(), _n = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _z = new THREE.Matrix4().makeScale(0, 0, 0);

/** an arrowhead: `w` to each side, `l` long, arms `t` thick. Gold on a dark edge, so it shows against a bright sky and a dark one; leaning back, so that whoever flies behind it sees its face */
function arrowhead(w: number, l: number, t: number, lean: number) {
  const pos: number[] = [], col: number[] = [], put = (w: number, l: number, t: number, z: number, dy: number, c: THREE.Color) => {
    for (const k of [-1, 1]) for (const [x, y] of [[0, l], [k * w, 0], [k * w, -t], [0, l], [k * w, -t], [0, l - t]]) { pos.push(x, y + dy, z); col.push(c.r, c.g, c.b); }
  };
  put(w + 0.5, l + 0.2, t + 0.9, 0, 0.45, new THREE.Color(0x1c0d00)); put(w, l, t, 0.05, 0, new THREE.Color(GOLD));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.rotateX(-Math.PI / 2 + lean); return g;
}

/** Time Trial training: the coach's line, a trail of arrowheads just under the way to fly (game/trainer.ts works it out). */
export class CoachLine {
  readonly mesh: THREE.InstancedMesh;
  constructor(n = LINE.spots) {
    this.mesh = new THREE.InstancedMesh(arrowhead(3.4, 2.9, 1.9, 0.55), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }), n);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3;
    for (let i = 0; i < n; i++) this.mesh.setColorAt(i, _c.setScalar(1));
  }

  /** `beside`: the ship sees the Ghost Line as well, so this one only shows where the two part */
  update(tr: Track, spots: readonly Spot[] | null, time: number, beside: boolean) {
    this.mesh.visible = !!spots; if (!spots) return;
    const n = spots.length, at = new Map<number, Spot>(); for (const q of spots) at.set(q.s, q);
    const step = LINE.step;
    for (let i = 0; i < n; i++) {
      const q = spots[i]; let a = q.a;
      if (beside && a > 0) { const [x, y] = tr.lineAt(q.s); a *= Math.min(1, Math.max(0, (Math.hypot(q.x - x, q.y - y) - GHOST_LINE.on) / GHOST_LINE.on)); }
      if (a < 0.02) { this.mesh.setMatrixAt(i, _z); continue; }
      const next = at.get(q.s + step), back = next ? null : at.get(q.s - step), o = next ?? back;
      tr.toWorld(q.s, q.x, q.y, _p); tr.upAt(q.s, _u);
      if (o) { tr.toWorld(o.s, o.x, o.y, _n); _f.subVectors(_n, _p); if (back) _f.negate(); _f.normalize(); } else tr.tangentAt(q.s, _f);
      _r.crossVectors(_f, _u).normalize(); _u.crossVectors(_r, _f);
      _p.addScaledVector(_u, -3); _m.makeBasis(_r.multiplyScalar(a), _u.multiplyScalar(a), _f.multiplyScalar(-a)).setPosition(_p); // it grows in and shrinks away
      this.mesh.setMatrixAt(i, _m);
      // a slow shimmer running ahead along the line (still, with Reduce flashing on)
      const glow = comfort.calm ? 1 : 0.95 + 0.25 * Math.sin(q.s * 0.045 - time * 7);
      this.mesh.setColorAt(i, _c.setScalar(glow));
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }

  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
