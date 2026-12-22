import * as THREE from 'three';

/**
 * Surface detail for every hull, wall and machine in the game, with no textures: a shader patch on
 * MeshStandardMaterial that paints procedural plating in the object's own space, so it rides with the ship.
 *
 * - staggered rows of hull panels, some split into halves and quarters, with recessed seams that catch the light
 *   (a bump on the normal), rivet lines along the edges, and each panel a slightly different tone and sheen;
 * - grime: low, mottled dirt and streaks that run "down" the hull;
 * - three projections blended by the surface normal (triplanar), so it needs no UVs and works on any shape;
 * - it fades to just the tones where panels would be smaller than a few pixels, so distant ships do not shimmer.
 *
 * `panel` is the size of one hull plate in world units. `detail(scene)` patches every standard material it finds and
 * picks a size from the meshes that use it; builders can set `material.userData.panel` (or `noDetail`) to choose.
 */
interface Detail { panel: THREE.IUniform<number>; amt: THREE.IUniform<number>; bump: THREE.IUniform<number> }
const patched = new WeakSet<THREE.Material>();
const sizes = new WeakMap<THREE.Material, number>();
const _box = new THREE.Box3(), _s = new THREE.Vector3();

const VERT_PARS = /* glsl */`
varying vec3 vSdPos; varying vec3 vSdNrm;`;
const VERT = /* glsl */`
{
  vec3 sdP = position;
  #ifdef USE_INSTANCING
    sdP = (instanceMatrix * vec4(position, 1.0)).xyz;
  #endif
  vec3 sdS = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vec3 sdNv = normal * sdS;
  vSdPos = sdP * sdS; vSdNrm = sdNv / max(length(sdNv), 1e-6); // (a zero normal must not become NaN)
}`;
const FRAG_PARS = /* glsl */`
uniform float uSdPanel; uniform float uSdAmt; uniform float uSdBump;
varying vec3 vSdPos; varying vec3 vSdNrm;
float sdH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sdN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sdH(i), sdH(i + vec2(1, 0)), f.x), mix(sdH(i + vec2(0, 1)), sdH(i + vec2(1, 1)), f.x), f.y); }
// one projection: x = height, y = panel tone, z = seam (1 on the seam), w = level of detail (0 far .. 1 near)
vec4 sdPlane(vec2 p) {
  vec2 q = p / uSdPanel;
  float row = floor(q.y);
  q.x += sdH(vec2(row, 7.0)) * 0.7;
  vec2 cell = floor(q), f = fract(q);
  float h1 = sdH(cell);
  if (h1 > 0.55) { float k = step(0.5, f.x); f.x = fract(f.x * 2.0); cell.x += k * 0.5; }
  if (h1 > 0.82) { float k = step(0.5, f.y); f.y = fract(f.y * 2.0); cell.y += k * 0.5; }
  vec2 fw = fwidth(q) * 1.2;
  float lod = 1.0 - smoothstep(0.03, 0.12, max(fw.x, fw.y));
  vec2 d = min(f, 1.0 - f);
  vec2 e = smoothstep(vec2(0.022) - fw, vec2(0.022) + fw, d);
  float seam = 1.0 - e.x * e.y;
  // each panel's own shade, fading to an even tone once panels are only a few pixels across (a far hull would
  // otherwise turn into a speckle of light and dark squares)
  float tone = mix(0.5, sdH(cell + 3.17), 1.0 - smoothstep(0.1, 0.32, max(fw.x, fw.y)));
  // rivets: a dotted line just inside each panel edge
  vec2 rq = fract(q * 9.0) - 0.5;
  float band = (1.0 - smoothstep(0.055, 0.075, min(d.x, d.y))) * smoothstep(0.03, 0.045, min(d.x, d.y));
  float rivet = band * (1.0 - smoothstep(0.16, 0.24, length(rq))) * lod;
  float h = -seam + rivet * 0.6 + (tone - 0.5) * 0.25;
  return vec4(h, tone, seam * lod, lod);
}
float sdHeight; float sdTone; float sdSeam; float sdGrime;
void sdEval() {
  vec3 n = pow(abs(vSdNrm) + 1e-4, vec3(4.0)); n /= (n.x + n.y + n.z); // (scale-free: no normalize, so never NaN)
  vec4 a = sdPlane(vSdPos.zy + 11.0), b = sdPlane(vSdPos.xz + 23.0), c = sdPlane(vSdPos.xy + 37.0);
  vec4 r = a * n.x + b * n.y + c * n.z;
  sdHeight = r.x * r.w; sdTone = r.y; sdSeam = r.z;
  // grime: mottled, and streaked downward on the sides
  vec2 gp = (n.y > 0.5 ? vSdPos.xz : vec2(vSdPos.x + vSdPos.z, vSdPos.y * 0.25)) / (uSdPanel * 3.0);
  sdGrime = smoothstep(0.45, 0.95, sdN(gp) * 0.65 + sdN(gp * 3.7 + 5.0) * 0.35);
}
// every normalize here is guarded: one NaN pixel in the HDR buffer and the bloom spreads it over the whole frame (black)
vec3 sdPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 dx = dFdx(surfPos), dy = dFdy(surfPos);
  if (dot(dx, dx) < 1e-20 || dot(dy, dy) < 1e-20 || !(dot(surfNorm, surfNorm) > 1e-12)) return surfNorm;
  vec3 sx = normalize(dx), sy = normalize(dy);
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  vec3 p = abs(det) * surfNorm - grad;
  return dot(p, p) > 1e-20 ? normalize(p) : surfNorm;
}`;

function patch(mat: THREE.MeshStandardMaterial, panel: number, vert = VERT, tag = 'sd1') {
  const u: Detail = { panel: { value: panel }, amt: { value: mat.userData.detailAmt ?? 1 }, bump: { value: mat.userData.detailBump ?? 0.55 } };
  mat.userData.detail = u;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uSdPanel = u.panel; sh.uniforms.uSdAmt = u.amt; sh.uniforms.uSdBump = u.bump;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + VERT_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + vert);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + FRAG_PARS)
      .replace('#include <color_fragment>', `#include <color_fragment>
        sdEval();
        diffuseColor.rgb *= (1.0 - uSdAmt * (sdSeam * 0.5 + sdGrime * 0.32)) * (1.0 + uSdAmt * (sdTone - 0.5) * 0.16);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + uSdAmt * ((sdTone - 0.5) * 0.22 + sdGrime * 0.18), 0.04, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = sdPerturb(-vViewPosition, normal, vec2(dFdx(sdHeight), dFdy(sdHeight)) * uSdAmt * uSdBump, faceDirection);`);
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + '|' + tag;
  mat.needsUpdate = true;
}

/**
 * Object space: for things that tumble or move as a piece (race debris, loose hull fragments), the pattern is laid out in
 * the piece's own frame, scaled to metres by its instance and model scale, so it rides with the piece instead of
 * sliding across it as it turns. The normal for the triplanar blend is the object normal under the same scale.
 */
const VERT_OBJ = /* glsl */`
{
  vec3 sdS = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  #ifdef USE_INSTANCING
    sdS *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  #endif
  vSdPos = position * sdS;
  vec3 sdNv = normal / max(sdS, vec3(1e-6));
  vSdNrm = sdNv / max(length(sdNv), 1e-6);
}`;

/**
 * Hull plating in each piece's own frame (see VERT_OBJ): panels, seams, rivets and grime that stay put on a tumbling
 * fragment. `panel`: one plate's size in metres. The scene-wide pass (detail) leaves the material alone afterwards.
 */
export function detailObject(mat: THREE.MeshStandardMaterial, panel: number) {
  if (patched.has(mat)) return mat;
  patched.add(mat); patch(mat, panel, VERT_OBJ, 'sd1o');
  return mat;
}

/**
 * Rock: what the plating is for hulls, for stone, ice and slag. In each piece's own frame (VERT_OBJ), three projections
 * blended by the normal, each with:
 * - mottled tone in three octaves, so no two faces of a rock are the same flat colour;
 * - craters: a pit in some cells of a jittered grid, in a spread of sizes, with a raised, lighter rim;
 * - strata: faint bands that wobble with the mottling, so a rock reads as layered stone;
 * - a bump from all of it, so the pits and rims catch the light on a flat-shaded face.
 * It fades to the tones alone where craters would be smaller than a few pixels, so a far field does not shimmer.
 * `size`: one crater cell in metres.
 */
const ROCK_FRAG_PARS = /* glsl */`
uniform float uRkSize; uniform float uRkAmt; uniform float uRkBump;
varying vec3 vSdPos; varying vec3 vSdNrm;
float rkH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rkN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rkH(i), rkH(i + vec2(1, 0)), f.x), mix(rkH(i + vec2(0, 1)), rkH(i + vec2(1, 1)), f.x), f.y); }
// x = height, y = tone, z = level of detail
// (fw: how far q moves from one pixel to the next, worked out by the caller: rkPlane runs in branches, where the
// derivatives aren't defined)
vec3 rkPlane(vec2 p, vec2 fw) {
  vec2 q = p / uRkSize;
  float n = rkN(q * 0.7) * 0.5 + rkN(q * 1.9 + 7.1) * 0.3 + rkN(q * 4.3 + 3.3) * 0.2;
  float lod = 1.0 - smoothstep(0.06, 0.3, max(fw.x, fw.y));
  // far off (most of the loose debris) craters and strata have faded out: the mottling alone, the same pixels for less
  if (lod <= 0.0) return vec3(0.0, 0.5 + (n - 0.5) * 0.9, 0.0);
  // the nearest crater centre in a jittered grid (3x3 search)
  vec2 cell = floor(q), best = vec2(9.0, 0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = cell + vec2(float(i), float(j)), o = vec2(rkH(c + 1.3), rkH(c + 8.7));
    float d = length(q - c - o); if (d < best.x) best = vec2(d, rkH(c + 4.1));
  }
  float rad = 0.18 + 0.3 * fract(best.y * 7.0), has = step(0.4, best.y), d = best.x / rad;
  float pit = has * (1.0 - smoothstep(0.62, 0.95, d));
  float rim = has * smoothstep(0.7, 0.95, d) * (1.0 - smoothstep(0.98, 1.35, d));
  float st = sin(p.y / uRkSize * 4.2 + n * 4.0);
  float h = ((n - 0.5) * 0.7 - pit * 0.8 * (1.0 - d * 0.4) + rim * 0.45 + st * 0.07) * lod;
  float tone = 0.5 + (n - 0.5) * 0.9 + (rim * 0.16 - pit * 0.2 + st * 0.05) * lod;
  return vec3(h, tone, lod);
}
float rkHeight; float rkTone;
void rkEval() {
  vec3 w = pow(abs(vSdNrm) + 1e-4, vec3(4.0)); w /= (w.x + w.y + w.z);
  // A rock's faces are flat, so its pixels take the same branches face by face: a projection that adds next to nothing
  // to a face (most faces lean well toward one axis) is left out, and the rest share its weight.
  w *= step(0.04, w); w /= (w.x + w.y + w.z);
  vec3 fp = fwidth(vSdPos) / uRkSize, r = vec3(0.0);
  if (w.x > 0.0) r += rkPlane(vSdPos.zy + 11.0, fp.zy) * w.x;
  if (w.y > 0.0) r += rkPlane(vSdPos.xz + 23.0, fp.xz) * w.y;
  if (w.z > 0.0) r += rkPlane(vSdPos.xy + 37.0, fp.xy) * w.z;
  rkHeight = r.x; rkTone = r.y;
}
vec3 rkPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 dx = dFdx(surfPos), dy = dFdy(surfPos);
  if (dot(dx, dx) < 1e-20 || dot(dy, dy) < 1e-20 || !(dot(surfNorm, surfNorm) > 1e-12)) return surfNorm;
  vec3 sx = normalize(dx), sy = normalize(dy);
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  vec3 p = abs(det) * surfNorm - grad;
  return dot(p, p) > 1e-20 ? normalize(p) : surfNorm;
}`;

export function rockDetail(mat: THREE.MeshStandardMaterial, size: number, amt = 1, bump = 0.9) {
  if (patched.has(mat)) return mat;
  patched.add(mat);
  const u = { size: { value: size }, amt: { value: amt }, bump: { value: bump } };
  mat.userData.rock = u;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uRkSize = u.size; sh.uniforms.uRkAmt = u.amt; sh.uniforms.uRkBump = u.bump;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + VERT_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT_OBJ);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + ROCK_FRAG_PARS)
      .replace('#include <color_fragment>', `#include <color_fragment>
        rkEval();
        diffuseColor.rgb *= mix(1.0, 0.55 + rkTone * 0.9, uRkAmt);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = rkPerturb(-vViewPosition, normal, vec2(dFdx(rkHeight), dFdy(rkHeight)) * uRkAmt * uRkBump, faceDirection);`);
  };
  const key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + '|rk3';
  mat.needsUpdate = true;
  return mat;
}

/** does this mesh look like a planet, a rock, a sky or a glow (no plating on those)? */
function skip(m: THREE.Mesh, mat: THREE.Material) {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return true;
  if (mat.userData.noDetail || mat.transparent || mat.normalMap || mat.wireframe) return true;
  if (m.userData.noDetail) return true;
  if (mat.metalness < 0.35 && mat.roughness >= 0.75) return true; // rock, ice, dust: no rivets on asteroids
  const t = m.geometry.type;
  if (t === 'DodecahedronGeometry' || t === 'IcosahedronGeometry' || t === 'OctahedronGeometry') return true; // rocks and chunks
  const g = m.geometry as THREE.BufferGeometry & { parameters?: { radius?: number } };
  if (g.type === 'SphereGeometry' && (g.parameters?.radius ?? 0) * m.getWorldScale(_s).x > 400) return true; // planets, suns
  return false;
}

/**
 * Give a track's set-piece materials their plate size in metres. Left to itself, detail() sizes a material's panels from
 * the biggest mesh that wears it, and one material on a whole station or ring ends up with panels tens of metres across:
 * nothing shows on the girders, housings and frames you fly past a few metres away. Materials that already have a size
 * keep it.
 */
export function panelSizes(sizes: [THREE.Material | undefined, number][]) {
  for (const [m, size] of sizes) if (m && m.userData.panel === undefined) m.userData.panel = size;
}

/**
 * Patch every standard material in `root` that is not patched yet. Cheap to call again: run it after a scene is
 * built and now and then while it plays (scenes add meshes as they go).
 */
export function detail(root: THREE.Object3D) {
  const fresh: { mat: THREE.MeshStandardMaterial; size: number }[] = [];
  root.updateMatrixWorld();
  root.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      if (patched.has(mat) || skip(m, mat)) continue;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      _box.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld);
      const r = _box.getSize(_s).length() * 0.5;
      sizes.set(mat, Math.max(sizes.get(mat) ?? 0, r));
      fresh.push({ mat: mat as THREE.MeshStandardMaterial, size: r });
    }
  });
  for (const { mat } of fresh) {
    if (patched.has(mat)) continue; patched.add(mat);
    const panel = mat.userData.panel ?? Math.min(48, Math.max(0.35, (sizes.get(mat) ?? 10) / 11));
    patch(mat, panel);
  }
}
