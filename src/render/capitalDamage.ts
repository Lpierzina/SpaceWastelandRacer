import * as THREE from 'three';
import { HullKit, bevelBoxGeometry, type HullMats, type Mat } from './hullKit';
import type { Quality } from '../core/save';
import { fastRays } from './fastRay';

/**
 * Battle damage and twelve years of drift, for any hull the registry builds.
 *
 * - **damaged** (the battle): hull breaches with torn armour curling out of them, burning rims, exposed ribs, fires,
 *   venting atmosphere, electrical arcs and loose plates drifting away.
 * - **wrecked** (twelve years later): bigger, colder breaches with severed ribs and scorch round them, missing
 *   armour, floating fragments, salvage cut-marks with a beacon, and the odd emergency light still blinking.
 *
 * Breach sites are found by casting rays at the built hull, so they sit on its real surface whatever its shape.
 * Everything is merged per material, so a damaged ship costs a few draw calls more than an intact one, plus sprites.
 */

export type HullState = 'intact' | 'damaged' | 'wrecked';

export interface BreachSite { p: THREE.Vector3; n: THREE.Vector3; r: number }

export interface DamageFx {
  group: THREE.Group;
  sites: BreachSite[];
  /** scorch fields without a hole (wrecks) */
  fields: BreachSite[];
  /** the hull materials with this ship's damage painted on: put them on the hull's meshes */
  mats: HullMats | null;
  /** emergency lights and salvage beacons (wrecked): positions for the ship's blinking lights */
  beacons: { p: THREE.Vector3; color: number; size: number }[];
  update(t: number): void;
}

export interface DamageOpts {
  state: HullState;
  /** the built hull, to find its surface */
  hull: THREE.Object3D;
  mats: HullMats;
  /** beam: the scale of the breaches */
  B: number;
  glow: THREE.Texture;
  rand: () => number;
  quality: Quality;
  x0: number; x1: number;
  /** the side a broken half was cut on (the cut is at x = 0) */
  half?: 'bow' | 'stern';
  /** collision boxes from the hull kit: a cut half gets torn plates and severed ribs round each box at the cut */
  boxes: { c: THREE.Vector3; s: THREE.Vector3 }[];
  /** drifting fragments round the hull (off for wrecks beside a racing tube: they keep their own debris clear) */
  fragments?: boolean;
  /** engine glow sprites, so a damaged ship's engines can falter */
  engines?: THREE.Sprite[];
  /** a wreck the Belt has already worked: salvage cut-marks and beacons (default on; off for a wreck nobody has claimed) */
  salvaged?: boolean;
  /** damaged, but days on and nobody aboard: the fires are out and the rims cold (the same breaches as in the battle) */
  cold?: boolean;
}

const Z = new THREE.Vector3(0, 0, 1);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3();
const frac = (x: number) => x - Math.floor(x);

/** put a piece built in a breach's own frame (+Z out of the hull) onto the hull at p, facing n */
function place(k: HullKit, mat: Mat, g: THREE.BufferGeometry, p: THREE.Vector3, n: THREE.Vector3, spin: number) {
  if (!k.inRange(p.x)) { g.dispose(); return; }
  _q.setFromUnitVectors(Z, n).multiply(_q2.setFromAxisAngle(Z, spin));
  g.applyMatrix4(_m.compose(p, _q, _s));
  k.parts[mat].push(g);
}

function spriteOf(glow: THREE.Texture, color: number, size: number, p: THREE.Vector3, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity }));
  s.position.copy(p); s.scale.setScalar(size); return s;
}

/** the most scorch marks one hull's materials carry (a uniform array) */
export const MAX_SCORCH = 32;
const SC_VERT_PARS = 'varying vec3 vScPos; varying vec3 vScNrm;';
const SC_VERT = `
  vScPos = transformed; vScNrm = objectNormal;
  #ifdef USE_INSTANCING
    vScPos = (instanceMatrix * vec4(transformed, 1.0)).xyz; vScNrm = mat3(instanceMatrix) * objectNormal;
  #endif`;
const SC_FRAG_PARS = `
varying vec3 vScPos; varying vec3 vScNrm;
uniform vec4 uScorch[${MAX_SCORCH}]; uniform vec4 uScorchN[${MAX_SCORCH}]; uniform float uHot; uniform float uGrime; uniform float uNoise;
float scHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float scNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(scHash(i), scHash(i + vec3(1,0,0)), f.x), mix(scHash(i + vec3(0,1,0)), scHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(scHash(i + vec3(0,0,1)), scHash(i + vec3(1,0,1)), f.x), mix(scHash(i + vec3(0,1,1)), scHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;
const SC_FRAG = `
  float scR = 0.0, scC = 0.0, scE = 0.0; vec3 scN = vScNrm / max(length(vScNrm), 1e-6);
  float scJ = (scNoise(vScPos / uNoise) - 0.5) * 0.5 + (scNoise(vScPos / (uNoise * 0.37) + 3.0) - 0.5) * 0.22; // ragged edges
  // unrolled (three's pragma): fixed indices into the arrays and no loop to run, which a software renderer does about
  // twice as fast; each mark is worked out exactly as in the loop it replaced
  #pragma unroll_loop_start
  for ( int i = 0; i < ${MAX_SCORCH}; i ++ ) {
    {
      vec4 s = uScorch[ UNROLLED_LOOP_INDEX ];
      if (!(s.w <= 0.0)) {
        vec4 sn = uScorchN[ UNROLLED_LOOP_INDEX ];
        float face = smoothstep(0.05, 0.45, dot(scN, sn.xyz));
        if (!(face <= 0.0)) {
          float d = length(vScPos - s.xyz) / s.w + scJ;
          scR = max(scR, face * (1.0 - smoothstep(0.3, 1.0, d)));
          if (sn.w > 0.0) {
            scC = max(scC, face * (1.0 - smoothstep(sn.w - 0.04, sn.w + 0.03, d)));
            scE = max(scE, face * smoothstep(sn.w - 0.02, sn.w + 0.03, d) * (1.0 - smoothstep(sn.w + 0.03, sn.w + 0.14, d)));
          }
        }
      }
    }
  }
  #pragma unroll_loop_end
  float scG = uGrime * smoothstep(0.3, 0.75, scNoise(vScPos / (uNoise * 6.0) + 7.0));
  diffuseColor.rgb *= (1.0 - 0.55 * scR) * (1.0 - scG);`;
// after lighting: soot dulls the reflections too, the core is a black hole, and a burning rim glows on top
const SC_OUT = `
  outgoingLight *= (1.0 - 0.6 * scR) * (1.0 - 0.97 * scC) * (1.0 - 0.5 * scG);
  outgoingLight += vec3(1.0, 0.34, 0.07) * scE * uHot;`;

/**
 * Per-ship copies of the hull materials with the damage painted on in the shader: scorch spreading from every breach
 * (on the faces that took it, not through the hull), a black core, a glowing rim while it still burns, and (wrecks)
 * patchy soot all over. It follows the real surface, so nothing hangs off an edge. Chains with the panel shader.
 */
export function scorchMaterials(mats: HullMats, sites: BreachSite[], fields: BreachSite[], hot: number, grime: number, core: number, noise: number): HullMats {
  const pos: THREE.Vector4[] = [], nrm: THREE.Vector4[] = [];
  const add = (s: BreachSite, k: number, c: number) => { if (pos.length < MAX_SCORCH) { pos.push(new THREE.Vector4(s.p.x, s.p.y, s.p.z, s.r * k)); nrm.push(new THREE.Vector4(s.n.x, s.n.y, s.n.z, c)); } };
  // the big breaches first, then the burnt-out fields, then the shrapnel holes, as far as the array goes
  const nBig = Math.min(sites.length, MAX_SCORCH - Math.min(fields.length, 8));
  for (const s of sites.slice(0, nBig)) add(s, 2.3, core);
  for (const s of fields) add(s, 1, 0);
  for (const s of sites.slice(nBig)) add(s, 2.3, core);
  while (pos.length < MAX_SCORCH) { pos.push(new THREE.Vector4()); nrm.push(new THREE.Vector4()); }
  const out = { ...mats };
  for (const key of ['hull', 'panel', 'dark', 'trim', 'paint'] as const) {
    const src = mats[key] as THREE.MeshStandardMaterial;
    if (!src.isMeshStandardMaterial) continue;
    const m = src.clone();
    m.onBeforeCompile = sh => {
      sh.uniforms.uScorch = { value: pos }; sh.uniforms.uScorchN = { value: nrm }; sh.uniforms.uHot = { value: hot }; sh.uniforms.uGrime = { value: grime }; sh.uniforms.uNoise = { value: noise };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SC_VERT_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SC_VERT);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SC_FRAG_PARS)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + SC_FRAG).replace('#include <opaque_fragment>', SC_OUT + '\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'scorch' + MAX_SCORCH;
    out[key] = m;
  }
  return out;
}

/** find breach sites on the hull's surface: rays at the flanks (mostly), the top and the belly */
export function findSites(hull: THREE.Object3D, count: number, rMin: number, rMax: number, rand: () => number, x0 = -Infinity, x1 = Infinity): BreachSite[] {
  hull.updateMatrixWorld(true);
  const solids: THREE.Mesh[] = [];
  hull.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !/-(glow|burn)$/.test(m.name) && !m.userData.noDetail) solids.push(m); });
  if (!solids.length) return [];
  fastRays(hull); // (and pointOnHull after it, on the same hull)
  const bb = new THREE.Box3(); for (const m of solids) bb.expandByObject(m);
  const lo = Math.max(bb.min.x, x0), hi = Math.min(bb.max.x, x1), span = hi - lo;
  if (span <= 0) return [];
  const ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(), out: BreachSite[] = [];
  for (let tries = 0; tries < count * 6 && out.length < count; tries++) {
    const x = lo + span * (0.06 + rand() * 0.88), side = rand(), r = rMin + rand() * (rMax - rMin);
    if (side < 0.84) { // a flank
      const s = side < 0.42 ? 1 : -1;
      o.set(x, bb.min.y * 0.55 + rand() * (bb.max.y * 0.55 - bb.min.y * 0.55), s * (bb.max.z + 50)); d.set(0, 0, -s);
    } else if (side < 0.97) { o.set(x, bb.max.y + 50, (rand() - 0.5) * bb.max.z * 0.8); d.set(0, -1, 0); }
    else { o.set(x, bb.min.y - 50, (rand() - 0.5) * bb.max.z * 0.6); d.set(0, 1, 0); }
    ray.set(o, d);
    const hit = ray.intersectObjects(solids, false)[0];
    if (!hit || !hit.face) continue;
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (n.dot(d) > -0.45) continue; // grazing: a breach would float off the hull
    if (out.some(s => s.p.distanceTo(hit.point) < (s.r + r) * 1.15)) continue;
    out.push({ p: hit.point.clone(), n, r });
  }
  return out;
}

const _ray = new THREE.Raycaster(), hitP = new THREE.Vector3(), hitN = new THREE.Vector3();
/** is there hull surface at p, facing about n? (puts it in hitP, hitN) */
function pointOnHull(hull: THREE.Object3D, p: THREE.Vector3, n: THREE.Vector3): boolean {
  _ray.set(n.clone().multiplyScalar(30).add(p), n.clone().negate()); _ray.far = 60;
  const h = _ray.intersectObject(hull, true).find(x => !/-(glow|burn)$/.test(x.object.name) && x.face);
  if (!h) return false;
  hitN.copy(h.face!.normal).transformDirection(h.object.matrixWorld);
  if (hitN.dot(n) < 0.7) return false;
  hitP.copy(h.point); return true;
}

/** build the damage for one hull (or one half of it) */
export function damageHull(o: DamageOpts): DamageFx {
  const { state, B, rand, quality: q, glow } = o, group = new THREE.Group(); group.name = 'damage';
  const fx: DamageFx = { group, sites: [], fields: [], mats: null, beacons: [], update: () => {} };
  if (state === 'intact') return fx;
  const wrecked = state === 'wrecked';
  const count = wrecked ? (q === 'low' ? 9 : q === 'medium' ? 14 : 18) : (q === 'low' ? 5 : q === 'medium' ? 8 : 10);
  const big = findSites(o.hull, count, B * (wrecked ? 0.14 : 0.09), B * (wrecked ? 0.34 : 0.2), rand, o.x0, o.x1);
  // each big breach has a smaller one or two beside it: shrapnel from the same hit
  const sites = [...big];
  for (const b of big) for (let i = 0; i < (wrecked ? 2 : 1); i++) {
    const t = new THREE.Vector3().crossVectors(b.n, Math.abs(b.n.y) > 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
    t.applyAxisAngle(b.n, rand() * Math.PI * 2);
    const r = b.r * (0.25 + rand() * 0.25), p = t.multiplyScalar(b.r * (1.5 + rand() * 0.8) + r).add(b.p);
    if (o.hull && pointOnHull(o.hull, p, b.n)) sites.push({ p: hitP.clone(), n: hitN.clone(), r });
  }
  fx.sites = sites;

  const k = new HullKit(rand, o.x0, o.x1);      // torn plates, ribs, holes, embers, salvage marks
  for (const { p, n, r } of sites) {
    const off = r * 0.03, spin = rand() * Math.PI * 2;
    // (the scorch and the black core are painted on in the hull's shader: scorchMaterials)
    // torn armour curling out round the rim (a deck that took a hit from above caves in instead)
    const nP = 5 + Math.floor(rand() * 4), caved = wrecked && n.y > 0.7 && rand() < 0.6;
    for (let i = 0; i < nP; i++) {
      if (rand() < 0.2) continue;
      const a = (i / nP) * Math.PI * 2 + rand() * 0.5, w = r * (0.25 + rand() * 0.3), h = r * (0.12 + rand() * 0.2);
      const g = bevelBoxGeometry(w, h, Math.max(0.4, r * 0.05), r * 0.015);
      g.translate(0, h / 2, 0); g.rotateX(caved ? -(0.4 + rand() * 0.6) : 0.25 + rand() * (wrecked ? 0.6 : 0.5)); g.translate(0, r * (0.72 + rand() * 0.2), off); g.rotateZ(a - Math.PI / 2);
      const r3 = rand(); place(k, r3 < 0.45 ? 'panel' : r3 < 0.7 ? 'trim' : 'hull', g, p, n, spin);
    }
    // exposed ribs across the hole, and a severed one standing out of it
    const nR = wrecked ? 3 : 2;
    for (let i = 0; i < nR; i++) {
      const g = new THREE.BoxGeometry(r * 2.1, r * 0.07, r * 0.09); g.translate(0, (i - (nR - 1) / 2) * r * 0.55, -r * 0.12); g.rotateZ(rand() * 0.3);
      place(k, i % 2 ? 'trim' : 'dark', g, p, n, spin);
    }
    const st = new THREE.BoxGeometry(r * 0.07, r * 0.07, r * (0.5 + rand() * 0.5)); st.translate(0, 0, r * 0.3); st.rotateY(0.4 + rand() * 0.5); st.translate(r * 0.4, 0, 0);
    place(k, 'dark', st, p, n, spin + rand() * 6);
    // in the battle: the rim still burning
    if (!wrecked && rand() < 0.7) {
      const ring = new THREE.TorusGeometry(r * 0.86, r * 0.05, 4, 16, 3.2 + rand() * 2.6); ring.translate(0, 0, off * 1.2);
      place(k, o.cold ? 'dark' : 'burn', ring, p, n, spin);
    }
  }
  // wrecks: wide scorch fields where fires burned out years ago, no hole under them
  if (wrecked) fx.fields = findSites(o.hull, Math.ceil(count * 0.6), B * 0.3, B * 0.6, rand, o.x0, o.x1);
  // a broken half: torn plates and severed ribs round each section at the cut
  if (o.half) {
    const dir = o.half === 'bow' ? -1 : 1, X = new THREE.Vector3(dir, 0, 0);
    for (const b of o.boxes) {
      const edge = dir < 0 ? b.c.x - b.s.x / 2 : b.c.x + b.s.x / 2;
      if (Math.abs(edge) > 2) continue;
      const ry = b.s.y / 2, rz = b.s.z / 2, nPet = q === 'low' ? 10 : 18, m = Math.min(ry, rz);
      if (m < B * 0.08) continue; // thin decks and keels: the cap is enough
      for (let i = 0; i < nPet; i++) {
        if (rand() < 0.3) continue; // gaps where the plating tore away
        const a = (i / nPet) * Math.PI * 2 + rand() * 0.3, w = m * (0.15 + rand() * 0.2), h = m * (0.05 + rand() * (rand() < 0.25 ? 0.3 : 0.13));
        const g = bevelBoxGeometry(w, h, Math.max(0.5, B * 0.012), B * 0.004);
        g.translate(0, h / 2, 0); g.rotateX(0.1 + rand() * 0.6); g.rotateY((rand() - 0.5) * 0.5); // splay out of the cut, twisted
        // in the cut's frame: +Z out along X, the rim an ellipse
        g.rotateZ(a - Math.PI / 2); g.translate(Math.cos(a) * rz * 0.94, Math.sin(a) * ry * 0.94, 0);
        g.applyMatrix4(_m.compose(_v.set(edge, b.c.y, b.c.z), _q.setFromUnitVectors(Z, X), _s));
        k.parts[rand() < 0.5 ? 'hull' : 'panel'].push(g);
      }
      // the decks and bulkheads inside, showing in the cut, each torn off at its own length
      const decks = Math.max(2, Math.round(b.s.y / (B * 0.12)));
      for (let i = 1; i < decks; i++) {
        const y = b.c.y - ry + (i / decks) * b.s.y, len = B * (0.02 + rand() * 0.1), wz = b.s.z * (0.7 + rand() * 0.22);
        const g = new THREE.BoxGeometry(len, Math.max(0.5, B * 0.01), wz); g.translate(edge + dir * len * 0.3, y, b.c.z + (rand() - 0.5) * b.s.z * 0.06);
        k.parts[i % 2 ? 'panel' : 'dark'].push(g);
      }
      for (let i = 0; i < 3; i++) {
        const len = B * (0.02 + rand() * 0.07), g = new THREE.BoxGeometry(len, b.s.y * (0.6 + rand() * 0.3), Math.max(0.5, B * 0.012));
        g.translate(edge + dir * len * 0.3, b.c.y, b.c.z + (rand() - 0.5) * b.s.z * 0.7); k.parts.dark.push(g);
      }
      for (let i = 0; i < (q === 'low' ? 4 : 8); i++) {
        const a = rand() * Math.PI * 2, len = B * (0.05 + rand() * 0.18);
        const g = new THREE.BoxGeometry(len, B * 0.012, B * 0.012); g.translate(dir * len * 0.4, 0, 0); // mostly out of the cut
        g.rotateY((rand() - 0.5) * 0.6); g.rotateZ((rand() - 0.5) * 0.5);
        g.translate(edge, b.c.y + Math.sin(a) * ry * (0.3 + rand() * 0.6), b.c.z + Math.cos(a) * rz * (0.3 + rand() * 0.6));
        k.parts[i % 2 ? 'trim' : 'dark'].push(g);
      }
    }
  }
  // wrecked: salvage cut-marks beside a few flank breaches, each with an amber beacon
  if (wrecked) {
    let marks = 0;
    if (o.salvaged ?? true) for (const s of sites) {
      if (marks >= (q === 'low' ? 1 : 3) || Math.abs(s.n.z) < 0.75) continue;
      const w = s.r * 1.8, h = s.r * 1.1, t = Math.max(0.5, s.r * 0.05), dx = s.r * 2.6 * (rand() < 0.5 ? -1 : 1);
      for (const [bw, bh, x, y] of [[w, t, 0, h / 2], [w, t, 0, -h / 2], [t, h, w / 2, 0], [t, h, -w / 2, 0]] as const) {
        const g = new THREE.BoxGeometry(bw, bh, t); g.translate(dx + x, y, s.r * 0.03);
        place(k, 'paint', g, s.p, s.n, 0);
      }
      _v.set(dx, h / 2 + s.r * 0.3, s.r * 0.2).applyQuaternion(_q.setFromUnitVectors(Z, s.n)).add(s.p);
      if (k.inRange(_v.x)) fx.beacons.push({ p: _v.clone(), color: 0xffa030, size: B * 0.08 });
      marks++;
    }
    // the odd emergency light still running, twelve years on
    for (const s of sites.slice(0, q === 'low' ? 1 : 2)) fx.beacons.push({ p: s.n.clone().multiplyScalar(s.r * 0.4).add(s.p), color: 0xff3020, size: B * 0.06 });
  }

  fx.mats = scorchMaterials(o.mats, sites, fx.fields, wrecked || o.cold ? 0 : 1.1, wrecked ? 0.5 : 0.1, wrecked ? 0.42 : 0.3, B * 0.08);
  const salvage = new THREE.MeshStandardMaterial({ color: 0xff7a1e, emissive: 0xff6a10, emissiveIntensity: 0.35, roughness: 0.6, metalness: 0.2 });
  const built = k.build({ ...fx.mats, paint: salvage }, 'damage');
  for (const m of built.children) { m.userData.noGreeble = true; m.userData.noDetail = true; }
  group.add(built);

  // effects: fires and venting in the battle; arcs; loose plates drifting off
  const fires: { sp: THREE.Sprite; ph: number; base: number }[] = [];
  const vents: { sp: THREE.Sprite; p: THREE.Vector3; n: THREE.Vector3; r: number; ph: number }[] = [];
  const arcs: { sp: THREE.Sprite; ph: number }[] = [];
  if (!wrecked) {
    for (const s of sites) {
      if (!k.inRange(s.p.x)) continue;
      if (rand() < 0.5) { const sp = spriteOf(glow, rand() < 0.5 ? 0xff6a20 : 0xffa040, s.r * 1.5, _v.copy(s.n).multiplyScalar(s.r * 0.3).add(s.p)); group.add(sp); fires.push({ sp, ph: rand() * 9, base: s.r * 1.5 }); }
      if (vents.length < 3 && rand() < 0.4) { const sp = spriteOf(glow, 0xcfe4ff, s.r, s.p, 0.4); group.add(sp); vents.push({ sp, p: s.p, n: s.n, r: s.r, ph: rand() }); }
      if (arcs.length < 3 && rand() < 0.35) { const sp = spriteOf(glow, 0xa8d8ff, s.r * 1.4, _v.copy(s.n).multiplyScalar(s.r * 0.2).add(s.p), 0); group.add(sp); arcs.push({ sp, ph: rand() * 100 }); }
    }
  }
  if (o.cold) for (const f of [...fires, ...vents, ...arcs]) f.sp.visible = false; // (built all the same, so the stream runs as in the battle)
  type Frag = { p: THREE.Vector3; v: THREE.Vector3; rot: THREE.Euler; w: THREE.Vector3; s: number };
  let drift: { mesh: THREE.InstancedMesh; base: Frag[] } | null = null;
  if ((o.fragments ?? true) && sites.length) {
    const n = wrecked ? (q === 'low' ? 14 : q === 'medium' ? 30 : 46) : (q === 'low' ? 8 : 18);
    const mesh = new THREE.InstancedMesh(bevelBoxGeometry(1, 0.35, 0.7, 0.08), fx.mats.hull, n);
    mesh.userData.noGreeble = true; mesh.userData.noDetail = true;
    const base: Frag[] = [];
    for (let i = 0; i < n; i++) {
      const s = sites[Math.floor(rand() * sites.length)];
      const p = s.n.clone().multiplyScalar(s.r * (1.2 + rand() * (wrecked ? 8 : 3))).add(s.p).add(_v.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(s.r * 3));
      if (!k.inRange(p.x)) continue;
      base.push({ p, v: s.n.clone().multiplyScalar(B * (0.002 + rand() * 0.006)), rot: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6), w: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.6), s: B * (0.012 + rand() * 0.045) });
    }
    mesh.count = base.length;
    const sc3 = new THREE.Vector3(), e = new THREE.Euler();
    const put = (t: number) => {
      base.forEach((b, i) => {
        _v.copy(b.v).multiplyScalar(wrecked ? 0 : t).add(b.p);
        _q.setFromEuler(e.set(b.rot.x + b.w.x * t, b.rot.y + b.w.y * t, b.rot.z + b.w.z * t));
        mesh.setMatrixAt(i, _m.compose(_v, _q, sc3.setScalar(b.s)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    put(0);
    if (base.length) { group.add(mesh); drift = { mesh, base }; fx.update = put; }
  }
  // a damaged ship's engines falter: one is dying, the others stutter
  const engines = !wrecked ? (o.engines ?? []).map((sp, i) => ({ sp, base: sp.material.opacity, dying: i === 0, ph: rand() * 50 })) : [];
  const moveDrift = drift ? fx.update : null;
  fx.update = (t: number) => {
    moveDrift?.(t);
    for (const f of fires) { const k2 = 0.55 + 0.45 * Math.sin(t * 13 + f.ph) * Math.sin(t * 7.3 + f.ph * 2); f.sp.material.opacity = 0.3 + 0.45 * k2; f.sp.scale.setScalar(f.base * (0.85 + 0.3 * k2)); }
    for (const v of vents) { const kk = frac(t * 0.4 + v.ph); v.sp.position.copy(v.n).multiplyScalar(v.r * (0.4 + kk * 7)).add(v.p); v.sp.scale.setScalar(v.r * (1 + kk * 5)); v.sp.material.opacity = (1 - kk) * 0.35; }
    for (const a of arcs) a.sp.material.opacity = frac(Math.sin(Math.floor(t * 24) + a.ph) * 43758.5) > 0.86 ? 0.9 : 0;
    for (const e of engines) {
      const n = frac(Math.sin(Math.floor(t * 12) + e.ph) * 43758.5);
      e.sp.material.opacity = e.base * (e.dying ? (n > 0.55 ? 0.35 : 0.05) : (n > 0.15 ? 1 : 0.45));
    }
  };
  return fx;
}
