import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: '.',
  testMatch: /\.spec\.mjs$/,
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: 'http://127.0.0.1:41963',
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    launchOptions: {
      channel: 'chrome',
      args: ['--disable-background-networking', '--disable-extensions'],
    },
  },
  webServer: {
    command: 'node tests/north/serve.mjs',
    cwd: process.cwd(),
    port: 41963,
    reuseExistingServer: false,
  },
})
