import type { Caption } from './cutsceneScript';

/** One quoted line in a caption: who says it, and when (seconds into the scene). */
export interface SpeechSpan { who: string; t0: number; t1: number }

/** the speaker tags that can come before a quote, and whose face says it */
const TAGS: [RegExp, string][] = [
  [/\bNYLA\b/g, 'nyla'], [/\bCH-07\b|\bK-7\b/g, 'k7'], [/\bTUVAK\b|\bTuvak\b/g, 'tuvak'],
  [/\bVEX\b/g, 'vex'], [/\bGROKK\b/g, 'grokk'], [/\bPIP\b/g, 'pip'],
];

/**
 * Who speaks when, from the captions: each quoted line, said by the last speaker named before it, timed as if the
 * caption were read at an even pace from its first letter to its last (so in 'Hit, port side. NYLA: "Seven, I'm
 * going."' her mouth moves through the back half of the caption). Quotes with no known speaker (a voice off screen,
 * "The Coalition answers") are left out.
 */
export function speechSpans(caps: Caption[]): SpeechSpan[] {
  const out: SpeechSpan[] = [];
  for (const c of caps) {
    const L = c.text.length, d = c.t1 - c.t0, quote = /"([^"]*)"/g;
    for (let m = quote.exec(c.text); m; m = quote.exec(c.text)) {
      const before = c.text.slice(Math.max(0, m.index - 60), m.index);
      let who = '', at = -1;
      for (const [rx, id] of TAGS) { rx.lastIndex = 0; for (let n = rx.exec(before); n; n = rx.exec(before)) if (n.index > at) { at = n.index; who = id; } }
      if (who) out.push({ who, t0: c.t0 + d * (m.index / L), t1: c.t0 + d * Math.min(1, (m.index + m[0].length) / L) });
    }
  }
  return out;
}

/** how much `who` is talking at t: 0..1, easing in and out over a tenth of a second at each end of a line */
export function talking(spans: SpeechSpan[], who: string, t: number): number {
  let k = 0;
  for (const s of spans) if (s.who === who && t > s.t0 && t < s.t1) k = Math.max(k, Math.min(1, (t - s.t0) / 0.1, (s.t1 - t) / 0.1));
  return k;
}
