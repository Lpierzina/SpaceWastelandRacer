#!/usr/bin/env node
// Flies the Android test app on an emulator (or a phone plugged in with USB debugging on) the way a player would, by
// real taps and keys, and says what works: node tools/android/try.mjs <app.apk> <folder for screenshots> [<store.apk>]
// The third is the store's version (package without .test), signed with any key: it has Google's shop instead of the pretend one.
// Needs adb. It reads the page through the web view's debugging socket, which only test builds open.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { fps, tap, tapOver, text, toRace, until, wait } from './flow.mjs';

const [apk, out = 'android-try', store] = process.argv.slice(2), APP = 'com.spacewasters.wreckracing', PORT = 9333; let PKG = `${APP}.test`;
mkdirSync(out, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1 << 28 });
const sh = (...a) => adb('shell', ...a).toString().trim();
const emulator = adb('get-serialno').toString().startsWith('emulator'), results = [];
/** one part of the flight: if it fails, say so, take a picture, start the app again and go on with the next */
const part = async (name, fn) => {
  try { try { await fn(); } catch (e) {
    const n = exits().filter(withGoogle).length; if (n <= known) throw e; known = n; // (on that old web view only, and once: everything in this part has to work the second time)
    console.log(`     Google's services restarted, and Android closed the game with them (web view ${view}). Once more: ${name}`); await restart(); await fn(); }
  } catch (e) { check(`${name}: got to the end`, false, `${e.message} · in front: ${where()} · the page says: ${(await text({ page }).catch(() => '?')).slice(0, 120)}`); await (async () => { shot(`x-${name.replace(/\W+/g, '-')}`); await jammed(); })().catch(e => console.log(e.message)); await restart().catch(e => check('the app starts again', false, e.message)); }
};
/** the game hangs on an emulator: is it the game, or the phone? What the emulator is doing, what Android wrote about graphics, and whether the phone's own Settings app, which has nothing to do with the game, still draws */
const jammed = async () => { if (!emulator) return; const say = (t, x) => console.log(`     ${t}\n${x.map(l => `     | ${l.trim().slice(0, 210)}`).join('\n')}`), run = (...a) => { try { return execFileSync(a[0], a.slice(1), { timeout: 20_000, maxBuffer: 1 << 28 }).toString().split('\n'); } catch (e) { return [`(${e.message.split('\n')[0]})`]; } };
  // what each part of the app that draws or runs the page is waiting for (only where the emulator lets us look: not on Google's shop phones)
  const all = run('adb', 'shell', 'ps', '-A', '-o', 'PID,NAME').map(l => l.trim().split(/\s+/)), its = all.filter(([, n]) => n === PKG || /webview.*sandboxed|webview_service/.test(n ?? '')); say('the app, and the page it shows', its.map(x => x.join(' ')));
  if (/as root/.test(run('adb', 'root').join(' '))) { run('adb', 'wait-for-device'); await wait(2000);
    for (const [pid, name] of its) { const threads = run('adb', 'shell', 'debuggerd', '-b', pid).join('\n').split(/\n\n+/).filter(t => /^"(CrGpuMain|Chrome_InProcGp|CrRendererMain|RenderThread|VizCompositor|Compositor|hwuiTask|Chrome_ProcessL|JavaBridge|main|\S*wreckracing\S*)/m.test(t) || t.includes(` sysTid=${pid}\n`));
      for (const t of threads) say(`${name} ${/^"[^"]+"/m.exec(t)?.[0] ?? ''} waits in`, t.split('\n').filter(l => /#\d\d pc/.test(l)).slice(0, 14).map(l => l.replace(/pc [0-9a-f]+ +/, '').replace(/\(BuildId.*/, ''))); }
    run('adb', 'unroot'); run('adb', 'wait-for-device'); await wait(2000); }
  say('the page, over its debugging socket', [await fetch(`http://localhost:${PORT}/json`, { signal: AbortSignal.timeout(8000) }).then(async r => (await r.text()).replace(/\s+/g, ' ').slice(0, 200), e => `no answer: ${e.message}`), `the line to it is ${['connecting', 'open', 'closing', 'closed'][ws?.readyState] ?? 'not there'}`]);
  const still = () => createHash('md5').update(adb('exec-out', 'screencap')).digest('hex'), was = still(); await wait(3000); say('the picture', [still() === was ? 'stands still' : 'moves']);
  say('the emulator at work', run('bash', '-c', 'top -H -b -n 2 -d 2 -p "$(pgrep -d, qemu)" | tac | sed "/^ *PID/q" | tac | head -9'));
  say('Android about its graphics', run('adb', 'logcat', '-d').filter(l => /fence|GPU|ANR in|BLASTBuffer|not responding|Davey|HWUI|EGL_|GLES|chromium.*(ERROR|WARNING:gl|gpu)|dequeueBuffer|hwcomposer/i.test(l)).slice(-25));
  const from = sh('date', '+%s'); try { execFileSync('adb', ['shell', 'am', 'start', '-W', '-S', '-a', 'android.settings.SETTINGS'], { timeout: 60_000 }); } catch { /* the picture tells */ } await wait(12_000);
  const n = shot('x-phones-own-settings'); say(`the phone's own Settings app: in front ${where()}, ${n} colours`, run('adb', 'logcat', '-d', '-T', `${from}.000`).filter(l => /ANR in|fence|not responding/i.test(l)).slice(-6)); sh('input', 'keyevent', '3'); };
const restart = async () => { sh('am', 'force-stop', PKG); await wait(1500); launch(); await connect(); await until('the title screen', title, 120_000); await wait(800); };
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: String(detail) }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `: ${detail}`}`); };
/** a picture of the screen, and in words what is in it: how bright, and how many different colours (a black or blank screen has a few) */
const shot = name => {
  writeFileSync(`${out}/${name}.png`, adb('exec-out', 'screencap', '-p'));
  const raw = adb('exec-out', 'screencap'), head = raw.length - raw.readUInt32LE(0) * raw.readUInt32LE(4) * 4, seen = new Set(); let light = 0, n = 0;
  for (let i = head; i + 3 < raw.length; i += 4 * 97) { const [r, g, b] = [raw[i], raw[i + 1], raw[i + 2]]; light += (r + g + b) / 3; n++; seen.add((r >> 4 << 8) | (g >> 4 << 4) | b >> 4); }
  console.log(`     picture ${name}: ${raw.readUInt32LE(0)}x${raw.readUInt32LE(4)}, brightness ${Math.round(light / n)} of 255, ${seen.size} colours`); if (/^x-/.test(name)) small(name, raw, head); return seen.size;
};
/** the same picture, small and coarse, in the log itself: what a failure looked like, for whoever has only the log */
const small = (name, raw, head) => {
  const W = raw.readUInt32LE(0), H = raw.readUInt32LE(4), w = Math.floor(W / 4), h = Math.floor(H / 4), rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) rows[y * (w * 3 + 1) + 1 + x * 3 + c] = raw[head + (y * 4 * W + x * 4) * 4 + c] & 0xf0;
  const part = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]); };
  const size = Buffer.alloc(13); size.writeUInt32BE(w, 0); size.writeUInt32BE(h, 4); size[8] = 8; size[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', size), part('IDAT', deflateSync(rows, { level: 9 })), part('IEND', Buffer.alloc(0))]).toString('base64');
  for (let i = 0; i < png.length; i += 4000) console.log(`PNG ${name} ${png.slice(i, i + 4000)}`);
};

// ---------------------------------------------------------------- the page, over the debugging socket
let ws, id = 0; const waiting = new Map(), errors = [];
async function connect() {
  ws?.close();
  const pid = await until('the app to run', async () => sh('pidof', PKG));
  const url = await until('the game page', async () => {
    adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
    const pages = await (await fetch(`http://localhost:${PORT}/json`)).json();
    return pages.find(p => p.url.includes('index.html'))?.webSocketDebuggerUrl;
  });
  ws = new WebSocket(url); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); }
    else if (m.method === 'Inspector.targetCrashed') { for (const w of waiting.values()) w({ error: { message: 'the page stopped' } }); waiting.clear(); ws.close(); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  };
  await send('Runtime.enable'); await send('Inspector.enable');
}
const send = (method, params = {}) => new Promise((ok, no) => {
  if (ws.readyState !== WebSocket.OPEN) return no(new Error('the page is gone'));
  const n = ++id, t = setTimeout(() => { waiting.delete(n); no(new Error(`${method} timed out`)); }, 90_000);
  waiting.set(n, m => { clearTimeout(t); m.error ? no(new Error(m.error.message)) : ok(m.result); }); ws.send(JSON.stringify({ id: n, method, params }));
});
const page = async js => { const r = await send('Runtime.evaluate', { expression: js, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
const title = () => page(`!!document.querySelector('.screen.title .btn')`);
const launch = () => sh('am', 'start', '-W', '-n', `${PKG}/${APP}.MainActivity`);
// The activity Android runs in front. Not the window that gets the keys: on an Android 14 emulator that one stayed the game
// while the phone's own "save as" screen was in the picture. If the two differ, where() says so.
const dump = (re, ...of) => { try { return re.exec(sh('dumpsys', ...of))?.[1] ?? ''; } catch { return 'the phone does not answer'; } };
const keys = () => dump(/mCurrentFocus=Window\{\S+ \S+ ([^}]+)\}/, 'window');
/** a finger or the back key, once Android's own "wait or close?" is off the screen (see `asked`): it sits on top and takes them */
const press = async (...what) => { await until("Android's question to be answered", async () => !/Not Responding/.test(keys())); sh('input', ...what); };
const back = () => press('keyevent', '4'), touchAt = scale => (x, y) => press('tap', String(Math.round(x * scale)), String(Math.round(y * scale)));
const inFront = () => dump(/topResumedActivity=ActivityRecord\{\S+ \S+ ([^\s}]+)/, 'activity', 'activities') || keys();
const where = () => { const a = inFront(), k = keys(); return k && k.split('/')[0] !== a.split('/')[0] ? `${a} (but the keys go to ${k})` : a; };

// where the phone itself has something on screen (its own buttons are not on the page): the middle of it
let seen = '';
const spot = re => { sh('rm', '-f', '/sdcard/ui.xml'); console.log(`     ${sh('uiautomator', 'dump', '/sdcard/ui.xml')} · ${where()}`); seen = sh('cat', '/sdcard/ui.xml', '2>/dev/null', '||', 'true'); const m = new RegExp(`<node[^>]*(?:text|content-desc)="${re}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i').exec(seen); return m && [(+m[1] + +m[3]) / 2, (+m[2] + +m[4]) / 2].map(Math.round).map(String); };
// After five seconds without a new picture Android asks whether to wait for an app or close it. That happens on a machine this
// slow, to the phone's own home screen too. A player would wait, so does this. (Never switch these questions off: then Android
// closes the app without asking.)
const asked = []; if (emulator) setInterval(() => {
  try { const who = dump(/Window\{\S+ \S+ Application Not Responding: ([^\s}]+)\}/, 'window', 'windows'); if (!who || who.includes(' ')) return;
    const at = spot('Wait'); if (at) { sh('input', 'tap', ...at); asked.push(who); console.log(`     Android asked about ${who}, which had not drawn for a while: told it to wait`); } } catch { /* the phone is busy: next time */ }
}, 4000);
/** what the app is getting from Google's services: Android closes an app together with a service it is holding on to */
const held = () => { try { return sh('dumpsys', 'activity', 'providers').split('ContentProviderRecord{').slice(1).filter(x => x.split('\n')[0].includes('com.google.android.gms')).flatMap(x => x.split('\n').filter(l => /->/.test(l) && l.includes(PKG)).map(l => `${/\/(\S+?)\}/.exec(x)?.[1]} ${l.trim()}`)); } catch { return ['the phone does not say']; } };
// The web view of 2023 (113, on Android 14's first image) keeps a line to Google's font service for as long as an app runs, so
// Android closes the app whenever Google's services restart. 124 and newer do not. This is Android's own record of that very thing
const NO_LINE = 124; let view = 0, known = 0;
const withGoogle = x => view > 0 && view < NO_LINE && /DEPENDENCY DIED/.test(x) && /depends on provider com\.google\.android\.gms\/\.fonts\.provider/.test(x);
const exits = () => { try { return sh('dumpsys', 'activity', 'exit-info', `${APP}.test`).split('ApplicationExitInfo #').slice(1).map(x => x.replace(/\s+/g, ' ')); } catch { return []; } }; // before Android 11 there is none
const running = () => { try { return sh('pidof', PKG); } catch { return ''; } };
/** who crashed, by Android's log of the whole phone: the game and the web view that shows it count, and so does a crash that names no one. Others (Google's own services, on a machine this slow) are only told */
const crashed = (log, what) => {
  const lines = log.split('\n'), who = [];
  lines.forEach((l, i) => {
    if (/FATAL EXCEPTION/.test(l)) who.push([/Process: ([^\s,]+)/.exec(lines.slice(i, i + 6).join('\n'))?.[1] ?? '', l, lines[i + 2] ?? '']);
    const pid = /Fatal signal .*\bpid (\d+)/.exec(l)?.[1] ?? (/Fatal signal/.test(l) ? '?' : ''); if (pid) who.push([new RegExp(`pid: ${pid.replace('?', 'x')}, tid: .*>>> (\\S+)`).exec(log)?.[1] ?? '', l, '']);
  });
  const ours = who.filter(([n]) => !n || n.startsWith(APP) || /webview|chromium/i.test(n)), others = who.filter(x => !ours.includes(x));
  for (const [n, l, why] of others) console.log(`     another app crashed, ${n}: ${l.slice(0, 160)} ${why.slice(0, 200)}`);
  check(what, !ours.length, ours.map(([n, l, why]) => `${n || 'no name'}: ${l.slice(0, 160)} ${why.slice(0, 200)}`).join(' | '));
};
try {
  console.log(`Android ${sh('getprop', 'ro.build.version.release')} (API ${sh('getprop', 'ro.build.version.sdk')})`);
  // Android's own "Viewing full screen" note, shown once on a new phone, would take the first tap
  sh('settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
  adb('install', '-r', '-g', apk); sh('pm', 'revoke', PKG, 'android.permission.RECORD_AUDIO'); sh('logcat', '-G', '16M'); sh('logcat', '-c'); console.log(launch()); console.log(`     the game is process ${sh('pidof', PKG)}, the phone's web view ${/versionName=(\S+)/.exec(sh('dumpsys', 'package', 'com.google.android.webview'))?.[1]}`);
  await connect();
  let scale = 1;
  const d = { page, back, shot, touch: (x, y) => touchAt(scale)(x, y) };
  const paused = () => page(`document.querySelector('.screen h2')?.innerText === 'PAUSED'`);
  await until('the title screen', title, 120_000); scale = await page('devicePixelRatio');
  // sideways, as the phone is held to play
  adb('emu', 'sensor', 'set', 'acceleration', '9.81:0:0'); await wait(5000); shot('1-title');
  const at = await page(`(() => { const g = document.createElement('canvas').getContext('webgl2'), x = g?.getExtension('WEBGL_debug_renderer_info'), c = getComputedStyle(document.documentElement);
    return { webview: +(navigator.userAgent.match(/Chrome.([0-9]+)/)?.[1] ?? 0), secure: isSecureContext, size: [innerWidth, innerHeight], scale: devicePixelRatio, gpu: x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : null, touch: document.body.classList.contains('touch'),
      version: document.querySelector('.topbar .tag')?.textContent, vibrate: 'vibrate' in navigator, quality: document.querySelector('canvas#game')?.width }; })()`);
  console.log(JSON.stringify(at)); view = at.webview;
  const [w, h] = (/Override size: (\d+x\d+)/.exec(sh('wm', 'size')) ?? /(\d+x\d+)/.exec(sh('wm', 'size')))[1].split('x').map(Number).sort((a, b) => b - a);
  check('sideways, over the whole screen with the bars hidden', Math.abs(at.size[0] * scale - w) < 4 && Math.abs(at.size[1] * scale - h) < 4, `${at.size.map(v => Math.round(v * scale)).join('x')} of ${w}x${h}`);
  check('the page is secure, so motion sensors may work', at.secure); check('touch controls', at.touch); check('the version', at.version.split(' ')[0] === `v${process.env.GAME_VERSION ?? at.version.split(' ')[0].slice(1)}`, at.version);

  await part('race', async () => {
  await toRace(d); await wait(1500); const colours = shot('6-race');
  check('the race is drawn', colours > 60, `${colours} colours`); check('flying', await page(`!!document.querySelector('.hud .spd')`), `${await fps(d)} frames a second (an emulator without a graphics card)`);
  const tilt = () => page(`document.body.classList.contains('tilt')`), knob = () => page(`(e => e && getComputedStyle(e).transform + e.style.cssText)(document.querySelector('.tstick .knob, .tstick > *'))`);
  const level = await knob(); adb('emu', 'sensor', 'set', 'acceleration', '8.5:4.9:0'); await wait(1500); // the wheel turned 30 degrees
  check('tilt steering: the phone reports how it is held', await tilt()); check('tilt steering: turning it steers', (await knob()) !== level, `${level} > ${await knob()}`); shot('7-tilted');
  adb('emu', 'sensor', 'set', 'acceleration', '9.81:0:0');
  });
  await part('pause', async () => {
  if (await title()) await toRace(d);
  const soon = fn => until('', fn, 20_000).then(() => true, () => false);
  await back(); check('back pauses the race', await soon(paused)); shot('8-paused');
  await back(); check('back again flies on', await soon(async () => (await paused()) === false));
  await press('keyevent', 'KEYCODE_HOME'); check('home leaves the app', await soon(async () => !inFront().startsWith(PKG)), where()); await wait(1500);
  launch(); check('coming back finds the race paused', await soon(paused)); await wait(1500); const back2 = await page('[innerWidth, innerHeight]'); check('and still sideways', back2[0] > back2[1], back2.join('x')); shot('9-back-from-home');
  await tap(d, 'Quit'); await until('the title screen', title); await wait(500);
  });

  // voice chat's microphone, without a server to have a chat on: the phone asks the player once, and the game never gets the camera
  await part('microphone', async () => {
  const ask = what => page(`navigator.mediaDevices.getUserMedia(${what}).then(s => { const r = s.getTracks().map(t => t.kind + ' ' + t.readyState).join(); s.getTracks().forEach(t => t.stop()); return r; }, e => e.name)`);
  const asking = async () => /permissioncontroller/.test(inFront());
  const answer = ask('{ audio: true }'); answer.catch(() => {});
  await until("the phone's question about the microphone", asking, 30_000); await wait(1500); shot('10-microphone');
  const yes = spot('While using the app'); check('the phone asks the player about the microphone', yes, where()); if (yes) await press('tap', ...yes);
  // (an emulator started without sound has a microphone that may not open: allowed, and then NotReadableError)
  const got = await answer; check('allowed, the game gets the microphone', /^audio live$|^NotReadableError$/.test(got), got);
  await until('the game to be in front again', async () => inFront().startsWith(PKG), 20_000);
  const again = await ask('{ audio: true }'); check('the second time without a question', again === got && !(await asking()), again);
  const camera = await ask('{ video: true }'); check('never the camera', !/live/.test(camera), camera);
  });

  await part('save file', async () => {
  await tap(d, 'Settings'); await tap(d, 'Save data'); const picker = async () => /documentsui/.test(inFront()); await tapOver(d, 'Export', picker); await wait(4000); shot('10-export');
  const save = await until('the phone asking where to save', async () => spot('save'), 30_000, 3000).catch(e => { throw new Error(`${e.message}; on screen: ${[...seen.matchAll(/(?:text|content-desc)="([^"]+)"/g)].map(m => m[1]).join(' | ').slice(0, 300)}`); }); await press('tap', ...save); await wait(2500);
  const file = await until('', async () => sh('find', '/sdcard/', '-name', "'spacewasters-save-*.json'").split('\n')[0], 20_000, 1000).catch(() => ''); await wait(1000); let ok = false; try { ok = JSON.parse(sh('cat', file)).version > 0; } catch { /* no file, or not a save */ }
  check('the save can be exported as a file', ok, file);
  await tapOver(d, 'Import', picker); await wait(3500); shot('11-import'); const pick = await until('the file in the list', async () => spot('spacewasters-save-[^"]*'), 30_000, 3000); await press('tap', ...pick); await until('', async () => /LOAD THIS SAVE/.test(await text(d)), 20_000).catch(() => {});
  check('and brought back in', /LOAD THIS SAVE/.test(await text(d)), (await text(d)).slice(0, 80)); shot('12-imported'); await tap(d, 'Load it'); await wait(600);
  if (!(await title())) await back(); await wait(500); if (!(await title())) await back(); await until('the title screen', title); await wait(500);
  });

  // the test app's shop is a pretend one: every step but the money
  await part('unlock', async () => {
  const bar = () => page(`document.querySelector('.screen.title .topbar .tag')?.textContent ?? ''`), free = async () => /FREE VERSION/.test(await bar());
  const says = (re, ms = 30_000) => until(`the page to say ${re}`, async () => re.test(await text(d)), ms).then(() => true, () => false);
  const locked = async () => { await tap(d, 'Quick Race'); await tap(d, 'Race'); const n = await page(`document.querySelectorAll('.tcard.full').length`); await back(); await says(/TIME TRIAL/i); await back(); await until('the title screen', title); await wait(500); return n; };
  check('starts as the free version', await free(), await bar()); const n = await locked(); check('with eight tracks to unlock', n === 8, n);
  await tap(d, 'Unlock the full game'); check('the price is there', await says(/UNLOCK FOR \$4\.99/i)); shot('14-unlock');
  await tap(d, 'Restore purchase'); check('restoring finds no purchase yet', await says(/There is no purchase/));
  // the pretend shop asks how the purchase should go: a tap on one of its answers
  let at; const answer = async re => { at = null; await tapOver(d, 'Unlock for', async () => !!(at = spot(re))); await wait(500); if (/Buy/.test(re)) shot('15-pretend-shop'); await press('tap', ...at); };
  await answer('Buy it[^"]*');
  check('bought: unlocked at once', await says(/UNLOCKED/)); shot('16-unlocked'); await tap(d, 'Fly on'); await until('the title screen', title);
  check('nothing left to unlock', !(await free()) && !/UNLOCK THE FULL GAME/i.test(await text(d)) && (await locked()) === 0, await bar());
  await restart(); check('still unlocked when the app is opened again', !(await free()), await bar());
  sh('am', 'start', '-n', `${PKG}/${APP}.PretendRefund`); await wait(1500); launch(); check('a refund locks it again', await until('', free, 20_000).then(() => true, () => false), await bar());
  await tap(d, 'Unlock the full game'); await says(/UNLOCK FOR/i); await answer('Pay later[^"]*'); check('a payment that takes a while is waited for', await says(/PAYMENT UNDER WAY/i)); check('and unlocks by itself', await says(/UNLOCKED/, 60_000));
  await tap(d, 'Fly on'); await until('the title screen', title); await wait(500);
  });

  // Google's services restart themselves now and then, on real phones too (an update, new settings). The game needs nothing from them while flying
  await part("Google's services stop", async () => {
    const watch = async (what, n) => { const was = new Set(); for (let i = 0; i < n; i++) { for (const l of held()) was.add(l); await wait(250); } console.log(`     from Google's services, ${what}: ${[...was].slice(0, 6).join(' · ') || 'nothing'}`); };
    const google = () => { sh('am', 'force-stop', 'com.google.android.gms'); };
    const answer = async () => { const t = Date.now(); await page('1 + 1'); return Date.now() - t; };
    await restart(); let pid = running(); await watch('on the title screen', 4);
    if (view < NO_LINE && held().length) {
      // is it the game, or the web view? The same with nothing in it: the test app's empty page, in a process that never saw the game
      sh('am', 'force-stop', PKG); await wait(1500); console.log(`     ${sh('am', 'start', '-W', '-n', `${PKG}/${APP}.EmptyPage`).replace(/\s+/g, ' ').slice(0, 200)}`); await wait(8000); shot('18-empty-page');
      check('the old web view keeps a line to Google with an empty page too, so it is not the game', held().length > 0, `${where()}: ${held()[0] ?? 'no line'}`); sh('am', 'force-stop', PKG);
      const save = () => page(`localStorage.getItem('spacewaste-racer/save')`); await restart(); const before = await save(); google(); await wait(4000);
      const shut = !running(); check(shut ? "Android closed the game with Google's services, says its own record" : "the game goes on when Google's services stop", !shut || exits().some(withGoogle)); await restart(); known = exits().filter(withGoogle).length;
      check('and the save is still there', before && (await save()) === before, `${before?.length} characters`); return;
    }
    google(); await wait(4000); check("the game goes on when Google's services stop", running() === pid, running() ? `the page answers in ${await answer()} ms` : 'Android closed it');
    // and right as the track cards open
    await restart(); pid = running(); const t = Date.now(); google(); await tap(d, 'Quick Race'); google(); await tap(d, 'Race');
    const open = await until('the track cards', () => page(`!!document.querySelector('.cards.tracks .card')`), 60_000).catch(e => e.message); google(); await watch('with the track cards open', 8);
    google(); await wait(3000); check('and as the track cards open', open === true && running() === pid, running() ? `${open === true ? 'open' : open} after ${Date.now() - t} ms, the page answers in ${await answer()} ms` : 'Android closed it');
  });
  await part('closing', async () => {
  const kept = () => page(`localStorage.getItem('spacewaste-racer/save')`), before = await kept();
  await restart();
  check('the save is kept when the app is closed', before && (await kept()) === before, `${before?.length} characters`);
  await back(); check('back on the title screen leaves the app', await until('', async () => !inFront().startsWith(PKG), 20_000).catch(() => false), where()); await wait(1500); shot('13-left');
  });
} catch (e) { check('the run got to the end', false, e.stack); try { shot('x-failed'); await jammed(); } catch { /* no screen */ } }
let log = ''; try { log = sh('logcat', '-d'); } catch { check('the phone still answers', false); } writeFileSync(`${out}/logcat.txt`, log);
crashed(log, 'no crash'); check('no errors on the page', !errors.length, errors.join(' | ').slice(0, 600));
// the store's version, with Google's own shop: this emulator has no Play Store, so it should say so and go on as the free game
if (store) try {
  sh('am', 'force-stop', PKG); PKG = APP; adb('install', '-r', '-g', store); sh('logcat', '-c'); launch(); await wait(4000); await connect();
  const d = { page, back, shot, touch: null }; await until('the title screen', title, 120_000); const scale = await page('devicePixelRatio'); d.touch = touchAt(scale);
  adb('emu', 'sensor', 'set', 'acceleration', '9.81:0:0'); await wait(3000);
  await tap(d, 'Unlock the full game'); await wait(1500); await tap(d, 'Unlock the full game'); // (no price to show without Google)
  const said = await until('the shop to answer', async () => /Google Play can't be reached/.exec(await text(d))?.[0], 40_000).catch(e => e.message); shot('17-store-no-google');
  check('the store version says when Google Play is not there', /can't be reached/.test(said), said);
  const l = sh('logcat', '-d'); writeFileSync(`${out}/logcat-store.txt`, l); console.log(l.split('\n').filter(x => /SpaceWasters|BillingClient/.test(x)).slice(0, 12).map(x => `     | ${x.slice(0, 200)}`).join('\n')); crashed(l, 'and does not crash');
} catch (e) { check('the store version runs', false, `${e.message} · in front: ${where()}`); try { shot('x-store'); writeFileSync(`${out}/logcat-store.txt`, sh('logcat', '-d')); } catch { /* no screen */ } }
PKG = `${APP}.test`;
// Android's own record of why the app closed (this script closes it by "force stop", which Android writes down as the user's wish)
const all = exits().filter(x => x.includes(`process=${PKG} `) && !/USER REQUESTED/.test(x)), closed = all.filter(x => !withGoogle(x)); // (not the page's own process, tidied up when the app closes)
if (all.length > closed.length) console.log(`     closed by Android with Google's services, by the old web view: ${all.length - closed.length} times`);
check('the app never closed by itself', !closed.length, closed.map(x => /timestamp=.*?(?= traceFile| state=|$)/.exec(x)?.[0] ?? x).join(' | ').slice(0, 1500));
const stopped = log.split('\n').filter(l => /the page stopped: /.test(l)).map(l => l.replace(/^(\S+ \S+).*the page stopped: /, '$1 ')); // (the app starts the game again when only the page goes)
check('the page never stopped', !stopped.length, stopped.join(' | '));
if (closed.length || stopped.length || /ANR in com\.space/.test(log)) {
  const some = (title, lines, n) => console.log(`     ${title}\n${lines.slice(0, n).map(l => `     | ${l.slice(0, 230)}`).join('\n')}`);
  let crash = ''; try { crash = sh('logcat', '-b', 'crash', '-d'); } catch { /* none */ }
  some('what Android wrote down of the crash', crash.split('\n'), 60);
  some('around it', log.split('\n').filter(l => /lmkd|ANR in|the page stopped|Fatal signal|has died|Killing \d+:com\.space|OutOfMemory/i.test(l)), 40);
}
writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 2)); process.exit(results.every(r => r.ok) ? 0 : 1);
