import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TRACKS } from '../src/data/tracks';
import { Track } from '../src/game/track';
import { comfort } from '../src/render/comfort';
import { MiniPath, W } from '../src/render/miniKit';
import { hasMini } from '../src/render/trackMinis';
import { FlightMap, MAP_H, MAP_W } from '../src/render/flightMap';
import { forkShift, modelShared, SWAY, trackModelSteps, type ModelShared, type TrackModel } from '../src/render/trackModel';
// (a plain script, shared with the tool that makes the pictures)
import { mapPics, mapStamp } from '../tools/media/mapStamp.mjs';

/* The 3D models on the track cards (render/trackModel.ts), and the pictures of them on the cards without focus. */

let shared: ModelShared;
beforeAll(() => {
  const ctx: object = new Proxy({}, {
    get: (t: Record<string | symbol, unknown>, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 100 }) : k === 'createImageData' ? (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) : () => ctx),
    set: (t: Record<string | symbol, unknown>, k, v) => { t[k] = v; return true; },
  });
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  shared = modelShared(new THREE.Texture());
});
const build = (track: Track): TrackModel => { const g = trackModelSteps(track, shared); for (;;) { const r = g.next(); if (r.done) return r.value; } };
const meshes = (root: THREE.Object3D) => { const out: THREE.Mesh[] = []; root.traverse(o => { if ((o as THREE.Mesh).geometry && !(o instanceof THREE.Sprite)) out.push(o as THREE.Mesh); }); return out; };

describe.each(TRACKS.map(t => [t.id, t] as const))('the model of %s', (_id, def) => {
  it('has a miniature for every section, and nothing out of place while it moves', () => {
    const track = new Track(def), m = build(track), all = meshes(m.group);
    for (const s of track.sections) expect(hasMini(s), `${s.name} (${s.theme ?? s.kind})`).toBe(true);
    for (const t of [0, 3, 9.7, 31]) {
      m.update(t); m.group.updateMatrixWorld(true);
      for (const o of all) {
        expect(o.matrixWorld.elements.every(Number.isFinite), 'a place').toBe(true);
        for (const k of Object.keys(o.geometry.attributes)) { const a = o.geometry.attributes[k].array; let sum = 0; for (let i = 0; i < a.length; i++) sum += a[i]; expect(Number.isFinite(sum), k).toBe(true); }
      }
    }
    // light enough to sway beside the menu's own background
    const tris = all.reduce((n, o) => n + (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * ((o.geometry as THREE.InstancedBufferGeometry).instanceCount || 1), 0);
    expect(tris).toBeLessThan(220_000); expect(all.length).toBeLessThan(160);
    m.dispose(); expect(m.group.parent).toBeNull();
  });

  it('keeps the whole lap in the picture however far it sways, and names every section in a lap', () => {
    const track = new Track(def), m = build(track), path = new MiniPath(track), cam = new THREE.PerspectiveCamera(30, 220 / 140, 0.1, 200), v = new THREE.Vector3();
    m.aim(cam, 220 / 140); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    for (const yaw of [-SWAY, 0, SWAY]) {
      m.group.rotation.y = yaw; m.group.updateMatrixWorld(true);
      for (let i = 0; i < 200; i++) { path.at(i / 200 * track.length, 0, 0, v); v.applyMatrix4(m.group.matrixWorld).project(cam); expect(Math.max(Math.abs(v.x), Math.abs(v.y))).toBeLessThan(1); }
    }
    const names = new Set<string>(); for (let t = 0; t < 17; t += 0.05) { const w = m.where(t); if (w) names.add(w.name); }
    expect([...names].sort()).toEqual([...new Set(track.sections.map(s => s.name))].sort());
    m.dispose();
  });
});

describe('the forks on the models', () => {
  it('no way through one folds over itself on the inside of a bend', () => {
    let moved = 0;
    for (const def of TRACKS) {
      const track = new Track(def), path = new MiniPath(track), n = path.n;
      for (const f of track.forks) {
        const shift = forkShift(path, f), i0 = Math.floor((f.s0 / track.length) * n), m = ((Math.ceil((f.s1 / track.length) * n) - i0) % n + n) % n; if (shift) moved++;
        expect(Math.abs(shift)).toBeLessThan(1.2);
        // both edges of every way, where the ways run side by side, go forward at every step
        for (const r of f.routes) for (const edge of [-0.56, 0.56]) for (let j = Math.ceil(m / 3); j < (m * 2) / 3; j++) {
          const at = (k: number) => { const i = (i0 + k) % n; return path.P[i].clone().addScaledVector(path.R[i], (Math.cos(r.mid) * 1.55 + shift + edge) * W); };
          expect(at(j + 1).sub(at(j)).dot(path.T[(i0 + j) % n]), `${f.name}, ${r.style}`).toBeGreaterThan(0.005);
        }
      }
    }
    expect(moved).toBeGreaterThan(0);
  });
});

describe('the map in a race', () => {
  const maps = TRACKS.map(def => new FlightMap(new Track(def)));
  it('has the whole lap on it, with room for a racer, and no smaller than it has to be', () => {
    for (const m of maps) {
      const L = m.track.length, R = m.track.def.radius, all: [number, number][] = [];
      for (let s = 0; s < L; s += L / 400) for (const [x, y] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]]) all.push(m.at(s, x, y));
      const xs = all.map(p => p[0]), ys = all.map(p => p[1]), id = m.track.def.id;
      expect(Math.min(...xs), id).toBeGreaterThan(8); expect(Math.max(...xs), id).toBeLessThan(MAP_W - 14);
      expect(Math.min(...ys), id).toBeGreaterThan(14); expect(Math.max(...ys), id).toBeLessThan(MAP_H - 6);
      expect(Math.max((Math.max(...xs) - Math.min(...xs)) / MAP_W, (Math.max(...ys) - Math.min(...ys)) / MAP_H), id).toBeGreaterThan(0.78);
    }
  });
  it('a racer moves along the lap without jumps, and back to where it began', () => {
    for (const m of maps) {
      const L = m.track.length, step = L / 1200; let [a, b] = m.at(0);
      for (let s = step; s <= L + 1; s += step) { const [c, d] = m.at(s, 20, 5); if (s > step) expect(Math.hypot(c - a, d - b), `${m.track.def.id} at ${s.toFixed(0)}`).toBeLessThan(3.2); [a, b] = [c, d]; }
      const [c, d] = m.at(L + 300), [e, f] = m.at(300); expect(Math.hypot(c - e, d - f)).toBeLessThan(0.01);
    }
  });
  it('a racer in a fork is on the way it took', () => {
    let forks = 0;
    for (const m of maps) for (const f of m.track.forks) {
      forks++; const s = (f.s0 + f.s1) / 2, R = m.track.def.radius, spots = f.routes.map(r => m.at(s, Math.cos(r.mid) * R * 0.5, Math.sin(r.mid) * R * 0.5));
      for (let i = 0; i < spots.length; i++) {
        for (let j = 0; j < i; j++) expect(Math.hypot(spots[i][0] - spots[j][0], spots[i][1] - spots[j][1]), f.name).toBeGreaterThan(5);
        // wherever in its way it flies, it is shown in the middle of it
        const r = f.routes[i], a = r.mid + (r.a1 - r.a0) * 0.3, [x, y] = m.at(s, Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8); expect(Math.hypot(x - spots[i][0], y - spots[i][1]), f.name).toBeLessThan(0.01);
      }
    }
    expect(forks).toBeGreaterThan(5);
  });
});

describe('the pictures of the models', () => {
  const root = decodeURIComponent(new URL('..', import.meta.url).pathname), made = mapPics(root) as { stamp: string; pics: Record<string, number>; flight: Record<string, number> };
  it('there is one for every track, small enough to come with the game', () => {
    expect(Object.keys(made.pics).sort()).toEqual(TRACKS.map(t => t.id).sort());
    for (const [id, bytes] of Object.entries(made.pics)) { expect(bytes, id).toBeGreaterThan(20_000); expect(bytes, id).toBeLessThan(120_000); }
    expect(Object.keys(made.flight).sort()).toEqual(TRACKS.map(t => t.id).sort()); // (and one for the map in a race)
    for (const [id, bytes] of Object.entries(made.flight)) { expect(bytes, id).toBeGreaterThan(40_000); expect(bytes, id).toBeLessThan(200_000); }
  });
  it('they show the tracks and models as they are now (else: node tools/media/maps.mjs, see tools/media/README.md)', () => {
    expect(made.stamp).toBe(mapStamp(root));
  });
});

describe('with Reduce flashing on', () => {
  it('the beams and sparks on the models turn on and off at most once in two seconds', () => {
    const track = new Track(TRACKS[8]), m = build(track), was = comfort.calm; comfort.calm = true;
    try {
      // the sizes of the glints are what sparks change: count how often any one goes dark and comes back
      const gl = meshes(m.group).filter(o => (o.geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry), size = gl[0].geometry.attributes.place; // x, y, z and the size
      const n = size.count, lit = new Uint8Array(n), turns = new Uint16Array(n), T = 20;
      for (let t = 0; t < T; t += 1 / 30) { m.update(t); for (let i = 0; i < n; i++) { const on = size.getW(i) > 1e-4 ? 1 : 0; if (on !== lit[i]) { turns[i]++; lit[i] = on; } } }
      expect(Math.max(...turns)).toBeLessThanOrEqual(T);
    } finally { comfort.calm = was; m.dispose(); }
  });
});
