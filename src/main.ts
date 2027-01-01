import './ui/styles.css';
import { Track } from './game/track';
import { moodAt } from './data/scoreCues';
import { trackById } from './data/tracks';
import { VEIL_TRANSMISSION } from './data/track10';
import { ABILITY, RESPAWN_TIME, RING_BOOST, Race, SALVAGE_SPEED, TRICK, idleControls, type Bomb, type Controls, type RaceEvent, type Ship } from './game/race';
import { AiPilot } from './game/ai';
import { CoPilot } from './game/copilot';
import { flightHelp } from './core/flightHelp';
import { rivalAt, rivalStatsAt } from './game/difficulty';
import { shipStats, type ShipStats } from './game/stats';
import { fitsTo, fitted, forgePrize, installParts, partStock, prizeFor } from './game/economy';
import { applyAccomplishments } from './game/accomplishments';
import { racerById } from './data/racers';
import { DEMO_TRACKS, isFree, quickRaceOpen, setFree } from './edition';
import { SoloGp } from './game/grandPrix';
import { accomplishmentsFor, RECORDER_ACCOMPLISHMENTS } from './data/accomplishments';
import { PART_MARKS, marksFitted, type Marks, type PartCategory } from './data/parts';
import { deserialize, serialize, QUALITIES, type Quality, type SaveData } from './core/save';
import { PresetAdvice } from './render/autoRes';
import { touchFirst, Input, type CaptureResult, type NavAction } from './core/input';
import type { BindDevice } from './core/bindings';
import { setComfort } from './render/comfort';
import { AudioSys } from './core/audio';
import { createPlatform, ACHIEVEMENTS, TRACK_ACHIEVEMENTS, type Platform } from './platform';
import { leaderboardNames, presenceFor, standingText, toMs, type PresenceState } from './platform/steamText';
import { SHIPS } from './data/ships';
import { CRASH } from './render/crashCam';
import { GameView, INTRO, INTRO_LEN, type AutoPhase, type ScreenPos } from './render/view';
import { RaceIntro } from './ui/raceIntro';
import { Showcase } from './render/showcase';
import { Hud, fmtTime } from './ui/hud';
import { GhostBook, GhostSession, ghostGap, ghostKey, ghostPose, type GhostPose } from './game/ghost';
import { Trainer } from './game/trainer';
import { coachPlan } from './data/coachPlans';
import { debrief } from './data/coachTips';
import { TouchControls } from './ui/touch';
import { MenuHost, h } from './ui/menu';
import { PadKeyboard, type KeyboardOpts } from './ui/padKeyboard';
import { showGpuError, webglAvailable } from './ui/gpuError';
import { Screens, type AppApi, type ResultData, type TrialResultData } from './ui/screens';
import { circuitById, missionById, type MissionDef } from './data/campaign';
import { applyMission, campaignRacer, goalTexts, gridFor, inHull, missionMarks, missionShip, quickGrid } from './game/campaign';
import { captionsFor, endingCaptionsFor, factionById, sceneCaptionsFor } from './data/factions';
import { debriefFor } from './data/mentorScenes';
import { MentorScene } from './render/mentorScene';
import type { Caption } from './data/cutsceneScript';
import { Cutscene, type CutscenePlayer } from './render/cutscene';
import { EngineEar } from './render/engineEar';
import { BeltCutscene } from './render/beltCutscene';
import { GraveyardCutscene } from './render/graveyardCutscene';
import { TitansCutscene } from './render/titansCutscene';
import { JadeheartCutscene } from './render/jadeheartCutscene';
import type { SkyId } from './render/sky';
import { CorvaneCutscene } from './render/corvaneCutscene';
import { HalcyonCutscene } from './render/halcyonCutscene';
import { ChoirCutscene } from './render/choirCutscene';
import { CinderCutscene } from './render/cinderCutscene';
import { ThraskCutscene } from './render/thraskCutscene';
import { EndingCutscene, VeilHeartCutscene } from './render/veilCutscene';
import { sceneFor } from './data/circuitScenes';
import { FIELD_SUPPORT, SEAT_SCENES, fieldCaptionsFor } from './data/storyScenes';
import { CoalitionSeat } from './render/seatCoalition';
import { ThraskSeat } from './render/seatThrask';
import { ChoirSeat } from './render/seatChoir';
import { BeltSeat } from './render/seatBelt';
import { DeepSeat } from './render/seatDeep';
import { ProSeat } from './render/seatPro';
import { FieldSupportScene } from './render/fieldSupport';
import { CutsceneUi } from './ui/cutsceneUi';
import { MpSession } from './net/session';
import { RemoteShips, applyEmp } from './net/remote';
import { FLASH_CHAIN, SEND_HZ, SLOT_COLORS, encodeState, type GpRules, type Move, type NetPlayer, type ServerMsg } from './net/protocol';
import { RACE_SPEEDS } from './core/save';
import type { RacerDef, ShipKind } from './data/racers';

const SIM_DT = 1 / 120;
/** each hull's number in the leaderboard details: the campaign's four in Hangar order, then the newcomers (add at the end only) */
const HULL_NO: ShipKind[] = [...SHIPS.map(s => s.kind), 'bomber', 'junky'];

/** an online player's racer: their pick (in the track's hull if it has a rule), named and coloured for them, with the parts
 *  they have bought in this Grand Prix (a single race is flown stock) */
function netRacer(p: NetPlayer, hull?: ShipKind, marks?: Marks): RacerDef {
  const base = racerById(p.racer), r = hull ? inHull(base, hull) : base;
  return { ...r, name: p.name, nick: p.name.toUpperCase(), color: SLOT_COLORS[p.slot % SLOT_COLORS.length], livery: true, marks };
}

/** the online race in progress: who flies which ship, and the snapshots of everyone else's */
interface MpRace {
  race: number; startAt: number; me: string;
  ships: Map<string, Ship>; ids: Map<Ship, string>;
  remote: RemoteShips; lastSend: number; seq: number; finishSent: boolean;
  /** the room's bots this game flies (as host), and those whose finish has been sent */
  flown: Set<Ship>; botsDone: Set<Ship>;
  /** bots taken over from a host who left, until their first line: we can't say how long that lap took */
  partLap: Set<Ship>;
  /** every bot in the race, whoever flies it */
  bots: Set<Ship>;
  /** a Grand Prix: what flashy flying pays, and how often we have blown up (only the first few count) */
  gp: GpRules | null; blown: number;
}

type Mode = 'menu' | 'race' | 'paused' | 'results' | 'cutscene';

class App implements AppApi {
  save!: SaveData;
  platform: Platform;
  menu: MenuHost;
  private ui = document.getElementById('ui')!;
  private input = new Input();
  private audio = new AudioSys();
  private view!: GameView;
  private track!: Track;
  private trackCache = new Map<string, Track>();
  private hud = new Hud();
  private touch = new TouchControls(this.input, () => this.pause());
  readonly mp = new MpSession(() => this.save);
  private mpRace: MpRace | null = null;
  /** Quick Race's Grand Prix, and whether the race on the track is one of its five */
  readonly solo = new SoloGp();
  private gpRace = false;
  get inGp() { return this.gpRace; }
  /** the race on the track is a Time Trial */
  get inTrial() { return !!this.race && !!this.trainer; }
  /** a Time Trial's coach: it takes notes in every one, and shows itself only in training */
  private trainer: Trainer | null = null;
  setTraining(on: boolean) { this.save.settings.training = on; this.persist(); }
  /** the online race's menu is open (the race goes on, your ship coasts) */
  private mpMenu = false;
  private screens = new Screens(this);
  private stage?: Showcase | null;
  /** the menus' 3D stage (pilots and ships), made the first time a menu asks for it */
  get showcase() { if (this.stage === undefined) this.stage = Showcase.create(this.save.settings.quality !== 'low', id => this.getTrack(id)); return this.stage; }
  private mode: Mode = 'menu';
  private race: Race | null = null;
  /** the campaign mission being flown (null for a quick race) */
  private mission: MissionDef | null = null;
  /** the pre-race intro on screen, and how far into it we are (the race waits on the grid until it ends) */
  private intro: RaceIntro | null = null; private introT = 0;
  /** the campaign opener while it plays, and what to do once it (and the explainer) is over */
  private cutscene: CutscenePlayer | null = null; private afterCutscene: (() => void) | null = null;
  /** set for the rest of a key press whose back has acted: Esc is back and pause in one press (core/input.ts), and one
   * press should do one thing, not end a scene and then the scene after it, or skip the intro and then pause */
  private backActed = false;
  private ear: EngineEar | null = null;
  private csUi = new CutsceneUi(() => this.endCutscene()); private sceneId = '';
  /** the on-screen keyboard for a controller, where Steam's can't come up (ui/padKeyboard.ts) */
  private osk = new PadKeyboard(c => this.audio.ui(c));
  private pilots: AiPilot[] = [];
  private controls: Controls[] = [];
  private playerControls = idleControls();
  /** the player's controls for one step, with a touch player's flight help worked in (game/copilot.ts) */
  private flown = idleControls(); private copilot: CoPilot | null = null;
  private acc = 0;
  private last = performance.now();
  private time = 0;
  /** seconds to the next Steam Rich Presence update */
  private presenceT = 0;
  private lastCount = 4;
  private debug: HTMLElement | null = null;
  /** the player's ram shield is in its last seconds (its warning has played) */
  private shieldLow = false;
  private fps = 60;
  /** a lighter preset to suggest when a race runs slow and AUTO can do no more, and the preset it is counting for */
  private advice = new PresetAdvice(); private adviceFor: Quality | null = null;
  /** every best-lap ghost (a file of its own, not in the save), this race's recording, and whether its ghost is shown */
  private ghosts = new GhostBook(); private ghostRun: GhostSession | null = null; private ghostShown = false;
  private ghostKeyNow = ''; private ghostAtStart: number | null = null; private gp: GhostPose = { p: 0, x: 0, y: 0, yaw: 0, pitch: 0, turn: 0 };
  /** this race is a Time Trial: you alone, against your ghost */
  private trial = false;
  /** laps the player had finished at the last sim step (for the lap-against-the-ghost toast) */
  private lapsSeen = 0;
  private tiltWarned = false;
  private beamOn = new Set<number>(); private lastBoom = 0;

  constructor() {
    this.platform = createPlatform(id => this.announceAchievement(id));
    this.takeEdition(); this.platform.shop?.onChange(() => this.shopChanged());
    this.menu = new MenuHost(this.ui, this.audio);
    this.solo.onSave = () => { this.save.grandPrix.run = this.solo.run; this.persist(); };
    this.solo.onRoom = () => this.screens.redrawGp();
    this.solo.onStart = () => this.nextGpRace();
    this.mp.onStart = m => this.startMpRace(m);
    this.mp.onRaceMsg = m => this.onMpRaceMsg(m);
    this.mp.onResults = m => this.onMpResults(m);
    this.mp.onRoom = () => {
      this.adoptBots();
      if (this.mode !== 'menu') return;
      this.screens.mp.refresh();
    };
    this.mp.onError = msg => { if (this.mpRace && this.mode === 'race') this.hud.toast(msg.toUpperCase(), '#ff8060'); else this.screens.mp.error(msg); };
    this.mp.onClosed = reason => {
      const racing = !!this.mpRace;
      if (racing) this.dropMpRace();
      if (racing || this.screens.mp.showing) this.screens.mp.menu(reason);
    };
  }

  async boot() {
    const loading = h('div', 'loading', 'LOADING THE VEIL…'); this.ui.append(loading);
    const [raw, ghostCopies] = await Promise.all([this.platform.save.load(), this.platform.ghosts.load().catch(() => [] as (string | null)[])]);
    this.save = deserialize(raw);
    this.ghosts = new GhostBook(ghostCopies);
    // first launch on a phone or tablet: start on the light graphics preset
    if (raw === null && this.input.lastDevice === 'touch') {
      this.save.settings.quality = 'low';
      this.save.settings.resolutionScale = Math.min(window.devicePixelRatio || 1, 2) > 1.5 ? 0.8 : 1;
    }
    // first launch on a Steam Deck: full screen, and the light preset for a steady frame rate on battery
    if (raw === null && this.platform.info.deck) { this.save.settings.quality = 'low'; this.save.settings.fullscreen = true; }
    this.hud.el.append(this.touch.el);
    this.hud.addVoice(this.screens.mp.voice.strip); this.ui.append(this.screens.mp.voice.key);
    await new Promise(r => setTimeout(r, 30));
    const s = this.save.settings;
    const canvas = document.getElementById('game') as HTMLCanvasElement;
    // no WebGL (the browser switched 3D off, often after an earlier driver crash): say so and how to fix it, instead of
    // stalling on the loading line
    if (!webglAvailable()) { loading.remove(); showGpuError(document.body, 'unavailable'); return; }
    try {
      this.view = new GameView(canvas, { quality: s.quality, resolutionScale: s.resolutionScale, autoResolution: s.autoResolution, cameraShake: s.cameraShake, finishCam: s.raceIntro, crashCam: s.crashCam, handheld: this.handheld() });
    } catch (e) { loading.remove(); showGpuError(document.body, 'unavailable', String((e as Error)?.message ?? e)); return; }
    // a lost context normally comes back within a second or two (three.js restores it); if it never does, explain
    let lostTimer = 0;
    canvas.addEventListener('webglcontextlost', () => { clearTimeout(lostTimer); lostTimer = window.setTimeout(() => showGpuError(document.body, 'lost'), 6000); });
    canvas.addEventListener('webglcontextrestored', () => clearTimeout(lostTimer));
    this.useTrack(this.save.lastTrack);
    // background battle explosions (Track 03): a rumble, louder when close, quieter in menus
    this.view.onBlast = v => {
      const now = performance.now();
      if (v > 0.04 && now - this.lastBoom > 160) { this.lastBoom = now; this.audio.boom(this.mode === 'race' ? v : v * 0.4); }
    };
    // Ashfall Belt crushers slamming shut nearby
    this.view.onSlam = v => { if (this.mode === 'race') this.audio.clang(v); };
    this.applySettings();
    loading.remove();
    addEventListener('resize', () => this.view.resize());
    // pause when the window loses focus (also covers the Steam overlay)
    addEventListener('blur', () => { if (this.mode === 'race') this.pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.mode === 'race') this.pause(); this.saveGhosts(); }
      if (touchFirst()) this.mp.voice.hide(document.hidden); }); // (a phone put away: nobody should be heard without knowing it)
    addEventListener('blur', () => { this.input.touch.voice = false; this.mp.voice.talkKey(false); }); // (the key's release goes to another window)
    this.platform.steam?.onOverlay(open => { if (open && this.mode === 'race') this.pause(); });
    // the machine going to sleep (a Steam Deck's power button) or locking: the desktop build says so
    this.platform.info.onSuspend?.(() => { if (this.mode === 'race') this.pause(); });
    this.input.onNav(a => this.onNav(a));
    this.platform.info.onBack?.(() => this.phoneBack());
    const onDevice = (d: typeof this.input.lastDevice) => {
      this.menu.setDevice(d);
      document.body.classList.toggle('kbd-hidden', d === 'pad');
      document.body.classList.toggle('touch', d === 'touch');
    };
    this.input.onDeviceChange = d => { onDevice(d); this.updateTiltMode(); }; onDevice(this.input.lastDevice);
    // tilt: show the live tilt on the stick knob; switch tilt mode on as soon as the sensor starts reporting
    this.input.tilt.onUpdate = (sx, sy) => {
      if (!document.body.classList.contains('tilt') && this.wantsTilt()) this.updateTiltMode();
      if (this.input.tilt.enabled && this.mode === 'race') this.touch.showTilt(sx, sy);
    };
    const unlock = () => { this.audio.unlock(); this.audio.setMusic(true); };
    addEventListener('pointerdown', unlock); addEventListener('touchend', unlock); addEventListener('keydown', unlock); addEventListener('gamepadconnected', unlock);
    this.screens.title();
    requestAnimationFrame(t => this.frame(t));
  }

  // ---------------------------------------------------------------- tracks
  getTrack(id: string) {
    let t = this.trackCache.get(id);
    if (!t) { t = new Track(trackById(id)); this.trackCache.set(t.def.id, t); }
    return t;
  }
  /** Switch the world, HUD map and music to a track (no-op if it is already loaded). */
  private useTrack(id: string) {
    const t = this.getTrack(id);
    if (this.track === t) return;
    this.track = t;
    this.view.setTrack(t);
    this.hud.setTrack(t);
    this.audio.setProgression(t.def.music, t.def.tempo);
  }
  private previewTimer = 0; private previewId = '';
  /**
   * Menus: show a track in the background fly-through. It waits until the choice has rested a moment (passing over cards
   * with the pointer or flicking through them builds nothing), then builds the world in the background while the one on
   * screen goes on (render/view.ts prepareTrack) and swaps when it's ready. Built at once, with its sky, shaders and
   * textures, it stopped the menus for a moment: a second or more on some cards. Tracks shown lately are kept built.
   */
  previewTrack(id: string) {
    clearTimeout(this.previewTimer); this.previewId = id;
    const wanted = () => this.mode === 'menu' && this.previewId === id;
    const kept = this.trackCache.get(id);
    if (kept && this.view.hasWorld(kept)) { this.previewTimer = window.setTimeout(() => { if (wanted()) this.useTrack(id); }, 250); return; }
    // (not ready, yet still wanted: a new preset dropped the half-built world, so build it again for the new one)
    const prepare = () => { if (wanted()) void this.view.prepareTrack(this.getTrack(id)).then(ok => { if (!wanted()) return; if (ok) this.useTrack(id); else prepare(); }); };
    this.previewTimer = window.setTimeout(prepare, 700);
  }
  currentTrackId() { return this.track.def.id; }

  /** a phone, a tablet or a Steam Deck: on battery, so automatic resolution stops at the screen's own */
  private handheld() { return !!this.platform.info.deck || touchFirst(); }

  // ---------------------------------------------------------------- AppApi
  persist() { void this.platform.save.save(serialize(this.save)); }
  /** the ghost file, written when a ghost was beaten (at the end of a race, on leaving it, when the window is hidden) */
  private saveGhosts() { if (this.ghosts.dirty) { this.ghosts.dirty = false; void this.platform.ghosts.save(this.ghosts.serialize()); } }
  /** the ghost's lap time on a track at the race speed in Settings (Infinity: none yet) */
  ghostTime(trackId: string) { return this.ghosts.peek(ghostKey(trackId, this.save.settings.raceSpeed || 1)); }
  /** Reset progress: the ghosts go too */
  clearGhosts() { this.ghosts.clear(); this.saveGhosts(); }
  replaceSave(save: SaveData) {
    this.save = save; this.persist(); this.applySettings();
    this.useTrack(save.lastTrack);
  }
  applySettings() {
    const s = this.save.settings;
    if (s.quality !== this.adviceFor) { this.adviceFor = s.quality; this.advice.reset(); }
    this.audio.setVolumes(s.master, s.music, s.sfx);
    this.view.applyOptions({ quality: s.quality, resolutionScale: s.resolutionScale, autoResolution: s.autoResolution, cameraShake: s.cameraShake, finishCam: s.raceIntro, crashCam: s.crashCam, handheld: this.handheld() });
    this.platform.info.setFullscreen(s.fullscreen);
    this.input.tilt.sensitivity = s.tiltSensitivity;
    this.input.bindings = s.bindings; this.hud.setBindings(s.bindings);
    // Accessibility: flashes and signal colours for the renderers, the flash and flicker CSS, and the text size
    setComfort(s.reduceFlashing, s.colourSignals);
    document.body.classList.toggle('calm', s.reduceFlashing);
    document.documentElement.style.setProperty('--ts', String(s.textScale)); this.hud.textScale = s.textScale;
    this.hud.calls = s.cornerCalls;
    this.updateTiltMode();
  }

  // ---------------------------------------------------------------- tilt steering (phones / tablets)
  private wantsTilt() { return this.save.settings.touchSteer === 'tilt' && this.input.lastDevice === 'touch'; }
  private updateTiltMode() {
    const on = this.wantsTilt() && this.input.tilt.available;
    this.input.tilt.enabled = on;
    document.body.classList.toggle('tilt', on);
    if (!on) this.touch.showTilt(0, 0);
  }
  /** Ask for motion access if needed. Must run inside a tap handler (iOS shows its permission prompt then). */
  private ensureTilt(): Promise<boolean> {
    if (this.input.tilt.available) return Promise.resolve(true);
    return this.input.tilt.request().then(ok => {
      this.updateTiltMode();
      if (!ok && !this.tiltWarned) {
        this.tiltWarned = true;
        this.notify('Tilt steering unavailable', 'Using the thumb stick. Motion sensors need permission and an https:// page.');
      }
      return ok;
    });
  }
  captureBinding(dev: BindDevice, done: (r: CaptureResult) => void) { this.input.capture(dev, done); }
  cancelCapture() { this.input.cancelCapture(); }
  showTouchOptions() { return this.input.lastDevice === 'touch' || this.input.tilt.available; }
  resolutionMax() { return this.view.resolutionMax(); }
  setTouchSteer(mode: 'tilt' | 'stick', done: () => void) {
    const s = this.save.settings;
    s.touchSteer = mode;
    const finish = () => { this.applySettings(); this.persist(); done(); };
    if (mode === 'tilt') this.ensureTilt().then(ok => { if (!ok) s.touchSteer = 'stick'; finish(); });
    else finish();
  }
  private notify(title: string, text: string) {
    const el = h('div', 'ach', `<b>${title}</b>${text}`); this.ui.append(el); setTimeout(() => el.remove(), 4200);
  }
  onBought(_cat: PartCategory, tier: number) {
    this.audio.buy();
    this.platform.achievements.unlock('FIRST_PART');
    if (tier === PART_MARKS) this.platform.achievements.unlock('FULL_UPGRADE');
  }

  startGrandPrix(racerId: string) { this.solo.begin(racerId); this.nextGpRace(); }
  nextGpRace() { this.screens.gp.closeShop(); this.startRace(this.solo.me, undefined, true, true); }

  /** `intro`: play the pre-race camera intro first (if it is on in Settings); a restart goes straight to the grid. `gp`: the Grand Prix's next race */
  startRace(racerId: string, missionId?: string, intro = true, gp = false) {
    // a first Quick Race: the How to play card first (the campaign's explainer covers this for campaign pilots)
    if (!missionId && !this.save.campaign.introSeen && !this.save.tips.includes('howto')) {
      this.save.tips.push('howto'); this.persist();
      this.screens.extra.howToPlay(() => this.startRace(racerId, undefined, intro, gp));
      return;
    }
    this.mission = (missionId && missionById(missionId)) || null; this.gpRace = gp;
    if (!this.mission) this.save.lastRacer = racerId;
    // the free part's Quick Race runs on its two tracks (a save from the full game may have left another one picked)
    if (!this.mission && !gp && !quickRaceOpen(this.save.lastTrack)) this.save.lastTrack = DEMO_TRACKS[0];
    this.persist();
    clearTimeout(this.previewTimer); this.previewId = '';
    this.useTrack(this.mission ? circuitById(this.mission.circuit)!.track! : gp ? this.solo.track : this.save.lastTrack); this.view.forRace();
    // background battle explosions (Track 03): a rumble, louder when close, quieter in menus
    this.view.onBlast = v => {
      const now = performance.now();
      if (v > 0.04 && now - this.lastBoom > 160) { this.lastBoom = now; this.audio.boom(this.mode === 'race' ? v : v * 0.4); }
    };
    this.audio.unlock(); this.resetRaceAudio();
    // called from the tap that starts the race, so iOS can show its motion-permission prompt here
    if (this.wantsTilt()) void this.ensureTilt();
    this.input.tilt.calibrate();
    const lapsParam = Number(new URLSearchParams(location.search).get('laps')); // dev/testing shortcut
    const race = new Race(this.track, lapsParam > 0 ? lapsParam : undefined);
    // campaign: you fly your own ship (your colours, your people's perk); the grid is whoever races this circuit
    // a track with a hull rule (Thrask Minor: Iron Haulers only) puts a Quick Race pilot in that hull, in their own colours
    const hull = this.track.def.hull;
    const who = this.mission ? campaignRacer(this.save, missionShip(this.save, this.mission)) : hull ? inHull(racerById(racerId), hull) : racerById(racerId);
    // a Grand Prix: the same eight every race, with the parts each has bought since the first, in a fresh order each time
    const grid = gp ? this.solo.grid(hull) : null;
    // your parts (they show on the hull) and specials work in the campaign only: a Quick Race or Time Trial is flown stock
    const me: RacerDef = this.mission ? { ...who, marks: missionMarks(this.save, this.mission) } : grid?.find(r => r.id === this.solo.me) ?? who;
    // race speed (Settings): every ship's top speed and acceleration scaled alike, so the racing stays fair
    const pace = this.save.settings.raceSpeed || 1;
    const paced = (st: ShipStats): ShipStats => ({ ...st, maxSpeed: st.maxSpeed * pace, accel: st.accel * pace });
    // AI rivals on the grid first, player starts at the back
    // difficulty (Settings): rivals fly a little slower and sloppier on Easy, faster and cleaner on Hard
    const diff = this.save.settings.difficulty;
    // a Time Trial (Quick Race): nobody else on the grid, you start in the middle of the front row
    this.trial = !this.mission && !gp && this.save.quickMode === 'trial';
    const field = grid ?? [...(this.trial ? [] : (this.mission ? gridFor : quickGrid)(this.track.def.id, me.id)), me];
    this.pilots = [];
    let mine!: Ship;
    for (const [i, r] of field.entries()) {
      if (r === me) { mine = race.addShip(me, paced(shipStats(me, this.mission ? this.save : undefined)), true); continue; }
      const rival = rivalAt(r, diff);
      this.pilots.push(new AiPilot(race.addShip(rival, paced(rivalStatsAt(shipStats(rival), diff)), false), 101 + i * 17 + Math.floor(Math.random() * 1000)));
    }
    mine.assist = this.save.settings.steeringAssist;
    if (this.trial) mine.x = 0;
    race.countPasses = gp;
    this.beginRace(race);
    const plan = this.trial ? coachPlan(this.track.def.id, me.id) : null;
    this.trainer = plan && new Trainer(mine, plan, pace);
    // the ghost: every Quick Race and Time Trial lap is recorded (one ghost per track and race speed); it flies with you
    // in Time Trials, or in every Quick Race too (Settings › Ghost); never in the campaign, nor in a Grand Prix's upgraded ships
    this.saveGhosts();
    this.ghostRun = null; this.ghostShown = false; this.ghostAtStart = null; this.lapsSeen = 0;
    if (!this.mission && !gp) {
      this.ghostKeyNow = ghostKey(this.track.def.id, pace);
      const best = this.ghosts.get(this.ghostKeyNow, this.track.length), g = this.save.settings.ghost;
      this.ghostRun = new GhostSession(best, { racer: me.id, ship: me.ship, color: me.color }, this.track.length);
      this.ghostShown = g === 'all' || (g === 'trial' && this.trial);
      this.ghostAtStart = best?.time ?? null;
      if (this.ghostShown && best) this.view.setGhost(best.ship);
    }
    if (intro && this.save.settings.raceIntro) {
      const m = this.mission;
      this.intro = new RaceIntro({ track: this.track.def, laps: race.laps, racers: race.ships.length, me, trial: this.trial, gp: gp ? { race: this.solo.run!.race + 1, races: this.solo.run!.tracks.length } : undefined,
        mission: m, circuit: m ? circuitById(m.circuit) : null, goals: m ? goalTexts(m) : undefined }, this.showcase, () => this.skipIntro());
      this.introT = 0; this.hud.el.style.display = 'none'; this.ui.append(this.intro.el);
    }
  }

  /** skip the intro: straight to the last shot, the camera dropping in behind your ship; a second skip ends it */
  private skipIntro() {
    if (!this.intro) return;
    if (this.introT >= INTRO.pan + INTRO.orbit) this.endIntro(); else { this.introT = INTRO.pan + INTRO.orbit; this.audio.swoosh(); }
  }
  private endIntro() {
    if (!this.intro) return;
    this.intro.remove(); this.intro = null;
    if (this.race) this.hud.el.style.display = '';
  }

  /** put a race on screen: the HUD, the ships, controls, race mode */
  private beginRace(race: Race) {
    this.endIntro(); this.trainer = null; this.view.coachLine = null;
    this.race = race;
    this.controls = race.ships.map(() => idleControls());
    this.copilot = new CoPilot(race.ships.find(s => s.isPlayer)!);
    this.view.setShips(race.ships);
    this.hud.setShips(race.ships);
    this.hud.baseCredits = this.save.credits; this.hud.online = race.net;
    // a Grand Prix: its own credits, and what flashy flying adds to them
    { const f = race.net ? this.mpRace?.gp?.flash : this.gpRace ? this.solo.rules.flash : undefined;
      this.hud.flash = f ? { n: 0, near: f.near, chain: f.chain } : null; if (f) this.hud.baseCredits = (race.net ? this.mp : this.solo).myRow?.money ?? 0; }
    this.hud.trial = this.trial && !race.net;
    this.hud.ghostState = 'off'; this.hud.ghostGap = this.hud.ghostProg = null;
    this.ui.querySelector('.hud')?.remove();
    this.hud.el.style.display = '';
    this.ui.prepend(this.hud.el);
    this.menu.close();
    this.mode = 'race'; this.acc = 0; this.lastCount = 4;
    if (this.wantsTilt()) this.hud.toast('HOLD STEADY · CENTRING TILT', '#ffd04a');
    this.platform.info.racing?.(true);
    // keep the OS from flipping landscape/portrait while the player turns the device (works where supported, e.g. Android fullscreen)
    if (this.wantsTilt()) {
      const o = screen.orientation as ScreenOrientation & { lock?: (t: string) => Promise<void> };
      o?.lock?.(o.type).catch(() => { /* not supported (iOS, desktop) */ });
    }
  }
  // ---------------------------------------------------------------- multiplayer
  /** the server started a race in our room: everyone on the grid in the server's order, GO on the server's clock */
  private startMpRace(m: Extract<ServerMsg, { t: 'start' }>) {
    const me = this.mp.me;
    if (!m.grid.includes(me)) return;
    if (this.mode === 'cutscene') this.endCutscene();
    this.mission = null; this.trial = false; this.gpRace = false; this.ghostRun = null; this.ghostShown = false;
    clearTimeout(this.previewTimer); this.previewId = '';
    this.useTrack(m.track); this.view.forRace();
    this.audio.unlock(); this.resetRaceAudio();
    if (this.wantsTilt()) void this.ensureTilt();
    this.input.tilt.calibrate();
    const lapsParam = Number(new URLSearchParams(location.search).get('laps')); // dev/testing shortcut (every player must use the same)
    const race = new Race(this.track, lapsParam > 0 ? lapsParam : undefined);
    race.net = true;
    // online, every ship flies stock at the standard race speed, so nobody's garage decides the race; in a Grand Prix,
    // with the parts bought between its races, which everyone's game gets from the server
    const gp = m.room.gp, marks = new Map((gp?.table ?? []).map(r => [r.id, r.marks]));
    const pace = RACE_SPEEDS[1].value, hull = this.track.def.hull;
    const paced = (st: ShipStats): ShipStats => ({ ...st, maxSpeed: st.maxSpeed * pace, accel: st.accel * pace });
    // bots: the host's game flies them, at the skill the host picked; everyone else draws them like players
    const host = m.room.host === me, level = m.room.botLevel ?? 'normal';
    const ships = new Map<string, Ship>(), ids = new Map<Ship, string>(), flown = new Set<Ship>(), bots = new Set<Ship>();
    let people = 0;
    for (const id of m.grid) {
      const p = m.room.players.find(x => x.id === id); if (!p) continue;
      let sh: Ship;
      const flies = netRacer(p, hull, marks.get(id));
      if (p.bot) {
        const racer = rivalAt(flies, level);
        sh = race.addShip(racer, paced(rivalStatsAt(shipStats(racer), level)), false);
        if (host) flown.add(sh); else sh.remote = true;
        bots.add(sh);
      } else {
        sh = race.addShip(flies, paced(shipStats(flies)), id === me);
        if (id === me) sh.assist = this.save.settings.steeringAssist; else sh.remote = true;
        people++;
      }
      ships.set(id, sh); ids.set(sh, id);
    }
    race.countdown = Math.max(0, (m.startAt - this.mp.net.serverNow()) / 1000);
    this.pilots = [...flown].map((sh, i) => this.botPilot(sh, i));
    this.mpRace = { race: m.race, startAt: m.startAt, me, ships, ids, remote: new RemoteShips(), lastSend: 0, seq: 0, finishSent: false, flown, botsDone: new Set(), partLap: new Set(), bots, gp: gp?.race ? this.mp.rules : null, blown: 0 };
    race.countPasses = !!this.mpRace.gp;
    this.mpMenu = false;
    this.screens.mp.showing = null;
    this.beginRace(race);
    const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 'S'}`;
    this.hud.toast(gp?.race ? `GRAND PRIX · RACE ${gp.race} OF ${gp.races}` : `ONLINE · ${n(people, 'PLAYER')}${bots.size ? ` · ${n(bots.size, 'BOT')}` : ''}`, gp?.race ? '#ffd04a' : '#3ff0ff');
  }

  /** a bot's brain: the single-player AI, without the rubber band (online there is no one player to keep close to) */
  private botPilot(sh: Ship, i: number) {
    const p = new AiPilot(sh, 211 + i * 31 + Math.floor(Math.random() * 1000));
    p.band = false;
    return p;
  }

  /** the host left mid-race and the server made us host: our game flies the room's bots from here on */
  private adoptBots() {
    const mr = this.mpRace, race = this.race, room = this.mp.room;
    if (!mr || !race || !room || room.host !== mr.me || race.phase === 'done') return;
    let n = 0;
    for (const [sh, id] of mr.ids) {
      if (!sh.remote || sh.gone || !room.players.some(p => p.id === id && p.bot)) continue;
      race.adopt(sh);
      mr.remote.forget(id); mr.flown.add(sh); mr.partLap.add(sh);
      if (sh.finished) mr.botsDone.add(sh);
      this.pilots.push(this.botPilot(sh, this.pilots.length));
      n++;
    }
    if (n && this.mode === 'race') this.hud.toast(`YOU'RE HOST NOW · FLYING ${n} BOT${n === 1 ? '' : 'S'}`, '#9ffcff');
  }

  /**
   * Grand Prix: a flashy move by our ship, or one the AI flies here: the server pays for it online, else this.solo (`by`:
   * who wrecked them). For our own, the credits show on the HUD; returns them as they read in a toast ('' outside a Grand Prix).
   */
  private flash(sh: Ship, k: Move, by?: Ship): string {
    const mr = this.mpRace, gp = mr ? mr.gp : this.gpRace ? this.solo.rules : null;
    if (!gp?.flash[k] || sh.remote || sh.finished || this.race?.phase !== 'racing') return ''; // (an older server doesn't pay for tricks)
    if (!mr) {
      if (by && by !== sh && this.solo.move(by.racer.id, 'wreck') && by.isPlayer) this.wrecked(by, sh, this.flashPaid('wreck', gp));
      return this.solo.move(sh.racer.id, k) && sh.isPlayer ? this.flashPaid(k, gp) : '';
    }
    if (k !== 'wreck') this.mp.net.send({ t: 'flash', race: mr.race, k, ...(by && !by.gone ? { by: mr.ids.get(by) } : {}), ...(mr.flown.has(sh) ? { as: mr.ids.get(sh) } : {}) });
    if (!sh.isPlayer || (k === 'blown' && ++mr.blown > gp.flashMax.blown)) return '';
    return this.flashPaid(k, gp);
  }
  private flashPaid(k: Move, gp: GpRules) { if (this.hud.flash) this.hud.flash.n += gp.flash[k]; return `  +${gp.flash[k].toLocaleString()}₡`; }
  /** a Grand Prix online: a lap by our ship, or a bot we fly, for the race's fastest (`part`: a bot we took over in the middle of it) */
  private sendLap(sh: Ship, time: number) {
    const mr = this.mpRace; if (!mr?.gp?.lapPoints || sh.remote) return;
    this.mp.net.send({ t: 'lap', race: mr.race, time, ...(mr.partLap.delete(sh) ? { part: true } : {}), ...(mr.flown.has(sh) ? { as: mr.ids.get(sh) } : {}) });
  }
  /** a rival blew up, and it was our doing */
  private wrecked(me: Ship, who: Ship, pts: string) { if (this.mode === 'race') this.hud.toast(`WRECKED ${who.racer.nick}${pts}`, me.racer.color); this.buzz(0.4, 0.5, 220); }

  private onMpRaceMsg(m: Extract<ServerMsg, { t: 'states' | 'fx' | 'flash' | 'finished' | 'left' }>) {
    const mr = this.mpRace, race = this.race; if (!mr || !race) return;
    switch (m.t) {
      case 'states':
        if (m.race !== mr.race) return;
        // our own ship, and bots we fly, are simulated here
        for (const s of m.p) if (s.id !== mr.me && mr.ships.get(s.id)?.remote !== false) mr.remote.push(s.id, m.s, s);
        break;
      case 'fx': {
        const from = mr.ships.get(m.from);
        if (m.kind === 'emp' && from?.remote) from.spendCharge(); // (an EMP has no effect time to see it by)
        // a bomb rolled out of another player's ship: it hangs in our race too, and takes the ships we fly
        if (m.kind === 'bomb') { if (from && race.phase === 'racing') race.dropBomb(from, m.a, m.b, m.c ?? 0); break; }
        // our bomb caught someone: their game says so
        if (m.kind === 'bombhit') {
          const p = mr.ships.get(mr.me);
          if (!m.to && from && p) { p.abilityHits++; if (this.mode === 'race') this.hud.toast(`BOMBED ${from.racer.nick}`, p.racer.color); this.buzz(0.25, 0.4, 160); }
          break;
        }
        // another player's EMP caught a bot we fly
        if (m.to) { const bot = mr.ships.get(m.to); if (m.kind === 'emp' && bot && mr.flown.has(bot)) applyEmp(bot); break; }
        const player = mr.ships.get(mr.me);
        if (m.kind === 'emp' && player && applyEmp(player)) { this.audio.jammed(); this.hud.toast(`JAMMED BY ${from?.racer.nick ?? 'A RIVAL'}`, '#6ad8ff'); this.buzz(0.4, 0.4, 200); }
        break;
      }
      case 'flash': {
        const p = mr.ships.get(mr.me), who = mr.ships.get(m.who);
        if (m.race === mr.race && p && who) this.wrecked(p, who, this.flash(p, m.k));
        break;
      }
      case 'finished': {
        const sh = mr.ships.get(m.id);
        if (sh && sh.remote && !sh.finished) {
          sh.finished = true; sh.finishTime = m.time; race.updateOrder();
          if (this.mode === 'race') this.hud.toast(`${sh.racer.nick} FINISHED · P${m.place}`, sh.racer.color);
        }
        break;
      }
      case 'left': {
        const sh = mr.ships.get(m.id);
        if (sh && sh.remote && !sh.gone) {
          sh.gone = true; sh.respawn = 1e9; mr.remote.forget(m.id); race.updateOrder();
          if (this.mode === 'race') this.hud.toast(`${sh.racer.nick} LEFT THE RACE`, '#9aa4b8');
        }
        break;
      }
    }
  }

  /** the server called the race: the results screen, then back to the lobby */
  private onMpResults(m: Extract<ServerMsg, { t: 'results' }>) {
    const mr = this.mpRace, race = this.race;
    const mine = m.results.find(r => r.id === this.mp.me);
    if (mine) {
      // a win counts when there was another player to beat (beating only bots is a race, not a win)
      const n = this.save.net; n.races++; if (mine.place === 1 && m.results.some(r => !r.bot && r.id !== mine.id)) n.wins++;
      // so does a Grand Prix: the most points in one with another player in it
      if (m.gp?.final) { n.gps++; if (m.gp.table[0]?.id === mine.id && m.gp.table.some(r => !r.bot && r.id !== mine.id)) n.gpWins++; }
      this.persist();
    }
    const show = () => { this.mode = 'results'; this.hud.el.style.display = 'none'; this.screens.mp.results(m, () => this.backToLobby()); };
    if (!mr || !race || mr.race !== m.race) { if (this.mode === 'menu') show(); return; }
    race.phase = 'done'; this.mode = 'results'; this.mpMenu = false; this.touch.release(); this.menu.close();
    if (mine) this.audio.finish(mine.place === 1 && m.results.length > 1);
    setTimeout(() => { if (this.race === race) show(); }, 2200);
  }

  /** back from an online race's results to the room: its lobby, or between two races of a Grand Prix the shop */
  private backToLobby() { this.dropMpRace(); this.screens.mp.room(); }

  /** clear an online race away (results seen, left, or the connection dropped) */
  private dropMpRace() { this.mpRace = null; this.mpMenu = false; this.clearRace(); }
  /** off the track, to a menu of whoever asks */
  private clearRace() {
    this.gpRace = false;
    screen.orientation?.unlock?.(); this.platform.info.racing?.(false); this.resetRaceAudio();
    this.race = null; this.hud.el.remove(); this.mode = 'menu'; this.audio.engine(0, false, false);
  }

  /** tell other players' games about a bomb: one just dropped (`at`: where), or one that caught `ship` (ours, or a bot we fly) */
  private sendFx(kind: 'bomb' | 'bombhit', to: Ship[], ship: Ship, at?: Bomb) {
    const mr = this.mpRace!, ids = to.filter(s => s.remote && !s.gone && !mr.bots.has(s)).map(s => mr.ids.get(s)!);
    if (!ids.length || (ship.remote && !mr.flown.has(ship))) return;
    const r = (v: number) => Math.round(v * 10) / 10;
    this.mp.net.send({ t: 'fx', kind, to: ids, ...(at ? { a: r(at.progress), b: r(at.x), c: r(at.y) } : {}), ...(mr.flown.has(ship) ? { as: mr.ids.get(ship) } : {}) });
  }

  /** send our ship (and the bots we fly) to the others, SEND_HZ a second, and say when one crosses the line */
  private mpSend(player: Ship) {
    const mr = this.mpRace!; const now = performance.now();
    if (player.finished && !mr.finishSent) { mr.finishSent = true; this.mp.net.send({ t: 'finish', race: mr.race, time: player.finishTime }); }
    for (const sh of mr.flown) if (sh.finished && !mr.botsDone.has(sh)) { mr.botsDone.add(sh); this.mp.net.send({ t: 'finish', race: mr.race, time: sh.finishTime, as: mr.ids.get(sh) }); }
    if (now - mr.lastSend < 1000 / SEND_HZ - 2) return;
    mr.lastSend = now;
    const bots = [...mr.flown].filter(sh => !sh.gone).map(sh => ({ id: mr.ids.get(sh), d: encodeState(sh) }));
    this.mp.net.send({ t: 'state', race: mr.race, k: ++mr.seq, d: encodeState(player), ...(bots.length ? { bots } : {}) });
  }

  resume() { if (!this.race) return; this.menu.close(); this.input.tilt.calibrate();
    if (this.mpRace) { this.mpMenu = false; this.mode = this.race.phase === 'done' ? 'results' : 'race'; return; }
    this.mode = this.race.phase === 'done' ? 'results' : 'race'; this.last = performance.now(); }
  restart() { const id = this.race?.ships.find(s => s.isPlayer)?.racer.id ?? this.save.lastRacer; this.startRace(id, this.mission?.id, false, this.gpRace); }
  /** controller rumble / phone buzz, if Vibration is on in Settings */
  private buzz(strong: number, weak: number, ms: number) {
    if (!this.save.settings.vibration || this.mode !== 'race') return;
    const now = performance.now();
    if (now < this.buzzUntil && strong + weak <= this.buzzLevel) return; // a stronger one is still running (bumps repeat every step)
    this.buzzUntil = now + ms; this.buzzLevel = strong + weak;
    this.input.rumble(strong, weak, ms);
  }
  private buzzUntil = 0; private buzzLevel = 0;
  cue(sound: 'buy' | 'locked' | 'champion') { if (sound === 'buy') this.audio.buy(); else if (sound === 'champion') this.audio.mission(); else this.audio.miss(); }
  /** Campaign opener: the Battle of Lyra's Veil cut-scene, then the explainer cards, then `done`. */
  playIntro(done: () => void) {
    const { sky, env } = this.view.backdrop(0);
    this.runScene('intro', new Cutscene(this.view.sceneGlow, sky, env, this.view.quality), captionsFor(this.save.campaign.faction),
      () => this.screens.campaign.explainer(() => { this.save.campaign.introSeen = true; this.persist(); done(); }), this.teller());
  }
  /** A circuit's cut-scene (see data/circuitScenes.ts), then `done`; straight to `done` for a circuit without one. */
  playCircuitScene(circuit: string, done: () => void) {
    if (!sceneFor(circuit)) { done(); return; }
    // each circuit's own sky: the circuit number less one (c1 the Veil Graveyard's nebula ... c10 the Veil Heart)
    const { sky, env } = this.view.backdrop((Number(circuit.slice(1)) - 1) as SkyId);
    const q = this.view.quality, glow = this.view.sceneGlow;
    const cs = circuit === 'c1' ? new GraveyardCutscene(glow, sky, env, q) : circuit === 'c2' ? new TitansCutscene(glow, sky, env, q) : circuit === 'c3' ? new JadeheartCutscene(glow, sky, env, q) :
      circuit === 'c10' ? new VeilHeartCutscene(glow, sky, env, q) : circuit === 'c9' ? new HalcyonCutscene(glow, sky, env, q) : circuit === 'c8' ? new ChoirCutscene(glow, sky, env, q) : circuit === 'c7' ? new CinderCutscene(glow, sky, env, q) : circuit === 'c6' ? new ThraskCutscene(glow, sky, env, q) : circuit === 'c5' ? new CorvaneCutscene(glow, sky, env, q) : new BeltCutscene(glow, sky, env, q);
    const seen = this.save.campaign.scenes;
    this.runScene(circuit, cs, sceneCaptionsFor(circuit, this.save.campaign.faction), () => {
      if (!seen.includes(circuit)) { seen.push(circuit); this.persist(); }
      done();
    }, this.teller());
  }
  /**
   * The end of the story, after winning the final at the Veil Heart (and replayable from its circuit screen): your own
   * ship, in your colours, flies out alone through the formation from the opening.
   */
  playEnding(done: () => void) {
    const { sky, env } = this.view.backdrop(0);
    const kind = this.save.campaign.ship, me = campaignRacer(this.save, kind);
    const cs = new EndingCutscene(this.view.sceneGlow, sky, env, this.view.quality, kind, me.color, this.save.campaign.faction);
    this.runScene('ending', cs, endingCaptionsFor(this.save.campaign.faction), () => {
      const seen = this.save.campaign.scenes;
      if (!seen.includes('ending')) { seen.push('ending'); this.persist(); }
      this.screens.extra.credits(done, true);
    }, this.teller());
  }
  /**
   * The Seats: the minute the war began, from inside your own people's ship (data/storyScenes.ts). Only your people's;
   * straight to `done` before you have one.
   */
  playSeat(done: () => void) {
    const f = this.save.campaign.faction; if (!f) { done(); return; }
    const { sky, env } = this.view.backdrop(f === 'belt' || f === 'deep' ? 3 : f === 'pro' ? 4 : 0);
    const q = this.view.quality, glow = this.view.sceneGlow, seat = SEAT_SCENES[f];
    const cs = f === 'coalition' ? new CoalitionSeat(glow, sky, env, q) : f === 'thrask' ? new ThraskSeat(glow, sky, env, q) : f === 'choir' ? new ChoirSeat(glow, sky, env, q)
      : f === 'deep' ? new DeepSeat(glow, sky, env, q) : f === 'pro' ? new ProSeat(glow, sky, env, q) : new BeltSeat(glow, sky, env, q);
    this.runScene(`seat:${f}`, cs, seat.captions, () => { this.markSeen(seat.id); done(); });
  }
  /** "Field Support, 02:10": Halcyon at work four hours before the talks (once circuit 7 is claimed). */
  playFieldSupport(done: () => void) {
    const { sky, env } = this.view.backdrop(0);
    this.runScene('field', new FieldSupportScene(this.view.sceneGlow, sky, env, this.view.quality), fieldCaptionsFor(this.save.campaign.faction),
      () => { this.markSeen(FIELD_SUPPORT.id); done(); }, this.teller());
  }
  /**
   * Your mentor's debrief after claiming `circuit` (1 to 9), in their own place (data/mentorScenes.ts,
   * render/mentorScene.ts); straight to `done` without a people.
   */
  playDebrief(circuit: string, done: () => void) {
    const f = this.save.campaign.faction, d = f ? debriefFor(f, circuit) : undefined;
    if (!f || !d) { done(); return; }
    const { sky, env } = this.view.backdrop(f === 'coalition' || f === 'pro' ? 4 : f === 'thrask' ? 5 : f === 'choir' ? 7 : 3);
    const cs = new MentorScene(this.view.sceneGlow, sky, env, this.view.quality, f, Number(circuit.slice(1)), d.captions, d.length);
    this.runScene('debrief', cs, d.captions, () => { this.markSeen(d.id); done(); }, this.teller());
  }
  /** who tells the story: your people's mentor (nobody before you have a people) */
  private teller() {
    const f = factionById(this.save.campaign.faction), m = f && racerById(f.mentor);
    return m ? { name: m.name, color: m.color } : undefined;
  }
  private markSeen(id: string) { const seen = this.save.campaign.scenes; if (!seen.includes(id)) { seen.push(id); this.persist(); } }
  private runScene(id: string, cs: CutscenePlayer, caps: Caption[], after: () => void, teller?: { name: string; color: string }) {
    this.menu.close(); clearTimeout(this.previewTimer);
    this.audio.unlock();
    cs.onBlast = (v, big, flash) => {
      const now = performance.now();
      this.view.sceneHit(big ? 0.9 : v * 0.55);
      if (big) { this.csUi.flash(flash); this.audio.explode(); }
      if (v > 0.03 && now - this.lastBoom > 120) { this.lastBoom = now; this.audio.boom(v); }
    };
    cs.onClang = v => this.audio.clang(v);
    cs.onNote = n => { if (n === 'node') this.audio.hush(4); if (n === 'pulse') this.audio.heartPulse(0.8); else if (n === 'great') this.audio.greatPulse(); else this.audio.note(n); };
    this.cutscene = cs; this.sceneId = id; this.mode = 'cutscene'; this.audio.score(moodAt(id, 0));
    this.csUi.onTitle = c => { this.audio.title(c.kind, c.rows?.length); if (c.kind === 'log') this.audio.hush(4); };
    this.ear = new EngineEar(cs.scene); this.audio.ambience(cs.ambience ?? 'space');
    this.view.startScene();
    this.csUi.show(this.ui, caps, cs.length, teller, this.view.quality === 'low');
    this.afterCutscene = after;
  }
  private endCutscene() {
    if (!this.cutscene) return;
    this.cutscene.dispose(); this.cutscene = null; this.ear = null;
    this.audio.score(null); this.audio.ambience(null); this.audio.flyby({ level: 0, pan: 0, rate: 1 }, { level: 0, pan: 0, rate: 1 });
    this.csUi.hide(); this.view.endScene(); this.mode = 'menu';
    const next = this.afterCutscene; this.afterCutscene = null; next?.();
  }
  quitToMenu() { this.saveGhosts(); this.ghostRun = null; this.view.setGhost(null); if (this.mpRace) this.mp.leave(); this.dropMpRace(); this.screens.title(); }

  private pause() {
    if (this.mode !== 'race') return;
    this.endIntro(); // pausing during the intro: the race is on the grid behind the menu, ready for the countdown
    this.touch.release();
    // online: nobody else stops, so neither does the race; your ship coasts while the menu is open
    if (this.mpRace) {
      if (this.mpMenu) return;
      this.mpMenu = true;
      this.screens.mp.raceMenu(() => this.resume(), () => { this.mp.leave(); this.dropMpRace(); this.screens.mp.menu(); });
      return;
    } this.mode = 'paused'; this.audio.engine(0, false, false); this.screens.pause(); }

  private onNav(a: NavAction) {
    if (a === 'debug') { this.toggleDebug(); return; }
    if (this.osk.open && this.osk.nav(a)) { this.acted(a); return; }
    if (a === 'pause' && this.backActed) return;
    if (this.mode === 'cutscene') { if (a === 'confirm' || a === 'back' || a === 'pause') { this.acted(a); this.csUi.press(); } return; }
    if (this.menu.active && (this.mode !== 'race' || this.mpMenu)) { this.acted(a); this.menu.nav(a); return; }
    if (this.mode === 'race' && this.intro) { if (a === 'confirm' || a === 'back' || a === 'pause') { this.acted(a); this.skipIntro(); } return; }
    // over the line: confirm or back drops the finish camera straight back to the chase view
    if (this.mode === 'race' && (a === 'confirm' || a === 'back') && this.race?.ships.find(s => s.isPlayer)?.finished) { this.acted(a); this.view.skipFinishCam(); return; }
    if (this.mode === 'race' && (a === 'pause')) this.pause();
  }
  /** the phone's back button: the pause button in a race, out of the app on the title screen, a screen back elsewhere */
  private phoneBack() {
    const flying = this.mode === 'race' && !this.intro && !this.mpMenu && !this.race?.ships.find(s => s.isPlayer)?.finished;
    if (flying) this.pause();
    else if (this.mode === 'menu' && this.menu.onTitle) this.platform.info.leave?.();
    else this.onNav('back');
  }
  /**
   * A text box was selected (the multiplayer name or room code). With a keyboard the cursor goes in it; on a touch screen
   * the system keyboard comes up. With a controller, Steam's floating keyboard where it can come up (a Steam Deck, Big
   * Picture), else the game's own; `done` runs when the game's own is closed.
   */
  textEntry(input: HTMLInputElement, opts: KeyboardOpts, done: () => void) {
    if (this.input.lastDevice !== 'pad') { input.focus(); input.select(); return; }
    const r = input.getBoundingClientRect(), k = devicePixelRatio || 1;
    input.focus();
    if (this.platform.steam?.showKeyboard({ x: r.left * k, y: r.top * k, w: r.width * k, h: r.height * k })) { input.dataset.osk = 'steam'; return; }
    input.blur();
    // on the screen the box is on, so it goes when that screen does
    this.osk.show(input.closest<HTMLElement>('.screen') ?? this.ui, input, opts, done);
  }
  /** a back that did something: the pause the same key sends straight after it is let go (see backActed) */
  private acted(a: NavAction) { if (a !== 'back' || this.backActed) return; this.backActed = true; queueMicrotask(() => { this.backActed = false; }); }

  private announceAchievement(id: string) { const a = ACHIEVEMENTS[id]; if (a) this.announce(`🏆 ${a.name}`, a.text); }
  private announce(title: string, text: string) { const el = h('div', 'ach', `<b>${title}</b>${text}`); this.ui.append(el); setTimeout(() => el.remove(), 4200); }

  /** what there is to play: everything, or in the phone app until the full game is bought (and in the demo) the free part */
  private takeEdition() {
    const { shop } = this.platform; setFree(!!shop && !shop.state().owned);
    this.solo.setTracks(isFree() ? DEMO_TRACKS : undefined);
  }
  /** The phone app's shop has news: a price, a purchase, a refund. Bought: everything opens at once, wherever the player is. */
  private shopChanged() {
    const was = isFree(); this.takeEdition();
    const bought = was && !isFree(); if (bought) this.cue('champion');
    if (this.screens.extra.redrawShop()) return;
    if (this.menu.onTitle && was !== isFree()) this.screens.title();
    if (bought) this.announce('FULL GAME UNLOCKED', 'Every circuit, track and ship is open.');
  }

  /** A lighter preset to suggest: the game has run slow on this one and AUTO resolution can't make up the difference
   *  (render/autoRes.ts). Null when there's nothing to say: not yet, already on Low, AUTO off, or the player chose to keep
   *  this preset. */
  presetAdvice(): { from: Quality; to: Quality; fps: number } | null {
    const s = this.save.settings, i = QUALITIES.indexOf(s.quality);
    if (!this.advice.due || i <= 0 || !s.autoResolution || this.save.tips.includes(`preset-${s.quality}`)) return null;
    return { from: s.quality, to: QUALITIES[i - 1], fps: Math.max(5, Math.round(this.advice.fps / 5) * 5) };
  }
  /** take the advice (the lighter preset) or keep this preset (never suggested again for it) */
  answerPreset(take: boolean) {
    const a = this.presetAdvice(); if (!a) return;
    if (take) this.save.settings.quality = a.to; else this.save.tips.push(`preset-${a.from}`);
    this.applySettings(); this.persist();
  }
  /** the note in the race, once, when the advice falls due; the choice itself is on the pause menu */
  private notePreset() {
    const a = this.presetAdvice(); if (!a) return;
    const el = h('div', 'ach gfx', `<b>Running slow on ${a.from.toUpperCase()}</b>About ${a.fps} fps · pause to switch to ${a.to.toUpperCase()}`);
    this.ui.append(el); setTimeout(() => el.remove(), 7000);
  }

  /** which of AUTO's resolutions this frame belongs to (render/view.ts AutoPhase) */
  private autoPhase(): AutoPhase {
    const race = this.race;
    if (this.mode === 'cutscene') return 'scene';
    if (!race || (this.mode !== 'race' && this.mode !== 'paused' && this.mode !== 'results')) return 'menu';
    if (this.mode !== 'race' || race.phase === 'done' || race.ships.find(s => s.isPlayer)?.finished) return 'hold';
    if (this.view.crashing) return 'hold'; // (the crash cam: three seconds of another picture, no guide to how fast a race draws)
    return this.intro || race.phase === 'countdown' ? 'start' : 'race';
  }

  get debugShown() { return !!this.debug; }
  toggleDebug() {
    if (this.debug) { this.debug.remove(); this.debug = null; return; }
    this.debug = h('div', 'debug'); this.ui.append(this.debug);
  }

  /** a touch player's flight help right now (Settings › Flight help); nothing for anyone else */
  private flightHelp() { return flightHelp(this.save.settings.flightHelp, this.input.lastDevice, this.platform.info.kind); }
  /** the player's controls for this step: theirs, untouched, unless they fly by touch with flight help on */
  private withHelp(race: Race, pull: number): Controls {
    if (!pull || !this.copilot) return this.playerControls;
    const c = Object.assign(this.flown, this.playerControls);
    [c.steerX, c.steerY] = this.copilot.steer(race, SIM_DT, c.steerX, c.steerY, pull);
    return c;
  }

  // ---------------------------------------------------------------- loop
  private frame(now: number) {
    requestAnimationFrame(t => this.frame(t));
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; this.time += dt;
    this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05;
    this.input.poll(dt);
    this.input.inRace = this.mode === 'race';
    this.talking();
    this.audio.updateMusic();
    const race = this.race;
    this.view.frameStart(now, this.autoPhase());
    if (race && (this.mode === 'race' || this.mode === 'results')) {
      const player = race.ships.find(s => s.isPlayer)!;
      this.input.raceControls(this.save.settings.invertY, this.playerControls);
      // the intro: the race waits on the grid (no steps, the countdown held) while the camera does its turn
      const intro = this.mode === 'race' ? this.intro : null;
      if (intro) {
        const was = this.introT; this.introT += dt; this.acc = 0;
        if (was < INTRO.pan + INTRO.orbit && this.introT >= INTRO.pan + INTRO.orbit) this.audio.swoosh();
        if (this.introT >= INTRO_LEN) this.endIntro();
      } else this.acc += dt;
      const mr = this.mpRace;
      // online: the countdown runs to the server's GO; other ships are drawn a little behind the live clock (more when polling)
      if (mr && race.phase === 'countdown') race.countdown = Math.max(0, (mr.startAt - this.mp.net.serverNow()) / 1000);
      const netT = mr ? this.mp.net.serverNow() - this.mp.net.interpDelay : 0;
      if (this.acc >= SIM_DT) this.input.perkTap = this.input.reserveTap = false; // this frame's steps see the press
      const help = this.flightHelp(); player.gateSlack = help.slack;
      while (this.acc >= SIM_DT) {
        this.acc -= SIM_DT;
        this.view.snapshot();
        if (mr) for (const [sh, id] of mr.ids) if (sh.remote && !sh.gone) mr.remote.apply(sh, id, netT - this.acc * 1000);
        for (const p of this.pilots) this.controls[p.ship.id] = p.update(race, SIM_DT);
        this.controls[player.id] = this.mode === 'race' && !this.mpMenu ? this.withHelp(race, help.pull) : idleControls();
        race.step(SIM_DT, this.controls);
        if (this.ghostRun && !mr) this.stepGhost(race, player);
        const events = race.drainEvents(); this.trainer?.note(events, race);
        this.handleEvents(events, race);
      }
      this.coach(race, dt, !!intro);
      if (mr && race.phase !== 'done') this.mpSend(player);
      if (race.phase === 'countdown') {
        const n = Math.ceil(race.countdown);
        // re-centre tilt on every count so the neutral pose is how the player holds the device at GO
        if (n !== this.lastCount && n <= 3) { this.lastCount = n; this.audio.countdown(false); this.input.tilt.calibrate(); }
      }
      this.audio.engine(player.v, player.boosting, this.mode === 'race' && player.respawn <= 0, player.onReserves);
      if (this.mode === 'race') { this.beamSounds(race, player); this.heartSounds(race, player); }
      if (!mr) this.placeGhost(race, player, intro ? 1 : this.acc / SIM_DT);
      this.view.renderRace(race, player, intro ? 1 : this.acc / SIM_DT, dt, this.time, this.intro ? this.introT : undefined);
      if (this.mode === 'race') this.wreckSounds(race, player);
      this.intro?.update(this.introT, dt);
      this.hud.crashing = this.view.crashing;
      this.hud.update(race, player, dt);
      this.hud.updateMarkers(race, player, this.project);
      // your ram shield is about to drop: heard and felt once
      const low = player.ramming && player.abilityT <= ABILITY.ramCharge.warn;
      if (low && !this.shieldLow && this.mode === 'race') { this.audio.shieldLow(); this.buzz(0.15, 0.35, 120); }
      this.shieldLow = low;
      if (player.abilityT > 0) this.touch.setAbility(player.racer.abilityShort, 'active', player.charges);
      else if (player.charges > 0) this.touch.setAbility(player.racer.abilityShort, 'ready', player.charges);
      else this.touch.setAbility(player.racer.abilityShort, 'used', 0, Math.ceil(player.cooldownLeft), 1 - player.cooldown / player.cooldownFull);
      // a race that runs slow with nothing left for AUTO to do: a note that a lighter preset is on the pause menu
      if (this.mode === 'race' && !intro && !mr && race.phase === 'racing' && this.advice.update(dt, this.view.struggling())) this.notePreset();
      if (race.phase === 'done' && this.mode === 'race' && !mr) this.finishRace(race);
    } else if (this.mode === 'cutscene' && this.cutscene) {
      const cs = this.cutscene; cs.update(dt, this.view.viewHeight);
      this.csUi.update(cs.time, cs.dip?.(cs.time) ?? 0); this.audio.score(moodAt(this.sceneId, cs.time));
      this.view.renderScene(cs.scene, cs.camera, { dt, look: cs.look ?? (cs.ambience === 'interior' ? 'warm' : cs.ambience === 'cockpit' ? 'cold' : 'space'), bloom: cs.bloom,
        focus: cs.focus, dissolve: cs.soft?.(cs.time) ?? 0, title: this.csUi.titleLevel });
      if (this.ear) { const e = this.ear.update(cs.camera, dt); this.audio.flyby(e.small, e.big); }
      if (cs.done) this.endCutscene();
    } else if (race && this.mode === 'paused') {
      this.view.renderRace(race, race.ships.find(s => s.isPlayer)!, 1, 0, this.time);
    } else {
      this.view.renderAttract(dt, this.time);
      this.stage?.update(dt);
    }
    this.crashAudio(); // (here, so that it ends whatever ended the shot)
    this.view.frameEnd();
    // Steam: what your friends see you doing (once a second; Steam only hears about changes)
    if (this.platform.steam && (this.presenceT -= dt) <= 0) { this.presenceT = 1; this.platform.steam.presence(presenceFor(this.presenceState())); }
    if (this.debug) {
      const i = this.view.info();
      const r = this.view.resolutionInfo();
      this.debug.textContent = `FPS ${this.fps.toFixed(0)}  ${(1000 / this.fps).toFixed(1)} ms  calls ${i.calls}  tris ${(i.triangles / 1000).toFixed(0)}k  geo ${i.geometries}  tex ${i.textures}  q=${this.save.settings.quality}`
        + `\nRES ${Math.round(r.scale * 100)}% ${r.auto ? 'auto' : 'fixed'}  ${r.pixelRatio.toFixed(2)}x  screen ${r.refresh} Hz  target ${r.target} fps  GPU time ${r.gpuMs === null ? 'n/a' : `${r.gpuMs.toFixed(1)} ms`}`
        + `\nGPU ${this.view.gpu()}${this.view.gpuResets.n ? `  · graphics reset ×${this.view.gpuResets.n}, last ${Math.round((performance.now() - this.view.gpuResets.at) / 1000)} s ago` : ''}`;
    }
  }

  /** voice chat, every frame: the talk key, who is talking, and the game's sound making room for them */
  private talking() {
    const v = this.mp.voice, ui = this.screens.mp.voice;
    v.talkKey(v.active && this.input.voiceDown);
    if (v.active) { v.update(); ui.tick(); }
    this.audio.talkOver(this.save.settings.voiceDuck && v.heard);
    ui.key.classList.toggle('race', this.mode === 'race' && !this.mpMenu);
  }
  talk(down: boolean) { this.input.touch.voice = down; }

  private project = (s: Ship, out: ScreenPos) => this.view.screenPos(s, out);

  private presenceState(): PresenceState {
    const race = this.race;
    if (this.mode === 'cutscene') return { kind: 'story' };
    if (race && (this.mode === 'race' || this.mode === 'paused')) {
      const p = race.ships.find(s => s.isPlayer)!;
      return { kind: 'race', track: race.track.def.name, lap: p.lap + 1, laps: race.laps, place: race.placeOf(p), online: !!this.mpRace, circuit: this.mission ? circuitById(this.mission.circuit)?.n ?? null : null };
    }
    if (race && this.mode === 'results') return { kind: 'results', track: race.track.def.name, place: race.placeOf(race.ships.find(s => s.isPlayer)!) };
    return ['lobby', 'circuit', 'shop'].includes(this.screens.mp.showing ?? '') ? { kind: 'lobby' } : { kind: 'menu' };
  }

  /** Steam: the race time and best lap to this track's leaderboards (a finished single-player race at full length) */
  private postTimes(race: Race, player: Ship): Promise<string> | undefined {
    const steam = this.platform.steam;
    if (!steam || !player.finished || this.mpRace || race.laps !== race.track.def.laps) return undefined;
    const speed = this.save.settings.raceSpeed || 1, names = leaderboardNames(race.track.def.id, speed);
    // kept with each time: which hull, and how many part marks were fitted
    const details = [HULL_NO.indexOf(player.racer.ship), player.racer.marks ? marksFitted(player.racer.marks) : 0];
    const total = toMs(player.totalTime), lap = toMs(Math.min(...player.lapTimes));
    const label = RACE_SPEEDS.find(x => x.value === speed)?.label ?? 'FULL';
    return Promise.all([total ? steam.submitTime(names.race, total, details) : null, lap ? steam.submitTime(names.lap, lap, details) : null])
      .then(([a, b]) => standingText(label, a, b), () => '');
  }

  // ---------------------------------------------------------------- ghosts and Time Trials
  /** after a sim step: record the lap; a lap that beats the ghost becomes the ghost (and says so when it is shown) */
  private stepGhost(race: Race, player: Ship) {
    const run = this.ghostRun!, was = run.best?.time ?? null;
    const fresh = run.step(race, player);
    if (fresh) this.ghosts.offer(this.ghostKeyNow, fresh);
    const laps = player.lapTimes.length;
    if (laps === this.lapsSeen) return;
    this.lapsSeen = laps;
    if (!this.ghostShown) return;
    const lt = player.lapTimes[laps - 1];
    if (was !== null) {
      const d = lt - was;
      this.hud.toast(`LAP ${fmtTime(lt)}  ${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}${fresh ? ' · NEW GHOST' : ' ON THE GHOST'}`, d < 0 ? '#7dffb0' : '#ff9aa6');
    } else if (fresh) this.hud.toast(`LAP ${fmtTime(lt)} · GHOST SAVED`, '#a8ecff');
    if (fresh && !player.finished) this.view.setGhost(fresh.ship);
  }

  /** a crash spilled the salvage carried: how much top speed went with it */
  private spillToast(pods: number) { this.hud.toast(`SALVAGE SPILLED · −${Math.round(pods * SALVAGE_SPEED.per * 100)}% TOP SPEED`, '#ff9a60'); this.hud.spilt(); }
  /** a toast's credits, '' where they pay nothing: a Time Trial, online, a Grand Prix (its credits are `flash`'s) */
  private pay(n: number) { return this.trial || this.mpRace || this.gpRace ? '' : `  +${n}₡`; }

  /** Time Trial training: the coach's line, its cue and the gap to its time */
  private coach(race: Race, dt: number, intro: boolean) {
    const t = this.trainer, on = !!t && this.save.settings.training && this.mode === 'race';
    this.hud.training = on; this.view.coachLine = on && !intro ? t.spots : null;
    if (!t) { this.hud.cue = null; return; }
    if (!intro) t.frame(race, dt, on);
    this.hud.cue = on ? t.cue : null; this.hud.coachGap = on ? t.gap(race) : null;
  }

  /** where the ghost is this frame (between the last two sim steps, as the ships are drawn), and its gap for the HUD */
  private placeGhost(race: Race, player: Ship, alpha: number) {
    const best = this.ghostShown ? this.ghostRun?.best ?? null : null;
    let pose: GhostPose | null = null;
    if (best && race.phase === 'racing' && !player.finished && ghostPose(best, Math.max(0, race.time - (1 - alpha) * SIM_DT - player.lapStart), this.gp)) pose = this.gp;
    const base = player.lap * race.track.length;
    this.view.setGhostPose(pose, base);
    this.hud.ghostState = !this.ghostShown ? 'off' : best ? 'on' : this.trial ? 'none' : 'off';
    this.hud.ghostGap = ghostGap(best, race, player);
    this.hud.ghostProg = pose ? base + pose.p : null;
  }

  /** a Time Trial's end: your laps against the ghost; no prize, no accomplishments; the best lap still counts */
  private finishTrial(race: Race, player: Ship) {
    const id = race.track.def.id, laps = [...player.lapTimes];
    const bestLap = laps.length ? Math.min(...laps) : Infinity;
    const newBestLap = bestLap < (this.save.bestLaps[id] ?? Infinity);
    if (newBestLap) { this.save.bestLaps = { ...this.save.bestLaps, [id]: bestLap }; this.persist(); }
    const run = this.ghostRun, speed = this.save.settings.raceSpeed || 1;
    const data: TrialResultData = {
      track: race.track.def.name, laps, total: player.finished ? player.totalTime : race.time, bestLap, newBestLap,
      before: this.ghostAtStart, ghost: run?.best?.time ?? null, beaten: run?.beaten ?? 0, shown: this.ghostShown,
      speed: RACE_SPEEDS.find(x => x.value === speed)?.label ?? 'FULL', hits: player.hits,
      steam: this.postTimes(race, player), racer: player.racer.id,
      coach: this.trainer && this.save.settings.training && player.finished ? debrief(this.trainer, race.track, player.totalTime) : undefined,
    };
    setTimeout(() => {
      if (this.race !== race) return;
      this.hud.el.style.display = 'none'; this.screens.trialResults(data);
    }, 2400);
  }

  /** a race of the Grand Prix: its points and credits, then the shop, or after the last the podium. Your save's credits, parts, bests and career don't change */
  private finishGpRace(race: Race) {
    const m = this.solo.finish(race.order.map(s => ({ id: s.racer.id, time: s.totalTime, lap: s.lapTimes.length ? Math.min(...s.lapTimes) : undefined }))), gp = m.gp!, last = this.save.grandPrix;
    if (gp.final) { last.flown++; if (gp.table[0].id === this.solo.me) last.won++; this.persist(); }
    const after = (go: () => void) => () => { this.clearRace(); go(); };
    setTimeout(() => {
      if (this.race !== race) return;
      this.hud.el.style.display = 'none';
      const quick = after(() => this.screens.quickRace());
      this.screens.gp.raceResults(m, gp.final ? () => this.screens.gp.podium(gp, quick) : after(() => this.screens.gp.shop()), quick);
    }, 2800);
  }

  /** Crossfire: a zap whenever a beam just ahead of the player fires */
  private beamSounds(race: Race, player: Ship) {
    const tr = race.track; if (!tr.beams.length) return;
    for (const b of tr.beams) {
      const on = Track.pulseState(b.pulse, race.time).on, ahead = tr.delta(player.progress, b.s);
      if (on && !this.beamOn.has(b.id) && ahead > -60 && ahead < 380) this.audio.zap();
      if (on) this.beamOn.add(b.id); else this.beamOn.delete(b.id);
    }
  }

  /** the Veil Heart: a sound for every beat near the player (the heartbeat on the warning, the thump on the pulse) */
  private heartKey = -1; private heartWarnKey = -1;
  private heartSounds(race: Race, player: Ship) {
    if (!race.track.def.heart || race.phase !== 'racing' || player.finished) return;
    const hs = Track.heartState(player.lap, race.time);
    if (hs.on && hs.cycle !== this.heartKey) { this.heartKey = hs.cycle; this.audio.heartPulse(player.awake ? 1 : 0.75); }
    if (!hs.on && hs.charge > 0 && hs.cycle !== this.heartWarnKey) { this.heartWarnKey = hs.cycle; this.audio.heartWarn(Math.max(0.5, hs.next - 0.3)); }
  }
  /** The final lap at the Veil Heart: the music fades and the battle's last seventeen seconds play over the radio. */
  private veilFinalLap() {
    const T = VEIL_TRANSMISSION;
    this.audio.musicFade(0, 2.4);
    this.hud.transmission(T.title, T.lines, T.hold);
    const end = Math.max(...T.lines.map(l => l.at)) + T.hold;
    this.audio.transmission([...T.lines.map(l => ({ at: l.at, ...l.sound })), { at: T.volley.at, kind: 'fire', dur: T.volley.dur }], end);
  }
  /** ...and then it wakes: the great pulse, and the music comes back changed. */
  private veilWake() {
    this.audio.greatPulse(); this.buzz(1, 1, 900);
    this.hud.toast('THE HEART IS AWAKE', '#e0b8ff');
    this.audio.setProgression(VEIL_TRANSMISSION.awake.music, VEIL_TRANSMISSION.awake.tempo);
    window.setTimeout(() => this.audio.musicFade(1, 3.5), 1800);
  }
  /** back to normal (a new race, the menus): no transmission, the music at full volume and the track's own loop */
  private resetRaceAudio() { this.slowed = this.wreckDue = false; this.down.clear(); this.audio.wreckEnd(); this.audio.muffle(false); this.audio.transmissionStop(); this.audio.musicFade(1, 0.4); this.audio.setProgression(this.track.def.music, this.track.def.tempo); }

  private handleEvents(events: RaceEvent[], race: Race) {
    if (!events.length) return;
    this.view.onEvents(events, race);
    for (const e of events) {
      switch (e.type) {
        case 'go': {
          this.audio.countdown(true);
          const names = race.track.def.lapNames;
          if (names) window.setTimeout(() => { if (this.race === race && this.mode === 'race') this.hud.lapBanner(1, race.laps, names[0]); }, 900);
          break;
        }
        case 'hit': if (e.ship.isPlayer) {
          if (e.obstacle.pulse && e.obstacle.door) this.hud.toast('IRIS SHUT', '#ff6030');
          else if (e.obstacle.weld) this.hud.toast('WELD BEAM', '#bfe8ff');
          else if (e.obstacle.pulse) this.hud.toast(race.track.def.theme === 'cinder' ? 'MOLTEN POUR' : 'LASER HIT', '#ff4060');
          else if (e.obstacle.gantry) this.hud.toast('CRANE LOAD', '#ffb040');
          if (e.smashed) { this.audio.smash(); this.buzz(0.25, 0.3, 70); }
          else if (e.scrape) { this.audio.scrape(); this.buzz(0.2, 0.5, 90); }
          else { this.audio.hit(e.strength); this.buzz(0.55 + 0.45 * Math.min(1, e.strength), 0.4, 220); }
          if (e.spilled) this.spillToast(e.spilled);
        } break;
        case 'nearMiss': {
          const pts = this.flash(e.ship, e.combo >= FLASH_CHAIN ? 'chain' : 'near');
          if (!e.ship.isPlayer) break;
          { const [ox] = race.track.obstaclePos(e.obstacle, race.time); this.audio.nearMiss(e.combo, Math.max(-1, Math.min(1, (ox - e.ship.x) / 8))); }
          // the burst, felt: a thump on the heavy motor as the speed kicks in, then a buzz on the light one that grows up
          // the combo (before 1.26.0, one faint tick on the light motor that could pass for nothing)
          { const c = Math.min(6, e.combo); this.buzz(0.38 + 0.06 * c, 0.15, 70);
            window.setTimeout(() => this.buzz(0.06, 0.5 + 0.08 * c, 90 + 18 * c), 75); }
          this.hud.toast(`${e.combo > 1 ? `NEAR MISS ×${e.combo}` : 'NEAR MISS'}${pts || this.pay(e.credits)}${e.kick > 1 ? `  ▲ +${Math.round(Race.rushShare(e.ship, e.combo) * 100)}% SPEED` : ''}`, '#7dffb0');
          break;
        }
        case 'overtake': { const pts = this.flash(e.ship, 'pass'); if (e.ship.isPlayer) this.hud.toast(`PASSED ${e.rival.racer.nick}${pts}`, '#ffd04a'); break; }
        case 'ability': this.onAbility(e, race); break;
        case 'abilityFail': if (e.ship.isPlayer) { this.audio.miss(); this.hud.toast(e.ship.racer.ability === 'juiceUp' ? 'BOOST ALREADY FULL' : `${e.ship.racer.abilityShort}: NO TARGET IN RANGE`, '#ffb060'); } break;
        // a charge is back: heard, and felt if there was none, so nobody has to watch the timer
        case 'abilityReady': if (e.ship.isPlayer && e.ship.respawn <= 0 && this.mode === 'race') { this.audio.abilityReady(); if (e.empty) this.buzz(0.05, 0.3, 70); } break;
        case 'bomb': this.onBomb(e, race); break;
        case 'hookSling':
          if (e.ship.isPlayer) { this.audio.sling(); this.hud.toast(`SLINGSHOT PAST ${e.target.racer.nick}!`, e.ship.racer.color); }
          else if (e.target.isPlayer) this.hud.toast(`${e.ship.racer.nick} SLINGSHOTS PAST`, e.ship.racer.color);
          break;
        case 'rammed':
          if (e.victim.isPlayer) { this.audio.hit(1); this.buzz(1, 0.6, 300); this.hud.toast(`RAMMED BY ${e.ship.racer.nick}`, e.ship.racer.color); }
          else if (e.ship.isPlayer) { this.audio.smash(); this.hud.toast(`SHOVED ${e.victim.racer.nick}`, e.ship.racer.color); }
          break;
        case 'wall': if (e.ship.isPlayer) { this.audio.wall(); this.buzz(0.3, 0.15, 90); } break;
        case 'shipBump': if (e.a.isPlayer || e.b.isPlayer) this.buzz(0.4, 0.25, 110); break;
        case 'boostEmpty': if (e.ship.isPlayer) { this.audio.empty(); this.hud.boostEmpty(); } break;
        case 'reserveEmpty': if (e.ship.isPlayer) { this.audio.empty(); this.hud.reserveEmpty(); } break;
        case 'trick': { const pts = this.flash(e.ship, 'trick'); if (!e.ship.isPlayer) break;
          this.audio.trick(e.ship.trickDir); this.buzz(0.45, 0.6, 130); window.setTimeout(() => this.buzz(0.1, 0.5, 260), 140);
          this.hud.toast(`TRICK!  ▲ +${Math.round(TRICK.speed * 100)}% SPEED${e.boost > 0.004 ? ` · +${Math.round(e.boost * 100)}% BOOST` : ''}${pts}`, '#3dff7a');
        } break;
        case 'gate': if (e.ship.isPlayer) {
          const k = (e.mul - 1) / (RING_BOOST.last - 1); // 0 in the lead, 1 in last place
          this.audio.gate(k); if (k > 0.05) this.buzz(0.1 * k, 0.15 + 0.45 * k, 90 + 60 * k);
          this.hud.ringBoost(e.gain, k > 0.05);
          if (e.perfect) this.hud.toast(`PERFECT GATE${this.pay(e.credits)}`, '#9ffcff'); } break;
        case 'missGate': if (e.ship.isPlayer) { this.audio.miss(); this.hud.toast('GATE MISSED · SPEED LOST', '#ff6070'); } break;
        case 'pickup':
          if (!e.ship.isPlayer) break;
          if (e.pickup.kind === 'salvage') {
            this.audio.pickup();
            // the speed it's worth, while there's room for more
            if (e.faster) this.hud.toast(e.ship.podStack >= SALVAGE_SPEED.max ? `SALVAGE SPEED FULL · +${Math.round(SALVAGE_SPEED.max * SALVAGE_SPEED.per * 100)}%` : `+${Math.round(SALVAGE_SPEED.per * 100)}% TOP SPEED`, '#ffc83a');
          }
          else if (e.pickup.kind === 'relic') { this.audio.relic(); this.hud.toast(`CHAMPIONSHIP RELIC ${e.ship.relics}${this.pay(e.value)}`, '#d6a8ff'); }
          else if (e.pickup.kind === 'boostPad') this.audio.boostPad();
          else {
            this.audio.blackBox();
            const def = race.track.def, mission = RECORDER_ACCOMPLISHMENTS[def.recorderTag];
            const found = new Set([...(this.save.accomplishments[mission].found ?? []), ...e.ship.blackBoxes.filter(t => t.startsWith(def.recorderTag))]);
            this.hud.toast(`${def.recorderName} ${found.size} / 3`, '#ff5050');
          }
          break;
        case 'lap': this.sendLap(e.ship, e.time); if (e.ship.isPlayer && e.lap < race.laps) {
          this.audio.lap(); this.hud.lapBanner(e.lap + 1, race.laps, race.track.def.lapNames?.[e.lap]);
          if (e.charge) this.hud.toast(`+1 ${e.ship.racer.abilityName.toUpperCase()}`, e.ship.racer.color);
          if (race.track.def.heart && e.lap + 1 === race.laps) this.veilFinalLap();
        } break;
        case 'heartHit': if (e.ship.isPlayer) { this.audio.hit(0.7); this.buzz(0.8, 0.5, 340); this.hud.toast(e.ship.ramming ? 'PULSE · RAM SHIELD HOLDS' : 'CAUGHT BY THE HEART', '#c77dff'); } break;
        case 'pulsePhased': if (e.ship.isPlayer) { this.audio.boostPad(); this.buzz(0.1, 0.5, 140); this.hud.toast('PHASED THE PULSE ◆', '#ff8ad8'); } break;
        case 'gravitySling': if (e.ship.isPlayer) { this.audio.sling(); this.buzz(0.2, 0.7, 240); this.hud.toast('GRAVITY SLING ▲  ROUND THE HEART', '#b98bff'); } break;
        case 'anchorSling': if (e.ship.isPlayer) { this.audio.sling(); this.buzz(0.3, 0.6, 200); this.hud.toast('SLINGSHOT OFF THE WRECK', e.ship.racer.color); } break;
        case 'heartWake': if (e.ship.isPlayer) this.veilWake(); break;
        case 'finish': if (e.ship.isPlayer) {
          this.audio.finish(e.place === 1); this.hud.finishBanner(e.place, race.ships.length, e.place === 1 && !!race.track.def.heart);
          if (this.mpRace && race.ships.some(s => s.remote && !s.finished && !s.gone)) window.setTimeout(() => { if (this.race === race && race.phase !== 'done') this.hud.toast('WAITING FOR THE OTHERS…', '#9ffcff'); }, 2500);
        } break;
        case 'destroyed': {
          const pts = this.flash(e.ship, 'blown', e.by);
          if (e.ship.isPlayer) { this.wreckDue = true; this.buzz(1, 1, 450); if (e.spilled) this.spillToast(e.spilled); if (pts) this.hud.toast(`BLOWN UP IN STYLE${pts}`, '#ff9a3a'); }
          else if (race.track.guns.length && Math.abs(race.track.delta(race.ships.find(s => s.isPlayer)!.progress, e.ship.progress)) < 900) this.hud.toast(e.ship.racer.ship === 'drone' ? `${e.ship.racer.nick} DOWN · THE WING SHOT ITS OWN` : `${e.ship.racer.nick} SHOT DOWN`, '#ff6070');
          break;
        }
        case 'respawned': if (e.ship.isPlayer && !e.ship.finished) this.audio.relight(e.ship.racer.ship); break;
        case 'lockOn': if (e.ship.isPlayer) { this.audio.miss(); this.buzz(0.2, 0.1, 90); } break;
        case 'lockHit':
          if (e.ship.isPlayer) { this.audio.hit(0.8); this.buzz(0.9, 0.5, 320); this.hud.toast(`HIT BY CH-${String(e.gun.serial).padStart(2, '0')}`, '#ff4050'); }
          break;
        case 'lockDodge': if (e.ship.isPlayer) { this.audio.boostPad(); this.hud.toast('LOCK DODGED  +BOOST', '#9ffcff'); } break;
        case 'gunsJammed': if (e.ship.isPlayer) { this.audio.jammed(); this.hud.toast(`${e.count} GUN${e.count === 1 ? '' : 'S'} JAMMED · THE CHOIR GOES QUIET`, '#8ae6ff'); } break;
        case 'choirHit': if (e.ship.isPlayer) { this.audio.hit(0.5); this.buzz(0.6, 0.4, 260); this.hud.toast('CAUGHT BY THE PULSE', '#7cc4ff'); } break;
        case 'choirRide': if (e.ship.isPlayer) { this.audio.boostPad(); this.buzz(0.15, 0.6, 160); this.hud.toast('CARRIER WAVE ▲  RODE THE CHOIR', '#bfe6ff'); } break;
        case 'dive': if (e.ship.isPlayer) { this.audio.boostPad(); this.buzz(0.12, 0.5, 120); this.hud.toast(`DIVE ▲${this.pay(e.credits)}`, '#5ad8ff'); } break;
        case 'plasmaRide': if (e.ship.isPlayer) { this.audio.boostPad(); this.buzz(0.15, 0.6, 160); this.hud.toast(`EXHAUST RIDE ▲${this.pay(e.credits)}`, '#8ae8ff'); } break;
        case 'plasmaBurn': if (e.ship.isPlayer) { this.audio.hit(0.6); this.buzz(0.8, 0.4, 380); this.hud.toast('PLASMA BURN', '#ffb040'); } break;
        case 'launchBeat': if (e.ship.isPlayer) { this.audio.boostPad(); this.buzz(0.3, 0.8, 260); this.hud.toast(`BEAT THE LAUNCH ▲${this.pay(e.credits)}`, '#6aff9a'); } break;
        case 'launchCrush': if (e.ship.isPlayer) { this.audio.hit(1); this.buzz(1, 0.6, 420); this.hud.toast('CAUGHT IN THE CLAMPS', '#ff4030'); } break;
        case 'iris': if (e.ship.isPlayer) { this.audio.boostPad(); this.buzz(0.15, 0.6, 160); this.hud.toast('INNER RING ▲  THROUGH THE IRIS', '#7dffb0'); } break;
        case 'flareBurn': if (e.ship.isPlayer) { this.audio.hit(0.4); this.buzz(0.7, 0.3, 380); this.hud.toast(e.ship.racer.ship === 'scrap' ? 'FLARE BURN · SCRAP PLATING HOLDS' : 'FLARE BURN', '#ff8a3a'); } break;
        case 'shortcut': if (e.ship.isPlayer) this.hud.toast(race.track.choirs.length ? 'CARRIER SHORTCUT' : race.track.forks.length ? 'SHORTCUT' : race.track.def.theme === 'goldDust' ? 'CORE SHORTCUT' : 'REACTOR SHORTCUT', '#ff8040'); break;
      }
    }
  }

  /** your ship was destroyed this frame: its sound starts once the picture has shown whether the crash cam has it */
  private wreckDue = false;
  /** rivals out of the race just now (their ids) */
  private down = new Set<number>();
  /** Ships being destroyed: yours in step with the crash cam, rivals' from where they are (online ones too: only their state says so) */
  private wreckSounds(race: Race, player: Ship) {
    const cam = this.view.crashing;
    if (this.wreckDue) { this.wreckDue = false; this.audio.wreck(player.racer.ship, cam ? { ...CRASH, total: RESPAWN_TIME, passes: this.view.crashPasses } : null); }
    if (cam) this.audio.wreckAt(this.view.crashTime);
    for (const sh of race.ships) {
      if (sh === player || sh.gone) continue;
      if (sh.respawn <= 0) { this.down.delete(sh.id); continue; }
      if (this.down.has(sh.id)) continue; this.down.add(sh.id);
      const ahead = race.track.delta(player.progress, sh.progress), dx = sh.x - player.x, d = Math.hypot(ahead, dx, sh.y - player.y);
      this.audio.rivalWreck(sh.racer.ship, Math.max(0, 1 - d / 800) ** 1.4, dx / (14 + d * 0.12));
    }
  }
  /** the crash cam: the music and the race go under water while time is slowed */
  private slowed = false;
  private crashAudio() { const on = this.view.crashing; if (on !== this.slowed) { this.slowed = on; this.audio.muffle(on); if (!on) this.audio.wreckEnd(); } }

  /** Abilities: the player's own (sound + toast), rivals' when they hit the player or fire close by. */
  private onAbility(e: Extract<RaceEvent, { type: 'ability' }>, race: Race) {
    const player = race.ships.find(s => s.isPlayer)!, r = e.ship.racer;
    // online: a bomb dropped by us, or by a bot we fly, hangs in the other players' races too
    if (this.mpRace && e.bomb) this.sendFx('bomb', [...this.mpRace.ids.keys()], e.ship, e.bomb);
    // online: a bot we fly pulsed other players' ships; their own games jam them
    const fm = this.mpRace;
    if (fm && fm.flown.has(e.ship) && e.ability === 'empPulse' && e.victims?.length) {
      const to = e.victims.filter(v => v.remote && !v.gone).map(v => fm.ids.get(v)!).filter(Boolean);
      if (to.length) this.mp.net.send({ t: 'fx', kind: 'emp', to, as: fm.ids.get(e.ship) });
    }
    if (e.ship.isPlayer) {
      // online: an EMP's victims are other players; their own games jam their ships
      const mr = this.mpRace;
      if (mr && e.ability === 'empPulse' && e.victims?.length) {
        const to = e.victims.filter(v => v.remote && !v.gone).map(v => mr.ids.get(v)!).filter(Boolean);
        if (to.length) this.mp.net.send({ t: 'fx', kind: 'emp', to });
      }
      this.audio.ability(e.ability);
      this.hud.toast(e.ability === 'towHook' && e.target ? `TOW HOOK → ${e.target.racer.nick}` : e.ability === 'empPulse' ? `EMP: ${e.victims?.length ?? 0} JAMMED`
        : e.ability === 'bombDrop' ? `BOMB AWAY  ▲ +${Math.round((ABILITY.bombDrop.topMul - 1) * 100)}% SPEED` : e.ability === 'juiceUp' ? `JUICE UP  +${Math.round(ABILITY.juiceUp.boost * 100)}% BOOST  ▲ +${Math.round((ABILITY.juiceUp.topMul - 1) * 100)}% SPEED` : r.abilityName.toUpperCase(), r.color);
      if (e.ability === 'bombDrop') this.buzz(0.35, 0.15, 90); else if (e.ability === 'juiceUp') this.buzz(0.15, 0.6, 200);
      return;
    }
    if (e.victims?.includes(player) && !player.phasing && !player.ramming) { this.audio.jammed(); this.hud.toast(`JAMMED BY ${r.nick}`, '#6ad8ff'); return; }
    if (e.target === player) { this.audio.ability('towHook'); this.hud.toast(`${r.nick} HOOKED YOU`, r.color); return; }
    if (Math.abs(e.ship.progress - player.progress) < 500) { this.audio.ability(e.ability); this.hud.toast(`${r.nick}: ${r.abilityName.toUpperCase()}`, r.color); }
  }

  /** a mining charge goes off: under you, behind you (yours), or somewhere down the track */
  private onBomb(e: Extract<RaceEvent, { type: 'bomb' }>, race: Race) {
    const player = race.ships.find(s => s.isPlayer)!, owner = e.bomb.owner, hit = e.victims.includes(player);
    // online: a ship we fly was caught by another player's bomb: tell them
    if (this.mpRace && owner.remote) for (const v of e.victims) this.sendFx('bombhit', [owner], v);
    const far = Math.abs(race.track.delta(player.progress, e.bomb.progress));
    this.audio.bomb(hit ? 1 : 0.85 * Math.max(0, 1 - far / 700));
    if (hit) { this.buzz(1, 0.7, 340); this.hud.toast(player.hull > 0 ? `BOMBED BY ${owner.racer.nick}` : `BLOWN UP BY ${owner.racer.nick}`, '#ff6a30'); }
    else if (e.by === player) this.hud.toast(player.ramming ? 'BOMB · RAM SHIELD HOLDS' : 'BOMB SET OFF', '#ffb060');
    else if (owner === player && e.victims.length) { this.buzz(0.25, 0.4, 160); this.hud.toast(e.victims.length > 1 ? `BOMB CAUGHT ${e.victims.length}` : `BOMBED ${e.victims[0].racer.nick}`, owner.racer.color); }
  }

  private finishRace(race: Race) {
    this.mode = 'results'; this.touch.release();
    const player = race.ships.find(s => s.isPlayer)!;
    this.saveGhosts();
    if (this.trial) { this.finishTrial(race, player); return; }
    if (this.gpRace) { this.finishGpRace(race); return; }
    const place = race.placeOf(player);
    const prize = prizeFor(place, race.track.def.purse);
    const finishBonus = player.finished ? race.track.def.finishBonus ?? 0 : 0;
    let save: SaveData = { ...this.save, credits: this.save.credits + prize + player.credits + finishBonus };
    // free parts go on the ship you flew in the campaign (after a race in a ship on loan, or a Quick Race, on your own)
    const fitTo = fitsTo(save, player.racer.ship, !!this.mission);
    // the forge pays in parts: a podium installs the next tier of the lines you've upgraded least on it
    let forgeParts: string[] | undefined;
    if (race.track.def.partsPurse && player.finished) {
      const stock = partStock(save), inst = installParts(save.owned[fitTo], forgePrize(save.owned[fitTo], place, stock), stock);
      if (inst.names.length || inst.credits) { save = fitted({ ...save, credits: save.credits + inst.credits }, fitTo, inst.owned); forgeParts = inst.names; }
    }
    const m = applyAccomplishments(save, {
      trackId: race.track.def.id, place, hullFrac: player.hullFrac, salvage: player.salvage, blackBoxes: player.blackBoxes,
      shortcuts: player.shortcuts, pads: player.pads, gunDeckHits: player.gunDeckHits, finished: player.finished,
      crossfireHits: player.crossfireHits, nearMisses: player.nearMisses, crusherHits: player.crusherHits, smashed: player.smashCount,
      doorsHits: player.doorsHits, perfectGates: player.perfectGates, routes: [...player.routesTaken], shoves: player.shoves,
      irises: player.irises, flareBurns: player.flareBurns, heartHits: player.heartHits, lockHits: player.lockHits, choirRides: player.choirRides,
      dives: player.dives, plasmaRides: player.plasmaRides, launchBeats: player.launchBeats,
      relics: player.relics, pulseHits: player.pulseHits, gravitySlings: player.gravitySlings,
      ship: player.racer.ship, fitTo, hits: player.hits,
    });
    save = m.save;
    let campaign: ResultData['campaign'];
    if (this.mission) {
      const out = applyMission(save, this.mission, {
        place, finished: player.finished, hullFrac: player.hullFrac, hits: player.hits, salvage: player.salvage, nearMisses: player.nearMisses,
        bestCombo: player.bestCombo, perfectGates: player.perfectGates, pads: player.pads, abilityUses: player.abilityUses,
        abilityHits: player.abilityHits, smashed: player.smashCount, crossfireHits: player.crossfireHits, gunDeckHits: player.gunDeckHits,
        crusherHits: player.crusherHits, stormHits: player.stormHits, doorsHits: player.doorsHits, tractorHits: player.tractorHits,
        ship: player.racer.ship, order: race.order.map(s => s.racer.id), racerId: player.racer.id,
        shortcuts: player.shortcuts, routes: player.routesTaken.size, irises: player.irises, flareBurns: player.flareBurns, heartHits: player.heartHits,
        galleryHits: player.galleryHits, volleyHits: player.volleyHits, lockHits: player.lockHits, gunsJammed: player.gunsJammed, choirRides: player.choirRides,
        gantryHits: player.gantryHits, weldHits: player.weldHits, engineHits: player.engineHits, launchHits: player.launchHits,
        dives: player.dives, plasmaRides: player.plasmaRides, launchBeats: player.launchBeats,
        defenseHits: player.defenseHits, firstShotHits: player.firstShotHits, relics: player.relics, anchorSlings: player.anchorSlings,
        pulsesPhased: player.pulsesPhased, pulseHits: player.pulseHits, gravitySlings: player.gravitySlings,
      });
      save = out.save;
      const { save: _s, ...rest } = out; void _s;
      campaign = { mission: this.mission, ...rest };
    }
    const bestLap = player.lapTimes.length ? Math.min(...player.lapTimes) : Infinity;
    const prevBest = save.bestLaps[race.track.def.id] ?? Infinity;
    const newBestLap = bestLap < prevBest;
    if (newBestLap) save.bestLaps = { ...save.bestLaps, [race.track.def.id]: bestLap };
    save.stats = { races: save.stats.races + 1, wins: save.stats.wins + (place === 1 ? 1 : 0), podiums: save.stats.podiums + (place <= 3 ? 1 : 0), debrisHits: save.stats.debrisHits + player.hits };
    this.save = save; this.persist();
    const ach = this.platform.achievements;
    ach.unlock('FIRST_FINISH');
    if (place === 1) ach.unlock('FIRST_WIN');
    if (player.hits === 0) ach.unlock('CLEAN_RACE');
    for (const [track, all, win] of TRACK_ACHIEVEMENTS) {
      if (accomplishmentsFor(track).every(mm => save.accomplishments[mm.id].done)) ach.unlock(all);
      if (place === 1 && race.track.def.id === track) ach.unlock(win);
    }
    for (const [id, achId] of [['grandTour', 'GRAND_TOUR'], ['tenForTen', 'TEN_FOR_TEN'], ['wasterLegend', 'WASTER_LEGEND']] as const)
      if (save.accomplishments[id].done) ach.unlock(achId);
    if (m.completed.length || campaign?.first) this.audio.mission();
    const data: ResultData = {
      rows: race.order.map(s => ({ name: `${s.racer.name}`, color: s.racer.color, time: s.totalTime, isPlayer: s.isPlayer })),
      place, prize, purse: race.track.def.purse, partsPurse: race.track.def.partsPurse, forgeParts, fitTo, salvageCredits: player.credits - player.styleCredits - player.worksCredits, accomplishmentsDone: m.completed, campaign, bestLap, newBestLap, hits: player.hits,
      styleCredits: player.styleCredits, nearMisses: player.nearMisses, bestCombo: player.bestCombo, perfectGates: player.perfectGates,
      works: race.track.def.theme === 'halcyon' ? { credits: player.worksCredits, dives: player.dives, rides: player.plasmaRides, launches: player.launchBeats, finishBonus } : undefined,
      steam: this.postTimes(race, player),
    };
    // the championship won: the end of the story first, then the results
    const ending = !!this.mission && this.mission.circuit === 'c10' && place === 1;
    const show = () => { this.mode = 'results'; this.screens.results(data); };
    setTimeout(() => {
      if (this.race !== race) return;
      this.hud.el.style.display = 'none';
      if (ending) { this.audio.engine(0, false, false); this.playEnding(show); } else this.screens.results(data);
    }, ending ? 4200 : 2800);
  }
}

const app = new App();
if (import.meta.env.DEV) (window as unknown as { app: App }).app = app; // dev-only hook for automated screenshots
void app.boot();
