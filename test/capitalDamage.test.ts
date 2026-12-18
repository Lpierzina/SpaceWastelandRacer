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

/** a registry hull and its damage, without textures (the node test runner has no canvas) */
function damaged(id: string, state: 'damaged' | 'wrecked', half?: 'bow' | 'stern', q: 'low' | 'medium' | 'high' = 'medium') {
  const def = capitalById(id), x0 = half === 'bow' ? 0 : -Infinity, x1 = half === 'stern' ? 0 : Infinity;
  const kit = new HullKit(rng(3), x0, x1); def.build(kit, def.length, q);
  const hull = kit.build(mats(), def.id);
  const engines = [new THREE.Sprite(new THREE.SpriteMaterial())];
  const fx = damageHull({ state, hull, mats: mats(), B: def.length * 0.12, glow: new THREE.Texture(), rand: rng(11), quality: q, x0, x1, half, boxes: kit.boxes, engines });
  return { def, kit, hull, fx, engines };
}

function finite(root: THREE.Object3D) {
  let ok = true;
  root.updateMatrixWorld(true);
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (m.isMesh) for (const a of Object.values(m.geometry.attributes)) for (let i = 0; i < a.array.length; i++) if (!Number.isFinite(a.array[i])) ok = false;
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh) for (let i = 0; i < im.instanceMatrix.array.length; i++) if (!Number.isFinite(im.instanceMatrix.array[i])) ok = false;
    if (!o.matrixWorld.elements.every(Number.isFinite)) ok = false;
  });
  return ok;
}

describe('capital-ship damage states', () => {
  it('every hull can be built intact, damaged and wrecked', () => {
    for (const d of CAPITALS) expect(d.states).toEqual(expect.arrayContaining(['intact', 'damaged', 'wrecked']));
  });

  for (const d of CAPITALS) for (const state of ['damaged', 'wrecked'] as const) {
    it(`${d.id} ${state}: breaches sit on the hull, facing out, with finite geometry`, () => {
      const { hull, fx } = damaged(d.id, state);
      expect(fx.sites.length).toBeGreaterThanOrEqual(5);
      const box = new THREE.Box3().setFromObject(hull).expandByScalar(1), ray = new THREE.Raycaster();
      for (const s of fx.sites) {
        expect(box.containsPoint(s.p)).toBe(true);
        expect(s.n.length()).toBeCloseTo(1, 3);
        // the hull's outer surface is right there, facing the way the breach faces
        ray.set(s.n.clone().multiplyScalar(0.8).add(s.p), s.n.clone().negate());
        const hit = ray.intersectObject(hull, true)[0];
        expect(hit?.distance).toBeCloseTo(0.8, 0);
      }
      fx.update(0); fx.update(3.7);
      expect(finite(fx.group)).toBe(true);
      expect(fx.group.children.length).toBeGreaterThan(0);
    });
  }

  it('a wreck carries salvage beacons and emergency lights; a damaged ship carries none', () => {
    expect(damaged('coalition.dauntless', 'wrecked').fx.beacons.length).toBeGreaterThan(0);
    expect(damaged('coalition.dauntless', 'damaged').fx.beacons.length).toBe(0);
  });

  it('a damaged ship has fires and a faltering engine; a wreck has no fires', () => {
    const dmg = damaged('thrask.unbroken-oath', 'damaged'), wr = damaged('thrask.unbroken-oath', 'wrecked');
    const sprites = (g: THREE.Object3D) => { let n = 0; g.traverse(o => { if ((o as THREE.Sprite).isSprite) n++; }); return n; };
    expect(sprites(dmg.fx.group)).toBeGreaterThan(0);
    expect(sprites(wr.fx.group)).toBe(0);
    const seen = new Set<number>();
    for (let t = 0; t < 3; t += 0.05) { dmg.fx.update(t); seen.add(Math.round(dmg.engines[0].material.opacity * 100)); }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('a broken half gets torn plates and severed ribs at the cut, and its breaches stay on its own side', () => {
    for (const half of ['bow', 'stern'] as const) {
      const { fx, def } = damaged('coalition.dauntless', 'wrecked', half);
      for (const s of fx.sites) expect(half === 'bow' ? s.p.x >= 0 : s.p.x < 0).toBe(true);
      // torn metal reaches out of the cut face, a little way past x = 0
      let out = 0; const B = def.length * 0.12;
      fx.group.traverse(o => {
        const m = o as THREE.Mesh; if (!m.isMesh || m.name.startsWith('scorch')) return;
        const p = m.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (half === 'bow' ? x < -1 && x > -B : x > 1 && x < B) out++; }
      });
      expect(out).toBeGreaterThan(50);
    }
  });

  it('a wreck has lost armour plates', () => {
    const count = (drop: number) => { const k = new HullKit(rng(3)); k.drop = drop; k.dropRand = rng(9); capitalById('coalition.cruiser').build(k, 1000, 'medium'); return Object.values(k.parts).reduce((a, l) => a + l.length, 0); };
    expect(count(0.3)).toBeLessThan(count(0) * 0.95);
  });

  for (const def of CAPITALS) it(`${def.id}: the wreck is the same ship as the intact one (same sections, mounts and engines)`, () => {
    const make = (drop: number) => { const k = new HullKit(rng(3)); k.drop = drop; k.dropRand = rng(9); const at = def.build(k, def.length, 'medium'); return { k, at }; };
    const a = make(0), b = make(0.3);
    expect(b.k.boxes.length).toBe(a.k.boxes.length);
    b.k.boxes.forEach((x, i) => { expect(x.c.distanceTo(a.k.boxes[i].c)).toBeLessThan(1e-6); expect(x.s.distanceTo(a.k.boxes[i].s)).toBeLessThan(1e-6); });
    expect(b.at.engines.map(e => e.p.toArray())).toEqual(a.at.engines.map(e => e.p.toArray()));
    expect(b.at.guns.map(g => g.toArray())).toEqual(a.at.guns.map(g => g.toArray()));
  });

  it('more damage at higher quality, and never less', () => {
    const n = (q: 'low' | 'medium' | 'high') => damaged('thrask.dreadnought', 'wrecked', undefined, q).fx.sites.length;
    expect(n('low')).toBeLessThanOrEqual(n('medium'));
    expect(n('medium')).toBeLessThanOrEqual(n('high'));
  });
});
