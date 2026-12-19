import * as THREE from 'three';
import { DECK, HULL, HullKit, bevelBoxGeometry, chamfered, nozzleGeometry, type Station } from './hullKit';
import type { CapitalAttach, Detail } from './capitalRegistry';

/**
 * Coalition 7th Fleet hulls: one design language, two sizes.
 *
 * - CSV Dauntless (fleet carrier, the flagship): a long armoured spine with a chamfered keel, a stepped prow, two
 *   flight decks layered over it (the lower one overhanging both flanks with a runway on each side, the upper one
 *   riding on the spine), hangar galleries between them, an island tower offset to port with a twin mast, white
 *   runway lines, prow chevrons and fleet bands, her name on both bows, and a blue-white engine block of three big
 *   bells and four small ones.
 * - Line cruiser: the same spine, prow and engines, one flight deck, a low superstructure in place of the island.
 * - Battleship (the titans: Sovereign, Cinder Crown, Aurelian, Last Light): no flight deck; an armoured citadel down
 *   the spine, six main turrets superfiring fore and aft, a centre-line bridge tower, and a gun gallery down each
 *   flank whose casemate barrels the wasters race past on Titan's Fall.
 * - Frigate: the escort; the same prow and spine on a short hull, one turret, a sensor mast, two engines.
 *
 * Steel-blue plate, white markings, gunmetal machinery. Bow along +X.
 */

export type CoalitionKind = 'carrier' | 'cruiser' | 'battleship' | 'frigate';
export interface CoalitionSpec { L: number; kind: CoalitionKind; name?: string; detail: Detail }

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** heavy twin turret: a chamfered drum, a sloped gunhouse and two long barrels, aiming `aim` (radians, 0 = bow) */
function turret(k: HullKit, s: number, x: number, y: number, z: number, aim: number, flip = 1) {
  k.add('dark', new THREE.CylinderGeometry(s * 0.55, s * 0.62, s * 0.3, 8), x, y + flip * s * 0.12, z, flip < 0 ? Math.PI : 0);
  const house = bevelBoxGeometry(s * 1.1, s * 0.42, s * 0.8, s * 0.12); house.rotateY(aim);
  k.add('panel', house, x, y + flip * s * 0.4, z);
  for (const side of [-1, 1]) {
    const b = new THREE.CylinderGeometry(s * 0.07, s * 0.09, s * 1.9, 8); b.rotateZ(-Math.PI / 2); b.translate(s * 1.3, 0, side * s * 0.2); b.rotateY(aim);
    k.add('dark', b, x, y + flip * s * 0.42, z);
    const m = new THREE.CylinderGeometry(s * 0.11, s * 0.11, s * 0.22, 8); m.rotateZ(-Math.PI / 2); m.translate(s * 2.2, 0, side * s * 0.2); m.rotateY(aim);
    k.add('dark', m, x, y + flip * s * 0.42, z);
  }
  return V(x + Math.cos(aim) * s * 2.3, y + flip * s * 0.42, z - Math.sin(aim) * s * 2.3);
}

/** point-defence mount: a small drum and two short barrels */
function flakMount(k: HullKit, s: number, x: number, y: number, z: number, dir: number, rand: () => number) {
  k.add('dark', new THREE.CylinderGeometry(s * 0.5, s * 0.6, s * 0.5, 6), x, y + dir * s * 0.25, z);
  const a = rand() * Math.PI * 2;
  for (const side of [-1, 1]) {
    const b = new THREE.BoxGeometry(s * 1.4, s * 0.14, s * 0.14); b.translate(s * 0.7, 0, side * s * 0.18); b.rotateZ(dir * (0.3 + rand() * 0.5)); b.rotateY(a);
    k.add('dark', b, x, y + dir * s * 0.55, z);
  }
  return V(x, y + dir * s * 0.6, z);
}

/**
 * The Dauntless's flag bridge: everything of the island above its base block (x0, y0, z0 is the top of the base), so it
 * can be built on the ship or on its own (torn off and drifting). Window strips and the mast light go into `at`.
 */
function islandTop(k: HullKit, at: CapitalAttach, iX: number, y0: number, iZ: number, L: number, B: number, H: number, V: (x: number, y: number, z: number) => THREE.Vector3) {
  const X = (f: number) => f * L, iY = y0 - H * 0.5;
  k.plate('panel', X(0.08), H * 0.42, B * 0.22, iX - X(0.005), iY + H * 0.7, iZ, B * 0.03);
  k.plate('hull', X(0.086), H * 0.2, B * 0.3, iX + X(0.004), iY + H * 1.0, iZ, B * 0.025);
  k.plate('panel', X(0.05), H * 0.16, B * 0.16, iX - X(0.01), iY + H * 1.18, iZ, B * 0.02);
  k.box('paint', X(0.087), H * 0.025, B * 0.302, iX + X(0.004), iY + H * 0.88, iZ);
  // the bridge's forward face: a raked window band and armoured shutters over it
  k.plate('dark', B * 0.02, H * 0.09, B * 0.28, iX + X(0.047), iY + H * 1.0, iZ, B * 0.006, 0, 0, -0.35);
  for (const dz of [-1, 0, 1]) k.box('trim', B * 0.024, H * 0.012, B * 0.07, iX + X(0.048), iY + H * 1.055, iZ + dz * B * 0.09, 0, 0, -0.35);
  at.windows.push({ x: iX + X(0.004), y: iY + H * 1.0, z: iZ + B * 0.151, len: X(0.08), h: H * 0.07, bright: true });
  at.windows.push({ x: iX + X(0.004), y: iY + H * 1.0, z: -(iZ - B * 0.151), len: X(0.08), h: H * 0.07, bright: true, side: -1 });
  for (const dz of [-1, 1]) k.add('dark', new THREE.CylinderGeometry(B * 0.008, B * 0.014, H * 0.9, 6), iX - X(0.012), iY + H * 1.7, iZ + dz * B * 0.04);
  k.box('dark', B * 0.012, B * 0.012, B * 0.2, iX - X(0.012), iY + H * 1.9, iZ);
  k.add('dark', new THREE.CylinderGeometry(B * 0.09, B * 0.04, B * 0.02, 14), iX + X(0.03), iY + H * 1.36, iZ, 0.5, 0, 0.4);
  at.lights.push({ p: V(iX - X(0.012), iY + H * 2.16, iZ), color: 0xff4038, size: B * 0.16 });
}

/**
 * the island's base where the bridge tore away: bent plates standing up round the rim, frame stubs, a dark open well.
 * All of it stays inside the bridge's lower block, so a flag bridge mounted on top (the opening, before the tear) hides it.
 */
function tornIslandTop(k: HullKit, iX: number, y0: number, iZ: number, w: number, d: number, H: number) {
  k.box('dark', w * 0.78, H * 0.02, d * 0.8, iX, y0 + H * 0.005, iZ);
  const lean = [0.5, -0.3, 0.7, -0.6, 0.25, -0.45];
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1, x = iX - w * 0.3 + (i >> 1) * w * 0.3;
    k.plate('hull', w * 0.16, H * (0.1 + (i % 3) * 0.04), d * 0.05, x, y0 + H * 0.06, iZ + side * d * 0.3, d * 0.01, side * lean[i] * 0.6, 0, lean[5 - i] * 0.4);
  }
  for (let i = 0; i < 5; i++) k.box('dark', w * 0.025, H * (0.12 + (i % 2) * 0.1), d * 0.78, iX - w * 0.36 + i * w * 0.18, y0 + H * 0.06, iZ, 0, 0, (i - 2) * 0.12);
  k.box('burn', w * 0.7, H * 0.004, d * 0.6, iX, y0 + H * 0.02, iZ);
}

/**
 * The Dauntless's flag bridge on its own, torn off at the island's base: the same recipe as on the ship, with a ragged
 * underside (bent plates hanging off, frame stubs, a cable bundle). Local frame: the tear at y = 0, the bridge above it,
 * facing +X like the ship. `L` is the ship's length (2200 by default), so it matches the hull it came off.
 */
export function buildFlagBridge(k: HullKit, L = 2200): CapitalAttach {
  const B = L * 0.105, H = L * 0.07, X = (f: number) => f * L;
  const at: CapitalAttach = { engines: [], guns: [], flak: [], fires: [], lights: [], windows: [], letters: [], cameras: {} as CapitalAttach['cameras'] };
  islandTop(k, at, 0, 0, 0, L, B, H, V);
  // what it tore away with: the top of the base block, ragged, and the frames and cables that held it
  k.plate('hull', X(0.1), H * 0.08, B * 0.26, 0, -H * 0.03, 0, B * 0.02);
  const hang = [0.6, -0.4, 0.9, -0.7, 0.35];
  for (let i = 0; i < 5; i++) k.plate(i % 2 ? 'panel' : 'hull', X(0.022), H * 0.16, B * 0.04, -X(0.04) + i * X(0.02), -H * 0.12, (i % 2 ? 1 : -1) * B * 0.12, B * 0.008, hang[i], 0, hang[4 - i] * 0.5);
  for (let i = 0; i < 4; i++) k.box('dark', X(0.004), H * 0.2, B * 0.22, -X(0.035) + i * X(0.023), -H * 0.1, 0, 0, 0, (i - 1.5) * 0.25);
  for (let i = 0; i < 5; i++) k.add('dark', new THREE.CylinderGeometry(B * 0.006, B * 0.006, H * (0.25 + i * 0.05), 5), X(0.02) + i * X(0.004), -H * 0.18, (i - 2) * B * 0.03, 0.3 * (i - 2), 0, 0.5);
  at.fires.push(V(0, -H * 0.06, 0));
  at.cameras.hero = { pos: V(X(0.12), H * 0.6, B * 0.9), look: V(0, H * 0.4, 0) };
  return at;
}

export function buildCoalition(k: HullKit, spec: CoalitionSpec): CapitalAttach {
  const { L, kind, detail } = spec, carrier = kind === 'carrier', decks = carrier || kind === 'cruiser', rand = k.rand;
  // a frigate is short and stocky beside the long line ships; a battleship deeper and heavier than a cruiser
  const B = L * (kind === 'frigate' ? 0.17 : kind === 'battleship' ? 0.12 : 0.105), H = L * (kind === 'frigate' ? 0.12 : kind === 'battleship' ? 0.085 : 0.07);
  const X = (f: number) => f * L;
  const at: CapitalAttach = { engines: [], guns: [], flak: [], fires: [], lights: [], windows: [], letters: [], cameras: {} as CapitalAttach['cameras'] };

  // ---- the spine: one long armoured section, tapering into the prow and stepping down at the stern
  const spine: Station[] = [
    { x: X(-0.5), w: B * 0.82, h: H * 0.8 }, { x: X(-0.45), w: B, h: H }, { x: X(0.2), w: B, h: H },
    { x: X(0.34), w: B * 0.92, h: H * 0.9, y: -H * 0.03 }, { x: X(0.45), w: B * 0.52, h: H * 0.56, y: -H * 0.1 }, { x: X(0.5), w: B * 0.16, h: H * 0.22, y: -H * 0.15 },
  ];
  k.loft('hull', spine, HULL(), true);
  /** the spine's section at x, grown by `grow` (for bands painted round it) */
  const spineAt = (x: number, grow: number): Station => {
    const i = Math.max(0, spine.findIndex(s => s.x > x) - 1), a = spine[i], b = spine[i + 1] ?? a, t = (x - a.x) / (b.x - a.x || 1);
    return { x, w: (a.w + (b.w - a.w) * t) * grow, h: (a.h + (b.h - a.h) * t) * grow, y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t };
  };
  // prow brow: an armour cap stepped over the top of the prow, and a lip under it
  k.loft('panel', [{ x: X(0.14), w: B * 0.82, h: H * 0.16, y: H * 0.52 }, { x: X(0.3), w: B * 0.84, h: H * 0.18, y: H * 0.5 }, { x: X(0.44), w: B * 0.42, h: H * 0.12, y: H * 0.2 }], DECK());
  k.loft('trim', [{ x: X(0.3), w: B * 0.96, h: H * 0.06, y: -H * 0.04 }, { x: X(0.46), w: B * 0.5, h: H * 0.05, y: -H * 0.12 }], chamfered(0.4));
  // keel: a dark fin the length of the hull
  k.loft('dark', [{ x: X(-0.4), w: B * 0.18, h: H * 0.2, y: -H * 0.55 }, { x: X(-0.34), w: B * 0.3, h: H * 0.38, y: -H * 0.62 }, { x: X(0.3), w: B * 0.3, h: H * 0.38, y: -H * 0.62 }, { x: X(0.4), w: B * 0.12, h: H * 0.16, y: -H * 0.52 }], chamfered(0.45));
  // armour belt along the lower flanks: staggered plates
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    const x = X(-0.4 + i * 0.075), w = X(0.066);
    k.plate(i % 2 ? 'panel' : 'hull', w, H * 0.16, B * 0.05, x, -H * 0.36, s * B * 0.5, B * 0.02);
  }

  // ---- flight decks
  const dW = carrier ? B * 2.05 : decks ? B * 1.7 : B, d0 = carrier ? -0.3 : -0.22, d1 = carrier ? 0.36 : 0.3, dY = decks ? -H * 0.2 : 0, dH = decks ? H * 0.32 : H;
  const deckTop = dY + dH * 0.5, runZ = (B * 0.5 + dW * 0.5) / 2;
  if (decks) {
  k.loft('panel', [{ x: X(d0), w: dW * 0.82, h: dH * 0.6, y: dY }, { x: X(d0 + 0.04), w: dW, h: dH, y: dY }, { x: X(d1 - 0.04), w: dW, h: dH, y: dY }, { x: X(d1), w: dW * 0.94, h: dH * 0.8, y: dY }], DECK(), true);
  // the deck's underside, in shadow: a dark strake along each overhang
  for (const s of [-1, 1]) k.bar('dark', X(d0 + 0.05), X(d1 - 0.05), dY - dH * 0.42, s * (B * 0.5 + (dW - B) * 0.22), (dW - B) * 0.3, dH * 0.2, 0.3);
  for (const s of [-1, 1]) {
    // bay mouths at the front of each runway, with a lit floor
    k.box('dark', X(0.012), dH * 0.62, (dW - B) * 0.36, X(d1) + 1, dY - dH * 0.05, s * runZ);
    k.box('glow', X(0.002), dH * 0.05, (dW - B) * 0.3, X(d1) + X(0.008), dY - dH * 0.32, s * runZ);
    // runway: white edge lines and a dashed centre line, edge lights
    k.bar('paint', X(d0 + 0.04), X(d1 - 0.02), deckTop + 0.3, s * (dW * 0.5 - B * 0.05), B * 0.02, 0.6);
    k.bar('paint', X(d0 + 0.04), X(d1 - 0.02), deckTop + 0.3, s * (B * 0.5 + B * 0.04), B * 0.012, 0.6);
    for (let i = 0; i < 16; i++) k.box('paint', X(0.018), 0.6, B * 0.014, X(d0 + 0.05 + i * (d1 - d0 - 0.08) / 16), deckTop + 0.3, s * runZ);
    for (let i = 0; i < 18; i++) k.box('glow', B * 0.025, B * 0.012, B * 0.025, X(d0 + 0.04 + i * (d1 - d0 - 0.06) / 18), deckTop - dH * 0.08, s * (dW * 0.5 + 0.3));
    // the deck lip: a white band
    k.bar('paint', X(d0 + 0.02), X(d1 - 0.02), deckTop - dH * 0.22, s * (dW * 0.5 + 0.2), 0.6, dH * 0.12);
  }
  at.windows.push({ x: X((d0 + d1) / 2 - 0.02), y: dY - dH * 0.18, z: dW * 0.47, len: X(d1 - d0 - 0.14), h: dH * 0.22 });
  }

  let topY = H * 0.5;
  if (carrier) {
    // upper deck, riding on the spine and overhanging it; hangar galleries open between the decks
    const uY = H * 0.62, uH = H * 0.22, uW = B * 1.45, u0 = -0.17, u1 = 0.24;
    k.loft('hull', [{ x: X(u0), w: uW * 0.84, h: uH * 0.6, y: uY }, { x: X(u0 + 0.03), w: uW, h: uH, y: uY }, { x: X(u1 - 0.03), w: uW, h: uH, y: uY }, { x: X(u1), w: uW * 0.9, h: uH * 0.7, y: uY }], DECK(), true);
    const uTop = uY + uH * 0.5; topY = uTop;
    k.box('dark', X(0.012), uH * 0.6, uW * 0.4, X(u1) + 1, uY - uH * 0.05, 0);
    k.box('glow', X(0.002), uH * 0.05, uW * 0.34, X(u1) + X(0.008), uY - uH * 0.3, 0);
    for (const s of [-1, 1]) {
      k.bar('paint', X(u0 + 0.025), X(u1 - 0.025), uTop + 0.3, s * uW * 0.46, B * 0.02, 0.6);
      for (let i = 0; i < 12; i++) k.box('glow', B * 0.022, B * 0.012, B * 0.022, X(u0 + 0.04 + i * (u1 - u0 - 0.06) / 12), uTop - uH * 0.1, s * (uW * 0.5 + 0.3));
      // struts between the decks, and the gallery wall behind them
      for (let i = 0; i < 7; i++) k.plate('dark', X(0.012), uY - deckTop, B * 0.06, X(u0 + 0.03 + i * (u1 - u0 - 0.06) / 6), (uY + deckTop) / 2 - uH * 0.2, s * uW * 0.4, B * 0.01);
    }
    for (let i = 0; i < 9; i++) k.box('paint', X(0.022), 0.6, B * 0.016, X(u0 + 0.05 + i * (u1 - u0 - 0.08) / 9), uTop + 0.3, 0);
    at.windows.push({ x: X((u0 + u1) / 2), y: (uY + deckTop) / 2 - uH * 0.1, z: B * 0.5 + 0.8, len: X(u1 - u0 - 0.06), h: (uY - deckTop) * 0.35 });
    // the island: offset to port, stepped, a bridge band, twin mast and a dish. Once the battle starts the flag bridge
    // (everything above the island's base block) is gone: torn off in the war's first minute, it drifted into the
    // Heart (see flagBridge). What stays is the base with its top torn open.
    const iX = X(-0.2), iZ = -uW * 0.36, iY = uTop;
    k.plate('hull', X(0.1), H * 0.5, B * 0.26, iX, iY + H * 0.25, iZ, B * 0.03);
    if (k.flags.has('bridge-lost')) tornIslandTop(k, iX, iY + H * 0.5, iZ, X(0.1), B * 0.26, H);
    else islandTop(k, at, iX, iY + H * 0.5, iZ, L, B, H, V);
    at.cameras.bridge = { pos: V(iX + X(0.12), iY + H * 1.4, iZ - B * 1.6), look: V(iX, iY + H * 1.0, iZ) };
  } else if (kind === 'cruiser') {
    // cruiser: a low, stepped superstructure on the spine instead of a second deck
    k.loft('panel', [{ x: X(-0.24), w: B * 0.5, h: H * 0.2, y: H * 0.58 }, { x: X(-0.2), w: B * 0.62, h: H * 0.3, y: H * 0.62 }, { x: X(0.06), w: B * 0.62, h: H * 0.3, y: H * 0.62 }, { x: X(0.1), w: B * 0.4, h: H * 0.16, y: H * 0.56 }], chamfered(0.35), true);
    k.plate('hull', X(0.07), H * 0.32, B * 0.4, X(-0.12), H * 0.92, 0, B * 0.03);
    k.box('paint', X(0.071), H * 0.03, B * 0.402, X(-0.12), H * 0.86, 0);
    at.windows.push({ x: X(-0.12), y: H * 0.96, z: B * 0.2 + 0.5, len: X(0.06), h: H * 0.06, bright: true });
    for (const dz of [-1, 1]) k.add('dark', new THREE.CylinderGeometry(B * 0.01, B * 0.016, H * 0.7, 6), X(-0.14), H * 1.4, dz * B * 0.05);
    at.lights.push({ p: V(X(-0.14), H * 1.76, 0), color: 0xff4038, size: B * 0.18 });
    at.cameras.bridge = { pos: V(X(0.02), H * 1.6, B * 1.4), look: V(X(-0.12), H * 0.9, 0) };
    topY = H * 0.77;
  } else if (kind === 'battleship') {
    // battleship: an armoured citadel down the spine, a centre-line bridge tower, gun galleries down both flanks
    k.loft('panel', [{ x: X(-0.36), w: B * 0.5, h: H * 0.2, y: H * 0.56 }, { x: X(-0.32), w: B * 0.72, h: H * 0.34, y: H * 0.62 }, { x: X(0.16), w: B * 0.72, h: H * 0.34, y: H * 0.62 }, { x: X(0.22), w: B * 0.5, h: H * 0.18, y: H * 0.56 }], chamfered(0.35), true);
    // the tower: a tall stepped block on the citadel, the bridge on top, a mast and a fire-control dish above that
    const tX = X(-0.06), tY = H * 0.79, up = H * 0.55;
    k.plate('hull', X(0.11), up + H * 0.1, B * 0.5, tX + X(0.006), tY + (up + H * 0.1) / 2, 0, B * 0.03);
    k.plate('hull', X(0.09), H * 0.5, B * 0.42, tX, up + tY + H * 0.25, 0, B * 0.03);
    k.plate('panel', X(0.07), H * 0.4, B * 0.34, tX - X(0.006), up + tY + H * 0.68, 0, B * 0.03);
    k.plate('hull', X(0.078), H * 0.2, B * 0.44, tX + X(0.004), up + tY + H * 0.98, 0, B * 0.025);
    k.box('paint', X(0.079), H * 0.025, B * 0.442, tX + X(0.004), up + tY + H * 0.86, 0);
    k.box('paint', X(0.111), H * 0.03, B * 0.502, tX + X(0.006), tY + up * 0.5, 0);
    at.windows.push({ x: tX + X(0.004), y: up + tY + H * 0.98, z: B * 0.221, len: X(0.072), h: H * 0.07, bright: true });
    at.windows.push({ x: tX + X(0.006), y: tY + up * 0.75, z: B * 0.251, len: X(0.1), h: H * 0.05 });
    for (const dz of [-1, 1]) k.add('dark', new THREE.CylinderGeometry(B * 0.008, B * 0.014, H * 0.9, 6), tX - X(0.012), up + tY + H * 1.55, dz * B * 0.05);
    k.add('dark', new THREE.CylinderGeometry(B * 0.08, B * 0.035, B * 0.02, 14), tX + X(0.025), up + tY + H * 1.25, 0, 0.5, 0, 0.4);
    at.lights.push({ p: V(tX - X(0.012), up + tY + H * 2.02, 0), color: 0xff4038, size: B * 0.16 });
    at.cameras.bridge = { pos: V(tX + X(0.14), up + tY + H * 1.4, B * 1.5), look: V(tX, up + tY + H * 0.9, 0) };
    // the gun galleries: a dark strake down each flank, a casemate barrel every few paces
    const gN = detail === 'low' ? 8 : 14;
    for (const s of [-1, 1]) {
      k.bar('dark', X(-0.36), X(0.24), -H * 0.08, s * B * 0.5, B * 0.08, H * 0.22, 0.3);
      for (let i = 0; i < gN; i++) {
        const gx = X(-0.33 + i * 0.55 / (gN - 1));
        k.plate('panel', X(0.022), H * 0.16, B * 0.06, gx, -H * 0.08, s * B * 0.55, B * 0.01);
        const bar = new THREE.CylinderGeometry(B * 0.012, B * 0.016, B * 0.2, 6); bar.rotateX(Math.PI / 2);
        k.add('dark', bar, gx, -H * 0.08, s * B * 0.66);
        at.guns.push(V(gx, -H * 0.08, s * B * 0.76));
      }
    }
    topY = H * 0.79;
  } else {
    // frigate: a small superstructure, a sensor mast and dish
    k.loft('panel', [{ x: X(-0.2), w: B * 0.5, h: H * 0.2, y: H * 0.56 }, { x: X(-0.16), w: B * 0.66, h: H * 0.34, y: H * 0.64 }, { x: X(0.04), w: B * 0.66, h: H * 0.34, y: H * 0.64 }, { x: X(0.1), w: B * 0.42, h: H * 0.16, y: H * 0.56 }], chamfered(0.35), true);
    k.plate('hull', X(0.08), H * 0.34, B * 0.46, X(-0.06), H * 0.95, 0, B * 0.03);
    k.box('paint', X(0.081), H * 0.03, B * 0.462, X(-0.06), H * 0.9, 0);
    at.windows.push({ x: X(-0.06), y: H * 1.0, z: B * 0.23 + 0.3, len: X(0.07), h: H * 0.07, bright: true });
    k.add('dark', new THREE.CylinderGeometry(B * 0.012, B * 0.02, H * 1.2, 6), X(-0.12), H * 1.6, 0);
    k.add('dark', new THREE.CylinderGeometry(B * 0.16, B * 0.06, B * 0.03, 14), X(-0.12), H * 1.9, 0, 0.6, 0, 0.3);
    at.lights.push({ p: V(X(-0.12), H * 2.25, 0), color: 0xff4038, size: B * 0.2 });
    at.cameras.bridge = { pos: V(X(0.1), H * 1.8, B * 1.6), look: V(X(-0.06), H * 0.9, 0) };
    topY = H * 0.81;
  }
  at.windows.push({ x: X(-0.12), y: H * 0.18, z: B * 0.5 + 0.8, len: X(0.5), h: H * 0.1 });

  // ---- white markings: prow chevrons, fleet bands round the spine, the name on both bows
  // the brow's top falls from 0.59 H at 0.3 L to 0.26 H at 0.44 L
  const browTop = (f: number) => H * (0.59 - 0.33 * (f - 0.3) / 0.14), slope = Math.atan2(-0.33 * H, 0.14 * L);
  for (const f of [0.33, 0.37]) for (const s of [-1, 1]) {
    const len = B * 0.5, gch = new THREE.BoxGeometry(len, 0.8, B * 0.075); gch.translate(-len / 2, 0, 0); gch.rotateY(s * 0.62); gch.rotateZ(slope);
    k.add('paint', gch, X(f), browTop(f) + 0.5, 0);
  }
  for (const f of [0.36, 0.373]) { const a = spineAt(X(f), 1.008); k.loft('paint', [a, { ...a, x: a.x + X(0.006) }], HULL()); }
  if (spec.name) { // on the flank as it narrows toward the prow: the plate leans in to follow it
    const xa = X(0.24), xb = X(0.34), za = spineAt(xa, 1).w / 2, zb = spineAt(xb, 1).w / 2;
    at.letters.push({ text: spec.name, x: (xa + xb) / 2, y: H * 0.1, z: (za + zb) / 2 + 0.8, len: xb - xa, h: X(0.0135), yaw: Math.atan2(za - zb, xb - xa) });
  }

  // ---- engines: the stern block, three big bells and four small, blue-white
  k.loft('panel', [{ x: X(-0.56), w: B * 1.08, h: H * 1.02 }, { x: X(-0.53), w: B * 1.18, h: H * 1.14 }, { x: X(-0.46), w: B * 1.18, h: H * 1.14 }, { x: X(-0.43), w: B * 1.0, h: H * 0.96 }], HULL(), true);
  k.loft('paint', [{ x: X(-0.465), w: B * 1.19, h: H * 1.15 }, { x: X(-0.458), w: B * 1.19, h: H * 1.15 }], HULL());
  const bells: [number, number, number][] = kind === 'frigate'
    ? [[0, -B * 0.25, B * 0.2], [0, B * 0.25, B * 0.2], [H * 0.36, 0, B * 0.09], [-H * 0.34, 0, B * 0.09]]
    : [[0, -B * 0.34, B * 0.17], [0, 0, B * 0.19], [0, B * 0.34, B * 0.17], [H * 0.36, -B * 0.4, B * 0.08], [H * 0.36, B * 0.4, B * 0.08], [-H * 0.34, -B * 0.4, B * 0.08], [-H * 0.34, B * 0.4, B * 0.08]];
  for (const [y, z, r] of bells) {
    k.add('dark', nozzleGeometry(r * 0.62, r, r * 1.5, detail === 'low' ? 10 : 16), X(-0.56), y, z);
    k.add('glow', new THREE.CircleGeometry(r * 0.66, 16), X(-0.56) - r * 0.25, y, z, 0, -Math.PI / 2, 0);
    at.engines.push({ p: V(X(-0.56) - r * 1.3, y, z), r });
  }
  at.cameras.stern = { pos: V(X(-0.85), H * 2.4, B * 3.2), look: V(X(-0.5), 0, 0) };

  // ---- main batteries and point defence
  const tS = B * (kind === 'battleship' ? 0.26 : 0.16);
  if (kind === 'battleship') {
    // six main turrets, superfiring: two on the citadel above one on the spine, fore and aft
    at.guns.push(turret(k, tS, X(0.3), H * 0.5, 0, 0.1));
    at.guns.push(turret(k, tS, X(0.2), H * 0.79, 0, 0.2));
    at.guns.push(turret(k, tS, X(0.1), H * 0.79, 0, -0.15));
    at.guns.push(turret(k, tS, X(-0.2), H * 0.79, 0, Math.PI + 0.15));
    at.guns.push(turret(k, tS, X(-0.3), H * 0.79, 0, Math.PI - 0.2));
    at.guns.push(turret(k, tS, X(-0.4), H * 0.5, 0, Math.PI));
  } else if (kind === 'frigate') {
    at.guns.push(turret(k, tS * 1.3, X(0.24), H * 0.5, 0, 0));
  } else {
    at.guns.push(turret(k, tS, X(0.27), H * 0.5, 0, 0.15));
    at.guns.push(turret(k, tS, X(0.36), H * 0.46, 0, -0.1));
    at.guns.push(turret(k, tS, X(-0.32), H * 0.5, 0, Math.PI - 0.2));
    if (!carrier) at.guns.push(turret(k, tS, X(0.16), H * 0.5, 0, 0.3));
  }
  if (kind !== 'frigate') {
    at.guns.push(turret(k, tS * 0.9, X(0.18), -H * 0.8, 0, 0.2, -1));
    at.guns.push(turret(k, tS * 0.9, X(-0.12), -H * 0.8, 0, -0.3, -1));
  }
  const nPd = Math.round((detail === 'low' ? 10 : detail === 'medium' ? 18 : 26) * (kind === 'frigate' ? 0.4 : 1)), pS = B * 0.035;
  for (let i = 0; i < nPd; i++) {
    const s = rand() < 0.5 ? -1 : 1, x = X(d0 + 0.03 + rand() * (d1 - d0 - 0.06)), r = rand();
    if (r < 0.5) at.flak.push(flakMount(k, pS, x, deckTop, s * (dW * 0.5 - B * 0.12), 1, rand));
    else if (r < 0.8) at.flak.push(flakMount(k, pS, x, dY - dH * 0.5, s * (dW * 0.5 - B * 0.15), -1, rand));
    else at.flak.push(flakMount(k, pS, X(-0.4 + rand() * 0.75), topY, s * B * 0.3, 1, rand));
  }

  // ---- small machinery on the spine between the decks and the stern: vents, conduits, sensor blisters
  // raised armour panels over the big flat areas: the upper flanks and the deck tops
  const nPanels = detail === 'low' ? 12 : detail === 'medium' ? 48 : 64;
  for (let i = 0; i < nPanels; i++) {
    const s = rand() < 0.5 ? -1 : 1, x = X(-0.42 + rand() * 0.62), w = X(0.02 + rand() * 0.05);
    if (rand() < 0.55) k.plate(rand() < 0.5 ? 'panel' : 'hull', w, H * (0.08 + rand() * 0.14), B * 0.025, x, H * (0.06 + rand() * 0.24), s * B * 0.505, B * 0.008);
    else k.plate('hull', w, H * 0.025, B * (0.1 + rand() * 0.25), x, deckTop + H * 0.0125, s * (decks ? B * 0.55 + rand() * (dW - B) * 0.4 : rand() * B * 0.3), B * 0.008);
  }
  const nSmall = detail === 'low' ? 20 : detail === 'medium' ? 60 : 80;
  for (let i = 0; i < nSmall; i++) {
    const r = rand(), x = X(-0.44 + rand() * 0.6), s = rand() < 0.5 ? -1 : 1;
    if (r < 0.5) k.plate(rand() < 0.5 ? 'panel' : 'dark', B * (0.06 + rand() * 0.12), H * (0.03 + rand() * 0.05), B * (0.05 + rand() * 0.1), x, H * 0.5 + H * 0.02, (rand() - 0.5) * B * 0.6, B * 0.01);
    else k.box('dark', B * (0.08 + rand() * 0.2), H * (0.05 + rand() * 0.08), B * 0.02, x, -H * (0.5 + rand() * 0.1) * 0.5, s * B * 0.505);
  }
  // running lights: deck corners, the prow, the stern
  for (const s of [-1, 1]) {
    at.lights.push({ p: V(X(d1), deckTop, s * dW * 0.5), color: s > 0 ? 0x60ff90 : 0xff5050, size: B * 0.12 });
    at.lights.push({ p: V(X(-0.56), H * 0.6, s * B * 0.6), color: 0xffffff, size: B * 0.12 });
  }
  at.lights.push({ p: V(X(0.5), -H * 0.12, 0), color: 0xffffff, size: B * 0.14 });

  // where the camera likes to be, and where fires burn when she is hit
  at.cameras.hero = { pos: V(X(0.75), H * 3.2, B * 5.5), look: V(X(0.15), 0, 0) };
  at.cameras.broadside = { pos: V(X(0.05), H * 0.8, B * 9), look: V(X(0.02), 0, 0) };
  for (let i = 0; i < 8; i++) at.fires.push(V(X(-0.4 + rand() * 0.8), (rand() - 0.3) * H, (rand() < 0.5 ? -1 : 1) * B * 0.5));
  return at;
}
