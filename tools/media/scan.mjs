// Find moments worth filming in a seeded race: steps it by hand (nothing drawn, so it is quick) and prints, every
// --every seconds of race time, the player's place, speed, track section, how many rivals are close, and when an
// ability fires. The same track, racer and seed give the same race in capture.mjs.
//
//   node tools/media/scan.mjs --port 5173 <track> <racer> <seed> [--until 30] [--every 0.5]
//   node tools/media/scan.mjs --port 5173 track07 vex 2
import { args, usage, launch, open, close, SIM } from './lib.mjs';

const o = args();
const [track, racer, seed] = o._;
if (!o.port || !seed) usage('node tools/media/scan.mjs --port <dev server port> <track> <racer> <seed> [--until s] [--every s]');

const PROBE = (race, p) => {
  const close = race.ships.filter(s => s !== p && Math.abs(race.track.delta(p.progress, s.progress)) < 70).length;
  return [race.time.toFixed(1), race.placeOf(p), Math.round(p.v), race.track.sectionAt(p.progress)?.kind ?? '-', close,
    p.abilityT > 0 ? p.ability : '', p.boosting ? 'B' : '', p.lap + 1, p.abilityUses].join('\t');
};

const browser = await launch();
const page = await open(browser, o.port, 640, 360, { quality: 'low' });
await page.evaluate(`window.__SIM = ${SIM.toString()};`);
const rows = await page.evaluate(([track, racer, seed, until, every, probe]) => window.__SIM({ track, racer, seed, until, every, probe }),
  [track, racer, Number(seed), Number(o.until ?? 30), Number(o.every ?? 0.5), PROBE.toString()]);
console.log('time\tplace\tspeed\tsection\tclose\tability\tboost\tlap\tuses');
for (const r of rows) console.log(r);
await close(page); await browser.close();
