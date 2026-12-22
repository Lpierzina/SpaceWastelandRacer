// Steam screenshots, 1920x1080, the game exactly as it plays (HUD and all).
//
//   node tools/media/screenshots.mjs --port 5196 --out <dir> [--only 01,07-intro]
//
// Races: a seeded race stepped to the moment with the game's AI in the player's seat, then handed back to the normal
// frame loop (the AI still flying) so the chase camera, effects and HUD run as they do in play. The opening shot stops
// before the first volley (see the spoiler policy in trailer.mjs).
import { args, usage, mkdir, launch, open, close, SIM, HAND_OVER } from './lib.mjs';

const A = args();
if (!A.port || !A.out) usage('usage: node tools/media/screenshots.mjs --port <dev server port> --out <dir> [--only prefix,prefix]');
const out = mkdir(A.out), W = 1920, H = 1080;
const want = (n) => !A.only || String(A.only).split(',').some(o => n.startsWith(o));

const RACES = [
  // [name, track, racer, seed, race time]
  ['01-veil-heart-pack', 'track10', 'nyla', 5, 3.2],
  ['02-cinder-crown', 'track07', 'vex', 2, 14],
  ['03-crossfire', 'track03', 'grokk', 3, 10],
  ['04-halcyon-yards', 'track09', 'k7', 2, 21],
  ['05-corvane', 'track05', 'nyla', 1, 12],
  ['06-ashfall', 'track04', 'vex', 6, 16],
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

const browser = await launch();
for (const [name, track, racer, seed, until] of RACES) {
  if (!want(name)) continue;
  const page = await open(browser, A.port, W, H);
  await page.evaluate(SIM, { track, racer, seed, until });
  await page.evaluate(HAND_OVER);
  // about a second of play at whatever frame rate the software renderer manages
  const t0 = await page.evaluate(() => app.race.time);
  await page.waitForFunction(t0 => app.race.time >= t0 + 1.2, t0, { timeout: 300000, polling: 200 });
  await done(page, name, await page.evaluate(() => { const p = app.race.ships.find(s => s.isPlayer); return `t ${app.race.time.toFixed(1)} place ${app.race.placeOf(p)} respawn ${p.respawn > 0}`; }));
}
if (want('07-intro')) {
  const page = await open(browser, A.port, W, H);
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
  const page = await open(browser, A.port, W, H);
  await page.evaluate(() => app.screens.campaign.people(() => {}, () => app.screens.title()));
  await page.waitForTimeout(9000); await frames(page, 3);
  await done(page, '08-people');
}
if (want('09-garage')) {
  const page = await open(browser, A.port, W, H);
  await page.evaluate(() => app.screens.garage());
  await page.waitForTimeout(7000); await frames(page, 3);
  await done(page, '09-garage');
}
if (want('10-opening')) {
  const page = await open(browser, A.port, W, H);
  // the opening at 19 s (among the wing, the Thrask line across the gap, before the first volley); the scene's own clock is held there
  await page.evaluate(() => { app.playIntro(() => {}); const cs = app.cutscene; const up = cs.update.bind(cs); cs.update = () => {}; while (cs.time < 19) up(1 / 30, 1080); });
  await frames(page, 4);
  await done(page, '10-opening');
}
await browser.close();
