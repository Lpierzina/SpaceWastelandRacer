import { disposeTree } from './dispose';
import { greeble } from './greeble';
import { lensFade } from './lens';
import * as THREE from 'three';
import { SH, SHIPS } from './art/ships.js';
import type { ShipKind } from '../data/racers';
import { K, at, rect, mirror, loft, wing, fin, tube, drum, block, rod, pyramid, skin, mergeAll, type Poly } from './shipParts';
import { shipDetail, DRONE_OUTLINE, DRONE_APEX, droneRidge, type DMat, type Engine } from './shipDetail';
import { sideArt } from './shipSideArt';
import { flameScale, upgradeParts, type Fresh } from './shipUpgrades';
import { marksFitted, type Marks } from '../data/parts';

/** concept-art units -> world units */
export { K };
interface Part { poly: Poly; depth: number; y: number }
interface ShipShape { parts: Part[]; engines: Engine[]; engineColor: number; canopy: [number, number, number, number, number]; side: number }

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
    engines: [[-10, 118, 0.55, -1], [10, 118, 0.55, -1]], engineColor: 0xff4fd0, canopy: [0, -52, 7, 28, 0x9a4ad8], side: 0xa8287a,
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
    // three ion jets in the fairing under the tail
    engines: [[-17, 60, 0.4, -9.5], [0, 60, 0.5, -9.5], [17, 60, 0.4, -9.5]], engineColor: 0x3ff0ff, canopy: [0, -40, 8, 8, 0x3ff0ff], side: 0x16181f,
  },
  bomber: {
    parts: [
      { poly: [[0, -114], [27, -86], [33, -46], [33, 34], [22, 90], [-22, 90], [-33, 34], [-33, -46], [-27, -86]], depth: 48, y: 2 },
      { poly: [[28, -24], [118, 4], [130, 46], [28, 50]], depth: 10, y: 0 },
      { poly: mirror([[28, -24], [118, 4], [130, 46], [28, 50]]), depth: 10, y: 0 },
      { poly: rect(45, -40, 30, 138), depth: 30, y: 2 },
      { poly: rect(-75, -40, 30, 138), depth: 30, y: 2 },
    ],
    engines: [[-60, 106, 0.72, 2], [60, 106, 0.72, 2]], engineColor: 0xff7a2a, canopy: [0, -65, 16, 17, 0xffa838], side: 0x8a2416,
  },
  junky: {
    parts: [
      { poly: [[0, -152], [9, -90], [18, -8], [28, 66], [28, 108], [-28, 108], [-28, 66], [-18, -8], [-9, -90]], depth: 44, y: 0 },
      { poly: [[22, 26], [82, 80], [88, 104], [26, 100]], depth: 5, y: -6 },
      { poly: mirror([[22, 26], [82, 80], [88, 104], [26, 100]]), depth: 5, y: -6 },
      { poly: rect(-100, 88, 200, 26), depth: 5, y: 46 },
    ],
    engines: [[0, 118, 1.3, 0]], engineColor: 0xa8ff3a, canopy: [0, -34, 9, 19, 0xff8a20], side: 0x5a20b8,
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
  SHIPS[kind].draw(x);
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
  bomber: { stripe: [17, 8], nums: [[-101, 22, 14], [101, 22, 14]], star: [-94, 7] },
  junky: { stripe: [5, 3.4], nums: [[-60, 84, 11], [60, 84, 11]], star: [-96, 5] },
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
 * the art lines up with the footprint) and the flank art on its sides; the rest are plain.
 */
type Finish = 'paint' | 'metal' | 'dark' | 'glow';
export interface Piece { geo: THREE.BufferGeometry; finish: Finish }

/** every piece of a ship's hull, built once per kind and shared by every ship of that kind */
const pieceCache = new Map<ShipKind, Piece[]>();
export function pieces(kind: ShipKind): Piece[] {
  const hit = pieceCache.get(kind); if (hit) return hit;
  const out: Piece[] = [], add = (geo: THREE.BufferGeometry, finish: Finish = 'paint') => out.push({ geo, finish });
  switch (kind) {
    case 'scrap': { // a stubby patched fuselage, one long wing and one short one carrying a side engine pod
      add(loft([{ y: -124, w: 1.5, top: 1.5, bot: 1.5 }, { y: -106, w: 10, top: 7, bot: 6 }, { y: -86, w: 17, top: 12, bot: 10 }, { y: -58, w: 23, top: 16, bot: 13 },
        { y: -18, w: 28, top: 19, bot: 15 }, { y: 36, w: 28, top: 18, bot: 15 }, { y: 78, w: 25, top: 15, bot: 13 }, { y: 100, w: 21, top: 13, bot: 12 }], 2.5));
      add(wing([[-24, -12], [-140, 38], [-152, 70], [-120, 72], [-26, 58]], 8, -2, -24, 0.45, 0.07));
      add(wing([[24, -2], [96, 20], [102, 58], [26, 56]], 8, -2, 24, 0.55, 0.07));
      add(tube(86, 6, 14, 74, 11, 12)); // the side pod: a mining tug's coolant pod, bolted to the wing
      add(tube(86, 6, 8, 14, 7, 11), 'metal'); add(tube(86, 6, 4, 9, 8.5, 8.5, 18, true), 'dark'); // its intake
      for (const y of [28, 44, 60]) add(tube(86, 6, y, y + 3, 12.8), 'metal'); // hoops clamping it on
      add(block(0, 16, -18, 16, 10, 34, 4)); // the scoop behind the canopy
      add(tube(0, 0, 94, 104, 17, 19), 'metal'); // the main engine's mount
      add(fin([[56, 0], [96, 0], [104, 22], [88, 22]], 3, 0, 12)); // a stub of a tail fin
      break;
    }
    case 'phantom': { // a needle: a long nose, swept wings set low, twin canted fins over twin engines (its canards move: shipDetail.ts)
      add(loft([{ y: -152, w: 0.6, top: 0.6, bot: 0.6 }, { y: -122, w: 4.5, top: 4.5, bot: 4 }, { y: -86, w: 8, top: 8, bot: 6.5 }, { y: -50, w: 11, top: 11, bot: 8 },
        { y: -10, w: 14, top: 12, bot: 9 }, { y: 40, w: 16, top: 11, bot: 9 }, { y: 86, w: 15, top: 10, bot: 9 }, { y: 110, w: 14, top: 9, bot: 8 }], 2.3));
      for (const s of [1, -1]) {
        const p: Poly = [[12, -4], [112, 88], [118, 104], [14, 70]];
        add(wing(s > 0 ? p : mirror(p), 4.5, -3, s * 12, 0.3, -0.03));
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
      const outline = DRONE_OUTLINE, apex = at(...DRONE_APEX);
      add(pyramid(outline, DRONE_APEX, -3, -9));
      for (let i = 0; i < outline.length; i++) { // the lit edge, all the way round
        const [x0, y0] = outline[i], [x1, y1] = outline[(i + 1) % outline.length];
        add(rod(at(x0, -3, y0), at(x1, -3, y1), 0.028), 'glow');
      }
      for (const [x, y] of [[0, -116], [0, 52], [152, 72], [-152, 72]]) add(rod(at(x, -3, y), apex, 0.02), 'glow'); // and up the ridges
      break;
    }
    case 'bomber': { // a fat barrel between two engine booms, on one thick stub of a wing (its rocks and charges: shipDetail.ts)
      add(loft([{ y: -114, w: 9, top: 8, bot: 8 }, { y: -106, w: 17, top: 15, bot: 14 }, { y: -88, w: 26, top: 22, bot: 19 }, { y: -48, w: 33, top: 27, bot: 22 },
        { y: 4, w: 34, top: 28, bot: 22 }, { y: 40, w: 32, top: 25, bot: 20 }, { y: 76, w: 27, top: 19, bot: 16 }, { y: 90, w: 22, top: 15, bot: 12 }], 2.5));
      for (const s of [1, -1]) {
        const p: Poly = [[28, -24], [118, 4], [130, 46], [28, 50]];
        add(wing(s > 0 ? p : mirror(p), 12, 0, s * 28, 0.6, 0.02));
        add(loft([{ y: -44, w: 11, top: 11, bot: 11 }, { y: -36, w: 15, top: 15, bot: 15 }, { y: 60, w: 16, top: 16, bot: 16 }, { y: 98, w: 14, top: 14, bot: 14 }].map(q => ({ ...q, dy: 2 })), 2).translate(s * 60 * K, 0, 0));
        add(tube(s * 60, 2, -47, -38, 9, 11, 18, true), 'dark'); add(tube(s * 60, 2, 90, 100, 14.6, 15.4), 'metal'); // the intake, the bell's mount
        add(fin([[58, 0], [98, 0], [114, 34], [92, 34]], 4, s * 60, 15, s * 0.16));
      }
      add(wing([[-62, 82], [62, 82], [58, 102], [-58, 102]], 5, 14, 0, 1, 0)); // the tailplane, over the drop cage
      break;
    }
    case 'junky': { // a needle with a front wing, swelling into one great engine, and a rear wing on struts over it
      add(loft([{ y: -152, w: 1.4, top: 1.4, bot: 1.4 }, { y: -130, w: 5, top: 4.5, bot: 3.5 }, { y: -90, w: 9, top: 7.5, bot: 6 }, { y: -46, w: 13, top: 12, bot: 9 },
        { y: -8, w: 18, top: 16, bot: 12 }, { y: 30, w: 24, top: 20, bot: 17 }, { y: 62, w: 27, top: 24, bot: 22 }, { y: 74, w: 27, top: 25, bot: 23 }], 2.2));
      add(tube(0, 0, 72, 104, 27, 28, 28), 'metal'); add(tube(0, 0, 102, 110, 24, 25, 28), 'dark'); // the engine
      add(wing([[-48, -120], [48, -120], [52, -102], [-52, -102]], 3, -5, 0, 0.8, 0)); // the front wing, and its end plates
      add(wing([[-100, 88], [100, 88], [100, 106], [-100, 106]], 4.5, 47, 0, 0.9, 0)); // the rear wing (its flap moves: shipDetail.ts)
      for (const s of [1, -1]) {
        const p: Poly = [[22, 26], [82, 80], [88, 104], [26, 100]];
        add(wing(s > 0 ? p : mirror(p), 6, -6, s * 22, 0.35, -0.04));
        add(fin([[-125, 0], [-100, 0], [-99, 14], [-119, 14]], 2, s * 50, -9));
        add(fin([[80, -14], [116, -14], [118, 12], [84, 10]], 2.6, s * 100, 47)); // the rear wing's end plates
      }
      break;
    }
  }
  for (const p of out) if (p.finish === 'paint') p.geo = skin(p.geo);
  pieceCache.set(kind, out);
  return out;
}
/** a glass canopy: how tall its dome is, and the height it sits at (art units); the Hauler and the Drone have none */
const CANOPY: Partial<Record<ShipKind, [number, number]>> = { scrap: [11, 14], phantom: [9, 9], bomber: [15, 21], junky: [10, 11.5] };
/** a hull's engines (art units), for the tests */
export const shipEngines = (kind: ShipKind): Engine[] => SHAPES[kind].engines;

// ------------------------------------------------------------------------------------------------ materials
/** the lacquer on the bodywork fitted in the Garage, chosen to go with each hull's own paint */
const SHELL: Record<ShipKind, number> = { scrap: 0xd8601c, phantom: 0xcfc2da, hauler: 0x76863c, drone: 0x141925, bomber: 0xc62f1c, junky: 0x6a22d6 };
let heatCanvas: [HTMLCanvasElement, HTMLCanvasElement] | null = null;
/**
 * An engine bell's heat: along it (v: 0 at the throat, 1 at the mouth) steel blued and purpled where it runs
 * hottest, then straw and bronze, then bare steel sooted at the lip; and the glow at the throat, which rises with
 * the throttle (render/shipRig.ts).
 */
function heatMaps(): [HTMLCanvasElement, HTMLCanvasElement] {
  if (heatCanvas) return heatCanvas;
  const make = (stops: [number, string][]) => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128; const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 128, 0, 0); for (const [t, col] of stops) g.addColorStop(t, col); // canvas bottom = v 0
    x.fillStyle = g; x.fillRect(0, 0, 4, 128); return c;
  };
  heatCanvas = [
    make([[0, '#27346e'], [0.14, '#4c3a86'], [0.3, '#8a5a6a'], [0.45, '#c09a5a'], [0.62, '#9a9690'], [0.9, '#6e6c6a'], [1, '#3a3634']]),
    make([[0, '#ff8a3a'], [0.12, '#c04010'], [0.3, '#300800'], [0.45, '#000000'], [1, '#000000']]),
  ];
  return heatCanvas;
}
/** one texture per canvas: the art canvases are cached (every hull of a kind has the same top art, rivals in the same
 *  colours the same flanks, every ship the same heat maps), so the GPU holds each once, not once per ship. Disposing a
 *  ship frees the texture; the next ship drawn with it uploads it again. */
const texOf = new WeakMap<HTMLCanvasElement, THREE.CanvasTexture>();
const canvasTex = (c: HTMLCanvasElement) => {
  let t = texOf.get(c);
  if (!t) { t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; texOf.set(c, t); }
  return t;
};

// ------------------------------------------------------------------------------------------------ the near detail
/** how close (world units, at a 60 degree view) a ship's fine detail draws, by graphics quality */
let reach = 55;
/** the machinery that keeps drawing at any distance (the rest stops at four times the reach) */
const SHAPE_MATS = new Set<DMat>(['heat', 'paint', 'glass', 'lit']);
export function setShipDetail(q: 'low' | 'medium' | 'high' | 'ultra') { reach = q === 'low' ? 22 : q === 'medium' ? 38 : q === 'ultra' ? 90 : 55; }
const _ca = new THREE.Vector3(), _cb = new THREE.Vector3();
/** shows its detail only near the camera (within `mult` times the reach), allowing for the ship's scale and the camera's zoom */
class NearDetail extends THREE.LOD {
  constructor(private mult = 1) { super(); }
  override update(camera: THREE.Camera) {
    const lv = this.levels[0]; if (!lv) return;
    _ca.setFromMatrixPosition(camera.matrixWorld); _cb.setFromMatrixPosition(this.matrixWorld);
    const pc = camera as THREE.PerspectiveCamera;
    const k = pc.isPerspectiveCamera ? Math.tan(THREE.MathUtils.degToRad(pc.fov) / 2) / Math.tan(Math.PI / 6) / (pc.zoom || 1) : 1;
    const near = _ca.distanceTo(_cb) * k / Math.max(1e-6, this.matrixWorld.getMaxScaleOnAxis()) < reach * this.mult;
    lv.object.visible = near; if (this.levels[1]) this.levels[1].object.visible = !near; // (a stand-in for far off, if it has one)
  }
}

// ------------------------------------------------------------------------------------------------ the ship
/** a control surface as built: its hinge (a pivot to turn), the hinge's axis, how it answers roll, pitch and yaw */
export interface Surface { pivot: THREE.Object3D; axis: THREE.Vector3; gain: [number, number, number]; max: number; cur: number }
export interface ShipModel {
  group: THREE.Group; flames: THREE.Mesh[]; glows: THREE.Sprite[]; baseFlame: number[]; engineColor: THREE.Color;
  kind: ShipKind;
  /** where each engine's flame starts, in the ship's own space (the exhaust effects come out here: render/exhaust.ts) */
  nozzles: THREE.Vector3[];
  /** the wing tips, port then starboard, in the ship's own space */
  tips: [THREE.Vector3, THREE.Vector3];
  /** the painted hull, for scorching as it takes damage; the lit trim, brighter on boost */
  paint: THREE.MeshStandardMaterial[]; lit: THREE.MeshBasicMaterial;
  /** the hull itself (inside `group`): it shakes with the engines (render/shipRig.ts) */
  hull: THREE.Group;
  surfaces: Surface[];
  spinners: { obj: THREE.Object3D; axis: THREE.Vector3; rate: number }[];
  /** the engine bells' heat (glows with the throttle) and the throats deep inside them */
  heat: THREE.MeshStandardMaterial; throat: THREE.MeshBasicMaterial; throatBase: THREE.Color;
  /** damage that shows once the hull has lost `at` of its strength, and goes again when it is mended */
  damage: { obj: THREE.Object3D; at: number }[];
  /** where it smokes and burns when hurt, on the hull; its manoeuvring thrusters */
  hurt: THREE.Vector3[]; rcs: { p: THREE.Vector3; d: THREE.Vector3; axis: 'yaw' | 'pitch' }[];
  /** the part just fitted, on its own so it can be shown going on (the Garage) */
  fresh: THREE.Group | null;
  /** the parts fitted to it, as text ('' for none): two ships that differ in it differ in shape */
  fit: string;
  /** the white tail light, which blinks */
  strobe: THREE.SpriteMaterial | null;
}

/** who a ship belongs to, for its flank markings: a people (null for none; the hull's own if not given), and a hull number */
export interface ShipLook { faction?: string | null; seed?: number }
/** a liveried racer's look (a rival, your campaign ship, a player online): its people's mark, its own hull number from its
 *  pilot; none for a legend in their own colours */
export function lookOf(r: { id: string; name: string; livery?: boolean; faction?: string }): ShipLook | undefined {
  if (!r.livery) return undefined;
  const id = `${r.id}:${r.name}`; let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
  return { faction: r.faction ?? null, seed: 1 + (h % 997) };
}

/**
 * `livery`: a colour to paint over the stock art (your campaign ship, a rival's, so they stand apart from the legend's).
 * `finale`: Circuit 10's championship livery on top (see Finale). `look`: the people whose mark it wears, its number.
 * `marks`: the parts fitted to it in the Garage, which show on its hull (render/shipUpgrades.ts); `fresh`: the one just bought.
 */
export function buildShip(kind: ShipKind, glowTex: THREE.Texture, env: THREE.Texture | null, livery?: string, finale?: Finale, look?: ShipLook, marks?: Marks, fresh?: Fresh): ShipModel {
  const shape = SHAPES[kind];
  const tex = canvasTex(finale ? finaleArt(kind, finale) : shipArt(kind));
  // (a recoloured hull with no look given, as in the cut-scenes, gets a number of its own, not the legend's registration)
  const hullNo = look?.seed ?? (livery ? 1 + (parseInt(livery.replace('#', ''), 16) % 997 || 0) : 0);
  const flankTex = canvasTex(sideArt(kind, { base: livery, faction: look?.faction, seed: hullNo, finale: finale?.color }));
  // the Phantom's metallic magenta, the Boost Junky's candy purple and the Drone's obsidian are lacquered (a clear coat over the paint)
  const candy = kind === 'phantom' || kind === 'junky', lacquer = candy || kind === 'drone';
  const Paint = lacquer ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const top = new Paint({ map: tex, roughness: candy ? 0.34 : kind === 'drone' ? 0.3 : 0.55, metalness: candy ? 0.55 : kind === 'drone' ? 0.6 : 0.35,
    envMap: env, envMapIntensity: kind === 'drone' ? 0.5 : lacquer ? 0.85 : 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 });
  const side = new Paint({ map: flankTex, roughness: lacquer ? 0.36 : 0.6, metalness: lacquer ? 0.55 : 0.45, envMap: env, envMapIntensity: kind === 'drone' ? 0.45 : lacquer ? 0.8 : 0.5 });
  if (lacquer) for (const m of [top, side] as THREE.MeshPhysicalMaterial[]) { m.clearcoat = kind === 'drone' ? 0.45 : 0.8; m.clearcoatRoughness = kind === 'drone' ? 0.28 : 0.18; } // obsidian: glossy but dark
  if (kind === 'drone') { side.emissive.set(0xffffff); side.emissiveMap = flankTex; side.emissiveIntensity = 0.9; } // its traces glow
  // the procedural plating (render/surfaceDetail.ts): broad on the painted hull (the art has its own panel lines), fine on machinery
  top.userData.panel = 1.15; top.userData.detailAmt = 0.6; side.userData.panel = 0.9; side.userData.detailAmt = 0.7;
  const metal = new THREE.MeshStandardMaterial({ color: kind === 'drone' ? 0x22252e : 0x5a5c62, roughness: 0.4, metalness: 0.8, envMap: env, envMapIntensity: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.7, metalness: 0.5, envMap: env, envMapIntensity: 0.3 });
  metal.userData.panel = dark.userData.panel = 0.35;
  const [heatC, glowC] = heatMaps();
  const heat = new THREE.MeshStandardMaterial({ map: canvasTex(heatC), emissive: 0xffffff, emissiveMap: canvasTex(glowC), emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.85, envMap: env, envMapIntensity: 0.8 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.14, metalness: 1, envMap: env, envMapIntensity: 1.2 });
  heat.userData.noDetail = chrome.userData.noDetail = true;
  const ACCENT: Record<ShipKind, [number, number, number, number, number, number]> = { // colour, roughness, metalness; and the second accent's
    scrap: [0xb87333, 0.42, 0.85, 0x7d8a90, 0.55, 0.6], // copper; grey salvage plate
    phantom: [0xf2eef4, 0.3, 0.25, 0x2a2a30, 0.45, 0.5], // white; charcoal
    hauler: [0x8a8a7a, 0.5, 0.7, 0x6c7268, 0.6, 0.6], // (unused); replacement plate in other steel
    drone: [0x0b0c12, 0.22, 0.75, 0x15161a, 0.5, 0.6], // gloss obsidian
    bomber: [0x7a6c60, 0.95, 0.05, 0x8c9096, 0.5, 0.7], // asteroid rock; bare steel
    junky: [0xb4ff3c, 0.25, 0.3, 0xf4f0f8, 0.35, 0.3], // acid lime; white
  };
  const [ac, ar, am, bc, br, bm] = ACCENT[kind];
  const accent = new (lacquer ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ color: ac, roughness: ar, metalness: am, envMap: env, envMapIntensity: 0.9 });
  if (lacquer) { (accent as THREE.MeshPhysicalMaterial).clearcoat = 1; (accent as THREE.MeshPhysicalMaterial).clearcoatRoughness = 0.12; }
  const accent2 = new THREE.MeshStandardMaterial({ color: bc, roughness: br, metalness: bm, envMap: env, envMapIntensity: 0.6 });
  accent.userData.panel = 0.3; accent2.userData.panel = 0.45; accent.userData.detailAmt = 0.6;
  const resin = new THREE.MeshStandardMaterial({ color: 0xd89a3a, roughness: 0.22, metalness: 0.1, emissive: 0x6a3800, emissiveIntensity: 0.5, envMap: env });
  const tape = new THREE.MeshStandardMaterial({ color: 0xb6b6bb, roughness: 0.85, metalness: 0.1 });
  resin.userData.noDetail = tape.userData.noDetail = true;
  // the bodywork fitted in the Garage: lacquered in the ship's colour, with satin carbon
  const shell = new THREE.MeshPhysicalMaterial({ color: SHELL[kind], roughness: 0.52, metalness: 0.3, clearcoat: 0.45, clearcoatRoughness: 0.3, envMap: env, envMapIntensity: 0.7 });
  if (livery && kind !== 'drone') shell.color.lerp(new THREE.Color(livery), 0.55);
  const carbon = new THREE.MeshStandardMaterial({ color: 0x1b1d23, roughness: 0.36, metalness: 0.6, envMap: env, envMapIntensity: 0.75 });
  shell.userData.noDetail = carbon.userData.noDetail = true;
  const color = new THREE.Color(shape.engineColor);
  const lit = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.1), toneMapped: false });
  const ember = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7a20).multiplyScalar(1.6), toneMapped: false });
  const glassLit = new THREE.MeshBasicMaterial({ color: new THREE.Color(shape.canopy[4]).multiplyScalar(1.3), toneMapped: false });
  if (livery) {
    const lc = new THREE.Color(livery);
    top.color.set(0xffffff).lerp(lc, 0.45);
    side.emissive.copy(lc); side.emissiveIntensity = kind === 'drone' ? 0.9 : 0.12; // (the flank art is painted in the livery)
  }
  if (finale) {
    metal.color.set(0xc9a24a); metal.metalness = 0.95; metal.roughness = 0.3; // championship gold
    if (!livery && kind !== 'drone') { side.emissive.set(finale.color); side.emissiveIntensity = 0.12; }
  }
  const mats: Record<DMat, THREE.Material | THREE.Material[]> = { paint: [top, side], metal, dark, heat, chrome, accent, accent2, resin, tape, lit, ember, glass: glassLit, shell, carbon };

  const group = new THREE.Group();
  const hull = new THREE.Group(); group.add(hull);
  const base = pieces(kind);
  for (const p of base) {
    const m = new THREE.Mesh(p.geo, p.finish === 'glow' ? lit : mats[p.finish]);
    if (p.finish === 'glow') m.userData.noGreeble = true;
    hull.add(m);
  }
  // a little machinery on the belly (and on the Hauler's deck), placed on the bare hull before the rest goes on
  const seed = { scrap: 3, phantom: 5, hauler: 7, drone: 11, bomber: 13, junky: 17 }[kind];
  if (kind === 'hauler') hull.add(greeble(hull, { count: 8, size: 0.3, seed, lights: 0.15, facing: new THREE.Vector3(0, 1, 0), minDot: 0.85, color: new THREE.Color(shape.side).multiplyScalar(0.75).getHex() }));
  hull.add(greeble(hull, { count: kind === 'hauler' ? 40 : 24, size: 0.4, seed: seed + 1, lights: 0.15, facing: new THREE.Vector3(0, -1, 0), minDot: 0.6, color: 0x3a3c44 }));

  // the machinery: engines, plates, pipes; the fine work only up close; control surfaces on their hinges; damage
  const det = shipDetail(kind, base.map(p => p.geo), shape.engines);
  // (the machinery that makes the shape always draws: the bells, the painted plates and the Hauler's cab, the lit trim;
  //  pipes, blades, collars and the rest go when the ship is a speck in the distance)
  const mid = new THREE.Group(); mid.userData.noGreeble = true;
  for (const [m, g] of det.far) { const mesh = new THREE.Mesh(g, mats[m]); mesh.userData.noGreeble = true; (SHAPE_MATS.has(m) ? hull : mid).add(mesh); }
  // far off, the control surfaces stop moving: one merged copy at rest stands in for them (fewer draws per ship)
  const still = new THREE.Group(); for (const [m, g] of det.rest) still.add(new THREE.Mesh(g, mats[m]));
  const midLod = new NearDetail(4); midLod.addLevel(mid, 0); if (det.rest.length) midLod.addLevel(still, 1); hull.add(midLod);
  const near = new THREE.Group(); near.userData.noGreeble = true;
  for (const [m, g] of det.near) near.add(new THREE.Mesh(g, mats[m]));
  // what has been fitted to it in the Garage
  let fitted: THREE.Group | null = null;
  if (marks && marksFitted(marks)) {
    const up = upgradeParts(kind, marks, () => base.map(p => p.geo), fresh);
    const put = (to: THREE.Object3D, list: [DMat, THREE.BufferGeometry][]) => { for (const [m, g] of list) { const mesh = new THREE.Mesh(g, mats[m]); mesh.userData.noGreeble = true; to.add(mesh); } };
    put(hull, up.all.far); put(near, up.all.near);
    if (up.fresh) { fitted = new THREE.Group(); put(fitted, up.fresh.far); put(fitted, up.fresh.near); hull.add(fitted); }
  }
  const lod = new NearDetail(); lod.addLevel(near, 0); hull.add(lod);
  const surfaces: Surface[] = det.surfaces.map(s => {
    const pivot = new THREE.Object3D(); pivot.position.copy(s.pivot); pivot.add(new THREE.Mesh(s.geo, mats[s.mat])); mid.add(pivot);
    return { pivot, axis: s.axis, gain: s.gain, max: s.max, cur: 0 };
  });
  const spinners = det.spinners.map(s => {
    const obj = new THREE.Object3D(); obj.position.copy(s.pivot); obj.add(new THREE.Mesh(s.geo, mats[s.mat])); hull.add(obj);
    return { obj, axis: s.axis, rate: s.rate };
  });
  const damage = det.damage.map(dm => {
    const g = new THREE.Group(); for (const [m, geo] of dm.parts) g.add(new THREE.Mesh(geo, mats[m]));
    g.visible = false; hull.add(g); return { obj: g, at: dm.at };
  });
  // each engine's throat, glowing deep in its bell
  const throat = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2.4), toneMapped: false }), throatBase = throat.color.clone();
  hull.add(new THREE.Mesh(mergeAll(det.throats.map(t => new THREE.CircleGeometry(t.r, 18).translate(t.p.x, t.p.y, t.p.z)))!, throat));

  // the canopy: a glass bubble (the Hauler has an armoured cab instead, the Drone an eye on its sensor boss)
  const [cx, cy, rx, ry, col] = shape.canopy;
  const glass = new THREE.MeshStandardMaterial({ color: col, roughness: 0.08, metalness: 0.1, envMap: env, envMapIntensity: 1.4, emissive: col, emissiveIntensity: kind === 'drone' ? 2.5 : 0.35, transparent: kind !== 'drone', opacity: 0.92 });
  if (kind === 'drone') {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), glass);
    eye.scale.set(rx * K, rx * K * 0.7, ry * K); eye.position.copy(at(cx, droneRidge(cy) + 1.8, cy)); hull.add(eye);
    // the under-glow: a lit disc on the belly and a halo below it
    const disc = new THREE.Mesh(new THREE.CircleGeometry(26 * K, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.4), toneMapped: false, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    disc.position.set(0, -9.3 * K, -20 * K); hull.add(disc);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 }));
    halo.position.set(0, -14 * K, -20 * K); halo.scale.set(5, 2.2, 1); group.add(halo);
  } else if (kind !== 'hauler') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass);
    const [tall, sill] = CANOPY[kind] ?? CANOPY.phantom!; // the dome's height, and where it sits
    dome.scale.set(rx * K, tall * K, ry * K); dome.position.set(cx * K, sill * K, cy * K); hull.add(dome);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 28).rotateX(Math.PI / 2), metal);
    rim.scale.set(rx * K, 1, ry * K); rim.position.copy(dome.position); hull.add(rim);
  }
  // navigation lights at the tips: red to port, green to starboard, white on the tail (it blinks); bulbs up close
  let minX = Infinity, maxX = -Infinity, tipL = 0, tipR = 0, tail = 0;
  for (const p of shape.parts) for (const [x, y] of p.poly) { if (x < minX) { minX = x; tipL = y; } if (x > maxX) { maxX = x; tipR = y; } tail = Math.max(tail, y); }
  let strobe: THREE.SpriteMaterial | null = null;
  for (const [x, y, c] of [[minX, tipL, 0xff3030], [maxX, tipR, 0x30ff70], [0, tail, 0xffffff]] as const) {
    const sm = new THREE.SpriteMaterial({ map: glowTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const n = new THREE.Sprite(sm); n.position.set(x * K, 0.3, y * K); n.scale.setScalar(0.9); group.add(n);
    near.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.5), toneMapped: false })).translateX(x * K).translateY(0.3).translateZ(y * K));
    if (c === 0xffffff) strobe = sm;
  }
  // unit cone: base at z=0, tip at z=+1 (points backwards); the Drone's jets come flat out of their slot
  const flameGeo = new THREE.ConeGeometry(0.8, 1, 14, 1, true); flameGeo.rotateX(Math.PI / 2); flameGeo.translate(0, 0, 0.5);
  if (kind === 'drone') flameGeo.scale(1, 0.45, 1);
  const flames: THREE.Mesh[] = [], glows: THREE.Sprite[] = [], baseFlame: number[] = [], nozzles: THREE.Vector3[] = [];
  // a white-hot core inside each flame (it scales with the flame), and the Phantom's shock diamonds down its length
  const coreMat = lensFade(new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(0xffffff), 0.7), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 }));
  const diamond = lensFade(new THREE.SpriteMaterial({ map: glowTex, color: color.clone().lerp(new THREE.Color(0xffffff), 0.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
  for (const [ex, ey, size, eh] of shape.engines) {
    const sz = size * flameScale(marks); // (a better engine burns bigger)
    const y = eh * K;
    const glow = new THREE.Sprite(lensFade(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
    glow.position.set(ex * K, y, ey * K + 0.4); glow.scale.setScalar(sz * (kind === 'drone' ? 6 : 4)); group.add(glow); glows.push(glow);
    const flame = new THREE.Mesh(flameGeo, lensFade(new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(0xffffff), 0.3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.75 })));
    flame.position.set(ex * K, y, ey * K + 0.5); flame.scale.set(sz, sz, 1); group.add(flame); flames.push(flame); baseFlame.push(sz);
    const core = new THREE.Mesh(flameGeo, coreMat); core.scale.set(0.42, 0.42, 0.55); flame.add(core);
    if (kind === 'phantom') for (const z of [0.22, 0.42, 0.62]) { const d = new THREE.Sprite(diamond); d.position.z = z; d.scale.setScalar(0.9 - z * 0.6); flame.add(d); }
    nozzles.push(new THREE.Vector3(ex * K, y, ey * K + 0.5));
  }
  group.userData.engine = { kind: 'small', ref: 6 };
  const tips: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(minX * K, 0.3, tipL * K), new THREE.Vector3(maxX * K, 0.3, tipR * K)];
  return {
    group, flames, glows, baseFlame, engineColor: color, kind, nozzles, tips, paint: [top, side], lit,
    hull, surfaces, spinners, heat, throat, throatBase, damage, hurt: det.hurt.map(v => v.clone()), rcs: det.rcs.map(r => ({ p: r.p.clone(), d: r.d.clone(), axis: r.axis })), strobe,
    fresh: fitted, fit: marks && marksFitted(marks) ? Object.values(marks).join('-') : '',
  };
}

/** Free a ship's GPU resources. Textures shared between ships (glow sprite, environment map) are left alone. */
export function disposeShip(model: ShipModel, shared: (THREE.Texture | null)[]) { disposeTree(model.group, shared); }
