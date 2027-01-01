import * as THREE from 'three';
import type { Track } from '../game/track';
import { FlightMap } from './flightMap';
import { softGlowTexture } from './textures';
import { modelShared, SWAY, trackModelSteps, type ModelShared, type TrackModel } from './trackModel';

/** a track on its card, or (`flight`) as the in-race map's picture, which only tools/media/maps.mjs asks for */
export interface MapSpec { track: string; flight?: boolean }
export interface MapBuilt { base: string; model: TrackModel; flight?: FlightMap }
const key = (s: MapSpec) => (s.flight ? `${s.track}|flight` : s.track);

/** how many models are kept to go straight back to; the rest are made again when their card has focus */
const KEEP = 3;

/** the track cards' stage (render/showcase.ts): a scene and lights of its own, and the models made lately */
export class MapStage {
  readonly scene = new THREE.Scene();
  private hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1.1);
  private key = new THREE.DirectionalLight(0xffffff, 2.6); private rim = new THREE.DirectionalLight(0xffffff, 2.2);
  private shared?: ModelShared;
  /** newest last */
  private made = new Map<string, MapBuilt>();

  constructor(env: THREE.Texture | null, private trackOf: (id: string) => Track) {
    this.scene.environment = env; this.scene.environmentIntensity = 0.45;
    this.key.position.set(-4, 7, 5); this.rim.position.set(5, 3, -6); this.scene.add(this.hemi, this.key, this.rim);
  }

  /** the model, if it's made */
  get(spec: MapSpec): MapBuilt | undefined {
    const k = key(spec), b = this.made.get(k); if (b) { this.made.delete(k); this.made.set(k, b); } return b;
  }
  /** make it, a little at a time; `using` is on screen and stays */
  *steps(spec: MapSpec, using?: () => unknown): Generator<void, MapBuilt> {
    let b = this.get(spec); if (b) return b;
    const track = this.trackOf(spec.track); yield;
    this.shared ??= modelShared(softGlowTexture());
    const model = yield* trackModelSteps(track, this.shared, spec.flight);
    b = this.get(spec); if (b) { model.dispose(); return b; } // made meanwhile
    b = { base: `map|${key(spec)}`, model, flight: spec.flight ? new FlightMap(track) : undefined }; this.made.set(key(spec), b);
    for (const [k, o] of this.made) { if (this.made.size <= KEEP) break; if (o !== b && o !== using?.()) { this.made.delete(k); o.model.dispose(); } }
    return b;
  }
  /** let every model go: the track cards are behind us */
  clear() { for (const b of this.made.values()) b.model.dispose(); this.made.clear(); }

  /** pose a model and aim the camera at it; `t` seconds since its card had focus (0: how its still shows it) */
  compose(b: MapBuilt, cam: THREE.PerspectiveCamera, aspect: number, t: number) {
    const m = b.model; for (const o of this.made.values()) o.model.group.visible = o === b;
    if (m.group.parent !== this.scene) this.scene.add(m.group);
    this.hemi.color.set(m.lights.hemi[0]); this.hemi.groundColor.set(m.lights.hemi[1]); this.key.color.set(m.lights.key); this.rim.color.set(m.lights.rim);
    if (b.flight) { // the in-race map: see-through round the lap, through the camera the HUD places the racers with
      this.scene.background = null; m.group.rotation.y = 0; m.update(3); cam.copy(b.flight.cam); return;
    }
    this.scene.background = m.sky;
    m.group.rotation.y = Math.sin(t * 0.24) * SWAY; m.update(t + 3);
    cam.aspect = aspect; cam.fov = 30; m.aim(cam, aspect); cam.updateProjectionMatrix();
  }
}
