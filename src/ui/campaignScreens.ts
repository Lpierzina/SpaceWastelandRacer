import { DEMO_CIRCUITS, circuitInEdition, freeName } from '../edition';
import { controlsFor } from '../data/controls';
import { CAMPAIGN_NAME, CIRCUITS, SPEAKERS, circuitById, logById, missionById, missionsIn, type CircuitDef, type MissionDef } from '../data/campaign';
import { FACTIONS, factionById } from '../data/factions';
import { sceneFor } from '../data/circuitScenes';
import { FIELD_SUPPORT, seatFor } from '../data/storyScenes';
import { MENTOR_PLACES, debriefFor } from '../data/mentorScenes';
import { SHIPS, shipDef, shipOwner } from '../data/ships';
import { QUICK_RACERS, RACERS, racerById, type RacerDef, type ShipKind } from '../data/racers';
import { anyRacer, rivalById, type RivalDef } from '../data/rivals';
import { trackById } from '../data/tracks';
import { suitedTo, suitsAbility } from '../data/trackTypes';
import {
  buyShip, campaignRacer, circuitProgress, circuitState, enterCircuit, goalTexts, homeBond, loanMark, logFaction, logTotals, missionBlock, missionShip,
  rewardText, selectShip, setFaction, shipState, type CircuitState, type MissionOutcome, type ShipState,
} from '../game/campaign';
import { effectiveStats } from '../game/stats';
import { markLabel } from '../data/parts';
import { CHARGES, chargesText, COOLDOWN, FLIGHT, SALVAGE_SPEED, SHORTER, TRICK } from '../game/race';
import { button, h, type Item } from './menu';
import { portrait, speakerCard } from './portraits';
import { fittedLine, shipImg, stageHtml, statBars } from './shipBits';
import { pilotOf, type StageSpec } from '../render/showcase';
import type { AppApi } from './screens';

const credits = (n: number) => `₡ ${n.toLocaleString()}`;
const two = (n: number) => String(n).padStart(2, '0');
/** who races this circuit with you: a row of coloured call-signs; `who` adds a line for each rival who isn't a legend */
function gridStrip(c: CircuitDef, who = false): string {
  const field = (c.field ?? RACERS.map(r => r.id)).map(id => anyRacer(id)).filter((r): r is RacerDef => !!r);
  const chips = field.map(r => `<b style="--c:${r.color}" title="${r.name} · ${r.role}">${r.nick}</b>`).join('');
  const rivals = who ? field.map(r => rivalById(r.id)).filter((r): r is RivalDef => !!r) : [];
  const lines = rivals.map(r => `<div><b style="--c:${r.color}">${r.nick}</b> ${r.name} · ${r.role}</div>`).join('');
  const tr = c.track ? trackById(c.track) : undefined;
  const rule = tr?.hull ? `<div class="suits">⛭ <b>${shipName(tr.hull)}s only</b>: everyone flies one, the clans lend you one if you have none${tr.purse ? ` · clan purse: prize money <b>×${tr.purse}</b>` : ''}</div>`
    : tr?.partsPurse ? `<div class="suits">⚙ <b>Paid in parts</b>: prize money ×${tr.purse ?? 1}, but a podium installs parts cut from the titan (two for a win)</div>` : '';
  return `<div class="cgrid"><span>ON THE GRID · ${field.length} + YOU</span>${chips}</div>${rule}${lines ? `<div class="gridwho">${lines}</div>` : ''}`;
}
const nl = (t: string) => t.replace(/\n/g, '<br>');

/** What the campaign results block needs (the mission and how the race went against it). */
export interface CampaignResult extends Omit<MissionOutcome, 'save'> { mission: MissionDef }

/** The hooks back into the rest of the menus. */
export interface MenuNav { title(): void; /** "in the full game": what it adds and how to get it */ fullGame(onBack: () => void): void }

const STATE_LABEL: Record<CircuitState, string> = { claimed: '★ CLAIMED', entered: 'ENTERED', forSale: 'ENTRY', locked: 'LOCKED', planned: 'COMING SOON', fullGame: 'FULL GAME' };
/** map menu entries after the ten circuits */
const M_HANGAR = CIRCUITS.length, M_LOGS = M_HANGAR + 1, M_PEOPLE = M_HANGAR + 2, M_INTRO = M_HANGAR + 3, M_SEAT = M_HANGAR + 4;
const shipName = (k: ShipKind) => shipOwner(k).shipName;
/** the mission that is a ship's trial, if this one is */
const trialShip = (m: MissionDef) => SHIPS.find(sd => sd.trial === m.id && sd.price > 0 && !sd.sellsAt);
/** the track a ship's ability suits (a shorter cooldown there), among the tracks built so far */
const suitedCircuit = (k: ShipKind) => CIRCUITS.find(c => c.track && suitedTo(trackById(c.track)).some(s => s.ability === shipOwner(k).ability));

/** Campaign menus: the championship map, buying into a circuit, mission briefings, and the Wreck Log. */
export class CampaignScreens {
  constructor(private app: AppApi, private nav: MenuNav) {}
  private get save() { return this.app.save; }

  /** From the title menu: pick your people the first time, then the opening cut-scene (told their way), then the map. */
  open() {
    const go = () => (this.save.campaign.introSeen ? this.map() : this.app.playIntro(() => this.map()));
    if (!this.save.campaign.faction) this.people(go, () => this.nav.title());
    else go();
  }

  /** Choose your people: your perk, your mentor, your home ship, and your side of the story. */
  people(onDone: () => void, onBack: () => void) {
    const cur = this.save.campaign.faction;
    const el = h('div', 'screen camp');
    el.append(h('h2', '', cur ? 'CHANGE YOUR PEOPLE' : 'CHOOSE YOUR PEOPLE'),
      h('div', 'tag', 'Everyone starts in a Scrapper · your people set your perk, your mentor and your side of the war'));
    const wrap = h('div', 'cards fcards'); const pitch = h('div', 'panel fpitch');
    // each people's mentor in full, their ship behind them: live on the card with focus
    const sc = this.app.showcase, specs: StageSpec[] = FACTIONS.map(f => ({ pilot: pilotOf(f.mentor), ship: f.homeShip, color: f.color }));
    const items: Item[] = FACTIONS.map((f, i) => {
      const c = h('div', `card fcard ${f.id === cur ? 'cur' : ''}`); c.style.setProperty('--c', f.color);
      const home = shipOwner(f.homeShip), perk = QUICK_RACERS.find(r => r.perk === f.perk)!;
      c.innerHTML = `${stageHtml(sc, specs[i], '', 360, 225)}<div class="ftop">${portrait(f.mentor, 'fface')}<div><div class="nm">${f.name}</div><div class="nk">${f.people}</div>
        <div class="fmentor">Mentor · ${SPEAKERS[f.mentor].name}</div></div></div>
        <p class="fview">"${f.view}"</p>
        <div class="perk"><b>Perk · ${perk.perkName}</b> ${perk.perkText}</div>
        <div class="perk"><b>Home ship · ${home.shipName}</b> +1 to every stat when you fly it</div>`;
      wrap.append(c);
      return { el: c, twoTap: true, onConfirm: () => { this.app.save = setFaction(this.save, f.id); this.app.persist(); this.app.cue('buy'); onDone(); } };
    });
    const showPitch = (i: number) => {
      const f = FACTIONS[i]; if (!f) return;
      sc?.attach(items[i]?.el.querySelector('.stage') ?? null, specs[i]);
      pitch.style.setProperty('--c', f.color);
      pitch.innerHTML = `<b>${f.name.toUpperCase()}</b> · ${f.pitch}${cur && cur !== f.id ? '<br><span class="dim">Switching keeps your circuits, ships and credits. Win a claim race again to recover your new people\'s log for it.</span>' : ''}`;
    };
    el.append(wrap, pitch);
    const focus = Math.max(0, FACTIONS.findIndex(f => f.id === cur));
    showPitch(focus);
    this.app.menu.show({ el, items, focus, horizontal: true, onFocus: showPitch, onBack, prompts: ['select', 'back'] });
  }

  /** After the cut-scene: four quick cards on how wreck racing and the campaign work. */
  explainer(onDone: () => void, step = 0) {
    const dev = this.app.menu.device;
    const keys = controlsFor(dev, this.app.save.settings.bindings);
    const cards: { title: string; color: string; html: string }[] = [
      { title: 'WRECK RACING', color: '#ff6fd0', html: '<p>The fleets call wreck racers <b>wasters</b>. Wear it.</p><p>Every race is three laps through a battlefield. Fly through the gates, keep clear of debris that glows orange in your path, and cross the <b>checkered gate</b> first.</p><p>Amber and red <b>chevrons</b> mark the bends, and the call on your HUD says which way and how far. On the final lap a FINISH bar at the top counts down the distance to the line.</p>' },
      { title: 'CONTROLS', color: '#3ff0ff', html: `<p>Boost burns the bar. Lay off it for ${FLIGHT.boostWait} seconds and it refills by itself. Gate rings and boost pads top it up, and the further back you are, the more each ring gives. In last place your boost is also stronger, and burns slower.</p><p>Your green <b>Reserves</b> are a second bar, faster still, but nothing refills them: one bar for the whole race. You burn one or the other, never both.</p><p>You start with ${CHARGES.most} charges of your <b>ability</b>, and can use them as fast as you like. They come back one at a time: quickest in last place, ${Math.round(COOLDOWN.place * 100)}% slower for every place above that, and one more every lap.</p><p>Skim past debris without touching it and you fly at least <b>${Math.round(FLIGHT.rush * 100)}% faster</b> for a second. Hit your Reserves in that second for a <b>trick</b>: a spin, ${Math.round(TRICK.speed * 100)}% more speed for half a second, and a little boost.</p><div class="keys">${keys.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div>` },
      { title: 'EARN CREDITS', color: '#ffd04a', html: `<p>You get prize money for where you finish, plus credits for salvage pods, near misses and gates flown dead centre.</p><p>Spend it in the <b>Garage</b> on engines, thrusters, armor, boost and nanites. Parts stay on the ship you fit them to, and you can see them on its hull. Every new ship starts from stock. They work in the campaign only.</p><p>Each pod you carry in a race also makes you <b>${Math.round(SALVAGE_SPEED.per * 100)}% faster</b>, up to ${Math.round(SALVAGE_SPEED.max * SALVAGE_SPEED.per * 100)}%. Crash, and you lose about half of them; a scrape costs a few. Armor saves some.</p>` },
      { title: 'WIN YOUR SHIPS', color: '#7fc8ff', html: '<p>Everyone starts in a <b>Scrapper</b>. Each legend\'s ship has a <b>trial</b>: fly it on loan and master its ability. Pass, and it is for sale in the <b>Hangar</b>. The Pink Phantom costs the most by far: win her trial at Corvane Station, then save up.</p><p>Every track suits one ability: there it has a <b>25% shorter cooldown</b>, and some missions need that ship. Your people\'s own ship gives <b>+1 to every stat</b>.</p>' },
      { title: 'BUY YOUR WAY IN', color: '#8dff9a', html: '<p>Each of the ten circuits costs an <b>entry fee</b>, paid to the Veil Court. Finish a circuit\'s claim race on the podium to open the next one. Each circuit has its own grid: some legends, and the crews who race there.</p><p>Side missions pay credits and free parts, and recover <b>Wreck Logs</b>: pieces of what really happened at Lyra\'s Veil, some of them only your people would find.</p>' },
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
        : st === 'fullGame' ? `In the full game · the ${freeName()} runs to circuit ${two(DEMO_CIRCUITS)}`
        : `Planned for a later update · fee ${credits(c.fee)}`;
      side.style.setProperty('--c', c.color);
      side.innerHTML = `<div class="cnum">CIRCUIT ${two(c.n)}</div><div class="cname">${c.name}</div><div class="cplace">${c.place}</div>
        <p class="cblurb">${c.blurb}</p><div class="cstat ${st}">${status}</div>${c.track ? gridStrip(c) : ''}
        ${st === 'entered' || st === 'claimed' ? speakerCard(c.intro.speaker, c.intro.text, 'small') : ''}`;
    };
    const items: Item[] = CIRCUITS.map((c, i) => {
      const st = states[i], [done, total] = circuitProgress(this.save, c.id);
      const r = h('div', `row crow ${st}`); r.style.setProperty('--c', c.color);
      const right = st === 'forSale' ? `<div class="price ${c.fee > this.save.credits ? 'no' : ''}">${credits(c.fee)}</div>`
        : st === 'entered' || st === 'claimed' ? `<div class="cst">${STATE_LABEL[st]} <span>${done}/${total}</span></div>` : `<div class="cst dim">${STATE_LABEL[st]}</div>`;
      r.innerHTML = `<div class="cn">${two(c.n)}</div><div><div class="t">${c.name}</div><div class="d">${c.place}</div></div>${right}`;
      rows.append(r);
      return { el: r, onConfirm: () => {
        if (st === 'fullGame') this.nav.fullGame(() => this.map(i));
        else if (st === 'locked' || st === 'planned') this.app.cue('locked'); else this.circuit(c.id);
      } };
    });
    const unread = this.save.campaign.unread.length, [got, total] = logTotals(this.save);
    const f = factionById(this.save.campaign.faction);
    const hangar = button('Hangar', `${this.save.campaign.ships.length} / ${SHIPS.length} ships · flying the ${shipName(this.save.campaign.ship)}`, () => this.hangar(() => this.map(M_HANGAR)));
    const logs = button('Wreck Log', `${got} / ${total} recovered${unread ? ` · ${unread} new` : ''}`, () => this.logbook());
    const people = button('Your people', f ? `${f.name} · ${f.title}` : 'Choose who you fly for', () => this.people(() => this.map(M_PEOPLE), () => this.map(M_PEOPLE)));
    const intro = button('Replay opening', 'The Battle of Lyra\'s Veil, told your people\'s way', () => this.app.playIntro(() => this.map(M_INTRO)));
    // your people's Seat, once you have seen it: the minute the war began, from inside one of your own ships
    const seat = seatFor(this.save.campaign.faction), seen = seat && this.save.campaign.scenes.includes(seat.id);
    const mine = seat && seen ? button('Replay your people\'s minute', `${seat.title} · 06:10:40, from inside your own people's ship`, () => this.app.playSeat(() => this.map(M_SEAT))) : null;
    const back = button('Back', '', () => this.nav.title());
    for (const b of [hangar, logs, people, intro, mine, back]) if (b) { items.push(b); rows.append(b.el); }
    if (unread) logs.el.classList.add('new');
    split.append(rows, side); el.append(split);
    const reach = Math.max(0, states.reduce((a, s, i) => (s === 'entered' || s === 'forSale' ? i : a), 0));
    const fi = focus ?? reach;
    renderSide(CIRCUITS[fi]);
    this.app.menu.show({ el, items, focus: fi, onBack: () => this.nav.title(), prompts: ['select', 'back'],
      // the side panel follows the focus; the 3D backdrop doesn't: building a track's world on every row the pointer
      // crossed froze the page (seconds per track on some GPUs). Opening a circuit shows its track.
      onFocus: i => renderSide(CIRCUITS[i]) });
  }

  circuit(id: string, focus = 0) {
    const c = circuitById(id)!; const st = circuitState(this.save, c);
    if (st === 'fullGame') { this.nav.fullGame(() => this.map(c.n - 1)); return; }
    const seen = this.save.campaign.scenes, inside = st === 'entered' || st === 'claimed';
    // your people's Seat, the first time you open a circuit with a people (again whenever you switch people)
    const seat = seatFor(this.save.campaign.faction);
    if (inside && seat && !seen.includes(seat.id)) { this.app.playSeat(() => this.circuit(id, focus)); return; }
    // your mentor's debrief, in their own place, the first time you open the circuit you have just claimed (1 to 9; older
    // claims, from before you had a people or before debriefs, are on the replay button instead of all playing at once)
    const fid = this.save.campaign.faction, debrief = fid && st === 'claimed' ? debriefFor(fid, c.id) : undefined;
    const latest = [...CIRCUITS].reverse().find(x => circuitState(this.save, x) === 'claimed');
    if (debrief && latest === c && !seen.includes(debrief.id)) { this.app.playDebrief(c.id, () => this.circuit(id, focus)); return; }
    // Field Support, 02:10: once circuit 7 is claimed, the next time you open a circuit
    if (inside && circuitState(this.save, circuitById('c7')!) === 'claimed' && !seen.includes(FIELD_SUPPORT.id)) { this.app.playFieldSupport(() => this.circuit(id, focus)); return; }
    // the circuit's cut-scene plays the first time you come in (once the entry fee is paid)
    if (inside && sceneFor(c.id) && !seen.includes(c.id)) { this.app.playCircuitScene(c.id, () => this.circuit(id, focus)); return; }
    if (c.track) this.app.previewTrack(c.track);
    const el = h('div', 'screen solid camp'); el.style.setProperty('--c', c.color);
    const top = h('div', 'topbar'); top.append(h('h2', '', `${two(c.n)} · ${c.name.toUpperCase()}`), h('div', 'credits', credits(this.save.credits))); el.append(top);
    const back = () => this.map(c.n - 1);
    if (st === 'forSale') {
      const box = h('div', 'buyin');
      const short = c.fee - this.save.credits;
      box.innerHTML = `<div class="cplace">${c.place} · ${trackById(c.track!).name}</div><p class="cblurb">${c.blurb}</p>${speakerCard(c.intro.speaker, c.intro.text)}
        ${gridStrip(c, true)}<div class="fee">ENTRY FEE <b>${credits(c.fee)}</b></div>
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
    el.append(h('div', 'cplace', `${c.place} · ${st === 'claimed' ? '★ CLAIMED · side missions pay out once each' : c.n === CIRCUITS.length ? 'The final: a podium puts your name on the Championship roll. Win it, and the Veil is yours.' : 'Win the claim race (podium finish) to open the next circuit'}`));
    const f = factionById(this.save.campaign.faction), line = f?.circuits[c.id]?.line;
    const tr = trackById(c.track!), suited = suitedTo(tr).flatMap(s => SHIPS.filter(sd => shipOwner(sd.kind).ability === s.ability).map(sd => ({ sd, why: s.why })));
    const head = h('div', 'chead');
    head.innerHTML = `${line ? speakerCard(f!.mentor, line, 'small') : ''}
      ${SHIPS.filter(sd => (sd.sellsAt === c.id || sd.prizeAt === c.id) && !this.save.campaign.ships.includes(sd.kind)).map(sd => `<div class="suits">✈ <b>${shipName(sd.kind)}</b> on sale in the Hangar, ${credits(sd.price)}<span>${sd.prizeAt === c.id ? 'Or win any race here and it\'s yours, free.' : ''}</span></div>`).join('')}
      ${gridStrip(c)}${tr.everyAbility ? `<div class="suits">⚡ <b>Every ability</b>: ${SHORTER} here · any hull can win<span>${tr.affinityWhy ?? ''}</span></div>` : ''}${suited.map(({ sd, why }) => `<div class="suits">⚡ <b>${shipOwner(sd.kind).abilityName}</b>: ${SHORTER} here · ${shipName(sd.kind)}<span>${why}</span></div>`).join('')}`;
    el.append(head);
    const rows = h('div', 'rows mlist');
    const items: Item[] = missionsIn(c.id).map(m => {
      const done = this.save.campaign.done.includes(m.id), block = missionBlock(this.save, m), trial = trialShip(m);
      const r = h('div', `row mis ${done ? 'did' : ''} ${m.claim ? 'claim' : ''} ${block === 'needShip' ? 'need' : ''}`); r.style.setProperty('--c', SPEAKERS[m.speaker].color);
      const own = !!m.ship && this.save.campaign.ships.includes(m.ship);
      const ship = m.ship ? (m.loaner ? (own && trackById(c.track!).hull ? ` · your own ${shipName(m.ship)}` : ` · loaner: ${shipName(m.ship)}`) : ` · ${block === 'needShip' ? 'needs' : 'fly'} your ${shipName(m.ship)}`) : '';
      r.innerHTML = `${portrait(m.speaker, 'mface')}<div><div class="t">${m.claim ? '<em>CLAIM RACE</em> ' : ''}${trial ? '<em class="tri">TRIAL</em> ' : ''}${m.name}</div>
        <div class="d">${goalTexts(m).join(' · ')}${ship}</div></div>
        <div class="${done ? 'done' : 'price'}">${done ? '★ DONE' : rewardText(m)}</div>`;
      rows.append(r);
      return { el: r, onConfirm: () => this.briefing(m.id) };
    });
    const scene = sceneFor(c.id);
    if (scene) {
      const replay = button('Replay cut-scene', `${scene.title}, told your people's way`, () => this.app.playCircuitScene(c.id, () => this.circuit(c.id, items.indexOf(replay))));
      items.push(replay); rows.append(replay.el);
    }
    if (debrief) {
      const mentor = racerById(factionById(fid)!.mentor);
      const db = button(`Debrief with ${mentor.name}`, `${MENTOR_PLACES[fid!].place} · what you brought back from here`, () => this.app.playDebrief(c.id, () => this.circuit(c.id, items.indexOf(db))));
      items.push(db); rows.append(db.el);
    }
    if (c.id === 'c7' && this.save.campaign.scenes.includes(FIELD_SUPPORT.id)) {
      const fs = button('Replay Field Support', `${FIELD_SUPPORT.title} · four hours before the talks`, () => this.app.playFieldSupport(() => this.circuit(c.id, items.indexOf(fs))));
      items.push(fs); rows.append(fs.el);
    }
    if (c.id === 'c10' && this.save.campaign.scenes.includes('ending')) {
      const end = button('Replay the ending', 'Who Fired First · Champion of the Veil', () => this.app.playEnding(() => this.circuit(c.id, items.indexOf(end))));
      items.push(end); rows.append(end.el);
    }
    const hangar = button('Hangar', `flying the ${shipName(this.save.campaign.ship)}`, () => this.hangar(() => this.circuit(c.id, items.indexOf(hangar))));
    const b = button('Back', '', back);
    for (const x of [hangar, b]) { items.push(x); rows.append(x.el); }
    el.append(rows);
    this.app.menu.show({ el, items, focus, onBack: back, prompts: ['select', 'back'] });
  }

  briefing(id: string) {
    const m = missionById(id)!; const c = circuitById(m.circuit)!;
    const done = this.save.campaign.done.includes(m.id), block = missionBlock(this.save, m);
    const kind = missionShip(this.save, m), me = campaignRacer(this.save, kind), tr = trackById(c.track!), trial = trialShip(m);
    const el = h('div', 'screen solid camp'); el.style.setProperty('--c', c.color);
    el.append(h('div', 'cnum', `CIRCUIT ${two(c.n)} · ${c.name.toUpperCase()}${tr.name === c.name ? '' : ` · ${tr.name.toUpperCase()}`}`), h('h2', '', m.name.toUpperCase()));
    const box = h('div', 'brief');
    const log = logById(m.log);
    const hullRule = tr.hull === kind ? ` · ${shipName(kind)}s only on ${tr.name}` : '';
    const shipLine = m.loaner && this.save.campaign.ships.includes(kind) && hullRule ? `✈ You fly your own ${shipName(kind)}, tuned to at least ${markLabel(loanMark(m))} all round for this one${hullRule}`
      : m.loaner ? `✈ Loaner: you fly the ${shipName(kind)} for this one, tuned to ${markLabel(loanMark(m))} all round${hullRule}`
      : block === 'needShip' ? `✈ Needs your own ${shipName(kind)}: pass its trial, then buy it in the Hangar`
        : `✈ You fly your ${shipName(kind)}${m.ship ? '' : ' (change it in the Hangar)'}`;
    const notes = [
      homeBond(this.save, kind) ? 'Home-ship bond: +1 to every stat' : '',
      `⚡ ${me.abilityName}: ${chargesText(me.ability, suitsAbility(tr, me.ability))}${suitsAbility(tr, me.ability) ? ` (${SHORTER.replace(' cooldown', '')} on this track)` : ''}`,
      trial && shipState(this.save, trial.kind) === 'trial' ? `Pass to put the ${shipName(trial.kind)} up for sale in the Hangar (${credits(trial.price)})` : '',
      ...SHIPS.filter(sd => sd.prizeAt === m.circuit && !this.save.campaign.ships.includes(sd.kind)).map(sd => `★ Win this race and the ${shipName(sd.kind)} is yours, free`),
    ].filter(Boolean);
    box.innerHTML = `${speakerCard(m.speaker, m.brief)}
      <div class="goals"><div class="tag">OBJECTIVES · ALL IN ONE RACE</div>${goalTexts(m).map(g => `<div class="goal">◇ ${g}</div>`).join('')}
      <div class="goal pilot ${block === 'needShip' ? 'no' : ''}">${shipLine}</div>${notes.map(n => `<div class="goal note">${n}</div>`).join('')}</div>
      <div class="rew"><span>REWARD</span><b>${done ? '★ Completed · replay for prize money' : rewardText(m)}</b>
      <span>WRECK LOG</span><b>${done && log ? log.title : 'Recovered on completion'}</b></div>`;
    const menu = h('div', 'menu menu-row');
    const toCircuit = () => this.circuit(c.id, missionsIn(c.id).indexOf(m));
    const launch = block === 'needShip'
      ? button('Hangar', `the ${shipName(kind)} is not yours yet`, () => this.hangar(() => this.briefing(m.id), SHIPS.findIndex(sd => sd.kind === kind)))
      : button('Launch', `in the ${shipName(kind)}`, () => this.app.startRace('you', m.id));
    const hangar = button('Hangar', 'change ship', () => this.hangar(() => this.briefing(m.id)));
    const back = button('Back', '', toCircuit);
    const items = m.ship ? [launch, back] : [launch, hangar, back];
    items.forEach(i => menu.append(i.el)); el.append(box, menu);
    this.app.menu.show({ el, items, horizontal: true, onBack: toCircuit, prompts: ['confirm', 'back'] });
  }

  /** Your ships: fly one you own, buy one whose trial you passed, or go fly a trial. */
  hangar(onBack: () => void, focus?: number) {
    const el = h('div', 'screen solid camp');
    const top = h('div', 'topbar'); top.append(h('h2', '', 'HANGAR'), h('div', 'credits', credits(this.save.credits))); el.append(top);
    const split = h('div', 'split'); const rows = h('div', 'rows hrows'); const side = h('div', 'panel hside');
    const f = factionById(this.save.campaign.faction), stg = this.app.showcase;
    const stage = h('div'), info = h('div'); side.append(stage, info);
    const label = (k: ShipKind, st: ShipState) => {
      const d = shipDef(k), tm = missionById(d.trial), tc = tm && circuitById(tm.circuit);
      if (st === 'owned') return this.save.campaign.ship === k ? '<div class="cst">FLYING</div>' : '<div class="cst dim">OWNED</div>';
      if (st === 'forSale') return `<div class="price ${d.price > this.save.credits ? 'no' : ''}">${credits(d.price)}</div>`;
      const at = d.sellsAt ? circuitById(d.sellsAt) : undefined;
      if (!circuitInEdition((at ?? tc)?.n ?? 0)) return '<div class="cst dim">FULL GAME</div>';
      if (at) return `<div class="cst dim">ON SALE AT · ${two(at.n)}</div>`;
      if (st === 'trial') return `<div class="cst tri">TRIAL · ${two(tc!.n)}</div>`;
      return `<div class="cst dim">LOCKED · ${tc ? two(tc.n) : '--'}</div>`;
    };
    const renderSide = (i: number) => {
      const d = SHIPS[i]; if (!d) return;
      const o = shipOwner(d.kind), st = shipState(this.save, d.kind), me = campaignRacer(this.save, d.kind);
      const tm = missionById(d.trial), tc = tm && circuitById(tm.circuit), sc = suitedCircuit(d.kind);
      side.style.setProperty('--c', o.color);
      const at = d.sellsAt ? circuitById(d.sellsAt) : undefined, prize = d.prizeAt ? circuitById(d.prizeAt) : undefined;
      const prizeNote = prize ? ` Or win a race at ${two(prize.n)}, ${prize.name}, and it's yours free.` : '';
      const short = d.price > this.save.credits ? ` (you need ${credits(d.price - this.save.credits)} more)` : '';
      const status = st === 'owned' ? (this.save.campaign.ship === d.kind ? 'You are flying this ship.' : 'Yours. Select it to fly it.')
        : st === 'forSale' && at && !this.save.campaign.done.includes(d.legacyTrial ?? '-') ? `On sale since you entered ${at.name}. Buy it for <b>${credits(d.price)}</b>${short}.${prizeNote}`
        : st === 'forSale' ? `Trial passed. Buy it for <b>${credits(d.price)}</b>${short}.${prizeNote}`
        : !circuitInEdition((at ?? tc)?.n ?? 0) ? `In the full game: ${at ? 'it goes on sale' : 'its trial is'} at circuit ${two((at ?? tc)!.n)}, ${(at ?? tc)!.name}. The ${freeName()} runs to circuit ${two(DEMO_CIRCUITS)}.`
        : at ? `Goes on sale when you enter circuit ${two(at.n)}, ${at.name} (${credits(d.price)}).${prizeNote}`
          : st === 'trial' ? `Fly the <b>${tm!.name}</b> in circuit ${two(tc!.n)}, ${tc!.name}, to put it up for sale (${credits(d.price)}).`
            : `Its trial, <b>${tm?.name ?? '?'}</b>, opens when you enter circuit ${tc ? `${two(tc.n)}, ${tc.name}` : '?'}. Price ${credits(d.price)}.`;
      // the ship on a turntable (drag it round)
      const spec: StageSpec = { ship: d.kind, color: o.color, marks: this.save.owned[d.kind] };
      stage.innerHTML = stageHtml(stg, spec); stg?.attach(stage.querySelector('.stage'), spec);
      info.innerHTML = `<div class="cname">${o.shipName}</div><div class="cplace">${o.shipClass} · ${o.name}'s design</div>
        ${fittedLine(this.save.owned[d.kind])}${statBars(effectiveStats(me, this.save.owned[d.kind]))}
        ${homeBond(this.save, d.kind) ? `<div class="perk bond"><b>Home-ship bond</b> · ${f!.name}: +1 to every stat (included above)</div>` : ''}
        <div class="perk ab"><b>⚡ ${o.abilityName}</b> · ${o.abilityText}</div>
        <div class="perk"><b>Suits ${sc ? `${two(sc.n)} · ${sc.name}` : 'a later circuit'}</b> · ${sc ? suitedTo(trackById(sc.track!)).find(s => s.ability === o.ability)!.why : d.suitedNote}</div>
        <div class="cstat ${st}">${status}</div>`;
    };
    const items: Item[] = SHIPS.map((d, i) => {
      const st = shipState(this.save, d.kind), o = shipOwner(d.kind);
      const r = h('div', `row hrow ${st}`); r.style.setProperty('--c', o.color);
      r.innerHTML = `<img class="hthumb" src="${shipImg(d.kind)}" alt=""><div><div class="t">${o.shipName}</div><div class="d">${o.nick}'s · ⚡ ${o.abilityName}${f?.homeShip === d.kind ? ' · your people\'s ship' : ''}</div></div>${label(d.kind, st)}`;
      rows.append(r);
      return { el: r, twoTap: st === 'forSale', onConfirm: () => {
        if (st === 'owned') { this.app.save = selectShip(this.save, d.kind); this.app.persist(); this.app.cue('buy'); this.hangar(onBack, i); return; }
        if (st === 'forSale') {
          const res = buyShip(this.save, d.kind);
          if (!res.ok) { this.app.cue('locked'); return; }
          this.app.save = res.save; this.app.persist(); this.app.cue('buy'); this.hangar(onBack, i); return;
        }
        if (st === 'trial') { this.briefing(d.trial); return; }
        this.app.cue('locked');
      } };
    });
    const back = button('Back', '', onBack); items.push(back); rows.append(back.el);
    split.append(rows, side); el.append(split);
    const fi = focus ?? Math.max(0, SHIPS.findIndex(d => d.kind === this.save.campaign.ship));
    renderSide(fi);
    this.app.menu.show({ el, items, focus: fi, onBack, onFocus: renderSide, prompts: ['select', 'back'] });
  }

  logbook(focus = 0) {
    const [count, total] = logTotals(this.save);
    const el = h('div', 'screen solid camp');
    const top = h('div', 'topbar'); top.append(h('h2', '', 'WRECK LOG'), h('div', 'tag', `${count} / ${total} RECOVERED`)); el.append(top);
    const split = h('div', 'split'); const rows = h('div', 'rows lrows'); const side = h('div', 'panel lside');
    // by circuit; in each, the shared logs first, then your people's
    const have = this.save.campaign.logs.map(id => logById(id)).filter(l => !!l);
    const got = CIRCUITS.flatMap(c => [...have.filter(l => l.circuit === c.id && !logFaction(l.id)), ...have.filter(l => l.circuit === c.id && logFaction(l.id))]);
    const read = (i: number) => {
      const l = got[i];
      if (!l) { side.innerHTML = '<p class="cblurb">Complete campaign missions to recover flight recorders, court rulings and letters from the Battle of Lyra\'s Veil. Claim a circuit to recover a log only your people would find.</p>'; return; }
      const lf = logFaction(l.id);
      side.style.setProperty('--c', lf?.color ?? circuitById(l.circuit)!.color);
      side.innerHTML = `<div class="cnum">${lf ? `${lf.name.toUpperCase()} · ` : ''}${l.source}</div><div class="cname">${l.title}</div><p class="logtext">${nl(l.text)}</p>`;
      const u = this.save.campaign.unread;
      if (u.includes(l.id)) { this.save.campaign.unread = u.filter(x => x !== l.id); this.app.persist(); items[i]?.el.classList.remove('new'); }
    };
    const items: Item[] = [];
    let last = '';
    for (const l of got) {
      if (l.circuit !== last) { last = l.circuit; const c = circuitById(l.circuit)!; rows.append(h('div', 'tag mhead', `${two(c.n)} · ${c.name.toUpperCase()}`)); }
      const lf = logFaction(l.id);
      const r = h('div', `row lrow ${this.save.campaign.unread.includes(l.id) ? 'new' : ''} ${lf ? 'flog' : ''}`);
      if (lf) r.style.setProperty('--c', lf.color);
      r.innerHTML = `<div><div class="t">${l.title}</div><div class="d">${lf ? `${lf.name} · ` : ''}${l.source}</div></div>`;
      rows.append(r); items.push({ el: r });
    }
    const back = button('Back', '', () => this.map(M_LOGS)); items.push(back); rows.append(back.el);
    split.append(rows, side); el.append(split);
    read(Math.min(focus, got.length - 1));
    this.app.menu.show({ el, items, focus: got.length ? focus : 0, onBack: () => this.map(M_LOGS), onFocus: read, prompts: ['back'] });
  }
}

/** The campaign block on the results screen: objectives ticked off, the reward, and the wreck log recovered. */
export function campaignResultHtml(r: CampaignResult): string {
  const m = r.mission;
  const head = r.met ? (r.first ? 'MISSION COMPLETE' : 'MISSION COMPLETE · ALREADY CLAIMED') : 'MISSION FAILED';
  const ship = r.unlockedShip ? `<div class="claimed unlock">✈ TRIAL PASSED · the ${shipName(r.unlockedShip)} is for sale in the Hangar (${credits(shipDef(r.unlockedShip).price)})</div>` : '';
  const won = r.wonShip ? `<div class="claimed unlock">★ YOU WON IT · the ${shipName(r.wonShip)} is yours, free. It's in your Hangar.</div>` : '';
  const lf = r.factionLog && logFaction(r.factionLog.id);
  const flog = r.factionLog && lf ? `<div class="logrec" style="--c:${lf.color}"><div class="cnum">${lf.name.toUpperCase()} LOG RECOVERED · ${r.factionLog.source}</div><div class="cname">${r.factionLog.title}</div><p class="logtext">${nl(r.factionLog.text)}</p></div>` : '';
  const checks = r.checks.map(c => `<div class="goal ${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '✗'} ${c.text} <span>${c.got}</span></div>`).join('');
  const reward = r.first ? `<div class="rew1">Reward: <b>₡${m.reward.credits.toLocaleString()}</b>${r.partNames?.length ? ` + <b>${r.partNames.join(', ')}</b> fitted free to your ${shipName(r.partShip ?? 'scrap')}` : ''}${r.partCredits ? ` + <b>₡${r.partCredits.toLocaleString()}</b> for parts not in stock yet` : ''}</div>` : '';
  const claimed = r.claimed ? `<div class="claimed">★ CIRCUIT ${two(r.claimed.n)} CLAIMED · ${r.next && !circuitInEdition(r.next.n) ? `That's the end of the ${freeName()}. Circuit ${two(r.next.n)}, ${r.next.name}, and the rest of the championship are in the full game` : r.next ? (r.next.track ? `Circuit ${two(r.next.n)}, ${r.next.name}, is open for entry (₡${r.next.fee.toLocaleString()})` : `Circuit ${two(r.next.n)}, ${r.next.name}, is coming in a later update`) : 'THE FINAL · your name goes on the Championship roll. Win it to take the Veil.'}</div>` : '';
  const log = r.first && r.log ? `<div class="logrec"><div class="cnum">WRECK LOG RECOVERED · ${r.log.source}</div><div class="cname">${r.log.title}</div><p class="logtext">${nl(r.log.text)}</p></div>` : '';
  return `<div class="panel campres ${r.met ? 'met' : 'fail'}"><div class="mh">${head} · ${m.name}</div>${checks}${reward}${won}${ship}${claimed}${log}${flog}</div>`;
}
