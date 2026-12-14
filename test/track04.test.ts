import { describe, expect, it } from 'vitest';
import { Track, gustScale } from '../src/game/track';
import { TRACK04 } from '../src/data/track04';
import { TRACKS } from '../src/data/tracks';
import { Race, idleControls } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';

const track = new Track(TRACK04);
const R = TRACK04.radius;

/** a one-ship race parked at s, (x, y) at `time`, stepped once: how many hits did it take? */
function hitAt(s: number, x: number, y: number, time: number, ram = false) {
  const race = new Race(track, 1); race.countdown = 0;
  const racer = RACERS.find(r => r.ability === 'ramCharge')!;
  const sh = race.addShip(racer, shipStats(racer), true);
  race.step(1 / 120, [idleControls()]);
  race.time = time;
  sh.progress = s - 0.5; sh.x = x; sh.y = y; sh.v = 0;
  if (ram) { sh.abilityT = 2; }
  race.step(1 / 120, [idleControls()]);
  return { hits: sh.hits, crusherHits: sh.crusherHits };
}

describe('Track 04: Ashfall Belt', () => {
  it('is a valid closed course with its sections, crushers, conveyors and core crates', () => {
    expect(track.length).toBeGreaterThan(9000);
    expect(track.gates.length).toBeGreaterThan(15);
    expect(track.sections.map(s => s.kind)).toEqual(['shards', 'tunnel', 'crusher', 'storm', 'ionRail', 'reactor']);
    for (let i = 1; i < track.sections.length; i++) expect(track.sections[i].s0).toBeGreaterThan(track.sections[i - 1].s1);
    const cr = track.sections[2], ore = track.sections[1];
    expect(track.crushers.length).toBeGreaterThanOrEqual(4);
    for (const c of track.crushers) expect(c.s > cr.s0 && c.s < cr.s1).toBe(true);
    expect(track.conveyors.length).toBeGreaterThanOrEqual(8);
    for (const b of track.conveyors) expect(b.s > ore.s0 && b.s < ore.s1).toBe(true);
    expect(track.pickups.filter(p => p.kind === 'blackBox').map(p => p.tag)).toEqual(['core1', 'core2', 'core3']);
    for (const o of track.obstacles) if (!o.hidden && !o.belt) expect(Math.hypot(o.x, o.y)).toBeLessThanOrEqual(R);
    // the tailings are mostly small ore a Ram Plow can eat
    const tail = track.obstacles.filter(o => !o.hidden && o.s > track.sections[0].s0 && o.s < track.sections[0].s1);
    expect(tail.filter(o => o.small).length / tail.length).toBeGreaterThan(0.75);
  });

  it('ore buckets ride their conveyor line from wall to wall', () => {
    const buckets = track.obstacles.filter(o => o.belt);
    expect(buckets.length).toBe(track.conveyors.length * 3);
    for (const o of buckets.slice(0, 6)) {
      const b = o.belt!, n = [-Math.sin(b.angle), Math.cos(b.angle)];
      const seen: number[] = [];
      for (let t = 0; t < 20; t += 0.25) {
        const [x, y] = track.obstaclePos(o, t);
        expect(x * n[0] + y * n[1]).toBeCloseTo(b.c, 5); // always on its line
        seen.push(x * Math.cos(b.angle) + y * Math.sin(b.angle));
      }
      expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(b.halfLen); // and really moves across the tube
    }
  });

  it('crusher jaws shut on a slot: solid only while shut, the slot stays clear, a Ram Charge bursts through', () => {
    for (const c of track.crushers) {
      const { period, on, warn } = c.pulse;
      expect(on / period).toBeLessThan(0.45);
      expect(period - on).toBeGreaterThan(warn + 0.5);
    }
    const c = track.crushers[0], nx = -Math.sin(c.angle), ny = Math.cos(c.angle), dx = Math.cos(c.angle), dy = Math.sin(c.angle);
    let tShut = 0, tOpen = 0;
    for (let t = 10; t < 20; t += 0.01) { const st = Track.pulseState(c.pulse, t); if (st.u > 0.3 && st.u < 0.5) tShut = t; if (!st.on && st.charge === 0) tOpen = t; }
    const jaw = (w: number, t: number) => [nx * w + dx * t, ny * w + dy * t] as const;
    for (const w of [c.c + 30, c.c - 30]) for (const t of [-20, 0, 20]) {
      const [x, y] = jaw(w, t); if (Math.hypot(x, y) > R - 8) continue;
      expect(hitAt(c.s, x, y, tShut).crusherHits).toBe(1);
      expect(hitAt(c.s, x, y, tOpen).hits).toBe(0);
      expect(hitAt(c.s, x, y, tShut, true).hits).toBe(0); // shields up
    }
    for (const off of [-6, 0, 6]) { const [x, y] = jaw(c.c + off, 0); expect(hitAt(c.s, x, y, tShut).hits).toBe(0); } // the slot
  });

  it('the Ash Storm pushes ships sideways, heavy hulls least', () => {
    const storm = track.sections[3], mid = (storm.s0 + storm.s1) / 2;
    expect(track.gust(track.sections[0].s0 + 50, 3)).toEqual([0, 0]);
    let peak = 0;
    for (let t = 0; t < 30; t += 0.5) peak = Math.max(peak, Math.hypot(...track.gust(mid, t)));
    expect(peak).toBeGreaterThan(80);
    const armor = (id: string) => shipStats(RACERS.find(r => r.ship === id)!).stats.armor;
    expect(gustScale(armor('hauler'))).toBeLessThan(gustScale(armor('phantom')) * 0.8);
  });

  it('a full AI race finishes through the crushers and the storm', () => {
    const race = new Race(track, 2);
    const pilots = RACERS.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 41 + i));
    race.countdown = 0.01;
    for (let i = 0; i < 120 * 200 && race.phase !== 'done'; i++) {
      race.step(1 / 120, pilots.map(p => p.update(race, 1 / 120)));
      race.drainEvents();
    }
    expect(race.phase).toBe('done');
    for (const sh of race.ships) {
      expect(sh.finished).toBe(true);
      expect(sh.crusherHits).toBeLessThan(6);
      console.log(sh.racer.id, sh.lapTimes.map(t => t.toFixed(1)).join(' '), 'hits', sh.hits, 'crusher', sh.crusherHits, 'storm', sh.stormHits, 'ore', sh.sectionHits.tunnel ?? 0, 'missed', sh.missedGates);
    }
  });

  it('is registered', () => { expect(TRACKS.map(t => t.id)).toEqual(['track01', 'track02', 'track03', 'track04', 'track05', 'track06', 'track07', 'track08', 'track09', 'track10']); });
});
