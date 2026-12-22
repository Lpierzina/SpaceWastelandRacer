// Steam screenshots, 1920x1080, the game exactly as it plays (HUD and all).
//
//   node tools/media/screenshots.mjs --port 5196 --out <dir> [--only 01,07-intro] [--quality ultra] [--scale 0.33]
//
// Ten shots plus a Time Trial with its ghost (11).
//
// Races: a seeded race stepped to just before the moment with the game's AI in the player's seat, then handed back to
// the normal frame loop on the virtual clock (the AI still flying) so the chase camera, effects and HUD run as they do
// in play and the moment is the same every run (raceShot). A race is the same at any window size but not at another
// preset (building a track's world draws a preset's worth of the seeded random numbers before the rivals are seeded),
// so check moments with `--scale 0.33` (the same preset in a smaller window), not with `--quality low`. The opening
// shot stops before the first volley (see the spoiler policy in trailer.mjs).
import { args, usage, mkdir, launch, open, close, SIM, HAND_OVER, GHOST } from './lib.mjs';

const A = args();
if (!A.port || !A.out) usage('usage: node tools/media/screenshots.mjs --port <dev server port> --out <dir> [--only prefix,prefix] [--quality ultra] [--scale 1]');
// the game's top preset by default: the store shows the game at its best (any preset can be asked for)
const out = mkdir(A.out), S = Number(A.scale ?? 1), W = Math.round(1920 * S), H = Math.round(1080 * S), Q = A.quality ?? 'ultra';
const want = (n) => !A.only || String(A.only).split(',').some(o => n.startsWith(o));

const RACES = [
  // [name, track, racer, seed, race time of the shot]
  ['01-veil-heart-pack', 'track10', 'nyla', 5, 4.4],
  ['02-cinder-crown', 'track07', 'vex', 2, 9.0], // the ribcage fork: Vex's Tow Hook reeling in a rival
  ['03-crossfire', 'track03', 'grokk', 3, 11.2],
  ['04-halcyon-yards', 'track09', 'k7', 2, 22.2],
  ['05-corvane', 'track05', 'nyla', 4, 13.2], // the Tractor Field in 1st
  ['06-ashfall', 'track04', 'vex', 6, 17.2],
];
/** wait for `n` drawn frames */
const frames = async (page, n) => {
  await page.evaluate(() => { window.__fc = 0; const f = () => { window.__fc++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await page.waitForFunction(n => window.__fc >= n, n, { timeout: 300000, polling: 100 });
};
const done = async (page, name, note = '') => {
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log(name, note, page.errs.length ? page.errs.slice(0, 2) : '');
  await close(page);
};
/**
 * A race at race time `at`: stepped there without drawing to `lead` seconds before, then the game's own frame loop
 * (the AI still flying) on the virtual clock, a thirtieth of a second a frame, so the chase camera and effects settle
 * as in play and the moment is exact (see scan.mjs to find one), however slowly the software renderer draws.
 */
const raceShot = async (name, race, at, { trial = false, lead = 1.2 } = {}) => {
  const page = await open(browser, A.port, W, H, { quality: Q, video: true });
  if (trial) await page.evaluate(GHOST, race);
  await page.evaluate(() => __vclock.start());
  await page.evaluate(SIM, { ...race, until: at - lead });
  await page.evaluate(HAND_OVER);
  while (await page.evaluate(() => app.race.time) < at) await page.evaluate(() => __vclock.step(1000 / 30));
  await done(page, name, await page.evaluate(() => {
    const r = app.race, p = r.ships.find(s => s.isPlayer), g = app.hud.ghostGap;
    return `t ${r.time.toFixed(2)} place ${r.placeOf(p)} hull ${p.hullFrac.toFixed(2)} respawn ${p.respawn > 0}${g == null ? '' : ` ghost gap ${g.toFixed(2)}`}`;
  }));
};

const browser = await launch();
for (const [name, track, racer, seed, at] of RACES) if (want(name)) await raceShot(name, { track, racer, seed }, at);
if (want('07-intro')) {
  const page = await open(browser, A.port, W, H, { quality: Q });
  await page.evaluate(() => { app.save.settings.raceIntro = true; app.save.lastTrack = 'track08'; app.startRace('k7'); });
  await page.waitForFunction(() => app.intro, null, { timeout: 90000 });
  // the slow turn round your ship, with the pilot card up
  await page.evaluate(() => { app.introT = 2.1 + 1.3; });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { app.introT = 2.1 + 1.5; });
  await frames(page, 2);
  await done(page, '07-intro-k7');
}
if (want('08-people')) {
  const page = await open(browser, A.port, W, H, { quality: Q });
  await page.evaluate(() => app.screens.campaign.people(() => {}, () => app.screens.title()));
  await page.waitForTimeout(9000); await frames(page, 3);
  await done(page, '08-people');
}
if (want('09-garage')) {
  const page = await open(browser, A.port, W, H, { quality: Q });
  await page.evaluate(() => app.screens.garage());
  await page.waitForTimeout(7000); await frames(page, 3);
  await done(page, '09-garage');
}
if (want('10-opening')) {
  const page = await open(browser, A.port, W, H, { quality: Q });
  // the opening at 19 s (among the wing, the Thrask line across the gap, before the first volley); the scene's own clock is held there
  await page.evaluate(() => { app.playIntro(() => {}); const cs = app.cutscene; const up = cs.update.bind(cs); cs.update = () => {}; while (cs.time < 19) up(1 / 30, 1080); });
  await frames(page, 4);
  await done(page, '10-opening');
}
// a Time Trial on the Titans: your ghost (a best lap flown off-screen first) just past you in the gun deck, the HUD
// showing the gap
if (want('11-time-trial')) await raceShot('11-time-trial', { track: 'track02', racer: 'vex', seed: 2 }, 63.6, { trial: true, lead: 1.4 });
await browser.close();
