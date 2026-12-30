import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PropKit, Screen, V, sprite, std } from './sceneKit';

/**
 * The Pro Circuit's world, shared by Fizz's Seat (render/seatPro.ts), his trailer and the gallery where they hear the
 * log (render/proPlaces.ts): packed grandstands, floodlight masts, sponsor boards, the gantry with its five red lights,
 * big screens, and the Kestrel Ring itself from outside.
 */

/** sponsors on the boards (made up; none is a real company) */
export const SPONSORS: [string, string, string, string][] = [
  ['ZIP COLA', 'DRINK IT UPSIDE DOWN', '#d8202c', '#fff4e0'], ['ORBITYRE', 'GRIP WITHOUT GROUND', '#f0b820', '#15120a'], ['NOVA NOODLE', 'READY IN ONE G', '#123a8a', '#ffe28a'],
  ['PALEBLUE BANK', 'YOUR MONEY, ELSEWHERE', '#e8eef4', '#123050'], ['VOLT & DAUGHTERS', 'COILS SINCE EVER', '#157a5a', '#eafff4'], ['KESTREL RING', 'NINE SYSTEMS, ONE START', '#f2f2ee', '#c81e2a'],
];

/** One of the crowd: a coat, a head, arms down or up. Unlit colour comes from the instance, light from the scene. */
function fan(arms: boolean) {
  const paint = (g: THREE.BufferGeometry, c: number) => { const n = g.index ? g.toNonIndexed() : g, k = new THREE.Color(c), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([k.r, k.g, k.b], i); n.setAttribute('color', new THREE.BufferAttribute(a, 3)); n.deleteAttribute('uv'); return n; };
  const parts = [paint(new THREE.CylinderGeometry(0.15, 0.2, 0.62, 7).translate(0, 0.62, 0), 0xffffff), paint(new THREE.SphereGeometry(0.125, 8, 6).translate(0, 1.08, 0), 0xd8b090), paint(new THREE.BoxGeometry(0.34, 0.34, 0.3).translate(0, 0.2, 0.06), 0x1c1e26)];
  for (const s of [-1, 1]) parts.push(paint(arms ? new THREE.CylinderGeometry(0.045, 0.05, 0.56, 5).rotateZ(-s * 0.35).translate(s * 0.27, 1.12, 0.03) : new THREE.CylinderGeometry(0.05, 0.05, 0.46, 5).rotateZ(s * 0.18).translate(s * 0.2, 0.66, 0.04), 0xf0f0f0));
  return mergeGeometries(parts)!;
}

export interface Crowd { group: THREE.Group; seats: THREE.Vector3[]; update(t: number, joy: number): void }
/**
 * A grandstand `w` wide with `rows` of seats stepping up and back, facing +Z, every seat taken; a roof on ribs with a
 * strip of light. `update(t, joy)`: 0 sat still, 1 on their feet.
 */
export function grandstand(w: number, rows: number, rand: () => number, every = 1, roof = true): Crowd {
  const g = new THREE.Group(), kit = new PropKit(), deck = std(0x3a3f4a, 0.8, 0.3), rail = std(0xc8ccd4, 0.4, 0.7), dark = std(0x171a20, 0.8, 0.4), lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfeaff).multiplyScalar(0.95) });
  const D = 0.86, R = 0.46, seats: THREE.Vector3[] = [];
  for (let r = 0; r < rows; r++) {
    kit.box(deck, w, R * (r + 1), D, 0, R * (r + 1) / 2, -r * D); kit.box(dark, w, 0.03, 0.06, 0, R * (r + 1) + 0.02, -r * D + D / 2 - 0.04);
    for (let x = -w / 2 + 0.4; x < w / 2 - 0.3; x += 0.62 * every) if (Math.abs((x % 11) - 5) > 0.5) seats.push(V(x + (rand() - 0.5) * 0.12, R * (r + 1), -r * D - 0.05));
  }
  kit.run(rail, V(-w / 2, 1.05, D * 0.55), V(w / 2, 1.05, D * 0.55), 0.05); for (let x = -w / 2; x <= w / 2; x += 2) kit.box(rail, 0.04, 1.05, 0.04, x, 0.52, D * 0.55);
  if (roof) for (let x = -w / 2; x <= w / 2 + 0.01; x += w / Math.max(2, Math.round(w / 9))) {
    const back = V(x, 0, -rows * D - 0.6), top = V(x, rows * R + 4.4, -rows * D * 0.8), tip = V(x, rows * R + 5.2, 0.8);
    kit.run(rail, back, top, 0.24); kit.run(rail, top, tip, 0.18); kit.run(rail, back.clone().setY(rows * R), V(x, rows * R + 4.8, -rows * D * 0.35), 0.1);
  }
  if (roof) { kit.box(dark, w + 1, 0.14, rows * D + 1.4, 0, rows * R + 4.95, -rows * D * 0.4, -0.1); kit.box(lit, w, 0.08, 0.12, 0, rows * R + 5.1, 0.9); }
  kit.box(dark, w + 0.4, rows * R + 1, 0.3, 0, (rows * R + 1) / 2, -rows * D - 0.3);
  g.add(kit.build());
  const COATS = [0xb8323c, 0x2f5ea8, 0xe0a030, 0x4a8a5a, 0x8a4ab0, 0xd0d4dc, 0x303642, 0xd8682a, 0x3a8a96], mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const sets = [0, 1, 2].map(k => { const at = seats.filter((_, i) => i % 3 === k), m = new THREE.InstancedMesh(fan(k === 2), mat, at.length), mx = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    at.forEach((p, i) => { q.setFromAxisAngle(V(0, 1, 0), (rand() - 0.5) * 0.5); const s = 0.9 + rand() * 0.25; m.setMatrixAt(i, mx.compose(p, q, V(s, s, s))); m.setColorAt(i, c.setHex(COATS[Math.floor(rand() * COATS.length)]).multiplyScalar(0.7 + rand() * 0.5)); });
    m.computeBoundingSphere(); g.add(m); return m; });
  return { group: g, seats, update(t, joy) { sets.forEach((m, k) => { m.position.y = joy * 0.16 * Math.abs(Math.sin(t * (5.2 + k * 0.7) + k * 2)); m.position.x = joy * 0.04 * Math.sin(t * 2.6 + k * 2); }); } };
}

/** a run of sponsor boards along +X, facing +Z; each board is its own screen, so a scene can put it out */
export function boards(w: number, h: number, n: number, from = 0): { group: THREE.Group; each: Screen[] } {
  const g = new THREE.Group(), kit = new PropKit(), frame = std(0x20242c, 0.6, 0.6), each: Screen[] = [], bw = w / n;
  for (let i = 0; i < n; i++) {
    const [a, b, bg, ink] = SPONSORS[(i + from) % SPONSORS.length], x = -w / 2 + bw * (i + 0.5), s = new Screen(bw - 0.12, h, bg, 384);
    const c = s.ctx; c.fillStyle = bg; c.fillRect(0, 0, s.W, s.H); c.fillStyle = ink; c.textAlign = 'center'; c.font = `900 italic ${s.H * 0.5}px system-ui, sans-serif`; c.fillText(a, s.W / 2, s.H * 0.56, s.W * 0.88);
    c.globalAlpha = 0.75; c.font = `700 ${s.H * 0.17}px system-ui, sans-serif`; c.fillText(b, s.W / 2, s.H * 0.83, s.W * 0.8); c.globalAlpha = 1; s.refresh();
    (s.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.5); s.mesh.position.set(x, h / 2 + 0.1, 0.07); g.add(s.mesh); each.push(s);
    kit.box(frame, bw - 0.04, h + 0.1, 0.1, x, h / 2 + 0.1, 0);
  }
  g.add(kit.build());
  return { group: g, each };
}

/** a big screen in its housing, with speaker stacks either side, facing +Z */
export function bigScreen(w: number, h: number, px = 768): { group: THREE.Group; s: Screen; cones: THREE.Mesh[] } {
  const g = new THREE.Group(), kit = new PropKit(), box = std(0x1a1d24, 0.7, 0.5), rib = std(0x4a505c, 0.5, 0.7), cones: THREE.Mesh[] = [], cone = std(0x4a4f5c, 0.8, 0.2);
  kit.box(box, w + 0.5, h + 0.5, 0.6, 0, 0, -0.34); for (const s of [-1, 1]) kit.box(rib, w + 0.7, 0.14, 0.7, 0, s * (h / 2 + 0.3), -0.3);
  for (const s of [-1, 1]) { const x = s * (w / 2 + 0.95), n = Math.max(3, Math.round(h / 1.3)); kit.box(box, 1.2, h + 0.5, 1, x, 0, -0.4);
    for (let i = 0; i < n; i++) { const y = -h / 2 + (i + 0.5) * h / n; kit.add(rib, new THREE.TorusGeometry(0.46, 0.05, 6, 24), x, y, 0.1); const c = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 8, 0, 6.29, 0, 1.0).rotateX(Math.PI / 2), cone); c.scale.z = 0.45; c.position.set(x, y, -0.12); g.add(c); cones.push(c); } }
  g.add(kit.build());
  const s = new Screen(w, h, '#05070c', px); g.add(s.mesh);
  return { group: g, s, cones };
}

/** the start gantry: `w` between its legs, five lamps over the road, seen from -Z (from the grid, looking up the road) */
export function startGantry(w: number, h: number, glow: THREE.Texture) {
  const g = new THREE.Group(), kit = new PropKit(), white = std(0xe8eaee, 0.5, 0.4), dark = std(0x15171c, 0.7, 0.4), red = std(0xc81e2a, 0.6, 0.3);
  for (const s of [-1, 1]) { for (const z of [-0.5, 0.5]) kit.run(white, V(s * w / 2, 0, z), V(s * w / 2, h + 1.2, z), 0.2); for (let y = 0.4; y < h + 1; y += 1) kit.run(white, V(s * w / 2, y, -0.5), V(s * w / 2, y + 1, 0.5), 0.08); kit.box(red, 1.1, 0.5, 1.6, s * w / 2, 0.25, 0); }
  for (const y of [h, h + 1.2]) for (const z of [-0.5, 0.5]) kit.run(white, V(-w / 2, y, z), V(w / 2, y, z), 0.16);
  for (let x = -w / 2; x < w / 2; x += 1.2) { kit.run(white, V(x, h, -0.5), V(x + 1.2, h + 1.2, -0.5), 0.07); kit.run(white, V(x, h, 0.5), V(x + 1.2, h + 1.2, 0.5), 0.07); }
  kit.box(dark, 8.6, 1.5, 0.5, 0, h - 0.1, -0.75);
  const lamps: { m: THREE.MeshBasicMaterial; halo: THREE.Sprite }[] = [];
  for (let i = 0; i < 5; i++) {
    const x = (2 - i) * 1.6, m = new THREE.MeshBasicMaterial({ color: 0x2a0606 }); // left to right as the grid sees them
    kit.add(dark, new THREE.TorusGeometry(0.56, 0.07, 6, 28), x, h - 0.1, -1.02);
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.52, 28).rotateY(Math.PI), m); d.position.set(x, h - 0.1, -1.03); g.add(d);
    const halo = sprite(glow, 0xff2418, 2.4, 0); halo.position.set(x, h - 0.1, -1.4); g.add(halo); lamps.push({ m, halo });
  }
  g.add(kit.build());
  return { group: g, set(n: number) { lamps.forEach((l, i) => { const on = i < n; l.m.color.setHex(on ? 0xff2a1c : 0x2a0606).multiplyScalar(on ? 1.5 : 1); l.halo.material.opacity = on ? 0.55 : 0; }); } };
}

/** a floodlight mast, its lamps toward +Z */
export function mast(kit: PropKit, steel: THREE.Material, lit: THREE.Material, x: number, y: number, z: number, h: number, yaw: number) {
  kit.cyl(steel, 0.14, 0.26, h, 8, x, y + h / 2, z); const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { const u = (i - 1.5) * 0.72, yy = y + h + r * 0.62; kit.box(steel, 0.62, 0.52, 0.2, x + c * u, yy, z - s * u, 0, yaw, 0); kit.box(lit, 0.5, 0.4, 0.04, x + c * u + s * 0.12, yy, z - s * u + c * 0.12, 0, yaw, 0); }
}

/** The Kestrel Ring from outside: a wheel `r` in radius with the road inside its rim, stands lit all the way round, spokes to a hub. */
export function kestrelRing(r: number, glow: THREE.Texture, env: THREE.Texture | null, rand: () => number) {
  const g = new THREE.Group(), kit = new PropKit(), hull = new THREE.MeshStandardMaterial({ color: 0xc4c8d0, roughness: 0.5, metalness: 0.5, envMap: env, envMapIntensity: 0.5, flatShading: true }), dark = std(0x2a2e38, 0.7, 0.5), red = std(0xb01c28, 0.6, 0.3);
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe8c0).multiplyScalar(0.95) }), road = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8fd8ff).multiplyScalar(0.8) }), u = r / 100, N = 72;
  kit.add(dark, new THREE.TorusGeometry(r, u * 5, 10, 180)); kit.add(hull, new THREE.TorusGeometry(r, u * 6.2, 6, 72, Math.PI * 1.36), 0, 0, 0, 0, 0, 0.9);
  for (const z of [-3.4, 3.4]) kit.add(road, new THREE.TorusGeometry(r - u * 5.2, u * 0.16, 5, 240), 0, 0, u * z);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = i % 9;
    const at = (q: number, z: number) => V(c * q, s * q, z);
    for (const z of [-1, 1]) { const p = at(r - u * 3.4, z * u * 7.6); kit.box(k === 0 ? red : dark, u * 7.6, u * 2.2, u * 5.4, p.x, p.y, p.z, 0, 0, a + Math.PI / 2); const q = at(r - u * 4.8, z * u * 7.2); kit.box(lit, u * 7, u * 0.24, u * 3.6, q.x, q.y, q.z, 0, 0, a + Math.PI / 2); } // the stands, lit
    if (k === 4) { const p = at(r + u * 7.5, 0); kit.box(hull, u * 9, u * 4, u * 8, p.x, p.y, 0, 0, 0, a + Math.PI / 2); }
    if (k === 0) { kit.run(hull, at(u * 12, 0), at(r - u * 2, 0), u * 1.5); kit.run(dark, at(u * 12, u * 4), at(r - u * 4, u * 5), u * 0.5); }
  }
  kit.cyl(hull, u * 13, u * 13, u * 9, 32, 0, 0, 0, Math.PI / 2); kit.cyl(red, u * 9, u * 13, u * 5, 32, 0, 0, u * 7, Math.PI / 2); kit.cyl(dark, u * 3, u * 8, u * 14, 20, 0, 0, u * 16, Math.PI / 2);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; kit.box(lit, u * 1.6, u * 0.7, u * 0.2, Math.cos(a) * u * 13.1, Math.sin(a) * u * 13.1, u * 1.5, 0, 0, a + Math.PI / 2); }
  g.add(kit.build());
  // ten thousand cameras and house lights, round the rim
  const n = 1400, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const a = rand() * Math.PI * 2, q = r - u * (3 + rand() * 2.4), sd = rand() < 0.5 ? -1 : 1; pos.set([Math.cos(a) * q, Math.sin(a) * q, sd * u * (5 + rand() * 5.5)], i * 3); c.setHSL(rand() < 0.6 ? 0.11 : rand(), 0.7, 0.55 + rand() * 0.3); col.set([c.r, c.g, c.b], i * 3); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: u * 1.1, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  // the field going round: twenty sparks on the road
  const cars = Array.from({ length: 20 }, (_, i) => { const s = sprite(glow, i % 3 ? 0xffb060 : 0x8fe8ff, u * 2.6, 0.95); g.add(s); return { s, a: 1.2 - i * 0.045 - rand() * 0.02, z: (rand() - 0.5) * u * 4 }; });
  return { group: g, update(t: number, speed = 0.05) { for (const c of cars) { const a = c.a + t * speed; c.s.position.set(Math.cos(a) * (r - u * 6.4), Math.sin(a) * (r - u * 6.4), c.z); } } };
}
