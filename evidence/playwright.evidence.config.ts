import { defineConfig } from '@playwright/test';
import * as path from 'path';
import { env } from '../utils/env';

/**
 * Separate config for the bug-evidence capture run (`npm run evidence`).
 * It re-reproduces every reported bug headlessly and writes screenshots + API/console
 * captures named by Bug ID into ./evidence. It is deliberately not part of `npm test`
 * because it asserts *defects* that will (hopefully) disappear once fixed.
 */
export default defineConfig({
  testDir: __dirname,
  testMatch: /capture\.spec\.ts/,
  outputDir: path.resolve(__dirname, '.playwright-out'),
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: env.baseUrl,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testDir: path.resolve(__dirname, '..', 'tests'), testMatch: /auth\.setup\.ts/ },
    {
      name: 'evidence',
      dependencies: ['setup'],
      use: { storageState: path.resolve(__dirname, '..', 'playwright', '.auth', 'user.json') },
    },
  ],
});
