import { defineConfig, devices } from '@playwright/test'
import { RUTA_BASE } from './ruta-base.ts'

const PUERTO = 4173
const URL_APP = `http://localhost:${PUERTO}${RUTA_BASE}`

/**
 * Pruebas de extremo a extremo sobre la build de producción (npm run build)
 * servida con `vite preview` y la ruta base real.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: URL_APP,
    locale: 'es-ES',
    trace: 'off',
    serviceWorkers: 'allow',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx vite preview --port ${PUERTO} --strictPort`,
    url: URL_APP,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
