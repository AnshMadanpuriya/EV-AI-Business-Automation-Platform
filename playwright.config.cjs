const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests/browser', timeout: 45000, fullyParallel: false, workers: 1,
  use: { baseURL: 'http://127.0.0.1:5099', headless: true, trace: 'retain-on-failure',
    launchOptions: { ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) } },
  reporter: [['list'], ['json', { outputFile: 'test-results/browser-results.json' }]],
  webServer: { command: 'node tests/browser-server.cjs', url: 'http://127.0.0.1:5099/api/ready', reuseExistingServer: false, timeout: 60000 },
});
