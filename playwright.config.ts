import { defineConfig, devices } from '@playwright/test';

const ci = !!process.env.CI;
/** На своей машине рисует видеокарта, в GitHub Actions ее нет – там программная отрисовка. */
const gpu = ci ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: ci ? 600_000 : 60_000,
  retries: ci ? 1 : 0,
  // Две игры сразу делят один процессор, и кадры идут вдвое реже: в GitHub на машину один тест.
  workers: ci ? 1 : 6,
  fullyParallel: true,
  reporter: [['list']],
  expect: { timeout: ci ? 30_000 : 5_000 },
  use: { baseURL: 'http://localhost:5173', viewport: { width: 1280, height: 720 }, trace: 'off' },
  webServer: { command: ci ? 'npx vite preview --port 5173 --strictPort' : 'npx vite', url: 'http://localhost:5173', reuseExistingServer: !ci },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, launchOptions: { args: gpu } }, testIgnore: /browsers\.spec/ },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 720 } }, testMatch: /browsers\.spec/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 720 } }, testMatch: /browsers\.spec/ },
    { name: 'chromium-week', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, launchOptions: { args: gpu } }, testMatch: /browsers\.spec/ },
  ],
});
