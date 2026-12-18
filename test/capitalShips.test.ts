import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CAPITALS, capitalById } from '../src/render/capitalRegistry';
import { HullKit, clipStations, type HullMats } from '../src/render/hullKit';
import { rng } from '../src/core/rng';

const mats = (): HullMats => {
  const m = new THREE.MeshBasicMaterial();
  return { hull: m, panel: m, dark: m, trim: m, paint: m, glow: m, burn: m };
};

/** build a registry hull without textures (the node test runner has no canvas) */
function hull(id: string, q: 'low' | 'medium' | 'high' = 'medium', x0 = -Infinity, x1 = Infinity) {
  const def = capitalById(id), kit = new HullKit(rng(3), x0, x1), attach = def.build(kit, def.length, q);
  const burn = kit.parts.burn.length, group = kit.build(mats());
  const box = new THREE.Box3().setFromObject(group);
  let tris = 0, nan = false;
  group.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const p = m.geometry.attributes.position as THREE.BufferAttribute; tris += p.count / 3;
    for (let i = 0; i < p.array.length; i++) if (!Number.isFinite(p.array[i])) { nan = true; break; }
  });
  return { def, attach, kit, group, box, tris, nan, burn };
}

/** the widest the hull gets (beam, across Z) between two fractions of its length */
function beamBetween(id: string, f0: number, f1: number) {
  const { def, group } = hull(id, 'low'); let w = 0;
  group.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh || m.name.endsWith('-glow')) return;
    const p = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / def.length; if (x >= f0 && x <= f1) w = Math.max(w, Math.abs(p.getZ(i)) * 2); }
  });
  return w;
}

describe('capital-ship registry', () => {
  it('lists each hull once, with a faction, a class, a name, a length and an intact state', () => {
    const ids = CAPITALS.map(c => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CAPITALS) {
      expect(c.id.startsWith(c.faction + '.')).toBe(true);
      expect(c.name.length).toBeGreaterThan(3);
      expect(c.length).toBeGreaterThan(100);
      expect(c.states).toContain('intact');
    }
    expect(capitalById('coalition.dauntless').name).toBe('CSV Dauntless');
    expect(capitalById('thrask.unbroken-oath').name).toBe('TSV Unbroken Oath');
    expect(() => capitalById('nope')).toThrow();
  });

  it('keeps the Ashfall Belt out of the historical battle', () => {
    for (const c of CAPITALS.filter(c => c.faction === 'belt')) expect(c.historical).toBe(false);
  });

  for (const c of CAPITALS) it(`${c.id}: builds at every quality, finite, about its stated length, with attachment points`, () => {
    let prev = Infinity;
    for (const q of ['high', 'medium', 'low'] as const) {
      const h = hull(c.id, q);
      expect(h.nan).toBe(false);
      const len = h.box.max.x - h.box.min.x;
      expect(len).toBeGreaterThan(c.length * 0.95); expect(len).toBeLessThan(c.length * 1.2);
      expect(h.attach.engines.length).toBeGreaterThan(1);
      expect(h.attach.guns.length).toBeGreaterThan(2);
      expect(h.attach.flak.length).toBeGreaterThan(4);
      for (const k of ['hero', 'broadside', 'stern', 'bridge'] as const) expect(h.attach.cameras[k]).toBeDefined();
      expect(h.kit.boxes.length).toBeGreaterThan(2); // simplified collision
      expect(h.tris).toBeLessThanOrEqual(prev); prev = h.tris; // lower quality never costs more
      // engines at the stern, facing aft
      for (const e of h.attach.engines) expect(e.p.x).toBeLessThan(-c.length * 0.4);
    }
  });

  it('builds the Dauntless as two halves that meet at the cut, each with a burning cut face', () => {
    const bow = hull('coalition.dauntless', 'medium', 0, Infinity), stern = hull('coalition.dauntless', 'medium', -Infinity, 0);
    expect(bow.box.min.x).toBeGreaterThanOrEqual(-60); expect(stern.box.max.x).toBeLessThanOrEqual(60);
    expect(bow.burn).toBeGreaterThan(0); expect(stern.burn).toBeGreaterThan(0);
    expect(capitalById('coalition.dauntless').states).toContain('wrecked');
  });

  it('gives the Thrask a broad armoured bow, wider than the body behind it (unlike the Coalition prow)', () => {
    // hull sections only (their collision boxes), not the guns standing off the flanks
    const { def, kit } = hull('thrask.dreadnought', 'low'), L = def.length;
    const beam = (f0: number, f1: number) => Math.max(...kit.boxes.filter(b => b.c.x / L > f0 && b.c.x / L < f1).map(b => b.s.z));
    expect(beam(0.2, 0.4) / beam(-0.35, 0.05)).toBeGreaterThan(1.3);
    const cProw = beamBetween('coalition.cruiser', 0.42, 0.5), cMid = beamBetween('coalition.cruiser', -0.2, 0.2);
    expect(cProw / cMid).toBeLessThan(0.7);
  });

  it('clips loft stations to a range and reports the cut ends', () => {
    const st = [{ x: -10, w: 2, h: 2 }, { x: 10, w: 4, h: 4 }];
    const c = clipStations(st, 0, Infinity)!;
    expect(c.st[0].x).toBe(0); expect(c.st[0].w).toBeCloseTo(3); expect(c.cut0).toBe(true); expect(c.cut1).toBe(false);
    expect(clipStations(st, 20, 30)).toBeNull();
  });
});
