import type { NavAction } from '../core/input';
import { h } from './menu';

/**
 * An on-screen keyboard for a controller: the d-pad or stick moves, A types, B deletes, Start (or Done) closes. It types
 * straight into the text box underneath. Used for the multiplayer name and room code when a controller is in use and
 * Steam's own keyboard can't come up (the browser, or the desktop build away from a Steam Deck and Big Picture).
 */
export type Charset = 'name' | 'code' | 'url';
export interface KeyboardOpts { title: string; max: number; charset: Charset }

/** what a key does: a character, or one of the actions on the bottom row */
export type Key = { ch: string } | { act: 'shift' | 'space' | 'delete' | 'done' };

/** the keys, row by row: names take letters (either case), digits, space and . _ -; room codes letters and digits; a
 *  server address lower-case letters, digits and the marks a web address uses */
export function keyLayout(charset: Charset, lower = charset === 'url'): Key[][] {
  const letters = lower ? 'abcdefghijklmnopqrstuvwxyz' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const chars = (s: string): Key[] => [...s].map(ch => ({ ch }));
  const last = charset === 'name' ? '456789._-' : charset === 'url' ? '456789.:/-_' : '456789';
  const rows: Key[][] = [chars(letters.slice(0, 10)), chars(letters.slice(10, 20)), chars(letters.slice(20) + '0123'), chars(last)];
  rows.push(charset === 'name' ? [{ act: 'shift' }, { act: 'space' }, { act: 'delete' }, { act: 'done' }] : [{ act: 'delete' }, { act: 'done' }]);
  return rows;
}

/** the key the d-pad lands on from (r, c): rows wrap, and a shorter row keeps the column where it can */
export function moveKey(rows: Key[][], r: number, c: number, dir: 'up' | 'down' | 'left' | 'right'): [number, number] {
  if (dir === 'left' || dir === 'right') { const n = rows[r].length; return [r, (c + (dir === 'right' ? 1 : -1) + n) % n]; }
  const nr = (r + (dir === 'down' ? 1 : -1) + rows.length) % rows.length;
  // between the letter rows and the shorter action row, keep the same place along the row
  const frac = rows[r].length > 1 ? c / (rows[r].length - 1) : 0;
  const nc = rows[nr].length === rows[r].length ? c : Math.round(frac * (rows[nr].length - 1));
  return [nr, Math.min(nc, rows[nr].length - 1)];
}

/** the text after a character or a delete, within the box's length (room codes in capitals) */
export function typeKey(value: string, key: Key, opts: { max: number; charset: Charset }): string {
  if ('ch' in key) return value.length >= opts.max ? value : value + (opts.charset === 'code' ? key.ch.toUpperCase() : key.ch);
  if (key.act === 'space') return opts.charset === 'name' && value.length < opts.max && value && !value.endsWith(' ') ? value + ' ' : value;
  if (key.act === 'delete') return value.slice(0, -1);
  return value;
}

const LABEL: Record<'space' | 'delete' | 'done', string> = { space: 'Space', delete: 'Delete', done: 'Done' };

export class PadKeyboard {
  private el: HTMLElement | null = null;
  private rows: Key[][] = [];
  private keyEls: HTMLElement[][] = [];
  private r = 0; private c = 0; private lower = false;
  private input: HTMLInputElement | null = null;
  private opts: KeyboardOpts = { title: '', max: 16, charset: 'name' };
  private onDone: () => void = () => {};
  private shown: HTMLElement | null = null;

  constructor(private sound: (confirm?: boolean) => void = () => {}) {}

  /** up, and still on screen (it goes with the screen it was opened on) */
  get open() { return !!this.el?.isConnected; }

  show(root: HTMLElement, input: HTMLInputElement, opts: KeyboardOpts, done: () => void) {
    this.close();
    this.input = input; this.opts = opts; this.onDone = done; this.r = 0; this.c = 0; this.lower = opts.charset === 'url';
    const el = h('div', 'osk');
    el.append(h('div', 'osk-title', opts.title));
    this.shown = h('div', 'osk-text'); el.append(this.shown);
    const grid = h('div', 'osk-keys'); el.append(grid);
    el.append(h('div', 'osk-prompts', '<span><b class="key a">A</b>Type</span><span><b class="key b">B</b>Delete</span><span><b class="key">Start</b>Done</span>'));
    this.el = el;
    this.build(grid);
    // a mouse or a finger can use it too
    el.addEventListener('pointerdown', e => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-r]'); if (!k) return;
      e.preventDefault(); this.r = +k.dataset.r!; this.c = +k.dataset.c!; this.press();
    });
    root.append(el);
    this.refresh();
  }

  close() { this.el?.remove(); this.el = null; this.input = null; }

  /** a menu move while the keyboard is up: true when it used it (it uses everything while open) */
  nav(a: NavAction): boolean {
    if (!this.el) return false;
    if (!this.el.isConnected || !this.input?.isConnected) { this.close(); return false; } // the screen under it has gone
    if (a === 'up' || a === 'down' || a === 'left' || a === 'right') { [this.r, this.c] = moveKey(this.rows, this.r, this.c, a); this.sound(); this.refresh(); }
    else if (a === 'confirm') this.press();
    else if (a === 'back') { if (this.input?.value) this.apply({ act: 'delete' }); else this.finish(); }
    else if (a === 'pause') this.finish();
    return true;
  }

  private build(grid: HTMLElement) {
    this.rows = keyLayout(this.opts.charset, this.lower);
    grid.innerHTML = '';
    this.keyEls = this.rows.map((row, r) => {
      const line = h('div', 'osk-row');
      const els = row.map((k, c) => {
        // the shift key shows the case it switches to
        const label = 'ch' in k ? k.ch : k.act === 'shift' ? (this.lower ? 'ABC' : 'abc') : LABEL[k.act];
        const b = h('span', 'k' + ('act' in k ? ` act ${k.act}` : ''), label);
        b.dataset.r = String(r); b.dataset.c = String(c);
        line.append(b); return b;
      });
      grid.append(line); return els;
    });
  }

  private press() {
    const k = this.rows[this.r]?.[this.c]; if (!k) return;
    if ('act' in k && k.act === 'done') { this.finish(); return; }
    if ('act' in k && k.act === 'shift') { this.lower = !this.lower; this.build(this.el!.querySelector('.osk-keys')!); this.sound(); this.refresh(); return; }
    this.apply(k);
  }

  private apply(k: Key) {
    const inp = this.input; if (!inp) return;
    const v = typeKey(inp.value, k, this.opts);
    if (v !== inp.value) { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); }
    this.sound(true); this.refresh();
  }

  private finish() { const done = this.onDone; this.sound(true); this.close(); done(); }

  private refresh() {
    if (!this.el) return;
    this.keyEls.forEach((row, r) => row.forEach((e, c) => e.classList.toggle('focus', r === this.r && c === this.c)));
    const v = this.input?.value ?? '';
    this.shown!.innerHTML = `${v.replace(/[&<>]/g, ch => `&#${ch.charCodeAt(0)};`)}<i class="caret"></i><span class="n">${v.length} / ${this.opts.max}</span>`;
  }
}
