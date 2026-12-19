import * as THREE from 'three';

/*
 * Exact ray tests for big meshes, faster.
 *
 * three tests a ray against every triangle of a mesh. Dressing a capital hull (its painted names, its breach sites)
 * casts some hundreds of rays at merged meshes of tens of thousands of triangles, which made the battle scenes slow
 * to build. `fastRays` gives such meshes a tree of boxes over their triangles, built when the first ray comes and
 * dropped once the build that cast it is over, so a ray only tests the triangles whose boxes it passes through.
 *
 * Every triangle that is tested goes through the same steps as in three (Mesh._computeIntersections and its
 * checkGeometryIntersection): the same triangle test with the same side rule, the same distance, near and far, the
 * same face, normal, uv and barycentric fields, pushed in the same triangle order. The boxes are padded, so no
 * triangle three would hit is left out, and three's own sort then ranks the hits. A ray gets the same answer, to the
 * last bit, as without the tree: the names and breaches land where they did.
 */

interface Tree {
  geo: THREE.BufferGeometry; pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute; index: THREE.BufferAttribute | null;
  posV: number; idxV: number; end: number;
  box: Float64Array; kids: Int32Array; start: Int32Array; count: Int32Array; order: Int32Array;
}
type Hit = THREE.Intersection & { uv1?: THREE.Vector2; barycoord?: THREE.Vector3 };
type Fast = THREE.Mesh & { _computeIntersections: (rc: THREE.Raycaster, out: THREE.Intersection[], ray: THREE.Ray) => void };

const LEAF = 4, MIN_TRIS = 256, KEEP = 48, AFTER = 2;
const trees = new Map<THREE.BufferGeometry, Tree>(), rays = new Map<THREE.BufferGeometry, number>();
let sweep = 0;
const base = (THREE.Mesh.prototype as unknown as Fast)._computeIntersections;
const version = (a: Tree['pos']) => ((a as THREE.BufferAttribute).isBufferAttribute ? (a as THREE.BufferAttribute).version : (a as THREE.InterleavedBufferAttribute).data.version);

/** let the plain meshes under `root` take rays through a triangle tree (same answers as three's own test, faster) */
export function fastRays(root: THREE.Object3D) {
  root.traverse(o => {
    const m = o as Fast & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean; isBatchedMesh?: boolean };
    if (m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && !m.isBatchedMesh) m._computeIntersections = fastIntersections;
  });
}

/** the tree for this mesh's triangles, or null where three's own loop is the one to run (small, grouped, morphing) */
function treeFor(mesh: THREE.Mesh): Tree | null {
  const geo = mesh.geometry, pos = geo.attributes.position, index = geo.index;
  if (!pos || Array.isArray(mesh.material) || geo.drawRange.start > 0) return null;
  if (geo.morphAttributes.position && mesh.morphTargetInfluences) return null;
  const end = Math.min(index ? index.count : pos.count, geo.drawRange.count);
  if (end % 3 || end / 3 < MIN_TRIS) return null;
  let t = trees.get(geo);
  if (t && (t.pos !== pos || t.index !== index || t.posV !== version(pos) || t.idxV !== (index ? index.version : -1) || t.end !== end)) { trees.delete(geo); t = undefined; }
  if (t) { trees.delete(geo); trees.set(geo, t); return t; } // most recently used last
  // a build is one synchronous run: let go of the trees (and the counts) once it is over
  if (!sweep) sweep = setTimeout(() => { trees.clear(); rays.clear(); sweep = 0; }, 0) as unknown as number;
  // a mesh that takes a ray or two (a hull's top, found once) is quicker tested whole than sorted into a tree
  const n = (rays.get(geo) ?? 0) + 1; rays.set(geo, n);
  if (n <= AFTER) return null;
  t = build(geo, pos, index, end);
  trees.set(geo, t);
  while (trees.size > KEEP) trees.delete(trees.keys().next().value!);
  return t;
}

function build(geo: THREE.BufferGeometry, pos: Tree['pos'], index: THREE.BufferAttribute | null, end: number): Tree {
  const T = end / 3, tb = new Float64Array(T * 6), cen = new Float64Array(T * 3);
  let gx0 = Infinity, gy0 = Infinity, gz0 = Infinity, gx1 = -Infinity, gy1 = -Infinity, gz1 = -Infinity;
  for (let t = 0; t < T; t++) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < 3; k++) {
      const v = index ? index.getX(t * 3 + k) : t * 3 + k, x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    tb[t * 6] = x0; tb[t * 6 + 1] = y0; tb[t * 6 + 2] = z0; tb[t * 6 + 3] = x1; tb[t * 6 + 4] = y1; tb[t * 6 + 5] = z1;
    cen[t * 3] = (x0 + x1) / 2; cen[t * 3 + 1] = (y0 + y1) / 2; cen[t * 3 + 2] = (z0 + z1) / 2;
    if (x0 < gx0) gx0 = x0; if (y0 < gy0) gy0 = y0; if (z0 < gz0) gz0 = z0; if (x1 > gx1) gx1 = x1; if (y1 > gy1) gy1 = y1; if (z1 > gz1) gz1 = z1;
  }
  // pad every box well past any rounding in three's triangle test (which works in doubles on float32 positions)
  const ext = Math.max(gx1 - gx0, gy1 - gy0, gz1 - gz0, Math.abs(gx0), Math.abs(gx1), Math.abs(gy0), Math.abs(gy1), Math.abs(gz0), Math.abs(gz1));
  const pad = (Number.isFinite(ext) ? ext : 0) * 1e-6 + 1e-6;
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { tb[t * 6 + k] -= pad; tb[t * 6 + 3 + k] += pad; }

  const cap = 2 * T + 1, box = new Float64Array(cap * 6), kids = new Int32Array(cap), start = new Int32Array(cap), count = new Int32Array(cap);
  const order = new Int32Array(T); for (let t = 0; t < T; t++) order[t] = t;
  let used = 1;
  const stack: number[] = [0, 0, T];
  while (stack.length) {
    const e = stack.pop()!, s = stack.pop()!, n = stack.pop()!;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    let c0 = Infinity, c1 = Infinity, c2 = Infinity, d0 = -Infinity, d1 = -Infinity, d2 = -Infinity;
    for (let i = s; i < e; i++) {
      const t = order[i], o = t * 6, c = t * 3;
      if (tb[o] < x0) x0 = tb[o]; if (tb[o + 1] < y0) y0 = tb[o + 1]; if (tb[o + 2] < z0) z0 = tb[o + 2];
      if (tb[o + 3] > x1) x1 = tb[o + 3]; if (tb[o + 4] > y1) y1 = tb[o + 4]; if (tb[o + 5] > z1) z1 = tb[o + 5];
      if (cen[c] < c0) c0 = cen[c]; if (cen[c + 1] < c1) c1 = cen[c + 1]; if (cen[c + 2] < c2) c2 = cen[c + 2];
      if (cen[c] > d0) d0 = cen[c]; if (cen[c + 1] > d1) d1 = cen[c + 1]; if (cen[c + 2] > d2) d2 = cen[c + 2];
    }
    box[n * 6] = x0; box[n * 6 + 1] = y0; box[n * 6 + 2] = z0; box[n * 6 + 3] = x1; box[n * 6 + 4] = y1; box[n * 6 + 5] = z1;
    const ex = d0 - c0, ey = d1 - c1, ez = d2 - c2, axis = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2, span = axis === 0 ? ex : axis === 1 ? ey : ez;
    if (e - s <= LEAF || !(span > 0)) { start[n] = s; count[n] = e - s; continue; }
    // split the centroids at the middle of their spread along the longest axis
    const cut = axis === 0 ? (c0 + d0) / 2 : axis === 1 ? (c1 + d1) / 2 : (c2 + d2) / 2;
    let i = s, j = e - 1;
    while (i <= j) { if (cen[order[i] * 3 + axis] < cut) i++; else { const w = order[i]; order[i] = order[j]; order[j] = w; j--; } }
    const mid = i > s && i < e ? i : (s + e) >> 1;
    const l = used; used += 2; kids[n] = l;
    stack.push(l, s, mid, l + 1, mid, e);
  }
  return { geo, pos, index, posV: version(pos), idxV: index ? index.version : -1, end,
    box: box.slice(0, used * 6), kids: kids.slice(0, used), start: start.slice(0, used), count: count.slice(0, used), order };
}

const _cands: number[] = [], _stack: number[] = [];
/** the triangles whose boxes the ray (local space, t >= 0) passes through, in ascending order */
function candidates(t: Tree, ray: THREE.Ray): number[] {
  const ox = ray.origin.x, oy = ray.origin.y, oz = ray.origin.z, dx = ray.direction.x, dy = ray.direction.y, dz = ray.direction.z;
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz, b = t.box;
  _cands.length = 0; _stack.length = 0; _stack.push(0);
  while (_stack.length) {
    const n = _stack.pop()!, o = n * 6;
    let lo = -1e-6, hi = Infinity;
    if (dx === 0) { if (ox < b[o] || ox > b[o + 3]) continue; } else { const a = (b[o] - ox) * ix, c = (b[o + 3] - ox) * ix; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c)); }
    if (dy === 0) { if (oy < b[o + 1] || oy > b[o + 4]) continue; } else { const a = (b[o + 1] - oy) * iy, c = (b[o + 4] - oy) * iy; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c)); }
    if (dz === 0) { if (oz < b[o + 2] || oz > b[o + 5]) continue; } else { const a = (b[o + 2] - oz) * iz, c = (b[o + 5] - oz) * iz; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c)); }
    if (!(lo <= hi)) continue;
    if (t.count[n]) { for (let i = t.start[n], e = i + t.count[n]; i < e; i++) _cands.push(t.order[i]); }
    else _stack.push(t.kids[n], t.kids[n] + 1);
  }
  return _cands.sort((p, q) => p - q);
}

const _vA = new THREE.Vector3(), _vB = new THREE.Vector3(), _vC = new THREE.Vector3(), _local = new THREE.Vector3(), _world = new THREE.Vector3();

/** stands in for Mesh._computeIntersections: the candidates only, each tested exactly as three tests it */
function fastIntersections(this: Fast, raycaster: THREE.Raycaster, intersects: THREE.Intersection[], ray: THREE.Ray) {
  const t = treeFor(this);
  if (!t) { base.call(this, raycaster, intersects, ray); return; }
  const material = this.material as THREE.Material, geo = this.geometry, index = geo.index, uv = geo.attributes.uv, uv1 = geo.attributes.uv1, normal = geo.attributes.normal;
  for (const tri of candidates(t, ray)) {
    const i = tri * 3, a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1, c = index ? index.getX(i + 2) : i + 2;
    this.getVertexPosition(a, _vA); this.getVertexPosition(b, _vB); this.getVertexPosition(c, _vC);
    const p = material.side === THREE.BackSide ? ray.intersectTriangle(_vC, _vB, _vA, true, _local) : ray.intersectTriangle(_vA, _vB, _vC, material.side === THREE.FrontSide, _local);
    if (p === null) continue;
    _world.copy(_local).applyMatrix4(this.matrixWorld);
    const distance = raycaster.ray.origin.distanceTo(_world);
    if (distance < raycaster.near || distance > raycaster.far) continue;
    const hit = { distance, point: _world.clone(), object: this } as Hit;
    const barycoord = new THREE.Vector3();
    THREE.Triangle.getBarycoord(_local, _vA, _vB, _vC, barycoord);
    if (uv) hit.uv = THREE.Triangle.getInterpolatedAttribute(uv as THREE.BufferAttribute, a, b, c, barycoord, new THREE.Vector2());
    if (uv1) hit.uv1 = THREE.Triangle.getInterpolatedAttribute(uv1 as THREE.BufferAttribute, a, b, c, barycoord, new THREE.Vector2());
    if (normal) {
      hit.normal = THREE.Triangle.getInterpolatedAttribute(normal as THREE.BufferAttribute, a, b, c, barycoord, new THREE.Vector3());
      if (hit.normal.dot(ray.direction) > 0) hit.normal.multiplyScalar(-1);
    }
    const face = { a, b, c, normal: new THREE.Vector3(), materialIndex: 0 };
    THREE.Triangle.getNormal(_vA, _vB, _vC, face.normal);
    hit.face = face; hit.barycoord = barycoord; hit.faceIndex = Math.floor(i / 3);
    intersects.push(hit);
  }
}
