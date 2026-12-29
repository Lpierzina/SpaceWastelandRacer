import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { K } from '../src/render/shipParts';
import { pieces, shipEngines } from '../src/render/shipMesh';
import { shipDetail } from '../src/render/shipDetail';
import { flameScale, markParts, upgradeParts, type MarkParts } from '../src/render/shipUpgrades';
import { PART_LINES, PART_MARKS, noMarks, type Marks } from '../src/data/parts';
import { HULLS, type ShipKind } from '../src/data/racers';

/*
 * The parts you fit in the Garage show on the ship: every mark of every line, on every hull, adds something, in reach
 * of the hull and seen from outside it, without making the ship too heavy to draw.
 */

const hulls = new Map<ShipKind, THREE.BufferGeometry[]>();
/** the ship as it comes, as the game hands it to the parts */
function hull(kind: ShipKind) {
  let g = hulls.get(kind);
  if (!g) {
    const base = pieces(kind).map(p => p.geo), det = shipDetail(kind, base, shipEngines(kind));
    hulls.set(kind, g = [...base, ...det.far.map(([, q]) => q), ...det.rest.map(([, q]) => q)]);
  }
  return g;
}
const all = (p: MarkParts) => [...p.far, ...p.near].map(([, g]) => g);
const tris = (gs: THREE.BufferGeometry[]) => gs.reduce((n, g) => n + (g.index ? g.index.count : g.attributes.position.count) / 3, 0);
function box(gs: THREE.BufferGeometry[]) { const b = new THREE.Box3(); for (const g of gs) { g.computeBoundingBox(); b.union(g.boundingBox!); } return b; }
const full = (n: number): Marks => Object.fromEntries(PART_LINES.map(l => [l.category, n])) as Marks;

describe('upgrades you can see', () => {
  for (const kind of HULLS) {
    it(`${kind}: every mark of every line adds something to the hull, on it, with usable normals`, () => {
      const body = box(hull(kind)), room = body.clone().expandByScalar(22 * K);
      for (const { category } of PART_LINES) for (let m = 1; m <= PART_MARKS; m++) {
        const p = markParts(kind, category, m, () => hull(kind)), gs = all(p), name = `${kind} ${category} ${m}`;
        expect(p.far.length, name).toBeGreaterThan(0); // (it shows from the chase camera, not only up close)
        expect(tris(gs), name).toBeGreaterThan(20); expect(tris(gs), name).toBeLessThan(9000);
        const b = box(gs); expect(room.containsBox(b), `${name} ${JSON.stringify(b)} in ${JSON.stringify(room)}`).toBe(true);
        let bad = 0, total = 0;
        for (const g of gs) {
          const q = g.attributes.position, n = g.attributes.normal; expect(n, name).toBeTruthy();
          for (let i = 0; i < n.count; i++) {
            total++; const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i));
            if (!(Math.abs(l - 1) < 0.05) || !Number.isFinite(q.getX(i) + q.getY(i) + q.getZ(i))) bad++;
          }
        }
        expect(bad, name).toBeLessThanOrEqual(total * 0.01);
      }
    });

    it(`${kind}: what each mark adds can be seen from outside`, () => {
      // from twenty-six sides, is any of it in front of the ship and everything fitted before it?
      const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), ray = new THREE.Raycaster();
      const solid = hull(kind).map(g => { const q = new THREE.Mesh(g, m); q.updateMatrixWorld(); return q; });
      const c = new THREE.Vector3(), dir = new THREE.Vector3();
      for (const { category } of PART_LINES) for (let k = 1; k <= PART_MARKS; k++) {
        const g = markParts(kind, category, k, () => hull(kind)).far[0][1], q = g.attributes.position;
        let seen = false;
        for (let i = 0; i < 40 && !seen; i++) {
          c.fromBufferAttribute(q, Math.floor((i / 40) * q.count));
          for (const [x, y, z] of [[0, 1, 0], [1, 0.4, 0], [-1, 0.4, 0], [0, 0.5, 1], [0, 0.5, -1], [0, -1, 0]] as const) {
            dir.set(x, y, z).normalize(); ray.set(c.clone().addScaledVector(dir, 0.02), dir);
            if (!ray.intersectObjects(solid, false).length) { seen = true; break; }
          }
        }
        expect(seen, `${kind} ${category} ${k}`).toBe(true);
      }
    });

    it(`${kind}: all fifty marks on: merged, few draw calls, within budget`, () => {
      const up = upgradeParts(kind, full(PART_MARKS), () => hull(kind));
      expect(up.all.far.length).toBeLessThanOrEqual(10); expect(up.all.near.length).toBeLessThanOrEqual(8); expect(up.fresh).toBeNull();
      const n = [tris(up.all.far.map(([, g]) => g)), tris(up.all.near.map(([, g]) => g))];
      console.info(kind, ...n);
      expect(n[0]).toBeLessThan(42000); expect(n[1]).toBeLessThan(26000);
    });
  }

  it('a mark more is more ship; the one just bought comes on its own, and the rest is as before', () => {
    const at = (m: Marks, fresh?: Parameters<typeof upgradeParts>[3]) => upgradeParts('scrap', m, () => hull('scrap'), fresh);
    const count = (p: MarkParts) => tris(all(p));
    let last = 0;
    for (let n = 1; n <= PART_MARKS; n++) { const t = count(at({ ...noMarks(), armor: n }).all); expect(t).toBeGreaterThan(last); last = t; }
    const with5 = at({ ...noMarks(), engine: 5, boost: 2 }), buying = at({ ...noMarks(), engine: 5, boost: 2 }, { cat: 'engine', mark: 5 });
    expect(buying.fresh).not.toBeNull();
    expect(count(buying.all) + count(buying.fresh!)).toBe(count(with5.all));
    expect(count(buying.all)).toBe(count(at({ ...noMarks(), engine: 4, boost: 2 }).all));
    expect(count(at(noMarks()).all)).toBe(0);
  });

  it('the flame grows with the engine, a little', () => {
    expect(flameScale()).toBe(1); expect(flameScale(noMarks())).toBe(1);
    expect(flameScale(full(10))).toBeGreaterThan(1.1); expect(flameScale(full(10))).toBeLessThan(1.5);
  });
});
