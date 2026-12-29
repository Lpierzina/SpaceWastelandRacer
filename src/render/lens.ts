import type * as THREE from 'three';

/**
 * What passes right by the camera in a race. The chase camera sits behind your ship, so whatever you fly through or is
 * flown past you goes through the camera a moment later, and a bright thing a metre from the lens fills the screen with
 * glare: every ring as you cleared it, the engines of a rival overtaking you, a tow cable from behind.
 *
 * - lensFade: glows (flames, sparks, cables) thin out over the last metres before the camera;
 * - lensDim: solid lights (the rings) keep their colour but drop under the glow's threshold as they come close, so the
 *   ring you fly through goes past as a ring and not as a white flash.
 *
 * Only in the chase view (`lens.value` = 1): the intro, the finish camera, menus and cut-scenes frame ships up close.
 */
export const lens = { value: 0 };
/** glows are gone at the first distance from the camera and whole at the second; rings dim from the second of their pair to the first */
export const LENS = { fade: [3, 13], dim: [30, 90], /** the brightest a close ring gets (the glow starts at 0.72) */ cap: 0.66, /** a rival whose middle is this close is drawn around the camera: not at all */ hull: 9 } as const;

const f = (x: number) => x.toFixed(2);
/** (gl_FragCoord.w is one over the distance ahead of the camera, in any material's shader) */
const FADE = `gl_FragColor.a *= mix(1.0, smoothstep(${f(LENS.fade[0])}, ${f(LENS.fade[1])}, 1.0 / gl_FragCoord.w), uLens);`;
const DIM = `{ float lensL = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float lensCap = mix(lensL, min(lensL, ${f(LENS.cap)}), uLens * (1.0 - smoothstep(${f(LENS.dim[0])}, ${f(LENS.dim[1])}, 1.0 / gl_FragCoord.w)));
  gl_FragColor.rgb *= lensCap / max(lensL, 1e-4); }`;
/** for a hand-written shader: declare LENS_PARS, then put LENS_FADE after its gl_FragColor and share `lens` as uLens */
export const LENS_PARS = 'uniform float uLens;', LENS_FADE = FADE;

function add<M extends THREE.Material>(m: M, line: string, tag: string): M {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r); sh.uniforms.uLens = lens;
    sh.fragmentShader = LENS_PARS + '\n' + sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + line);
  };
  m.customProgramCacheKey = () => key() + '|' + tag;
  return m;
}
export const lensFade = <M extends THREE.Material>(m: M): M => add(m, FADE, 'lensFade');
export const lensDim = <M extends THREE.Material>(m: M): M => add(m, DIM, 'lensDim');
