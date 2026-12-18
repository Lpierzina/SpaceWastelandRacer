import * as THREE from 'three';
import { HullKit, hullLettering, ngon, nozzleGeometry, type HullMats, type Station } from './hullKit';

/**
 * A Coalition escape pod: the one Lt. Nyla Vos rode out of STARBREAK-2 in the opening. A ten-sided armoured lifeboat
 * in white ceramic with steel-blue collars and a rescue-orange band, a dark heat shield on the nose, a lit viewport
 * each side, four stabiliser fins, attitude thrusters, a beacon mast and a strobe, and an ejection motor that burns for
 * a second and a half and gutters out.
 *
 * Local frame: nose along +X, Y up; about 6.6 long and 2.6 across. `update(k)` takes the seconds since ejection.
 */
export interface EscapePod {
  readonly group: THREE.Group;
  /** the length, nozzle to nose */
  readonly length: number;
  update(k: number): void;
}

/** the motor's throat, and the mouth of its bell */
const MOTOR_X = -2.9, MOUTH = MOTOR_X - 0.8;
/** seconds of full thrust after ejection, then the motor gutters out over GUTTER */
const BURN = 1.25, GUTTER = 0.55;

export function buildEscapePod(glow: THREE.Texture, env: THREE.Texture | null): EscapePod {
  const std = (color: number, roughness: number, metalness: number, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env, envMapIntensity: 0.6, flatShading: true, ...extra });
    m.userData.panel = 0.75; return m;
  };
  const mats: HullMats = {
    hull: std(0xd9dee6, 0.45, 0.3),
    panel: std(0x5a7490, 0.45, 0.5),
    dark: std(0x262a31, 0.55, 0.7),
    trim: std(0xa9b3bf, 0.35, 0.75),
    paint: std(0xff6418, 0.55, 0.1, { emissive: new THREE.Color(0xff6418).multiplyScalar(0.12) }),
    glow: new THREE.MeshBasicMaterial({ color: 0xbff4ff }),
    burn: new THREE.MeshBasicMaterial({ color: 0xffb070 }),
  };
  const k = new HullKit(() => 0.5);
  const ring = (n: number) => ngon(n);
  const R = (w: number) => ({ w, h: w });
  // the hull: a blunt nose swelling to a straight barrel, tapering to the motor
  const body: Station[] = [{ x: 3.25, ...R(0.5) }, { x: 3.12, ...R(1.3) }, { x: 2.85, ...R(2.0) }, { x: 2.45, ...R(2.45) }, { x: 1.9, ...R(2.62) },
    { x: -1.5, ...R(2.62) }, { x: -2.15, ...R(2.42) }, { x: -2.55, ...R(2.0) }];
  k.loft('hull', body, ring(10));
  // the heat shield over the nose, standing proud of the hull with a lip at its back edge
  k.loft('dark', [{ x: 3.29, ...R(0.52) }, { x: 3.15, ...R(1.36) }, { x: 2.88, ...R(2.08) }, { x: 2.6, ...R(2.5) }], ring(10));
  // steel-blue collars and the rescue-orange band
  const collar = (mat: 'panel' | 'paint', xa: number, xb: number, w: number) =>
    k.loft(mat, [{ x: xa, ...R(w - 0.06) }, { x: xa - 0.05, ...R(w) }, { x: xb + 0.05, ...R(w) }, { x: xb, ...R(w - 0.06) }], ring(10));
  collar('panel', 2.0, 1.55, 2.72); collar('panel', -0.9, -1.45, 2.72); collar('paint', 0.55, 0.05, 2.7);
  // the stern skirt and the ejection motor
  k.loft('dark', [{ x: -2.45, ...R(2.12) }, { x: -2.6, ...R(2.22) }, { x: -2.82, ...R(1.72) }, { x: -2.92, ...R(1.2) }], ring(10));
  k.add('trim', nozzleGeometry(0.36, 0.62, MOTOR_X - MOUTH, 14), MOTOR_X, 0, 0);
  // a viewport each side: a dark frame round a lit pane (the flank faces of the ten-sided hull sit 1.25 out)
  for (const s of [1, -1]) {
    k.plate('dark', 1.05, 0.55, 0.1, 0.9, 0.05, s * 1.27, 0.03);
    k.box('glow', 0.82, 0.34, 0.04, 0.9, 0.05, s * 1.335);
  }
  // grab rails along the top
  for (const z of [0.42, -0.42]) {
    k.bar('trim', -1.1, 1.3, 1.31, z, 0.07, 0.07);
    for (const x of [-0.9, 0.2, 1.15]) k.box('trim', 0.07, 0.16, 0.07, x, 1.22, z);
  }
  // attitude thrusters, fore and aft, at the four quarters
  const rcs: THREE.Vector3[] = [];
  for (const x of [2.15, -1.85]) for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, y = Math.sin(a), z = Math.cos(a);
    k.plate('dark', 0.34, 0.24, 0.24, x, y * 1.3, z * 1.3, 0.05);
    rcs.push(new THREE.Vector3(x, y * 1.55, z * 1.55));
  }
  // four stabiliser fins in an X, their tips rescue orange
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, rx = Math.PI / 2 - a, y = Math.sin(a), z = Math.cos(a);
    k.plate('panel', 1.0, 0.78, 0.07, -2.15, y * 1.42, z * 1.42, 0.03, rx);
    k.plate('paint', 0.5, 0.16, 0.09, -2.32, y * 1.78, z * 1.78, 0.03, rx);
  }
  // the beacon mast and a whip antenna
  k.add('trim', new THREE.CylinderGeometry(0.04, 0.05, 0.5, 6), -0.6, 1.5, 0);
  k.add('dark', new THREE.CylinderGeometry(0.11, 0.11, 0.12, 8), -0.6, 1.76, 0);
  k.add('trim', new THREE.CylinderGeometry(0.015, 0.022, 1.4, 4), -1.85, 1.75, 0.3, 0, 0, 0.35);

  const group = new THREE.Group(); group.name = 'escape-pod';
  group.add(k.build(mats, 'escape-pod'));
  // her interceptor's number on both flanks, aft of the viewports (painted lettering needs a canvas)
  if (typeof document !== 'undefined') for (const s of [1, -1] as const) group.add(hullLettering('SB-2', '#1d2a44', 2.88, 0.36, -0.42, 0.05, s * 1.262, s)); // the canvas is 8:1

  const add = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true, opacity, depthWrite: false, fog: false, toneMapped: false });
  const sprite = (color: number, size: number) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sp.scale.setScalar(size); group.add(sp); return sp;
  };
  // the beacon (red, on the mast) and a white strobe under the belly
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a3a, toneMapped: false }));
  beacon.position.set(-0.6, 1.86, 0); group.add(beacon);
  const beaconGlow = sprite(0xff3040, 1.3); beaconGlow.position.copy(beacon.position);
  const strobe = sprite(0xffffff, 1.1); strobe.position.set(-0.2, -1.38, 0);
  // the motor: a hot throat, an inner and an outer plume that fade toward their tips, and a glow at the nozzle
  const throat = new THREE.Mesh(new THREE.CircleGeometry(0.34, 14), add(0xffd8a0));
  throat.rotation.y = -Math.PI / 2; throat.position.x = MOTOR_X - 0.08; group.add(throat);
  const plume = (r: number, len: number, color: number, opacity: number) => {
    const g = new THREE.ConeGeometry(r, len, 14, 1, true); g.rotateZ(Math.PI / 2); g.translate(-len / 2, 0, 0); // apex toward -X
    const c = new THREE.Color(color), pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    // max(0, ...): the tip can land a hair below 0, and a NaN colour blacks out the bloom
    for (let i = 0; i < pos.count; i++) { const f = Math.pow(Math.max(0, 1 + pos.getX(i) / len), 1.6); col[i * 3] = c.r * f; col[i * 3 + 1] = c.g * f; col[i * 3 + 2] = c.b * f; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    m.position.x = MOUTH + 0.12; group.add(m); return m;
  };
  const inner = plume(0.32, 2.0, 0xfff0c8, 1), outer = plume(0.6, 4.4, 0xff7a30, 0.55);
  const motorGlow = sprite(0xffa050, 2.6); motorGlow.position.x = MOUTH;
  // attitude-thruster puffs
  const puffs = rcs.map(p => { const sp = sprite(0xe8f4ff, 0.9); sp.position.copy(p); sp.visible = false; return sp; });

  const frac = (x: number) => x - Math.floor(x);
  return {
    group, length: 3.29 - MOUTH,
    update(t: number) {
      // the motor: full thrust, then it coughs and dies
      const flick = 0.85 + 0.15 * Math.sin(t * 97) * Math.sin(t * 61 + 1.3);
      const burn = t < 0 ? 0 : t < BURN ? 1 : t < BURN + GUTTER ? (1 - (t - BURN) / GUTTER) * (0.4 + 0.6 * Math.abs(Math.sin(t * 43))) : 0;
      for (const o of [throat, inner, outer, motorGlow]) o.visible = burn > 0.01;
      inner.scale.set((0.7 + 0.3 * burn) * flick, 0.8 + 0.2 * burn, 0.8 + 0.2 * burn);
      outer.scale.set((0.5 + 0.5 * burn) * (2 - flick), 0.7 + 0.3 * burn, 0.7 + 0.3 * burn);
      (inner.material as THREE.MeshBasicMaterial).opacity = burn;
      (outer.material as THREE.MeshBasicMaterial).opacity = 0.55 * burn;
      (throat.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.7 * burn;
      motorGlow.scale.setScalar(2.6 * burn * flick);
      // the beacon blinks; the strobe double-flashes
      const on = frac(t * 1.25) < 0.35;
      beacon.visible = on; beaconGlow.visible = on;
      const ph = frac(t * 0.9); strobe.visible = ph < 0.04 || (ph > 0.1 && ph < 0.14);
      // once the motor is out, the thrusters puff to hold her steady
      puffs.forEach((p, i) => { p.visible = t > BURN + 0.3 && frac(t * 1.7 + i * 0.618) < 0.05; });
    },
  };
}
