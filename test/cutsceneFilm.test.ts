// The cut-scenes' finish: titles are set out from the scripts' own lines, the frame's bars, telling a cut from a
// camera move, and the music that plays under each scene.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { spoken, titleCard } from '../src/data/titleCards';
import { SCORE_CUES, moodAt } from '../src/data/scoreCues';
import { SEAT_SCENES, fieldCaptionsFor } from '../src/data/storyScenes';
import { captionsFor, endingCaptionsFor, sceneCaptionsFor, type FactionId } from '../src/data/factions';
import { BAR_MAX, BAR_MIN, FRAME, barFor } from '../src/render/letterbox';
import { Director, isCut } from '../src/render/director';
import type { Caption } from '../src/data/cutsceneScript';

const circuits = Array.from({ length: 10 }, (_, i) => `c${i + 1}`);
const scenes: [string, Caption[]][] = (Object.keys(SEAT_SCENES) as FactionId[]).flatMap(f => [
  ['intro', captionsFor(f)], ...circuits.map(c => [c, sceneCaptionsFor(c, f)] as [string, Caption[]]),
  ['ending', endingCaptionsFor(f)], ['field', fieldCaptionsFor(f)], [`seat:${f}`, SEAT_SCENES[f].captions],
] as [string, Caption[]][]);

describe('cut-scene titles', () => {
  it('a circuit scene opens on where it is and ends on its chapter', () => {
    for (const [id, caps] of scenes) {
      if (!/^c\d/.test(id)) continue;
      const big = caps.filter(c => c.big).map(c => titleCard(c.text, c.t0));
      expect(big[0].kind, id).toBe('place'); expect(big.at(-1)!.kind, id).toBe('chapter');
      expect(big.at(-1)!.over, id).toMatch(/^CIRCUIT \d\d$/);
    }
  });
  it('no title is too long for its place', () => {
    for (const [id, caps] of scenes) for (const c of caps.filter(c => c.big)) {
      const t = titleCard(c.text, c.t0);
      expect(t.main.length, `${id}: ${t.main}`).toBeLessThanOrEqual(t.kind === 'log' ? 120 : t.kind === 'line' ? 62 : 34);
      expect([t.over, t.main, t.sub, ...(t.rows ?? [])].every(x => x === undefined || x.trim().length > 0)).toBe(true);
    }
  });
  it('puts the date over the place, and a machine\'s log in rows', () => {
    expect(titleCard('TWELVE YEARS AGO · THE LYRA NEBULA', 1)).toMatchObject({ kind: 'place', over: 'TWELVE YEARS AGO', main: 'THE LYRA NEBULA' });
    expect(titleCard('NODE 0 · 06:11:00 · ORDER: FIRE', 20).rows).toEqual(['NODE 0', '06:11:00', 'ORDER: FIRE']);
    expect(titleCard('THE END', 107)).toMatchObject({ kind: 'line', main: 'THE END' });
  });
  it('tells a line somebody says from one that is told', () => {
    expect(spoken('NYLA: "Wing, hold."')).toEqual({ who: 'NYLA', line: '"Wing, hold."' });
    expect(spoken('CH-07: "I have not fired."').who).toBe('CH-07');
    expect(spoken('06:11:00. One note, on every speaker.').who).toBeUndefined();
  });
});

describe('the wide frame', () => {
  it('is 2.39:1 where there is room for it', () => {
    for (const [w, h] of [[1920, 1080], [1280, 800], [2560, 1440]]) { const b = barFor(w, h); expect(w / (h * (1 - 2 * b))).toBeCloseTo(FRAME, 1); }
  });
  it('keeps thin bars on an ultrawide and never leaves a strip on a phone held upright', () => {
    expect(barFor(3440, 1440)).toBe(BAR_MIN); expect(barFor(390, 844)).toBe(BAR_MAX);
  });
});

describe('the camera operator', () => {
  const o = new THREE.Vector3();
  it('knows a cut from a move', () => {
    expect(isCut(o, new THREE.Vector3(0.1, 0, 0), o, 0.01, 0)).toBe(false);
    expect(isCut(o, new THREE.Vector3(40, 0, 0), new THREE.Vector3(38, 0, 0), 0.02, 0)).toBe(false); // a chase
    expect(isCut(o, new THREE.Vector3(40, 0, 0), o, 0, 0)).toBe(true);
    expect(isCut(o, o, o, 0.8, 0)).toBe(true); expect(isCut(o, o, o, 0, 12)).toBe(true);
  });
  it('never touches the scene\'s own camera, and stays close to it', () => {
    const d = new Director(), cam = new THREE.PerspectiveCamera(40, 2.39, 0.1, 1000), q = cam.quaternion.clone();
    for (let i = 0; i < 600; i++) { if (i === 100) d.hit(1); const c = d.follow(cam, 1 / 60); expect(c).not.toBe(cam); expect(c.quaternion.angleTo(q)).toBeLessThan(0.06); }
    expect(cam.fov).toBe(40); expect(cam.quaternion.equals(q)).toBe(true);
    expect(d.camera.fov).toBeLessThan(40); expect(d.camera.fov).toBeGreaterThan(37);
  });
});

describe('the score', () => {
  it('has cues for every scene, in order, inside its length', () => {
    for (const [id, caps] of scenes) {
      const cues = SCORE_CUES[id]; expect(cues, id).toBeDefined(); expect(cues[0][0]).toBe(0);
      for (let i = 1; i < cues.length; i++) { expect(cues[i][0], id).toBeGreaterThan(cues[i - 1][0]); expect(cues[i][1], id).not.toBe(cues[i - 1][1]); }
      expect(cues.at(-1)![0], id).toBeLessThan(caps.at(-1)!.t1);
    }
  });
  it('changes between lines, not over one', () => {
    for (const f of ['coalition'] as const) for (const [id, caps] of scenes.filter(([s]) => s === `seat:${f}` || !s.startsWith('seat')).slice(0, 14)) for (const [at] of SCORE_CUES[id].slice(1)) {
      const over = caps.find(c => !c.big && at > c.t0 + 0.5 && at < c.t1 - 0.5);
      if (id !== 'intro') expect(over?.text, `${id} at ${at}`).toBeUndefined(); // (the battle keeps its own time)
    }
  });
  it('knows what plays when', () => {
    expect(moodAt('intro', 0)).toBe('space'); expect(moodAt('intro', 30)).toBe('war'); expect(moodAt('debrief', 20)).toBe('warm'); expect(moodAt('c99', 5)).toBe('space');
  });
});
