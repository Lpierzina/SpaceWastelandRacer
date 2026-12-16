import { button, h, type Item } from './menu';
import type { AppApi } from './screens';
import { CONTROLS, controlsFor } from '../data/controls';
import { CREDITS } from '../data/credits';
import { GAME_VERSION } from '../version';
import { defaultSave, parseSave, serialize } from '../core/save';
import { resetParts } from '../game/economy';

/** Controls, How to play, Save data and Credits. */
export class ExtraScreens {
  constructor(private app: AppApi) {}

  /** every control on every device, side by side */
  controls(onBack: () => void) {
    const el = h('div', 'screen solid'); el.append(h('h2', '', 'CONTROLS'));
    const dev = this.app.menu.device;
    const col = (d: 'kbd' | 'pad' | 'touch') => (d === dev ? ' class="cur"' : '');
    const table = h('div', 'ctl-table');
    table.innerHTML = `<table><thead><tr><th></th><th${col('kbd')}>Keyboard and mouse</th><th${col('pad')}>Gamepad</th><th${col('touch')}>Touch</th></tr></thead><tbody>
      ${CONTROLS.map(r => `<tr><th>${r.action}</th><td${col('kbd')}>${r.kbd}</td><td${col('pad')}>${r.pad}</td><td${col('touch')}>${r.touch}</td></tr>`).join('')}</tbody></table>
      <p class="ctl-tips">Throttle is always on: you steer, brake, boost and pick your moment for the ability.
      Boost burns the bar and refills slowly; gates, boost pads and near misses top it up.
      Touch: <b>Invert Y</b>, <b>Touch steering</b> and <b>Tilt sensitivity</b> are in Settings.</p>`;
    const back = button('Back', '', onBack);
    const menu = h('div', 'menu'); menu.append(back.el);
    el.append(table, menu);
    this.app.menu.show({ el, items: [back], onBack, prompts: ['back'] });
  }

  /** before your first race (unless the campaign explainer already showed this): the controls for your device */
  howToPlay(onDone: () => void) {
    const keys = controlsFor(this.app.menu.device);
    const el = h('div', 'screen solid camp');
    const box = h('div', 'explain'); box.style.setProperty('--c', '#3ff0ff');
    box.innerHTML = `<div class="step">BEFORE YOU FLY</div><h3>HOW TO PLAY</h3>
      <p>Your throttle is always on. Fly through the gates, keep clear of debris that glows orange in your path, and be first through the <b>checkered gate</b> on the final lap.</p>
      <div class="keys">${keys.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div>
      <p class="small">All the controls are in <b>Settings › Controls</b>. Rivals too fast, or too slow? Change <b>AI difficulty</b> in Settings.</p>`;
    const go = button('Let\'s race', '', onDone);
    const menu = h('div', 'menu menu-row'); menu.append(go.el);
    el.append(box, menu);
    this.app.menu.show({ el, items: [go], onBack: onDone, prompts: ['confirm'] });
  }

  /** export, import and reset */
  saveData(onBack: () => void, note = '') {
    const el = h('div', 'screen solid'); el.append(h('h2', '', 'SAVE DATA'));
    const s = this.app.save;
    const info = h('div', 'tag save-info', `${s.stats.races} races · ${s.stats.wins} wins · ${s.campaign.done.length} campaign missions`);
    const items: Item[] = [
      button('Export save', 'Download your progress as a file, to keep or move to another computer', () => this.exportSave()),
      button('Import save', 'Load a save file. It replaces the progress on this device', () => this.importSave(onBack)),
      button('Reset parts', 'Every part line back to stock, to upgrade again as the Championship goes. Everything else is kept', () => this.confirmResetParts(onBack)),
      button('Reset progress', 'Start over from nothing. Your settings are kept', () => this.confirmReset(onBack)),
      button('Back', '', onBack),
    ];
    const menu = h('div', 'menu'); items.forEach(i => menu.append(i.el));
    el.append(info, menu);
    if (note) el.append(h('div', 'tag save-note', note));
    this.app.menu.show({ el, items, onBack, prompts: ['confirm', 'back'] });
  }

  private exportSave() {
    const blob = new Blob([serialize(this.app.save)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `spacewasters-save-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  private importSave(onBack: () => void) {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0]; if (!file) return;
      const save = parseSave(await file.text());
      if (!save) { this.app.cue('locked'); this.saveData(onBack, 'That file is not a SpaceWasters save.'); return; }
      this.confirm('LOAD THIS SAVE?', `${save.stats.races} races, ${save.stats.wins} wins, ₡${save.credits.toLocaleString()}. The progress on this device is replaced.`, 'Load it',
        () => { this.app.replaceSave(save); this.saveData(onBack, 'Save loaded.'); }, () => this.saveData(onBack));
    };
    input.click();
  }

  private confirmResetParts(onBack: () => void) {
    this.confirm('RESET YOUR PARTS?', 'Engine, thrusters, armor, boost and nanites all go back to stock. Credits already spent are not returned. Your credits, ships, campaign, accomplishments and best laps are kept.', 'Reset parts',
      () => { this.app.replaceSave(resetParts(this.app.save)); this.saveData(onBack, 'Parts reset to stock.'); }, () => this.saveData(onBack));
  }

  private confirmReset(onBack: () => void) {
    this.confirm('RESET ALL PROGRESS?', 'Credits, parts, ships, the campaign, accomplishments and best laps all go back to the start. Export your save first if you might want it back.', 'Reset everything',
      () => { const fresh = defaultSave(); fresh.settings = this.app.save.settings; this.app.replaceSave(fresh); this.saveData(onBack, 'Progress reset.'); }, () => this.saveData(onBack));
  }

  private confirm(title: string, text: string, yes: string, onYes: () => void, onNo: () => void) {
    const el = h('div', 'screen solid'); el.append(h('h2', '', title), h('p', 'confirm-text', text));
    const no = button('Cancel', '', onNo), ok = button(yes, '', onYes);
    const menu = h('div', 'menu'); menu.append(no.el, ok.el); el.append(menu);
    this.app.menu.show({ el, items: [no, ok], focus: 0, onBack: onNo, prompts: ['confirm', 'back'] });
  }

  /** the credits; `roll`: scroll them by on their own (after the championship ending), any button skips */
  credits(onDone: () => void, roll = false) {
    const el = h('div', 'screen solid credits-screen' + (roll ? ' roll' : ''));
    const body = h('div', 'credits-body');
    body.innerHTML = `<div class="credits-logo">SPACE<span>WASTERS</span></div><div class="credits-sub">WRECK RACING · v${GAME_VERSION}</div>
      ${CREDITS.map(c => `<div class="credit"><div class="ct">${c.title}</div>${c.lines.map(l => `<div class="cl">${l}</div>`).join('')}</div>`).join('')}
      <div class="credits-end">THEY CALL US WASTERS · WE RACE ANYWAY</div>`;
    const scroller = h('div', 'credits-scroll'); scroller.append(body);
    const done = button(roll ? 'Continue' : 'Back', '', onDone);
    const menu = h('div', 'menu'); menu.append(done.el);
    el.append(scroller, menu);
    if (roll) body.addEventListener('animationend', () => done.el.classList.add('pulse'));
    this.app.menu.show({ el, items: [done], onBack: onDone, prompts: [roll ? 'confirm' : 'back'] });
  }
}
