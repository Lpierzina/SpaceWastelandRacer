import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FRAGMENT_KINDS, HULL_SHARE, STRIPES, fragmentGeometry } from '../src/render/fragments';
import { PropKit } from '../src/render/sceneKit';
import { TRACKS } from '../src/data/tracks';

/*
 * Phase 6 of the visual overhaul: the hull fragments that stand in for the battlefields' rocks (same instances, same
 * sizes, same hitboxes), and the prop kit the mentors' rooms are furnished with.
 */

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const reach = (g: THREE.BufferGeometry) => {
  const p = g.attributes.position, v = new THREE.Vector3(); let r = 0;
  for (let i = 0; i < p.count; i++) r = Math.max(r, v.fromBufferAttribute(p, i).length());
  return r;
};

describe('hull fragments', () => {
  for (const kind of FRAGMENT_KINDS) {
    it(`${kind}: the size of the rock it replaces, painted, lit, and lighter in the field cut`, () => {
      const full = fragmentGeometry(kind, STRIPES.coalition, 3), field = fragmentGeometry(kind, STRIPES.thrask, 3, 'field');
      for (const g of [full, field]) {
        // a rock is a unit dodecahedron: a fragment fills about the same space, so the debris hitboxes still fit
        expect(reach(g)).toBeGreaterThan(0.75);
        expect(reach(g)).toBeLessThan(1.25);
        expect(g.attributes.color?.count).toBe(g.attributes.position.count);
        const n = g.attributes.normal, v = new THREE.Vector3();
        for (let i = 0; i < n.count; i++) expect(Math.abs(v.fromBufferAttribute(n, i).length() - 1)).toBeLessThan(1e-3);
      }
      // the field cut is the one drawn by the hundred (debris fields, the Heart's disc): a few dozen to a hundred triangles
      expect(tris(field)).toBeLessThan(tris(full));
      expect(tris(field)).toBeLessThanOrEqual(130);
    });
  }

  it('the same seed builds the same piece (a track looks the same every race)', () => {
    const a = fragmentGeometry('section', STRIPES.plain, 9, 'field'), b = fragmentGeometry('section', STRIPES.plain, 9, 'field');
    expect(Array.from(a.attributes.position.array)).toEqual(Array.from(b.attributes.position.array));
  });

  it('every circuit has a share of hull among its debris; the shipyard has none (nothing has been fought over there)', () => {
    for (const t of TRACKS) expect(HULL_SHARE[t.theme], t.id).toBeGreaterThanOrEqual(0);
    for (const s of Object.values(HULL_SHARE)) expect(s).toBeLessThanOrEqual(1);
    expect(HULL_SHARE.halcyon).toBe(0);
  });
});

describe('the prop kit', () => {
  it('merges everything into one mesh per material, every triangle kept and placed', () => {
    const steel = new THREE.MeshStandardMaterial(), paint = new THREE.MeshStandardMaterial({ vertexColors: true });
    const kit = new PropKit()
      .box(steel, 1, 2, 1, 5, 0, 0)
      .cyl(steel, 0.5, 0.5, 2, 8, -5, 0, 0)
      .run(steel, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 10), 0.2)
      .add(paint, fragmentGeometry('plate', STRIPES.thrask, 2), 0, 3, 0);
    const g = kit.build();
    expect(g.children.length).toBe(2);
    const [a, b] = g.children as THREE.Mesh[];
    expect(a.material).toBe(steel); expect(b.material).toBe(paint);
    expect(tris(a.geometry)).toBe(12 + tris(new THREE.CylinderGeometry(0.5, 0.5, 2, 8)) + 12);
    expect(b.geometry.attributes.color).toBeDefined();
    a.geometry.computeBoundingBox();
    const box = a.geometry.boundingBox!;
    expect(box.max.x).toBeCloseTo(5.5); expect(box.min.x).toBeCloseTo(-5.5); expect(box.max.z).toBeCloseTo(10); expect(box.min.z).toBeCloseTo(-0.5); // the run ends at its end point; the box and cylinder reach z -0.5
  });

  it('a plain box among painted parts takes white, so the merge still works', () => {
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true });
    const g = new PropKit().add(paint, fragmentGeometry('slab', STRIPES.coalition, 4)).box(paint, 1, 1, 1, 2, 0, 0).build();
    const m = g.children[0] as THREE.Mesh, c = m.geometry.attributes.color;
    expect(c.count).toBe(m.geometry.attributes.position.count);
    expect(c.getX(c.count - 1)).toBe(1);
  });
});
