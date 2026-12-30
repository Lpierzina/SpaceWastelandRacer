import { describe, expect, it } from 'vitest';
import { Track, TRACTOR, gustScale } from '../src/game/track';
import { TRACK05 } from '../src/data/track05';
import { Race, idleControls } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';
import { circuitById, missionById, missionsIn } from '../src/data/campaign';
import { anyRacer } from '../src/data/rivals';
import { SHIPS, shipDef } from '../src/data/ships';
import { buyShip, shipState } from '../src/game/campaign';
import { PHANTOM_V5_TRIAL, defaultSave, migrate } from '../src/core/save';

const track = new Track(TRACK05);
const R = TRACK05.radius;

/** a one-ship race parked at s, (x, y) at `time`, stepped once: how many hits did it take? */
function hitAt(s: number, x: number, y: number, time: number) {
  const race = new Race(track, 1); race.countdown = 0;
  const racer = RACERS.find(r => r.ship === 'scrap')!;
  const sh = race.addShip(racer, shipStats(racer), true);
  race.step(1 / 120, [idleControls()]);
  race.time = time;
  sh.progress = s - 0.5; sh.x = x; sh.y = y; sh.v = 0; sh.grace = 0;
  race.step(1 / 120, [idleControls()]);
  return sh.hits;
}

describe('Track 05: Corvane Station', () => {
  it('is a valid closed course with its sections, doors and tractors', () => {
    expect(track.length).toBeGreaterThan(9000);
    expect(track.gates.length).toBeGreaterThan(15);
    expect(track.sections.map(s => s.kind)).toEqual(['shards', 'doors', 'tractor', 'tunnel', 'gunDeck', 'ionRail']);
    expect(track.doors.length).toBeGreaterThanOrEqual(4);
    expect(track.tractors.length).toBeGreaterThanOrEqual(5);
    expect(track.pickups.filter(p => p.kind === 'blackBox').map(p => p.tag)).toEqual(['annex1', 'annex2', 'annex3']);
  });

  it('a blast door: the opening is clear, the closed side and the hub are solid, and it turns', () => {
    const d = track.doors[0];
    for (const t of [0, 1.3, 2.9]) {
      const a = Track.doorAngle(d, t);
      expect(hitAt(d.s, Math.cos(a) * 32, Math.sin(a) * 32, t)).toBe(0);           // through the opening
      expect(hitAt(d.s, -Math.cos(a) * 40, -Math.sin(a) * 40, t)).toBeGreaterThan(0); // the far side is closed
      expect(hitAt(d.s, 0, 0, t)).toBeGreaterThan(0);                                // the hub
    }
    // a second later the opening has moved on: where it was is no longer safe for long
    const a0 = Track.doorAngle(d, 0), a3 = Track.doorAngle(d, 3);
    expect(Math.abs(a3 - a0)).toBeGreaterThan(1.2);
  });

  it('tractors pull toward their wall while locked on, and only then', () => {
    const t = track.tractors[0];
    let on = -1, off = -1;
    for (let time = 0; time < 10 && (on < 0 || off < 0); time += 0.05) {
      const st = Track.pulseState(t.pulse, time);
      if (st.on && on < 0 && st.u > 0.3) on = time; if (!st.on && st.charge === 0 && off < 0) off = time;
    }
    const [px, py] = track.pull(t.s, 0, 0, on);
    expect(Math.hypot(px, py)).toBeGreaterThan(TRACTOR.pull * 0.8);
    expect(px * Math.cos(t.angle) + py * Math.sin(t.angle)).toBeGreaterThan(0); // toward the emitter's wall
    expect(track.pull(t.s, 0, 0, off)).toEqual([0, 0]);
    expect(track.pull(track.sections[0].s0 + 30, 0, 0, on)).toEqual([0, 0]);
    expect(gustScale(10)).toBeLessThan(gustScale(3)); // heavy hulls are dragged less
    void R;
  });

  it('a full AI race finishes through the doors and the tractor field', () => {
    const race = new Race(track, 2);
    const pilots = RACERS.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 51 + i));
    race.countdown = 0.01;
    for (let i = 0; i < 120 * 200 && race.phase !== 'done'; i++) { race.step(1 / 120, pilots.map(p => p.update(race, 1 / 120))); race.drainEvents(); }
    expect(race.phase).toBe('done');
    for (const sh of race.ships) {
      expect(sh.finished).toBe(true);
      expect(sh.sectionHits.doors ?? 0).toBeLessThan(8);
      console.log(sh.racer.id, sh.lapTimes.map(t => t.toFixed(1)).join(' '), 'hits', sh.hits, 'doors', sh.sectionHits.doors ?? 0, 'tractor', sh.sectionHits.tractor ?? 0, 'missed', sh.missedGates);
    }
  });
});

describe('Circuit 5: Corvane Station', () => {
  it('is built on Track 05, and half its grid or more flies the Pink Phantom', () => {
    const c = circuitById('c5')!;
    expect(c.track).toBe('track05');
    const hulls = c.field!.map(id => anyRacer(id)!.ship);
    expect(hulls.filter(h => h === 'phantom').length * 2).toBeGreaterThanOrEqual(hulls.length);
  });
  it('the Phantom trial is a loaner win at Corvane, and she costs more than anything else', () => {
    const d = shipDef('phantom'), trial = missionById(d.trial)!;
    expect(trial.circuit).toBe('c5'); expect(trial.loaner).toBe(true); expect(trial.ship).toBe('phantom');
    expect(trial.goals).toContainEqual({ kind: 'place', max: 1 });
    expect(Math.max(...SHIPS.filter(s => s.kind !== 'phantom').map(s => s.price)) * 2).toBeLessThan(d.price);
    // what Corvane pays out on its own isn't enough: you'll have to race for the rest (Crowd Pleaser wants a Boost
    // Junky of your own, and buying her costs more than it pays)
    expect(shipDef('junky').price).toBeGreaterThan(missionById('c5-show')!.reward.credits);
    const c5Pay = missionsIn('c5').filter(m => m.id !== 'c5-show').reduce((a, m) => a + m.reward.credits, 0);
    expect(c5Pay).toBeLessThan(d.price);
    let s = defaultSave();
    expect(shipState(s, 'phantom')).toBe('locked');
    s = { ...s, campaign: { ...s.campaign, done: [...s.campaign.done, 'c5-phantom'] }, credits: d.price - 1 };
    expect(shipState(s, 'phantom')).toBe('forSale');
    expect(buyShip(s, 'phantom').ok).toBe(false);
    expect(buyShip({ ...s, credits: d.price }, 'phantom').ok).toBe(true);
  });
  it('a v5 pilot who passed the old Jadeheart trial can still buy her, at the new price; the new c3 mission is something else', () => {
    const m = migrate({ version: 5, campaign: { done: ['c3-phantom'] } });
    expect(m.campaign.done).toContain(PHANTOM_V5_TRIAL);
    expect(shipState(m, 'phantom')).toBe('forSale');
    expect(shipState(migrate({ version: 6, campaign: { done: ['c3-phantom'] } }), 'phantom')).toBe('locked');
    expect(missionById('c3-phantom')!.ship).toBeUndefined();
  });
});
