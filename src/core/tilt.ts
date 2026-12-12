/**
 * Tilt steering for phones and tablets (DeviceOrientation API).
 *
 * Hold the device like a steering wheel:
 *   - rotate it (wheel left / wheel right)  → steer left / right
 *   - pull the top edge toward you / push it away → climb / dive, like a flight stick (flipped by the Invert Y setting)
 *
 * Works in landscape and portrait: the device's gravity vector is rotated into the current screen frame.
 * The neutral pose is captured automatically (during the race countdown and after resuming).
 */

const DEG = Math.PI / 180;

/** Gravity ("down") direction in screen coordinates (x right, y up, z out of the screen) for a device orientation. */
export function gravityInScreen(betaDeg: number, gammaDeg: number, screenAngleDeg: number): [number, number, number] {
  const b = betaDeg * DEG, g = gammaDeg * DEG, a = screenAngleDeg * DEG;
  // device frame (W3C: x right, y toward the top of the device, z out of the screen), from R = Rz(α)·Rx(β)·Ry(γ)
  const dx = Math.cos(b) * Math.sin(g), dy = -Math.sin(b), dz = -Math.cos(b) * Math.cos(g);
  // rotate into the screen frame for the current orientation (angle = how far the device is turned counter-clockwise)
  const sx = dx * Math.cos(a) - dy * Math.sin(a);
  const sy = dx * Math.sin(a) + dy * Math.cos(a);
  return [sx, sy, dz];
}

/** Steering angles in degrees from a gravity vector in screen space. roll > 0: wheel turned right. pitch: 0 = flat, 90 = upright. */
export function poseFromGravity([sx, sy, sz]: [number, number, number]): { roll: number; pitch: number } {
  const roll = Math.asin(Math.max(-1, Math.min(1, sx))) / DEG;
  const pitch = Math.atan2(-sy, -sz) / DEG;
  return { roll, pitch };
}

/** Normalised stick value from an angle offset: dead zone, full deflection at `full` degrees, gentle curve. */
export function axis(offsetDeg: number, dead: number, full: number): number {
  const a = Math.abs(offsetDeg);
  if (a <= dead) return 0;
  const v = Math.min(1, (a - dead) / (full - dead));
  return Math.sign(offsetDeg) * Math.pow(v, 1.15);
}

const wrap180 = (d: number) => ((d + 540) % 360) - 180;

type PermissionFn = () => Promise<'granted' | 'denied'>;

export class TiltSteer {
  /** Output, read by Input.raceControls. */
  sx = 0; sy = 0;
  /** True once the device has reported real orientation data. */
  available = false;
  /** Set by the game: only steer from tilt while racing in tilt mode. */
  enabled = false;
  sensitivity = 1;
  private neutralRoll = 0; private neutralPitch = 45;
  private roll = 0; private pitch = 45; private have = false;
  private capture = 0; // samples left to average into the neutral pose
  private capRoll = 0; private capPitch = 0; private capN = 0;
  private listening = false;
  onUpdate: ((sx: number, sy: number) => void) | null = null;

  constructor() {
    // Always listen: Android delivers events without asking; iOS only starts once permission is granted.
    if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) this.listen();
  }

  needsPermission() {
    const D = (globalThis as unknown as { DeviceOrientationEvent?: { requestPermission?: PermissionFn } }).DeviceOrientationEvent;
    return typeof D?.requestPermission === 'function';
  }

  /** Must be called from inside a tap/click handler on iOS (motion permission prompt). Resolves to whether tilt is usable. */
  request(): Promise<boolean> {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return Promise.resolve(false);
    if (!this.needsPermission()) { this.listen(); return this.waitForData(); }
    const D = (window as unknown as { DeviceOrientationEvent: { requestPermission: PermissionFn } }).DeviceOrientationEvent;
    if (this.available) return Promise.resolve(true);
    return D.requestPermission().then(r => (r === 'granted' ? this.waitForData() : false)).catch(() => this.waitForData());
  }

  private waitForData(): Promise<boolean> {
    if (this.available) return Promise.resolve(true);
    return new Promise(res => {
      const t0 = performance.now();
      const check = () => { if (this.available) res(true); else if (performance.now() - t0 > 1200) res(false); else setTimeout(check, 60); };
      check();
    });
  }

  private listen() {
    if (this.listening) return; this.listening = true;
    addEventListener('deviceorientation', e => this.onOrientation(e.beta, e.gamma));
    // the screen frame changes when the device rotates between landscape/portrait: re-centre
    addEventListener('orientationchange', () => this.calibrate());
    screen.orientation?.addEventListener?.('change', () => this.calibrate());
  }

  private screenAngle(): number {
    if (typeof window === 'undefined') return 0;
    const a = window.screen?.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0;
    return Number(a) || 0;
  }

  /** Feed one sensor reading (also used by tests). */
  onOrientation(beta: number | null, gamma: number | null) {
    if (beta === null || gamma === null) return;
    this.available = true;
    const pose = poseFromGravity(gravityInScreen(beta, gamma, this.screenAngle()));
    if (!this.have) { this.roll = pose.roll; this.pitch = pose.pitch; this.have = true; }
    // light low-pass filter against sensor jitter
    this.roll += (pose.roll - this.roll) * 0.45;
    this.pitch += wrap180(pose.pitch - this.pitch) * 0.45;
    if (this.capture > 0) {
      this.capRoll += this.roll; this.capPitch += this.pitch; this.capN++; this.capture--;
      if (this.capture === 0 && this.capN) {
        // keep the wheel centre near level so a crooked grip at the start cannot make steering lopsided
        this.neutralRoll = Math.max(-15, Math.min(15, this.capRoll / this.capN));
        this.neutralPitch = this.capPitch / this.capN;
      }
    }
    const k = this.sensitivity;
    this.sx = axis(this.roll - this.neutralRoll, 2.5, 26 / k);
    // pull the top edge toward you (device more upright, pitch increases) → climb; push it away (flatter) → dive
    this.sy = axis(this.pitch - this.neutralPitch, 4, 22 / k);
    this.onUpdate?.(this.sx, this.sy);
  }

  /** Use the current pose as centre (averaged over the next few readings). */
  calibrate() { this.capture = 8; this.capRoll = 0; this.capPitch = 0; this.capN = 0; }
}
