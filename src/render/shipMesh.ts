import { disposeTree } from './dispose';
import { greeble } from './greeble';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SH, SHIPS } from './art/ships.js';
import type { ShipKind } from '../data/racers';

/** concept-art units -> world units */
export const K = 0.045;
type Poly = [number, number][];
interface Part { poly: Poly; depth: number; y: number }
/** an engine: art x, art y (toward the tail), nozzle size, and the nozzle's height (art units) */
type Engine = [number, number, number, number];
interface ShipShape { parts: Part[]; engines: Engine[]; engineColor: number; canopy: [number, number, number, number, number]; side: number }

const rect = (x: number, y: number, w: number, h: number): Poly => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const mirror = (p: Poly): Poly => p.map(([x, y]) => [-x, y] as [number, number]).reverse();

// Planforms match the polygons in the concept painter (docs/concept/concept/ships.js): the painted art is laid over
// the hulls from above, so every hull keeps its ship's footprint.
const SHAPES: Record<ShipKind, ShipShape> = {
  scrap: {
    parts: [
      { poly: [[0, -122], [20, -84], [28, 38], [22, 100], [-22, 100], [-28, 38], [-20, -84]], depth: 34, y: 0 },
      { poly: [[-24, -12], [-140, 38], [-152, 70], [-120, 72], [-26, 58]], depth: 9, y: 6 },
      { poly: [[24, -2], [96, 20], [102, 58], [26, 56]], depth: 9, y: 6 },
      { poly: rect(76, 22, 20, 50), depth: 20, y: 4 },
      { poly: rect(-20, 92, 40, 18), depth: 26, y: 2 },
    ],
    engines: [[0, 112, 1, 0], [86, 80, 0.5, 6]], engineColor: 0xff8a30, canopy: [0, -64, 11, 24, 0x46c2b0], side: 0x7a3c1a,
  },
  phantom: {
    parts: [
      { poly: [[0, -150], [9, -70], [16, 50], [12, 112], [-12, 112], [-16, 50], [-9, -70]], depth: 24, y: 0 },
      { poly: [[12, -4], [112, 88], [118, 104], [14, 70]], depth: 6, y: 6 },
      { poly: mirror([[12, -4], [112, 88], [118, 104], [14, 70]]), depth: 6, y: 6 },
      { poly: [[8, -56], [34, -34], [34, -28], [9, -38]], depth: 4, y: 10 },
      { poly: mirror([[8, -56], [34, -34], [34, -28], [9, -38]]), depth: 4, y: 10 },
    ],
    engines: [[-9, 118, 0.55, -1], [9, 118, 0.55, -1]], engineColor: 0xff4fd0, canopy: [0, -52, 7, 28, 0x9a4ad8], side: 0xa8287a,
  },
  hauler: {
    parts: [
      { poly: rect(-70, -96, 140, 210), depth: 46, y: 0 },
      { poly: [[-90, -92], [90, -92], [64, -136], [-64, -136]], depth: 26, y: 4 },
      { poly: rect(68, -46, 36, 140), depth: 36, y: 2 },
      { poly: rect(-104, -46, 36, 140), depth: 36, y: 2 },
    ],
    engines: [[-54, 122, 0.6, -4], [-19, 122, 0.6, -4], [19, 122, 0.6, -4], [54, 122, 0.6, -4]], engineColor: 0xff9a40, canopy: [0, -70, 30, 9, 0x40e0ff], side: 0x4a5428,
  },
  drone: {
    parts: [
      { poly: [[0, -116], [152, 72], [112, 86], [0, 52], [-112, 86], [-152, 72]], depth: 10, y: 0 },
      { poly: [[0, -100], [14, -20], [10, 50], [-10, 50], [-14, -20]], depth: 22, y: 0 },
    ],
    engines: [[0, 56, 0.95, -6]], engineColor: 0x3ff0ff, canopy: [0, -40, 8, 8, 0x3ff0ff], side: 0x16181f,
  },
};

const textureCache = new Map<ShipKind, HTMLCanvasElement>();

/** Paint the concept artwork (with patina) into a canvas. Also used for menu thumbnails. */
export function shipArt(kind: ShipKind, size = 512): HTMLCanvasElement {
  const key = kind; const cached = textureCache.get(key); if (cached && cached.width === size) return cached;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d')!;
  SH.noFx = true; SH.res = 1.8;
  x.translate(size / 2, size / 2); x.scale(size / 320, size / 320);
  SHIPS[({ scrap: 'scrap', phantom: 'phantom', hauler: 'hauler', drone: 'drone' } as const)[kind]].draw(x);
  SH.noFx = false; SH.res = 0;
  textureCache.set(key, c);
  return c;
}

// ------------------------------------------------------------------------------------------------ finale livery
/**
 * Circuit 10's championship livery, worn by everyone on the grid at the Veil Heart (and in its cut-scenes): twin
 * racing stripes nose to tail in the pilot's colour, edged in gold; a violet sheen rising from the tail (the Heart's
 * light); the race number in a roundel on each wing; the final's four-point star on the nose; gold engine metal.
 */
export interface Finale { color: string; number: number }

const GOLD = '#e8c25a', VEIL = '150, 80, 255';
/** where the marks go on each hull (art units): stripe offset and width, roundels [x, y, r], the nose star [y, r] */
const MARKS: Record<ShipKind, { stripe: [number, number]; nums: [number, number, number][]; star: [number, number] }> = {
  scrap: { stripe: [7, 5], nums: [[-84, 44, 15], [54, 30, 12]], star: [-102, 6] },
  phantom: { stripe: [4, 3], nums: [[-45, 56, 11], [45, 56, 11]], star: [-100, 4.5] },
  hauler: { stripe: [18, 9], nums: [[-86, 58, 13], [86, 58, 13]], star: [-114, 9] },
  drone: { stripe: [6, 4], nums: [[-78, 54, 13], [78, 54, 13]], star: [-80, 6] },
};

/** the hull art with the finale livery painted on (markings only where there is hull) */
function finaleArt(kind: ShipKind, f: Finale, size = 512): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d')!, m = MARKS[kind];
  x.drawImage(shipArt(kind, size), 0, 0);
  x.translate(size / 2, size / 2); x.scale(size / 320, size / 320);
  x.globalCompositeOperation = 'source-atop';
  const sheen = x.createLinearGradient(0, 130, 0, -10);
  sheen.addColorStop(0, `rgba(${VEIL}, 0.6)`); sheen.addColorStop(1, `rgba(${VEIL}, 0)`);
  x.fillStyle = sheen; x.fillRect(-160, -160, 320, 320);
  const [so, sw] = m.stripe;
  for (const s of [-1, 1]) {
    x.fillStyle = GOLD; x.fillRect(s * so - sw / 2 - 1.3, -160, sw + 2.6, 320);
    x.fillStyle = f.color; x.fillRect(s * so - sw / 2, -160, sw, 320);
  }
  const disc = (cx: number, cy: number, r: number, fill: string) => { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = fill; x.fill(); };
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const [nx, ny, r] of m.nums) {
    disc(nx, ny, r + 2.2, GOLD); disc(nx, ny, r, '#f4efe6');
    const t = String(f.number);
    x.font = `900 ${r * (t.length > 1 ? 1.15 : 1.4)}px "Segoe UI", system-ui, sans-serif`; x.fillStyle = '#15121c';
    x.fillText(t, nx, ny + r * 0.08);
  }
  const [sy, sr] = m.star;
  x.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = i % 2 ? sr * 0.38 : sr * 1.5; x.lineTo(Math.sin(a) * rr, sy - Math.cos(a) * rr); }
  x.closePath(); x.fillStyle = 'rgb(180, 108, 255)'; x.fill(); x.lineWidth = 1; x.strokeStyle = GOLD; x.stroke();
  return c;
}

// ------------------------------------------------------------------------------------------------ hull pieces
/**
 * What a piece is made of: `paint` wears the concept art on everything facing up or down (projected from above, so
 * the art lines up with the footprint) and the side colour on its flanks; the rest are plain.
 */
type Finish = 'paint' | 'metal' | 'dark' | 'glow';
interface Piece { geo: THREE.BufferGeometry; finish: Finish }

/** a cross-section of a fuselage: art y along the hull, half-width, height above and depth below its centre line */
interface Station { y: number; w: number; top: number; bot: number; dy?: number }

/** a fuselage swept through superelliptic sections from the nose back, capped at both ends */
function loft(st: Station[], n = 2.6, seg = 32): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], e = 2 / n;
  for (const s of st) for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    const x = s.w * Math.sign(c) * Math.pow(Math.abs(c), e), y = (sn >= 0 ? s.top : s.bot) * Math.sign(sn) * Math.pow(Math.abs(sn), e);
    pos.push(x * K, (y + (s.dy ?? 0)) * K, s.y * K);
  }
  for (let j = 0; j < st.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + (i + 1) % seg, c = a + seg, d = b + seg;
    idx.push(a, b, c, b, d, c);
  }
  const nose = pos.length / 3, f = st[0], l = st[st.length - 1];
  pos.push(0, (f.dy ?? 0) * K, (f.y - 1.5) * K);
  const tail = pos.length / 3;
  pos.push(0, (l.dy ?? 0) * K, l.y * K);
  const last = (st.length - 1) * seg;
  for (let i = 0; i < seg; i++) { idx.push(nose, (i + 1) % seg, i); idx.push(tail, last + i, last + (i + 1) % seg); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/**
 * A wing or fin from its planform, `t` art units thick at the root (art x `rootX`), thinning to `tip` of that at the
 * far edge, set `y` above the centre line and lifted `dihedral` per unit outward.
 */
function wing(poly: Poly, t: number, y: number, rootX: number, tip = 0.4, dihedral = 0): THREE.BufferGeometry {
  const s = new THREE.Shape(poly.map(([x, yy]) => new THREE.Vector2(x * K, -yy * K)));
  const g = new THREE.ExtrudeGeometry(s, { depth: t * K, bevelEnabled: true, bevelThickness: t * K * 0.35, bevelSize: Math.min(t * K * 0.5, 0.12), bevelSegments: 2, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); g.translate(0, -t * K / 2, 0);
  const p = g.attributes.position; let span = 1e-6;
  for (let i = 0; i < p.count; i++) span = Math.max(span, Math.abs(p.getX(i) - rootX * K));
  for (let i = 0; i < p.count; i++) {
    const d = Math.abs(p.getX(i) - rootX * K) / span;
    p.setY(i, p.getY(i) * (1 - (1 - tip) * d) + y * K + d * span * dihedral);
  }
  g.computeVertexNormals(); return g;
}

/** a fin standing up from the hull: its profile in (art y along the hull, art height), `t` thick, canted `cant` radians outward */
function fin(profile: Poly, t: number, x: number, base: number, cant = 0): THREE.BufferGeometry {
  const s = new THREE.Shape(profile.map(([y, h]) => new THREE.Vector2(y * K, h * K)));
  const g = new THREE.ExtrudeGeometry(s, { depth: t * K, bevelEnabled: true, bevelThickness: t * K * 0.3, bevelSize: t * K * 0.3, bevelSegments: 1 });
  g.translate(0, 0, -t * K / 2); g.rotateY(-Math.PI / 2); g.rotateZ(-cant); g.translate(x * K, base * K, 0);
  g.computeVertexNormals(); return g;
}

/** a cylinder along the hull (art units): centre x, height, from y0 to y1, radius at each end */
function tube(x: number, h: number, y0: number, y1: number, r0: number, r1 = r0, seg = 18, open = false): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r0 * K, r1 * K, (y1 - y0) * K, seg, 1, open);
  g.rotateX(Math.PI / 2); g.translate(x * K, h * K, ((y0 + y1) / 2) * K); return g;
}
/** an upright cylinder (art units): centre x, height, y; radius and how tall */
const drum = (x: number, h: number, y: number, r: number, tall: number) => new THREE.CylinderGeometry(r * K, r * K, tall * K, 20).translate(x * K, h * K, y * K);
/** a box with rounded edges (art units): centre, size, corner radius */
function block(x: number, h: number, y: number, w: number, ht: number, d: number, r = 5): THREE.BufferGeometry {
  return new RoundedBoxGeometry(w * K, ht * K, d * K, 3, r * K).translate(x * K, h * K, y * K);
}
/** a thin glowing rod from a to b (world units) */
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6, 1).rotateX(Math.PI / 2);
  return g.applyMatrix4(new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0))).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** the Echo Drone's hull: a faceted pyramid on its delta, a thin skirt round the edge, a flat belly */
function pyramid(outline: Poly, apex: [number, number, number], edge: number, belly: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const P = (x: number, h: number, y: number) => pos.push(x * K, h * K, y * K);
  const n = outline.length, [ax, ah, ay] = apex;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = outline[i], [x1, y1] = outline[(i + 1) % n];
    P(ax, ah, ay); P(x1, edge, y1); P(x0, edge, y0); // a face, apex to the edge
    P(x0, edge, y0); P(x1, edge, y1); P(x1, belly, y1); // the skirt
    P(x0, edge, y0); P(x1, belly, y1); P(x0, belly, y0);
  }
  const tri = THREE.ShapeUtils.triangulateShape(outline.map(([x, y]) => new THREE.Vector2(x, y)), []);
  for (const [a, b, c] of tri) { const A = outline[a], B = outline[b], C = outline[c]; P(A[0], belly, A[1]); P(B[0], belly, B[1]); P(C[0], belly, C[1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // wind every face outward: check each against the middle of the hull
  const p = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3(), nrm = new THREE.Vector3(), e1 = new THREE.Vector3();
  const centre = new THREE.Vector3(ax * K, ((ah + belly) / 2) * K, ay * K);
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    nrm.crossVectors(e1.subVectors(b, a), m.subVectors(c, a));
    m.copy(a).add(b).add(c).divideScalar(3).sub(centre);
    if (nrm.dot(m) < 0) { p.setXYZ(i + 1, c.x, c.y, c.z); p.setXYZ(i + 2, b.x, b.y, b.z); }
  }
  g.computeVertexNormals(); return g;
}

/** how high the Echo Drone's pyramid rises (art units), and the height of its front ridge at art y */
const DRONE_APEX = 50, droneRidge = (y: number) => -3 + (DRONE_APEX + 3) * (y + 116) / 112;

/** every piece of a ship's hull, built once per kind and shared by every ship of that kind */
const pieceCache = new Map<ShipKind, Piece[]>();
function pieces(kind: ShipKind): Piece[] {
  const hit = pieceCache.get(kind); if (hit) return hit;
  const out: Piece[] = [], add = (geo: THREE.BufferGeometry, finish: Finish = 'paint') => out.push({ geo, finish });
  switch (kind) {
    case 'scrap': { // a stubby patched fuselage, one long wing and one short one carrying a side engine pod
      add(loft([{ y: -124, w: 1.5, top: 1.5, bot: 1.5 }, { y: -106, w: 10, top: 7, bot: 6 }, { y: -86, w: 17, top: 12, bot: 10 }, { y: -58, w: 23, top: 16, bot: 13 },
        { y: -18, w: 28, top: 19, bot: 15 }, { y: 36, w: 28, top: 18, bot: 15 }, { y: 78, w: 25, top: 15, bot: 13 }, { y: 100, w: 21, top: 13, bot: 12 }], 2.5));
      add(wing([[-24, -12], [-140, 38], [-152, 70], [-120, 72], [-26, 58]], 8, -2, -24, 0.45, 0.07));
      add(wing([[24, -2], [96, 20], [102, 58], [26, 56]], 8, -2, 24, 0.55, 0.07));
      add(tube(86, 6, 14, 74, 11, 12)); // the side pod: a salvaged engine bolted to the wing
      add(tube(86, 6, 8, 14, 7, 11), 'metal'); add(tube(86, 6, 4, 9, 8.5, 8.5, 18, true), 'dark'); // its intake
      for (const y of [28, 44, 60]) add(tube(86, 6, y, y + 3, 12.8), 'metal'); // hoops clamping it on
      add(block(0, 16, -18, 16, 10, 34, 4)); // the scoop behind the canopy
      add(tube(0, 0, 94, 104, 17, 19), 'metal'); // the main engine's mount
      add(fin([[56, 0], [96, 0], [104, 22], [88, 22]], 3, 0, 12)); // a stub of a tail fin
      break;
    }
    case 'phantom': { // a needle: a long nose, swept wings set low, canards, twin canted fins over twin engines
      add(loft([{ y: -152, w: 0.6, top: 0.6, bot: 0.6 }, { y: -122, w: 4.5, top: 4.5, bot: 4 }, { y: -86, w: 8, top: 8, bot: 6.5 }, { y: -50, w: 11, top: 11, bot: 8 },
        { y: -10, w: 14, top: 12, bot: 9 }, { y: 40, w: 16, top: 11, bot: 9 }, { y: 86, w: 15, top: 10, bot: 9 }, { y: 110, w: 14, top: 9, bot: 8 }], 2.3));
      for (const s of [1, -1]) {
        const p: Poly = [[12, -4], [112, 88], [118, 104], [14, 70]];
        add(wing(s > 0 ? p : mirror(p), 4.5, -3, s * 12, 0.3, -0.03));
        const c: Poly = [[8, -56], [34, -34], [34, -28], [9, -38]];
        add(wing(s > 0 ? c : mirror(c), 3, 2, s * 8, 0.4, 0.05));
        add(fin([[60, 0], [108, 0], [118, 32], [100, 32]], 2.5, s * 10, 6, s * 0.38));
        add(tube(s * 9, -1, 80, 116, 9, 11), 'metal'); // the engine nacelles
      }
      break;
    }
    case 'hauler': { // an armoured box: a raised deck, side pods, a sloped plow out front
      add(block(0, 0, 9, 140, 46, 210, 7));
      add(block(0, 27, -4, 112, 10, 150, 4));
      for (const s of [1, -1]) add(block(s * 86, -3, 24, 36, 36, 140, 6));
      const plow = wing([[-90, -92], [90, -92], [64, -136], [-64, -136]], 26, 2, 0, 1, 0), p = plow.attributes.position;
      for (let i = 0; i < p.count; i++) { const z = p.getZ(i) / K; if (z < -92 && p.getY(i) > 2 * K) p.setY(i, p.getY(i) - (-92 - z) * 0.3 * K); } // its top slopes down to the blade
      plow.computeVertexNormals(); add(plow);
      add(drum(0, 33, 0, 15, 4), 'metal'); add(drum(0, 34, 0, 9, 4), 'dark'); // the hatch
      add(block(0, -2, 112, 132, 30, 10, 3), 'dark'); // the engine plate
      break;
    }
    case 'drone': { // a black pyramid on its delta wing, its edges lit
      const outline: Poly = [[0, -116], [-152, 72], [-112, 86], [0, 52], [112, 86], [152, 72]], apex = new THREE.Vector3(0, DRONE_APEX * K, -4 * K);
      add(pyramid(outline, [0, DRONE_APEX, -4], -3, -9));
      for (let i = 0; i < outline.length; i++) { // the lit edge, all the way round
        const [x0, y0] = outline[i], [x1, y1] = outline[(i + 1) % outline.length];
        add(rod(new THREE.Vector3(x0 * K, -3 * K, y0 * K), new THREE.Vector3(x1 * K, -3 * K, y1 * K), 0.028), 'glow');
      }
      for (const [x, y] of [[0, -116], [0, 52], [152, 72], [-152, 72]]) add(rod(new THREE.Vector3(x * K, -3 * K, y * K), apex, 0.02), 'glow'); // and up the ridges
      add(drum(0, droneRidge(-40) - 1, -40, 12, 2), 'dark'); // the eye's socket
      break;
    }
  }
  for (const p of out) if (p.finish === 'paint') p.geo = skin(p.geo);
  pieceCache.set(kind, out);
  return out;
}

/**
 * Split a painted piece into the faces that wear the art (facing up or down: projected from above, the way the art
 * was drawn) and its flanks (the side colour), as two material groups.
 */
function skin(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  const P = g.attributes.position, N = g.attributes.normal, tris = P.count / 3;
  const top: number[] = [], side: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let t = 0; t < tris; t++) {
    a.fromBufferAttribute(P, t * 3); b.fromBufferAttribute(P, t * 3 + 1); c.fromBufferAttribute(P, t * 3 + 2);
    n.crossVectors(b.sub(a), c.sub(a)).normalize();
    (Math.abs(n.y) > 0.5 ? top : side).push(t);
  }
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], span = 320 * K;
  for (const t of [...top, ...side]) for (let k = 0; k < 3; k++) {
    const i = t * 3 + k, x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    pos.push(x, y, z); nor.push(N.getX(i), N.getY(i), N.getZ(i));
    uv.push(x / span + 0.5, 0.5 - z / span);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.addGroup(0, top.length * 3, 0); out.addGroup(top.length * 3, side.length * 3, 1);
  return out;
}

export interface ShipModel {
  group: THREE.Group; flames: THREE.Mesh[]; glows: THREE.Sprite[]; baseFlame: number[]; engineColor: THREE.Color;
  kind: ShipKind;
  /** where each engine's flame starts, in the ship's own space (the exhaust effects come out here: render/exhaust.ts) */
  nozzles: THREE.Vector3[];
  /** the wing tips, port then starboard, in the ship's own space */
  tips: [THREE.Vector3, THREE.Vector3];
  /** the painted hull, for scorching as it takes damage; the lit trim, brighter on boost */
  paint: THREE.MeshStandardMaterial[]; lit: THREE.MeshBasicMaterial;
}

/**
 * `livery`: a colour to paint over the stock art (your campaign ship, so it stands apart from the legend's).
 * `finale`: Circuit 10's championship livery on top (see Finale).
 */
export function buildShip(kind: ShipKind, glowTex: THREE.Texture, env: THREE.Texture | null, livery?: string, finale?: Finale): ShipModel {
  const shape = SHAPES[kind];
  const tex = new THREE.CanvasTexture(finale ? finaleArt(kind, finale) : shipArt(kind));
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.35, envMap: env, envMapIntensity: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 });
  const side = new THREE.MeshStandardMaterial({ color: shape.side, roughness: 0.6, metalness: 0.45, envMap: env, envMapIntensity: 0.5 });
  const metal = new THREE.MeshStandardMaterial({ color: kind === 'drone' ? 0x22252e : 0x5a5c62, roughness: 0.4, metalness: 0.8, envMap: env, envMapIntensity: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.7, metalness: 0.5, envMap: env, envMapIntensity: 0.3 });
  const color = new THREE.Color(shape.engineColor);
  const lit = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.1), toneMapped: false });
  if (livery) {
    const lc = new THREE.Color(livery);
    top.color.set(0xffffff).lerp(lc, 0.45);
    side.color.copy(lc).multiplyScalar(0.45); side.emissive.copy(lc); side.emissiveIntensity = 0.35;
  }
  if (finale) {
    metal.color.set(0xc9a24a); metal.metalness = 0.95; metal.roughness = 0.3; // championship gold
    if (!livery) { side.emissive.set(finale.color); side.emissiveIntensity = 0.2; }
  }
  const group = new THREE.Group();
  const hull = new THREE.Group(); group.add(hull);
  const finishes: Record<Finish, THREE.Material | THREE.Material[]> = { paint: [top, side], metal, dark, glow: lit };
  for (const p of pieces(kind)) {
    const m = new THREE.Mesh(p.geo, finishes[p.finish]);
    if (p.finish === 'glow') m.userData.noGreeble = true;
    hull.add(m);
  }
  // the canopy: a glass bubble (the Hauler's is a lit display panel, the Drone's an eye)
  const [cx, cy, rx, ry, col] = shape.canopy;
  const glass = new THREE.MeshStandardMaterial({ color: col, roughness: 0.08, metalness: 0.1, envMap: env, envMapIntensity: 1.4, emissive: col, emissiveIntensity: kind === 'drone' ? 2.5 : 0.35, transparent: kind !== 'drone', opacity: 0.92 });
  if (kind === 'hauler') {
    const panel = new THREE.Mesh(new RoundedBoxGeometry(rx * 2 * K, 2 * K, ry * 2 * K, 2, 0.5 * K), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.3), toneMapped: false }));
    panel.position.set(cx * K, 32.5 * K, cy * K); hull.add(panel);
  } else if (kind === 'drone') {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), glass);
    eye.scale.set(rx * K, rx * K * 0.7, ry * K); eye.position.set(cx * K, (droneRidge(cy) + 1) * K, cy * K); hull.add(eye);
    // the under-glow: a lit disc on the belly and a halo below it
    const disc = new THREE.Mesh(new THREE.CircleGeometry(30 * K, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.4), toneMapped: false, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    disc.position.set(0, -9.3 * K, 18 * K); hull.add(disc);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 }));
    halo.position.set(0, -14 * K, 18 * K); halo.scale.set(5, 2.2, 1); group.add(halo);
  } else {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass);
    dome.scale.set(rx * K, (kind === 'scrap' ? 11 : 9) * K, ry * K); dome.position.set(cx * K, (kind === 'scrap' ? 14 : 9) * K, cy * K); hull.add(dome);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 28).rotateX(Math.PI / 2), metal);
    rim.scale.set(rx * K, 1, ry * K); rim.position.copy(dome.position); hull.add(rim);
  }
  // machinery: a little on top, more on the belly, in the hull's own metal
  const seed = { scrap: 3, phantom: 5, hauler: 7, drone: 11 }[kind];
  hull.add(greeble(hull, { count: kind === 'hauler' ? 16 : kind === 'drone' ? 0 : 6, size: 0.3, seed, lights: 0.15, facing: new THREE.Vector3(0, 1, 0), minDot: 0.85, color: new THREE.Color(shape.side).multiplyScalar(0.75).getHex() }));
  hull.add(greeble(hull, { count: kind === 'hauler' ? 40 : 24, size: 0.4, seed: seed + 1, lights: 0.15, facing: new THREE.Vector3(0, -1, 0), minDot: 0.6, color: 0x3a3c44 }));
  // navigation lights at the tips: red to port, green to starboard, white on the tail
  let minX = Infinity, maxX = -Infinity, tipL = 0, tipR = 0, tail = 0;
  for (const p of shape.parts) for (const [x, y] of p.poly) { if (x < minX) { minX = x; tipL = y; } if (x > maxX) { maxX = x; tipR = y; } tail = Math.max(tail, y); }
  for (const [x, y, c] of [[minX, tipL, 0xff3030], [maxX, tipR, 0x30ff70], [0, tail, 0xffffff]] as const) {
    const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    n.position.set(x * K, 0.3, y * K); n.scale.setScalar(0.9); group.add(n);
  }
  // unit cone: base at z=0, tip at z=+1 (points backwards)
  const flameGeo = new THREE.ConeGeometry(0.8, 1, 14, 1, true); flameGeo.rotateX(Math.PI / 2); flameGeo.translate(0, 0, 0.5);
  const flames: THREE.Mesh[] = [], glows: THREE.Sprite[] = [], baseFlame: number[] = [], nozzles: THREE.Vector3[] = [];
  // a white-hot core inside each flame (it scales with the flame), and the Phantom's shock diamonds down its length
  const coreMat = new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(0xffffff), 0.7), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 });
  const diamond = new THREE.SpriteMaterial({ map: glowTex, color: color.clone().lerp(new THREE.Color(0xffffff), 0.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 });
  for (const [ex, ey, sz, eh] of shape.engines) {
    const y = eh * K;
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(sz * 0.9, sz * 1.1, 1.2, 14, 1, true), metal);
    nozzle.rotation.x = Math.PI / 2; nozzle.position.set(ex * K, y, ey * K); hull.add(nozzle);
    if (kind === 'drone') nozzle.scale.y = 0.4; // one flush vent under the tail, not a can
    // the nozzle's lip and its glowing throat
    const lip = new THREE.Mesh(new THREE.TorusGeometry(sz * 1.05, sz * 0.14, 6, 16), dark); lip.position.set(ex * K, y, ey * K + 0.6); hull.add(lip);
    const throat = new THREE.Mesh(new THREE.CircleGeometry(sz * 0.85, 16), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2.4), toneMapped: false }));
    throat.position.set(ex * K, y, ey * K + 0.35); hull.add(throat);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.position.set(ex * K, y, ey * K + 0.4); glow.scale.setScalar(sz * (kind === 'drone' ? 6 : 4)); group.add(glow); glows.push(glow);
    const flame = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(0xffffff), 0.3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.75 }));
    flame.position.set(ex * K, y, ey * K + 0.5); flame.scale.set(sz, sz, 1); group.add(flame); flames.push(flame); baseFlame.push(sz);
    const core = new THREE.Mesh(flameGeo, coreMat); core.scale.set(0.42, 0.42, 0.55); flame.add(core);
    if (kind === 'phantom') for (const z of [0.22, 0.42, 0.62]) { const d = new THREE.Sprite(diamond); d.position.z = z; d.scale.setScalar(0.9 - z * 0.6); flame.add(d); }
    nozzles.push(new THREE.Vector3(ex * K, y, ey * K + 0.5));
  }
  group.userData.engine = { kind: 'small', ref: 6 };
  const tips: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(minX * K, 0.3, tipL * K), new THREE.Vector3(maxX * K, 0.3, tipR * K)];
  return { group, flames, glows, baseFlame, engineColor: color, kind, nozzles, tips, paint: [top, side], lit };
}

/** Free a ship's GPU resources. Textures shared between ships (glow sprite, environment map) are left alone. */
export function disposeShip(model: ShipModel, shared: (THREE.Texture | null)[]) { disposeTree(model.group, shared); }
