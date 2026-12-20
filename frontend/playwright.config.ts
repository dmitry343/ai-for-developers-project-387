import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

// Local e2e stack (docs/adr/0005-e2e-local-stack-in-check-docker-in-ci.md): Laravel by `php artisan serve`
// on a fresh e2e SQLite file, and the SPA build behind scripts/e2e-server.mjs, which routes like the
// Docker image's Caddyfile. Ports differ from `mise run dev:*` (8000/3000), so a running dev setup is never hit.
// E2E_BASE_URL runs the same tests against an app that is already running, and Playwright starts no
// servers: `mise run test:e2e:docker` points it at a fresh container of the Docker image.
const externalBaseURL = process.env.E2E_BASE_URL
const port = 3100
const backendPort = 8100
const baseURL = externalBaseURL ?? `http://localhost:${port}`
const backendURL = `http://127.0.0.1:${backendPort}`
const backendDir = resolve(import.meta.dirname, '../backend')

// Only Chromium for now: see docs/adr/0001-playwright-e2e-for-frontend.md.
export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  // Tests share one backend database and create unique data, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL,
    timezoneId: 'Europe/Moscow',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: externalBaseURL
    ? []
    : [
        {
          // e2e:prepare recreates database/e2e.sqlite (migrations, demo meeting types, a historical meeting without a
          // topic) and refuses any other database. --no-reload keeps DB_DATABASE: otherwise `serve` drops variables not in its passthrough list.
          command: `php artisan e2e:prepare && php artisan serve --host=127.0.0.1 --port=${backendPort} --no-reload`,
          cwd: backendDir,
          url: `${backendURL}/up`,
          env: {
            APP_ENV: 'e2e',
            // Validation messages are Russian (locale ru); a developer's older backend/.env may still say en.
            APP_LOCALE: 'ru',
            DB_CONNECTION: 'sqlite',
            DB_DATABASE: resolve(backendDir, 'database/e2e.sqlite'),
          },
          reuseExistingServer: false,
          timeout: 60_000,
        },
        {
          // Always a fresh build of the current code, never a server left running.
          command: 'npm run build && node scripts/e2e-server.mjs',
          url: baseURL,
          env: { PORT: String(port), BACKEND_URL: backendURL },
          reuseExistingServer: false,
          timeout: 180_000,
        },
      ],
})
