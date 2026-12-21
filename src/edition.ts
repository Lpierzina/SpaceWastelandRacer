/**
 * Which edition this build is. `npm run build:demo` sets VITE_DEMO=1 and builds the free demo: the whole game, with
 * the campaign held to its first two circuits and Quick Race to their two tracks. Online races stay open on every
 * track: they fly stock ships and pay no credits, so they give away nothing the campaign sells, and browser players
 * fill the rooms the full game's players race in.
 *
 * The demo never cuts a save down. A save that went further (in the full game, or the free web version before the
 * demo) keeps everything; the demo only stops at circuit 3. Settings › Save data exports it for the full game.
 */
export const DEMO: boolean = import.meta.env.VITE_DEMO === '1';

/** campaign circuits playable in the demo: 1 and 2 */
export const DEMO_CIRCUITS = 2;

/** Quick Race tracks in the demo: those of circuits 1 and 2 (test/edition.test.ts keeps the two in step) */
export const DEMO_TRACKS: readonly string[] = ['track01', 'track02'];

/** the full game's store page, once it exists (VITE_STEAM_URL at build time); until then the demo says "coming to Steam" */
const url = String(import.meta.env.VITE_STEAM_URL ?? '');
export const STEAM_URL: string = /^https:\/\/[^\s"'<>]+$/.test(url) ? url : '';

/** a circuit the player may race in this edition (1-based number) */
export const circuitInEdition = (n: number, demo = DEMO) => !demo || n <= DEMO_CIRCUITS;

/** a track open in Quick Race in this edition (online races use every track) */
export const quickRaceOpen = (trackId: string, demo = DEMO) => !demo || DEMO_TRACKS.includes(trackId);
