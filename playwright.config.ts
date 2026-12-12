import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

const testDir = defineBddConfig({
  features: 'features/**/*.feature',
  steps: 'features/**/*.ts',
  outputDir: '.features-gen',
  missingSteps: 'fail-on-gen',
});

export default defineConfig({
  testDir,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4179', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run dev --workspace @constancia/frontend -- --host 127.0.0.1 --port 4179',
    url: 'http://127.0.0.1:4179/demo',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
