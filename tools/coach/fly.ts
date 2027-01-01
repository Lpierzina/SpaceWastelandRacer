import { Coach, HANDS, SHARP, STEADY, WIDE, type CoachStyle } from '../../src/game/coach';
import { Race, type Controls, type Ship } from '../../src/game/race';
import { Track } from '../../src/game/track';
import { shipStats } from '../../src/game/stats';
import { inHull } from '../../src/game/campaign';
import { QUICK_RACERS } from '../../src/data/racers';
import { TRACKS } from '../../src/data/tracks';
export { TRACKS, QUICK_RACERS };
import { rng } from '../../src/core/rng';

/*
 * Flies the coach's line alone round a track, in the real race rules, as a person would hold it: the aim wanders by up to
 * `off` units and the hands are `lag` s behind. tools/coach/plans.mjs runs it some thousands of times for src/data/coachPlans.ts.
 */
export const PERSON = { off: 5, lag: 0.1 };
/** marks a lap is timed at, and stretches of a lap things are counted in */
export const MARKS = 12, BINS = 24;

/** what is left out of a flight, to see what it is worth */
export type Without = 'pods' | 'near' | 'ability' | 'lanes' | 'line' | 'reserves' | 'spins' | 'patience';

class Hand extends Coach {
  protected override hands = { ...HANDS, gain: 3, look: 0.3, hold: 3, swing: 1 };
  private r: () => number; private t = 0; private at = [0, 0]; private to = [0, 0]; private late: Controls[] = []; private tap = 0;
  constructor(ship: Ship, style: CoachStyle, seed: number, private without?: Without) { super(ship, style); this.r = rng(seed * 7919 + 13); }
  override update(race: Race, dt: number): Controls {
    this.t -= dt;
    if (this.t <= 0) { this.t = 0.35 + this.r() * 0.5; const a = this.r() * Math.PI * 2, d = Math.sqrt(this.r()) * PERSON.off; this.to = [Math.cos(a) * d, Math.sin(a) * d]; }
    const k = 1 - Math.exp(-dt / 0.15); for (const i of [0, 1]) this.at[i] += (this.to[i] - this.at[i]) * k;
    this.shake = [this.at[0], this.at[1]];
    const c = super.update(race, dt), sh = this.ship;
    // no patience: a tap of boost whenever there is enough for one
    if (this.without === 'patience') { this.tap -= dt; if (this.tap < -0.5 && sh.boost > 0.15) this.tap = 0.4; c.boost = this.tap > 0; }
    this.late.push(c); return this.late.length > Math.round(PERSON.lag * 120) ? this.late.shift()! : c;
  }
  protected override fire(race: Race) { return this.without !== 'ability' && super.fire(race); }
  protected override spare(race: Race) { return this.without === 'reserves' ? false : this.without === 'spins' ? this.ship.boost < 0.3 && this.ship.reserve > 0.005 : super.spare(race); }
}

const tracks = new Map<string, Track>();
export function trackOf(id: string) { let t = tracks.get(id); if (!t) tracks.set(id, t = new Track(TRACKS.find(d => d.id === id)!)); return t; }

export interface Flight {
  time: number; best: number; hits: number; crashes: number; missed: number; near: number; uses: number; spins: number; reserve: number;
  /** salvage carried at the end of each lap, and the times at the marks (the whole race long) */
  pods: number[]; marks: number[];
  /** where the knocks, hard crashes, near misses and ability uses were: how many in each stretch of the lap */
  at: Record<'hit' | 'crash' | 'near' | 'use', number[]>;
  /** boosts started, and the share of the race boosted */
  boosts: number; boosted: number;
}

const bins = () => new Array<number>(BINS).fill(0);
/** one race alone. `seed` 0: the coach itself, as sharp as it gets */
export function fly(track: string, racer: string, style: Partial<CoachStyle>, seed: number, without?: Without, pace = 1): Flight {
  const tr = trackOf(track), r0 = QUICK_RACERS.find(r => r.id === racer)!, r = tr.def.hull ? inHull(r0, tr.def.hull) : r0, st = shipStats(r);
  const race = new Race(tr), sh = race.addShip(r, { ...st, maxSpeed: st.maxSpeed * pace, accel: st.accel * pace }, true), DT = 1 / 120;
  race.countdown = 0; sh.x = 0;
  const off: Partial<CoachStyle> = without === 'pods' ? { pod: 0 } : without === 'near' ? WIDE : without === 'lanes' ? { lanes: false } : without === 'line' ? { line: 0 } : {};
  const pilot = seed ? new Hand(sh, { ...STEADY, ...style, ...off }, seed, without) : new Coach(sh, { ...SHARP, ...style, ...off });
  const f: Flight = { time: 0, best: 0, hits: 0, crashes: 0, missed: 0, near: 0, uses: 0, spins: 0, reserve: 0, pods: [], marks: [], at: { hit: bins(), crash: bins(), near: bins(), use: bins() }, boosts: 0, boosted: 0 };
  let was = false;
  while (!sh.finished && race.time < 600) {
    race.step(DT, [pilot.update(race, DT)]);
    while (f.marks.length < race.laps * MARKS && sh.progress >= (f.marks.length + 1) * tr.length / MARKS) f.marks.push(race.time);
    if (sh.boosting && !sh.onReserves) { f.boosted += DT; if (!was) f.boosts++; } was = sh.boosting && !sh.onReserves;
    const bin = Math.floor(tr.wrap(sh.progress) / tr.length * BINS) % BINS;
    for (const e of race.drainEvents()) {
      if (e.type === 'hit' && !e.smashed) { f.at.hit[bin]++; if (!e.scrape) { f.crashes++; f.at.crash[bin]++; } }
      if (e.type === 'nearMiss') f.at.near[bin]++;
      if (e.type === 'ability') f.at.use[bin]++;
      if (e.type === 'lap') f.pods.push(sh.podStack);
    }
  }
  return { ...f, boosted: f.boosted / race.time, time: sh.totalTime || race.time, best: Math.min(...sh.lapTimes), hits: sh.hits, missed: sh.missedGates, near: sh.nearMisses, uses: sh.abilityUses, spins: sh.tricks, reserve: sh.reserve };
}
