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
const _c = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();

/** How far a `clearProxy` box keeps from the tube wall, less `margin`: exact, against every centreline sample. */
function boxRoom(track: Track, mesh: THREE.Mesh, margin: number): number {
  const g = mesh.geometry; if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox!;
  mesh.matrixWorld.decompose(_c, _q, _s); _q.invert();
  _p.addVectors(bb.min, bb.max).multiplyScalar(0.5).applyMatrix4(mesh.matrixWorld); // the box's centre
  const hx = (bb.max.x - bb.min.x) * 0.5 * Math.abs(_s.x), hy = (bb.max.y - bb.min.y) * 0.5 * Math.abs(_s.y), hz = (bb.max.z - bb.min.z) * 0.5 * Math.abs(_s.z);
  const P = track.centreline, n = track.count;
  let best = Infinity;
  for (let i = 0; i < n; i++) {
    _d.set(P[i * 3] - _p.x, P[i * 3 + 1] - _p.y, P[i * 3 + 2] - _p.z).applyQuaternion(_q); // into the box's frame
    const dx = Math.max(0, Math.abs(_d.x) - hx), dy = Math.max(0, Math.abs(_d.y) - hy), dz = Math.max(0, Math.abs(_d.z) - hz);
    const d = dx * dx + dy * dy + dz * dz; if (d < best) best = d;
  }
  return Math.sqrt(best) - track.def.radius - margin;
}

/**
 * How far the solid-looking parts of `obj` keep from the tube wall, less `margin` (negative: they reach into the tube,
 * by about that much). Samples each mesh's bounding box on a grid about 30 units apart; glows and haze don't count, nor
 * meshes marked `userData.noClear` (a detailed hull that carries an invisible proxy box for this instead: `clearProxy`,
 * which is measured exactly).
 */
export function tubeIntrusion(track: Track, obj: THREE.Object3D, margin = 30): number {
  const R = track.def.radius, D = 30;
  let worst = Infinity;
  obj.updateMatrixWorld(true);
  obj.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.noClear) return;
    if (mesh.userData.clearBox) { worst = Math.min(worst, boxRoom(track, mesh, margin)); return; }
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

/**
 * Stand an invisible box round everything solid in `obj`, in its own frame, and let the clearance checks test that
 * instead of each of its meshes: a registry hull is a dozen merged meshes, each nearly as big as the hull, sampled by
 * the thousand points, where the box is measured exactly against the centreline in one pass.
 */
export function clearProxy(obj: THREE.Object3D) {
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert(), box = new THREE.Box3(), part = new THREE.Box3(), rel = new THREE.Matrix4();
  obj.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.noClear) return;
    mesh.userData.noClear = true;
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material;
    if (mat.blending === THREE.AdditiveBlending) return; // glows don't count here either
    const g = mesh.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
    for (let k = 0; k < (inst ? inst.count : 1); k++) {
      rel.multiplyMatrices(inv, mesh.matrixWorld); if (inst) { inst.getMatrixAt(k, _i); rel.multiply(_i); }
      box.union(part.copy(g.boundingBox!).applyMatrix4(rel));
    }
  });
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3()), proxy = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshBasicMaterial());
  box.getCenter(proxy.position); proxy.visible = false; proxy.name = 'clear-proxy'; proxy.userData.clearBox = true; obj.add(proxy);
}

/**
 * Move `obj` along `dir` (a unit vector, away from the track) until nothing solid-looking reaches into the tube; gives up
 * after `tries` steps. Returns how far it moved (Infinity when it gave up: it is left where it stopped).
 */
export function pushClear(track: Track, obj: THREE.Object3D, dir: THREE.Vector3, margin = 30, tries = 16): number {
  let moved = 0;
  for (let i = 0; i < tries; i++) {
    const r = tubeIntrusion(track, obj, margin);
    if (r >= 0) return moved;
    const d = Math.max(40, -r + 20); obj.position.addScaledVector(dir, d); moved += d;
  }
  return tubeIntrusion(track, obj, margin) >= 0 ? moved : Infinity;
}

/**
 * Of the ways out in `dirs` (unit vectors), move `obj` the shortest that clears the tube (a big wreck placed on the inside
 * of a bend can be miles from clear across the infield, and a few hundred units up). Stays put when it already clears.
 */
export function pushClearShortest(track: Track, obj: THREE.Object3D, dirs: THREE.Vector3[], margin = 30, tries = 40) {
  const start = obj.position.clone();
  let best = Infinity, at = start.clone();
  for (const dir of dirs) {
    obj.position.copy(start);
    const d = pushClear(track, obj, dir, margin, tries);
    if (d < best) { best = d; at = obj.position.clone(); }
    if (d === 0) break;
  }
  obj.position.copy(at);
}
