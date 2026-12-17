import { describe, expect, it } from 'vitest';
import { ALL_RACERS, raceNumber } from '../src/data/rivals';
import { defaultSave, migrate } from '../src/core/save';

describe('finale race numbers', () => {
  it('gives the legends and you their own numbers', () => {
    expect([raceNumber('vex'), raceNumber('nyla'), raceNumber('grokk'), raceNumber('k7'), raceNumber('you')]).toEqual([9, 1, 88, 7, 10]);
  });
  it('gives every racer on the roster a different number', () => {
    const ids = ['you', ...ALL_RACERS.map(r => r.id)];
    const nums = ids.map(raceNumber);
    expect(new Set(nums).size).toBe(ids.length);
    for (const n of nums) { expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(98); }
  });
  it('is stable, and an unknown id never takes a legend\'s number', () => {
    expect(raceNumber('ironjaw')).toBe(raceNumber('ironjaw'));
    expect([1, 7, 9, 10, 88]).not.toContain(raceNumber('someone-new'));
  });
});

describe('race intro setting', () => {
  it('is on by default and for older saves', () => {
    expect(defaultSave().settings.raceIntro).toBe(true);
    const s = defaultSave() as unknown as { settings: Record<string, unknown> };
    delete s.settings.raceIntro;
    expect(migrate(JSON.parse(JSON.stringify(s))).settings.raceIntro).toBe(true);
  });
  it('stays off once turned off', () => {
    const s = defaultSave(); s.settings.raceIntro = false;
    expect(migrate(JSON.parse(JSON.stringify(s))).settings.raceIntro).toBe(false);
  });
});
