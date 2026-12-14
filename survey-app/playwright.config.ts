import { defineConfig } from '@playwright/test'

const browser = process.env.PHASE3_CHROMIUM
const capture = process.env.PHASE3_CAPTURE
export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 6_000 },
  fullyParallel: true,
  use: {
    actionTimeout: 10_000,
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1440, height: 1060 },
    launchOptions: browser ? { executablePath: browser } : undefined,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !capture,
  },
})
