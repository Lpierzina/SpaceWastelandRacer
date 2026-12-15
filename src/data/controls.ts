/** Every control, for keyboard and mouse, gamepad and touch: the Controls screen, the explainer and the first-race card. */
export interface ControlRow { action: string; kbd: string; pad: string; touch: string }

export const CONTROLS: ControlRow[] = [
  { action: 'Steer (turn the nose, climb and dive)', kbd: 'W A S D or arrow keys', pad: 'Left stick or D-pad', touch: 'Tilt the device like a wheel, or drag on the left half' },
  { action: 'Boost', kbd: 'Shift, or hold the left mouse button', pad: 'A, RB or RT', touch: 'BOOST button' },
  { action: 'Brake', kbd: 'Space', pad: 'LT or B', touch: 'BRAKE button' },
  { action: 'Ability (once per lap)', kbd: 'E, or the right mouse button', pad: 'Y or LB', touch: 'Ability button' },
  { action: 'Pause', kbd: 'Esc', pad: 'Start', touch: 'II at the top' },
  { action: 'Menus', kbd: 'Arrows and Enter, Esc to go back, or the mouse', pad: 'D-pad or stick and A, B to go back', touch: 'Tap; ‹ Back to go back' },
];

/** the short version for one device (first-race card, campaign explainer): steer, boost, brake, ability, pause */
export const controlsFor = (dev: 'kbd' | 'pad' | 'touch'): [string, string][] =>
  CONTROLS.slice(0, 5).map(r => [r.action.replace(/ \(.*\)$/, ''), dev === 'pad' ? r.pad : dev === 'touch' ? r.touch : r.kbd]);
