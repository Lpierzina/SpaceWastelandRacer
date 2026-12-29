import * as THREE from 'three';
import type { ShipKind } from '../data/racers';
import { pieces, type ShipModel } from './shipMesh';
import { K } from './shipParts';

/**
 * A racing ship broken into pieces, for the crash cam (render/crashCam.ts): the real hull, wearing its own paint, cut
 * along ragged lines into a nose, a cockpit, lengths of fuselage, wings, engines and so on.
 *
 * Every point of the ship belongs to the nearest of the hull's break points (SEEDS), measured with some noise so the
 * borders wander instead of running straight, and a triangle that crosses a border is cut along it. The painted plates
 * get a thickness: a burnt inside a little way in from the skin, and a strip across every cut between the two, which
 * glows (it is where the metal gave way). At rest the pieces fit back together into the ship.
 *
 * Cutting a hull takes a tenth of a second or more, so it is done ahead of time and a little a frame (`cutShip` is a
 * generator), and once per kind of hull: what comes out names its materials by number (`shipMaterials`), so every ship
 * of that kind, whatever its colours, comes apart into the same pieces.
 */
export interface Chunk {
  /** its middle, in the ship's own space: the chunk's geometry is built round it */
  at: THREE.Vector3;
  /** how far it reaches from its middle */
  size: number;
  /** its skin and machinery, by the number of the ship's own material (shipMaterials) */
  parts: { slot: number; geo: THREE.BufferGeometry }[];
  /** the burnt inside of its plates, and their torn edges (null when the chunk has no plates) */
  inside: THREE.BufferGeometry | null; edge: THREE.BufferGeometry | null;
}

/** where each hull breaks (art units: x to starboard, height, y toward the tail) */
export const SEEDS: Record<ShipKind, [number, number, number][]> = {
  scrap: [
    [0, 0, -104], [0, 8, -62], [-8, 0, -14], [10, 0, 30], [0, 0, 70], [0, 0, 112], // nose, cockpit, fuselage, engine
    [-54, 4, 24], [-96, 4, 48], [-138, 4, 62], [46, 4, 26], [84, 6, 24], [88, 6, 72], // the long wing, the short one, the pod
  ],
  phantom: [
    [0, 0, -124], [0, 0, -78], [0, 4, -38], [-4, 0, 8], [4, 0, 48], [-12, 0, 100], [12, 0, 100], // the needle, the engines
    [-38, 4, 40], [38, 4, 40], [-76, 4, 72], [76, 4, 72], [-108, 4, 94], [108, 4, 94], [-24, 24, 92], [24, 24, 92], // wings, fins
  ],
  hauler: [
    [-46, 0, -116], [46, 0, -116], [-38, 4, -58], [38, 4, -58], [0, 30, -40], [-36, 0, 10], [36, 0, 10], // plow, fore, cab, waist
    [0, 30, 40], [-36, 0, 72], [36, 0, 72], [-88, 0, -12], [-88, 0, 62], [88, 0, -12], [88, 0, 62], [0, 0, 116], // deck, aft, pods, engines
  ],
  drone: [
    [0, 0, -92], [0, 0, -48], [-34, 6, -4], [34, 6, -4], [0, 18, 22], [-14, 0, 64], [22, 0, 66], // the pyramid
    [-72, 0, 28], [72, 0, 28], [-122, 0, 60], [122, 0, 60], [-60, 0, 68], [62, 0, 70], // the wing
  ],
  bomber: [
    [0, 0, -104], [0, 16, -66], [-16, 6, -18], [18, 6, -4], [-10, 4, 42], [12, 4, 48], [0, 0, 102], // lamp, cab, barrel, cage
    [-60, 2, -20], [60, 2, -20], [-60, 2, 74], [60, 2, 74], [-102, 6, 20], [102, 6, 20], [-62, 30, 96], [62, 30, 96], // booms, wings, fins
  ],
  junky: [
    [0, 0, -124], [0, 0, -76], [0, 8, -30], [0, 14, 26], [-38, 0, 34], [38, 0, 34], // the needle, the blower, the bottles
    [-12, -6, 66], [12, 8, 70], [0, 0, 112], [-68, -6, 86], [68, -6, 86], [-64, 46, 100], [64, 46, 100], // the engine, the wings
  ],
};

/** how small the plates are split so they can tear, how far the cuts wander, how thick the plates are (world units) */
const TEAR = 0.9, WANDER = 0.42, THICK = 0.13;
/** machinery is only split where it is long (a pipe, a rail) */
const SPLIT = 2;
/** triangles worked on between two pauses */
const BITE = 600;

/** loose triangles of one material: 3 corners each. `skin`: the hull's plating, which tears */
interface Soup { slot: number; skin: boolean; pos: number[]; nor: number[]; uv: number[] }

/** smooth noise (-1..1) for how the cuts wander: neighbours agree, so a cut is one ragged line and not a comb */
const lattice = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k);
  const q = (a: number, b: number) => lattice(i, a, b) * (1 - u) + lattice(i + 1, a, b) * u;
  return ((q(j, k) * (1 - v) + q(j + 1, k) * v) * (1 - w) + (q(j, k + 1) * (1 - v) + q(j + 1, k + 1) * v) * w) * 2 - 1;
}

type Visit = (geo: THREE.BufferGeometry, mats: THREE.Material | THREE.Material[], m: THREE.Matrix4) => void;
/** every mesh of the ship as it is drawn up close (`fine`: with its smallest detail), and where it sits on the ship */
function visit(model: ShipModel, fine: boolean, f: Visit) {
  model.group.updateMatrixWorld(true);
  const inv = model.group.matrixWorld.clone().invert(), m = new THREE.Matrix4(), base = new THREE.Matrix4(), inst = new THREE.Matrix4();
  const walk = (o: THREE.Object3D) => {
    if ((o as THREE.Sprite).isSprite) return;
    // a level of detail: what shows up close, never the stand-in for far off; the finest only if asked (the control
    // surfaces turn on hinges in the coarser one, so it is the one that holds more than plain meshes)
    if ((o as THREE.LOD).isLOD) { const lv = (o as THREE.LOD).levels[0]; if (lv && (fine || lv.object.children.some(c => !(c as THREE.Mesh).isMesh))) walk(lv.object); return; }
    const mesh = o as THREE.Mesh, im = o as THREE.InstancedMesh;
    if (mesh.isMesh) {
      m.multiplyMatrices(inv, mesh.matrixWorld);
      if (!im.isInstancedMesh) f(mesh.geometry, mesh.material, m);
      // the bolted-on machinery (render/greeble.ts), but not its little lights, which have a colour each
      else if (!im.instanceColor) { base.copy(m); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, inst); f(im.geometry, im.material, m.multiplyMatrices(base, inst)); } }
    }
    for (const c of o.children) walk(c);
  };
  walk(model.hull);
}

/** a ship's materials in the order its pieces number them (the same for every ship of a kind) */
export function shipMaterials(model: ShipModel, fine = true): THREE.Material[] {
  const out = new Set<THREE.Material>();
  visit(model, fine, (_g, mats) => { for (const m of Array.isArray(mats) ? mats : [mats]) out.add(m); });
  return [...out];
}

/** the ship's triangles, by material (a few at a time: a ship with every part on has twice as many as it came with) */
function* gather(model: ShipModel, fine: boolean): Generator<void, Soup[]> {
  const plates = new Set(pieces(model.kind).filter(p => p.finish === 'paint').map(p => p.geo));
  const slots = new Map<THREE.Material, number>(), soups = new Map<string, Soup>(), n3 = new THREE.Matrix3(), v = new THREE.Vector3();
  const meshes: { geo: THREE.BufferGeometry; mats: THREE.Material | THREE.Material[]; m: THREE.Matrix4 }[] = [];
  visit(model, fine, (geo, mats, m) => { meshes.push({ geo, mats, m: m.clone() }); });
  let done = 0;
  for (const { geo, mats, m } of meshes) {
    const list = Array.isArray(mats) ? mats : [mats];
    for (const x of list) if (!slots.has(x)) slots.set(x, slots.size);
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, idx = geo.index;
    if (!pos || !nor) continue;
    const end = idx ? idx.count : pos.count, skin = plates.has(geo), order = m.determinant() < 0 ? [0, 2, 1] : [0, 1, 2];
    n3.getNormalMatrix(m);
    for (const g of Array.isArray(mats) ? geo.groups : [{ start: 0, count: end, materialIndex: 0 }]) {
      const slot = slots.get(list[g.materialIndex ?? 0]); if (slot === undefined) continue;
      const key = `${slot}${skin ? 's' : ''}`;
      let s = soups.get(key); if (!s) soups.set(key, s = { slot, skin, pos: [], nor: [], uv: [] });
      for (let i = g.start; i + 2 < Math.min(end, g.start + g.count); i += 3) {
        if (++done % (BITE * 2) === 0) yield;
        for (const k of order) {
          const j = idx ? idx.getX(i + k) : i + k;
          v.fromBufferAttribute(pos, j).applyMatrix4(m); s.pos.push(v.x, v.y, v.z);
          v.fromBufferAttribute(nor, j).applyMatrix3(n3); const l = v.length(); if (l > 1e-9) v.divideScalar(l); else v.set(0, 1, 0);
          s.nor.push(v.x, v.y, v.z);
          s.uv.push(uv ? uv.getX(j) : 0, uv ? uv.getY(j) : 0);
        }
      }
    }
  }
  return [...soups.values()];
}

/**
 * Split every edge longer than `max` at its middle, again and again. Whether an edge is split depends on that edge
 * alone, so two triangles that share one always agree and no gap opens between them.
 */
function* split(s: Soup, max: number): Generator<void> {
  const m2 = max * max;
  for (let pass = 0; pass < 8; pass++) {
    const P = s.pos, N = s.nor, U = s.uv, pos: number[] = [], nor: number[] = [], uv: number[] = [];
    let cut = false;
    for (let t = 0; t < P.length / 9; t++) {
      if (t % BITE === BITE - 1) yield;
      // corners as [x, y, z, nx, ny, nz, u, v]
      const c = [0, 1, 2].map(k => { const i = t * 9 + k * 3, j = t * 6 + k * 2; return [P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2], U[j], U[j + 1]]; });
      const long = [0, 1, 2].map(k => { const a = c[k], b = c[(k + 1) % 3]; return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 > m2; });
      const out = (...tri: number[][]) => { for (const q of tri) { pos.push(q[0], q[1], q[2]); nor.push(q[3], q[4], q[5]); uv.push(q[6], q[7]); } };
      const n = +long[0] + +long[1] + +long[2];
      if (!n) { out(c[0], c[1], c[2]); continue; }
      cut = true;
      const mid = (k: number) => {
        const a = c[k], b = c[(k + 1) % 3], q = a.map((x, i) => (x + b[i]) / 2), l = Math.hypot(q[3], q[4], q[5]);
        if (l > 1e-6) { q[3] /= l; q[4] /= l; q[5] /= l; } else { q[3] = a[3]; q[4] = a[4]; q[5] = a[5]; }
        return q;
      };
      if (n === 3) { const a = mid(0), b = mid(1), d = mid(2); out(c[0], a, d, a, c[1], b, d, b, c[2], a, b, d); }
      else if (n === 1) { const k = long.indexOf(true), a = mid(k); out(c[k], a, c[(k + 2) % 3], a, c[(k + 1) % 3], c[(k + 2) % 3]); }
      else { const k = (long.indexOf(false) + 1) % 3, a = mid(k), b = mid((k + 1) % 3); out(a, c[(k + 1) % 3], b, c[k], a, b, c[k], b, c[(k + 2) % 3]); }
    }
    s.pos = pos; s.nor = nor; s.uv = uv;
    if (!cut) return;
  }
}

const geometry = (pos: number[], nor: number[], uv: number[], at: THREE.Vector3) => {
  const g = new THREE.BufferGeometry(), p = new Float32Array(pos);
  for (let i = 0; i < p.length; i += 3) { p[i] -= at.x; p[i + 1] -= at.y; p[i + 2] -= at.z; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
};

type Mesh3 = { pos: number[]; nor: number[]; uv: number[] };
const empty = (): Mesh3 => ({ pos: [], nor: [], uv: [] });

/** cut a ship: run it to the end at once, or a step a frame (it returns the pieces) */
export function* cutShip(model: ShipModel, fine = true): Generator<void, Chunk[]> {
  const seeds = SEEDS[model.kind].map(([x, h, y]) => [x * K, h * K, y * K]);
  const cellOf = (x: number, y: number, z: number) => {
    // a broad wander and a finer raggedness on top
    const a = noise(x * 0.8, y * 0.8, z * 0.8) * WANDER + noise(x * 3.1 + 9, y * 3.1, z * 3.1) * 0.2, b = noise(z * 0.8 + 31, x * 0.8, y * 0.8) * WANDER + noise(z * 3.1, x * 3.1 + 17, y * 3.1) * 0.2;
    let best = 0, bd = Infinity;
    for (let i = 0; i < seeds.length; i++) { const s = seeds[i], d = (x + a - s[0]) ** 2 + (y - s[1]) ** 2 + (z + b - s[2]) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  };
  const cells = seeds.map(() => ({ mats: new Map<number, Mesh3>(), skin: empty(), edge: empty(), sum: [0, 0, 0, 0] }));
  // a corner: [x, y, z, nx, ny, nz, u, v]
  const between = (a: number[], b: number[], t: number) => {
    const q = a.map((x, i) => x + (b[i] - x) * t), l = Math.hypot(q[3], q[4], q[5]);
    if (l > 1e-6) { q[3] /= l; q[4] /= l; q[5] /= l; } else { q[3] = a[3]; q[4] = a[4]; q[5] = a[5]; }
    return q;
  };
  // where an edge crosses from one piece to another: always looked for from the same end, so the two triangles that
  // share the edge are cut at the same point
  const cross = (a: number[], b: number[]): number[] => {
    const first = a[0] - b[0] || a[1] - b[1] || a[2] - b[2], p = first < 0 ? a : b, q = first < 0 ? b : a, n = cellOf(p[0], p[1], p[2]);
    let lo = 0, hi = 1;
    for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (cellOf(p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m, p[2] + (q[2] - p[2]) * m) === n) lo = m; else hi = m; }
    return between(p, q, (lo + hi) / 2);
  };

  const soups = yield* gather(model, fine);
  for (const s of soups) {
    yield; yield* split(s, s.skin ? TEAR : SPLIT);
    const { pos, nor, uv } = s;
    const put = (n: number, ...c: number[][]) => {
      const cell = cells[n]; let out = cell.mats.get(s.slot); if (!out) cell.mats.set(s.slot, out = empty());
      for (let i = 0; i + 2 < c.length; i += 3) {
        const [A, B, C] = [c[i], c[i + 1], c[i + 2]];
        const ax = B[0] - A[0], ay = B[1] - A[1], az = B[2] - A[2], bx = C[0] - A[0], by = C[1] - A[1], bz = C[2] - A[2];
        const area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2; if (area < 1e-7) continue;
        for (const q of [A, B, C]) { out.pos.push(q[0], q[1], q[2]); out.nor.push(q[3], q[4], q[5]); out.uv.push(q[6], q[7]); }
        for (let k = 0; k < 3; k++) cell.sum[k] += (A[k] + B[k] + C[k]) / 3 * area;
        cell.sum[3] += area;
        // the inside: the same triangle turned round, a plate's thickness in
        if (s.skin) for (const q of [A, C, B]) {
          cell.skin.pos.push(q[0] - q[3] * THICK, q[1] - q[4] * THICK, q[2] - q[5] * THICK); cell.skin.nor.push(-q[3], -q[4], -q[5]);
          cell.skin.uv.push(q[0] * 0.21 + q[1] * 0.13, q[2] * 0.21);
        }
      }
    };
    // a cut through a plate: each side gets its own strip of torn metal, from the skin to the inside
    const tear = (a: number[], b: number[], ...sides: number[]) => {
      if (!s.skin) return; const up = 0.015;
      const A = [0, 1, 2].map(k => a[k] + a[k + 3] * up), B = [0, 1, 2].map(k => b[k] + b[k + 3] * up), C = [0, 1, 2].map(k => b[k] - b[k + 3] * THICK), D = [0, 1, 2].map(k => a[k] - a[k + 3] * THICK);
      for (const n of sides) for (const v of [A, D, B, B, D, C]) { const e = cells[n].edge; e.pos.push(v[0], v[1], v[2]); e.nor.push(a[3], a[4], a[5]); e.uv.push(0, 0); }
    };
    for (let t = 0; t < pos.length / 9; t++) {
      if (t % BITE === BITE - 1) yield;
      const c = [0, 1, 2].map(k => { const i = t * 9 + k * 3, j = t * 6 + k * 2; return [pos[i], pos[i + 1], pos[i + 2], nor[i], nor[i + 1], nor[i + 2], uv[j], uv[j + 1]]; });
      const n = c.map(q => cellOf(q[0], q[1], q[2]));
      if (n[0] === n[1] && n[1] === n[2]) { put(n[0], c[0], c[1], c[2]); continue; }
      const odd = [0, 1, 2].find(k => n[(k + 1) % 3] === n[(k + 2) % 3]);
      if (odd !== undefined) { // one corner on the far side
        const [A, B, C] = [c[odd], c[(odd + 1) % 3], c[(odd + 2) % 3]], P = cross(A, B), Q = cross(A, C), m = n[(odd + 1) % 3];
        put(n[odd], A, P, Q); put(m, P, B, C, P, C, Q); tear(P, Q, n[odd], m);
      } else { // three pieces meet in it
        const P = [0, 1, 2].map(k => cross(c[k], c[(k + 1) % 3])), G = between(between(P[0], P[1], 0.5), P[2], 1 / 3);
        for (let k = 0; k < 3; k++) { put(n[k], c[k], P[k], G, c[k], G, P[(k + 2) % 3]); tear(P[k], G, n[k], n[(k + 1) % 3]); }
      }
    }
  }
  const out: Chunk[] = [];
  for (const c of cells) {
    yield;
    if (!(c.sum[3] > 1e-4)) continue;
    const at = new THREE.Vector3(c.sum[0], c.sum[1], c.sum[2]).divideScalar(c.sum[3]);
    const parts = [...c.mats].map(([slot, g]) => ({ slot, geo: geometry(g.pos, g.nor, g.uv, at) }));
    const size = Math.max(...parts.map(p => p.geo.boundingSphere!.center.length() + p.geo.boundingSphere!.radius));
    out.push({
      at, size, parts, inside: c.skin.pos.length ? geometry(c.skin.pos, c.skin.nor, c.skin.uv, at) : null,
      edge: c.edge.pos.length ? geometry(c.edge.pos, c.edge.nor, c.edge.uv, at) : null,
    });
  }
  return out;
}

/** cut a ship in one go */
export function breakShip(model: ShipModel, fine = true): Chunk[] {
  const g = cutShip(model, fine); for (;;) { const r = g.next(); if (r.done) return r.value; }
}

export function disposeChunks(chunks: Chunk[]) { for (const c of chunks) { for (const p of c.parts) p.geo.dispose(); c.inside?.dispose(); c.edge?.dispose(); } }
