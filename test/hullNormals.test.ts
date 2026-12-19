import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CAPITALS, capitalById } from '../src/render/capitalRegistry';
import { HullKit, type HullMats } from '../src/render/hullKit';
import { damageHull } from '../src/render/capitalDamage';
import { rng } from '../src/core/rng';

const mats = (): HullMats => {
  const m = new THREE.MeshStandardMaterial();
  return { hull: m, panel: m, dark: m, trim: m, paint: m, glow: m, burn: m };
};

/** vertices whose normal is not a unit vector: zero-length (a degenerate triangle's) or not finite */
function badNormals(root: THREE.Object3D) {
  const bad: string[] = [];
  root.traverse(o => {
    const m = o as THREE.Mesh, n = m.isMesh ? m.geometry.attributes.normal : undefined; if (!n) return;
    let k = 0;
    for (let i = 0; i < n.count; i++) { const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)); if (!(l > 1e-6)) k++; }
    if (k) bad.push(`${m.name || m.type}: ${k} of ${n.count}`);
  });
  return bad;
}

describe('hull kit normals', () => {
  // Phase 3 found a few hundred vertices with no normal (degenerate triangles in the lofts); the shader guards them,
  // and the kit now drops those triangles when it merges a hull
  it('every registry hull, in every state, has a normal at every vertex', () => {
    const bad: string[] = [];
    for (const def of CAPITALS) for (const q of ['low', 'medium'] as const) for (const state of def.states) {
      const kit = new HullKit(rng(3)); def.build(kit, def.length, q);
      const hull = kit.build(mats(), def.id);
      if (state !== 'intact') damageHull({ state, hull, mats: mats(), B: def.length * 0.12, glow: new THREE.Texture(), rand: rng(11), quality: q, x0: -Infinity, x1: Infinity, boxes: kit.boxes, engines: [] });
      for (const b of badNormals(hull)) bad.push(`${def.id} ${q} ${state} ${b}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);

  it('dropping degenerate triangles keeps the hull the same size', () => {
    const def = capitalById('coalition.dauntless'), kit = new HullKit(rng(3)); def.build(kit, def.length, 'medium');
    const box = new THREE.Box3().setFromObject(kit.build(mats(), def.id)).getSize(new THREE.Vector3());
    expect(box.x).toBeGreaterThan(def.length * 0.9);
    expect(box.x).toBeLessThan(def.length * 1.1);
  });
});
