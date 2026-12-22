import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The opening battle's small craft, close enough to the camera to need detail: the Coalition interceptor (the Choir's
 * airframe, the same outline as `interceptorGeometry` in choir.ts) and the Thrask fighter. Each is two geometries for
 * one pair of instanced meshes: `body`, painted in vertex colours (hull, panels, markings, glass, gunmetal), for a lit
 * material with `vertexColors`; and `glow`, the lit bits (navigation lights, engine throats, the Thrask visor slit), for
 * an additive one. Both have the nose along +Z.
 */
export interface FighterGeometry { body: THREE.BufferGeometry; glow: THREE.BufferGeometry }

type Parts = THREE.BufferGeometry[];
const M = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

/** add `g`, moved by `m` and painted `color`, to `parts` (position, normal and colour only, so they all merge) */
function put(parts: Parts, g: THREE.BufferGeometry, m: THREE.Matrix4, color: number) {
  g.applyMatrix4(m);
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k);
  const c = new THREE.Color(color), cols = new Float32Array(n.attributes.position.count * 3);
  for (let i = 0; i < cols.length; i += 3) { cols[i] = c.r; cols[i + 1] = c.g; cols[i + 2] = c.b; }
  n.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  parts.push(n);
}

function merge(parts: Parts, flat = true) {
  const g = mergeGeometries(parts)!; parts.forEach(p => p.dispose());
  if (flat) g.computeVertexNormals();
  return g;
}

/**
 * The Coalition interceptor: the long flattened spindle, the cranked wings and the canted fins of the Choir's airframe,
 * with a framed canopy, side intakes, wing-root guns, two-tone panels, squadron bars on the wings, fin flashes, engine
 * nozzles with blue throats and red and green wingtip lights. Built at the Choir's size (nose to -Z, about 33 long) and
 * turned and halved for the battle: nose to +Z, about 17 long.
 */
export function wingFighter(): FighterGeometry {
  const hull = 0x8c97a4, panel = 0x6a7482, pale = 0xaab3bd, dark = 0x23272e, metal = 0x50575f, glass = 0x0c1e30, bar = 0x2f96d0;
  const b: Parts = [], gl: Parts = [];
  // fuselage: nose spindle (pale), body (hull), a darker dorsal spine and belly keel
  put(b, new THREE.ConeGeometry(2.6, 18, 4), M(0, 0, -9, -Math.PI / 2, 0, Math.PI / 4, 1, 1, 0.55), pale);
  put(b, new THREE.BoxGeometry(3.7, 2.6, 16), M(0, 0, 6), hull);
  put(b, new THREE.BoxGeometry(1.5, 0.7, 15), M(0, 1.5, 5.5), panel);
  put(b, new THREE.BoxGeometry(1.8, 0.6, 12), M(0, -1.5, 6), panel);
  // panel bands round the body
  for (const z of [0.5, 7, 12.5]) put(b, new THREE.BoxGeometry(3.85, 2.75, 0.35), M(0, 0, z), dark);
  // canopy: glass set into the spine, with its frame and a headrest behind it
  put(b, new THREE.ConeGeometry(1.3, 6, 4), M(0, 1.5, -4, -Math.PI / 2, 0, Math.PI / 4, 1, 1, 0.5), glass);
  put(b, new THREE.BoxGeometry(0.25, 0.5, 5.4), M(0, 2.05, -3.6, 0.12, 0, 0), dark);
  put(b, new THREE.BoxGeometry(1.6, 1.1, 1.4), M(0, 1.6, -0.5), panel);
  // side intakes, dark throats
  for (const s of [1, -1]) {
    put(b, new THREE.BoxGeometry(1.2, 1.8, 6), M(s * 2.3, -0.2, -0.5, 0, s * 0.06, 0), panel);
    put(b, new THREE.BoxGeometry(0.9, 1.4, 0.3), M(s * 2.35, -0.2, -3.55), dark);
  }
  // cranked wings (the Choir airframe's shape), squadron bars near the tips, wingtip pods, guns at the roots
  const w = new THREE.Shape();
  w.moveTo(1.5, -2); w.lineTo(7, 4); w.lineTo(15, 9); w.lineTo(15, 12); w.lineTo(9, 12); w.lineTo(1.5, 11); w.lineTo(1.5, -2);
  const wing = new THREE.ExtrudeGeometry(w, { depth: 0.8, bevelEnabled: false });
  for (const s of [1, -1]) {
    put(b, wing.clone(), M(0, -0.4, 0, Math.PI / 2, 0, 0, s, 1, 1), hull);
    // a darker inboard panel and the squadron's two bars across the outboard wing
    put(b, new THREE.BoxGeometry(4.5, 0.1, 7), M(s * 4.6, -0.35, 6.5), panel);
    for (const z of [9.6, 11]) put(b, new THREE.BoxGeometry(3.4, 0.1, 0.7), M(s * 11.8, -0.33, z), bar);
    put(b, new THREE.BoxGeometry(0.7, 1.0, 3.6), M(s * 15.2, -0.8, 10.6), dark);
    put(gl, new THREE.SphereGeometry(0.45, 6, 4), M(s * 15.3, -0.8, 8.6), s > 0 ? 0x40ff70 : 0xff3030);
    // a cannon in each wing root, barrel forward
    put(b, new THREE.CylinderGeometry(0.32, 0.42, 9, 6), M(s * 3.6, -0.9, -2.5, Math.PI / 2), metal);
    put(b, new THREE.CylinderGeometry(0.5, 0.5, 2.2, 6), M(s * 3.6, -0.9, 1.6, Math.PI / 2), dark);
  }
  // fins, canted out, with a blue flash at the top; the engines, nozzles and their throats
  for (const s of [1, -1]) {
    put(b, new THREE.BoxGeometry(0.5, 5.5, 5), M(s * 2.4, 3, 11, 0, 0, -s * 0.35), hull);
    put(b, new THREE.BoxGeometry(0.56, 1.1, 3.2), M(s * 3.25, 5.3, 11.6, 0, 0, -s * 0.35), bar);
    put(b, new THREE.CylinderGeometry(1.4, 1.7, 7, 8), M(s * 2.4, -0.6, 11.5, Math.PI / 2), metal);
    put(b, new THREE.CylinderGeometry(1.75, 1.75, 0.8, 8), M(s * 2.4, -0.6, 9.2, Math.PI / 2), dark);
    put(b, new THREE.CylinderGeometry(1.55, 1.25, 2.2, 8, 1, true), M(s * 2.4, -0.6, 15.9, Math.PI / 2), dark);
    put(gl, new THREE.CircleGeometry(1.15, 10), M(s * 2.4, -0.6, 15.2), 0x9fd8ff);
  }
  // the gun pod under the nose, its muzzle
  put(b, new THREE.CylinderGeometry(0.7, 0.9, 12, 6), M(0, -1.8, -9, Math.PI / 2), metal);
  put(b, new THREE.CylinderGeometry(0.35, 0.35, 1.6, 6), M(0, -1.8, -15.6, Math.PI / 2), dark);
  // a white anti-collision light on the spine
  put(gl, new THREE.SphereGeometry(0.35, 6, 4), M(0, 2, 3.5), 0xffffff);
  wing.dispose();
  // nose to +Z, half size (the battle's scale)
  const turn = new THREE.Matrix4().makeRotationY(Math.PI).premultiply(new THREE.Matrix4().makeScale(0.5, 0.5, 0.5));
  const body = merge(b), glow = merge(gl, false);
  body.applyMatrix4(turn); glow.applyMatrix4(turn); body.computeVertexNormals();
  return { body, glow };
}

/**
 * A Thrask fighter: broad and armoured where the interceptors are knife-edged. A flat diamond hull under a second,
 * darker layer of armour with a bronze edge, a hump of a cockpit with an amber visor slit, two engine pods out on the
 * wing roots (intakes in front, nozzles with amber throats behind), fins over them with red flashes, twin guns slung
 * under the pods and red bars across the wings. Nose along +Z, about 21 long and 19 across.
 */
export function thraskFighter(): FighterGeometry {
  const hull = 0x5e4f53, armour = 0x43373b, bronze = 0x9a6c40, red = 0x962a22, dark = 0x241d1f, metal = 0x4a4341;
  const b: Parts = [], gl: Parts = [];
  const diamond = (r0: number, r1: number, len: number, flat: number) => { const c = new THREE.CylinderGeometry(r0, r1, len, 4, 1); c.rotateX(Math.PI / 2); c.scale(1, flat, 1); return c; };
  put(b, diamond(1.2, 8.5, 19, 0.32), M(0, 0, 0), hull);
  put(b, diamond(0.9, 6.2, 15, 0.3), M(0, 0.75, -1.2), armour);
  // the bronze edge along the front of the armour, both sides
  // (the armour's side edge runs from x 0.9 at its nose, z 6.3, out to x 6.2 at z -8.7: the strip lies on its front half)
  for (const s of [1, -1]) put(b, new THREE.BoxGeometry(0.45, 0.4, 7.4), M(s * 2.2, 0.75, 2.5, 0, -s * 0.334, 0), bronze);
  // two red bars across each wing, outboard of the armour, lying on the hull's sloping top
  // (the hull's half-width at z is 1.2 + 7.3 (9.5 - z) / 19, its top 0.32 of that at the centre line, falling to 0 at the edge)
  for (const s of [1, -1]) for (const z of [-2.8, -4.6]) {
    const r = 1.2 + 7.3 * (9.5 - z) / 19, x = 5.1, top = 0.32 * r * (1 - x / r);
    put(b, new THREE.BoxGeometry(2.6, 0.14, 0.9), M(s * x, top + 0.05, z, 0, 0, -s * Math.atan(0.32)), red);
  }
  // the cockpit: a squat armoured hump, an amber visor slit across its face
  put(b, new THREE.BoxGeometry(3.2, 1.9, 5.4), M(0, 1.5, 1.2), armour);
  put(b, new THREE.BoxGeometry(2.4, 1.2, 1.6), M(0, 1.7, 4.1, -0.5, 0, 0), dark);
  put(gl, new THREE.BoxGeometry(2.1, 0.22, 0.2), M(0, 1.95, 4.75, -0.5, 0, 0), 0xffa040);
  put(b, new THREE.BoxGeometry(1.0, 0.5, 3.6), M(0, 2.6, 0.2), bronze);
  for (const s of [1, -1]) {
    // engine pods: armoured barrels, intakes in front, nozzles behind
    put(b, new THREE.CylinderGeometry(1.7, 1.7, 9, 8), M(s * 7, 0, -4, Math.PI / 2, 0, Math.PI / 8), metal);
    put(b, new THREE.CylinderGeometry(1.85, 1.85, 1.0, 8), M(s * 7, 0, -1.2, Math.PI / 2, 0, Math.PI / 8), bronze);
    put(b, new THREE.CylinderGeometry(1.3, 1.65, 1.4, 8), M(s * 7, 0, 0.9, Math.PI / 2, 0, Math.PI / 8), dark);
    put(b, new THREE.CylinderGeometry(1.5, 1.9, 2.4, 8, 1, true), M(s * 7, 0, -9.6, Math.PI / 2, 0, Math.PI / 8), dark);
    put(gl, new THREE.CircleGeometry(1.35, 10), M(s * 7, 0, -9.0, Math.PI, 0, 0), 0xffb060);
    // the fin over each pod, a red flash on it
    put(b, new THREE.BoxGeometry(0.5, 3.4, 4.4), M(s * 7, 2.7, -6, 0, 0, s * 0.12), armour);
    put(b, new THREE.BoxGeometry(0.56, 1.1, 2.6), M(s * 7.15, 3.6, -6.4, 0, 0, s * 0.12), red);
    // twin guns slung under the pod
    for (const g of [-0.7, 0.7]) put(b, new THREE.CylinderGeometry(0.28, 0.34, 7, 6), M(s * 7 + g, -1.9, 1.6, Math.PI / 2), dark);
    // running light at the wingtip
    put(gl, new THREE.SphereGeometry(0.42, 6, 4), M(s * 8.75, 0.3, -6.2), s > 0 ? 0xff3030 : 0x40ff70); // nose +Z: +X is port (red)
  }
  return { body: merge(b), glow: merge(gl, false) };
}
