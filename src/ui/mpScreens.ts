import { racerById } from '../data/racers';
import { TRACKS, trackById } from '../data/tracks';
import { button, h, type Item } from './menu';
import { fmtTime } from './hud';
import { shipImg } from './shipBits';
import type { AppApi } from './screens';
import type { Charset } from './padKeyboard';
import type { MpSession } from '../net/session';
import { BOT_MAX, DEFAULT_SERVER, SLOT_COLORS, cleanName, type BotLevel, type ServerMsg } from '../net/protocol';
import { GpScreens, scoringText } from './gpScreens';
import { DIFFICULTIES } from '../game/difficulty';
import { VoiceUi } from './voiceUi';

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** A menu row holding a text box: selecting the row puts the cursor in the box (with a controller, a keyboard comes up:
 *  see AppApi.textEntry); Enter or Esc leaves it. */
function field(app: AppApi, label: string, value: string, opts: { placeholder?: string; max: number; upper?: boolean; charset: Charset; onChange: (v: string) => void; onEnter?: () => void }): Item & { input: HTMLInputElement } {
  const el = h('div', 'btn mp-field');
  const lab = h('span', 'mp-lab', label);
  const input = h('input', '');
  input.value = value; input.placeholder = opts.placeholder ?? ''; input.spellcheck = false; input.autocomplete = 'off';
  if (opts.max) input.maxLength = opts.max;
  if (opts.upper) input.style.textTransform = 'uppercase';
  input.addEventListener('input', () => opts.onChange(input.value));
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); input.blur(); opts.onEnter?.(); }
    else if (e.key === 'Escape') { e.preventDefault(); input.blur(); }
  });
  input.addEventListener('blur', () => { delete input.dataset.osk; });
  el.append(lab, input);
  return { el, input, onConfirm: () => app.textEntry(input, { title: label, max: opts.max, charset: opts.charset }, () => opts.onEnter?.()) };
}

/** Multiplayer menus: connect, quick match or a room code, the lobby, and results (a Grand Prix's own: gpScreens.ts). */
export class MpScreens {
  /** which multiplayer screen is up (so server updates redraw the right one) */
  showing: 'menu' | 'lobby' | 'circuit' | 'shop' | 'results' | 'connecting' | null = null;
  private lobbyFocus = 0;
  private note = '';

  private gp: GpScreens;
  /** talking to each other in a private room */
  readonly voice: VoiceUi;

  constructor(private app: AppApi, private mp: MpSession, private nav: { title: () => void }) {
    this.voice = new VoiceUi(app, mp);
    this.gp = new GpScreens(app, mp, { lobby: () => this.lobby(), leave: () => this.leave(), voice: back => this.voice.entry(back) });
  }

  private get save() { return this.app.save; }

  /** from the title screen */
  open() { if (this.mp.connected && this.mp.room) this.room(); else this.menu(); }

  /** wherever the room is: between two races of a Grand Prix its shop, else the lobby */
  room() {
    if (this.mp.room?.phase === 'shop') { this.showing = 'shop'; this.gp.closeShop(); this.gp.shop(); } else if (this.mp.room) this.lobby(); else this.menu();
  }

  /** the server says the room has changed: redraw what shows it */
  refresh() {
    const room = this.mp.room, at = this.showing;
    // the voice chat's screen is over the lobby or the shop: it stays, and Back goes to what there is by then
    if (this.voice.open && room) this.voice.render();
    else if (at === 'shop' && room?.phase === 'shop') this.gp.redrawShop();
    else if (at === 'circuit' && room?.gp && this.mp.isHost) this.gp.redrawCircuit();
    else if (at === 'lobby' || at === 'circuit' || at === 'shop' || (room && (at === 'connecting' || at === 'menu'))) this.lobby();
  }

  menu(note = '') {
    this.showing = 'menu'; this.note = '';
    const el = h('div', 'screen solid mp'); el.append(h('h2', '', 'MULTIPLAYER'));
    const n = this.save.net;
    let code = '';
    const name = field(this.app, 'Name', n.name, { placeholder: 'Your pilot name', max: 16, charset: 'name', onChange: v => { n.name = cleanName(v); this.app.persist(); } });
    const join = field(this.app, 'Room code', '', { placeholder: 'ABCD', max: 4, upper: true, charset: 'code', onChange: v => { code = v.toUpperCase().replace(/[^A-Z0-9]/g, ''); }, onEnter: () => go('join') });
    const server = field(this.app, 'Server', n.server, { placeholder: DEFAULT_SERVER.replace('wss://', ''), max: 200, charset: 'url', onChange: v => { n.server = v.trim(); this.app.persist(); } });
    const go = (what: 'quick' | 'create' | 'join') => {
      if (!cleanName(n.name)) { status.textContent = 'Enter your name first.'; name.onConfirm?.(); return; }
      if (what === 'join' && code.length !== 4) { status.textContent = 'Room codes are four letters and numbers.'; join.onConfirm?.(); return; }
      this.connecting(`Connecting to ${this.mp.url().replace(/^wss?:\/\//, '')}…`);
      this.mp.connect().then(() => {
        if (what === 'quick') this.mp.quick(); else if (what === 'create') this.mp.create(); else this.mp.join(code);
        // the room arrives as a message: the lobby opens then (see main.ts); an error comes back to this menu
      }, (e: Error) => this.menu(e.message));
    };
    const items: Item[] = [
      name,
      button('Quick match', 'Race whoever is waiting. Starts when everyone is ready', () => go('quick')),
      button('Create a room', 'Get a code to share with friends. One race or a five-race Grand Prix, bots for empty seats, and voice chat if you like', () => go('create')),
      join,
      button('Join room', 'Enter the code a friend gave you, above', () => go('join')),
      server,
      button('Back', '', () => this.back()),
    ];
    const menu = h('div', 'menu'); items.forEach(i => menu.append(i.el));
    const status = h('div', 'tag mp-note', esc(note));
    const stats = h('div', 'tag', `Online: ${n.races} races · ${n.wins} wins${n.gps ? ` · ${n.gpWins} of ${n.gps} Grands Prix won` : ''} · up to 8 racers a room · every ship starts stock: Garage upgrades stay in the campaign`);
    el.append(menu, status, stats);
    this.app.menu.show({ el, items, focus: cleanName(n.name) ? 1 : 0, onBack: () => this.back(), prompts: ['confirm', 'back'] });
    // no name yet: the cursor goes straight in the box (with a controller, A on the row brings the keyboard up instead)
    if (!cleanName(n.name) && this.app.menu.device !== 'pad') setTimeout(() => name.input.focus(), 50);
  }

  private back() { this.mp.disconnect(); this.showing = null; this.nav.title(); }

  connecting(text: string) {
    this.showing = 'connecting';
    const el = h('div', 'screen solid mp'); el.append(h('h2', '', 'MULTIPLAYER'), h('div', 'tag mp-wait', esc(text)));
    const cancel = button('Cancel', '', () => this.menu());
    const menu = h('div', 'menu'); menu.append(cancel.el); el.append(menu);
    this.app.menu.show({ el, items: [cancel], onBack: () => this.menu(), prompts: ['back'] });
  }

  /** a message from the server for whoever is looking (shown on the lobby or the menu) */
  error(msg: string) {
    if (this.voice.open) this.voice.say(msg);
    else if (this.showing === 'lobby' || this.showing === 'circuit') { this.note = msg; this.lobby(); }
    else if (this.showing === 'menu' || this.showing === 'connecting') this.menu(msg);
  }

  lobby() {
    const room = this.mp.room;
    if (!room) { this.menu(this.note); return; }
    this.showing = 'lobby';
    this.app.previewTrack(room.track);
    const me = this.mp.myPlayer, host = this.mp.isHost, track = trackById(room.track);
    const gp = room.format === 'gp' ? room.gp : undefined, rules = this.mp.rules;
    const el = h('div', 'screen solid mp');
    const top = h('div', 'mp-head');
    top.append(h('h2', '', room.public ? 'QUICK MATCH' : `ROOM <span class="mp-code">${room.code}</span>`),
      h('div', 'tag', room.public ? 'Starts when everyone is ready' : 'Share the code · the host sets up the race and starts it'),
      h('div', 'tag mp-track', gp ? `GRAND PRIX · ${gp.tracks.map((id, i) => `${i + 1} ${trackById(id).name}`).join(' · ')}` : `${track.label} · ${track.name} · ${track.laps} laps${track.hull ? ' · Iron Haulers only' : ''}`));
    if (gp && rules) top.append(...scoringText(rules).map(t => h('div', 'tag gp-rules', t)));
    el.append(top);
    const split = h('div', 'mp-split');
    const list = h('div', 'mp-players');
    list.innerHTML = room.players.map(p => {
      const r = racerById(p.racer);
      const status = p.bot ? 'BOT' : p.id === room.host && !room.public ? 'HOST' : p.ready ? 'READY' : 'NOT READY';
      return `<div data-pid="${esc(p.id)}" class="mp-p${p.id === this.mp.me ? ' me' : ''}${p.bot ? ' bot' : ''}" style="--c:${SLOT_COLORS[p.slot % SLOT_COLORS.length]}">
        <img src="${shipImg(r.ship)}" alt=""><b>${esc(p.name)}${p.id === room.host ? ' <i title="host">★</i>' : ''}${this.voice.badge(p)}</b>
        <span>${r.name} · ${r.abilityName}</span><em class="${p.bot || p.ready || p.id === room.host && !room.public ? 'ok' : ''}">${status}</em></div>`;
    }).join('') + Array.from({ length: Math.max(0, 8 - room.players.length) }, () => '<div class="mp-p empty">open slot</div>').join('');
    const items: Item[] = [];
    const flyable = this.mp.racers;
    const racerIdx = Math.max(0, flyable.findIndex(r => r.id === (me?.racer ?? this.save.net.racer)));
    const cycle = <T,>(arr: readonly T[], i: number, d: number) => arr[(i + d + arr.length) % arr.length];
    const setRacer = (d: number) => { const r = cycle(flyable, racerIdx, d); this.save.net.racer = r.id; this.app.persist(); this.mp.setRacer(r.id); };
    const rr = flyable[racerIdx];
    const setRow = (label: string, val: string, arrows: boolean) => h('div', 'btn set' + (arrows ? '' : ' disabled'),
      `<span>${label}</span><span class="val">${arrows ? '<b class="arr" data-dir="-1">◀</b>' : ''}<span>${val}</span>${arrows ? '<b class="arr" data-dir="1">▶</b>' : ''}</span>`);
    const racerRow = setRow('Racer', `${rr.name} · ${rr.abilityName}`, true);
    items.push({ el: racerRow, onLeft: () => setRacer(-1), onRight: () => setRacer(1), onConfirm: () => setRacer(1) });
    // one race, or a Grand Prix (a server from before 1.39.0 has only the one)
    if (rules) {
      const f = setRow('Format', gp ? `Grand Prix · ${gp.races} races` : 'Single race', host), flip = () => this.mp.setFormat(gp ? 'race' : 'gp');
      items.push(host ? { el: f, onLeft: flip, onRight: flip, onConfirm: flip } : { el: f });
    }
    const tIdx = Math.max(0, TRACKS.findIndex(t => t.id === room.track));
    const setTrack = (d: number) => this.mp.setTrack(cycle(TRACKS, tIdx, d).id);
    const trackRow = setRow('Track', track.name, host);
    if (gp) { if (host) items.push(button('Tracks', 'Pick the five tracks, or shuffle them', () => { this.showing = 'circuit'; this.gp.circuit(); })); }
    else items.push(host ? { el: trackRow, onLeft: () => setTrack(-1), onRight: () => setTrack(1), onConfirm: () => setTrack(1) } : { el: trackRow });
    // bots: the host asks for some; they fill the empty seats and give them up to players who join
    const want = room.bots ?? 0, level: BotLevel = room.botLevel ?? 'normal', inRoom = room.players.filter(p => p.bot).length;
    const levelName = (l: BotLevel) => { const d = DIFFICULTIES.find(x => x.id === l)!; return d.label[0] + d.label.slice(1).toLowerCase(); };
    if (host) {
      const setBots = (d: number) => this.mp.setBots(Math.max(0, Math.min(BOT_MAX, want + d)));
      const botsRow = setRow('Bots', want ? `${want}${inRoom < want ? ` · room for ${inRoom}` : ''}` : 'None', true);
      items.push({ el: botsRow, onLeft: () => setBots(-1), onRight: () => setBots(1), onConfirm: () => this.mp.setBots(want >= BOT_MAX ? 0 : want + 1) });
      if (want) {
        const li = Math.max(0, DIFFICULTIES.findIndex(d => d.id === level));
        const setLevel = (d: number) => this.mp.setBotLevel(cycle(DIFFICULTIES, li, d).id);
        const levelRow = setRow('Bot skill', levelName(level), true);
        items.push({ el: levelRow, onLeft: () => setLevel(-1), onRight: () => setLevel(1), onConfirm: () => setLevel(1) });
      }
    } else items.push({ el: setRow('Bots', inRoom ? `${inRoom} · ${levelName(level)}` : 'None', false) });
    const voice = this.voice.entry(() => this.room()); if (voice) items.push(voice);
    const others = room.players.filter(p => p.id !== room.host && !p.bot);
    if (!host || room.public) items.push(button(me?.ready ? 'Ready ✓' : 'Ready?', me?.ready ? 'Waiting for the others' : 'Say you\'re set to race', () => this.mp.setReady(!me?.ready)));
    if (host) {
      const waiting = others.filter(p => !p.ready).length;
      items.push(button(gp ? 'Start the Grand Prix' : 'Start race', waiting ? `Waiting for ${waiting} to be ready` : others.length ? gp ? 'Everyone is ready · nobody can join once it starts' : 'Everyone is ready' : inRoom ? 'Race the bots, or wait for others to join' : 'Race on your own, or wait for others to join', () => this.mp.start(), waiting > 0));
    }
    items.push(button('Leave room', '', () => this.leave()));
    const menu = h('div', 'menu'); items.forEach(i => menu.append(i.el));
    split.append(list, menu);
    el.append(split, h('div', 'tag mp-note', esc(this.note)));
    this.note = '';
    this.app.menu.show({ el, items, focus: Math.min(this.lobbyFocus, items.length - 1), onFocus: i => { this.lobbyFocus = i; }, onBack: () => this.leave(), prompts: ['confirm', 'adjust', 'back'] });
  }

  private leave() { this.gp.closeShop(); this.mp.leave(); this.lobbyFocus = 0; this.menu(); }

  /** after a race: the server's results, then back to the lobby (the room is already there) */
  results(m: Extract<ServerMsg, { t: 'results' }>, onBack: () => void) {
    this.showing = 'results';
    const { results: list, track, gp } = m;
    if (gp) { this.gp.raceResults(m, gp.final ? () => this.gp.podium(gp, onBack) : onBack, () => { onBack(); this.leave(); }); return; }
    const room = this.mp.room, me = this.mp.me;
    const el = h('div', 'screen solid mp results');
    const mine = list.find(r => r.id === me);
    el.append(h('h2', '', mine ? (mine.place === 1 && list.length > 1 ? 'YOU WIN!' : `P${mine.place} OF ${list.length}`) : 'RESULTS'),
      h('div', 'tag', `${trackById(track).name} · online race`));
    const table = h('div', 'mp-results');
    const slot = (id: string) => room?.players.find(p => p.id === id)?.slot ?? 7;
    table.innerHTML = list.map(r => `<div class="${r.id === me ? 'me' : ''}" style="--c:${SLOT_COLORS[slot(r.id) % SLOT_COLORS.length]}">
      <span>${r.place}</span><b>${esc(r.name)}${r.bot ? ' <small>BOT</small>' : ''}</b><i>${racerById(r.racer).name}</i><em>${r.time === null ? 'DNF' : fmtTime(r.time)}</em></div>`).join('');
    const back = button('Back to lobby', room ? `Room ${room.public ? '(quick match)' : room.code}` : '', onBack);
    const leave = button('Leave room', '', () => { onBack(); this.leave(); });
    const menu = h('div', 'menu menu-row'); menu.append(back.el, leave.el);
    el.append(table, menu);
    this.app.menu.show({ el, items: [back, leave], onBack, prompts: ['confirm'] });
  }

  /** Esc during an online race: the race goes on (your ship coasts) */
  raceMenu(onResume: () => void, onLeave: () => void) {
    const el = h('div', 'screen pause'); el.append(h('h2', '', 'ONLINE RACE'), h('div', 'tag', 'The race goes on without you while this is open'));
    const voice = this.voice.entry(() => this.raceMenu(onResume, onLeave));
    const items = [button('Keep racing', '', onResume), ...(voice ? [voice] : []), button('Leave race', this.mp.room?.gp?.race ? 'You drop out of the Grand Prix and leave the room' : 'You drop out and leave the room', onLeave)];
    const menu = h('div', 'menu'); items.forEach(i => menu.append(i.el)); el.append(menu);
    this.app.menu.show({ el, items, onBack: onResume, prompts: ['confirm', 'back'] });
  }
}
