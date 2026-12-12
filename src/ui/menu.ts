import type { Device, NavAction } from '../core/input';
import type { AudioSys } from '../core/audio';

export interface Item { el: HTMLElement; onConfirm?: () => void; onLeft?: () => void; onRight?: () => void }
export interface Screen {
  el: HTMLElement;
  items: Item[];
  focus?: number;
  /** left/right move focus instead of adjusting the item */
  horizontal?: boolean;
  onBack?: () => void;
  onFocus?: (i: number) => void;
  prompts?: PromptAction[];
}
export type PromptAction = 'confirm' | 'back' | 'adjust' | 'buy' | 'select';

const LABELS: Record<PromptAction, { kbd: string; pad: [string, string]; text: string }> = {
  confirm: { kbd: 'Enter', pad: ['A', 'a'], text: 'Select' },
  select: { kbd: 'Enter', pad: ['A', 'a'], text: 'Race' },
  buy: { kbd: 'Enter', pad: ['A', 'a'], text: 'Buy' },
  back: { kbd: 'Esc', pad: ['B', 'b'], text: 'Back' },
  adjust: { kbd: '← →', pad: ['◀ ▶', ''], text: 'Adjust' },
};

export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e;
};

/** Hosts one focusable screen at a time; works with keyboard, gamepad and mouse. */
export class MenuHost {
  private cur: Screen | null = null;
  private prompts = h('div', 'prompts');
  device: Device = 'kbd';
  constructor(private root: HTMLElement, private audio: AudioSys) {}

  get active() { return this.cur !== null; }

  show(s: Screen) {
    this.close();
    this.cur = s; s.focus = Math.min(s.focus ?? 0, Math.max(0, s.items.length - 1));
    s.items.forEach((it, i) => {
      it.el.addEventListener('mouseenter', () => this.setFocus(i));
      it.el.addEventListener('click', () => { this.setFocus(i); this.audio.ui(true); it.onConfirm?.(); });
    });
    s.el.appendChild(this.prompts);
    this.root.appendChild(s.el);
    this.setFocus(s.focus, true);
    this.renderPrompts();
  }

  close() { if (this.cur) { this.cur.el.remove(); this.cur = null; } }

  private setFocus(i: number, silent = false) {
    const s = this.cur; if (!s || !s.items.length) return;
    s.items[s.focus ?? 0]?.el.classList.remove('focus');
    s.focus = (i + s.items.length) % s.items.length;
    s.items[s.focus].el.classList.add('focus');
    s.items[s.focus].el.scrollIntoView?.({ block: 'nearest' });
    if (!silent) this.audio.ui();
    s.onFocus?.(s.focus);
  }

  /** Returns true when the action was consumed by the menu. */
  nav(a: NavAction): boolean {
    const s = this.cur; if (!s) return false;
    const it = s.items[s.focus ?? 0];
    switch (a) {
      case 'up': this.setFocus((s.focus ?? 0) - 1); return true;
      case 'down': this.setFocus((s.focus ?? 0) + 1); return true;
      case 'left': if (s.horizontal) this.setFocus((s.focus ?? 0) - 1); else if (it?.onLeft) { it.onLeft(); this.audio.ui(); } return true;
      case 'right': if (s.horizontal) this.setFocus((s.focus ?? 0) + 1); else if (it?.onRight) { it.onRight(); this.audio.ui(); } return true;
      case 'confirm': if (it?.onConfirm) { this.audio.ui(true); it.onConfirm(); } return true;
      case 'back': if (s.onBack) { this.audio.ui(); s.onBack(); } return true;
      case 'pause': return true;
      default: return false;
    }
  }

  setDevice(d: Device) { this.device = d; this.renderPrompts(); }

  private renderPrompts() {
    const acts = this.cur?.prompts ?? ['confirm', 'back'];
    this.prompts.innerHTML = acts.map(a => {
      const L = LABELS[a];
      const key = this.device === 'pad' ? `<span class="key ${L.pad[1]}">${L.pad[0]}</span>` : `<span class="key">${L.kbd}</span>`;
      return `<span>${key}${L.text}</span>`;
    }).join('');
  }
}

export function button(label: string, sub: string, onConfirm: () => void, disabled = false): Item {
  const el = h('button', 'btn' + (disabled ? ' disabled' : ''), label + (sub ? `<small>${sub}</small>` : ''));
  return { el, onConfirm: disabled ? undefined : onConfirm };
}
