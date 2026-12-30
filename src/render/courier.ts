import * as THREE from 'three';
import { greeble } from './greeble';
import { box, glowSprite } from './ashfall';
import { holoSignTexture } from './textures';

/**
 * The white-gold Halcyon courier with no transponder: seen loading fire-control cores at Ring 9 (circuit 4) and at
 * Corvane's Hangar 3 (circuit 5). Local +X is forward; the cargo cradle under it starts hidden.
 */
export interface CourierModel { group: THREE.Group; flames: THREE.Mesh[]; glows: THREE.Sprite[]; cargo: THREE.Group; crateGlows: THREE.Sprite[] }

const X = new THREE.Vector3(1, 0, 0), _v = new THREE.Vector3();
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A beam of square section from a to b. */
function beam(a: THREE.Vector3, b: THREE.Vector3, w: number, mat: THREE.Material) {
  const len = a.distanceTo(b), m = box(len, w, w, mat);
  m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(X, _v.subVectors(b, a).normalize());
  return m;
}

export function halcyonCourier(glow: THREE.Texture, env: THREE.Texture | null): CourierModel {
  const g = new THREE.Group(), crateGlows: THREE.Sprite[] = [];
  const pearl = new THREE.MeshStandardMaterial({ color: 0xd8d0c2, roughness: 0.32, metalness: 0.35, envMap: env, envMapIntensity: 0.7 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.3, metalness: 1, envMap: env, envMapIntensity: 1, emissive: 0x1a1004 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14), pearl); body.scale.set(50, 8.5, 13); g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(5.5, 36, 16), pearl); nose.rotation.z = -Math.PI / 2; nose.position.x = 60; g.add(nose);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.05, metalness: 0.3, envMap: env, envMapIntensity: 1.6, emissive: 0x5a4010, emissiveIntensity: 0.4 }));
  canopy.scale.set(14, 4.5, 6.5); canopy.position.set(22, 6.5, 0); g.add(canopy);
  for (const side of [1, -1]) {
    const sh = new THREE.Shape([V(14, 0, 0), V(-30, 0, 0), V(-46, 50, 0), V(-34, 52, 0)].map(p => new THREE.Vector2(p.x, p.y * side)));
    const wg = new THREE.ExtrudeGeometry(sh, { depth: 2, bevelEnabled: false }); wg.rotateX(Math.PI / 2);
    const w = new THREE.Mesh(wg, pearl); w.position.y = 0; g.add(w);
    g.add(beam(V(14, 0.5, 0), V(-34, 0.5, 52 * side), 1.6, gold));
    const tip = glowSprite(glow, side > 0 ? 0x40ff80 : 0xff3020, 10); tip.position.set(-40, 1, 52 * side); g.add(tip);
  }
  for (const x of [12, -18]) { const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 32), gold); r.rotation.y = Math.PI / 2; const k = Math.sqrt(1 - (x / 50) ** 2); r.scale.set(13.2 * k, 8.7 * k, 1); r.position.x = x; g.add(r); }
  const logo = new THREE.MeshBasicMaterial({ map: holoSignTexture('HALCYON', '#f0d890'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const side of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(36, 7), logo); p.position.set(0, 2, 12.4 * side); if (side < 0) p.rotation.y = Math.PI; g.add(p); }
  const flameGeo = new THREE.ConeGeometry(0.8, 1, 12, 1, true); flameGeo.rotateZ(Math.PI / 2); flameGeo.translate(-0.5, 0, 0);
  const flames: THREE.Mesh[] = [], glows: THREE.Sprite[] = [];
  for (const z of [10, -10]) {
    const n = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4, 30, 16), pearl); n.rotation.z = Math.PI / 2; n.position.set(-38, 0, z); g.add(n);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.6, 8, 20), gold); lip.rotation.y = Math.PI / 2; lip.position.set(-53, 0, z); g.add(lip);
    const s = glowSprite(glow, 0xffd890, 16); s.position.set(-55, 0, z); g.add(s); glows.push(s);
    const f = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xfff0c8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
    f.position.set(-54, 0, z); f.scale.set(6, 4, 4); g.add(f); flames.push(f);
  }
  g.add(greeble(g, { count: 150, size: 1.9, seed: 5, lights: 0.12, lightColors: [0xffd890, 0x8ae8ff, 0xff5040] }));
  // the cradle and its cargo (loaded during the cut to the courier)
  const cargo = new THREE.Group();
  cargo.add(box(64, 2, 2, gold, -4, -12, 11), box(64, 2, 2, gold, -4, -12, -11));
  const crate = new THREE.MeshStandardMaterial({ color: 0x2e3034, roughness: 0.45, metalness: 0.85 });
  for (let i = 0; i < 4; i++) {
    for (const z of [-6, 6]) { cargo.add(box(13, 10, 11, crate, -26 + i * 15, -17, z)); }
    const s = glowSprite(glow, 0x3ff0ff, 18, 0.6); s.position.set(-26 + i * 15, -16, 0); cargo.add(s); crateGlows.push(s);
  }
  cargo.visible = false; g.add(cargo);
  g.userData.engine = { kind: 'small', ref: 10 };
  return { group: g, flames, glows, cargo, crateGlows };
}
