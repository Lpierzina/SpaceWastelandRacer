import { PART_LINES, marksFitted, type Marks, type PartCategory } from '../data/parts';
import { racerById } from '../data/racers';
import { anyRacer } from '../data/rivals';
import { trackById } from '../data/tracks';
import { nextTrack, shuffled, type GpSession } from '../game/grandPrix';
import { effectiveStats } from '../game/stats';
import { SLOT_COLORS, type GpRow, type GpRules, type Moves, type NetGp, type ResultEntry, type ServerMsg } from '../net/protocol';
import { lookOf } from '../render/shipMesh';
import { shows, type Fresh } from '../render/shipUpgrades';
import { pilotOf, type StageSpec } from '../render/showcase';
import { fmtTime } from './hud';
import { button, h, type Item } from './menu';
import type { AppApi } from './screens';
import { fittedLine, partRow, stageHtml, statBars } from './shipBits';

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = (n: number) => `₡${n.toLocaleString()}`;
/** their seat's colour in the room, or against the AI their own */
const colorOf = (r?: Pick<GpRow, 'slot' | 'color'>) => r?.color ?? SLOT_COLORS[(r?.slot ?? 7) % SLOT_COLORS.length];
const setRow = (label: string, val: string) => h('div', 'btn set', `<span>${label}</span><span class="val"><b class="arr" data-dir="-1">◀</b><span>${val}</span><b class="arr" data-dir="1">▶</b></span>`);

/** what scores and what pays, for the lobby */
export const scoringText = (r: GpRules) => [
  `Points for your place: ${r.points.slice(0, 8).join('-')}${r.lapPoints ? ` · fastest lap +${r.lapPoints}` : ''} · credits buy upgrades between races`,
  `Fly flashy for credits: near miss ${money(r.flash.near)}, chained ${money(r.flash.chain)}${r.flash.trick ? ` · trick ${money(r.flash.trick)}` : ''} · overtake ${money(r.flash.pass)} · blow up ${money(r.flash.blown)} · wreck a rival ${money(r.flash.wreck)}`,
  `Flashiest ${r.stars.length > 1 ? 'drivers' : 'driver'} of a race +${r.stars.map(money).join(' / ')} · podium +${r.prizes.map(money).join(' / ')}${r.underdog ? ` · last in the standings +${money(r.underdog)}` : ''}`,
];
/** what someone's flash credits came from: "14 near misses · 3 tricks · 6 overtakes" */
export function movesText(m: Moves): string {
  const n = (k: number, one: string, more = `${one}s`) => (k ? [`${k} ${k === 1 ? one : more}`] : []);
  return [...n(m.near + m.chain, 'near miss', 'near misses'), ...n(m.trick, 'trick'), ...n(m.pass, 'overtake'), ...n(m.blown, 'blow-up'), ...n(m.wreck, 'rival wrecked', 'rivals wrecked')].join(' · ');
}

/** the standings: place, name, each race's place so far, points */
export function standingsHtml(gp: NetGp, me: string): string {
  const run = Array.from({ length: gp.races }, (_, i) => i);
  return `<p><span></span><b></b><i>Races</i><em>Points</em></p>` + gp.table.map((r, i) => `<div class="${r.id === me ? 'me' : ''}${r.gone ? ' gone' : ''}" style="--c:${colorOf(r)}"><span>${r.gone ? '–' : i + 1}</span>
    <b>${esc(r.name)}${r.gone ? ' <small>LEFT</small>' : r.bot ? ' <small>BOT</small>' : ''}</b>
    <i class="gp-run">${run.map(k => { const p = r.places[k]; return `<u class="${p === undefined ? 'no' : p && p <= 3 ? `p${p}` : ''}">${p === undefined ? '·' : p || '–'}</u>`; }).join('')}</i><em>${r.points}</em></div>`).join('');
}

/** keep a "next race in 0:42" line going until it leaves the screen; `at` on the server's clock */
function countdown(el: HTMLElement, at: number | undefined, now: () => number) {
  if (at === undefined) return;
  const tick = () => { const s = Math.max(0, Math.ceil((at - now()) / 1000)); el.textContent = `Next race in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.classList.toggle('soon', s <= 15); };
  tick();
  const t = window.setInterval(() => { if (el.isConnected) tick(); else window.clearInterval(t); }, 250);
}

/**
 * A Grand Prix: picking its tracks, each race's points, the shop between races, and the podium. Online (the room's
 * server runs it), or against the AI from Quick Race (`gps.solo`: it waits for you, and is saved between races).
 */
export class GpScreens {
  /** the parts you had when the shop was last drawn: a mark bought since is shown going on */
  private had: Marks | null = null;
  /** the shop on screen: what of it is yours, and the line everyone's news goes to */
  private open: { mine: string; news: HTMLElement } | null = null;
  private at = 0;

  /** `lobby`: back to where it is set up; `next`: the tracks are picked (missing: `lobby`); `leave`: out of it */
  constructor(private app: AppApi, private mp: GpSession, private nav: { lobby: () => void; next?: () => void; leave: () => void; voice?: (back: () => void) => Item | null }) {}

  /** the host (or you, against the AI) picks the tracks, race by race */
  circuit(focus = 0, first = true) {
    const gp = this.mp.room?.gp; if (!gp || !this.mp.isHost) { this.nav.lobby(); return; }
    if (first) this.app.previewTrack(gp.tracks[focus] ?? gp.tracks[0]);
    this.at = focus;
    const el = h('div', 'screen solid mp'); el.append(h('h2', '', 'GRAND PRIX TRACKS'), h('div', 'tag', `${gp.races} races, in this order · the same track can come up twice`));
    if (this.mp.solo && this.mp.rules) el.append(...scoringText(this.mp.rules).map(t => h('div', 'tag gp-rules', t)));
    const from = this.mp.trackIds, next = this.nav.next ?? this.nav.lobby;
    const change = (i: number, d: number) => { const t = [...gp.tracks]; t[i] = nextTrack(t[i], d, from); this.app.previewTrack(t[i]); this.mp.setGpTracks(t); };
    const items: Item[] = gp.tracks.map((id, i) => ({ el: setRow(`Race ${i + 1}`, `${trackById(id).label} · ${trackById(id).name}`), onLeft: () => change(i, -1), onRight: () => change(i, 1), onConfirm: () => change(i, 1) }));
    items.push(button('Shuffle', from && from.length < gp.races ? 'In a different order' : 'Five different tracks, at random', () => this.mp.setGpTracks(shuffled(gp.races, Math.random, from))),
      this.mp.solo ? button('Choose your racer', 'Seven rivals, the same ones in every race', next) : button('Done', '', next));
    const menu = h('div', 'menu'); items.forEach(i => menu.append(i.el));
    const info = h('div', 'tag mp-track'); el.append(menu, info);
    this.app.menu.show({ el, items, focus, onBack: () => this.nav.lobby(), prompts: ['adjust', 'back'], onFocus: i => {
      this.at = i; const t = gp.tracks[i] && trackById(gp.tracks[i]);
      info.textContent = t ? `${t.subtitle} · ${t.laps} laps${t.hull ? ' · Iron Haulers only' : ''}` : '';
      if (t) this.app.previewTrack(t.id);
    } });
  }
  /** the room changed while the tracks were being picked */
  redrawCircuit() { this.circuit(this.at, false); }

  /** after each race: who finished where, what it earned, and the standings with it counted in */
  raceResults(m: Extract<ServerMsg, { t: 'results' }>, onNext: () => void, onLeave: () => void) {
    const gp = m.gp!, me = this.mp.me, mine = m.results.find(r => r.id === me), room = this.mp.room;
    const color = (id: string) => colorOf(gp.table.find(r => r.id === id));
    const el = h('div', 'screen solid mp results');
    el.append(h('h2', '', `RACE ${gp.race} OF ${gp.races}${mine ? ` · ${mine.place === 1 ? 'YOU WIN IT!' : `P${mine.place}`}` : ''}`));
    // the awards: the three flashiest, the fastest lap, and the one at the foot of the standings (a server from before 1.4.0: the flashiest only)
    const who = (r: ResultEntry) => `<b style="color:${color(r.id)}">${r.id === me ? 'YOU' : esc(r.name)}</b>`, rules = this.mp.rules;
    const star = (r: ResultEntry) => r.star ?? (r.flashiest ? 1 : 0), stars = m.results.filter(star).sort((a, b) => star(a) - star(b));
    const quick = m.results.find(r => r.fastest), dog = m.results.find(r => r.underdog);
    if (stars.length) el.append(h('div', 'gp-star', `FLASHIEST ${stars.map(r => `<span><i>${star(r)}</i> ${who(r)}${rules?.stars[star(r) - 1] ? ` <small>+${money(rules.stars[star(r) - 1])}</small>` : ''}</span>`).join('')}`));
    if (quick || dog) el.append(h('div', 'gp-star gp-also', [quick && `<span>FASTEST LAP ${who(quick)} <small>${fmtTime(quick.lap!)}${rules?.lapPoints ? ` · +${rules.lapPoints} points` : ''}</small></span>`,
      dog && `<span>UNDERDOG BONUS ${who(dog)} <small>+${money(dog.underdog!)}</small></span>`].filter(Boolean).join('')));
    const split = h('div', 'mp-split gp-split');
    const race = h('div'), table = h('div');
    race.append(h('div', 'tag gp-head', `THE RACE · ${trackById(m.track).name.toUpperCase()}`), h('div', 'mp-results gp-race', `<p><span></span><b></b><i class="gp-time">Time</i><i>Podium</i><i>Flash</i><em>Points</em></p>` + m.results.map(r => `<div class="${r.id === me ? 'me' : ''}" style="--c:${color(r.id)}">
      <span>${r.place}</span><b>${esc(r.name)}${r.bot ? ' <small>BOT</small>' : ''}</b><i class="gp-time">${r.time === null ? 'DNF' : fmtTime(r.time)}</i><i class="gp-pay">${r.prize ? money(r.prize) : '–'}</i><i class="gp-flash${star(r) ? ` star s${star(r)}` : ''}">${money(r.flash ?? 0)}</i><em${r.fastest ? ' class="lap"' : ''}>${r.points ? `+${r.points}` : 0}</em></div>`).join('')));
    table.append(h('div', 'tag gp-head', gp.final ? 'FINAL STANDINGS' : `STANDINGS AFTER RACE ${gp.race}`), h('div', 'mp-results gp-table', standingsHtml(gp, me)));
    split.append(race, table);
    const row = gp.table.find(r => r.id === me);
    const next = gp.final ? button('The podium', 'The Grand Prix is over', onNext) : button('Upgrade your ship', `You have ${money(row?.money ?? 0)} to spend before race ${gp.race + 1}`, onNext);
    // (against the AI there's nobody to leave: it is kept for later, and after the last race there is nothing to keep)
    const items = this.mp.solo && gp.final ? [next] : [next, this.mp.solo ? button('Save and quit', 'Carry on later', onLeave) : button('Leave', '', onLeave)];
    const menu = h('div', 'menu menu-row'); items.forEach(i => menu.append(i.el));
    const clock = h('div', 'tag gp-clock'); el.append(split);
    if (mine?.moves) el.append(h('div', 'tag gp-own', `Your flash: ${movesText(mine.moves) || 'none this time. Fly closer!'}`));
    el.append(clock, menu);
    if (!gp.final) countdown(clock, room?.gp?.shopEndsAt, () => this.mp.net.serverNow());
    this.app.menu.show({ el, items, horizontal: true, onBack: onNext, prompts: ['confirm'] });
  }

  /** a new race has started, or the room is gone: the next shop starts from what you have then */
  closeShop() { this.open = null; this.had = null; }

  /** between two races: the money won so far buys parts for your ship, and Ready when you're done */
  shop(focus = 0) {
    const room = this.mp.room, gp = room?.gp, row = this.mp.myRow, rules = this.mp.rules, me = this.mp.myPlayer;
    if (!room || !gp || !row || !rules || !me) { this.nav.lobby(); return; }
    this.at = focus;
    const racer = racerById(row.racer), color = colorOf(row), marks = row.marks, had = this.had ?? marks;
    const bought = PART_LINES.map(l => l.category).find(c => marks[c] > had[c]);
    const fresh: Fresh | undefined = bought && shows(bought, marks[bought]) ? { cat: bought, mark: marks[bought] } : undefined;
    if (bought) this.app.cue('buy');
    this.had = { ...marks };
    const track = trackById(room.track);
    this.app.previewTrack(room.track); // (so its world is built by the time the race starts)
    const el = h('div', 'screen solid gp-shop'), clock = h('div', 'tag gp-clock', '&nbsp;');
    const top = h('div', 'topbar'); top.append(h('h2', '', 'UPGRADES'), h('div', 'tag', `Next: race ${gp.race + 1} of ${gp.races} · ${track.name}${track.hull ? ' · Iron Haulers only, your parts go with you' : ''}`), h('div', 'credits', money(row.money))); el.append(top);
    const split = h('div', 'split'), rows = h('div', 'rows garage-rows'), side = h('div', 'panel garage-side'); side.style.setProperty('--c', color);
    const sc = this.app.showcase, spec: StageSpec = { ship: racer.ship, color, marks, fresh, close: true };
    side.innerHTML = stageHtml(sc, spec, '', 640, 480); const info = h('div'); side.append(info);
    const price = (c: PartCategory) => rules.prices[c]?.[marks[c]];
    const renderSide = (cat?: PartCategory) => {
      const next = cat && price(cat) !== undefined ? effectiveStats(racer, { ...marks, [cat]: marks[cat] + 1 }) : undefined;
      info.innerHTML = `<div class="nm" style="font-weight:900">${racer.shipName}</div>${fittedLine(marks)}${statBars(effectiveStats(racer, marks), next)}`;
    };
    const items: Item[] = PART_LINES.map((line): Item => {
      const p = price(line.category), short = p !== undefined && p > row.money;
      const e = h('div', 'row', partRow(line, marks[line.category], p === undefined ? '' : money(p), { short }));
      rows.append(e);
      return { el: e, twoTap: true, onConfirm: () => { if (p === undefined || short) this.app.cue('locked'); else this.mp.buy(line.category); } };
    });
    const ready = button(me.ready ? 'Ready ✓' : 'Ready to race', me.ready ? 'Waiting for the others. Select to go back to shopping' : 'What you don\'t spend is kept for the next shop', () => this.mp.setReady(!me.ready));
    const quit = () => (this.mp.solo ? this.nav.leave() : this.leaveAsk());
    const leave = this.mp.solo ? button('Save and quit', 'Carry on later from Quick Race', quit) : button('Leave the Grand Prix', '', quit);
    const voice = this.nav.voice?.(() => this.shop(this.at));
    items.push(ready, ...(voice ? [voice] : []), leave);
    const foot = h('div', 'menu menu-row'); foot.append(...items.slice(PART_LINES.length).map(i => i.el)); rows.append(clock, foot);
    split.append(rows, side); el.append(split);
    const news = h('div', 'gp-strip'); el.append(news);
    this.open = { mine: this.mineKey(), news }; this.drawNews();
    renderSide(PART_LINES[focus]?.category);
    this.app.menu.show({ el, items, focus, onBack: quit, onFocus: i => { this.at = i; renderSide(PART_LINES[i]?.category); }, prompts: ['buy', 'back'] });
    countdown(clock, gp.shopEndsAt, () => this.mp.net.serverNow());
    sc?.attach(side.querySelector('.stage'), spec);
  }
  private mineKey() { const g = this.mp.room?.gp, r = this.mp.myRow; return JSON.stringify([g?.race, g?.shopEndsAt, r?.money, r?.marks, this.mp.myPlayer?.ready]); }
  /** the standings along the foot of the shop, and who is ready */
  private drawNews() {
    const room = this.mp.room, gp = room?.gp; if (!this.open || !gp || !room) return;
    const ready = new Set(room.players.filter(p => p.ready).map(p => p.id));
    this.open.news.innerHTML = gp.table.map((r: GpRow, i) => `<div class="${r.id === this.mp.me ? 'me' : ''}${r.gone ? ' gone' : ''}" style="--c:${colorOf(r)}"><span>${r.gone ? '–' : i + 1}</span><b>${esc(r.name)}</b><em>${r.points}</em><i>${this.mp.solo ? `⚙ ${marksFitted(r.marks)}` : r.gone ? 'left' : r.bot ? 'bot' : ready.has(r.id) ? 'ready ✓' : 'shopping'}</i></div>`).join('');
  }
  /** the room changed while the shop was open: the news line only, unless it was you (so nobody's shopping moves your screen) */
  redrawShop() {
    if (!this.open || this.open.mine !== this.mineKey() || !this.open.news.isConnected) this.shop(this.at); else this.drawNews();
  }

  private leaveAsk() {
    const el = h('div', 'screen solid mp'); el.append(h('h2', '', 'LEAVE THE GRAND PRIX?'), h('div', 'tag', 'The others race on, and you can\'t rejoin this one'));
    const items = [button('Stay', '', () => this.shop(this.at)), button('Leave', '', () => this.nav.leave())];
    const menu = h('div', 'menu'); items.forEach(i => menu.append(i.el)); el.append(menu);
    this.app.menu.show({ el, items, onBack: () => this.shop(this.at), prompts: ['confirm', 'back'] });
  }

  /** the end: the champion with the ship they built, the two beside them, and the whole table */
  podium(gp: NetGp, onBack: () => void) {
    const me = this.mp.me, best = gp.table[0], won = best?.id === me;
    const el = h('div', 'screen solid mp gp-podium');
    el.append(h('h2', '', won ? 'YOU WIN THE GRAND PRIX!' : 'GRAND PRIX WINNER'), h('div', 'tag gp-where', best ? `${esc(best.name)} · ${best.points} points in ${gp.races} races` : ''));
    const star = gp.table.reduce<GpRow | null>((a, r) => (!r.gone && r.flash > (a?.flash ?? 0) ? r : a), null);
    if (star) el.append(h('div', 'gp-star', `FLASHIEST DRIVER OF THE GRAND PRIX: <b style="color:${colorOf(star)}">${star.id === me ? 'YOU' : esc(star.name)}</b> <small>${money(star.flash)} for flash</small>`));
    const split = h('div', 'mp-split gp-split'), sc = this.app.showcase;
    const def = (r: GpRow) => anyRacer(r.racer) ?? racerById(r.racer);
    const spec = (r: GpRow): StageSpec => { const d = def(r); return { pilot: pilotOf(d.id), ship: d.ship, color: colorOf(r), livery: d.livery ? d.color : undefined, look: lookOf(d), marks: r.marks }; };
    const steps = h('div', 'gp-steps');
    for (const i of [1, 0, 2]) {
      const r = gp.table[i]; if (!r || r.gone) continue;
      const s = h('div', `gp-step s${i + 1}`, `${stageHtml(sc, spec(r))}<b>${esc(r.name)}</b><small>${def(r).shipName}</small><div class="gp-block"><span>${i + 1}</span><em>${r.points}</em></div>`);
      s.style.setProperty('--c', colorOf(r)); steps.append(s);
    }
    split.append(steps, h('div', 'mp-results gp-table', standingsHtml(gp, me)));
    const back = button(this.mp.solo ? 'Back to Quick Race' : 'Back to the lobby', 'Points, credits and parts are cleared: the next Grand Prix starts from nothing', onBack), menu = h('div', 'menu menu-row'); menu.append(back.el);
    el.append(split, menu);
    if (won) this.app.cue('champion');
    this.app.menu.show({ el, items: [back], onBack, prompts: ['confirm'] });
    if (best && !best.gone) sc?.attach(steps.querySelector('.s1 .stage'), spec(best));
  }
}
