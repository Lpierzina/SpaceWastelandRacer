import { Coach, STEADY, WIDE } from './coach';
import { FLIGHT, type Race, type RaceEvent, type Ship } from './race';
import { Track } from './track';
import { planAt, wide, type CoachPlan } from '../data/coachPlans';

/**
 * Time Trial training, in flight (Quick Race › Time Trial training). It never touches the controls: it draws the coach's line
 * ahead from wherever the ship is, says when to do what (one cue at a time), keeps the gap to the coach's time, and notes
 * down what the debrief needs (data/coachTips.ts).
 */
export type CueKind = 'route' | 'spin' | 'ability' | 'home' | 'boost';
export interface Cue {
  kind: CueKind;
  /** the control to press, if that is what it asks for */
  key?: 'boost' | 'reserve' | 'ability';
  /** the fork ahead: the way to take, and whether the ship is lined up for it */
  route?: { name: string; angle: number; saves: number; there: boolean };
}

/** a spot of the line, every `step` units of track */
export interface Spot { s: number; x: number; y: number; /** 0 to 1: how much of it shows */ a: number }
export const LINE = { step: 15, spots: 60, near: 34, ease: 9 };
/** how often the line is worked out (s), how much of a frame that may take (ms), and how long a cue stays at least (s) */
const PACE = { every: 0.18, slice: 0.8, hold: 0.7, fork: 3.2 };

/** what one lap was like */
export interface LapNotes { time: number; pods: number; near: number; missed: number; hits: number; crashes: number; uses: number; spins: number; routes: number[] }
const blank = (): LapNotes => ({ time: 0, pods: 0, near: 0, missed: 0, hits: 0, crashes: 0, uses: 0, spins: 0, routes: [] });

export class Trainer extends Coach {
  readonly laps: LapNotes[] = [];
  /** when the ship passed each mark (a twelfth of a lap each), s */
  readonly marks: number[] = [];
  /** boosts let go of with a good deal left in the bar, and all of them */
  tapped = 0; boosts = 0;
  /** seconds with the boost on (the Reserves not counted) */
  boosted = 0;
  /** seconds spent on the Ghost Line, and flying */
  online = 0; flown = 0;
  /** what to do now, if anything */
  cue: Cue | null = null;
  private now = blank(); private job: Generator<void, void, void> | null = null; private next = 0; private since = 0; private ready = 0; private boosting = false;
  private readonly slots: Spot[] = Array.from({ length: LINE.spots }, () => ({ s: -1, x: 0, y: 0, a: 0 }));

  /** `plan`: what the coach found out about this track in this ship; `pace`: the race speed setting */
  constructor(ship: Ship, readonly plan: CoachPlan, readonly pace = 1) { super(ship, { ...STEADY, ...(wide(plan) ? WIDE : {}), lanes: (plan.worth.lanes ?? 0) > 0, routes: plan.forks.map(f => f.indexOf(0)) }); }

  /** the events of a step of the race */
  note(events: readonly RaceEvent[], race: Race) {
    const sh = this.ship, n = this.now;
    for (const e of events) {
      if (!('ship' in e) || e.ship !== sh) continue;
      switch (e.type) {
        case 'nearMiss': n.near++; break;
        case 'missGate': n.missed++; break;
        case 'hit': if (!e.smashed) { n.hits++; if (!e.scrape) n.crashes++; } break;
        case 'ability': n.uses++; break;
        case 'trick': n.spins++; break;
        case 'lap': n.time = e.time; n.pods = sh.podStack; this.laps.push(n); this.now = blank(); break;
      }
    }
    const len = race.track.length / this.plan.perLap;
    while (this.marks.length < race.laps * this.plan.perLap && sh.progress >= (this.marks.length + 1) * len) this.marks.push(race.time);
    if (sh.route && race.phase === 'racing') { const f = race.track.forkAt(sh.progress); if (f) n.routes[f.id] = sh.route.index; }
  }

  /** once a frame: the line and the cue, if they are on show */
  frame(race: Race, dt: number, show = true) {
    const sh = this.ship, flying = race.phase !== 'done' && !sh.finished && sh.respawn <= 0;
    if (flying && race.phase === 'racing') {
      this.flown += dt; if (sh.onLine) this.online += dt;
      const on = sh.boosting && !sh.onReserves;
      if (on) { this.boosted += dt; if (!this.boosting) this.boosts++; }
      if (!on && this.boosting && !sh.onReserves && sh.jammed <= 0 && sh.boost > 0.3) this.tapped++;
      this.boosting = on;
    }
    if (!show) { this.job = null; this.cue = null; for (const q of this.slots) q.a = 0; return; }
    // the line is worked out a little a frame, so it never holds one up
    this.next -= dt;
    if (!flying) this.job = null;
    else if (!this.job && this.next <= 0) { this.job = this.working(race); this.next = PACE.every; }
    if (this.job) { const t = performance.now(); do if (this.job.next().done) { this.job = null; break; } while (performance.now() - t < PACE.slice); }
    this.lay(race, dt, flying);
    this.since += dt;
    const cue = flying ? this.say(race, dt) : null;
    if (cue?.kind !== this.cue?.kind) { if (this.cue && cue && this.since < PACE.hold && cue.kind !== 'spin' && this.still(race)) return; this.since = 0; }
    this.cue = cue;
  }

  /** the line's spots now: they stay put on the track, and move over when the line changes */
  get spots(): readonly Spot[] { return this.slots; }
  private lay(race: Race, dt: number, flying: boolean) {
    const at = this.ship.progress, k0 = Math.ceil((at + LINE.near * 0.4) / LINE.step), end = this.from + (this.path[this.path.length - 1]?.ds ?? 0), k = 1 - Math.exp(-dt * LINE.ease);
    for (let i = 0; i < LINE.spots; i++) {
      const s = (k0 + i) * LINE.step, q = this.slots[(((k0 + i) % LINE.spots) + LINE.spots) % LINE.spots] /* the grid is behind the start line */, p = flying && s > this.from && s <= end ? this.on(s - this.from) : null, fresh = q.s !== s;
      if (fresh) { q.s = s; q.a = 0; }
      if (p) { if (q.a < 0.02) { q.x = p[0]; q.y = p[1]; } else { q.x += (p[0] - q.x) * k; q.y += (p[1] - q.y) * k; } }
      const far = s - at, show = p ? Math.min(1, far / LINE.near) * Math.min(1, Math.max(0, (end - s) / 120)) : 0;
      q.a += (show - q.a) * k; if (!race.track.length) break;
    }
  }

  /** the cue on show still holds */
  private still(race: Race) {
    const sh = this.ship;
    switch (this.cue?.kind) { case 'spin': return sh.trickOpen(race.time); case 'ability': return sh.abilityReady; case 'boost': return !sh.boosting; case 'home': return !sh.onReserves; default: return false; }
  }

  /** the one thing worth saying now */
  private say(race: Race, dt: number): Cue | null {
    const sh = this.ship, tr = race.track; if (race.phase !== 'racing') return null;
    const fk = tr.forks.length ? tr.nextFork(sh.progress, Math.max(500, sh.v * PACE.fork)) : null;
    if (fk && fk.dist > 0) {
      const rt = this.route(fk.fork), cost = this.plan.forks[fk.fork.id] ?? [], next = Math.min(...cost.filter((_, i) => i !== rt.index));
      return { kind: 'route', route: { name: rt.name, angle: rt.mid, saves: Number.isFinite(next) ? next / race.laps : 0, there: Track.routeAt(fk.fork, sh.x, sh.y) === rt } };
    }
    if (sh.trickOpen(race.time) && !sh.onReserves) return { kind: 'spin', key: 'reserve' };
    const left = race.laps * tr.length - sh.progress;
    if (sh.reserve > 0.03 && left / Math.max(sh.v, 150) < sh.reserve * sh.st.boostSeconds / FLIGHT.boostBurn + 0.8) return sh.onReserves ? null : { kind: 'home', key: 'reserve' };
    if (this.fire(race)) return { kind: 'ability', key: 'ability' };
    this.ready = sh.boost >= this.style.boost && !sh.boosting && sh.jammed <= 0 ? this.ready + dt : 0;
    return this.ready > 0.35 ? { kind: 'boost', key: 'boost' } : null;
  }

  /** seconds behind the coach at this point of the race (ahead: below 0); null before there is anything to compare */
  gap(race: Race): number | null {
    const sh = this.ship; if (race.phase === 'countdown' || sh.progress < race.track.length / this.plan.perLap / 2) return null;
    return (sh.finished ? sh.totalTime : race.time) - planAt(this.plan, Math.min(race.laps, sh.progress / race.track.length), this.pace);
  }
}
