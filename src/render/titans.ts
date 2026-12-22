import * as THREE from 'three';
import { panelSizes } from './surfaceDetail';
import { STRIPES, fragmentGeometry } from './fragments';
import { clearProxy, pushClear, pushClearShortest } from './clearance';
import { brokenHalf, namedRand } from './capitalScene';
import type { Quality } from '../core/save';
import type { Track, Section, TitanPlacement, Barrel } from '../game/track';
import { hallMaterial, hazardTexture, plateMaterial, windowTexture } from './textures';

/*
 * Colossal wrecks for Titan's Fall. Everything here is set dressing outside the racing tube, with one exception:
 * the Gun Deck barrels, which are drawn exactly where Track.generateBarrels put their collision spheres.
 * Rule of thumb: nothing visual may cross the tube unless it also collides.
 */

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _t = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const _q2 = new THREE.Quaternion(), _qz90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
/** the preset's say in a wall's textures: `plain` (Low: no bump maps), `hi` (High, Ultra: twice the resolution) */
export interface WallDetail { plain: boolean; hi: boolean }

/** Rotation whose local X/Y/Z follow the track's right/up/backward vectors at s. */
export function frameQuat(track: Track, s: number, out: THREE.Quaternion) {
  track.rightAt(s, _r); track.upAt(s, _u); track.tangentAt(s, _t).negate();
  _m.makeBasis(_r, _u, _t); return out.setFromRotationMatrix(_m);
}

export interface WreckMaterials { hull: THREE.MeshStandardMaterial; plate: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; burn: THREE.MeshBasicMaterial }

export function wreckMaterials(seed: number, env: THREE.Texture | null): WreckMaterials {
  const { map, emissive } = windowTexture(seed, '#24262c', true);
  map.repeat.set(10, 3); emissive.repeat.set(10, 3);
  const out = {
    hull: new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.4, roughness: 0.62, metalness: 0.55, envMap: env, envMapIntensity: 0.45 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x55565c, roughness: 0.5, metalness: 0.7, flatShading: true, envMap: env, envMapIntensity: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b2c31, roughness: 0.45, metalness: 0.8, envMap: env, envMapIntensity: 0.7 }),
    burn: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
  };
  panelSizes([[out.hull, 5], [out.plate, 2.5], [out.dark, 2]]);
  return out;
}

const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m;
};

/**
 * One half of a titan broken in two, from the capital-ship registry, twelve years dead: the broken end at x = 0 and the
 * hull running along +X to its bow or its engines (brokenHalf's frame). A named wreck is the same hull wherever she
 * appears (namedRand). No drifting fragments: the track keeps its own debris clear of the tube.
 */
function wreckHalf(t: TitanPlacement, end: 'bow' | 'engines', glow: THREE.Texture, quality: Quality): THREE.Group {
  const g = brokenHalf(t.def.hull ?? 'coalition.battleship', end, {
    glow, rand: namedRand(t.def.name), quality, length: t.def.length, state: 'wrecked', fragments: false, salvaged: t.def.salvaged ?? true,
  }).group;
  clearProxy(g);
  return g;
}

/** Small debris (outside the tube) drifting around a wreck, in the track frame at s. */
function wreckDebris(track: Track, s: number, spread: number, count: number, mats: WreckMaterials, rand: () => number): THREE.InstancedMesh {
  // the titan's own plating: lengths of hull and bent plates with the fleet's white band (Coalition titans), never rock
  const R = track.def.radius, mat = (mats.plate as THREE.MeshStandardMaterial).clone(); mat.vertexColors = true;
  const mesh = new THREE.InstancedMesh(fragmentGeometry(['section', 'slab', 'plate'][count % 3] as 'section', STRIPES.coalition, count, 'field'), mat, count);
  for (let i = 0; i < count; i++) {
    let x = 0, y = 0;
    do { x = (rand() - 0.5) * spread; y = (rand() - 0.5) * spread * 0.6; } while (Math.hypot(x, y) < R + 10);
    const ds = (rand() - 0.5) * 300;
    track.toWorld(s + ds, x, y, _p);
    _q.setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6)); const k = 1 + rand() * 6; _s.set(k * (0.6 + rand()), k * 0.5, k * (0.6 + rand()));
    mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  return mesh;
}

/** A titan broken in two, with the track flying through the gap between the halves (beside the line: medium at most). */
export function splitTitan(track: Track, t: TitanPlacement, mats: WreckMaterials, glow: THREE.Texture, rand: () => number, quality: Quality): THREE.Group {
  const g = new THREE.Group(), R = track.def.radius, gap = R + 30, q: Quality = quality === 'ultra' ? 'high' : quality === 'high' ? 'medium' : quality;
  // own vectors: the placement below reuses the module scratch vectors
  const right = track.rightAt(t.s, new THREE.Vector3()), up = track.upAt(t.s, new THREE.Vector3()), centre = track.pointAt(t.s, new THREE.Vector3());
  for (const side of [-1, 1]) {
    const h = wreckHalf(t, side > 0 ? 'bow' : 'engines', glow, q);
    // local X runs away from the track, sideways; Y up; Z completes a right-handed frame
    const X = _a.copy(right).multiplyScalar(side), Y = up, Z = _b.crossVectors(X, Y).normalize();
    _m.makeBasis(X, Y, Z); h.quaternion.setFromRotationMatrix(_m);
    // a little twist and drift, pivoting at the broken end (kept small so the halves stay clear of the tube)
    h.quaternion.multiply(_q.setFromEuler(new THREE.Euler((rand() - 0.5) * 0.25, (rand() - 0.5) * 0.12, (rand() - 0.5) * 0.08)));
    h.position.copy(centre).addScaledVector(right, side * gap);
    g.add(h);
    pushClear(track, h, right.clone().multiplyScalar(side), 10); // (the twist must not bring a corner into the tube, nor the track's next bend)
  }
  g.add(wreckDebris(track, t.s, gap * 2 + 220, 160, mats, rand));
  return g;
}

/** A broken titan far off the track: pure backdrop (the low-detail hull). */
export function distantTitan(track: Track, t: TitanPlacement, glow: THREE.Texture, rand: () => number): THREE.Group {
  const g = new THREE.Group(), gap = t.def.length * 0.12;
  track.rightAt(t.s, _r); track.pointAt(t.s, _p);
  g.position.copy(_p).addScaledVector(_r, (t.def.side ?? 1) * (t.def.offset ?? 1000)).add(_a.set(0, 120 + rand() * 260, 0));
  g.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
  for (const side of [-1, 1]) {
    const h = wreckHalf(t, side > 0 ? 'bow' : 'engines', glow, 'low');
    h.rotation.y = side > 0 ? 0 : Math.PI; h.position.x = side * gap / 2;
    h.rotateZ((rand() - 0.5) * 0.3); h.rotateX((rand() - 0.5) * 0.4);
    g.add(h);
  }
  // a random heading can swing 1,300 units of hull back across the track, and one on the inside of the lap has the
  // infield's track beyond it: move it the shortest way clear, further out, up, out and up, or down
  const out = _a.copy(_r).multiplyScalar(t.def.side ?? 1).setY(0).normalize();
  pushClearShortest(track, g, [out.clone(), new THREE.Vector3(0, 1, 0), out.clone().setY(1).normalize(), new THREE.Vector3(0, -1, 0)]);
  return g;
}

/**
 * Gun Deck: a battleship's flank runs alongside the track (outside of the turn) and its cannon barrels
 * lie across the tube. Barrels are drawn from the same data the collision uses.
 */
export function gunDeck(track: Track, sec: Section, barrels: Barrel[], mats: WreckMaterials, glow: THREE.Texture, rand: () => number, look: WallDetail = { plain: false, hi: false }): THREE.Group {
  const g = new THREE.Group(), R = track.def.radius, mid = (sec.s0 + sec.s1) / 2, side = -track.innerSign(mid);
  const inner = R + 28, thick = 120, H = 170, step = 24;
  const n = Math.ceil((sec.s1 - sec.s0 + 240) / step);
  // the battleship's side, plated (render/textures.ts plateTextures): scorched and holed, a few cabins still lit, the
  // amber deck lights along it; each slab a quarter turn about the track so its plated face looks across the tube
  const plating = plateMaterial({ seed: 41, windows: 0.08, winColors: ['#ffb070', '#ff6a5a'], trim: '#ffb040', scorch: 30, glow: '#1a1208', tears: 3, ember: '#ff7a2a' },
    { color: 0x8a8e98, glow: 1.2, env: mats.hull.envMap, plain: look.plain, hi: look.hi, across: 2 });
  const hull = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), plating, n * 2);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = sec.s0 - 120 + i * step; frameQuat(track, s, _q); _q2.copy(_q).multiply(_qz90);
    track.toWorld(s, side * (inner + thick / 2), 0, _p); hull.setMatrixAt(k++, _m.compose(_p, _q2, _s.set(H, thick, step + 1)));
    track.toWorld(s, side * (inner + thick * 0.62), H / 2 + 12, _p); hull.setMatrixAt(k++, _m.compose(_p, _q2, _s.set(24, thick * 0.7, step + 1)));
  }
  g.add(hull);
  // hazard-striped deck edge
  const haz = hazardTexture(); haz.repeat.set(1, 1);
  const edgeMat = new THREE.MeshStandardMaterial({ map: haz, roughness: 0.6, metalness: 0.3, emissive: 0x332200, emissiveMap: haz });
  const edge = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), edgeMat, n);
  for (let i = 0; i < n; i++) { const s = sec.s0 - 120 + i * step; frameQuat(track, s, _q); track.toWorld(s, side * (inner + 2), H / 2 - 2, _p); edge.setMatrixAt(i, _m.compose(_p, _q, _s.set(6, 4, step + 1))); }
  g.add(edge);
  // deck running lights along the hull face
  const lp: number[] = [];
  for (let s = sec.s0 - 100; s < sec.s1 + 100; s += 9) for (const y of [-60, -20, 20]) { track.toWorld(s, side * (inner - 0.5), y, _p); lp.push(_p.x, _p.y, _p.z); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  g.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffb040, size: 2.6, map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  // barrels: turret housing on the hull face, barrel across the tube, muzzle just past the far wall
  const barrelGeo = new THREE.CylinderGeometry(1, 1, 1, 14), ringGeo = new THREE.TorusGeometry(1, 0.28, 6, 16);
  for (const b of barrels) {
    const dx = Math.cos(b.angle), dy = Math.sin(b.angle), nx = -Math.sin(b.angle), ny = Math.cos(b.angle);
    const tRoot = (side * (inner + 4) - nx * b.c) / dx, tFar = (-side * (R + 6) - nx * b.c) / dx;
    track.toWorld(b.s, nx * b.c + dx * tRoot, ny * b.c + dy * tRoot, _a);
    track.toWorld(b.s, nx * b.c + dx * tFar, ny * b.c + dy * tFar, _b);
    const len = _a.distanceTo(_b);
    const barrel = new THREE.Mesh(barrelGeo, mats.dark);
    barrel.position.copy(_a).add(_b).multiplyScalar(0.5);
    barrel.quaternion.setFromUnitVectors(_p.set(0, 1, 0), _t.copy(_b).sub(_a).normalize());
    barrel.scale.set(b.radius * 1.05, len, b.radius * 1.05); g.add(barrel);
    // reinforcing bands and the muzzle ring
    for (const f of [0.15, 0.55, 1]) {
      const ring = new THREE.Mesh(ringGeo, f === 1 ? mats.plate : mats.dark); ring.position.copy(_a).lerp(_b, f);
      ring.quaternion.setFromUnitVectors(_p.set(0, 0, 1), _t); ring.scale.setScalar(b.radius * (f === 1 ? 1.5 : 1.25)); g.add(ring);
    }
    const muzzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff8a30, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
    muzzle.position.copy(_b); muzzle.scale.setScalar(b.radius * 6); g.add(muzzle);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(24 + rand() * 6, 20 + rand() * 6, 28 + rand() * 8), mats.plate);
    track.toWorld(b.s, side * (inner + 10), ny * b.c + dy * tRoot, housing.position); frameQuat(track, b.s, housing.quaternion); g.add(housing);
  }
  return g;
}

/** Hangar Bay: the tunnel section becomes a carrier's flight deck, seen from inside and out. */
export function hangar(track: Track, sec: Section, mats: WreckMaterials, glow: THREE.Texture, rand: () => number, look: WallDetail = { plain: false, hi: false }): THREE.Group {
  const g = new THREE.Group(), R = track.def.radius, step = 22, n = Math.ceil((sec.s1 - sec.s0) / step);
  // inner walls (same footprint as the classic tunnel): the carrier's hangar deck, twelve years dark (render/textures.ts
  // hallTextures) - bulkhead frames, panels, conduits, hatches, the runway blue down the edges, a few lamps still on.
  // Every wall is the same slab turned about the track (the side walls a quarter turn), so all four show the same face.
  const wallMat = hallMaterial({ seed: 31, trim: '#5ab4ff', lamp: '#fff0d0', glow: '#0c1016', status: ['#ff5a3a', '#5ab4ff'], scorch: 14, tears: 2, ember: '#ff7a2a', stencil: '#e0d090', lampsOn: 0.6 },
    { color: 0x9aa0ac, glow: 1.15, env: mats.hull.envMap, plain: look.plain, hi: look.hi });
  const wall = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wallMat, n * 4);
  const W = R * 2 + 16; let k = 0;
  for (let i = 0; i < n; i++) {
    const s = sec.s0 + i * step; frameQuat(track, s, _q); _q2.copy(_q).multiply(_qz90);
    for (const [x, y, side] of [[0, R + 8, 0], [0, -R - 8, 0], [R + 8, 0, 1], [-R - 8, 0, 1]]) {
      track.toWorld(s, x, y, _p); wall.setMatrixAt(k++, _m.compose(_p, side ? _q2 : _q, _s.set(W, 4, step + 1)));
    }
  }
  g.add(wall);
  // carrier body outside the walls: slabs above, below and to the sides, overhanging both bay mouths, in the dead
  // carrier's scorched plating
  const outerMat = plateMaterial({ seed: 43, windows: 0.05, winColors: ['#ffb070'], trim: '#5ab4ff', scorch: 34, glow: '#120e0a', tears: 3, ember: '#ff7a2a' },
    { color: 0x7e828c, glow: 1.0, env: mats.hull.envMap, plain: look.plain, hi: false, across: 2 });
  const outer = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), outerMat, (n + 6) * 4);
  k = 0;
  for (let i = -3; i < n + 3; i++) {
    const s = sec.s0 + i * step; frameQuat(track, s, _q); _q2.copy(_q).multiply(_qz90);
    for (const [x, y, w, h, side] of [[0, R + 50, W + 200, 76, 0], [0, -R - 40, W + 200, 56, 0], [R + 66, 0, W, 112, 1], [-R - 66, 0, W, 112, 1]]) {
      track.toWorld(s, x, y, _p); outer.setMatrixAt(k++, _m.compose(_p, side ? _q2 : _q, _s.set(w, h, step + 1)));
    }
  }
  g.add(outer);
  // island tower on the flight deck
  const mid = (sec.s0 + sec.s1) / 2, island = new THREE.Group(); frameQuat(track, mid, island.quaternion);
  track.toWorld(mid, R + 70, R + 88, island.position);
  island.add(box(40, 70, 90, mats.hull, 0, 35, 0), box(30, 30, 60, mats.hull, 0, 85, 0), box(4, 60, 4, mats.dark, 0, 130, 10));
  g.add(island);
  // hazard-striped bay frames
  const haz = hazardTexture(); haz.repeat.set(6, 1);
  const frameMat = new THREE.MeshStandardMaterial({ map: haz, emissiveMap: haz, emissive: 0x2a1c00, roughness: 0.6, metalness: 0.4 });
  const frames = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), frameMat, Math.ceil((sec.s1 - sec.s0) / 48 + 1) * 4);
  k = 0;
  for (let s = sec.s0; s <= sec.s1; s += 48) {
    frameQuat(track, s, _q);
    for (const [x, y, sx, sy] of [[0, R + 5.5, W, 3], [0, -R - 5.5, W, 3], [R + 5.5, 0, 3, W], [-R - 5.5, 0, 3, W]]) {
      track.toWorld(s, x, y, _p); frames.setMatrixAt(k++, _m.compose(_p, _q, _s.set(sx, sy, 5)));
    }
  }
  frames.count = k; g.add(frames);
  // runway lights on the deck, ceiling lamps
  const blue: number[] = [], white: number[] = [];
  for (let s = sec.s0; s < sec.s1; s += 12) {
    for (const x of [-24, -10, 10, 24]) { track.toWorld(s, x, -R - 5.6, _p); ((Math.floor(s / 12) % 2) ? blue : white).push(_p.x, _p.y, _p.z); }
    if (Math.floor(s / 12) % 3 === 0) for (const x of [-R * 0.6, R * 0.6]) { track.toWorld(s, x, R + 5.6, _p); white.push(_p.x, _p.y, _p.z); }
  }
  for (const [pts, color, size] of [[blue, 0x5ab4ff, 3.2], [white, 0xfff0d0, 2.6]] as const) {
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.Points(lg, new THREE.PointsMaterial({ color, size, map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  }
  // parked fighters on the deck, tucked into the corners outside the tube
  const fighters = new THREE.Group(), fBody = new THREE.BoxGeometry(4, 2, 9), fWing = new THREE.BoxGeometry(12, 0.5, 4);
  for (let s = sec.s0 + 30; s < sec.s1 - 20; s += 34 + rand() * 30) for (const sx of [-1, 1]) {
    if (rand() < 0.25) continue;
    const f = new THREE.Group(); f.add(new THREE.Mesh(fBody, mats.plate), new THREE.Mesh(fWing, mats.dark));
    track.toWorld(s, sx * (34 + rand() * 10), -R - 3.6, f.position); frameQuat(track, s, f.quaternion); f.rotateY((rand() - 0.5) * 0.8 + (rand() < 0.2 ? Math.PI : 0));
    fighters.add(f);
  }
  g.add(fighters);
  // bay mouths: blue force-field glow instead of fire
  for (const s of [sec.s0, sec.s1]) {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x4a9aff, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.45 }));
    track.toWorld(s, 0, 0, f.position); f.scale.setScalar(R * 4); g.add(f);
  }
  return g;
}
