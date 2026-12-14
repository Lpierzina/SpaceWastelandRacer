// Builds the game (type-check + vite build) and copies dist/ into site/, the folder Shadw serves.
// Shadw runs no install or build on the host, so the built game is committed. site/vercel.json is kept.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
execSync('npm run build', { cwd: root, stdio: 'inherit' });
const site = join(root, 'site');
for (const f of existsSync(site) ? readdirSync(site) : []) if (f !== 'vercel.json') rmSync(join(site, f), { recursive: true, force: true });
cpSync(join(root, 'dist'), site, { recursive: true });
console.log('site/ rebuilt from dist/');
