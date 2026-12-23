// The Steam trailer, rebuilt from the game: the shot list (what to film), the cut (which part of each shot, the
// title cards and the words over the pictures), and the sound (each shot's own, one music bed from the game's own
// sequencer, and hits from its sound effects). Every picture and sound comes out of the game itself.
//
//   npm run dev                                   (in another terminal: note its port)
//   node tools/media/trailer.mjs --port 5173 --out ../trailer-work                  film, sound, cut: everything
//   node tools/media/trailer.mjs --port 5173 --out ../trailer-work --step capture   or one step: capture | audio | cut
//   node tools/media/trailer.mjs --port 5173 --out ../trailer-work --preview        a quick low-resolution pass + contact sheets
//
// Re-running skips shots already filmed (--redo films them again; --only a,b limits a step to those shots). The
// result is <out>/SpaceWasters-Trailer.mp4 (1920x1080, 30 fps, H.264 + AAC). Filming on High takes half a second
// (scenes) to a second (races) a frame with a software renderer, and about three times that on Ultra; runs with
// different --only lists share the work (on four cores: about half an hour on High with four runs, about two hours on
// Ultra with three).
//
// Spoilers: the trailer keeps to what a new player sees in the first minutes (the opening battle, up to but not
// including the first volley, then the torpedo and the wreck today), the mentors' rooms, the menus and races. No
// ending, no Node 0, and nothing that says who fired first or who blew the Dauntless's bridge off.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { args, usage, mkdir, readWav } from './lib.mjs';
import { capture } from './capture.mjs';
import { replay } from './replay.mjs';
import { compose } from './compose.mjs';

export const W = 1920, H = 1080, FPS = 30;

// ---------------------------------------------------------------- the shot list
// kinds (see capture.mjs): scene (a cut-scene from `from` seconds), race (a seeded race, simulated to race time
// `from`, the player's ship flown by the game's AI), intro (a race's pre-race intro from `from`), page (any setup)
// cam: null for the game's chase camera, or a camera of our own (lib.mjs CAMERA_HOOK); ui: false hides the HUD
const race = (name, track, racer, seed, from, dur, o = {}) => ({ name, kind: 'race', track, racer, seed, from, dur, ui: false, ...o });
const SIDE = { x: -13, y: 2.5, z: 3, lx: 0, ly: 0.5, lz: -4, fov: 50 };    // alongside, off the port side, looking across
export const SEGMENTS = [
  // the opening, the Battle of Lyra's Veil (captions off: the trailer has its own words)
  { name: 'opA', kind: 'scene', play: 'intro', faction: 'coalition', from: 0.8, dur: 17.8, warm: 0 }, // the nebula, the Dauntless, the wing (cut before the volley at 21.2 s)
  { name: 'opB', kind: 'scene', play: 'intro', faction: 'coalition', from: 30.0, dur: 18.6, warm: 0 }, // it all erupts, Nyla ejects, the torpedo, the break
  { name: 'opC', kind: 'scene', play: 'intro', faction: 'coalition', from: 64.4, dur: 5.0, warm: 0 },  // the same wreck today, the racers diving for it
  // the mentors in their own rooms (their first debrief; its wide opening shot ends 0.4-0.5 s in, cut 0.25 s before the
  // first line; captions off)
  { name: 'mBelt', kind: 'scene', play: 'debrief', circuit: 'c1', faction: 'belt', from: 3.9, dur: 2.6, warm: 0 },
  { name: 'mCoal', kind: 'scene', play: 'debrief', circuit: 'c1', faction: 'coalition', from: 3.9, dur: 2.6, warm: 0 },
  { name: 'mThrask', kind: 'scene', play: 'debrief', circuit: 'c1', faction: 'thrask', from: 3.9, dur: 2.6, warm: 0 },
  { name: 'mChoir', kind: 'scene', play: 'debrief', circuit: 'c1', faction: 'choir', from: 3.9, dur: 2.6, warm: 0 },
  // menus
  { name: 'garage', kind: 'page', setup: 'app.screens.garage();', dur: 2.4, warm: 1.5 },
  // the pre-race intro from the turn round K-7's drone (its card up) through the swoop; the HUD stays off as the race starts
  { name: 'introK7', kind: 'intro', track: 'track08', racer: 'k7', seed: 3, from: 2.12, dur: 3.8, warm: 0, css: '.hud { display: none !important; }' },
  // races: seeds and times found with scan.mjs
  race('rHook', 'track07', 'vex', 2, 7.0, 4.5),            // Cinder Crown: Vex's Tow Hook pass in the ribcage fork
  race('rRam', 'track03', 'grokk', 3, 7.6, 4.0),           // Crossfire: Grokk's Ram Charge through the shards
  race('rPhase', 'track05', 'nyla', 1, 7.4, 3.6),          // Corvane: Nyla phases through the blast doors
  race('rVeil', 'track10', 'nyla', 5, 1.0, 4.5),           // the Veil Heart: the pack in the wreck field
  race('rVeilSide', 'track10', 'nyla', 5, 3.0, 3.5, { cam: SIDE }),
  race('rHalcyon', 'track09', 'k7', 2, 19.0, 4.0),         // Halcyon Yards
  race('rAsh', 'track04', 'vex', 6, 2.4, 4.0),             // the Ashfall Belt: six ships close
  race('rTrial', 'track02', 'vex', 2, 62.0, 3.6, { trial: true }), // a Time Trial on the Titans: the ghost of the best lap comes past
  race('rThrask', 'track06', 'grokk', 1, 7.4, 3.6),        // Thrask Minor: Ram Charge at the fork
  race('rGrave', 'track01', 'nyla', 4, 0.8, 3.5),          // the Veil Graveyard: fifth to first
  race('rChoir', 'track08', 'k7', 3, 9.0, 3.5),            // the Silent Choir
  race('rTitans', 'track02', 'k7', 2, 0.6, 3.2),           // the Titans
  race('rHud', 'track10', 'nyla', 5, 10.5, 3.5, { ui: true }), // with the HUD: the phase dash in the Veil Heart
  race('rEmp', 'track05', 'k7', 3, 12.8, 3.6),             // Corvane: K-7's EMP among the doors (at 14.4 s)
  race('rEmp2', 'track08', 'k7', 2, 23.2, 3.6),            // the Silent Choir: K-7's EMP, the whole sphere (at 24.2 s)
];
// filmed on the game's top preset: more wreckage, a sharper sky, ambient occlusion
export const JOB = { w: W, h: H, fps: FPS, quality: 'ultra', segments: SEGMENTS };

// ---------------------------------------------------------------- words and cards (drawn in the game's own stylesheet)
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const fit = (t, max, k = 1500) => Math.min(max, Math.round(k / Math.max(1, String(t).length * 0.8)));
const GLOW = (c) => `text-shadow: 0 0 22px ${c}, 0 0 60px ${c}66, 0 3px 10px #000`;
const SPACE = 'background: radial-gradient(ellipse 50% 42% at 50% 50%, rgba(78, 22, 110, .55), rgba(5, 1, 12, 0) 72%), #05010c;';
const stack = ({ kicker = '', title, sub = '', color = 'var(--pink)', size }) => `
  ${kicker ? `<div style="font-family: var(--mono); font-weight: 700; font-size: 34px; letter-spacing: .36em; margin-right: -.36em; color: ${color}; text-shadow: 0 0 14px #000, 0 2px 6px #000, 0 0 2px #000">${esc(kicker)}</div>` : ''}
  <div style="font-family: var(--sans); font-weight: 900; font-size: ${size ?? fit(title, 92)}px; letter-spacing: .14em; margin-right: -.14em; color: #fff; ${GLOW(color)}; white-space: nowrap">${esc(title)}</div>
  <i style="display: block; width: 150px; height: 4px; background: ${color}; box-shadow: 0 0 14px ${color}"></i>
  ${sub ? `<div style="font-family: var(--sans); font-weight: 600; font-size: 46px; letter-spacing: .03em; color: var(--text); text-shadow: 0 2px 10px #000, 0 0 3px #000">${esc(sub)}</div>` : ''}`;
const col = 'position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; gap: 22px;';
/** a title card: words on the game's deep violet */
const card = (id, o) => ({ id, html: `<div style="${col} justify-content: center; ${SPACE}">${stack(o)}</div>` });
/** words over a shot: low in the frame (or mid), on a soft shadow so they read over anything */
const words = (id, o) => ({ id, transparent: true, html: `<div style="${col} justify-content: ${o.mid ? 'center' : 'flex-end'}; padding-bottom: ${o.mid ? 0 : 120}px;
  background: radial-gradient(ellipse 46% 22% at 50% ${o.mid ? 50 : 80}%, rgba(0, 0, 0, .5), rgba(0, 0, 0, 0) 100%)">${stack(o)}</div>` });
/** one big word for an ability, its name under it */
const big = (id, word, name, color) => ({ id, transparent: true, html: `<div style="${col} justify-content: center; gap: 10px">
  <div style="font-family: var(--sans); font-weight: 900; font-size: 200px; letter-spacing: .3em; margin-right: -.3em; color: #fff; ${GLOW(color)}">${esc(word)}</div>
  <div style="font-family: var(--mono); font-weight: 700; font-size: 44px; letter-spacing: .42em; margin-right: -.42em; color: ${color}; text-shadow: 0 0 14px #000, 0 2px 6px #000, 0 0 2px #000">${esc(name)}</div></div>` });
/** a mentor's name, low on the left (or the right), clear of the scenes' letterbox */
const tag = (id, name, people, place, color, side = 'left') => {
  const r = side === 'right';
  return { id, transparent: true, html: `<div style="position: absolute; ${side}: 110px; bottom: 180px; padding: 14px 30px 16px; text-align: ${side};
    border-${side}: 6px solid ${color}; background: linear-gradient(${r ? 270 : 90}deg, rgba(5, 1, 12, .62), rgba(5, 1, 12, .4) 60%, rgba(5, 1, 12, 0))">
    <div style="font-family: var(--sans); font-weight: 900; font-size: 64px; letter-spacing: .08em; color: #fff; ${GLOW(color)}">${esc(name)}</div>
    <div style="font-family: var(--mono); font-weight: 700; font-size: 34px; letter-spacing: .2em; color: ${color}; margin-top: 8px; text-shadow: 0 2px 6px #000, 0 0 2px #000">${esc(people)}</div>
    <div style="font-family: var(--sans); font-weight: 600; font-size: 34px; color: var(--text); margin-top: 6px; text-shadow: 0 2px 6px #000">${esc(place)}</div></div>` };
};
/** the title screen's logo (h1.logo and .brand .sub, the game's own CSS) */
const logo = (id, { cta = '', line = '' } = {}) => ({ id, html: `<div style="${col} justify-content: center; ${SPACE} --u: 12px">
  <div class="brand" style="display: flex; flex-direction: column; align-items: center">
    <h1 class="logo" style="font-size: 172px">SPACE<span>WASTERS</span></h1>
    <div class="sub" style="font-size: 48px; margin-top: 10px"><i></i><b>WRECK RACING</b><i></i></div></div>
  ${line ? `<div style="font-family: var(--sans); font-weight: 600; font-size: 44px; color: var(--text); margin-top: 40px; text-shadow: 0 2px 10px #000">${esc(line)}</div>` : ''}
  ${cta ? `<div style="font-family: var(--mono); font-weight: 700; font-size: 50px; letter-spacing: .3em; margin-right: -.3em; color: var(--gold); margin-top: ${line ? 18 : 46}px; text-shadow: 0 0 18px #ff7a2a">${esc(cta)}</div>` : ''}</div>` });

const PINK = 'var(--pink)', CYAN = 'var(--cyan)', GOLD = 'var(--gold)';
const PEOPLE = { belt: '#ff8a3a', coalition: '#7fc8ff', thrask: '#ff7048', choir: '#3ff0ff' };
export const GRAPHICS = [
  words('w_ago', { kicker: 'TWELVE YEARS AGO', title: "THE BATTLE OF LYRA'S VEIL", mid: true }),
  words('w_talk', { title: 'TWO FLEETS CAME TO TALK', size: 64 }),
  card('c_nobody', { title: 'NOBODY AGREES', sub: 'on who fired first.' }),
  card('c_later', { title: 'TWELVE YEARS LATER', color: CYAN, size: 72 }),
  words('w_owns', { kicker: 'THE WRECKS ARE STILL OUT THERE', title: 'FIRST SHIP TO THE WRECK OWNS IT', color: GOLD, size: 62 }),
  logo('c_title'),
  words('w_race', { title: 'RACE THE WRECKAGE OF A WAR', size: 66 }),
  words('w_circuits', { kicker: 'THE VEIL CHAMPIONSHIP', title: '10 CIRCUITS', sub: 'through the graveyards of the war', color: GOLD }),
  words('w_trial', { kicker: 'TIME TRIAL', title: 'RACE YOUR OWN GHOST', color: CYAN, size: 66 }),
  big('b_hook', 'HOOK', 'TOW HOOK', '#ff8a3a'),
  big('b_phase', 'PHASE', 'PHASE DASH', '#ff4fb0'),
  big('b_ram', 'RAM', 'RAM CHARGE', '#b5d45a'),
  big('b_jam', 'JAM', 'EMP PULSE', '#3ff0ff'),
  card('c_people', { kicker: 'CHOOSE YOUR PEOPLE', title: 'FOUR PEOPLES. FOUR MENTORS.', sub: 'and every one of them tells it differently', color: PINK, size: 72 }),
  tag('t_vex', 'VEX CORRADO', 'ASHFALL BELT UNION', 'her salvage workshop', PEOPLE.belt, 'right'),
  tag('t_nyla', 'NYLA VOS', 'COALITION 7TH FLEET', 'her flight deck', PEOPLE.coalition),
  tag('t_grokk', 'GROKK MARR', 'THRASK HEGEMONY', 'his engineering bay', PEOPLE.thrask),
  tag('t_k7', 'K-7', 'THE CHOIR', 'its control assembly', PEOPLE.choir),
  words('w_garage', { title: 'SALVAGE IT. BOLT IT ON. WIN.', size: 62, color: GOLD }),
  card('c_truth', { title: 'WHAT REALLY HAPPENED', sub: "at Lyra's Veil?", color: PINK }),
  logo('c_end', { line: 'Anti-gravity racing through the wreckage of a war', cta: 'WISHLIST ON STEAM' }),
];

// ---------------------------------------------------------------- the cut
export const BPM = 128, BEAT = 60 / BPM, BAR = BEAT * 4;
/** the edit list (compose.mjs): `from` is seconds into the shot's own frames */
export function edit() {
  const S = (shot, from, dur, o = {}) => ({ shot, from, dur, ...o }), C = (card, dur, o = {}) => ({ card, dur, ...o });
  const open = [
    S('opA', 0.0, 4.7, { fadeIn: 1.2, text: 'w_ago', textAt: [0.9, 4.5] }),          // the nebula, both fleets small
    S('opA', 10.7, 2.3, { text: 'w_talk', textAt: [0.15, 2.3] }),                     // up the Dauntless's flank, past her name
    S('opA', 16.4, 1.3),                                                                // among the wing, the Thrask line across the gap
    C('c_nobody', 2.2, { fadeIn: 0.15, fadeOut: 0.15 }),
    S('opB', 0.0, 1.4, { flash: 0.3 }),                                                 // it all erupts
    S('opB', 6.6, 2.7),                                                                 // STARBREAK-2: Nyla is hit, ejects, her pod
    S('opB', 13.0, 1.6),                                                                // the torpedo
    S('opB', 15.4, 3.0, { fadeOut: 0.7 }),                                              // the Dauntless breaks
    C('c_later', 1.6, { fadeIn: 0.3, fadeOut: 0.3 }),
    S('opC', 0.0, 2 * BAR + 1.0, { fadeIn: 0.6, text: 'w_owns', textAt: [1.0, 2 * BAR + 0.9] }), // today: the racers dive past for the wreck
  ];
  const title = [C('c_title', 2 * BAR)];
  const montage = [
    S('introK7', 0.0, 2 * BAR),                                                         // the pre-race intro: K-7's card, the swoop
    S('rGrave', 0.2, BAR, { text: 'w_race', textAt: [0.05, BAR + 0.1] }),
    S('rAsh', 0.4, BAR),
    S('rVeilSide', 0.3, BAR),
    S('rHalcyon', 0.4, BAR, { text: 'w_circuits', textAt: [0.05, BAR] }),
    S('rTrial', 0.4, BAR, { text: 'w_trial', textAt: [0.05, BAR] }),
    S('rTitans', 0.3, BAR / 2), S('rChoir', 0.5, BAR / 2),
    S('rVeil', 0.6, BAR),
  ];
  const abilities = [
    S('rHook', 1.2, BAR, { text: 'b_hook', textAt: [0.05, BAR] }),
    S('rPhase', 0.8, BAR, { text: 'b_phase', textAt: [0.05, BAR] }),
    S('rRam', 0.8, BAR, { text: 'b_ram', textAt: [0.05, BAR] }),
    S('rEmp2', 0.3, BAR, { text: 'b_jam', textAt: [0.05, BAR] }),
  ];
  const story = [
    C('c_people', 1.5 * BAR, { fadeIn: 0.2, fadeOut: 0.2 }),
    S('mBelt', 0.6, BAR, { text: 't_vex' }), S('mCoal', 0.6, BAR, { text: 't_nyla' }),
    S('mThrask', 0.6, BAR, { text: 't_grokk' }), S('mChoir', 0.6, BAR, { text: 't_k7' }),
    S('garage', 0.5, BAR, { text: 'w_garage' }),
  ];
  const climax = [
    S('rHud', 0.3, BAR), S('rThrask', 0.6, BAR / 2), S('rEmp', 2.4, BAR / 2), S('rHook', 2.6, BAR, { fadeOut: 0.25 }),
    C('c_truth', BAR + BEAT, { fadeIn: 0.2, fadeOut: 0.3 }),
    C('c_end', 6.0, { fadeIn: 0.4, fadeOut: 1.2 }),
  ];
  // the shots' own sound: the battle on its own in the opening, under the music after the title
  for (const e of open) if (e.shot) e.gain = -3;
  for (const e of [...montage, ...abilities, ...climax]) if (e.shot) e.gain = -6;
  for (const e of story) if (e.shot) e.gain = -8;
  const edl = [...open, ...title, ...montage, ...abilities, ...story, ...climax];
  const at = (list) => edl.indexOf(list[0]) >= 0 ? edl.slice(0, edl.indexOf(list[0])).reduce((t, e) => t + e.dur, 0) : 0;
  return { edl, marks: { title: at(title), montage: at(montage), abilities: at(abilities), story: at(story), climax: at(climax), truth: at([climax[4]]), end: at([climax[5]]), total: edl.reduce((t, e) => t + e.dur, 0) } };
}

// ---------------------------------------------------------------- the sound: one bed of the game's music, and hits
/** the Veil Heart's chord loop (D Bb F C) at 128: the championship final's own music */
const BED = { roots: [50, 46, 53, 48], bpm: BPM, secs: 2 * BAR + 0.1 };
const HITS = { great: [['greatPulse', []]], explode: [['explode', []]], boom: [['boom', [1]]], pulse: [['heartPulse', [1]]], k7: [['note', ['k7']]], swoosh: [['swoosh', []]] };
const VOL = { master: 0.8, music: 0.6, sfx: 0.8 };
/** sound logs that never came from a capture: the music bed and single sound effects, for replay.mjs */
function writeSoundLogs(dir, bedSecs) {
  const put = (name, data) => { mkdir(path.join(dir, name)); fs.writeFileSync(path.join(dir, name, 'audio.json'), JSON.stringify(data)); };
  const log = []; for (let i = 0; i < Math.ceil(bedSecs * 60); i++) log.push({ t: i / 60, m: 'updateMusic', a: [] });
  put('bed', { dur: bedSecs, start: 0, music: true, state: { musicOn: true, roots: BED.roots, bpm: BED.bpm, vol: VOL, duckLvl: 1 }, log });
  for (const [k, calls] of Object.entries(HITS)) put(k, { dur: 6, start: 0, state: { musicOn: false, vol: VOL, duckLvl: 1 }, log: calls.map(([m, a]) => ({ t: 0.05, m, a })) });
}
/** where a sound's first loud sample is (so a hit's attack lands on its cut) */
const onset = (file) => { const w = readWav(file), x = w.ch[0]; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 0.03) return i / w.sr; return 0; };

function layers(sfx, m) {
  const f = (k) => path.join(sfx, k, 'audio.wav'), hit = (k, at, gain = 0) => ({ file: f(k), at: at - onset(f(k)), gain });
  const bedAt = m.title - 2 * BAR - 0.1; // two bars creep in under the wreck today, then the title lands on a downbeat
  const t = (x) => x - bedAt;            // timeline to the bed's own time
  const bedEnd = m.end + 2.0;
  return [
    { file: f('bed'), at: bedAt, dur: bedEnd - bedAt + 0.4, edge: 0.4, gain: 4,
      lp: [[0, 260], [t(m.title) - 0.05, 2600], [t(m.title), 20000]],
      env: [[0, -16], [t(m.title) - 0.1, -6], [t(m.title), 0], [t(m.story) - 0.3, 0], [t(m.story) + 0.6, -6], [t(m.climax) - 0.4, -6], [t(m.climax), 0],
        [t(m.truth), -4], [t(m.end), -6], [t(bedEnd), -40]] },
    hit('boom', m.nobody, -2), hit('explode', m.erupt, -4),
    hit('great', m.title, 2), hit('pulse', m.abilities, -4), hit('pulse', m.climax, -2), hit('great', m.end, 0), hit('k7', m.end + 1.6, 4),
  ];
}

// ---------------------------------------------------------------- CLI
const o = args();
if (import.meta.url === `file://${process.argv[1]}`) {
  if (!o.port || !o.out) usage('node tools/media/trailer.mjs --port <dev server port> --out <dir> [--step capture|audio|cut] [--only a,b] [--redo] [--preview]');
  const out = path.resolve(o.out), only = o.only ? String(o.only).split(',') : null, step = o.step ?? 'all';
  const clips = mkdir(path.join(out, 'clips')), sfx = mkdir(path.join(out, 'sfx'));
  if (o.preview) {
    const dir = mkdir(path.join(out, 'preview'));
    await capture(JOB, { port: o.port, out: dir, only, scale: 1 / 3, every: 3, redo: !!o.redo });
    for (const s of SEGMENTS) {
      const d = path.join(dir, s.name); if (only && !only.includes(s.name) || !fs.existsSync(d)) continue;
      // a contact sheet: one picture every half second, numbered in half seconds
      execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-pattern_type', 'glob', '-framerate', '10', '-i', path.join(d, '*.jpg'),
        '-vf', "select='not(mod(n\\,5))',drawtext=text='%{n}':x=8:y=8:fontcolor=yellow:fontsize=20,tile=6x5", '-frames:v', '1', path.join(dir, s.name + '.sheet.jpg')]);
    }
    console.log('preview in', dir);
  } else {
    const { edl, marks } = edit();
    if (step === 'all' || step === 'capture') await capture(JOB, { port: o.port, out: clips, only, redo: !!o.redo });
    if (step === 'all' || step === 'audio') {
      const dirs = SEGMENTS.filter(s => !only || only.includes(s.name)).map(s => path.join(clips, s.name)).filter(d => fs.existsSync(path.join(d, 'audio.json')));
      writeSoundLogs(sfx, marks.end + 2.0 - (marks.title - 2 * BAR - 0.1) + 1);
      await replay(o.port, [...dirs, ...fs.readdirSync(sfx).map(k => path.join(sfx, k))]);
    }
    if (step === 'all' || step === 'cut') {
      // the moments the hits land on, besides the sections
      let t = 0; const at = {}; for (const e of edl) { if (e.card === 'c_nobody') at.nobody = t; if (e.shot === 'opB' && e.from === 0) at.erupt = t; t += e.dur; }
      const m = { ...marks, ...at };
      console.log('marks', Object.fromEntries(Object.entries(m).map(([k, v]) => [k, +v.toFixed(2)])));
      await compose({ port: o.port, edl, gfxList: GRAPHICS, clips, work: path.join(out, 'cut'), out: path.join(out, 'SpaceWasters-Trailer.mp4'), layers: layers(sfx, m), fps: FPS, w: W, h: H });
      console.log('wrote', path.join(out, 'SpaceWasters-Trailer.mp4'));
    }
  }
}
