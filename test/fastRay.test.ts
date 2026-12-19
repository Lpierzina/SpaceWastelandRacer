import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildCapital, type CapitalMaterials } from '../src/render/capitalRegistry';
import { fastRays } from '../src/render/fastRay';
import type { HullMats } from '../src/render/hullKit';
import { rng } from '../src/core/rng';

/*
 * The triangle tree behind fastRays must be invisible: every ray gets the same hits as three's own test, in the same
 * order, with the same fields, so the names painted on a hull and the breaches torn in it land where they always did.
 */

beforeAll(() => {
  const ctx: object = new Proxy({}, {
    get: (t: Record<string | symbol, unknown>, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 100 }) : () => ctx),
    set: (t: Record<string | symbol, unknown>, k, v) => { t[k] = v; return true; },
  });
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});

const materials = (faction: CapitalMaterials['faction']): CapitalMaterials => {
  const m = new THREE.MeshStandardMaterial(), back = new THREE.MeshStandardMaterial({ side: THREE.BackSide }), both = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  const mats: HullMats = { hull: m, panel: both, dark: back, trim: m, paint: both, glow: m, burn: m };
  return { mats, windows: new THREE.Texture(), engine: 0xffffff, faction, state: 'intact' };
};
const glow = new THREE.Texture();

/** three's own test: take the tree off every mesh */
const plain = (root: THREE.Object3D) => root.traverse(o => { delete (o as { _computeIntersections?: unknown })._computeIntersections; });
const fields = (h: THREE.Intersection) => [
  h.distance, h.point.x, h.point.y, h.point.z, h.object.uuid, h.faceIndex, h.instanceId,
  h.face?.a, h.face?.b, h.face?.c, h.face?.normal.x, h.face?.normal.y, h.face?.normal.z,
  h.normal?.x, h.normal?.y, h.normal?.z, h.uv?.x, h.uv?.y, h.barycoord?.x, h.barycoord?.y, h.barycoord?.z,
];

describe('fast hull rays', () => {
  it('hits exactly what three hits, in the same order, on moved and turned hulls', () => {
    const cases = [['coalition.dauntless', 'intact'], ['thrask.dreadnought', 'wrecked'], ['choir.carrier', 'damaged'], ['belt.salvage', 'wrecked']] as const;
    let hits = 0, rays = 0;
    for (const [id, state] of cases) {
      const b = buildCapital(id, { glow, rand: rng(3), quality: 'medium', state, materials: materials(id.split('.')[0] as CapitalMaterials['faction']) });
      const g = b.group; g.position.set(120, -40, 35); g.rotation.set(0.3, 0.7, -0.2); g.scale.setScalar(1.25); g.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), R = box.getSize(new THREE.Vector3()).length();
      const r = rng(11), list: { o: THREE.Vector3; d: THREE.Vector3; far: number }[] = [];
      const inBox = () => new THREE.Vector3(box.min.x + r() * (box.max.x - box.min.x), box.min.y + r() * (box.max.y - box.min.y), box.min.z + r() * (box.max.z - box.min.z));
      const verts: THREE.Vector3[] = [];
      g.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 97) verts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); });
      for (let i = 0; i < 80; i++) { // from outside, at a point inside or at a corner of the plating (edges and shared vertices)
        const o = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(R).add(c);
        list.push({ o, d: (i % 2 ? inBox() : verts[Math.floor(r() * verts.length)].clone()).sub(o).normalize(), far: Infinity });
      }
      for (let i = 0; i < 40; i++) { // straight down a world axis, the way the breach finder looks
        const o = inBox(), ax = Math.floor(r() * 3), s = r() < 0.5 ? 1 : -1, d = new THREE.Vector3(); d.setComponent(ax, s);
        o.setComponent(ax, ax === 0 ? (s > 0 ? box.min.x - 50 : box.max.x + 50) : ax === 1 ? (s > 0 ? box.min.y - 50 : box.max.y + 50) : (s > 0 ? box.min.z - 50 : box.max.z + 50));
        list.push({ o, d, far: Infinity });
      }
      for (let i = 0; i < 30; i++) list.push({ o: inBox(), d: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), far: r() < 0.5 ? 60 : Infinity }); // from inside, some short
      const rc = new THREE.Raycaster(); rc.camera = new THREE.PerspectiveCamera();
      const cast = () => list.map(({ o, d, far }) => { rc.set(o, d); rc.far = far; return rc.intersectObject(g, true).map(fields); });
      plain(g); let t0 = performance.now(); const want = cast(), slow = performance.now() - t0;
      fastRays(g); t0 = performance.now(); const got = cast(), fast = performance.now() - t0;
      expect(got).toEqual(want);
      rays += list.length; hits += want.filter(h => h.length).length;
      console.log(id, state, want.filter(h => h.length).length, '/', list.length, 'rays hit', want.flat().length, 'hits;', slow.toFixed(0), 'ms in three,', fast.toFixed(0), 'ms with the tree');
    }
    expect(hits).toBeGreaterThan(rays * 0.3); // the rays did find the hulls
  }, 180000);

  it('leaves small, grouped and instanced meshes to three', () => {
    const small = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshStandardMaterial());
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial(), 4);
    for (let i = 0; i < 4; i++) inst.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 3, 0, 0));
    const g = new THREE.Group(); g.add(small, inst); g.updateMatrixWorld(true);
    const rc = new THREE.Raycaster(new THREE.Vector3(0, 0, 100), new THREE.Vector3(0, 0, -1));
    const want = rc.intersectObject(g, true).map(fields);
    fastRays(g);
    expect('_computeIntersections' in inst && Object.hasOwn(inst, '_computeIntersections')).toBe(false);
    expect(rc.intersectObject(g, true).map(fields)).toEqual(want);
  });
});
