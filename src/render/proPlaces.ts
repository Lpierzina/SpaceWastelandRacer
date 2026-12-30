import * as THREE from 'three';
import { FIZZ, animateCharacter, character, crewLook } from './characters';
import { PropKit, SCREEN_LEVEL, Screen, V, lerpV, smooth, sprite, starfield, std } from './sceneKit';
import { bigScreen, boards, grandstand, mast } from './arenaKit';
import { type Ctx, HEAR_B as B, type HearCtx, type Place, type Vignette, logScreen, parked } from './mentorKit';
import { rng } from '../core/rng';

/** The Pro Circuit's places: Fizz's trailer, where he debriefs you, and the Kestrel Ring on the night they hear the log. */

const TILT = [0.03, -0.02, 0.015, -0.03, 0.02, 0, -0.015, 0.03, -0.01];
/** one monitor's picture: a tape of a log, static, or nothing but its bug */
function tape(s: Screen, i: number, title: string | undefined, noise = 0) {
  const x = s.ctx, W = s.W, H = s.H; x.fillStyle = '#07080e'; x.fillRect(0, 0, W, H); x.textAlign = 'left';
  if (noise > 0) { for (let k = 0; k < 900; k++) { const g = Math.floor(40 + Math.random() * 190); x.fillStyle = `rgba(${g},${g},${g + 12},${0.25 + 0.6 * noise})`; x.fillRect(Math.random() * W, Math.floor(Math.random() * H / 4) * 4, 4 + Math.random() * 22, 3); } s.refresh(); return; }
  if (!title) { x.fillStyle = '#23263a'; x.font = `800 ${H * 0.12}px system-ui, sans-serif`; x.textAlign = 'center'; x.fillText(`TAPE ${i + 1}`, W / 2, H * 0.52); x.fillStyle = '#171a28'; x.font = `700 ${H * 0.075}px system-ui, sans-serif`; x.fillText('NOT YET', W / 2, H * 0.64); s.refresh(); return; }
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#33206a'); g.addColorStop(1, '#101a34'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const [a, b] = title.split(' · '); x.fillStyle = '#b4ff3c'; x.font = `900 ${H * 0.2}px system-ui, sans-serif`; x.fillText(`C${String(i + 1).padStart(2, '0')}`, W * 0.07, H * 0.27);
  x.fillStyle = '#c81e2a'; x.fillRect(W * 0.73, H * 0.1, W * 0.2, H * 0.13); x.fillStyle = '#fff'; x.font = `900 ${H * 0.09}px system-ui, sans-serif`; x.textAlign = 'center'; x.fillText('PLAY', W * 0.83, H * 0.2); x.textAlign = 'left';
  x.font = `900 ${H * 0.125}px system-ui, sans-serif`; x.fillText(a ?? '', W * 0.07, H * 0.57, W * 0.86); x.fillStyle = '#c8d0ea'; x.font = `700 ${H * 0.1}px system-ui, sans-serif`; x.fillText(b ?? '', W * 0.07, H * 0.73, W * 0.86);
  x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(W * 0.07, H * 0.85, W * 0.86, H * 0.03); x.fillStyle = '#b4ff3c'; x.fillRect(W * 0.07, H * 0.85, W * (0.2 + (i * 37 % 60) / 100), H * 0.03);
  x.fillStyle = 'rgba(0,0,0,0.16)'; for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 1.4); s.refresh();
}

// ---------------------------------------------------------------- the debrief: Fizz's trailer, the green room
export function greenRoom({ scene, glow, sky, env, low, lamps, n, titles, ms }: Ctx): Place {
  scene.background = sky ?? new THREE.Color(0x05060c);
  const g = new THREE.Group(); scene.add(g); scene.add(new THREE.HemisphereLight(0xd8dcff, 0x2a1e30, 0.7));
  const kit = new PropKit(), wall = std(0x5e5a72, 0.88, 0.05), trim = std(0x5a2c9c, 0.78, 0.1), lime = std(0xa8ec3c, 0.7, 0.1), dark = std(0x1a1822, 0.85, 0.2), steel = std(0x6a7080, 0.76, 0.3), wood = std(0x7a5c42, 0.85, 0.05), cloth = std(0x4a2a6a, 0.95, 0), gold = std(0xe8b83c, 0.3, 0.75), neon = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xc88aff).multiplyScalar(1.1) }), warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe0b0).multiplyScalar(1.1) });
  // the trailer: floor, roof, three walls and a half; its side folded down on the paddock
  kit.box(wood, 7, 0.12, 10.4, 0, -0.06, 0); for (let z = -4.8; z < 5; z += 0.5) kit.box(dark, 7, 0.004, 0.015, 0, 0.004, z);
  kit.box(wall, 7, 0.12, 10.4, 0, 2.95, 0); kit.box(wall, 7, 3, 0.12, 0, 1.45, -5.1); kit.box(wall, 7, 3, 0.12, 0, 1.45, 5.1); kit.box(wall, 0.12, 3, 10.4, 3.5, 1.45, 0);
  kit.box(wall, 0.12, 3, 3.4, -3.5, 1.45, -3.4); kit.box(wall, 0.12, 3, 1.6, -3.5, 1.45, 4.3); kit.box(trim, 0.2, 0.2, 5.4, -3.5, 2.85, 0.9); for (const z of [-1.7, 3.5]) kit.box(trim, 0.2, 2.9, 0.14, -3.5, 1.45, z);
  for (const z of [-4.98, 4.98]) kit.box(neon, 6.6, 0.05, 0.05, 0, 2.8, z); kit.box(neon, 0.05, 0.05, 9.9, 3.38, 2.8, 0); kit.box(trim, 0.03, 0.5, 9.9, 3.42, 0.35, 0); kit.box(lime, 0.035, 0.05, 9.9, 3.42, 0.63, 0); kit.box(trim, 6.8, 0.5, 0.03, 0, 0.35, -5.02); kit.box(lime, 6.8, 0.05, 0.035, 0, 0.63, -5.02);
  // the wall of monitors: a rack, tape decks under it, cables
  kit.box(dark, 4.0, 2.7, 0.1, -0.7, 1.68, -5.0); for (const x of [-2.72, 1.32]) kit.box(steel, 0.08, 2.8, 0.5, x, 1.5, -4.82); kit.box(steel, 4.1, 0.07, 0.6, -0.7, 0.66, -4.8);
  for (let i = 0; i < 6; i++) { kit.box(dark, 0.6, 0.15, 0.46, -2.3 + i * 0.64, 0.775, -4.76); kit.box(i % 2 ? lime : steel, 0.3, 0.03, 0.02, -2.36 + i * 0.64, 0.78, -4.525); }
  for (let i = 0; i < 8; i++) kit.run(dark, V(-2.4 + i * 0.5, 0.66, -4.9), V(-2.2 + i * 0.42, 0.02, -4.7 + (i % 3) * 0.2), 0.035, 5);
  const sets: Screen[] = [], glows: THREE.Sprite[] = [];
  for (let i = 0; i < 9; i++) {
    const x = -0.7 + (i % 3 - 1) * 1.28, y = 2.52 - Math.floor(i / 3) * 0.8, s = new Screen(1.02, 0.62, '#07080e', 320); s.mesh.position.set(x, y, -4.555); s.mesh.rotation.z = TILT[i]; g.add(s.mesh); sets.push(s);
    kit.box([dark, trim, steel][i * 5 % 3], 1.2, 0.76, 0.36, x, y, -4.76, 0, 0, TILT[i]); for (const e of [-1, 1]) kit.box(dark, 1.14, 0.06, 0.04, x, y + e * 0.34, -4.57, 0, 0, TILT[i]);
    const h = sprite(glow, 0x9a7aff, 1.9, 0); h.position.set(x, y, -4.45); g.add(h); glows.push(h);
  }
  // the vanity: a mirror ringed with bulbs, his hats' stand, cans; the shelf of cups; the fridge
  kit.box(steel, 0.03, 1.1, 1.5, -3.42, 1.75, -3.2); kit.box(wood, 0.5, 0.06, 1.8, -3.2, 0.95, -3.2); for (let i = 0; i < 14; i++) { const u = i / 14 * 4, sd = Math.floor(u), f = u - sd; const [y, z] = sd === 0 ? [2.36, -3.95 + f * 1.5] : sd === 1 ? [2.36 - f * 1.2, -2.42] : sd === 2 ? [1.16, -2.42 - f * 1.5] : [1.16 + f * 1.2, -3.95]; kit.add(warm, new THREE.SphereGeometry(0.045, 10, 8), -3.38, y, z); }
  kit.box(wood, 0.36, 0.05, 3.2, 3.25, 1.75, 1.6); for (let i = 0; i < 6; i++) { const z = 0.3 + i * 0.52, h = 0.2 + (i * 7 % 4) * 0.06; kit.cyl(gold, 0.02, 0.07, h, 12, 3.25, 1.78 + h / 2, z); kit.cyl(gold, 0.12, 0.04, 0.16, 16, 3.25, 1.86 + h, z); kit.box(dark, 0.16, 0.05, 0.16, 3.25, 1.8, z); }
  kit.box(std(0xb8342a, 0.78, 0.1), 0.75, 1.7, 0.75, 2.9, 0.85, -4.5); kit.box(steel, 0.05, 0.5, 0.05, 2.5, 1.1, -4.15); for (let i = 0; i < 14; i++) kit.cyl(i % 3 ? lime : std(0xff8a20, 0.4, 0.4), 0.05, 0.05, 0.15, 12, 2.7 + (i % 5) * 0.1, 1.78 + (i > 8 ? 0.15 : 0), -4.4 + (i % 2) * 0.12);
  kit.box(cloth, 0.95, 0.42, 2.3, 2.85, 0.24, 1.6); kit.box(cloth, 0.26, 0.6, 2.3, 3.25, 0.62, 1.6); for (const z of [0.55, 2.65]) kit.box(cloth, 0.95, 0.62, 0.2, 2.85, 0.32, z); kit.box(lime, 0.14, 0.36, 0.4, 3.0, 0.62, 1.0, 0, 0, -0.3);
  // outside: the paddock, his ship, a string of lights
  kit.box(std(0x2a2c36, 0.9, 0.1), 44, 0.1, 44, -25.6, -0.62, 1); for (let i = 0; i < 3; i++) kit.box(trim, 0.45, 0.09, 1.4, -3.8 - i * 0.4, -0.12 - i * 0.17, 0.9); // steps
  g.add(kit.build());
  const ship = parked('junky', glow, env, 6.6); ship.position.set(-8.6, -0.1, -2.4); ship.rotation.y = 0.75; g.add(ship);
  const spot = new THREE.SpotLight(0xf0f4ff, 110, 20, 0.6, 0.6, 1.2); spot.position.set(-5, 7, 2); spot.target = ship; g.add(spot);
  const out = new THREE.Group(); out.position.set(-24, -0.55, 0); out.rotation.y = Math.PI / 2; const stand = grandstand(40, low ? 5 : 9, rng(664), low ? 3 : 1.6); out.add(stand.group); g.add(out);
  for (let i = 0; i < 9; i++) { const b = sprite(glow, [0xffd890, 0xc88aff, 0xa8ec3c][i % 3], 0.4, 0.9); b.position.set(-3.7 - i * 0.9, 2.9 + Math.pow(i / 8 - 0.5, 2) * 1.6 - 0.2, -0.9 + i * 0.4); g.add(b); }
  const poster = new Screen(1.0, 1.4, '#7a30d8', 320); poster.lines([{ text: 'THE', size: 40, color: '#b4ff3c', align: 'center', weight: 900 }, { text: 'WILDCARD', size: 58, color: '#ffffff', align: 'center', weight: 900 }, { text: 'P20 → P1', size: 50, color: '#ffc020', align: 'center', weight: 900 }, { text: '', size: 60 }, { text: 'KESTREL RING', size: 34, color: '#ffffff', align: 'center', weight: 800 }, { text: 'START 06:11', size: 34, color: '#b4ff3c', align: 'center', weight: 800 }]);
  (poster.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.42); poster.mesh.position.set(3.42, 1.75, -1.6); poster.mesh.rotation.y = -Math.PI / 2; g.add(poster.mesh);
  titles.forEach((t, i) => { if (i !== n - 1) { tape(sets[i], i, t); glows[i].material.opacity = 0.16; } }); for (let i = n - 1; i < 9; i++) tape(sets[i], i, undefined);
  for (const [x, y, z, c, i, r] of [[0.5, 2.1, -0.9, 0xffe4c8, 11, 8], [-0.7, 1.7, -3.0, 0x9a88ff, 5, 4.5], [0.6, 2.0, 2.8, 0xffd0a8, 7, 7]] as const) { const l = new THREE.PointLight(c, i, r, 1.4); l.position.set(x, y, z); g.add(l); }
  if (lamps === 'light') { const l = new THREE.PointLight(0xc88aff, 6, 6, 1.4); l.position.set(2.8, 2.5, -3.4); g.add(l); }
  const fizz = character(FIZZ); fizz.position.set(1.55, 0, -2.7); g.add(fizz);
  let on = -1, last = -1, now = 0;
  return {
    mentor: fizz, busy: V(-0.7, 1.7, -4.6), others: [], ambience: 'interior',
    shots: [
      { a: V(2.7, 2.3, 4.4), b: V(2.1, 2.0, 2.7), look: V(-1.5, 1.25, -3.0) },
      { a: V(-0.35, 1.4, -0.7), b: V(-0.15, 1.38, -1.0), look: 0.24 },
      { a: V(3.0, 1.3, -0.5), b: V(2.75, 1.22, -0.75), look: V(1.0, 0.88, -3.1) }, // the wall of tapes and the mirror behind him
      { a: V(-0.7, 1.72, -1.4), b: V(-0.7, 1.72, -1.95), look: V(-0.7, 1.72, -4.6) },
      { a: V(0.45, 1.36, -1.5), b: V(0.58, 1.34, -1.68), look: 0.08 },
    ],
    update(t) {
      stand.update(t, 0.25);
      if (on >= 0) { const k = Math.min(1, (t - on) / 0.9), f = Math.floor(t * 18); if (k < 1 && f !== last) { last = f; tape(sets[n - 1], n - 1, titles[n - 1], 1 - k * 0.6); } else if (k >= 1 && last !== -2) { last = -2; tape(sets[n - 1], n - 1, titles[n - 1]); } glows[n - 1].material.opacity = 0.3 * Math.min(1, k * 2); }
      now = t;
    },
    reveal() { on = now; ms.onNote?.('pulse'); },
  };
}

// ---------------------------------------------------------------- who hears it: the Kestrel Ring, sold out
export function fullHouse({ scene, glow, low, cues, hear }: HearCtx): Vignette {
  scene.background = new THREE.Color(0x03050c); scene.add(starfield(900, 4000, rng(670)));
  const g = new THREE.Group(); scene.add(g); const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x2a2630, 0.7); scene.add(hemi); const top = new THREE.DirectionalLight(0xffffff, 1.4); top.position.set(-20, 60, 20); scene.add(top);
  const kit = new PropKit(), dark = std(0x1a1d24, 0.85, 0.2), steel = std(0x9aa0ac, 0.45, 0.7), white = std(0xe8eaee, 0.8, 0.1), lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf4f8ff).multiplyScalar(1.1) });
  kit.box(dark, 70, 0.5, 90, 0, -0.25, 0); for (const s of [-1, 1]) kit.box(white, 0.16, 0.02, 80, s * 6.4, 0.01, 0); for (const s of [-1, 1]) for (const z of [-26, 6]) mast(kit, steel, lit, s * 25, 0, z, 16, -s * 2.0);
  const stands = [-1, 1].map(s => { const st = grandstand(62, low ? 7 : 13, rng(671 + s), low ? 2.2 : 1); st.group.position.set(s * 11, 0, -6); st.group.rotation.y = -s * Math.PI / 2; g.add(st.group); return st; });
  const big = bigScreen(17, 7.6, 64); big.group.position.set(0, 9.4, -36); g.add(big.group); const log = logScreen(17, 7.6, '#8fe8ff'); log.mesh.position.set(0, 9.4, -35.9); g.add(log.mesh);
  // the boards round it: they go dark one at a time; LIVE does not
  const ads: Screen[] = []; for (const s of [-1, 1]) { const b = boards(56, 1.1, 14, s > 0 ? 0 : 2); b.group.position.set(s * 7.3, 0, -8); b.group.rotation.y = -s * Math.PI / 2; g.add(b.group); ads.push(...b.each); }
  const over = boards(17, 1.5, 4, 1); over.group.position.set(0, 13.8, -36); g.add(over.group); ads.push(...over.each); const under = boards(17, 1.3, 4, 3); under.group.position.set(0, 3.7, -36); g.add(under.group); ads.push(...under.each);
  const order = ads.map((_, i) => i).sort((a, b) => ((a * 7919) % 101) - ((b * 7919) % 101));
  const live = new Screen(3.6, 1.3, '#c81e2a', 320); live.lines([{ text: 'LIVE', size: 88, color: '#ffffff', align: 'center', weight: 900 }]); live.mesh.position.set(0, 16.5, -36); g.add(live.mesh); kit.box(dark, 3.9, 1.6, 0.2, 0, 16.5, -36.2);
  const liveG = sprite(glow, 0xff3a30, 7, 0.25); liveG.position.set(0, 16.5, -35.6); g.add(liveG);
  // the control desk, and the slip on it
  const D = new THREE.Group(); D.position.set(0, 7.2, 22); g.add(D); const dk = new PropKit(), desk = std(0x3a3f4c, 0.8, 0.1), foam = std(0x101114, 0.95, 0), red = new THREE.MeshBasicMaterial({ color: 0xff2a1c });
  dk.box(desk, 4.6, 0.1, 1.2, 0, 0.8, 0); dk.box(dark, 4.6, 0.12, 0.3, 0, 0.9, -0.5); for (let i = 0; i < 40; i++) dk.box([foam, steel, white, desk][i * 7 % 4], 0.05, 0.03, 0.05, -1.9 + (i % 20) * 0.2, 0.97, -0.56 + Math.floor(i / 20) * 0.12); dk.box(foam, 0.34, 0.06, 0.34, 0.72, 0.87, 0.08); dk.cyl(red, 0.11, 0.12, 0.05, 24, 0.72, 0.92, 0.08); D.add(dk.build());
  const cut = new Screen(0.34, 0.09, '#15161a', 256); cut.lines([{ text: 'CUT TO ADS', size: 40, color: '#ff8a7a', align: 'center', weight: 900 }]); cut.mesh.rotation.x = -Math.PI / 2; cut.mesh.position.set(0.72, 0.856, 0.31); D.add(cut.mesh);
  const slip = new Screen(0.4, 0.24, '#f2ead8', 512); slip.lines([{ text: 'FROM THE SPONSOR', size: 32, color: '#8a1a20', align: 'center', weight: 900 }, { text: 'CUT TO ADVERTS. NOW.', size: 44, color: '#15161a', align: 'center', weight: 900 }, { text: 'We are not asking.', size: 32, color: '#3a3c44', align: 'center', weight: 600 }]); (slip.mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.6); slip.mesh.rotation.set(-Math.PI / 2, 0, 0.12); slip.mesh.position.set(0.12, 0.857, 0.16); D.add(slip.mesh);
  const dl = new THREE.PointLight(0xffe2c0, 5, 5, 1.4); dl.position.set(0.4, 2.3, 0.6); D.add(dl);
  const pair = [0x2a3a5a, 0x5a2a34].map((c, i) => { const p = character({ ...crewLook('coalition', rng(680 + i * 5), c), cap: 'headset', rank: undefined, kit: undefined }, { seated: true, crowd: true }); p.position.set(i ? 1.5 : -0.9, 0, 0.95); D.add(p); return p; });
  g.add(kit.build());
  const fizz = character(FIZZ); fizz.position.set(0.9, 0, -8); g.add(fizz);
  return {
    update(t) {
      (log.mesh.material as THREE.MeshBasicMaterial).color.setScalar(SCREEN_LEVEL * (0.9 + 0.1 * Math.sin(t * 13) * Math.sin(t * 3.1)));
      stands.forEach(s => s.update(t, 0));
      const k = Math.max(0, t - B) / 3.0 * (order.length + 1); order.forEach((a, i) => { const off = i < k; (ads[a].mesh.material as THREE.MeshBasicMaterial).color.setScalar(off ? 0.025 : 0.5); });
      for (let i = 0; i < 6; i++) cues.run(t, `off${i}`, B + 0.1 + i * 0.5, () => hear.onClang?.(0.1));
      const d = smooth((t - B) / 3); hemi.intensity = 0.7 - 0.42 * d; top.intensity = 1.4 - 1.0 * d; lit.color.setHex(0xf4f8ff).multiplyScalar(1.1 - 0.85 * d); liveG.material.opacity = 0.25 + 0.2 * d;
      pair.forEach((p, i) => animateCharacter(p, t + i * 3, { gaze: _g.set(0, 9, -36), body: 0.6, hands: 0 }));
      animateCharacter(fizz, t, { gaze: _g.set(0, 12, -36), hands: 0 });
    },
    shot(t, cam, look) {
      if (t < 2.7) { const k = smooth(t / 2.7); cam.fov = 34; lerpV(V(0.34, 8.75, 23.0), V(0.36, 8.62, 22.86), k, cam.position); look.set(0.38, 8.06, 22.12); }
      else if (t < B) { const k = smooth((t - 2.7) / (B - 2.7)); cam.fov = 44; lerpV(V(0.3, 9.1, 25.0), V(0.3, 9.0, 24.2), k, cam.position); look.set(0, 8.7, -36); }
      else if (t < B + 3.2) { const k = smooth((t - B) / 3.2); cam.fov = 46; lerpV(V(-4.6, 6.4, 13), V(-3.4, 5.4, 8), k, cam.position); look.set(0.2, 6.6, -36); }
      else { const k = smooth((t - B - 3.2) / 2.6); cam.fov = 46; lerpV(V(2.0, 0.72, -5.6), V(1.8, 0.62, -5.9), k, cam.position); lerpV(V(0.8, 1.35, -8.6), V(0.5, 3.3, -16), k, look); }
      return 0.05;
    },
  };
}
const _g = new THREE.Vector3();
