import { describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACK03 } from '../src/data/track03';
import { TRACKS } from '../src/data/tracks';
import { Race, idleControls } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';

const track = new Track(TRACK03);

describe('Track 03: Jadeheart Siege', () => {
  it('is a valid closed course with its sections, Crossfire beams and distress beacons', () => {
    expect(track.length).toBeGreaterThan(9000);
    expect(track.gates.length).toBeGreaterThan(15);
    expect(track.sections.map(s => s.kind)).toEqual(['shards', 'crossfire', 'veil', 'tunnel', 'ionRail']);
    for (let i = 1; i < track.sections.length; i++) expect(track.sections[i].s0).toBeGreaterThan(track.sections[i - 1].s1);
    const cf = track.sections[1];
    expect(track.beams.length).toBeGreaterThanOrEqual(6);
    for (const b of track.beams) expect(b.s > cf.s0 && b.s < cf.s1).toBe(true);
    expect(track.pickups.filter(p => p.kind === 'blackBox').map(p => p.tag)).toEqual(['sos1', 'sos2', 'sos3']);
    for (const o of track.obstacles) expect(Math.hypot(o.x, o.y)).toBeLessThanOrEqual(TRACK03.radius);
  });

  it('beams charge before they fire and are on for only part of each cycle', () => {
    for (const b of track.beams) {
      const { period, on, warn } = b.pulse;
      expect(on / period).toBeLessThan(0.55);
      expect(period - on).toBeGreaterThan(warn + 0.3); // a clear gap, then a visible charge-up
      let sawCharge = false, sawOn = false;
      for (let t = 0; t < period; t += 0.02) { const st = Track.pulseState(b.pulse, t); if (st.on) sawOn = true; if (st.charge > 0) { sawCharge = true; expect(st.on).toBe(false); } }
      expect(sawOn && sawCharge).toBe(true);
    }
  });

  it('a beam only hurts while it is firing', () => {
    const b = track.beams[0];
    const hitAt = (time: number) => {
      const race = new Race(track, 1); race.countdown = 0;
      const sh = race.addShip(RACERS[0], shipStats(RACERS[0]), true);
      race.step(1 / 120, [idleControls()]); // countdown over: racing
      race.time = time;
      sh.progress = b.s - 0.5; sh.x = -Math.sin(b.angle) * b.c; sh.y = Math.cos(b.angle) * b.c; sh.v = 0;
      race.step(1 / 120, [idleControls()]);
      return sh.hits;
    };
    let tOn = 0, tOff = 0;
    for (let t = 10; t < 20; t += 0.01) { const st = Track.pulseState(b.pulse, t); if (st.u > 0.2 && st.u < 0.4) tOn = t; if (!st.on && st.charge === 0) tOff = t; }
    expect(hitAt(tOn)).toBe(1);
    expect(hitAt(tOff)).toBe(0);
  });

  it('a full AI race finishes, with racers through the Crossfire', () => {
    const race = new Race(track, 2);
    const pilots = RACERS.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 31 + i));
    race.countdown = 0.01;
    for (let i = 0; i < 120 * 200 && race.phase !== 'done'; i++) {
      race.step(1 / 120, pilots.map(p => p.update(race, 1 / 120)));
      race.drainEvents();
    }
    expect(race.phase).toBe('done');
    for (const sh of race.ships) {
      expect(sh.finished).toBe(true);
      console.log(sh.racer.id, sh.lapTimes.map(t => t.toFixed(1)).join(' '), 'hits', sh.hits, 'crossfire hits', sh.crossfireHits, 'missed', sh.missedGates);
    }
  });

  it('is registered', () => { expect(TRACKS.map(t => t.id)).toEqual(['track01', 'track02', 'track03']); });
});
