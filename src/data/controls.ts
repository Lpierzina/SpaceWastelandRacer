/** Every control, for keyboard and mouse, gamepad and touch: the Controls screen, the explainer and the first-race card. */
import { actionText, defaultBindings, steerText, type Bindings } from '../core/bindings';

export interface ControlRow { action: string; kbd: string; pad: string; touch: string }

/** the rows as the player has the race controls set (Settings › Controls); Pause and the menus never change */
export function controlRows(b: Bindings = defaultBindings()): ControlRow[] {
  return [
    { action: 'Steer (turn the nose, climb and dive)', kbd: steerText(b, 'kbd'), pad: steerText(b, 'pad'), touch: 'Tilt the device like a wheel, or drag on the left half' },
    { action: 'Boost', kbd: `${actionText(b, 'kbd', 'boost')}, or hold the left mouse button`, pad: actionText(b, 'pad', 'boost'), touch: 'BOOST button' },
    { action: 'Reserves (never refill; tap in a near miss for a trick)', kbd: actionText(b, 'kbd', 'reserve'), pad: actionText(b, 'pad', 'reserve'), touch: 'RESERVES button' },
    { action: 'Brake', kbd: actionText(b, 'kbd', 'brake'), pad: actionText(b, 'pad', 'brake'), touch: 'BRAKE button' },
    { action: 'Ability (3 charges, which come back with time and laps)', kbd: `${actionText(b, 'kbd', 'ability')}, or the right mouse button`, pad: actionText(b, 'pad', 'ability'), touch: 'Ability button' },
    { action: 'Pause', kbd: 'Esc', pad: 'Start', touch: 'II at the top' },
    { action: 'Menus', kbd: 'Arrows and Enter, Esc to go back, or the mouse', pad: 'D-pad or stick and A, B to go back', touch: 'Tap; ‹ Back to go back' },
  ];
}

/** the short version for one device (first-race card, campaign explainer): steer, boost, reserves, brake, ability, pause */
export const controlsFor = (dev: 'kbd' | 'pad' | 'touch', b: Bindings = defaultBindings()): [string, string][] =>
  controlRows(b).slice(0, 6).map(r => [r.action.replace(/ \(.*\)$/, ''), dev === 'pad' ? r.pad : dev === 'touch' ? r.touch : r.kbd]);
