import { CUTSCENE_CAPTIONS, CUTSCENE_LENGTH, type Caption } from '../data/cutsceneScript';
import { spoken, titleCard, type TitleCard } from '../data/titleCards';
import { h } from './menu';
import { comfort } from '../render/comfort';
import { barFor } from '../render/letterbox';

/** CH-07 and fire-control stay on one line (a word joiner after each hyphen: a line may otherwise end there) */
const unbroken = (s: string) => s.replace(/(\S)-(?=\S)/g, '$1-\u2060');

/** the skip prompt shows for this long as a scene opens, and again after any press */
export const SKIP_SHOWN = 4.5;
/** presses this soon after the scene opens are left over from the menu before it */
export const SKIP_DEAF = 0.6;

/**
 * Everything over the picture of a cut-scene: the wide frame's bars, titles, subtitles (in the bottom bar, clear of the
 * picture, wherever the bar is tall enough), the skip prompt, flashes and fades.
 */
export class CutsceneUi {
  readonly el = h('div', 'cutscene');
  /** the picture between the bars: what is in here is cut off by them */
  private pic = h('div', 'cpic');
  private sub = h('div', 'csub'); private place = h('div', 'cplace'); private title = h('div', 'ctitle'); private skip: HTMLElement;
  private flashEl = h('div', 'cflash'); private fade = h('div', 'cfade'); private dim = h('div', 'cdim'); private shade = h('div', 'cshade');
  /** a scene's own dip to black, under the titles (a title card can read over it) */
  private dipEl = h('div', 'cfade');
  private shown = -1; private caps: Caption[] = CUTSCENE_CAPTIONS; private length = CUTSCENE_LENGTH; private cards: (TitleCard | null)[] = [];
  private teller?: { name: string; color: string }; private tellerT = 0; private size = ''; private last = 0;
  private skipT = 0; private age = 0;
  /** 0..1: how far a centred title is up. The picture behind it is softened and darkened by as much (render/film.ts). */
  titleLevel = 0;
  /** a title came up, for the sound under it */
  onTitle: ((card: TitleCard) => void) | null = null;

  constructor(private onSkip: () => void) {
    this.skip = h('div', 'cskip', '<span class="k-key"><b class="key">Enter</b> skip</span><span class="k-pad"><b class="key a">A</b> skip</span><span class="k-touch">Tap to skip</span>');
    this.dipEl.style.opacity = '0';
    this.pic.append(h('div', 'cvig'), this.dipEl, this.dim, this.shade, this.place, this.title, this.flashEl);
    this.el.append(this.pic, h('div', 'lb top'), h('div', 'lb bot'), this.sub, this.fade, this.skip);
    this.el.addEventListener('click', () => this.press());
    // (fetched ahead of the first title, so it never shows in another face first)
    try { void document.fonts?.load('600 40px "SW Title"'); void document.fonts?.load('500 24px "SW Text"'); } catch { /* the fallback faces do */ }
  }
  /**
   * `caps`: the captions told from the player's people's side (see captionsFor); `length`: the scene's, for the fade out;
   * `teller`: who is telling it (your people's mentor), named as it opens. `plain`: no film finish (the Low preset), so
   * the darker corners and the dimming behind a title are done here.
   */
  show(root: HTMLElement, caps: Caption[] = CUTSCENE_CAPTIONS, length = CUTSCENE_LENGTH, teller?: { name: string; color: string }, plain = false) {
    this.caps = caps; this.length = length; this.shown = -1; this.teller = teller; this.cards = caps.map(c => (c.big ? titleCard(c.text, c.t0) : null));
    this.sub.className = 'csub'; this.place.className = 'cplace'; this.title.className = 'ctitle'; this.titleLevel = 0; this.last = 0;
    this.skipT = SKIP_SHOWN; this.age = 0; this.size = '';
    this.el.classList.toggle('plain', plain); this.el.style.setProperty('--tc', teller?.color ?? 'var(--pink)');
    // (a scene that opens without saying where it is still says who is telling it)
    this.tellerT = 0; if (teller && !this.cards.some(c => c?.kind === 'place')) this.tellerT = 5;
    if (this.tellerT) this.place.innerHTML = `<div class="by">Told by ${teller!.name}</div>`;
    this.fit(); root.append(this.el);
  }
  hide() { this.el.remove(); }

  /**
   * Enter, A, Back or a tap. While the prompt is up it skips; otherwise it brings the prompt up, so a stray press (or a
   * cat) doesn't end a story you were watching.
   */
  press() {
    if (this.age < SKIP_DEAF) return;
    if (this.skipT > 0) this.onSkip(); else this.skipT = SKIP_SHOWN;
  }

  /** the bars' height, and whether two lines of subtitle fit in one */
  private fit() {
    const key = `${innerWidth}x${innerHeight}`; if (key === this.size) return; this.size = key;
    const bar = barFor(innerWidth, innerHeight), ts = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ts')) || 1;
    const t = Math.max(Math.min(innerHeight * 0.01, innerWidth * 0.0062), 6) * ts;
    this.el.style.setProperty('--bar', `${(bar * 100).toFixed(2)}%`); this.el.style.setProperty('--barv', `${(bar * innerHeight).toFixed(1)}px`);
    this.el.classList.toggle('thin', bar * innerHeight < t * 8);
  }

  /** a white flash (the Dauntless breaking, the exchange going up); `strength`: how white it starts (0..1) */
  flash(strength = 0.95) { this.flashEl.style.setProperty('--fl', String(strength * (comfort.calm ? 0.25 : 1))); this.flashEl.classList.remove('go'); void this.flashEl.offsetWidth; this.flashEl.classList.add('go'); }

  private put(i: number) {
    const c = this.caps[i], card = this.cards[i];
    this.sub.classList.remove('show'); this.place.classList.remove('show'); this.title.classList.remove('show');
    if (!c) return;
    if (!card) {
      const { who, line } = spoken(c.text);
      this.sub.replaceChildren(); const p = h('p'); if (who) { const n = h('span', 'who'); n.textContent = who; p.append(n); } p.append(unbroken(line)); this.sub.append(p);
      this.sub.classList.add('show'); return;
    }
    const at = card.kind === 'place' ? this.place : this.title; at.replaceChildren();
    const row = (cls: string, text?: string) => { if (!text) return; const d = h('div', cls), s = h('span'); s.textContent = unbroken(text); d.append(s); at.append(d); };
    if (card.rows) card.rows.forEach((r, k) => { row('lrow', r); (at.lastChild as HTMLElement).style.setProperty('--i', String(k)); });
    else {
      row('over', card.over); row('main', card.main); row('sub', card.sub);
      if (card.kind === 'place' && this.teller) row('by', `Told by ${this.teller.name}`);
    }
    at.className = card.kind === 'place' ? 'cplace' : `ctitle ${card.kind}${card.main.length > 26 ? ' long' : ''}`;
    void at.offsetWidth; at.classList.add('show');
    this.onTitle?.(card);
  }

  /** `dip`: the scene's own dip to black (0..1), for a cut between times */
  update(t: number, dip = 0) {
    const dt = Math.max(0, Math.min(0.1, t - this.last)); this.last = t; this.age += dt; this.fit();
    const i = this.caps.findIndex(c => t >= c.t0 && t < c.t1);
    if (i !== this.shown) { this.shown = i; this.put(i); }
    if (this.tellerT > 0) { this.tellerT -= dt; this.place.classList.toggle('show', this.tellerT > 0 && t > 0.8); }
    const k = this.cards[i]?.kind, want = k === 'chapter' || k === 'line' ? 1 : k === 'log' ? 1 : 0;
    this.titleLevel += (want - this.titleLevel) * (1 - Math.exp(-dt * (want ? 3.2 : 4)));
    this.dim.style.opacity = this.titleLevel.toFixed(3); this.shade.classList.toggle('show', this.place.classList.contains('show'));
    this.skipT = Math.max(0, this.skipT - dt); this.skip.classList.toggle('show', this.skipT > 0 && this.age > 0.3);
    // fade in from black, fade out at the end
    this.fade.style.opacity = String(Math.max(0, 1 - t / 1.2, (t - (this.length - 1.4)) / 1.4));
    this.dipEl.style.opacity = String(dip);
  }
}
