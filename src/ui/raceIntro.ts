import { h } from './menu';
import { speakerCard } from './portraits';
import { stageHtml } from './shipBits';
import { pilotOf, type Showcase, type StageSpec } from '../render/showcase';
import { INTRO } from '../render/view';
import type { RacerDef } from '../data/racers';
import { raceNumber } from '../data/rivals';
import type { TrackDef } from '../data/trackTypes';
import type { CircuitDef, MissionDef } from '../data/campaign';
import { lookOf } from '../render/shipMesh';


export interface IntroInfo {
  track: TrackDef; laps: number; racers: number;
  /** a Time Trial: you alone */
  trial?: boolean;
  /** a Grand Prix's race: which one, of how many */
  gp?: { race: number; races: number };
  me: RacerDef;
  /** campaign: the race you are flying, its circuit, and who briefs you over the radio */
  mission?: MissionDef | null; circuit?: CircuitDef | null; goals?: string[];
}

/**
 * The words over the pre-race intro: the track (or the circuit and race) while the camera crosses the grid, then
 * your pilot's card (the 3D pilot and ship from the menus' stage, live) while it turns round your ship, and a
 * prompt to skip. The camera work is GameView's (renderRace with an intro time).
 */
export class RaceIntro {
  readonly el = h('div', 'rintro');
  private stage: HTMLElement | null = null;
  private phase = -1;

  constructor(info: IntroInfo, private sc: Showcase | null, onSkip: () => void) {
    const { track, mission, circuit, me } = info;
    const strap = h('div', 'ri-strap');
    const sub = mission && circuit ? `CIRCUIT ${circuit.n} · ${circuit.name.toUpperCase()}` : `${track.label.toUpperCase()} · ${info.gp ? `GRAND PRIX · RACE ${info.gp.race} OF ${info.gp.races}` : info.trial ? 'TIME TRIAL' : 'QUICK RACE'}`;
    strap.innerHTML = `<div class="k">${sub}</div><div class="n">${track.name}</div><div class="s">${track.subtitle}</div>
      <div class="m">${info.trial ? 'SOLO' : `${info.racers} RACERS`} · ${info.laps} ${info.laps === 1 ? 'LAP' : 'LAPS'}</div>`;
    const card = h('div', 'ri-card'); card.style.setProperty('--c', me.color);
    const spec: StageSpec = { pilot: pilotOf(me.id), ship: me.ship, color: me.color, livery: me.livery ? me.color : undefined,
      finale: track.theme === 'veilHeart' ? { color: me.color, number: raceNumber(me.id) } : undefined, look: lookOf(me), marks: me.marks };
    const who = me.id === 'you' ? `<b>${me.nick}</b><span>You · ${me.role}</span>` : `<b>${me.name}</b><span>"${me.nick}" · ${me.role}</span>`;
    card.innerHTML = `${stageHtml(sc, spec, 'ri-stage', 480, 300, true)}
      <div class="who">${who}</div>
      <div class="ship">${me.shipName}<i>${me.shipClass}</i></div>
      <div class="ab"><b>${me.abilityName}</b> ${me.abilityText}</div>
      <div class="pk"><b>${me.perkName}</b> ${me.perkText}</div>`;
    this.el.append(strap, card);
    if (mission) {
      const radio = h('div', 'ri-radio');
      radio.innerHTML = `<div class="mn">${mission.name}</div>${speakerCard(mission.speaker, mission.brief, 'small')}
        ${info.goals?.length ? `<ul>${info.goals.map(g => `<li>${g}</li>`).join('')}</ul>` : ''}`;
      this.el.append(radio);
    }
    const skip = h('div', 'ri-skip', 'SKIP <b>ENTER</b> / <b>TAP</b>');
    this.el.append(skip);
    this.el.addEventListener('pointerdown', e => { e.preventDefault(); onSkip(); });
    this.stage = card.querySelector('.stage');
    // the live 3D stage, sized once the card is on screen; the still shows until then (and on Low quality)
    requestAnimationFrame(() => { if (this.el.isConnected && this.stage) this.sc?.attach(this.stage, spec); });
  }

  /** show the part of the overlay for `t` seconds in (the camera does the rest) */
  update(t: number, dt: number) {
    const p = t < INTRO.pan ? 0 : t < INTRO.pan + INTRO.orbit ? 1 : 2;
    if (p !== this.phase) { this.phase = p; this.el.dataset.phase = String(p); }
    if (p === 1) this.sc?.update(dt);
  }

  remove() {
    if (this.stage) this.sc?.attach(null);
    this.el.remove();
  }
}
