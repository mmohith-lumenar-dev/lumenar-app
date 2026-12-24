import { defineConfig } from '@playwright/test'

/** Runs the product layout on sample data, so it needs no backend. */
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, timeout: 40_000, retries: process.env.CI ? 1 : 0, reporter: process.env.CI ? 'github' : 'line',
  use: { baseURL: 'http://localhost:5192', trace: 'retain-on-failure' },
  webServer: { command: 'npx vite build --mode e2e --logLevel error && npx vite preview --outDir dist-e2e --port 5192 --strictPort', url: 'http://localhost:5192', reuseExistingServer: false },
})
