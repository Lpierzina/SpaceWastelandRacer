import { describe, expect, it } from 'vitest';
import { TRACKS } from '../src/data/tracks';
import { Track } from '../src/game/track';
import { paceNote } from '../src/ui/hud';

describe('bends (corner calls and chevron boards)', () => {
  for (const def of TRACKS) {
    it(`${def.id}: finds the corners, graded, in order`, () => {
      const tr = new Track(def);
      expect(tr.bends.length).toBeGreaterThanOrEqual(4);
      expect(tr.bends.some(b => b.level >= 2)).toBe(true);
      for (let i = 1; i < tr.bends.length; i++) expect(tr.bends[i].s0).toBeGreaterThanOrEqual(tr.bends[i - 1].s0);
      for (const b of tr.bends) {
        expect(Math.hypot(b.dx, b.dy)).toBeCloseTo(1, 5);
        expect(tr.delta(b.s0, b.s1)).toBeGreaterThan(0);
        // the curvature through the bend leans the way the bend is called
        const [kx, ky] = tr.curveAt(tr.wrap(b.s0 + tr.delta(b.s0, b.s1) / 2));
        expect(kx * b.dx + ky * b.dy).toBeGreaterThan(0);
      }
    });
  }

  it('nextBend: the one ahead, counted down, then NOW until past its middle', () => {
    const tr = new Track(TRACKS[0]);
    const b = tr.bends.find(x => x.level === 3)!;
    const len = tr.delta(b.s0, b.s1);
    expect(tr.nextBend(b.s0 - 300, 400)).toEqual({ bend: b, dist: 300 });
    expect(tr.nextBend(b.s0 - 300, 200)?.bend).not.toBe(b);
    expect(tr.nextBend(b.s0 + len * 0.3, 400)?.bend).toBe(b);
    expect(tr.nextBend(b.s0 + len * 0.3, 400)!.dist).toBeLessThan(0);
    expect(tr.nextBend(b.s0 + len * 0.6, 400)?.bend).not.toBe(b);
  });

  it('pace notes read like a co-driver', () => {
    const base = { s0: 0, s1: 100, dy: 0, peak: 0.003, turn: 0.6 };
    expect(paceNote({ ...base, dx: 1, level: 2 })).toEqual({ dir: 'r', label: 'RIGHT' });
    expect(paceNote({ ...base, dx: -1, level: 1 }).label).toBe('EASY LEFT');
    expect(paceNote({ ...base, dx: 1, level: 3 }).label).toBe('HARD RIGHT');
    expect(paceNote({ ...base, dx: -1, level: 3, turn: 2, peak: 0.012 }).label).toBe('HAIRPIN LEFT');
    expect(paceNote({ ...base, dx: 0.2, dy: 0.98, level: 2 })).toEqual({ dir: 'up', label: 'CLIMB' });
  });
});
