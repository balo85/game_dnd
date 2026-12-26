import { defineConfig } from 'vitest/config';
// @ts-expect-error: a build script without types.
import { offline } from './tools/pwa/plugin.mjs';

export default defineConfig({
  base: './',
  define: { __BUILD_TIME__: Date.now() },
  build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
  plugins: [offline()],
  test: { include: ['tests/unit/**/*.test.ts'] },
});
