import * as THREE from 'three';
import { detail } from './surfaceDetail';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { guardBloom } from './pixelGuard';
import { lens, LENS } from './lens';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { Track } from '../game/track';
import { RESPAWN_TIME, TRICK, type Race, type RaceEvent, type Ship } from '../game/race';
import type { Quality } from '../core/save';
import type { ShipKind } from '../data/racers';
import { raceNumber } from '../data/rivals';
import { makeSky, renderSky, skyTarget, SkyPainter, CORE_DIR, type SkyId } from './sky';
import { contextGpu } from './gpuName';
import { AutoResolutions, RefreshRate, autoMax, refreshFrom, targetFps, type AutoPhase } from './autoRes';
export type { AutoPhase } from './autoRes';
import { GpuTimer } from './gpuTimer';
import { UltraAO } from './ultraAo';
import { glowTexture, softGlowTexture } from './textures';
import { Film, type Look } from './film';
import { Director } from './director';
import { barFor } from './letterbox';
import { buildShip, disposeShip, setShipDetail, lookOf, pieces, type ShipModel } from './shipMesh';
import type { GhostPose } from '../game/ghost';
import type { Spot } from '../game/trainer';
import { World } from './world';
import { Sparks, SpeedLines } from './effects';
import { Comets, GoldDust } from './comets';
import { Battle } from './battle';
import { THEMES, type ThemePalette } from './themes';
import { AbilityFx } from './abilityFx';
import { ShipFx, STYLE } from './exhaust';
import { rigShip } from './shipRig';
import { CrashCam } from './crashCam';
import { CoachLine } from './coachLine';

/** worlds kept built (the one on screen and the last two shown): see GameView.worlds */
const KEEP_WORLDS = 3;
/** the textures an object's materials draw with that still have to be sent to the card */
function texturesOf(root: THREE.Object3D): THREE.Texture[] {
  const out = new Set<THREE.Texture>();
  const add = (v: unknown) => { const t = v as THREE.Texture; if (t?.isTexture && !(t as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture && t.version > 0) out.add(t); };
  root.traverse(o => {
    const m = (o as THREE.Mesh).material; if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) {
      for (const v of Object.values(mat)) add(v);
      const u = (mat as THREE.ShaderMaterial).uniforms; if (u) for (const x of Object.values(u)) add(x?.value);
    }
  });
  return [...out];
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _t = new THREE.Vector3();
const _f = new THREE.Vector3(), _w = new THREE.Vector3(), _b2 = new THREE.Vector3(), _la = new THREE.Vector3();
/** how far the chase camera aims toward the track ahead rather than along the nose (0..1) */
const LOOK_INTO_TURN = 0.32;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
/** The pre-race intro's shots, in seconds: over the grid, round your ship, then down into the chase view (ui/raceIntro.ts). */
export const INTRO = { pan: 2.1, orbit: 2.7, swoop: 1 };
export const INTRO_LEN = INTRO.pan + INTRO.orbit + INTRO.swoop;
const _ia = new THREE.Vector3(), _ib = new THREE.Vector3(), _ic = new THREE.Vector3(), _id = new THREE.Vector3(), _ie = new THREE.Vector3();

/** the ghost of your best lap: a pale, see-through hull, brightest where you see its edges */
const GHOST_TINT = 0xa8ecff, GHOST_OPACITY = 0.65;
function ghostMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(GHOST_TINT) }, opacity: { value: GHOST_OPACITY } },
    vertexShader: `
      #include <common>
      varying vec3 vN; varying vec3 vV;
      void main() {
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <project_vertex>
        vN = transformedNormal / max(length(transformedNormal), 1e-6); vV = normalize(-mvPosition.xyz);
      }`,
    fragmentShader: `
      uniform vec3 tint; uniform float opacity;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = 1.0 - abs(dot(vN / max(length(vN), 1e-6), normalize(vV)));
        gl_FragColor = vec4(tint * (0.55 + 0.9 * f), opacity * (0.22 + 0.78 * f * f));
      }`,
    transparent: true, depthWrite: false,
  });
}
interface GhostView { model: ShipModel; mat: THREE.ShaderMaterial; roll: number }

/** World direction of a nose at (yaw, pitch) relative to the track at s. */
function headingDir(tr: Track, s: number, yaw: number, pitch: number, out: THREE.Vector3) {
  tr.tangentAt(s, _t); tr.rightAt(s, _r); tr.upAt(s, _u);
  const cp = Math.cos(pitch);
  return out.copy(_t).multiplyScalar(Math.cos(yaw) * cp).addScaledVector(_r, Math.sin(yaw) * cp).addScaledVector(_u, Math.sin(pitch)).normalize();
}

/** prev: progress, x, y, yaw, pitch before the last sim step (for interpolation) */
interface ShipView { ship: Ship; model: ShipModel; prev: [number, number, number, number, number]; roll: number; pitch: number; thrust: number }

/** Where a ship is on screen: CSS pixels, whether it is in front of the camera, camera-space direction and distance. */
export interface ScreenPos { x: number; y: number; front: boolean; cx: number; cy: number; dist: number }

/** crashCam: a slow-motion shot of your ship breaking up when it is destroyed, until it respawns (render/crashCam.ts);
 *  finishCam: after you cross the line, the camera swings round your ship (Settings, Race intros);
 *  autoResolution: the resolution follows the graphics card's speed (render/autoRes.ts) instead of resolutionScale */
export interface ViewOptions {
  quality: Quality; resolutionScale: number; autoResolution?: boolean; cameraShake: boolean; finishCam?: boolean; crashCam?: boolean;
  /** battery-powered handhelds (phones, tablets, the Steam Deck): automatic resolution never goes past the screen's */
  handheld?: boolean;
}

/** the most pixels per screen pixel each preset draws at 100 % (high-DPI screens are drawn at up to this) */
const PIXEL_CAP: Record<Quality, number> = { low: 1.25, medium: 1.25, high: 2, ultra: 2 };
/** what each preset is for the scenes built elsewhere (cut-scenes, mentor rooms), which know three levels */
export const sceneDetail = (q: Quality): 'low' | 'medium' | 'high' => q === 'ultra' ? 'high' : q;

/** Owns the WebGL renderer, the scene graph and the chase camera. */
export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(72, 1, 0.5, 9000);
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloom: UnrealBloomPass | null = null;
  /** Ultra's ambient occlusion */
  private ao: UltraAO | null = null;
  private glow = glowTexture();
  // automatic resolution: the scale, the GPU's time per frame where the browser reports it, the screen's refresh rate
  private autos = new AutoResolutions(); // menus, cut-scenes and races each have their own (AutoPhase)
  private autoKey = '';
  private gpuTimer: GpuTimer;
  private gpuMs = -1; private refreshHz = 60; private refreshT = 0; private refresh = new RefreshRate(); private lastNow = 0;
  private frameMs: number[] = [];
  /** the pixel ratio at 100 % for the current preset and screen */
  private basePr = 1;
  /** the highest resolution scale here, AUTO's and the fixed setting's: see resolutionMax */
  private resMax = 1;
  private env: THREE.Texture | null = null;
  /**
   * Worlds already built, most recently shown last, so a track shown again is instant: the menus flick between tracks,
   * and building one took a quarter of a second or more of the processor (most of it the wrecked capital ships), on top
   * of its shaders and textures. Up to KEEP_WORLDS, the one on screen included; a new preset drops them all.
   */
  private worlds = new Map<Track, { world: World; battle: Battle | null }>();
  private worldGen = 0; private prepToken = 0;
  /**
   * sky cube + PMREM environment per backdrop, built on first use and kept (going back to a track is quicker after
   * that), most recently used last. Each is tens of MB of GPU memory, so only the last few are kept (see backdrop).
   */
  private skies = new Map<SkyId, { sky: THREE.CubeTexture; env: THREE.Texture; envRT: THREE.WebGLCubeRenderTarget }>();
  private pmrem: THREE.PMREMGenerator | null = null;
  /**
   * Times the browser reset the graphics this session (a driver hiccup or Windows' GPU watchdog: the 3D view goes black
   * under the HUD for a moment, then comes back). F3 shows it, so a black moment can be told apart from anything else.
   */
  readonly gpuResets = { n: 0, at: 0 };
  /** the lighting map the current ships were built with (they keep it until the next setShips) */
  private shipEnv: THREE.Texture | null = null;
  private hemi: THREE.HemisphereLight; private key: THREE.DirectionalLight; private rim: THREE.DirectionalLight;
  private fogBase = new THREE.Color(); private veilCol = new THREE.Color(); private fogDensity = 0.00045;
  private battle: Battle | null = null;
  /** an explosion in the background battle: volume 0..1 by size and distance (for sound) */
  onBlast: ((volume: number) => void) | null = null;
  private comets: Comets | null = null; private dust: GoldDust | null = null;
  private world: World | null = null;
  private ships: ShipView[] = [];
  private ghost: GhostView | null = null;
  /** where the ghost is this frame (main.ts sets it before renderRace): its pose along its lap, and the progress that
   *  lap starts at in this race; null while it is not on the track */
  private ghostAt: GhostPose | null = null; private ghostBase = 0;
  private sparks = new Sparks(this.glow);
  private speed = new SpeedLines();
  private fog = new THREE.FogExp2(0x1a0828, 0.00045);
  private shake = 0;
  private camLat = new THREE.Vector2(); private camBack = 24; private camInit = false;
  private camYaw = 0; private camPitch = 0; private camRoll = 0;
  private fx: AbilityFx;
  /** each hull's exhaust, boost and damage (render/exhaust.ts) */
  private shipFx: ShipFx;
  /** your ship breaking up, in slow motion, while you wait to respawn */
  private crash: CrashCam;
  private opts: ViewOptions;
  private track: Track | null = null;
  private attractS = 0;
  veilAmount = 0; private veilDensity = 0.0045;
  /** inside the Ash Storm the sky disappears: a fog-coloured shell around the camera fades in over it */
  private murk = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  private stormAmount = 0;
  private pal: ThemePalette = THEMES.nebula;
  /** the Veil Heart's violet flood and its pulses: light colours to lerp toward */
  private static FLOOD_FOG = new THREE.Color(0x3a0e5a); private static FLOOD_SKY = new THREE.Color(0xd890ff); private static FLOOD_KEY = new THREE.Color(0xf0c0ff);
  private lastGreat = 0;
  /** a crusher slammed shut nearby: volume 0..1 (for sound) */
  onSlam: ((volume: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, opts: ViewOptions) {
    this.opts = opts; setShipDetail(opts.quality);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: opts.quality !== 'low', powerPreference: 'high-performance' });
    this.gpuTimer = new GpuTimer(this.renderer.getContext());
    canvas.addEventListener('webglcontextlost', () => {
      this.gpuTimer.lost(); this.gpuResets.n++; this.gpuResets.at = performance.now();
      console.warn('SpaceWasters: the browser reset the graphics (WebGL context lost); it should come back in a moment');
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.info.autoReset = false;
    this.scene.fog = this.fog;
    this.hemi = new THREE.HemisphereLight(0xffa8e0, 0x1a0830, 1.1); this.scene.add(this.hemi);
    const key = this.key = new THREE.DirectionalLight(0xffd0f0, 2.2); key.position.copy(CORE_DIR).multiplyScalar(1000); this.scene.add(key);
    const rim = this.rim = new THREE.DirectionalLight(0x60e8ff, 1.0); rim.position.set(-CORE_DIR.x, -0.3, -CORE_DIR.z).multiplyScalar(1000); this.scene.add(rim);
    this.applyTheme(THEMES.nebula);
    this.scene.add(this.sparks.points);
    this.murk.scale.setScalar(1400); this.murk.frustumCulled = false; this.murk.visible = false; this.scene.add(this.murk);
    this.fx = new AbilityFx(this.glow); this.scene.add(this.fx.group);
    this.shipFx = new ShipFx(this.glow, opts.quality); this.scene.add(this.shipFx.group);
    this.crash = new CrashCam(this.glow, opts.quality); this.scene.add(this.crash.group);
    this.camera.add(this.speed.lines); this.scene.add(this.camera);
    this.applyOptions(opts);
    // if the browser resets the GPU (a driver hiccup, or a GPU watchdog on Windows), three.js brings the context back
    // and re-uploads ordinary textures, but anything drawn on the GPU (the sky cubes and their lighting maps) comes
    // back empty: draw them again into the same targets, so every scene holding them gets its sky back
    canvas.addEventListener('webglcontextrestored', () => this.redrawSkies());
  }

  /** draw every cached sky and its lighting map again, in place (after a lost WebGL context is restored) */
  private redrawSkies() {
    this.pmrem?.dispose(); this.pmrem = null; // its shaders went with the context
    for (const [theme, sk] of this.skies) {
      renderSky(this.renderer, sk.sky.userData.rt as THREE.WebGLCubeRenderTarget, theme);
      this.envFor(sk.sky, sk.envRT);
    }
  }
  /**
   * The lighting map for a sky cube. One generator is kept, so its shaders compile once rather than for every new sky
   * (a stop each time a new sky came on); its copy of the cube (50 MB on Medium, 200 on Ultra) is let go after each.
   */
  private envFor(sky: THREE.CubeTexture, into: THREE.WebGLCubeRenderTarget | null = null) {
    const pm = this.pmrem ??= new THREE.PMREMGenerator(this.renderer);
    const out = pm.fromCubemap(sky, into) as THREE.WebGLCubeRenderTarget;
    const held = pm as unknown as { _sourceTarget?: THREE.WebGLRenderTarget | null };
    if (held._sourceTarget) { held._sourceTarget.dispose(); held._sourceTarget = null; }
    return out;
  }
  private skySize() { return this.opts.quality === 'low' ? 512 : this.opts.quality === 'ultra' ? 2048 : 1024; }

  applyOptions(opts: ViewOptions) {
    const was = this.opts.quality;
    this.opts = opts; setShipDetail(opts.quality);
    this.basePr = Math.min(window.devicePixelRatio || 1, PIXEL_CAP[opts.quality]);
    this.resMax = opts.handheld ? 1 : autoMax(this.basePr); this.autos.max = this.resMax;
    // a new preset (or auto just switched on) starts again from the screen's resolution
    const key = `${opts.quality}/${!!opts.autoResolution}`;
    if (key !== this.autoKey) { this.autoKey = key; this.autos.reset(1); }
    this.renderer.setPixelRatio(this.pixelRatio());
    // free the previous post-processing chain (render targets) before building a new one
    this.endScene();
    this.bloom?.dispose(); this.ao?.dispose(); this.composer?.dispose(); this.ao = null;
    if (opts.quality === 'low') { this.composer = null; this.bloom = null; this.renderPass = null; }
    else {
      // Ultra: 4x multisampling on the scene (with bloom on, the screen's own antialiasing never sees the geometry),
      // then ambient occlusion
      const ultra = opts.quality === 'ultra';
      const samples = Math.min(4, this.renderer.capabilities.maxSamples);
      this.composer = new EffectComposer(this.renderer, ultra ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples }) : undefined);
      this.renderPass = new RenderPass(this.scene, this.camera);
      this.composer.addPass(this.renderPass);
      // Ultra draws the scene itself, in two parts around the occlusion (see ultraAo.ts)
      if (ultra) { this.renderPass.enabled = false; this.ao = new UltraAO(this.scene, this.camera, innerWidth, innerHeight); this.composer.addPass(this.ao); }
      const half = opts.quality === 'medium' ? 0.5 : 1;
      this.bloom = guardBloom(new UnrealBloomPass(new THREE.Vector2(innerWidth * half, innerHeight * half), 0.85, 0.55, 0.72));
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    this.resize();
    // A new preset builds the loaded track's world again: how much debris it has, its rocks and the textures of its walls
    // are the preset's. (The app keeps one Track per id, so without this the track on screen, and the next race on it,
    // kept the world of the preset it was first built with.)
    if (opts.quality !== was) {
      const t = this.track, s = this.attractS; this.dropWorlds();
      if (t) { this.track = null; this.setTrack(t); this.attractS = s; }
    }
  }

  /** pixels drawn per screen pixel: the preset's, times the scale (automatic, or the setting) */
  private pixelRatio() { return this.basePr * (this.opts.autoResolution ? this.autos.current.scale : this.fixedScale()); }
  /** the fixed scale as drawn: the setting, but no higher than AUTO may go here (see resolutionMax) */
  private fixedScale() { return Math.min(this.opts.resolutionScale, this.resolutionMax()); }
  /** the highest scale on this screen and preset: two pixels drawn per screen pixel at most, 100 % on a handheld */
  resolutionMax() { return this.resMax; }

  /** Call at the start of each frame, before anything is drawn: times the frame on the GPU, and moves the resolution
   *  (`phase`: which of AUTO's resolutions this frame belongs to). */
  frameStart(now: number, phase: AutoPhase = 'menu') {
    const ms = this.lastNow ? now - this.lastNow : 0; this.lastNow = now;
    const gpu = this.gpuTimer.poll(); if (gpu !== null) this.gpuMs = gpu;
    if (ms > 0 && ms < 250) { this.frameMs.push(ms); if (this.frameMs.length > 240) this.frameMs.shift(); }
    if ((this.refreshT -= ms) <= 0) { this.refreshT = 2000; this.refreshHz = this.refresh.add(refreshFrom(this.frameMs)); }
    if (this.opts.autoResolution && this.autos.update(phase, ms, gpu, 1000 / targetFps(this.refreshHz), this.gpuTimer.available)) {
      this.renderer.setPixelRatio(this.pixelRatio()); this.resize();
    }
    this.gpuTimer.begin();
  }
  /** call when the frame's drawing is done */
  frameEnd() { this.gpuTimer.end(); }

  /** AUTO is on, the game runs slow, and a lower resolution won't speed it up (render/autoRes.ts): a lighter preset would */
  struggling() { return !!this.opts.autoResolution && this.autos.race.struggling; }

  /** for F3: the resolution scale, whether it's automatic, pixels per screen pixel, the GPU's time and the target */
  resolutionInfo() {
    const auto = !!this.opts.autoResolution;
    return { auto, scale: auto ? this.autos.current.scale : this.fixedScale(), pixelRatio: this.renderer.getPixelRatio(),
      gpuMs: this.gpuTimer.available && this.gpuMs >= 0 ? this.gpuMs : null, target: targetFps(this.refreshHz), refresh: this.refreshHz };
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /** the light from behind, as the track's theme has it */
  private rimLight() {
    const pal = this.pal; this.crashLit = false;
    this.rim.color.setHex(pal.rim); this.rim.intensity = pal.rimIntensity;
    if (pal.rimDir) this.rim.position.set(...pal.rimDir).normalize().multiplyScalar(1000);
    else this.rim.position.set(-CORE_DIR.x, -0.3, -CORE_DIR.z).multiplyScalar(1000);
  }
  /** in the crash cam it comes from the camera's side instead, warm: the pieces are seen from below, which most tracks leave dark */
  private crashLit = false;
  private crashLight() {
    if (!this.crash.on) { if (this.crashLit) this.rimLight(); return; }
    this.crashLit = true; this.rim.color.setHex(0xffd8b0); this.rim.intensity = Math.max(1.7, this.pal.rimIntensity);
    this.camera.getWorldDirection(this.rim.position).multiplyScalar(-1000); this.rim.position.y += 250;
  }

  /** Backdrop, lighting, fog and sky effects for a track theme. */
  private applyTheme(pal: ThemePalette) {
    this.pal = pal;
    const sk = this.backdrop(pal.sky);
    this.scene.background = sk.sky; this.env = sk.env;
    this.hemi.color.setHex(pal.hemiSky); this.hemi.groundColor.setHex(pal.hemiGround); this.hemi.intensity = pal.hemiIntensity;
    this.key.color.setHex(pal.key); this.key.intensity = pal.keyIntensity;
    this.rimLight();
    this.fogBase.setHex(pal.fog); this.fog.color.copy(this.fogBase); this.veilCol.setHex(pal.veil); this.fogDensity = pal.fogDensity;
    const q = this.opts.quality;
    if (pal.comets && !this.comets) { this.comets = new Comets(this.glow, q === 'low' ? 2 : q === 'ultra' ? 6 : 4); this.scene.add(this.comets.group); }
    if (!pal.comets && this.comets) { this.scene.remove(this.comets.group); this.comets.dispose(); this.comets = null; }
    if (pal.dust && !this.dust) { this.dust = new GoldDust(this.glow, q === 'low' ? 350 : q === 'ultra' ? 1200 : 700, pal.dustColor); this.scene.add(this.dust.points); }
    else if (pal.dust && this.dust) ((this.dust.points.material as THREE.PointsMaterial).color.setHex(pal.dustColor ?? 0xffc860));
    if (!pal.dust && this.dust) { this.scene.remove(this.dust.points); this.dust.dispose(); this.dust = null; }
  }

  /** Sky cube and environment map for a backdrop (see SkyId), built on first use and kept. */
  backdrop(theme: SkyId) {
    let sk = this.skies.get(theme);
    if (sk) { this.skies.delete(theme); this.skies.set(theme, sk); return sk; }
    const sky = makeSky(this.renderer, this.skySize(), theme);
    return this.keepSky(theme, sky);
  }
  private keepSky(theme: SkyId, sky: THREE.CubeTexture) {
    const envRT = this.envFor(sky);
    const sk = { sky, env: envRT.texture, envRT }; this.skies.set(theme, sk);
    this.trimSkies();
    return sk;
  }
  /**
   * backdrop() for the menus, over several frames: the sky's shader compiled in the background, a face of the cube
   * drawn a frame, then its lighting map. False if `live` says the result is no longer wanted.
   */
  private async prepareSky(theme: SkyId, live: () => boolean): Promise<boolean> {
    if (this.skies.has(theme)) { this.backdrop(theme); return true; }
    const frame = () => new Promise<void>(r => requestAnimationFrame(() => r()));
    const rt = skyTarget(this.skySize()), painter = new SkyPainter(rt, theme);
    let ok = true;
    try {
      await painter.compile(this.renderer).catch(() => undefined);
      for (let i = 0; i < 6 && ok; i++) { await frame(); ok = live(); if (ok) painter.face(this.renderer, i); }
      if (ok) { await frame(); ok = live(); }
    } finally { painter.dispose(); }
    // not wanted now, or made meanwhile (a race needed it at once)
    if (!ok || this.skies.has(theme)) { rt.dispose(); if (ok) this.backdrop(theme); return ok; }
    this.keepSky(theme, rt.texture);
    return true;
  }
  /** free the least recently used skies past the first few, never one that's on screen or lighting the ships */
  private trimSkies(keep = 4) {
    for (const [theme, sk] of this.skies) {
      if (this.skies.size <= keep) break;
      if (sk.sky === this.scene.background || sk.env === this.env || sk.env === this.shipEnv) continue;
      if ([...this.worlds.keys()].some(t => THEMES[t.def.theme].sky === theme)) continue; // a kept world is lit by it
      this.skies.delete(theme);
      (sk.sky.userData.rt as THREE.WebGLCubeRenderTarget).dispose(); sk.envRT.dispose();
    }
  }
  /** the shared additive glow sprite texture */
  get glowTexture() { return this.glow; }
  /** the cut-scenes' own, softer (render/textures.ts) */
  get sceneGlow() { return (this.softGlow ??= softGlowTexture()); }
  private softGlow: THREE.Texture | null = null;
  /** the detail level for scenes built elsewhere (Ultra builds them as High; it adds its own on top when drawing) */
  get quality() { return sceneDetail(this.opts.quality); }
  /** the graphics preset itself */
  get preset() { return this.opts.quality; }
  get viewHeight() { return this.renderer.domElement.height; }

  private plated = new WeakMap<THREE.Scene, number>();
  /** hull plating (render/surfaceDetail.ts) on everything new in the scene: checked on its first frame, then once a second */
  private plate(scene: THREE.Scene) {
    if (this.opts.quality === 'low') return;
    const n = this.plated.get(scene) ?? 0; this.plated.set(scene, n + 1);
    if (n % 60 === 0) detail(scene);
  }
  /**
   * Render another scene (a campaign cut-scene), carried by the director and finished on film (render/film.ts). Low
   * draws it straight to the screen, inside the wide frame's bars.
   */
  renderScene(scene: THREE.Scene, camera: THREE.PerspectiveCamera, f: { dt: number; look: Look; bloom?: number; focus?: number; dissolve: number; title: number; hand?: number }) {
    lens.value = 0;
    this.plate(scene);
    if (Math.abs(camera.aspect - this.camera.aspect) > 1e-3) { camera.aspect = this.camera.aspect; camera.updateProjectionMatrix(); }
    this.renderer.info.reset();
    const cam = this.director.follow(camera, f.dt, f.hand);
    if (this.composer && this.bloom) {
      this.film ??= new Film(this.renderer, this.opts.quality, this.bloom, this.ao, () => this.composer!.readBuffer);
      this.film.render(scene, cam, { ...f, cut: this.director.cut });
      if (this.ao) { this.ao.scene = this.scene; this.ao.camera = this.camera; }
    } else {
      const r = this.renderer, bar = Math.floor(barFor(innerWidth, innerHeight) * innerHeight) - 1;
      r.setScissor(0, bar, innerWidth, innerHeight - 2 * bar); r.setScissorTest(true);
      r.render(scene, cam); r.setScissorTest(false);
    }
  }
  /** a cut-scene begins: a new operator, who starts with a cut */
  startScene() { this.director = new Director(); }
  /** a cut-scene is over: its targets go */
  endScene() { this.film?.dispose(); this.film = null; }
  /** something went up in a cut-scene (0..1): the camera takes the jolt, if Camera shake is on */
  sceneHit(strength: number) { if (this.opts.cameraShake) this.director.hit(strength); }
  private film: Film | null = null; private director = new Director();

  /** Put a track's world on screen: the one built before if it's kept, or built now (a race start: see prepareTrack). */
  setTrack(track: Track) {
    if (this.track === track) return;
    if (this.world) this.scene.remove(this.world.group);
    if (this.battle) this.scene.remove(this.battle.group);
    this.track = track; this.renderer.toneMappingExposure = 1.05;
    const pal = THEMES[track.def.theme];
    this.applyTheme(pal);
    const built = this.worlds.get(track) ?? this.buildWorld(track);
    this.keepWorld(track, built);
    this.world = built.world; this.battle = built.battle;
    this.scene.add(this.world.group);
    this.world.onSlam = (_c, d) => {
      if (d > 700) return;
      if (d < 260 && this.opts.cameraShake) this.shake = Math.min(1.2, this.shake + (1 - d / 260) * 0.45);
      this.onSlam?.(1 - d / 700);
    };
    if (this.battle) {
      this.battle.onBlast = (p, size) => {
        const d = p.distanceTo(this.camera.position);
        if (d < 700 && this.opts.cameraShake) this.shake = Math.min(1.2, this.shake + (1 - d / 700) * 0.6 * Math.min(1.5, size / 80));
        this.onBlast?.(Math.min(1, size / 160) * Math.max(0, 1 - d / 5000));
      };
      this.scene.add(this.battle.group);
    }
    this.attractS = 0;
  }

  private buildWorld(track: Track) {
    const pal = THEMES[track.def.theme];
    const world = new World(track, this.opts.quality, this.glow, this.backdrop(pal.sky).env);
    return { world, battle: pal.battle ? new Battle(track, this.glow, this.opts.quality) : null };
  }
  /** keep a built world (most recent last), freeing the oldest past KEEP_WORLDS, never the one on screen */
  private keepWorld(track: Track, built: { world: World; battle: Battle | null }) {
    this.worlds.delete(track); this.worlds.set(track, built);
    for (const [t, b] of this.worlds) {
      if (this.worlds.size <= KEEP_WORLDS) break;
      if (t === track || b.world === this.world) continue;
      this.worlds.delete(t); this.freeWorld(b);
    }
  }
  private freeWorld(b: { world: World; battle: Battle | null }) {
    if (b.world.group.parent) b.world.group.parent.remove(b.world.group);
    if (b.battle?.group.parent) b.battle.group.parent.remove(b.battle.group);
    b.world.dispose(); b.battle?.dispose();
  }
  /** a new preset: every world kept was built for the old one */
  private dropWorlds() {
    for (const b of this.worlds.values()) this.freeWorld(b);
    this.worlds.clear(); this.world = null; this.battle = null; this.worldGen++;
  }
  /** a world kept for a track (built, its shaders and textures ready) */
  hasWorld(track: Track) { return this.worlds.has(track); }

  /**
   * Build a track's world for the menus without stopping them: its sky one frame, then the world a part a frame
   * (World.step: the biggest part, a wreck or a set piece, takes about a tenth of a second where the whole world took up to
   * two-thirds), its shaders compiled off the main thread where the browser can (KHR_parallel_shader_compile),
   * its textures sent to the card a few a frame. The world on screen stays until then. Resolves true when it is ready
   * for setTrack, false when a newer preparation, a new preset or a race took over (a part-built world is let go).
   */
  async prepareTrack(track: Track): Promise<boolean> {
    if (this.worlds.has(track)) return true;
    const token = ++this.prepToken, gen = this.worldGen;
    const frame = () => new Promise<void>(r => requestAnimationFrame(() => r()));
    const live = () => token === this.prepToken && gen === this.worldGen && !this.worlds.has(track);
    await frame(); if (!live()) return this.worlds.has(track);
    const pal = THEMES[track.def.theme];
    if (!await this.prepareSky(pal.sky, live)) return this.worlds.has(track);
    const env = this.backdrop(pal.sky).env;
    await frame(); if (!live()) return this.worlds.has(track);
    const built: { world: World; battle: Battle | null } = { world: new World(track, this.opts.quality, this.glow, env, true), battle: null };
    const gone = () => { this.freeWorld(built); return this.worlds.has(track); };
    while (built.world.step()) { await frame(); if (!live()) return gone(); }
    if (pal.battle) { await frame(); if (!live()) return gone(); built.battle = new Battle(track, this.glow, this.opts.quality); }
    await frame(); if (!live()) return gone();
    const holder = new THREE.Group(); holder.add(built.world.group); if (built.battle) holder.add(built.battle.group);
    try {
      // compiled as the scene is drawn: into the post-processing's buffer when there is one (no tone mapping there)
      const was = this.renderer.getRenderTarget();
      if (this.composer) this.renderer.setRenderTarget(this.composer.readBuffer);
      let ready: Promise<unknown>;
      try { ready = this.renderer.compileAsync(holder, this.camera, this.scene); } finally { this.renderer.setRenderTarget(was); }
      await ready;
      const textures = texturesOf(holder);
      for (let i = 0; i < textures.length && live(); i++) {
        this.renderer.initTexture(textures[i]);
        if (i % 3 === 2) await frame();
      }
    } catch { /* not compiled early: it compiles when first drawn, as before */ }
    holder.remove(built.world.group); if (built.battle) holder.remove(built.battle.group);
    // another track wanted now, a new preset, or a race (which built this one itself if it was the one raced)
    if (!live()) return gone();
    this.keepWorld(track, built);
    return true;
  }

  /** a race starts: stop any preparation for the menus and let go of the worlds kept for them, but the one raced */
  forRace() {
    this.prepToken++;
    for (const [t, b] of this.worlds) if (b.world !== this.world) { this.worlds.delete(t); this.freeWorld(b); }
  }

  private updateSkyFx(dt: number, focusS: number) {
    this.comets?.update(dt, this.camera); this.dust?.update(this.camera);
    this.battle?.update(dt, this.camera, focusS, this.renderer.domElement.height);
  }

  setShips(ships: Ship[]) {
    this.setGhost(null);
    for (const v of this.ships) { this.scene.remove(v.model.group); disposeShip(v.model, [this.glow, this.env, this.shipEnv]); }
    this.shipEnv = this.env;
    this.ships = ships.map(ship => {
      // the Veil Heart: the championship final, everyone in the finale livery
      const finale = this.track?.def.theme === 'veilHeart' ? { color: ship.racer.color, number: raceNumber(ship.racer.id) } : undefined;
      // a liveried hull (a rival, your campaign ship, a player online) wears its people's mark and its own hull number
      const r = ship.racer, look = lookOf(r);
      const model = buildShip(r.ship as ShipKind, this.glow, this.env, r.livery ? r.color : undefined, finale, look, r.marks);
      this.scene.add(model.group);
      return { ship, model, prev: [ship.progress, ship.x, ship.y, ship.yaw, ship.pitch], roll: 0, pitch: 0, thrust: 0 };
    });
    this.fx.setShips(ships);
    this.shipFx.setShips(this.ships);
    if (this.crash.quality !== this.opts.quality) { this.scene.remove(this.crash.group); this.crash.dispose(); this.crash = new CrashCam(this.glow, this.opts.quality); this.scene.add(this.crash.group); }
    this.crashWarm = 0; this.crash.setShip(this.ships.find(v => v.ship.isPlayer)?.model ?? null, this.env);
    this.camInit = false; this.outroT = -1; this.outroW = 0; this.outroOff = false;
  }

  /** the ghost's hull (null: no ghost). It is your best lap's ship, drawn see-through, with no flames or lights. */
  setGhost(kind: ShipKind | null) {
    if (this.ghost?.model.kind === kind) return;
    if (this.ghost) {
      const g = this.ghost, shared = new Set(pieces(g.model.kind).map(p => p.geo));
      this.scene.remove(g.model.group);
      g.model.group.traverse(o => {
        if (o instanceof THREE.Sprite) { o.material.dispose(); return; }
        const m = o as THREE.Mesh; if (m.geometry && !shared.has(m.geometry)) m.geometry.dispose();
      });
      g.mat.dispose(); this.ghost = null;
    }
    this.ghostAt = null;
    if (!kind) return;
    const model = buildShip(kind, this.glow, null), mat = ghostMaterial(), own = new Set<THREE.Material>();
    // one see-through skin for the whole hull: the ship's own materials go (its textures are shared with other ships, and stay)
    model.group.traverse(o => {
      const m = o as THREE.Mesh;
      if (o instanceof THREE.Sprite) { o.visible = false; return; } // no engine glows, nav lights or strobes
      if (!m.isMesh) return;
      for (const x of Array.isArray(m.material) ? m.material : [m.material]) own.add(x);
      m.material = mat; m.castShadow = m.receiveShadow = false;
    });
    own.forEach(x => x.dispose());
    for (const f of model.flames) f.visible = false;
    model.group.visible = false;
    this.scene.add(model.group);
    this.ghost = { model, mat, roll: 0 };
  }
  /** where the ghost is this frame (null: not on the track) */
  setGhostPose(pose: GhostPose | null, base = 0) { this.ghostAt = pose; this.ghostBase = base; }
  /** Time Trial training: the coach's line ahead (game/trainer.ts), or null */
  coachLine: readonly Spot[] | null = null; private line: CoachLine | null = null;

  private placeGhost(dt: number, player: Ship) {
    const g = this.ghost; if (!g) return;
    const pose = this.ghostAt, grp = g.model.group;
    grp.visible = !!pose && !!this.track;
    if (!pose || !this.track) return;
    const tr = this.track, prog = this.ghostBase + pose.p;
    tr.toWorld(prog, pose.x, pose.y, grp.position);
    headingDir(tr, prog, pose.yaw, pose.pitch, _f); tr.upAt(prog, _u);
    _r.crossVectors(_f, _u).normalize(); _u.crossVectors(_r, _f);
    _m.makeBasis(_r, _u, _t.copy(_f).negate()); grp.quaternion.setFromRotationMatrix(_m);
    const st = STYLE[g.model.kind], k = 1 - Math.exp(-st.rollRate * dt);
    g.roll += (Math.max(-st.rollMax, Math.min(st.rollMax, -pose.turn * st.roll)) - g.roll) * k;
    _q.setFromEuler(_e.set(0, 0, g.roll)); grp.quaternion.multiply(_q);
    // fainter as you fly through it, so it never hides your own ship or what is ahead
    const me = this.posOf(player), d = me ? grp.position.distanceTo(me) : 99;
    g.mat.uniforms.opacity.value = GHOST_OPACITY * (0.3 + 0.7 * THREE.MathUtils.smoothstep(d, 6, 34));
    grp.updateMatrixWorld();
  }

  /** remember positions before a sim step, for interpolation */
  snapshot() { for (const v of this.ships) { const p = v.prev, s = v.ship; p[0] = s.progress; p[1] = s.x; p[2] = s.y; p[3] = s.yaw; p[4] = s.pitch; } }

  private posOf = (s: Ship) => this.ships.find(v => v.ship === s)?.model.group.position ?? null;

  /** Project a ship's rendered position to the screen (for HUD markers). */
  screenPos(ship: Ship, out: ScreenPos): ScreenPos {
    const p = this.posOf(ship);
    if (!p) { out.front = false; out.dist = Infinity; return out; }
    _w.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
    out.front = _w.z < -1; out.cx = _w.x; out.cy = _w.y; out.dist = _w.length();
    _w.copy(p).project(this.camera);
    out.x = (_w.x + 1) / 2 * innerWidth; out.y = (1 - _w.y) / 2 * innerHeight;
    return out;
  }

  onEvents(events: RaceEvent[], race: Race) {
    const tr = race.track;
    for (const e of events) {
      if (e.type === 'hit') {
        const p = tr.toWorld(e.ship.progress, e.ship.x, e.ship.y, _a);
        this.sparks.burst(p, e.smashed ? 26 : e.scrape ? 18 : 40, new THREE.Color(e.obstacle.pulse ? 0xff3050 : e.smashed ? 0xc080ff : e.scrape ? 0xffd080 : 0xffa040), e.smashed ? 30 : e.scrape ? 30 : 45);
        if (e.spilled) this.sparks.burst(p, 12 + e.spilled * 3, new THREE.Color(0xffc83a), 38); // the salvage it carried
        if (!e.smashed) this.shipFx.hit(e.ship, e.scrape ? e.strength * 0.4 : e.strength);
        if (e.ship.isPlayer) this.shake = Math.min(1.4, this.shake + (e.scrape ? 0.15 + e.strength * 0.3 : 0.5 + e.strength * 0.6));
      } else if (e.type === 'wall' && e.ship.isPlayer) {
        const p = tr.toWorld(e.ship.progress, e.ship.x * 1.1, e.ship.y * 1.1, _a); this.sparks.burst(p, 10, new THREE.Color(0x80f0ff), 25); this.shake = Math.min(1, this.shake + 0.15);
      } else if (e.type === 'destroyed') {
        if (e.ship.isPlayer) { this.shake = 1.6; if (this.canCrash()) continue; } // (the crash cam's explosion is its own)
        const p = tr.toWorld(e.ship.progress, e.ship.x, e.ship.y, _a); this.sparks.burst(p, 120, new THREE.Color(0xff8030), 70);
      } else if (e.type === 'respawned') {
        // back at the last gate at once: not swept there from the wreck, and the camera with it (a cut, not a swing)
        const v = this.ships.find(q => q.ship === e.ship); if (v) v.prev = [e.ship.progress, e.ship.x, e.ship.y, e.ship.yaw, e.ship.pitch];
        if (e.ship.isPlayer) { this.crash.stop(); this.camInit = false; this.shake = 0; }
      } else if (e.type === 'pickup') {
        const p = tr.toWorld(e.pickup.s, e.pickup.x, e.pickup.y, _a);
        const col = e.pickup.kind === 'salvage' ? 0xffd040 : e.pickup.kind === 'boostPad' ? 0x80ffff : 0xff3030;
        if (e.ship.isPlayer) this.sparks.burst(p, 18, new THREE.Color(col), 20);
      } else if ((e.type === 'gate' || e.type === 'missGate') && e.ship.isPlayer) this.world?.flashGate(e.index, e.type === 'missGate', performance.now() / 1000);
      else if (e.type === 'trick') { if (e.speed > TRICK.speed + 0.01) this.sparks.burst(tr.toWorld(e.ship.progress, e.ship.x, e.ship.y, _a), Math.round(8 + e.speed * 80), new THREE.Color(0xb4ff3c), 34); } // (a spin on a Juice Up)
      else if (e.type === 'ability') {
        const p = tr.toWorld(e.ship.progress, e.ship.x, e.ship.y, _a), col = new THREE.Color(e.ship.racer.color);
        this.sparks.burst(p, 30, col, 40);
        if (e.ability === 'juiceUp') { this.fx.juice(e.ship); this.sparks.burst(p, 26, new THREE.Color(0xb4ff3c), 34); }
        if (e.ability === 'empPulse') {
          this.fx.emp(p);
          for (const o of e.victims ?? []) this.sparks.burst(tr.toWorld(o.progress, o.x, o.y, _b), 24, new THREE.Color(0x6ad8ff), 30);
          if (e.victims?.some(o => o.isPlayer)) this.shake = Math.min(1.2, this.shake + 0.5);
        }
      } else if (e.type === 'bomb') {
        const b = e.bomb, p = tr.toWorld(b.progress, b.x, b.y, _a);
        this.fx.blast(p); this.shipFx.bomb(p); this.sparks.burst(p, 70, new THREE.Color(0xff8a30), 95);
        for (const v of e.victims) this.shipFx.hit(v, 0.8);
        const me = race.ships.find(s => s.isPlayer), d = me ? Math.hypot(tr.delta(me.progress, b.progress), me.x - b.x, me.y - b.y) : 999;
        this.shake = Math.max(this.shake, e.victims.some(v => v.isPlayer) ? 1.35 : 0.6 * Math.max(0, 1 - d / 220));
      } else if (e.type === 'hookSling') this.sparks.burst(tr.toWorld(e.ship.progress, e.ship.x, e.ship.y, _a), 30, new THREE.Color(0xffb060), 50);
      else if (e.type === 'rammed') {
        this.sparks.burst(tr.toWorld(e.victim.progress, e.victim.x, e.victim.y, _a), 40, new THREE.Color(0xd8ff7a), 50);
        if (e.victim.isPlayer || e.ship.isPlayer) this.shake = Math.min(1.4, this.shake + 0.7);
      }
    }
  }

  /** the crash cam is switched on and your ship's pieces are ready */
  private canCrash() { return this.opts.crashCam !== false && (this.crash.state === 'ready' || this.crash.state === 'built'); }
  /** the crash cam is on the screen */
  get crashing() { return this.crash.on; }
  /** seconds into it, and what comes close to its camera (for the sound) */
  get crashTime() { return this.crash.time; }
  get crashPasses() { return this.crash.passes; }

  /** between setShips and the first crash: cut your ship up a little each frame (an eighth of it at most, so a slow
   *  computer is ready in time too), then have its shaders and buffers made ready */
  private prepareCrash(dt: number) {
    const c = this.crash;
    if (c.state !== 'cutting' || this.opts.crashCam === false || !c.prepare(Math.min(24, Math.max(2, dt * 125)))) return;
    const was = this.renderer.getRenderTarget(), shown = c.group.visible; c.group.visible = true;
    try {
      if (this.composer) this.renderer.setRenderTarget(this.composer.readBuffer);
      void this.renderer.compileAsync(c.group, this.camera, this.scene).then(() => { this.crashWarm = 1; }, () => { this.crashWarm = 1; });
    } catch { this.crashWarm = 1; }
    this.renderer.setRenderTarget(was); c.group.visible = shown;
  }
  /** 1: draw the crash cam's scene once, behind the camera, before it is needed */
  private crashWarm = 0;

  private placeShip(v: ShipView, alpha: number, dt: number) {
    const tr = this.track!, sh = v.ship, p = v.prev;
    const prog = p[0] + (sh.progress - p[0]) * alpha;
    const x = p[1] + (sh.x - p[1]) * alpha, y = p[2] + (sh.y - p[2]) * alpha;
    const yaw = p[3] + (sh.yaw - p[3]) * alpha, pitch = p[4] + (sh.pitch - p[4]) * alpha;
    const g = v.model.group;
    tr.toWorld(prog, x, y, g.position);
    // nose along the heading, wings level with the track
    headingDir(tr, prog, yaw, pitch, _f); tr.upAt(prog, _u);
    _r.crossVectors(_f, _u).normalize(); _u.crossVectors(_r, _f);
    _m.makeBasis(_r, _u, _t.copy(_f).negate()); g.quaternion.setFromRotationMatrix(_m);
    // bank into turns, a little extra tilt from knock-back slides: each hull its own way (the Phantom knifes over, the
    // Hauler leans slow and heavy, the Drone barely tilts and bobs on its thrusters)
    const st = STYLE[v.model.kind], k = 1 - Math.exp(-st.rollRate * dt), kp = 1 - Math.exp(-8 * dt);
    v.roll += (Math.max(-st.rollMax, Math.min(st.rollMax, -sh.yawRate * st.roll - sh.vx * 0.008)) - v.roll) * k; v.pitch += (sh.vy * 0.004 - v.pitch) * kp;
    const shudder = v.model.kind === 'scrap' && sh.boosting ? (Math.random() - 0.5) * 0.03 : 0;
    // a trick: once round the nose, easing in and out of it
    const u = sh.trickT > 0 && sh.respawn <= 0 ? 1 - sh.trickT / TRICK.time : 0, spin = -sh.trickDir * Math.PI * 2 * u * u * (3 - 2 * u);
    _q.setFromEuler(_e.set(v.pitch, 0, v.roll + shudder + spin)); g.quaternion.multiply(_q);
    if (st.bob) g.position.addScaledVector(_u, Math.sin(this.clock * 2.6 + sh.id * 1.7) * st.bob);
    // (your own, with the crash cam: in pieces until it respawns)
    g.visible = !(sh.respawn > 0 && (Math.floor(sh.respawn * 8) % 2 === 0 || (sh.isPlayer && this.canCrash()))) && sh.respawn < 2.6
      && !(sh.grace > 0 && Math.floor(sh.grace * 14) % 2 === 0); // blink while hit-immune
    v.thrust = sh.respawn > 0 ? 0 : Math.min(1.3, 0.3 + sh.v / 300) * (sh.boosting || sh.abilityT > 0 ? 1.9 : 1);
    // the moving parts: control surfaces after the stick, engine heat, the hull's shake, its damage (render/shipRig.ts)
    const turn = sh.st.turn || 1, boost = (sh.boosting || (sh.abilityT > 0 && sh.racer.ability !== 'phaseDash')) && sh.respawn <= 0;
    rigShip(v.model, { roll: v.roll / st.rollMax, pitch: sh.pitchRate / (turn * 0.85), yaw: sh.yawRate / turn, thrust: sh.respawn > 0 ? 0 : Math.min(1, 0.3 + sh.v / 300),
      boost: boost ? 1 : 0, damage: 1 - sh.hullFrac, dt, t: this.clock });
    g.updateMatrixWorld();
    return { prog, x, y, yaw, pitch };
  }

  /** Render a race frame. alpha = interpolation between the last two sim steps. */
  renderRace(race: Race, player: Ship, alpha: number, dt: number, time: number, intro?: number) {
    this.plate(this.scene);
    const tr = race.track;
    let pp = { prog: player.progress, x: player.x, y: player.y, yaw: player.yaw, pitch: player.pitch };
    this.clock = time;
    for (const v of this.ships) { const r = this.placeShip(v, alpha, dt); if (v.ship === player) pp = r; }
    this.placeGhost(dt, player);
    this.fx.update(dt, time, this.posOf);
    this.fx.drawBombs(race.bombs, dt, (b, at) => tr.toWorld(b.progress, b.x, b.y, at));
    this.world?.update(time, race, player, []);
    if (this.coachLine && !this.line) { this.line = new CoachLine(); this.scene.add(this.line.mesh); }
    this.line?.update(tr, intro === undefined ? this.coachLine : null, time, player.st.perk === 'ghostLine');
    // chase camera: behind the ship along where it is flying (heading smoothed, so turns swing the view),
    // lagging a touch sideways, banking slightly into turns
    const boostK = player.boosting || player.abilityT > 0 ? 1 : 0;
    const CAM_UP = 10; // ship sits low in the frame so it hides less of the debris ahead
    if (!this.camInit) { this.camLat.set(pp.x, pp.y); this.camYaw = pp.yaw; this.camPitch = pp.pitch; this.camRoll = 0; this.camInit = true; }
    const k = 1 - Math.exp(-5 * dt), kl = 1 - Math.exp(-9 * dt);
    this.camYaw += (pp.yaw - this.camYaw) * k; this.camPitch += (pp.pitch * 0.85 - this.camPitch) * k;
    this.camLat.x += (pp.x - this.camLat.x) * kl; this.camLat.y += (pp.y - this.camLat.y) * kl;
    this.camRoll += (Math.max(-0.12, Math.min(0.12, -player.yawRate * 0.06)) - this.camRoll) * k;
    this.camBack += (24 + boostK * 5 - this.camBack) * (1 - Math.exp(-3 * dt));
    headingDir(tr, pp.prog, this.camYaw, this.camPitch, _f); tr.upAt(pp.prog, _c);
    tr.toWorld(pp.prog, this.camLat.x, this.camLat.y, this.camera.position);
    this.camera.position.addScaledVector(_f, -this.camBack).addScaledVector(_c, CAM_UP);
    tr.toWorld(pp.prog, pp.x, pp.y, _b); _b.addScaledVector(_f, 85).addScaledVector(_c, 3);
    // look a third of the way into the corner: toward where the track goes a beat ahead, not only where the nose points
    tr.toWorld(pp.prog + 90 + player.v * 0.35, pp.x * 0.6, pp.y * 0.6, _la); _b.lerp(_la, LOOK_INTO_TURN);
    _r.crossVectors(_f, _c).normalize();
    this.camera.up.copy(_c).multiplyScalar(Math.cos(this.camRoll)).addScaledVector(_r, Math.sin(this.camRoll));
    this.camera.lookAt(_b);
    if (this.opts.cameraShake && this.shake > 0.01 && intro === undefined && this.outroW < 0.05) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 1.6; this.camera.position.y += (Math.random() - 0.5) * this.shake * 1.6;
    }
    this.shake *= Math.exp(-5 * dt);
    const fov = 70 + Math.min(8, Math.max(0, (player.v - 200) / 16)) + boostK * 4; // less fish-eye at speed: easier to judge what is coming
    this.baseFov += (fov - this.baseFov) * (1 - Math.exp(-4 * dt)); this.setFov(this.baseFov);
    if (intro !== undefined) this.introCam(race, player, intro, _b); else this.finishCam(player, dt, _b);
    this.crashView(race, player, pp, dt); this.crashLight();
    // the chase view: what goes through the camera doesn't fill the screen (render/lens.ts)
    lens.value = intro === undefined && this.outroW < 0.05 ? 1 : 0; // (the crash cam too: its own fire doesn't use it)
    if (lens.value) for (const v of this.ships) if (v.ship !== player && v.model.group.position.distanceTo(this.camera.position) < (this.crash.on ? 30 : LENS.hull)) v.model.group.visible = false;
    // Pink Veil fog, Ash Storm murk (thicker); in the storm the ash streams past on the wind
    const fogKind = tr.sectionAt(player.progress)?.kind, inVeil = fogKind === 'veil' || fogKind === 'storm' ? 1 : 0;
    this.veilAmount += (inVeil - this.veilAmount) * (1 - Math.exp(-1.5 * dt));
    if (inVeil) this.veilDensity = fogKind === 'storm' ? 0.0058 : 0.0045;
    this.fog.density = this.fogDensity + this.veilAmount * this.veilDensity;
    this.stormAmount += ((fogKind === 'storm' ? 1 : 0) - this.stormAmount) * (1 - Math.exp(-1.5 * dt));
    this.murk.visible = this.stormAmount > 0.01;
    if (this.murk.visible) {
      const mm = this.murk.material as THREE.MeshBasicMaterial;
      this.murk.position.copy(this.camera.position); mm.color.copy(this.fog.color); mm.opacity = this.stormAmount * 0.86;
    }
    if (fogKind === 'storm' && this.dust) {
      tr.rightAt(pp.prog, _a).multiplyScalar(player.gustX * 1.6 * dt); tr.upAt(pp.prog, _b2).multiplyScalar(player.gustY * 1.6 * dt);
      this.dust.drift(_a.add(_b2));
    }
    this.fog.color.copy(this.fogBase).lerp(this.veilCol, this.veilAmount);
    this.veilHeartLight();
    this.updateSkyFx(dt, pp.prog);
    this.sparks.update(dt * this.crash.rate);
    this.shipFx.update(dt, this.camera, this.renderer.domElement.height, this.thrustOf);
    this.speed.update(dt, player.v, player.boosting, player.onReserves);
    const warm = this.crashWarm === 1 && !this.crash.on && this.crash.state === 'built';
    if (warm) this.crash.warm(this.camera);
    this.draw();
    if (warm) { this.crash.warmed(); this.crashWarm = 0; }
    this.prepareCrash(dt);
  }

  /** the crash cam: it takes the camera from the moment your ship goes until it respawns */
  private crashView(race: Race, player: Ship, at: { prog: number; x: number; y: number; yaw: number; pitch: number }, dt: number) {
    const c = this.crash, me = this.ships.find(v => v.ship === player); if (!me) return;
    if (player.respawn <= 0 || player.finished || this.opts.crashCam === false) { if (c.on) c.stop(); return; }
    if (c.on) c.update(dt);
    else if (!this.canCrash() || player.respawn < RESPAWN_TIME - 0.5) return; // (switched on half way: next time)
    else {
      headingDir(race.track, at.prog, at.yaw, at.pitch, _f); race.track.upAt(at.prog, _u);
      if (!c.start(race.track, race.time, me.model.group, at.prog, at.x, at.y, _f, _u)) return;
    }
    const k = c.look(this.opts.cameraShake), cam = this.camera;
    cam.position.copy(k.pos); cam.up.copy(k.up); cam.lookAt(k.at); this.setFov(k.fov);
  }
  private clock = 0;

  /**
   * The pre-race intro's camera, `t` seconds in (ui/raceIntro.ts has the timings): a crane across the grid from
   * ahead of it, a cut to a slow turn round your ship (framed off-centre, clear of your pilot's card), then down into
   * the chase view. The chase camera has already been placed this frame (and keeps tracking through the intro), so
   * the last shot blends into it exactly and the race picks up from there with no jump. `chaseAt`: where it looks.
   */
  private introCam(race: Race, player: Ship, t: number, chaseAt: THREE.Vector3) {
    const me = this.ships.find(v => v.ship === player)?.model.group; if (!me) return;
    const tr = race.track, cam = this.camera, pos = _ia, at = _ib, up = _ic;
    const ease = (u: number) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
    let fov: number, w = 0;
    if (t < INTRO.pan) {
      // the whole grid from ahead of it, the camera swinging out to its flank and sinking, the ships nose-on
      let front = -Infinity, back = Infinity;
      for (const s of race.ships) { front = Math.max(front, s.progress); back = Math.min(back, s.progress); }
      const u = t / INTRO.pan, e = u * 0.7 + ease(u) * 0.3, mid = (front + back) / 2;
      const th = 0.45 + e * 0.65, d = 42 + (front - back) * 0.22 - e * 7;
      tr.toWorld(mid + Math.cos(th) * d, -Math.sin(th) * d, 17 - 8 * e, pos);
      tr.toWorld(mid - 4, 0, 0, at); tr.upAt(mid, up);
      fov = 46;
    } else {
      // round your ship from off its starboard bow to its quarter, closing in and rising a little
      const u = (t - INTRO.pan) / (INTRO.orbit + INTRO.swoop), a = 0.5 + u * 1.9, r = 19 - u * 4;
      pos.set(Math.sin(a) * r, 2.5 + u * 2.5, -Math.cos(a) * r).applyQuaternion(me.quaternion).add(me.position);
      up.set(0, 1, 0).applyQuaternion(me.quaternion);
      at.copy(me.position).addScaledVector(up, 0.8);
      // on a wide screen the pilot's card is on the left: aim left of the ship so it sits in the right half
      if (cam.aspect > 1.1) { _id.subVectors(at, pos).cross(up).normalize(); at.addScaledVector(_id, -pos.distanceTo(at) * 0.2); }
      fov = 42;
      w = ease((t - INTRO.pan - INTRO.orbit) / INTRO.swoop);
    }
    _id.copy(cam.position); _ie.copy(cam.up);
    cam.position.lerpVectors(pos, _id, w);
    cam.up.lerpVectors(up, _ie, w).normalize();
    cam.lookAt(at.lerp(chaseAt, w));
    this.setFov(fov + (this.baseFov - fov) * w);
  }
  /**
   * After you cross the line (while the rest of the field comes home, and on behind the results): the camera eases
   * off the chase view and swings slowly round your ship from its quarter to its bow, rising as it goes. Rendering
   * only (your ship is on the autopilot by then); skippable (skipFinishCam) and off with the race intros.
   */
  private finishCam(player: Ship, dt: number, chaseAt: THREE.Vector3) {
    if (!player.finished || this.opts.finishCam === false) { this.outroT = -1; this.outroW = 0; return; }
    const me = this.ships.find(v => v.ship === player)?.model.group; if (!me) return;
    const ease = (u: number) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
    if (this.outroT < 0) this.outroT = 0;
    this.outroT += dt;
    const s = this.outroT, sc = Math.min(s, 11);
    this.outroW = this.outroOff ? Math.max(0, this.outroW - dt * 2.5) : ease((s - 0.6) / 1.6);
    const w = this.outroW; if (w <= 0) return;
    // from off the quarter round to the bow (the exhaust trailing away from the lens), drawing back and up a little
    const cam = this.camera, a = 2.3 - sc * 0.13, r = 21 + sc * 0.6;
    _ia.set(Math.sin(a) * r, 3.5 + sc * 0.35, -Math.cos(a) * r).applyQuaternion(me.quaternion).add(me.position);
    _ic.set(0, 1, 0).applyQuaternion(me.quaternion);
    _ib.copy(me.position).addScaledVector(_ic, 0.9);
    cam.position.lerp(_ia, w);
    cam.up.lerp(_ic, w).normalize();
    cam.lookAt(_ie.copy(chaseAt).lerp(_ib, w));
    this.setFov(this.baseFov + (48 - this.baseFov) * w);
  }
  private outroT = -1; private outroW = 0; private outroOff = false;
  /** back to the chase view from the finish camera; false when it was not running. The first moment over the line
   *  is ignored: a boost button held through the line (pad A is boost and confirm) should not throw the shot away. */
  skipFinishCam(): boolean { if (this.outroT < 1.2 || this.outroOff) return false; this.outroOff = true; return true; }
  private thrustOf = (s: Ship) => this.ships.find(v => v.ship === s)?.thrust ?? 0;

  /**
   * The Veil Heart: each pulse washes the scene violet for a moment, the great pulse shakes it, and once the Heart has
   * woken the light floods violet for the rest of the race.
   */
  private veilHeartLight() {
    const v = this.world?.veil, pal = this.pal;
    if (!v || this.track?.def.theme !== 'veilHeart') return;
    const k = Math.min(1, v.flood * 0.75 + v.burst * 0.25 + v.great * 0.4);
    this.fog.color.lerp(GameView.FLOOD_FOG, k);
    this.hemi.color.setHex(pal.hemiSky).lerp(GameView.FLOOD_SKY, k); this.hemi.intensity = pal.hemiIntensity * (1 + k * 0.6);
    this.key.color.setHex(pal.key).lerp(GameView.FLOOD_KEY, k); this.key.intensity = pal.keyIntensity * (1 + v.great * 0.8);
    this.renderer.toneMappingExposure = 1.05 + v.flood * 0.12 + v.great * 0.35 + v.burst * 0.06;
    if (v.great > this.lastGreat + 0.5 && this.opts.cameraShake) this.shake = Math.min(1.6, this.shake + 1.2);
    this.lastGreat = v.great;
  }

  /** Slow fly-through of the track for menus. */
  renderAttract(dt: number, time: number) {
    if (!this.track) return;
    const tr = this.track; lens.value = 0;
    this.attractS += dt * 70; this.crash.stop(); this.crashLight();
    for (const v of this.ships) v.model.group.visible = false;
    this.world?.update(time, null, null, []);
    tr.toWorld(this.attractS, Math.sin(time * 0.2) * 20, 14 + Math.sin(time * 0.13) * 8, _a);
    tr.toWorld(this.attractS + 90, 0, 0, _b);
    this.camera.position.copy(_a); tr.upAt(this.attractS, this.camera.up); this.camera.lookAt(_b);
    this.setFov(70);
    this.fog.density = this.fogDensity; this.fog.color.copy(this.fogBase);
    this.murk.visible = false; this.stormAmount = this.veilAmount = 0;
    this.veilHeartLight();
    this.updateSkyFx(dt, this.attractS);
    this.sparks.update(dt); this.speed.update(dt, 0, false);
    this.draw();
  }

  private baseFov = 72;
  /** `fov` is tuned for a landscape 16:10 view. On tall or narrow screens (phones held upright, tablets in
   *  portrait) widen the vertical FOV so the horizontal view stays close to what it is on a wide screen. */
  private setFov(fov: number) {
    const a = this.camera.aspect, ref = 1.45;
    let f = fov;
    if (a < ref) f = Math.min(108, 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * ref / a) * 180 / Math.PI);
    if (Math.abs(this.camera.fov - f) > 1e-3) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
  }

  private draw() {
    this.renderer.info.reset();
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  info() { return { ...this.renderer.info.render, ...this.renderer.info.memory }; }

  private gpuCache = '';
  /** the graphics chip drawing the game (for F3) */
  gpu() { return this.gpuCache ||= contextGpu(this.renderer.getContext()); }
}
