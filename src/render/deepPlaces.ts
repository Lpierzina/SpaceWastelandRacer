import * as THREE from 'three';
import { OGGO, animateCharacter, character, crewLook, restPose, rigOf } from './characters';
import { PropKit, SCREEN_LEVEL, Screen, V, lerpV, smooth, sprite, std } from './sceneKit';
import { LOST, arches, crag, rockSheet, capCrate, firingBox, heading, lampString, mineRock, shotKey, shotPage, tallyBoard } from './mineKit';
import { type Ctx, HEAR_B as B, type HearCtx, type Place, type Vignette, logCard, logScreen, parked } from './mentorKit';
import { rng } from '../core/rng';

/** The deep crews' places: Oggo's powder store, where he debriefs you, and the deep level where they hear the log. */

// ---------------------------------------------------------------- the debrief: Hollow Nine, the powder store
export function powderStore({ scene, glow, env, rand, low, lamps, n, titles, ms }: Ctx): Place {
  scene.background = new THREE.Color(0x060403);
  const g = new THREE.Group(); scene.add(g); scene.add(new THREE.HemisphereLight(0xffd8b0, 0x2a1a10, 0.85));
  const stone = mineRock(env, !low), dr = rng(4410);
  g.add(heading(7.5, -7, 9.4, 4.1, dr, stone, false), heading(-6.9, -24, 17, 8, dr, stone, true, true));
  const kit = new PropKit(), steel = std(0x6a625a, 0.55, 0.65), wood = std(0x6a4e34, 0.95, 0.03), plank = std(0x7a5a3a, 0.95, 0.03), dark = std(0x1c1815, 0.8, 0.3), red = std(0x9a2a1a, 0.76, 0.2), brass = std(0xc89a40, 0.35, 0.6), yellow = std(0xd8a820, 0.8, 0.1), paper = std(0xd8caa4, 0.95, 0);
  arches(kit, 9, -6.6, 9.4, 4.1, 3.6, { steel, wood, duct: std(0x8a7a5a, 0.85, 0.2) });
  // the blast doors, open on the bay; the wall round them
  for (const s of [-1, 1]) { kit.box(steel, 0.4, 3.9, 0.5, s * 1.9, 1.95, -7); kit.box(red, 1.7, 3.3, 0.2, s * 2.6, 1.65, -7.95, 0, s * 1.15, 0); for (let i = 0; i < 4; i++) kit.box(steel, 1.5, 0.1, 0.26, s * 2.6, 0.4 + i * 0.85, -7.95, 0, s * 1.15, 0); kit.box(dark, 3.4, 4.6, 0.3, s * 3.8, 2.3, -7.05); for (let i = 0; i < 6; i++) kit.box(i % 2 ? yellow : dark, 0.42, 0.3, 0.52, s * 1.9, 0.2 + i * 0.32, -6.98); }
  kit.box(steel, 4.4, 0.45, 0.5, 0, 3.55, -7); kit.box(dark, 9, 1.4, 0.3, 0, 4.4, -7.05);
  // the wall of logs: planks on the rock, a spike and a sheet for each
  for (let i = 0; i < 6; i++) kit.box(plank, 0.06, 0.34, 3.24, -3.5, 0.72 + i * 0.36, -1.8); for (const z of [-3.2, -0.4]) kit.box(wood, 0.3, 2.3, 0.14, -3.68, 1.55, z);
  // the desk: the book, a lamp, the firing box beside it
  kit.box(wood, 2.1, 0.09, 0.95, 1.1, 0.9, -3.7); for (const x of [0.2, 2.0]) for (const z of [-4.05, -3.35]) kit.box(wood, 0.1, 0.9, 0.1, x, 0.45, z);
  kit.box(dark, 0.78, 0.03, 0.52, 0.8, 0.96, -3.62); for (const s of [-1, 1]) kit.box(paper, 0.36, 0.03, 0.46, 0.8 + s * 0.185, 0.985, -3.62); for (let i = 0; i < 9; i++) kit.box(dark, 0.26 - (i % 3) * 0.05, 0.002, 0.008, 0.61, 1.002, -3.8 + i * 0.045);
  kit.cyl(brass, 0.11, 0.13, 0.04, 16, 1.75, 0.96, -3.85); kit.cyl(brass, 0.015, 0.015, 0.42, 8, 1.75, 1.18, -3.85); kit.cyl(red, 0.05, 0.17, 0.16, 18, 1.7, 1.42, -3.78, 0.35); kit.cyl(steel, 0.045, 0.04, 0.1, 12, 1.42, 1.0, -3.5); // a lamp, a mug
  // rolls of cord, helmets on pegs, a lead tin nobody opens
  for (let i = 0; i < 4; i++) { kit.add(i % 2 ? red : yellow, new THREE.TorusGeometry(0.2, 0.07, 8, 20), 3.75, 1.5 + (i % 2) * 0.1, 0.4 + i * 0.55, 0, Math.PI / 2, 0); }
  for (let i = 0; i < 5; i++) { kit.add(yellow, new THREE.SphereGeometry(0.16, 14, 8, 0, 6.29, 0, 1.6), -3.7, 1.75 + (i % 2) * 0.05, 1.3 + i * 0.5); kit.cyl(dark, 0.19, 0.19, 0.02, 16, -3.7, 1.75 + (i % 2) * 0.05, 1.3 + i * 0.5); }
  kit.cyl(std(0x6a7078, 0.8, 0.3), 0.17, 0.17, 0.32, 18, 2.5, 1.02, -5.35); kit.cyl(dark, 0.18, 0.18, 0.03, 18, 2.5, 1.18, -5.35);
  g.add(kit.build());
  const crates: [number, number, number, number, string, string][] = [[3.1, 0.25, -5.4, -0.9, 'CAPS', 'TYPE 7 · 24'], [3.2, 0.75, -5.3, -1.1, 'CAPS', 'TYPE 7 · 24'], [2.4, 0.25, -5.6, -0.2, 'CORD', '200 M'], [3.3, 0.25, -2.2, -1.5, 'CAPS', 'HAND SET'], [3.3, 0.75, -2.2, -1.45, 'CAPS', 'HAND SET'], [3.35, 0.25, -1.1, -1.6, 'CLAY', 'STEMMING'], [-2.9, 0.25, 2.2, 1.7, 'LAMPS', '12'], [2.9, 0.25, 2.6, -1.4, 'CAPS', 'QUARANTINE']];
  for (const [x, y, z, r, a, b] of crates) { const c = capCrate(a, b); c.position.set(x, y, z); c.rotation.y = r; g.add(c); }
  const notice = new Screen(1.5, 0.5, '#e8d8b0', 384); notice.lines([{ text: 'NO RADIO CAPS PAST THIS DOOR', size: 24, color: '#8a1a10', align: 'center', weight: 900 }, { text: 'COUNT OUT LOUD. SIGN THE BOOK.', size: 21, color: '#2a1a10', align: 'center', weight: 800 }]);
  (notice.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.45); notice.mesh.position.set(0, 3.55, -6.74); g.add(notice.mesh);
  const box = firingBox(); box.group.position.set(2.5, 0, -3.1); box.group.rotation.y = -0.6; g.add(box.group);
  const board = tallyBoard(LOST); board.scale.setScalar(0.8); board.position.set(2.95, 2.45, -6.86); board.rotation.y = 0; g.add(board);
  const cards: THREE.Object3D[] = [];
  titles.forEach((title, i) => {
    const c = logCard(0.92, 0.56, i + 1, title, i % 2 ? '#e8dcb8' : '#dccda2', '#2a1a10', '#a8281a'); c.mesh.rotation.set(0, Math.PI / 2, 0); c.mesh.position.set(-3.455 + i * 0.001, 2.25 - Math.floor(i / 3) * 0.64, -0.78 - (i % 3) * 1.02);
    const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.004, 0.09, 8).rotateX(Math.PI / 2), brass); spike.position.set(0, 0.23, 0.03); c.mesh.add(spike); c.mesh.rotateZ((rand() - 0.5) * 0.09); g.add(c.mesh); cards.push(c.mesh);
  });
  const newest = cards[n - 1]; newest.visible = false;
  // the Asteroid Bomber, in the bay beyond the doors
  const ship = parked('bomber', glow, env, 7.4); ship.position.set(0.4, 0.5, -14.6); ship.rotation.y = 0.5; g.add(ship);
  const bay = new THREE.SpotLight(0xffe0b8, 150, 22, 0.6, 0.6, 1.2); bay.position.set(-3, 7, -8.6); bay.target = ship; g.add(bay);
  const lampKit = new PropKit(), bulbs = lampString(g, glow, lampKit, dark, [V(-1.3, 3.5, 5.4), V(-1.3, 3.5, 2.0), V(-1.3, 3.5, -1.4), V(-1.3, 3.5, -4.8)]); g.add(lampKit.build());
  for (const [x, y, z, i, r] of [[-1.2, 3.2, -1.2, 17, 9], [1.6, 2.6, -4.2, 9, 6], [0.4, 3.0, 3.6, 8, 9]] as const) { const l = new THREE.PointLight(0xffc488, i, r, 1.4); l.position.set(x, y, z); g.add(l); }
  if (lamps === 'light') { const l = new THREE.PointLight(0xff7a40, 14, 9, 1.4); l.position.set(4.6, 2.2, -11); g.add(l); }
  const oggo = character(OGGO); oggo.position.set(-1.7, 0, -3.7); g.add(oggo);
  const key = shotKey(1.5); key.position.set(0.05, -0.33, 0.01); key.rotation.z = Math.PI; rigOf(oggo).elL.add(key);
  const hands: THREE.Group[] = [];
  if (!low) for (let i = 0; i < 2; i++) { const c = character({ ...crewLook('belt', rng(4420 + i)), cap: 'hard', capColor: 0xe0b020 }, { crowd: true }); c.position.set(-1.6 + i * 3.6, 0, -11.6 - i); c.rotation.y = i ? 1.9 : -2.2; g.add(c); hands.push(c); }
  return {
    mentor: oggo, busy: V(-3.5, 1.62, -1.8), others: hands, ambience: 'interior',
    shots: [
      { a: V(2.7, 2.6, 5.4), b: V(1.7, 2.15, 3.0), look: V(-0.5, 1.45, -6) },
      { a: V(0.5, 1.66, -1.2), b: V(0.25, 1.64, -1.55), look: 0.32 },
      { a: V(-2.95, 1.5, -0.9), b: V(-2.75, 1.48, -1.35), look: V(-1.3, 1.5, -4.2) }, // the bay and his ship behind him
      { a: V(-0.75, 1.68, -1.7), b: V(-1.3, 1.66, -1.78), look: V(-3.5, 1.64, -1.8) },
      { a: V(-0.35, 1.74, -2.2), b: V(-0.5, 1.72, -2.35), look: 0.12 },
    ],
    update(t) { bulbs.forEach((b, i) => { b.halo.material.opacity = 0.46 + 0.05 * Math.sin(t * 2.1 + i * 2); }); },
    reveal() { newest.visible = true; ms.onClang?.(0.12); },
  };
}

// ---------------------------------------------------------------- who hears it: the deep level of Hollow Nine
export function deepShaft({ scene, glow, env, low, cues, hear }: HearCtx): Vignette {
  scene.background = new THREE.Color(0x050302);
  const g = new THREE.Group(); scene.add(g); const hemi = new THREE.HemisphereLight(0xffd8b0, 0x24170e, 0.55); scene.add(hemi);
  const dr = rng(4430), stone = mineRock(env, !low), wood = std(0x6a4e34, 0.95, 0.03), steel = std(0x6a625a, 0.55, 0.65), dark = std(0x1c1815, 0.8, 0.3), kit = new PropKit();
  g.add(heading(11, -2.9, 13, 6.4, dr, stone, false));
  // the shaft they stand at the foot of: cut rock on three sides, open above
  g.add(rockSheet(34, 40, (u, v, o) => { const x = (u - 0.5) * 14, y = v * 22 - 0.2; o.set(x, y, -9.3 + 0.55 * crag(x, y, 3)); }, dr, stone));
  for (const s of [-1, 1]) g.add(rockSheet(16, 40, (u, v, o) => { const z = -2.6 - u * 7, y = v * 22 - 0.2; o.set(s * (6.3 + 0.5 * crag(s * 9, y, z)), y, z); }, dr, stone));
  g.add(rockSheet(34, 30, (u, v, o) => { const x = (0.5 - u) * 14, y = 5.6 + v * 16; o.set(x, y, -2.8 - 0.4 * crag(x, y, 11)); }, dr, stone), rockSheet(24, 12, (u, v, o) => { const x = (0.5 - u) * 14, z = -2.6 - v * 7; o.set(x, 0.05 * Math.sin(x * 3 + z * 2) - 0.03, z); }, dr, stone));
  arches(kit, 10.5, -5, 13, 6.4, 4, { steel, wood, duct: std(0xb09030, 0.85, 0.15) });
  // the shaft over them: a square of light a long way up, lamps on its walls
  const S = new THREE.Group(); S.position.set(0, 6.4, -6.1); g.add(S);
  const sk = new PropKit(), girder = std(0x7a6a58, 0.8, 0.3), lit: { m: THREE.MeshBasicMaterial; halo: THREE.Sprite; y: number }[] = [];
  for (const [x, z, w, d] of [[-6.6, 0, 0.3, 7], [6.6, 0, 0.3, 7], [0, -3.4, 13, 0.3], [0, 3.4, 13, 0.3]]) sk.box(std(0x4a3a30, 0.95, 0.05), w, 46, d, x, 38, z);
  for (let y = 1; y < 58; y += 3) { for (const s of [-1, 1]) { sk.box(girder, 4.8, 0.18, 0.2, 0, y, s * 2.1); sk.box(girder, 0.2, 0.18, 4.4, s * 2.3, y, 0); for (const e of [-1, 1]) sk.box(girder, 0.24, 3, 0.24, s * 2.3, y + 1.5, e * 2.1); sk.run(girder, V(s * 2.3, y, -2.1), V(s * 2.3, y + 3, 2.1), 0.1); }
    for (const s of [-1, 1]) { const m = new THREE.MeshBasicMaterial({ color: 0x1a120a }), b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), m); b.position.set(s * 2.05, y + 0.5, -1.9); S.add(b); const halo = sprite(glow, 0xa8ffb0, 1.8, 0); halo.position.copy(b.position); S.add(halo); lit.push({ m, halo, y }); } }
  for (const s of [-1, 1]) sk.run(dark, V(s * 0.5, 0, -1.6), V(s * 0.5, 58, -1.6), 0.05, 5);
  S.add(sk.build()); const day = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe8c0) })); day.position.y = 59; S.add(day);
  // the speaker they ran down: a horn on a pole, a field screen under it, cable all over the floor
  kit.cyl(steel, 0.06, 0.08, 4.2, 10, 0, 2.1, -6.4); kit.add(std(0xc8b088, 0.6, 0.3), new THREE.CylinderGeometry(0.62, 0.12, 0.8, 24, 1, true), 0, 4.0, -5.95, Math.PI / 2); kit.cyl(dark, 0.14, 0.16, 0.4, 12, 0, 4.0, -6.5, Math.PI / 2);
  kit.box(dark, 3.1, 1.6, 0.14, 0, 2.55, -6.3); for (let i = 0; i < 22; i++) kit.run(dark, V(Math.sin(i * 0.7) * 0.5, 0.04, -6.2 + i * 0.75), V(Math.sin(i * 0.7 + 0.7) * 0.5, 0.04, -5.45 + i * 0.75), 0.05, 5);
  // the book, on a crate, under a lamp
  kit.box(dark, 0.98, 0.03, 0.66, 2.35, 0.915, -3.6); kit.box(std(0xd8caa4, 0.95, 0), 0.46, 0.035, 0.6, 2.11, 0.935, -3.6); kit.box(std(0xd8caa4, 0.95, 0), 0.46, 0.035, 0.6, 2.59, 0.935, -3.6);
  g.add(kit.build());
  for (const [x, y, a, b] of [[2.1, 0.25, 'CAPS', 'TYPE 7'], [2.6, 0.25, 'CAPS', 'TYPE 7'], [2.35, 0.65, 'SHOT 4,118', 'THE BOOK']] as const) { const c = capCrate(a, b, 1.0, 0.5, 0.75); c.position.set(x, y, -3.62); g.add(c); }
  const page = shotPage(0.44, 0.58); page.s.mesh.rotation.x = -Math.PI / 2; page.s.mesh.position.set(2.59, 0.955, -3.6); g.add(page.s.mesh);
  const pen = new THREE.Group(), pk = new PropKit(); pk.cyl(dark, 0.008, 0.008, 0.2, 8, 0, 0.1, 0); pk.cyl(std(0xc89a40, 0.35, 0.6), 0.008, 0.001, 0.03, 8, 0, -0.012, 0, Math.PI); pen.add(pk.build()); pen.rotation.set(0.5, 0, -0.55); g.add(pen);
  const screen = logScreen(2.9, 1.4, '#ffb050'); screen.mesh.position.set(0, 2.55, -6.22); g.add(screen.mesh);
  for (const [x, y, z, c, i, r] of [[0, 2.7, -5, 0x9fd8ff, 9, 9], [1.2, 2.6, -2.2, 0xffc080, 9, 6], [-3.6, 3.6, 2, 0xffb070, 14, 11]] as const) { const l = new THREE.PointLight(c, i, r, 1.4); l.position.set(x, y, z); g.add(l); }
  const clear = new THREE.PointLight(0x9affa0, 0, 24, 1.1); clear.position.set(0, 9, -5.6); g.add(clear);
  // the day shift, hats and lamps, facing the speaker
  const men: { p: THREE.Group; lamp: THREE.Sprite; ph: number }[] = [], N = low ? 9 : 21;
  for (let i = 0; i < N; i++) {
    const row = Math.floor(i / 7), col = i % 7, x = (col - 3) * 1.12 + (row % 2) * 0.5 + (dr() - 0.5) * 0.3; if (x > 1.3 && row === 0) continue;
    const p = character({ ...crewLook('belt', rng(4440 + i * 3)), cap: 'hard', capColor: [0xe0b020, 0xd86a20, 0xe8e0d0][i % 3], outfit: 'work' }, { crowd: true, scale: 0.95 + dr() * 0.1 });
    p.position.set(x, 0, -2.4 + row * 1.35 + (dr() - 0.5) * 0.4); p.rotation.order = 'YXZ'; p.rotation.y = Math.atan2(x, p.position.z + 6.4) * 0.8; g.add(p); const lamp = sprite(glow, 0xfff0d0, 0.28, 0.35); g.add(lamp); men.push({ p, lamp, ph: dr() * 6 });
  }
  const oggo = character(OGGO); oggo.position.set(2.15, 0, -2.75); oggo.rotation.y = -0.2; g.add(oggo);
  const r = rigOf(oggo); r.shR.rotation.x = 0.55; r.elR.rotation.x = 0.7; restPose(oggo);
  return {
    update(t) {
      (screen.mesh.material as THREE.MeshBasicMaterial).color.setScalar(SCREEN_LEVEL * (0.86 + 0.14 * Math.sin(t * 13) * Math.sin(t * 3.1)));
      const w = Math.min(1, Math.max(0, (t - B - 0.35) / 1.7)); page.draw({ by: w, clear: t > B + 2.5, stamp: false });
      pen.visible = t > B - 0.6 && t < B + 3.0; pen.position.set(2.59 - 0.22 + 0.2 + w * 0.17, 0.965 + 0.008 * Math.abs(Math.sin(t * 24)) * (w > 0 && w < 1 ? 1 : 0), -3.6 - 0.29 + 0.58 * 0.795);
      cues.run(t, 'clear', B + 3.4, () => { hear.onNote?.('great'); hear.onBlast?.(0.12, true); });
      const up = Math.max(0, t - B - 3.4); lit.forEach(l => { const on = smooth((up * 24 - l.y) / 2); l.m.color.setHex(0x1a120a).lerp(_c.setHex(0xc8ffd0).multiplyScalar(1.3), on); l.halo.material.opacity = on * 0.6; }); clear.intensity = 26 * smooth(up / 0.8); hemi.intensity = 0.55 + 0.35 * smooth(up / 1.4);
      men.forEach((m, i) => {
        // (merged figures: they sway, and lean back to look up the shaft)
        const y = m.p.rotation.y, back = 0.16 * smooth((up - 0.3 - (i % 4) * 0.12) / 0.7); m.p.rotation.x = back + Math.sin(t * 0.7 + m.ph) * 0.012;
        m.lamp.position.set(m.p.position.x - Math.sin(y) * (0.2 - back * 1.7), 1.76 * m.p.scale.y, m.p.position.z - Math.cos(y) * (0.2 - back * 1.7));
      });
      animateCharacter(oggo, t, up > 0.3 ? { look: [0.1, 0.6], hands: 0 } : t > B - 0.8 ? { gaze: _g.set(2.5, 0.95, -3.6), hands: 0 } : { gaze: _g.set(0, 3, -6.3), hands: 0 });
    },
    shot(t, cam, look) {
      if (t < B) { const k = smooth(t / B); cam.fov = 44; lerpV(V(-2.4, 2.5, 4.6), V(-1.3, 2.2, 1.7), k, cam.position); look.set(0.15, 2.35, -6.3); }
      else if (t < B + 3.2) { const k = smooth((t - B) / 3.2); cam.fov = 32; lerpV(V(2.3, 1.75, -2.86), V(2.52, 1.52, -3.0), k, cam.position); look.set(2.58, 0.95, -3.5); }
      else { const k = smooth((t - B - 3.2) / 2.6); cam.fov = 52; lerpV(V(-1.6, 1.5, 0.4), V(-1.1, 1.3, -0.9), k, cam.position); lerpV(V(0.7, 3.0, -5.4), V(0.2, 10.5, -6.3), k, look); }
      return 0.05;
    },
  };
}
const _g = new THREE.Vector3(), _c = new THREE.Color();
