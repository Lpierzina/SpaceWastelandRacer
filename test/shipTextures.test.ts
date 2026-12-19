import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildShip } from '../src/render/shipMesh';

/*
 * Ships share their painted textures: every hull of a kind has the same top art, rivals in the same colours the same
 * flanks, and every ship the same heat maps, so one texture each is uploaded, not one per ship (Phase 7). A ship in
 * other colours or with another hull number still gets flanks of its own.
 */

beforeAll(() => {
  const ctx: object = new Proxy({}, {
    get: (t: Record<string | symbol, unknown>, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 100 }) : () => ctx),
    set: (t: Record<string | symbol, unknown>, k, v) => { t[k] = v; return true; },
  });
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});

const glow = new THREE.Texture();
/** every canvas texture a ship's materials use */
const textures = (g: THREE.Object3D) => {
  const s = new Set<THREE.Texture>();
  g.traverse(o => [(o as THREE.Mesh).material].flat().filter(Boolean).forEach(m => Object.values(m as object).forEach(t => (t as THREE.Texture)?.isTexture && t !== glow && s.add(t as THREE.Texture))));
  return s;
};

describe('ship textures', () => {
  it('two ships in the same look use the very same textures', () => {
    const a = textures(buildShip('hauler', glow, null).group), b = textures(buildShip('hauler', glow, null).group);
    expect(a.size).toBeGreaterThan(0);
    expect([...a].every(t => b.has(t))).toBe(true);
    expect(b.size).toBe(a.size);
  });
  it('a ship in other colours shares the top art and the heat maps but has flanks of its own', () => {
    const a = buildShip('scrap', glow, null, '#a08070', undefined, { faction: 'belt', seed: 11 });
    const b = buildShip('scrap', glow, null, '#5a8a4a', undefined, { faction: 'belt', seed: 12 });
    const ta = textures(a.group), tb = textures(b.group);
    const shared = [...ta].filter(t => tb.has(t)), own = [...ta].filter(t => !tb.has(t));
    expect(shared.length).toBeGreaterThanOrEqual(3); // top art, the heat map and its glow
    expect(own.length).toBeGreaterThanOrEqual(1); // the flanks
  });
  it('every texture keeps the settings it had when each ship made its own', () => {
    for (const t of textures(buildShip('phantom', glow, null).group)) {
      if (!(t as THREE.CanvasTexture).isCanvasTexture) continue;
      expect(t.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(t.anisotropy).toBe(8);
    }
  });
});
