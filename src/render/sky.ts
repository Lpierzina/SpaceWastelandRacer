import * as THREE from 'three';

const vert = /* glsl */`
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// Procedural purple/pink nebula with a bright core and a starfield. Rendered once into a cubemap.
const frag = /* glsl */`
varying vec3 vDir;
uniform vec3 uCore;
uniform float uTheme;
float h(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * n(p); p *= 2.03; a *= 0.5; } return s; }
float star(vec3 d, float res, float thresh) {
  vec3 c = floor(d * res); float r = h(c);
  if (r <= thresh) return 0.0;
  vec3 cp = (c + 0.5) / res; float dd = length(d - normalize(cp)) * res;
  return smoothstep(0.6, 0.0, dd) * (0.5 + 2.5 * (r - thresh) / (1.0 - thresh));
}
// Aurum Drift: near-black space, a band of gold dust with dark lanes, a warm distant star and a dense golden starfield.
vec3 goldSky(vec3 d) {
  vec3 col = vec3(0.010, 0.008, 0.016);
  float band = exp(-pow(dot(d, normalize(vec3(-0.3, 1.0, 0.25))), 2.0) / 0.06);
  vec3 q = vec3(fbm(d * 3.0), fbm(d * 3.0 + 4.1), fbm(d * 3.0 + 8.3));
  float dust = fbm(d * 4.0 + q * 2.2);
  float dv = max(0.0, dust - 0.40) * 3.2 * (0.18 + band * 1.25);
  float lanes = smoothstep(0.5, 0.72, fbm(d * 7.0 + 21.0));
  dv *= 1.0 - 0.75 * lanes * band;
  col += mix(vec3(0.30, 0.16, 0.04), vec3(1.0, 0.78, 0.38), clamp(dv, 0.0, 1.0)) * dv * 0.55;
  col += vec3(1.0, 0.9, 0.7) * clamp(dv - 1.0, 0.0, 1.0) * 0.4;
  // faint blue-violet far nebulosity for depth
  col += vec3(0.05, 0.06, 0.14) * smoothstep(0.55, 0.8, fbm(d * 1.6 + 30.0)) * 0.8;
  float sd = max(0.0, dot(d, normalize(uCore)));
  col += vec3(1.0, 0.82, 0.5) * pow(sd, 400.0) * 3.0 + vec3(1.0, 0.65, 0.3) * pow(sd, 18.0) * 0.5 + vec3(0.9, 0.55, 0.2) * pow(sd, 3.0) * 0.06;
  // stars: bright sparse ones, plus fine gold dust stars that thicken inside the band
  col += vec3(1.0, 0.92, 0.75) * star(d, 300.0, 0.9955);
  col += vec3(1.0, 0.8, 0.45) * star(d, 700.0, 0.985 - band * 0.02) * 0.55;
  col += vec3(1.0, 0.85, 0.6) * star(d, 1400.0, 0.992 - band * 0.03) * 0.35;
  return col;
}
void main() {
  vec3 d = normalize(vDir);
  if (uTheme > 0.5) { gl_FragColor = vec4(goldSky(d), 1.0); return; }
  vec3 q = vec3(fbm(d * 2.2), fbm(d * 2.2 + 5.2), fbm(d * 2.2 + 9.7));
  float dens = fbm(d * 2.6 + q * 2.6);
  float band = exp(-pow(dot(d, normalize(vec3(0.25, 1.0, 0.15))), 2.0) / 0.09);
  float core = pow(max(0.0, dot(d, normalize(uCore))), 6.0);
  float dust = smoothstep(0.52, 0.72, fbm(d * 5.0 + 11.0));
  float m = smoothstep(0.3, 0.7, fbm(d * 1.4 + 3.0));
  float v = max(0.0, dens - 0.36) * 2.6 * (0.25 + 0.95 * band + 1.3 * core);
  v *= 1.0 - 0.7 * dust;
  vec3 purple = mix(vec3(0.02, 0.008, 0.06), vec3(0.35, 0.12, 0.65), clamp(v, 0.0, 1.0));
  purple = mix(purple, vec3(0.85, 0.65, 1.0), clamp(v - 1.0, 0.0, 1.0));
  vec3 pink = mix(vec3(0.03, 0.008, 0.05), vec3(0.85, 0.22, 0.6), clamp(v, 0.0, 1.0));
  pink = mix(pink, vec3(1.0, 0.75, 0.9), clamp(v - 1.0, 0.0, 1.0));
  vec3 col = mix(purple, pink, m);
  col += vec3(1.0, 0.6, 0.85) * core * 0.55;
  // stars
  vec3 c = floor(d * 380.0);
  float r = h(c);
  if (r > 0.9965) { vec3 cp = (c + 0.5) / 380.0; float dd = length(d - normalize(cp)) * 380.0; col += vec3(1.0, 0.92, 1.0) * smoothstep(0.6, 0.0, dd) * (0.6 + 2.5 * (r - 0.9965) / 0.0035); }
  gl_FragColor = vec4(col, 1.0);
}`;

export const CORE_DIR = new THREE.Vector3(0.6, 0.35, -0.7).normalize();

/** Render a sky (0 = Lyra nebula, 1 = Aurum gold dust) into a cubemap once; returns it for scene.background and lighting. */
export function makeSky(renderer: THREE.WebGLRenderer, size: number, theme: 0 | 1 = 0): THREE.CubeTexture {
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, uniforms: { uCore: { value: CORE_DIR }, uTheme: { value: theme } } });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), mat));
  const rt = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(0.1, 100, rt);
  cam.update(renderer, scene);
  mat.dispose();
  return rt.texture;
}
