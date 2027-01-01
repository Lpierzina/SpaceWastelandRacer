import * as THREE from 'three';
import { rng } from '../core/rng';
import type { Fork, Track } from '../game/track';
import { sectionColor } from '../data/trackTypes';
import { THEMES, type ThemePalette } from './themes';
import { Glints, MiniKit, MiniPath, W, miniMats, type MiniMats } from './miniKit';
import { addLandmarks, addSection } from './trackMinis';

/**
 * A track as a model on a lit table: what the cards of Choose Your Track show. The road is the race's own line with its
 * climbs made taller, every fork splits where it splits, and each section has a miniature of what waits there, in the
 * section's colour. Six lights fly laps of it, to show the way round.
 *
 * All of it comes from the same Track the race flies, so a track that changes changes here too.
 */
export interface TrackModel {
  group: THREE.Group;
  lights: { hemi: [number, number]; key: number; rim: number };
  /** fly the lights, turn what turns; t in seconds */
  update(t: number): void;
  /** aim a camera so the whole lap fits at any `yaw` the card sways to; `aspect` is the picture's */
  aim(cam: THREE.PerspectiveCamera, aspect: number): void;
  /** the deep behind it, in the track's own colours */
  sky: THREE.Texture;
  /** the section the first of the lights is in at time t */
  where(t: number): { name: string; color: string } | null;
  dispose(): void;
}

/** how far the live card sways each way (radians) */
export const SWAY = 0.38;
/** the camera looks down at the table this steeply (radians) */
const TILT = 0.66;
/** the lights' lap, in seconds */
const LAP = 17;
/** what may move in a model: called every frame while its card has focus */
export type Mover = (t: number) => void;

/** a stretch of road: the line down its middle, its frame, half its width, and its colour as it goes */
interface Lane { P: THREE.Vector3[]; R: THREE.Vector3[]; U: THREE.Vector3[]; half: number[]; C: THREE.Color[]; k: number[]; closed: boolean }

/** how far apart a fork's routes run at their widest, and how wide each is, in road half-widths */
const APART = 1.55, NARROW = 0.56;
/** 0 where a fork begins and ends, 1 for most of it */
const spread = (u: number) => THREE.MathUtils.smoothstep(Math.min(u, 1 - u), 0, 0.33);
export const forkPart = (track: Track, f: Fork, s: number) => { const d = track.delta(f.s0, s), L = track.delta(f.s0, f.s1); return (d < 0 ? d + track.length : d) / (L <= 0 ? L + track.length : L); };

/** how far a fork's ways move to the right (or, below 0, the left) to clear the inside of its tightest bend, in half-widths */
export function forkShift(path: MiniPath, f: Fork): number {
  const { n } = path, L = path.track.length, i0 = Math.floor((f.s0 / L) * n), m = ((Math.ceil((f.s1 / L) * n) - i0) % n + n) % n; let out = 0;
  for (let j = 0; j < m; j++) {
    // the bend here: + to the right; its radius in half-widths
    const a = path.T[(i0 + j) % n], i = (i0 + j + 1) % n, bend = path.T[i].clone().sub(a).dot(path.R[i]) / path.P[i].distanceTo(path.P[(i0 + j) % n]), side = Math.sign(bend);
    if (!side || spread(j / m) < 0.5) continue;
    const room = 0.7 / (Math.abs(bend) * W) - NARROW, need = Math.max(0, ...f.routes.map(r => Math.cos(r.mid) * side * APART - room));
    if (need > Math.abs(out)) out = -side * need;
  }
  return out;
}

/**
 * A route's place beside the road's middle, in half-widths, `u` of the way through its fork. `flat`: for the in-race map,
 * three ways lie side by side, or seen from above one would cover another (two lie as they do in the race).
 */
export function forkWays(path: MiniPath, flat = false): (f: Fork, mid: number, u: number) => [number, number] {
  // in a tight bend a fork's ways are moved outward, so the inner one doesn't fold over itself
  const shift = new Map(path.track.forks.map(f => [f, forkShift(path, f)]));
  return (f, mid, u) => { const k = spread(u); return [(Math.cos(mid) * APART + shift.get(f)!) * k, Math.sin(mid) * APART * k * (flat && f.routes.length > 2 ? 0.12 : 0.85)]; };
}

/** a route's colour: by how it flies */
const ROUTE: Record<string, string> = { scrap: '#ff8a3a', clear: '#8ff2ff', heavy: '#e0a050', crane: '#ffd040', pods: '#c89aff', hall: '#b5d45a', ribs: '#ff6a4a', pulse: '#d070ff' };

/** the road, baked: each of `profile`'s edges swept along the lane (points in half-widths; `hard`: a face of its own each) */
function sweep(lanes: Lane[], profile: [number, number][], o: { uv?: number; tint?: number; normals?: boolean } = {}): THREE.BufferGeometry {
  const faces = profile.length - 1, rowsOf = (l: Lane) => (l.closed ? l.P.length + 1 : l.P.length), all = lanes.reduce((a, l) => a + rowsOf(l), 0) * faces;
  const pos = new Float32Array(all * 6), col = new Float32Array(all * 6), uv = new Float32Array(o.uv ? all * 4 : 0), idx: number[] = [], v = new THREE.Vector3();
  let at = 0;
  for (const l of lanes) {
    const n = l.P.length, rows = rowsOf(l);
    let along = 0;
    const dist: number[] = [0]; for (let i = 1; i < rows; i++) { along += l.P[i % n].distanceTo(l.P[i - 1]); dist.push(along); }
    // whole tiles on a closed lap, so the marks meet at the line
    const tile = o.uv ? (l.closed ? along / Math.max(1, Math.round(along / o.uv)) : o.uv) : 1;
    for (let e = 0; e < faces; e++) {
      const base = at;
      for (let i = 0; i < rows; i++) {
        const j = i % n;
        for (const [x, y] of [profile[e], profile[e + 1]]) {
          v.copy(l.P[j]).addScaledVector(l.R[j], x * W * l.half[j]).addScaledVector(l.U[j], y * W * Math.max(0.6, l.half[j]));
          const q = at * 3, k = l.k[j] * (o.tint ?? 1), c = l.C[j];
          pos[q] = v.x; pos[q + 1] = v.y; pos[q + 2] = v.z; col[q] = c.r * k; col[q + 1] = c.g * k; col[q + 2] = c.b * k;
          if (o.uv) { uv[at * 2] = at % 2; uv[at * 2 + 1] = dist[i] / tile; }
          at++;
        }
        if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (o.uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); if (o.normals) g.computeVertexNormals();
  return g;
}

/** the marks on the road: a chevron pointing the way round, the dashed middle, a seam across; one tile of them */
function marksTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d')!;
  x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(0, 0, 128, 3);
  x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 9; x.lineJoin = 'miter';
  x.beginPath(); x.moveTo(40, 86); x.lineTo(64, 56); x.lineTo(88, 86); x.stroke();
  x.fillStyle = 'rgba(255,255,255,.28)'; for (const u of [22, 103]) x.fillRect(u, 0, 3, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
/** light spilling from the road's edges: bright at the rails, gone a little way out */
function spillTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 2; const x = c.getContext('2d')!, d = x.createImageData(128, 2);
  for (let i = 0; i < 128; i++) { const u = Math.abs(i - 63.5) / 63.5, a = u < 0.42 ? 0.35 + 0.65 * (u / 0.42) ** 3 : ((1 - u) / 0.58) ** 2.4; for (const r of [0, 1]) d.data.set([255, 255, 255, a * 255], (r * 128 + i) * 4); } // (as alpha: a see-through picture's edge fades with it)
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** the textures and materials all the models share: made once, kept by whoever shows them */
export interface ModelShared { mats: MiniMats; glow: THREE.Texture; road: THREE.MeshStandardMaterial; marks: THREE.MeshBasicMaterial; spill: THREE.MeshBasicMaterial; glass: THREE.ShaderMaterial; grid: THREE.ShaderMaterial }
export function modelShared(glow: THREE.Texture): ModelShared {
  const add = { vertexColors: true, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide } as const;
  return {
    mats: miniMats(glow), glow,
    road: new THREE.MeshStandardMaterial({ color: 0x241f33, roughness: 0.42, metalness: 0.6, side: THREE.DoubleSide }),
    marks: new THREE.MeshBasicMaterial({ ...add, map: marksTexture(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    spill: new THREE.MeshBasicMaterial({ ...add, map: spillTexture(), opacity: 0.5 }),
    // the tube the race flies in: seen only where its wall turns away from the eye, like glass
    glass: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexColors: true,
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vC; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; vC = color; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vC; void main() { float f = clamp(1.0 - abs(dot(vN, vV)) / max(1e-6, length(vN) * length(vV)), 0.0, 1.0); f = pow(max(0.0, f), 3.2) * 0.5 + 0.025; gl_FragColor = vec4(vC * f, f);
        #include <colorspace_fragment>
      }`,
    }),
    // the table: a fine grid that fades out round the lap
    grid: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, uniforms: { tint: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 tint; varying vec2 vP;
        float lines(float step, float wide) { vec2 q = vP / step, d = fwidth(q), a = abs(fract(q - 0.5) - 0.5) / max(d, vec2(1e-5)); return (1.0 - min(min(a.x, a.y) / wide, 1.0)) * min(1.0, 0.45 / max(d.x, d.y)); }
        void main() { float r = length(vP / vec2(6.6, 5.0)); float a = (lines(0.5, 1.1) * 0.16 + lines(2.5, 1.4) * 0.3 + 0.05) * (1.0 - smoothstep(0.55, 1.0, r)); gl_FragColor = vec4(tint * a, a);
        #include <colorspace_fragment>
      }`,
    }),
  };
}

const clear = (s: THREE.Material | THREE.Material[]) => { for (const m of Array.isArray(s) ? s : [s]) m.dispose(); };

/**
 * Build a track's model, a step at a time (a menu goes on between the steps). `bare`: for the in-race map's picture, with
 * nothing round the lap but what stands beside it: no table, stars, clouds or lights flying laps.
 */
export function* trackModelSteps(track: Track, shared: ModelShared, bare = false): Generator<void, TrackModel> {
  const path = new MiniPath(track), theme = THEMES[track.def.theme], rand = rng(track.def.seed + 77), n = path.n, L = track.length;
  const group = new THREE.Group(), own: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [], movers: Mover[] = [];
  const plain = new THREE.Color(theme.railB).lerp(new THREE.Color(theme.railA), 0.35);
  yield;

  // ---- the road: its plain stretches, its sections in their colours, its forks route by route
  const sAt = (i: number) => (i / n) * L;
  const secAt = (s: number) => track.sections.find(x => track.delta(x.s0, s) >= 0 && track.delta(s, x.s1) >= 0 && track.delta(x.s0, x.s1) > 0 || (track.delta(x.s0, x.s1) <= 0 && (track.delta(x.s0, s) >= 0 || track.delta(s, x.s1) >= 0)));
  const colors: THREE.Color[] = [], bright: number[] = [];
  for (let i = 0; i < n; i++) { const c = secAt(sAt(i)); colors.push(c ? new THREE.Color(sectionColor(c)) : plain.clone()); bright.push(c ? 1 : 0.42); }
  const lanes: Lane[] = [], inFork = (i: number) => track.forks.find(f => { const u = forkPart(track, f, sAt(i)); return u > 0.01 && u < 0.99; });
  const cut = Array.from({ length: n }, (_, i) => !!inFork(i));
  const lane = (from: number, count: number, closed: boolean): Lane => {
    const l: Lane = { P: [], R: [], U: [], half: [], C: [], k: [], closed };
    for (let j = 0; j < count; j++) { const i = (from + j) % n; l.P.push(path.P[i]); l.R.push(path.R[i]); l.U.push(path.U[i]); l.half.push(1); l.C.push(colors[i]); l.k.push(bright[i]); }
    return l;
  };
  if (!track.forks.length) lanes.push(lane(0, n, true));
  else {
    const first = cut.findIndex((c, i) => !c && cut[(i - 1 + n) % n]);
    for (let j = 0; j < n;) { if (cut[(first + j) % n]) { j++; continue; } let c = 0; while (j + c < n && !cut[(first + j + c) % n]) c++; lanes.push(lane((first + j - 1 + n) % n, c + 2, false)); j += c; }
  }
  const aside = forkWays(path, bare);
  for (const f of track.forks) for (const r of f.routes) {
    const l: Lane = { P: [], R: [], U: [], half: [], C: [], k: [], closed: false }, c = new THREE.Color(ROUTE[r.style]);
    const i0 = Math.floor((f.s0 / L) * n), i1 = Math.ceil((f.s1 / L) * n), m = ((i1 - i0) % n + n) % n;
    for (let j = 0; j <= m; j++) {
      const i = (i0 + j) % n, u = j / m, [x, y] = aside(f, r.mid, u), k = spread(u);
      l.P.push(path.P[i].clone().addScaledVector(path.R[i], x * W).addScaledVector(path.U[i], y * W)); l.R.push(path.R[i]); l.U.push(path.U[i]);
      l.half.push(1 - (1 - NARROW) * k); l.C.push(c); l.k.push(0.95);
    }
    lanes.push(l);
  }
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order = 0) => { own.push(g); const o = new THREE.Mesh(g, m); o.renderOrder = order; group.add(o); return o; };
  mesh(sweep(lanes, [[-1, 0.1], [-0.86, 0], [0.86, 0], [1, 0.1], [1, -0.08], [0.5, -0.26], [-0.5, -0.26], [-1, -0.08], [-1, 0.1]], { normals: true }), shared.road);
  const marks = shared.marks.clone(); marks.map = shared.marks.map!.clone(); own.push(marks, marks.map);
  mesh(sweep(lanes, [[-0.86, 0.02], [0.86, 0.02]], { uv: 0.42, tint: 0.75 }), marks, 1);
  for (const x of [-1, 1]) mesh(sweep(lanes, [[x - 0.07, 0.1], [x - 0.05, 0.2], [x + 0.05, 0.2], [x + 0.07, 0.1], [x + 0.05, 0.02]], { tint: 1.25 }), shared.mats.lit);
  mesh(sweep(lanes, [[-2.3, -0.1], [2.3, -0.1]], { uv: 1 }), shared.spill, 2);
  movers.push(t => { marks.map!.offset.y = -(t * 0.9) % 1; });
  yield;

  // the tube, as glass
  const ring: [number, number][] = Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * Math.PI * 2) * 1.42, Math.sin((i / 12) * Math.PI * 2) * 1.42 + 0.1]);
  {
    const g = sweep(lanes.filter(l => l.half.every(h => h === 1)), ring), p = g.attributes.position, nn = new Float32Array(p.count * 3);
    // smooth normals: straight out from the road's middle
    let at = 0; const v = new THREE.Vector3();
    for (const l of lanes.filter(l => l.half.every(h => h === 1))) { const rows = l.closed ? l.P.length + 1 : l.P.length; for (let e = 0; e < 12; e++) for (let i = 0; i < rows; i++) for (const q of [e, e + 1]) { const j = i % l.P.length, a = (q / 12) * Math.PI * 2; v.copy(l.R[j]).multiplyScalar(Math.cos(a)).addScaledVector(l.U[j], Math.sin(a)); nn.set([v.x, v.y, v.z], at); at += 3; } }
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); mesh(g, shared.glass, 2);
  }

  // ---- the table under it: a grid, the lap's light on it, and a line down from the road every so often
  const floor = path.low - 0.95;
  const grid = shared.grid.clone(); grid.uniforms.tint.value = new THREE.Color(theme.ring).lerp(new THREE.Color(0xffffff), 0.15); own.push(grid);
  if (!bare) mesh(new THREE.PlaneGeometry(15, 12).rotateX(-Math.PI / 2), grid).position.y = floor;
  const flat: Lane = { ...lane(0, n, true), k: bright.map(b => b * 0.3) }; flat.P = flat.P.map(p => new THREE.Vector3(p.x, floor + 0.01, p.z)); flat.U = flat.U.map(() => new THREE.Vector3(0, 1, 0));
  mesh(sweep([flat], [[-2, 0], [2, 0]], { uv: 1 }), shared.spill, 1);
  const kit = new MiniKit(path, shared.mats, new Glints());
  const posts = Math.round(path.len / 0.62);
  for (let i = 0; i < posts; i++) {
    const j = Math.round((i / posts) * n) % n, p = path.P[j], top = p.y - 0.28 * W, h = top - floor, m = new THREE.Matrix4();
    for (const [a, b, k] of [[0.5, 1, 0.15], [0, 0.5, 0.07]]) kit.add('haze', 'box', m.makeScale(0.014, h * (b - a), 0.014).setPosition(p.x, floor + h * (a + b) / 2, p.z), colors[j], k);
    kit.add('haze', 'hex', m.makeScale(0.07, 0.004, 0.07).setPosition(p.x, floor + 0.012, p.z), colors[j], 0.2);
  }

  // ---- the gates the race counts, and the line
  for (const g of track.gates) {
    const s = g.s; if (track.forkAt(s)) continue;
    kit.add('lit', 'hoop', path.pose(s, 0, 0.1, 1.42), theme.ring, 0.7);
  }
  startGate(kit);
  yield;

  // ---- what waits in each section, and what stands beside the track
  const reach: THREE.Vector3[] = [];
  const mini = { track, path, kit, theme, rand, movers, group, shared, own, floor, aside, color: plain, reach, bare };
  for (const sec of track.sections) { yield* addSection(mini, sec); yield; }
  yield* addLandmarks(mini);

  // ---- six lights flying laps
  const fleet = (bare ? [] : ['#ff6fd0', '#5ff4ff', '#ffc040', '#9fffb0', '#ff8a4a', '#c8a0ff']).map((c, i) => ({ c, s0: -i * 0.018 - 0.01, lane: ((i * 2) % 3 - 1) * 0.42, pace: 1 - i * 0.006, tail: [] as number[] }));
  const TAIL = 9, v = new THREE.Vector3(), zero = new THREE.Vector3();
  for (const f of fleet) for (let k = 0; k < TAIL; k++) f.tail.push(kit.glints.add(zero, 0, k ? f.c : 0xffffff, k ? 1.1 * (1 - k / TAIL) : 1.6));
  const place = (s: number, x: number, i: number) => {
    const f = track.forkAt(s); if (!f) return path.at(s, x, 0.35, v);
    const r = f.routes[i % f.routes.length], [ax, ay] = aside(f, r.mid, forkPart(track, f, track.wrap(s))); return path.at(s, ax + x * 0.5, ay + 0.3, v);
  };
  movers.push(t => {
    for (const [i, f] of fleet.entries()) for (let k = 0; k < TAIL; k++) kit.glints.set(f.tail[k], place(((t / LAP) * f.pace + f.s0 - k * 0.0028) * L, f.lane, i), (k ? 0.24 * (1 - k / TAIL) + 0.05 : 0.3));
  });
  // stars, far behind and below
  if (!bare) for (let i = 0; i < 90; i++) { const a = rand() * Math.PI * 2, r = 7.5 + rand() * 7; kit.glints.add(v.set(Math.cos(a) * r, floor - 1 - rand() * 7, Math.sin(a) * r - 3), 0.06 + rand() * rand() * 0.22, rand() < 0.3 ? theme.railA : 0xffffff, 0.4 + rand() * 0.6); }
  // and the cloud the track lies in, its colours the sky's over the race
  if (!bare) for (let i = 0; i < 16; i++) { const a = rand() * Math.PI * 2, r = 1.5 + rand() * 6; kit.glints.add(v.set(Math.cos(a) * r, floor - 3 - rand() * 3, Math.sin(a) * r * 0.8 - 2), 7 + rand() * 8, [theme.ring, theme.railA, theme.veil, theme.beacon][i % 4], 0.035 + rand() * 0.045); }

  const baked = kit.build(); group.add(baked); baked.children.forEach(c => own.push((c as THREE.Mesh).geometry));
  const gl = kit.glints.build(shared.mats.glint); group.add(gl); own.push(gl.geometry);

  // ---- the camera: the whole lap in view however far the card has swayed
  const fits = new Map<string, [number, number]>(), edge: THREE.Vector3[] = [];
  for (let i = 0; i < n; i += 6) for (const x of [-1.9, 1.9]) edge.push(path.P[i].clone().addScaledVector(path.R[i], x * W));
  edge.push(...reach);
  const fit = (aspect: number, fov: number): [number, number] => {
    const key = `${aspect.toFixed(2)}|${fov}`, hit = fits.get(key); if (hit) return hit;
    const ty = Math.tan(THREE.MathUtils.degToRad(fov / 2)), tx = ty * aspect, cs = Math.cos(TILT), sn = Math.sin(TILT);
    let best: [number, number] = [20, 0];
    for (let step = 0, least = Infinity; step <= 24; step++) {
      const y0 = -1 + step / 12; let d = 0;
      for (const yaw of [-SWAY, -SWAY / 2, 0, SWAY / 2, SWAY]) for (const p of edge) {
        const x = p.x * Math.cos(yaw) + p.z * Math.sin(yaw), z = -p.x * Math.sin(yaw) + p.z * Math.cos(yaw), y = p.y - y0;
        const near = z * cs + y * sn, high = y * cs - z * sn;
        d = Math.max(d, near + Math.abs(x) / (tx * 0.95), near + Math.abs(high) / (ty * 0.9));
      }
      if (d < least) { least = d; best = [d, y0]; }
    }
    fits.set(key, best); return best;
  };
  const sky = deep(theme); own.push(sky);
  return {
    sky, where: t => { const sec = track.sectionAt(track.wrap((t / LAP - 0.01) * L)); return sec && { name: sec.name, color: sectionColor(sec) }; },
    group, lights: { hemi: [theme.hemiSky, theme.hemiGround], key: theme.key, rim: theme.rim },
    update: t => { for (const m of movers) m(t); },
    aim(cam, aspect) { const [d, y] = fit(aspect, cam.fov); cam.position.set(0, y + Math.sin(TILT) * d, Math.cos(TILT) * d); cam.lookAt(0, y, 0); },
    dispose() { own.forEach(o => o.dispose()); group.traverse(o => { const m = o as THREE.Mesh; if (m.userData.own && m.material) clear(m.material); }); group.removeFromParent(); },
  };
}

/** the dark behind a model: a wash of the sky's colour low in the middle, near black at the edges */
function deep(theme: ThemePalette): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 220; c.height = 140; const x = c.getContext('2d')!;
  const mix = (k: number) => `#${new THREE.Color(0x07040f).lerp(new THREE.Color(theme.veil), k * 0.16).lerp(new THREE.Color(theme.ring), k * 0.07).getHexString()}`;
  const g = x.createRadialGradient(110, 84, 6, 110, 76, 132); for (const [q, k] of [[0, 1], [0.35, 0.72], [0.7, 0.3], [1, 0]]) g.addColorStop(q, mix(k));
  x.fillStyle = g; x.fillRect(0, 0, 220, 140);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** the line: a checkered banner between two towers, lit white */
function startGate(kit: MiniKit) {
  const { path } = kit;
  for (const x of [-1.5, 1.5]) {
    kit.add('solid', 'wedge', path.pose(0, x, 0.75, 0.42, 1.9, 0.42), 0x9aa4b4);
    kit.add('lit', 'box', path.pose(0, x, 1.78, 0.2, 0.16, 0.2), 0xffffff, 1.2); kit.glow(0, x, 1.85, 1.1, 0xffffff, 0.7);
  }
  for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) kit.add((i + j) % 2 ? 'solid' : 'lit', 'box', path.pose(0, (i - 5.5) * 0.235, 1.16 + j * 0.2, 0.235, 0.2, 0.1), (i + j) % 2 ? 0x0c0c12 : 0xf4f6ff, 0.95);
  // and the same across the road
  for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) kit.add('lit', 'box', path.pose(j * 9, (i - 3.5) * 0.24, 0.03, 0.24, 0.02, 0.22), 0xffffff, 0.85);
}
