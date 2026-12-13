import { describe, expect, it } from 'vitest';
import { defaultSave, deserialize, migrate, serialize, SAVE_VERSION } from '../src/core/save';

describe('save', () => {
  it('round-trips', () => {
    const s = defaultSave(); s.credits = 1234; s.owned.engine = 2;
    expect(deserialize(serialize(s))).toEqual(s);
  });
  it('migrates v1 part lists', () => {
    const m = migrate({ version: 1, credits: 500, parts: ['engine:2', 'armor:1', 'bogus:3'] });
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.owned.engine).toBe(2);
    expect(m.owned.armor).toBe(1);
    expect(m.credits).toBe(500);
    expect(m.accomplishments.blackBox.done).toBe(false);
  });
  it('survives corrupt data', () => {
    expect(deserialize('{not json')).toEqual(defaultSave());
    expect(migrate(null)).toEqual(defaultSave());
    expect(migrate({ credits: -50 }).credits).toBe(0);
  });
  it('carries v2 "missions" over as accomplishments and starts a fresh campaign', () => {
    const m = migrate({ version: 2, missions: { blackBox: { progress: 2, done: false, found: ['bb1', 'bb2'] }, titanWin: { progress: 1, done: true } } });
    expect(m.accomplishments.blackBox.progress).toBe(2);
    expect(m.accomplishments.titanWin.done).toBe(true);
    expect(m.accomplishments.siegeWin.done).toBe(false);
    expect('missions' in m).toBe(false);
    expect(m.campaign).toEqual({ introSeen: false, entered: [], done: [], logs: [], unread: [] });
  });
  it('keeps only valid campaign entries', () => {
    const m = migrate({ version: 3, campaign: { introSeen: true, entered: ['c1', 7, null], done: 'x', logs: ['log-a'] } });
    expect(m.campaign).toEqual({ introSeen: true, entered: ['c1'], done: [], logs: ['log-a'], unread: [] });
  });
  it('fills new settings fields for old saves', () => {
    const m = migrate({ version: 2, settings: { master: 0.3 } });
    expect(m.settings.master).toBe(0.3);
    expect(m.settings.quality).toBe('medium');
  });
});
