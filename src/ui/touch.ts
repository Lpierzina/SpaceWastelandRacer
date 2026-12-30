import type { Input } from '../core/input';
import { h } from './menu';

/**
 * On-screen race controls for phones and tablets.
 * Steering is by tilting the device (src/core/tilt.ts) unless the player picks the thumb stick in Settings.
 * Left half of the screen: a floating stick that appears under your thumb (steer left/right and up/down in the tube).
 * In tilt mode the stick stays usable as an override, and its knob shows the current tilt.
 * Right side: BOOST, RESERVES, BRAKE and ABILITY buttons (the ability button is labelled with the racer's ability). Top centre: pause.
 * Multi-touch: each pointer is tracked on its own, so you can steer and boost at once.
 */
export class TouchControls {
  readonly el = h('div', 'touch-ui');
  private zone = h('div', 'tzone');
  private base = h('div', 'tstick');
  private knob = h('i');
  private stickId: number | null = null;
  private ox = 0; private oy = 0;
  private perkBtn: HTMLElement | null = null; private perkKey = ''; private perkFill = '';

  constructor(private input: Input, onPause: () => void) {
    this.base.append(this.knob);
    this.zone.append(this.base);
    const t = input.touch;
    const pad = h('div', 'tpad');
    const btn = (cls: string, label: string, set: (on: boolean) => void) => {
      const b = h('div', `tbtn ${cls}`, `<span>${label}</span>`);
      const down = (e: PointerEvent) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); set(true); };
      const up = () => { b.classList.remove('on'); set(false); };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
      pad.append(b); return b;
    };
    btn('boost', 'BOOST', on => { t.boost = on; });
    btn('reserve', 'RESERVES', on => { t.reserve = on; if (on) this.input.reserveTap = true; });
    btn('brake', 'BRAKE', on => { t.brake = on ? 1 : 0; });
    this.perkBtn = btn('perk', 'ABILITY', on => { t.perk = on; if (on) this.input.perkTap = true; });
    const pause = h('div', 'tpause', '<span>II</span>');
    pause.addEventListener('pointerdown', e => { e.preventDefault(); onPause(); });
    this.el.append(this.zone, pad, pause);

    this.zone.addEventListener('pointerdown', e => {
      if (this.stickId !== null) return;
      e.preventDefault();
      this.stickId = e.pointerId; this.zone.setPointerCapture(e.pointerId);
      const r = this.zone.getBoundingClientRect();
      this.ox = e.clientX; this.oy = e.clientY;
      this.base.style.left = `${e.clientX - r.left}px`; this.base.style.top = `${e.clientY - r.top}px`;
      this.base.classList.add('on');
      this.move(e);
    });
    this.zone.addEventListener('pointermove', e => { if (e.pointerId === this.stickId) this.move(e); });
    const end = (e: PointerEvent) => { if (e.pointerId === this.stickId) this.release(); };
    this.zone.addEventListener('pointerup', end); this.zone.addEventListener('pointercancel', end);
    this.zone.addEventListener('lostpointercapture', end);
  }

  private move(e: PointerEvent) {
    const R = Math.max(30, this.base.offsetWidth * 0.4);
    let dx = e.clientX - this.ox, dy = e.clientY - this.oy;
    const len = Math.hypot(dx, dy);
    if (len > R) { dx *= R / len; dy *= R / len; }
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    // small dead zone, then a gentle curve so small thumb movements give fine control
    const shape = (v: number) => { const a = Math.max(0, Math.abs(v) - 0.08) / 0.92; return Math.sign(v) * Math.pow(a, 1.3); };
    this.input.touch.sx = shape(dx / R);
    this.input.touch.sy = shape(-dy / R);
  }

  /** Tilt mode: show the current tilt on the idle stick so the player can see the wheel centre. */
  showTilt(sx: number, sy: number) {
    if (this.stickId !== null) return;
    const R = Math.max(30, this.base.offsetWidth * 0.4);
    this.knob.style.transform = `translate(${sx * R}px, ${-sy * R}px)`;
  }

  /** The ability button shows the racer's ability, whether it can be used, and how long until it can: the seconds, and its face filling up (`done` 0..1); else a pip for each charge left. */
  setAbility(label: string, state: 'ready' | 'active' | 'used', charges: number, left = 0, done = 1) {
    if (!this.perkBtn) return;
    const fill = state === 'used' ? done.toFixed(2) : ''; if (fill !== this.perkFill) { this.perkFill = fill; this.perkBtn.style.setProperty('--cd', fill || '1'); }
    const key = label + state + charges + '/' + left; if (key === this.perkKey) return;
    this.perkKey = key;
    this.perkBtn.querySelector('span')!.textContent = label; this.perkBtn.dataset.left = left > 0 ? `${left}s` : charges > 0 ? '◆'.repeat(charges) : state === 'used' ? 'NEXT LAP' : '';
    this.perkBtn.classList.toggle('ready', state === 'ready'); this.perkBtn.classList.toggle('used', state === 'used');
  }

  /** Clear all touch input, e.g. when the race is paused or ends. */
  release() {
    this.stickId = null;
    this.base.classList.remove('on'); this.base.style.left = ''; this.base.style.top = '';
    this.knob.style.transform = '';
    Object.assign(this.input.touch, { sx: 0, sy: 0, brake: 0, boost: false, perk: false, reserve: false });
    this.el.querySelectorAll('.tbtn.on').forEach(b => b.classList.remove('on'));
  }
}
