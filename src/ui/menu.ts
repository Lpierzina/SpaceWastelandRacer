import type { Device, NavAction } from '../core/input';
import type { AudioSys } from '../core/audio';

export interface Item {
  el: HTMLElement; onConfirm?: () => void; onLeft?: () => void; onRight?: () => void;
  /** On touch screens the first tap only selects; a second tap confirms (racer cards, purchases). */
  twoTap?: boolean;
}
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
export type PromptAction = 'confirm' | 'back' | 'adjust' | 'buy' | 'select' | 'change' | 'slot' | 'ship';

const LABELS: Record<PromptAction, { kbd: string; pad: [string, string]; text: string; touch: string }> = {
  confirm: { kbd: 'Enter', pad: ['A', 'a'], text: 'Select', touch: '' },
  select: { kbd: 'Enter', pad: ['A', 'a'], text: 'Select', touch: 'Tap the selected card again to choose it' },
  buy: { kbd: 'Enter', pad: ['A', 'a'], text: 'Buy', touch: 'Tap a part twice to buy' },
  back: { kbd: 'Esc', pad: ['B', 'b'], text: 'Back', touch: '‹ Back' },
  adjust: { kbd: '← →', pad: ['◀ ▶', ''], text: 'Adjust', touch: 'Tap ◀ ▶ to adjust' },
  change: { kbd: 'Enter', pad: ['A', 'a'], text: 'Change', touch: 'Tap a key or button to change it' },
  ship: { kbd: '← →', pad: ['◀ ▶', ''], text: 'Change ship', touch: 'Tap ◀ ▶ to change ship' },
  slot: { kbd: '← →', pad: ['◀ ▶', ''], text: 'Pick one', touch: '' },
};
const PROMPT_NAV: Partial<Record<PromptAction, NavAction>> = { confirm: 'confirm', select: 'confirm', buy: 'confirm', change: 'confirm', back: 'back' };

export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e;
};

/** Hosts one focusable screen at a time; works with keyboard, gamepad and mouse. */
export class MenuHost {
  private cur: Screen | null = null;
  private armed = -1;
  private prompts = h('div', 'prompts');
  device: Device = 'kbd';
  /** where the mouse last was: only one that moves takes the focus, not one a new screen (or a scroll) puts an item under */
  private mouse = [NaN, NaN];
  constructor(private root: HTMLElement, private audio: AudioSys) {
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') this.mouse = [e.clientX, e.clientY]; });
    // prompt chips are buttons too, so Back is always reachable by mouse or touch
    this.prompts.addEventListener('click', e => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act as NavAction | undefined;
      if (a) this.nav(a);
    });
  }

  get active() { return this.cur !== null; }
  get onTitle() { return !!this.cur?.el.classList.contains('title'); }
  /** the item with the focus */
  get focused() { return this.cur?.focus ?? 0; }

  show(s: Screen) {
    this.close();
    this.cur = s; this.armed = -1; s.focus = Math.min(s.focus ?? 0, Math.max(0, s.items.length - 1));
    s.items.forEach((it, i) => {
      it.el.addEventListener('pointermove', e => {
        if (e.pointerType === 'mouse' && s.focus !== i && (e.clientX !== this.mouse[0] || e.clientY !== this.mouse[1])) this.setFocus(i);
      });
      it.el.addEventListener('click', e => {
        const dir = (e.target as HTMLElement).closest<HTMLElement>('[data-dir]')?.dataset.dir;
        if (dir && (it.onLeft || it.onRight)) { this.setFocus(i, true); this.audio.ui(); (dir === '-1' ? it.onLeft : it.onRight)?.(); return; }
        // touch: the first tap on a two-tap item only arms it (keyboard/pad focus does not count)
        const armed = this.armed === i;
        this.setFocus(i, s.focus === i);
        if (it.twoTap && this.device === 'touch' && !armed) { this.armed = i; return; }
        if (it.onConfirm) { this.audio.ui(true); it.onConfirm(); }
      });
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
    // a panel beside the items can run past the last one (larger text): on the last item show the end of the screen,
    // on the first its top, so a controller can reach everything there is to read
    if (!s.horizontal && s.items.length > 1 && (s.focus === 0 || s.focus === s.items.length - 1)) {
      s.el.scrollTo?.({ top: s.focus ? s.el.scrollHeight : 0 });
    }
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
      const L = LABELS[a], nav = PROMPT_NAV[a];
      const attr = nav ? ` data-act="${nav}" role="button"` : '';
      if (this.device === 'touch') return L.touch ? `<span class="${nav === 'back' ? 'chip' : 'hint'}"${nav === 'back' ? attr : ''}>${L.touch}</span>` : '';
      const key = this.device === 'pad' ? `<span class="key ${L.pad[1]}">${L.pad[0]}</span>` : `<span class="key">${L.kbd}</span>`;
      return `<span${attr}>${key}${L.text}</span>`;
    }).join('');
  }
}

export function button(label: string, sub: string, onConfirm: () => void, disabled = false): Item {
  const el = h('button', 'btn' + (disabled ? ' disabled' : ''), label + (sub ? `<small>${sub}</small>` : ''));
  return { el, onConfirm: disabled ? undefined : onConfirm };
}
