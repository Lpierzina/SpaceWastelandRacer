import { describe, expect, it } from 'vitest';
import { QUICK_RACERS, racerById } from '../src/data/racers';
import { TRACKS } from '../src/data/tracks';
import { COACH_COST, coachPlan, planAt, slower } from '../src/data/coachPlans';
import { COACH_LINES, debrief, flightPlan, targets } from '../src/data/coachTips';
import { inHull } from '../src/game/campaign';
import { AiPilot } from '../src/game/ai';
import { idleControls, Race, type Controls } from '../src/game/race';
import { shipStats } from '../src/game/stats';
import { LINE, Trainer } from '../src/game/trainer';
import { defaultSave, migrate, RACE_SPEEDS } from '../src/core/save';
import { fly, trackOf } from '../tools/coach/fly';

const PAIRS = TRACKS.flatMap(t => QUICK_RACERS.map(r => [t, t.hull ? inHull(r, t.hull) : r] as const)), DT = 1 / 120;
const solo = (track: string, racer: string) => { const tr = trackOf(track), r0 = racerById(racer), r = tr.def.hull ? inHull(r0, tr.def.hull) : r0, race = new Race(tr), ship = race.addShip(r, shipStats(r), true); race.countdown = 0; ship.x = 0; return { tr, r, race, ship, plan: coachPlan(track, racer)! }; };

describe('the coach', () => {
  it('flies far quicker than the AI rivals do, and clean', () => {
    for (const [track, racer] of [['track01', 'vex'], ['track06', 'grokk']]) {
      const f = fly(track, racer, {}, 0), { race, ship } = solo(track, racer), ai = new AiPilot(ship, 101);
      while (!ship.finished && race.time < 300) { race.step(DT, [ai.update(race, DT)]); race.drainEvents(); }
      expect(f.time).toBeLessThan(ship.totalTime * 0.88); expect(f.crashes).toBeLessThanOrEqual(1);
    }
  });
  it('still takes the time its plans say, in a person\'s hands (if not: node tools/coach/plans.mjs)', () => {
    for (const [track, racer] of [['track01', 'bomber'], ['track04', 'grokk'], ['track06', 'vex']]) {
      const p = coachPlan(track, racer)!, routes = p.forks.map(f => f.indexOf(0)), best = Math.min(...[1, 2, 3, 4].map(s => fly(track, racer, { routes }, s).time));
      expect(Math.abs(best / p.time - 1), `${track} ${racer}: ${best} s, and the plan says ${p.time}`).toBeLessThan(0.1);
    }
  });
});

describe('the plans', () => {
  it('there is one for every track and racer of a Time Trial, and it adds up', () => {
    for (const [t, r] of PAIRS) {
      const p = coachPlan(t.id, r.id)!, at = `${t.id} ${r.id}`; expect(p, at).toBeTruthy();
      expect(p.first, at).toHaveLength(p.perLap); expect(p.later, at).toHaveLength(p.perLap);
      for (const m of [p.first, p.later]) m.forEach((x, i) => expect(x, at).toBeGreaterThan(i ? m[i - 1] : 0));
      expect(planAt(p, 3), at).toBeCloseTo(p.time, 0); expect(p.lap, at).toBeLessThanOrEqual(p.time / 3);
      const tr = trackOf(t.id); expect(p.forks, at).toHaveLength(tr.forks.length);
      p.forks.forEach((f, i) => { expect(f, at).toHaveLength(tr.forks[i].routes.length); expect(f.filter(x => x === 0), at).toHaveLength(1); });
    }
    for (const c of Object.values(COACH_COST)) expect(c).toBeGreaterThan(0);
  });
  it('the time at any point of the race only grows, and a slower race speed stretches it', () => {
    const p = coachPlan('track05', 'nyla')!; let was = 0;
    for (let x = 0.01; x <= 3; x += 0.01) { const t = planAt(p, x); expect(t).toBeGreaterThan(was); expect(t - was).toBeLessThan(1.5); was = t; }
    for (const s of RACE_SPEEDS) expect(slower(s.value)).toBeGreaterThanOrEqual(1);
    expect(slower(0.8)).toBeGreaterThan(slower(0.9)); expect(targets(p, 0.8).time).toBeCloseTo(p.time * slower(0.8));
  });
});

describe('the flight plan', () => {
  it('has a handful of tips for every track and ship, the most worthwhile first, and nothing broken in them', () => {
    for (const [t, r] of PAIRS) {
      const tips = flightPlan(trackOf(t.id), r, coachPlan(t.id, r.id)!), at = `${t.id} ${r.id}`;
      expect(tips.length, at).toBeGreaterThanOrEqual(3); expect(tips.length, at).toBeLessThanOrEqual(8);
      for (const x of tips) { expect(`${x.title} ${x.text}`, at).not.toMatch(/undefined|NaN|null|\b(\w+) \1\b/i); expect(x.text.length, at).toBeLessThan(260); }
      const s = tips.filter(x => x.saves > 0 && x.id !== 'route').map(x => x.saves); expect(s, at).toEqual([...s].sort((a, b) => b - a));
      for (const f of trackOf(t.id).forks) expect(tips.some(x => x.id === 'route' && x.title.startsWith(f.name.toUpperCase())), `${at} ${f.name}`).toBe(true);
      expect(COACH_LINES[r.id], at).toBeTruthy();
    }
  });
  it('differs with the ship and with the track', () => {
    const say = (t: string, r: string) => flightPlan(trackOf(t), racerById(r), coachPlan(t, r)!).map(x => x.title + x.text + x.saves).join();
    expect(new Set(QUICK_RACERS.map(r => say('track01', r.id))).size).toBe(QUICK_RACERS.length);
    expect(new Set(TRACKS.filter(t => !t.hull).map(t => say(t.id, 'vex'))).size).toBe(TRACKS.length - 1);
  });
  it('doesn\'t send anyone to an ability that does nothing alone', () => {
    const tips = flightPlan(trackOf('track01'), racerById('vex'), coachPlan('track01', 'vex')!);
    expect(tips.some(x => x.id === 'ability')).toBe(false); expect(tips.some(x => x.id === 'ability0')).toBe(true);
  });
});

/** a whole race with the trainer watching; `pilot`: who flies it */
function train(track: string, racer: string, pilot: (t: Trainer, race: Race) => Controls, each?: (t: Trainer, race: Race) => void) {
  const { tr, race, ship, plan } = solo(track, racer), t = new Trainer(ship, plan); let n = 0;
  while (!ship.finished && race.time < 400) { race.step(DT, [pilot(t, race)]); t.note(race.drainEvents(), race); if (++n % 2 === 0) { t.frame(race, DT * 2); each?.(t, race); } }
  return { tr, race, ship, t };
}

describe('training in flight', () => {
  it('a pilot who does as it says is about as quick as the coach, and the debrief has little to add', () => {
    const cues = new Set<string>(), { tr, ship, t } = train('track06', 'vex', (x, race) => x.update(race, DT), x => { if (x.cue) cues.add(x.cue.kind); });
    expect(t.laps).toHaveLength(3); expect(t.marks).toHaveLength(3 * t.plan.perLap);
    const d = debrief(t, tr, ship.totalTime);
    expect(d.gap).toBeLessThan(3); expect(d.lost.reduce((a, x) => a + x.cost, 0)).toBeLessThan(12); expect(d.good.length).toBeGreaterThan(0);
    for (const l of t.laps) expect(l.routes).toHaveLength(tr.forks.length);
    for (const k of ['route', 'spin', 'ability']) expect([...cues], k).toContain(k);
  });
  it('a plain pilot hears what to do, and where the time went', () => {
    let ai: AiPilot | null = null; const cues = new Set<string>();
    const { tr, ship, t } = train('track01', 'bomber', (x, race) => { const c = (ai ??= new AiPilot(x.ship, 101)).update(race, DT); return { ...c, boost: false, perk: false, reserve: false }; }, x => { if (x.cue) cues.add(x.cue.kind); });
    for (const k of ['boost', 'ability', 'spin', 'home']) expect([...cues], k).toContain(k);
    const d = debrief(t, tr, ship.totalTime);
    expect(d.gap).toBeGreaterThan(5); expect(d.line).toBe(COACH_LINES.bomber.off); expect(d.lost.length).toBeGreaterThanOrEqual(3);
    expect(d.lost.map(x => x.title).join()).toMatch(/BOOST MORE/); for (const x of d.lost) { expect(x.cost).toBeGreaterThan(0); expect(x.title + x.text).not.toMatch(/undefined|NaN/); }
    expect(JSON.stringify(d.rows)).not.toMatch(/undefined|NaN|null/);
  });
  it('only watches: the race is the same with or without it', () => {
    const run = (watch: boolean) => { const { race, ship, plan } = solo('track07', 'k7'), ai = new AiPilot(ship, 7), t = new Trainer(ship, plan); for (let i = 0; i < 2400; i++) { race.step(DT, [ai.update(race, DT)]); const e = race.drainEvents(); if (watch) { t.note(e, race); if (i % 2) t.frame(race, DT * 2); } } return [ship.progress, ship.x, ship.y, ship.boost, ship.v]; };
    expect(run(true)).toEqual(run(false));
  });
  it('the line starts ahead of the ship, stays put on the track, and keeps inside the tube', () => {
    let seen = 0;
    train('track02', 'junky', (x, race) => x.update(race, DT), (t, race) => {
      if (race.time > 30 || race.time < 1) return;
      for (const q of t.spots) { expect(q.s % LINE.step).toBe(0); if (q.a < 0.3) continue; seen++; expect(q.s).toBeGreaterThan(t.ship.progress - 1); expect(Math.hypot(q.x, q.y)).toBeLessThan(trackOf('track02').def.radius); }
    });
    expect(seen).toBeGreaterThan(10000);
  });
  it('the line is there from the grid on, which is behind the start line', () => {
    const { race, ship, plan } = solo('track01', 'vex'), t = new Trainer(ship, plan); race.countdown = 3; ship.progress = -60;
    for (let i = 0; i < 120; i++) { race.step(DT, [idleControls()]); t.note(race.drainEvents(), race); t.frame(race, DT); }
    expect(ship.progress).toBeLessThan(0); expect(t.spots.filter(q => q.a > 0.9).length).toBeGreaterThan(10); expect(t.cue).toBeNull(); expect(t.gap(race)).toBeNull();
  });
  it('hidden, it takes its notes and works out nothing', () => {
    const { race, ship, plan } = solo('track01', 'vex'), ai = new AiPilot(ship, 3), t = new Trainer(ship, plan);
    for (let i = 0; i < 1200; i++) { race.step(DT, [ai.update(race, DT)]); t.note(race.drainEvents(), race); t.frame(race, DT, false); }
    expect(t.cue).toBeNull(); expect(t.path).toHaveLength(0); expect(t.marks.length).toBeGreaterThan(2); expect(t.spots.every(q => q.a === 0)).toBe(true);
  });
});

it('training is off until it is asked for, in new saves and old', () => {
  expect(defaultSave().settings.training).toBe(false);
  const old = JSON.parse(JSON.stringify(defaultSave())); delete old.settings.training; expect(migrate(old).settings.training).toBe(false);
  old.settings.training = 'yes'; expect(migrate(old).settings.training).toBe(false); old.settings.training = true; expect(migrate(old).settings.training).toBe(true);
});
