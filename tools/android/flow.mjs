// What tools/android/try.mjs does in the game, apart from the phone it does it on: `d` has page(js) to read the page,
// touch(x, y) and back() to play with, and shot(name).
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const until = async (what, fn, ms = 60_000, every = 400) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(every)) { const v = await fn().catch(() => null); if (v) return v; }
  throw new Error(`gave up waiting for ${what}`);
};
export const text = d => d.page(`([...document.querySelectorAll('.screen')].pop()?.innerText ?? '').replace(/\\s+/g, ' ')`);

/** a finger on the last thing on screen that matches `where` and starts with `label` */
async function touch(d, label, where) {
  const at = await until(`"${label}" (${where}) to tap`, () => d.page(`(() => {
    const e = [...document.querySelectorAll(${JSON.stringify(where)})].filter(e => e.offsetParent && e.innerText.trim().toLowerCase().startsWith(${JSON.stringify(label.toLowerCase())})).pop();
    if (!e) return null; e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`), 100_000);
  await d.touch(...at); await wait(600);
}
/** taps until `done`, as a player would when a slow phone (an emulator most of all) misses one */
async function tapUntil(d, label, where, done, tries, patience = 8000) {
  for (let n = 0; n < tries; n++) {
    try { await touch(d, label, where); } catch (e) { if (n && await done().catch(() => false)) return; throw e; } // gone since the last tap: that one was slow, not missed
    if (await until('', done, patience).catch(() => false)) { if (n) console.log(`     tapped "${label || where}" ${n + 1} times`); return; }
  }
  throw new Error(`tapped "${label || where}" ${tries} times and nothing happened`);
}
/** a button that leads to another screen */
export async function tap(d, label, where = '.btn') { const was = await text(d); await tapUntil(d, label, where, async () => (await text(d)) !== was, 3); }
/** a button that opens something of the phone's, over the game: `opened` says when it is there */
export const tapOver = (d, label, opened) => tapUntil(d, label, '.btn', opened, 3, 40_000);
/** a card, chosen by a tap to select it and another to take it: until the cards are gone */
export const pick = (d, cards) => touch(d, '', `${cards} .card.focus`).then(() => tapUntil(d, '', `${cards} .card.focus`, async () => !(await d.page(`!!document.querySelector('${cards}')`)), 5));
/** frames a second the page draws, over `ms` */
export const fps = (d, ms = 4000) => d.page(`new Promise(done => { let n = 0; const t0 = performance.now(); const f = t => { n++; t - t0 < ${ms} ? requestAnimationFrame(f) : done(Math.round(n * 10000 / (t - t0)) / 10); }; requestAnimationFrame(f); })`);
const racing = d => d.page(`!!document.querySelector('.hud') && !document.querySelector('.screen')`);

/** from the title screen onto the grid of a Quick Race, by taps alone, to the moment the ships go */
export async function toRace(d) {
  await tap(d, 'Quick Race'); await tap(d, 'Race'); await wait(900); await d.shot('2-tracks');
  await pick(d, '.cards.tracks'); await wait(900); await d.shot('3-racers');
  await pick(d, '.cards.six'); await wait(1500);
  // the first race ever shows how to play
  const card = () => d.page(`!!document.querySelector('.screen .btn')`);
  await until('the track or the How to play card', async () => (await card()) || (await racing(d)), 40_000);
  if (await card()) { await d.shot('4-how-to-play'); await tap(d, ''); }
  await until('the track', () => racing(d), 40_000); await d.shot('5-intro');
  await until('GO', () => d.page(`/LAP 00:0[1-9]/.test(document.querySelector('.hud')?.innerText ?? '')`), 90_000);
}
