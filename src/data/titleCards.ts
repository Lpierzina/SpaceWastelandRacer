/**
 * How a cut-scene's words are set on screen (ui/cutsceneUi.ts). The scripts write a title as one line of capitals with
 * " · " between its parts; this says which part is the title and which the small print.
 */
export interface TitleCard {
  /**
   * place: where we are, low in the corner as a scene opens; chapter: the circuit about to be raced, centred;
   * log: a machine's own words, line by line; line: something said in capitals, centred.
   */
  kind: 'place' | 'chapter' | 'log' | 'line';
  over?: string; main: string; sub?: string; rows?: string[];
}

/** (a title in a scene's first seconds says where it is) */
export function titleCard(text: string, t0: number): TitleCard {
  const parts = text.split(' · ');
  if (/^(NODE 0|SIGNED:)/.test(text)) return { kind: 'log', main: text, rows: parts };
  if (/^CIRCUIT \d+$/.test(parts[0]) && parts.length > 1) return { kind: 'chapter', over: parts[0], main: parts.slice(1).join(' · ') };
  // "twelve years ago" is when, and goes over the place
  if (t0 < 3) {
    const when = /^TWELVE YEARS AGO$/.test(parts[0]) && parts.length > 1 ? parts.shift() : undefined;
    return { kind: 'place', over: when, main: parts[0], sub: parts.slice(1).join(' · ') || undefined };
  }
  return { kind: 'line', main: parts[0], sub: parts.slice(1).join(' · ') || undefined };
}

/** a line somebody says (NYLA: "...") apart from one the teller tells */
export function spoken(text: string): { who?: string; line: string } {
  const m = text.match(/^([A-Z][A-Z0-9' .-]{1,24}): (".*)$/s);
  return m ? { who: m[1], line: m[2] } : { line: text };
}
