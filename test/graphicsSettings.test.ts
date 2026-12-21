import { describe, expect, it } from 'vitest';
import { defaultSave, deserialize, migrate, serialize, QUALITIES } from '../src/core/save';
import { sceneDetail } from '../src/render/view';

const withSettings = (settings: Record<string, unknown>) => {
  const s = JSON.parse(serialize(defaultSave()));
  s.settings = { ...s.settings, ...settings };
  if (!('autoResolution' in settings)) delete s.settings.autoResolution;
  return s;
};

describe('graphics settings in the save', () => {
  it('has four presets, and new saves start on medium with automatic resolution', () => {
    expect(QUALITIES).toEqual(['low', 'medium', 'high', 'ultra']);
    const s = deserialize(null).settings;
    expect(s.quality).toBe('medium');
    expect(s.autoResolution).toBe(true);
  });

  it('keeps Ultra, and turns an unknown preset into medium', () => {
    expect(migrate(withSettings({ quality: 'ultra' })).settings.quality).toBe('ultra');
    expect(migrate(withSettings({ quality: 'insane' })).settings.quality).toBe('medium');
  });

  it('gives older saves automatic resolution only if they never moved the scale', () => {
    const untouched = migrate(withSettings({ resolutionScale: 1 })).settings;
    expect(untouched.autoResolution).toBe(true);
    const chosen = migrate(withSettings({ resolutionScale: 0.7 })).settings;
    expect(chosen.autoResolution).toBe(false);
    expect(chosen.resolutionScale).toBe(0.7);
  });

  it('keeps an explicit choice, and keeps the scale in 10 % steps from 50 to 100 %', () => {
    expect(migrate(withSettings({ autoResolution: false, resolutionScale: 1 })).settings.autoResolution).toBe(false);
    expect(migrate(withSettings({ autoResolution: true, resolutionScale: 0.6 })).settings.autoResolution).toBe(true);
    expect(migrate(withSettings({ resolutionScale: 3 })).settings.resolutionScale).toBe(1);
    expect(migrate(withSettings({ resolutionScale: 0.1 })).settings.resolutionScale).toBe(0.5);
    expect(migrate(withSettings({ resolutionScale: 'x' })).settings.resolutionScale).toBe(1);
  });

  it('builds cut-scenes for Ultra at High detail (they know three levels)', () => {
    expect(sceneDetail('ultra')).toBe('high');
    expect(sceneDetail('high')).toBe('high');
    expect(sceneDetail('low')).toBe('low');
  });
});
