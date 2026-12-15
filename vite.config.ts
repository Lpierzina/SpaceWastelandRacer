import { defineConfig } from 'vitest/config';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run dev:mobile` serves over https on the local network: phones only allow tilt (motion sensors) on secure pages.
export default defineConfig(({ mode }) => ({
  base: './', // relative paths so the build also loads from file:// inside Electron
  plugins: mode === 'mobile' ? [basicSsl()] : [],
  server: mode === 'mobile' ? { host: true } : {},
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  // site/ holds a committed copy of the build for static hosting; keep the dev server from scanning it
  optimizeDeps: { entries: ['index.html'] },
  // the full-race simulations take 2-3 s on a fast machine and over 5 s (vitest's default limit) on CI runners
  test: { include: ['test/**/*.test.ts'], environment: 'node', testTimeout: 30_000 },
}));
