import { DEMO, DEMO_CIRCUITS, STEAM_URL, circuitInEdition, quickRaceOpen } from '../edition';
import { CIRCUITS, missionById, circuitById } from '../data/campaign';
import { TRACKS } from '../data/tracks';
import { SHIPS, shipOwner } from '../data/ships';
import { button, h, type Item } from './menu';
import type { AppApi } from './screens';
import { controlRows, controlsFor } from '../data/controls';
import { BIND_ACTIONS, BIND_LABEL, MAX_BINDS, assign, bindName, defaultBindings, optional, sameBindings, unassign, type BindAction, type BindDevice } from '../core/bindings';
import type { CaptureResult } from '../core/input';
import { CREDITS } from '../data/credits';
import { GAME_VERSION } from '../version';
import { RACE_SPEEDS, TEXT_SCALES, defaultSave, parseSave, serialize } from '../core/save';
import { resetParts } from '../game/economy';
import type { ShopState } from '../platform/types';

/** what the unlock screen says of how the last thing asked of the phone's shop went */
const SHOP_NOTES: Record<ShopState['note'], string> = {
  '': '', busy: '',
  offline: 'Google Play can\'t be reached. Check your connection, and that you are signed in to the Play Store, then try again.',
  failed: 'The purchase did not go through. Try again, or look at your payment methods in Google Play.',
  nothing: 'There is no purchase of the full game on this Google account.',
};

/** Controls, How to play, Save data, the full game and Credits. */
export class ExtraScreens {
  constructor(private app: AppApi) {}

  /**
   * Every control on every device, side by side, and the race controls' keys and buttons to change: pick an action,
   * ← → picks which of its keys (or + for one more), confirm and press the new one. The current device's column is the
   * one that changes (a click on a key or button picks it directly).
   */
  controls(onBack: () => void, focus = 0, note = '', bad = false) {
    const s = this.app.save.settings;
    const el = h('div', 'screen solid'); el.append(h('h2', '', 'CONTROLS'));
    const dev = this.app.menu.device;
    const edits = (): BindDevice => (this.app.menu.device === 'pad' ? 'pad' : 'kbd');
    const col = (d: 'kbd' | 'pad' | 'touch') => (d === dev ? ' class="cur"' : '');
    const rows = controlRows(s.bindings);
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const MOUSE: Partial<Record<BindAction, string>> = { boost: 'or hold the left mouse button', ability: 'or the right mouse button' };
    const chips = (d: BindDevice, a: BindAction) => {
      const xs = s.bindings[d][a] as (string | number)[];
      return xs.map((x, i) => `<span class="bk-chip" data-dev="${d}" data-slot="${i}">${esc(bindName(d, x))}</span>`).join('')
        + (xs.length < MAX_BINDS ? `<span class="bk-chip add" data-dev="${d}" data-slot="${xs.length}" title="Add one">+</span>` : '')
        + (d === 'kbd' && MOUSE[a] ? `<small>${MOUSE[a]}</small>` : '');
    };
    const table = h('div', 'ctl-table');
    const tbl = h('table', 'binds');
    tbl.innerHTML = `<thead><tr><th></th><th${col('kbd')}>Keyboard and mouse</th><th${col('pad')}>Gamepad</th><th${col('touch')}>Touch</th></tr></thead>`;
    const body = h('tbody');
    const items: Item[] = [];
    let slot = 0; let pick: { dev: BindDevice; slot: number } | null = null;
    const count = (a: BindAction) => Math.min(MAX_BINDS, s.bindings[edits()][a].length + 1); // the slots, + included
    const mark = () => {
      tbl.querySelectorAll('.bk-chip.sel').forEach(c => c.classList.remove('sel'));
      const i = cur(); if (i < 0 || this.app.menu.device === 'touch') return;
      slot = Math.min(slot, count(BIND_ACTIONS[i]) - 1);
      items[i].el.querySelector(`.bk-chip[data-dev="${edits()}"][data-slot="${slot}"]`)?.classList.add('sel');
    };
    let focused = focus;
    const cur = () => (focused < BIND_ACTIONS.length ? focused : -1);
    const touchText: Record<BindAction, string> = {
      left: rows[0].touch, right: '', up: '', down: '', brake: rows[3].touch, boost: rows[1].touch, reserve: rows[2].touch, ability: rows[4].touch, voice: 'The microphone at the top, once you\'re in a voice chat',
    };
    BIND_ACTIONS.forEach((a, i) => {
      const tr = h('tr', 'bind');
      tr.innerHTML = `<th>${BIND_LABEL[a]}</th><td${col('kbd')}>${chips('kbd', a)}</td><td${col('pad')}>${chips('pad', a)}</td>`
        + (a === 'left' ? `<td rowspan="4"${col('touch')}>${touchText.left}</td>` : touchText[a] ? `<td${col('touch')}>${touchText[a]}</td>` : '');
      // a click on a key or button picks it; the row's own click (MenuHost) then starts the wait
      tr.querySelectorAll<HTMLElement>('.bk-chip').forEach(c => c.addEventListener('click', () => { pick = { dev: c.dataset.dev as BindDevice, slot: Number(c.dataset.slot) }; }));
      body.append(tr);
      items.push({
        el: tr,
        onLeft: () => { slot = Math.max(0, slot - 1); mark(); },
        onRight: () => { slot = Math.min(count(a) - 1, slot + 1); mark(); },
        onConfirm: () => {
          const p = pick; pick = null;
          if (!p && this.app.menu.device === 'touch') return; // a tap beside the keys: nothing to change
          wait(a, i, p ?? { dev: edits(), slot });
        },
      });
    });
    for (const r of rows.slice(5)) {
      const tr = h('tr', 'fixed');
      tr.innerHTML = `<th>${r.action}</th><td${col('kbd')}>${r.kbd}</td><td${col('pad')}>${r.pad}</td><td${col('touch')}>${r.touch}</td>`;
      body.append(tr);
    }
    tbl.append(body); table.append(tbl);
    const tips = h('p', 'ctl-tips', `Pick an action and press <b>${dev === 'pad' ? 'A' : 'Enter'}</b> to change it, then the new
      ${dev === 'pad' ? 'button' : 'key'}; ${dev === 'pad' ? '◀ ▶' : '← →'} picks which one, <b>+</b> adds another. One taken from
      another action moves over, or swaps if it was that action's only one. Pause, the menus and the mouse keep theirs.
      Throttle is always on. <b>Invert Y</b>, <b>Steering assist</b> and the touch options are in Settings.`);
    const reset = (d: BindDevice) => () => {
      s.bindings = { ...s.bindings, [d]: defaultBindings()[d] };
      this.app.applySettings(); this.app.persist();
      this.controls(onBack, items.length - (d === 'kbd' ? 3 : 2), d === 'kbd' ? 'Keys back to the defaults' : 'Buttons back to the defaults');
    };
    const def = defaultBindings();
    const back = () => { this.app.cancelCapture(); onBack(); };
    items.push(
      button('Reset keys', '', reset('kbd'), sameBindings(s.bindings, def, 'kbd')),
      button('Reset buttons', '', reset('pad'), sameBindings(s.bindings, def, 'pad')),
      button('Back', '', back),
    );
    const menu = h('div', 'menu menu-row'); items.slice(BIND_ACTIONS.length).forEach(i => menu.append(i.el));
    const noteEl = h('div', 'tag bind-note' + (bad ? ' bad' : ''), note ? esc(note) : '&nbsp;');
    el.append(table, noteEl, tips, menu);

    /** the wait for the new key or button, over the whole screen */
    const wait = (a: BindAction, i: number, p: { dev: BindDevice; slot: number }) => {
      const xs = s.bindings[p.dev][a] as (string | number)[], now = xs[p.slot];
      const kbd = p.dev === 'kbd', name = BIND_LABEL[a];
      const box = h('div', 'bind-wait');
      box.innerHTML = `<div class="explain"><div class="step">${kbd ? 'KEYBOARD' : 'CONTROLLER'}</div><h3>${name.toUpperCase()}</h3>
        <p>Press the ${kbd ? 'key' : 'button'} for ${name.toLowerCase()}${now !== undefined ? ` (now <b>${esc(bindName(p.dev, now))}</b>)` : ''}.</p>
        <p class="small">${kbd ? 'Esc' : 'Start'} cancels${now !== undefined && (xs.length > 1 || optional(a)) ? ` · ${kbd ? 'Backspace' : 'View'} takes it off` : ''}</p></div>`;
      const row = h('div', 'menu menu-row');
      const cancel = h('button', 'btn', 'Cancel'); cancel.addEventListener('click', () => this.app.cancelCapture());
      row.append(cancel);
      if (now !== undefined && (xs.length > 1 || optional(a))) {
        const off = h('button', 'btn', 'Take it off');
        off.addEventListener('click', () => { takeOff = true; this.app.cancelCapture(); });
        row.append(off);
      }
      box.firstElementChild!.append(row);
      el.append(box);
      let takeOff = false;
      const done = (r: CaptureResult) => {
        box.remove();
        if ('cancel' in r && !takeOff) return;
        const res = 'set' in r ? assign(s.bindings, p.dev, a, p.slot, r.set) : unassign(s.bindings, p.dev, a, p.slot);
        if (res.ok && res.bindings !== s.bindings) { s.bindings = res.bindings; this.app.applySettings(); this.app.persist(); }
        else if (!res.ok && res.note) this.app.cue('locked');
        this.controls(onBack, i, res.note || (res.ok ? `${name}: ${(s.bindings[p.dev][a] as (string | number)[]).map(x => bindName(p.dev, x)).join(', ') || 'none'}` : ''), !res.ok);
      };
      this.app.captureBinding(p.dev, done);
    };

    this.app.menu.show({ el, items, focus, onBack: back, prompts: ['change', 'slot', 'back'], onFocus: i => { focused = i; mark(); } });
    mark();
  }

  /**
   * Settings › Accessibility: text size, reduce flashing, colour-blind signals, and the other settings that make the
   * game easier to take in (some are also in Settings). Every change applies at once.
   */
  accessibility(onBack: () => void, focus = 0) {
    const s = this.app.save.settings;
    if (!this.app.save.tips.includes('flash')) { this.app.save.tips.push('flash'); this.app.persist(); } // the title's warning has done its job
    const el = h('div', 'screen solid'); el.append(h('h2', '', 'ACCESSIBILITY'));
    const redraw = (i: number) => { this.app.applySettings(); this.app.persist(); this.accessibility(onBack, i); };
    const row = (label: string, val: string, step: (d: number) => void): Item => {
      const e = h('div', 'btn set', `<span>${label}</span><span class="val"><b class="arr" data-dir="-1">◀</b><span>${val}</span><b class="arr" data-dir="1">▶</b></span>`);
      return { el: e, onLeft: () => step(-1), onRight: () => step(1), onConfirm: () => step(1) };
    };
    const tog = (label: string, k: 'reduceFlashing' | 'colourSignals' | 'cameraShake' | 'steeringAssist' | 'cornerCalls', i: number) =>
      row(label, s[k] ? 'ON' : 'OFF', () => { s[k] = !s[k]; redraw(i); });
    const ti = () => Math.max(0, TEXT_SCALES.findIndex(t => t.value === s.textScale));
    const sp = () => Math.max(0, RACE_SPEEDS.findIndex(r => Math.abs(r.value - s.raceSpeed) < 0.01));
    const items: Item[] = [
      row('Text size', TEXT_SCALES[ti()].label, d => { s.textScale = TEXT_SCALES[Math.min(TEXT_SCALES.length - 1, Math.max(0, ti() + d))].value; redraw(0); }),
      tog('Reduce flashing', 'reduceFlashing', 1),
      tog('Colour-blind signals', 'colourSignals', 2),
      tog('Camera shake', 'cameraShake', 3),
      tog('Steering assist', 'steeringAssist', 4),
      tog('Corner calls', 'cornerCalls', 5),
      row('Race speed', RACE_SPEEDS[sp()].label, d => { s.raceSpeed = RACE_SPEEDS[Math.min(RACE_SPEEDS.length - 1, Math.max(0, sp() + d))].value; redraw(6); }),
      button('Controls', 'Change the keys and buttons', () => this.controls(() => this.accessibility(onBack, 7))),
      button('Back', '', onBack),
    ];
    const HELP = [
      'Every text in the menus, the HUD and the cut-scene captions: Standard, Large (+15%) or Largest (+30%)',
      'Explosions, lightning, flak, the bomb, the Veil Heart\'s pulse and the finish flash are dimmed to a third; nothing blinks faster than twice a second',
      'Lights that mean go, closing and shut (the Ashfall crushers, the Halcyon launch, the Cinder flares) turn blue, yellow and vermilion instead of green, amber and red',
      'Bumps, hits and blasts shake the camera',
      'A gentle nudge away from debris you are about to clip',
      'Pace notes for the bends ahead and a heads-up before every hazard section',
      'Every ship, yours and the rivals\', at 80%, 90% or 100% of full speed',
      'Put boost, brake, the ability and steering on the keys and buttons you want',
      '',
    ];
    const menu = h('div', 'menu settings a11y'); items.forEach(i => menu.append(i.el));
    const help = h('div', 'tag controls-help a11y-help');
    el.append(help, menu); // the help under the title, where larger text can't push it off the screen
    this.app.menu.show({ el, items, focus, onBack, prompts: ['adjust', 'back'], onFocus: i => { help.textContent = HELP[i] ?? ''; } });
  }

  /** before your first race (unless the campaign explainer already showed this): the controls for your device */
  howToPlay(onDone: () => void) {
    const keys = controlsFor(this.app.menu.device, this.app.save.settings.bindings);
    const el = h('div', 'screen solid camp');
    const box = h('div', 'explain'); box.style.setProperty('--c', '#3ff0ff');
    box.innerHTML = `<div class="step">BEFORE YOU FLY</div><h3>HOW TO PLAY</h3>
      <p>Your throttle is always on. Fly through the gate rings: each one gives you boost, and the further back you are, the more it gives. Keep clear of debris that glows orange in your path. You have 3 charges of your <b>ability</b>; they come back with time, and one every lap. Be first through the <b>checkered gate</b> on the final lap.</p>
      <p>Your green <b>Reserves</b> are faster than your boost, but never refill. Hit them just after a <b>near miss</b> to spin: a burst of speed and a little boost.</p>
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
    const text = serialize(this.app.save), name = `spacewasters-save-${new Date().toISOString().slice(0, 10)}.json`;
    const { saveFile } = this.app.platform.info;
    if (saveFile) { saveFile(name, text); return; }
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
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
    this.confirm('RESET YOUR PARTS?', 'Every ship goes back to stock: engine, thrusters, armor, boost and nanites. Credits already spent are not returned. Your credits, ships, campaign, accomplishments and best laps are kept.', 'Reset parts',
      () => { this.app.replaceSave(resetParts(this.app.save)); this.saveData(onBack, 'Parts reset to stock.'); }, () => this.saveData(onBack));
  }

  private confirmReset(onBack: () => void) {
    this.confirm('RESET ALL PROGRESS?', 'Credits, parts, ships, the campaign, accomplishments, best laps and ghosts all go back to the start. Export your save first if you might want it back (ghosts are not in the file).', 'Reset everything',
      () => { const fresh = defaultSave(); fresh.settings = this.app.save.settings; this.app.replaceSave(fresh); this.app.clearGhosts(); this.saveData(onBack, 'Progress reset.'); }, () => this.saveData(onBack));
  }

  private confirm(title: string, text: string, yes: string, onYes: () => void, onNo: () => void) {
    const el = h('div', 'screen solid'); el.append(h('h2', '', title), h('p', 'confirm-text', text));
    const no = button('Cancel', '', onNo), ok = button(yes, '', onYes);
    const menu = h('div', 'menu'); menu.append(no.el, ok.el); el.append(menu);
    this.app.menu.show({ el, items: [no, ok], focus: 0, onBack: onNo, prompts: ['confirm', 'back'] });
  }

  /**
   * What the free part holds and what the full game adds (no story beyond circuit 2). In the demo: how a save carries
   * over, and the store page once there is one. In the phone app: the one payment that unlocks it.
   */
  fullGame(onBack: () => void, focus = 0) {
    const el = h('div', 'screen solid fullgame'), { shop } = this.app.platform;
    const { tracks, ships, more } = this.adds();
    const list = (xs: string[]) => xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs.join('');
    const two = (n: number) => String(n).padStart(2, '0');
    const box = h('div', 'panel fg-box'), state = shop?.state();
    box.innerHTML = `<div class="credits-logo">SPACE<span>WASTERS</span></div><div class="credits-sub">WRECK RACING · FREE ${DEMO ? 'DEMO' : 'VERSION'} · v${GAME_VERSION}</div>
      <div class="fg-cols">
        <div><div class="ct">${DEMO ? 'IN THIS DEMO' : 'FREE'}</div>
          <div class="cl">Campaign circuits ${two(1)} and ${two(DEMO_CIRCUITS)}, about an hour</div>
          <div class="cl">Quick Race on ${list(tracks.map(t => t.name))}</div>
          <div class="cl">Online races on all ${TRACKS.length} tracks, in stock ships</div></div>
        <div><div class="ct">THE FULL GAME ADDS</div>
          <div class="cl">Circuits ${two(DEMO_CIRCUITS + 1)} to ${two(CIRCUITS.length)} of the championship, and the rest of the story, told your people's way</div>
          <div class="cl">${more} more tracks in Quick Race</div>
          ${ships.length ? `<div class="cl">${ships.length} more ships to earn: ${list(ships.map(d => `the ${shipOwner(d.kind).shipName}`))}</div>` : ''}
          ${shop ? '' : '<div class="cl">Steam achievements and leaderboards, on Windows, Linux and Steam Deck</div>'}</div>
      </div>
      <p class="confirm-text">${shop ? 'One payment, no subscription and no ads. It opens at once, and your progress stays.' : 'Your progress carries over: Settings › Save data › Export save here, then Import save in the full game.'}</p>`;
    const items: Item[] = [], menu = h('div', 'menu');
    if (shop && state) {
      this.shopping = { el, onBack };
      if (state.owned) {
        box.innerHTML = `<div class="credits-logo">SPACE<span>WASTERS</span></div><div class="credits-sub">WRECK RACING · FULL GAME</div>
          <div class="fg-thanks">UNLOCKED</div><p class="confirm-text">Every circuit, track and ship is open. Thank you for flying with us.</p>`;
        items.push(button('Fly on', '', onBack));
      } else {
        const waiting = state.note === 'busy' || state.pending;
        const buy = button(state.pending ? 'Payment under way' : state.price ? `Unlock for ${state.price}` : 'Unlock the full game',
          state.pending ? 'It opens by itself once the payment is through' : state.note === 'busy' ? 'Asking Google Play…' : 'One payment through Google Play', () => shop.buy(), waiting);
        if (!waiting) buy.el.classList.add('buy');
        items.push(buy, button('Restore purchase', 'Bought it before? It comes back with your Google account', () => shop.restore(), state.note === 'busy'));
        const note = SHOP_NOTES[state.note]; if (note) menu.append(h('p', 'fg-note', note));
      }
    } else {
      const store = STEAM_URL
        ? button('Wishlist on Steam', 'Opens the store page', () => { window.open(STEAM_URL, '_blank', 'noopener'); })
        : button('Coming soon to Steam', 'The store page opens here once it is live', () => this.app.cue('locked'));
      if (!STEAM_URL) { store.el.classList.add('disabled'); focus = 1; }
      items.push(store);
    }
    if (!state?.owned) items.push(button('Back', '', onBack));
    items.forEach(i => menu.append(i.el));
    el.append(box, menu);
    this.app.menu.show({ el, items, focus, onBack, prompts: ['confirm', 'back'] });
  }
  /** the phone app's shop has news: draw its screen again, if that is what the player is looking at */
  redrawShop() {
    if (!this.shopping?.el.isConnected) return false;
    this.fullGame(this.shopping.onBack, this.app.menu.focused); return true;
  }
  private shopping: { el: HTMLElement; onBack: () => void } | null = null;

  /** the free tracks, and what the full game has on top */
  private adds() {
    const tracks = TRACKS.filter(t => quickRaceOpen(t.id, true));
    const ships = SHIPS.filter(d => { const c = d.sellsAt ? circuitById(d.sellsAt) : circuitById(missionById(d.trial)?.circuit ?? ''); return !!c && !circuitInEdition(c.n, true); });
    return { tracks, ships, more: TRACKS.length - tracks.length };
  }
  /** the same in a line, for the title screen */
  unlockLine() {
    const { ships, more } = this.adds(), s = this.app.platform.shop?.state();
    return s?.pending ? 'Payment under way · it opens by itself once it is through'
      : `${s?.price ? `${s.price}, once` : 'One payment'} · ${CIRCUITS.length - DEMO_CIRCUITS} more circuits, ${more} more tracks, ${ships.length} more ships`;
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
