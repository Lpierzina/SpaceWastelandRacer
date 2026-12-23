import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Particles } from './battle';
import { EVA, bakeFigure, character, crewLook, rigOf, solidFigure, type Look } from './characters';
import { blink, comfort } from './comfort';
import { rng } from '../core/rng';

/**
 * The Dauntless's broken ends, from the moment the torpedo breaks her (cutscene.ts): her air blowing out of both cut
 * faces in white plumes that glitter with ice, sparks off severed lines, red emergency strobes in the open decks, and
 * what the air carries out with it: cargo crates, lockers, crew seats, lengths of pipe, loose paper, and her crew,
 * tumbling. One of them, in a pressure suit, drifts past the lens in the close-up, its beacon still blinking.
 *
 * Nothing graphic: whole figures, limp, in the drifting posture a body takes in zero g (arms floating up, knees and
 * hips bent), most of them suited and helmeted; those in uniform have their eyes closed.
 *
 * Each half keeps what it throws out in its own frame (the halves drift and turn slowly; what leaves them keeps with
 * them). Everything moves on its own clock from the moment it leaves, its place and turn worked out from the time, so
 * a seek plays the same. Its own random stream: nothing here changes the battle's.
 */

/** the middle of the bow's broken end, in its frame: what the close shots look back at */
export const FACE_MID = new THREE.Vector3(0, 10, 40);
const UP = new THREE.Vector3(0, 1, 0);
/** where the cut faces are, in each half's frame: x = 0, the decks within these heights and widths */
const FACE = { y: [-92, 82] as const, z: [-150, 150] as const };
/** the crew are drawn this much over life size, so a body reads at the distances the camera keeps */
const BODY = 2.0;
/** a figure's hips above its feet (its origin): bodies turn about here, near their middle */
const HIPS = 0.95;

interface Drifter { look: number; t0: number; p: THREE.Vector3; v: THREE.Vector3; axis: THREE.Vector3; rate: number; q0: THREE.Quaternion; s: number }
interface Half { g: THREE.Group; n: number; cargo: THREE.InstancedMesh[]; items: Drifter[]; vents: { p: THREE.Vector3; d: THREE.Vector3; w: number; ph: number }[]; strobes: { sp: THREE.Sprite; ph: number; rate: number }[]; acc: number[] }

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const VAPOUR = new THREE.Color(0.16, 0.17, 0.2), VAPOUR_WARM = new THREE.Color(0.2, 0.13, 0.09), BURST = new THREE.Color(0.22, 0.23, 0.27), ICE = new THREE.Color(0.75, 0.88, 1.0), SPARK = new THREE.Color(1, 0.72, 0.36);

/** a box at (x, y, z), painted one colour (r, g, b) */
function box(w: number, h: number, d: number, x: number, y: number, z: number, c: [number, number, number], rx = 0) {
  const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); g.translate(x, y, z);
  return paint(g, c);
}
function paint(g: THREE.BufferGeometry, [r, gg, b]: [number, number, number]) {
  const q = g.index ? g.toNonIndexed() : g; if (q !== g) g.dispose();
  const n = q.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = r; a[i * 3 + 1] = gg; a[i * 3 + 2] = b; }
  for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
  q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q;
}
/**
 * A far copy of a figure: its vertices snapped to a grid of `cell` and the triangles that collapse dropped (vertex
 * clustering). Crude, and a tenth of the triangles: for a body more than a few dozen metres off, where a cell is
 * about a pixel.
 */
function coarse(g: THREE.BufferGeometry, cell: number) {
  const p = g.attributes.position, c = g.attributes.color, rep = new Map<number, number>(), seen = new Set<string>();
  const key = (i: number) => (Math.round(p.getX(i) / cell) + 512) * 1048576 + (Math.round(p.getY(i) / cell) + 512) * 1024 + (Math.round(p.getZ(i) / cell) + 512);
  const pos: number[] = [], col: number[] = [];
  for (let t = 0; t + 2 < p.count; t += 3) {
    const k = [key(t), key(t + 1), key(t + 2)];
    if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) continue;
    const tk = [...k].sort((a, b) => a - b).join(','); if (seen.has(tk)) continue; seen.add(tk);
    for (let j = 0; j < 3; j++) {
      let r = rep.get(k[j]); if (r === undefined) { r = t + j; rep.set(k[j], r); }
      pos.push(p.getX(r), p.getY(r), p.getZ(r)); col.push(c.getX(r), c.getY(r), c.getZ(r));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeVertexNormals(); return out;
}
/** past this far from the camera a body is drawn from its coarse copy */
const NEAR = 45;

const merge = (parts: THREE.BufferGeometry[]) => { const g = mergeGeometries(parts)!; parts.forEach(p => p.dispose()); return g; };

/** what the air carries out: a cargo crate, a locker, a crew seat, a length of pipe, a sheet of paper (unit sizes) */
function cargoGeometry(kind: number) {
  const dark: [number, number, number] = [0.2, 0.21, 0.23], steel: [number, number, number] = [0.62, 0.64, 0.68];
  if (kind === 0) { // a ribbed cargo crate, its frame dark, a hazard band round it
    const p = [box(1, 0.6, 0.6, 0, 0, 0, [0.72, 0.72, 0.72])];
    for (const y of [-0.31, 0.31]) for (const z of [-0.31, 0.31]) p.push(box(1.02, 0.05, 0.05, 0, y, z, dark));
    for (const x of [-0.5, 0.5]) p.push(box(0.05, 0.64, 0.64, x, 0, 0, dark));
    for (const x of [-0.25, 0, 0.25]) p.push(box(0.03, 0.62, 0.62, x, 0, 0, [0.55, 0.55, 0.55]));
    p.push(box(0.12, 0.61, 0.61, 0.36, 0, 0, [0.95, 0.72, 0.16]));
    return merge(p);
  }
  if (kind === 1) { // a locker, its door sprung: the seam, a handle, vents, the door ajar
    return merge([box(0.5, 1, 0.36, 0, 0, 0, [0.42, 0.48, 0.56]), box(0.012, 0.92, 0.3, 0.255, 0, 0, dark), box(0.02, 0.1, 0.03, 0.27, 0.05, 0.12, steel),
      ...[0.32, 0.36, 0.4].map(y => box(0.01, 0.02, 0.2, 0.256, y, 0, dark)), box(0.02, 0.9, 0.3, 0.32, 0, 0.2, [0.46, 0.52, 0.6], 0)]);
  }
  if (kind === 2) { // a crew seat: the pan, an angled back and headrest, orange harness straps, the pedestal
    const orange: [number, number, number] = [0.95, 0.45, 0.12];
    return merge([box(0.5, 0.08, 0.5, 0, 0, 0, [0.26, 0.28, 0.32]), box(0.5, 0.7, 0.08, 0, 0.36, 0.26, [0.3, 0.32, 0.36], -0.18), box(0.3, 0.16, 0.1, 0, 0.78, 0.33, [0.26, 0.28, 0.32], -0.18),
      box(0.06, 0.68, 0.012, -0.14, 0.38, 0.215, orange, -0.18), box(0.06, 0.68, 0.012, 0.14, 0.38, 0.215, orange, -0.18), box(0.42, 0.06, 0.012, 0, 0.1, -0.24, orange),
      paint(new THREE.CylinderGeometry(0.06, 0.09, 0.4, 8).translate(0, -0.24, 0), steel)]);
  }
  if (kind === 3) { // a length of pipe, flanged at both ends, a valve wheel on it, lagging round the middle
    return merge([paint(new THREE.CylinderGeometry(0.1, 0.1, 1, 10).rotateZ(Math.PI / 2), steel),
      ...[-0.5, 0.5].map(x => paint(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10).rotateZ(Math.PI / 2).translate(x, 0, 0), dark)),
      paint(new THREE.CylinderGeometry(0.12, 0.12, 0.34, 10).rotateZ(Math.PI / 2).translate(-0.18, 0, 0), [0.82, 0.8, 0.74]),
      paint(new THREE.TorusGeometry(0.11, 0.015, 5, 14).translate(0.22, 0.2, 0), [0.75, 0.2, 0.14]), box(0.03, 0.12, 0.03, 0.22, 0.12, 0, steel)]);
  }
  return paint(new THREE.BoxGeometry(0.21, 0.004, 0.3), [0.95, 0.94, 0.9]); // a sheet of paper
}

/** the posture a body falls into adrift in zero g: arms floating up and out, elbows, hips and knees bent, the head forward; `r` varies it */
function adrift(g: THREE.Object3D, r: () => number) {
  const R = rigOf(g), j = (a: number, b: number) => a + (b - a) * r();
  R.shL.rotation.set(j(0.55, 1.15), 0, -j(0.35, 0.95)); R.shR.rotation.set(j(0.55, 1.15), 0, j(0.35, 0.95));
  R.elL.rotation.set(j(0.6, 1.4), 0, 0); R.elR.rotation.set(j(0.6, 1.4), 0, 0);
  R.hipL.rotation.set(j(0.4, 1.0), 0, -j(0.04, 0.22)); R.hipR.rotation.set(j(0.4, 1.0), 0, j(0.04, 0.22));
  R.knL.rotation.set(-j(0.6, 1.3), 0, 0); R.knR.rotation.set(-j(0.6, 1.3), 0, 0);
  R.spine.rotation.set(j(0.04, 0.2), 0, j(-0.08, 0.08)); R.neck.rotation.set(j(-0.3, 0.1), j(-0.25, 0.25), j(-0.2, 0.2));
  for (const l of R.face?.lids ?? []) { l.visible = true; l.rotation.x = 0.75 - 1.55; } // eyes closed
}

/** the Dauntless's crew: pressure suits in the Coalition's greys with its cyan (an officer's in gold), and duty uniforms */
function crewLooks(r: () => number, n: number): Look[] {
  const out: Look[] = [];
  for (let i = 0; i < n; i++) {
    if (i % 3 === 2) { out.push(crewLook('coalition', r)); continue; }
    const suit = [0xc4c8ce, 0xb4bac2, 0x8a94a2, 0x5e6878][Math.floor(r() * 4)];
    out.push(EVA(suit, r() < 0.2 ? 0xd8b060 : 0x5aa8c0, `DN ${100 + Math.floor(r() * 800)}`));
  }
  return out;
}

/**
 * The cut faces, once she has broken: charred dark, with embers glowing in veins through the metal and breathing,
 * instead of the flat glow that reads as burning from across the gap but as a sheet of orange up close. Only near the
 * cut (its own x within a few dozen metres of 0); the breaches' burning rims elsewhere on her keep their glow.
 */
function emberMaterial(base: THREE.MeshBasicMaterial, time: { value: number }) {
  const m = base.clone();
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOP; uniform float uTime;
float eh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float en(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(eh(i), eh(i + vec3(1, 0, 0)), f.x), mix(eh(i + vec3(0, 1, 0)), eh(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(eh(i + vec3(0, 0, 1)), eh(i + vec3(1, 0, 1)), f.x), mix(eh(i + vec3(0, 1, 1)), eh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 q = vOP * 0.09;
  float n = en(q) * 0.55 + en(q * 2.3 + 7.0) * 0.3 + en(q * 6.1 + 3.0) * 0.15;
  // thin cracks where the noise crosses a level, finer ones between them; broad patches still hot under the char
  float crack = max(1.0 - smoothstep(0.0, 0.03, abs(n - 0.6)), 0.55 * (1.0 - smoothstep(0.0, 0.02, abs(en(q * 3.1 + 5.0) - 0.5))));
  float hot = smoothstep(0.6, 0.82, en(q * 0.33 + 11.0));
  float breathe = 0.7 + 0.3 * sin(uTime * 2.1 + n * 20.0);
  vec3 ember = vec3(0.055, 0.038, 0.034) + vec3(0.22, 0.07, 0.015) * hot + vec3(1.0, 0.36, 0.08) * crack * breathe * (0.55 + 0.6 * hot);
  diffuseColor.rgb = mix(diffuseColor.rgb, ember, 1.0 - smoothstep(16.0, 30.0, abs(vOP.x)));
}`);
  };
  m.customProgramCacheKey = () => 'ember3';
  return m;
}

export class Breakup {
  private r = rng(4613);
  private halves: Half[];
  private vapour: Particles; private sparks: Particles;
  /** the crew, one instanced mesh per figure, close (full) and far (coarse) */
  private crew: THREE.InstancedMesh[] = []; private crewFar: THREE.InstancedMesh[] = []; private bodies: Drifter[] = [];
  private hero: { g: THREE.Group; d: Drifter; beacon: THREE.Sprite; lamp: THREE.Sprite; props: { m: THREE.Object3D; off: THREE.Vector3; v: THREE.Vector3; axis: THREE.Vector3; rate: number }[] };
  private started = false; private q: number;
  /** the embers' clock */
  private emberTime = { value: 0 };

  /**
   * `bow` and `stern`: the halves, their cut faces at x = 0 (the bow's hull on +x, the stern's on -x). `tBreak`: when
   * she breaks. `quality` thins it all out on Low.
   */
  constructor(scene: THREE.Scene, private bow: THREE.Group, stern: THREE.Group, glow: THREE.Texture, quality: 'low' | 'medium' | 'high', private tBreak: number, private burn?: THREE.Material) {
    const r = this.r, low = quality === 'low', q = (this.q = low ? 0.45 : quality === 'medium' ? 0.75 : 1);
    // (additive and faint: venting air is a thin haze lit by the fires, not a wall of smoke; it builds where it is thick)
    this.vapour = new Particles(Math.round(2400 * q), glow, true, 2.8).drifting().maxScreen(0.16).nearFade(70);
    this.sparks = new Particles(Math.round(2200 * q), glow, true, 0).drifting().maxScreen(0.025);
    scene.add(this.vapour.points, this.sparks.points);
    const cargoMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.3 });
    const geos = [0, 1, 2, 3, 4].map(cargoGeometry);
    const strobeMat = (): THREE.SpriteMaterial => new THREE.SpriteMaterial({ map: glow, color: 0xff2a18, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true });
    const half = (g: THREE.Group, n: number, counts: number[]): Half => {
      const inner = -n; // inside the hull from the face
      const h: Half = { g, n, cargo: [], items: [], vents: [], strobes: [], acc: [0, 0, 0] };
      counts.forEach((c, look) => {
        const m = new THREE.InstancedMesh(geos[look], cargoMat, Math.max(1, Math.round(c * q)));
        m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        const tints = look === 0 ? [0x8a94a0, 0xd88a3a, 0x5a7a9a, 0xb0aaa0] : look === 1 ? [0xffffff, 0xd0d8e0] : [0xffffff];
        for (let i = 0; i < m.instanceMatrix.count; i++) m.setColorAt(i, new THREE.Color(tints[Math.floor(r() * tints.length)]));
        m.visible = false; h.cargo.push(m); g.add(m);
        const size = [[3.2, 5.5], [2.2, 2.8], [2.4, 2.8], [3, 8], [1.4, 1.8]][look];
        for (let i = 0; i < m.instanceMatrix.count; i++) {
          const delay = 0.05 + 6.5 * Math.pow(r(), 1.8), speed = 10 + 34 * (1 - delay / 7) * (0.4 + 0.6 * r()) * (look === 4 ? 1.3 : 1);
          h.items.push(this.drifter(look, delay, inner * (4 + r() * 10), n, speed, n < 0 ? 0.3 : 0, size[0] + r() * (size[1] - size[0]), look === 4 ? 2.5 : 1.2));
        }
      });
      // the vents: where the air pours out of her open decks
      const nv = low ? 4 : 7;
      for (let i = 0; i < nv; i++) {
        const p = new THREE.Vector3(n * 2, FACE.y[0] + (FACE.y[1] - FACE.y[0]) * (0.12 + 0.76 * r()), FACE.z[0] + (FACE.z[1] - FACE.z[0]) * (0.1 + 0.8 * r()));
        h.vents.push({ p, d: new THREE.Vector3(n, (r() - 0.5) * 0.5 + 0.08, (r() - 0.5) * 0.7 + (n < 0 ? 0.2 : 0)).normalize(), w: 0.6 + 0.8 * r(), ph: r() * 6 });
      }
      // red emergency strobes in the decks
      for (let i = 0; i < (low ? 4 : 8); i++) {
        const sp = new THREE.Sprite(strobeMat()); sp.position.set(n * 1.5, FACE.y[0] + (FACE.y[1] - FACE.y[0]) * r(), FACE.z[0] + (FACE.z[1] - FACE.z[0]) * r());
        sp.scale.setScalar(5 + r() * 4); sp.visible = false; g.add(sp); h.strobes.push({ sp, ph: r() * 6, rate: 7 + r() * 5 });
      }
      return h;
    };
    this.halves = [half(bow, -1, [16, 8, 8, 10, 44]), half(stern, 1, [10, 4, 3, 8, 24])];

    // her crew, carried out of the bow's broken end (the half the camera stays with)
    const unique = low ? 3 : quality === 'medium' ? 4 : 6, copies = low ? 2 : 3;
    const crewMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.08 });
    crewLooks(r, unique).forEach((l, look) => {
      const fig = character(l); adrift(fig, r);
      const full = solidFigure(fig).translate(0, -HIPS, 0);
      for (const [g, list] of [[full, this.crew], [coarse(full, 0.045), this.crewFar]] as const) {
        const m = new THREE.InstancedMesh(g, crewMat, copies);
        m.count = 0; m.visible = false; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bow.add(m); list.push(m);
      }
      for (let c = 0; c < copies; c++) {
        const delay = 0.2 + 5.8 * Math.pow(r(), 1.3), speed = 8 + 14 * r();
        this.bodies.push(this.drifter(look, delay, 3 + r() * 8, -1, speed, 0.45, BODY * (0.94 + 0.12 * r()), 0.55));
      }
    });

    // the one the close-up finds: suited, its beacon still blinking, a helmet lamp still lit, a torn tether trailing
    const fig = character(EVA(0xc4c8ce, 0x5aa8c0, 'DN 417'));
    adrift(fig, rng(77));
    const R = rigOf(fig), mark = (parent: THREE.Object3D, x: number, y: number, z: number) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
    const beaconAt = mark(R.spine, 0.07, 0.31, -0.25), lampAt = mark(R.head, 0.16, 0.21, -0.09), tetherAt = mark(R.spine, 0.18, -0.02, -0.12);
    fig.updateMatrixWorld(true);
    const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const pB = at(beaconAt), pL = at(lampAt), pT = at(tetherAt);
    const baked = bakeFigure(fig);
    baked.traverse(o => { // the gold visor holds the fire's glow: its own copy, the shared one left alone
      const m = o as THREE.Mesh; const mt = m.material as THREE.MeshStandardMaterial | undefined;
      if (m.isMesh && mt && mt.metalness === 0.75 && mt.roughness === 0.1) { const c = mt.clone(); c.emissive.setHex(0x2c1206); c.roughness = 0.24; m.material = c; }
    });
    const g = new THREE.Group(), body = new THREE.Group(); body.position.y = -HIPS; body.add(baked); g.add(body); g.scale.setScalar(BODY); g.visible = false; bow.add(g);
    const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffa020, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    beacon.position.copy(pB); beacon.scale.setScalar(0.15); body.add(beacon);
    const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff0d0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.8 }));
    lamp.position.copy(pL); lamp.scale.setScalar(0.22); body.add(lamp);
    // the tether: a line from the harness, snapped, its end frayed
    const curve = new THREE.CatmullRomCurve3([pT, pT.clone().add(_v.set(0.2, -0.25, 0.2)), pT.clone().add(_v.set(0.08, -0.6, 0.5)), pT.clone().add(_v.set(-0.25, -0.85, 0.8)), pT.clone().add(_v.set(-0.4, -0.8, 1.15))]);
    const tether = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.016, 5), new THREE.MeshStandardMaterial({ color: 0xd8a020, roughness: 0.6, metalness: 0.1 }));
    body.add(tether);
    const end = curve.getPoint(1);
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.09 + 0.05 * i / 4, 3), tether.material);
      f.position.copy(end); f.rotation.set(0.9 + i * 0.35, i * 1.1, 0.4 * i); tether.add(f);
    }
    // what drifts with it: a datapad, its screen still lit, and a few sheets of paper
    const props: Breakup['hero']['props'] = [];
    const pad = new THREE.Group();
    pad.add(new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.018, 0.19), new THREE.MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.5, metalness: 0.4 })));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.15), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a8ab8).multiplyScalar(1.1), toneMapped: false }));
    screen.rotation.x = -Math.PI / 2; screen.position.y = 0.0095; pad.add(screen);
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.004, 0.17), new THREE.MeshBasicMaterial({ color: 0x0a0e14 }));
    crack.rotation.set(-Math.PI / 2, 0, 0.7); crack.position.y = 0.0097; pad.add(crack);
    pad.scale.setScalar(BODY); bow.add(pad);
    props.push({ m: pad, off: V3(1.5, 0.9, -1.1), v: V3(0.1, 0.04, 0.06), axis: V3(0.4, 1, 0.2).normalize(), rate: 0.5 });
    const sheetMat = new THREE.MeshStandardMaterial({ color: 0xf0eee6, roughness: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.3), sheetMat); s.scale.setScalar(BODY); bow.add(s);
      props.push({ m: s, off: V3(-1.4 + i * 1.1, -0.6 + (i % 2) * 1.5, 0.8 - i * 0.7), v: V3((r() - 0.5) * 0.16, (r() - 0.5) * 0.12, (r() - 0.5) * 0.16), axis: V3(r(), r(), r()).normalize(), rate: 0.3 + r() * 0.5 });
    }
    for (const p of props) p.m.visible = false;
    // turned so that its visor comes round to the camera (which looks back at her broken end) as the close-up plays,
    // the body leaning over, head low
    const d: Drifter = { look: 0, t0: tBreak + 0.6, p: V3(6, 22, 70), v: V3(-15.5, 2.6, 7.2), axis: V3(0.3, 1, 0.25).normalize(), rate: 0.19, q0: new THREE.Quaternion(), s: BODY };
    const tFace = tBreak + 10.4, at0 = d.p.clone().addScaledVector(d.v, tFace - d.t0), toCam = at0.sub(FACE_MID).normalize();
    const front = toCam.clone().applyAxisAngle(UP, 0.45), back = front.clone().negate();
    const up = UP.clone().applyAxisAngle(front, 0.6).addScaledVector(back, -UP.clone().applyAxisAngle(front, 0.6).dot(back)).normalize();
    d.q0.setFromRotationMatrix(_m.makeBasis(new THREE.Vector3().crossVectors(up, back), up, back)).multiply(_q2.setFromAxisAngle(d.axis, -d.rate * (tFace - d.t0)));
    this.hero = { g, d, beacon, lamp, props };
  }

  /**
   * Send `n` of the crew out to drift near the close-up's body at time `t` (strewn round it, most on the far side
   * from her broken end), so the pull back from it finds them. Skips the first `skip` (those aimed elsewhere).
   */
  gather(t: number, n: number, skip: number) {
    const r = rng(9091), H = this.heroLocal(t, new THREE.Vector3()), d = H.clone().sub(FACE_MID).normalize();
    const side = new THREE.Vector3().crossVectors(d, UP).normalize(), up = new THREE.Vector3().crossVectors(side, d);
    for (let i = 0; i < n; i++) {
      const b = this.bodies[skip + i]; if (!b) break;
      b.t0 = this.tBreak + 0.8 + i * 0.55 + r() * 0.4;
      // along the line back toward her broken end (most beyond the body, a few nearer the camera), spread across the frame
      const along = -55 + 85 * ((i + r() * 0.6) / n), across = (r() - 0.5) * (30 + Math.max(0, along) * 0.5) * 2, high = (r() - 0.5) * 34;
      const p = H.clone().addScaledVector(d, along).addScaledVector(side, across).addScaledVector(up, high);
      b.v.copy(p).sub(b.p).divideScalar(t - b.t0);
    }
  }

  /** an item leaving a half (cut face on `n`): `delay` after the break, from `x` inside, at `speed`, biased toward +z by `bias`, turning at up to `spin` */
  private drifter(look: number, delay: number, x: number, n: number, speed: number, bias: number, s: number, spin: number): Drifter {
    const r = this.r;
    const p = new THREE.Vector3(x, FACE.y[0] + (FACE.y[1] - FACE.y[0]) * (0.08 + 0.84 * r()), FACE.z[0] + (FACE.z[1] - FACE.z[0]) * (0.08 + 0.84 * r()));
    const v = new THREE.Vector3(n, (r() - 0.5) * 0.9 + 0.1 + bias * 0.4 * r(), (r() - 0.5) * 1.1 + bias * (0.5 + r())).normalize().multiplyScalar(speed);
    return { look, t0: this.tBreak + delay, p, v, axis: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), rate: (0.15 + r()) * spin,
      q0: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), s };
  }

  /** send body `i` of the crew out `delay` after the break and past `p` (the bow's frame) at time `t`: past a shot's camera */
  aim(i: number, delay: number, t: number, p: THREE.Vector3) {
    const b = this.bodies[i]; if (!b) return;
    b.t0 = this.tBreak + delay; b.v.copy(p).sub(b.p).divideScalar(Math.max(0.5, t - b.t0));
  }

  private place(d: Drifter, t: number, out: THREE.Matrix4) {
    const k = t - d.t0;
    _w.copy(d.p).addScaledVector(d.v, k);
    _q.copy(d.q0).multiply(_q2.setFromAxisAngle(d.axis, d.rate * k));
    return out.compose(_w, _q, _s.setScalar(d.s));
  }
  /** the suited body the close-up follows: where it is at `t`, in the bow's frame */
  heroLocal(t: number, out: THREE.Vector3) { return out.copy(this.hero.d.p).addScaledVector(this.hero.d.v, t - this.hero.d.t0); }
  /** ...and in the world */
  heroAt(t: number, out: THREE.Vector3) { return this.bow.localToWorld(this.heroLocal(t, out)); }

  /** each frame, once the halves are placed (their world matrices current) */
  update(t: number, dt: number, viewH: number, camera: THREE.Camera) {
    const k = t - this.tBreak;
    if (k < 0) return;
    if (!this.started) {
      this.started = true;
      for (const h of this.halves) for (const s of h.strobes) s.sp.visible = true;
      // the cut faces char and smoulder (after the last damage swap: the bridge is long gone)
      if (this.burn instanceof THREE.MeshBasicMaterial) {
        const ember = emberMaterial(this.burn, this.emberTime);
        for (const h of this.halves) h.g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.material === this.burn) m.material = ember; });
      }
    }
    this.emberTime.value = t;
    const r = this.r, q = this.q;
    // how hard the air is coming out: a blast, then a long falling-off roar, stuttering
    const ramp = Math.min(1, k / 0.15), air = ramp * (0.22 + 0.78 * Math.exp(-k / 2.2)) * Math.exp(-k / 9);
    for (const h of this.halves) {
      const mw = h.g.matrixWorld;
      for (const vent of h.vents) {
        const s = air * vent.w * (0.8 + 0.2 * Math.sin(k * 9 + vent.ph));
        h.acc[0] += dt * 48 * q * s;
        while (h.acc[0] >= 1) {
          h.acc[0]--;
          _v.copy(vent.p).add(_c.set(0, (r() - 0.5) * 16, (r() - 0.5) * 16)).applyMatrix4(mw);
          _w.copy(vent.d).add(_c.set(0, (r() - 0.5) * 0.55, (r() - 0.5) * 0.55)).transformDirection(mw).multiplyScalar((40 + 90 * r()) * (0.5 + 0.5 * air));
          this.vapour.emit(_v, 5 + r() * 9, r() < 0.25 ? VAPOUR_WARM : VAPOUR, t, 1.3 + r() * 1.6, _w);
          if (r() < 0.35) this.sparks.emit(_v, 1.1 + r() * 1.3, ICE, t, 3 + r() * 3.5, _w.multiplyScalar(0.7 + 0.3 * r()));
        }
      }
      // the first second: the whole section blows out at once, big
      if (k < 1.1) {
        h.acc[1] += dt * 90 * q * (1 - k / 1.1);
        while (h.acc[1] >= 1) {
          h.acc[1]--;
          _v.set(h.n * 4, FACE.y[0] + (FACE.y[1] - FACE.y[0]) * r(), FACE.z[0] + (FACE.z[1] - FACE.z[0]) * r()).applyMatrix4(mw);
          _w.set(h.n, (r() - 0.5) * 1.2, (r() - 0.5) * 1.4).normalize().transformDirection(mw).multiplyScalar(80 + 110 * r());
          this.vapour.emit(_v, 18 + r() * 30, BURST, t, 2 + r() * 1.8, _w);
        }
      }
      // sparks off severed lines, in fits
      const fit = Math.exp(-k / 6) * (Math.sin(k * 3.1 + h.n) > 0.2 ? 1 : 0.25);
      h.acc[2] += dt * 50 * q * fit;
      while (h.acc[2] >= 1) {
        h.acc[2]--;
        _v.set(h.n * 2, FACE.y[0] + (FACE.y[1] - FACE.y[0]) * r(), FACE.z[0] + (FACE.z[1] - FACE.z[0]) * r()).applyMatrix4(mw);
        _w.set(h.n * (0.4 + r()), (r() - 0.5) * 1.6, (r() - 0.5) * 1.6).normalize().transformDirection(mw).multiplyScalar(40 + 80 * r());
        for (let i = 0; i < 4; i++) this.sparks.emit(_c.copy(_v).addScaledVector(_w, i * 0.012), 2.2 + r() * 1.6, SPARK, t, 0.25 + r() * 0.5, _w);
      }
      // the strobes: a hard blink, or with Reduce flashing a slow pulse
      for (const s of h.strobes) {
        s.sp.material.opacity = comfort.calm ? 0.3 + 0.25 * Math.sin(t * 1.4 + s.ph) : Math.sin(t * blink(s.rate) + s.ph) > 0.55 ? 1 : 0.06;
      }
      // what has left by now
      const counts = h.cargo.map(() => 0);
      for (const d of h.items) if (t >= d.t0) h.cargo[d.look].setMatrixAt(counts[d.look]++, this.place(d, t, _m));
      h.cargo.forEach((m, i) => { m.count = counts[i]; m.visible = counts[i] > 0; m.instanceMatrix.needsUpdate = true; });
    }
    // the crew: only those near enough to be seen (a speck at a few hundred metres costs as much as a close one),
    // and none the camera is inside
    const cam = this.bow.worldToLocal(_c.copy(camera.position));
    const near = this.crew.map(() => 0), far = this.crew.map(() => 0);
    for (const b of this.bodies) {
      if (t < b.t0) continue;
      this.place(b, t, _m); _v.setFromMatrixPosition(_m);
      const dist = _v.distanceTo(cam);
      if (dist > 700 || dist < 3.5) continue;
      if (dist < NEAR) this.crew[b.look].setMatrixAt(near[b.look]++, _m); else this.crewFar[b.look].setMatrixAt(far[b.look]++, _m);
    }
    const show = (list: THREE.InstancedMesh[], counts: number[]) => list.forEach((m, i) => { m.count = counts[i]; m.visible = counts[i] > 0; m.instanceMatrix.needsUpdate = true; });
    show(this.crew, near); show(this.crewFar, far);
    // the close-up's body, its beacon and what drifts with it
    const H = this.hero, hk = t - H.d.t0;
    if (hk >= 0) {
      this.place(H.d, t, _m); _m.decompose(H.g.position, H.g.quaternion, _s);
      H.g.visible = H.g.position.distanceTo(cam) < 450;
      const on = Math.sin(t * blink(5.2)) > 0.62;
      H.beacon.material.opacity = comfort.calm ? 0.5 + 0.3 * Math.sin(t * 2) : on ? 1 : 0.12;
      H.lamp.material.opacity = 0.75 + 0.15 * Math.sin(t * 23) * Math.sin(t * 7.1);
      for (const p of H.props) {
        p.m.visible = H.g.visible;
        p.m.position.copy(H.g.position).addScaledVector(p.off, BODY).addScaledVector(p.v, hk);
        p.m.quaternion.setFromAxisAngle(p.axis, p.rate * hk + p.off.x);
      }
    }
    this.vapour.update(t, viewH, dt); this.sparks.update(t, viewH, dt);
  }

  /** twelve years on: her dead were brought home long ago, her air is long gone */
  hide() {
    for (const o of [this.vapour.points, this.sparks.points, this.hero.g, ...this.hero.props.map(p => p.m), ...this.crew, ...this.crewFar]) o.visible = false;
  }
}

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
