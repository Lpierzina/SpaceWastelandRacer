import * as THREE from 'three';
import { panelSizes, rockDetail } from './surfaceDetail';
import { fitOutside } from './clearance';
import { Track, type Belt, type Crusher, type Section } from '../game/track';
import { frameQuat, type WallDetail } from './titans';
import { holoSignTexture, hallMaterial, hazardTexture, plateMaterial, windowTexture } from './textures';
import { comfort, blink, signal } from './comfort';

/*
 * Set pieces for the Ashfall Belt (Track 04) and its circuit cut-scene: the Ore Line's conveyor gallery, the
 * crusher gates, the ash storm, the mass driver, Mining Ring 9 and the belt's rocks. Same rule as titans.ts:
 * nothing solid-looking crosses the racing tube unless it also collides (the conveyor "rails" are only light).
 */

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const Z = new THREE.Vector3(0, 0, 1);
const _q3 = new THREE.Quaternion(), _qz90 = new THREE.Quaternion().setFromAxisAngle(Z, Math.PI / 2);

/** Per-frame animation of a set piece: `time` is race time (so hazards line up with the simulation). */
export type Animator = (time: number, dt: number) => void;
export interface SetPiece { group: THREE.Group; update: Animator }

export const glowSprite = (glow: THREE.Texture, color: number, size: number, opacity = 1, additive = true) => {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
  sp.scale.setScalar(size); return sp;
};
export const box = (w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m;
};
const points = (pos: number[], color: number, size: number, glow: THREE.Texture, opacity = 1) => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: glow, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
};

/** Steel, rust and hazard paint for the mining machinery. */
export interface BeltMaterials {
  steel: THREE.MeshStandardMaterial; rust: THREE.MeshStandardMaterial; hazard: THREE.MeshStandardMaterial; hull: THREE.MeshStandardMaterial; ore: THREE.MeshStandardMaterial;
  /** the preset's say in the gallery walls' textures (render/titans.ts WallDetail) */
  look: WallDetail; env: THREE.Texture | null;
}
export function beltMaterials(env: THREE.Texture | null, look: WallDetail = { plain: false, hi: false }): BeltMaterials {
  const haz = hazardTexture(); haz.repeat.set(4, 1);
  const { map, emissive } = windowTexture(93, '#2c241e', true); map.repeat.set(8, 2); emissive.repeat.set(8, 2);
  const out = {
    steel: new THREE.MeshStandardMaterial({ color: 0x5a5650, roughness: 0.5, metalness: 0.75, envMap: env, envMapIntensity: 0.6 }),
    rust: new THREE.MeshStandardMaterial({ color: 0x6a4630, roughness: 0.8, metalness: 0.45, flatShading: true, envMap: env, envMapIntensity: 0.35 }),
    hazard: new THREE.MeshStandardMaterial({ map: haz, emissiveMap: haz, emissive: 0x2a1a00, roughness: 0.6, metalness: 0.4 }),
    hull: new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.3, roughness: 0.65, metalness: 0.5, envMap: env, envMapIntensity: 0.4 }),
    ore: new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 0.9, metalness: 0.2, flatShading: true }),
    look, env,
  };
  // plates sized for the machinery you fly past, not for the whole ring
  panelSizes([[out.steel, 2.2], [out.rust, 3], [out.hull, 5]]);
  return out;
}

/** A conveyor belt surface: dark rubber with cleats, heaped with ore lumps. Repeats along v. */
export function beltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d')!;
  x.fillStyle = '#1c1814'; x.fillRect(0, 0, 64, 128);
  x.fillStyle = '#3c342a'; for (let y = 0; y < 128; y += 32) x.fillRect(0, y, 64, 4);
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 60; i++) {
    x.fillStyle = ['#6a4a30', '#8a6038', '#4c3a2c', '#a8743c', '#5e5048'][Math.floor(r() * 5)];
    x.beginPath(); x.arc(6 + r() * 52, r() * 128, 2 + r() * 5, 0, 7); x.fill();
  }
  x.fillStyle = '#ffb040'; x.fillRect(0, 0, 3, 128); x.fillRect(61, 0, 3, 128); // glowing edge strips
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/** A flat strip following the track from s0 to s1; `edge(s)` gives its two edges in the cross-section. v runs along s. */
function ribbon(track: Track, s0: number, s1: number, step: number, edge: (s: number) => [number, number, number, number], vScale: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let i = 0;
  for (let s = s0; s <= s1 + 0.01; s += step, i++) {
    const [x0, y0, x1, y1] = edge(s);
    track.toWorld(s, x0, y0, _p); pos.push(_p.x, _p.y, _p.z); track.toWorld(s, x1, y1, _p); pos.push(_p.x, _p.y, _p.z);
    uv.push(0, (s - s0) / vScale, 1, (s - s0) / vScale);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

/**
 * Ore Line: the tunnel becomes a conveyor gallery. Belts heaped with ore run along the floor and ceiling,
 * hazard-striped ribs frame the bore, and conveyor lines carry buckets across it (the buckets are race obstacles,
 * drawn by World; their lines are drawn here as rows of guide lights, with drive housings in the walls).
 */
export function oreLine(track: Track, sec: Section, belts: (Belt & { s: number })[], mats: BeltMaterials, glow: THREE.Texture, rand: () => number): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, step = 22, n = Math.ceil((sec.s1 - sec.s0) / step), W = R * 2 + 16;
  // gallery walls (render/textures.ts hallTextures): a working mine's tunnel - rust-brown panels, sodium lamps, amber
  // hazard hatches, soot - and the heavy rusted structure around them. Every wall is the same slab turned about the
  // track (the side walls a quarter turn), so all four show the same face.
  const wallMat = hallMaterial({ seed: 93, trim: '#ffa040', lamp: '#ffc070', glow: '#140c06', status: ['#ffb040', '#ff5a2a', '#60ff90'], scorch: 26, stencil: '#ffc040', lampsOn: 0.85 },
    { color: 0xc0a890, glow: 1.2, env: mats.env, plain: mats.look.plain, hi: mats.look.hi, bumpScale: 1.5, roughness: 0.7, metalness: 0.45 });
  const wall = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wallMat, n * 4);
  const outerMat = plateMaterial({ seed: 97, windows: 0.04, winColors: ['#ffb060'], trim: '#ffa040', scorch: 40, glow: '#120a04', tears: 2, ember: '#ff7a2a' },
    { color: 0x9a7a62, glow: 1.0, env: mats.env, plain: mats.look.plain, across: 2, roughness: 0.75, metalness: 0.45 });
  const outer = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), outerMat, (n + 4) * 4);
  let k = 0, o = 0;
  for (let i = -2; i < n + 2; i++) {
    const s = sec.s0 + i * step; frameQuat(track, s, _q); _q3.copy(_q).multiply(_qz90);
    if (i >= 0 && i < n) for (const [x, y, side] of [[0, R + 8, 0], [0, -R - 8, 0], [R + 8, 0, 1], [-R - 8, 0, 1]]) {
      track.toWorld(s, x, y, _p); wall.setMatrixAt(k++, _m.compose(_p, side ? _q3 : _q, _s.set(W, 4, step + 1)));
    }
    if (rand() < 0.85) for (const [x, y, w, h, side] of [[0, R + 40, W + 120, 56, 0], [0, -R - 34, W + 90, 44, 0], [R + 52, 0, W + 40, 80, 1], [-R - 52, 0, W + 40, 80, 1]]) {
      track.toWorld(s, x, y, _p); outer.setMatrixAt(o++, _m.compose(_p, side ? _q3 : _q, _s.set(w * (0.8 + rand() * 0.3), h * (0.8 + rand() * 0.4), step + 1)));
    }
  }
  wall.count = k; outer.count = o; g.add(wall, outer);
  // hazard ribs every 44 units
  const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.hazard, Math.ceil((sec.s1 - sec.s0) / 44 + 1) * 4);
  k = 0;
  for (let s = sec.s0; s <= sec.s1; s += 44) {
    frameQuat(track, s, _q);
    for (const [x, y, sx, sy] of [[0, R + 5.5, W, 3], [0, -R - 5.5, W, 3], [R + 5.5, 0, 3, W], [-R - 5.5, 0, 3, W]]) {
      track.toWorld(s, x, y, _p); ribs.setMatrixAt(k++, _m.compose(_p, _q, _s.set(sx, sy, 4)));
    }
  }
  ribs.count = k; g.add(ribs);
  // the belts: floor and ceiling, running opposite ways
  const tex = [beltTexture(), beltTexture()];
  const floor = new THREE.Mesh(ribbon(track, sec.s0, sec.s1, 6, () => [-R * 0.75, -R - 5.2, R * 0.75, -R - 5.2], 40),
    new THREE.MeshStandardMaterial({ map: tex[0], roughness: 0.9, metalness: 0.1, side: THREE.DoubleSide, emissiveMap: tex[0], emissive: 0x332010 }));
  const ceil = new THREE.Mesh(ribbon(track, sec.s0, sec.s1, 6, () => [R * 0.6, R + 5.2, -R * 0.6, R + 5.2], 40),
    new THREE.MeshStandardMaterial({ map: tex[1], roughness: 0.9, metalness: 0.1, side: THREE.DoubleSide, emissiveMap: tex[1], emissive: 0x332010 }));
  g.add(floor, ceil);
  // sodium lamps in the corners
  const lamps: number[] = [];
  for (let s = sec.s0; s < sec.s1; s += 9) for (const [x, y] of [[R + 5, R + 5], [-R - 5, R + 5], [R + 5, -R - 5], [-R - 5, -R - 5]]) { track.toWorld(s, x * 0.98, y * 0.98, _p); lamps.push(_p.x, _p.y, _p.z); }
  g.add(points(lamps, 0xffa850, 3.2, glow));
  // conveyor lines: drive housings in the walls at both ends, guide lights along the line
  const guide: number[] = [], housings = new THREE.Group();
  for (const b of belts) {
    const nx = -Math.sin(b.angle), ny = Math.cos(b.angle), dx = Math.cos(b.angle), dy = Math.sin(b.angle);
    for (let t = -b.halfLen + 6; t <= b.halfLen - 6; t += 5) { track.toWorld(b.s, nx * (b.c + 9) + dx * t, ny * (b.c + 9) + dy * t, _p); guide.push(_p.x, _p.y, _p.z); }
    for (const side of [-1, 1]) {
      const h = new THREE.Group(); track.toWorld(b.s, nx * b.c + dx * side * (b.halfLen + 4), ny * b.c + dy * side * (b.halfLen + 4), h.position);
      h.quaternion.copy(frameQuat(track, b.s, _q)).multiply(_q2.setFromAxisAngle(Z, b.angle));
      h.add(box(16, 24, 18, mats.steel), box(4, 26, 20, mats.hazard, -side * 8, 0, 0));
      const lamp = glowSprite(glow, 0xffb040, 16); lamp.position.set(-side * 9, 14, 0); h.add(lamp);
      housings.add(h);
    }
  }
  g.add(housings, points(guide, 0xffc060, 1.6, glow, 0.7));
  const speed = [0.6, -0.45];
  return { group: g, update: (_t, dt) => { tex[0].offset.y -= dt * speed[0]; tex[1].offset.y -= dt * speed[1]; } };
}

/**
 * Crusher Gates: each crusher is a square housing around the tube with a jaw on either side of a slot.
 * The jaws slam shut on the slot, hold, and open again, on the same cycle as Track.generateCrushers' collision:
 * green lights while open, amber flashing as they close, red while shut. Cyan lights mark the ends of the slot.
 */
export function crusherGates(track: Track, crushers: Crusher[], mats: BeltMaterials, glow: THREE.Texture): SetPiece & { onSlam?: (c: Crusher) => void } {
  const g = new THREE.Group(), R = track.def.radius, H = R + 70, D = 10;
  const jawMat = [mats.steel, mats.steel, mats.rust, mats.rust, mats.hazard, mats.hazard];
  const toothGeo = new THREE.ConeGeometry(2.6, 6, 4);
  type CrusherFx = { c: Crusher; a: THREE.Group; b: THREE.Group; lights: THREE.Sprite[]; flash: THREE.Sprite; shut: boolean; flashT: number };
  const fx: CrusherFx[] = [];
  const out: SetPiece & { onSlam?: (c: Crusher) => void } = { group: g, update: () => {} };
  for (const c of crushers) {
    const root = new THREE.Group(); track.toWorld(c.s, 0, 0, root.position);
    root.quaternion.copy(frameQuat(track, c.s, _q)).multiply(_q2.setFromAxisAngle(Z, c.angle));
    // local frame: X runs along the slot, Y across it (jaw A on +Y, jaw B on -Y), Z back along the track
    const S = R + 16;
    root.add(box(2 * S + 24, 12, 26, mats.steel, 0, S + 6, 0), box(2 * S + 24, 12, 26, mats.steel, 0, -S - 6, 0),
      box(12, 2 * S + 24, 26, mats.steel, S + 6, 0, 0), box(12, 2 * S + 24, 26, mats.steel, -S - 6, 0, 0));
    // sleeves the jaws retract into
    root.add(box(2 * S + 60, 90, 34, mats.rust, 0, S + 60, 0), box(2 * S + 60, 90, 34, mats.rust, 0, -S - 60, 0));
    const jaw = (dir: 1 | -1) => {
      const j = new THREE.Group(), w = 2 * R + 30;
      j.add(box(w, H, D, jawMat, 0, dir * H / 2, 0));
      for (let x = -w / 2 + 5; x < w / 2; x += 9) { const t = new THREE.Mesh(toothGeo, mats.steel); t.position.set(x, -dir * 2.6, 0); if (dir > 0) t.rotation.z = Math.PI; j.add(t); }
      root.add(j); return j;
    };
    const lights: THREE.Sprite[] = [];
    for (const [x, y] of [[S + 6, S + 6], [-S - 6, S + 6], [S + 6, -S - 6], [-S - 6, -S - 6]]) { const l = glowSprite(glow, 0x40ff80, 34); l.position.set(x, y, 14); root.add(l); lights.push(l); }
    const end = Math.sqrt(Math.max(0, R * R - c.c * c.c));
    for (const x of [-end, end]) { const m = glowSprite(glow, 0x7ff8ff, 22); m.position.set(x, c.c, 4); root.add(m); }
    const flash = glowSprite(glow, 0xffd0a0, 140, 0); flash.position.set(0, c.c, 0); root.add(flash);
    g.add(root);
    fx.push({ c, a: jaw(1), b: jaw(-1), lights, flash, shut: false, flashT: 0 });
  }
  out.update = (time, dt) => {
    for (const f of fx) {
      const { c } = f, st = Track.pulseState(c.pulse, time), p = c.pulse;
      // how open the jaws are: 0 = shut on the slot, 1 = retracted past the tube wall
      let open = 1;
      if (st.on) open = 0;
      else if (st.u < p.on + 0.4) open = (st.u - p.on) / 0.4;
      else if (st.charge > 0) open = 1 - st.charge * st.charge; // they accelerate into the slam
      const reach = R + 12;
      f.a.position.y = c.c + c.gap + (reach - c.c - c.gap) * open;
      f.b.position.y = c.c - c.gap + (-reach - c.c + c.gap) * open;
      const col = st.on ? signal('stop', 0xff3020) : st.charge > 0 ? (Math.sin(time * blink(30)) > 0 ? signal('warn', 0xffb020) : 0x402000) : signal('go', 0x40ff80);
      for (const l of f.lights) { l.material.color.setHex(col); l.scale.setScalar(st.on ? 44 : 34); }
      if (st.on && !f.shut) { f.flashT = 1; out.onSlam?.(c); }
      f.shut = st.on;
      f.flashT = Math.max(0, f.flashT - dt * 3.5);
      f.flash.material.opacity = f.flashT * comfort.flash; f.flash.scale.setScalar(140 + (1 - f.flashT) * 120);
    }
  };
  return out;
}

/**
 * Ash Storm: banks of dark ash cloud around and over the tube, static lightning inside them, and ash grit
 * streaming past. The storm's fog and the wind itself are handled by the view and the race.
 */
export function ashStorm(track: Track, sec: Section, glow: THREE.Texture, rand: () => number, flash: (p: THREE.Vector3, color: number, size: number, period: number, dur: number) => void): THREE.Group {
  const g = new THREE.Group(), R = track.def.radius, len = sec.s1 - sec.s0;
  const ash = [0x3a2e26, 0x4c3e34, 0x2a221c, 0x5e4c3e];
  for (let i = 0; i < 70; i++) {
    // denser at the storm front (the entry wall), then rolling clouds all the way through
    const f = i < 18 ? rand() * 0.08 : rand(), s = sec.s0 - 60 + f * (len + 60), a = rand() * Math.PI * 2, d = R * 0.75 + rand() * 300;
    const sp = glowSprite(glow, ash[Math.floor(rand() * ash.length)], 160 + rand() * 340, 0.28 + rand() * 0.3, false);
    track.toWorld(s, Math.cos(a) * d, Math.sin(a) * d, sp.position); g.add(sp);
  }
  for (let i = 0; i < 14; i++) {
    const s = sec.s0 + rand() * len, a = rand() * Math.PI * 2, d = R + 40 + rand() * 200;
    flash(track.toWorld(s, Math.cos(a) * d, Math.sin(a) * d, new THREE.Vector3()), rand() < 0.6 ? 0xffe2c0 : 0xffa860, 140 + rand() * 200, 1.2 + rand() * 2.5, 0.14);
  }
  const grit: number[] = [];
  for (let i = 0; i < 1600; i++) { const s = sec.s0 + rand() * len, a = rand() * 6.28, d = rand() * R * 2.2; track.toWorld(s, Math.cos(a) * d, Math.sin(a) * d, _p); grit.push(_p.x, _p.y, _p.z); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(grit, 3));
  g.add(new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xa89480, size: 1.5, map: glow, transparent: true, opacity: 0.8, depthWrite: false })));
  return g;
}

/** Tailings Field: the rubble left after the ore is picked out, hanging in a haze of dust. */
export function tailings(track: Track, sec: Section, glow: THREE.Texture, rand: () => number): THREE.Group {
  const g = new THREE.Group(), R = track.def.radius;
  for (let i = 0; i < 34; i++) {
    const s = sec.s0 + rand() * (sec.s1 - sec.s0), a = rand() * Math.PI * 2, d = R + 20 + rand() * 260;
    const sp = glowSprite(glow, rand() < 0.5 ? 0x6a5444 : 0x846450, 140 + rand() * 260, 0.16 + rand() * 0.14, false);
    track.toWorld(s, Math.cos(a) * d, Math.sin(a) * d, sp.position); g.add(sp);
  }
  return g;
}

/** Mass Driver: copper accelerator coils around the tube, firing in sequence down the line. */
export function massDriver(track: Track, sec: Section, mats: BeltMaterials, glow: THREE.Texture): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  const coilGeo = new THREE.TorusGeometry(R + 4, 3.6, 8, 56), glowGeo = new THREE.TorusGeometry(R + 0.8, 1.1, 6, 56);
  const copper = new THREE.MeshStandardMaterial({ color: 0xb06a3a, roughness: 0.35, metalness: 0.9 });
  const rings: THREE.MeshBasicMaterial[] = [];
  for (let s = sec.s0, i = 0; s < sec.s1; s += 58, i++) {
    const c = new THREE.Group(); track.toWorld(s, 0, 0, c.position); frameQuat(track, s, c.quaternion);
    c.add(new THREE.Mesh(coilGeo, copper));
    const m = new THREE.MeshBasicMaterial({ color: 0x7ad8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); rings.push(m);
    c.add(new THREE.Mesh(glowGeo, m));
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) c.add(box(12, 12, 20, mats.steel, Math.cos(a) * (R + 12), Math.sin(a) * (R + 12), 0));
    g.add(c);
  }
  // the muzzle: where the driver flings its ore loads (and you) out toward the smelter
  for (const [x, y] of [[0, R + 34], [0, -R - 34]]) { const m = glowSprite(glow, 0x7ad8ff, 120, 0.7); track.toWorld(sec.s1, x, y, m.position); g.add(m); }
  return { group: g, update: time => rings.forEach((m, i) => {
    const k = Math.pow(0.5 + 0.5 * Math.sin(time * 7 - i * 0.7), 6);
    m.opacity = 0.18 + k * 0.82; m.color.setRGB(0.4 + k * 0.6, 0.8 + k * 0.2, 1);
  }) };
}

/** A Thrask-built ore barge: a long blunt hull carrying open hoppers of ore, engines aft, bridge on a tower. Runs along +X. */
export function oreBarge(len: number, mats: BeltMaterials, glow: THREE.Texture, rand: () => number): THREE.Group {
  const g = new THREE.Group(), b = len * 0.2;
  g.add(box(len, b * 0.55, b, mats.rust, 0, 0, 0), box(len * 0.12, b * 0.7, b * 1.1, mats.steel, len * 0.5, 0, 0));
  const hoppers = Math.max(3, Math.round(len / 60));
  for (let i = 0; i < hoppers; i++) {
    const x = -len * 0.42 + (i + 0.5) * len * 0.72 / hoppers, w = len * 0.72 / hoppers * 0.86;
    g.add(box(w, b * 0.35, b * 0.9, mats.steel, x, b * 0.45, 0));
    const ore = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), mats.ore); ore.scale.set(w * 0.48, b * 0.2, b * 0.42); ore.position.set(x, b * 0.66, 0); ore.rotation.y = rand(); g.add(ore);
  }
  g.add(box(len * 0.1, b * 0.9, b * 0.4, mats.hull, len * 0.38, b * 0.7, 0)); // bridge tower
  for (const z of [-b * 0.3, b * 0.3]) {
    g.add(box(len * 0.08, b * 0.3, b * 0.28, mats.steel, -len * 0.54, -b * 0.05, z));
    const e = glowSprite(glow, 0xffa060, b * 1.1); e.position.set(-len * 0.6, -b * 0.05, z); g.add(e);
  }
  const l = glowSprite(glow, 0xff3020, b * 0.5); l.position.set(len * 0.42, b * 1.2, 0); g.add(l);
  return g;
}

export const RING9_RADIUS = 330;

/**
 * Mining Ring 9: a slowly turning station ring the track threads through, with docked ore barges,
 * the salvage exchange (burned out last week) and the station's name across the inside of the ring.
 */
export function ring9(track: Track, s: number, mats: BeltMaterials, glow: THREE.Texture, rand: () => number): SetPiece {
  const piece = ring9Station(mats, glow, rand, true);
  track.toWorld(s, 0, 0, piece.group.position); frameQuat(track, s, piece.group.quaternion);
  return piece;
}

/** Mining Ring 9 at the origin, the ring in the XY plane, its sign facing +Z. `exchange`: hang the burned-out exchange under it. */
export function ring9Station(mats: BeltMaterials, glow: THREE.Texture, rand: () => number, exchange: boolean): SetPiece {
  const g = new THREE.Group();
  const RR = RING9_RADIUS, spin = new THREE.Group(); g.add(spin);
  const { map, emissive } = windowTexture(19, '#2c2620', true); map.repeat.set(40, 2); emissive.repeat.set(40, 2);
  const hullMat = new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.4, roughness: 0.6, metalness: 0.55 });
  spin.add(new THREE.Mesh(new THREE.TorusGeometry(RR, 38, 18, 96), hullMat));
  spin.add(new THREE.Mesh(new THREE.TorusGeometry(RR + 46, 6, 8, 96), mats.steel));
  const lights: THREE.Sprite[] = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, pod = new THREE.Group(); pod.position.set(Math.cos(a) * (RR + 60), Math.sin(a) * (RR + 60), 0); pod.rotation.z = a;
    pod.add(box(60, 40, 70, mats.hull), box(30, 8, 120, mats.steel, 34, 0, 0));
    const l = glowSprite(glow, i % 2 ? 0xff4020 : 0xffd080, 40); l.position.set(48, 0, 0); pod.add(l); lights.push(l);
    if (i % 3 === 0) { const barge = oreBarge(180 + rand() * 80, mats, glow, rand); barge.position.set(110, 0, 70); barge.rotation.y = Math.PI / 2; pod.add(barge); }
    spin.add(pod);
  }
  // the salvage exchange: a burned-out block hanging off the ring, still smouldering
  const ex = new THREE.Group(); ex.position.set(0, -RR - 90, -40); ex.visible = exchange;
  ex.add(box(160, 90, 120, mats.rust), box(90, 40, 80, mats.steel, 0, 60, 0));
  for (let i = 0; i < 10; i++) {
    const p = new THREE.Vector3((rand() - 0.5) * 150, (rand() - 0.3) * 90, 62);
    const fire = glowSprite(glow, rand() < 0.5 ? 0xff6a20 : 0xffa040, 16 + rand() * 30, 0.7); fire.position.copy(p); ex.add(fire);
    const smoke = glowSprite(glow, 0x2a221c, 90 + rand() * 120, 0.45, false); smoke.position.copy(p).add(new THREE.Vector3(0, 40 + rand() * 60, 20)); ex.add(smoke);
  }
  g.add(ex);
  // the station's name across the top of the ring, facing the approach
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(220, 43), new THREE.MeshBasicMaterial({ map: holoSignTexture('MINING RING 9', '#ffb040'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sign.position.set(0, RR - 70, 30); g.add(sign);
  return { group: g, update: time => { spin.rotation.z = time * 0.03; lights.forEach((l, i) => { l.material.opacity = Math.sin(time * 2 + i) > 0.3 ? 1 : 0.2; }); } };
}

export const ROCK_COLORS = [0x5a4a3e, 0x6e5644, 0x4a3e36, 0x7a6450, 0x3e342e];
/** A unit lump of rock (radius about 1). */
export function lumpyRock(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2), pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) { _p.fromBufferAttribute(pos, i); const k = 1 + 0.22 * Math.sin(_p.x * 4.1 + _p.y * 2.3) * Math.cos(_p.z * 3.7) + 0.1 * Math.sin(_p.y * 9); pos.setXYZ(i, _p.x * k, _p.y * k, _p.z * k); }
  geo.computeVertexNormals(); return geo;
}
export const rockMaterial = (env: THREE.Texture | null) => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0.05, flatShading: true, envMap: env, envMapIntensity: 0.25 });

/** Big rocks of the belt around the course: lumpy, ash-dusted, some with a mining rig's lights on them. */
export function beltRocks(track: Track, count: number, glow: THREE.Texture, rand: () => number, env: THREE.Texture | null, detailed = false): THREE.Group {
  const g = new THREE.Group(), R = track.def.radius;
  // detailed (not Low): cratered, mottled, layered stone (render/surfaceDetail.ts rockDetail), craters a few metres to tens
  const mat = rockMaterial(env); if (detailed) rockDetail(mat, 16, 1, 1.1);
  const mesh = new THREE.InstancedMesh(lumpyRock(), mat, count);
  const col = new THREE.Color(), rock = ROCK_COLORS;
  const rigs: number[] = [];
  for (let i = 0; i < count; i++) {
    const s = rand() * track.length, a = rand() * Math.PI * 2, d = R + 260 + Math.pow(rand(), 1.4) * 2400;
    track.toWorld(s, Math.cos(a) * d, Math.sin(a) * d * 0.7, _p);
    // big rocks: none reaching into the tube, here or where the track loops back past (a lumpyRock reaches 1.75 at its largest scale)
    const size = Math.min(30 + Math.pow(rand(), 2) * 260 * (0.5 + d / 2600), fitOutside(track, _p, 1e4, 20) / 1.75);
    _q.setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
    mesh.setMatrixAt(i, _m.compose(_p, _q, _s.set(size * (0.8 + rand() * 0.5), size * (0.6 + rand() * 0.4), size * (0.8 + rand() * 0.5))));
    mesh.setColorAt(i, col.setHex(rock[Math.floor(rand() * rock.length)]));
    if (size > 90 && rand() < 0.5) for (let k = 0; k < 4; k++) rigs.push(_p.x + (rand() - 0.5) * size, _p.y + size * 0.7, _p.z + (rand() - 0.5) * size);
  }
  g.add(mesh, points(rigs, 0xffb060, 18, glow));
  return g;
}
