// Checks that the repository is deployable on Shadw (and Vercel) as a static site.
// Usage: node scripts/check-shadw.mjs   (after `npm run build`, it also checks site/ matches dist/)
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const bad = [];
const fail = (m) => bad.push(m);
const json = (p) => { try { return JSON.parse(readFileSync(join(root, p), 'utf8')); } catch (e) { fail(`${p}: ${e.message}`); return {}; } };

const BASE = 'https://spacewastelandracer.shadw.app';
const v = json('vercel.json'), vi = json('site/vercel.json'), fl = json('fluid.json');
for (const [name, c, out] of [['vercel.json', v, 'site'], ['site/vercel.json', vi, '.']]) {
  if (c.framework !== null) fail(`${name}: framework must be null`);
  if (c.installCommand !== '' || c.buildCommand !== '') fail(`${name}: install and build commands must be empty`);
  if (c.outputDirectory !== out) fail(`${name}: outputDirectory must be "${out}"`);
  if (c.cleanUrls !== true || c.fluid !== true) fail(`${name}: cleanUrls and fluid must be true`);
}
if (fl.project !== 'spacewastelandracer') fail('fluid.json: project');
if (fl.static_dir !== 'site') fail('fluid.json: static_dir');
if (JSON.stringify(fl.routes) !== JSON.stringify([{ pattern: '/', target: 'static' }])) fail('fluid.json: routes must be exactly [{"pattern":"/","target":"static"}]');
const vig = existsSync(join(root, '.vercelignore')) ? readFileSync(join(root, '.vercelignore'), 'utf8').split('\n').filter(Boolean) : [];
if (!vig.length || vig.some((l) => !l.startsWith('/'))) fail('.vercelignore: every entry must be anchored at the root (start with /)');

// the page
const idx = join(root, 'site/index.html');
if (!existsSync(idx)) fail('site/index.html missing: run npm run build:site');
else {
  const h = readFileSync(idx, 'utf8');
  for (const m of h.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const u = m[1];
    if (/^https?:|^data:|^#/.test(u)) continue;
    if (u.startsWith('/')) fail(`site/index.html: absolute path ${u} breaks under a sub-path; use a relative one`);
    else if (!existsSync(join(root, 'site', u))) fail(`site/index.html: ${u} does not exist in site/`);
  }
  const og = /property="og:image" content="([^"]+)"/.exec(h);
  if (!og || !og[1].startsWith(BASE + '/')) fail('og:image must be absolute on ' + BASE);
  else if (!existsSync(join(root, 'site', og[1].slice(BASE.length + 1)))) fail('og:image file missing from site/');
}

// Shadw packs the checkout into ustar archives: a path over 100 bytes cannot be packed
const files = execSync('git ls-files', { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
for (const f of files) if (Buffer.byteLength(f) > 100) fail(`path over 100 bytes (Shadw cannot pack it): ${f}`);

// site/ matches a fresh build when dist/ exists
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
if (existsSync(join(root, 'dist'))) {
  const a = walk(join(root, 'dist')).map((f) => relative(join(root, 'dist'), f)).sort();
  const b = walk(join(root, 'site')).map((f) => relative(join(root, 'site'), f)).filter((f) => f !== 'vercel.json').sort();
  if (JSON.stringify(a) !== JSON.stringify(b)) fail('site/ and dist/ list different files: run npm run build:site');
  else for (const f of a) if (!readFileSync(join(root, 'dist', f)).equals(readFileSync(join(root, 'site', f)))) fail(`site/${f} differs from dist/${f}: run npm run build:site`);
}

if (bad.length) { console.error('FAILED\n - ' + bad.join('\n - ')); process.exit(1); }
console.log(`shadw config ok (${files.length} tracked files, longest path ${Math.max(...files.map((f) => Buffer.byteLength(f)))} bytes)`);
