import * as THREE from 'three';
import { Track, WELL, type Anchor, type Beam, type Fork, type LockGun, type Section, type WreckSlab } from '../game/track';
import type { Race, Ship } from '../game/race';
import { glowSprite, type SetPiece } from './ashfall';
import { frameQuat } from './titans';
import { windowTexture } from './textures';
import { buildCapital, buildFlagBridgePiece, familyMaterials, type CapitalMaterials } from './capitalRegistry';
import { FACTIONS } from './battle';
import { choirMaterials, gunBattery, interceptorGeometry, type ChoirMaterials } from './choir';
import { fitOutside } from './clearance';
import { brokenHalf } from './capitalScene';
import { fragmentGeometry, STRIPES } from './fragments';
import { rng } from '../core/rng';
import { comfort } from './comfort';

/**
 * The Veil Heart: the centre of the battlefield at Lyra's Veil, where the first shot was fired. A violet core pulses at
 * the middle (Node 0, in the Dauntless's broken bridge); round it, in a ring, the two fleets that died here, both lines
 * still facing each other; between them a disc of wreckage. The Heart's pulses are telegraphed: it brightens and the
 * light draws in for three seconds, then a ring of force goes out. From the second lap the battle replays itself in
 * ghost fire. On the final lap the battlefield wakes: the wrecks light one by one, the Heart lets go a great pulse as
 * you clear the Battle Line, and violet light floods everything until the finish.
 */

const _p = new THREE.Vector3(), _p2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const Y = new THREE.Vector3(0, 1, 0);
export const VIOLET = 0xb46cff, HEART_HOT = 0xf4dcff, GHOST = 0xff7ad8, SPAR = 0xffb050, WARN = 0xff4ad0, TRACER = 0xff5040;

/** What the battlefield is doing for the player right now (the renderer and the view read it). */
export interface VeilState {
  /** 0..1: the violet flood after the Heart wakes */
  flood: number;
  /** the Heart has woken for the player (final lap, past the Battle Line) */
  awake: boolean;
  /** how many of the great wrecks are lit (final lap) */
  lit: number;
  /** a pulse just went out (1 → 0), and the great pulse (1 → 0) */
  burst: number; great: number;
}
export const veilState = (): VeilState => ({ flood: 0, awake: false, lit: 0, burst: 0, great: 0 });

export interface VeilMaterials {
  /** the dead fleets' hulls, twelve years on (capital-ship registry, wrecked) */
  coal: CapitalMaterials; thr: CapitalMaterials; choir: ChoirMaterials;
  coalPlate: THREE.MeshStandardMaterial; thrPlate: THREE.MeshStandardMaterial; spar: THREE.MeshStandardMaterial;
  core: THREE.MeshBasicMaterial; bridge: THREE.MeshStandardMaterial;
}

export function veilMaterials(env: THREE.Texture | null): VeilMaterials {
  const hullMat = (seed: number, base: string, warm: boolean, color: number) => {
    const { map, emissive } = windowTexture(seed, base, warm); map.repeat.set(2, 3); emissive.repeat.set(2, 3);
    return new THREE.MeshStandardMaterial({ color, map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.6, metalness: 0.55, envMap: env, envMapIntensity: 0.5 });
  };
  return {
    coal: familyMaterials('coalition', 'wrecked'), thr: familyMaterials('thrask', 'wrecked'), choir: choirMaterials(env),
    coalPlate: hullMat(1103, FACTIONS[0].base, false, 0xa4acb4), thrPlate: hullMat(1104, FACTIONS[1].base, true, 0x7a6a6e),
    spar: new THREE.MeshStandardMaterial({ color: 0x5a5660, roughness: 0.5, metalness: 0.8, envMap: env, envMapIntensity: 0.6 }),
    core: new THREE.MeshBasicMaterial({ color: new THREE.Color(HEART_HOT).multiplyScalar(1.4), fog: false }),
    bridge: new THREE.MeshStandardMaterial({ color: 0x2a2434, roughness: 0.6, metalness: 0.7, emissive: 0x3a1060, emissiveIntensity: 0.6, fog: false }),
  };
}

type View = () => { race: Race | null; player: Ship | null };

/** the lap and race time the Heart is keeping for this viewer (the attract loop: the first lap, real time) */
const clock = (view: View, time: number) => { const { race, player } = view(); return { lap: player?.lap ?? 0, t: race ? race.time : time, race, player }; };

const additive = (color: number, opacity = 1, fog = true) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog, side: THREE.DoubleSide });

/**
 * The battlefield: the Heart and the Dauntless's bridge inside it, the two dead fleets in a ring round it, the disc of
 * wreckage, ghost fire between the lines, and the final-lap awakening. Writes the player's VeilState every frame.
 */
export function veilBattlefield(track: Track, mats: VeilMaterials, glow: THREE.Texture, rand: () => number, low: boolean, view: View, state: VeilState): SetPiece {
  const steps = veilBattlefieldSteps(track, mats, glow, rand, low, view, state);
  for (;;) { const r = steps.next(); if (r.done) return r.value; }
}
/** veilBattlefield a hull at a time (its fourteen dead warships are most of a world's build: see World.step) */
export function* veilBattlefieldSteps(track: Track, mats: VeilMaterials, glow: THREE.Texture, rand: () => number, low: boolean, view: View, state: VeilState): Generator<void, SetPiece> {
  const g = new THREE.Group(), H = new THREE.Vector3(...(track.def.heart ?? [0, 0, 0]));
  // the arena: the track's own extent round the Heart
  let reach = 0; for (let i = 0; i < 48; i++) reach = Math.max(reach, track.toWorld(i / 48 * track.length, 0, 0, _p).distanceTo(H));
  // --- the Heart: a hot core inside layered violet light, a broken bridge hanging in it, rings that throb with the beat
  const heart = new THREE.Group(); heart.position.copy(H); g.add(heart);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(110, 3), mats.core); heart.add(core);
  const shells = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(150 + i * 70, 2), additive(VIOLET, 0.16 - i * 0.04, false)); heart.add(m); return m; });
  const halo = glowSprite(glow, VIOLET, 1900, 0.9); (halo.material as THREE.SpriteMaterial).fog = false; heart.add(halo);
  const hot = glowSprite(glow, HEART_HOT, 700, 0.9); (hot.material as THREE.SpriteMaterial).fog = false; heart.add(hot);
  // the Dauntless's flag bridge, torn off in the first minute: the same bridge the opening shows go, weathered, turning
  // slowly in the light with the core glowing up through its torn floor; plated in the Heart's colour so it reads in the fog
  const bridge = new THREE.Group(); heart.add(bridge);
  const piece = buildFlagBridgePiece({ glow, quality: low ? 'low' : 'medium', state: 'wrecked', windows: 0xffd8ff });
  piece.group.traverse(o => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | undefined; if (!m) return;
    m.fog = false;
    if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) { const s = m as THREE.MeshStandardMaterial; s.emissive.setHex(mats.bridge.emissive.getHex()); s.emissiveIntensity = 0.45; }
  });
  piece.group.scale.setScalar(1.25); bridge.add(piece.group);
  bridge.rotation.set(0.4, 0.2, -0.25); bridge.position.set(0, 95, 0);
  // the rings of the beat: one drawing in while it charges, one going out when it pulses, and the great one
  const ringGeo = new THREE.TorusGeometry(1, 0.012, 6, 128);
  const inRing = new THREE.Mesh(ringGeo, additive(WARN, 0, false)); inRing.rotation.x = Math.PI / 2; heart.add(inRing);
  const outRing = new THREE.Mesh(ringGeo, additive(HEART_HOT, 0, false)); outRing.rotation.x = Math.PI / 2; heart.add(outRing);
  const outGlow = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 128), additive(VIOLET, 0, false)); outGlow.rotation.x = Math.PI / 2; heart.add(outGlow);
  const greatRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 8, 160), additive(HEART_HOT, 0, false)); greatRing.rotation.x = Math.PI / 2; heart.add(greatRing);
  const greatDisc = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 128, 1), additive(VIOLET, 0, false)); greatDisc.rotation.x = -Math.PI / 2; heart.add(greatDisc);
  // --- the two fleets, dead in a ring round the battlefield: the Coalition line on one side, the Thrask line on the other
  type Wreck = { group: THREE.Group; lights: THREE.Sprite[]; aura: THREE.Sprite; order: number };
  const wrecks: Wreck[] = [], ringR = reach + 900, torn: { grp: THREE.Group; len: number; fleet: number }[] = [];
  const nEach = low ? 4 : 7;
  for (let fleet = 0; fleet < 2; fleet++) for (let i = 0; i < nEach; i++) {
    // the Coalition held the bearings the Coalition Line runs past; the Thrask the far side
    const a = ((fleet ? 205 : 320) + (i - (nEach - 1) / 2) * (fleet ? 15 : 13) + (rand() - 0.5) * 6) * Math.PI / 180;
    const d = ringR + rand() * 1400, len = 900 + rand() * 900;
    // the registry's hulls, twelve years dead (far off the line: the low-detail build, no drifting fragments)
    const id = fleet ? (i % 3 === 1 ? 'thrask.cruiser' : 'thrask.dreadnought') : (i % 3 === 1 ? 'coalition.battleship' : 'coalition.cruiser');
    // every third hull broke in two and only one half is here (the same one draw from the stream either way)
    const half = i % 3 === 2 ? (fleet ? 'engines' : 'bow') : null;
    const o = { glow, rand, quality: 'low' as const, length: len, state: 'wrecked' as const, fragments: false, materials: fleet ? mats.thr : mats.coal };
    const ship = half ? brokenHalf(id, half, o) : buildCapital(id, o);
    const grp = ship.group, x0 = half ? len * 0.02 : -len * 0.45, xs = half ? len * 0.46 : len * 0.9;
    if (half) torn.push({ grp, len, fleet }); for (const l of ship.lights) l.sp.visible = false; // dark until the battlefield wakes
    grp.position.set(H.x + Math.cos(a) * d, H.y + (rand() - 0.45) * 1300, H.z + Math.sin(a) * d);
    grp.lookAt(H); grp.rotateY(Math.PI / 2 + (rand() - 0.5) * 0.9); grp.rotateX((rand() - 0.5) * 0.7); grp.rotateZ((rand() - 0.5) * 0.5);
    g.add(grp);
    const lights: THREE.Sprite[] = [];
    for (let k = 0; k < (low ? 4 : 7); k++) {
      const sp = glowSprite(glow, k % 3 ? VIOLET : HEART_HOT, len * (0.06 + rand() * 0.05), 0); (sp.material as THREE.SpriteMaterial).fog = false;
      sp.position.set(x0 + (k / 6) * xs, (rand() - 0.3) * len * 0.08, (rand() - 0.5) * len * 0.12); grp.add(sp); lights.push(sp);
    }
    const aura = glowSprite(glow, VIOLET, len * 1.1, 0); (aura.material as THREE.SpriteMaterial).fog = false; aura.position.x = x0 + xs / 2; grp.add(aura);
    wrecks.push({ group: grp, lights, aura, order: 0 });
    yield;
  }
  // they wake in turn, both fleets alternating, the nearest to the start line first
  const start = track.toWorld(0, 0, 0, new THREE.Vector3());
  [...wrecks].sort((x, y) => x.group.position.distanceTo(start) - y.group.position.distanceTo(start)).forEach((w, i) => { w.order = i; });
  // the plating each broken hull shed at its break, hanging off the torn end
  if (torn.length) {
    const fr = rng(1207), per = low ? 4 : 8, plateMat = new THREE.MeshStandardMaterial({ color: 0x6a6474, roughness: 0.8, metalness: 0.5, flatShading: true, vertexColors: true });
    const looks = (['section', 'slab', 'plate'] as const).map((k, j) => new THREE.InstancedMesh(fragmentGeometry(k, j % 2 ? STRIPES.thrask : STRIPES.coalition, 40 + j, 'field'), plateMat, torn.length * per));
    const n = [0, 0, 0];
    for (const t of torn) {
      t.grp.updateMatrixWorld(true);
      for (let k = 0; k < per; k++) {
        const j = (k + t.fleet) % 3, size = t.len * (0.02 + fr() * 0.03);
        _p.set(-t.len * (0.02 + fr() * 0.12), (fr() - 0.5) * t.len * 0.16, (fr() - 0.5) * t.len * 0.2).applyMatrix4(t.grp.matrixWorld);
        _q.setFromEuler(new THREE.Euler(fr() * 6, fr() * 6, fr() * 6));
        looks[j].setMatrixAt(n[j]++, _m.compose(_p, _q, _s.set(size, size * 0.8, size)));
      }
    }
    looks.forEach((m, j) => { m.count = n[j]; g.add(m); });
  }
  // --- the disc of wreckage: millions of pieces, as far as you can see
  const nChunks = low ? 900 : 2400, chunkMat = new THREE.MeshStandardMaterial({ color: 0x8a8494, roughness: 0.8, metalness: 0.4, flatShading: true });
  const chunks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.25, 0.7), chunkMat, nChunks); g.add(chunks);
  // every third piece is a length of hull or a bent stack of plates, so the disc reads as ships, not gravel
  const hullMat = chunkMat.clone(); hullMat.vertexColors = true;
  const hulls = (['section', 'slab', 'plate'] as const).map((k, j) => { const m = new THREE.InstancedMesh(fragmentGeometry(k, STRIPES.plain, 50 + j, 'field'), hullMat, Math.ceil(nChunks / 9)); g.add(m); return m; });
  const nHull = [0, 0, 0]; let nBox = 0;
  const col = new THREE.Color(), tones = [0x6a6474, 0x5a5466, 0x7a7080, 0x4a4656, 0x8a7a84];
  for (let i = 0; i < nChunks; i++) {
    const a = rand() * Math.PI * 2, d = 500 + Math.pow(rand(), 0.7) * (ringR + 1500), size = 4 + Math.pow(rand(), 3) * 60 * (0.4 + d / ringR);
    _p.set(H.x + Math.cos(a) * d, H.y + (rand() - 0.5) * (120 + d * 0.25), H.z + Math.sin(a) * d);
    // keep the racing line clear of scenery (the track has its own debris)
    let best = 1e9; for (let k = 0; k < 24; k++) best = Math.min(best, track.toWorld(k / 24 * track.length, 0, 0, _p2).distanceTo(_p));
    if (best < 260) _p.y += (_p.y >= H.y ? 1 : -1) * 320;
    // the lap winds about the Heart, so check it whole: lift a piece off the course, and shrink what still won't fit
    for (let k = 0; k < 4 && fitOutside(track, _p, size * 0.65) < size * 0.65; k++) _p.y += (_p.y >= H.y ? 1 : -1) * 200;
    const fit = Math.min(size, fitOutside(track, _p, size * 0.65) / 0.65);
    _q.setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
    col.setHex(tones[Math.floor(rand() * tones.length)]);
    if (i % 3 === 0) { const j = (i / 3) % 3, h = hulls[j], f = fit * 0.6; h.setMatrixAt(nHull[j], _m.compose(_p, _q, _s.set(f, f, f))); h.setColorAt(nHull[j]++, col.multiplyScalar(1.25)); }
    else { chunks.setMatrixAt(nBox, _m.compose(_p, _q, _s.set(fit, fit, fit))); chunks.setColorAt(nBox++, col); }
  }
  chunks.count = nBox; hulls.forEach((h, j) => { h.count = nHull[j]; });
  const nDust = low ? 5000 : 16000, dust = new Float32Array(nDust * 3);
  for (let i = 0; i < nDust; i++) {
    const a = rand() * Math.PI * 2, d = 300 + Math.pow(rand(), 0.6) * (ringR + 2500);
    dust.set([H.x + Math.cos(a) * d, H.y + (rand() - 0.5) * (80 + d * 0.3), H.z + Math.sin(a) * d], i * 3);
  }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  const dustMat = new THREE.PointsMaterial({ color: 0xc8b0e0, size: 2.6, map: glow, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  g.add(new THREE.Points(dg, dustMat));
  // --- ghost fire: tracers between the lines, replaying the opening volley a beat after each pulse
  const coal = wrecks.slice(0, nEach), thr = wrecks.slice(nEach), nShots = low ? 18 : 40;
  const shots = new Float32Array(nShots * 6), shotCol = new Float32Array(nShots * 6), delays: number[] = [];
  for (let i = 0; i < nShots; i++) {
    const from = (i % 2 ? thr : coal)[Math.floor(rand() * nEach)].group.position, to = (i % 2 ? coal : thr)[Math.floor(rand() * nEach)].group.position;
    shots.set([from.x, from.y, from.z, to.x, to.y, to.z], i * 6); delays.push(0.9 + rand() * 2.4);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(shots, 3)); sg.setAttribute('color', new THREE.BufferAttribute(shotCol, 3));
  const tracers = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  tracers.frustumCulled = false; g.add(tracers);

  let wakeAt = -1, finalAt = -1, lastLap = -1, lastCycle = -1, burstT = 9;
  const tc = new THREE.Color();
  return {
    group: g,
    update: (time, dt) => {
      const { lap, t, race, player } = clock(view, time);
      const hs = Track.heartState(lap, t), p = Track.heartPulse(lap);
      // the final lap and the wake (per player; the attract loop never wakes)
      const finalLap = !!race && !!player && lap === race.laps - 1;
      if (player && player.lap !== lastLap) { lastLap = player.lap; if (finalLap) finalAt = t; }
      if (!finalLap) { finalAt = -1; wakeAt = -1; }
      if (player?.awake && wakeAt < 0) wakeAt = t;
      state.awake = wakeAt >= 0;
      state.lit = finalAt < 0 ? 0 : Math.min(wrecks.length, Math.floor((t - finalAt - 1.5) / 1.1) + 1);
      if (state.awake) state.lit = wrecks.length;
      const sinceWake = wakeAt < 0 ? 1e9 : t - wakeAt;
      state.great = sinceWake < 3.2 ? 1 - sinceWake / 3.2 : 0;
      state.flood = wakeAt < 0 ? 0 : Math.min(1, sinceWake / 1.6);
      if (hs.on && hs.cycle !== lastCycle) { lastCycle = hs.cycle; burstT = 0; }
      burstT += dt; state.burst = Math.max(0, 1 - burstT / 0.9);
      // the core: brighter as it charges, a flash when it goes, white-hot once awake
      const beat = 0.5 + 0.5 * Math.sin(t * (2 + hs.charge * 10));
      // on the final lap the Heart brightens steadily until it wakes
      const rise = finalAt < 0 ? 0 : Math.min(1, (t - finalAt) / 16);
      const k = 0.55 + rise * 0.45 + hs.charge * 0.35 * beat + state.burst * 0.6 * comfort.flash + state.flood * 0.4;
      core.scale.setScalar(0.92 + hs.charge * 0.12 * beat + state.burst * 0.2);
      shells.forEach((m, i) => { m.scale.setScalar(1 + 0.08 * Math.sin(t * 0.7 + i) + state.burst * (0.3 + i * 0.2)); (m.material as THREE.MeshBasicMaterial).opacity = (0.12 - i * 0.03) * (0.7 + k); m.rotation.y = t * (0.05 + i * 0.03); });
      halo.material.opacity = Math.min(0.8, 0.3 + k * 0.42); halo.scale.setScalar(1250 + k * 700 + state.great * 2600);
      hot.material.opacity = Math.min(0.85, 0.4 + k * 0.35); hot.scale.setScalar(430 + k * 230);
      bridge.rotation.y = 0.2 + t * 0.03;
      // the beat, telegraphed: a ring draws in for three seconds, then a ring of force goes out past the orbit
      const warn = !hs.on && hs.charge > 0;
      (inRing.material as THREE.MeshBasicMaterial).opacity = warn ? 0.35 + hs.charge * 0.6 * (Math.sin(t * 24) > 0 ? 1 : 0.5) : 0;
      inRing.scale.setScalar(1600 - hs.charge * 1350);
      const outR = 160 + Math.min(1, burstT / 0.9) * 1500;
      (outRing.material as THREE.MeshBasicMaterial).opacity = state.burst * 0.95; outRing.scale.setScalar(outR);
      (outGlow.material as THREE.MeshBasicMaterial).opacity = state.burst * 0.45; outGlow.scale.setScalar(outR);
      // the great pulse: out across the whole battlefield
      const gR = 200 + (1 - state.great) * (ringR + 2500);
      (greatRing.material as THREE.MeshBasicMaterial).opacity = state.great > 0 ? Math.min(1, state.great * 1.6) : 0; greatRing.scale.setScalar(gR);
      (greatDisc.material as THREE.MeshBasicMaterial).opacity = state.great * 0.25; greatDisc.scale.setScalar(gR);
      // the wrecks wake one by one on the final lap, then stay lit (flickering, as if remembering)
      for (const w of wrecks) {
        const on = w.order < state.lit, since = finalAt < 0 ? 0 : t - finalAt - 1.5 - w.order * 1.1;
        const kk = on ? Math.min(1, Math.max(0, since / 0.6)) : 0;
        w.lights.forEach((l, i) => { l.material.opacity = kk * (0.65 + 0.35 * Math.sin(t * 3 + i * 1.7 + w.order)); });
        w.aura.material.opacity = kk * (0.18 + state.flood * 0.14 + (since < 0.8 && since > 0 ? (0.8 - since) * 0.6 : 0));
      }
      // ghost fire: from the second lap (or once woken), a beat after every pulse
      const sincePulse = (t + p.phase) % p.period; // seconds since this cycle's pulse began
      const ghosts = lap >= 1 || state.awake;
      for (let i = 0; i < nShots; i++) {
        const e = sincePulse - delays[i], a = ghosts && e > 0 && e < 0.5 ? (1 - e / 0.5) * (state.awake ? 1 : 0.7) : 0;
        tc.setHex(i % 2 ? TRACER : GHOST).multiplyScalar(a);
        shotCol.set([tc.r, tc.g, tc.b, tc.r * 0.3, tc.g * 0.3, tc.b * 0.3], i * 6);
      }
      sg.attributes.color.needsUpdate = true;
      dustMat.opacity = 0.45 + state.flood * 0.3 + state.burst * 0.2;
      dustMat.color.setHex(0xc8b0e0).lerp(tc.setHex(VIOLET), state.flood * 0.6);
    },
  };
}

/** a group placed at track distance s, in the track's frame there (X right, Y up, Z back down the track) */
function atTrack(track: Track, s: number) { const g = new THREE.Group(); track.toWorld(s, 0, 0, g.position); frameQuat(track, s, g.quaternion); return g; }

/**
 * A wreck line (the Coalition Line, the Thrask Line): great slabs of broken hull from the wall toward the line (solid,
 * even to a Ram Charge), wreck spars with a hook ring at the tip (hook one with no rival in range and the cable swings
 * you down the line past it), and the championship salvage strung out past each spar.
 */
export function wreckLine(track: Track, sec: Section, slabs: WreckSlab[], anchors: Anchor[], mats: VeilMaterials, glow: THREE.Texture, low: boolean, view: View): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  for (const w of slabs) {
    const at = atTrack(track, w.s); g.add(at);
    const ux = Math.cos(w.angle), uy = Math.sin(w.angle), out = 80; // the slab runs on out past the wall: it is part of a hull
    const len = w.depth + out, mid = R - w.depth + len / 2;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w.half * 2, len, w.thick + 6), w.fleet === 'thrask' ? mats.thrPlate : mats.coalPlate);
    slab.position.set(ux * mid, uy * mid, 0); slab.rotation.z = w.angle - Math.PI / 2; at.add(slab);
    // ribs behind it, and a hot torn edge facing the line (so you can see where it ends)
    for (const t of [-0.6, 0, 0.6]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(4, len, w.thick + 14), mats.spar);
      rib.position.set(ux * mid - uy * w.half * t, uy * mid + ux * w.half * t, 0); rib.rotation.z = w.angle - Math.PI / 2; at.add(rib);
    }
    const tipR = R - w.depth;
    for (const t of low ? [0] : [-0.6, 0, 0.6]) {
      const sp = glowSprite(glow, w.fleet === 'thrask' ? 0xff7a50 : 0x9ad8ff, 16, 0.7);
      sp.position.set(ux * tipR - uy * w.half * t, uy * tipR + ux * w.half * t, 0); at.add(sp);
    }
  }
  const ringGeo = new THREE.TorusGeometry(6, 1.2, 6, 20), sparGeo = new THREE.CylinderGeometry(2.2, 3.2, 1, 8);
  const spars: { a: Anchor; tip: THREE.Sprite; ring: THREE.Mesh; at: THREE.Group }[] = [];
  for (const a of anchors) {
    const at = atTrack(track, a.s); g.add(at);
    _p.set(a.ax, a.ay, 0); _p2.set(a.x, a.y, 0);
    const len = _p.distanceTo(_p2) + 60, dir = _p2.clone().sub(_p).normalize();
    const beam = new THREE.Mesh(sparGeo, mats.spar); beam.scale.y = len;
    beam.position.copy(_p2).addScaledVector(dir, -len / 2 + 4); beam.quaternion.setFromUnitVectors(Y, dir); at.add(beam);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: SPAR })); ring.position.copy(_p2); at.add(ring);
    const tip = glowSprite(glow, SPAR, 26, 0.8); tip.position.copy(_p2); at.add(tip);
    spars.push({ a, tip, ring, at });
  }
  // the cable, when the player's Tow Hook has a spar
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const cable = new THREE.Line(cg, new THREE.LineBasicMaterial({ color: SPAR, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  cable.frustumCulled = false; cable.visible = false; g.add(cable);
  const rgeo = new THREE.OctahedronGeometry(2.6, 0), rmat = new THREE.MeshStandardMaterial({ color: 0xe0c0ff, emissive: 0xa050ff, emissiveIntensity: 1.8, metalness: 0.8, roughness: 0.25 });
  const relics = track.pickups.filter(p => p.kind === 'relic' && p.s >= sec.s0 && p.s <= sec.s1 + 200);
  const rm = new THREE.InstancedMesh(rgeo, rmat, Math.max(1, relics.length)); rm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(rm);
  const halos = relics.map(p => { const sp = glowSprite(glow, VIOLET, 10, 0.7); track.toWorld(p.s, p.x, p.y, sp.position); g.add(sp); return sp; });
  return {
    group: g,
    update: time => {
      const { player, t } = clock(view, time);
      const lap = player?.lap ?? 0;
      relics.forEach((p, i) => {
        const taken = !!player?.collected.has(`${lap}:${p.id}`);
        track.toWorld(p.s, p.x, p.y, _p); _q.setFromAxisAngle(Y, t * 2.4 + p.id);
        rm.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(taken ? 0.0001 : 1 + Math.sin(t * 5 + p.id) * 0.15)));
        halos[i].material.opacity = taken ? 0 : 0.5 + 0.3 * Math.sin(t * 5 + p.id);
      });
      rm.instanceMatrix.needsUpdate = true;
      const held = player?.hookAnchor ?? null;
      for (const s of spars) {
        const live = s.a === held, near = player ? track.delta(player.progress, s.a.s) : -1;
        const inRange = !!player && player.ability === 'towHook' && player.abilityReady && near > 55 && near < 360;
        s.tip.material.opacity = live ? 1 : inRange ? 0.6 + 0.4 * Math.sin(t * 12) : 0.55;
        s.tip.scale.setScalar(live ? 44 : inRange ? 34 : 24);
        (s.ring.material as THREE.MeshBasicMaterial).color.setHex(live ? 0xffffff : SPAR);
      }
      cable.visible = !!held && !!player;
      if (held && player) {
        const arr = cg.attributes.position.array as Float32Array;
        track.toWorld(player.progress, player.x, player.y, _p); track.toWorld(held.s, held.x, held.y, _p2);
        arr.set([_p.x, _p.y, _p.z, _p2.x, _p2.y, _p2.z]); cg.attributes.position.needsUpdate = true;
      }
    },
  };
}

/**
 * Ghost fire (the Battle Line, First Shot Straight): from the second lap, the battle replays a beat after every pulse,
 * shots across the line where the real ones went twelve years ago. A thin violet trace while it is about to fire (the
 * warning), then a hot red-pink beam while it is solid.
 */
export function echoFire(track: Track, beams: Beam[], glow: THREE.Texture, view: View): SetPiece {
  const g = new THREE.Group(), R = track.def.radius;
  const geo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
  // front faces only: a camera inside a beam (the beam on you) sees through its walls instead of a white-out
  const mk = (color: number) => { const mat = additive(color, 1); mat.side = THREE.FrontSide; const m = new THREE.InstancedMesh(geo, mat, Math.max(1, beams.length)); m.frustumCulled = false; return m; };
  const core = mk(0xffffff), halo = mk(GHOST);
  const mats: THREE.Matrix4[] = [], ends: THREE.Sprite[] = [];
  for (const b of beams) {
    const dx = Math.cos(b.angle), dy = Math.sin(b.angle), nx = -dy, ny = dx, far = R + 900;
    track.toWorld(b.s, nx * b.c - dx * far, ny * b.c - dy * far, _p); track.toWorld(b.s, nx * b.c + dx * far, ny * b.c + dy * far, _p2);
    const dir = _p2.clone().sub(_p), len = dir.length(); dir.normalize();
    mats.push(new THREE.Matrix4().compose(_p.clone().addScaledVector(dir, len / 2), new THREE.Quaternion().setFromUnitVectors(Y, dir), new THREE.Vector3(1, len, 1)));
    const sp = glowSprite(glow, GHOST, 40, 0); track.toWorld(b.s, nx * b.c - dx * R, ny * b.c - dy * R, sp.position); g.add(sp); ends.push(sp);
  }
  g.add(halo, core);
  const c = new THREE.Color();
  return {
    group: g,
    update: time => {
      const { lap, t } = clock(view, time);
      beams.forEach((b, i) => {
        const ch = Track.echoCharge(b, lap, t), live = Track.echoOn(-b.pulse.phase, lap, t);
        mats[i].decompose(_p, _q, _s);
        const cw = live ? b.radius * 0.45 : ch > 0 ? 0.3 + ch * 0.5 : 0.0001, hw = live ? b.radius * 1.25 : 0.0001;
        core.setMatrixAt(i, _m.compose(_p, _q, _s.set(cw, _s.y, cw)));
        halo.setMatrixAt(i, _m.compose(_p, _q, _s.set(hw, _s.y, hw)));
        core.setColorAt(i, live ? c.setRGB(1, 0.75, 0.9) : c.setHex(VIOLET).multiplyScalar(ch * (Math.sin(t * 30) > 0 ? 0.9 : 0.5)));
        halo.setColorAt(i, c.setHex(GHOST).multiplyScalar(live ? 0.2 : 0));
        ends[i].material.opacity = live ? 1 : ch * 0.6; ends[i].scale.setScalar(live ? 70 : 24 + ch * 30);
      });
      for (const m of [core, halo]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    },
  };
}

/** The Battle Line: the turrets that still answer Node 0 (see the Silent Choir), and the line's ghost fire. */
export function battleLine(track: Track, guns: LockGun[], echoes: Beam[], mats: VeilMaterials, glow: THREE.Texture, view: View): SetPiece {
  const g = new THREE.Group();
  const battery = gunBattery(track, guns, mats.choir, glow, interceptorGeometry(), view), fire = echoFire(track, echoes, glow, view);
  g.add(battery.group, fire.group);
  return { group: g, update: (t, dt) => { battery.update(t, dt); fire.update(t, dt); } };
}

/**
 * The Pulse Corridor: the spoke that runs straight at the Heart. Rings of light down the route that run inward in time
 * with the charge, red when a pulse is due, and flood white when it goes: nobody in there wants to be caught by it.
 */
export function pulseCorridor(track: Track, fork: Fork, glow: THREE.Texture, low: boolean, view: View): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, rt = fork.routes.find(r => r.style === 'pulse')!;
  const step = low ? 120 : 70, rings: { s: number; m: THREE.Mesh }[] = [];
  const span = ((rt.a1 - rt.a0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) || Math.PI * 2;
  const geo = new THREE.TorusGeometry(R - 3, 1.2, 4, 40, span);
  for (let s = fork.s0 + 40; s < fork.s1 - 20; s += step) {
    const at = atTrack(track, s); g.add(at);
    const m = new THREE.Mesh(geo, additive(VIOLET, 0.3)); m.rotation.z = rt.a0; at.add(m); rings.push({ s, m });
  }
  // a wash of light filling the corridor when it pulses
  const wash: THREE.Sprite[] = [];
  for (let s = fork.s0 + 100; s < fork.s1; s += 260) {
    const sp = glowSprite(glow, HEART_HOT, R * 3, 0); track.toWorld(s, Math.cos(rt.mid) * R * 0.5, Math.sin(rt.mid) * R * 0.5, sp.position); g.add(sp); wash.push(sp);
  }
  const c = new THREE.Color();
  return {
    group: g,
    update: time => {
      const { lap, t } = clock(view, time), hs = Track.heartState(lap, t), L = fork.s1 - fork.s0;
      for (const r of rings) {
        const f = (r.s - fork.s0) / L, run = 0.5 + 0.5 * Math.sin(t * 6 + f * 18); // light running down toward the Heart
        const mat = r.m.material as THREE.MeshBasicMaterial;
        if (hs.on) { mat.color.setHex(HEART_HOT); mat.opacity = 0.9; }
        else if (hs.charge > 0) { mat.color.copy(c.setHex(WARN)); mat.opacity = 0.25 + hs.charge * 0.6 * (Math.sin(t * 20) > 0 ? 1 : 0.4); }
        else { mat.color.setHex(VIOLET); mat.opacity = 0.18 + run * 0.25; }
      }
      for (const w of wash) w.material.opacity = hs.on ? 0.55 : hs.charge * 0.12;
    },
  };
}

/**
 * The Heart Orbit: a curve round the Heart in its gravity well. Lights mark the inner lane on the Heart's side (the
 * gravity sling), going red while a pulse is due; the pulse slams it. Heavy dust streams inward, toward the Heart.
 */
export function heartOrbit(track: Track, sec: Section, glow: THREE.Texture, low: boolean, view: View): SetPiece {
  const g = new THREE.Group(), R = track.def.radius, step = low ? 30 : 18;
  const pos: number[] = [], edge: number[] = [];
  for (let s = sec.s0; s < sec.s1; s += step) {
    const [hx, hy] = track.heartDir(s), px = -hy, py = hx;
    for (const side of [-1, 1]) { track.toWorld(s, hx * R * 0.72 + px * side * R * 0.5, hy * R * 0.72 + py * side * R * 0.5, _p); pos.push(_p.x, _p.y, _p.z); }
    track.toWorld(s, hx * R * WELL.lane + px * R * 0.7, hy * R * WELL.lane + py * R * 0.7, _p); edge.push(_p.x, _p.y, _p.z);
    track.toWorld(s, hx * R * WELL.lane - px * R * 0.7, hy * R * WELL.lane - py * R * 0.7, _p); edge.push(_p.x, _p.y, _p.z);
  }
  const mk = (arr: number[], color: number, size: number) => {
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const m = new THREE.PointsMaterial({ color, size, map: glow, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    g.add(new THREE.Points(bg, m)); return m;
  };
  const lane = mk(pos, VIOLET, 5), line = mk(edge, HEART_HOT, 3);
  return {
    group: g,
    update: time => {
      const { lap, t } = clock(view, time), hs = Track.heartState(lap, t);
      if (hs.on) { lane.color.setHex(HEART_HOT); lane.opacity = 1; lane.size = 9; }
      else if (hs.charge > 0) { lane.color.setHex(WARN); lane.opacity = 0.5 + 0.5 * (Math.sin(t * 22) > 0 ? hs.charge : 0.2); lane.size = 5 + hs.charge * 3; }
      else { lane.color.setHex(VIOLET); lane.opacity = 0.55 + 0.25 * Math.sin(t * 3); lane.size = 5; }
      line.opacity = 0.35 + 0.2 * Math.sin(t * 5);
    },
  };
}

/** First Shot Straight: the line the first shot took, traced red down the middle, and its ghost fire. */
export function firstShotStraight(track: Track, sec: Section, echoes: Beam[], glow: THREE.Texture, view: View): SetPiece {
  const g = new THREE.Group(), pos: number[] = [];
  for (let s = sec.s0; s < sec.s1; s += 12) { const [cx, cy] = track.gateOffset(s, false); track.toWorld(s, cx, cy + 22, _p); pos.push(_p.x, _p.y, _p.z); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: TRACER, size: 3, map: glow, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  g.add(new THREE.Points(bg, mat));
  const fire = echoFire(track, echoes, glow, view); g.add(fire.group);
  return {
    group: g,
    update: (time, dt) => {
      const { player, t } = clock(view, time);
      mat.opacity = 0.3 + 0.25 * Math.sin(t * 2 - (player?.progress ?? 0) * 0.01) + (player?.awake ? 0.3 : 0);
      mat.color.setHex(player?.awake ? HEART_HOT : TRACER);
      fire.update(time, dt);
    },
  };
}
