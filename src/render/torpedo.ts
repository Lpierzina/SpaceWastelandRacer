import * as THREE from 'three';
import { HullKit, SHOULDER, chamfered, ngon, nozzleGeometry, type HullMats, type Mat, type Station } from './hullKit';

/**
 * The Thrask heavy torpedo that broke the Dauntless, built like the ships that carry it: a broad armoured warhead
 * capped with a bronze ram and a red crest, its payload glowing white-blue through the seams; a segmented body with
 * the engineering showing in the gaps (amber coolant rings, pipe runs); four cruciform fins; one great amber engine
 * flanked by two small ones, with a plume that fades to its tip.
 *
 * Local frame: nose along +X, Y up. `length` is nozzle to ram. `update(t, camDist)` flickers the engine and pulses the
 * payload; the engine's glow grows with distance so the torpedo still reads as a bright point across the battle.
 */
export interface Torpedo {
  readonly group: THREE.Group;
  readonly length: number;
  update(t: number, camDist: number): void;
}

export function buildThraskTorpedo(family: HullMats, glow: THREE.Texture, L = 100): Torpedo {
  // the Hegemony's own iron, bronze and red, with hull plates sized for something this small
  const mats = { ...family } as HullMats;
  for (const m of ['hull', 'panel', 'dark', 'trim', 'paint'] as Mat[]) { const c = family[m].clone(); c.userData.panel = L * 0.05; mats[m] = c; }
  const k = new HullKit(() => 0.5);
  const S = (x: number, w: number, h: number, y = 0): Station => ({ x: x * L, w: w * L, h: h * L, y: y * L });
  // the ram: a bronze cap on the warhead
  k.loft('trim', [S(0.5, 0.1, 0.07), S(0.46, 0.2, 0.13), S(0.4, 0.245, 0.162)], SHOULDER());
  // the warhead casing: broader than the body, stepping down behind
  k.loft('hull', [S(0.405, 0.24, 0.158), S(0.4, 0.252, 0.166), S(0.22, 0.262, 0.172), S(0.2, 0.236, 0.15), S(0.18, 0.2, 0.13)], SHOULDER());
  // the crest along its back, and bronze bands round the casing
  k.bar('paint', 0.19 * L, 0.43 * L, 0.086 * L, 0, 0.1 * L, 0.022 * L, 0.3);
  for (const x of [0.235, 0.385]) k.loft('trim', [S(x + 0.008, 0.262, 0.172), S(x + 0.004, 0.272, 0.18), S(x - 0.004, 0.272, 0.18), S(x - 0.008, 0.262, 0.172)], SHOULDER());
  // the spine, and three armoured segments with gaps between them
  k.loft('dark', [S(0.2, 0.12, 0.12), S(-0.38, 0.12, 0.12)], ngon(8));
  const segs: [number, number][] = [[0.17, 0.05], [0.02, -0.12], [-0.15, -0.29]];
  for (const [a, b] of segs) {
    k.loft('panel', [S(a, 0.17, 0.152), S(a - 0.01, 0.18, 0.16), S(b + 0.01, 0.17, 0.15), S(b, 0.16, 0.142)], chamfered(0.35));
    // a frame rib round the front of each segment
    k.loft('trim', [S(a + 0.004, 0.17, 0.16), S(a - 0.008, 0.186, 0.17), S(a - 0.02, 0.186, 0.17), S(a - 0.03, 0.17, 0.16)], chamfered(0.35));
  }
  // in each gap the engineering shows: a glowing coolant ring round the spine
  for (let i = 0; i < segs.length - 1; i++) {
    const x = (segs[i][1] + segs[i + 1][0]) / 2;
    k.loft('glow', [S(x + 0.008, 0.13, 0.13), S(x - 0.008, 0.13, 0.13)], ngon(8));
  }
  // pipe runs along the top, and a red warning band on the first segment
  for (const z of [0.032, -0.032]) k.bar('dark', -0.3 * L, 0.18 * L, 0.082 * L, z * L, 0.016 * L, 0.016 * L, 0.3);
  k.loft('paint', [S(0.125, 0.183, 0.163), S(0.095, 0.183, 0.163)], chamfered(0.35));
  // the engine housing, the cruciform fins and the engines
  k.loft('hull', [S(-0.28, 0.17, 0.15), S(-0.31, 0.2, 0.18), S(-0.42, 0.2, 0.18), S(-0.45, 0.16, 0.14)], SHOULDER());
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, y = Math.sin(a), z = Math.cos(a), rx = Math.PI / 2 - a;
    k.plate('panel', 0.2 * L, 0.13 * L, 0.014 * L, -0.36 * L, y * 0.16 * L, z * 0.16 * L, 0.004 * L, rx);
    k.plate('trim', 0.09 * L, 0.03 * L, 0.02 * L, -0.4 * L, y * 0.225 * L, z * 0.225 * L, 0.006 * L, rx);
  }
  const big = { x: -0.45 * L, r0: 0.06 * L, r1: 0.092 * L, len: 0.1 * L };
  k.add('dark', nozzleGeometry(big.r0, big.r1, big.len, 16), big.x, 0, 0);
  k.loft('trim', [{ x: big.x + 0.012 * L, w: big.r0 * 2.6, h: big.r0 * 2.6 }, { x: big.x - 0.012 * L, w: big.r0 * 2.6, h: big.r0 * 2.6 }], ngon(12));
  const small = [-1, 1].map(s => ({ x: -0.43 * L, y: -0.045 * L, z: s * 0.085 * L, r0: 0.018 * L, r1: 0.028 * L, len: 0.05 * L }));
  for (const e of small) k.add('dark', nozzleGeometry(e.r0, e.r1, e.len, 10), e.x, e.y, e.z);

  const group = new THREE.Group(); group.name = 'thrask-torpedo';
  group.add(k.build(mats, 'thrask-torpedo'));
  const add = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true, opacity, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
  // the payload: white-blue light through the warhead's seams
  const payload = add(0xcfe8ff, 0.9), seams = new THREE.Group();
  for (const s of [1, -1]) for (const y of [-0.036, -0.014]) { // on the flat of each flank, between the bands
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.13 * L, 0.007 * L), payload);
    m.position.set(0.31 * L, y * L, s * 0.1302 * L); if (s < 0) m.rotation.y = Math.PI; seams.add(m);
  }
  const ridge = new THREE.Mesh(new THREE.PlaneGeometry(0.13 * L, 0.012 * L), payload); // a slit each side of the crest
  for (const s of [1, -1]) { const m = ridge.clone(); m.rotation.x = -Math.PI / 2; m.position.set(0.31 * L, 0.0868 * L, s * 0.064 * L); seams.add(m); }
  group.add(seams);
  // the engines: hot throats, then a plume that fades to its tip, and a glow at the big bell
  const plume = (r: number, len: number, color: number, opacity: number, at: { x: number; y?: number; z?: number }) => {
    const g = new THREE.ConeGeometry(r, len, 16, 1, true); g.rotateZ(Math.PI / 2); g.translate(-len / 2, 0, 0);
    const c = new THREE.Color(color), pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    // max(0, ...): the tip can land a hair below 0, and a NaN colour blacks out the bloom
    for (let i = 0; i < pos.count; i++) { const f = Math.pow(Math.max(0, 1 + pos.getX(i) / len), 1.5); col[i * 3] = c.r * f; col[i * 3 + 1] = c.g * f; col[i * 3 + 2] = c.b * f; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    m.position.set(at.x, at.y ?? 0, at.z ?? 0); group.add(m); return m;
  };
  const mouth = big.x - big.len;
  const throat = new THREE.Mesh(new THREE.CircleGeometry(big.r0 * 1.05, 16), add(0xffe0a0));
  throat.rotation.y = -Math.PI / 2; throat.position.x = big.x - 0.01 * L; group.add(throat);
  const inner = plume(big.r1 * 0.7, 0.3 * L, 0xffd890, 0.8, { x: mouth + 0.01 * L });
  const outer = plume(big.r1 * 1.2, 0.85 * L, 0xff8a30, 0.32, { x: mouth + 0.01 * L });
  const jets = small.map(e => plume(e.r1, 0.24 * L, 0xffa040, 0.55, { x: e.x - e.len, y: e.y, z: e.z }));
  const engineGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffc070, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  engineGlow.position.x = mouth; group.add(engineGlow);

  return {
    group, length: 0.5 * L - mouth,
    update(t: number, camDist: number) {
      const flick = 0.88 + 0.12 * Math.sin(t * 83) * Math.sin(t * 57 + 0.7);
      inner.scale.set(flick, 1, 1); outer.scale.set(2 - flick, 1, 1);
      for (const j of jets) j.scale.set(0.8 + 0.4 * flick, 1, 1);
      payload.opacity = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 9));
      // close up a hot glow at the bell; across the battle a bright point that still reads
      engineGlow.scale.setScalar(Math.min(1.5 * L, Math.max(0.16 * L, camDist * 0.035)) * flick);
    },
  };
}
