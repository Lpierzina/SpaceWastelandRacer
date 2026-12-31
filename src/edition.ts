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

/**
 * The phone app from Google Play is the same game held to the same part, until the full game is bought inside it: there
 * the limits lift while the game runs (main.ts asks the app's shop, platform/types.ts). Every other build is one or the
 * other for good.
 */
let free = DEMO;
/** held to the free part, now */
export const isFree = () => free;
export function setFree(on: boolean) { free = DEMO || on; }
/** what to call the free part: it is only a demo where the full game is another download */
export const freeName = () => (DEMO ? 'demo' : 'free version');

/** campaign circuits playable in the demo (and the free version on phones): 1 and 2 */
export const DEMO_CIRCUITS = 2;

/** Quick Race tracks in the demo: those of circuits 1 and 2 (test/edition.test.ts keeps the two in step) */
export const DEMO_TRACKS: readonly string[] = ['track01', 'track02'];

/**
 * The full game's Steam store page. Set it the day the Coming Soon page goes public (VITE_STEAM_URL at build time
 * overrides it). With it set, the browser version's title gets a "Wishlist on Steam" button and the demo's Full game
 * screen links to it; until then the demo says "coming to Steam". See docs/LAUNCH.md.
 */
const STORE_PAGE = '';
const url = String(import.meta.env.VITE_STEAM_URL || STORE_PAGE);
export const STEAM_URL: string = /^https:\/\/[^\s"'<>]+$/.test(url) ? url : '';

/** a circuit the player may race in this edition (1-based number) */
export const circuitInEdition = (n: number, demo = isFree()) => !demo || n <= DEMO_CIRCUITS;

/** a track open in Quick Race in this edition (online races use every track) */
export const quickRaceOpen = (trackId: string, demo = isFree()) => !demo || DEMO_TRACKS.includes(trackId);
