import { defineConfig, devices } from '@playwright/test'
import { RUTA_BASE } from './ruta-base.ts'

// Los puertos se pueden cambiar (PUERTO_E2E, PUERTO_E2E_DOS_VERSIONES) para lanzar dos tandas de pruebas a la vez
// desde copias distintas del repositorio sin que choquen.
const PUERTO = Number(process.env.PUERTO_E2E ?? 4173)
const URL_APP = `http://localhost:${PUERTO}${RUTA_BASE}`
/**
 * Servidor con dos builds (A y B) para probar «Hay una versión nueva», y una tercera (C) con el interruptor de
 * emergencia encendido (tests/e2e/actualizacion.spec.ts).
 */
const PUERTO_DOS_VERSIONES = Number(process.env.PUERTO_E2E_DOS_VERSIONES ?? 4174)
const URL_DOS_VERSIONES = `http://127.0.0.1:${PUERTO_DOS_VERSIONES}${RUTA_BASE}`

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
  webServer: [
    {
      command: `npx vite preview --port ${PUERTO} --strictPort`,
      url: URL_APP,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // Construye las versiones A, B y C al arrancar: nunca se reutiliza uno viejo.
      command: 'node tests/e2e/servidor-dos-versiones.mjs',
      url: URL_DOS_VERSIONES,
      reuseExistingServer: false,
      timeout: 180_000,
      env: { PUERTO: String(PUERTO_DOS_VERSIONES), RUTA_BASE },
    },
  ],
})
