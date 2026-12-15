import * as THREE from 'three';
import type { EngineVoice } from '../core/audio';

/** An engine in a cut-scene: an object tagged `userData.engine = { kind, ref }` (ref: the distance it is loud at). */
interface Source { obj: THREE.Object3D; kind: 'small' | 'big'; ref: number; last: number }
const SILENT: EngineVoice = { level: 0, pan: 0, rate: 1 };
const _p = new THREE.Vector3(), _c = new THREE.Vector3();

/**
 * The camera's ears in a cut-scene: finds the tagged engines, and each frame reports the loudest small craft and the
 * loudest capital ship: how loud by distance, where in the stereo field, and the Doppler shift as they pass.
 */
export class EngineEar {
  private sources: Source[] = []; private scan = 0;
  constructor(private scene: THREE.Scene) { this.rescan(); }
  private rescan() {
    const seen = new Set(this.sources.map(s => s.obj)), next: Source[] = [];
    this.scene.traverse(o => {
      const e = o.userData.engine as { kind: 'small' | 'big'; ref: number } | undefined;
      if (e) next.push(this.sources.find(s => s.obj === o) ?? { obj: o, kind: e.kind, ref: e.ref, last: -1 });
    });
    void seen; this.sources = next;
  }
  update(camera: THREE.Camera, dt: number): { small: EngineVoice; big: EngineVoice } {
    // scenes add and remove ships as they go: look again twice a second
    if ((this.scan += dt) > 0.5) { this.scan = 0; this.rescan(); }
    const best = { small: SILENT, big: SILENT };
    camera.getWorldPosition(_c);
    const inv = camera.matrixWorldInverse;
    for (const s of this.sources) {
      if (!this.visible(s.obj)) { s.last = -1; continue; }
      s.obj.getWorldPosition(_p); const d = _p.distanceTo(_c);
      const vr = s.last < 0 || dt <= 0 ? 0 : (d - s.last) / dt; s.last = d; // + going away
      const level = 1 / (1 + (d / s.ref) * (d / s.ref));
      if (level < 0.01 || level <= best[s.kind].level) continue;
      _p.applyMatrix4(inv); const pan = Math.max(-1, Math.min(1, _p.x / Math.max(1, Math.hypot(_p.x, _p.z))));
      const c = s.ref * 30; // a speed of sound scaled to the craft, so a pass always sounds like one
      best[s.kind] = { level, pan, rate: Math.max(0.6, Math.min(1.6, c / (c + vr))) };
    }
    return best;
  }
  private visible(o: THREE.Object3D) { for (let x: THREE.Object3D | null = o; x; x = x.parent) if (!x.visible) return false; return true; }
}
