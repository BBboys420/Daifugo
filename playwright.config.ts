import { defineConfig, devices } from '@playwright/test';

const port = 4179;
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  workers: 2,
  use: { baseURL: origin, trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run build && npm start',
    env: {
      HOST: '127.0.0.1',
      PORT: String(port),
      DAIFUGO_CPU_MS: '80',
      DAIFUGO_TURN_MS: '20000',
      DAIFUGO_GRACE_MS: '4000',
    },
    url: `${origin}/health`,
    reuseExistingServer: false,
    timeout: 90_000,
  },
  projects: [
    { name: 'desktop-chromium', testMatch: /.*\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', testMatch: /mobile\.spec\.ts/, use: { ...devices['Pixel 7'] } },
  ],
});
