import * as THREE from 'three';
import { HULL, HullKit, chamfered, nozzleGeometry, type Mat, type Station } from './hullKit';
import type { CapitalAttach, Detail } from './capitalRegistry';

/**
 * Ashfall Belt Union working ships: built from what the Belt salvaged, repaired a hundred times, nothing like a warship.
 *
 * - **Salvage mothership**: a cab grafted from an old Coalition frigate prow; behind it an open truss spine with
 *   cargo containers clamped all over it (no two the same colour), a cradle underneath carrying a slab of wreck,
 *   two cranes on top (one swung out), grappling arms under the cab, a repair scaffold on one flank and an engine
 *   block that does not match: two Coalition bells and a Thrask one with its bronze collar.
 * - **Mining hauler**: a drill head and cutter ring at the bow, a row of open ore hoppers, a cab perched on top.
 *
 * Weathered plate, copper trim, orange utility paint, warm work lights. Unarmed: no guns or flak mounts, so no scene
 * ever fires from one. Never in the historical battle: the Belt came after it, to clean up. Bow along +X.
 */

export interface BeltSpec { L: number; kind: 'salvage' | 'hauler'; name?: string; detail: Detail }

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** containers and patches: mismatched on purpose */
const PATCH: Mat[] = ['hull', 'panel', 'dark', 'paint', 'hull', 'panel'];

/** a bar between two points (truss members, crane booms, cables) */
function strut(k: HullKit, mat: Mat, a: THREE.Vector3, b: THREE.Vector3, t: number) {
  const d = b.clone().sub(a), len = d.length();
  const g = new THREE.BoxGeometry(len, t, t);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize()));
  return k.add(mat, g, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** a three-fingered grapple claw at p, opening toward dir (unit) */
function claw(k: HullKit, p: THREE.Vector3, dir: THREE.Vector3, s: number) {
  const side = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(dir, side).normalize(), w = new THREE.Vector3().crossVectors(dir, u);
  k.add('dark', new THREE.CylinderGeometry(s * 0.35, s * 0.45, s * 0.5, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)), p.x, p.y, p.z);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, r = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
    const base = p.clone().addScaledVector(dir, s * 0.25).addScaledVector(r, s * 0.3);
    const knee = base.clone().addScaledVector(dir, s * 0.7).addScaledVector(r, s * 0.45), tip = knee.clone().addScaledVector(dir, s * 0.6).addScaledVector(r, -s * 0.3);
    strut(k, 'trim', base, knee, s * 0.14); strut(k, 'trim', knee, tip, s * 0.12);
  }
}

export function buildBelt(k: HullKit, spec: BeltSpec): CapitalAttach {
  return spec.kind === 'hauler' ? hauler(k, spec) : salvage(k, spec);
}

function salvage(k: HullKit, spec: BeltSpec): CapitalAttach {
  const { L, detail } = spec, B = L * 0.16, H = L * 0.12, rand = k.rand, X = (f: number) => f * L;
  const at: CapitalAttach = { engines: [], guns: [], flak: [], fires: [], lights: [], windows: [], letters: [], cameras: {} as CapitalAttach['cameras'] };

  // ---- the cab: an old Coalition frigate prow, re-plated, with a wide lit window band and orange hazard paint
  const cab: Station[] = [{ x: X(0.24), w: B * 0.78, h: H * 0.82 }, { x: X(0.36), w: B * 0.78, h: H * 0.82 }, { x: X(0.46), w: B * 0.5, h: H * 0.56, y: -H * 0.06 }, { x: X(0.5), w: B * 0.16, h: H * 0.2, y: -H * 0.12 }];
  k.loft('panel', cab, HULL(), true);
  k.loft('paint', [{ x: X(0.25), w: B * 0.79, h: H * 0.83 }, { x: X(0.27), w: B * 0.79, h: H * 0.83 }], HULL());
  for (let i = 0; i < 6; i++) k.box('paint', X(0.012), H * 0.08, 1, X(0.39 + i * 0.016), -H * 0.22, B * 0.39); // hazard stripes on the bow
  for (let i = 0; i < 6; i++) k.box('paint', X(0.012), H * 0.08, 1, X(0.39 + i * 0.016), -H * 0.22, -B * 0.39);
  at.windows.push({ x: X(0.33), y: H * 0.14, z: B * 0.39 + 0.4, len: X(0.1), h: H * 0.1, bright: true });
  // a crew module bolted on top of the cab: the Belt lives aboard
  k.plate('hull', X(0.1), H * 0.36, B * 0.5, X(0.3), H * 0.58, 0, B * 0.03);
  at.windows.push({ x: X(0.3), y: H * 0.62, z: B * 0.25 + 0.3, len: X(0.08), h: H * 0.06, bright: true });
  k.add('dark', new THREE.CylinderGeometry(B * 0.01, B * 0.016, H * 0.7, 5), X(0.27), H * 1.1, B * 0.12);
  at.lights.push({ p: V(X(0.27), H * 1.46, B * 0.12), color: 0xffa030, size: B * 0.16 });
  // patches: mismatched replacement plates over the cab
  for (let i = 0; i < (detail === 'low' ? 4 : 10); i++) {
    const s = rand() < 0.5 ? -1 : 1;
    k.plate(PATCH[Math.floor(rand() * PATCH.length)], X(0.02 + rand() * 0.04), H * (0.1 + rand() * 0.2), B * 0.02, X(0.26 + rand() * 0.14), H * (rand() - 0.5) * 0.5, s * B * 0.395, B * 0.005);
  }

  // ---- the open truss spine: four longerons, square frames, alternating diagonals
  const t0 = X(-0.36), t1 = X(0.24), ty = H * 0.34, tz = B * 0.34, bays = detail === 'low' ? 6 : 10, bl = (t1 - t0) / bays;
  const C: [number, number][] = [[ty, tz], [ty, -tz], [-ty, -tz], [-ty, tz]];
  for (const [y, z] of C) k.bar('dark', t0, t1, y, z, B * 0.05, B * 0.05, 0.3);
  for (let i = 0; i <= bays; i++) {
    const x = t0 + i * bl;
    for (let c = 0; c < 4; c++) { const [y0, z0] = C[c], [y1, z1] = C[(c + 1) % 4]; strut(k, 'trim', V(x, y0, z0), V(x, y1, z1), B * 0.035); }
    if (i < bays) for (let c = 0; c < 4; c++) {
      const [y0, z0] = C[c], [y1, z1] = C[(c + 1) % 4], flip = (i + c) % 2;
      strut(k, 'dark', V(x, flip ? y0 : y1, flip ? z0 : z1), V(x + bl, flip ? y1 : y0, flip ? z1 : z0), B * 0.022);
    }
  }
  k.loft('dark', [{ x: t0, w: B * 0.22, h: H * 0.22 }, { x: t1, w: B * 0.22, h: H * 0.22 }], chamfered(0.3), true); // the keel pipe inside
  // containers clamped to the truss: no two alike, some bays empty
  for (let i = 0; i < bays; i++) for (const [y, z, d, ry] of [[ty + H * 0.12, 0, B * 0.5, 0], [0, tz + B * 0.1, B * 0.18, 0], [0, -tz - B * 0.1, B * 0.18, 0]] as const) {
    if (rand() < 0.22) continue;
    const h = y === 0 ? H * (0.4 + rand() * 0.25) : H * (0.18 + rand() * 0.06);
    k.plate(PATCH[Math.floor(rand() * PATCH.length)], bl * 0.86, h, d, t0 + (i + 0.5) * bl, y + (y === 0 ? (rand() - 0.5) * H * 0.2 : 0), z, B * 0.01, 0, ry, 0);
  }
  // the salvage cradle underneath, carrying a slab of somebody's wreck
  for (const x of [X(-0.22), X(0.04)]) for (const s of [-1, 1]) strut(k, 'trim', V(x, -ty, s * tz), V(x, -H * 0.95, s * B * 0.42), B * 0.04);
  k.loft('dark', [{ x: X(-0.3), w: B * 0.7, h: H * 0.34, y: -H * 0.9 }, { x: X(-0.18), w: B * 0.78, h: H * 0.42, y: -H * 0.94 }, { x: X(0.02), w: B * 0.74, h: H * 0.36, y: -H * 0.92 }, { x: X(0.1), w: B * 0.5, h: H * 0.24, y: -H * 0.88 }], HULL(), true);
  for (let i = 0; i < 4; i++) k.box('burn', X(0.008), H * 0.05, B * 0.3, X(-0.29 + i * 0.12), -H * 0.82, (rand() - 0.5) * B * 0.3); // cutting seams still cooling

  // ---- two cranes on top: one stowed along the spine, one swung out over the side, hook down
  for (const [cx, swing, reach] of [[X(-0.05), 0.15, 0.32], [X(-0.28), -1.35, 0.26]] as const) {
    const base = V(cx, ty + H * 0.12, 0);
    k.add('dark', new THREE.CylinderGeometry(B * 0.08, B * 0.1, H * 0.16, 8), base.x, base.y + H * 0.08, base.z);
    const tip = V(cx + Math.cos(swing) * X(reach), base.y + H * 0.55, -Math.sin(swing) * X(reach));
    strut(k, 'paint', V(cx, base.y + H * 0.18, 0), tip, B * 0.045);
    strut(k, 'dark', V(cx, base.y + H * 0.18, 0), V(cx - Math.cos(swing) * X(0.05), base.y + H * 0.3, Math.sin(swing) * X(0.05)), B * 0.04); // counterweight arm
    k.plate('trim', X(0.03), H * 0.12, B * 0.12, cx - Math.cos(swing) * X(0.06), base.y + H * 0.3, Math.sin(swing) * X(0.06), B * 0.01);
    const hook = tip.clone().add(V(0, -H * (swing < 0 ? 1.4 : 0.35), 0));
    strut(k, 'dark', tip, hook, B * 0.008);
    claw(k, hook, V(0, -1, 0), B * 0.12);
    at.lights.push({ p: tip.clone().add(V(0, B * 0.05, 0)), color: 0xfff0c8, size: B * 0.22 }); // work light
  }
  // ---- grappling arms under the cab, reaching forward
  for (const s of [-1, 1]) {
    const a = V(X(0.3), -H * 0.4, s * B * 0.25), b = V(X(0.42), -H * 0.75, s * B * 0.34), c = V(X(0.53), -H * 0.6, s * B * 0.3);
    strut(k, 'trim', a, b, B * 0.05); strut(k, 'trim', b, c, B * 0.04);
    k.add('dark', new THREE.SphereGeometry(B * 0.04, 6, 4), b.x, b.y, b.z);
    claw(k, c, V(1, 0.2, 0).normalize(), B * 0.1);
  }
  // ---- a repair scaffold on the port flank: a grid of poles, planks and a work light
  const sx0 = X(-0.3), sx1 = X(-0.12), sz = -tz - B * 0.32;
  for (let i = 0; i <= 3; i++) strut(k, 'dark', V(sx0 + i * (sx1 - sx0) / 3, -ty, sz), V(sx0 + i * (sx1 - sx0) / 3, ty, sz), B * 0.012);
  for (let j = 0; j <= 3; j++) k.box('trim', sx1 - sx0, B * 0.01, B * 0.06, (sx0 + sx1) / 2, -ty + j * (2 * ty) / 3, sz);
  at.lights.push({ p: V((sx0 + sx1) / 2, ty, sz - B * 0.05), color: 0xfff0c8, size: B * 0.16 });

  // ---- the engine block, and three engines that came off three different ships
  k.loft('hull', [{ x: X(-0.5), w: B * 0.86, h: H * 0.9 }, { x: X(-0.47), w: B * 0.96, h: H * 1.0 }, { x: X(-0.38), w: B * 0.96, h: H * 1.0 }, { x: X(-0.36), w: B * 0.8, h: H * 0.84 }], HULL(), true);
  for (let i = 0; i < 8; i++) k.box(i % 2 ? 'paint' : 'dark', X(0.012), H * 0.1, 1, X(-0.46 + i * 0.012), H * 0.42, B * 0.485);
  const bells: [number, number, number, boolean][] = [[-H * 0.12, -B * 0.24, B * 0.17, false], [-H * 0.12, B * 0.24, B * 0.15, false], [H * 0.3, 0, B * 0.14, true]];
  for (const [y, z, r, thrask] of bells) {
    k.add('dark', nozzleGeometry(r * 0.62, r, r * (thrask ? 1.3 : 1.55), thrask ? 12 : 16), X(-0.5), y, z);
    k.add('glow', new THREE.CircleGeometry(r * 0.66, 16), X(-0.5) - r * 0.22, y, z, 0, -Math.PI / 2, 0);
    if (thrask) { const collar = new THREE.TorusGeometry(r * 1.02, r * 0.08, 4, 14); collar.rotateY(Math.PI / 2); k.add('trim', collar, X(-0.5) - r * 0.05, y, z); }
    at.engines.push({ p: V(X(-0.5) - r * 1.25, y, z), r });
  }
  // floodlights and running lights: warm, practical, not pretty
  for (const s of [-1, 1]) {
    at.lights.push({ p: V(X(0.24), H * 0.45, s * B * 0.4), color: 0xfff0c8, size: B * 0.2 });
    at.lights.push({ p: V(X(-0.5), H * 0.5, s * B * 0.5), color: 0xffa030, size: B * 0.12 });
  }
  if (spec.name) for (const s of [1]) at.letters.push({ text: spec.name, x: X(0.34), y: H * 0.1, z: s * (B * 0.405 + 0.6), len: X(0.1), h: X(0.0125) }); // the flat of the forward flank
  at.cameras.hero = { pos: V(X(0.8), H * 2.4, B * 4), look: V(X(0.1), 0, 0) };
  at.cameras.broadside = { pos: V(X(0), H * 0.6, B * 6.5), look: V(X(-0.02), 0, 0) };
  at.cameras.stern = { pos: V(X(-0.9), H * 1.8, B * 2.6), look: V(X(-0.45), 0, 0) };
  at.cameras.bridge = { pos: V(X(0.42), H * 1.0, B * 1.6), look: V(X(0.3), H * 0.4, 0) };
  return at;
}

function hauler(k: HullKit, spec: BeltSpec): CapitalAttach {
  const { L, detail } = spec, B = L * 0.17, H = L * 0.15, rand = k.rand, X = (f: number) => f * L;
  const at: CapitalAttach = { engines: [], guns: [], flak: [], fires: [], lights: [], windows: [], letters: [], cameras: {} as CapitalAttach['cameras'] };
  // ---- the drill head: a stepped cone, a cutter ring with teeth, a collar
  k.loft('hull', [{ x: X(0.28), w: B * 0.9, h: H * 0.86 }, { x: X(0.34), w: B * 0.9, h: H * 0.86 }, { x: X(0.37), w: B * 0.7, h: H * 0.68 }], chamfered(0.3), true);
  k.add('dark', new THREE.ConeGeometry(B * 0.38, X(0.14), 10).rotateZ(-Math.PI / 2), X(0.44), 0, 0);
  const ring = new THREE.TorusGeometry(B * 0.36, B * 0.05, 6, 20); ring.rotateY(Math.PI / 2); k.add('trim', ring, X(0.38), 0, 0);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box('trim', X(0.02), B * 0.05, B * 0.05, X(0.39), Math.sin(a) * B * 0.42, Math.cos(a) * B * 0.42, a, 0, 0); }
  for (let i = 0; i < 6; i++) k.box('paint', X(0.008), H * 0.88, 1, X(0.29 + i * 0.01), 0, 0, 0, 0, 0); // a hazard collar
  // ---- the ore hoppers: open-topped bins, each a different patch-up job, heaped with ore
  const nH = 4, h0 = X(-0.32), h1 = X(0.27), hl = (h1 - h0) / nH;
  k.bar('dark', X(-0.4), X(0.3), -H * 0.3, 0, B * 0.3, H * 0.2, 0.3);
  for (let i = 0; i < nH; i++) {
    const x = h0 + (i + 0.5) * hl, mat = PATCH[Math.floor(rand() * 3)];
    k.loft(mat, [{ x: x - hl * 0.45, w: B * 0.8, h: H * 0.6, y: H * 0.06 }, { x: x + hl * 0.45, w: B * 0.8, h: H * 0.6, y: H * 0.06 }], chamfered(0.25), true);
    k.bar('paint', x - hl * 0.46, x + hl * 0.46, H * 0.12, B * 0.405, 1, H * 0.06);
    k.bar('paint', x - hl * 0.46, x + hl * 0.46, H * 0.12, -B * 0.405, 1, H * 0.06);
    const nOre = detail === 'low' ? 3 : 7;
    for (let j = 0; j < nOre; j++) { const g = new THREE.DodecahedronGeometry(B * (0.08 + rand() * 0.08), 0); k.add('dark', g, x + (rand() - 0.5) * hl * 0.7, H * 0.36 + rand() * H * 0.08, (rand() - 0.5) * B * 0.55, rand() * 3, rand() * 3, 0); }
  }
  // ---- the cab, perched on the front hopper
  k.plate('panel', X(0.08), H * 0.3, B * 0.42, X(0.2), H * 0.52, 0, B * 0.03);
  at.windows.push({ x: X(0.2), y: H * 0.56, z: B * 0.21 + 0.3, len: X(0.06), h: H * 0.07, bright: true });
  at.lights.push({ p: V(X(0.25), H * 0.72, 0), color: 0xfff0c8, size: B * 0.25 });
  // ---- engines: a housing and two bells, one bigger than the other
  k.loft('hull', [{ x: X(-0.5), w: B * 0.7, h: H * 0.7 }, { x: X(-0.46), w: B * 0.8, h: H * 0.8 }, { x: X(-0.34), w: B * 0.8, h: H * 0.8 }], chamfered(0.3), true);
  for (const [z, r] of [[-B * 0.18, B * 0.15], [B * 0.18, B * 0.12]] as const) {
    k.add('dark', nozzleGeometry(r * 0.62, r, r * 1.5, 12), X(-0.5), 0, z);
    k.add('glow', new THREE.CircleGeometry(r * 0.66, 12), X(-0.5) - r * 0.22, 0, z, 0, -Math.PI / 2, 0);
    at.engines.push({ p: V(X(-0.5) - r * 1.25, 0, z), r });
  }
  for (const s of [-1, 1]) at.lights.push({ p: V(X(-0.48), H * 0.4, s * B * 0.4), color: 0xffa030, size: B * 0.12 });
  if (spec.name) at.letters.push({ text: spec.name, x: h0 + 1.5 * hl, y: 0, z: B * 0.4 + 0.6, len: X(0.1), h: X(0.0125) }); // on the second hopper, under its stripe
  at.cameras.hero = { pos: V(X(0.8), H * 2, B * 3.4), look: V(X(0.1), 0, 0) };
  at.cameras.broadside = { pos: V(0, H * 0.5, B * 6), look: V(0, 0, 0) };
  at.cameras.stern = { pos: V(X(-0.9), H * 1.5, B * 2.4), look: V(X(-0.45), 0, 0) };
  at.cameras.bridge = { pos: V(X(0.35), H * 0.9, B * 1.4), look: V(X(0.2), H * 0.5, 0) };
  return at;
}
