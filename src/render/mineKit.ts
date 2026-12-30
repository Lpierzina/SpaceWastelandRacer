import * as THREE from 'three';
import { PropKit, Screen, V, sprite, std } from './sceneKit';
import { rockDetail } from './surfaceDetail';

/**
 * The Ashfall deep crews' world, shared by their Seat (render/seatDeep.ts), their debrief room and the place they hear
 * the log (render/deepPlaces.ts): rough-cut headings, steel arches, strings of lamps, the drilled face with a radio cap
 * in every hole, the tally board, crates, and Oggo's shot book.
 */

/** smooth noise, -1..1, from sines (cheap, and the same every run) */
const wob = (x: number, y: number, z: number) => Math.sin(x * 1.7 + z * 0.9) * Math.cos(y * 1.3 - x * 0.6) * 0.6 + Math.sin(z * 2.3 + y * 1.9 + 1.3) * 0.4;
/** a broken-stone step: the same for every point in a cell, so faces come out in slabs */
const slab = (x: number, y: number, z: number) => { const h = Math.sin(Math.floor(x) * 127.1 + Math.floor(y) * 311.7 + Math.floor(z) * 74.7) * 43758.5453; return (h - Math.floor(h)) * 2 - 1; };
/** cut stone: how far a wall stands out at a point, about -1..1 */
export const crag = (x: number, y: number, z: number) => wob(x * 0.8, y * 0.8, z * 0.8) * 0.55 + slab(x * 0.9, y * 0.8, z * 0.9) * 0.45;
const ROCK = [0x4a3e38, 0x5a493e, 0x3c3330, 0x675243];

/** a grid of points as a flat-shaded, vertex-coloured rock surface */
export function rockSheet(nu: number, nv: number, at: (u: number, v: number, out: THREE.Vector3) => void, rand: () => number, mat: THREE.Material) {
  const pos: number[] = [], col: number[] = [], P: THREE.Vector3[] = [], c = new THREE.Color();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = new THREE.Vector3(); at(i / nu, j / nv, p); P.push(p); }
  const tri = (a: number, b: number, d: number) => {
    c.setHex(ROCK[Math.floor(rand() * ROCK.length)]).multiplyScalar(0.86 + rand() * 0.2);
    for (const i of [a, b, d]) { pos.push(P[i].x, P[i].y, P[i].z); col.push(c.r, c.g, c.b); }
  };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1; tri(a, b, d); tri(b, e, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

export const mineRock = (env: THREE.Texture | null, detailed: boolean) => {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.96, metalness: 0.03, envMap: env, envMapIntensity: 0.12, flatShading: true, side: THREE.DoubleSide });
  return detailed ? rockDetail(m, 1.6, 0.8, 0.7) : m;
};

/** A heading driven through rock from z = z0 back to z = z1 (z1 < z0), `w` wide and `h` high at the crown, closed at z1 when `face`; open at z0 when `mouth`. */
export function heading(z0: number, z1: number, w: number, h: number, rand: () => number, mat: THREE.Material, face = true, mouth = false): THREE.Group {
  const g = new THREE.Group(), len = z0 - z1, nz = Math.max(6, Math.round(len / 0.7));
  const wall = (u: number, z: number, out: THREE.Vector3) => { // from the left foot, over the crown, to the right foot
    const a = Math.PI * (1.06 - u * 1.12), x = Math.cos(a) * w / 2, y = Math.sin(a) > 0 ? Math.sin(a) ** 0.72 * h : Math.sin(a) * h;
    const k = 1 + 0.05 * wob(x, y, z) + 0.045 * slab(x * 0.9, y * 0.9, z * 0.8);
    out.set(x * k, Math.max(-0.1, y * k), z);
  };
  g.add(rockSheet(38, Math.round(nz * 1.5), (u, v, out) => wall(u, z0 - v * len, out), rand, mat));
  g.add(rockSheet(14, nz, (u, v, out) => { const x = (0.5 - u) * w * 1.22, z = z0 - v * len; out.set(x, 0.05 * wob(x * 2, 0, z * 1.7) - 0.03 + 0.03 * slab(x * 1.4, 0, z * 1.4), z); }, rand, mat));
  if (face) g.add(rockSheet(30, 20, (u, v, out) => {
    const x = (u - 0.5) * w * 1.15, y = v * h * 1.1 - 0.1; out.set(x, y, z1 + 0.25 * wob(x, y, 2) + 0.3 * slab(x * 0.8, y * 0.8, 7) + 0.25);
  }, rand, mat));
  if (mouth) return g;
  const shut = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.3, h * 1.4), new THREE.MeshBasicMaterial({ color: 0x050302, side: THREE.DoubleSide })); shut.position.set(0, h * 0.5, z0 + 0.1); g.add(shut); // the way out, unlit
  return g;
}

/** steel arches every `step` along a heading, with laggings between their crowns, a pipe run and a duct under the roof */
export function arches(kit: PropKit, z0: number, z1: number, w: number, h: number, step: number, mats: { steel: THREE.Material; wood: THREE.Material; duct: THREE.Material }) {
  const at = (u: number, z: number) => { const a = Math.PI * (1 - u); return V(Math.cos(a) * w * 0.475, Math.sin(a) ** 0.72 * h * 0.94, z); };
  for (let z = z0 - step / 2; z > z1 + 0.8; z -= step) {
    for (let i = 0; i < 12; i++) { kit.run(mats.steel, at(i / 12, z), at((i + 1) / 12, z), 0.17); if (i % 3 === 1) { const p = at(i / 12, z); kit.box(mats.steel, 0.3, 0.3, 0.26, p.x, p.y, z); } }
    if (z - step > z1 + 0.8) for (const u of [0.24, 0.36, 0.5, 0.64, 0.76]) kit.run(mats.wood, at(u, z).multiplyScalar(1.02).setZ(z), at(u, z).multiplyScalar(1.02).setZ(z - step), 0.13);
  }
  kit.run(mats.duct, V(w * 0.22, h * 0.8, z0), V(w * 0.22, h * 0.8, z1 + 3), 0.62, 14);
  for (let z = z0; z > z1 + 3; z -= 1.1) kit.add(mats.steel, new THREE.TorusGeometry(0.32, 0.025, 4, 16), w * 0.22, h * 0.8, z);
  for (const [x, y] of [[-w * 0.45, 1.6], [-w * 0.452, 1.78]]) kit.run(mats.steel, V(x, y, z0), V(x, y, z1 + 2), 0.08, 8);
}

/** a string of caged lamps down a heading: bulbs (one unlit material, so a scene can put them out), a glow each */
export function lampString(g: THREE.Group, glow: THREE.Texture, kit: PropKit, cable: THREE.Material, pts: THREE.Vector3[], color = 0xffc070) {
  const out: { bulb: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; halo: THREE.Sprite; p: THREE.Vector3 }[] = [];
  pts.forEach((p, i) => {
    if (i) { const a = pts[i - 1], m = a.clone().add(p).multiplyScalar(0.5).add(V(0, -0.16, 0)); kit.run(cable, a.clone().add(V(0, 0.12, 0)), m, 0.03, 5); kit.run(cable, m, p.clone().add(V(0, 0.12, 0)), 0.03, 5); }
    kit.cyl(cable, 0.05, 0.08, 0.1, 8, p.x, p.y + 0.1, p.z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6) })); bulb.position.copy(p); g.add(bulb);
    const halo = sprite(glow, color, 0.7, 0.5); halo.position.copy(p); g.add(halo);
    out.push({ bulb, halo, p: p.clone() });
  });
  return out;
}

/** the holes drilled in the face: the cap in each, and where its light sits */
export function chargedFace(kit: PropKit, z: number, w: number, dark: THREE.Material, brass: THREE.Material): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) {
    const x = (c - 3) * w * 0.118 + (r % 2 ? 0.16 : -0.1), y = 0.75 + r * 0.72, zz = z + 0.5 + 0.12 * Math.sin(c * 2.1 + r * 1.7);
    kit.cyl(dark, 0.075, 0.075, 0.5, 10, x, y, zz - 0.2, Math.PI / 2); // the hole's collar
    kit.cyl(brass, 0.045, 0.045, 0.2, 10, x, y, zz + 0.12, Math.PI / 2); kit.box(dark, 0.1, 0.05, 0.03, x, y + 0.05, zz + 0.16); // the cap, its receiver
    out.push(V(x, y + 0.055, zz + 0.2));
  }
  return out;
}

export const CREW = ['O. BLINK', 'S. TARN', 'M. IVES', 'D. HARKIN', 'R. OLDE', 'K. BRAM', 'L. FENN', 'A. ROE', 'T. GAUNT', 'P. WICK', 'E. SORREL'];
/** the two whose tallies were never taken down again */
export const LOST = ['D. HARKIN', 'A. ROE'];

/** The tally board: a hook and a brass tag for everyone below ground. Looks along +Z; `keep`: only these tags still hang. */
export function tallyBoard(keep?: string[]): THREE.Group {
  const g = new THREE.Group(), kit = new PropKit(), wood = std(0x5a4030, 0.95, 0.05), edge = std(0x2c2420, 0.8, 0.3), iron = std(0x8a8078, 0.5, 0.8), brass = std(0xb08a3a, 0.4, 0.75);
  kit.box(wood, 2.5, 1.35, 0.06); for (const s of [-1, 1]) { kit.box(edge, 2.62, 0.08, 0.1, 0, s * 0.68, 0.01); kit.box(edge, 0.08, 1.4, 0.1, s * 1.27, 0, 0.01); }
  const title = new Screen(1.9, 0.2, '#2a211b', 512); title.lines([{ text: 'LEVEL NINE · BELOW GROUND', size: 26, color: '#e8d8b0', align: 'center', weight: 900 }]);
  (title.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.42); title.mesh.position.set(0, 0.52, 0.04); g.add(title.mesh);
  CREW.forEach((n, i) => {
    const row = i < 6 ? 0 : 1, x = row ? -0.86 + (i - 6) * 0.43 : -1.0 + i * 0.4, y = row ? -0.32 : 0.16;
    kit.box(iron, 0.02, 0.02, 0.07, x, y + 0.17, 0.05); kit.box(iron, 0.02, 0.05, 0.02, x, y + 0.185, 0.085);
    if (keep && !keep.includes(n)) return;
    kit.box(brass, 0.3, 0.2, 0.012, x, y + 0.02, 0.065, 0.06, 0, (i % 3 - 1) * 0.05); kit.add(iron, new THREE.TorusGeometry(0.03, 0.006, 5, 12), x, y + 0.145, 0.07);
    const t = new Screen(0.28, 0.17, '#8a6a2a', 192); t.lines([{ text: String(i + 1), size: 34, color: '#241804', align: 'center', weight: 900 }, { text: n, size: 27, color: '#241804', align: 'center', weight: 900 }]);
    (t.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.62); t.mesh.position.set(x, y + 0.02, 0.074); t.mesh.rotation.set(0.06, 0, (i % 3 - 1) * 0.05); g.add(t.mesh);
  });
  g.add(kit.build());
  return g;
}

/** a firing box on a tripod: a dial, a key slot, a guarded button (its face toward +Z, tipped back) */
export function firingBox(): { group: THREE.Group; dial: Screen } {
  const g = new THREE.Group(), kit = new PropKit(), box = std(0x8a2418, 0.55, 0.45), dark = std(0x1a1614, 0.7, 0.4), steel = std(0x8a8680, 0.4, 0.8), yellow = std(0xd8a820, 0.6, 0.3);
  for (const a of [0.5, 2.6, 4.7]) kit.run(steel, V(0, 0.92, 0), V(Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36), 0.04, 6);
  kit.box(box, 0.5, 0.34, 0.26, 0, 1.06, 0, -0.35); kit.box(dark, 0.46, 0.3, 0.02, 0, 1.105, 0.122, -0.35); kit.box(steel, 0.3, 0.03, 0.03, 0, 1.27, -0.06);
  for (const s of [-1, 1]) kit.box(yellow, 0.03, 0.36, 0.28, s * 0.255, 1.06, 0, -0.35);
  kit.cyl(steel, 0.035, 0.035, 0.03, 12, 0.14, 1.06, 0.15, Math.PI / 2 - 0.35); kit.box(dark, 0.01, 0.04, 0.034, 0.14, 1.06, 0.153, -0.35); // the slot, empty
  g.add(kit.build());
  const dial = new Screen(0.24, 0.13, '#120802', 256); dial.lines([{ text: 'SAFE', size: 62, color: '#8aff7a', align: 'center', weight: 900 }, { text: 'KEY OUT', size: 24, color: '#ffb050', align: 'center' }]);
  dial.mesh.position.set(-0.08, 1.13, 0.146); dial.mesh.rotation.x = -0.35; g.add(dial.mesh);
  return { group: g, dial };
}

/** the shotfirer's key: brass, on a red tag, about a hand long */
export function shotKey(k = 1): THREE.Group {
  const kit = new PropKit(), brass = std(0xe8b850, 0.35, 0.35), red = std(0xc02818, 0.7, 0.1); brass.emissive.setHex(0x5a3a08);
  kit.cyl(brass, 0.009, 0.009, 0.16, 8, 0, 0.035, 0); kit.add(brass, new THREE.TorusGeometry(0.032, 0.009, 8, 20), 0, -0.07, 0);
  kit.box(brass, 0.034, 0.014, 0.008, 0.017, 0.098, 0); kit.box(brass, 0.026, 0.012, 0.008, 0.013, 0.074, 0);
  kit.box(red, 0.03, 0.045, 0.004, -0.04, -0.085, 0.008, 0, 0, 0.25);
  const g = kit.build(); g.scale.setScalar(k); return g;
}

/** a timber crate, stencilled */
export function capCrate(text: string, sub: string, w = 0.9, h = 0.5, d = 0.55): THREE.Group {
  const g = new THREE.Group(), kit = new PropKit(), wood = std(0x7a5c3c, 0.95, 0.03), dark = std(0x3a2c20, 0.9, 0.1);
  kit.box(wood, w, h, d); for (const s of [-1, 1]) { kit.box(dark, 0.06, h + 0.03, d + 0.03, s * (w / 2 - 0.08)); kit.box(dark, w + 0.02, 0.05, d + 0.02, 0, s * (h / 2 - 0.05)); }
  g.add(kit.build());
  const s = new Screen(w - 0.26, h - 0.18, '#7a5c3c', 256); s.lines([{ text, size: 44, color: '#1c120a', align: 'center', weight: 900 }, { text: sub, size: 24, color: '#5a1408', align: 'center', weight: 800 }]);
  (s.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.3); s.mesh.position.z = d / 2 + 0.018; g.add(s.mesh);
  return g;
}

/** a page of the shot book: Shot 4,118, its last line blank until somebody signs it */
export function shotPage(w: number, h: number): { s: Screen; draw(state: { by: number; clear: boolean; stamp: boolean }): void } {
  const s = new Screen(w, h, '#d9cba6', 640), by = 'HDS FIELD SUPPORT'; let last = '';
  (s.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.55);
  return { s, draw(o) {
    const n = Math.round(o.by * by.length), key = `${n}|${o.clear}|${o.stamp}`; if (key === last) return; last = key;
    const x = s.ctx, W = s.W, H = s.H; x.fillStyle = '#d9cba6'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(90,120,150,0.35)'; x.lineWidth = 2; for (let y = H * 0.24; y < H * 0.97; y += H * 0.082) { x.beginPath(); x.moveTo(W * 0.05, y); x.lineTo(W * 0.95, y); x.stroke(); }
    x.strokeStyle = 'rgba(170,50,40,0.4)'; x.beginPath(); x.moveTo(W * 0.13, 0); x.lineTo(W * 0.13, H); x.stroke();
    x.textAlign = 'left'; x.fillStyle = '#3a2a1c'; x.font = `900 ${H * 0.078}px Georgia, serif`; x.fillText('SHOT BOOK · HOLLOW NINE', W * 0.16, H * 0.14);
    const line = (i: number, a: string, b: string, ink = '#22304a') => { const y = H * (0.312 + i * 0.082); x.fillStyle = '#6a5a48'; x.font = `700 ${H * 0.042}px system-ui, sans-serif`; x.fillText(a, W * 0.16, y, W * 0.32); x.fillStyle = ink; x.font = `italic 700 ${H * 0.058}px Georgia, serif`; x.fillText(b, W * 0.52, y, W * 0.44); };
    line(0, 'SHOT', '4,118'); line(1, 'TIME BOOKED', '06:15'); line(2, 'TIME FIRED', '06:11:00'); line(3, 'CREW DOWN', 'eleven'); line(4, 'CREW UP', 'nine');
    line(6, 'FIRED BY', by.slice(0, n), '#8a1410'); if (!n) { x.fillStyle = 'rgba(138,20,16,0.10)'; x.fillRect(W * 0.5, H * 0.745, W * 0.45, H * 0.075); }
    if (o.clear) line(7, 'ALL CLEAR', 'O. Blink');
    if (o.stamp) { x.save(); x.translate(W * 0.66, H * 0.5); x.rotate(-0.16); x.globalAlpha = 0.82; x.strokeStyle = x.fillStyle = '#a01c14'; x.lineWidth = 8; x.strokeRect(-W * 0.27, -H * 0.085, W * 0.54, H * 0.17); x.textAlign = 'center'; x.font = `900 ${H * 0.082}px system-ui, sans-serif`; x.fillText('LICENCE WITHDRAWN', 0, H * 0.03, W * 0.5); x.restore(); }
    s.refresh();
  } };
}

/** an asteroid with a mine's headworks on its near side: a lit pit-head, a gantry, a landing pad (radius `r`) */
export function mineRockHead(glow: THREE.Texture, env: THREE.Texture | null, r: number, rand: () => number, detailed: boolean) {
  const g = new THREE.Group(), stone = new THREE.MeshStandardMaterial({ color: 0x6a5a4e, roughness: 0.95, metalness: 0.04, envMap: env, envMapIntensity: 0.2 });
  if (detailed) rockDetail(stone, r * 0.16, 1, 1);
  // a big lump, broken and cratered, its top planed flat for the headworks
  const body = new THREE.IcosahedronGeometry(1, detailed ? 20 : 9), bp = body.attributes.position as THREE.BufferAttribute, p = new THREE.Vector3(), pits = Array.from({ length: 16 }, () => ({ d: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), a: 0.12 + rand() * 0.26 }));
  for (let i = 0; i < bp.count; i++) {
    p.fromBufferAttribute(bp, i).normalize();
    let k = 1 + 0.13 * wob(p.x * 2.1, p.y * 2.1, p.z * 2.1) + 0.05 * wob(p.x * 6 + 2, p.y * 6, p.z * 6) + 0.022 * wob(p.x * 17, p.y * 17 + 1, p.z * 17);
    for (const c of pits) { const q = p.angleTo(c.d) / c.a; if (q < 1.25) k += q < 1 ? -0.07 * c.a * 3 * (1 - q * q) : 0.012 * (1.25 - q) * 4 * c.a * 3; }
    p.multiplyScalar(k); if (p.y > 0.93) p.y = 0.93 + (p.y - 0.93) * 0.15; bp.setXYZ(i, p.x, p.y, p.z);
  }
  body.computeVertexNormals();
  const rock = new THREE.Mesh(body, stone); rock.scale.set(r, r * 0.8, r * 0.9); g.add(rock);
  const kit = new PropKit(), steel = std(0x5a5450, 0.6, 0.6), dark = std(0x24201e, 0.8, 0.4), rust = std(0x8a4420, 0.8, 0.35), lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc070).multiplyScalar(1.1) });
  const y0 = r * 0.745, u = r * 0.017;
  kit.box(dark, u * 26, u * 3, u * 18, 0, y0, 0); kit.box(steel, u * 12, u * 9, u * 9, -u * 5, y0 + u * 6, 0); kit.box(rust, u * 7, u * 5, u * 8, u * 6, y0 + u * 4, u * 3);
  for (let i = 0; i < 14; i++) kit.box(lit, u * 0.7, u * 0.9, u * 0.1, -u * 10 + (i % 7) * u * 1.6, y0 + u * (4 + Math.floor(i / 7) * 3), u * 4.55); // windows
  for (const s of [-1, 1]) { kit.run(steel, V(u * 2 + s * u * 3, y0, -u * 2), V(u * 2 + s * u * 0.8, y0 + u * 22, 0), u * 0.6); kit.run(steel, V(u * 2 + s * u * 3, y0, u * 4), V(u * 2 + s * u * 0.8, y0 + u * 22, 0), u * 0.6); }
  for (let i = 1; i < 6; i++) { const k = 1 - i / 7.5; kit.box(steel, u * 6.4 * k, u * 0.4, u * 0.4, u * 2, y0 + i * u * 3.6, 0); }
  kit.add(rust, new THREE.TorusGeometry(u * 2.6, u * 0.35, 6, 24), u * 2, y0 + u * 22.5, 0); // the winding wheel
  kit.cyl(dark, u * 6, u * 6.4, u * 0.8, 24, u * 17, y0 + u * 1.2, u * 3); // the pad
  for (let i = 0; i < 26; i++) { const a = rand() * Math.PI * 2, q = u * (12 + rand() * 16); kit.box(rand() < 0.5 ? steel : dark, u * (0.6 + rand() * 1.6), u * (0.8 + rand() * 2), u * (0.6 + rand() * 1.6), Math.cos(a) * q, y0 - u * 0.2, Math.sin(a) * q); }
  g.add(kit.build());
  const lights: { s: THREE.Sprite; rate: number }[] = [];
  for (const [x, y, z, c, sz] of [[2, 25, 0, 0xff5030, 5], [-10, 11, 5, 0xffd090, 4], [11, 7.5, 7, 0xffd090, 4], [17, 2.4, 9, 0x8aff9a, 2.6], [23, 2.4, 3, 0x8aff9a, 2.6], [11, 2.4, 3, 0x8aff9a, 2.6]] as const) {
    const s = sprite(glow, c, u * sz, 0.9); s.position.set(u * x, y0 + u * y, u * z); g.add(s); lights.push({ s, rate: c === 0xff5030 ? 2.4 : 0 });
  }
  return { group: g, lights, top: y0, unit: u };
}
