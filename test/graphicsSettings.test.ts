import { describe, expect, it } from 'vitest';
import { defaultSave, deserialize, migrate, serialize, QUALITIES, resolutionTop, stepResolution } from '../src/core/save';
import { autoMax } from '../src/render/autoRes';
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

  it('keeps an explicit choice, and keeps the scale in 10 % steps from 50 to 130 %', () => {
    expect(migrate(withSettings({ autoResolution: false, resolutionScale: 1 })).settings.autoResolution).toBe(false);
    expect(migrate(withSettings({ autoResolution: true, resolutionScale: 0.6 })).settings.autoResolution).toBe(true);
    const sharp = migrate(withSettings({ autoResolution: false, resolutionScale: 1.2 })).settings;
    expect(sharp.autoResolution).toBe(false);
    expect(sharp.resolutionScale).toBe(1.2);
    expect(migrate(withSettings({ resolutionScale: 1.27 })).settings.resolutionScale).toBe(1.3);
    expect(migrate(withSettings({ resolutionScale: 3 })).settings.resolutionScale).toBe(1.3);
    expect(migrate(withSettings({ resolutionScale: 0.1 })).settings.resolutionScale).toBe(0.5);
    expect(migrate(withSettings({ resolutionScale: 'x' })).settings.resolutionScale).toBe(1);
  });

  it('builds cut-scenes for Ultra at High detail (they know three levels)', () => {
    expect(sceneDetail('ultra')).toBe('high');
    expect(sceneDetail('high')).toBe('high');
    expect(sceneDetail('low')).toBe('low');
  });

  describe('the Resolution setting', () => {
    // walk it from one end to the other and back, as ◀ and ▶ would
    const walk = (top: number, d: number, from = { auto: true, scale: 1 }, n = 12) => {
      const out: string[] = []; let st = from;
      for (let i = 0; i < n; i++) { st = stepResolution(st.auto, st.scale, d, top); out.push(st.auto ? 'AUTO' : `${Math.round(st.scale * 100)}`); }
      return out;
    };
    it('runs 50 … 100, AUTO, 110 … 130, and stops at each end', () => {
      expect(walk(1.3, 1)).toEqual(['110', '120', '130', '130', '130', '130', '130', '130', '130', '130', '130', '130']);
      expect(walk(1.3, -1, { auto: false, scale: 1.3 })).toEqual(['120', '110', 'AUTO', '100', '90', '80', '70', '60', '50', '50', '50', '50']);
      expect(walk(1.3, 1, { auto: false, scale: 0.5 }, 6)).toEqual(['60', '70', '80', '90', '100', 'AUTO']);
    });
    it('steps off AUTO next to the screen\'s own resolution, never onto the heaviest', () => {
      expect(stepResolution(true, 1.3, -1, 1.3)).toEqual({ auto: false, scale: 1 });
      expect(stepResolution(true, 0.6, 1, 1.3)).toEqual({ auto: false, scale: 1.1 });
    });
    it('offers nothing over 100 % where the view may not draw it (a handheld, or two pixels per screen pixel already)', () => {
      expect(resolutionTop(1)).toBe(1);
      expect(resolutionTop(autoMax(2))).toBe(1);
      expect(walk(1, 1)).toEqual(Array(12).fill('AUTO'));
      expect(stepResolution(false, 1.3, 1, 1)).toEqual({ auto: true, scale: 1.3 }); // a 130 % save shown as 100 %
    });
    it('offers up to 130 % on a 150 % display on Ultra, and on Medium', () => {
      expect(resolutionTop(autoMax(1.5))).toBe(1.3); // the 240 Hz laptop on High or Ultra: 1.33
      expect(resolutionTop(autoMax(1.25))).toBe(1.3); // Medium and Low stop at 1.25 pixels: 1.6
      expect(resolutionTop(autoMax(1.6))).toBe(1.2); // 1.25
    });
  });
});
