import { describe, expect, it } from 'vitest';
import { Track } from '../src/game/track';
import { TRACK02 } from '../src/data/track02';
import { TRACKS } from '../src/data/tracks';
import { Race } from '../src/game/race';
import { AiPilot } from '../src/game/ai';
import { RACERS } from '../src/data/racers';
import { shipStats } from '../src/game/stats';

const track = new Track(TRACK02);

describe('Track 02: Titan\'s Fall', () => {
  it('is a valid closed course with its own sections, barrels and captain\'s logs', () => {
    expect(track.length).toBeGreaterThan(9000);
    expect(track.gates.length).toBeGreaterThan(15);
    expect(track.sections.map(s => s.kind)).toEqual(['shards', 'gunDeck', 'tunnel', 'ionRail', 'reactor']);
    for (let i = 1; i < track.sections.length; i++) expect(track.sections[i].s0).toBeGreaterThan(track.sections[i - 1].s1);
    expect(track.barrels.length).toBeGreaterThanOrEqual(6);
    expect(track.pickups.filter(p => p.kind === 'blackBox').map(p => p.tag)).toEqual(['log1', 'log2', 'log3']);
    expect(track.titans.filter(t => t.def.kind === 'split')).toHaveLength(2);
    for (const o of track.obstacles) expect(Math.hypot(o.x, o.y)).toBeLessThanOrEqual(TRACK02.radius);
  });

  it('every barrel leaves room to pass on at least one side', () => {
    const R = TRACK02.radius;
    for (const b of track.barrels) {
      const free = Math.max(R - b.c, R + b.c) - b.radius; // widest band beside the barrel
      expect(free).toBeGreaterThan(30);
    }
  });

  it('a full AI race finishes, with racers through the Gun Deck', () => {
    const race = new Race(track, 2);
    const pilots = RACERS.map((r, i) => new AiPilot(race.addShip(r, shipStats(r), false), 11 + i));
    race.countdown = 0.01;
    for (let i = 0; i < 120 * 200 && race.phase !== 'done'; i++) {
      race.step(1 / 120, pilots.map(p => p.update(race, 1 / 120)));
      race.drainEvents();
    }
    expect(race.phase).toBe('done');
    for (const sh of race.ships) {
      expect(sh.finished).toBe(true);
      expect(sh.lapTimes.length).toBe(2);
      console.log(sh.racer.id, sh.lapTimes.map(t => t.toFixed(1)).join(' '), 'hits', sh.hits, 'gun deck hits', sh.gunDeckHits, 'missed', sh.missedGates);
    }
  });

  it('is registered', () => { expect(TRACKS.map(t => t.id)).toEqual(['track01', 'track02']); });
});
