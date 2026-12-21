import { CUTSCENE_CAPTIONS, CUTSCENE_LENGTH, type Caption } from '../data/cutsceneScript';
import { h } from './menu';
import { comfort } from '../render/comfort';

/** Letterbox bars, captions, a skip hint and fades over the campaign cut-scene. */
export class CutsceneUi {
  readonly el = h('div', 'cutscene');
  private caption = h('div', 'cap'); private teller = h('div', 'teller'); private flashEl = h('div', 'cflash'); private fade = h('div', 'cfade');
  /** a scene's own dip to black, under the captions (a line can read over it, as a title card) */
  private dipEl = h('div', 'cfade');
  private shown = -1; private caps: Caption[] = CUTSCENE_CAPTIONS; private length = CUTSCENE_LENGTH;
  constructor(onSkip: () => void) {
    const skip = h('div', 'cskip', '<span class="k-key"><b class="key">Enter</b> skip</span><span class="k-pad"><b class="key a">A</b> skip</span><span class="k-touch">Tap to skip</span>');
    this.dipEl.style.opacity = '0';
    this.el.append(h('div', 'lb top'), h('div', 'lb bot'), this.dipEl, this.teller, this.caption, this.flashEl, this.fade, skip);
    this.el.addEventListener('click', onSkip);
  }
  /**
   * `caps`: the captions told from the player's people's side (see captionsFor); `length`: the scene's, for the fade out;
   * `teller`: who is telling it (your people's mentor), shown small in the top bar.
   */
  show(root: HTMLElement, caps: Caption[] = CUTSCENE_CAPTIONS, length = CUTSCENE_LENGTH, teller?: { name: string; color: string }) {
    this.caps = caps; this.length = length; this.shown = -1; this.caption.className = 'cap'; root.append(this.el);
    this.teller.textContent = teller ? `TOLD BY ${teller.name.toUpperCase()}` : ''; this.teller.style.setProperty('--tc', teller?.color ?? '#fff');
  }
  hide() { this.el.remove(); }
  /** a white flash (the Dauntless breaking, the exchange going up); `strength`: how white it starts (0..1) */
  flash(strength = 0.95) { this.flashEl.style.setProperty('--fl', String(strength * (comfort.calm ? 0.25 : 1))); this.flashEl.classList.remove('go'); void this.flashEl.offsetWidth; this.flashEl.classList.add('go'); }
  /** `dip`: the scene's own dip to black (0..1), for a cut between times */
  update(t: number, dip = 0) {
    const i = this.caps.findIndex(c => t >= c.t0 && t < c.t1);
    if (i !== this.shown) {
      this.shown = i;
      const c = this.caps[i];
      this.caption.className = 'cap';
      if (c) { this.caption.textContent = c.text; void this.caption.offsetWidth; this.caption.className = `cap show${c.big ? ' big' : ''}`; }
    }
    // fade in from black, fade out at the end
    this.fade.style.opacity = String(Math.max(0, 1 - t / 1.2, (t - (this.length - 1.4)) / 1.4));
    this.dipEl.style.opacity = String(dip);
  }
}
