import type { Device } from './input';

/**
 * Flight help, for touch screens only (1.47.0). A phone held in the hands is a far coarser stick than a controller's, so a
 * co-pilot (game/copilot.ts) draws the player's steering `pull` of the way to the stick that would fly the next gate.
 * `slack`: how many units outside a gate still count (a wing through the ring).
 */
export type FlightHelp = 'off' | 'light' | 'full';
export const FLIGHT_HELP: Record<FlightHelp, { label: string; pull: number; slack: number }> = {
  off: { label: 'OFF', pull: 0, slack: 0 },
  light: { label: 'LIGHT', pull: 0.25, slack: 3 },
  full: { label: 'FULL', pull: 0.5, slack: 5 },
};
/** weakest first */
export const FLIGHT_HELPS: readonly FlightHelp[] = ['off', 'light', 'full'];

/** the help a player gets: none with keys, a mouse or a controller, and none in the desktop game, whatever its screen can do */
export const flightHelp = (set: FlightHelp, device: Device, kind: 'web' | 'desktop' | 'android') =>
  FLIGHT_HELP[device === 'touch' && kind !== 'desktop' ? set : 'off'];
