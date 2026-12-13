import { CAMPAIGN_NAME, CIRCUITS, LOGS, SPEAKERS, circuitById, logById, missionById, missionsIn, type CircuitDef, type MissionDef } from '../data/campaign';
import { RACERS } from '../data/racers';
import { trackById } from '../data/tracks';
import { circuitProgress, circuitState, enterCircuit, objectiveText, rewardText, type CircuitState, type MissionOutcome } from '../game/campaign';
import { button, h, type Item } from './menu';
import { portrait, speakerCard } from './portraits';
import type { AppApi } from './screens';

const credits = (n: number) => `₡ ${n.toLocaleString()}`;
const two = (n: number) => String(n).padStart(2, '0');
const nl = (t: string) => t.replace(/\n/g, '<br>');

/** What the campaign results block needs (the mission and how the race went against it). */
export interface CampaignResult extends Omit<MissionOutcome, 'save'> { mission: MissionDef }

/** The hooks back into the rest of the menus. */
export interface MenuNav {
  title(): void;
  racerSelect(opts: { missionId: string; exclude: string[]; onBack: () => void }): void;
}

const STATE_LABEL: Record<CircuitState, string> = { claimed: '★ CLAIMED', entered: 'ENTERED', forSale: 'ENTRY', locked: 'LOCKED', planned: 'COMING SOON' };

/** Campaign menus: the championship map, buying into a circuit, mission briefings, and the Wreck Log. */
export class CampaignScreens {
  constructor(private app: AppApi, private nav: MenuNav) {}
  private get save() { return this.app.save; }

  /** From the title menu: the opening cut-scene the first time, then the championship map. */
  open() {
    if (!this.save.campaign.introSeen) this.app.playIntro(() => this.map());
    else this.map();
  }

  /** After the cut-scene: four quick cards on how wreck racing and the campaign work. */
  explainer(onDone: () => void, step = 0) {
    const dev = this.app.menu.device;
    const keys = dev === 'touch'
      ? [['Steer', 'tilt the device, or drag on the left half'], ['Boost', 'BOOST button (right)'], ['Brake', 'BRAKE button'], ['Ability', 'ability button, once per lap'], ['Pause', 'II at the top']]
      : dev === 'pad'
        ? [['Steer', 'left stick'], ['Boost', 'A or RT'], ['Brake', 'LT'], ['Ability', 'Y or LB, once per lap'], ['Pause', 'Start']]
        : [['Steer', 'W A S D or arrow keys'], ['Boost', 'Shift or left mouse button'], ['Brake', 'Space'], ['Ability', 'E or right mouse button, once per lap'], ['Pause', 'Esc']];
    const cards: { title: string; color: string; html: string }[] = [
      { title: 'WRECK RACING', color: '#ff6fd0', html: '<p>The fleets call wreck racers <b>wasters</b>. Wear it.</p><p>Every race is three laps through a battlefield. Fly through the gates, keep clear of debris that glows orange in your path, and cross the <b>checkered gate</b> first.</p><p>On the final lap a FINISH bar at the top counts down the distance to the line.</p>' },
      { title: 'CONTROLS', color: '#3ff0ff', html: `<p>Boost burns the bar and refills slowly. Gates and boost pads top it up.</p><div class="keys">${keys.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div>` },
      { title: 'EARN CREDITS', color: '#ffd04a', html: '<p>You get prize money for where you finish, plus credits for salvage pods, near misses and gates flown dead centre.</p><p>Spend it in the <b>Garage</b> on engines, thrusters, armor, boost and nanites. Upgrades fit every racer.</p>' },
      { title: 'BUY YOUR WAY IN', color: '#8dff9a', html: '<p>Each of the ten circuits costs an <b>entry fee</b>, paid to the Veil Court. Finish a circuit\'s claim race on the podium to open the next one.</p><p>Side missions pay credits and free parts, and recover <b>Wreck Logs</b>: pieces of what really happened at Lyra\'s Veil.</p>' },
    ];
    const c = cards[step], last = step === cards.length - 1;
    const el = h('div', 'screen solid camp');
    const box = h('div', 'explain'); box.style.setProperty('--c', c.color);
    box.innerHTML = `<div class="step">HOW IT WORKS · ${step + 1} / ${cards.length}</div><h3>${c.title}</h3>${c.html}
      <div class="dots">${cards.map((_, i) => (i === step ? '<b>●</b>' : '●')).join('')}</div>`;
    const menu = h('div', 'menu menu-row');
    const next = button(last ? 'Enter the Championship' : 'Next', '', () => (last ? onDone() : this.explainer(onDone, step + 1)));
    const skip = button('Skip', '', onDone);
    const items = last ? [next] : [next, skip];
    items.forEach(i => menu.append(i.el)); el.append(box, menu);
    this.app.menu.show({ el, items, horizontal: true, onBack: () => (step ? this.explainer(onDone, step - 1) : onDone()), prompts: ['confirm', 'back'] });
  }

  map(focus?: number) {
    const el = h('div', 'screen solid camp');
    const top = h('div', 'topbar'); top.append(h('h2', '', CAMPAIGN_NAME.toUpperCase()), h('div', 'credits', credits(this.save.credits))); el.append(top);
    const split = h('div', 'split');
    const rows = h('div', 'rows crows'); const side = h('div', 'panel cside');
    const states = CIRCUITS.map(c => circuitState(this.save, c));
    const renderSide = (c?: CircuitDef) => {
      if (!c) { side.innerHTML = `<div class="tag">Ten circuits. Ten wrecks. Every one costs an entry fee.</div>`; return; }
      const st = states[c.n - 1], [done, total] = circuitProgress(this.save, c.id);
      const status = st === 'claimed' ? `Claimed · missions ${done}/${total}` : st === 'entered' ? `Entered · missions ${done}/${total}`
        : st === 'forSale' ? `Open for entry · fee ${credits(c.fee)}` : st === 'locked' ? `Locked: claim circuit ${two(c.n - 1)} first · fee ${credits(c.fee)}`
        : `Planned for a later update · fee ${credits(c.fee)}`;
      side.style.setProperty('--c', c.color);
      side.innerHTML = `<div class="cnum">CIRCUIT ${two(c.n)}</div><div class="cname">${c.name}</div><div class="cplace">${c.place}</div>
        <p class="cblurb">${c.blurb}</p><div class="cstat ${st}">${status}</div>
        ${st === 'entered' || st === 'claimed' ? speakerCard(c.intro.speaker, c.intro.text, 'small') : ''}`;
    };
    const items: Item[] = CIRCUITS.map((c, i) => {
      const st = states[i], [done, total] = circuitProgress(this.save, c.id);
      const r = h('div', `row crow ${st}`); r.style.setProperty('--c', c.color);
      const right = st === 'forSale' ? `<div class="price ${c.fee > this.save.credits ? 'no' : ''}">${credits(c.fee)}</div>`
        : st === 'entered' || st === 'claimed' ? `<div class="cst">${STATE_LABEL[st]} <span>${done}/${total}</span></div>` : `<div class="cst dim">${STATE_LABEL[st]}</div>`;
      r.innerHTML = `<div class="cn">${two(c.n)}</div><div><div class="t">${c.name}</div><div class="d">${c.place}</div></div>${right}`;
      rows.append(r);
      return { el: r, onConfirm: () => { if (st === 'locked' || st === 'planned') this.app.cue('locked'); else this.circuit(c.id); } };
    });
    const unread = this.save.campaign.unread.length;
    const logs = button('Wreck Log', `${this.save.campaign.logs.length} / ${LOGS.length} recovered${unread ? ` · ${unread} new` : ''}`, () => this.logbook());
    const intro = button('Replay opening', 'The Battle of Lyra\'s Veil, and how wreck racing works', () => this.app.playIntro(() => this.map(CIRCUITS.length + 1)));
    const back = button('Back', '', () => this.nav.title());
    for (const b of [logs, intro, back]) { items.push(b); rows.append(b.el); }
    if (unread) logs.el.classList.add('new');
    split.append(rows, side); el.append(split);
    const reach = Math.max(0, states.reduce((a, s, i) => (s === 'entered' || s === 'forSale' ? i : a), 0));
    const f = focus ?? reach;
    renderSide(CIRCUITS[f]);
    this.app.menu.show({ el, items, focus: f, onBack: () => this.nav.title(), prompts: ['select', 'back'],
      onFocus: i => { const c = CIRCUITS[i]; renderSide(c); if (c?.track) this.app.previewTrack(c.track); } });
  }

  circuit(id: string, focus = 0) {
    const c = circuitById(id)!; const st = circuitState(this.save, c);
    if (c.track) this.app.previewTrack(c.track);
    const el = h('div', 'screen solid camp'); el.style.setProperty('--c', c.color);
    const top = h('div', 'topbar'); top.append(h('h2', '', `${two(c.n)} · ${c.name.toUpperCase()}`), h('div', 'credits', credits(this.save.credits))); el.append(top);
    const back = () => this.map(c.n - 1);
    if (st === 'forSale') {
      const box = h('div', 'buyin');
      const short = c.fee - this.save.credits;
      box.innerHTML = `<div class="cplace">${c.place} · ${trackById(c.track!).name}</div><p class="cblurb">${c.blurb}</p>${speakerCard(c.intro.speaker, c.intro.text)}
        <div class="fee">ENTRY FEE <b>${credits(c.fee)}</b></div>
        ${short > 0 ? `<div class="tag warn">You need ${credits(short)} more. Race earlier circuits or Quick Race for prize money, or finish side missions.</div>` : ''}`;
      const menu = h('div', 'menu');
      const pay = button(short > 0 ? 'Not enough credits' : `Pay entry fee · ${credits(c.fee)}`, 'The Veil Court takes its cut up front', () => {
        const r = enterCircuit(this.save, c.id);
        if (!r.ok) { this.app.cue('locked'); return; }
        this.app.save = r.save; this.app.persist(); this.app.cue('buy'); this.circuit(c.id);
      });
      pay.twoTap = true; if (short > 0) pay.el.classList.add('disabled');
      const b = button('Back', '', back);
      menu.append(pay.el, b.el); el.append(box, menu);
      this.app.menu.show({ el, items: [pay, b], focus: short > 0 ? 1 : 0, onBack: back, prompts: ['confirm', 'back'] });
      return;
    }
    el.append(h('div', 'cplace', `${c.place} · ${st === 'claimed' ? '★ CLAIMED · side missions pay out once each' : 'Win the claim race (podium finish) to open the next circuit'}`));
    const rows = h('div', 'rows mlist');
    const items: Item[] = missionsIn(c.id).map(m => {
      const done = this.save.campaign.done.includes(m.id);
      const r = h('div', `row mis ${done ? 'did' : ''} ${m.claim ? 'claim' : ''}`); r.style.setProperty('--c', SPEAKERS[m.speaker].color);
      r.innerHTML = `${portrait(m.speaker, 'mface')}<div><div class="t">${m.claim ? '<em>CLAIM RACE</em> ' : ''}${m.name}</div>
        <div class="d">${m.goals.map(objectiveText).join(' · ')}${m.pilot ? ` · fly as ${RACERS.find(x => x.id === m.pilot)?.nick}` : ''}</div></div>
        <div class="${done ? 'done' : 'price'}">${done ? '★ DONE' : rewardText(m)}</div>`;
      rows.append(r);
      return { el: r, onConfirm: () => this.briefing(m.id) };
    });
    const b = button('Back', '', back); items.push(b); rows.append(b.el);
    el.append(rows);
    this.app.menu.show({ el, items, focus, onBack: back, prompts: ['select', 'back'] });
  }

  briefing(id: string) {
    const m = missionById(id)!; const c = circuitById(m.circuit)!;
    const done = this.save.campaign.done.includes(m.id);
    const el = h('div', 'screen solid camp'); el.style.setProperty('--c', c.color);
    el.append(h('div', 'cnum', `CIRCUIT ${two(c.n)} · ${c.name.toUpperCase()} · ${trackById(c.track!).name.toUpperCase()}`), h('h2', '', m.name.toUpperCase()));
    const box = h('div', 'brief');
    const pilot = m.pilot ? RACERS.find(r => r.id === m.pilot) : undefined;
    const log = logById(m.log);
    box.innerHTML = `${speakerCard(m.speaker, m.brief)}
      <div class="goals"><div class="tag">OBJECTIVES · ALL IN ONE RACE</div>${m.goals.map(g => `<div class="goal">◇ ${objectiveText(g)}</div>`).join('')}
      ${pilot ? `<div class="goal pilot">✈ You fly ${pilot.name}'s ${pilot.shipName}</div>` : ''}</div>
      <div class="rew"><span>REWARD</span><b>${done ? '★ Completed · replay for prize money' : rewardText(m)}</b>
      <span>WRECK LOG</span><b>${done && log ? log.title : 'Recovered on completion'}</b></div>`;
    const menu = h('div', 'menu menu-row');
    const launch = button('Launch', pilot ? `as ${pilot.nick}` : 'choose your pilot', () => {
      if (pilot) this.app.startRace(pilot.id, m.id);
      else this.nav.racerSelect({ missionId: m.id, exclude: m.goals.flatMap(g => (g.kind === 'beat' ? [g.racer] : [])), onBack: () => this.briefing(m.id) });
    });
    const back = button('Back', '', () => this.circuit(c.id, missionsIn(c.id).indexOf(m)));
    menu.append(launch.el, back.el); el.append(box, menu);
    this.app.menu.show({ el, items: [launch, back], horizontal: true, onBack: () => this.circuit(c.id, missionsIn(c.id).indexOf(m)), prompts: ['confirm', 'back'] });
  }

  logbook(focus = 0) {
    const el = h('div', 'screen solid camp');
    const top = h('div', 'topbar'); top.append(h('h2', '', 'WRECK LOG'), h('div', 'tag', `${this.save.campaign.logs.length} / ${LOGS.length} RECOVERED`)); el.append(top);
    const split = h('div', 'split'); const rows = h('div', 'rows lrows'); const side = h('div', 'panel lside');
    const got = LOGS.filter(l => this.save.campaign.logs.includes(l.id));
    const read = (i: number) => {
      const l = got[i];
      if (!l) { side.innerHTML = '<p class="cblurb">Complete campaign missions to recover flight recorders, court rulings and letters from the Battle of Lyra\'s Veil.</p>'; return; }
      side.style.setProperty('--c', circuitById(l.circuit)!.color);
      side.innerHTML = `<div class="cnum">${l.source}</div><div class="cname">${l.title}</div><p class="logtext">${nl(l.text)}</p>`;
      const u = this.save.campaign.unread;
      if (u.includes(l.id)) { this.save.campaign.unread = u.filter(x => x !== l.id); this.app.persist(); items[i]?.el.classList.remove('new'); }
    };
    const items: Item[] = [];
    let last = '';
    for (const l of got) {
      if (l.circuit !== last) { last = l.circuit; const c = circuitById(l.circuit)!; rows.append(h('div', 'tag mhead', `${two(c.n)} · ${c.name.toUpperCase()}`)); }
      const r = h('div', `row lrow ${this.save.campaign.unread.includes(l.id) ? 'new' : ''}`);
      r.innerHTML = `<div><div class="t">${l.title}</div><div class="d">${l.source}</div></div>`;
      rows.append(r); items.push({ el: r });
    }
    const back = button('Back', '', () => this.map(CIRCUITS.length)); items.push(back); rows.append(back.el);
    split.append(rows, side); el.append(split);
    read(Math.min(focus, got.length - 1));
    this.app.menu.show({ el, items, focus: got.length ? focus : 0, onBack: () => this.map(CIRCUITS.length), onFocus: read, prompts: ['back'] });
  }
}

/** The campaign block on the results screen: objectives ticked off, the reward, and the wreck log recovered. */
export function campaignResultHtml(r: CampaignResult): string {
  const m = r.mission;
  const head = r.met ? (r.first ? 'MISSION COMPLETE' : 'MISSION COMPLETE · ALREADY CLAIMED') : 'MISSION FAILED';
  const checks = r.checks.map(c => `<div class="goal ${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '✗'} ${c.text} <span>${c.got}</span></div>`).join('');
  const reward = r.first ? `<div class="rew1">Reward: <b>₡${m.reward.credits.toLocaleString()}</b>${r.partName ? ` + <b>${r.partName}</b> installed free` : ''}</div>` : '';
  const claimed = r.claimed ? `<div class="claimed">★ CIRCUIT ${two(r.claimed.n)} CLAIMED · ${r.next ? (r.next.track ? `Circuit ${two(r.next.n)}, ${r.next.name}, is open for entry (₡${r.next.fee.toLocaleString()})` : `Circuit ${two(r.next.n)}, ${r.next.name}, is coming in a later update`) : 'You are the Veil Champion'}</div>` : '';
  const log = r.first && r.log ? `<div class="logrec"><div class="cnum">WRECK LOG RECOVERED · ${r.log.source}</div><div class="cname">${r.log.title}</div><p class="logtext">${nl(r.log.text)}</p></div>` : '';
  return `<div class="panel campres ${r.met ? 'met' : 'fail'}"><div class="mh">${head} · ${m.name}</div>${checks}${reward}${claimed}${log}</div>`;
}
