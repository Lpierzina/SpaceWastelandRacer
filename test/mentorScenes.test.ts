import { describe, expect, it } from 'vitest';
import { FACTIONS, captionsFor, endingCaptionsFor, sceneCaptionsFor } from '../src/data/factions';
import { NARRATION } from '../src/data/narration';
import { CIRCUIT_SCENES, ENDING_SCENE } from '../src/data/circuitScenes';
import { CUTSCENE_CAPTIONS, type Caption } from '../src/data/cutsceneScript';
import { FIELD_SUPPORT, fieldCaptionsFor } from '../src/data/storyScenes';
import { DEBRIEF_LAST, MENTOR_PLACES, debriefFor, debriefId, lineSeconds } from '../src/data/mentorScenes';
import { CIRCUITS } from '../src/data/campaign';

/** the captions a mentor tells: every one but the title cards */
const told = (caps: Caption[]) => caps.flatMap((c, i) => (c.big ? [] : [i]));
const keys = (r: Record<number, string>) => Object.keys(r).map(Number).sort((a, b) => a - b);

describe('every people tells the whole story, in its mentor\'s voice', () => {
  it('the opener, every circuit\'s cut-scene, Field Support and the ending: every line but the title cards', () => {
    for (const f of FACTIONS) {
      const n = NARRATION[f.id];
      expect(keys(n.opener), f.id).toEqual(told(CUTSCENE_CAPTIONS));
      for (const [id, sc] of Object.entries(CIRCUIT_SCENES)) expect(keys(n.scenes[id] ?? {}), `${f.id} ${id}`).toEqual(told(sc.captions));
      expect(keys(n.field), f.id).toEqual(told(FIELD_SUPPORT.captions));
      // the ending: all but its title cards and its last two (the Champion card and THE END)
      expect(keys(n.ending), f.id).toEqual(told(ENDING_SCENE.captions).filter(i => i < ENDING_SCENE.captions.length - 2));
      // and the captions the game plays are those lines, at the scenes' own times
      captionsFor(f.id).forEach((c, i) => { expect(c.t0).toBe(CUTSCENE_CAPTIONS[i].t0); if (!c.big) expect(c.text).toBe(n.opener[i]); });
      for (const id of Object.keys(CIRCUIT_SCENES)) sceneCaptionsFor(id, f.id).forEach((c, i) => { if (!c.big) expect(c.text).toBe(n.scenes[id][i]); });
      fieldCaptionsFor(f.id).forEach((c, i) => { expect(c.t1).toBe(FIELD_SUPPORT.captions[i].t1); if (!c.big) expect(c.text).toBe(n.field[i]); });
      expect(endingCaptionsFor(f.id).at(-1)?.text).toBe('THE END');
    }
    expect(fieldCaptionsFor(null)).toEqual(FIELD_SUPPORT.captions);
  });

  it('each people\'s lines are its own: no two peoples tell a line the same way', () => {
    const all = FACTIONS.flatMap(f => { const n = NARRATION[f.id]; return [...Object.values(n.opener), ...Object.values(n.scenes).flatMap(Object.values), ...Object.values(n.ending), ...Object.values(n.field)]; });
    expect(new Set(all).size).toBe(all.length);
    for (const s of all) { expect(s.trim()).toBe(s); expect(s).not.toMatch(/[\u2018\u2019\u201c\u201d]/); }
  });
});

describe('debriefs: your mentor, in their own place, after each claim', () => {
  it('four lines after each of circuits 1 to 9, and none after the final', () => {
    for (const f of FACTIONS) {
      for (const c of CIRCUITS) {
        const d = debriefFor(f.id, c.id);
        if (c.n > DEBRIEF_LAST) { expect(d, c.id).toBeUndefined(); continue; }
        expect(d, `${f.id} ${c.id}`).toBeDefined();
        const lines = NARRATION[f.id].debriefs[c.id];
        expect(lines).toHaveLength(4);
        for (const l of lines) { expect(l.length).toBeGreaterThan(30); expect(l.length).toBeLessThanOrEqual(130); expect(l).not.toMatch(/"/); }
        expect(d!.id).toBe(debriefId(f.id, c.id));
        // a title card naming the place, then the four lines in order, each up long enough to read
        expect(d!.captions[0].big).toBe(true);
        expect(d!.captions[0].text).toContain(MENTOR_PLACES[f.id].title);
        expect(d!.captions[0].text).toContain(c.name.toUpperCase());
        expect(d!.captions.slice(1).map(x => x.text)).toEqual(lines);
        d!.captions.forEach((x, i) => {
          expect(x.t1).toBeGreaterThan(x.t0);
          if (i) { expect(x.t0).toBeGreaterThan(d!.captions[i - 1].t1); expect(x.t1 - x.t0).toBeCloseTo(lineSeconds(x.text), 1); expect((x.t1 - x.t0) * 24).toBeGreaterThanOrEqual(Math.min(x.text.length, 160)); }
        });
        expect(d!.length).toBeGreaterThan(d!.captions.at(-1)!.t1);
        expect(d!.length).toBeLessThan(60);
        // and the reading rule every cut-scene keeps: a second, plus one per 13 characters
        for (const x of d!.captions) expect(x.t1 - x.t0, x.text).toBeGreaterThanOrEqual(Math.min(x.big ? 3.4 : 99, 1 + x.text.length / 13));
      }
    }
    expect(debriefFor('belt', 'c11')).toBeUndefined();
    const ids = FACTIONS.flatMap(f => CIRCUITS.map(c => debriefFor(f.id, c.id)?.id).filter(Boolean));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every debrief calls you what your people call you, at least once', () => {
    const forms: Record<string, RegExp> = { belt: /Rigger|kid/, coalition: /Flight Officer|pilot/, thrask: /small friend|Hauler/i, choir: /Unit/,
      deep: /Shotfirer/, pro: /Wildcard/ };
    for (const f of FACTIONS) for (const [c, lines] of Object.entries(NARRATION[f.id].debriefs)) expect(lines.join(' '), `${f.id} ${c}`).toMatch(forms[f.id]);
  });
});
