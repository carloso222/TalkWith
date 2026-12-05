import { defineConfig, devices } from '@playwright/test'

/**
 * Prueba de diseño móvil (375 px) de las pantallas públicas.
 * Es independiente de la e2e: no usa .env.e2e ni el proyecto "setup", solo sirve la build con `vite preview`.
 * Ejecutar con `npm run build && npm run test:responsivo`.
 */
const PUERTO = 4173

export default defineConfig({
  testDir: 'pruebas/responsivo',
  timeout: 30_000,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    locale: 'es-MX',
    ...devices['Desktop Chrome'],
    viewport: { width: 375, height: 812 },
  },
  webServer: {
    command: `npm run preview -- --port ${PUERTO} --strictPort`,
    url: `http://localhost:${PUERTO}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
