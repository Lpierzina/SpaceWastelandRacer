import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

/**
 * The scene for the Ultra preset, with ambient occlusion: the creases of hulls, the seams between plates and the
 * undersides of debris darken where light can't reach, which gives every structure depth.
 *
 * It replaces the plain render pass and draws the scene in two parts, so the glows of the game stay as bright as on
 * High: first everything solid (opaque, depth-writing, normally blended meshes), then the occlusion, worked out from
 * those surfaces and multiplied into the picture, and last everything that glows or is see-through (engine flames,
 * beams, rings, sprites, particles, lines), drawn over it against the solid parts' depth. A glow in front of a dark
 * crease is not darkened with it, and none of them casts a halo. three.js's GTAO pass does the occlusion; the reach is
 * set for the game's scale (a racer is about 10 units long).
 */
export class UltraAO extends GTAOPass {
  private hidden: THREE.Object3D[] = [];

  constructor(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number) {
    super(scene, camera, width, height);
    this.updateGtaoMaterial({ radius: 4, distanceExponent: 1.5, thickness: 6, scale: 1.1, samples: 16, distanceFallOff: 0.6, screenSpaceRadius: false });
    this.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 16 });
    this.blendIntensity = 0.85;
    this.needsSwap = false; // everything is drawn into the buffer the next pass reads
  }

  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const self = this as unknown as GtaoInternals;
    const autoClear = renderer.autoClear; renderer.autoClear = false;
    // 1. the solid parts of the scene, with the sky, and their depth and normals for the occlusion
    this.hide(o => !solid(o));
    renderer.setRenderTarget(read); renderer.clear();
    renderer.render(this.scene, this.camera);
    self._renderOverride(renderer, self.normalMaterial, self.normalRenderTarget, 0x7777ff, 1.0);
    this.show();
    // 2. the occlusion, smoothed, multiplied into the picture
    const g = self.gtaoMaterial.uniforms, cam = this.camera as THREE.PerspectiveCamera;
    g.cameraNear.value = cam.near; g.cameraFar.value = cam.far;
    g.cameraProjectionMatrix.value.copy(cam.projectionMatrix);
    g.cameraProjectionMatrixInverse.value.copy(cam.projectionMatrixInverse);
    g.cameraWorldMatrix.value.copy(cam.matrixWorld);
    self._renderPass(renderer, self.gtaoMaterial, self.gtaoRenderTarget, 0xffffff, 1.0);
    self.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(cam.projectionMatrixInverse);
    self._renderPass(renderer, self.pdMaterial, self.pdRenderTarget, 0xffffff, 1.0);
    self.blendMaterial.uniforms.intensity.value = this.blendIntensity;
    self.blendMaterial.uniforms.tDiffuse.value = self.pdRenderTarget.texture;
    self._renderPass(renderer, self.blendMaterial, read);
    // 3. what glows or is see-through, over it (no sky this time: it would cover the picture)
    this.hide(o => solid(o) && (o as THREE.Mesh).isMesh);
    const bg = this.scene.background; this.scene.background = null;
    renderer.setRenderTarget(read);
    renderer.render(this.scene, this.camera);
    this.scene.background = bg;
    this.show();
    renderer.autoClear = autoClear;
  }

  /** the solid parts' depth, from the last frame drawn */
  get depth(): THREE.DepthTexture { return (this as unknown as GtaoInternals).normalRenderTarget.depthTexture as THREE.DepthTexture; }

  /** the gbuffer is drawn in render(), with only the solid parts showing */
  _overrideVisibility() {}

  private hide(test: (o: THREE.Object3D) => boolean) {
    const h = this.hidden;
    this.scene.traverseVisible(o => { if (o !== this.scene && test(o)) h.push(o); });
    for (const o of h) o.visible = false;
  }
  private show() { for (const o of this.hidden) o.visible = true; this.hidden.length = 0; }
}

/** the parts of GTAOPass used here that its typings leave out */
interface GtaoInternals {
  normalMaterial: THREE.Material; normalRenderTarget: THREE.WebGLRenderTarget;
  gtaoMaterial: THREE.ShaderMaterial; gtaoRenderTarget: THREE.WebGLRenderTarget;
  pdMaterial: THREE.ShaderMaterial; pdRenderTarget: THREE.WebGLRenderTarget;
  blendMaterial: THREE.ShaderMaterial;
  _renderPass(r: THREE.WebGLRenderer, m: THREE.Material, t: THREE.WebGLRenderTarget | null, clearColor?: number, clearAlpha?: number): void;
  _renderOverride(r: THREE.WebGLRenderer, m: THREE.Material, t: THREE.WebGLRenderTarget | null, clearColor?: number, clearAlpha?: number): void;
}

/** a mesh whose every material is opaque, writes depth and blends normally (not a glow); a group or light counts as
 *  solid (its children are checked one by one); points, lines and sprites never are */
function solid(o: THREE.Object3D): boolean {
  if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) return false;
  const m = o as THREE.Mesh; if (!m.isMesh) return true;
  const mats = Array.isArray(m.material) ? m.material : [m.material];
  return mats.every(mt => mt && !mt.transparent && mt.depthWrite && mt.blending === THREE.NormalBlending && mt.opacity >= 1);
}
