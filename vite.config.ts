import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // relative paths so the build also loads from file:// inside Electron
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
