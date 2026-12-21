import { afterEach, describe, expect, it } from 'vitest';
import { CALM_FLASH, blink, comfort, flicker, setComfort, signal } from '../src/render/comfort';
import { TEXT_SCALES, defaultSave, migrate } from '../src/core/save';

describe('accessibility', () => {
  afterEach(() => setComfort(false, false));

  it('reduce flashing dims every flash and caps blinking at two a second', () => {
    setComfort(false, false);
    expect(comfort.flash).toBe(1);
    expect(blink(30)).toBe(30);
    expect(flicker(Math.PI * 1.5 / 30)).toBe(0.3); // the usual broken-up fade
    setComfort(true, false);
    expect(comfort.flash).toBe(CALM_FLASH);
    expect(CALM_FLASH).toBeLessThanOrEqual(0.35);
    for (const r of [14, 30, 50, 70]) expect(blink(r) / (2 * Math.PI)).toBeLessThanOrEqual(2);
    expect(blink(6)).toBe(6); // slow ones are left alone
    for (let u = 0; u < 1; u += 0.01) expect(flicker(u)).toBe(1);
  });

  it('colour-blind signals swap green / amber / red for blue / yellow / vermilion', () => {
    expect(signal('go', 0x40ff80)).toBe(0x40ff80);
    setComfort(false, true);
    const [go, warn, stop] = [signal('go', 0x40ff80), signal('warn', 0xffb020), signal('stop', 0xff3020)];
    expect(new Set([go, warn, stop]).size).toBe(3);
    // blue against the two warm ones: the pair every common colour-vision deficiency keeps apart
    const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
    expect(rgb(go)[2]).toBeGreaterThan(rgb(go)[0]);
    for (const c of [warn, stop]) expect(rgb(c)[0]).toBeGreaterThan(rgb(c)[2]);
    // and yellow against vermilion by lightness
    const lum = (c: number) => { const [r, g, b] = rgb(c); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    expect(lum(warn) - lum(stop)).toBeGreaterThan(60);
  });

  it('new saves start with everything off and standard text; the three text sizes are 100, 115 and 130%', () => {
    const s = defaultSave().settings;
    expect([s.reduceFlashing, s.colourSignals, s.textScale]).toEqual([false, false, 1]);
    expect(TEXT_SCALES.map(t => t.value)).toEqual([1, 1.15, 1.3]);
    expect(migrate({ version: 8, settings: { textScale: 1.15, colourSignals: true } }).settings).toMatchObject({ textScale: 1.15, colourSignals: true });
  });
});
