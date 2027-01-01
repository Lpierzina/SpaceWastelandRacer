import { ABILITY, CHARGES, FLIGHT, GHOST_LINE, LAST_PLACE, RING_RUSH, Race, SALVAGE_SPEED, type Ship } from '../game/race';
import { DIVE, PLASMA, Track, WELL, type Bend } from '../game/track';
import type { SectionKind } from '../data/trackTypes';
import type { ScreenPos } from '../render/view';
import { h } from './menu';
import { buttonName, keyName, type Bindings } from '../core/bindings';
import { FlightMap, MAP_H, MAP_W } from '../render/flightMap';
import { FLIGHT_PICS } from './trackPics';
import { signal } from '../render/comfort';
import { FLASH_CHAIN } from '../net/protocol';
import type { Cue } from '../game/trainer';
import type { AbilityId } from '../data/racers';

/** HUD distances: world units to metres (matches the speed readout) */
const M = 4;
/** rivals get an on-screen tag within this distance along the track, and an edge arrow when close but off-screen */
const TAG_RANGE = 2400, ARROW_RANGE = 650;

interface Marker { el: HTMLElement; name: HTMLElement; info: HTMLElement; ship: Ship }

export const fmtTime = (t: number) => {
  if (!isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
};
/** sections worth a heads-up before you fly into them */
const HAZARDS: Partial<Record<SectionKind, string>> = { shards: 'dense debris', gunDeck: 'turret fire', crossfire: 'sweeping beams', reactor: 'fast lane burns hull', crusher: 'time the jaws', storm: 'crosswind · no minimap', doors: 'fly the opening', tractor: 'beams drag you wallward', fork: 'pick a route', rings: 'turning rings · thread the iris', flare: 'flares · hide behind the plates', heart: 'pistons & molten pours', formation: 'parked interceptors · weave the ranks', gallery: 'gun locks · dodge the red line', cathedral: 'columns & arcing discharges', choir: 'carrier wave · ride the centre', volley: 'Node 0 · every gun fires at once', gantry: 'crane loads · dive under them', weld: 'welding beams sweep the bay', engines: 'plasma lanes · ride the blue edge', launch: 'warship launch · beat the clamps', wreckfield: 'great hulls · even a ram won\'t move them', defense: 'turrets lock on · ghost fire from lap 2', well: 'gravity well · ride the inside between pulses', firstShot: 'ghost fire from lap 2 · the line home' };
/** which way a route lies on screen, from its angle in the cross-section (0 = right, counter-clockwise) */
const ARROWS = ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'];
export const routeArrow = (a: number) => ARROWS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
/** A bend as a pace note: which way, and how it reads (EASY / plain / HARD / HAIRPIN, or CLIMB / DIVE). */
export function paceNote(b: Bend): { dir: 'r' | 'l' | 'up' | 'dn'; label: string } {
  const vert = Math.abs(b.dy) > Math.abs(b.dx);
  const dir = vert ? (b.dy > 0 ? 'up' : 'dn') : b.dx > 0 ? 'r' : 'l';
  const way = { r: 'RIGHT', l: 'LEFT', up: 'CLIMB', dn: 'DIVE' }[dir];
  const label = b.level === 3 && b.turn > 1.6 && b.peak > 0.008 ? `HAIRPIN ${way}` : b.level === 3 ? `HARD ${way}` : b.level === 1 ? `EASY ${way}` : way;
  return { dir, label };
}
/** training: why to use the ability now */
const CUES: Record<AbilityId, string> = { phaseDash: 'straight ahead: go', ramCharge: 'straight through', bombDrop: '10% speed for 3 s', juiceUp: '20% speed, then spin', towHook: 'anchor ahead', empPulse: 'a gun has you' };
const ord = (n: number) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

/** In-race heads-up display (DOM overlay). Updated at a reduced rate to keep layout work cheap. */
export class Hud {
  readonly el = h('div', 'hud');
  private pos = h('div', 'pos'); private lap = h('div', 'line'); private time = h('div', 'line'); private best = h('div', 'line');
  private spd = h('div', 'spd'); private cr = h('div', 'cr');
  private boost = h('i'); private hull = h('i'); private shield = h('div', 'perkline'); private perk = h('div', 'perkline');
  /** the in-race map: a picture of the track's 3D model, and a canvas over it for the racers, the ghost and the flag */
  private map = h('div', 'map'); private mapPic = h('img'); private mapTop = h('canvas'); private mapCtx = this.mapTop.getContext('2d')!;
  private flight: FlightMap | null = null; private mapBlind = false;
  private mapFontW = -1; private mapMinText = 0;
  /** Settings › Accessibility › Text size (the CSS gets it as --ts) */
  textScale = 1;
  /** a font size for the minimap, laid out 260 wide, that shows at least the screen's smallest text size (--min-text in
   *  styles.css: 12 px from a Steam Deck's screen up, times the text size), however small the map is drawn */
  private mapFont(base: number) {
    const w = this.map.clientWidth;
    if (w !== this.mapFontW) { this.mapFontW = w; this.mapMinText = matchMedia('(min-width: 900px) and (min-height: 560px)').matches ? 12 : 0; }
    return w > 0 ? Math.max(Math.round(base * this.textScale), Math.ceil(this.mapMinText * this.textScale * 260 / w)) : base;
  }
  private center = h('div', 'center'); private section = h('div', 'section'); private warn = h('div', 'warn'); private vig = h('div', 'vignette');
  private toasts = h('div', 'toasts');
  private stand = h('div', 'stand'); private ability = h('div', 'ability'); private combo = h('div', 'combo');
  private comboText = h('b'); private comboBar = h('i');
  private markersEl = h('div', 'markers'); private markers: Marker[] = [];
  private sp: ScreenPos = { x: 0, y: 0, front: false, cx: 0, cy: 0, dist: 0 };
  /** unscaled height of a rival tag, measured once per viewport size */
  private tagH = 0; private tagFor = '';
  private paceV = 250;
  private acc = 0;
  private lastSection = '';
  private sectionTimer = 0;
  baseCredits = 0;
  /** online races pay nothing (a Grand Prix does: `flash`): the credits line shows ONLINE instead */
  online = false;
  /** a Grand Prix: credits for flashy flying so far this race, and what the next near miss pays in a chain and out of one */
  flash: { n: number; near: number; chain: number } | null = null;
  /** a Time Trial: no place, no standings, no pay */
  trial = false;
  /** the ghost of your best lap (main.ts sets these every frame): 'on' when it flies with you, 'none' in a Time Trial
   *  with no ghost yet, 'off' otherwise; the gap to it in seconds (+ behind); where it is along the track */
  ghostState: 'on' | 'none' | 'off' = 'off'; ghostGap: number | null = null; ghostProg: number | null = null;
  private ghostLine = h('div', 'line ghostgap');
  /** Time Trial training (main.ts sets these every frame): the cue to show, and the seconds behind the coach's time (null: not training, or nothing to compare yet) */
  training = false; cue: Cue | null = null; coachGap: number | null = null;
  private coachLine = h('div', 'line ghostgap coachgap'); private cueEl = h('div', 'cue'); private cueKey = ''; private cueKeys: Record<'boost' | 'reserve' | 'ability', string> = { boost: '', reserve: '', ability: '' };
  private boostMeter!: HTMLElement; private emptyTimer = 0;
  /** the hull meter, and whether the hull was critical at the last update (a notice when it first goes) */
  private hullMeter!: HTMLElement; private wasCritical = false;
  /** what a gate ring's boost is multiplied by at your place in the race, and what the last one gave you */
  private rings = h('div', 'perkline rings'); private ringsKey = ''; private ringGained = ''; private ringTimer = 0;
  /** salvage pods carried: a segment each, and the top speed they're worth; flashes red when a crash spills them */
  private pods = h('div', 'perkline pods'); private podsKey = '';
  /** the keys and buttons named on the boost meter and the ability line (setBindings) */
  private boostKeys = h('em', 'bk k-key', 'SHIFT · L-CLICK'); private boostPad = h('em', 'bk k-pad', 'RB · RT');
  private reserve = h('i'); private reserveMeter!: HTMLElement; private reserveKeys = h('em', 'bk k-key', 'Q · F'); private reservePad = h('em', 'bk k-pad', 'A');
  /** the charges shown last, and until when a new one is shown off */
  private charges = 0; private gainUntil = 0;
  private abilityKeys = '<span class="k-key">E</span><span class="k-pad">Y</span>';
  /** big centre banner (lap n, final lap, finish), the final-lap distance-to-finish bar, the checkered finish flash */
  private banner = h('div', 'banner'); private bannerTimer = 0;
  private finishBar = h('div', 'finishbar'); private finishDist = h('b'); private finishEta = h('i'); private finishFill = h('i', 'fill');
  private flagFlash = h('div', 'flagflash');
  /** Ash Storm wind gauge: which way the wind is pushing you, and how hard */
  /** Solar Flare Alley: the flare's countdown, and whether you're in the shade or burning */
  private flare = h('div', 'flare');
  private wind = h('div', 'wind'); private windArr = h('i', 'arr', '➜'); private windLabel = h('span', '', 'WIND');
  /** pace note for the next bend: chevrons on the side it turns, how sharp, how far */
  private callout = h('div', 'callout'); private calloutChev = h('b', 'chev'); private calloutLbl = h('span', 'lbl'); private calloutDist = h('i', 'dist'); private calloutThen = h('em', 'then');
  private calloutKey = '';
  /** corner calls and hazard heads-ups can be switched off in Settings */
  calls = true;
  private aheadKey = '';
  /** the crash cam is on (main.ts sets it every frame): the picture gets black bars, and the HUD goes but for the count */
  crashing = false; private crashShown = false; private bars = h('div', 'cbars');
  /** the Veil Heart: its beat (always on screen there), and the transmission from the first battle on the final lap */
  private beat = h('div', 'line beat'); private tx = h('div', 'transmission'); private txTimers: number[] = [];
  /** the minimap and the meters: edge arrows keep out of them */
  private corners: HTMLElement[] = [];

  constructor() {
    const tl = h('div', 'tl'); tl.append(this.pos, this.lap, this.beat, this.time, this.best, this.ghostLine, this.coachLine, this.stand);
    this.left = tl;
    const tr = h('div', 'tr'); tr.append(this.spd, this.cr);
    const br = h('div', 'br');
    const meter = (label: string, bar: HTMLElement, color: string) => { const m = h('div', 'meter', `<span>${label}</span>`); const b = h('div', 'bar'); b.style.setProperty('--c', color); b.append(bar); m.append(b); return m; };
    this.boostMeter = meter('BOOST', this.boost, '#3ff0ff');
    this.boostMeter.firstElementChild!.append(this.boostKeys, this.boostPad);
    this.reserveMeter = meter('<b>RESERVES</b>', this.reserve, '#3dff7a'); this.reserveMeter.classList.add('res');
    this.reserveMeter.firstElementChild!.append(this.reserveKeys, this.reservePad);
    this.hullMeter = meter('HULL', this.hull, '#ff5fb8');
    br.append(this.ability, this.boostMeter, this.reserveMeter, this.rings, this.hullMeter, this.pods, this.shield, this.perk);
    const cb = h('div', 'cbar'); cb.append(this.comboBar); this.combo.append(this.comboText, cb);
    this.wind.append(this.windArr, this.windLabel);
    const bl = h('div', 'bl'); bl.append(this.wind, this.map);
    this.corners = [bl, br];
    this.mapPic.alt = ''; this.mapPic.draggable = false; this.map.append(this.mapPic, this.mapTop);
    const track = h('div', 'ftrack'); track.append(this.finishFill, h('span', 'flag'));
    this.finishBar.append(h('span', 'lbl', 'FINISH'), this.finishDist, this.finishEta, track);
    this.callout.append(this.calloutChev, this.calloutLbl, this.calloutDist, this.calloutThen);
    this.el.append(this.bars, this.flagFlash, this.vig, this.markersEl, tl, tr, br, bl, this.finishBar, this.callout, this.section, this.center, this.warn, this.toasts, this.combo, this.banner, this.flare, this.cueEl, this.tx);
  }

  private left!: HTMLElement;
  /** the voice chat's strip (ui/voiceUi.ts), under the standings */
  addVoice(strip: HTMLElement) { this.left.append(strip); }

  /** Crossed the line into lap `lap` (1-based). The last one gets a gold FINAL LAP banner. */
  lapBanner(lap: number, laps: number, name?: [string, string]) {
    const final = lap === laps;
    const title = final ? 'FINAL LAP' : `LAP ${lap} / ${laps}`;
    this.showBanner(name ? `${title} · ${name[0]}` : title, name ? name[1] : final ? 'next time through the checkered gate is the finish' : '', final ? 'final' : 'lap', name ? 3.4 : 2.6);
  }

  /**
   * A transmission from twelve years ago (the Veil Heart's final lap): lines typed out one after another in a box at the
   * top of the screen, each at `at` seconds, then it fades. `who` is the speaker, `text` the line.
   */
  transmission(title: string, lines: { at: number; who: string; text: string }[], hold = 4) {
    this.transmissionEnd();
    this.tx.innerHTML = `<div class="th">${title}</div>`; this.tx.classList.add('show');
    for (const l of lines) this.txTimers.push(window.setTimeout(() => {
      const row = h('div', 'tl2', `<em>${l.who}</em><span>${l.text}</span>`); this.tx.append(row);
    }, l.at * 1000));
    const end = Math.max(0, ...lines.map(l => l.at)) + hold;
    this.txTimers.push(window.setTimeout(() => this.tx.classList.remove('show'), end * 1000));
  }
  transmissionEnd() { for (const t of this.txTimers) clearTimeout(t); this.txTimers = []; this.tx.classList.remove('show'); }

  /** Crossed the finish line: checkered flash and a banner that stays up until the results. */
  finishBanner(place: number, of: number, champion = false) {
    // the championship final, won: the line on the roll instead of the place
    if (champion) this.showBanner('CHAMPION', 'OF THE VEIL', 'finish win champ', 0);
    else this.showBanner('FINISH', `${ord(place)} of ${of}`, `finish${place === 1 ? ' win' : ''}`, 0);
    this.flagFlash.classList.remove('go'); void this.flagFlash.offsetWidth; this.flagFlash.classList.add('go');
    this.bannerTimer = window.setTimeout(() => this.banner.classList.add('small'), 3000); // stay up, out of the way
  }

  private showBanner(title: string, sub: string, kind: string, secs: number) {
    clearTimeout(this.bannerTimer);
    this.banner.className = `banner ${kind}`; this.banner.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`;
    void this.banner.offsetWidth; this.banner.classList.add('show');
    if (secs) this.bannerTimer = window.setTimeout(() => this.banner.classList.remove('show'), secs * 1000);
  }

  /** Boost pressed with an empty bar: flash the meter so it's clear why nothing happened. */
  boostEmpty(m = this.boostMeter) {
    m.classList.remove('empty'); void m.offsetWidth; m.classList.add('empty');
    clearTimeout(this.emptyTimer); this.emptyTimer = window.setTimeout(() => { this.boostMeter.classList.remove('empty'); this.reserveMeter.classList.remove('empty'); }, 900);
  }
  /** the same for the Reserves: once they are gone, they are gone */
  reserveEmpty() { this.boostEmpty(this.reserveMeter); }

  /** Through a ring: the boost it gave (0..1 of the bar) by the multiplier, and the meter lights up when it's more than the leader gets. */
  ringBoost(gain: number, more: boolean) {
    this.ringGained = `+${Math.round(gain * 100)}%`; this.rings.classList.toggle('gain', more);
    this.boostMeter.classList.remove('ring'); if (more) { void this.boostMeter.offsetWidth; this.boostMeter.classList.add('ring'); }
    clearTimeout(this.ringTimer); this.ringTimer = window.setTimeout(() => { this.ringGained = ''; this.rings.classList.remove('gain'); this.boostMeter.classList.remove('ring'); }, 900);
  }

  /** One tag per rival (call at race start). */
  setShips(ships: Ship[]) {
    this.markersEl.replaceChildren(); this.markers = [];
    clearTimeout(this.bannerTimer); this.banner.className = 'banner'; this.flagFlash.classList.remove('go'); this.transmissionEnd();
    for (const ship of ships) {
      if (ship.isPlayer) continue;
      const el = h('div', 'mk'), name = h('b'), info = h('i');
      el.style.setProperty('--c', ship.racer.color); el.append(name, info); this.markersEl.append(el);
      this.markers.push({ el, name, info, ship });
    }
  }

  /**
   * Rival markers, every frame: a tag over each rival on screen (place, name, gap), an arrow at the screen edge
   * for rivals close by but out of view (behind you, or off to the side).
   */
  updateMarkers(race: Race, player: Ship, project: (s: Ship, out: ScreenPos) => ScreenPos) {
    const W = this.el.clientWidth || innerWidth, H = this.el.clientHeight || innerHeight, r = this.el.getBoundingClientRect();
    const placed: [number, number, number][] = [], edges: [number, number][] = [], tagW = Math.max(110, W * 0.09);
    // where an edge arrow's centre may not go: the corner panels, grown by half an arrow (read before this frame's writes)
    const keepOut = this.corners.map(c => c.getBoundingClientRect()).filter(b => b.width > 0)
      .map(b => ({ x0: b.left - r.left - tagW / 2, x1: b.right - r.left + tagW / 2, y0: b.top - r.top - 32, y1: b.bottom - r.top + 32 }));
    // nearest rivals first, so they keep their spot and farther tags stack above them
    for (const m of [...this.markers].sort((a, b) => Math.abs(a.ship.progress - player.progress) - Math.abs(b.ship.progress - player.progress))) {
      const sh = m.ship, gap = sh.progress - player.progress, sp = project(sh, this.sp);
      const dist = Math.abs(gap);
      if (race.phase === 'countdown' || sh.respawn > 0 || player.finished || dist > TAG_RANGE) { m.el.className = 'mk'; continue; }
      const x = sp.x - r.left, margin = 40; let y = sp.y - r.top;
      const onScreen = sp.front && x > margin && x < W - margin && y > margin && y < H - margin;
      m.name.textContent = `${race.placeOf(sh)} ${sh.racer.nick}`;
      m.info.textContent = `${gap >= 0 ? '+' : '−'}${Math.round(dist * M)}m`;
      m.el.classList.toggle('jam', sh.jammed > 0);
      if (onScreen) {
        // closer rivals get bigger, clearer tags; far-off ones shrink and fade so they don't crowd the view ahead
        const k = Math.max(0.68, Math.min(1.15, 1.15 - dist / 700 * 0.47));
        m.el.className = `mk on${sh.jammed > 0 ? ' jam' : ''}`;
        const key = `${W}x${H}x${this.textScale}`;
        if (this.tagFor !== key || !this.tagH) { this.tagH = m.el.offsetHeight; this.tagFor = key; }
        // a tag hangs above its anchor y and scales about its bottom: it covers (y - k*h, y]. Stack overlapping ones upward.
        const h = this.tagH;
        for (let i = 0; i < 4; i++) {
          const hit = placed.find(([px, py, pk]) => Math.abs(px - x) < tagW * Math.max(k, pk) && y > py - pk * h && y < py + k * h);
          if (!hit) break;
          y = hit[1] - hit[2] * h - 2;
        }
        placed.push([x, y, k]);
        m.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -135%) scale(${k})`;
        m.el.style.opacity = dist > 350 ? '0.78' : '1';
        m.el.style.setProperty('--a', '0deg');
      } else if (dist < ARROW_RANGE) {
        // off screen: pin to the screen edge in the rival's direction (behind you = along the bottom)
        let dx = sp.cx, dy = -sp.cy;
        if (!sp.front) dy = Math.max(Math.abs(dy), Math.abs(dx) * 0.5 + 1) * 1.5;
        const a = Math.atan2(dy, dx), ex = W / 2 - 70, ey = H / 2 - 60;
        const t = Math.min(ex / Math.max(1e-3, Math.abs(Math.cos(a))), ey / Math.max(1e-3, Math.abs(Math.sin(a))));
        m.el.className = `mk edge${sh.jammed > 0 ? ' jam' : ''}`; m.el.style.opacity = '1';
        let ex2 = W / 2 + Math.cos(a) * t, ey2 = H / 2 + Math.sin(a) * t;
        // two rivals in the same direction: slide the second along the edge instead of on top of the first; and slide
        // out of the minimap and the meters (along the bottom edge to their inner side, or up a side edge above them)
        const along = Math.abs(ey2 - H / 2) >= ey - 1; // pinned to the top or bottom edge
        for (let i = 0; i < 4; i++) {
          const box = keepOut.find(b => ex2 > b.x0 && ex2 < b.x1 && ey2 > b.y0 && ey2 < b.y1);
          if (box) { if (along) ex2 = box.x0 + box.x1 > W ? box.x0 : box.x1; else ey2 = box.y0; continue; }
          const hit = edges.find(([qx, qy]) => Math.abs(qx - ex2) < tagW && Math.abs(qy - ey2) < 64);
          if (!hit) break;
          if (along) ex2 = hit[0] + (keepOut.length ? (hit[0] > W / 2 ? -tagW : tagW) : hit[0] > W - tagW * 1.5 ? -tagW : tagW);
          else ey2 = hit[1] + (hit[1] > H - 140 ? -64 : 64);
        }
        edges.push([ex2, ey2]);
        m.el.style.transform = `translate(${ex2}px, ${ey2}px) translate(-50%, -50%)`;
        m.el.style.setProperty('--a', `${a * 180 / Math.PI + 90}deg`);
      } else m.el.className = 'mk';
    }
  }

  setTrack(track: Track) {
    this.lastSection = '';
    this.flight = new FlightMap(track);
    const pic = FLIGHT_PICS[track.def.id]; if (this.mapPic.getAttribute('src') !== pic) this.mapPic.src = pic;
  }

  toast(text: string, color = '#ffffff') {
    const t = h('div', 'toast', text); t.style.color = color; this.toasts.append(t);
    setTimeout(() => t.remove(), 2300);
    while (this.toasts.children.length > 3) this.toasts.firstChild?.remove();
  }

  update(race: Race, player: Ship, dt: number) {
    if (this.crashing !== this.crashShown) { this.crashShown = this.crashing; this.el.classList.toggle('crash', this.crashing); this.acc = 1; } // (the count with it, at once)
    // countdown + section banner every frame (cheap), the rest at ~20 Hz
    if (race.phase === 'countdown') this.center.textContent = race.countdown > 3 ? '' : String(Math.ceil(race.countdown));
    else if (race.time < 1) this.center.textContent = 'GO!';
    else this.center.textContent = '';
    const sec = race.track.sectionAt(player.progress);
    // in a fork, the banner names the route you took
    const name = sec ? (player.route ? `${sec.name} · ${player.route.name}${player.route.mult > 1 ? ' · SHORT' : ''}` : sec.name) : '';
    if (name !== this.lastSection) { this.lastSection = name; if (name) { this.section.textContent = name.toUpperCase(); this.section.classList.remove('ahead'); this.section.classList.add('show'); this.sectionTimer = 2.5; this.aheadKey = ''; } }
    this.updateCue(player);
    if (this.sectionTimer > 0) { this.sectionTimer -= dt; if (this.sectionTimer <= 0) this.section.classList.remove('show'); }
    else this.hazardAhead(race, player);
    const storm = sec?.kind === 'storm';
    this.el.classList.toggle('flicker', sec?.kind === 'veil' || storm);
    // the wind gauge doubles as the tractor-pull gauge in Corvane's tractor field
    const pull = sec?.kind === 'tractor' ? Math.hypot(player.pullX, player.pullY) : 0;
    const gauge = storm || pull > 10;
    this.wind.classList.toggle('show', gauge && !player.finished);
    if (gauge) {
      const [gx, gy] = storm ? [player.gustX, player.gustY] : [player.pullX, player.pullY];
      const m = Math.hypot(gx, gy);
      this.windLabel.textContent = storm ? 'WIND' : 'TRACTOR';
      this.windArr.style.transform = `rotate(${Math.atan2(-gy, gx)}rad) scale(${0.75 + Math.min(1, m / 110) * 0.6})`;
      this.wind.classList.toggle('strong', m > 85);
    }
    // Solar Flare Alley: count the flare in, then say whether the plates are covering you
    const tr = race.track, fl = tr.flares.length && !player.finished ? tr.flareAt(player.progress, race.time) : null;
    let flareTxt = '', flareCls = '';
    if (fl) {
      const shade = tr.shaded(player.progress, player.x, player.y);
      if (player.flareHot) { flareTxt = player.racer.ship === 'scrap' ? 'BURNING · SCRAP PLATING HOLDS' : 'BURNING · GET BEHIND A PLATE'; flareCls = 'fl-burn'; }
      else if (fl.on) { flareTxt = shade ? 'IN THE SHADE' : 'FLARE · TAKE COVER'; flareCls = shade ? 'fl-shade' : 'fl-warn'; }
      else if (fl.charge > 0) { const p = fl.flare.pulse, left = (1 - fl.charge) * p.warn; flareTxt = `FLARE IN ${left.toFixed(1)}${shade ? ' · COVERED' : ' · TAKE COVER'}`; flareCls = shade ? 'fl-shade' : 'fl-warn'; }
    }
    // the Silent Choir: who has you locked, the carrier wave, and Node 0's volley
    if (!flareTxt && !player.finished && (tr.guns.length || tr.choirs.length)) {
      const mine = tr.guns.find(g => { const L = race.gunLocks[g.id]; return L.target === player && L.jammedUntil <= race.time && Math.abs(tr.delta(player.progress, g.s)) < 700; });
      if (mine) {
        const L = race.gunLocks[mine.id], st = Track.pulseState(mine.pulse, race.time), name = `CH-${String(mine.serial).padStart(2, '0')}`;
        if (mine.volley && st.charge > 0) { flareTxt = `NODE 0 · ALL GUNS · ${name} LOCKED`; flareCls = 'lk-lock'; }
        else if (L.locked) { flareTxt = `LOCKED ON · ${name} · MOVE`; flareCls = 'lk-lock'; }
        else { flareTxt = `TARGETED · ${name}`; flareCls = 'lk-track'; }
      }
      const cw = !flareTxt ? tr.choirAt(player.progress, race.time) : null;
      if (cw) {
        const inSec = tr.delta(cw.ch.s0, player.progress) >= 0, inChan = Math.hypot(player.x, player.y) < cw.ch.r;
        if (cw.on && inSec && player.progress < cw.hot1 + 40 && cw.front > player.progress - 400) { flareTxt = inChan ? 'PULSE · GET OUT' : 'PULSE · HOLD OUTSIDE'; flareCls = inChan ? 'fl-burn' : 'fl-shade'; }
        else if (cw.charge > 0) { flareTxt = `PULSE IN ${((1 - cw.charge) * cw.ch.pulse.warn).toFixed(1)}${inChan ? ' · DUCK OUT' : ''}`; flareCls = 'fl-warn'; }
        else if (inSec) { flareTxt = inChan ? 'CARRIER WAVE · RIDING' : 'CARRIER WAVE · INTO THE RINGS'; flareCls = 'ch-ride'; }
        else { flareTxt = 'CARRIER WAVE · RIDE THE CENTRE'; flareCls = 'ch-ride'; }
      }
    }
    // Halcyon Yards: plasma lanes, the launch countdown, welding arms and crane loads
    if (!flareTxt && !player.finished && (tr.gantries.length || tr.welds.length || tr.engines.length || tr.launches.length)) {
      const t = race.time, s = player.progress, v = Math.max(80, player.v);
      const pz = tr.plasmaAt(s, player.x, player.y, t), la = tr.launchAt(s, 700);
      if (pz?.zone === 'core' && !player.phasing) { flareTxt = 'PLASMA · GET OUT'; flareCls = 'fl-burn'; }
      else if (player.crushing) { flareTxt = 'CLAMPS · GET CLEAR'; flareCls = 'fl-burn'; }
      else if (la) {
        const st = Track.launchState(la, t), eta = tr.delta(s, la.s1) / v, left = Track.launchDeadline - st.u;
        if (st.stage === 'lift') { flareTxt = `WARSHIP AWAY · NEXT HULL IN ${st.left.toFixed(1)}`; flareCls = 'ch-ride'; }
        else if (left > 0) { const beat = eta < left; flareTxt = `LAUNCH IN ${left.toFixed(1)} · ${beat ? 'BEAT THE LAUNCH' : 'CORRIDOR CLOSING'}`; flareCls = beat ? 'hy-go' : 'fl-warn'; }
        else { flareTxt = st.stage === 'shut' ? 'CORRIDOR SHUT · STAY LOW' : 'CORRIDOR CLOSING · STAY LOW'; flareCls = 'fl-warn'; }
      } else if (pz?.zone === 'edge') { flareTxt = player.plasmaT >= PLASMA.ride ? 'EXHAUST RIDE' : 'RIDING THE EDGE'; flareCls = 'hy-dive'; }
      else {
        const w = tr.nextWeld(s, 240), gn = tr.nextGantry(s, 260);
        if (w && (!gn || w.dist < gn.dist)) {
          const st = Track.pulseState(w.w.pulse, t);
          if (st.on) { flareTxt = tr.weldMiss(w.w, t + w.dist / v, player.x, player.y) < 12 ? 'WELD BEAM · IN THE LINE' : 'WELD BEAM'; flareCls = 'fl-warn'; }
          else if (st.charge > 0) { flareTxt = `WELD ARMED · ${((1 - st.charge) * w.w.pulse.warn).toFixed(1)}`; flareCls = 'lk-track'; }
        } else if (gn) {
          const g = gn.g, gx = Track.gantryX(g, t + gn.dist / v), under = Math.abs(player.x - gx) < g.w && player.y < g.y - g.h && player.y > g.y - g.h - DIVE.depth;
          flareTxt = under ? 'CRANE LOAD · DIVE' : 'CRANE LOAD · DIVE UNDER IT'; flareCls = under ? 'hy-go' : 'hy-dive';
        } else {
          const lanes = tr.enginesAt(s, 400);
          const hot = lanes.find(e => Track.pulseState(e.pulse, t).on), warm = lanes.find(e => Track.pulseState(e.pulse, t).charge > 0);
          if (hot) { flareTxt = 'PLASMA LANE · RIDE THE BLUE EDGE'; flareCls = 'hy-dive'; }
          else if (warm) { flareTxt = `PLASMA IN ${((1 - Track.pulseState(warm.pulse, t).charge) * warm.pulse.warn).toFixed(1)}`; flareCls = 'fl-warn'; }
        }
      }
    }
    // the Veil Heart: the Heart's beat, and what it means where you are (the corridor, the orbit, the ghost fire)
    if (tr.def.heart && !player.finished) [flareTxt, flareCls] = this.heartCue(race, player, flareTxt, flareCls);
    this.beat.style.display = tr.def.heart && !player.finished ? '' : 'none';
    this.flare.textContent = flareTxt; this.flare.className = `flare ${flareTxt ? 'show' : ''} ${flareCls}`;
    // near-miss combo meter: drains over the combo window
    const left = 1 - (race.time - player.comboTime) / FLIGHT.comboWindow;
    const showCombo = player.combo >= 2 && left > 0 && !player.finished;
    this.combo.classList.toggle('show', showCombo);
    if (showCombo) { this.comboText.textContent = `COMBO ×${player.combo}${this.flash ? `  +${player.combo + 1 >= FLASH_CHAIN ? this.flash.chain : this.flash.near}₡ next` : this.online ? '' : `  +${FLIGHT.nearMissCredits * Math.min(FLIGHT.maxCombo, player.combo + 1)}₡ next`}`; this.comboBar.style.width = `${left * 100}%`; }
    this.acc += dt; if (this.acc < 0.05) return; this.acc = 0;
    const place = race.placeOf(player);
    this.pos.innerHTML = this.trial ? 'TIME<small class="tt"> TRIAL</small>' : `${ord(place)}<small> / ${race.ships.length}</small>`;
    const final = player.lap === race.laps - 1 && !player.finished && race.phase !== 'countdown';
    this.lap.textContent = final ? `FINAL LAP  ${race.laps} / ${race.laps}` : `LAP  ${Math.min(player.lap + 1, race.laps)} / ${race.laps}`;
    this.lap.classList.toggle('gold', final);
    this.updateFinishBar(race, player, final);
    const lapT = player.finished ? player.lapTimes[player.lapTimes.length - 1] ?? 0 : race.time - player.lapStart;
    this.time.textContent = `TIME ${fmtTime(race.time)}`;
    this.best.textContent = `LAP  ${fmtTime(lapT)}${player.lapTimes.length ? `  BEST ${fmtTime(Math.min(...player.lapTimes))}` : ''}`;
    this.spd.innerHTML = `${Math.round(player.v * 4).toLocaleString()}<small> m/s</small>`;
    this.cr.textContent = this.flash ? `₡ ${(this.baseCredits + this.flash.n).toLocaleString()}  (+${this.flash.n.toLocaleString()} FLASH)` : this.online ? 'ONLINE RACE' : this.trial ? 'TIME TRIAL · NO PRIZE' : `₡ ${(this.baseCredits + player.credits).toLocaleString()}  (+${player.credits})`;
    this.updateGhost(race, player); this.updateCoach(player);
    this.boost.style.width = `${player.boost * 100}%`;
    this.boostMeter.classList.toggle('low', player.boost < FLIGHT.boostMinStart && !player.boosting);
    this.boostMeter.classList.toggle('on', player.boosting && !player.onReserves);
    this.reserve.style.width = `${player.reserve * 100}%`;
    this.reserveMeter.classList.toggle('on', player.onReserves);
    this.reserveMeter.classList.toggle('spent', player.reserve <= 0.005);
    this.reserveMeter.classList.toggle('trick', race.phase === 'racing' && !player.finished && player.trickOpen(race.time));
    // the further back you are, the more boost each ring gives (alone in a Time Trial there's no place to fall back to)
    // (and a Boost Junky's rings give more wherever they are, in a Time Trial too); in last place, what that adds to a boost
    const mul = race.ringMul(player), junky = player.st.perk === 'ringRush' ? RING_RUSH.ring : 1, last = race.isLast(player), rk = (this.trial && junky === 1) || player.finished ? '' : `${last ? `LAST: BOOST <b>+${Math.round(LAST_PLACE.power * 100)}%</b> · RINGS` : 'RING BOOST'} <b>×${+(mul * junky).toFixed(junky > 1 ? 2 : 1)}</b>${this.ringGained ? ` ${this.ringGained}` : ''}`;
    if (rk !== this.ringsKey) { this.ringsKey = rk; this.rings.innerHTML = rk; this.rings.classList.toggle('on', mul > 1.05); }
    this.hull.style.width = `${Math.max(0, player.hullFrac) * 100}%`;
    this.shield.textContent = player.shield > 0 ? `SHIELD ${'◆'.repeat(player.shield)}` : '';
    const n = player.podStack, pk2 = `${n}`;
    if (pk2 !== this.podsKey) {
      this.podsKey = pk2;
      // a segment a pod (diamonds until 1.29.0: twenty of them would run off a phone)
      this.pods.innerHTML = `SALVAGE SPEED <b>+${Math.round(n * SALVAGE_SPEED.per * 100)}%</b><span class="segs">${`<i class="on"></i>`.repeat(n)}${'<i></i>'.repeat(SALVAGE_SPEED.max - n)}</span>`;
      this.pods.classList.toggle('on', n > 0); this.pods.classList.toggle('full', n >= SALVAGE_SPEED.max);
    }
    const pk = player.st.perk;
    if (pk === 'ghostLine') { this.perk.textContent = player.onLine ? `ON THE LINE · +${Math.round((GHOST_LINE.speed - 1) * 100)}%` : 'GHOST LINE'; this.perk.classList.toggle('on', player.onLine); }
    else if (pk === 'slipstream') { this.perk.textContent = player.drafting ? 'SLIPSTREAM: DRAFTING' : 'SLIPSTREAM'; this.perk.classList.toggle('on', player.drafting); }
    else if (pk === 'ramPlow') { this.perk.textContent = 'RAM PLOW READY'; this.perk.classList.add('on'); }
    else if (pk === 'daredevil') { const on = player.combo > 0 && race.time - player.comboTime < FLIGHT.rushTime; this.perk.textContent = on ? `DAREDEVIL · +${Math.round(Race.rushShare(player, player.combo) * 100)}% SPEED` : 'DAREDEVIL · CUT IT CLOSE'; this.perk.classList.toggle('on', on); }
    else if (pk === 'ringRush') { const on = !player.boosting && player.boost < 1 && player.boostIdle > player.boostWait; this.perk.textContent = on ? 'RING RUSH: REFILLING' : 'RING RUSH'; this.perk.classList.toggle('on', on); }
    else { this.perk.textContent = `SALVAGE ×1.25 · ${player.salvage} pods`; this.perk.classList.add('on'); }
    // Warnings you fly with stay off the flight path (1.26.0: HULL CRITICAL sat across the gates in mid-screen): a low hull
    // flashes its own meter, a jam marks the boost meter, and the screen's edges glow red. The middle of the screen only
    // says why the ship stopped: a hull breach, while it waits to respawn and can't be flown
    const flying = !player.finished && player.respawn <= 0, critical = flying && player.hullFrac < 0.25;
    this.warn.textContent = !player.finished && player.respawn > 0 ? `HULL BREACH — RESPAWN ${Math.ceil(player.respawn)}` : '';
    this.hullMeter.classList.toggle('crit', critical);
    this.boostMeter.classList.toggle('jam', flying && player.jammed > 0);
    if (critical && !this.wasCritical) this.toast('HULL CRITICAL', '#ff6070');
    this.wasCritical = critical;
    // red edge when the hull is low; a cyan glow when pushing the edge of the flight zone
    this.vig.style.boxShadow = player.hullFrac < 0.3 ? `inset 0 0 calc(var(--u) * 20) rgba(255,30,60,${0.5 - player.hullFrac})`
      : player.edge > 0.2 ? `inset 0 0 calc(var(--u) * 14) rgba(63,240,255,${(player.edge * 0.35).toFixed(2)})` : '';
    this.vig.classList.toggle('crit', critical);
    this.updateCallout(race, player);
    this.updateAbility(player);
    this.updateStandings(race, player);
    this.drawMap(race, player);
  }

  /**
   * The Veil Heart's beat, telegraphed: a countdown to the next pulse always shows under the lap counter, and where a
   * pulse hits (the Pulse Corridor, the orbit's inner lane) the cue says what to do about it. A gun lock takes priority.
   */
  private heartCue(race: Race, player: Ship, txt: string, cls: string): [string, string] {
    const tr = race.track, hs = Track.heartState(player.lap, race.time), sec = tr.sectionAt(player.progress);
    this.beat.textContent = hs.on ? 'HEART ◆ PULSE' : `HEART ◆ ${hs.next.toFixed(1)}`;
    this.beat.className = `line beat${hs.on ? ' b-on' : hs.charge > 0 ? ' b-warn' : ''}${player.awake ? ' b-awake' : ''}`;
    if (txt && cls.startsWith('lk-')) return [txt, cls];
    const fk = tr.forkAt(player.progress), inPulse = !!fk && Track.routeAt(fk, player.x, player.y).style === 'pulse';
    const phase = player.ability === 'phaseDash' && player.abilityReady;
    if (inPulse) {
      if (hs.on) return [player.phasing ? 'PULSE · OUT OF PHASE' : 'HEART PULSE', player.phasing ? 'ch-ride' : 'fl-burn'];
      if (hs.charge > 0) return [`PULSE IN ${hs.next.toFixed(1)}${phase ? ' · PHASE ON THE BEAT' : ' · FLOOR IT'}`, 'fl-warn'];
      return ['PULSE CORRIDOR · BEAT THE NEXT PULSE', 've-heart'];
    }
    if (sec?.kind === 'well') {
      const [hx, hy] = tr.heartDir(player.progress), lane = player.x * hx + player.y * hy > tr.def.radius * WELL.lane;
      if (hs.on) return [lane ? (player.phasing ? 'PULSE · OUT OF PHASE' : 'HEART PULSE') : 'PULSE · THROWN OUTWARD', lane && !player.phasing ? 'fl-burn' : 'fl-shade'];
      if (hs.charge > 0) return [`PULSE IN ${hs.next.toFixed(1)} · ${lane ? (phase ? 'PHASE OR GET OUT' : 'GET OUT OF THE LANE') : 'HOLD OUTSIDE'}`, 'fl-warn'];
      return [lane ? (player.wellClean ? 'GRAVITY SLING · HOLD THE INSIDE' : 'INSIDE LANE') : 'GRAVITY WELL · RIDE THE INSIDE', 've-heart'];
    }
    if (txt) return [txt, cls];
    if ((sec?.kind === 'defense' || sec?.kind === 'firstShot') && player.lap >= 1) {
      const live = tr.obstaclesNear(player.progress + 160, 160, this.echoNear).some(o => o.echo !== undefined && Track.echoLive(o, player.lap, race.time));
      const soon = tr.echoes.some(b => { const d = tr.delta(player.progress, b.s); return d > 0 && d < 400 && Track.echoCharge(b, player.lap, race.time) > 0; });
      if (live) return ['GHOST FIRE', 'lk-lock'];
      if (soon) return ['GHOST FIRE · THE BATTLE REMEMBERS', 'lk-track'];
    }
    if (player.awake) return ['THE HEART IS AWAKE', 've-awake'];
    return ['', ''];
  }
  private echoNear: import('../game/track').Obstacle[] = [];

  /** The next bend within ~2.6 s: chevrons on the side it turns (more and redder the tighter it is), and how far. */
  private updateCallout(race: Race, player: Ship) {
    const tr = race.track;
    const nb = this.calls && race.phase !== 'countdown' && !player.finished && player.respawn <= 0
      ? tr.nextBend(player.progress, Math.min(900, Math.max(260, player.v * 2.6))) : null;
    if (!nb) { if (this.calloutKey) { this.callout.className = 'callout'; this.calloutKey = ''; } return; }
    const { bend: b, dist } = nb, note = paceNote(b);
    // a second bend close behind this one: "then ‹"
    const i = tr.bends.indexOf(b), nx = tr.bends[(i + 1) % tr.bends.length];
    const then = nx !== b && nx.level >= 2 && tr.delta(b.s1, nx.s0) < 260 ? paceNote(nx).dir : '';
    const chev = (d: string, n: number) => (d === 'l' ? '‹' : '›').repeat(n);
    const m = Math.max(0, Math.round(dist * M / 10) * 10);
    const key = `${note.label}|${then}|${dist <= 0 ? 'now' : m}`;
    if (key === this.calloutKey) return;
    this.calloutKey = key;
    this.callout.className = `callout show ${note.dir} lv${b.level}${dist <= 0 ? ' now' : dist < player.v * 1.1 ? ' near' : ''}`;
    this.calloutChev.textContent = chev(note.dir, b.level);
    this.calloutLbl.textContent = note.label;
    this.calloutDist.textContent = dist <= 0 ? 'NOW' : `${m} m`;
    this.calloutThen.textContent = then ? `then ${chev(then, 1)}${then === 'up' ? ' climb' : then === 'dn' ? ' dive' : ''}` : '';
  }

  /** Between section banners: a hazard section coming up in the next ~2.4 s gets an amber heads-up with the distance. */
  private hazardAhead(race: Race, player: Ship) {
    const tr = race.track, range = Math.max(320, player.v * 2.4);
    let txt = '';
    if (this.calls && race.phase !== 'countdown' && !player.finished) {
      for (const sec of tr.sections) {
        if (!HAZARDS[sec.kind]) continue;
        const d = tr.delta(player.progress, sec.s0), fork = sec.kind === 'fork' ? tr.forks.find(f => Math.abs(f.s0 - sec.s0) < 1) : undefined;
        if (d > 0 && d < (fork ? range * 1.35 : range)) {
          // a fork: every route, which way it lies and whether it's the short way
          const what = fork ? fork.routes.map(r => `${routeArrow(r.mid)} ${r.name.toUpperCase()}${r.mult > 1 ? ' <b>SHORT</b>' : ''}`).join(' · ') : HAZARDS[sec.kind];
          txt = `${fork ? '⑂' : '⚠'} ${sec.name.toUpperCase()} · ${Math.round(d * M / 50) * 50} m<small>${what}</small>`; break;
        }
      }
    }
    if (txt === this.aheadKey) return;
    this.aheadKey = txt;
    if (txt) { this.section.innerHTML = txt; this.section.classList.add('show', 'ahead'); }
    else this.section.classList.remove('show', 'ahead');
  }

  /** Final lap only: how far to the line, roughly how long, and a bar filling toward a checkered flag. */
  private updateFinishBar(race: Race, player: Ship, final: boolean) {
    this.finishBar.classList.toggle('show', final); this.el.classList.toggle('final', final);
    if (!final) return;
    const L = race.track.length, toGo = Math.max(0, race.laps * L - player.progress), m = toGo * M;
    this.finishDist.textContent = m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
    this.finishEta.textContent = `${(toGo / Math.max(60, player.v)).toFixed(1)}s`;
    this.finishFill.style.width = `${Math.min(100, Math.max(0, (1 - toGo / L) * 100)).toFixed(1)}%`;
    this.finishBar.classList.toggle('close', toGo < 700);
  }

  /** name the player's own keys and buttons on the boost meter and the ability line (Settings › Controls) */
  setBindings(b: Bindings) {
    const kb = b.kbd.boost.map(keyName), pb = b.pad.boost.map(buttonName);
    const shift = kb.includes('Left Shift') && kb.includes('Right Shift') ? 'SHIFT' : kb[0].toUpperCase();
    this.boostKeys.textContent = `${shift} · L-CLICK`;
    this.boostPad.textContent = (pb.length > 2 ? [pb[0], pb[pb.length - 1]] : pb).join(' · ');
    this.reserveKeys.textContent = b.kbd.reserve.map(keyName).join(' · ').toUpperCase(); this.reservePad.textContent = b.pad.reserve.map(buttonName).join(' · ');
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const both = (k: string, p: string) => `<span class="k-key">${esc(k)}</span><span class="k-pad">${esc(p)}</span>`;
    this.abilityKeys = both(keyName(b.kbd.ability[0]), buttonName(b.pad.ability[0]));
    this.cueKeys = { boost: both(shift, pb[0]), reserve: both(keyName(b.kbd.reserve[0]), buttonName(b.pad.reserve[0])), ability: this.abilityKeys }; this.cueKey = '';
  }

  /** a crash spilled the salvage: the meter flashes red once */
  spilt() { this.pods.classList.remove('spilt'); void this.pods.offsetWidth; this.pods.classList.add('spilt'); }

  private updateAbility(p: Ship) {
    const r = p.racer, keys = this.abilityKeys;
    let state: string, cls: string;
    if (p.finished) { state = ''; cls = ''; }
    else if (p.abilityT > 0) { state = p.hookTarget ? `REELING IN ${p.hookTarget.racer.nick}` : p.ramming ? `SHIELD ${Math.ceil(p.abilityT)}s` : p.phasing ? 'HOLD YOUR LINE' : p.ability === 'juiceUp' ? `+${Math.round(p.juice * 100)}% SPEED` : p.ability === 'bombDrop' ? `+${Math.round((ABILITY.bombDrop.topMul - 1) * 100)}% SPEED` : 'ACTIVE'; cls = 'active'; }
    // the next charge counts down at the pace of the place you hold now, with a bar filling under it (the seconds jump when your place changes)
    else if (p.charges <= 0) { state = `READY IN ${Math.ceil(p.cooldownLeft)}s`; cls = 'wait fill'; }
    else { state = p.cooldown > 0 ? `READY · ${Math.ceil(p.cooldownLeft)}s` : 'READY'; cls = `${p.abilityReady ? 'ready' : ''}${p.cooldown > 0 ? ' fill' : ''}`; }
    const html = state ? `${cls.startsWith('ready') ? keys : ''}<b>${r.abilityName.toUpperCase()}</b> <i>${'◆'.repeat(p.charges)}<s>${'◆'.repeat(CHARGES.most - p.charges)}</s></i> ${state}` : '';
    if (this.ability.innerHTML !== html) this.ability.innerHTML = html;
    // (a charge is back: the pips pop)
    if (p.charges > this.charges && p.abilityUses > 0) this.gainUntil = performance.now() + 900;
    this.charges = p.charges;
    this.ability.className = `ability ${cls}${performance.now() < this.gainUntil ? ' gain' : ''}`;
    if (cls.endsWith('fill')) this.ability.style.setProperty('--cd', (1 - p.cooldown / p.cooldownFull).toFixed(3));
    this.ability.style.setProperty('--c', r.color);
  }

  /** training: the one thing to do now, over the meters' heads (the trainer says what: game/trainer.ts) */
  private updateCue(p: Ship) {
    const c = this.training && !p.finished && p.respawn <= 0 ? this.cue : null, r = c?.route, key = c ? `${c.kind}|${r ? `${r.name}${r.there}` : ''}` : '';
    if (key === this.cueKey) return;
    this.cueKey = key; this.cueEl.className = `cue${c ? ` show c-${c.kind}${r?.there ? ' there' : ''}` : ''}`;
    document.body.dataset.cue = c?.key ?? ''; // on a touch screen, the button to press lights up
    if (!c) return; // (it fades out with its words)
    const keys = c.key ? `<span class="ck">${this.cueKeys[c.key]}</span>` : '';
    if (r) this.cueEl.innerHTML = `<b><i>${routeArrow(r.angle)}</i>${r.there ? 'GOOD · ' : 'TAKE '}${r.name.toUpperCase()}</b>${r.saves >= 0.2 ? `<span>saves ${r.saves.toFixed(1)} s a lap</span>` : ''}`;
    else {
      const [what, why] = c.kind === 'spin' ? ['SPIN', 'near miss: more speed'] : c.kind === 'boost' ? ['BOOST', 'hold it until the bar is empty'] : c.kind === 'home' ? ['BURN YOUR RESERVES', 'last stretch: hold it'] : [p.racer.abilityName.toUpperCase(), CUES[p.ability]];
      this.cueEl.innerHTML = `<b>${keys}${what}</b><span>${why}</span>`;
    }
  }
  /** training: the gap to the coach's time */
  private updateCoach(p: Ship) {
    const el = this.coachLine, g = this.coachGap; el.style.display = this.training && !p.finished ? '' : 'none';
    if (!this.training || p.finished) return;
    if (g === null) { el.textContent = 'COACH'; el.style.color = ''; return; }
    el.textContent = `COACH  ${g < 0 ? '−' : '+'}${Math.abs(g).toFixed(1)}`;
    el.style.color = `#${(g < 0 ? signal('go', 0x5dff9a) : signal('warn', 0xffc83a)).toString(16).padStart(6, '0')}`;
  }

  /** the gap to your ghost at this point of the lap: −0.42 ahead of it, +0.42 behind (the sign says it, not only the colour) */
  private updateGhost(race: Race, player: Ship) {
    const g = this.ghostGap, el = this.ghostLine;
    if (this.ghostState === 'none' && !player.finished) { el.textContent = race.phase === 'countdown' ? 'NO GHOST YET · SET A LAP' : 'NO GHOST YET'; el.style.color = ''; el.style.display = ''; return; }
    if (this.ghostState !== 'on' || player.finished || race.phase === 'countdown') { el.style.display = 'none'; return; }
    el.style.display = '';
    if (g === null || race.time - player.lapStart < 0.5) { el.textContent = 'GHOST'; el.style.color = ''; return; }
    if (Math.abs(g) < 0.005) { el.textContent = 'GHOST   0.00'; el.style.color = ''; return; } // level with it
    el.textContent = `GHOST  ${g < 0 ? '−' : '+'}${Math.abs(g).toFixed(2)}`;
    el.style.color = `#${(g < 0 ? signal('go', 0x5dff9a) : signal('stop', 0xff6a7a)).toString(16).padStart(6, '0')}`;
  }

  /** Live standings: place, name and time gap to you (from the distance between you and your current pace). */
  private updateStandings(race: Race, player: Ship) {
    this.stand.style.display = this.trial ? 'none' : '';
    if (this.trial) return;
    this.paceV += (Math.max(150, player.v) - this.paceV) * 0.1;
    // a big grid on a small screen: the top two, then you and whoever is either side of you
    const n = race.order.length, me = race.order.indexOf(player);
    const compact = n > 5 && (innerHeight > innerWidth || innerHeight < 520);
    const keep = (i: number) => !compact || (me <= 3 ? i < 5 : i < 2 || Math.abs(i - Math.min(me, n - 2)) <= 1);
    const rows = race.order.map((s, i) => {
      if (!keep(i)) return compact && i === 2 ? '<div class="gap"><span></span><b>⋯</b><i></i></div>' : '';
      let gap = '';
      if (s !== player) {
        if (s.finished && player.finished) gap = `${s.totalTime < player.totalTime ? '−' : '+'}${Math.abs(s.totalTime - player.totalTime).toFixed(1)}s`;
        else if (s.finished) gap = 'FIN';
        else { const d = s.progress - player.progress; gap = `${d >= 0 ? '▲' : '▼'}${(Math.abs(d) / this.paceV).toFixed(1)}s`; }
      }
      const flags = (s.jammed > 0 ? ' <em class="j">JAM</em>' : '') + (s !== player && s.abilityReady && !s.finished ? ' <em>⚡</em>' : '');
      return `<div class="${s === player ? 'me' : ''}" style="--c:${s.racer.color}"><span>${i + 1}</span><b>${s === player ? 'YOU' : s.racer.nick}${flags}</b><i>${gap}</i></div>`;
    }).join('');
    if (this.stand.innerHTML !== rows) this.stand.innerHTML = rows;
  }

  private drawMap(race: Race, player: Ship) {
    const c = this.mapCtx, tr = race.track, fm = this.flight, wide = this.map.clientWidth; if (!fm || !wide) return;
    // as many pixels as the screen shows it with, and everything laid out on 260 x 200
    const W = Math.round(wide * Math.min(3, devicePixelRatio || 1)), H = Math.round(W * MAP_H / MAP_W);
    if (this.mapTop.width !== W) { this.mapTop.width = W; this.mapTop.height = H; }
    c.setTransform(W / MAP_W, 0, 0, W / MAP_W, 0, 0); c.clearRect(0, 0, MAP_W, MAP_H);
    const blind = tr.sectionAt(player.progress)?.kind === 'storm' && !player.finished;
    if (blind !== this.mapBlind) { this.mapBlind = blind; this.map.classList.toggle('blind', blind); }
    if (blind) { // the ash blinds the sensors
      for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(200,180,160,${Math.random() * 0.25})`; c.fillRect(Math.random() * 260, Math.random() * 200, 2 + Math.random() * 30, 1.5); }
      c.font = `bold ${this.mapFont(18)}px monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = Math.random() < 0.85 ? '#ffb070' : '#fff';
      c.fillText('SENSORS DOWN', 130, 92); c.font = `${this.mapFont(12)}px monospace`; c.fillStyle = 'rgba(255,200,160,.7)'; c.fillText('ASH STORM', 130, 116);
      c.textAlign = 'start'; c.textBaseline = 'alphabetic';
      return;
    }
    const big = Math.min(1.5, Math.max(1, 190 / wide)); // dots and places a little larger on a phone's small map
    // start / finish: a small checkered flag on a pole, standing beside the line
    const [fx, fy] = fm.spot(0, -1, 0.1);
    c.fillStyle = '#fff'; c.fillRect(fx - 1, fy - 18, 2, 18);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { c.fillStyle = (i + j) % 2 ? '#111' : '#fff'; c.fillRect(fx + 1 + i * 3, fy - 18 + j * 3, 3, 3); }
    c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 1; c.strokeRect(fx + 1, fy - 18, 12, 9);
    c.font = `bold ${this.mapFont(13 * big)}px monospace`; c.textBaseline = 'middle';
    // your ghost: a hollow ring (drawn under the ships)
    if (this.ghostState === 'on' && this.ghostProg !== null) {
      const [a, b] = fm.at(this.ghostProg);
      c.strokeStyle = 'rgba(190,245,255,.95)'; c.lineWidth = 2.5; c.setLineDash([3, 2]); c.beginPath(); c.arc(a, b, 6 * big, 0, 7); c.stroke(); c.setLineDash([]);
    }
    for (const sh of [...race.ships].sort((a, b) => (a === player ? 1 : 0) - (b === player ? 1 : 0))) { // player drawn on top
      const [a, b] = fm.at(sh.progress, sh.x, sh.y), me = sh === player;
      // a dark edge first, so a light dot stands out from a light part of the model
      c.beginPath(); c.arc(a, b, (me ? 9.5 : 7) * big, 0, 7); c.fillStyle = 'rgba(6,2,14,.75)'; c.fill();
      c.fillStyle = sh.racer.color; c.beginPath(); c.arc(a, b, (me ? 7 : 5) * big, 0, 7); c.fill();
      if (me) { c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); }
      // each rival's place, as on its tag and in the standings: a racer's colour is never the only way to tell them apart
      else { const n = String(race.placeOf(sh)); c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = 'rgba(6,2,14,.9)'; c.strokeText(n, a + 9 * big, b); c.fillText(n, a + 9 * big, b); }
    }
  }
}
