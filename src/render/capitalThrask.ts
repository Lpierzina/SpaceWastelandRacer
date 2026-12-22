import * as THREE from 'three';
import { DECK, HullKit, SHOULDER, bevelBoxGeometry, chamfered, ngon, nozzleGeometry, type Profile } from './hullKit';

const P = (u: number, v: number) => new THREE.Vector2(u, v);
import type { CapitalAttach, Detail } from './capitalRegistry';

/**
 * Thrask Hegemony hulls: built like a forge builds, not like a yard.
 *
 * - A broad armoured bow, wider than the ship behind it: a shovel of layered slabs with a bronze ram edge, red
 *   heraldic bands and amber sight slits.
 * - A segmented body: heavy, shouldered sections with gaps between them where the engineering shows (a dark core
 *   spine, coolant rings that glow amber, pipe runs and radiator fins), every gap ringed by a structural rib.
 * - A squat armoured citadel in place of a tower, triple-gun turrets and broadside casemates.
 * - Huge amber engines: two great bells and a third above, under rows of heat fins.
 *
 * The cruiser (the Iron Psalm's class) is the same forge on a lighter frame: three segments, a narrower bow, one great
 * engine between two small ones.
 *
 * Iron, bronze and red. Nothing like the Coalition's long steel-blue spines. Bow along +X.
 */

export interface ThraskSpec { L: number; kind: 'flagship' | 'dreadnought' | 'cruiser'; name?: string; detail: Detail }

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** triple-gun turret with a wedge mantlet */
function turret(k: HullKit, s: number, x: number, y: number, z: number, aim: number, flip = 1) {
  k.add('dark', new THREE.CylinderGeometry(s * 0.62, s * 0.7, s * 0.34, 8), x, y + flip * s * 0.14, z, flip < 0 ? Math.PI : 0);
  const house = bevelBoxGeometry(s * 1.25, s * 0.5, s * 1.05, s * 0.16); house.rotateY(aim);
  k.add('panel', house, x, y + flip * s * 0.46, z);
  for (const side of [-1, 0, 1]) {
    const b = new THREE.CylinderGeometry(s * 0.08, s * 0.11, s * 1.7, 6); b.rotateZ(-Math.PI / 2); b.translate(s * 1.3, 0, side * s * 0.3); b.rotateY(aim);
    k.add('dark', b, x, y + flip * s * 0.48, z);
  }
  return V(x + Math.cos(aim) * s * 2.1, y + flip * s * 0.48, z - Math.sin(aim) * s * 2.1);
}

export function buildThrask(k: HullKit, spec: ThraskSpec): CapitalAttach {
  const { L, detail } = spec, cruiser = spec.kind === 'cruiser', B = L * (cruiser ? 0.13 : 0.15), H = L * 0.1, rand = k.rand, bw = cruiser ? 0.86 : 1;
  const X = (f: number) => f * L;
  const at: CapitalAttach = { engines: [], guns: [], flak: [], fires: [], lights: [], windows: [], letters: [], cameras: {} as CapitalAttach['cameras'] };

  // ---- the core spine, seen in the gaps between the segments
  k.loft('dark', [{ x: X(-0.46), w: B * 0.5, h: H * 0.5 }, { x: X(0.16), w: B * 0.5, h: H * 0.5 }], ngon(8), true);

  // ---- the broad armoured bow: half again as wide as the body behind it, a shovel of layered slabs
  k.loft('hull', [
    { x: X(0.08), w: B * 0.98, h: H * 0.92 }, { x: X(0.16), w: B * 1.42 * bw, h: H * 1.14, y: H * 0.04 }, { x: X(0.32), w: B * 1.6 * bw, h: H * 1.1, y: H * 0.02 },
    { x: X(0.42), w: B * 1.55 * bw, h: H * 0.76, y: -H * 0.06 }, { x: X(0.5), w: B * 1.3 * bw, h: H * 0.3, y: -H * 0.15 },
  ], SHOULDER(), true);
  k.loft('panel', [{ x: X(0.15), w: B * 1.3 * bw, h: H * 0.14, y: H * 0.6 }, { x: X(0.36), w: B * 1.42 * bw, h: H * 0.14, y: H * 0.56 }, { x: X(0.46), w: B * 1.2 * bw, h: H * 0.1, y: H * 0.16 }], DECK());
  k.loft('trim', [{ x: X(0.19), w: B * 1.0, h: H * 0.12, y: H * 0.7 }, { x: X(0.36), w: B * 1.06, h: H * 0.12, y: H * 0.65 }, { x: X(0.42), w: B * 0.84, h: H * 0.1, y: H * 0.42 }], DECK());
  // the red crest slab on top, with a visor slit in its face
  k.loft('paint', [{ x: X(0.23), w: B * 0.6, h: H * 0.12, y: H * 0.78 }, { x: X(0.35), w: B * 0.64, h: H * 0.12, y: H * 0.73 }], DECK());
  k.box('glow', X(0.003), H * 0.035, B * 0.54, X(0.351), H * 0.74, 0);
  // the ram: a bronze edge across the front; cheek plates flaring off the flanks
  k.loft('trim', [{ x: X(0.47), w: B * 1.44 * bw, h: H * 0.11, y: -H * 0.16 }, { x: X(0.515), w: B * 1.3 * bw, h: H * 0.06, y: -H * 0.17 }], chamfered(0.4));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const g = bevelBoxGeometry(X(0.085), H * 0.62, B * 0.07, B * 0.015); g.rotateX(-s * 0.22);
    k.add(i === 1 ? 'trim' : 'panel', g, X(0.2 + i * 0.085), H * 0.02, s * B * (0.74 + i * 0.03) * bw);
  }
  // amber sight slits low on the bow's flanks
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box('glow', X(0.012), H * 0.03, 1.5, X(0.39 + i * 0.016), -H * 0.15, s * B * 0.785 * bw);
  at.lights.push({ p: V(X(0.5), -H * 0.05, 0), color: 0xffa040, size: B * 0.3 });

  // ---- segmented body: four angular sections, each flaring at its front like an overlapping plate, with gaps
  // where the engineering shows, and a frame rib standing proud round every gap
  const COFFIN = (): Profile => [P(0.5, -0.25), P(0.5, 0.15), P(0.22, 0.5), P(-0.22, 0.5), P(-0.5, 0.15), P(-0.5, -0.25), P(-0.25, -0.5), P(0.25, -0.5)];
  const segs = cruiser ? 3 : 4, s0 = -0.4, s1 = 0.1, gap = 0.018, segL = (s1 - s0 - gap * (segs - 1)) / segs;
  const rib = (x: number) => {
    const t = X(0.012), c = B * 0.075, zO = B * 0.6, yT = H * 0.6, yB = -H * 0.55;
    k.plate('trim', t, c, zO * 2 + c, x, yT, 0, c * 0.3);
    k.plate('dark', t, c, zO * 1.4, x, yB, 0, c * 0.3);
    for (const s of [-1, 1]) {
      k.plate('trim', t, yT - yB, c, x, (yT + yB) / 2, s * zO, c * 0.3);
      k.plate('dark', t, c * 0.8, B * 0.36, x, H * 0.38, s * B * 0.42, c * 0.2, s * 0.75);
    }
  };
  for (let i = 0; i < segs; i++) {
    const a = s0 + i * (segL + gap), b = a + segL;
    k.loft(i % 2 ? 'panel' : 'hull', [{ x: X(a), w: B * 1.02, h: H * 0.98 }, { x: X(a + 0.012), w: B * 1.08, h: H * 1.04 }, { x: X(b), w: B * 0.88, h: H * 0.86 }], COFFIN(), true);
    // a red collar round the front of each segment, amber slits behind it, a casemate gun on each flank
    k.loft('paint', [{ x: X(a + 0.016), w: B * 1.075, h: H * 1.035 }, { x: X(a + 0.03), w: B * 1.06, h: H * 1.02 }], COFFIN());
    for (const s of [-1, 1]) {
      for (let w = 0; w < 4; w++) k.box('glow', X(0.008), H * 0.03, 1.5, X(a + 0.04 + w * 0.012), H * 0.02, s * B * (0.53 - (0.04 + w * 0.012) / segL * 0.1));
      const cx = X(a + 0.022), cy = -H * 0.12;
      k.plate('dark', X(0.03), H * 0.2, B * 0.1, cx, cy, s * B * 0.56, B * 0.012);
      const bar = new THREE.CylinderGeometry(B * 0.016, B * 0.02, B * 0.22, 6); bar.rotateX(Math.PI / 2);
      k.add('dark', bar, cx, cy, s * B * 0.68);
      at.guns.push(V(cx, cy, s * B * 0.8));
    }
    if (i < segs - 1) {
      const gx = X(b + gap / 2);
      rib(gx);
      // a coolant ring glowing amber round the core, radiator fins
      const ring = new THREE.TorusGeometry(B * 0.3, B * 0.028, 6, 16); ring.rotateY(Math.PI / 2);
      k.add('glow', ring, gx, 0, 0);
      if (detail !== 'low') for (let f = 0; f < 5; f++) k.box('dark', X(gap * 0.1), H * 0.32, B * 0.5, gx - X(gap * 0.36) + f * X(gap * 0.18), -H * 0.05, 0);
      at.fires.push(V(gx, 0, B * 0.4), V(gx, 0, -B * 0.4));
    }
  }
  rib(X(s0 - 0.006)); rib(X(s1 + 0.004));
  // pipe runs along the top of the body, crossing every gap
  for (const z of [-0.3, -0.12, 0.12, 0.3]) k.bar('dark', X(s0 - 0.01), X(s1 + 0.02), H * 0.5, z * B, B * 0.05, B * 0.05, 0.4);

  // ---- the citadel: squat, armoured, sight slits all round
  const cx0 = -0.22, cx1 = -0.06;
  k.loft('hull', [{ x: X(cx0), w: B * 0.4, h: H * 0.2, y: H * 0.56 }, { x: X(cx0 + 0.03), w: B * 0.56, h: H * 0.38, y: H * 0.64 }, { x: X(cx1 - 0.02), w: B * 0.56, h: H * 0.38, y: H * 0.64 }, { x: X(cx1), w: B * 0.4, h: H * 0.24, y: H * 0.58 }], SHOULDER(), true);
  k.loft('trim', [{ x: X(cx0 + 0.04), w: B * 0.4, h: H * 0.12, y: H * 0.88 }, { x: X(cx1 - 0.03), w: B * 0.4, h: H * 0.12, y: H * 0.88 }], chamfered(0.4));
  k.bar('glow', X(cx0 + 0.035), X(cx1 - 0.025), H * 0.73, 0, B * 0.565, H * 0.025);
  k.add('dark', new THREE.ConeGeometry(B * 0.04, H * 0.9, 6), X(cx0 + 0.05), H * 1.35, 0);
  at.lights.push({ p: V(X(cx0 + 0.05), H * 1.82, 0), color: 0xff3a20, size: B * 0.14 });
  at.cameras.bridge = { pos: V(X(cx1 + 0.12), H * 1.3, B * 1.3), look: V(X((cx0 + cx1) / 2), H * 0.7, 0) };

  // ---- engines: the stern housing, heat fins, two great bells and a third above, all amber
  // (its flanks run flat from 0.485 to 0.42 L aft, with the red band at the back of that: the name has the rest)
  k.loft('hull', [{ x: X(-0.5), w: B * 1.04, h: H * 1.0 }, { x: X(-0.485), w: B * 1.16, h: H * 1.12 }, { x: X(-0.42), w: B * 1.16, h: H * 1.12 }, { x: X(-0.4), w: B * 0.96, h: H * 0.9 }], SHOULDER(), true);
  k.bar('paint', X(-0.484), X(-0.476), 0, 0, B * 1.17, H * 1.13, 0.3);
  const nF = detail === 'low' ? 5 : 9;
  for (const s of [-1, 1]) for (let i = 0; i < nF; i++) {
    const g = new THREE.BoxGeometry(X(0.075), H * 0.36, B * 0.012); g.rotateX(s * 0.5);
    k.add('dark', g, X(-0.455), H * 0.62, s * (B * 0.06 + i * B * 0.045));
  }
  const bells: [number, number, number][] = cruiser
    ? [[-H * 0.02, 0, B * 0.32], [H * 0.12, -B * 0.4, B * 0.12], [H * 0.12, B * 0.4, B * 0.12]]
    : [[-H * 0.05, -B * 0.27, B * 0.27], [-H * 0.05, B * 0.27, B * 0.27], [H * 0.42, 0, B * 0.15]];
  for (const [y, z, r] of bells) {
    k.add('dark', nozzleGeometry(r * 0.66, r, r * 1.35, detail === 'low' ? 10 : 18), X(-0.5), y, z);
    k.add('glow', new THREE.CircleGeometry(r * 0.7, 18), X(-0.5) - r * 0.22, y, z, 0, -Math.PI / 2, 0);
    // a bronze collar round each bell
    const collar = new THREE.TorusGeometry(r * 1.02, r * 0.07, 4, 18); collar.rotateY(Math.PI / 2);
    k.add('trim', collar, X(-0.5) - r * 0.05, y, z);
    at.engines.push({ p: V(X(-0.5) - r * 1.2, y, z), r });
  }
  at.cameras.stern = { pos: V(X(-0.9), H * 2, B * 2.4), look: V(X(-0.48), 0, 0) };

  // ---- guns: triple turrets on the bow and the stern, casemates down the flanks
  const tS = B * 0.13;
  at.guns.push(turret(k, tS, X(0.27), H * 0.72, 0, 0.05));
  if (!cruiser) at.guns.push(turret(k, tS, X(0.17), H * 0.66, 0, 0.25));
  at.guns.push(turret(k, tS, X(-0.33), H * 0.5, 0, Math.PI + 0.25));
  at.guns.push(turret(k, tS * 0.9, X(0.05), -H * 0.48, 0, -0.2, -1));
  // flak blisters along the shoulders
  const nPd = detail === 'low' ? 8 : detail === 'medium' ? 14 : 20;
  for (let i = 0; i < nPd; i++) {
    const s = rand() < 0.5 ? -1 : 1, x = X(-0.38 + rand() * 0.48), y = H * 0.47, z = s * B * 0.19;
    k.add('dark', new THREE.SphereGeometry(B * 0.03, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), x, y, z);
    at.flak.push(V(x, y + B * 0.03, z));
  }
  // running lights: the bow corners, the stern
  for (const s of [-1, 1]) {
    at.lights.push({ p: V(X(0.44), H * 0.2, s * B * 0.64), color: 0xff6a30, size: B * 0.12 });
    at.lights.push({ p: V(X(-0.5), H * 0.6, s * B * 0.58), color: 0xffb060, size: B * 0.1 });
  }
  at.cameras.hero = { pos: V(X(0.78), H * 2.6, B * 3.6), look: V(X(0.15), 0, 0) };
  at.cameras.broadside = { pos: V(X(0.02), H * 0.6, B * 6.5), look: V(0, 0, 0) };
  // a flagship carries her name on the engine housing (wasters still read it on her wreck at Titan's Fall)
  if (spec.name) at.letters.push({ text: spec.name, x: X(-0.4485), y: -H * 0.14, z: B * 0.58 + 0.8, len: X(0.047), h: X(0.0095) });
  return at;
}
