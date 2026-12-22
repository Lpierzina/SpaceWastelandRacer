import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HULL as HULL_PROFILE, bevelBoxGeometry as bevelBox, chamfered, loftGeometry, ngon } from './hullKit';

/**
 * Hull fragments: what a capital ship leaves behind when it breaks, in place of the plain rocks the battlefields used to
 * drift. Each is built in a unit frame (it fits inside a sphere of radius about 1, so it can stand in for a rock of the
 * same size, hitbox included), flat-shaded, with a `color` attribute: the plate is 1 (the material and instance colour
 * show), ribs and torn edges darker, and a painted band in the stripe colour (a fleet's white or red marking).
 *
 * - `section`: a length of armoured hull, lofted, its ends torn ragged, a rib standing proud and a painted band;
 * - `slab`: a stack of armour plates bent at a fold, rib stubs behind and a band across the face;
 * - `frame`: a broken rib frame, an I-beam arc with a gusset and a scrap of plating still riveted on;
 * - `plate`: a single bent plate with two rib stubs, thin (for the plates that drift round a wreck).
 */
export type FragmentKind = 'section' | 'slab' | 'frame' | 'plate';
export const FRAGMENT_KINDS: FragmentKind[] = ['section', 'slab', 'frame', 'plate'];

type RGB = [number, number, number];
const WHITE: RGB = [1.7, 1.7, 1.75];

function paint(g: THREE.BufferGeometry, c: RGB | number): THREE.BufferGeometry {
  const q = g.index ? g.toNonIndexed() : g; if (q !== g) g.dispose();
  const n = q.attributes.position.count, a = new Float32Array(n * 3), [r, gg, b] = typeof c === 'number' ? [c, c, c] : c;
  for (let i = 0; i < n; i++) { a[i * 3] = r; a[i * 3 + 1] = gg; a[i * 3 + 2] = b; }
  q.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
  if (!q.attributes.uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') q.deleteAttribute(k);
  return q;
}
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));

/**
 * Tear the ends of a piece: every vertex beyond |x| > from is pulled back toward the middle by a hash of where it is, the
 * same for every copy of a shared corner, so the torn end stays closed. Normals are recomputed flat.
 */
function tear(g: THREE.BufferGeometry, from: number, depth: number, seed: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  const h = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); if (Math.abs(x) < from) continue;
    const k = (Math.abs(x) - from) / Math.max(1e-6, 1 - from);
    const y = Math.round(p.getY(i) * 1000) / 1000, z = Math.round(p.getZ(i) * 1000) / 1000;
    p.setX(i, x - Math.sign(x) * depth * k * h(y + Math.sign(x), z));
  }
  p.needsUpdate = true; g.deleteAttribute('normal'); g.computeVertexNormals();
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts)!; for (const p of parts) p.dispose();
  g.computeBoundingSphere(); return g;
}

/** One fragment, in a unit frame. `stripe`: the band's colour (default white); `seed` varies the tear. */
/**
 * `field`: the low-poly cut for a track's instanced debris (hundreds of copies at racing distance): plain boxes for the
 * bevelled plates, a six-sided hull profile, coarser arcs. About a third of the triangles, the same silhouette.
 */
export function fragmentGeometry(kind: FragmentKind, stripe: RGB = WHITE, seed = 1, detail: 'full' | 'field' = 'full'): THREE.BufferGeometry {
  const dark = 0.42, parts: THREE.BufferGeometry[] = [], field = detail === 'field';
  const bevelBoxGeometry = (w: number, h: number, d: number, b: number) => field ? new THREE.BoxGeometry(w, h, d) : bevelBox(w, h, d, b);
  const HULL = field ? () => ngon(6, 0) : HULL_PROFILE;
  if (kind === 'section') {
    // a length of hull: the armoured profile, both ends torn, a frame rib round it and a painted band
    const shell = loftGeometry([{ x: -0.9, w: 1.25, h: 0.95 }, { x: 0.9, w: 1.25, h: 0.95 }], HULL(), true, true, 0.5);
    tear(shell, 0.45, 0.55, seed); parts.push(paint(shell, 1));
    parts.push(paint(loftGeometry([{ x: -0.36, w: 1.33, h: 1.02 }, { x: -0.26, w: 1.33, h: 1.02 }], HULL(), true, true), dark));
    parts.push(paint(loftGeometry([{ x: 0.06, w: 1.29, h: 0.99 }, { x: 0.3, w: 1.29, h: 0.99 }], HULL(), true, true), stripe));
    parts.push(paint(at(bevelBoxGeometry(0.9, 0.12, 0.5, 0.03), 0.1, 0.5, 0.1, 0, 0.1, 0), 0.8)); // a deck plate on top
  } else if (kind === 'slab') {
    // three plates bent at a fold, with rib stubs behind and a band across the face
    for (const [i, t] of [[0, 0.22], [1, 0.18], [2, 0.14]] as const) {
      const y = 0.18 - i * 0.2, w = 1.5 - i * 0.18;
      parts.push(paint(at(bevelBoxGeometry(w * 0.55, t, 1.2 - i * 0.1, 0.04), -w * 0.26, y + 0.06, 0, 0, 0, 0.32), i ? 0.86 : 1));
      parts.push(paint(at(bevelBoxGeometry(w * 0.55, t, 1.15 - i * 0.1, 0.04), w * 0.24, y - 0.04, 0.02, 0.05, 0, -0.12), i ? 0.86 : 1));
    }
    parts.push(paint(at(bevelBoxGeometry(0.2, 0.02, 1.22, 0.005), -0.42, 0.42, 0, 0, 0, 0.32), stripe));
    for (const z of [-0.38, 0.1, 0.46]) parts.push(paint(at(new THREE.BoxGeometry(1.3, 0.34, 0.07), 0, -0.42, z, 0, 0, 0.1), dark));
  } else if (kind === 'frame') {
    // a broken rib frame: an I-beam arc, a gusset at the knee, and a scrap of plating
    const arc = (r: number, w: number, d: number, c: number) => paint(new THREE.TorusGeometry(r, w, field ? 3 : 4, field ? 5 : 7, 1.9).rotateZ(0.4).translate(0, -0.35, 0).scale(1, 1, d), c);
    parts.push(arc(0.95, 0.07, 1, dark), arc(0.82, 0.05, 2.2, dark));
    parts.push(paint(at(bevelBoxGeometry(0.5, 0.42, 0.06, 0.02), 0.35, 0.36, 0, 0, 0, -0.2), 0.7));
    const scrap = bevelBoxGeometry(0.9, 0.09, 0.7, 0.03); parts.push(paint(at(scrap, -0.05, 0.62, 0.05, 0.1, 0.2, 0.15), 1));
    parts.push(paint(at(new THREE.BoxGeometry(0.5, 0.02, 0.16), -0.05, 0.68, 0.18, 0.1, 0.2, 0.15), stripe));
  } else {
    // one bent plate with rib stubs: thin, for the plating that drifts off a wreck
    parts.push(paint(at(bevelBoxGeometry(0.85, 0.1, 1.2, 0.03), -0.4, 0.04, 0, 0, 0, 0.18), 1));
    parts.push(paint(at(bevelBoxGeometry(0.8, 0.1, 1.15, 0.03), 0.38, -0.02, 0, 0, 0, -0.08), 1));
    parts.push(paint(at(new THREE.BoxGeometry(0.16, 0.012, 1.17), 0.5, 0.035, 0, 0, 0, -0.08), stripe));
    for (const z of [-0.3, 0.32]) parts.push(paint(at(new THREE.BoxGeometry(1.4, 0.2, 0.05), 0, -0.14, z), dark));
  }
  return merge(parts);
}

/** a rock-like stand-in that is not a fragment (for the fields that are part rock): the old dodecahedron, coloured */
export function rockGeometry(): THREE.BufferGeometry { return paint(new THREE.DodecahedronGeometry(1, 0), 1); }

/**
 * A broken rock in the same unit frame as rockGeometry (every point within radius 1, the hitbox's sphere): a subdivided
 * icosahedron with three cleavage planes sliced off it (the big flat faces where it split) and every other corner pushed
 * in by a hash of where it is, between 0.62 and 1, so it reads as angular, fractured stone rather than the twelve even
 * pentagons of a dodecahedron or a smooth pebble. The push depends only on a corner's position, so faces that share it
 * stay closed. Flat-shaded, 80 faces.
 */
export function lumpyRockGeometry(seed = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  const cuts = [0, 1, 2].map(k => ({ n: new THREE.Vector3(Math.sin(seed * 12.9 + k * 4.1), Math.cos(seed * 7.3 + k * 2.7), Math.sin(seed * 3.1 + k * 5.9)).normalize(), d: 0.64 + 0.12 * ((k * 0.37 + seed * 0.61) % 1) }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const h = Math.sin(Math.round(v.x * 1e3) * 0.0127 + Math.round(v.y * 1e3) * 0.0311 + Math.round(v.z * 1e3) * 0.0213 + seed * 1.7) * 43758.5453;
    let r = 0.9 + (h - Math.floor(h) - 0.5) * 0.2;
    for (const c of cuts) { const k = v.dot(c.n); if (k > c.d) r = Math.min(r, c.d / k); }
    r = Math.min(1, Math.max(0.62, r));
    p.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  g.deleteAttribute('normal'); g.computeVertexNormals();
  return paint(g, 1);
}

/** any geometry, flat white in the `color` attribute (to share a vertex-coloured material with the fragments) */
export function colored(g: THREE.BufferGeometry, c: RGB | number = 1): THREE.BufferGeometry { return paint(g, c); }

/** scale and centre a geometry so its bounds are w x h x d (a fragment standing in for a box of that size) */
export function fitBox(g: THREE.BufferGeometry, w: number, h: number, d: number): THREE.BufferGeometry {
  g.computeBoundingBox(); const b = g.boundingBox!, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  g.translate(-c.x, -c.y, -c.z).scale(w / s.x, h / s.y, d / s.z); g.computeBoundingSphere();
  return g;
}

/**
 * a girder: a built-up I-beam in a unit box (length along X). Each flange is four plates in worn, slightly different
 * tones with a splice plate over every joint, and the web has its stiffeners and the dark lightening holes between
 * them, so a crane load swinging past close by still reads as a beam and not as a flat slab.
 */
export function girderGeometry(): THREE.BufferGeometry {
  const parts = [paint(new THREE.BoxGeometry(1, 0.68, 0.2), 0.78)];
  const tones = [1, 0.86, 0.95, 0.82];
  for (const y of [0.41, -0.41]) {
    for (let i = 0; i < 4; i++) parts.push(paint(new THREE.BoxGeometry(0.25, 0.14, 1).translate(-0.375 + i * 0.25, y, 0), tones[(i + (y > 0 ? 0 : 2)) % 4]));
    for (let i = 1; i < 4; i++) parts.push(paint(new THREE.BoxGeometry(0.07, 0.02, 0.92).translate(-0.5 + i * 0.25, y + Math.sign(y) * 0.08, 0), 0.6)); // splice plates
  }
  for (let i = 0; i < 4; i++) parts.push(paint(new THREE.BoxGeometry(0.04, 0.68, 0.26).translate(-0.375 + i * 0.25, 0, 0), 0.5)); // web stiffeners
  for (let i = 0; i < 3; i++) parts.push(paint(new THREE.BoxGeometry(0.12, 0.3, 0.22).translate(-0.25 + i * 0.25, 0, 0), 0.22)); // lightening holes
  return merge(parts);
}

/** a rough cylinder chunk of spine (round hulls: the Choir's lattices, pipes) */
export function pipeFragment(stripe: RGB = WHITE, seed = 3): THREE.BufferGeometry {
  const shell = loftGeometry([{ x: -0.9, w: 0.9, h: 0.9 }, { x: 0.9, w: 0.9, h: 0.9 }], ngon(8), true, true, 0.5);
  tear(shell, 0.4, 0.6, seed);
  return merge([paint(shell, 1), paint(loftGeometry([{ x: -0.1, w: 0.96, h: 0.96 }, { x: 0.12, w: 0.96, h: 0.96 }], ngon(8), true, true), stripe),
    paint(loftGeometry([{ x: 0.4, w: 1, h: 1 }, { x: 0.48, w: 1, h: 1 }], chamfered(0.3), true, true), 0.42)]);
}

/**
 * How much of a field's loose debris is hull rather than rock, by track theme: the battlefields are mostly hull, the
 * mining rings and the yards mostly rock or offcuts.
 */
export const HULL_SHARE: Record<string, number> = {
  nebula: 0.7, goldDust: 0.75, gasGiant: 0.3, ashfall: 0.25, corvane: 0.45, thrask: 0.3, cinder: 0.55, choir: 0.65, halcyon: 0, veilHeart: 0.75,
};

/** fleet markings for the fragments of a named family */
export const STRIPES: Record<'coalition' | 'thrask' | 'plain', RGB> = { coalition: WHITE, thrask: [1.6, 0.32, 0.22], plain: [1.25, 1.2, 1.1] };
