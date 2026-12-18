import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildEscapePod } from '../src/render/escapePod';
import { buildThraskTorpedo } from '../src/render/torpedo';
import type { HullMats } from '../src/render/hullKit';

const mats = (): HullMats => {
  const m = () => new THREE.MeshStandardMaterial();
  return { hull: m(), panel: m(), dark: m(), trim: m(), paint: m(), glow: new THREE.MeshBasicMaterial(), burn: new THREE.MeshBasicMaterial() };
};

/** every vertex attribute (positions, normals, uvs, the plumes' fade colours) is a finite number */
function allFinite(root: THREE.Object3D) {
  let bad = '';
  root.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    for (const [k, a] of Object.entries(m.geometry.attributes)) {
      const arr = (a as THREE.BufferAttribute).array;
      for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) { bad = `${m.name || m.type}.${k}`; return; }
    }
  });
  return bad;
}

/** the widest across Z that the solid parts get between two X positions */
function beam(root: THREE.Object3D, x0: number, x1: number) {
  let w = 0; root.updateMatrixWorld(true);
  root.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh || !m.name.startsWith('thrask-torpedo-') || m.name.endsWith('-glow')) return;
    const p = m.geometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (v.x >= x0 && v.x <= x1) w = Math.max(w, Math.abs(v.z) * 2); }
  });
  return w;
}

describe('escape pod (the opening, Nyla ejects)', () => {
  const pod = buildEscapePod(new THREE.Texture(), null);
  it('builds a finite hull about its stated length, nose along +X', () => {
    expect(allFinite(pod.group)).toBe('');
    const solid = new THREE.Box3();
    pod.group.children.filter(c => c.name === 'escape-pod').forEach(c => solid.expandByObject(c));
    expect(solid.max.x).toBeGreaterThan(3); // the heat shield
    expect(solid.max.x - solid.min.x).toBeCloseTo(pod.length, 0);
    expect(solid.max.z - solid.min.z).toBeLessThan(4.5); // fins and all
  });
  it('burns its motor after ejection, then it goes out; the beacon blinks', () => {
    const motorLit = () => pod.group.children.some(c => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry.type === 'ConeGeometry' && c.visible);
    pod.update(0.5); expect(motorLit()).toBe(true);
    pod.update(5); expect(motorLit()).toBe(false);
    const beacons = new Set<boolean>();
    for (let k = 2; k < 4; k += 0.05) { pod.update(k); beacons.add(pod.group.children.find(c => (c as THREE.Mesh).geometry?.type === 'SphereGeometry')!.visible); }
    expect([...beacons].sort()).toEqual([false, true]);
  });
});

describe('Thrask heavy torpedo', () => {
  const L = 100, torp = buildThraskTorpedo(mats(), new THREE.Texture(), L);
  it('builds finite geometry, plume colours included', () => expect(allFinite(torp.group)).toBe(''));
  it('is about its stated length, nose along +X', () => {
    const box = new THREE.Box3();
    torp.group.children.filter(c => c.name === 'thrask-torpedo').forEach(c => box.expandByObject(c));
    expect(box.max.x).toBeCloseTo(0.5 * L, 0);
    expect(box.max.x - box.min.x).toBeCloseTo(torp.length, 0);
  });
  it('has a broad armoured warhead, like the ships that fire it', () => {
    expect(beam(torp.group, 0.22 * L, 0.4 * L) / beam(torp.group, -0.25 * L, 0.15 * L)).toBeGreaterThan(1.3);
  });
  it('keeps its engine glow readable across the battle', () => {
    const glow = torp.group.children.find(c => (c as THREE.Sprite).isSprite)!;
    torp.update(1, 150); const near = glow.scale.x;
    torp.update(1, 3000); expect(glow.scale.x).toBeGreaterThan(near * 3);
  });
});
