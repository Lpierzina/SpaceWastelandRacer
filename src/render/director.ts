import * as THREE from 'three';
import { comfort } from './comfort';

/** has the camera cut (rather than moved) between two frames? `v` is how far it moved the frame before */
export function isCut(from: THREE.Vector3, to: THREE.Vector3, v: THREE.Vector3, turn: number, zoom: number): boolean {
  const dx = to.x - from.x - v.x, dy = to.y - from.y - v.y, dz = to.z - from.z - v.z;
  // off its course by more than it was going (a chase at full speed moves metres a frame, and is no cut)
  const off = Math.hypot(dx, dy, dz);
  return off > Math.max(0.45, 2.5 * v.length()) || turn > 0.16 || zoom > 5;
}

/** smooth noise in about -1..1, never still and never sudden */
const drift = (t: number, k: number) => 0.55 * Math.sin(t * 0.71 + k * 1.9) + 0.3 * Math.sin(t * 1.63 + k * 4.1) + 0.15 * Math.sin(t * 3.17 + k * 7.7);

/**
 * The camera operator. The scenes say where the camera is and where it looks; this carries it: the small drift of a
 * camera held by a person, a slow push into every shot, and a jolt when something blows up. It works on a copy, so a
 * scene never sees it. Reduce flashing (comfort.calm) also steadies the hand.
 */
export class Director {
  readonly camera = new THREE.PerspectiveCamera();
  /** seconds since the last cut, and whether this frame is the first of a new shot */
  shot = 0; cut = true;
  private t = Math.random() * 100; private jolt = 0;
  private p = new THREE.Vector3(); private v = new THREE.Vector3(); private q = new THREE.Quaternion(); private fov = 0; private first = true;
  private e = new THREE.Euler(0, 0, 0, 'YXZ'); private dq = new THREE.Quaternion();

  /** something went up: 0..1 */
  hit(strength: number) { this.jolt = Math.min(1, this.jolt + strength); }

  /** `hand`: how much the hand moves (1 by default; 0 for a locked-off shot) */
  follow(src: THREE.PerspectiveCamera, dt: number, hand = 1): THREE.PerspectiveCamera {
    const c = this.camera;
    this.cut = this.first || isCut(this.p, src.position, this.v, this.q.angleTo(src.quaternion), Math.abs(src.fov - this.fov));
    if (this.cut) { this.shot = 0; this.v.set(0, 0, 0); } else { this.shot += dt; this.v.subVectors(src.position, this.p); }
    this.first = false; this.p.copy(src.position); this.q.copy(src.quaternion); this.fov = src.fov;
    this.t += dt;
    const still = comfort.calm ? 0.3 : 1;
    // a long lens shows the hand more: the drift is a part of what's in view, not of the world
    const a = THREE.MathUtils.degToRad(0.0062 * src.fov) * hand * still, t = this.t;
    const j = this.jolt * this.jolt * still * THREE.MathUtils.degToRad(0.028 * src.fov);
    this.e.set(a * drift(t, 1) + j * Math.sin(t * 37), a * 1.15 * drift(t, 2) + j * Math.sin(t * 31 + 1), a * 0.8 * drift(t * 0.8, 3) + j * 0.7 * Math.sin(t * 27 + 2));
    this.jolt = Math.max(0, this.jolt - dt * 1.5);
    c.position.copy(src.position); c.quaternion.copy(src.quaternion).multiply(this.dq.setFromEuler(this.e));
    // the push: quick to start and then slower and slower, so no shot ever quite stops
    c.fov = src.fov * (1 - 0.055 * still * (1 - Math.exp(-this.shot / 7)));
    c.near = src.near; c.far = src.far; c.aspect = src.aspect; c.zoom = src.zoom;
    c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    return c;
  }
}
