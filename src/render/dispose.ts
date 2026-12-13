import * as THREE from 'three';

/** Free GPU resources under `root`. Textures in `keep` (shared ones such as the glow sprite or environment map) are left alone. */
export function disposeTree(root: THREE.Object3D, keep: (THREE.Texture | null)[] = []) {
  const kept = new Set(keep), geos = new Set<THREE.BufferGeometry>(), mats = new Set<THREE.Material>(), texs = new Set<THREE.Texture>();
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!(o instanceof THREE.Sprite) && m.geometry) geos.add(m.geometry); // sprites share one internal geometry
    const list = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mat of list) {
      mats.add(mat);
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture && !kept.has(v)) texs.add(v);
    }
  });
  geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); texs.forEach(t => t.dispose());
}
