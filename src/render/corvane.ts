import * as THREE from 'three';
import { panelSizes } from './surfaceDetail';
import { Track, type Door, type Section, type Tractor } from '../game/track';
import { frameQuat, type WallDetail } from './titans';
import { holoSignTexture, hallMaterial, windowTexture } from './textures';
import { box, glowSprite, type SetPiece } from './ashfall';
import { buildCapital, familyMaterials } from './capitalRegistry';

/*
 * Set pieces for Corvane Station (Track 05), the Coalition 7th Fleet's anchorage, and its circuit cut-scene:
 * the station hub with its turning habitat rings and the fleet moored along its arms, the docking spines, the
 * hangar run's turning blast doors, the tractor field's emitters, the launch catapult. A working navy base: clean
 * white-and-navy hulls, pink running lights. Same rule as the other tracks: nothing solid-looking crosses the
 * racing tube unless it also collides (the doors and emitter heads do; beams of light don't).
 */

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const Z = new THREE.Vector3(0, 0, 1);
export const PINK = 0xff6fb8, NAVY_LIGHT = 0x9fd8ff;

export interface CorvaneMaterials {
  hull: THREE.MeshStandardMaterial; panel: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial;
  door: THREE.MeshStandardMaterial; pink: THREE.MeshBasicMaterial; blue: THREE.MeshBasicMaterial;
}
export function corvaneMaterials(env: THREE.Texture | null): CorvaneMaterials {
  const { map, emissive } = windowTexture(53, '#2a3448'); map.repeat.set(6, 2); emissive.repeat.set(6, 2);
  const out = {
    hull: new THREE.MeshStandardMaterial({ color: 0xdfe6f2, map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.5, metalness: 0.45, envMap: env, envMapIntensity: 0.6 }),
    panel: new THREE.MeshStandardMaterial({ color: 0xc8d0de, roughness: 0.45, metalness: 0.55, envMap: env, envMapIntensity: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a3244, roughness: 0.5, metalness: 0.7, envMap: env, envMapIntensity: 0.5 }),
    door: new THREE.MeshStandardMaterial({ color: 0x8a94a8, emissive: 0x141a2a, roughness: 0.42, metalness: 0.75, envMap: env, envMapIntensity: 0.8, side: THREE.DoubleSide }),
    pink: new THREE.MeshBasicMaterial({ color: new THREE.Color(PINK).multiplyScalar(1.4) }),
    blue: new THREE.MeshBasicMaterial({ color: new THREE.Color(NAVY_LIGHT).multiplyScalar(1.2) }),
  };
  // (the hull and the white panels keep plates sized to the station: the spines are hundreds of metres long)
  panelSizes([[out.dark, 2.5], [out.door, 3]]);
  return out;
}

/** a group placed at track distance s, in the track's frame there (X right, Y up, Z back down the track) */
function atTrack(track: Track, s: number, x = 0, y = 0) {
  const g = new THREE.Group(); track.toWorld(s, x, y, g.position); frameQuat(track, s, g.quaternion); return g;
}
const points = (pos: number[], color: number, size: number, glow: THREE.Texture, opacity = 1) => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: glow, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
};

/**
 * Corvane Station's hub at the origin: a tall spindle, two habitat rings turning opposite ways, docking arms with
 * carriers of the 7th Fleet moored along them, and the station's name. Y is the spindle's axis.
 */
export function corvaneHub(mats: CorvaneMaterials, glow: THREE.Texture, rand: () => number, low: boolean): SetPiece {
  const g = new THREE.Group();
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(70, 90, 1300, 16), mats.hull); g.add(spindle);
  g.add(box(30, 1500, 30, mats.dark, 0, 0, 0));
  for (const y of [-560, 560]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(150, 110, 120, 16), mats.panel); cap.position.y = y; g.add(cap); }
  const rings: THREE.Group[] = [];
  for (const [y, r, dir] of [[260, 520, 1], [-220, 420, -1]] as const) {
    const ring = new THREE.Group(); ring.position.y = y; ring.userData.dir = dir;
    const torus = new THREE.Mesh(new THREE.TorusGeometry(r, 34, 14, 96), mats.hull); torus.rotation.x = Math.PI / 2; ring.add(torus);
    for (let i = 0; i < 6; i++) { // spokes
      const a = i / 6 * Math.PI * 2, sp = box(r, 12, 16, mats.dark, Math.cos(a) * r / 2, 0, Math.sin(a) * r / 2); sp.rotation.y = -a; ring.add(sp);
    }
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, l = glowSprite(glow, i % 3 ? NAVY_LIGHT : PINK, 26, 0.9); l.position.set(Math.cos(a) * (r + 36), 0, Math.sin(a) * (r + 36)); ring.add(l); }
    g.add(ring); rings.push(ring);
  }
  // docking arms with the fleet moored along them: the 7th Fleet's frigates, today (from the capital-ship registry)
  const cfam = familyMaterials('coalition');
  const arms = low ? 3 : 5;
  for (let i = 0; i < arms; i++) {
    const a = (i + 0.3) / arms * Math.PI * 2, y = (i % 2 ? -1 : 1) * (40 + i * 30), len = 900 + rand() * 300;
    const arm = new THREE.Group(); arm.position.y = y; arm.rotation.y = -a; g.add(arm);
    arm.add(box(len, 26, 26, mats.panel, len / 2 + 80, 0, 0));
    for (let k = 1; k < 6; k++) arm.add(box(10, 60, 60, mats.dark, 80 + k * len / 6, 0, 0));
    const lp: number[] = []; for (let x = 100; x < len + 80; x += 40) lp.push(x, 16, 0, x, -16, 0);
    arm.add(points(lp, PINK, 9, glow, 0.9));
    if (i < (low ? 2 : 4)) {
      const ship = buildCapital('coalition.frigate', { glow, rand, quality: low ? 'low' : 'medium', length: 420 + rand() * 180, materials: cfam });
      ship.group.position.set(len * 0.62 + 80, i % 2 ? 110 : -110, 0); ship.group.rotation.y = Math.PI / 2 * (rand() < 0.5 ? 1 : -1);
      arm.add(ship.group);
    }
  }
  const beacon = glowSprite(glow, PINK, 260, 0.9); beacon.position.y = 700; g.add(beacon);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(520, 100), new THREE.MeshBasicMaterial({ map: holoSignTexture('CORVANE STATION', '#ff8fc8'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  sign.position.set(0, 430, 160); g.add(sign);
  return { group: g, update: time => {
    rings.forEach(r => { r.rotation.y = time * 0.025 * r.userData.dir; });
    beacon.material.opacity = Math.sin(time * 1.6) > 0.4 ? 1 : 0.25;
  } };
}

/**
 * The anchorage on the track: Corvane's hub off to one side of the start straight, and the launch ring the track
 * flies through, with the station's name on it.
 */
export function anchorage(track: Track, s: number, mats: CorvaneMaterials, glow: THREE.Texture, rand: () => number, low: boolean): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  const hub = corvaneHub(mats, glow, rand, low);
  // outside the loop (the infield is too tight for the docking arms), down the straight, tipped toward the track
  const sh = s + 900, side = -track.innerSign(sh);
  track.toWorld(sh, side * 2100, 220, hub.group.position);
  track.toWorld(sh, 0, 0, _p); hub.group.lookAt(_p); hub.group.rotateX(Math.PI / 2 - 0.45); g.add(hub.group);
  const ring = atTrack(track, s);
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(R + 26, 9, 10, 64), mats.panel));
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(R + 38, 3, 6, 64), mats.pink));
  const lights: THREE.Sprite[] = [];
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, l = glowSprite(glow, i % 2 ? PINK : NAVY_LIGHT, 22); l.position.set(Math.cos(a) * (R + 26), Math.sin(a) * (R + 26), 8); ring.add(l); lights.push(l); }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(170, 34), new THREE.MeshBasicMaterial({ map: holoSignTexture('CORVANE STATION', '#ff8fc8'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sign.position.set(0, R + 58, 0); ring.add(sign);
  g.add(ring);
  return { group: g, update: (time, dt) => { hub.update(time, dt); lights.forEach((l, i) => { l.material.opacity = (Math.sin(time * 4 - i * 0.7) > 0 ? 1 : 0.25); }); } };
}

/** Docking Spines: long spines cross above and below the tube, with frigates and tenders clamped to them. */
export function dockingSpines(track: Track, sec: Section, mats: CorvaneMaterials, glow: THREE.Texture, rand: () => number): THREE.Group {
  const g = new THREE.Group(), R = track.def.radius;
  const { map, emissive } = windowTexture(61, '#283246'); map.repeat.set(4, 1); emissive.repeat.set(4, 1);
  const frig = new THREE.MeshStandardMaterial({ color: 0xd0d8e6, map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.5, metalness: 0.5 });
  let side = 1;
  const lp: number[] = [];
  for (let s = sec.s0 + 60; s < sec.s1; s += 230 + rand() * 80) {
    side = -side;
    const f = atTrack(track, s), y = side * (R + 46 + rand() * 30), len = 1100;
    const spine = box(len, 22, 22, mats.panel, 0, y, 0); spine.rotation.y = (rand() - 0.5) * 0.4; f.add(spine);
    for (let k = -4; k <= 4; k++) f.add(box(12, 46, 46, mats.dark, k * 120, y, 0));
    for (let x = -len / 2; x < len / 2; x += 50) { _p.set(x, y + side * -14, 0).applyQuaternion(f.quaternion).add(f.position); lp.push(_p.x, _p.y, _p.z); }
    // ships clamped along the spine, all well outside the flight tube
    for (const x of [-380 - rand() * 80, 330 + rand() * 120]) {
      const shipG = new THREE.Group(); shipG.position.set(x, y + side * 70, (rand() - 0.5) * 60);
      const L = 150 + rand() * 90;
      shipG.add(box(L, 26, 34, frig), box(L * 0.3, 18, 22, frig, -L * 0.1, side * 22, 0), box(L * 0.2, 30, 46, mats.dark, -L / 2, 0, 0));
      const nose = new THREE.Mesh(new THREE.ConeGeometry(18, L * 0.3, 4), frig); nose.rotation.z = -Math.PI / 2; nose.position.x = L * 0.64; shipG.add(nose);
      shipG.add(box(16, 40, 16, mats.dark, 0, -side * 30, 0)); // the clamp
      const l = glowSprite(glow, PINK, 30); l.position.set(-L / 2 - 10, 0, 0); shipG.add(l);
      f.add(shipG);
    }
    g.add(f);
  }
  g.add(points(lp, PINK, 7, glow, 0.9));
  return g;
}

/**
 * Hangar Run: the inside of the station's hangar deck, ribbed and lit, and its blast doors turning across the tube.
 * Each door is a thick disc with its opening outlined in bright pink and the hub in the middle; it turns with the
 * race clock exactly as its collision does.
 */
export function blastDoors(track: Track, sec: Section, doors: Door[], mats: CorvaneMaterials, glow: THREE.Texture, look?: WallDetail, env: THREE.Texture | null = null): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  // hangar walls: an octagon of panels, with frames every few steps and strip lights. With `look` (the race), the
  // panels are the station's hangar deck (render/textures.ts hallTextures): white-and-navy bays, pink status lights,
  // lamps; each panel turned so its plated face looks in, across the tube.
  const step = 26, n = Math.ceil((sec.s1 - sec.s0) / step);
  const wallMat = look ? hallMaterial({ seed: 53, trim: '#9fd8ff', lamp: '#e8f4ff', glow: '#0a1020', status: ['#ff6fb8', '#9fd8ff'], scorch: 4, stencil: '#ff6fb8', lampsOn: 0.95 },
    { color: 0xd4dcea, glow: 1.0, env, plain: look.plain, hi: look.hi, bumpScale: 1.2, roughness: 0.5, metalness: 0.5 }) : mats.hull;
  const wall = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wallMat, n * 8), W = 2 * (R + 12) * Math.tan(Math.PI / 8) + 2;
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = sec.s0 + i * step; frameQuat(track, s, _q);
    for (let j = 0; j < 8; j++) {
      const a = j / 8 * Math.PI * 2; track.toWorld(s, Math.cos(a) * (R + 14), Math.sin(a) * (R + 14), _p);
      // the slab's local Y points out from the tube's centre, so its broad face (u across, v along) looks in
      _q2.copy(_q).multiply(new THREE.Quaternion().setFromAxisAngle(Z, a - Math.PI / 2));
      wall.setMatrixAt(k++, _m.compose(_p, _q2, _s.set(W, 4, step + 1)));
    }
    if (i % 4 === 0) { const fr = atTrack(track, s); fr.add(new THREE.Mesh(new THREE.TorusGeometry(R + 10, 3.5, 6, 8), mats.dark)); fr.children[0].rotation.z = Math.PI / 8; g.add(fr); }
  }
  g.add(wall);
  const lp: number[] = [];
  for (let s = sec.s0; s < sec.s1; s += 9) for (let j = 0; j < 8; j++) { const a = (j + 0.5) / 8 * Math.PI * 2; track.toWorld(s, Math.cos(a) * (R + 9), Math.sin(a) * (R + 9), _p); lp.push(_p.x, _p.y, _p.z); }
  g.add(points(lp, NAVY_LIGHT, 3, glow, 0.8));
  const spins: { m: THREE.Group; d: Door; warn: THREE.Sprite[] }[] = [];
  for (const d of doors) {
    const f = atTrack(track, d.s);
    // static frame round the door
    f.add(new THREE.Mesh(new THREE.TorusGeometry(R + 8, 6, 8, 48), mats.dark));
    const spin = new THREE.Group(); f.add(spin);
    const open = d.open - 0.03, rIn = d.hub, rOut = R + 8;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, rOut, open, Math.PI * 2 - open, false);
    shape.absarc(0, 0, rIn, Math.PI * 2 - open, open, true);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: false, curveSegments: 40 }); geo.translate(0, 0, -3);
    spin.add(new THREE.Mesh(geo, mats.door));
    // ribs across the door, so its turning is easy to read
    for (let i = 1; i < 6; i++) { const a = open + i / 6 * (Math.PI * 2 - 2 * open), rib = box(rOut - rIn, 4, 9, mats.dark, Math.cos(a) * (rIn + rOut) / 2, Math.sin(a) * (rIn + rOut) / 2, 0); rib.rotation.z = a; spin.add(rib); }
    // the hub and the opening's edges in bright pink
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(d.hub, d.hub, 14, 16), mats.panel); hub.rotation.x = Math.PI / 2; spin.add(hub);
    const warn: THREE.Sprite[] = [];
    for (const a of [open, -open]) {
      const edge = box(rOut - rIn, 3, 8, mats.pink, Math.cos(a) * (rIn + rOut) / 2, Math.sin(a) * (rIn + rOut) / 2, 0); edge.rotation.z = a; spin.add(edge);
      const l = glowSprite(glow, PINK, 26); l.position.set(Math.cos(a) * (rOut - 6), Math.sin(a) * (rOut - 6), 6); spin.add(l); warn.push(l);
    }
    const mid = glowSprite(glow, NAVY_LIGHT, 40, 0.6); mid.position.set(R * 0.45, 0, 6); spin.add(mid); // a guide light in the opening
    g.add(f); spins.push({ m: spin, d, warn });
  }
  return { group: g, update: time => { for (const s of spins) { s.m.rotation.z = Track.doorAngle(s.d, time); for (const l of s.warn) l.material.opacity = Math.sin(time * 8) > 0 ? 1 : 0.4; } } };
}

/**
 * Tractor Field: emitter dishes on the wall, ringed in station trusses. Each emitter hums (flickering) before it
 * locks on, then throws a wide beam of light across the tube toward the middle while it pulls.
 */
export function tractorField(track: Track, sec: Section, tractors: Tractor[], mats: CorvaneMaterials, glow: THREE.Texture): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  for (let s = sec.s0; s < sec.s1; s += 110) { const f = atTrack(track, s); f.add(new THREE.Mesh(new THREE.TorusGeometry(R + 18, 4, 6, 12), mats.dark)); g.add(f); }
  const items: { t: Tractor; beam: THREE.MeshBasicMaterial; core: THREE.MeshBasicMaterial; glow: THREE.Sprite }[] = [];
  for (const t of tractors) {
    const f = atTrack(track, t.s);
    const em = new THREE.Group(); em.position.set(Math.cos(t.angle) * (R + 2), Math.sin(t.angle) * (R + 2), 0); em.rotation.z = t.angle + Math.PI / 2; f.add(em);
    // the emitter (local +Y points into the tube)
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(16, 7, 10, 20, 1, true), mats.panel); dish.position.y = -2; em.add(dish);
    em.add(box(40, 10, 40, mats.dark, 0, -10, 0));
    for (const r of [10, 14]) { const coil = new THREE.Mesh(new THREE.TorusGeometry(r, 1.2, 6, 20), mats.blue); coil.rotation.x = Math.PI / 2; coil.position.y = r === 10 ? 2 : -3; em.add(coil); }
    const core = new THREE.MeshBasicMaterial({ color: 0xc8fff0, transparent: true, opacity: 0.3 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 8), core); head.position.y = 2; em.add(head);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x7affd8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const len = R * 1.15, beam = new THREE.Mesh(new THREE.CylinderGeometry(30, 12, len, 20, 1, true), beamMat); beam.position.y = len / 2; em.add(beam);
    const gl = glowSprite(glow, 0x7affd8, 70, 0); gl.position.y = 6; em.add(gl);
    g.add(f); items.push({ t, beam: beamMat, core, glow: gl });
  }
  return { group: g, update: time => {
    for (const it of items) {
      const st = Track.pulseState(it.t.pulse, time);
      const a = st.on ? 0.17 + 0.05 * Math.sin(time * 30) : st.charge > 0 ? (Math.sin(time * 40) > 0 ? 0.08 * st.charge : 0) : 0;
      it.beam.opacity = a; it.glow.material.opacity = st.on ? 1 : st.charge * 0.7; it.core.opacity = st.on ? 1 : 0.3 + st.charge * 0.5;
    }
  } };
}

/** Launch Catapult: a magnetic accelerator, pink coils every few lengths, the boost pads down its middle. */
export function catapult(track: Track, sec: Section, mats: CorvaneMaterials, glow: THREE.Texture): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, coils: THREE.Sprite[][] = [];
  let i = 0;
  for (let s = sec.s0; s < sec.s1; s += 55, i++) {
    const f = atTrack(track, s);
    f.add(new THREE.Mesh(new THREE.TorusGeometry(R + 4, 2.2, 6, 48), i % 2 ? mats.pink : mats.panel));
    const ls: THREE.Sprite[] = [];
    for (let j = 0; j < 6; j++) { const a = j / 6 * Math.PI * 2 + 0.26, l = glowSprite(glow, PINK, 22); l.position.set(Math.cos(a) * (R + 4), Math.sin(a) * (R + 4), 0); f.add(l); ls.push(l); }
    g.add(f); coils.push(ls);
  }
  // rails along the outside
  for (const a of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
    const lp: number[] = []; for (let s = sec.s0; s < sec.s1; s += 6) { track.toWorld(s, Math.cos(a) * (R + 6), Math.sin(a) * (R + 6), _p); lp.push(_p.x, _p.y, _p.z); }
    g.add(points(lp, NAVY_LIGHT, 3.5, glow, 0.9));
  }
  return { group: g, update: time => { coils.forEach((ls, k) => { const on = ((time * 9 - k) % coils.length + coils.length) % coils.length < 2.5; ls.forEach(l => { l.material.opacity = on ? 1 : 0.25; }); }); } };
}

/** The 7th Fleet riding at anchor along the course, off in the distance either side. */
export function mooredFleet(track: Track, glow: THREE.Texture, rand: () => number, low: boolean): THREE.Group {
  // (cruisers, and every third a titan; far off, so the low-detail hulls)
  const g = new THREE.Group(), cfam = familyMaterials('coalition');
  const n = low ? 3 : 6;
  for (let i = 0; i < n; i++) {
    const ship = buildCapital(i % 3 === 2 ? 'coalition.battleship' : 'coalition.cruiser', { glow, rand, quality: 'low', length: 500 + rand() * 400, materials: cfam });
    const s = (i + 0.3 + rand() * 0.4) / n * track.length, a = rand() * Math.PI * 2, d = 900 + rand() * 900;
    track.toWorld(s, Math.cos(a) * d, Math.abs(Math.sin(a)) * d * 0.5 + 150, ship.group.position);
    ship.group.rotation.set((rand() - 0.5) * 0.15, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
    g.add(ship.group);
  }
  return g;
}
