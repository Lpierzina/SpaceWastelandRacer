import * as THREE from 'three';
import type { Track } from '../game/track';

/*
 * Set dressing stays outside the tube. Ships fly anywhere inside it and only the race's own obstacles are solid, so
 * anything drawn in there can be flown straight through. Everything placed beside the track checks itself against the
 * whole lap here (the track can come back past a big wreck far from where it was placed).
 */

/** The largest radius (up to `radius`) a thing centred at `p` can have and keep `margin` clear of the tube wall; 0.0001 when nothing fits. */
export function fitOutside(track: Track, p: THREE.Vector3, radius: number, margin = 8): number {
  const R = track.def.radius, room = track.clearance(p, R + radius + margin) - R - margin;
  return Math.max(0.0001, Math.min(radius, room));
}

const _b = new THREE.Box3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _i = new THREE.Matrix4();

/**
 * How far the solid-looking parts of `obj` keep from the tube wall, less `margin` (negative: they reach into the tube,
 * by about that much). Samples each mesh's bounding box on a grid about 30 units apart; glows and haze don't count.
 */
export function tubeIntrusion(track: Track, obj: THREE.Object3D, margin = 30): number {
  const R = track.def.radius, D = 30;
  let worst = Infinity;
  obj.updateMatrixWorld(true);
  obj.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material;
    if (mat.blending === THREE.AdditiveBlending) return;
    const g = mesh.geometry; if (!g.boundingBox) g.computeBoundingBox();
    _b.copy(g.boundingBox!);
    const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
    for (let k = 0; k < (inst ? inst.count : 1); k++) {
      if (inst) { inst.getMatrixAt(k, _i); _m.multiplyMatrices(mesh.matrixWorld, _i); } else _m.copy(mesh.matrixWorld);
      const sx = _p.setFromMatrixColumn(_m, 0).length(), sy = _p.setFromMatrixColumn(_m, 1).length(), sz = _p.setFromMatrixColumn(_m, 2).length();
      const ex = (_b.max.x - _b.min.x) * sx, ey = (_b.max.y - _b.min.y) * sy, ez = (_b.max.z - _b.min.z) * sz;
      const nx = Math.min(40, Math.ceil(ex / D)), ny = Math.min(40, Math.ceil(ey / D)), nz = Math.min(40, Math.ceil(ez / D));
      const slack = 0.5 * Math.hypot(ex / nx, ey / ny, ez / nz); // a sample stands for the cell round it
      for (let a = 0; a <= nx; a++) for (let b = 0; b <= ny; b++) for (let c = 0; c <= nz; c++) {
        _p.set(_b.min.x + (_b.max.x - _b.min.x) * a / nx, _b.min.y + (_b.max.y - _b.min.y) * b / ny, _b.min.z + (_b.max.z - _b.min.z) * c / nz).applyMatrix4(_m);
        const room = track.clearance(_p, R + margin + slack + 1) - R - margin - slack;
        if (room < worst) worst = room;
      }
    }
  });
  return worst;
}

/** Move `obj` along `dir` (a unit vector, away from the track) until nothing solid-looking reaches into the tube. */
export function pushClear(track: Track, obj: THREE.Object3D, dir: THREE.Vector3, margin = 30) {
  for (let i = 0; i < 16; i++) {
    const r = tubeIntrusion(track, obj, margin);
    if (r >= 0) return;
    obj.position.addScaledVector(dir, Math.max(40, -r + 20));
  }
}
