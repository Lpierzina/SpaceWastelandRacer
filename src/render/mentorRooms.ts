import * as THREE from 'three';
import { PropKit, Screen, V, sprite, std } from './sceneKit';
import { fragmentGeometry, pipeFragment, STRIPES } from './fragments';

/**
 * Set dressing for the four mentor debriefs (render/mentorScene.ts builds the places, the people, the boards and the
 * cameras; this furnishes them). Each room is merged into a few meshes per material, and every piece is kept out of the
 * four fixed shots' sight lines to the mentor and to the board, tag, page or light that the third shot looks at.
 *
 * - Belt: a salvage workshop. Wall ribs and roof beams, a workbench under a tool wall, a parts rack of crates and
 *   canisters, a spare engine on a cradle, torn hull pieces, and a hoist and chain over the Scrap Comet. Warm orange lamps.
 * - Coalition: a flight deck. Ribbed columns and knee braces, a tactical display wall with consoles under it, an
 *   observation booth, a ready line of lockers with a shelf of flight helmets, a tool cart and a fuel bowser, and launch
 *   rails at the hangar mouth. Cool blue light with magenta accents.
 * - Thrask: a heavy engineering bay in the open yard. A portal gantry over the Iron Hauler lowering an armour plate onto
 *   its flank, an A-frame rack of armour plates, a hydraulic press, a drive unit on a skid, a heavy wrench and a tool
 *   chest at the wall, buttresses, and sodium floodlights. Amber.
 * - Choir: an autonomous control assembly. A hexagonal column under the disc, conduits out to six crystal pylons beyond
 *   the ring of forty, a hexagonal halo overhead, an arc of data panels, an interface console of lit hex tiles, and
 *   maintenance arms over the Echo Drone. Cyan.
 */

export interface Dressing { update(t: number): void }
type Rgb = [number, number, number];
const ORANGE: Rgb = [1.7, 0.75, 0.25];
const fragMat = (color: number) => new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.75, metalness: 0.55, flatShading: true });
const basic = (color: number, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });

/** a hanging chain of links from y0 down to y1 */
function chain(P: PropKit, mat: THREE.Material, x: number, y0: number, y1: number, z: number, link = 0.05) {
  let i = 0;
  for (let y = y0; y > y1; y -= link * 2.2, i++) P.add(mat, new THREE.TorusGeometry(link, link * 0.3, 4, 8), x, y, z, 0, i % 2 ? Math.PI / 2 : 0, 0, 1, 1.5, 1);
}

/** a local box of an object with its yaw taken off: half its width (x), its length (z) and its top */
function localSize(o: THREE.Object3D) {
  const ry = o.rotation.y; o.rotation.y = 0; o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o); o.rotation.y = ry; o.updateMatrixWorld(true);
  return { hw: Math.max(o.position.x - b.min.x, b.max.x - o.position.x), hl: Math.max(o.position.z - b.min.z, b.max.z - o.position.z), top: b.max.y };
}

/**
 * The lamps the rooms gained in Phase 6. A light costs every lit pixel in the room each frame, so it is a real light on
 * high only. On medium the same lamp throws a soft glow on the floor beneath it instead, and on low there is none.
 */
export type Lamps = 'light' | 'pool' | 'off';
export const lampsFor = (q: 'low' | 'medium' | 'high'): Lamps => (q === 'high' ? 'light' : q === 'medium' ? 'pool' : 'off');
function roomLamp(g: THREE.Group, mode: Lamps, glow: THREE.Texture | null, color: number, intensity: number, range: number, x: number, y: number, z: number, decay = 1.4, floor = 0.03, pool = 0.3) {
  if (mode === 'light') { const l = new THREE.PointLight(color, intensity, range, decay); l.position.set(x, y, z); g.add(l); return; }
  if (mode !== 'pool' || !glow) return;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glow, color, transparent: true, opacity: pool, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, floor, z); m.scale.setScalar(range * 0.9); m.renderOrder = 1; g.add(m);
}

// ---------------------------------------------------------------- the Belt: the union hall's salvage workshop
export function beltWorkshop(g: THREE.Group, comet: THREE.Object3D, lampMode: Lamps): Dressing {
  const P = new PropKit();
  const steel = std(0x5a4a3c, 0.6, 0.6), dark = std(0x2a221c, 0.8, 0.5), rack = std(0xa8562a, 0.7, 0.4), wood = std(0x4a3626, 0.9, 0.1);
  const crateA = std(0x6a5a46, 0.85, 0.3), crateB = std(0x7a4426, 0.85, 0.35), crateC = std(0x46524e, 0.8, 0.4), yellow = std(0xc89a2a, 0.75, 0.2);
  const tool = std(0x9a9a94, 0.45, 0.85), engine = std(0x6a6a64, 0.45, 0.8), lamp = basic(0xffb060);
  // ribs and roof beams, clear of the banner, the noticeboard and the big screen
  for (const x of [-7.4, 4.9]) P.box(steel, 0.36, 6.5, 0.3, x, 3.25, -8.85);
  for (const z of [-7.4, 1.0, 5.6]) P.box(steel, 0.3, 6.5, 0.36, -8.85, 3.25, z);
  for (const z of [-7.4, -2.4, 1.0, 5.6]) { P.box(steel, 0.3, 6.5, 0.36, 8.85, 3.25, z); P.box(dark, 18, 0.3, 0.3, 0, 6.35, z); }
  // pipes along the back wall over the rack, bracketed
  for (const y of [4.85, 5.05]) P.cyl(dark, 0.07, 0.07, 7.6, 8, 5.0, y, -8.55, 0, 0, Math.PI / 2);
  for (const x of [1.6, 4.9, 8.2]) P.box(steel, 0.12, 0.42, 0.3, x, 4.95, -8.7);

  // the workbench, a tool wall over it and a strip lamp under its shelf
  const bx = 2.95, bz = -8.4;
  P.box(wood, 3.2, 0.1, 0.8, bx, 0.95, bz);
  for (const sx of [-1.5, 1.5]) for (const sz of [-0.32, 0.32]) P.box(dark, 0.08, 0.9, 0.08, bx + sx, 0.45, bz + sz);
  P.box(dark, 3.1, 0.05, 0.7, bx, 0.25, bz);
  P.box(std(0x6a5440, 0.95, 0.05), 3.0, 1.3, 0.04, bx, 1.75, -8.84);
  P.box(dark, 3.0, 0.06, 0.3, bx, 2.5, -8.7);
  P.box(lamp, 2.8, 0.03, 0.05, bx, 2.46, -8.62);
  for (let i = 0; i < 5; i++) { const h = 0.26 + i * 0.06; P.box(tool, 0.045, h, 0.02, bx - 1.25 + i * 0.15, 1.9 - h / 2, -8.81); P.box(tool, 0.12, 0.05, 0.02, bx - 1.25 + i * 0.15, 1.9, -8.81); } // spanners
  P.box(wood, 0.04, 0.42, 0.02, bx - 0.25, 1.7, -8.81); P.box(tool, 0.2, 0.08, 0.04, bx - 0.25, 1.92, -8.8); // a hammer
  P.box(tool, 0.6, 0.16, 0.01, bx + 0.45, 2.15, -8.81); P.box(wood, 0.12, 0.2, 0.03, bx + 0.12, 2.15, -8.8); // a saw
  P.add(dark, new THREE.TorusGeometry(0.17, 0.04, 6, 14), bx + 1.15, 1.75, -8.79); // a coil of cable
  for (let i = 0; i < 3; i++) P.box(tool, 0.03, 0.34, 0.02, bx + 0.3 + i * 0.12, 1.55, -8.81); // files
  P.box(dark, 0.26, 0.18, 0.22, bx - 1.15, 1.09, bz + 0.22); P.box(dark, 0.06, 0.16, 0.3, bx - 1.15, 1.26, bz + 0.22); // a vice
  P.box(rack, 0.6, 0.28, 0.3, bx + 1.0, 1.14, bz - 0.1); P.box(dark, 0.4, 0.04, 0.04, bx + 1.0, 1.31, bz - 0.1); // a toolbox
  P.cyl(engine, 0.3, 0.3, 0.1, 18, bx + 0.05, 1.31, bz + 0.05, Math.PI / 2); P.cyl(dark, 0.08, 0.08, 0.2, 8, bx + 0.05, 1.31, bz + 0.05, Math.PI / 2); // a turbine disc, standing
  // welding bottles on a cart by the bench
  P.box(dark, 0.7, 0.08, 0.4, 0.95, 0.12, -7.1);
  P.cyl(std(0x2a4a3a, 0.5, 0.5), 0.13, 0.13, 1.25, 10, 0.78, 0.78, -7.1); P.cyl(crateB, 0.13, 0.13, 1.25, 10, 1.12, 0.78, -7.1);
  P.box(dark, 0.06, 1.0, 0.06, 0.62, 0.62, -7.28);

  // the parts rack: orange uprights, steel shelves, crates and canisters, a spare thruster bell on the floor
  const rx = 6.9, rz = -8.4;
  for (const sx of [-1.7, 1.7]) for (const sz of [-0.42, 0.42]) P.box(rack, 0.1, 4.4, 0.1, rx + sx, 2.2, rz + sz);
  for (const y of [0.12, 1.4, 2.6, 3.8]) { for (const sz of [-0.42, 0.42]) P.box(rack, 3.5, 0.08, 0.1, rx, y, rz + sz); P.box(steel, 3.4, 0.04, 0.84, rx, y + 0.04, rz); }
  P.box(crateC, 1.4, 1.0, 0.8, rx - 0.9, 0.68, rz); P.cyl(dark, 0.14, 0.45, 0.7, 14, rx + 0.85, 0.53, rz); P.add(rack, new THREE.TorusGeometry(0.4, 0.035, 4, 16), rx + 0.85, 0.36, rz, Math.PI / 2);
  P.box(crateA, 1.0, 0.7, 0.7, rx - 1.0, 1.81, rz);
  for (const x of [0.2, 0.6, 1.0]) P.cyl(crateB, 0.17, 0.17, 0.62, 10, rx + x, 1.77, rz);
  P.box(crateB, 1.2, 0.8, 0.75, rx + 0.9, 3.06, rz); P.box(crateA, 0.8, 0.5, 0.6, rx - 0.6, 2.91, rz);
  P.box(crateC, 0.9, 0.6, 0.7, rx - 1.0, 4.16, rz); P.box(crateA, 0.7, 0.45, 0.6, rx + 0.1, 4.085, rz); P.box(crateB, 0.6, 0.4, 0.5, rx + 1.0, 4.06, rz);

  // a spare engine on its cradle in the back corner, intake fan showing, cables hanging
  const ex = -6.6, ey = 1.15, ez = -6.9;
  P.box(dark, 2.8, 0.12, 1.3, ex, 0.06, ez);
  for (const sx of [-0.7, 0.7]) { P.box(steel, 0.25, 0.55, 1.2, ex + sx, 0.33, ez); P.add(dark, new THREE.TorusGeometry(0.64, 0.03, 4, 24), ex + sx, ey, ez, 0, Math.PI / 2); }
  P.cyl(engine, 0.62, 0.62, 2.4, 18, ex, ey, ez, 0, 0, Math.PI / 2);
  for (const sx of [-0.35, 0.35]) P.add(rack, new THREE.TorusGeometry(0.63, 0.04, 4, 24), ex + sx, ey, ez, 0, Math.PI / 2);
  P.add(steel, new THREE.TorusGeometry(0.62, 0.08, 6, 24), ex - 1.2, ey, ez, 0, Math.PI / 2);
  P.cyl(dark, 0.56, 0.56, 0.04, 18, ex - 1.16, ey, ez, 0, 0, Math.PI / 2);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; P.box(tool, 0.03, 0.46, 0.1, ex - 1.19, ey + Math.cos(a) * 0.27, ez + Math.sin(a) * 0.27, a, 0, 0); }
  P.cyl(dark, 0.6, 0.42, 0.6, 18, ex + 1.5, ey, ez, 0, 0, Math.PI / 2);
  for (const dz of [0.3, -0.25]) P.run(dark, V(ex + 0.2, ey + 0.45, ez + dz), V(ex + 0.9 + dz, 0.02, ez + 1.1 + dz), 0.04, 5);

  // torn hull: a rib frame against the wall under the screen, a bent plate and a hull section on the floor, a broken pipe
  const torn = fragMat(0x8a7e72);
  P.add(torn, fragmentGeometry('frame', ORANGE, 5), -8.1, 0.9, -3.0, 0.2, 1.2, 0.35, 0.95, 0.95, 0.95);
  P.add(torn, fragmentGeometry('plate', ORANGE, 7), -5.6, 0.22, -4.4, 0.08, 0.6, 0.05, 0.9, 0.9, 0.9);
  P.add(torn, fragmentGeometry('section', STRIPES.plain, 9), -4.8, 0.55, -7.7, 0.1, 0.4, 0, 0.62, 0.62, 0.62);
  P.add(torn, pipeFragment(ORANGE, 4), -3.2, 0.2, -6.2, 0, 0.9, 0, 0.7, 0.22, 0.22);

  // the hoist over the bay: an I-beam rail hung from the roof, a trolley, the chain and its hook just over the Comet
  const top = new THREE.Box3().setFromObject(comet).max.y, hz = comet.position.z, hx = comet.position.x, hook = Math.max(3.0, top + 0.55);
  P.box(dark, 8.0, 0.26, 0.08, 4.8, 5.7, hz); for (const dy of [0.14, -0.14]) P.box(dark, 8.0, 0.05, 0.36, 4.8, 5.7 + dy, hz);
  for (const x of [1.4, 4.8, 8.2]) P.box(steel, 0.06, 0.62, 0.06, x, 6.18, hz);
  P.box(yellow, 0.6, 0.32, 0.5, hx, 5.38, hz);
  chain(P, steel, hx, 5.2, hook + 0.3, hz);
  P.box(yellow, 0.32, 0.36, 0.22, hx, hook + 0.12, hz);
  P.add(steel, new THREE.TorusGeometry(0.13, 0.035, 6, 12, Math.PI * 1.4), hx, hook - 0.18, hz, 0, 0, Math.PI * 0.8);

  // the bay marked out on the floor in yellow dashes
  const dash = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 0.9);
    for (let i = 0; i < n; i++) { const k = (i + 0.3) / n; P.box(yellow, Math.abs(x1 - x0) > 0 ? 0.6 : 0.1, 0.01, Math.abs(z1 - z0) > 0 ? 0.6 : 0.1, x0 + (x1 - x0) * k, 0.012, z0 + (z1 - z0) * k); }
  };
  dash(1.0, -7.5, 8.5, -7.5); dash(1.0, -0.9, 8.5, -0.9); dash(1.0, -7.5, 1.0, -0.9); dash(8.5, -7.5, 8.5, -0.9);

  g.add(P.build());
  roomLamp(g, lampMode, null, 0xffa050, 2.2, 4.5, bx, 2.25, -8.0); // (small enough to leave out on medium)
  return { update() {} };
}

/** a lamp shade over each of the hall's ceiling lights (they hang just under it) */
export function lampShade(g: THREE.Group, x: number, z: number) {
  const P = new PropKit(), dark = std(0x2a221c, 0.7, 0.6);
  P.cyl(dark, 0.12, 0.42, 0.28, 12, x, 6.18, z); P.cyl(dark, 0.02, 0.02, 0.2, 4, x, 6.42, z);
  g.add(P.build());
}

// ---------------------------------------------------------------- the Coalition: Hangar 3 as a flight deck
function radarScreen(w: number, h: number) {
  const s = new Screen(w, h, '#020812', 512), x = s.ctx, W = s.W, H = s.H;
  x.fillStyle = '#020812'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#3a8ad8'; x.lineWidth = 4; x.strokeRect(6, 6, W - 12, H - 12);
  const cx = W * 0.3, cy = H * 0.54, r = H * 0.36;
  x.strokeStyle = '#1e5a8a'; x.lineWidth = 2;
  for (let i = 1; i <= 3; i++) { x.beginPath(); x.arc(cx, cy, (r * i) / 3, 0, Math.PI * 2); x.stroke(); }
  x.beginPath(); x.moveTo(cx - r, cy); x.lineTo(cx + r, cy); x.moveTo(cx, cy - r); x.lineTo(cx, cy + r); x.stroke();
  x.fillStyle = 'rgba(90,200,255,0.22)'; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, r, -1.2, -0.55); x.closePath(); x.fill();
  const contacts: [number, number, string][] = [[-0.8, 0.7, '#8fd8ff'], [0.6, 0.45, '#8fd8ff'], [2.4, 0.85, '#ff4fb0'], [3.6, 0.3, '#8fd8ff']];
  for (const [a, d, c] of contacts) { x.fillStyle = c; x.beginPath(); x.arc(cx + Math.cos(a) * r * d, cy + Math.sin(a) * r * d, 6, 0, Math.PI * 2); x.fill(); }
  const text: [string, string, number][] = [['VEIL APPROACH', '#8fd8ff', 30], ['SECTOR 7 · CLEAR', '#e8f0ff', 24], ['TRAFFIC · 2 INBOUND', '#e8f0ff', 24], ['UNKNOWN · 1', '#ff4fb0', 24], ['FIELD · HOLDING', '#8fd8ff', 24]];
  let y = 54; for (const [t, c, size] of text) { x.font = `800 ${size}px system-ui, sans-serif`; x.fillStyle = c; x.textAlign = 'left'; x.fillText(t, W * 0.6, y, W * 0.38); y += size * 1.55; }
  s.refresh(); return s;
}

export function flightDeck(g: THREE.Group, glow: THREE.Texture, lampMode: Lamps): Dressing {
  const P = new PropKit();
  const frame = std(0x3a4252, 0.5, 0.6), dark = std(0x1c222c, 0.6, 0.6), panel = std(0x323a48, 0.55, 0.5), grey = std(0x8a92a0, 0.5, 0.5);
  const locker = std(0x5a6474, 0.45, 0.7), yellow = std(0xc8a02a, 0.7, 0.2), shell = std(0xe8eaee, 0.35, 0.2);
  const magenta = basic(0xff3fa0), cool = basic(0x9adfff, 0.75), glass = basic(0x5a9ad8, 0.55);
  // ribbed columns down both walls with knee braces to the roof, a magenta strip on each; raised wall panels between
  const cols: Record<number, number[]> = { [-1]: [-9.6, -5.4, 1.4, 5.4, 9.4], [1]: [-9.6, -5.5, -1.5, 2.5, 6.5, 10.5] };
  for (const s of [-1, 1]) {
    const x = s * 12.5, zs = cols[s];
    for (const z of zs) {
      P.box(frame, 0.7, 10, 0.9, x, 5, z); P.box(dark, 0.06, 9.4, 0.5, x - s * 0.38, 5, z);
      P.box(magenta, 0.03, 2.4, 0.06, x - s * 0.42, 1.6, z);
      P.run(frame, V(x - s * 0.3, 8.0, z), V(x - s * 2.6, 9.85, z), 0.36);
    }
    for (let i = 0; i + 1 < zs.length; i++) {
      const a = zs[i], b = zs[i + 1]; if (s > 0 && a < -1.4) continue; // the display wall
      P.box(panel, 0.08, 3.2, b - a - 1.3, s * 12.8, 2.8, (a + b) / 2);
    }
    P.box(magenta, 0.05, 0.06, 24, s * 12.8, 0.25, 0);
  }
  // the deck: plating seams, launch rails out through the mouth
  for (let i = -4; i <= 4; i++) { P.box(dark, 0.04, 0.008, 25.6, i * 2.8 + 1.4, 0.004, 0); P.box(dark, 25.6, 0.008, 0.04, 0, 0.004, i * 2.8 + 1.4); }
  for (const x of [1.35, 3.05]) P.box(frame, 0.22, 0.06, 2.8, x, 0.03, -11.0);

  // the display wall: a tactical plot and the deck board, consoles under them, an observation booth over them
  const tac = (s: Screen, z: number) => { s.mesh.position.set(12.76, 3.3, z); s.mesh.rotation.y = -Math.PI / 2; g.add(s.mesh); P.box(dark, 0.14, 2.04, 3.24, 12.86, 3.3, z); };
  tac(radarScreen(3.0, 1.8), -7.55);
  const board = new Screen(3.0, 1.8, '#020812', 512);
  board.lines([{ text: 'DECK 3 · FLIGHT STATUS', size: 30, color: '#ff4fb0', weight: 900 }, { text: 'PAD 2 · PINK PHANTOM · COLD', size: 24, color: '#e8f0ff' },
    { text: 'PAD 3 · VACANT', size: 24, color: '#8a9ab0' }, { text: 'PAD 4 · SURVEY SKIFF · REFIT', size: 24, color: '#e8f0ff' }, { text: 'ALERT STATE · GREEN', size: 24, color: '#7ae8a0' }], '#3a8ad8');
  tac(board, -3.5);
  for (const z of [-7.55, -3.5]) {
    P.box(panel, 0.9, 0.95, 3.0, 12.4, 0.475, z);
    P.box(dark, 0.6, 0.06, 2.9, 12.25, 1.0, z, 0, 0, 0.35);
    for (let i = 0; i < 3; i++) P.box(cool, 0.01, 0.12, 0.7, 12.0, 1.06, z - 0.9 + i * 0.9, 0, 0, 0.35);
  }
  P.box(frame, 1.4, 2.0, 7.0, 12.2, 6.6, -5.6);
  P.box(glass, 0.04, 0.9, 6.4, 11.48, 6.8, -5.6);
  for (let i = 0; i <= 6; i++) P.box(dark, 0.08, 1.0, 0.1, 11.46, 6.8, -8.8 + i * (6.4 / 6));
  P.box(magenta, 0.04, 0.05, 7.0, 11.48, 5.62, -5.6);

  // the ready line beside her open locker: two lockers shut, a back panel, a shelf of helmets, a sign and a bench
  for (const x of [-6.0, -7.05]) {
    P.box(locker, 1.0, 2.2, 0.62, x, 1.1, -3.6);
    for (let i = 0; i < 4; i++) P.box(dark, 0.5, 0.03, 0.01, x, 1.86 + i * 0.07, -3.285);
    P.box(dark, 0.04, 0.22, 0.04, x + 0.36, 1.15, -3.27); P.box(magenta, 0.4, 0.05, 0.01, x, 1.55, -3.285);
  }
  P.box(panel, 3.4, 3.2, 0.1, -6.15, 1.6, -3.98);
  P.box(dark, 3.2, 0.06, 0.45, -6.15, 2.62, -3.75);
  const visor = new THREE.MeshStandardMaterial({ color: 0x4a2a8a, roughness: 0.15, metalness: 0.6, emissive: 0x2a1050, emissiveIntensity: 0.4 });
  for (const x of [-7.4, -6.7, -6.0, -5.3]) {
    const y = 2.81, z = -3.72;
    P.add(shell, new THREE.SphereGeometry(1, 14, 10), x, y, z, 0, 0, 0, 0.15, 0.165, 0.17);
    P.add(visor, new THREE.SphereGeometry(1.03, 14, 8, Math.PI * 1.5 - 0.85, 1.7, Math.PI * 0.3, Math.PI * 0.32), x, y, z, 0, Math.PI, 0, 0.15, 0.165, 0.17);
    P.add(magenta, new THREE.TorusGeometry(1, 0.06, 4, 20), x, y, z, 0, Math.PI / 2, 0, 0.152, 0.167, 0.172);
  }
  const sign = new Screen(2.6, 0.34, '#1a2030', 512); sign.lines([{ text: 'READY LINE · STARBREAK', size: 30, color: '#e8f0ff', align: 'center', weight: 900 }]);
  sign.mesh.position.set(-6.15, 3.4, -3.92); g.add(sign.mesh);
  P.box(dark, 2.4, 0.1, 0.42, -6.4, 0.45, -2.6); for (const x of [-7.4, -5.4]) P.box(frame, 0.1, 0.4, 0.36, x, 0.2, -2.6);

  // flight equipment: a tool cart by the pad, a fuel bowser and its hose to a coupler at the pad's rim
  const cx = 6.9, cz = -1.8;
  P.box(grey, 1.0, 0.75, 0.6, cx, 0.55, cz); P.box(dark, 1.04, 0.05, 0.64, cx, 0.95, cz);
  for (let i = 0; i < 3; i++) P.box(dark, 0.9, 0.02, 0.01, cx, 0.4 + i * 0.2, cz + 0.305);
  P.box(magenta, 1.0, 0.04, 0.01, cx, 0.86, cz + 0.305);
  for (const sx of [-0.4, 0.4]) for (const sz of [-0.22, 0.22]) P.cyl(dark, 0.08, 0.08, 0.05, 10, cx + sx, 0.08, cz + sz, Math.PI / 2);
  P.run(frame, V(cx + 0.5, 0.95, cz - 0.25), V(cx + 0.75, 1.15, cz - 0.25), 0.04, 6); P.run(frame, V(cx + 0.5, 0.95, cz + 0.25), V(cx + 0.75, 1.15, cz + 0.25), 0.04, 6);
  P.run(frame, V(cx + 0.75, 1.15, cz - 0.25), V(cx + 0.75, 1.15, cz + 0.25), 0.04, 6);
  const bx = 9.4, bz = -8.6;
  P.box(dark, 1.1, 0.2, 2.6, bx, 0.35, bz); P.cyl(grey, 0.55, 0.55, 2.2, 16, bx, 1.0, bz, Math.PI / 2);
  for (const dz of [-0.9, 0.9]) P.add(yellow, new THREE.TorusGeometry(0.56, 0.05, 4, 20), bx, 1.0, bz + dz);
  for (const sx of [-0.5, 0.5]) for (const dz of [-0.9, 0.9]) P.cyl(dark, 0.22, 0.22, 0.14, 12, bx + sx, 0.22, bz + dz, 0, 0, Math.PI / 2);
  const hose = new THREE.CatmullRomCurve3([V(bx - 0.2, 0.9, bz + 1.15), V(8.4, 0.12, -7.0), V(7.2, 0.06, -6.6), V(6.5, 0.1, -6.75)]);
  P.add(dark, new THREE.TubeGeometry(hose, 24, 0.055, 6));
  P.box(yellow, 0.3, 0.18, 0.3, 6.4, 0.09, -6.78);

  g.add(P.build());
  roomLamp(g, lampMode, glow, 0x5a9aff, 5, 11, 11.0, 3.4, -5.5);
  const strobe = sprite(glow, 0xff4fb0, 0.5, 0); strobe.position.set(11.4, 7.85, -2.2); g.add(strobe);
  return { update(t) { strobe.material.opacity = Math.max(0, Math.sin(t * 3)) ** 8 * 0.9; } };
}

// ---------------------------------------------------------------- the Thrask: the Marr yards as a heavy engineering bay
export function engineeringBay(g: THREE.Group, hauler: THREE.Object3D, glow: THREE.Texture, lampMode: Lamps): Dressing {
  const P = new PropKit(), G = new PropKit();
  const iron = std(0x4a3e34, 0.8, 0.6), dark = std(0x2a221c, 0.85, 0.6), crane = std(0x8a6a2a, 0.7, 0.6), black = std(0x1a1612, 0.8, 0.4);
  const yellow = std(0xc89a2a, 0.7, 0.3), steel = std(0x7a7468, 0.5, 0.8), armour = std(0x5a5648, 0.55, 0.75), red = std(0xa8281a, 0.7, 0.4);
  const sodium = basic(0xffa030, 0.9);

  // the portal gantry, in the Hauler's own frame (x across it, z along it, its nose at -z): two frames, rails, and a
  // hoist lowering a new armour plate onto the flank that faces the yard
  const { hw, top } = localSize(hauler);
  const W = Math.min(4.0, Math.max(3.2, hw + 1.0)), H = Math.max(7, top + 2.6);
  const Z0 = 1.0, Z1 = 4.0; // frames toward the tail: the near leg then stands just outside Grokk's close shots
  for (const z0 of [Z0, Z1]) {
    for (const s of [-1, 1]) {
      G.box(crane, 0.6, H, 0.6, s * W, H / 2, z0); G.box(dark, 1.3, 0.25, 1.3, s * W, 0.125, z0);
      for (let k = 0; k < 6; k++) G.box(k % 2 ? black : yellow, 0.64, 0.3, 0.64, s * W, 0.4 + k * 0.3, z0);
      G.run(crane, V(s * W, H - 1.6, z0), V(s * (W - 1.6), H, z0), 0.3);
    }
    G.box(crane, 2 * W + 0.8, 0.9, 0.7, 0, H + 0.45, z0);
  }
  for (const s of [-1, 1]) G.box(dark, 0.45, 0.45, Z1 - Z0 + 1.2, s * W, H + 0.45, (Z0 + Z1) / 2);
  const px = -Math.min(hw + 0.4, W - 0.6), py = Math.max(2.4, Math.min(top - 0.6, 3.2)), pz = (Z0 + Z1) / 2;
  G.box(crane, 2 * W, 0.5, 0.5, 0, H + 0.2, pz);
  G.box(dark, 0.9, 0.6, 0.8, px, H - 0.3, pz);
  chain(G, steel, px, H - 0.65, py + 1.75, pz, 0.07);
  G.box(yellow, 0.36, 0.4, 0.3, px, py + 1.75, pz);
  G.box(dark, 0.2, 0.15, 2.1, px, py + 1.5, pz);
  for (const dz of [-0.95, 0.95]) G.run(steel, V(px, py + 1.45, pz + dz), V(px, py + 0.92, pz + dz * 0.9), 0.04, 5);
  G.box(armour, 0.22, 1.8, 2.6, px, py, pz); G.box(red, 0.24, 0.26, 2.62, px, py + 0.5, pz);
  for (let i = 0; i < 5; i++) for (const dy of [-0.7, 0.75]) G.cyl(steel, 0.04, 0.04, 0.26, 6, px, py + dy, pz - 1.1 + i * 0.55, 0, 0, Math.PI / 2);
  const gantry = G.build(); gantry.position.set(hauler.position.x, 0, hauler.position.z); gantry.rotation.y = hauler.rotation.y; g.add(gantry);
  const beacons = [-1, 1].map(s => { const b = sprite(glow, 0xffa040, 1.3, 0); b.position.set(s * W, H + 1.1, s > 0 ? Z1 : Z0); gantry.add(b); return b; });
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), sodium); m.position.set(s * W, H + 1.0, s > 0 ? Z1 : Z0); gantry.add(m); }

  // the armour rack: an A-frame of plates, some in clan red, torn armour beside it
  const ax = -6.0, az = -4.6;
  for (const x of [ax - 1.5, ax + 1.5]) { for (const dz of [-0.9, 0.9]) P.run(dark, V(x, 0, az + dz), V(x, 2.05, az), 0.12); P.box(dark, 0.1, 0.1, 1.2, x, 0.6, az); }
  P.box(dark, 3.4, 0.14, 0.14, ax, 2.05, az);
  for (const dz of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = ax - 1.0 + i * 1.0;
    P.box(armour, 0.9, 1.9, 0.1, x, 1.0, az + dz * 0.46, -dz * 0.42, 0, 0);
    if ((i + (dz > 0 ? 1 : 0)) % 2) P.box(red, 0.92, 0.2, 0.11, x, 1.45, az + dz * 0.3, -dz * 0.42, 0, 0);
  }
  const torn = fragMat(0x6a5e52);
  P.add(torn, fragmentGeometry('slab', STRIPES.thrask, 11), -8.6, 0.45, -4.2, 0.1, 0.7, 0.05, 0.8, 0.8, 0.8);
  P.add(torn, fragmentGeometry('section', STRIPES.thrask, 13), -9.6, 0.55, -6.0, 0.1, 1.9, 0, 0.6, 0.6, 0.6);

  // the hydraulic press: a bed, two columns, a crosshead in hazard paint, the ram, a plate half pressed, a pump
  const hx = -12.0, hz = -6.8;
  P.box(dark, 2.6, 0.9, 1.4, hx, 0.45, hz);
  for (const dx of [-1.1, 1.1]) P.box(iron, 0.45, 4.6, 0.45, hx + dx, 2.3, hz);
  P.box(crane, 3.0, 0.9, 1.1, hx, 4.5, hz); for (let k = 0; k < 5; k++) P.box(black, 0.3, 0.92, 1.12, hx - 1.2 + k * 0.6, 4.5, hz, 0, 0, 0.5);
  P.cyl(steel, 0.32, 0.32, 1.4, 12, hx, 3.35, hz); P.box(dark, 1.8, 0.22, 1.0, hx, 2.55, hz);
  P.add(torn, fragmentGeometry('plate', STRIPES.thrask, 17), hx, 1.05, hz, 0, 0.3, 0, 0.75, 0.6, 0.75);
  P.box(dark, 1.0, 1.0, 0.8, hx - 2.2, 0.5, hz + 0.8);
  P.run(black, V(hx - 2.0, 1.0, hz + 0.6), V(hx - 1.3, 4.3, hz + 0.3), 0.08, 6); P.run(black, V(hx - 2.3, 1.0, hz + 0.9), V(hx - 1.3, 4.6, hz + 0.5), 0.08, 6);

  // the drive unit on its skid: a block, a flywheel, cylinder heads, exhausts
  const dx = 11.6, dz = -6.0;
  P.box(dark, 3.2, 0.3, 2.0, dx, 0.15, dz); P.box(iron, 2.4, 1.5, 1.5, dx, 1.05, dz);
  P.cyl(steel, 0.9, 0.9, 0.3, 18, dx - 1.35, 1.2, dz, 0, 0, Math.PI / 2);
  for (let i = 0; i < 3; i++) for (const s of [-0.38, 0.38]) P.cyl(iron, 0.22, 0.24, 0.5, 8, dx - 0.6 + i * 0.6, 2.05, dz + s);
  for (const s of [-0.38, 0.38]) { P.run(black, V(dx + 0.9, 1.9, dz + s), V(dx + 1.2, 3.4, dz + s), 0.18, 8); P.cyl(black, 0.12, 0.12, 0.3, 8, dx + 1.22, 3.5, dz + s); }

  // at the wall: a heavy wrench leaning, a tool chest; buttresses
  P.box(steel, 0.2, 2.4, 0.12, 1.3, 1.3, -9.85, 0, 0, 0.22);
  P.add(steel, new THREE.TorusGeometry(0.3, 0.09, 6, 12, Math.PI * 1.3), 1.0, 2.72, -9.85, 0, 0, 0.22 - Math.PI * 0.15);
  P.box(red, 1.2, 1.0, 0.6, 2.8, 0.5, -9.7); for (let i = 0; i < 4; i++) P.box(dark, 1.1, 0.03, 0.01, 2.8, 0.2 + i * 0.22, -9.395);
  for (const x of [-9, 12]) { P.run(iron, V(x, 4.0, -10.4), V(x, 0.1, -7.0), 0.6); P.box(dark, 1.0, 0.2, 1.0, x, 0.1, -7.1); }

  // sodium floodlights on poles
  const lamps: THREE.Sprite[] = [];
  for (const [x, z, ax2, az2] of [[-8.5, -4.5, 1.2, 0.6], [9.0, -9.5, -0.8, 1.2]] as const) {
    P.cyl(dark, 0.12, 0.18, 8.6, 8, x, 4.3, z);
    const hx2 = x + ax2, hz2 = z + az2;
    P.run(dark, V(x, 8.4, z), V(hx2, 8.6, hz2), 0.12);
    P.box(dark, 0.9, 0.22, 0.5, hx2, 8.6, hz2); P.box(sodium, 0.8, 0.04, 0.4, hx2, 8.47, hz2);
    const s = sprite(glow, 0xffa040, 2.2, 0.45); s.position.set(hx2, 8.3, hz2); g.add(s); lamps.push(s);
    roomLamp(g, lampMode, glow, 0xffa040, 30, 16, hx2, 8.0, hz2, 1.5, 0.03, 0.4);
  }
  g.add(P.build());
  return {
    update(t) {
      beacons.forEach((b, i) => { b.material.opacity = 0.15 + 0.6 * Math.max(0, Math.sin(t * 4 + i * Math.PI)) ** 3; });
    },
  };
}

// ---------------------------------------------------------------- the Choir: the harmony band as a control assembly
function dataPanel(kind: number) {
  const s = new Screen(1.7, 1.0, '#000000', 384), x = s.ctx, W = s.W, H = s.H;
  x.fillStyle = '#000000'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#3ff0ff'; x.lineWidth = 3; x.strokeRect(5, 5, W - 10, H - 10);
  const title = ['OPEN CHANNEL', 'SIGNAL / NOISE', 'HARMONIC FIELD', 'MAINTENANCE · ECHO'][kind];
  x.font = '800 26px system-ui, sans-serif'; x.fillStyle = '#9adfff'; x.textAlign = 'left'; x.fillText(title, 18, 40, W - 36);
  x.strokeStyle = '#3ff0ff'; x.fillStyle = '#3ff0ff'; x.lineWidth = 2.5;
  if (kind === 0) { x.beginPath(); for (let i = 0; i <= 60; i++) { const u = i / 60; x.lineTo(18 + u * (W - 36), H * 0.62 + Math.sin(u * 19) * Math.sin(u * 5.3) * H * 0.2); } x.stroke(); }
  else if (kind === 1) for (let i = 0; i < 22; i++) { const h = (0.25 + 0.75 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6))) * H * 0.55; x.fillRect(20 + i * ((W - 40) / 22), H - 18 - h, (W - 40) / 22 - 4, h); }
  else if (kind === 2) { for (let i = 1; i <= 5; i++) { x.beginPath(); x.arc(W / 2, H * 0.64, i * H * 0.065, 0, Math.PI * 2); x.stroke(); } }
  else for (let i = 0; i < 3; i++) { x.strokeRect(18, 66 + i * 52, W - 36, 26); x.fillRect(18, 66 + i * 52, (W - 36) * [0.8, 0.45, 0.95][i], 26); }
  s.refresh();
  const m = s.mesh.material as THREE.MeshBasicMaterial;
  m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false; m.side = THREE.DoubleSide; m.color.setScalar(0.55);
  return s;
}

export function controlAssembly(g: THREE.Group, drone: THREE.Object3D, glow: THREE.Texture): Dressing {
  const P = new PropKit();
  const dark = std(0x10141c, 0.35, 0.85), mid = std(0x1a1e28, 0.3, 0.8), cyan = basic(0x3ff0ff, 0.85), teal = basic(0x0e4a54), glassy = std(0x14202a, 0.25, 0.8, 0x08303a);
  // the column under the disc, hex rings down it into the dark
  P.cyl(mid, 0.9, 0.9, 14, 6, 0, -7.2, 0);
  for (let i = 0; i < 6; i++) P.add(cyan, new THREE.TorusGeometry(0.98, 0.04, 4, 6), 0, -1.4 - i * 2, 0, Math.PI / 2, 0, Math.PI / 6);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; P.box(cyan, 0.04, 0.01, 1.3, Math.sin(a) * 1.6, 0.006, Math.cos(a) * 1.6, 0, a, 0); } // lines in the disc

  // six crystal pylons beyond the ring of forty, conduits out to them under the disc, a hexagonal halo overhead
  const R = 16, edge: number[] = [], pylons: THREE.Vector3[] = [];
  const oct = new THREE.OctahedronGeometry(1), e = new THREE.EdgesGeometry(oct), ep = e.attributes.position as THREE.BufferAttribute;
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 6 + (k * Math.PI) / 3, p = V(Math.sin(a) * R, 2, -Math.cos(a) * R); pylons.push(p);
    P.add(glassy, oct.clone(), p.x, p.y, p.z, 0, a, 0, 1.1, 6, 1.1);
    const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a), V(1.13, 6.1, 1.13));
    for (let i = 0; i < ep.count; i++) { const v = V(ep.getX(i), ep.getY(i), ep.getZ(i)).applyMatrix4(m); edge.push(v.x, v.y, v.z); }
    const h = V(Math.sin(a) * 8, 7.5, -Math.cos(a) * 8), h2 = V(Math.sin(a + Math.PI / 3) * 8, 7.5, -Math.cos(a + Math.PI / 3) * 8);
    P.run(mid, h, h2, 0.3); P.run(cyan, h.clone().setY(7.28), h2.clone().setY(7.28), 0.06); P.box(mid, 0.6, 0.6, 0.6, h.x, h.y, h.z);
    P.run(mid, h, V(Math.sin(a) * (R - 0.4), 7.6, -Math.cos(a) * (R - 0.4)), 0.16);
    P.run(cyan, V(Math.sin(a) * 1.0, -1.2, -Math.cos(a) * 1.0), V(Math.sin(a) * (R - 0.5), -1.2, -Math.cos(a) * (R - 0.5)), 0.07, 6);
  }
  oct.dispose(); e.dispose();
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3));
  g.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x3ff0ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })));
  for (const p of pylons) { const s = sprite(glow, 0x3ff0ff, 2.4, 0.5); s.position.copy(p); g.add(s); }

  // the interface console beside the disc's centre: a hex pillar, a tilted top of lit hex tiles
  const cx = 1.3, cz = -1.3, tilt = 0.35, C = V(cx, 0.93, cz), X = V(1, 0, 0), Z = V(0, -Math.sin(tilt), Math.cos(tilt)), N = V(0, Math.cos(tilt), Math.sin(tilt));
  P.cyl(mid, 0.26, 0.34, 0.9, 6, cx, 0.45, cz);
  P.add(dark, new THREE.CylinderGeometry(0.52, 0.52, 0.06, 6), C.x, C.y, C.z, tilt);
  const tiles: [number, number][] = [[0, 0], [0.17, 0], [-0.17, 0], [0.085, 0.15], [-0.085, 0.15], [0.085, -0.15], [-0.085, -0.15], [0.255, 0.15], [-0.255, -0.15]];
  tiles.forEach(([u, v], i) => { const p = C.clone().addScaledVector(X, u).addScaledVector(Z, v).addScaledVector(N, 0.04); P.add(i % 3 ? teal : cyan, new THREE.CylinderGeometry(0.075, 0.075, 0.015, 6), p.x, p.y, p.z, tilt, Math.PI / 6); });

  // maintenance arms over the Echo Drone, from a floating hex platform
  const db = new THREE.Box3().setFromObject(drone), dtop = db.max.y, d0 = drone.position;
  const py = dtop + 2.4;
  P.add(mid, new THREE.CylinderGeometry(0.7, 0.7, 0.18, 6), d0.x, py, d0.z);
  P.add(cyan, new THREE.TorusGeometry(0.72, 0.03, 4, 6), d0.x, py - 0.1, d0.z, Math.PI / 2, 0, Math.PI / 6);
  const tips: THREE.Sprite[] = [];
  for (const s of [-1, 1]) {
    const a = V(d0.x + s * 0.35, py - 0.1, d0.z), b = V(d0.x + s * 1.05, py - 0.75, d0.z + 0.35), c = V(d0.x + s * 0.8, dtop + 0.3, d0.z + 0.25 * s);
    P.run(mid, a, b, 0.12); P.run(mid, b, c, 0.1);
    for (const j of [a, b]) P.add(dark, new THREE.SphereGeometry(0.11, 8, 6), j.x, j.y, j.z);
    P.cyl(cyan, 0.02, 0.05, 0.16, 6, c.x, c.y - 0.06, c.z);
    const t = sprite(glow, 0x9ff8ff, 0.3, 0.8); t.position.set(c.x, c.y - 0.16, c.z); g.add(t); tips.push(t);
  }
  g.add(P.build());

  // the arc of data panels behind K-7, high enough to clear the sight lines to the ring
  [-50, -24, 24, 50].forEach((deg, i) => {
    const a = (deg * Math.PI) / 180, s = dataPanel(i);
    s.mesh.position.set(Math.sin(a) * 6.2, 3.6, -Math.cos(a) * 6.2); s.mesh.rotation.y = -a; g.add(s.mesh);
  });
  // pulses running out along the conduits
  const pulses = pylons.map(() => { const s = sprite(glow, 0x3ff0ff, 0.7, 0); g.add(s); return s; });
  const dir = pylons.map(p => V(p.x, 0, p.z).normalize());
  return {
    update(t) {
      pulses.forEach((s, k) => { const u = (t * 0.32 + k / 6) % 1, r = 1.0 + u * (R - 1.5); s.position.set(dir[k].x * r, -1.2, dir[k].z * r); s.material.opacity = Math.sin(Math.PI * u) * 0.8; });
      tips.forEach((s, i) => { s.material.opacity = Math.sin(t * 23 + i * 2) * Math.sin(t * 7.1 + i) > 0.1 ? 0.9 : 0.25; });
    },
  };
}
