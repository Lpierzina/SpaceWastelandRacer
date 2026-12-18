import * as THREE from 'three';
import { HullKit, ngon, nozzleGeometry, type Station } from './hullKit';
import type { CapitalAttach, Detail } from './capitalRegistry';

/**
 * The Choir's drone carrier: a ship built for minds, not crews.
 *
 * - An inverted triangular keel, flat on top and knife-edged below, in obsidian plate, with cyan channels running
 *   along its edges: light where the architecture is, not neon everywhere.
 * - Its middle is open: a triangular lattice with the core glowing inside it, where a crewed ship would keep a
 *   bridge. There is no bridge, no windows, nowhere for a person to stand.
 * - Two outrigger hulls on angled struts, each carrying a rack of docked drones underneath.
 * - Distributed propulsion: a grid of small bells at every stern instead of a few big engines.
 * - Sensor clusters at the prow and along the spine.
 *
 * Not in the historical battle: at Lyra's Veil the Choir was the 7th Fleet's interceptor wing and flew no capital
 * ships. The registry marks it so; scenes set at the Veil never build it. Bow along +X.
 */

export interface ChoirSpec { L: number; detail: Detail }

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** an inverted triangle: a flat top and a keel edge below (runs up the +Z flank first, as the loft wants) */
const KEEL = () => ngon(3, -Math.PI / 2);

export function buildChoir(k: HullKit, spec: ChoirSpec): CapitalAttach {
  const { L, detail } = spec, B = L * 0.13, H = L * 0.11, rand = k.rand, X = (f: number) => f * L;
  const at: CapitalAttach = { engines: [], guns: [], flak: [], fires: [], lights: [], windows: [], letters: [], cameras: {} as CapitalAttach['cameras'] };
  // the triangle's corners, for the keel's height h and width w: the top corners sit at y = h/4, z = +-0.433 w
  const topY = (h: number) => h * 0.25, cornerZ = (w: number) => w * 0.433, keelY = (h: number) => -h * 0.5;

  // ---- the keel, in two pieces either side of the open lattice
  const aft: Station[] = [{ x: X(-0.47), w: B * 0.72, h: H * 0.62 }, { x: X(-0.42), w: B, h: H }, { x: X(-0.1), w: B, h: H }];
  const fore: Station[] = [{ x: X(0.12), w: B, h: H }, { x: X(0.3), w: B * 0.94, h: H * 0.92 }, { x: X(0.44), w: B * 0.5, h: H * 0.5, y: -H * 0.04 }, { x: X(0.5), w: B * 0.08, h: H * 0.1, y: -H * 0.08 }];
  k.loft('hull', aft, KEEL(), true);
  k.loft('hull', fore, KEEL(), true);
  // facets: darker armour plates set into the flanks, angled like scales
  const nScale = detail === 'low' ? 6 : 12;
  for (const s of [-1, 1]) for (let i = 0; i < nScale; i++) {
    const f = -0.4 + i * (0.84 / nScale); if (f > -0.12 && f < 0.12) continue;
    // a scale lying on the sloped flank (tilted out and down like the flank itself)
    const plate = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-X(0.055), H * 0.2), new THREE.Vector2(-X(0.055), -H * 0.14)]));
    const tilt = Math.atan2(cornerZ(B), H * 0.75);
    plate.rotateX(s > 0 ? tilt : Math.PI - tilt);
    k.add('panel', plate, X(f + 0.05), -H * 0.125 + Math.sin(tilt) * -0.6, s * (cornerZ(B) * 0.5 + Math.cos(tilt) * 0.6));
  }
  // cyan channels along the keel's three edges: dashes, not a neon tube; broken where the lattice opens
  for (const [xa, xb, w, h] of [[-0.41, -0.11, B, H], [0.13, 0.36, B, H]] as const) for (let a = xa; a < xb - 0.01; a += 0.07) {
    const b = Math.min(a + 0.042, xb);
    k.bar('glow', X(a), X(b), keelY(h) + B * 0.02, 0, B * 0.02, B * 0.02);
    for (const s of [-1, 1]) k.bar('glow', X(a + 0.014), X(Math.min(b + 0.014, xb)), topY(h) - B * 0.012, s * (cornerZ(w) - B * 0.01), B * 0.016, B * 0.016);
  }
  // a dorsal blade: a tall, thin triangular vane, and two smaller ones behind it
  for (const [x0, x1, h] of [[0.02, 0.28, 1.0], [-0.3, -0.18, 0.55], [-0.42, -0.33, 0.45]] as const) {
    k.loft('panel', [{ x: X(x0), w: B * 0.05, h: H * 0.04, y: topY(H) }, { x: X(x0 + (x1 - x0) * 0.25), w: B * 0.07, h: H * h, y: topY(H) + H * h * 0.5 }, { x: X(x1), w: B * 0.04, h: H * 0.04, y: topY(H) }], ngon(4, 0), true);
    k.bar('glow', X(x0 + (x1 - x0) * 0.2), X(x0 + (x1 - x0) * 0.32), topY(H) + H * h * 0.9, 0, B * 0.075, H * 0.015);
  }

  // ---- the open lattice and the core inside it (where a crewed ship keeps its bridge)
  const lx0 = X(-0.1), lx1 = X(0.12), corners: [number, number][] = [[keelY(H), 0], [topY(H), cornerZ(B)], [topY(H), -cornerZ(B)]];
  for (const [y, z] of corners) k.bar('dark', lx0, lx1, y, z, B * 0.05, B * 0.05, 0.3);
  const bays = 4, bl = (lx1 - lx0) / bays;
  for (let i = 0; i <= bays; i++) {
    const x = lx0 + i * bl;
    for (let c = 0; c < 3; c++) { // the triangular frame at each station, and a diagonal brace to the next
      const [y0, z0] = corners[c], [y1, z1] = corners[(c + 1) % 3], len = Math.hypot(y1 - y0, z1 - z0);
      const g = new THREE.BoxGeometry(B * 0.035, len, B * 0.035); g.rotateX(Math.atan2(z1 - z0, y1 - y0));
      k.add('trim', g, x, (y0 + y1) / 2, (z0 + z1) / 2);
      if (i < bays) {
        const d = new THREE.BoxGeometry(Math.hypot(bl, len), B * 0.02, B * 0.02);
        d.rotateZ(Math.atan2(len, bl) * (i % 2 ? 1 : -1)); d.rotateX(Math.atan2(z1 - z0, y1 - y0));
        k.add('dark', d, x + bl / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      }
    }
  }
  k.add('glow', new THREE.CylinderGeometry(B * 0.1, B * 0.1, lx1 - lx0 - X(0.04), 6), (lx0 + lx1) / 2, -H * 0.04, 0, 0, 0, Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.TorusGeometry(B * 0.22, B * 0.02, 4, 6); ring.rotateY(Math.PI / 2);
    k.add('trim', ring, lx0 + (i + 0.5) * (lx1 - lx0) / 3, -H * 0.04, 0);
  }
  at.lights.push({ p: V((lx0 + lx1) / 2, -H * 0.04, 0), color: 0x7ff4ff, size: B * 0.55 });

  // ---- outriggers on angled struts, each with a rack of docked drones underneath
  const oz = B * 1.0, oy = -H * 0.18, ow = B * 0.34, oh = H * 0.32;
  for (const s of [-1, 1]) {
    k.loft('panel', [{ x: X(-0.44), w: ow * 0.7, h: oh * 0.7, y: oy, z: s * oz }, { x: X(-0.4), w: ow, h: oh, y: oy, z: s * oz }, { x: X(0.18), w: ow, h: oh, y: oy, z: s * oz }, { x: X(0.3), w: ow * 0.1, h: oh * 0.2, y: oy - oh * 0.1, z: s * oz }], KEEL(), true);
    for (let a = -0.39; a < 0.16; a += 0.08) k.bar('glow', X(a), X(Math.min(a + 0.04, 0.17)), oy + keelY(oh) + B * 0.015, s * oz, B * 0.016, B * 0.016);
    for (const f of [-0.32, -0.05, 0.14]) { // struts: flat angled blades from the keel's top corner to the outrigger
      const y0 = topY(H) * 0.5, z0 = cornerZ(B) * 0.8, y1 = oy + topY(oh), z1 = oz, len = Math.hypot(y1 - y0, z1 - z0);
      const g = new THREE.BoxGeometry(X(0.05), B * 0.03, len); g.rotateX(s * Math.atan2(y1 - y0, z1 - z0) * -1);
      k.add('hull', g, X(f), (y0 + y1) / 2, s * (z0 + z1) / 2);
    }
    const nD = detail === 'low' ? 4 : 8;
    for (let i = 0; i < nD; i++) {
      const x = X(-0.34 + i * (0.46 / nD)), y = oy + keelY(oh) - B * 0.05;
      k.box('dark', X(0.03), B * 0.02, B * 0.16, x, y + B * 0.03, s * oz);
      // a docked drone: a flat diamond with a cyan eye
      const d = new THREE.OctahedronGeometry(1, 0); d.scale(X(0.022), B * 0.025, B * 0.06);
      k.add('hull', d, x, y - B * 0.01, s * oz);
      k.box('glow', X(0.004), B * 0.01, B * 0.02, x + X(0.02), y - B * 0.01, s * oz);
    }
    // the outrigger's own engines: a short row of small bells
    for (const dz of [-0.25, 0.25]) {
      const r = ow * 0.16, z = s * oz + dz * ow;
      k.add('dark', nozzleGeometry(r * 0.6, r, r * 1.4, 6), X(-0.44), oy, z);
      k.add('glow', new THREE.CircleGeometry(r * 0.62, 6), X(-0.44) - r * 0.2, oy, z, 0, -Math.PI / 2, 0);
      at.engines.push({ p: V(X(-0.44) - r * 1.2, oy, z), r });
    }
    at.lights.push({ p: V(X(0.3), oy, s * oz), color: 0x7ff4ff, size: B * 0.12 });
    at.cameras.broadside ??= { pos: V(X(0.05), H * 0.5, B * 7), look: V(X(0.02), 0, 0) };
  }

  // ---- distributed propulsion: a grid of small bells across the keel's stern
  const rows = detail === 'low' ? 2 : 3;
  for (let r = 0; r < rows; r++) for (let c = 0; c < rows - r; c++) { // an inverted triangle of bells, like the keel
    const y = topY(H * 0.62) - (r + 0.5) * (H * 0.62 * 0.72) / rows, z = (c - (rows - r - 1) / 2) * B * 0.16, rr = B * 0.06;
    k.add('dark', nozzleGeometry(rr * 0.6, rr, rr * 1.5, 6), X(-0.47), y, z);
    k.add('glow', new THREE.CircleGeometry(rr * 0.62, 6), X(-0.47) - rr * 0.2, y, z, 0, -Math.PI / 2, 0);
    at.engines.push({ p: V(X(-0.47) - rr * 1.2, y, z), r: rr });
  }

  // ---- sensor clusters: faceted pods at the prow and down the spine, each with a cyan eye
  const nS = detail === 'low' ? 4 : 9;
  for (let i = 0; i < nS; i++) {
    const f = i < 3 ? 0.36 + i * 0.04 : -0.4 + rand() * 0.75; if (f > -0.12 && f < 0.14) continue;
    const s = rand() < 0.5 ? -1 : 1, z = i < 3 ? 0 : s * B * (0.1 + rand() * 0.2), y = topY(H) * (i < 3 ? 0.6 : 1) + B * 0.03;
    const g = new THREE.OctahedronGeometry(B * (0.035 + rand() * 0.03), 0);
    k.add('dark', g, X(f), y, z);
    k.box('glow', B * 0.015, B * 0.015, B * 0.015, X(f) + B * 0.03, y, z);
    at.flak.push(V(X(f), y + B * 0.05, z));
  }
  // where the drones launch from: the outrigger noses; the guns are the drones themselves
  for (const s of [-1, 1]) at.guns.push(V(X(0.3), oy, s * oz));
  at.lights.push({ p: V(X(0.5), -H * 0.08, 0), color: 0x7ff4ff, size: B * 0.2 });

  at.cameras.hero = { pos: V(X(0.78), H * 2.4, B * 4.6), look: V(X(0.12), 0, 0) };
  at.cameras.stern = { pos: V(X(-0.85), H * 1.8, B * 3), look: V(X(-0.45), 0, 0) };
  at.cameras.bridge = { pos: V(X(0.01), H * 0.6, B * 1.6), look: V(X(0.01), -H * 0.04, 0) }; // the core in its lattice
  // a chamfered cap over the lattice's ends, so the keel pieces read as finished, not cut
  for (const x of [lx0, lx1]) k.loft('trim', [{ x: x - X(0.004), w: B * 1.02, h: H * 1.02 }, { x: x + X(0.004), w: B * 1.02, h: H * 1.02 }], KEEL());
  return at;
}
