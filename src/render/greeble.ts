import * as THREE from 'three';

/**
 * Greebles: the small machinery that makes a hull read as big and built. Scatters boxes, pipe stubs, vents and
 * little lights over the surfaces of a group's meshes (area-weighted, aligned to each face), as instanced meshes:
 * three draw calls however many pieces. Returns a group to add to the same parent.
 */
export interface GreebleOpts {
  count: number;
  /** typical piece size, world units */
  size: number;
  seed?: number;
  /** colour of the machinery (defaults to a dark gunmetal) */
  color?: number;
  /** fraction of pieces that carry a small light, and its colours */
  lights?: number; lightColors?: number[];
  /** only faces pointing this way (local), e.g. up (0,1,0): keeps the belly or the racing side clean */
  facing?: THREE.Vector3; minDot?: number;
}

interface Tri { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; n: THREE.Vector3; area: number; col: THREE.Color }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function triangles(root: THREE.Object3D, o: GreebleOpts): Tri[] {
  const out: Tri[] = []; root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse(obj => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || m.userData.noGreeble || m.userData.noDetail) return;
    const gp = (m.geometry as THREE.BufferGeometry & { parameters?: { radius?: number } }).parameters;
    if (m.geometry.type === 'SphereGeometry' && (gp?.radius ?? 0) * m.getWorldScale(_s).x > 400) return; // planets, suns
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (!(mat instanceof THREE.MeshStandardMaterial) || mat.transparent) return;
    const g = m.geometry, pos = g.attributes.position as THREE.BufferAttribute; if (!pos) return;
    const toRoot = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    const idx = g.index, n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
      const a = new THREE.Vector3().fromBufferAttribute(pos, ia).applyMatrix4(toRoot);
      const b = new THREE.Vector3().fromBufferAttribute(pos, ib).applyMatrix4(toRoot);
      const c = new THREE.Vector3().fromBufferAttribute(pos, ic).applyMatrix4(toRoot);
      const nrm = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      const area = nrm.length() * 0.5; if (area < o.size * o.size * 0.5) continue; // too small to hold a piece
      nrm.normalize();
      if (o.facing && nrm.dot(o.facing) < (o.minDot ?? 0.5)) continue;
      out.push({ a, b, c, n: nrm, area, col: mat.color });
    }
  });
  return out;
}

export function greeble(root: THREE.Object3D, o: GreebleOpts): THREE.Group {
  let s = (o.seed ?? 7) * 9301 + 49297; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const tris = triangles(root, o), group = new THREE.Group(); group.userData.noGreeble = true;
  if (!tris.length) return group;
  const cdf: number[] = []; let tot = 0; for (const t of tris) { tot += t.area; cdf.push(tot); }
  const pick = () => { const x = r() * tot; let lo = 0, hi = cdf.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] < x) lo = mid + 1; else hi = mid; } return tris[lo]; };
  // unless told, the pieces take the hull's own main colour, a shade darker, so they read as part of the ship
  const hull = new THREE.Color(0x3a3c44);
  if (o.color === undefined) { const w = new Map<string, { c: THREE.Color; a: number }>();
    for (const t of tris) { const k = t.col.getHexString(), e = w.get(k) ?? { c: t.col, a: 0 }; e.a += t.area; w.set(k, e); }
    let best = 0; for (const e of w.values()) if (e.a > best) { best = e.a; hull.copy(e.c).multiplyScalar(0.8); } }
  const metal = new THREE.MeshStandardMaterial({ color: o.color ?? hull, roughness: 0.5, metalness: 0.75 });
  metal.userData.panel = o.size * 0.8;
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), metal, o.count);
  const pipeGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8).rotateZ(Math.PI / 2).translate(0, 0.5, 0);
  const pipes = new THREE.InstancedMesh(pipeGeo, metal, Math.ceil(o.count * 0.35));
  const nLights = Math.ceil(o.count * (o.lights ?? 0.12));
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), lamp, nLights);
  const cols = o.lightColors ?? [0xffd08a, 0x8ae8ff, 0xff5040];
  let nb = 0, np = 0, nl = 0;
  const place = (mesh: THREE.InstancedMesh, i: number, t: Tri, w: number, h: number, d: number, lift = 0) => {
    // a random point in the triangle, the piece standing on it along the face normal, turned at random about it
    let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    _p.copy(t.a).addScaledVector(_s.subVectors(t.b, t.a), u).addScaledVector(_s.subVectors(t.c, t.a), v).addScaledVector(t.n, lift);
    _q.setFromUnitVectors(UP, t.n).multiply(_q2.setFromAxisAngle(UP, Math.floor(r() * 4) * Math.PI / 2 + (r() < 0.2 ? r() : 0)));
    mesh.setMatrixAt(i, _m.compose(_p, _q, _s.set(w, h, d)));
  };
  for (let i = 0; i < o.count; i++) {
    const t = pick(), k = r(), sz = o.size * (0.35 + r() * r() * 1.4);
    if (k < 0.3 && np < pipes.count) {
      // a pipe run or a tank lying on the hull
      const len = sz * (2 + r() * 5), rad = sz * (0.12 + r() * 0.2);
      place(pipes, np++, t, len, rad * 2, rad * 2);
    } else {
      // a box: flat plates, vents, junction boxes, the odd tall block
      const tall = r() < 0.15;
      place(boxes, nb++, t, sz * (0.6 + r()), sz * (tall ? 0.8 + r() : 0.12 + r() * 0.3), sz * (0.4 + r() * 0.9));
      if (nl < nLights && r() < (o.lights ?? 0.12) * 1.6) {
        const c = new THREE.Color(cols[Math.floor(r() * cols.length)]).multiplyScalar(2.2);
        place(lights, nl, t, sz * 0.14, sz * 0.14, sz * 0.14, 0); lights.setColorAt(nl++, c);
      }
    }
  }
  boxes.count = nb; pipes.count = np; lights.count = nl;
  for (const m of [boxes, pipes, lights]) { m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; if (m.count) group.add(m); }
  if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
  return group;
}
