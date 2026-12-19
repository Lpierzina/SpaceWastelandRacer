import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CAPITALS, buildCapital, type CapitalMaterials } from '../src/render/capitalRegistry';
import { battleLines, brokenHalf, namedRand } from '../src/render/capitalScene';
import { clearProxy, pushClear, tubeIntrusion } from '../src/render/clearance';
import type { HullMats } from '../src/render/hullKit';
import { Track } from '../src/game/track';
import { TRACK02 } from '../src/data/track02';
import { TRACKS } from '../src/data/tracks';
import { rng } from '../src/core/rng';

/*
 * Visual continuity: the same ship is the same hull wherever it appears (alive in the opening, dead at the Veil, broken
 * on Titan's Fall), and the wrecks placed beside a track stay out of the tube.
 */

// the node runner has no canvas: hull names and window strips paint onto a context that takes every call and does nothing
beforeAll(() => {
  const ctx: object = new Proxy({}, {
    get: (t: Record<string | symbol, unknown>, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 100 }) : () => ctx),
    set: (t: Record<string | symbol, unknown>, k, v) => { t[k] = v; return true; },
  });
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});

const materials = (faction: CapitalMaterials['faction']): CapitalMaterials => {
  const m = new THREE.MeshStandardMaterial();
  const mats: HullMats = { hull: m, panel: m, dark: m, trim: m, paint: m, glow: m, burn: m };
  return { mats, windows: new THREE.Texture(), engine: 0xffffff, faction, state: 'intact' };
};
const glow = new THREE.Texture();

/** a stream that counts what is drawn from it */
function counted(seed: number) {
  const r = rng(seed), c = { n: 0, rand: () => { c.n++; return r(); } };
  return c;
}

/** a cheap fingerprint of a hull's shape: vertex count and the sum of its coordinates */
function shape(g: THREE.Object3D) {
  let n = 0, sum = 0;
  g.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh || m.name === 'clear-proxy') return;
    const p = m.geometry.attributes.position; n += p.count;
    for (let i = 0; i < p.array.length; i += 7) sum += p.array[i];
  });
  return { n, sum: Math.round(sum) };
}

describe('capital-ship continuity', () => {
  it('takes exactly one draw from the scene stream for every hull, state, half and power', () => {
    for (const def of CAPITALS) for (const state of def.states) for (const half of [undefined, 'bow', 'stern'] as const) for (const powered of [true, false]) {
      const c = counted(5);
      buildCapital(def.id, { glow, rand: c.rand, quality: 'low', state, half, powered, materials: materials(def.faction) });
      expect(c.n, `${def.id} ${state} ${half ?? 'whole'} ${powered ? 'powered' : 'dark'}`).toBe(1);
    }
  }, 120000);

  it('builds a named ship as the same hull whatever the scene stream, and an unnamed one from the stream', () => {
    const a = buildCapital('coalition.dauntless', { glow, rand: rng(1), quality: 'low', materials: materials('coalition') });
    const b = buildCapital('coalition.dauntless', { glow, rand: rng(99), quality: 'low', materials: materials('coalition') });
    expect(shape(a.group)).toEqual(shape(b.group));
    const c = buildCapital('coalition.cruiser', { glow, rand: rng(1), quality: 'low', materials: materials('coalition') });
    const d = buildCapital('coalition.cruiser', { glow, rand: rng(99), quality: 'low', materials: materials('coalition') });
    expect(shape(c.group)).not.toEqual(shape(d.group));
  });

  it('gives a wreck the same hull as the ship it was (less what fell off it)', () => {
    const alive = buildCapital('thrask.dreadnought', { glow, rand: rng(4), quality: 'low', materials: materials('thrask') });
    const dead = buildCapital('thrask.dreadnought', { glow, rand: rng(4), quality: 'low', state: 'wrecked', fragments: false, materials: materials('thrask') });
    expect(alive.length).toBe(dead.length);
    // solid parts only (a live ship's engine glow reaches past her stern; a wreck's engines are cold)
    const solid = (g: THREE.Object3D) => { const box = new THREE.Box3(); g.updateMatrixWorld(true); g.traverse(o => { if ((o as THREE.Mesh).isMesh) box.expandByObject(o, false); }); return box; };
    const a = solid(alive.group), b = solid(dead.group);
    expect(Math.abs(a.max.x - b.max.x)).toBeLessThan(alive.length * 0.05); // same bow
    expect(Math.abs(a.min.x - b.min.x)).toBeLessThan(alive.length * 0.05); // same stern
  });

  it('names a wreck by its name: the same stream each time, a different one per ship', () => {
    expect(namedRand('Sovereign')()).toBe(namedRand('Sovereign')());
    expect(namedRand('Sovereign')()).not.toBe(namedRand('Unbroken Oath')());
    expect(namedRand('Cinder Crown')()).toBe(rng(77)()); // the hull the c7 cut-scene has always used
  });

  it('puts each named wreck in one place: no present-day graveyard holds the Cinder Crown, towed into Lyra B\'s corona', () => {
    const names = TRACKS.flatMap(t => (t.titans ?? []).map(w => w.name));
    expect(names).not.toContain('Cinder Crown');
    expect(new Set(names).size).toBe(names.length); // one wreck per name: halves are built from the one placement
  });

  it('a titan broken on Titan\'s Fall is one hull in two halves, the same in every race', () => {
    const half = (end: 'bow' | 'engines') => brokenHalf('coalition.battleship', end, { glow, rand: namedRand('Sovereign'), quality: 'low', length: 1500, state: 'wrecked', fragments: false, materials: materials('coalition') }).group;
    expect(shape(half('bow'))).toEqual(shape(half('bow')));
    // both halves start at the cut (x = 0) and run away from it along +X
    for (const end of ['bow', 'engines'] as const) {
      const box = new THREE.Box3().setFromObject(half(end));
      expect(box.min.x).toBeGreaterThan(-1500 * 0.08);
      expect(box.max.x).toBeGreaterThan(1500 * 0.3);
    }
  });

  it('lays the Veil battle lines out the same, alive or dead', () => {
    // as the opening and the Veil scenes do: one stream for the layout and for each build's one draw
    const lay = (state: 'intact' | 'wrecked') => {
      const r = rng(1207);
      return battleLines(r, (id, len, f) => buildCapital(id, { glow, rand: r, quality: 'low', length: len, state, fragments: false, materials: materials(f ? 'thrask' : 'coalition') }));
    };
    const alive = lay('intact'), dead = lay('wrecked');
    expect(alive).toHaveLength(9);
    expect(alive.map(s => s.ship.def.id)).toEqual(dead.map(s => s.ship.def.id));
    for (let i = 0; i < alive.length; i++) {
      expect(alive[i].len).toBe(dead[i].len);
      expect(alive[i].ship.group.position.toArray()).toEqual(dead[i].ship.group.position.toArray());
      expect(alive[i].ship.group.rotation.x).toBe(dead[i].ship.group.rotation.x);
    }
    expect(alive.filter(s => s.ship.def.id === 'thrask.unbroken-oath')).toHaveLength(1);
    expect(alive.some(s => s.ship.def.id === 'coalition.dauntless')).toBe(false); // she holds the gap, built on her own
  });
});

describe('wreck clearance', () => {
  const track = new Track(TRACK02);
  const R = track.def.radius;
  const slab = (w: number, h: number, d: number) => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial())); return g; };

  it('measures a proxy box exactly, as close as the sampled mesh it stands for', () => {
    const p = track.pointAt(1000, new THREE.Vector3()), right = track.rightAt(1000, new THREE.Vector3());
    for (const off of [0, R * 0.5, R + 300]) {
      const real = slab(120, 80, 60), boxed = slab(120, 80, 60);
      clearProxy(boxed);
      for (const g of [real, boxed]) { g.position.copy(p).addScaledVector(right, off + 60); g.rotation.set(0.3, 0.7, 0.1); }
      const a = tubeIntrusion(track, real, 0), b = tubeIntrusion(track, boxed, 0);
      if (off > R) expect(b).toBeGreaterThan(0); else expect(b).toBeLessThan(0);
      // the grid sampling is conservative by up to half a cell; the box is exact
      expect(b).toBeGreaterThanOrEqual(Math.min(a, 1) - 1);
    }
  });

  it('builds the proxy in the object\'s own frame, even once it has been moved and turned', () => {
    const g = slab(400, 40, 40); g.position.set(5000, 200, -300); g.rotation.set(0, Math.PI / 2, 0.4);
    clearProxy(g);
    const proxy = g.getObjectByName('clear-proxy') as THREE.Mesh;
    const size = new THREE.Box3().setFromBufferAttribute(proxy.geometry.attributes.position as THREE.BufferAttribute).getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(400, 3); expect(size.y).toBeCloseTo(40, 3);
    expect(proxy.position.length()).toBeLessThan(1e-6);
  });

  it('pushes a hull that reaches into the tube out until it clears', () => {
    const p = track.pointAt(3000, new THREE.Vector3()), right = track.rightAt(3000, new THREE.Vector3());
    const g = slab(600, 120, 120); clearProxy(g); g.position.copy(p).addScaledVector(right, 200);
    expect(tubeIntrusion(track, g, 10)).toBeLessThan(0);
    const moved = pushClear(track, g, right, 10, 40);
    expect(Number.isFinite(moved)).toBe(true);
    expect(tubeIntrusion(track, g, 10)).toBeGreaterThanOrEqual(0);
  });
});
