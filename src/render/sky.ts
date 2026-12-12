import * as THREE from 'three';

const vert = /* glsl */`
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// Procedural purple/pink nebula with a bright core and a starfield. Rendered once into a cubemap.
const frag = /* glsl */`
varying vec3 vDir;
uniform vec3 uCore;
float h(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * n(p); p *= 2.03; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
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

/** Render the nebula into a cubemap once; returns it for scene.background and lighting. */
export function makeSky(renderer: THREE.WebGLRenderer, size: number): THREE.CubeTexture {
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, uniforms: { uCore: { value: CORE_DIR } } });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), mat));
  const rt = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(0.1, 100, rt);
  cam.update(renderer, scene);
  mat.dispose();
  return rt.texture;
}
