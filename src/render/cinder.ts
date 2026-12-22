import * as THREE from 'three';
import { panelSizes } from './surfaceDetail';
import { FLARE, FORK, Track, type Beam, type Bulkhead, type CoverPlate, type Door, type Flare, type Fork, type Section } from '../game/track';
import { frameQuat } from './titans';
import { hazardTexture, wallVariant, windowTexture } from './textures';
import { box, glowSprite, type SetPiece } from './ashfall';
import { STAR_DIR } from './sky';
import { buildCapital, familyMaterials } from './capitalRegistry';
import { hullTop, namedRand } from './capitalScene';
import { comfort, blink as blinkRate, signal } from './comfort';

/*
 * Set pieces for Cinder Crown Forge (Track 07): the titan Cinder Crown, towed into the corona of Lyra B and still
 * burning, and the forge the Belt's scrappers built round it. Everything here is big: the forge's truss ring arcs
 * round the star, the titan's ribs arch over the track, the Crown Rings fill the tube and turn. Burnt black iron,
 * ember cracks, white-hot metal. Same rule as every track: nothing solid-looking crosses the racing tube unless it
 * also collides (rings, iris leaves, bulkheads, plates and pistons do; light, heat and molten pours that are off don't).
 */

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);
/** the Cinder Crown's length on Track 07 (the Circuit 7 scene frames her at 2600; here she lies along the whole circuit) */
const TITAN_LEN = 9600;
export const EMBER = 0xff6a2a, WHITE_HOT = 0xffe8b0, FORGE = 0xffa040, COOL = 0x7ad8ff;

export interface CinderMaterials {
  char: THREE.MeshStandardMaterial; iron: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; hazard: THREE.MeshStandardMaterial;
  plate: THREE.MeshStandardMaterial; ember: THREE.MeshBasicMaterial; molten: THREE.MeshBasicMaterial; far: THREE.MeshBasicMaterial; farGlow: THREE.MeshBasicMaterial;
}
export function cinderMaterials(env: THREE.Texture | null): CinderMaterials {
  const { map, emissive } = windowTexture(77, '#1a120e', true); map.repeat.set(10, 3); emissive.repeat.set(10, 3);
  const haz = hazardTexture(); haz.wrapS = haz.wrapT = THREE.RepeatWrapping; haz.repeat.set(6, 1);
  const out = {
    // the titan's skin: burnt black with the ember light of its burning decks showing through
    char: new THREE.MeshStandardMaterial({ color: 0x3a2a22, map, emissiveMap: emissive, emissive: 0xff7a3a, emissiveIntensity: 1.6, roughness: 0.85, metalness: 0.5, envMap: env, envMapIntensity: 0.35 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x7a6a5e, emissive: 0x2a0e04, roughness: 0.55, metalness: 0.7, flatShading: true, envMap: env, envMapIntensity: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a2220, roughness: 0.6, metalness: 0.75, envMap: env, envMapIntensity: 0.4 }),
    hazard: new THREE.MeshStandardMaterial({ map: haz, emissiveMap: haz, emissive: 0x3a1800, roughness: 0.6, metalness: 0.4 }),
    // the armour plates of Flare Alley: polished on the sun side, so they read as shields
    plate: new THREE.MeshStandardMaterial({ color: 0xb8a898, emissive: 0x401a08, roughness: 0.3, metalness: 0.9, envMap: env, envMapIntensity: 0.9 }),
    ember: new THREE.MeshBasicMaterial({ color: new THREE.Color(EMBER).multiplyScalar(1.4) }),
    molten: new THREE.MeshBasicMaterial({ color: new THREE.Color(FORGE).multiplyScalar(1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    // far-off structures: lit against the star, past the fog
    far: new THREE.MeshBasicMaterial({ color: 0x2a1812, fog: false }),
    farGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(FORGE).multiplyScalar(1.3), fog: false }),
  };
  panelSizes([[out.char, 4], [out.iron, 2.5], [out.dark, 2.5], [out.plate, 3]]);
  return out;
}

/** a group placed at track distance s, in the track's frame there (X right, Y up, Z back down the track) */
function atTrack(track: Track, s: number, x = 0, y = 0) {
  const g = new THREE.Group(); track.toWorld(s, x, y, g.position); frameQuat(track, s, g.quaternion); return g;
}
const points = (pos: number[], color: number, size: number, glow: THREE.Texture, opacity = 1, fog = true) => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: glow, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog }));
};
/** a ring sector (annulus between rIn and rOut, from angle a0 to a1) with optional circular holes, extruded `depth` */
export function sector(rIn: number, rOut: number, a0: number, a1: number, depth: number, holes: [number, number, number][] = []) {
  const sh = new THREE.Shape();
  sh.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
  sh.absarc(0, 0, rOut, a0, a1, false);
  sh.absarc(0, 0, rIn, a1, a0, true);
  for (const [x, y, r] of holes) { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); sh.holes.push(h); }
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 36 }); geo.translate(0, 0, -depth / 2);
  return geo;
}

/** the middle of the track's circuit, for the things that are placed round the whole forge */
function centre(track: Track) {
  const c = new THREE.Vector3(), n = 32;
  for (let i = 0; i < n; i++) c.add(track.toWorld(i / n * track.length, 0, 0, _p));
  return c.multiplyScalar(1 / n);
}

/**
 * The forge: a colossal broken truss ring arcing round the star (the scrappers' forge frame, built from the titan's
 * own spars), the titan's burning hull lying along the inside of the circuit, and the crown of spikes that gave it
 * its name. All of it far away and fog-free, so it stands against the corona from everywhere on the lap.
 */
export function cinderForge(track: Track, mats: CinderMaterials, glow: THREE.Texture, rand: () => number, low: boolean): SetPiece {
  const g = new THREE.Group(), c = centre(track);
  // the truss ring, facing the circuit, centred toward the star
  const ring = new THREE.Group(); ring.position.copy(c).addScaledVector(STAR_DIR, 5200);
  ring.quaternion.setFromUnitVectors(Z, STAR_DIR.clone().negate()); g.add(ring);
  const RR = 2600, span = Math.PI * 1.55, a0 = -Math.PI * 0.2, seg = low ? 90 : 160;
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const chords = new THREE.InstancedMesh(unit, mats.far, seg * 4 + seg * 3);
  let k = 0;
  const lights: number[] = [];
  const rails: [number, number][] = [[-60, -60], [60, -60], [-60, 60], [60, 60]]; // (radial, depth) offsets of the four rails
  const pt = (a: number, dr: number, dz: number, out: THREE.Vector3) => out.set(Math.cos(a) * (RR + dr), Math.sin(a) * (RR + dr), dz);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
  const strut = (a: THREE.Vector3, b: THREE.Vector3, w: number) => {
    D.subVectors(b, a); const len = D.length(); D.normalize();
    _q.setFromUnitVectors(Y, D); _p.addVectors(a, b).multiplyScalar(0.5);
    chords.setMatrixAt(k++, _m.compose(_p, _q, _s.set(w, len, w)));
  };
  for (let i = 0; i < seg; i++) {
    const t0 = a0 + i / seg * span, t1 = a0 + (i + 1) / seg * span;
    for (const [dr, dz] of rails) strut(pt(t0, dr, dz, A), pt(t1, dr, dz, B), 16);
    // lacing: diagonals between the rails, so it reads as a lattice
    strut(pt(t0, -60, -60, A), pt(t1, 60, 60, B), 7);
    strut(pt(t0, 60, -60, A), pt(t1, -60, 60, B), 7);
    strut(pt(t0, -60, i % 2 ? 60 : -60, A), pt(t0, 60, i % 2 ? -60 : 60, B), 7);
    if (i % 3 === 0) { pt(t0, 0, 0, A); lights.push(A.x, A.y, A.z); }
  }
  chords.count = k; ring.add(chords);
  ring.add(points(lights, FORGE, 90, glow, 0.9, false));
  // the broken ends: glowing where they were cut, and loose spars drifting off them
  for (const a of [a0, a0 + span]) {
    const e = glowSprite(glow, WHITE_HOT, 700, 0.8); (e.material as THREE.SpriteMaterial).fog = false; pt(a, 0, 0, e.position); ring.add(e);
    for (let j = 0; j < 6; j++) {
      const sp = new THREE.Mesh(unit, mats.far); sp.scale.set(14, 160 + rand() * 260, 14);
      pt(a + (a === a0 ? -1 : 1) * (0.03 + j * 0.035), (rand() - 0.5) * 300, (rand() - 0.5) * 300, sp.position); sp.rotation.set(rand() * 3, rand() * 3, rand() * 3); ring.add(sp);
    }
  }
  // the forge's tow cables: long lines from the ring down toward the circuit, the way the titan was dragged in
  const cab: number[] = [];
  for (let j = 0; j < 5; j++) {
    const a = a0 + (0.15 + j * 0.17) * span; pt(a, 0, 0, A); ring.localToWorld(A);
    const to = track.toWorld((j + 0.5) / 5 * track.length, 0, -900, B);
    for (let u = 0; u <= 1; u += 0.02) { _p.lerpVectors(A, to, u); _p.y -= Math.sin(u * Math.PI) * 500; cab.push(_p.x, _p.y, _p.z); }
  }
  g.add(points(cab, FORGE, 22, glow, 0.5, false));

  // the titan's hull: the Cinder Crown herself, the registry's Coalition titan (the Circuit 7 scene's hull, from the
  // same named seed), colossal along the inside of the circuit below the track, her decks still burning
  const titan = buildCapital('coalition.battleship', { glow, rand: namedRand('Cinder Crown'), quality: low ? 'low' : 'medium', length: TITAN_LEN, state: 'wrecked', fragments: false, materials: familyMaterials('coalition', 'wrecked') });
  const tg = titan.group, bb = new THREE.Box3().setFromObject(tg), mid = bb.getCenter(new THREE.Vector3());
  const top = (x: number, z: number) => hullTop(tg, x, z, bb.max.y);
  // the command tower: the highest point along the spine, aft of midships
  let tx = 0, ty = -Infinity;
  for (let x = bb.min.x * 0.9; x < 0; x += TITAN_LEN / 40) { const y = top(x, 0); if (y > ty) { ty = y; tx = x; } }
  // the crown: a ring of spikes round the tower, standing on the deck and leaning out
  const spikes: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, x = tx + Math.cos(a) * TITAN_LEN * 0.045, z = Math.sin(a) * TITAN_LEN * 0.045, h = 900 + (i % 2) * 500;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(70, h, 5), mats.char);
    sp.position.set(x, top(x, z) + h * 0.45, z); sp.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); spikes.push(sp);
  }
  // fires: the burning hull seen through the haze, and the white-hot gashes where the star cuts in; on the decks and the flanks
  const fires: THREE.Sprite[] = [];
  for (let i = 0; i < (low ? 14 : 28); i++) {
    const f = glowSprite(glow, rand() < 0.4 ? WHITE_HOT : EMBER, 300 + rand() * 500, 0.7), x = bb.min.x + (0.025 + rand() * 0.95) * (bb.max.x - bb.min.x), u = rand();
    if (u < 0.6) { const z = (u / 0.6 - 0.5) * (bb.max.z - bb.min.z) * 0.6; f.position.set(x, top(x, z), z); }
    else f.position.set(x, bb.min.y + (0.15 + rand() * 0.5) * (bb.max.y - bb.min.y), (u < 0.8 ? bb.min.z : bb.max.z) * 0.92);
    fires.push(f);
  }
  // centred on her middle, sunk the way the old wedge lay: the crown's tips stay well below the track
  const hull = new THREE.Group(); hull.position.copy(c); hull.position.y -= 1500; hull.rotation.y = 0.7; g.add(hull);
  const lay = new THREE.Group(); lay.position.set(-mid.x, -mid.y, -mid.z); hull.add(lay);
  lay.add(tg, ...spikes, ...fires);
  const phases = fires.map(() => rand() * 6);
  return {
    group: g,
    update: time => { titan.update(time); for (let i = 0; i < fires.length; i++) fires[i].material.opacity = 0.5 + 0.3 * Math.sin(time * 1.3 + phases[i]); },
  };
}

/**
 * The Titan's Ribcage: the titan's ribs arching over the track outside the tube, its spine underneath, and the
 * Spine Run's bulkheads: frames across that route with one hole each, ringed in amber so you can find it at speed.
 */
export function ribcage(track: Track, f: Fork, bulkheads: Bulkhead[], mats: CinderMaterials, glow: THREE.Texture, low: boolean): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  // the ribs: huge arches, every 230, curving over the tube from the spine below
  const rib = new THREE.TorusGeometry(R + 120, 18, 8, 40, Math.PI * 1.35); rib.rotateZ(-Math.PI * 0.175); // arching over the top
  const endA = Math.PI * 1.175;
  for (let s = f.s0 - 120, i = 0; s < f.s1 + 160; s += 230, i++) {
    const a = atTrack(track, s, 0, -30); g.add(a);
    const m = new THREE.Mesh(rib, mats.char); m.rotation.z = i % 2 ? 0.08 : -0.08; a.add(m);
    // the ends where the star cut through glow white
    if (i % 3 === 2) { const c = glowSprite(glow, WHITE_HOT, 120, 0.8); c.position.set(Math.cos(endA) * (R + 120), Math.sin(endA) * (R + 120), 0); a.add(c); }
    for (const side of [-1, 1]) { const l = glowSprite(glow, EMBER, 60, 0.7); l.position.set(side * (R + 120), 30, 0); a.add(l); }
  }
  // the spine: a long keel under the tube
  const n = Math.ceil((f.s1 - f.s0 + 280) / 40), keel = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.char, n);
  for (let i = 0; i < n; i++) { const s = f.s0 - 120 + i * 40; track.toWorld(s, 0, -R - 150, _p); frameQuat(track, s, _q); keel.setMatrixAt(i, _m.compose(_p, _q, _s.set(120, 80, 41))); }
  g.add(keel);
  // the Spine Run's bulkheads
  const rings: THREE.Sprite[] = [];
  for (const bh of bulkheads) {
    const rt = f.routes[bh.route], pad = (FORK.wall + 1) / R;
    const geo = sector(FORK.hub + 1, R + 6, rt.a0 + pad, rt.a1 - pad, 6, [[bh.x, bh.y, bh.r]]);
    const fr = atTrack(track, bh.s); g.add(fr);
    fr.add(new THREE.Mesh(geo, mats.iron));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(bh.r + 1, 1.6, 6, 28), mats.hazard); rim.position.set(bh.x, bh.y, 0); fr.add(rim);
    for (let j = 0; j < (low ? 4 : 8); j++) { const a = j / (low ? 4 : 8) * Math.PI * 2, l = glowSprite(glow, FORGE, 10, 0.9); l.position.set(bh.x + Math.cos(a) * (bh.r + 3), bh.y + Math.sin(a) * (bh.r + 3), 4); fr.add(l); rings.push(l); }
  }
  return { group: g, update: time => { const on = 0.55 + 0.45 * Math.sin(time * 7); for (const l of rings) l.material.opacity = on; } };
}

/**
 * The Crown Rings: forge rings that fill the tube and turn, an opening in each, and in the middle the iris, which
 * opens and shuts on its own beat. Green ring of lights while it's open (thread it: INNER RING), amber blinking as
 * it's about to shut, red while shut. Turns with the race clock exactly as the collision does.
 */
export function crownRings(track: Track, sec: Section, doors: Door[], mats: CinderMaterials, glow: THREE.Texture, low: boolean): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  // the forge hall around the rings: huge static frames, crowned with spikes, and glowing coils
  for (let s = sec.s0 - 60; s < sec.s1 + 60; s += 170) {
    const f = atTrack(track, s); g.add(f);
    f.add(new THREE.Mesh(new THREE.TorusGeometry(R + 40, 9, 6, 10), mats.dark));
  }
  const spikeGeo = new THREE.ConeGeometry(14, 120, 5);
  type RingFx = { d: Door; spin: THREE.Group; leaves: THREE.Mesh[]; lights: THREE.Sprite[]; edge: THREE.Sprite[]; open: number };
  const fx: RingFx[] = [];
  for (const d of doors) {
    const f = atTrack(track, d.s); g.add(f);
    // the static crown: a heavy outer ring with spikes pointing outward, and molten channels in it
    f.add(new THREE.Mesh(new THREE.TorusGeometry(R + 16, 12, 10, 64), mats.char));
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, sp = new THREE.Mesh(spikeGeo, mats.char); sp.position.set(Math.cos(a) * (R + 80), Math.sin(a) * (R + 80), 0); sp.rotation.z = a - Math.PI / 2; f.add(sp);
      const tip = glowSprite(glow, EMBER, 40, 0.8); tip.position.set(Math.cos(a) * (R + 140), Math.sin(a) * (R + 140), 0); f.add(tip); }
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(R + 16, 3, 6, 64), mats.molten); glowRing.position.z = 12; f.add(glowRing);
    // the turning ring
    const spin = new THREE.Group(); f.add(spin);
    const open = d.open, rIn = d.hub, rOut = R + 6; // (the opening drawn exactly where the collision leaves it: see Track.generateRings)
    spin.add(new THREE.Mesh(sector(rIn, rOut, open, Math.PI * 2 - open, 7), mats.iron));
    for (let i = 1; i < 8; i++) { const a = open + i / 8 * (Math.PI * 2 - 2 * open), r = box(rOut - rIn, 4, 10, mats.dark, Math.cos(a) * (rIn + rOut) / 2, Math.sin(a) * (rIn + rOut) / 2, 0); r.rotation.z = a; spin.add(r); }
    const edge: THREE.Sprite[] = [];
    for (const a of [open, -open]) {
      const e = box(rOut - rIn, 3, 9, mats.ember, Math.cos(a) * (rIn + rOut) / 2, Math.sin(a) * (rIn + rOut) / 2, 0); e.rotation.z = a + Math.sign(a) * 0.03; spin.add(e); // on the iron's edge, not in the gap
      for (const rr of [rIn + 8, (rIn + rOut) / 2, rOut - 8]) { const l = glowSprite(glow, FORGE, 22, 0.9); l.position.set(Math.cos(a) * rr, Math.sin(a) * rr, 6); spin.add(l); edge.push(l); }
    }
    const guide = glowSprite(glow, WHITE_HOT, 60, 0.35); guide.position.set(R * 0.45, 0, 4); spin.add(guide); // the opening's own glow
    // the inner rim, and the iris: eight blades that slide out behind the rim when it opens
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rIn, 3, 8, 28, Math.PI * 2 - 2 * open), mats.dark); rim.rotation.z = open; spin.add(rim); // not across the opening
    const lights: THREE.Sprite[] = [];
    for (let i = 0; i < (low ? 6 : 12); i++) { const a = i / (low ? 6 : 12) * Math.PI * 2, l = glowSprite(glow, 0x60ff90, 12, 0.9); l.position.set(Math.cos(a) * (rIn - 2), Math.sin(a) * (rIn - 2), 5); spin.add(l); lights.push(l); }
    const leaves: THREE.Mesh[] = [];
    const blade = sector(0, rIn - 1, -Math.PI / 8 - 0.02, Math.PI / 8 + 0.02, 4);
    for (let i = 0; i < 8; i++) { const b = new THREE.Mesh(blade, mats.hazard); b.rotation.z = i / 8 * Math.PI * 2; b.userData.a = b.rotation.z; spin.add(b); leaves.push(b); }
    fx.push({ d, spin, leaves, lights, edge, open: 1 });
  }
  return {
    group: g,
    update: (time, dt) => {
      for (const r of fx) {
        r.spin.rotation.z = Track.doorAngle(r.d, time);
        const st = r.d.irisPulse ? Track.pulseState(r.d.irisPulse, time) : { on: false, charge: 0, u: 0 };
        // the blades: shut (on) = closed over the middle; open = slid out behind the rim
        const target = st.on ? 0 : 1;
        r.open += (target - r.open) * Math.min(1, dt * 14);
        for (const b of r.leaves) { const a = b.userData.a as number, out = r.open * (r.d.hub - 2); b.position.set(Math.cos(a) * out, Math.sin(a) * out, 0); b.visible = r.open < 0.97; }
        const col = st.on ? 0xff3020 : st.charge > 0 ? (Math.sin(time * 26) > 0 ? 0xffb020 : 0x3a1a00) : 0x60ff90;
        for (const l of r.lights) l.material.color.setHex(col);
        for (const l of r.edge) l.material.opacity = Math.sin(time * blinkRate(8)) > 0 ? 1 : 0.45;
      }
    },
  };
}

/**
 * Solar Flare Alley: the armour plates on the sunward side (the shade is behind them), heat-shimmer gantries, and the
 * flare itself: a wall of white-orange light sweeping down the alley. Before it comes, the alley's lights blink amber
 * faster and faster and the plates' edges glow; the wave is the exact band that burns (FLARE.band behind its front).
 */
export function flareAlley(track: Track, sec: Section, flare: Flare, plates: CoverPlate[], mats: CinderMaterials, glow: THREE.Texture, low: boolean): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  const ca = Math.cos(flare.angle), sa = Math.sin(flare.angle);
  // the plates: slabs following the track, with a bright edge on the side you hide behind
  const step = 20;
  const count = plates.reduce((n, p) => n + Math.ceil((p.s1 - p.s0) / step), 0);
  const slabs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.plate, count);
  const edgePts: number[] = [];
  let k = 0;
  for (const p of plates) {
    const n = Math.ceil((p.s1 - p.s0) / step);
    for (let i = 0; i < n; i++) {
      const s = p.s0 + (i + 0.5) * (p.s1 - p.s0) / n;
      track.toWorld(s, ca * p.d, sa * p.d, _p); frameQuat(track, s, _q).multiply(_q2.setFromAxisAngle(Z, flare.angle));
      slabs.setMatrixAt(k++, _m.compose(_p, _q, _s.set(FLARE.plateThick * 2, p.half * 2, (p.s1 - p.s0) / n + 0.5)));
      for (const side of [-1, 1]) { const px = ca * (p.d - 4) - sa * side * p.half, py = sa * (p.d - 4) + ca * side * p.half; track.toWorld(s, px, py, _p); edgePts.push(_p.x, _p.y, _p.z); }
    }
    // a bracket out to the tube wall holding it up
    const br = atTrack(track, (p.s0 + p.s1) / 2); br.rotateZ(flare.angle); g.add(br);
    br.add(box(R - p.d + 20, 6, 6, mats.dark, (p.d + R + 20) / 2, 0, 0)); // inside its collision (track.ts generateFlares)
  }
  g.add(slabs);
  const edges = points(edgePts, COOL, 5, glow, 0.9); g.add(edges);
  // gantries over the alley with warning lights, on the sun side, outside the tube
  const warn: THREE.Sprite[] = [];
  for (let s = sec.s0; s < sec.s1; s += 140) {
    const a = atTrack(track, s); a.rotateZ(flare.angle); g.add(a);
    a.add(box(30, 140, 14, mats.dark, R + 40, 0, 0));
    for (const y of [-60, 0, 60]) { const l = glowSprite(glow, FORGE, 30, 0.8); l.position.set(R + 20, y, 0); a.add(l); warn.push(l); }
  }
  // the wave: shells of light filling the tube along the burning band, moved every frame to where the front is
  const N = low ? 10 : 18, waveGeo = new THREE.CylinderGeometry(R + 4, R + 4, 1, 28, 1, true); waveGeo.rotateX(Math.PI / 2);
  const waveMat = new THREE.MeshBasicMaterial({ color: WHITE_HOT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const wave = new THREE.InstancedMesh(waveGeo, waveMat, N); wave.frustumCulled = false; g.add(wave);
  const coreMat = new THREE.MeshBasicMaterial({ color: FORGE, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const discGeo = new THREE.CircleGeometry(R + 4, 28);
  const front = new THREE.Mesh(discGeo, coreMat); front.frustumCulled = false; g.add(front);
  // the shafts of sunlight that come through with it
  const shafts: THREE.Sprite[] = [];
  for (let i = 0; i < 6; i++) { const sp = glowSprite(glow, WHITE_HOT, 260, 0); g.add(sp); shafts.push(sp); }
  return {
    group: g,
    update: time => {
      const st = Track.pulseState(flare.pulse, time), len = flare.s1 - flare.s0, band = FLARE.band;
      const blink = st.charge > 0 ? (Math.sin(time * blinkRate(8 + st.charge * 30)) > 0 ? 1 : 0.2) : st.on ? 1 : 0.35;
      for (const l of warn) { l.material.color.setHex(st.on ? signal('stop', 0xff3020) : st.charge > 0 ? signal('warn', 0xffb020) : FORGE); l.material.opacity = blink; }
      (edges.material as THREE.PointsMaterial).opacity = st.on ? 1 : 0.5 + st.charge * 0.5;
      if (!st.on) { waveMat.opacity = 0; coreMat.opacity = 0; for (const s of shafts) s.material.opacity = 0; return; }
      const f = flare.s0 + (len + band) * (st.u / flare.pulse.on);
      waveMat.opacity = 0.16; coreMat.opacity = comfort.calm ? 0.3 : 0.5;
      for (let i = 0; i < N; i++) {
        const s = Math.max(flare.s0, Math.min(flare.s1, f - (i + 0.5) / N * band));
        track.toWorld(track.wrap(s), 0, 0, _p); frameQuat(track, track.wrap(s), _q);
        wave.setMatrixAt(i, _m.compose(_p, _q, _s.set(1, 1, band / N)));
      }
      wave.instanceMatrix.needsUpdate = true;
      const fs = Math.max(flare.s0, Math.min(flare.s1, f));
      track.toWorld(track.wrap(fs), 0, 0, front.position); frameQuat(track, track.wrap(fs), front.quaternion);
      shafts.forEach((sp, i) => {
        const s = Math.max(flare.s0, Math.min(flare.s1, f - i / shafts.length * band));
        track.toWorld(track.wrap(s), ca * (R * 0.6), sa * (R * 0.6), sp.position); sp.material.opacity = 0.55 * comfort.flash;
      });
    },
  };
}

/**
 * The Molten Heart: the titan's broken reactor. Enclosed, dark, lit from below by rivers of molten metal; pour spouts
 * overhead whose white-hot streams fall across the tube (the heart's beams: they burn while on, drip while charging),
 * and malfunctioning machinery that flashes. The pistons are the crusher gates (rendered by the caller).
 */
export function moltenHeart(track: Track, sec: Section, pours: Beam[], mats: CinderMaterials, glow: THREE.Texture, rand: () => number, low: boolean,
  flash: (p: THREE.Vector3, color: number, size: number, period: number, dur: number) => void, plating?: THREE.MeshStandardMaterial): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  // the reactor's walls: a dark octagon with ember cracks. `plating`: the forge's scorched plating (the fork walls',
  // render/textures.ts plateTextures), darkened, its tears glowing like the cracks
  const step = 30, n = Math.ceil((sec.s1 - sec.s0 + 200) / step), W = 2 * (R + 30) * Math.tan(Math.PI / 8) + 2;
  const wall = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), plating ? wallVariant(plating, 1.5, 0x5e4a3e) : mats.char, n * 8);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = sec.s0 - 100 + i * step; frameQuat(track, s, _q);
    for (let j = 0; j < 8; j++) {
      const a = j / 8 * Math.PI * 2; if (j === 6) continue; // the floor is open to the molten river
      track.toWorld(s, Math.cos(a) * (R + 32), Math.sin(a) * (R + 32), _p);
      _q2.copy(_q).multiply(new THREE.Quaternion().setFromAxisAngle(Z, a + Math.PI / 2));
      wall.setMatrixAt(k++, _m.compose(_p, _q2, _s.set(W, 6, step + 1)));
    }
  }
  wall.count = k; g.add(wall);
  // the molten river below: a glowing ribbon under the open floor, with hot spots
  const river = new THREE.MeshBasicMaterial({ color: new THREE.Color(FORGE).multiplyScalar(0.8), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const rv = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), river, n);
  for (let i = 0; i < n; i++) { const s = sec.s0 - 100 + i * step; track.toWorld(s, 0, -R - 95, _p); frameQuat(track, s, _q); rv.setMatrixAt(i, _m.compose(_p, _q, _s.set(W * 1.6, 2, step + 1))); }
  g.add(rv);
  const hot: number[] = [];
  for (let s = sec.s0 - 100; s < sec.s1 + 100; s += low ? 30 : 16) { track.toWorld(s, (rand() - 0.5) * W * 1.4, -R - 90, _p); hot.push(_p.x, _p.y, _p.z); }
  g.add(points(hot, WHITE_HOT, 26, glow, 0.4));
  // malfunctioning machinery: arcs of blue-white energy on the walls
  for (let i = 0; i < (low ? 8 : 18); i++) {
    const s = sec.s0 + rand() * (sec.s1 - sec.s0), a = rand() * Math.PI * 2;
    flash(track.toWorld(s, Math.cos(a) * (R + 26), Math.sin(a) * (R + 26), new THREE.Vector3()), rand() < 0.5 ? COOL : 0xd0e8ff, 80 + rand() * 80, 0.8 + rand() * 1.8, 0.12);
  }
  // pours: a spout on the wall where the stream comes from, and the stream itself along the beam line
  const geo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
  type PourFx = { b: Beam; core: THREE.Mesh; halo: THREE.Mesh; drip: THREE.Sprite; spout: THREE.Sprite; len: number };
  const fx: PourFx[] = [];
  for (const b of pours) {
    const nx = -Math.sin(b.angle), ny = Math.cos(b.angle), dy = Math.sin(b.angle);
    const top = dy >= 0 ? 1 : -1, len = b.halfLen * 2 + 140;
    const root = atTrack(track, b.s); g.add(root);
    const mid = new THREE.Group(); mid.position.set(nx * b.c, ny * b.c, 0); mid.rotation.z = b.angle - Math.PI / 2; root.add(mid); // local +Y along the beam
    const spoutAt = top * (b.halfLen + 50);
    const spout = new THREE.Group(); spout.position.y = spoutAt; mid.add(spout);
    spout.add(box(46, 30, 46, mats.dark, 0, top * 14, 0));
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(10, 16, 16, 10), mats.iron); lip.position.y = -top * 4; spout.add(lip);
    const core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: WHITE_HOT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const halo = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: EMBER, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    core.scale.set(b.radius * 0.7, len, b.radius * 0.7); halo.scale.set(b.radius * 1.8, len, b.radius * 1.8);
    mid.add(core, halo);
    const drip = glowSprite(glow, FORGE, 50, 0); drip.position.y = spoutAt - top * 12; mid.add(drip);
    const sglow = glowSprite(glow, FORGE, 90, 0.5); sglow.position.y = spoutAt; mid.add(sglow);
    fx.push({ b, core, halo, drip, spout: sglow, len });
  }
  return {
    group: g,
    update: time => {
      for (const p of fx) {
        const st = Track.pulseState(p.b.pulse, time), fl = comfort.calm ? 0.9 : 0.85 + 0.15 * Math.sin(time * 50 + p.b.id);
        (p.core.material as THREE.MeshBasicMaterial).opacity = st.on ? 0.95 * fl : 0;
        (p.halo.material as THREE.MeshBasicMaterial).opacity = st.on ? 0.32 : 0;
        p.drip.material.opacity = st.on ? 0 : st.charge; p.drip.scale.setScalar(30 + st.charge * 60);
        p.spout.material.opacity = st.on ? 1 : 0.35 + st.charge * 0.6;
      }
    },
  };
}

/**
 * The Corona Escape: out of the forge toward open space, the star erupting behind. Arcs of prominence over the line,
 * a field of embers streaming past, and the eruption's light growing as the finish comes up.
 */
export function coronaEscape(track: Track, sec: Section, mats: CinderMaterials, glow: THREE.Texture, rand: () => number, low: boolean): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  // prominence arcs: huge loops of glowing plasma standing off to the side of the track
  const arcs: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const s = sec.s0 + (i + 0.5) / 4 * (sec.s1 - sec.s0), side = i % 2 ? 1 : -1;
    const a = atTrack(track, s, side * (900 + rand() * 600), -300 - rand() * 300); g.add(a);
    const m = new THREE.Mesh(new THREE.TorusGeometry(500 + rand() * 400, 40 + rand() * 30, 8, 40, Math.PI), new THREE.MeshBasicMaterial({ color: i % 2 ? FORGE : EMBER, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.rotation.y = rand() * Math.PI; a.add(m); arcs.push(m);
    const foot = glowSprite(glow, WHITE_HOT, 900, 0.6); (foot.material as THREE.SpriteMaterial).fog = false; a.add(foot);
  }
  // the exit: the last of the forge's frames, glowing, and beyond them nothing but the corona
  for (let s = sec.s0; s < sec.s1; s += 240) { const f = atTrack(track, s); g.add(f); f.add(new THREE.Mesh(new THREE.TorusGeometry(R + 30, 6, 6, 12), mats.char)); const l = glowSprite(glow, FORGE, 80, 0.7); l.position.set(0, R + 34, 0); f.add(l); }
  // embers streaming past
  const em: number[] = [];
  for (let s = sec.s0 - 200; s < sec.s1 + 200; s += low ? 12 : 6) { const a = rand() * Math.PI * 2, r = R + 20 + rand() * 300; track.toWorld(s, Math.cos(a) * r, Math.sin(a) * r, _p); em.push(_p.x, _p.y, _p.z); }
  const embers = points(em, EMBER, 9, glow, 0.8); g.add(embers);
  return {
    group: g,
    update: time => {
      arcs.forEach((m, i) => { (m.material as THREE.MeshBasicMaterial).opacity = 0.4 + 0.2 * Math.sin(time * 0.7 + i * 1.7); });
      (embers.material as THREE.PointsMaterial).opacity = 0.6 + 0.3 * Math.sin(time * 3);
    },
  };
}
