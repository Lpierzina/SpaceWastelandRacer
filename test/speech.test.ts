import { describe, expect, it } from 'vitest';
import { speechSpans, talking } from '../src/data/speech';
import { SEAT_SCENES } from '../src/data/storyScenes';

describe('speech timing from captions', () => {
  it('times a quote by where it sits in the caption, and gives it to the last speaker named', () => {
    const s = speechSpans([{ t0: 10, t1: 20, text: 'Hit. NYLA: "Go."' }]);
    expect(s).toHaveLength(1);
    expect(s[0].who).toBe('nyla');
    expect(s[0].t0).toBeCloseTo(10 + 10 * (11 / 16));
    expect(s[0].t1).toBeCloseTo(20);
  });
  it('splits two speakers in one caption', () => {
    const s = speechSpans([{ t0: 0, t1: 6, text: 'CH-07: "I have not fired." NYLA: "Good. Don\'t."' }]);
    expect(s.map(x => x.who)).toEqual(['k7', 'nyla']);
    expect(s[0].t1).toBeLessThanOrEqual(s[1].t0);
  });
  it('leaves out quotes from voices not on screen', () => {
    expect(speechSpans([{ t0: 0, t1: 4, text: 'The Coalition answers: "Agreed."' }])).toEqual([]);
  });
  it('knows the Admiral by name as well as by tag', () => {
    expect(speechSpans([{ t0: 0, t1: 4, text: 'Admiral Tuvak, on the open channel: "We are here to talk."' }])[0].who).toBe('tuvak');
  });
  it('eases in and out, and is silent between lines', () => {
    const s = [{ who: 'nyla', t0: 1, t1: 2 }];
    expect(talking(s, 'nyla', 0.5)).toBe(0);
    expect(talking(s, 'nyla', 1.05)).toBeCloseTo(0.5);
    expect(talking(s, 'nyla', 1.5)).toBe(1);
    expect(talking(s, 'tuvak', 1.5)).toBe(0);
  });
  it('finds every spoken line in the Four Seats', () => {
    const all = Object.values(SEAT_SCENES).flatMap(sc => speechSpans(sc.captions));
    expect(all.filter(x => x.who === 'nyla').length).toBeGreaterThanOrEqual(4);
    expect(all.filter(x => x.who === 'tuvak').length).toBeGreaterThanOrEqual(3);
    for (const x of all) expect(x.t1).toBeGreaterThan(x.t0);
  });
});
