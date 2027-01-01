import { beforeAll, describe, expect, it } from 'vitest';
import { PAD, actionText, assign, defaultBindings, keyName, sanitizeBindings, setKeyLayout, steerText, unassign } from '../src/core/bindings';
import { controlsFor } from '../src/data/controls';
import { defaultSave, migrate, serialize, deserialize } from '../src/core/save';
import { idleControls } from '../src/game/race';
import type { CaptureResult, Input as InputT } from '../src/core/input';

describe('bindings', () => {
  it('the defaults read as they always have, and the D-pad steers', () => {
    const b = defaultBindings();
    expect(steerText(b, 'kbd')).toBe('W A S D or arrow keys');
    expect(steerText(b, 'pad')).toBe('Left stick or D-pad');
    expect(actionText(b, 'kbd', 'boost')).toBe('Shift');
    expect(actionText(b, 'pad', 'boost')).toBe('RB or RT');
    expect(actionText(b, 'pad', 'brake')).toBe('LT or B');
    expect(controlsFor('kbd')).toEqual([['Steer', 'W A S D or arrow keys'], ['Boost', 'Shift, or hold the left mouse button'], ['Reserves', 'Q or F'], ['Brake', 'Space'], ['Ability', 'E, or the right mouse button'], ['Pause', 'Esc']]);
    expect(b.pad.left).toEqual([PAD.LEFT]);
  });

  it('a key taken from another action moves over; the only one swaps', () => {
    const b = defaultBindings();
    // Left Shift onto Brake: Boost still has Right Shift
    let r = assign(b, 'kbd', 'brake', 0, 'ShiftLeft');
    expect(r.ok).toBe(true);
    expect(r.bindings.kbd.brake).toEqual(['ShiftLeft']);
    expect(r.bindings.kbd.boost).toEqual(['ShiftRight']);
    expect(r.note).toMatch(/moved from Boost/);
    expect(b.kbd.brake).toEqual(['Space']); // the old set is never changed
    // E onto Brake's only slot: Ability had only E, so it takes Space
    r = assign(b, 'kbd', 'brake', 0, 'KeyE');
    expect(r.bindings.kbd.brake).toEqual(['KeyE']);
    expect(r.bindings.kbd.ability).toEqual(['Space']);
    expect(r.note).toMatch(/swapped with Ability/);
    // adding (not replacing) the only key of another action can't leave it with none
    r = assign(b, 'kbd', 'boost', 2, 'KeyE');
    expect(r.ok).toBe(false);
    expect(r.bindings).toBe(b);
  });

  it('adds up to three, takes one off but never the last, and keeps the game\'s own keys', () => {
    const b = defaultBindings();
    let r = assign(b, 'pad', 'ability', 2, PAD.X);
    expect(r.bindings.pad.ability).toEqual([PAD.Y, PAD.LB, PAD.X]);
    expect(assign(r.bindings, 'pad', 'ability', 3, PAD.R3).ok).toBe(false);
    r = unassign(r.bindings, 'pad', 'ability', 0);
    expect(r.bindings.pad.ability).toEqual([PAD.LB, PAD.X]);
    expect(unassign(b, 'kbd', 'brake', 0).ok).toBe(false);
    for (const k of ['Escape', 'F3', 'F12', 'Tab', 'MetaLeft']) expect(assign(b, 'kbd', 'boost', 0, k).ok).toBe(false);
    for (const i of [PAD.START, PAD.BACK, PAD.HOME]) expect(assign(b, 'pad', 'boost', 0, i).ok).toBe(false);
  });

  it('names keys as the keyboard prints them where it can', () => {
    expect(keyName('KeyW')).toBe('W');
    expect(keyName('ShiftLeft')).toBe('Left Shift');
    expect(keyName('Semicolon')).toBe(';');
    setKeyLayout(new Map([['KeyW', 'z'], ['Semicolon', 'm']]));
    expect(keyName('KeyW')).toBe('Z');
    expect(keyName('Semicolon')).toBe('M');
    expect(keyName('ArrowUp')).toBe('↑');
    setKeyLayout(null);
    const b = assign(defaultBindings(), 'kbd', 'left', 0, 'KeyJ').bindings;
    expect(steerText(b, 'kbd')).toBe('W J S D or arrow keys');
  });

  it('a save keeps its bindings, and broken ones are made safe', () => {
    const s = defaultSave();
    s.settings.bindings = assign(s.settings.bindings, 'kbd', 'boost', 0, 'KeyK').bindings;
    expect(deserialize(serialize(s)).settings.bindings.kbd.boost).toEqual(['KeyK', 'ShiftRight']);
    // a save from before the bindings, and other accessibility options: the defaults
    const old = migrate({ version: 8, settings: { master: 0.5 } });
    expect(old.settings.bindings).toEqual(defaultBindings());
    expect(old.settings.reduceFlashing).toBe(false);
    expect(old.settings.textScale).toBe(1);
    expect(migrate({ version: 8, settings: { textScale: 7, reduceFlashing: 'yes' } }).settings).toMatchObject({ textScale: 1, reduceFlashing: false });
    // junk, duplicates, reserved keys and empty actions
    const b = sanitizeBindings({ kbd: { left: ['KeyJ', 'KeyJ', 5, 'Escape'], right: ['KeyJ'], boost: 'x' }, pad: { brake: [PAD.START, 99, PAD.X], boost: [PAD.X] } });
    expect(b.kbd.left).toEqual(['KeyJ']);
    expect(b.kbd.right).toEqual(['KeyD', 'ArrowRight']); // its only key was Left's: the defaults
    expect(b.kbd.boost).toEqual(['ShiftLeft', 'ShiftRight']);
    expect(b.pad.brake).toEqual([PAD.X]);
    expect(b.pad.boost).toEqual([PAD.RB, PAD.RT]);
    expect(sanitizeBindings(null)).toEqual(defaultBindings());
  });

  it('a save from before the Reserves gives them the A button, and keeps every other choice', () => {
    const was = () => { const b = JSON.parse(JSON.stringify(defaultBindings())); for (const d of ['kbd', 'pad']) { delete b[d].reserve; delete b[d].voice; } b.pad.boost = [PAD.A, PAD.RB, PAD.RT]; return b; };
    expect(sanitizeBindings(was())).toEqual(defaultBindings());
    // Q on something else, along with another key: Q goes to the Reserves only if that something keeps one
    let b = was(); b.kbd.brake = ['Space', 'KeyQ']; b = sanitizeBindings(b);
    expect(b.kbd.brake).toEqual(['Space']); expect(b.kbd.reserve).toEqual(['KeyQ', 'KeyF']);
    b = was(); b.kbd.ability = ['KeyQ']; b = sanitizeBindings(b);
    expect(b.kbd.ability).toEqual(['KeyQ']); expect(b.kbd.reserve).toEqual(['KeyF']);
    // A alone on the boost: it stays there, and the Reserves take a free button
    b = was(); b.pad.boost = [PAD.A]; b = sanitizeBindings(b);
    expect(b.pad.boost).toEqual([PAD.A]); expect(b.pad.reserve).toEqual([PAD.X]);
    b = was(); b.kbd.ability = ['KeyQ']; b.kbd.brake = ['KeyF']; b = sanitizeBindings(b);
    expect(b.kbd).toMatchObject({ ability: ['KeyQ'], brake: ['KeyF'], reserve: ['KeyR'] });
    // once they have a button of their own, nothing moves
    const mine = assign(defaultBindings(), 'pad', 'boost', 0, PAD.X).bindings; expect(sanitizeBindings(mine)).toEqual(mine);
  });

  it('voice chat (1.51.0): an older save gives it V and X, or what is free, and keeps every other choice; it can be left with none', () => {
    const was = () => { const b = JSON.parse(JSON.stringify(defaultBindings())); for (const d of ['kbd', 'pad']) delete b[d].voice; return b; };
    expect(sanitizeBindings(was())).toEqual(defaultBindings());
    let b = was(); b.kbd.ability = ['KeyV']; b.pad.brake = [PAD.X]; b.pad.boost = [PAD.R3, PAD.RT]; b = sanitizeBindings(b);
    expect(b.kbd).toMatchObject({ ability: ['KeyV'], voice: ['KeyT'] });
    expect(b.pad).toMatchObject({ brake: [PAD.X], boost: [PAD.R3, PAD.RT], voice: [PAD.L3] });
    // it gives up its only key to another action, and can be taken off altogether: then it stays that way
    const d = defaultBindings(), given = assign(d, 'kbd', 'boost', 2, 'KeyV');
    expect(given.ok).toBe(true); expect(given.bindings.kbd).toMatchObject({ boost: ['ShiftLeft', 'ShiftRight', 'KeyV'], voice: [] });
    expect(sanitizeBindings(given.bindings)).toEqual(given.bindings);
    const off = unassign(d, 'pad', 'voice', 0);
    expect(off.ok).toBe(true); expect(sanitizeBindings(JSON.parse(JSON.stringify(off.bindings)))).toEqual(off.bindings);
    expect(actionText(off.bindings, 'pad', 'voice')).toBe('');
  });
});

// ------------------------------------------------------------------ the input module, with a stand-in window
type Listener = (e: Record<string, unknown>) => void;
const listeners = new Map<string, Listener[]>();
let pad: { connected: boolean; buttons: { pressed: boolean; value: number }[]; axes: number[] } | null = null;
const key = (type: 'keydown' | 'keyup', code: string, repeat = false) =>
  listeners.get(type)?.forEach(f => f({ code, repeat, target: null, preventDefault() { /* */ } }));
const press = (...on: number[]) => { pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i), value: on.includes(i) ? 1 : 0 })) }; };

describe('input', () => {
  let input: InputT;
  beforeAll(async () => {
    const g = globalThis as Record<string, unknown>;
    g.addEventListener = (t: string, f: Listener) => { listeners.set(t, [...(listeners.get(t) ?? []), f]); };
    Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
    const { Input } = await import('../src/core/input');
    input = new Input();
  });

  it('flies on the keys it is given', () => {
    input.bindings = assign(defaultBindings(), 'kbd', 'boost', 0, 'KeyK').bindings;
    key('keydown', 'KeyK');
    expect(input.raceControls(false, idleControls()).boost).toBe(true);
    key('keyup', 'KeyK');
    key('keydown', 'ShiftLeft');
    expect(input.raceControls(false, idleControls()).boost).toBe(false); // K took Left Shift's place
    key('keyup', 'ShiftLeft');
    key('keydown', 'KeyJ'); // not on anything
    expect(input.raceControls(false, idleControls())).toMatchObject({ steerX: 0, steerY: 0, boost: false });
    key('keyup', 'KeyJ');
    input.bindings = defaultBindings();
  });

  it('the D-pad steers and climbs, and the stick wins when pushed', () => {
    press(PAD.LEFT, PAD.UP); input.poll(0.016);
    expect(input.raceControls(false, idleControls())).toMatchObject({ steerX: -1, steerY: 1 });
    pad!.axes[0] = 0.8; input.poll(0.016);
    expect(input.raceControls(false, idleControls()).steerX).toBeGreaterThan(0.5);
    press(PAD.LT); pad!.buttons[PAD.LT].value = 0.4; input.poll(0.016);
    expect(input.raceControls(false, idleControls()).brake).toBeCloseTo(0.4); // analogue
    press(); input.poll(0.016);
  });

  it('waits for a fresh key or button, and nothing else reacts meanwhile', () => {
    const navs: string[] = []; input.onNav(a => navs.push(a));
    const got: CaptureResult[] = [];
    input.capture('kbd', r => got.push(r));
    expect(input.capturing).toBe(true);
    key('keydown', 'ArrowDown');
    expect(got).toEqual([{ set: 'ArrowDown' }]);
    expect(navs).toEqual([]); // the arrow did not move the menu
    expect(input.capturing).toBe(false);
    key('keyup', 'ArrowDown');
    input.capture('kbd', r => got.push(r)); key('keydown', 'Escape');
    input.capture('kbd', r => got.push(r)); key('keydown', 'Backspace');
    expect(got.slice(1)).toEqual([{ cancel: true }, { clear: true }]);
    // a controller: the A still held from opening the wait is not the answer; the next press is
    press(PAD.A); input.poll(0.016);
    navs.length = 0;
    const pg: CaptureResult[] = [];
    input.capture('pad', r => pg.push(r));
    input.poll(0.016);
    expect(pg).toEqual([]);
    press(PAD.A, PAD.X); input.poll(0.016);
    expect(pg).toEqual([{ set: PAD.X }]);
    expect(navs).toEqual([]);
    press(); input.poll(0.016);
    input.capture('pad', r => pg.push(r));
    press(PAD.START); input.poll(0.016);
    expect(pg[1]).toEqual({ cancel: true });
    press(); input.poll(0.016);
  });

  it('the ability tap follows its key', () => {
    input.bindings = assign(defaultBindings(), 'kbd', 'ability', 0, 'KeyQ').bindings;
    input.perkTap = false; key('keydown', 'KeyE'); key('keyup', 'KeyE');
    expect(input.perkTap).toBe(false);
    key('keydown', 'KeyQ'); key('keyup', 'KeyQ');
    expect(input.perkTap).toBe(true);
    input.bindings = defaultBindings();
  });

  it('the A that closed a menu burns no Reserves until it has been let go; a quick tap in the race counts', () => {
    const res = () => input.raceControls(false, idleControls()).reserve;
    input.bindings = defaultBindings(); input.inRace = false; input.reserveTap = false;
    press(PAD.A); input.poll(0.016); input.inRace = true;
    expect(res()).toBe(false); input.poll(0.016); expect(res()).toBe(false); // still held from the menu
    press(); input.poll(0.016); expect(res()).toBe(false);
    press(PAD.A); input.poll(0.016); expect(res()).toBe(true);
    press(); input.poll(0.016); expect(res()).toBe(false);
    // down and up again between two frames
    key('keydown', 'KeyF'); key('keyup', 'KeyF'); expect(res()).toBe(true);
    input.reserveTap = false; expect(res()).toBe(false);
    // the same tap in a menu is no tap in the race
    input.inRace = false; key('keydown', 'KeyF'); key('keyup', 'KeyF'); input.inRace = true; expect(res()).toBe(false);
    input.inRace = false;
  });
});
