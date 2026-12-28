import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 30000,
  webServer: {
    command: 'node .output/server/index.mjs',
    url: 'http://127.0.0.1:3397',
    env: { PORT: '3397', HOST: '127.0.0.1', NUXT_PUBLIC_MODE: 'demo' },
    reuseExistingServer: false,
  },
  use: {
    baseURL: 'http://127.0.0.1:3397',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'es-ES',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
});
