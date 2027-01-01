/**
 * Remappable race controls (Settings › Controls). Menus keep their fixed keys and buttons (arrows or W A S D, Enter,
 * Esc; the D-pad or stick, A, B), and the mouse keeps left = boost, right = ability, so a player can always find
 * their way back to this screen however the race controls are set.
 */
export type BindAction = 'left' | 'right' | 'up' | 'down' | 'brake' | 'boost' | 'reserve' | 'ability' | 'voice';
export type BindDevice = 'kbd' | 'pad';
/** keyboard: KeyboardEvent.code values (where the key is, not what it prints); gamepad: standard-mapping button indices */
export interface Bindings { kbd: Record<BindAction, string[]>; pad: Record<BindAction, number[]> }

export const BIND_ACTIONS: BindAction[] = ['left', 'right', 'up', 'down', 'brake', 'boost', 'reserve', 'ability', 'voice'];
export const BIND_LABEL: Record<BindAction, string> = {
  left: 'Turn left', right: 'Turn right', up: 'Climb', down: 'Dive', brake: 'Brake', boost: 'Boost', reserve: 'Reserves', ability: 'Ability', voice: 'Voice chat',
};
/** nobody needs it to race: it can be left with no key or button, and gives up its only one to another action */
export const optional = (a: BindAction) => a === 'voice';
/** at most this many keys or buttons on one action, per device */
export const MAX_BINDS = 3;

/** standard gamepad mapping */
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, HOME: 16 };

export const defaultBindings = (): Bindings => ({
  kbd: {
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
    brake: ['Space'], boost: ['ShiftLeft', 'ShiftRight'], reserve: ['KeyQ', 'KeyF'], ability: ['KeyE'], voice: ['KeyV'],
  },
  pad: {
    left: [PAD.LEFT], right: [PAD.RIGHT], up: [PAD.UP], down: [PAD.DOWN],
    brake: [PAD.LT, PAD.B], boost: [PAD.RB, PAD.RT], reserve: [PAD.A], ability: [PAD.Y, PAD.LB], voice: [PAD.X],
  },
});

/** keys that stay with the game and the system: pause and back, the debug readout, full screen, Steam's screenshot key, the OS keys */
export function reservedKey(code: string): boolean {
  return code === 'Escape' || code === 'Tab' || code === 'Backspace' || code === 'Delete' || /^F\d+$/.test(code)
    || code.startsWith('Meta') || code.startsWith('OS') || code === 'ContextMenu' || code === 'PrintScreen' || code === '' || code === 'Unidentified';
}
/** Start pauses, View opens the debug readout, the guide button belongs to the system */
export const reservedButton = (i: number) => i === PAD.START || i === PAD.BACK || i === PAD.HOME;

/** keys whose name is the same on every layout */
const KEY_NAMES: Record<string, string> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Enter: 'Enter', NumpadEnter: 'Num Enter',
  ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl',
  AltLeft: 'Left Alt', AltRight: 'Right Alt', CapsLock: 'Caps Lock', Insert: 'Insert', Home: 'Home', End: 'End',
  PageUp: 'Page Up', PageDown: 'Page Down', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *',
  NumpadDivide: 'Num /', NumpadDecimal: 'Num .',
};
/** what the other keys print on a US keyboard, where the layout can't be read */
const US_KEYS: Record<string, string> = {
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']',
  Minus: '-', Equal: '=', Backquote: '`', IntlBackslash: '\\',
};
/** what the keys print on this keyboard (navigator.keyboard's layout map, where there is one): KeyW is Z on a French keyboard */
let layout: { get(code: string): string | undefined } | null = null;
export function setKeyLayout(m: { get(code: string): string | undefined } | null) { layout = m; }

export function keyName(code: string): string {
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (/^Numpad\d$/.test(code)) return `Num ${code.slice(6)}`;
  const printed = layout?.get(code);
  if (printed && printed.trim()) return printed.toUpperCase();
  if (US_KEYS[code]) return US_KEYS[code];
  const m = /^(?:Key([A-Z])|Digit(\d))$/.exec(code);
  return m ? m[1] ?? m[2] : code;
}
const BUTTON_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →', 'Guide'];
export const buttonName = (i: number) => BUTTON_NAMES[i] ?? `Button ${i + 1}`;
export const bindName = (dev: BindDevice, v: string | number) => (dev === 'kbd' ? keyName(String(v)) : buttonName(Number(v)));

type Inputs = (string | number)[];
const list = (b: Bindings, dev: BindDevice, a: BindAction): Inputs => b[dev][a] as Inputs;
const copy = (b: Bindings): Bindings => ({
  kbd: Object.fromEntries(BIND_ACTIONS.map(a => [a, [...b.kbd[a]]])) as Bindings['kbd'],
  pad: Object.fromEntries(BIND_ACTIONS.map(a => [a, [...b.pad[a]]])) as Bindings['pad'],
});
/** the action a key or button is on, if any */
export const boundTo = (b: Bindings, dev: BindDevice, v: string | number): BindAction | null =>
  BIND_ACTIONS.find(a => list(b, dev, a).includes(v)) ?? null;

export interface BindResult { bindings: Bindings; ok: boolean; note: string }

/**
 * Put a key or button in one of an action's slots (slot = its current count adds one). One taken from another action
 * leaves it; if that was the other action's only one, the two swap, so no action is ever left without any (but for voice chat, which can be).
 */
export function assign(b: Bindings, dev: BindDevice, action: BindAction, slot: number, v: string | number): BindResult {
  const name = bindName(dev, v);
  if (dev === 'kbd' ? reservedKey(String(v)) : reservedButton(Number(v))) return { bindings: b, ok: false, note: `${name} can't be changed: it stays with the game` };
  const out = copy(b), mine = list(out, dev, action);
  const old = mine[slot] as string | number | undefined;
  if (old === v) return { bindings: b, ok: true, note: '' };
  if (mine.includes(v)) { // already on this action in another slot: the two slots trade places
    const j = mine.indexOf(v);
    if (old === undefined) return { bindings: b, ok: true, note: '' };
    mine[j] = old; mine[slot] = v;
    return { bindings: out, ok: true, note: '' };
  }
  if (old === undefined && mine.length >= MAX_BINDS) return { bindings: b, ok: false, note: `${BIND_LABEL[action]} already has ${MAX_BINDS}` };
  let note = '';
  const other = boundTo(out, dev, v);
  if (other) {
    const theirs = list(out, dev, other);
    const k = theirs.indexOf(v);
    if (theirs.length > 1 || optional(other)) { theirs.splice(k, 1); note = `${name} moved from ${BIND_LABEL[other]}`; }
    else if (old !== undefined) { theirs[k] = old; note = `${name} swapped with ${BIND_LABEL[other]}, which is on ${bindName(dev, old)} now`; }
    else return { bindings: b, ok: false, note: `${name} is the only one on ${BIND_LABEL[other]}: change that first` };
  }
  if (old === undefined) mine.push(v); else mine[slot] = v;
  return { bindings: out, ok: true, note };
}

/** take a key or button off an action (never its last one, but for voice chat's) */
export function unassign(b: Bindings, dev: BindDevice, action: BindAction, slot: number): BindResult {
  const mine = list(b, dev, action);
  if (slot >= mine.length) return { bindings: b, ok: false, note: '' };
  if (mine.length <= 1 && !optional(action)) return { bindings: b, ok: false, note: `${BIND_LABEL[action]} needs at least one` };
  const out = copy(b); list(out, dev, action).splice(slot, 1);
  return { bindings: out, ok: true, note: `${bindName(dev, mine[slot])} taken off ${BIND_LABEL[action]}` };
}

/** a save's bindings, made safe: known inputs only, none on two actions, none reserved, none empty (empty → the default) */
export function sanitizeBindings(v: unknown): Bindings {
  const def = defaultBindings();
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const one = <T extends string | number>(dev: BindDevice, ok: (x: unknown) => x is T): Record<BindAction, T[]> => {
    const src = { ...(r[dev] && typeof r[dev] === 'object' ? r[dev] : {}) } as Record<string, unknown>;
    // a save from before the Reserves (1.43.0): the A button was a third one for the boost, and is theirs now. If it (or Q
    // and F) is the only one on something, they take the first that is free instead: nobody's own layout is thrown away
    if (Object.keys(src).length && !Array.isArray(src.reserve)) {
      const on = (x: T) => BIND_ACTIONS.filter(a => Array.isArray(src[a]) && (src[a] as unknown[]).includes(x));
      const free = (x: T) => on(x).every(a => (src[a] as unknown[]).length > 1);
      const want = (def[dev].reserve as T[]).filter(free), spare = (dev === 'pad' ? [PAD.X, PAD.L3, PAD.R3] : ['KeyR', 'KeyC', 'KeyV', 'KeyX']) as T[];
      const take = want.length ? want : spare.filter(x => !on(x).length).slice(0, 1);
      for (const a of BIND_ACTIONS) if (Array.isArray(src[a])) src[a] = (src[a] as unknown[]).filter(x => !take.includes(x as T));
      src.reserve = take;
    }
    // ... and from before voice chat (1.51.0): V and X, or whatever is free
    if (Object.keys(src).length && !Array.isArray(src.voice)) {
      const taken = (x: T) => BIND_ACTIONS.some(a => Array.isArray(src[a]) && (src[a] as unknown[]).includes(x));
      const spare = (dev === 'pad' ? [PAD.X, PAD.L3, PAD.R3, PAD.LB, PAD.Y] : ['KeyV', 'KeyT', 'KeyB', 'KeyG', 'KeyN', 'KeyC', 'KeyX', 'KeyZ', 'KeyR']) as T[];
      src.voice = spare.filter(x => !taken(x)).slice(0, 1);
    }
    const used = new Set<T>();
    const res = {} as Record<BindAction, T[]>;
    for (const a of BIND_ACTIONS) {
      const xs = Array.isArray(src[a]) ? (src[a] as unknown[]).filter(ok) : [];
      res[a] = [...new Set(xs)].filter(x => !used.has(x)).slice(0, MAX_BINDS);
      res[a].forEach(x => used.add(x));
    }
    // an empty action gets its defaults back (those still free); if it can't, the whole device goes back to the defaults
    for (const a of BIND_ACTIONS) if (!res[a].length && !(optional(a) && Array.isArray(src[a]))) {
      res[a] = (def[dev][a] as T[]).filter(x => !used.has(x));
      res[a].forEach(x => used.add(x));
      if (!res[a].length) return def[dev] as Record<BindAction, T[]>;
    }
    return res;
  };
  const isKey = (x: unknown): x is string => typeof x === 'string' && x.length < 40 && !reservedKey(x);
  const isBtn = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 32 && !reservedButton(x as number);
  return { kbd: one('kbd', isKey), pad: one('pad', isBtn) };
}

export const sameBindings = (a: Bindings, b: Bindings, dev: BindDevice) => BIND_ACTIONS.every(k => list(a, dev, k).join() === list(b, dev, k).join());

/** the four steering directions as the Controls table and the How to play card say them: "W A S D or ↑ ← ↓ →" */
export function steerText(b: Bindings, dev: BindDevice): string {
  const order: BindAction[] = dev === 'kbd' ? ['up', 'left', 'down', 'right'] : ['up', 'down', 'left', 'right'];
  if (dev === 'pad' && order.every((a, i) => list(b, 'pad', a).length === 1 && b.pad[a][0] === [PAD.UP, PAD.DOWN, PAD.LEFT, PAD.RIGHT][i])) return 'Left stick or D-pad';
  const n = list(b, dev, 'up').length;
  if (order.every(a => list(b, dev, a).length === n)) {
    const sets = Array.from({ length: n }, (_, i) => order.map(a => bindName(dev, list(b, dev, a)[i])).join(dev === 'kbd' ? ' ' : ', '))
      .map(x => (x === '↑ ← ↓ →' ? 'arrow keys' : x));
    return (dev === 'pad' ? 'Left stick or ' : '') + sets.join(' or ');
  }
  return (dev === 'pad' ? 'Left stick; ' : '') + order.map(a => `${BIND_LABEL[a].toLowerCase()} ${list(b, dev, a).map(x => bindName(dev, x)).join('/')}`).join(', ');
}
/** "Shift" when both shifts are on the action, else every key's name: "RB or RT" */
export function actionText(b: Bindings, dev: BindDevice, a: BindAction): string {
  let names = list(b, dev, a).map(x => bindName(dev, x));
  if (dev === 'kbd' && names.includes('Left Shift') && names.includes('Right Shift')) names = ['Shift', ...names.filter(x => !x.endsWith(' Shift'))];
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}
