import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: 6,
  // GitHub runners differ in speed by up to two times from one run to the next.
  timeout: 60_000,
  use: { baseURL: 'http://127.0.0.1:4179', channel: 'chrome' },
  webServer: { command: 'npx vite build --mode test --outDir test-dist && npx vite preview --outDir test-dist --host 127.0.0.1 --port 4179 --strictPort', url: 'http://127.0.0.1:4179', reuseExistingServer: false },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
});
