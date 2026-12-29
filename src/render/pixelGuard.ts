import * as THREE from 'three';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/**
 * Keeps one broken pixel from blacking out the screen.
 *
 * The glow (bloom) blurs the picture over and over, each time wider. A pixel whose colour isn't a number (a shader took
 * a power of a number a hair below zero, say) or overflowed turns every pixel it is blurred into broken as well, and
 * the end of that is a black block over half the screen for as long as the pixel is there. So the glow's first step
 * leaves such pixels out: at worst they are one black dot. The shaders themselves are kept free of them too (see
 * `node tools/media/badpixels.mjs`, and test/pixelGuard.test.ts for the rule on powers).
 *
 * The test is on the number's bits: a shader compiler may assume that maths never gives a broken number, and drop
 * `isnan(x)` or `x != x`.
 */
const READ = 'vec4 texel = texture2D( tDiffuse, vUv );';
export const GUARD = `${READ}
			if ( any( equal( floatBitsToUint( texel ) & 0x7f800000u, uvec4( 0x7f800000u ) ) ) ) texel = vec4( 0.0 );`;

export function guardBloom(bloom: UnrealBloomPass): UnrealBloomPass {
  const m = (bloom as unknown as { materialHighPassFilter: THREE.ShaderMaterial }).materialHighPassFilter;
  if (!m?.fragmentShader.includes(READ)) throw new Error('the glow filter of three.js changed: see pixelGuard.ts');
  m.fragmentShader = m.fragmentShader.replace(READ, GUARD); m.needsUpdate = true;
  return bloom;
}

/**
 * three.js works out which way a surface faces with a plain normalize(), and the direction of nothing isn't a number: a
 * flat-shaded face whose slopes come out as zero (a sliver of debris at the very edge of the screen), or a normal that
 * merging or stretching left at zero length. Every material the renderer lights goes through this step; such a pixel
 * now faces the camera instead (0, 0, 1: not every material has the view position). (Changes three.js's own shader text, once, before any material is compiled.)
 */
const FACES: [string, string][] = [
  ['vec3 normal = normalize( cross( fdx, fdy ) );', 'cross( fdx, fdy )'],
  ['vec3 normal = normalize( vNormal );', 'vNormal'],
];
export function safeNormals() {
  const chunks = THREE.ShaderChunk as Record<string, string>;
  let s = chunks.normal_fragment_begin;
  if (s.includes('safeN')) return;
  for (const [was, n] of FACES) {
    if (!s.includes(was)) throw new Error('the normals of three.js changed: see pixelGuard.ts');
    s = s.replace(was, `vec3 safeN = ${n};\n\tvec3 normal = dot( safeN, safeN ) > 1e-30 ? normalize( safeN ) : vec3( 0.0, 0.0, 1.0 );`);
  }
  chunks.normal_fragment_begin = s;
}
safeNormals();
