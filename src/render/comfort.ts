/**
 * Settings › Accessibility, as the renderers see it. Read every frame, so a change shows at once (main.ts applySettings
 * sets it).
 *
 * Reduce flashing: every flash (explosions, lightning, flak, the bomb, the Veil Heart's pulse, a gate as you pass it,
 * the finish) is dimmed to about a third and no longer flickers, and lights that blink fast (warnings, gun locks,
 * a crusher closing) blink twice a second at most. The full-screen flashes (cut-scenes, the checkered finish) are
 * handled in the UI (cutsceneUi.ts, body.calm in styles.css).
 *
 * Colour-blind signals: lights whose meaning is in their colour alone (go / closing / shut) use blue, yellow and
 * vermilion, which stay apart with every common colour-vision deficiency, instead of green, amber and red.
 */
export const comfort = { calm: false, flash: 1, signals: false };

/** how bright a flash may be, as a factor (1, or 0.35 with Reduce flashing) */
export const CALM_FLASH = 0.35;

export function setComfort(reduceFlashing: boolean, colourSignals: boolean) {
  comfort.calm = reduceFlashing; comfort.flash = reduceFlashing ? CALM_FLASH : 1; comfort.signals = colourSignals;
}

/** a blink's speed for Math.sin(t * rate): with Reduce flashing never more than two blinks a second */
export const blink = (rate: number) => (comfort.calm ? Math.min(rate, 4 * Math.PI) : rate);

/** a flash's flicker (u: 0..1 through it): broken up as it fades, or a plain fade with Reduce flashing */
export const flicker = (u: number) => (comfort.calm || Math.sin(u * 30) > -0.3 ? 1 : 0.3);

const SAFE = { go: 0x4cb4ff, warn: 0xffe640, stop: 0xff5a14 } as const;
/** a signal light's colour: the scene's own (std), or the colour-blind-safe one for its meaning */
export const signal = (kind: keyof typeof SAFE, std: number) => (comfort.signals ? SAFE[kind] : std);
