import { SLOT_COLORS, type NetPlayer } from '../net/protocol';
import { microphones, type VoiceFriend } from '../net/voice';
import type { MpSession } from '../net/session';
import { actionText } from '../core/bindings';
import type { AppApi } from './screens';
import { button, h, type Item } from './menu';

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** a microphone; the slash over it shows when it's off (styles.css) */
export const MIC = '<svg class="mic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3.4 3.4 0 0 0-3.4 3.4v5.2a3.4 3.4 0 0 0 6.8 0V6.4A3.4 3.4 0 0 0 12 3Z"/><path class="ln" d="M5.6 11v.8a6.4 6.4 0 0 0 12.8 0V11M12 18.3v3.2M8.5 21.5h7"/><path class="off" d="M4 3.5 20 20.5"/></svg>';

/**
 * What you see of the voice chat (net/voice.ts): a button to join it, in the lobby, on the menu of an online race and in a
 * Grand Prix's shop; its own screen; a light beside whoever is talking; the strip in a race; and a button on touch screens.
 * All of it updates itself in place, so somebody talking never moves the screen you're on.
 */
export class VoiceUi {
  /** in a race, under the standings: your microphone, and who is talking */
  readonly strip = h('div', 'vstrip', `<span class="me">${MIC}</span><span class="who"></span>`);
  /** touch screens: your microphone, to tap (or to hold, if that's how you talk) */
  readonly key = h('div', 'vkey', MIC);
  private entries: { el: HTMLElement; key: string }[] = [];
  private note = '';
  private screenAt: { el: HTMLElement; onBack: () => void; focus: number; meters: Map<string, HTMLElement> } | null = null;
  private mics: { id: string; label: string }[] = [];
  private whoKey = ''; private selfKey = '';

  constructor(private app: AppApi, private mp: MpSession) {
    mp.voice.onChange = () => this.render();
    const press = (on: boolean) => (e: Event) => { e.preventDefault(); this.key.classList.toggle('down', on); app.talk(on); };
    this.key.addEventListener('pointerdown', e => { this.key.setPointerCapture(e.pointerId); press(true)(e); });
    for (const up of ['pointerup', 'pointercancel', 'lostpointercapture']) this.key.addEventListener(up, press(false));
  }

  private get v() { return this.mp.voice; }
  private get settings() { return this.app.save.settings; }
  /** the talk key, as this player has it: "V", or the controller's "X" */
  private talkKey() {
    if (this.app.menu.device === 'touch') return 'the microphone button';
    return actionText(this.settings.bindings, this.app.menu.device === 'pad' ? 'pad' : 'kbd', 'voice') || 'the talk key (none set: see Controls)';
  }
  private others(): NetPlayer[] { return (this.mp.room?.players ?? []).filter(p => p.voice && p.id !== this.mp.me); }

  /** how your microphone is, in a few words */
  private mine(): string {
    const v = this.v;
    if (v.listening) return 'Listening only · no microphone';
    if (this.settings.voiceMode === 'hold') return `Hold ${this.talkKey()} to talk`;
    return v.muted ? `You are muted · ${this.talkKey()} unmutes` : `Your microphone is on · ${this.talkKey()} mutes it`;
  }
  private label(): [string, string] {
    const v = this.v, n = this.others();
    if (v.state === 'asking') return ['Voice chat…', 'Allow the microphone, so the others can hear you'];
    if (v.state === 'on') return ['Voice chat ✓', this.note || this.mine()];
    const names = n.slice(0, 3).map(p => p.name).join(', ') + (n.length > 3 ? ` and ${n.length - 3} more` : '');
    return ['Join voice chat', this.note || (n.length ? `${names} ${n.length === 1 ? 'is' : 'are'} in it now` : 'Talk with the others over your headset')];
  }

  /** the button, where there can be a voice chat (null: not in this room, on this server or in this browser). Once you're in, it opens the chat's own screen; `back` brings back the one you were on */
  entry(back: () => void): Item | null {
    if (!this.v.offered) return null;
    const it = button('', '', () => { if (this.v.state === 'on') this.screen(back); else if (this.v.state === 'off') void this.join(); });
    it.el.classList.add('ventry');
    this.entries = this.entries.filter(e => e.el.isConnected); this.entries.push({ el: it.el, key: '' });
    this.render();
    return it;
  }
  private async join() { this.note = ''; const note = await this.v.join(); if (note && this.v.active) { this.note = note; this.render(); } }

  /** its screen is the one you're on */
  get open() { return !!this.screenAt?.el.isConnected; }
  say(note: string) { this.note = note; this.render(); }

  /** the voice chat's own screen: your microphone, everyone's volume, and the way out */
  screen(onBack: () => void, focus = 0) {
    const v = this.v, s = this.settings, room = this.mp.room;
    if (v.state !== 'on' || !room) { this.screenAt = null; onBack(); return; }
    void microphones().then(m => { if (m.map(x => x.id).join() !== this.mics.map(x => x.id).join()) { this.mics = m; if (this.screenAt?.el.isConnected) this.again(); } });
    const el = h('div', 'screen solid mp voice');
    el.append(h('h2', '', 'VOICE CHAT'), h('div', 'tag', 'Only people in this room who joined the chat hear you. Your games connect straight to each other, so they see each other\'s internet address'));
    const friends = new Map(v.friends.map(f => [f.id, f]));
    const list = h('div', 'mp-players'), meters = new Map<string, HTMLElement>();
    const line = (p: NetPlayer, text: string, cls: string) => {
      const row = h('div', `mp-p vp ${cls}`, `${MIC}<b>${esc(p.name)}</b><span>${text}</span><div class="vlevel"><i></i></div>`);
      row.dataset.pid = p.id; row.style.setProperty('--c', SLOT_COLORS[p.slot % SLOT_COLORS.length]);
      meters.set(p.id, row.querySelector('i')!); list.append(row);
    };
    const me = this.mp.myPlayer, others = this.others();
    if (me) line(me, this.mine(), 'me');
    for (const p of others) line(p, this.state(p, friends.get(p.id)), '');
    if (!others.length) list.append(h('div', 'mp-p empty', 'nobody else has joined yet'));
    const row = (label: string, val: string, set: (d: number) => void, flip = () => set(1)): Item => ({
      el: h('div', 'btn set', `<span>${label}</span><span class="val"><b class="arr" data-dir="-1">◀</b><span>${val}</span><b class="arr" data-dir="1">▶</b></span>`),
      onLeft: () => set(-1), onRight: () => set(1), onConfirm: flip,
    });
    const save = () => this.app.persist(), hold = s.voiceMode === 'hold', items: Item[] = [];
    if (!v.listening && !hold) items.push(row('Your microphone', v.muted ? 'Muted' : 'On', () => v.mute(!v.muted)));
    if (!v.listening) items.push(row('Talk', hold ? `Hold ${this.talkKey()}` : 'Any time', () => { s.voiceMode = hold ? 'open' : 'hold'; save(); void v.changed(); }));
    if (!v.listening && this.mics.length > 1) {
      const at = this.mics.findIndex(m => m.id === s.voiceMic), all = [{ id: '', label: 'The system\'s' }, ...this.mics];
      items.push(row('Use', esc(all[at + 1].label), d => { s.voiceMic = all[(at + 1 + d + all.length) % all.length].id; save(); void v.changed(true).then(n => { this.note = n; this.render(); }); }));
    }
    items.push(row('Game sound', s.voiceDuck ? 'Lower while someone talks' : 'Stays the same', () => { s.voiceDuck = !s.voiceDuck; save(); this.again(); }));
    for (const p of others) {
      const vol = Math.round(v.volume(p.id) * 10);
      items.push(row(esc(p.name), vol ? `${vol * 10}%` : 'Muted for you', d => v.setVolume(p.id, Math.max(0, Math.min(10, vol + d)) / 10), () => v.setVolume(p.id, vol ? 0 : 1)));
    }
    const back = () => { this.screenAt = null; onBack(); };
    items.push(button('Leave voice chat', 'Lets go of your microphone. You stay in the room', () => { this.note = ''; v.leave(); }), button('Back', '', back));
    const menu = h('div', 'menu'); items.forEach(i => menu.append(i.el));
    const split = h('div', 'mp-split'); split.append(list, menu);
    el.append(split, h('div', 'tag mp-note', esc(this.note)));
    this.screenAt = { el, onBack, focus: Math.min(focus, items.length - 1), meters };
    this.app.menu.show({ el, items, focus: this.screenAt.focus, onBack: back, onFocus: i => { if (this.screenAt) this.screenAt.focus = i; }, prompts: ['confirm', 'adjust', 'back'] });
  }
  private again() { const at = this.screenAt; if (at) this.screen(at.onBack, at.focus); }

  private state(p: NetPlayer, f?: VoiceFriend) {
    if (!f || f.link === 'connecting') return 'Connecting…';
    if (f.link === 'blocked') return 'Your two connections can\'t reach each other · still trying';
    return f.volume <= 0 ? 'Muted for you' : p.mic === false ? 'Their microphone is off' : 'Connected';
  }

  /** the room or the chat changed: put it right wherever it shows */
  render() {
    const v = this.v, [name, sub] = this.label();
    if (!v.active && !v.offered) this.note = '';
    for (const e of this.entries) { const key = name + sub; if (e.key !== key) { e.key = key; e.el.innerHTML = `${esc(name)}<small>${esc(sub)}</small>`; } }
    if (this.screenAt) { if (this.screenAt.el.isConnected) this.again(); else this.screenAt = null; }
    document.body.classList.toggle('in-voice', v.state === 'on'); this.key.classList.toggle('hold', this.settings.voiceMode === 'hold');
    this.tick();
  }

  /** once a frame while you're in the chat: the lights and the meters */
  tick() {
    const v = this.v, on = v.state === 'on', friends = on ? v.friends : [];
    // your microphone, on the strip and the touch button
    const self = !on ? '' : v.listening ? 'none' : v.talking ? 'talk' : v.muted || (this.settings.voiceMode === 'hold') ? 'off' : 'live';
    if (self !== this.selfKey) { this.selfKey = self; for (const e of [this.strip, this.key]) for (const c of ['none', 'talk', 'off', 'live']) e.classList.toggle(c, c === self); }
    const players = this.mp.room?.players ?? [], talking = friends.filter(f => f.talking && f.volume > 0).map(f => players.find(p => p.id === f.id)).filter(p => !!p);
    const who = talking.map(p => p.id + p.name).join();
    if (who !== this.whoKey) { this.whoKey = who; this.strip.lastElementChild!.innerHTML = talking.map(p => `<b style="--c:${SLOT_COLORS[p.slot % SLOT_COLORS.length]}">${esc(p.name)}</b>`).join(''); }
    const loud = new Set(talking.map(p => p.id)); if (v.talking) loud.add(this.mp.me);
    for (const e of document.querySelectorAll<HTMLElement>('[data-pid]')) if (e.classList.contains('talk') !== loud.has(e.dataset.pid!)) e.classList.toggle('talk');
    if (this.screenAt) {
      const level = new Map(friends.map(f => [f.id, f.level])); level.set(this.mp.me, v.level);
      for (const [id, bar] of this.screenAt.meters) bar.style.transform = `scaleX(${Math.min(1, Math.sqrt(level.get(id) ?? 0) * 1.3).toFixed(3)})`;
    }
  }

  /** a player's place in the lobby's list: their microphone, if they're in the chat */
  badge(p: NetPlayer) { return p.voice ? `<span class="vbadge${p.mic === false ? ' off' : ''}" title="${p.mic === false ? 'in the voice chat, microphone off' : 'in the voice chat'}">${MIC}</span>` : ''; }
}
