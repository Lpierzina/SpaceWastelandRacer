import * as THREE from 'three';
import { Track } from '../game/track';
import { MiniPath, W } from './miniKit';
import { forkPart, forkWays } from './trackModel';

/** the size the in-race map is laid out at; it is drawn as sharp as the screen shows it */
export const MAP_W = 260, MAP_H = 200;
/** seen from higher up than a card's model: on a lap seen flat, its near and far sides would cover each other */
const TILT = 1, FOV = 22;
/** room round the lap for the flag (top) and the rivals' places (right), as shares of the map */
const ROOM = { left: 0.045, right: 0.075, top: 0.1, bottom: 0.06 };

/**
 * The in-race map's view of a track's model. The picture on the map was drawn through this camera (tools/media/maps.mjs,
 * render/mapStage.ts), and the HUD puts the racers on it through the same one (ui/hud.ts): nothing in 3D is drawn for
 * it during a race.
 */
export class FlightMap {
  readonly cam = new THREE.PerspectiveCamera(FOV, MAP_W / MAP_H, 0.5, 80);
  private ways: ReturnType<typeof forkWays>; private v = new THREE.Vector3();
  constructor(readonly track: Track, readonly path = new MiniPath(track)) {
    this.ways = forkWays(path, true);
    const { cam } = this, back = new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT)), up = new THREE.Vector3(0, Math.cos(TILT), -Math.sin(TILT));
    const ty = Math.tan(THREE.MathUtils.degToRad(FOV / 2)), tx = ty * cam.aspect;
    // as close as the whole lap allows, and the middle that lets it be: the four sides each touch the road
    const side = { l: -Infinity, r: -Infinity, t: -Infinity, b: -Infinity }, L = tx * (1 - 2 * ROOM.left), R = tx * (1 - 2 * ROOM.right), T = ty * (1 - 2 * ROOM.top), B = ty * (1 - 2 * ROOM.bottom), p = this.v;
    const see = (q: THREE.Vector3) => { const near = q.dot(back), y = q.dot(up); side.r = Math.max(side.r, q.x + R * near); side.l = Math.max(side.l, -q.x + L * near); side.t = Math.max(side.t, y + T * near); side.b = Math.max(side.b, -y + B * near); };
    for (let i = 0; i < path.n; i += 3) for (const x of [-1, 1]) see(p.copy(path.P[i]).addScaledVector(path.R[i], x * W));
    for (const f of track.forks) for (const r of f.routes) for (let u = 0.05; u < 1; u += 0.05) { const [x, y] = this.ways(f, r.mid, u); for (const e of [-0.6, 0.6]) see(path.at(f.s0 + (f.s1 - f.s0) * u, x + e, y, p)); }
    const dx = (side.r + side.l) / (R + L), dy = (side.t + side.b) / (T + B), d = Math.max(dx, dy);
    // (the spare room of the looser pair is shared out evenly)
    const cx = side.r - R * d + ((R + L) * d - side.r - side.l) / 2, cy = side.t - T * d + ((T + B) * d - side.t - side.b) / 2;
    cam.position.copy(back).multiplyScalar(d).addScaledVector(up, cy); cam.position.x += cx;
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), up, back));
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  }
  /** where a place in the race is on the map: s along the lap, (x, y) off the tube's middle, all in the race's units */
  at(s: number, x = 0, y = 0): [number, number] {
    const { track } = this, R = track.def.radius, across = THREE.MathUtils.clamp(x / R, -1, 1) * 0.7, up = 0.25 + THREE.MathUtils.clamp(y / R, -1, 1) * 0.35, f = track.forkAt(s);
    if (!f) return this.spot(s, across, up);
    // in a fork: on the way the ship is flying
    const u = forkPart(track, f, track.wrap(s)), [wx, wy] = this.ways(f, Track.routeAt(f, x, y).mid, u), own = 1 - Math.min(1, Math.min(u, 1 - u) / 0.2);
    return this.spot(s, wx + across * own, wy + 0.25 + (up - 0.25) * own);
  }
  /** the same, for the model's own places (x and y in half-widths of its road) */
  spot(s: number, x: number, y: number): [number, number] {
    const p = this.path.at(s, x, y, this.v).project(this.cam); return [(p.x + 1) / 2 * MAP_W, (1 - p.y) / 2 * MAP_H];
  }
}
