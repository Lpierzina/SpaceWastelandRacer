import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { UltraAO } from './ultraAo';
import type { Quality } from '../core/save';
import { barFor } from './letterbox';

/** how a scene's picture is finished, in display colours */
export interface Grade {
  /** before the tone curve (1 = as lit) */ exposure: number;
  /** 0 = flat .. 1 = a strong curve */ contrast: number;
  saturation: number;
  /** how far purples and magentas are held back (the nebula is mostly those, and at full strength they swamp a face) */ magenta: number;
  /** added to the dark parts, and to the bright ones */ shadows: [number, number, number]; highlights: [number, number, number];
  /** how dark the corners get */ vignette: number;
}
const neutral: Grade = { exposure: 1.12, contrast: 0.3, saturation: 0.95, magenta: 0.34, shadows: [-0.012, 0.002, 0.02], highlights: [0.022, 0.008, -0.02], vignette: 0.5 };
/** the looks: open space, a warm room, a cold one, and the Veil Heart's */
export const GRADES = {
  space: neutral,
  warm: { ...neutral, exposure: 1.55, contrast: 0.16, saturation: 0.88, magenta: 0.2, shadows: [-0.002, 0.004, 0.016], highlights: [0.028, 0.014, -0.02], vignette: 0.5 } as Grade,
  cold: { ...neutral, exposure: 1.35, contrast: 0.2, saturation: 0.88, shadows: [-0.016, 0.004, 0.026], highlights: [-0.006, 0.006, 0.012], vignette: 0.55 } as Grade,
  /** a dark place (the gold drift, the giant's night side) */ dim: { ...neutral, exposure: 1.62, contrast: 0.2 } as Grade,
  heart: { ...neutral, exposure: 1.2, contrast: 0.32, magenta: 0.24, shadows: [-0.004, -0.004, 0.024], vignette: 0.58 } as Grade,
};
export type Look = keyof typeof GRADES;

/** what the film is told each frame */
export interface FilmFrame {
  dt: number;
  look: Look;
  /** the bloom's strength (the view's own by default) */ bloom?: number;
  /** the first frame of a shot: focus is found at once, not pulled */ cut: boolean;
  /** fade from the last shot's picture into this one, over so many seconds (0 = a straight cut) */ dissolve: number;
  /** a title is up: 0..1, the picture behind it goes soft and dark */ title: number;
  /** the distance in focus, where the scene knows better than the middle of the frame */ focus?: number;
}

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** the distance ahead of the camera, from the depth buffer */
const DIST = `uniform sampler2D tDepth; uniform vec2 uRange;
  float distAt(vec2 uv) { float d = texture2D(tDepth, uv).x; return uRange.x * uRange.y / max(1e-4, uRange.y - d * (uRange.y - uRange.x)); }`;
const TAPS = 26;
const f1 = (x: number) => x.toFixed(4);
/** points spread evenly over a disc (a sunflower's) */
const DISC = Array.from({ length: TAPS }, (_, i) => { const r = Math.sqrt((i + 0.5) / TAPS), a = i * 2.39996; return `vec2(${f1(Math.cos(a) * r)}, ${f1(Math.sin(a) * r)})`; });

const quad = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${frag}`, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
const half = (o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, ...o });

/**
 * The cut-scenes' own finish, in place of the race's glow-and-output: what a camera and a film lab would do to the same
 * picture. In order:
 *
 *  1. the scene (High: 4× multisampled, with its depth; Ultra: with ambient occlusion too) and the glow, as in a race;
 *  2. focus (High, Ultra): the lens finds what is in the middle of the frame and pulls to it; the rest goes soft with
 *     distance the way a real lens does it, so a face in a workshop stands out of its background and a battle of ships
 *     kilometres long is sharp everywhere;
 *  3. flare (High, Ultra): the brightest lights draw thin streaks across the frame, as on an anamorphic lens;
 *  4. the grade: tone curve, contrast, colour, darker corners, a little colour fringing at the edges, fine grain.
 *
 * Built when a cut-scene starts and freed when it ends, so it takes no memory from a race. Low draws straight to the
 * screen (view.ts) and gets none of this. Nothing outside the wide frame's bars is drawn at all, which pays for most of it.
 */
export class Film {
  private quad = new FullScreenQuad();
  private rt: THREE.WebGLRenderTarget | null = null;
  private soft: THREE.WebGLRenderTarget[] = []; private streaks: THREE.WebGLRenderTarget[] = [];
  private focusRT: THREE.WebGLRenderTarget[] = []; private held: THREE.WebGLRenderTarget; private heldOn = false; private fade = 0; private fadeLen = 1;
  private lens: boolean; private w = 0; private h = 0; private t = 0; private fi = 0; private ran = false;
  private focusMat!: THREE.ShaderMaterial; private cocMat!: THREE.ShaderMaterial; private softMat!: THREE.ShaderMaterial; private brightMat!: THREE.ShaderMaterial; private streakMat!: THREE.ShaderMaterial;
  private outMat: THREE.ShaderMaterial;

  constructor(private renderer: THREE.WebGLRenderer, quality: Quality, private bloom: UnrealBloomPass, private ao: UltraAO | null, private shared: () => THREE.WebGLRenderTarget) {
    this.lens = quality === 'high' || quality === 'ultra';
    this.held = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    if (this.lens && !ao) {
      const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
      this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: Math.min(4, renderer.capabilities.maxSamples), depthTexture });
    }
    if (this.lens) {
      const range = { value: new THREE.Vector2(0.1, 1000) }, depth = { value: null as THREE.Texture | null };
      this.soft = [half(), half()]; this.streaks = [half(), half()];
      this.focusRT = [0, 1].map(() => half({ type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
      for (const r of this.focusRT) r.setSize(1, 1);
      // one over the distance of what is in the middle of the frame, near things counting for more; it follows, it doesn't jump
      this.focusMat = quad(`${DIST} uniform sampler2D tWas; uniform float uPull, uFixed;
        void main() {
          float s = 0.0, w = 0.0;
          for (int i = 0; i < 25; i++) { vec2 o = vec2(mod(float(i), 5.0) - 2.0, floor(float(i) / 5.0) - 2.0); float k = exp(-dot(o, o) * 0.22);
            float n = 1.0 / distAt(vec2(0.5) + o * vec2(0.028, 0.042)); k *= 0.25 + min(n * 4.0, 4.0); s += n * k; w += k; }
          float now = uFixed > 0.0 ? 1.0 / uFixed : s / w;
          gl_FragColor = vec4(mix(texture2D(tWas, vec2(0.5)).x, now, uPull), 0.0, 0.0, 1.0); }`, { tDepth: depth, uRange: range, tWas: { value: null }, uPull: { value: 1 }, uFixed: { value: 0 } });
      // half size: the colour, and in alpha how far out of focus it is (as a part of the frame's height; below zero = nearer than the focus)
      this.cocMat = quad(`${DIST} uniform sampler2D tColor, tFocus; uniform float uLens, uTitle;
        void main() {
          float c = (texture2D(tFocus, vec2(0.5)).x - 1.0 / distAt(vUv)) * uLens;
          c = clamp(c, -0.011, 0.011); c += (c < 0.0 ? -1.0 : 1.0) * uTitle * 0.0085;
          gl_FragColor = vec4(min(max(texture2D(tColor, vUv).rgb, 0.0), vec3(9.0)), c); }`,
      { tDepth: depth, uRange: range, tColor: { value: null }, tFocus: { value: null }, uLens: { value: 0 }, uTitle: { value: 0 } });
      // the blur: a disc of samples as wide as the pixel is out of focus. A sharp thing in front doesn't bleed into it.
      this.softMat = quad(`uniform sampler2D tColor; uniform vec2 uAspect; uniform vec2 uTexel;
        const vec2 P[${TAPS}] = vec2[${TAPS}](${DISC.join(', ')});
        void main() {
                    vec4 me = texture2D(tColor, vUv); float r = abs(me.a);
          for (int i = 0; i < 6; i++) { float n = texture2D(tColor, vUv + P[i * 4 + 1] * uAspect * 0.0105).a; if (n < 0.0) r = max(r, -n * 0.9); }
          vec3 s = me.rgb; float w = 1.0, wide = r;
          for (int i = 0; i < ${TAPS}; i++) { vec2 o = P[i] * r; vec4 c = texture2D(tColor, vUv + o * uAspect);
            float k = smoothstep(-uTexel.y, uTexel.y, abs(c.a) - length(o) * 0.85) + 0.02; if (me.a < 0.0 && c.a > 0.0) k = max(k, 0.35);
            s += c.rgb * k; w += k; }
          gl_FragColor = vec4(s / w, wide); }`, { tColor: { value: null }, uAspect: { value: new THREE.Vector2(1, 1) }, uTexel: { value: new THREE.Vector2(0.002, 0.002) } });
      this.brightMat = quad(`uniform sampler2D tColor; uniform float uStep;
        void main() { vec3 s = vec3(0.0);
          for (int i = 0; i < 6; i++) { vec3 c = texture2D(tColor, vUv + vec2((float(i) - 2.5) * uStep, 0.0)).rgb; float l = max(c.r, max(c.g, c.b)); s += min(c, vec3(8.0)) * smoothstep(1.1, 2.6, l); }
          gl_FragColor = vec4(s / 6.0, 1.0); }`, { tColor: { value: null }, uStep: { value: 0.002 } });
      this.streakMat = quad(`uniform sampler2D tColor; uniform float uStep;
        void main() { vec3 s = texture2D(tColor, vUv).rgb; float w = 1.0;
          for (int i = 1; i < 5; i++) { float k = exp(-0.15 * float(i)), o = float(i) * uStep; s += (texture2D(tColor, vUv + vec2(o, 0.0)).rgb + texture2D(tColor, vUv - vec2(o, 0.0)).rgb) * k; w += 2.0 * k; }
          gl_FragColor = vec4(s / w, 1.0); }`, { tColor: { value: null }, uStep: { value: 0.01 } });
    }
    this.outMat = quad(`${this.lens ? '#define LENS\n' : ''}uniform sampler2D tColor, tSoft, tStreak, tHeld;
      uniform float uTime, uBar, uHold, uTitle, uExposure, uContrast, uSat, uMagenta, uVignette, uGrain; uniform vec3 uShadow, uHigh;
      #include <common>
      #include <tonemapping_pars_fragment>
      float grain(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 pick(vec2 uv) {
        vec3 c = texture2D(tColor, uv).rgb;
        #ifdef LENS
          vec4 s = texture2D(tSoft, uv); c = mix(c, s.rgb, smoothstep(0.0009, 0.0028, s.a));
        #endif
        return c;
      }
      void main() {
        // (measured inside the bars: the corners of the picture, not of the window)
        vec2 v = vUv - 0.5; vec2 fr = v * vec2(2.0, 2.0 / (1.0 - 2.0 * uBar)); float rr = dot(fr * vec2(0.92, 0.62), fr * vec2(0.92, 0.62));
        vec2 ca = v * rr * 0.0021;
        vec3 c = vec3(pick(vUv + ca).r, pick(vUv).g, pick(vUv - ca).b);
        #ifdef LENS
          c += texture2D(tStreak, vUv).rgb * vec3(0.55, 0.78, 1.1) * 0.36;
        #endif
        c = max(c, 0.0) * uExposure * (1.0 - uVignette * smoothstep(0.15, 1.35, rr)) * (1.0 - 0.52 * uTitle);
        c = ACESFilmicToneMapping(c);
        c = sRGBTransferOETF(vec4(c, 1.0)).rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float m = clamp((min(c.r, c.b) - c.g) * 1.6, 0.0, 1.0) * uMagenta;
        c = mix(vec3(l), c, uSat * (1.0 - m));
        c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
        c += uShadow * (1.0 - smoothstep(0.0, 0.55, l)) + uHigh * smoothstep(0.35, 1.0, l);
        c += (grain(gl_FragCoord.xy + fract(uTime * 7.13) * 611.0) - 0.5) * uGrain * (1.0 - 0.6 * l);
        c = clamp(c, 0.0, 1.0);
        if (uHold > 0.0) c = mix(c, texture2D(tHeld, vUv).rgb, uHold);
        gl_FragColor = vec4(c, 1.0); }`, {
      tColor: { value: null }, tSoft: { value: null }, tStreak: { value: null }, tHeld: { value: this.held.texture }, toneMappingExposure: { value: 1 },
      uTime: { value: 0 }, uBar: { value: 0 }, uHold: { value: 0 }, uTitle: { value: 0 }, uExposure: { value: 1 }, uContrast: { value: 0 }, uSat: { value: 1 }, uMagenta: { value: 0 },
      uVignette: { value: 0 }, uGrain: { value: 0.034 }, uShadow: { value: new THREE.Vector3() }, uHigh: { value: new THREE.Vector3() } });
    if (this.lens) { this.outMat.uniforms.tSoft.value = this.soft[1].texture; this.outMat.uniforms.tStreak.value = this.streaks[0].texture; }
  }

  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.renderer.setRenderTarget(to); this.quad.render(this.renderer); }
  private get target() { return this.rt ?? this.shared(); }

  /** fit the targets to the canvas, and keep to the wide frame when drawing into them */
  private fit() {
    const c = this.renderer.domElement, w = c.width, h = c.height, t = this.target;
    if (w === this.w && h === this.h && t.scissorTest) return;
    this.w = w; this.h = h; this.heldOn = false; this.fade = 0; this.ran = false;
    this.rt?.setSize(w, h); this.held.setSize(w, h);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), sw = Math.max(1, w >> 3);
    for (const r of this.soft) r.setSize(hw, hh);
    for (const r of this.streaks) r.setSize(sw, hh);
    const bar = barFor(w, h), px = Math.floor(bar * h) - 2;
    // whatever was in it (a race's picture) goes first, all of it
    t.scissorTest = false; this.renderer.setRenderTarget(t); this.renderer.clear();
    for (const [r, k] of [[t, 1], [this.held, 1], ...this.soft.map(r => [r, 0.5]), ...this.streaks.map(r => [r, 0.5])] as [THREE.WebGLRenderTarget, number][]) {
      const y = Math.max(0, Math.floor(px * k)); r.scissor.set(0, y, r.width, r.height - 2 * y); r.scissorTest = true;
    }
    this.outMat.uniforms.uBar.value = bar;
    if (this.lens) {
      this.softMat.uniforms.uAspect.value.set(h / w, 1); this.softMat.uniforms.uTexel.value.set(1 / hw, 1 / hh);
      this.brightMat.uniforms.uStep.value = 1.3 / hw;
    }
  }

  /** the last picture shown, kept to fade out of */
  private hold() {
    if (!this.ran) return;
    // (a picture can't be drawn into while the shader has it to read from, even if it never does)
    const u = this.outMat.uniforms; u.uHold.value = 0; u.tHeld.value = null;
    this.draw(this.outMat, this.held);
    u.tHeld.value = this.held.texture; this.heldOn = true;
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, f: FilmFrame) {
    const r = this.renderer, was = r.autoClear, u = this.outMat.uniforms, g = GRADES[f.look]; r.autoClear = false;
    this.fit(); this.t += f.dt;
    // the pictures of the last frame are all still here: a dissolve is drawn from them, once, and nothing is kept for it otherwise
    if (f.cut && f.dissolve > 0) { this.hold(); this.fade = this.fadeLen = f.dissolve; } else if (f.cut) this.heldOn = false;
    const t = this.target;
    // 1. the scene and its glow
    if (this.ao) { this.ao.scene = scene; this.ao.camera = camera; this.ao.render(r, t, t); }
    else { r.setRenderTarget(t); r.clear(); r.render(scene, camera); }
    const b = this.bloom, [bs, bt, br] = [b.strength, b.threshold, b.radius];
    if (f.bloom !== undefined) b.strength = f.bloom;
    b.strength *= 0.85; b.threshold = 0.86; b.radius = 0.75;
    b.render(r, t, t, f.dt, false);
    b.strength = bs; b.threshold = bt; b.radius = br;
    // 2. and 3. what the lens makes of it
    if (this.lens) {
      const depth = this.ao ? this.ao.depth : this.rt!.depthTexture, F = this.focusMat.uniforms, C = this.cocMat.uniforms, tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      F.tDepth.value = depth; F.uRange.value.set(camera.near, camera.far);
      F.tWas.value = this.focusRT[this.fi].texture; this.fi ^= 1;
      F.uPull.value = f.cut || !this.ran ? 1 : 1 - Math.exp(-4.5 * f.dt); F.uFixed.value = f.focus ?? 0;
      this.draw(this.focusMat, this.focusRT[this.fi]);
      C.tFocus.value = this.focusRT[this.fi].texture; C.tColor.value = t.texture; C.uLens.value = 0.0024 / (tan * tan); C.uTitle.value = f.title;
      this.draw(this.cocMat, this.soft[0]);
      this.softMat.uniforms.tColor.value = this.soft[0].texture; this.draw(this.softMat, this.soft[1]);
      this.brightMat.uniforms.tColor.value = this.soft[0].texture; this.draw(this.brightMat, this.streaks[0]);
      const S = this.streakMat.uniforms;
      for (const [i, step] of [[0, 0.0055], [1, 0.024]]) { S.tColor.value = this.streaks[i].texture; S.uStep.value = step; this.draw(this.streakMat, this.streaks[1 - i]); }
    }
    // 4. the lab
    u.tColor.value = t.texture; u.uTime.value = this.t % 100; u.uTitle.value = f.title;
    u.toneMappingExposure.value = r.toneMappingExposure; u.uExposure.value = g.exposure; u.uContrast.value = g.contrast; u.uSat.value = g.saturation; u.uMagenta.value = g.magenta; u.uVignette.value = g.vignette;
    u.uShadow.value.set(...g.shadows); u.uHigh.value.set(...g.highlights);
    if (this.heldOn) { if (!f.cut) this.fade -= f.dt; if (this.fade <= 0) this.heldOn = false; }
    const k = this.heldOn ? this.fade / this.fadeLen : 0; u.uHold.value = k * k * (3 - 2 * k);
    this.draw(this.outMat, null);
    this.ran = true; r.autoClear = was;
  }

  dispose() {
    const t = this.rt ?? this.shared(); t.scissorTest = false;
    this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.held.dispose();
    for (const r of [...this.soft, ...this.streaks, ...this.focusRT]) r.dispose();
    for (const m of [this.focusMat, this.cocMat, this.softMat, this.brightMat, this.streakMat, this.outMat]) m?.dispose();
    this.quad.dispose();
  }
}
