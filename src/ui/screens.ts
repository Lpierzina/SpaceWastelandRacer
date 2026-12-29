import { DEMO, DEMO_CIRCUITS, DEMO_TRACKS, STEAM_URL, quickRaceOpen } from '../edition';
import { QUICK_RACERS, RACERS, type ShipKind } from '../data/racers';
import { shipOwner } from '../data/ships';
import { shows, type Fresh } from '../render/shipUpgrades';
import { PART_LINES, SPECIAL_PARTS, markLabel, type PartCategory } from '../data/parts';
import { GAME_VERSION } from '../version';
import { ExtraScreens } from './extraScreens';
import { DIFFICULTIES } from '../game/difficulty';
import { ACCOMPLISHMENTS, CAREER, accomplishmentsFor, type AccomplishmentDef } from '../data/accomplishments';
import { PRIZES } from '../data/prizes';
import { TRACKS } from '../data/tracks';
import type { TrackDef } from '../data/trackTypes';
import { sectionColor } from './hud';
import { GHOST_SETTINGS, RACE_SPEEDS, QUALITIES, resolutionTop, stepResolution, type Quality, type SaveData } from '../core/save';
import type { Platform } from '../platform/types';
import { effectiveStats } from '../game/stats';
import { ABILITY_USES, SUITED_USES, times } from '../game/race';
import { WINS_PER_MARK, buyNext, nextTier, partStock } from '../game/economy';
import { fittedLine, stageHtml, statBars } from './shipBits';
import { pilotOf, type Showcase, type StageSpec } from '../render/showcase';
import { MenuHost, button, h, type Item } from './menu';
import type { KeyboardOpts } from './padKeyboard';
import { fmtTime } from './hud';
import type { Stats } from '../data/racers';
import { factionById } from '../data/factions';
import { trackById } from '../data/tracks';
import { CAMPAIGN_NAME, CIRCUITS } from '../data/campaign';
import { campaignReach } from '../game/campaign';
import { CampaignScreens, campaignResultHtml, type CampaignResult } from './campaignScreens';
import { MpScreens } from './mpScreens';
import type { MpSession } from '../net/session';
import type { BindDevice } from '../core/bindings';
import type { CaptureResult } from '../core/input';

/** 'Twice', 'Three times': at the start of a sentence */
const capital = (t: string) => t[0].toUpperCase() + t.slice(1);

export interface AppApi {
  save: SaveData;
  platform: Platform;
  menu: MenuHost;
  /** multiplayer: the connection and room (races start from its messages, see main.ts) */
  mp: MpSession;
  /** Start a race on the current track, or on a campaign mission's track. */
  startRace(racerId: string, missionId?: string): void;
  /** The opening cut-scene and the explainer cards, then `done` (marks the intro as seen). */
  playIntro(done: () => void): void;
  /** A circuit's cut-scene, if it has one (marked seen when it ends), then `done`. */
  playCircuitScene(circuit: string, done: () => void): void;
  /** The championship ending (marked seen as 'ending' when it ends), then `done`. */
  playEnding(done: () => void): void;
  /** your people's Seat: the minute the war began, from inside one of your people's ships */
  playSeat(done: () => void): void;
  /** "Field Support, 02:10" (after claiming circuit 7) */
  playFieldSupport(done: () => void): void;
  /** your mentor's debrief after claiming a circuit (1 to 9) */
  playDebrief(circuit: string, done: () => void): void;
  /** Menu sound cues. */
  cue(sound: 'buy' | 'locked'): void;
  persist(): void;
  applySettings(): void;
  onBought(cat: PartCategory, tier: number): void;
  resume(): void;
  restart(): void;
  quitToMenu(): void;
  /** Phones/tablets: switch steering between tilt and thumb stick (asks for motion permission where needed). */
  setTouchSteer(mode: 'tilt' | 'stick', done: () => void): void;
  /** Whether the settings screen should offer touch/tilt options. */
  showTouchOptions(): boolean;
  /** Menus: fly through this track in the background. */
  previewTrack(id: string): void;
  /** the menus' 3D stage for pilots and ships (null without WebGL: the cards fall back to the flat ship art) */
  readonly showcase: Showcase | null;
  /** a text box was selected: the cursor, the system keyboard, Steam's floating keyboard or the game's own for a
   *  controller (see main.ts) */
  textEntry(input: HTMLInputElement, opts: KeyboardOpts, done: () => void): void;
  /** Swap in a whole save (an imported file, or a reset), store it and apply its settings. */
  replaceSave(save: SaveData): void;
  /** Settings › Controls: wait for the next key ('kbd') or controller button ('pad'), see core/input.ts */
  captureBinding(dev: BindDevice, done: (r: CaptureResult) => void): void;
  cancelCapture(): void;
  /** a lighter preset to suggest after a race ran slow with nothing left for AUTO to do (null: nothing to say) */
  presetAdvice(): { from: Quality; to: Quality; fps: number } | null;
  /** the highest resolution scale the view will draw at on this screen and preset (GameView.resolutionMax) */
  resolutionMax(): number;
  /** take the suggested preset, or keep this one (never suggested again for it) */
  answerPreset(take: boolean): void;
  /** the lap time of your ghost on a track at the race speed in Settings (Infinity: none yet) */
  ghostTime(trackId: string): number;
  /** Reset progress: every ghost goes too */
  clearGhosts(): void;
}

/** a Time Trial's end (main.ts finishTrial) */
export interface TrialResultData {
  track: string; laps: number[]; total: number; bestLap: number; newBestLap: boolean;
  /** the ghost's lap time when the trial started, and now (null: none); laps that beat it; whether it flew with you */
  before: number | null; ghost: number | null; beaten: number; shown: boolean;
  /** the race speed (each speed has its own ghost and leaderboards) */
  speed: string; hits: number;
  steam?: Promise<string>;
}

export interface ResultRow { name: string; color: string; time: number; isPlayer: boolean }
export interface ResultData {
  rows: ResultRow[];
  place: number;
  prize: number;
  /** prize money multiplier of the track (Thrask Minor's clan purse) */
  purse?: number;
  /** the forge pays in parts (Cinder Crown Forge): whether it does here, and what the podium installed */
  partsPurse?: boolean;
  forgeParts?: string[];
  /** the ship free parts went on */
  fitTo?: ShipKind;
  salvageCredits: number;
  /** Halcyon Yards pays the works bonus (dives, exhaust rides, launches beaten) and a bonus for every finisher */
  works?: { credits: number; dives: number; rides: number; launches: number; finishBonus: number };
  /** credits earned by flying well: near-miss combos and perfect gates */
  styleCredits: number; nearMisses: number; bestCombo: number; perfectGates: number;
  accomplishmentsDone: AccomplishmentDef[];
  /** set when the race was a campaign mission */
  campaign?: CampaignResult;
  bestLap: number;
  newBestLap: boolean;
  hits: number;
  /** Steam: the line about the leaderboards, once the times are posted ('' if they didn't get through) */
  steam?: Promise<string>;
}

/** Top-down outline of a track with its sections coloured, as an SVG string. */
function trackMap(def: TrackDef) {
  const pts = def.points.map(p => [p[0], p[2]]);
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
  const minX = Math.min(...xs), minZ = Math.min(...zs), w = Math.max(...xs) - minX, d = Math.max(...zs) - minZ;
  const k = Math.min(200 / w, 120 / d), ox = (220 - w * k) / 2, oy = (140 - d * k) / 2;
  const xy = (i: number) => { const p = pts[((i % pts.length) + pts.length) % pts.length]; return `${(ox + (p[0] - minX) * k).toFixed(1)},${(oy + (p[1] - minZ) * k).toFixed(1)}`; };
  // control points are spaced evenly enough that section "from/to" (in control-point units) map onto them
  const seg = (a: number, b: number) => { const out: string[] = []; for (let i = Math.floor(a); i <= Math.ceil(b); i++) out.push(xy(i)); return out.join(' '); };
  return `<svg class="tmap" viewBox="0 0 220 140"><polygon points="${pts.map((_, i) => xy(i)).join(' ')}" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="3" stroke-linejoin="round"/>
    ${def.sections.map(sc => `<polyline points="${seg(sc.from, sc.to)}" fill="none" stroke="${sectionColor(sc)}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`;
}

const THEME_COLORS: Record<TrackDef['theme'], string> = { nebula: '#ff6fd0', goldDust: '#ffc860', gasGiant: '#6dff9a', ashfall: '#ff9a40', corvane: '#ff7fb8', thrask: '#b5d45a', cinder: '#ff6a3a', choir: '#7cc4ff', halcyon: '#c0a8ff', veilHeart: '#b46cff' };

const credits = (n: number) => `₡ ${n.toLocaleString()}`;

export class Screens {
  readonly campaign: CampaignScreens;
  readonly extra: ExtraScreens;
  readonly mp: MpScreens;
  constructor(private app: AppApi) {
    this.campaign = new CampaignScreens(app, { title: () => this.title(), fullGame: onBack => this.extra.fullGame(onBack) });
    this.extra = new ExtraScreens(app);
    this.mp = new MpScreens(app, app.mp, { title: () => this.title() });
  }
  private get save() { return this.app.save; }

  title(focus = 0) {
    this.mp.showing = null;
    const el = h('div', 'screen title');
    const brand = h('div', 'brand'); brand.append(h('h1', 'logo', 'SPACE<span>WASTERS</span>'), h('div', 'sub', '<i></i><b>WRECK RACING</b><i></i>'),
      h('div', 'tag', 'THEY CALL US WASTERS · WE RACE ANYWAY'));
    el.append(brand);
    const menu = h('div', 'menu');
    const items: Item[] = [
      button('Campaign', `${CAMPAIGN_NAME} · ${factionById(this.save.campaign.faction)?.name ?? 'choose your people'} · circuit ${campaignReach(this.save)} / ${CIRCUITS.length}${DEMO ? ` · the demo runs to ${DEMO_CIRCUITS}` : ''}${this.save.campaign.unread.length ? ` · ${this.save.campaign.unread.length} new wreck logs` : ''}`, () => this.campaign.open()),
      button('Quick Race', `${DEMO ? `${DEMO_TRACKS.length} of ${TRACKS.length} tracks in the demo` : `${TRACKS.length} tracks`} · any racer · race the grid or a Time Trial`, () => this.quickRace()),
      button('Multiplayer', `Race other pilots online · up to 8 a room${DEMO ? ` · all ${TRACKS.length} tracks` : ''}`, () => this.mp.open()),
      button('Garage', `${credits(this.save.credits)} available`, () => this.garage()),
      button('Accomplishments', `${ACCOMPLISHMENTS.filter(m => this.save.accomplishments[m.id].done).length} / ${ACCOMPLISHMENTS.length} unlocked`, () => this.accomplishments()),
      button('Settings', 'Audio, graphics, controls, difficulty, save data', () => this.settings(() => this.title())),
      button('Credits', '', () => this.extra.credits(() => this.title())),
    ];
    if (DEMO) items.splice(1, 0, button('Full game', `What the full game adds${STEAM_URL ? ' · wishlist it on Steam' : ' · coming to Steam'}`, () => this.extra.fullGame(() => this.title(1))));
    // the full browser version, once the store page is up: wishlists, and fair warning that this site becomes the demo
    else if (STEAM_URL && this.app.platform.info.kind === 'web') items.splice(3, 0, button('Wishlist on Steam',
      'Coming to Steam. At launch this browser version becomes a free demo: Settings › Save data exports your progress', () => { window.open(STEAM_URL, '_blank', 'noopener'); }));
    if (this.app.platform.info.canQuit) items.push(button('Quit', '', () => this.app.platform.info.quit()));
    items.forEach(i => menu.append(i.el));
    el.append(menu);
    // until the player has seen Settings › Accessibility or raced a few times: the flashing lights, and the way to dim them
    const st = this.save.settings;
    if (!st.reduceFlashing && !this.save.tips.includes('flash') && this.save.stats.races < 3) {
      const note = button('Photosensitivity warning', 'This game has flashing lights: explosions, lightning, the finish. Select to turn on Reduce flashing (also in Settings › Accessibility)', () => {
        st.reduceFlashing = true; this.save.tips.push('flash'); this.app.applySettings(); this.app.persist(); this.title();
      });
      note.el.classList.add('flash-note'); items.push(note); el.append(note.el);
    }
    const top = h('div', 'topbar'); top.append(h('div', 'tag', `v${GAME_VERSION}${DEMO ? ' · FREE DEMO' : ''}`), h('div', 'credits', credits(this.save.credits))); el.append(top);
    if (DEMO) brand.append(h('div', 'demo-badge', 'FREE DEMO'));
    this.app.menu.show({ el, items, focus, prompts: ['confirm'] });
  }

  /** Quick Race: against the grid, or a Time Trial (you and the ghost of your best lap) */
  quickRace() {
    const el = h('div', 'screen solid'); el.append(h('h2', '', 'QUICK RACE'));
    const pick = (m: 'race' | 'trial') => { this.save.quickMode = m; this.app.persist(); this.trackSelect(); };
    const g = this.save.settings.ghost;
    const items: Item[] = [
      button('Race', `Rivals on the grid · prize money, salvage and accomplishments${g === 'all' ? ' · your ghost flies too' : ''}`, () => pick('race')),
      button('Time Trial', `Just you on the track${g === 'off' ? ' (the ghost is off in Settings)' : ', against the see-through ghost of your best lap'} · no prize money`, () => pick('trial')),
      button('Back', '', () => this.title(DEMO ? 2 : 1)),
    ];
    const menu = h('div', 'menu'); items.forEach(i => menu.append(i.el));
    const speed = RACE_SPEEDS.find(r => Math.abs(r.value - this.save.settings.raceSpeed) < 0.01)?.label ?? 'STANDARD';
    el.append(menu, h('div', 'tag', `One ghost per track and race speed (now ${speed}, in Settings) · every Quick Race and Time Trial lap can set it`));
    this.app.menu.show({ el, items, focus: this.save.quickMode === 'trial' ? 1 : 0, onBack: () => this.title(DEMO ? 2 : 1), prompts: ['confirm', 'back'] });
  }

  trackSelect(at?: number) {
    const trial = this.save.quickMode === 'trial';
    const el = h('div', 'screen'); el.append(h('h2', '', trial ? 'TIME TRIAL · CHOOSE YOUR TRACK' : 'CHOOSE YOUR TRACK'));
    const wrap = h('div', 'cards tracks');
    const items: Item[] = TRACKS.map((t, ti) => {
      const open = quickRaceOpen(t.id);
      const c = h('div', `card tcard${open ? '' : ' full'}`); c.style.setProperty('--c', THEME_COLORS[t.theme]);
      const best = this.save.bestLaps[t.id], ghost = trial ? this.app.ghostTime(t.id) : Infinity;
      const ms = accomplishmentsFor(t.id), done = ms.filter(m => this.save.accomplishments[m.id].done).length;
      c.innerHTML = `${trackMap(t)}<div class="nk">${t.label.toUpperCase()}</div><div class="nm">${t.name}</div><div class="cl">${t.subtitle}</div>
        <div class="perk">${t.blurb}</div>${t.everyAbility ? `<div class="perk ab">⚡ <b>Every ability</b> charges ${times(SUITED_USES)} per lap here</div>` : t.affinity ? `<div class="perk ab">⚡ <b>${RACERS.find(r => r.ability === t.affinity)?.abilityName}</b> charges ${times(SUITED_USES)} per lap here</div>` : ''}
        ${t.hull ? `<div class="perk ab">⛭ <b>${t.hull === 'hauler' ? 'Iron Haulers' : t.hull}</b> only: everyone flies one${t.purse ? ` · purse <b>×${t.purse}</b>` : ''}</div>` : ''}
        ${t.partsPurse ? `<div class="perk ab">⚙ <b>Paid in parts</b>: a podium installs parts cut from the titan</div>` : ''}
        ${t.finishBonus ? `<div class="perk ab">₡ <b>War-contract pay</b>: purse ×${t.purse}, ${credits(t.finishBonus)} to every finisher, works bonus for dives, exhaust rides and beating the launch</div>` : ''}
        <div class="tinfo"><span>${t.laps} LAPS</span><span>BEST ${best ? fmtTime(best) : '--:--.--'}</span>${trial ? `<span>GHOST ${Number.isFinite(ghost) ? fmtTime(ghost) : '--:--.--'}</span>` : `<span>★ ${done}/${ms.length}</span>`}</div>
        ${open ? '' : '<div class="fullflag">FULL GAME<span>Race it online in the demo</span></div>'}`;
      wrap.append(c);
      if (!open) return { el: c, twoTap: true, onConfirm: () => this.extra.fullGame(() => this.trackSelect(ti)) };
      return { el: c, twoTap: true, onConfirm: () => { this.save.lastTrack = t.id; this.app.persist(); this.racerSelect(); } };
    });
    el.append(wrap);
    const focus = at ?? Math.max(0, TRACKS.findIndex(t => t.id === this.save.lastTrack));
    this.app.menu.show({ el, items, focus, horizontal: true, onFocus: i => { if (TRACKS[i]) this.app.previewTrack(TRACKS[i].id); }, onBack: () => this.quickRace(), prompts: ['select', 'back'] });
  }

  /** Pick a racer for a quick race on the chosen track. The racer whose ability suits the track gets an extra charge a lap. */
  racerSelect() {
    const el = h('div', 'screen'); el.append(h('h2', '', 'CHOOSE YOUR RACER'));
    const wrap = h('div', 'cards six');
    const track = trackById(this.save.lastTrack), sc = this.app.showcase;
    const specs: StageSpec[] = QUICK_RACERS.map(r => ({ pilot: pilotOf(r.id), ship: r.ship, color: r.color, marks: this.save.owned[r.ship] }));
    const items: Item[] = QUICK_RACERS.map((r, i) => {
      const c = h('div', 'card'); c.style.setProperty('--c', r.color);
      const suits = r.ability === track.affinity || !!track.everyAbility;
      c.innerHTML = `${stageHtml(sc, specs[i])}<div class="nm">${r.name}</div><div class="nk">"${r.nick}" · ${r.role}</div>
        <div class="sh">${r.shipName.toUpperCase()}</div><div class="cl">${r.shipClass}</div>${fittedLine(this.save.owned[r.ship])}${statBars(effectiveStats(r, this.save.owned[r.ship]))}
        <div class="perk ab"><b>⚡ ${r.abilityName}</b> · ${r.abilityText} <em>${suits ? `${capital(times(SUITED_USES))} per lap on this track.` : `${capital(times(ABILITY_USES.perLap))} per lap.`}</em></div>
        <div class="perk"><b>${r.perkName}</b> · ${r.perkText}</div>`;
      wrap.append(c);
      return { el: c, twoTap: true, onConfirm: () => this.app.startRace(r.id) };
    });
    el.append(wrap, h('div', 'tag', this.save.quickMode === 'trial' ? 'Time Trial · each ship flies with the parts you fitted to it' : 'Each ship flies with the parts you fitted to it in the Garage'));
    const focus = Math.max(0, QUICK_RACERS.findIndex(r => r.id === this.save.lastRacer));
    this.app.menu.show({ el, items, focus, horizontal: true, onBack: () => this.trackSelect(), prompts: ['select', 'back'],
      onFocus: i => sc?.attach(items[i]?.el.querySelector('.stage') ?? null, specs[i]) });
  }

  /**
   * The Garage: one ship at a time (left and right change it), its five part lines, and the ship itself on a turntable
   * wearing what is fitted to it. Parts are bought for that ship and fit no other. `fresh`: the mark just bought, if
   * it changes the ship's look: it is shown going on.
   */
  garage(focus = 0, ship: ShipKind = this.save.lastShip, onBack: () => void = () => this.title(), fresh?: Fresh) {
    const el = h('div', 'screen solid');
    const stock = partStock(this.save), marks = this.save.owned[ship];
    const top = h('div', 'topbar'); top.append(h('h2', '', 'GARAGE'), h('div', 'tag', `Shipyard stock: up to ${markLabel(stock)}`), h('div', 'credits', credits(this.save.credits))); el.append(top);
    const racer = QUICK_RACERS.find(r => r.ship === ship) ?? QUICK_RACERS[0], at = QUICK_RACERS.indexOf(racer);
    const split = h('div', 'split');
    const rows = h('div', 'rows garage-rows');
    const side = h('div', 'panel garage-side'); side.style.setProperty('--c', racer.color);
    // the ship on a turntable, with its parts on: drag it round
    const sc = this.app.showcase, spec: StageSpec = { ship, color: racer.color, marks, fresh, close: true };
    side.innerHTML = stageHtml(sc, spec, '', 640, 480); const info = h('div'); side.append(info);
    const renderSide = (cat?: PartCategory) => {
      const now = effectiveStats(racer, marks);
      let next: Stats | undefined;
      if (cat) { const t = nextTier(this.save, ship, cat); if (t && t.tier <= stock) next = effectiveStats(racer, { ...marks, [cat]: t.tier }); }
      info.innerHTML = `<div class="nm" style="font-weight:900">${racer.shipName}</div>
        <div class="cl" style="font-family:var(--mono);color:var(--dim)">${racer.name}'s design</div>${fittedLine(marks)}${statBars(now, next)}
        ${this.save.specials.map(s => `<div class="perk">${SPECIAL_PARTS[s]?.name}: ${SPECIAL_PARTS[s]?.text}</div>`).join('')}`;
    };
    // left and right, on any row, go to the next ship along
    const turn = (d: number) => () => this.garage(this.app.menu.focused, QUICK_RACERS[(at + d + QUICK_RACERS.length) % QUICK_RACERS.length].ship, onBack);
    const pick = h('div', 'row grow'); pick.style.setProperty('--c', racer.color);
    pick.innerHTML = `<b class="arr" data-dir="-1">◀</b><div><div class="t">${racer.shipName}</div><div class="d">Parts are fitted to this ship only · ship ${at + 1} of ${QUICK_RACERS.length}</div></div><b class="arr" data-dir="1">▶</b>`;
    rows.append(pick);
    const items: Item[] = [{ el: pick, onLeft: turn(-1), onRight: turn(1), onConfirm: turn(1) }, ...PART_LINES.map((line, li): Item => {
      const owned = marks[line.category], t = nextTier(this.save, ship, line.category);
      const row = h('div', 'row');
      row.innerHTML = `<div><div class="t">${line.label}</div><div class="d">${line.blurb}</div></div>
        <div class="pips marks">${line.tiers.map(p => `<b class="${p.tier <= owned ? 'on' : p.tier <= stock ? '' : 'out'}"></b>`).join('')}</div>
        <div class="d">${t ? `Next: ${markLabel(t.tier)} ${t.name}${t.regen ? ` (${t.regen} hull/s)` : ''}${shows(line.category, t.tier) ? ' <span class="look">NEW LOOK</span>' : ''}${t.tier > stock ? `<br><span class="dim">Arrives at circuit ${t.tier} · or ${(t.tier - 1) * WINS_PER_MARK} wins</span>` : ''}` : 'Fully upgraded'}${owned ? `<br>Installed: ${markLabel(owned)} ${line.tiers[owned - 1].name}` : ''}</div>
        <div class="price ${t && (t.price > this.save.credits || t.tier > stock) ? 'no' : ''}">${t ? (t.tier > stock ? 'NOT IN STOCK' : credits(t.price)) : 'MAX'}</div>`;
      rows.append(row);
      return { el: row, twoTap: true, onLeft: turn(-1), onRight: turn(1), onConfirm: () => {
        const r = buyNext(this.save, ship, line.category);
        if (r.ok) { this.app.save = r.save; this.app.onBought(line.category, r.part.tier); this.app.persist(); this.garage(li + 1, ship, onBack, shows(line.category, r.part.tier) ? { cat: line.category, mark: r.part.tier } : undefined); }
      } };
    })];
    const back = button('Back', '', onBack); items.push(back); rows.append(back.el);
    split.append(rows, side); el.append(split);
    renderSide(PART_LINES[focus - 1]?.category);
    this.app.menu.show({ el, items, focus, onBack, onFocus: i => renderSide(PART_LINES[i - 1]?.category), prompts: ['buy', 'ship', 'back'] });
    sc?.attach(side.querySelector('.stage'), spec);
  }

  accomplishments() {
    const el = h('div', 'screen solid'); el.append(h('h2', '', 'ACCOMPLISHMENTS'));
    const rows = h('div', 'rows');
    const items: Item[] = [];
    const row = (m: AccomplishmentDef): Item => {
      const p = this.save.accomplishments[m.id];
      const r = h('div', 'row mrow');
      r.innerHTML = `<div><div class="t">${m.name}</div><div class="d">${m.text}</div></div>
        <div><div class="bar" style="--c:${p.done ? '#8dff9a' : '#3ff0ff'}"><i style="width:${p.progress / m.goal * 100}%"></i></div><div class="d">${p.progress} / ${m.goal}${m.perRace ? ' (in one race)' : ''}</div></div>
        <div class="${p.done ? 'done' : 'price'}">${p.done ? '★ UNLOCKED' : m.rewardText}</div>`;
      rows.append(r); return { el: r };
    };
    rows.append(h('div', 'tag mhead', 'CAREER · COUNTS ON EVERY TRACK'));
    items.push(...accomplishmentsFor(CAREER).map(m => row(m)));
    for (const t of TRACKS) {
      rows.append(h('div', 'tag mhead', `${t.label.toUpperCase()} · ${t.name.toUpperCase()}${quickRaceOpen(t.id) ? '' : ' · FULL GAME'}`));
      items.push(...accomplishmentsFor(t.id).map(m => row(m)));
    }
    const back = button('Back', '', () => this.title()); items.push(back); rows.append(back.el);
    el.append(rows, h('div', 'tag', `PRIZE PURSE  1st ${credits(PRIZES[0])} · 2nd ${credits(PRIZES[1])} · 3rd ${credits(PRIZES[2])} · 4th ${credits(PRIZES[3])}`));
    this.app.menu.show({ el, items, focus: items.length - 1, onBack: () => this.title(), prompts: ['back'] });
  }

  settings(onBack: () => void, focus = 0) {
    const el = h('div', 'screen solid'); el.append(h('h2', '', 'SETTINGS'));
    const s = this.save.settings; const box = h('div', 'menu');
    const redraw = (i: number) => this.settings(onBack, i);
    const apply = (i: number) => { this.app.applySettings(); this.app.persist(); redraw(i); };
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const row = (label: string, val: string, left: () => void, right: () => void, confirm?: () => void): Item => {
      const e = h('div', 'btn set', `<span>${label}</span><span class="val"><b class="arr" data-dir="-1">◀</b><span>${val}</span><b class="arr" data-dir="1">▶</b></span>`); return { el: e, onLeft: left, onRight: right, onConfirm: confirm ?? right };
    };
    const vol = (k: 'master' | 'music' | 'sfx', i: number) => row(k === 'sfx' ? 'Effects volume' : k === 'music' ? 'Music volume' : 'Master volume', pct(s[k]),
      () => { s[k] = Math.max(0, Math.round((s[k] - 0.1) * 10) / 10); apply(i); }, () => { s[k] = Math.min(1, Math.round((s[k] + 0.1) * 10) / 10); apply(i); });
    const qs = QUALITIES;
    // the resolution, left to right: 50 % to 100 % of the screen's, AUTO (it follows the graphics card, both ways),
    // then 110 % to 130 % where this screen and preset allow it (a card with room to spare, when AUTO holds 100 %
    // because the processor sets the pace): see stepResolution
    const resTop = resolutionTop(this.app.resolutionMax());
    const resShown = Math.min(s.resolutionScale, resTop);
    const resLabel = () => s.autoResolution ? 'AUTO' : pct(resShown);
    const stepRes = (d: number) => {
      const n = stepResolution(s.autoResolution, s.resolutionScale, d, resTop);
      if (n.auto === s.autoResolution && n.scale === s.resolutionScale) return;
      s.autoResolution = n.auto; s.resolutionScale = n.scale; apply(4);
    };
    const sp = () => Math.max(0, RACE_SPEEDS.findIndex(r => Math.abs(r.value - s.raceSpeed) < 0.01));
    const speedLabel = () => `${RACE_SPEEDS[sp()].label} ${pct(RACE_SPEEDS[sp()].value)}`;
    const stepSpeed = (d: number) => { s.raceSpeed = RACE_SPEEDS[Math.min(RACE_SPEEDS.length - 1, Math.max(0, sp() + d))].value; apply(9); };
    const tog = (label: string, k: 'fullscreen' | 'cameraShake' | 'invertY' | 'steeringAssist' | 'cornerCalls' | 'vibration' | 'raceIntro' | 'crashCam', i: number) => row(label, s[k] ? 'ON' : 'OFF', () => { s[k] = !s[k]; apply(i); }, () => { s[k] = !s[k]; apply(i); });
    const items: Item[] = [
      vol('master', 0), vol('music', 1), vol('sfx', 2),
      row('Graphics quality', s.quality.toUpperCase(), () => { s.quality = qs[Math.max(0, qs.indexOf(s.quality) - 1)]; apply(3); }, () => { s.quality = qs[Math.min(qs.length - 1, qs.indexOf(s.quality) + 1)]; apply(3); }),
      row('Resolution', resLabel(), () => stepRes(-1), () => stepRes(1)),
      tog('Fullscreen', 'fullscreen', 5), tog('Camera shake', 'cameraShake', 6), tog('Invert Y', 'invertY', 7),
      tog('Steering assist', 'steeringAssist', 8),
      row('Race speed', speedLabel(), () => stepSpeed(-1), () => stepSpeed(1)),
      tog('Corner calls', 'cornerCalls', 10),
      tog('Vibration', 'vibration', 11),
      tog('Race intros', 'raceIntro', 12),
      tog('Crash cam', 'crashCam', 13),
    ];
    const gi = () => Math.max(0, GHOST_SETTINGS.findIndex(g => g.value === s.ghost));
    const stepGhost = (d: number) => { s.ghost = GHOST_SETTINGS[(gi() + d + GHOST_SETTINGS.length) % GHOST_SETTINGS.length].value; apply(14); };
    items.push(row('Ghost', GHOST_SETTINGS[gi()].label, () => stepGhost(-1), () => stepGhost(1)));
    const di = () => Math.max(0, DIFFICULTIES.findIndex(d => d.id === s.difficulty));
    const stepDiff = (d: number) => { s.difficulty = DIFFICULTIES[Math.min(DIFFICULTIES.length - 1, Math.max(0, di() + d))].id; apply(15); };
    items.push(row('AI difficulty', DIFFICULTIES[di()].label, () => stepDiff(-1), () => stepDiff(1)));
    if (this.app.showTouchOptions()) {
      const flip = () => this.app.setTouchSteer(s.touchSteer === 'tilt' ? 'stick' : 'tilt', () => redraw(16));
      items.push(row('Touch steering', s.touchSteer === 'tilt' ? 'TILT' : 'STICK', flip, flip));
      items.push(row('Tilt sensitivity', pct(s.tiltSensitivity),
        () => { s.tiltSensitivity = Math.max(0.5, Math.round((s.tiltSensitivity - 0.1) * 10) / 10); apply(17); },
        () => { s.tiltSensitivity = Math.min(2, Math.round((s.tiltSensitivity + 0.1) * 10) / 10); apply(17); }));
    }
    const here = items.length;
    items.push(button('Controls', 'Change the keys and buttons; every touch control', () => this.extra.controls(() => this.settings(onBack, here))));
    items.push(button('Accessibility', 'Text size, reduce flashing, colour-blind signals', () => this.extra.accessibility(() => this.settings(onBack, here + 1))));
    items.push(button('Save data', 'Export, import or reset your progress', () => this.extra.saveData(() => this.settings(onBack, here + 2))));
    items.push(button('Back', '', onBack));
    items.forEach(i => box.append(i.el)); box.classList.add('settings');
    const adv = this.app.presetAdvice();
    if (adv) el.append(box, h('div', 'tag gfxhint', `This race ran at about ${adv.fps} fps on ${adv.from.toUpperCase()}, more than AUTO resolution can make up: ${adv.to.toUpperCase()} or lighter will run smoother`));
    else el.append(box);
    const sharper = !s.autoResolution && resShown > 1 ? `Resolution ${pct(resShown)}: smoother edges, more work for the graphics card, and it stays there in heavy moments (AUTO would lower it) · ` : '';
    el.append(h('div', 'tag controls-help', `${sharper}AI difficulty: ${DIFFICULTIES[di()].text.toLowerCase()} · Race speed changes every ship alike · Ghost: your best lap, see-through, in Quick Race (never in the campaign or online)`));
    this.app.menu.show({ el, items, focus, onBack, prompts: ['adjust', 'back'] });
  }

  pause() {
    const el = h('div', 'screen'); el.append(h('h2', '', 'PAUSED'));
    const menu = h('div', 'menu');
    const items = [button('Resume', '', () => this.app.resume())];
    // the race has run slow and AUTO resolution can do no more: offer the next lighter preset, right here
    const adv = this.app.presetAdvice(), name = (q: Quality) => q[0].toUpperCase() + q.slice(1);
    if (adv) {
      el.append(h('div', 'panel gfxhint', `This race is running at about <b>${adv.fps} fps</b> on ${adv.from.toUpperCase()}, more than AUTO resolution can make up. <b>${adv.to.toUpperCase()}</b> will run smoother.`));
      items.push(button(`Switch to ${name(adv.to)}`, 'Graphics quality, also in Settings', () => { this.app.answerPreset(true); this.pause(); }),
        button(`Keep ${name(adv.from)}`, 'This won\'t come up again', () => { this.app.answerPreset(false); this.pause(); }));
    }
    items.push(
      button('Restart race', '', () => this.app.restart()),
      button('Settings', '', () => this.settings(() => this.pause())),
      button('Quit to menu', 'Race progress is lost', () => this.app.quitToMenu()),
    );
    items.forEach(i => menu.append(i.el)); el.append(menu);
    this.app.menu.show({ el, items, onBack: () => this.app.resume() });
  }

  /** a Time Trial's end: every lap, the best one, and the ghost */
  trialResults(r: TrialResultData) {
    const best = Math.min(...r.laps);
    const el = h('div', 'screen'); el.append(h('h2', '', r.beaten ? 'NEW GHOST' : 'TIME TRIAL'));
    const t = h('table', 'res trial');
    t.innerHTML = r.laps.map((lt, i) => `<tr class="${lt === best ? 'me' : ''}"><td>LAP ${i + 1}</td><td></td><td>${lt === best ? 'BEST LAP' : ''}</td><td class="n">${fmtTime(lt)}</td></tr>`).join('')
      + `<tr class="tot"><td>TOTAL</td><td></td><td>${r.track} · ${r.speed}</td><td class="n">${fmtTime(r.total)}</td></tr>`;
    const panel = h('div', 'panel earn');
    const vs = r.before === null ? '' : ` <span class="dim">(${best - r.before < 0 ? '−' : '+'}${Math.abs(best - r.before).toFixed(2)} on the ghost you started with)</span>`;
    const ghostLine = r.beaten
      ? `Ghost: <b>${fmtTime(r.ghost!)}</b> NEW${vs}${r.shown ? '' : ' <span class="dim">· the ghost is off in Settings, but it was saved</span>'}`
      : r.ghost !== null ? `Ghost to beat: <b>${fmtTime(r.ghost)}</b>${vs}` : 'No ghost yet: finish a lap to set one';
    panel.innerHTML = `${ghostLine}<br>Best lap: ${fmtTime(best)}${r.newBestLap ? ' <b>NEW RECORD</b>' : ''} · Debris hits: ${r.hits}<br>
      <span class="dim">Time Trials pay no prize money and count for no accomplishments. Your ghost is kept for this track at ${r.speed} race speed.</span>`;
    const menu = h('div', 'menu menu-row');
    const items = [button('Go again', '', () => this.app.restart()), button('Change track', '', () => { this.app.quitToMenu(); this.trackSelect(); }), button('Main menu', '', () => this.app.quitToMenu())];
    items.forEach(i => menu.append(i.el));
    el.append(t, panel, menu);
    if (r.steam) {
      const lb = h('div', 'steamlb', 'Posting your times to the Steam leaderboards…'); panel.append(lb);
      void r.steam.then(text => { if (text) lb.innerHTML = text; else lb.remove(); });
    }
    this.app.menu.show({ el, items, horizontal: true, prompts: ['confirm'] });
  }

  results(r: ResultData) {
    const el = h('div', 'screen'); el.append(h('h2', '', r.place === 1 ? 'VICTORY' : `FINISHED ${r.place}${['st', 'nd', 'rd'][r.place - 1] ?? 'th'}`));
    const t = h('table', 'res');
    t.innerHTML = r.rows.map((row, i) => `<tr class="${row.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td style="color:${row.color}">●</td><td>${row.name}</td><td class="n">${fmtTime(row.time)}</td></tr>`).join('');
    const earn = h('div', 'panel earn');
    const forge = r.partsPurse ? (r.forgeParts?.length ? `⚙ Forge prize: <b>${r.forgeParts.join(', ')}</b> fitted to your ${shipOwner(r.fitTo ?? 'scrap').shipName}<br>` : r.place <= 3 ? '⚙ Forge prize: no part in stock to fit, paid in credits<br>' : '<span class="dim">⚙ Forge prize: parts for the podium only</span><br>') : '';
    earn.innerHTML = `Prize money: <b>${credits(r.prize)}</b>${r.purse && r.purse > 1 ? ` <span class="dim">(${r.works ? 'war-contract purse' : 'clan purse'} ×${r.purse})</span>` : r.partsPurse ? ' <span class="dim">(the forge pays in parts)</span>' : ''}<br>${forge}Salvage collected: <b>${credits(r.salvageCredits)}</b><br>
      ${r.works ? `Works bonus: <b>${credits(r.works.credits)}</b> <span class="dim">(${r.works.dives} dives · ${r.works.rides} exhaust rides · ${r.works.launches} launches beaten)</span><br>
      Finish bonus: <b>${credits(r.works.finishBonus)}</b> <span class="dim">${r.works.finishBonus ? '(Halcyon pays every finisher)' : '(finishers only)'}</span><br>` : ''}
      Flying bonus: <b>${credits(r.styleCredits)}</b> <span class="dim">(${r.nearMisses} near misses · best combo ×${r.bestCombo} · ${r.perfectGates} perfect gates)</span><br>
      ${r.accomplishmentsDone.map(m => `★ Accomplishment: ${m.name} · <b>${m.rewardText}</b>${m.rewardInstall && r.fitTo ? ` <span class="dim">(on your ${shipOwner(r.fitTo).shipName})</span>` : ''}<br>`).join('')}
      Best lap: ${fmtTime(r.bestLap)}${r.newBestLap ? ' <b>NEW RECORD</b>' : ''} · Debris hits: ${r.hits}<br>
      Total credits: <b>${credits(this.save.credits)}</b>`;
    const menu = h('div', 'menu menu-row');
    const camp = r.campaign;
    const items = camp
      ? [button(camp.met ? 'Fly it again' : 'Retry mission', '', () => this.app.restart()),
        button('Campaign', '', () => { this.app.quitToMenu(); this.campaign.circuit(camp.mission.circuit); }),
        button('Garage', '', () => { this.app.quitToMenu(); this.garage(0, r.fitTo); })]
      : [button('Race again', '', () => this.app.restart()), button('Garage', '', () => { this.app.quitToMenu(); this.garage(0, r.fitTo); }), button('Main menu', '', () => this.app.quitToMenu())];
    items.forEach(i => menu.append(i.el));
    if (camp) { const cr = h('div', '', campaignResultHtml(camp)).firstElementChild as HTMLElement; el.append(t, cr, earn, menu); }
    else el.append(t, earn, menu);
    if (r.steam) {
      const lb = h('div', 'steamlb', 'Posting your times to the Steam leaderboards…'); earn.append(lb);
      void r.steam.then(text => { if (text) lb.innerHTML = text; else lb.remove(); });
    }
    this.app.menu.show({ el, items, horizontal: true, prompts: ['confirm'] });
  }
}
