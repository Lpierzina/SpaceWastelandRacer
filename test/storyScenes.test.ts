import { describe, expect, it } from 'vitest';
import { FIELD_SUPPORT, SEAT_SCENES, fieldCaptionsFor, seatFor, type StoryScene } from '../src/data/storyScenes';
import { ENDING_SCENE, HEAR_AT, HEAR_LEN, storyClock } from '../src/data/circuitScenes';
import { FACTIONS, FACTION_LOGS, endingCaptionsFor } from '../src/data/factions';
import { LOGS } from '../src/data/campaign';
import { NARRATION } from '../src/data/narration';

const wellFormed = (s: StoryScene) => {
  expect(s.captions.length).toBeGreaterThan(3);
  expect(s.captions[0].big).toBe(true);
  expect(s.captions[s.captions.length - 1].big).toBe(true);
  s.captions.forEach((c, i) => {
    expect(c.t1, `${s.id} ${i}`).toBeGreaterThan(c.t0);
    expect(c.t1, `${s.id} ${i}`).toBeLessThanOrEqual(s.length);
    if (i) expect(c.t0, `${s.id} ${i}`).toBeGreaterThanOrEqual(s.captions[i - 1].t1);
  });
};

describe('story scenes: Four Seats, Field Support, Who Hears It', () => {
  it('every people has a Seat, only its own, and none before choosing', () => {
    expect(Object.keys(SEAT_SCENES).sort()).toEqual(FACTIONS.map(f => f.id).sort());
    const ids = new Set<string>();
    for (const f of FACTIONS) {
      const s = SEAT_SCENES[f.id];
      wellFormed(s);
      expect(s.id).toBe(`seat-${f.id}`);
      expect(seatFor(f.id)).toBe(s);
      ids.add(s.id);
    }
    expect(ids.size).toBe(FACTIONS.length);
    expect(seatFor(null)).toBeUndefined();
  });

  it('every Seat is the same minute, and none gives away who signed the order (that waits for circuit 8)', () => {
    for (const f of FACTIONS) {
      const text = SEAT_SCENES[f.id].captions.map(c => c.text).join(' ');
      expect(text, f.id).toMatch(/06:11/);
      expect(text, f.id).not.toMatch(/HDS|HALCYON|FIELD SUPPORT/i);
    }
    expect(SEAT_SCENES.coalition.captions.some(c => /SIGNED|signed/.test(c.text))).toBe(true);
  });

  it('Field Support: Halcyon, four hours early, both fleets, and the core bay sealed at 02:40', () => {
    wellFormed(FIELD_SUPPORT);
    const text = FIELD_SUPPORT.captions.map(c => c.text).join(' ');
    expect(text).toMatch(/02:10/);
    expect(text).toMatch(/harmony 7\.0/);
    expect(text).toMatch(/Both fleets/i);
    expect(text).toMatch(/02:40/);
    expect(text).toMatch(/Node 0-B/);
    expect(FIELD_SUPPORT.captions[FIELD_SUPPORT.captions.length - 1].text).toMatch(/HALCYON/);
  });

  it('the night of the talks keeps one clock: firmware 02:10, core bay sealed 02:40, first shot 06:11', () => {
    const strings = (v: unknown): string[] =>
      typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];
    const texts = [...LOGS, ...FACTION_LOGS].map(l => `${l.id}: ${l.text}`)
      .concat(FIELD_SUPPORT.captions.map(c => c.text), strings(NARRATION));
    // 02:40 to 06:11 is three and a half hours; nothing may call it "an hour"
    for (const t of texts) expect(t).not.toMatch(/\b(an|one) hours? before (the first|a single) shot/i);
    const gaps = texts.filter(t => /02:40/.test(t) && /hours? before the first shot/.test(t));
    expect(gaps.map(t => t.split(':')[0]).sort()).toEqual(['coal-crown-manifest', 'forge-boss-tally']);
    for (const t of gaps) expect(t).toMatch(/three and a half hours before the first shot/);
  });

  it('keep every line up long enough to read (13 characters a second, plus a second), however your mentor tells it', () => {
    const reads = (text: string, big?: boolean) => Math.min(big ? 3.5 : 99, 1 + text.length / 13);
    const told = [...Object.values(SEAT_SCENES).map(s => ({ s, caps: s.captions })),
      ...[null, ...FACTIONS.map(f => f.id)].map(f => ({ s: FIELD_SUPPORT, caps: fieldCaptionsFor(f) }))];
    for (const { s, caps } of told) for (const c of caps) expect(c.t1 - c.t0, `${s.id}: ${c.text}`).toBeGreaterThanOrEqual(reads(c.text, c.big));
  });

  it('run their shots on a story clock: slowed, never sped up, ending with the scene, each line on its beat', () => {
    for (const s of [...Object.values(SEAT_SCENES), FIELD_SUPPORT]) {
      const b = s.beats!;
      expect(b.at(-1)![0], s.id).toBe(s.length);
      for (let i = 0; i < b.length; i++) {
        const [t, st] = b[i], [t0, st0] = i ? b[i - 1] : [0, 0];
        expect(t, `${s.id} beat ${i}`).toBeGreaterThan(t0); expect(st, `${s.id} beat ${i}`).toBeGreaterThan(st0);
        expect(st - st0, `${s.id} beat ${i}`).toBeLessThanOrEqual(t - t0 + 1e-9);
      }
      // a line that moved starts on its beat, so its shot cuts with it
      const clock = storyClock(b);
      for (const c of s.captions.slice(1)) if (Math.abs(clock(c.t0) - c.t0) > 1e-9) expect(b.some(([t]) => Math.abs(t - c.t0) < 1e-9), `${s.id}: ${c.text}`).toBe(true);
    }
  });

  it('Who Hears It sits inside the ending, after K-7\'s note and before the lone flight; the ending is still last', () => {
    const caps = ENDING_SCENE.captions;
    expect(HEAR_AT + HEAR_LEN).toBeLessThan(ENDING_SCENE.length);
    const k7 = caps.findIndex(c => /K-7/.test(c.text));
    expect(caps[k7].t1).toBeLessThanOrEqual(HEAR_AT);
    // the two lines your people hear it under fall inside the window, and nothing else does
    const inside = caps.map((c, i) => (c.t0 >= HEAR_AT && c.t1 <= HEAR_AT + HEAR_LEN ? i : -1)).filter(i => i >= 0);
    expect(inside).toEqual([7, 8]);
    for (const f of FACTIONS) {
      const told = endingCaptionsFor(f.id);
      expect(told.length).toBe(caps.length);
      expect(told[7].text, f.id).not.toBe(caps[7].text);
      expect(told[8].text, f.id).not.toBe(caps[8].text);
      expect(told[told.length - 1].text).toBe('THE END');
    }
    // and each people hears it somewhere of its own
    expect(endingCaptionsFor('belt')[8].text).toMatch(/WASTER/);
    expect(endingCaptionsFor('coalition')[8].text).toMatch(/Nyla Vos/);
    expect(endingCaptionsFor('thrask')[8].text).toMatch(/G\. MARR/);
    expect(endingCaptionsFor('choir')[8].text).toMatch(/blue/);
    expect(endingCaptionsFor('deep')[8].text).toMatch(/ALL CLEAR/);
    expect(endingCaptionsFor('pro')[8].text).toMatch(/LIVE/);
  });
});
