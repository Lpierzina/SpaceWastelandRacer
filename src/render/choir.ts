import * as THREE from 'three';
import { panelSizes } from './surfaceDetail';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHOIR, LOCK, Track, type Barrel, type Beam, type ChoirChannel, type Interceptor, type LockGun, type Section } from '../game/track';
import type { Race, Ship } from '../game/race';
import { frameQuat } from './titans';
import { hallMaterial, windowTexture } from './textures';
import { box, glowSprite, type SetPiece } from './ashfall';
import { blink } from './comfort';

/*
 * Set pieces for the Silent Choir (Track 08): the 7th Fleet's fire-control wing, left to drift where it died. Forty
 * interceptors, thirty-nine of them still listening to Node 0: parked in ranks, mounted as guns down the gallery and the
 * last straight, and the flagship itself, hollowed out, that the track flies through. Cold gunmetal, blue nebula light,
 * and the red of thirty-nine targeting eyes. As everywhere: nothing solid-looking crosses the tube unless it collides.
 */

const _p = new THREE.Vector3(), _p2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);
export const EYE = 0xff2a3a, LOCKED = 0xff6070, SONG = 0x7cc4ff, ARC = 0xbfe6ff;

export interface ChoirMaterials {
  hull: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; nave: THREE.MeshStandardMaterial; trim: THREE.MeshStandardMaterial;
  eye: THREE.MeshBasicMaterial; song: THREE.MeshBasicMaterial; far: THREE.MeshBasicMaterial;
}
export function choirMaterials(env: THREE.Texture | null): ChoirMaterials {
  const { map, emissive } = windowTexture(83, '#1a2030'); map.repeat.set(12, 3); emissive.repeat.set(12, 3);
  const out = {
    // the wing's paint: 7th Fleet gunmetal, worn to bare metal at the edges
    hull: new THREE.MeshStandardMaterial({ color: 0x6a7486, roughness: 0.45, metalness: 0.8, flatShading: true, envMap: env, envMapIntensity: 0.8 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.6, metalness: 0.75, envMap: env, envMapIntensity: 0.5 }),
    // the flagship's inside: dark plating with a few cold lights still on
    nave: new THREE.MeshStandardMaterial({ color: 0x2a3040, map, emissiveMap: emissive, emissive: 0x9ac8ff, emissiveIntensity: 0.9, roughness: 0.7, metalness: 0.6, envMap: env, envMapIntensity: 0.4 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x8a94a8, roughness: 0.35, metalness: 0.9, envMap: env, envMapIntensity: 0.9 }),
    eye: new THREE.MeshBasicMaterial({ color: new THREE.Color(EYE).multiplyScalar(1.5) }),
    song: new THREE.MeshBasicMaterial({ color: new THREE.Color(SONG).multiplyScalar(1.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    far: new THREE.MeshBasicMaterial({ color: 0x141a26, fog: false }),
  };
  panelSizes([[out.hull, 4], [out.dark, 3], [out.nave, 5], [out.trim, 1.5]]);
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

/**
 * An interceptor of the wing, about 34 long and 30 across: a knife-edged fuselage, cranked wings, twin canted fins, two
 * engines, and a gun pod under the nose. Nose toward -Z, wings along X, up +Y. The targeting eye is at EYE_AT.
 */
export const EYE_AT = new THREE.Vector3(0, -1.6, -15);
export function interceptorGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.Matrix4) => { g.applyMatrix4(m); parts.push(g.index ? g.toNonIndexed() : g); };
  const M = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  // fuselage: a long four-sided spindle, flattened
  add(new THREE.ConeGeometry(2.6, 18, 4), M(0, 0, -9, -Math.PI / 2, 0, Math.PI / 4, 1, 1, 0.55));
  add(new THREE.BoxGeometry(3.7, 2.6, 16), M(0, 0, 6));
  // canopy: dark, set into the spine
  add(new THREE.ConeGeometry(1.3, 6, 4), M(0, 1.5, -4, -Math.PI / 2, 0, Math.PI / 4, 1, 1, 0.5));
  // cranked wings: a flat shape (sharp sweep inboard, gentler outboard), extruded thin
  const w = new THREE.Shape();
  w.moveTo(1.5, -2); w.lineTo(7, 4); w.lineTo(15, 9); w.lineTo(15, 12); w.lineTo(9, 12); w.lineTo(1.5, 11); w.lineTo(1.5, -2);
  const wing = new THREE.ExtrudeGeometry(w, { depth: 0.8, bevelEnabled: false });
  for (const sx of [1, -1]) add(wing.clone(), M(0, -0.4, 0, Math.PI / 2, 0, 0, sx, 1, 1));
  // fins, canted out, and the engines
  for (const sx of [1, -1]) {
    add(new THREE.BoxGeometry(0.5, 5.5, 5), M(sx * 2.4, 3, 11, 0, 0, -sx * 0.35));
    add(new THREE.CylinderGeometry(1.4, 1.7, 7, 8), M(sx * 2.4, -0.6, 11.5, Math.PI / 2));
  }
  // the gun pod under the nose
  add(new THREE.CylinderGeometry(0.7, 0.9, 12, 6), M(0, -1.8, -9, Math.PI / 2));
  const merged = mergeGeometries(parts.map(p => { const g = p.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; }))!;
  merged.computeVertexNormals();
  return merged;
}

/**
 * The graveyard: the 39. The Final Formation's ranks parked across the tube (solid: see Track.generateChoir), each with
 * its targeting eye; as you come up on a rank its eyes wake and their red sight lines swing onto you, and the lights
 * of the corridor through the ranks come on in sequence ahead of you. The guns of the gallery and the last straight:
 * an interceptor on a pylon outside the wall, turning to its aim, its red targeting line sweeping across the tube,
 * freezing (the lock), then the shot. Far off, the rest of the battle's dead drift in the blue.
 */
export function graveyard(track: Track, mats: ChoirMaterials, glow: THREE.Texture, rand: () => number, low: boolean,
  view: () => { race: Race | null; player: Ship | null }): SetPiece {
  const g = new THREE.Group(), geo = interceptorGeometry();
  const parked = track.interceptors.filter(i => i.gun === undefined);
  // the parked ranks: instanced, in the track frame, rolled
  const im = new THREE.InstancedMesh(geo, mats.hull, parked.length); g.add(im);
  const eyes: { ic: Interceptor; sp: THREE.Sprite; pos: THREE.Vector3 }[] = [];
  parked.forEach((ic, i) => {
    frameQuat(track, ic.s, _q); _q2.setFromAxisAngle(Z, ic.roll); _q.multiply(_q2).multiply(_q2.setFromAxisAngle(Y, Math.PI)); // nose at you
    track.toWorld(ic.s, ic.x, ic.y, _p);
    im.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(1)));
    const pos = EYE_AT.clone().applyQuaternion(_q).add(_p);
    const sp = glowSprite(glow, EYE, 8, 0.25); sp.position.copy(pos); g.add(sp);
    eyes.push({ ic, sp, pos });
  });
  // sight lines from the parked eyes to whoever they are watching (you)
  const sightPos = new Float32Array(parked.length * 6), sightCol = new Float32Array(parked.length * 6);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sightPos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sightCol, 3));
  const sight = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sight.frustumCulled = false; g.add(sight);
  // the corridor through the ranks: lights on the racing line, lit in sequence ahead of you
  const corridor: { s: number; sp: THREE.Sprite }[] = [];
  for (const sec of track.sections) if (sec.kind === 'formation') for (let s = sec.s0 + 40; s < sec.s1; s += low ? 60 : 36) {
    const [cx, cy] = track.gateOffset(s, false);
    for (const side of [-1, 1]) {
      const sp = glowSprite(glow, EYE, 7, 0); track.toWorld(s, cx + side * 11, cy - 8, sp.position); g.add(sp); corridor.push({ s, sp });
    }
  }
  // the guns: an interceptor on a pylon outside the wall, nose toward its aim
  const battery = gunBattery(track, track.guns, mats, glow, geo, view); g.add(battery.group);
  // far off: the rest of the battle's dead, drifting (fog-free silhouettes in the nebula light)
  const nFar = low ? 40 : 90, farIm = new THREE.InstancedMesh(geo, mats.far, nFar); g.add(farIm);
  const c = new THREE.Vector3(); for (let i = 0; i < 24; i++) c.add(track.toWorld(i / 24 * track.length, 0, 0, _p)); c.multiplyScalar(1 / 24);
  for (let i = 0; i < nFar; i++) {
    const a = rand() * Math.PI * 2, d = 3500 + rand() * 4500;
    _p.set(c.x + Math.cos(a) * d, c.y + (rand() - 0.4) * 2400, c.z + Math.sin(a) * d);
    _q.setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
    farIm.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(6 + rand() * 10)));
  }
  // a broken relay wheel, the wing's old comms ring, hanging over the graveyard
  const wheel = new THREE.Group(); wheel.position.copy(c).add(new THREE.Vector3(-2600, 1500, -5200)); wheel.lookAt(c); g.add(wheel);
  const WR = 1500;
  for (let i = 0; i < 14; i++) { if (i === 3 || i === 4 || i === 10) continue; const a = i / 14 * Math.PI * 2, seg = new THREE.Mesh(new THREE.BoxGeometry(2 * WR * Math.sin(Math.PI / 14) * 0.96, 180, 220), mats.far); seg.position.set(Math.cos(a) * WR, Math.sin(a) * WR, 0); seg.rotation.z = a + Math.PI / 2; wheel.add(seg); }
  for (let i = 0; i < 5; i++) { if (i === 2) continue; const sp = new THREE.Mesh(new THREE.BoxGeometry(60, WR * 2 * 0.98, 60), mats.far); sp.rotation.z = i / 5 * Math.PI; wheel.add(sp); }
  wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(220, 260, 500, 12), mats.far).rotateX(Math.PI / 2));
  for (let i = 0; i < 9; i++) { const sp = glowSprite(glow, i % 3 ? SONG : EYE, 180, 0.6); const a = rand() * Math.PI * 2; sp.position.set(Math.cos(a) * WR, Math.sin(a) * WR, 120); (sp.material as THREE.SpriteMaterial).fog = false; wheel.add(sp); }

  const col = new THREE.Color();
  return {
    group: g,
    update: time => {
      const { player } = view();
      const ps = player?.progress ?? 0;
      if (player) track.toWorld(player.progress, player.x, player.y, _p2);
      // parked eyes wake as you come up on their rank, and their sight lines find you
      eyes.forEach((e, i) => {
        const d = player ? track.delta(ps, e.ic.s) : 1e9, awake = d > -60 && d < 750;
        const k = awake ? Math.min(1, (750 - d) / 250) : 0, blink = Math.sin(time * 9 + i) > -0.6 ? 1 : 0.4;
        e.sp.material.opacity = 0.25 + 0.75 * k * blink; e.sp.scale.setScalar(8 + k * 7);
        sightPos.set([e.pos.x, e.pos.y, e.pos.z], i * 6);
        if (awake && player) { sightPos.set([_p2.x, _p2.y - 2, _p2.z], i * 6 + 3); col.setHex(EYE).multiplyScalar(0.45 * k * blink); }
        else { sightPos.set([e.pos.x, e.pos.y, e.pos.z], i * 6 + 3); col.setRGB(0, 0, 0); }
        sightCol.set([col.r, col.g, col.b, col.r * 0.2, col.g * 0.2, col.b * 0.2], i * 6);
      });
      sg.attributes.position.needsUpdate = true; sg.attributes.color.needsUpdate = true;
      for (const cl of corridor) { const d = player ? track.delta(ps, cl.s) : 1e9; cl.sp.material.opacity = d > -20 && d < 600 ? Math.min(1, (600 - d) / 120) * (Math.sin(time * 4 - cl.s * 0.05) > -0.2 ? 0.9 : 0.35) : 0; }
      battery.update(time, 0);
    },
  };
}

/**
 * The Hollow Cathedral: the flagship, gutted. In through the torn-open hangar mouth, down a nave whose ribs rise like
 * cathedral arches, past broken plating where the nebula shows through, columns standing across it (they're solid), and
 * discharges jumping wall to wall (solid while they arc). Outside, the hull is a wall of dark plating a kilometre long.
 */
export function hollowCathedral(track: Track, sec: Section, columns: Barrel[], arcs: Beam[], mats: ChoirMaterials, glow: THREE.Texture, rand: () => number, low: boolean,
  flash: (p: THREE.Vector3, color: number, size: number, period: number, dur: number) => void, hi = false): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  // the hull: a dodecagon of plating round the tube, with panels missing (the nebula shows through the holes). Inside,
  // a dead warship's nave (render/textures.ts hallTextures): dark bays, cold blue trim, most lamps out, a few red
  // status lights still on, the scorch of the fight
  const step = 34, n = Math.ceil((sec.s1 - sec.s0 + 120) / step), sides = 12, W = 2 * (R + 34) * Math.tan(Math.PI / sides) + 2;
  const naveWall = hallMaterial({ seed: 87, trim: '#9ac8ff', lamp: '#d8ecff', glow: '#060a14', status: ['#ff4a5a', '#9ac8ff'], scorch: 26, tears: 3, ember: '#7ab4ff', stencil: '#9ac8ff', lampsOn: 0.3 },
    { color: 0x7a8498, glow: 1.0, env: mats.nave.envMap, plain: !hi, hi, bumpScale: 1.4, roughness: 0.55, metalness: 0.6 });
  const wall = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), naveWall, n * sides);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = sec.s0 - 40 + i * step; frameQuat(track, s, _q);
    for (let j = 0; j < sides; j++) {
      if (rand() < 0.12) continue; // a torn-out panel
      const a = j / sides * Math.PI * 2;
      track.toWorld(s, Math.cos(a) * (R + 34), Math.sin(a) * (R + 34), _p);
      _q2.copy(_q).multiply(new THREE.Quaternion().setFromAxisAngle(Z, a + Math.PI / 2));
      wall.setMatrixAt(k++, _m.compose(_p, _q2, _s.set(W, 5, step - 1)));
    }
  }
  wall.count = k; g.add(wall);
  // the ribs: pointed arches (two arcs meeting at the top), every few lengths
  const arcGeo = new THREE.TorusGeometry(R + 24, 3.2, 6, 20, Math.PI * 0.62);
  for (let s = sec.s0 + 20; s < sec.s1; s += low ? 110 : 70) {
    const f = atTrack(track, s); g.add(f);
    for (const side of [1, -1]) { const r = new THREE.Mesh(arcGeo, mats.trim); r.position.x = -side * 12; r.rotation.z = side > 0 ? -Math.PI * 0.12 : Math.PI * 1.12 - Math.PI * 0.62; f.add(r); }
    // ribs meet the floor on heavy feet
    for (const side of [1, -1]) f.add(box(10, 18, 8, mats.dark, side * (R + 16), -R * 0.55, 0));
  }
  // the hangar mouth at the way in: a torn frame, much bigger than the tube
  const mouth = atTrack(track, sec.s0 - 20); g.add(mouth);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, l = box(i % 2 ? 2 * R + 180 : 40, i % 2 ? 40 : 2 * R + 180, 30, mats.dark); l.position.set(Math.cos(a) * (R + 70), Math.sin(a) * (R + 70), 0); mouth.add(l); }
  for (let i = 0; i < 10; i++) { const sh = box(8 + rand() * 20, 30 + rand() * 60, 4, mats.hull); const a = rand() * Math.PI * 2; sh.position.set(Math.cos(a) * (R + 50), Math.sin(a) * (R + 50), rand() * 20); sh.rotation.z = a + (rand() - 0.5); mouth.add(sh); }
  // the outside of the hull: massive plating along the section and beyond both ends, so it reads as a ship. A hollow
  // shell (four slabs a step), never a solid block: the track runs inside it.
  const outer = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.dark, 4 * 40);
  let o = 0;
  for (let s = sec.s0 - 400; s < sec.s1 + 500 && o < 4 * 40 - 3; s += 90) {
    const t = (s - sec.s0) / (sec.s1 - sec.s0), taper = t < 0 ? 1 + t * 1.6 : t > 1 ? 1 - (t - 1) * 1.4 : 1;
    if (taper <= 0.15) continue;
    const W = (2 * R + 220) * taper, H = (2 * R + 180) * taper, th = 26;
    if (W / 2 - th < R + 40 || H / 2 - th < R + 40) continue; // too tight a taper to stay clear of the tube
    frameQuat(track, s, _q);
    for (const [x, y, w, h] of [[0, 40 + H / 2, W, th], [0, 40 - H / 2, W, th], [W / 2, 40, th, H], [-W / 2, 40, th, H]]) {
      track.toWorld(s, x, y, _p); outer.setMatrixAt(o++, _m.compose(_p, _q, _s.set(w, h, 96)));
    }
  }
  outer.count = o; g.add(outer);
  // the dead bridge tower above the middle of the nave, its command eye dim
  const mid = atTrack(track, (sec.s0 + sec.s1) / 2, 0, R + 120); g.add(mid);
  mid.add(box(120, 260, 160, mats.dark, 0, 80, 0)); mid.add(box(220, 40, 120, mats.hull, 0, 200, -20));
  const node = glowSprite(glow, EYE, 140, 0.5); node.position.set(0, 210, -90); mid.add(node);
  // columns across the nave: fluted shafts with capitals where they meet the wall
  for (const b of columns) {
    const f = atTrack(track, b.s); g.add(f);
    const mid2 = new THREE.Group(); mid2.position.set(-Math.sin(b.angle) * b.c, Math.cos(b.angle) * b.c, 0); mid2.rotation.z = b.angle - Math.PI / 2; f.add(mid2);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(b.radius, b.radius, b.halfLen * 2 + 70, 8), mats.trim); mid2.add(shaft);
    for (const e of [1, -1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(b.radius * 2.4, b.radius * 1.2, 10, 8), mats.dark); cap.position.y = e * (b.halfLen + 10); cap.rotation.x = e > 0 ? 0 : Math.PI; mid2.add(cap); }
  }
  // discharges: an arc wall to wall, flickering white-blue while it is live, crackling at the emitters while it charges
  const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 8, true);
  type ArcFx = { b: Beam; core: THREE.Mesh; halo: THREE.Mesh; ends: THREE.Sprite[]; base: Float32Array };
  const fx: ArcFx[] = [];
  for (const b of arcs) {
    const f = atTrack(track, b.s); g.add(f);
    const mid3 = new THREE.Group(); mid3.position.set(-Math.sin(b.angle) * b.c, Math.cos(b.angle) * b.c, 0); mid3.rotation.z = b.angle - Math.PI / 2; f.add(mid3);
    const core = new THREE.Mesh(geo.clone(), new THREE.MeshBasicMaterial({ color: 0xf0f8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const halo = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: SONG, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    core.scale.set(b.radius * 0.5, b.halfLen * 2 + 20, b.radius * 0.5); halo.scale.set(b.radius * 2, b.halfLen * 2 + 20, b.radius * 2);
    mid3.add(core, halo);
    const ends: THREE.Sprite[] = [];
    for (const e of [1, -1]) { const sp = glowSprite(glow, ARC, 40, 0.3); sp.position.y = e * (b.halfLen + 6); mid3.add(sp); ends.push(sp); mid3.add(box(14, 10, 14, mats.dark, 0, e * (b.halfLen + 10), 0)); }
    const pos = core.geometry.attributes.position as THREE.BufferAttribute;
    fx.push({ b, core, halo, ends, base: Float32Array.from(pos.array as Float32Array) });
  }
  for (let i = 0; i < (low ? 10 : 24); i++) {
    const s = sec.s0 + rand() * (sec.s1 - sec.s0), a = rand() * Math.PI * 2;
    flash(track.toWorld(s, Math.cos(a) * (R + 28), Math.sin(a) * (R + 28), new THREE.Vector3()), rand() < 0.6 ? ARC : SONG, 60 + rand() * 70, 0.6 + rand() * 1.6, 0.1);
  }
  return {
    group: g,
    update: time => {
      for (const a of fx) {
        const st = Track.pulseState(a.b.pulse, time);
        (a.core.material as THREE.MeshBasicMaterial).opacity = st.on ? (Math.sin(time * blink(70) + a.b.id) > -0.5 ? 1 : 0.4) : 0;
        (a.halo.material as THREE.MeshBasicMaterial).opacity = st.on ? 0.4 : 0;
        for (const e of a.ends) { e.material.opacity = st.on ? 1 : st.charge > 0 ? st.charge * (Math.sin(time * blink(50)) > 0 ? 1 : 0.3) : 0.15; e.scale.setScalar(st.on ? 70 : 30 + st.charge * 40); }
        if (st.on) { // jitter the bolt so it crackles
          const pos = a.core.geometry.attributes.position as THREE.BufferAttribute, arr = pos.array as Float32Array;
          for (let i = 0; i < arr.length; i += 3) { const y = a.base[i + 1], j = Math.sin(y * 9 + time * 60) * 1.5 + Math.sin(y * 23 - time * 41) * 0.9; arr[i] = a.base[i] + j; arr[i + 2] = a.base[i + 2] + j * 0.6; }
          pos.needsUpdate = true;
        }
      }
    },
  };
}

/**
 * The Choir Rings: the wing's communication rings, one after another down the tube. The inner hoop of each marks the
 * carrier channel (inside it you're carried); a pulse is a bright disc running back down the channel at you, and each
 * ring lights as it passes. Before a pulse, the far rings flicker. The outer rings carry the wing's antenna dishes.
 */
export function choirRings(track: Track, ch: ChoirChannel, mats: ChoirMaterials, glow: THREE.Texture, low: boolean): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  const hoopGeo = new THREE.TorusGeometry(ch.r, 1.1, 6, 40), outerGeo = new THREE.TorusGeometry(R + 14, 6, 6, 40), midGeo = new THREE.TorusGeometry(R + 3, 0.9, 4, 40, Math.PI * 1.5); // (on the wall: nothing in the tube that isn't solid)
  type RingFx = { s: number; hoop: THREE.Mesh; glowS: THREE.Sprite[] };
  const rings: RingFx[] = [];
  for (const s of ch.rings) {
    const f = atTrack(track, s); g.add(f);
    const hoop = new THREE.Mesh(hoopGeo, new THREE.MeshBasicMaterial({ color: SONG, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); f.add(hoop);
    const mid = new THREE.Mesh(midGeo, mats.trim); mid.rotation.z = s * 0.01; f.add(mid);
    f.add(new THREE.Mesh(outerGeo, mats.dark));
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + s * 0.003;
      const dish = new THREE.Mesh(new THREE.ConeGeometry(14, 8, 10, 1, true), mats.trim); dish.position.set(Math.cos(a) * (R + 30), Math.sin(a) * (R + 30), 0); dish.rotation.z = a + Math.PI / 2; f.add(dish);
    }
    const glowS: THREE.Sprite[] = [];
    for (let i = 0; i < (low ? 4 : 8); i++) { const a = i / (low ? 4 : 8) * Math.PI * 2, sp = glowSprite(glow, SONG, 12, 0.5); sp.position.set(Math.cos(a) * ch.r, Math.sin(a) * ch.r, 0); f.add(sp); glowS.push(sp); }
    rings.push({ s, hoop, glowS });
  }
  // the channel itself: a faint stream of light down the middle
  const pos: number[] = []; for (let s = ch.s0; s < ch.s1; s += 14) { track.toWorld(s, 0, 0, _p); pos.push(_p.x, _p.y, _p.z); }
  const stream = points(pos, SONG, 10, glow, 0.35); g.add(stream);
  // the pulse: a bright disc filling the channel, with a halo, moving down it
  const disc = new THREE.Mesh(new THREE.CircleGeometry(ch.r, 32), new THREE.MeshBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(ch.r, ch.r, 1, 24, 1, true), new THREE.MeshBasicMaterial({ color: SONG, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const halo = glowSprite(glow, 0xd0ecff, ch.r * 6, 0);
  const pulse = new THREE.Group(); pulse.add(disc, band, halo); g.add(pulse);
  band.rotation.x = Math.PI / 2; band.scale.y = CHOIR.band; band.position.z = -CHOIR.band / 2;
  return {
    group: g,
    update: time => {
      const st = Track.pulseState(ch.pulse, time), len = ch.s1 - ch.s0;
      const front = st.on ? ch.s1 - (len + CHOIR.band) * (st.u / ch.pulse.on) : -1e9;
      pulse.visible = st.on && front > ch.s0 - CHOIR.band;
      if (pulse.visible) {
        const fs = Math.max(ch.s0, Math.min(ch.s1, front));
        track.toWorld(fs, 0, 0, pulse.position); frameQuat(track, fs, pulse.quaternion);
        (disc.material as THREE.MeshBasicMaterial).opacity = 0.75; (band.material as THREE.MeshBasicMaterial).opacity = 0.22; halo.material.opacity = 0.8;
      }
      for (const r of rings) {
        const near = st.on ? Math.max(0, 1 - Math.abs(r.s - front - CHOIR.band / 2) / 140) : 0;
        const warn = st.charge > 0 && ch.s1 - r.s < 400 ? st.charge * (Math.sin(time * blink(30)) > 0 ? 1 : 0.3) : 0;
        const k = Math.max(near, warn);
        (r.hoop.material as THREE.MeshBasicMaterial).opacity = 0.45 + k * 0.55;
        (r.hoop.material as THREE.MeshBasicMaterial).color.setHex(k > 0.2 ? 0xffffff : SONG);
        for (const sp of r.glowS) { sp.material.opacity = 0.35 + k * 0.65; sp.scale.setScalar(12 + k * 30); }
      }
      (stream.material as THREE.PointsMaterial).opacity = 0.3 + Math.sin(time * 3) * 0.08;
    },
  };
}

/**
 * The Dead Command Straight: Node 0's relay spire hangs over the last straight. When the volley charges, its eye wakes
 * and red threads run from it to every gun on the straight (the song: one order, every gun); when they fire, it flares.
 */
export function commandNode(track: Track, sec: Section, guns: LockGun[], mats: ChoirMaterials, glow: THREE.Texture, rand: () => number): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  const at = (sec.s0 + sec.s1) / 2, spire = atTrack(track, at, -R * 2.5, R * 6); g.add(spire);
  spire.add(box(90, 420, 90, mats.dark, 0, 0, 0));
  spire.add(box(260, 30, 60, mats.hull, 0, 150, 0), box(180, 30, 60, mats.hull, 0, -120, 0));
  for (let i = 0; i < 6; i++) { const fin = box(14, 160 + rand() * 120, 40, mats.trim, (i - 2.5) * 34, 240, 0); spire.add(fin); }
  const eye = glowSprite(glow, EYE, 220, 0.2); eye.position.set(0, 60, 50); spire.add(eye);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(70, 6, 6, 32), mats.eye); ring.position.set(0, 60, 46); spire.add(ring);
  const eyePos = new THREE.Vector3(); spire.updateMatrixWorld(true); eye.getWorldPosition(eyePos);
  // the threads: eye to every gun
  const lp = new Float32Array(guns.length * 6);
  guns.forEach((gn, i) => { const [mx, my] = track.gunMount(gn); track.toWorld(gn.s, mx * 1.3, my * 1.3, _p); lp.set([eyePos.x, eyePos.y, eyePos.z, _p.x, _p.y, _p.z], i * 6); });
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  const threads = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: EYE, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  threads.frustumCulled = false; g.add(threads);
  const pulse = guns[0]?.pulse;
  return {
    group: g,
    update: time => {
      if (!pulse) return;
      const st = Track.pulseState(pulse, time);
      eye.material.opacity = st.on ? 1 : 0.2 + st.charge * 0.7; eye.scale.setScalar(st.on ? 420 : 200 + st.charge * 160);
      (threads.material as THREE.LineBasicMaterial).opacity = st.on ? 0.9 : st.charge > 0 ? st.charge * (Math.sin(time * blink(24)) > 0 ? 0.8 : 0.3) : 0;
    },
  };
}

/**
 * Lock-on guns (see Track.generateChoir): an interceptor on a pylon outside the wall, nose toward its aim, and its line
 * of fire: thin red while it hunts, blinking when locked, white-hot when it fires, sparking when jammed by EMP. Shared by
 * the Silent Choir and the Veil Heart's Battle Line.
 */
export function gunBattery(track: Track, list: LockGun[], mats: ChoirMaterials, glow: THREE.Texture, geo: THREE.BufferGeometry,
  view: () => { race: Race | null; player: Ship | null }): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  type GunFx = { gun: LockGun; turret: THREE.Group; line: THREE.Mesh; core: THREE.Mesh; halo: THREE.Mesh; eye: THREE.Sprite; spark: THREE.Sprite; mount: THREE.Group };
  const guns: GunFx[] = [];
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); beamGeo.translate(0, 0.5, 0);
  const pylonGeo = new THREE.BoxGeometry(6, 40, 6); pylonGeo.translate(0, 20, 0);
  for (const gun of list) {
    const mount = atTrack(track, gun.s); g.add(mount);
    // the pylon from the tube wall out to the gun
    const py = new THREE.Mesh(pylonGeo, mats.dark); py.position.set(Math.cos(gun.angle) * (R + 2), Math.sin(gun.angle) * (R + 2), 0); py.rotation.z = gun.angle - Math.PI / 2; mount.add(py);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(8, 2, 6, 16), mats.trim); collar.position.copy(py.position); collar.quaternion.setFromUnitVectors(Z, new THREE.Vector3(Math.cos(gun.angle), Math.sin(gun.angle), 0)); mount.add(collar);
    // the turret: the gun's local -Z (the interceptor's nose) points along its aim, in the cross-section plane
    const turret = new THREE.Group(); const [mx, my] = track.gunMount(gun); turret.position.set(mx + Math.cos(gun.angle) * 22, my + Math.sin(gun.angle) * 22, 0); mount.add(turret);
    const body = new THREE.Mesh(geo, mats.hull); body.scale.setScalar(1.25); turret.add(body);
    const eye = glowSprite(glow, EYE, 18, 0.6); eye.position.copy(EYE_AT).multiplyScalar(1.25); turret.add(eye);
    const spark = glowSprite(glow, ARC, 40, 0); turret.add(spark);
    // the line of fire: thin red while it hunts, blinking when locked, white-hot when it fires
    const mk = (color: number) => new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const line = mk(EYE), core = mk(0xfff0f0), halo = mk(EYE);
    const lg = new THREE.Group(); lg.position.set(mx, my, 0); mount.add(lg); lg.add(line, core, halo);
    guns.push({ gun, turret, line, core, halo, eye, spark, mount: lg });
  }
  return {
    group: g,
    update: time => {
      const { race } = view();
      for (const fx of guns) {
        const gun = fx.gun, L = race?.gunLocks[gun.id], st = Track.pulseState(gun.pulse, time);
        const aim = L ? L.aim : gun.angle + Math.PI + Math.sin(time * 0.6 + gun.id) * 0.5;
        const jammed = !!L && !!race && L.jammedUntil > race.time;
        _q.setFromUnitVectors(Z, _p.set(-Math.cos(aim), -Math.sin(aim), 0)); fx.turret.quaternion.copy(_q);
        fx.mount.rotation.z = aim - Math.PI / 2; // the beam group's +Y along the aim
        const len = 2 * R + 60, live = !!race && !!L && race.gunLive(gun), hunting = !!L?.target && !jammed;
        const lineOp = jammed ? 0 : live ? 0 : L?.locked ? (Math.sin(time * blink(40)) > 0 ? 0.9 : 0.25) : hunting && st.charge > 0 ? 0.35 + st.charge * 0.4 : hunting ? 0.12 : 0;
        (fx.line.material as THREE.MeshBasicMaterial).opacity = lineOp;
        fx.line.scale.set(L?.locked ? 0.9 : 0.45, len, L?.locked ? 0.9 : 0.45);
        (fx.core.material as THREE.MeshBasicMaterial).opacity = live ? 0.95 : 0; fx.core.scale.set(LOCK.width * 0.6, len, LOCK.width * 0.6);
        (fx.halo.material as THREE.MeshBasicMaterial).opacity = live ? 0.35 : 0; fx.halo.scale.set(LOCK.width * 1.8, len, LOCK.width * 1.8);
        fx.eye.material.color.setHex(jammed ? ARC : L?.locked || live ? LOCKED : EYE);
        fx.eye.material.opacity = jammed ? 0.3 : live ? 1 : 0.4 + st.charge * 0.6; fx.eye.scale.setScalar(live ? 40 : 18 + st.charge * 18);
        fx.spark.material.opacity = jammed ? (Math.sin(time * blink(33) + gun.id) > 0.3 ? 0.9 : 0.1) : 0;
      }
    },
  };
}
