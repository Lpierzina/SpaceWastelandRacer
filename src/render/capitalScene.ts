import * as THREE from 'three';
import { buildCapital, type BuiltCapital, type CapitalBuildOpts } from './capitalRegistry';
import { rng } from '../core/rng';
import { fastRays } from './fastRay';

/**
 * Helpers for placing registry hulls in story scenes and on tracks.
 */

/**
 * One half of a ship broken in two, in the frame the story scenes and the track wrecks place their halves in: the broken
 * end at x = 0 and the hull running along +X to its bow ('bow') or to its engines ('engines'). The registry builds the
 * stern half running along -X, so that one comes back turned round inside its group.
 */
export function brokenHalf(id: string, end: 'bow' | 'engines', o: CapitalBuildOpts): BuiltCapital {
  const ship = buildCapital(id, { ...o, half: end === 'bow' ? 'bow' : 'stern' });
  if (end === 'bow') return ship;
  const g = new THREE.Group(); g.name = ship.group.name + '-stern';
  ship.group.rotation.y = Math.PI; g.add(ship.group);
  return { ...ship, group: g };
}

/**
 * The stream for a named wreck that appears in more than one place (a story scene and a track): the same name gives
 * the same hull everywhere. The Cinder Crown keeps the seed her cut-scenes have always used; the rest hash their names.
 * (The Dauntless and the Unbroken Oath carry their own seeds in the registry.)
 */
const NAMED_SEEDS: Record<string, number> = { 'Cinder Crown': 77 };
export function namedRand(name: string): () => number {
  let h = NAMED_SEEDS[name];
  if (h === undefined) { h = 2166136261; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619) >>> 0; }
  return rng(h);
}

export interface LineShip { ship: BuiltCapital; faction: 0 | 1; slot: number; len: number; next: number; salvo: number }

/**
 * The two battle lines at Lyra's Veil, broadside to broadside along +X: the Coalition's at -Z with a gap at its centre for
 * the Dauntless, the Hegemony's at +Z with the Unbroken Oath at its centre. The opening builds them alive and the Veil
 * scenes, twelve years on, build them dead, both through here and from the same stream (rng 1207), so every hull is the
 * same ship in the same place. `build` makes each hull and must take exactly one draw from `rand` (buildCapital does,
 * in every state). `next` and `salvo` are the opening's gun timers, drawn here so both scenes use the stream alike.
 */
export function battleLines(rand: () => number, build: (id: string, len: number, faction: 0 | 1, slot: number) => BuiltCapital): LineShip[] {
  const out: LineShip[] = [];
  for (const f of [0, 1] as const) for (let i = 0; i < 5; i++) {
    if (f === 0 && i === 2) continue; // the Dauntless holds the centre of the Coalition line
    const oath = f === 1 && i === 2;
    const len = oath ? 1500 : f ? 750 + rand() * 600 : 650 + rand() * 650;
    const ship = build(f ? (oath ? 'thrask.unbroken-oath' : 'thrask.dreadnought') : 'coalition.cruiser', len, f, i);
    const g = ship.group;
    g.position.set((i - 2) * 1700 + (rand() - 0.5) * 500, (rand() - 0.5) * 700, f ? 1500 + rand() * 500 : -1600 - rand() * 500);
    g.rotation.x = (rand() - 0.5) * 0.12;
    const next = rand(), salvo = 1 + rand() * 3;
    out.push({ ship, faction: f, slot: i, len, next, salvo });
  }
  return out;
}

const _ray = new THREE.Raycaster();

/**
 * Where a ray from `from` along `dir` (world space) first meets the hull's plating, or null. Only solid meshes count:
 * sprites, instanced fragments and glows are skipped.
 */
export function hitHull(obj: THREE.Object3D, from: THREE.Vector3, dir: THREE.Vector3): THREE.Vector3 | null {
  return cast(solids(obj), from, dir);
}

/** the solid plating of a hull (the near level of detail only): what a ray can hit */
function solids(obj: THREE.Object3D) {
  obj.updateMatrixWorld(true);
  const meshes: THREE.Object3D[] = [];
  obj.traverse(o => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !m.name.includes('-far') && (m.material as THREE.Material).type === 'MeshStandardMaterial') meshes.push(m);
  });
  fastRays(obj);
  return meshes;
}
function cast(meshes: THREE.Object3D[], from: THREE.Vector3, dir: THREE.Vector3) {
  _ray.set(from, dir.clone().normalize()); _ray.near = 0; _ray.far = Infinity;
  const h = _ray.intersectObjects(meshes, false)[0];
  return h ? h.point.clone() : null;
}

/** the hull's top surface below (x, z), world space; `fallback` when nothing is under it */
export function hullTop(obj: THREE.Object3D, x: number, z: number, fallback: number, from = 1e5): number {
  return hitHull(obj, new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0))?.y ?? fallback;
}

/**
 * How far out the hull's flank stands over a patch (x0..x1, y0..y1) on side `side` (+1: +Z, -1: -Z), in the object's own
 * frame (it must not be rotated or moved yet): the outermost of a grid of hits, so a name painted there clears every
 * plate and belt in the patch.
 */
export function flankOver(obj: THREE.Object3D, x0: number, x1: number, y0: number, y1: number, side: 1 | -1, fallback: number): number {
  let z = side > 0 ? -Infinity : Infinity;
  const meshes = solids(obj);
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 2; j++) {
    const h = cast(meshes, new THREE.Vector3(x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * j / 2, side * 1e5), new THREE.Vector3(0, 0, -side));
    if (h) z = side > 0 ? Math.max(z, h.z) : Math.min(z, h.z);
  }
  return Number.isFinite(z) ? z : fallback;
}

/**
 * Put a painted name (a plane facing +Z, `w` by `h`) on a hull's flank on side `side`, near (x, y), turned to follow
 * the flank where it tapers. It slides up to a quarter of its width along the hull to the flattest stretch (the fewest
 * ribs, sponsons and belts standing proud under the letters) and sits just clear of whatever still stands out there.
 * Same frame rule as `flankOver`: the hull must not be moved or turned yet.
 */
export function nameOnFlank(obj: THREE.Object3D, name: THREE.Object3D, x: number, y: number, w: number, h: number, side: 1 | -1, gap = 3) {
  const meshes = solids(obj), N = 8, seen = new Map<number, number>();
  const outer = (px: number) => { // the outermost plating at px over the name's height, or NaN off the end of the hull
    const known = seen.get(px); if (known !== undefined) return known; // the slides overlap: each column is cast once
    let z = NaN;
    for (const dy of [-h / 3, 0, h / 3]) {
      const hit = cast(meshes, new THREE.Vector3(px, y + dy, side * 1e5), new THREE.Vector3(0, 0, -side));
      if (hit && !(side * hit.z <= side * z)) z = hit.z;
    }
    seen.set(px, z);
    return z;
  };
  let best: { cx: number; a: number; b: number; proud: number; cost: number } | null = null;
  for (let k = -4; k <= 4; k++) {
    const cx = x + (w / 4) * (k / 4), xs: number[] = [], zs: number[] = [];
    for (let i = 0; i <= N; i++) { const px = cx - w / 2 + (w * i) / N, z = outer(px); if (Number.isNaN(z)) break; xs.push(px - cx); zs.push(z); }
    if (zs.length <= N) continue;
    // the flank's line under the name (least squares), and how far anything stands proud of it
    const mx = xs.reduce((s, v) => s + v, 0) / xs.length, mz = zs.reduce((s, v) => s + v, 0) / zs.length;
    let sxx = 0, sxz = 0; xs.forEach((v, i) => { sxx += (v - mx) ** 2; sxz += (v - mx) * (zs[i] - mz); });
    const b = sxz / sxx, a = mz - b * mx, res = zs.map((z, i) => side * (z - (a + b * xs[i])));
    const proud = Math.max(...res), cost = proud - Math.min(...res) + Math.abs(k) * w * 0.004;
    if (!best || cost < best.cost) best = { cx, a, b, proud, cost };
  }
  if (!best) { // nothing to sample: the old two-ended fit
    const end = w * 0.15, za = flankOver(obj, x - w / 2, x - w / 2 + end, y - h / 2, y + h / 2, side, 0), zb = flankOver(obj, x + w / 2 - end, x + w / 2, y - h / 2, y + h / 2, side, 0);
    name.position.set(x, y, (za + zb) / 2 + side * gap); name.rotation.set(0, side > 0 ? Math.atan2(za - zb, w) : Math.atan2(zb - za, -w), 0);
  } else {
    const za = best.a - best.b * w / 2, zb = best.a + best.b * w / 2;
    name.position.set(best.cx, y, best.a + side * (best.proud + gap));
    name.rotation.set(0, side > 0 ? Math.atan2(za - zb, w) : Math.atan2(zb - za, -w), 0);
  }
  obj.add(name);
}
