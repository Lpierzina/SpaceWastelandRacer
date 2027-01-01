import type { Controls } from '../game/race';
import { TiltSteer } from './tilt';
import { PAD, defaultBindings, reservedButton, setKeyLayout, type BindDevice, type Bindings } from './bindings';

export type Device = 'kbd' | 'pad' | 'touch';
/** A phone or a tablet, before anything is pressed: the Android app always (even with a mouse or a keyboard case attached), a browser if its main pointer is a finger. */
export const touchFirst = () => (typeof window !== 'undefined' && !!window.spacewastersAndroid) || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);

/** Written by the on-screen touch controls (src/ui/touch.ts). */
export interface TouchState { sx: number; sy: number; brake: number; boost: boolean; perk: boolean; reserve: boolean; voice: boolean }
export type NavAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'pause' | 'debug';

const KEY_NAV: Record<string, NavAction> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Enter: 'confirm', Space: 'confirm', Escape: 'back', Backspace: 'back', F3: 'debug',
};
const DEAD = 0.18;

/** what a rebinding wait (Settings › Controls) ended with: a key or button, take this one off, or never mind */
export type CaptureResult = { set: string | number } | { clear: true } | { cancel: true };

/** Keyboard + Gamepad API. Produces race controls and UI navigation events; tracks the last used device for button prompts. */
export class Input {
  private keys = new Set<string>();
  private listeners: ((a: NavAction) => void)[] = [];
  private prevButtons: boolean[] = [];
  private stickHeld: NavAction | null = null;
  private stickTimer = 0;
  private pad: Gamepad | null = null;
  readonly touch: TouchState = { sx: 0, sy: 0, brake: 0, boost: false, perk: false, reserve: false, voice: false };
  /** an ability press since the last sim step: a tap shorter than a frame still counts (cleared by the game loop) */
  perkTap = false;
  /** the same for the Reserves: a tap in a near miss is a trick, however quick */
  reserveTap = false;
  /** set by the game while a race is running: mouse buttons fly the ship (left = boost, right = ability) */
  get inRace() { return this.racing; }
  set inRace(on: boolean) { if (on && !this.racing) this.reserveUp = false; this.racing = on; }
  private racing = false;
  /** the A that closed a menu is still down: it mustn't burn Reserves, which never come back, until it has been let go once */
  private reserveUp = true;
  private mouseBoost = false; private mousePerk = false;
  readonly tilt = new TiltSteer();
  /** the race controls' keys and buttons (from Settings; menus keep their own fixed keys) */
  bindings: Bindings = defaultBindings();
  /** waiting for the next key or button to put on an action: nothing else reacts until it comes */
  private waiting: { dev: BindDevice; done: (r: CaptureResult) => void } | null = null;
  lastDevice: Device = touchFirst() ? 'touch' : 'kbd';
  onDeviceChange: ((d: Device) => void) | null = null;

  constructor() {
    addEventListener('keydown', e => {
      // typing in a text box (multiplayer name, room code): the keys are text, not menu moves or steering
      const el = e.target as HTMLElement | null;
      // (keys from Steam's floating keyboard, brought up for a controller, leave the prompts on the controller)
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) { if (!el.dataset.osk) this.setDevice('kbd'); return; }
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.setDevice('kbd');
      if (this.waiting) {
        e.preventDefault();
        if (e.repeat) return;
        if (e.code === 'Escape') this.endWait({ cancel: true });
        else if (this.waiting.dev === 'kbd') this.endWait(e.code === 'Backspace' || e.code === 'Delete' ? { clear: true } : { set: e.code });
        return;
      }
      if (!e.repeat) {
        const nav = KEY_NAV[e.code]; if (nav) this.emit(nav); if (e.code === 'Escape') this.emit('pause');
        if (this.bindings.kbd.ability.includes(e.code)) this.perkTap = true;
        if (this.inRace && this.bindings.kbd.reserve.includes(e.code)) this.reserveTap = true;
      }
      this.keys.add(e.code);
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouseBoost = this.mousePerk = false; });
    // mouse: hold the left button to boost, right button fires the ability (only while racing; menus keep normal clicks).
    // Mouse events (not pointer events) so a second button pressed while the first is held still registers.
    const mouse = (e: MouseEvent) => {
      if (this.lastDevice === 'touch') return; // compatibility mouse events after a tap
      this.mouseBoost = (e.buttons & 1) !== 0; this.mousePerk = (e.buttons & 2) !== 0;
    };
    addEventListener('mousedown', e => { mouse(e); if (this.inRace && e.button === 2 && this.lastDevice !== 'touch') this.perkTap = true; });
    addEventListener('mouseup', mouse);
    addEventListener('contextmenu', e => { if (this.inRace) e.preventDefault(); });
    // pointer events tell mouse and touch apart (touch screens also fire emulated mouse events)
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') this.setDevice('kbd'); });
    addEventListener('pointerdown', e => this.setDevice(e.pointerType === 'mouse' ? 'kbd' : 'touch'), { capture: true });
    // key names as this keyboard prints them (Chromium, so the desktop build too); elsewhere they read as on a US keyboard
    type LayoutApi = { getLayoutMap?: () => Promise<{ get(code: string): string | undefined }> };
    (navigator as Navigator & { keyboard?: LayoutApi }).keyboard?.getLayoutMap?.().then(setKeyLayout, () => { /* not allowed here */ });
  }

  /**
   * Wait for the next key (dev 'kbd') or controller button ('pad') and hand it to `done`: Esc or Start cancels,
   * Backspace, Delete or View asks to take the current one off. Menus and steering ignore everything until then.
   */
  capture(dev: BindDevice, done: (r: CaptureResult) => void) { this.waiting = { dev, done }; }
  /** stop waiting (the Cancel chip, or the screen closing) */
  cancelCapture() { if (this.waiting) this.endWait({ cancel: true }); }
  get capturing() { return this.waiting !== null; }
  private endWait(r: CaptureResult) { const w = this.waiting; this.waiting = null; w?.done(r); }

  /**
   * Rumble: the connected controller's dual-rumble motors (strong = low motor, weak = high, 0..1), or a short buzz on a
   * phone held for touch play. Silently does nothing where neither is supported.
   */
  rumble(strong: number, weak: number, ms: number) {
    type Actuator = { playEffect?: (t: string, p: object) => Promise<unknown> };
    const act = (this.pad as (Gamepad & { vibrationActuator?: Actuator }) | null)?.vibrationActuator;
    if (act?.playEffect && this.lastDevice === 'pad') { act.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => { /* busy or unsupported */ }); return; }
    if (this.lastDevice === 'touch' && 'vibrate' in navigator) navigator.vibrate(Math.round(ms * 0.6));
  }

  /** Raise a navigation action from an on-screen control. */
  trigger(a: NavAction) { this.emit(a); }
  onNav(fn: (a: NavAction) => void) { this.listeners.push(fn); }
  private emit(a: NavAction) { for (const l of this.listeners) l(a); }
  private setDevice(d: Device) { if (d !== this.lastDevice) { this.lastDevice = d; this.onDeviceChange?.(d); } }

  /** Call once per frame. */
  poll(dt: number) {
    const pads = navigator.getGamepads?.() ?? [];
    this.pad = null;
    for (const p of pads) if (p && p.connected) { this.pad = p; break; }
    const p = this.pad; if (!p) return;
    const b = p.buttons.map(x => x.pressed);
    const pressed = (i: number) => b[i] && !this.prevButtons[i];
    if (b.some(Boolean) || p.axes.some(a => Math.abs(a) > 0.5)) this.setDevice('pad');
    if (this.waiting) {
      // only a fresh press counts, so the A that opened the wait is not taken as the answer
      const i = b.findIndex((x, k) => x && !this.prevButtons[k]);
      if (i === PAD.START) this.endWait({ cancel: true });
      else if (i >= 0 && this.waiting.dev === 'pad') this.endWait(i === PAD.BACK ? { clear: true } : reservedButton(i) ? { cancel: true } : { set: i });
      this.prevButtons = b; this.stickHeld = null;
      return;
    }
    if (pressed(PAD.A)) this.emit('confirm');
    if (pressed(PAD.B)) this.emit('back');
    if (pressed(PAD.START)) this.emit('pause');
    if (pressed(PAD.BACK)) this.emit('debug');
    if (pressed(PAD.UP)) this.emit('up'); if (pressed(PAD.DOWN)) this.emit('down');
    if (pressed(PAD.LEFT)) this.emit('left'); if (pressed(PAD.RIGHT)) this.emit('right');
    // left stick acts like a d-pad with key repeat
    const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
    const dir: NavAction | null = Math.abs(ax) > 0.6 ? (ax > 0 ? 'right' : 'left') : Math.abs(ay) > 0.6 ? (ay > 0 ? 'down' : 'up') : null;
    if (dir !== this.stickHeld) { this.stickHeld = dir; this.stickTimer = 0.38; if (dir) this.emit(dir); }
    else if (dir) { this.stickTimer -= dt; if (this.stickTimer <= 0) { this.stickTimer = 0.13; this.emit(dir); } }
    this.prevButtons = b;
  }

  /** the voice chat's key or button is down, in a race or a menu (not while typing, or choosing a key) */
  get voiceDown(): boolean {
    if (this.waiting) return false;
    return this.touch.voice || this.bindings.kbd.voice.some(c => this.keys.has(c)) || !!this.pad && this.bindings.pad.voice.some(i => (this.pad!.buttons[i]?.value ?? 0) > 0.5);
  }

  raceControls(invertY: boolean, out: Controls): Controls {
    const k = this.keys, kb = this.bindings.kbd, pb = this.bindings.pad;
    const key = (codes: string[]) => codes.some(c => k.has(c));
    let sx = (key(kb.right) ? 1 : 0) - (key(kb.left) ? 1 : 0);
    let sy = (key(kb.up) ? 1 : 0) - (key(kb.down) ? 1 : 0);
    let brake = key(kb.brake) ? 1 : 0;
    let boost = key(kb.boost) || (this.inRace && this.mouseBoost);
    let perk = key(kb.ability) || (this.inRace && this.mousePerk);
    let reserve = key(kb.reserve);
    const p = this.pad;
    if (p && !this.waiting) {
      const dz = (v: number) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));
      const bt = (i: number) => p.buttons[i]?.value ?? 0;
      const any = (is: number[]) => is.some(i => bt(i) > 0.5);
      const most = (is: number[]) => is.reduce((m, i) => Math.max(m, bt(i)), 0);
      // buttons on the steering actions (the D-pad, by default), then the left stick wherever it's pushed
      const dx = (any(pb.right) ? 1 : 0) - (any(pb.left) ? 1 : 0), dy = (any(pb.up) ? 1 : 0) - (any(pb.down) ? 1 : 0);
      if (dx) sx = dx;
      if (dy) sy = dy;
      const ax = dz(p.axes[0] ?? 0), ay = dz(p.axes[1] ?? 0);
      if (ax) sx = ax;
      if (ay) sy = -ay;
      brake = Math.max(brake, most(pb.brake)); // analogue on a trigger
      boost = boost || any(pb.boost);
      reserve = reserve || any(pb.reserve);
      perk = perk || any(pb.ability);
    }
    const t = this.touch;
    if (t.sx || t.sy) { sx = t.sx; sy = t.sy; } // thumb stick, when touched, always wins
    else if (this.tilt.enabled && this.lastDevice === 'touch') { sx = this.tilt.sx; sy = this.tilt.sy; }
    brake = Math.max(brake, t.brake); boost = boost || t.boost; perk = perk || t.perk || this.perkTap; reserve = reserve || t.reserve || this.reserveTap;
    if (!reserve) this.reserveUp = true;
    if (invertY) sy = -sy;
    out.steerX = Math.max(-1, Math.min(1, sx)); out.steerY = Math.max(-1, Math.min(1, sy));
    out.brake = brake; out.throttle = 1 - brake * 0.8; out.boost = boost; out.perk = perk; out.reserve = reserve && this.reserveUp;
    return out;
  }
}
