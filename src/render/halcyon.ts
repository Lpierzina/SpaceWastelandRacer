import * as THREE from 'three';
import { panelSizes } from './surfaceDetail';
import { greeble } from './greeble';
import { FORK, LAUNCH, PLASMA, Track, type Bulkhead, type Fork, type Gantry, type Launch, type LaunchState, type Section, type TestEngine, type WeldArm } from '../game/track';
import { frameQuat } from './titans';
import { hazardTexture, wallVariant, windowTexture } from './textures';
import { box, glowSprite, type SetPiece } from './ashfall';
import { sector } from './cinder';
import { YARD_DIR } from './sky';
import { buildCapital, familyMaterials, type CapitalMaterials } from './capitalRegistry';
import type { Quality } from '../core/save';
import { blink, signal } from './comfort';

/*
 * Set pieces for Halcyon Yards (Track 09): the orbital shipyard that built the war's warships and is still building
 * them. Everything here is working machinery: unfinished battleships in their frames, gantry cranes carrying engines
 * across the track, welding arms, engines on test, and a finished warship leaving its dock over the last stretch of
 * the lap. Gunmetal and red-oxide primer, amber work lights, white weld light, Halcyon's violet livery. Same rule as
 * every track: nothing solid-looking crosses the racing tube unless it also collides (loads, cables, weld beams,
 * engines, the bulkheads, the warship's belly and the launch clamps do; light, plasma glow and sparks don't).
 */

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const Z = new THREE.Vector3(0, 0, 1);
const TAU = Math.PI * 2;
export const WORK = 0xffb040, SPARK = 0xfff0c0, ARC = 0xbfe8ff, LIVERY = 0xc0a8ff, PLASMA_HOT = 0xffd8a0, PLASMA_EDGE = 0x5ad8ff, WARN = 0xff3a2a, GO = 0x6aff9a;

export interface HalcyonMaterials {
  hull: THREE.MeshStandardMaterial; frame: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; primer: THREE.MeshStandardMaterial;
  hazard: THREE.MeshStandardMaterial; livery: THREE.MeshBasicMaterial; work: THREE.MeshBasicMaterial; signal: THREE.MeshBasicMaterial;
  far: THREE.MeshBasicMaterial; farHull: THREE.MeshStandardMaterial; farGlow: THREE.MeshBasicMaterial;
  core: THREE.MeshBasicMaterial; edge: THREE.MeshBasicMaterial; beam: THREE.MeshBasicMaterial; guide: THREE.MeshBasicMaterial;
}
export function halcyonMaterials(env: THREE.Texture | null): HalcyonMaterials {
  const { map, emissive } = windowTexture(91, '#2a323c', true); map.repeat.set(6, 2); emissive.repeat.set(6, 2);
  const far = windowTexture(93, '#1c242e', true); far.map.repeat.set(10, 2); far.emissive.repeat.set(10, 2);
  const haz = hazardTexture(); haz.repeat.set(4, 1);
  const add = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const out = {
    // finished hull: gunmetal plating, lit ports
    hull: new THREE.MeshStandardMaterial({ color: 0x8a96a4, map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.55, metalness: 0.6, envMap: env, envMapIntensity: 0.6 }),
    // bare frames and gantry steel
    frame: new THREE.MeshStandardMaterial({ color: 0x7c8894, emissive: 0x0a1018, roughness: 0.5, metalness: 0.75, flatShading: true, envMap: env, envMapIntensity: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.6, metalness: 0.7, envMap: env, envMapIntensity: 0.4 }),
    // unfinished plating in red-oxide primer
    primer: new THREE.MeshStandardMaterial({ color: 0x8a4434, emissive: 0x1a0604, roughness: 0.8, metalness: 0.35, flatShading: true, envMap: env, envMapIntensity: 0.3 }),
    hazard: new THREE.MeshStandardMaterial({ map: haz, emissiveMap: haz, emissive: 0x3a2400, roughness: 0.6, metalness: 0.4 }),
    livery: new THREE.MeshBasicMaterial({ color: new THREE.Color(LIVERY).multiplyScalar(1.2) }),
    work: new THREE.MeshBasicMaterial({ color: new THREE.Color(WORK).multiplyScalar(1.3) }),
    // the launch corridor's lights, recoloured by stage
    signal: new THREE.MeshBasicMaterial({ color: new THREE.Color(WORK) }),
    // far-off yards: lit against the planet, past the fog
    far: new THREE.MeshBasicMaterial({ color: 0x1a2632, fog: false }),
    farHull: new THREE.MeshStandardMaterial({ color: 0x5a6a7a, map: far.map, emissiveMap: far.emissive, emissive: 0xffffff, emissiveIntensity: 1.4, roughness: 0.6, metalness: 0.5, fog: false, envMap: env, envMapIntensity: 0.5 }),
    farGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(WORK).multiplyScalar(1.3), fog: false }),
    core: add(PLASMA_HOT, 0.6), edge: add(PLASMA_EDGE, 0.16), beam: add(ARC, 1), guide: add(WARN, 0.6),
  };
  panelSizes([[out.hull, 5], [out.frame, 2.5], [out.dark, 2.5], [out.primer, 4]]);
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
/** the middle of the track's circuit */
function centre(track: Track) {
  const c = new THREE.Vector3(), n = 32;
  for (let i = 0; i < n; i++) c.add(track.toWorld(i / n * track.length, 0, 0, _p));
  return c.multiplyScalar(1 / n);
}
/** a track frame (position on the centre line, orientation, right and up) for instanced pieces that move every frame */
interface Frame { p: THREE.Vector3; q: THREE.Quaternion; r: THREE.Vector3; u: THREE.Vector3 }
function frameAt(track: Track, s: number): Frame {
  return { p: track.toWorld(s, 0, 0, new THREE.Vector3()), q: frameQuat(track, s, new THREE.Quaternion()), r: track.rightAt(s, new THREE.Vector3()), u: track.upAt(s, new THREE.Vector3()) };
}
const place = (f: Frame, x: number, y: number, out: THREE.Vector3) => out.copy(f.p).addScaledVector(f.r, x).addScaledVector(f.u, y);

/**
 * A warship, bow along +X: a long armoured hull with a raked prow, a superstructure, turrets along the spine, Halcyon's
 * violet stripe and an engine block at the stern. `len` long. The Circuit 9 scene's launch: the same ship as Track 09's
 * launch corridor, whose belly is collision (the ships on the yard's lines are the registry's, `lineHull`).
 */
export function warship(len: number, hull: THREE.Material, mats: HalcyonMaterials, glow: THREE.Texture, rand: () => number, fog = true): THREE.Group {
  const g = new THREE.Group(), h = len * 0.1, w = len * 0.14;
  g.add(box(len * 0.78, h, w, hull));
  g.add(box(len * 0.6, h * 0.5, w * 0.7, hull, -len * 0.04, h * 0.7, 0));
  const prow = new THREE.Mesh(new THREE.ConeGeometry(w * 0.56, len * 0.3, 4), hull); prow.rotation.set(Math.PI / 4, 0, -Math.PI / 2); prow.scale.set(1, 1, h / w * 1.3); prow.position.x = len * 0.39 + len * 0.15; g.add(prow);
  g.add(box(len * 0.14, h * 1.1, w * 0.32, hull, -len * 0.18, h * 1.3, 0)); // the bridge tower
  for (let i = 0; i < 6; i++) { const t = box(w * 0.22, h * 0.22, w * 0.22, hull, len * (0.28 - i * 0.09), h * 1.05, 0); g.add(t); t.add(box(w * 0.3, h * 0.06, h * 0.05, hull, w * 0.18, 0, 0)); }
  g.add(box(len * 0.7, h * 0.08, w * 1.01, mats.livery, 0, -h * 0.2, 0));
  g.add(box(len * 0.1, h * 1.2, w * 1.1, mats.dark, -len * 0.42, 0, 0)); // the engine block
  for (const [y, z] of [[-0.25, -0.3], [-0.25, 0.3], [0.25, -0.3], [0.25, 0.3]]) {
    const f = glowSprite(glow, 0x8ad8ff, h * 1.1, 0.75); (f.material as THREE.SpriteMaterial).fog = fog; f.position.set(-len * 0.48, y * h, z * w); g.add(f);
  }
  g.add(greeble(g, { count: fog ? 160 : 420, size: len * 0.012, seed: Math.floor(rand() * 1e4), lights: 0.16, lightColors: [0xffd08a, 0x8ae8ff] }));
  return g;
}

/**
 * The hulls on Halcyon's lines: the registry's warships, Coalition and Thrask turn about ("Batch 7, sold to both
 * fleets"), fitting out with nobody aboard yet (no running lights or engines; the yard lights her windows). Centred in
 * a wrapper and scaled to fit a dock frame `w` wide and `h` tall, bow along +X; `len` is her length once fitted. One
 * draw from `rand`, the same as the yard's own builder took.
 */
export const LINE_HULLS = ['coalition.cruiser', 'thrask.dreadnought', 'coalition.battleship', 'thrask.cruiser'] as const;
export function lineHull(id: string, len: number, w: number, h: number, glow: THREE.Texture, rand: () => number, materials: CapitalMaterials, quality: Quality): { ship: THREE.Group; len: number } {
  const built = buildCapital(id, { glow, rand, quality, length: len, powered: false, windows: true, fragments: false, lod: false, materials });
  const box3 = new THREE.Box3().setFromObject(built.group), size = box3.getSize(new THREE.Vector3()), mid = box3.getCenter(new THREE.Vector3());
  const k = Math.min(1, w / size.z, h / size.y);
  const ship = new THREE.Group(); ship.name = 'line-hull'; ship.scale.setScalar(k); ship.add(built.group);
  built.group.position.set(-mid.x, -mid.y, -mid.z);
  return { ship, len: size.x * k };
}
/** a family's materials for hulls far off and fog-free, read against the planet from everywhere on the lap */
export function farFamily(faction: 'coalition' | 'thrask'): CapitalMaterials {
  const M = familyMaterials(faction);
  for (const m of Object.values(M.mats)) (m as THREE.MeshStandardMaterial).fog = false;
  return M;
}

/**
 * The yards round the circuit: dry-dock frames hanging over the planet with warships riding their assembly lines,
 * the yard's ring gate toward the sun, and tugs shuttling between them. Far off and fog-free, so they read from
 * everywhere on the lap; the warships creep along their docks the whole race.
 */
export function halcyonYards(track: Track, mats: HalcyonMaterials, glow: THREE.Texture, rand: () => number, low: boolean): SetPiece {
  const g = new THREE.Group(), c = centre(track);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const n = low ? 5 : 8, docks: { ship: THREE.Group; L: number; speed: number; off: number; len: number }[] = [];
  const lights: number[] = [], anchors: THREE.Vector3[] = [], fam = [farFamily('coalition'), farFamily('thrask')];
  const frames = new THREE.InstancedMesh(unit, mats.far, n * 80); let k = 0;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rand() * 0.4, d = 3800 + rand() * 2400;
    const dock = new THREE.Group(); dock.position.set(c.x + Math.cos(a) * d, c.y - 900 + rand() * 1300, c.z + Math.sin(a) * d);
    dock.rotation.y = -a + Math.PI / 2 + (rand() - 0.5) * 0.6; g.add(dock); dock.updateMatrixWorld();
    const L = 2600 + rand() * 1800, W = 520, H = 440;
    // the dock: four long rails, frames across them every 260
    for (const [y, z] of [[-H / 2, -W / 2], [-H / 2, W / 2], [H / 2, -W / 2], [H / 2, W / 2]]) {
      _m.compose(_p.set(0, y, z).applyMatrix4(dock.matrixWorld), _q.copy(dock.quaternion), _s.set(L, 18, 18)); frames.setMatrixAt(k++, _m);
    }
    for (let x = -L / 2; x <= L / 2 && k < frames.count - 4; x += 260) {
      for (const [y, z, sy, sz] of [[0, -W / 2, H, 14], [0, W / 2, H, 14], [H / 2, 0, 14, W]]) {
        _m.compose(_p.set(x, y, z).applyMatrix4(dock.matrixWorld), _q.copy(dock.quaternion), _s.set(14, sy, sz)); frames.setMatrixAt(k++, _m);
      }
      for (const z of [-W / 2, W / 2]) { _p.set(x, H / 2, z).applyMatrix4(dock.matrixWorld); lights.push(_p.x, _p.y, _p.z); }
    }
    anchors.push(dock.position.clone());
    const id = LINE_HULLS[i % LINE_HULLS.length], { ship, len } = lineHull(id, 900 + rand() * 900, W * 0.9, H * 0.9, glow, rand, fam[id.startsWith('thrask') ? 1 : 0], 'low');
    dock.add(ship);
    docks.push({ ship, L, speed: 14 + rand() * 22, off: rand() * L, len });
  }
  frames.count = k; g.add(frames);
  g.add(points(lights, WORK, 60, glow, 0.9, false));
  // the yard's ring gate, out toward the sun side, where finished ships leave
  const ring = new THREE.Group(); ring.position.copy(c).addScaledVector(new THREE.Vector3(-YARD_DIR.x, 0.15, -YARD_DIR.z).normalize(), 7600); ring.lookAt(c); g.add(ring);
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(1500, 70, 8, 64), mats.far));
  const rl: number[] = []; for (let i = 0; i < 48; i++) { const t = i / 48 * TAU; rl.push(Math.cos(t) * 1500, Math.sin(t) * 1500, 80); }
  ring.add(points(rl, LIVERY, 120, glow, 0.9, false));
  // tugs: lights shuttling between the docks
  const tugN = low ? 16 : 36, tugs = points(new Array(tugN * 3).fill(0), 0xd0f0ff, 40, glow, 0.9, false); g.add(tugs);
  const routes = Array.from({ length: tugN }, () => ({ a: anchors[Math.floor(rand() * n)], b: anchors[Math.floor(rand() * n)], t: rand(), v: 0.006 + rand() * 0.01, lift: 200 + rand() * 600 }));
  const tp = tugs.geometry.getAttribute('position') as THREE.BufferAttribute;
  return {
    group: g,
    update: time => {
      for (const d of docks) d.ship.position.x = -d.L / 2 + d.len / 2 + ((d.off + time * d.speed) % Math.max(1, d.L - d.len));
      routes.forEach((r, i) => { const u = (r.t + time * r.v) % 1; _p.lerpVectors(r.a, r.b, u); _p.y += Math.sin(u * Math.PI) * r.lift; tp.setXYZ(i, _p.x, _p.y, _p.z); });
      tp.needsUpdate = true;
    },
  };
}

/**
 * The Assembly Canyon: two unfinished battleships either side of the fork, hull frames (C-shaped ribs opening toward
 * the track) on a keel and spine, plated in primer toward the far end; scaffolding towers between them and the tube,
 * overhead cranes with cargo hanging over the canyon, welding sparks on the frames. And the Frame Gap's bulkheads:
 * frames across the short route, one gap in each.
 */
export function assemblyCanyon(track: Track, f: Fork, bulkheads: Bulkhead[], mats: HalcyonMaterials, glow: THREE.Texture, rand: () => number, low: boolean,
  flash: (p: THREE.Vector3, color: number, size: number, period: number, dur: number) => void): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, step = 70, sA = f.s0 - 200, n = Math.ceil((f.s1 - sA + 200) / step);
  const RR = 170, off = R + 210, gap = Math.PI * 0.35;
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const ribGeo = new THREE.TorusGeometry(RR, 7, 6, 28, TAU - 2 * gap);
  const ribs = new THREE.InstancedMesh(ribGeo, mats.frame, n * 2), keel = new THREE.InstancedMesh(unit, mats.dark, n * 4);
  const plate = [1, -1].map(side => { const open = side > 0 ? Math.PI : 0; return sector(RR - 4, RR + 6, open + gap + 0.25, open + TAU - gap - 0.25, step + 1); });
  const plated = [new THREE.InstancedMesh(plate[0], mats.primer, n), new THREE.InstancedMesh(plate[1], mats.primer, n)];
  const finished = [new THREE.InstancedMesh(plate[0], mats.hull, n), new THREE.InstancedMesh(plate[1], mats.hull, n)];
  const scaff = new THREE.InstancedMesh(unit, mats.dark, n * 6);
  const counts = [0, 0, 0, 0]; let kr = 0, kk = 0, ks = 0;
  const lights: number[] = [], sparks: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const s = sA + (i + 0.5) * step; frameQuat(track, s, _q);
    [1, -1].forEach((side, si) => {
      const open = side > 0 ? Math.PI : 0;
      track.toWorld(s, side * off, 0, _p);
      ribs.setMatrixAt(kr++, _m.compose(_p, _q2.copy(_q).multiply(new THREE.Quaternion().setFromAxisAngle(Z, open + gap)), _s.set(1, 1, 1)));
      for (const y of [-RR, RR]) { track.toWorld(s, side * off, y, _p); keel.setMatrixAt(kk++, _m.compose(_p, _q, _s.set(36, 22, step + 1))); }
      // plating: the far end of each hull is closed up (finished on one, primer on the other); the near end is bare frames
      const u = (s - sA) / (n * step), done = u > (si ? 0.55 : 0.4) && rand() < 0.85;
      if (done) { track.toWorld(s, side * off, 0, _p); const mesh = (si ? rand() < 0.5 : rand() < 0.3) ? finished[si] : plated[si]; mesh.setMatrixAt(counts[si * 2 + (mesh === finished[si] ? 1 : 0)]++, _m.compose(_p, _q, _s.set(1, 1, 1))); }
      // scaffolding: a tower between the hull and the tube, every other frame, with walkways across
      if (i % 2 === 0) {
        track.toWorld(s, side * (R + 46), 0, _p); scaff.setMatrixAt(ks++, _m.compose(_p, _q, _s.set(5, RR * 2, 5)));
        for (const y of [-70, 40]) { track.toWorld(s, side * (R + 46 + (off - RR * Math.cos(gap) - R - 46) / 2), y, _p); scaff.setMatrixAt(ks++, _m.compose(_p, _q, _s.set(off - RR * Math.cos(gap) - R - 46, 3, 8))); }
        for (const y of [-70, 40, 140]) { track.toWorld(s, side * (R + 46), y, _p); lights.push(_p.x, _p.y, _p.z); }
      }
      if (rand() < 0.35) { const a = open + gap + rand() * (TAU - 2 * gap); sparks.push(track.toWorld(s, side * off + Math.cos(a) * RR, Math.sin(a) * RR, new THREE.Vector3())); }
    });
  }
  plated[0].count = counts[0]; finished[0].count = counts[1]; plated[1].count = counts[2]; finished[1].count = counts[3];
  ribs.count = kr; keel.count = kk; scaff.count = ks;
  g.add(ribs, keel, scaff, ...plated, ...finished);
  g.add(points(lights, WORK, 7, glow, 0.9));
  for (const sp of sparks) flash(sp, SPARK, 26 + rand() * 20, 0.3 + rand() * 0.5, 0.2);
  // the overhead cranes and the cargo hanging over the canyon (above the tube, out of the racing line)
  const crates: { o: THREE.Object3D; ph: number }[] = [];
  for (let s = f.s0 - 60; s < f.s1 + 60; s += 300) {
    const a = atTrack(track, s); g.add(a);
    a.add(box(2 * off, 12, 14, mats.hazard, 0, R + 250, 0));
    for (const side of [-1, 1]) a.add(box(14, 220, 14, mats.dark, side * off, R + 140, 0));
    for (let j = 0; j < 2; j++) {
      const x = (rand() - 0.5) * 1.6 * R, pivot = new THREE.Group(); pivot.position.set(x, R + 244, 0); a.add(pivot);
      const drop = 90 + rand() * 70, crate = box(26 + rand() * 18, 18 + rand() * 10, 26, rand() < 0.5 ? mats.primer : mats.hull, 0, -drop, 0);
      pivot.add(box(1.2, drop, 1.2, mats.dark, 0, -drop / 2, 0), crate);
      const l = glowSprite(glow, WARN, 10, 0.9); l.position.set(0, -drop - 12, 0); pivot.add(l);
      crates.push({ o: pivot, ph: rand() * 6 });
    }
  }
  // the Frame Gap: unfinished hull frames across the short route, one gap cut in each
  const rings: THREE.Sprite[] = [];
  for (const bh of bulkheads) {
    const rt = f.routes[bh.route], pad = (FORK.wall + 1) / R;
    const fr = atTrack(track, bh.s); g.add(fr);
    fr.add(new THREE.Mesh(sector(FORK.hub + 1, R + 6, rt.a0 + pad, rt.a1 - pad, 6, [[bh.x, bh.y, bh.r]]), mats.frame));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(bh.r + 1, 1.6, 6, 28), mats.hazard); rim.position.set(bh.x, bh.y, 0); fr.add(rim);
    const m = low ? 4 : 8;
    for (let j = 0; j < m; j++) { const a = j / m * TAU, l = glowSprite(glow, PLASMA_EDGE, 10, 0.9); l.position.set(bh.x + Math.cos(a) * (bh.r + 3), bh.y + Math.sin(a) * (bh.r + 3), 4); fr.add(l); rings.push(l); }
  }
  return {
    group: g,
    update: time => {
      for (const c of crates) c.o.rotation.z = Math.sin(time * 0.6 + c.ph) * 0.08;
      const on = 0.55 + 0.45 * Math.sin(time * 7); for (const l of rings) l.material.opacity = on;
    },
  };
}

/**
 * The Gantry Gauntlet: a gantry crane over each load, its rail across the track above the tube and its legs down
 * either side; a trolley runs the rail with the load hanging under it on two hoist cables (engines or hull sections).
 * Blinking beacons on each load, and a cyan glow under it where you dive.
 */
export function gantryGauntlet(track: Track, sec: Section, gantries: Gantry[], mats: HalcyonMaterials, glow: THREE.Texture, low: boolean): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, top = R + 14;
  const carriages: { o: THREE.Group; gt: Gantry; beacons: THREE.Sprite[] }[] = [];
  const engineGeo = new THREE.CylinderGeometry(1, 1, 1, 18); engineGeo.rotateZ(Math.PI / 2);
  const bellGeo = new THREE.CylinderGeometry(0.7, 1, 1, 18, 1, true); bellGeo.rotateZ(Math.PI / 2);
  for (const gt of gantries) {
    const a = atTrack(track, gt.s); g.add(a);
    a.add(box(2 * (R + 70), 10, 12, mats.hazard, 0, top, 0));
    a.add(box(2 * (R + 70), 6, 6, mats.dark, 0, top + 14, 0));
    for (const side of [-1, 1]) { a.add(box(12, 2 * R + 80, 12, mats.frame, side * (R + 70), top - R - 30, 0)); const l = glowSprite(glow, WORK, 18, 0.9); l.position.set(side * (R + 70), top + 10, 0); a.add(l); }
    const car = new THREE.Group(); a.add(car);
    car.add(box(18, 9, 16, mats.dark, 0, top - 6, 0));
    const ly = gt.y;
    for (const cx of [-gt.w * 0.6, gt.w * 0.6]) car.add(box(1.4, top - (ly + gt.h), 1.4, mats.dark, cx, (top + ly + gt.h) / 2, 0));
    if (gt.load === 'engine') {
      const body = new THREE.Mesh(engineGeo, mats.hull); body.scale.set(gt.w * 1.5, gt.h, gt.h); body.position.set(-gt.w * 0.2, ly, 0); car.add(body);
      const bell = new THREE.Mesh(bellGeo, mats.dark); bell.scale.set(gt.w * 0.6, gt.h * 1.05, gt.h * 1.05); bell.position.set(gt.w * 0.75, ly, 0); car.add(bell);
      car.add(box(gt.w * 1.5, 2, gt.h * 2.05, mats.livery, -gt.w * 0.2, ly, 0));
    } else {
      car.add(box(gt.w * 2, gt.h * 2, 16, mats.primer, 0, ly, 0));
      car.add(box(gt.w * 2 + 1, 2.5, 17, mats.hazard, 0, ly - gt.h + 1, 0));
      car.add(box(gt.w * 1.6, gt.h * 1.2, 17, mats.frame, 0, ly + gt.h * 0.2, 0));
    }
    const beacons: THREE.Sprite[] = [];
    for (const bx of [-gt.w, gt.w]) { const b = glowSprite(glow, WARN, 12, 1); b.position.set(bx, ly - gt.h, 6); car.add(b); beacons.push(b); }
    // where you dive: a cool glow under the load
    const dive = glowSprite(glow, PLASMA_EDGE, low ? 26 : 34, 0.35); dive.position.set(0, ly - gt.h - 14, 0); car.add(dive);
    carriages.push({ o: car, gt, beacons });
  }
  void sec;
  return {
    group: g,
    update: time => {
      const on = Math.sin(time * 9) > 0 ? 1 : 0.2;
      for (const c of carriages) { c.o.position.x = Track.gantryX(c.gt, time); for (const b of c.beacons) b.material.opacity = on; }
    },
  };
}

/**
 * The Welding Storm: a warship being framed up round the track (hull rings and part plating outside the tube) and
 * the welding arms on the tube wall. Each arm's head turns with its beam; while armed it shows a thin red guide line,
 * while welding a white-blue beam right across the tube and a shower of sparks along it.
 */
export function weldingStorm(track: Track, sec: Section, welds: WeldArm[], mats: HalcyonMaterials, glow: THREE.Texture, rand: () => number, low: boolean): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  // the warship going up round the track: frames every 110 and plating going on
  const ringGeo = new THREE.TorusGeometry(R + 34, 5, 6, 40);
  const n = Math.ceil((sec.s1 - sec.s0 + 200) / 110), rings = new THREE.InstancedMesh(ringGeo, mats.frame, n);
  for (let i = 0; i < n; i++) { const s = sec.s0 - 100 + i * 110; track.toWorld(s, 0, 0, _p); frameQuat(track, s, _q); rings.setMatrixAt(i, _m.compose(_p, _q, _s.set(1, 1, 1))); }
  g.add(rings);
  for (let s = sec.s0 - 60; s < sec.s1 + 60; s += low ? 110 : 55) {
    const a0 = rand() * TAU, span = 0.6 + rand() * 1.1, p = atTrack(track, s); g.add(p);
    p.add(new THREE.Mesh(sector(R + 36, R + 44, a0, a0 + span, 56), rand() < 0.6 ? mats.primer : mats.hull));
  }
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); beamGeo.translate(0, 0.5, 0);
  const L = 2 * R - 4;
  const arms: { w: WeldArm; head: THREE.Group; core: THREE.Mesh; halo: THREE.Mesh; guide: THREE.Mesh; sparks: THREE.Points; tip: THREE.Sprite }[] = [];
  const N = low ? 16 : 32;
  const seeds = Array.from({ length: N }, () => [rand(), rand() - 0.5, rand() - 0.5, rand() - 0.5]);
  const haloMat = mats.beam.clone(); haloMat.opacity = 0.28; haloMat.color.set(0x7ab8ff);
  for (const w of welds) {
    const a = atTrack(track, w.s); g.add(a);
    const [mx, my] = track.weldMount(w), ca = Math.cos(w.angle), sa = Math.sin(w.angle);
    // the arm: a base out on the hull ring and a boom in to the head at the tube wall
    const base = box(26, 18, 26, mats.dark, ca * (R + 46), sa * (R + 46), 0); base.rotation.z = w.angle; a.add(base);
    const boom = box(40, 8, 8, mats.hazard, ca * (R + 24), sa * (R + 24), 0); boom.rotation.z = w.angle; a.add(boom);
    const head = new THREE.Group(); head.position.set(mx, my, 0); a.add(head);
    head.add(box(9, 14, 9, mats.frame, 0, 2, 0));
    const core = new THREE.Mesh(beamGeo, mats.beam); core.scale.set(1.3, L, 1.3); core.position.y = 6; head.add(core);
    const halo = new THREE.Mesh(beamGeo, haloMat); halo.scale.set(4.2, L, 4.2); halo.position.y = 6; head.add(halo);
    const guide = new THREE.Mesh(beamGeo, mats.guide.clone()); guide.scale.set(0.45, L, 0.45); guide.position.y = 6; head.add(guide);
    const tip = glowSprite(glow, ARC, 26, 1); tip.position.y = 8; head.add(tip);
    const sparks = points(new Array(N * 3).fill(0), SPARK, 3.2, glow, 1); head.add(sparks);
    arms.push({ w, head, core, halo, guide, sparks, tip });
  }
  return {
    group: g,
    update: time => {
      for (const a of arms) {
        a.head.rotation.z = Track.weldAim(a.w, time) - Math.PI / 2;
        const st = Track.pulseState(a.w.pulse, time), arm = st.charge > 0;
        a.core.visible = a.halo.visible = a.sparks.visible = st.on;
        a.guide.visible = arm && !st.on; if (arm) (a.guide.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.5 * st.charge * (Math.sin(time * blink(40)) > 0 ? 1 : 0.4);
        a.tip.visible = st.on || arm; a.tip.scale.setScalar(st.on ? 30 + Math.sin(time * 50) * 6 : 10 + st.charge * 14);
        if (st.on) {
          const p = a.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
          seeds.forEach(([u, vx, vy, vz], i) => { const age = (time * 2.2 + u * 7) % 1, along = 8 + ((u * 13.7 + Math.floor(time * 2.2 + u * 7) * 0.37) % 1) * L; p.setXYZ(i, vx * 70 * age, along + vy * 40 * age, vz * 70 * age); });
          p.needsUpdate = true;
        }
      }
    },
  };
}

/**
 * Engine Test Row: newly built engines on test stands in the tube, firing down the track in sequence. Each nozzle
 * warms (glowing brighter) as it charges; when it fires, a white-hot core and a blue edge band (the part that carries
 * you) run out down its lane, the front reaching the end in PLASMA.ignite seconds.
 */
export function engineRow(track: Track, sec: Section, engines: TestEngine[], mats: HalcyonMaterials, glow: THREE.Texture, low: boolean): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, step = low ? 26 : 18;
  const bodyGeo = new THREE.CylinderGeometry(12, 12, 46, 18); bodyGeo.rotateX(Math.PI / 2); bodyGeo.translate(0, 0, 23);
  const bellGeo = new THREE.CylinderGeometry(13, 9, 12, 18, 1, true); bellGeo.rotateX(Math.PI / 2); bellGeo.translate(0, 0, -4);
  const coreGeo = new THREE.CylinderGeometry(PLASMA.core * 0.9, PLASMA.core * 0.9, 1, 14, 1, true); coreGeo.rotateX(Math.PI / 2);
  const edgeGeo = new THREE.CylinderGeometry(PLASMA.core + PLASMA.edge, PLASMA.core + PLASMA.edge, 1, 20, 1, true); edgeGeo.rotateX(Math.PI / 2);
  const coreMat = mats.core.clone(), edgeMat = mats.edge.clone();
  const lanes: { e: TestEngine; core: THREE.InstancedMesh; edge: THREE.InstancedMesh; nozzle: THREE.Sprite; n: number }[] = [];
  for (const e of engines) {
    const a = atTrack(track, e.s, e.x, e.y); g.add(a);
    a.add(new THREE.Mesh(bodyGeo, mats.hull), new THREE.Mesh(bellGeo, mats.dark));
    a.add(box(25, 2.2, 6, mats.livery, 0, 0, 30));
    // the test stand: struts from the engine out to the tube wall
    const r = Math.hypot(e.x, e.y), ux = e.x / r, uy = e.y / r, out = R + 16 - r;
    for (const z of [10, 36]) { const st = box(5, out, 5, mats.hazard, ux * (out / 2), uy * (out / 2), z); st.rotation.z = Math.atan2(uy, ux) - Math.PI / 2; a.add(st); }
    const nozzle = glowSprite(glow, PLASMA_HOT, 20, 0); nozzle.position.z = -6; a.add(nozzle);
    const n = Math.ceil(e.len / step), core = new THREE.InstancedMesh(coreGeo, coreMat, n), edge = new THREE.InstancedMesh(edgeGeo, edgeMat, n);
    for (let i = 0; i < n; i++) {
      const s = e.s + (i + 0.5) * step; track.toWorld(s, e.x, e.y, _p); frameQuat(track, s, _q);
      const flare = 1 + Math.min(1, i / 4) * 0.12;
      core.setMatrixAt(i, _m.compose(_p, _q, _s.set(flare, flare, step + 0.5))); edge.setMatrixAt(i, _m.compose(_p, _q, _s.set(1, 1, step + 0.5)));
    }
    core.count = edge.count = 0; core.frustumCulled = edge.frustumCulled = false; g.add(core, edge);
    lanes.push({ e, core, edge, nozzle, n });
  }
  void sec;
  return {
    group: g,
    update: time => {
      coreMat.opacity = 0.5 + 0.15 * Math.sin(time * 37); edgeMat.opacity = 0.13 + 0.05 * Math.sin(time * 11);
      for (const l of lanes) {
        const st = Track.pulseState(l.e.pulse, time);
        const reach = st.on ? l.e.len * Math.min(1, st.u / PLASMA.ignite) : 0, k = Math.min(l.n, Math.ceil(reach / step));
        l.core.count = l.edge.count = k;
        l.nozzle.material.opacity = st.on ? 1 : st.charge * 0.9; l.nozzle.scale.setScalar(st.on ? 60 : 14 + st.charge * 30);
        l.nozzle.material.color.set(st.on ? PLASMA_HOT : 0xff8a3a);
      }
    },
  };
}

/** The construction tunnel before the launch dock: an octagonal bore half plated, scaffold rings, work lights, amber beacons at its mouths. */
export function constructionTunnel(track: Track, sec: Section, mats: HalcyonMaterials, glow: THREE.Texture, rand: () => number, low: boolean,
  plating?: THREE.MeshStandardMaterial): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, step = 24, n = Math.ceil((sec.s1 - sec.s0) / step);
  const side = 2 * (R + 10) * Math.tan(Math.PI / 8) + 1;
  // `plating`: the yard's finished hull plating (the fork walls', render/textures.ts plateTextures) on the plated panels;
  // the rest stay in red primer
  const unit = new THREE.BoxGeometry(1, 1, 1), walls = new THREE.InstancedMesh(unit, plating ?? mats.hull, n * 8), bare = new THREE.InstancedMesh(unit, mats.primer, n * 8);
  let kw = 0, kb = 0; const lights: number[] = [];
  for (let i = 0; i < n; i++) {
    const s = sec.s0 + (i + 0.5) * step; frameQuat(track, s, _q);
    for (let j = 0; j < 8; j++) {
      const a = (j + 0.5) / 8 * TAU, rr = R + 12;
      if (rand() < 0.08) continue; // open: the yard shows through
      track.toWorld(s, Math.cos(a) * rr, Math.sin(a) * rr, _p);
      // the panel's local Y points out from the tube's centre, so its broad face (u across, v along) looks in
      _q2.copy(_q).multiply(new THREE.Quaternion().setFromAxisAngle(Z, a - Math.PI / 2));
      const primer = rand() < 0.3;
      (primer ? bare : walls).setMatrixAt(primer ? kb++ : kw++, _m.compose(_p, _q2, _s.set(side, 4, step + 1)));
      if (i % 2 === 0 && j % 2 === 0) { const la = j / 8 * TAU; track.toWorld(s, Math.cos(la) * (R + 6), Math.sin(la) * (R + 6), _p); lights.push(_p.x, _p.y, _p.z); }
    }
  }
  walls.count = kw; bare.count = kb; g.add(walls, bare);
  g.add(points(lights, WORK, 8, glow, 0.9));
  const ring = new THREE.TorusGeometry(R + 6, 2.5, 6, 40);
  for (let s = sec.s0 + 40; s < sec.s1; s += 96) { const a = atTrack(track, s); a.add(new THREE.Mesh(ring, mats.hazard)); g.add(a); }
  const beacons: THREE.Sprite[] = [];
  for (const s of [sec.s0, sec.s1]) {
    const a = atTrack(track, s); g.add(a);
    a.add(new THREE.Mesh(new THREE.TorusGeometry(R + 10, 5, 6, 40), mats.hazard));
    for (let j = 0; j < (low ? 4 : 8); j++) { const t = j / (low ? 4 : 8) * TAU, b = glowSprite(glow, WORK, 22, 1); b.position.set(Math.cos(t) * (R + 10), Math.sin(t) * (R + 10), 3); a.add(b); beacons.push(b); }
  }
  return { group: g, update: time => beacons.forEach((b, i) => { b.material.opacity = Math.sin(time * 6 + i * 0.8) > 0 ? 1 : 0.15; }) };
}

/**
 * The Launch Corridor: a finished warship over the last stretch of the lap, leaving its dock. Its belly is the
 * corridor's ceiling and the hazard-striped clamps either side are its walls, both exactly where the race has them.
 * Gantry arms hold its flanks while it is open and swing clear as it closes; its engines light in the closing stage
 * and burn white as it lifts away. The corridor's lights go amber (open), flashing red (closing), red (shut) and
 * white (lift); the frame of the final checkpoint under the bow is green while you can still beat the launch.
 */
export function launchCorridor(track: Track, l: Launch, mats: HalcyonMaterials, glow: THREE.Texture, rand: () => number, low: boolean,
  plating?: THREE.MeshStandardMaterial): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, step = 30, HW = R * 3.2, HH = 240;
  const sA = l.s0 - 60, sB = l.s1 + 240, n = Math.ceil((sB - sA) / step);
  const segs: (Frame & { s: number; deck: number; dw: number })[] = [];
  for (let i = 0; i < n; i++) { const s = sA + (i + 0.5) * step; segs.push({ ...frameAt(track, s), s, deck: 50 + (rand() < 0.15 ? 160 + rand() * 120 : rand() * 50), dw: 0.4 + rand() * 0.25 }); }
  const unit = new THREE.BoxGeometry(1, 1, 1);
  // `plating`: the belly you fly under in the yard's hull plating (render/textures.ts plateTextures), three tiles across
  // its width so the plates keep their size
  const hull = new THREE.InstancedMesh(unit, plating ? wallVariant(plating, 3) : mats.hull, n), deck = new THREE.InstancedMesh(unit, mats.hull, n), stripe = new THREE.InstancedMesh(unit, mats.livery, n * 2);
  const belly = new THREE.InstancedMesh(unit, mats.signal, n * 4), clamps = new THREE.InstancedMesh(unit, mats.hazard, n * 2), clampLights = new THREE.InstancedMesh(unit, mats.signal, n * 2);
  for (const m of [hull, deck, stripe, belly, clamps, clampLights]) { m.frustumCulled = false; g.add(m); }
  // where the belly is at s: the race's ceiling (ramped in over the first 140 like the race's), the stern raked up behind
  // the dock and the bow raked up past the checkpoint, plus the visual lift (it climbs on away once the race lets it go)
  const ceilAt = (s: number, st: LaunchState) => {
    const d = s - l.s0, k = Math.max(0, Math.min(1, d / 140));
    let y = (1.3 + (st.ceil - 1.3) * k) * R;
    if (d < 0) y += -d * 0.9;
    if (s > l.s1) { const b = (s - l.s1) / 240; y += b * 120 + b * b * 200; }
    return y + extra(st);
  };
  const extra = (st: LaunchState) => {
    if (st.stage === 'lift') { const f = (st.u - LAUNCH.open - LAUNCH.close - LAUNCH.shut) / LAUNCH.lift; return f * f * f * 1400; }
    if (st.stage === 'open' && st.u < 1.4) return (1 - st.u / 1.4) ** 2 * 1100; // the next hull rolls in from above
    return 0;
  };
  const halfAt = (s: number, st: LaunchState) => { const k = Math.max(0, Math.min(1, (s - l.s0) / 140)); return (1.3 + (st.half - 1.3) * k) * R; };
  // the stern: engine bells that light as it closes
  const stern = atTrack(track, sA); g.add(stern);
  const sternBody = new THREE.Group(); stern.add(sternBody);
  const bellGeo = new THREE.CylinderGeometry(34, 26, 40, 18, 1, true); bellGeo.rotateX(Math.PI / 2);
  const flames: THREE.Sprite[] = [];
  for (const [x, y] of [[-110, 50], [110, 50], [-40, 120], [40, 120], [-110, 190], [110, 190]]) {
    const b = new THREE.Mesh(bellGeo, mats.dark); b.position.set(x, y, 24); sternBody.add(b);
    const f = glowSprite(glow, 0x8ad8ff, 120, 0); f.position.set(x, y, 50); sternBody.add(f); flames.push(f);
  }
  // the bow: a raked prow past the checkpoint
  const bow = atTrack(track, sB); g.add(bow);
  const bowBody = new THREE.Group(); bow.add(bowBody);
  const prow = new THREE.Mesh(new THREE.ConeGeometry(HW * 0.55, 420, 4), mats.hull); prow.rotation.set(-Math.PI / 2, Math.PI / 4, 0); prow.scale.set(1, 1, 0.55); prow.position.set(0, HH * 0.5, -200); bowBody.add(prow);
  // the gantries along the dock: towers outside the clamps, arms that hold the hull's flanks and swing clear
  const arms: { pivot: THREE.Group; side: number }[] = [];
  for (let s = l.s0 + 140; s < l.s1 - 60; s += 380) {
    const a = atTrack(track, s); g.add(a);
    for (const side of [-1, 1]) {
      const tx = side * (HW / 2 + 70);
      a.add(box(18, 640, 18, mats.frame, tx, 200, 0));
      const lt = glowSprite(glow, WORK, 26, 0.9); lt.position.set(tx, 520, 0); a.add(lt);
      const pivot = new THREE.Group(); pivot.position.set(tx, R * LAUNCH.high + HH / 2, 0); a.add(pivot);
      pivot.add(box(70, 12, 14, mats.hazard, -side * 35, 0, 0));
      arms.push({ pivot, side });
    }
  }
  // the final checkpoint: a frame of lights round the corridor's mouth under the bow, and the sign on the belly
  const gate = atTrack(track, l.s1); g.add(gate);
  const frameLights: THREE.Sprite[] = [];
  for (let j = 0; j < (low ? 18 : 30); j++) { const sp = glowSprite(glow, GO, 14, 1); gate.add(sp); frameLights.push(sp); }
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d')!;
  x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 256); x.strokeStyle = '#ffb040'; x.lineWidth = 10; x.strokeRect(12, 12, 1000, 232);
  x.font = '900 104px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = '#ffb040'; x.shadowBlur = 20; x.fillStyle = '#ffd890';
  x.fillText('FINAL CHECKPOINT', 512, 104, 940); x.font = '800 54px system-ui, sans-serif'; x.shadowBlur = 0; x.fillStyle = '#fff'; x.fillText('CLEAR BEFORE LAUNCH', 512, 196, 900);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(150, 37.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  sign.rotation.x = Math.PI / 2; gate.add(sign); // facing down; seen from under it, its top edge is the near one
  const sc = new THREE.Color();
  return {
    group: g,
    update: time => {
      const st = Track.launchState(l, time);
      // the lights' colour by stage
      if (st.stage === 'open') sc.set(signal('go', WORK));
      else if (st.stage === 'closing') sc.set(Math.sin(time * blink(14)) > 0 ? signal('warn', WARN) : 0x401008);
      else if (st.stage === 'shut') sc.set(signal('stop', WARN));
      else sc.set(0xe8f4ff);
      mats.signal.color.copy(sc);
      let kc = 0, kb = 0;
      segs.forEach((f, i) => {
        const y = ceilAt(f.s, st);
        hull.setMatrixAt(i, _m.compose(place(f, 0, y + HH / 2, _p), f.q, _s.set(HW, HH, step + 1)));
        deck.setMatrixAt(i, _m.compose(place(f, 0, y + HH + f.deck / 2, _p), f.q, _s.set(HW * f.dw, f.deck, step + 1)));
        for (const sd of [-1, 1]) stripe.setMatrixAt(kb++, _m.compose(place(f, sd * (HW / 2 + 0.6), y + HH * 0.35, _p), f.q, _s.set(1.5, 14, step + 1)));
        [-0.55, -0.2, 0.2, 0.55].forEach((lx, j) => belly.setMatrixAt(i * 4 + j, _m.compose(place(f, lx * R * 1.2, y - 0.6, _p), f.q, _s.set(4, 1, i % 2 ? 0.01 : step * 0.5))));
        if (f.s >= l.s0 && f.s <= l.s1) {
          const h = halfAt(f.s, st), yb = -R - 60;
          for (const sd of [-1, 1]) {
            clamps.setMatrixAt(kc, _m.compose(place(f, sd * (h + 7), (yb + y) / 2, _p), f.q, _s.set(14, y - yb, step + 1)));
            clampLights.setMatrixAt(kc++, _m.compose(place(f, sd * (h + 0.5), y - 6, _p), f.q, _s.set(1, 3, i % 2 ? 0.01 : step * 0.6)));
          }
        }
      });
      clamps.count = clampLights.count = kc; stripe.count = kb;
      for (const m of [hull, deck, stripe, belly, clamps, clampLights]) m.instanceMatrix.needsUpdate = true;
      // stern, bow and the sign ride with the hull
      sternBody.position.y = ceilAt(sA, st);
      bowBody.position.y = ceilAt(sB, st);
      const yb = ceilAt(l.s1, st); sign.position.set(0, yb - 0.8, 0);
      // the engines: dark while open, lighting as it closes, white-hot as it lifts
      const burn = st.stage === 'open' ? 0 : st.stage === 'closing' ? (st.u - LAUNCH.open) / LAUNCH.close * 0.6 : st.stage === 'shut' ? 0.7 + 0.1 * Math.sin(time * 30) : 1;
      for (const fl of flames) { fl.material.opacity = burn; fl.scale.setScalar(80 + burn * 260); }
      // the gantry arms: holding the hull while open, swinging clear as it closes
      const e = st.stage === 'open' ? 0 : st.stage === 'closing' ? Math.min(1, (st.u - LAUNCH.open) / (LAUNCH.close * 0.6)) : 1;
      for (const a of arms) a.pivot.rotation.z = -a.side * Math.PI / 2 * e;
      // the checkpoint frame: green while it can still be beaten
      const live = st.stage !== 'lift' && st.ceil >= LAUNCH.beat, h = halfAt(l.s1, st), top = Math.min(yb, R * 1.3), bot = -R * 0.9, m = frameLights.length;
      const per = (2 * h + 2 * (top - bot)), col = live ? signal('go', GO) : signal('stop', WARN);
      frameLights.forEach((sp, j) => {
        let d = j / m * per, px: number, py: number;
        if (d < 2 * h) { px = -h + d; py = top - 3; } else if ((d -= 2 * h) < top - bot) { px = h; py = top - d; } else if ((d -= top - bot) < 2 * h) { px = h - d; py = bot; } else { d -= 2 * h; px = -h; py = bot + d; }
        sp.position.set(px, py, 0); sp.material.color.set(col); sp.material.opacity = live ? 0.95 : (Math.sin(time * blink(14)) > 0 ? 0.9 : 0.2);
      });
    },
  };
}
