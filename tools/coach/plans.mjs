// Works out the Time Trial training's plans (src/data/coachPlans.json): the best way round every track in every ship a Quick
// Race has, by flying it some thousands of times in the real race rules (tools/coach/fly.ts). Run it again when the rules,
// the ships or a track change; test/coach.test.ts says when.
//
//   node tools/coach/plans.mjs                    all of it: about 15 minutes on four cores. It can be stopped and carries on
//   node tools/coach/plans.mjs --only 1,6         some tracks, printed and not written
//   node tools/coach/plans.mjs --seeds 4          a rougher, quicker look (not written either)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '../..');
if (!isMainThread) {
  const { fly } = await import(pathToFileURL(workerData).href);
  parentPort.on('message', ({ id, job }) => parentPort.postMessage({ id, out: job.seeds.map(seed => fly(job.track, job.racer, { routes: job.routes }, seed, job.without, job.pace)) }));
} else {
  const arg = k => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]; };
  const { rolldown } = await import('rolldown');
  const work = path.join(os.tmpdir(), 'spacewasters-coach'); fs.mkdirSync(work, { recursive: true });
  const bundle = async (input, file) => { const b = await rolldown({ input, platform: 'node', transform: { define: { 'import.meta.env.VITE_DEMO': '""', 'import.meta.env.DEV': 'false', 'import.meta.env': '{}' } }, logLevel: 'silent' }); await b.write({ file, format: 'esm', codeSplitting: false }); };
  const tmp = path.join(work, `fly-${process.pid}.mjs`); await bundle(path.join(root, 'tools/coach/fly.ts'), tmp);
  const code = crypto.createHash('sha1').update(fs.readFileSync(tmp)).digest('hex').slice(0, 12), file = path.join(work, `fly-${code}.mjs`); fs.renameSync(tmp, file);
  const { TRACKS, QUICK_RACERS, trackOf, MARKS, BINS } = await import(pathToFileURL(file).href);

  // flights already flown with this very code are kept, so a run that was stopped carries on
  const log = path.join(work, `flights-${code}.jsonl`), done = new Map();
  if (fs.existsSync(log)) for (const l of fs.readFileSync(log, 'utf8').split('\n')) { if (l) { const { k, out } = JSON.parse(l); done.set(k, out); } }
  const only = arg('only')?.split(',').map(Number), N = Number(arg('seeds') ?? 16), t0 = Date.now();
  const workers = Array.from({ length: Number(arg('jobs') ?? os.availableParallelism()) }, () => new Worker(new URL(import.meta.url), { workerData: file }));
  const run = jobs => new Promise((res, rej) => {
    const keys = jobs.map(j => JSON.stringify(j)), todo = [...new Set(keys)].filter(k => !done.has(k)), all = todo.length; let left = all;
    if (!left) return res(keys.map(k => done.get(k)));
    const next = w => { const k = todo.shift(); if (k) w.postMessage({ id: k, job: JSON.parse(k) }); };
    for (const w of workers) { w.removeAllListeners(); w.on('error', rej); w.on('message', ({ id, out }) => {
      done.set(id, out); fs.appendFileSync(log, `${JSON.stringify({ k: id, out })}\n`);
      if (--left % 40 === 0) console.error(`${all - left}/${all}  ${Math.round((Date.now() - t0) / 1000)} s`);
      if (!left) res(keys.map(k => done.get(k))); else next(w);
    }); next(w); }
  });
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length, KEYS = ['crash', 'knock', 'ring'], of = f => ({ crash: f.crashes, knock: f.hits - f.crashes, ring: f.missed });
  // A crash is luck as much as flying, and costs more than most habits are worth. So: what a hard crash, a scrape and a missed
  // ring cost (least squares within each set of flights of one kind), to compare flights as if all had the same luck.
  const costs = sets => {
    const A = KEYS.map(() => KEYS.map(() => 0)), B = KEYS.map(() => 0);
    for (const set of sets) { const t = mean(set.map(f => f.time)), m = KEYS.map(k => mean(set.map(f => of(f)[k]))); for (const f of set) { const x = KEYS.map((k, i) => of(f)[k] - m[i]); x.forEach((a, i) => { B[i] += a * (f.time - t); x.forEach((b, j) => { A[i][j] += a * b; }); }); } }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== j) { const q = A[j][i] / A[i][i]; for (let k = 0; k < 3; k++) A[j][k] -= q * A[i][k]; B[j] -= q * B[i]; }
    return Object.fromEntries(KEYS.map((k, i) => [k, B[i] / A[i][i]]));
  };
  const even = (f, cost) => f.time - KEYS.reduce((a, k) => a + of(f)[k] * cost[k], 0);
  const seeds = n => Array.from({ length: n }, (_, i) => i + 1);

  const combos = TRACKS.flatMap((d, i) => (only && !only.includes(i + 1) ? [] : QUICK_RACERS.filter((r, k) => !d.hull || k === 0).map(r => ({ track: d.id, racer: r.id, hull: d.hull }))));
  // first the forks: each route of each, the others by the shortest way
  const asks = combos.flatMap(c => { const F = trackOf(c.track).forks, short = F.map(f => f.routes.reduce((a, b) => (b.mult > a.mult ? b : a)).index); return F.flatMap((f, fi) => f.routes.map(r => ({ c, fi, r: r.index, job: { track: c.track, racer: c.racer, routes: short.map((x, k) => (k === fi ? r.index : x)), seeds: seeds(N) } }))); });
  const flown = await run(asks.map(a => a.job)), luck = flown.length ? costs(flown) : {}; asks.forEach((a, i) => { a.time = mean(flown[i].map(f => even(f, luck))); });
  for (const c of combos) {
    const mine = asks.filter(a => a.c === c), n = trackOf(c.track).forks.length;
    c.forks = Array.from({ length: n }, (_, fi) => { const o = mine.filter(a => a.fi === fi).sort((a, b) => a.r - b.r).map(a => a.time), best = o.indexOf(Math.min(...o)); return o.map((t, i) => (i === best ? 0 : Math.max(0.1, +(t - o[best]).toFixed(1)))); });
    c.routes = c.forks.map(o => o.indexOf(0));
  }
  // then the plan, and the same flights with one thing left out
  const WITHOUT = ['pods', 'near', 'ability', 'lanes', 'line', 'reserves', 'spins', 'patience'];
  const plans = combos.flatMap(c => [undefined, ...WITHOUT].filter(w => w !== 'line' || c.racer === 'k7').map(w => ({ c, w, job: { track: c.track, racer: c.racer, routes: c.routes, seeds: seeds(N), ...(w ? { without: w } : {}) } })));
  const out = await run(plans.map(p => p.job)); plans.forEach((p, i) => { p.out = out[i]; });
  const slow = {}; for (const pace of [0.8, 0.9]) { const some = combos.filter((_, i) => i % 5 === 0), o = await run(some.map(c => ({ track: c.track, racer: c.racer, routes: c.routes, seeds: seeds(N), pace }))); const t = f => mean(f.map(x => x.time)); slow[pace] = +mean(o.map((x, i) => t(x) / t(plans.find(p => p.c === some[i] && !p.w).out))).toFixed(3); }
  for (const w of workers) void w.terminate();

  // what the flights say. A habit's worth: the time lost without it at equal luck, drawn toward what it is worth to that ship
  // on every track (as far as the flights leave room for luck), and the crashes and missed rings it brings or saves that ship
  const cost = costs(plans.map(p => p.out)), worth = new Map(combos.map(c => [c, {}])), r1 = x => +x.toFixed(1), variance = a => { const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1); };
  const base = new Map(plans.filter(p => !p.w).map(p => [p.c, p.out]));
  for (const w of WITHOUT) for (const racer of new Set(combos.map(c => c.racer))) {
    // (an ability with nobody to use it on never fires: worth nothing, whatever the luck)
    const idle = c => w === 'ability' && mean(base.get(c).map(f => f.uses)) < 1; for (const c of combos) if (c.racer === racer && idle(c)) worth.get(c)[w] = 0;
    const rows = plans.filter(p => p.w === w && p.c.racer === racer && !idle(p.c)).map(p => { const b = base.get(p.c); return { c: p.c, gain: mean(p.out.map(f => even(f, cost))) - mean(b.map(f => even(f, cost))), noise: (variance(p.out.map(f => even(f, cost))) + variance(b.map(f => even(f, cost)))) / N, risk: KEYS.reduce((a, k) => a + cost[k] * (mean(p.out.map(f => of(f)[k])) - mean(b.map(f => of(f)[k]))), 0) }; });
    if (!rows.length) continue;
    const all = mean(rows.map(r => r.gain)), noise = mean(rows.map(r => r.noise)), real = Math.max(0, variance(rows.map(r => r.gain)) - noise), risk = mean(rows.map(r => r.risk));
    for (const r of rows) worth.get(r.c)[w] = r1(all + (r.gain - all) * (rows.length > 1 ? real / (real + noise || 1) : 1) + risk);
  }
  const out2 = {};
  for (const c of combos) {
    const b = base.get(c), tr = trackOf(c.track), good = [...b].sort((x, y) => x.time - y.time).slice(0, Math.ceil(N / 4)), sec = i => tr.sections.indexOf(tr.sectionAt((i + 0.5) / BINS * tr.length));
    const first = Array.from({ length: MARKS }, (_, i) => r1(mean(good.map(f => f.marks[i])))), later = Array.from({ length: MARKS }, (_, i) => r1(mean(good.flatMap(f => [1, 2].map(l => f.marks[l * MARKS + i] - f.marks[l * MARKS - 1])))));
    // how much of something falls in each section, most first: [section, share of it all, a race]
    const where = (flights, k) => { const n = new Map(); let all = 0; for (const f of flights) f.at[k].forEach((x, i) => { all += x; const s = sec(i); if (s >= 0) n.set(s, (n.get(s) ?? 0) + x); }); return [...n].map(([s, x]) => [s, x / (all || 1), x / flights.length]).sort((a, b) => b[1] - a[1]); };
    const sameTrack = combos.filter(o => o.track === c.track).flatMap(o => base.get(o)), trouble = where([...b, ...b, ...sameTrack], 'hit')[0], near = where(b, 'near')[0], use = where(b, 'use').filter(x => x[1] > 0.12);
    out2[c.hull ? c.track : `${c.track}:${c.racer}`] = {
      time: r1(first[MARKS - 1] + 2 * later[MARKS - 1]), lap: r1(mean(good.map(f => f.best))), perLap: MARKS, first, later, forks: c.forks, worth: worth.get(c),
      pods: [0, 1, 2].map(i => Math.round(mean(b.map(f => f.pods[i] ?? 0)))), near: Math.round(mean(b.map(f => f.near))), uses: Math.round(mean(b.map(f => f.uses))), spins: Math.round(mean(b.map(f => f.spins))), boosted: +mean(b.map(f => f.boosted)).toFixed(2),
      nearAt: near && near[1] > 0.2 ? near[0] : -1, useAt: use.slice(0, 2).map(x => x[0]), trouble: trouble && trouble[1] > 0.2 && trouble[2] > 0.35 ? trouble[0] : -1,
    };
  }
  // The simulated pilot misses too few rings to price one. Measured apart: with the speed and the boost of a missed ring taken
  // at every other ring, 60 races in all took 0.17 s longer a ring
  cost.ring = Math.max(0.2, cost.ring);
  const data = { cost: Object.fromEntries(KEYS.map(k => [k, r1(cost[k])])), slow: { ...slow, 1: 1 }, plans: out2 }, text = `{"cost":${JSON.stringify(data.cost)},"slow":${JSON.stringify(data.slow)},"plans":{\n${Object.entries(out2).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}\n}}\n`;
  const whole = !only && N >= 16, to = whole ? path.join(root, 'src/data/coachPlans.json') : path.join(work, 'rough.json'); fs.writeFileSync(to, text);
  for (const [k, v] of Object.entries(out2)) console.log(`${k.padEnd(15)} ${v.time}  lap ${v.lap}  near ${v.near} uses ${v.uses} pods ${v.pods}  ${Object.entries(v.worth).map(([h, x]) => `${h} ${x}`).join('  ')}  ${JSON.stringify(v.forks)}  ${[v.trouble, v.nearAt, v.useAt].join('/')}`);
  console.log(`flown in ${Math.round((Date.now() - t0) / 1000)} s; cost`, data.cost, 'slower', data.slow, to);
}
