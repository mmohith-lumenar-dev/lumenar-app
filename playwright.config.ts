import { defineConfig, devices } from '@playwright/test'

/** app.spec.ts runs the product layout on sample data. server.spec.ts runs it as a developer would with LUMENAR_API set, against a small stand-in. */
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, timeout: 40_000, retries: process.env.CI ? 1 : 0, reporter: process.env.CI ? 'github' : 'line',
  use: { baseURL: 'http://localhost:5192', trace: 'retain-on-failure' },
  projects: ['chromium', 'firefox', 'webkit'].map((name) => ({ name, use: devices[{ chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari' }[name]!] })),
  webServer: [
    { command: 'npx vite build --mode e2e --logLevel error && npx vite preview --outDir dist-e2e --port 5192 --strictPort', url: 'http://localhost:5192', reuseExistingServer: false },
    { command: 'node e2e/stand-in.mjs', url: 'http://localhost:5294', reuseExistingServer: false },
    { command: 'npx vite --port 5293 --strictPort', env: { LUMENAR_API: 'http://localhost:5294' }, url: 'http://localhost:5293', reuseExistingServer: false },
  ],
})
