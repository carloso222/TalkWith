import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

/**
 * Pruebas e2e contra la API real (Firebase Auth + Firestore del proyecto de E2E_FIREBASE_*).
 * Las variables salen de .env.e2e (ver .env.e2e.example) o del entorno (GitHub Secrets en CI).
 */
if (existsSync('.env.e2e')) process.loadEnvFile('.env.e2e')

const PUERTO = 5174
const urlPropia = process.env.E2E_BASE_URL?.trim()
const baseURL = urlPropia || `http://localhost:${PUERTO}`

export default defineConfig({
  testDir: 'e2e',
  // Firestore tarda en propagar los cambios entre clientes: margen amplio pero sin exagerar
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // pocos workers: todas las pruebas usan las mismas dos cuentas de la API real
  workers: 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'es-MX',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
    },
  ],
  // Sin E2E_BASE_URL se levanta la app con Vite, apuntando al mismo proyecto de Firebase que las pruebas.
  // Las variables del proceso tienen prioridad sobre .env y .env.local.
  webServer: urlPropia
    ? undefined
    : {
        command: `npx vite --port ${PUERTO} --strictPort`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: {
          VITE_USE_EMULATORS: 'false',
          VITE_FIREBASE_API_KEY: process.env.E2E_FIREBASE_API_KEY ?? '',
          VITE_FIREBASE_AUTH_DOMAIN: process.env.E2E_FIREBASE_AUTH_DOMAIN ?? '',
          VITE_FIREBASE_PROJECT_ID: process.env.E2E_FIREBASE_PROJECT_ID ?? '',
          VITE_FIREBASE_STORAGE_BUCKET: process.env.E2E_FIREBASE_STORAGE_BUCKET ?? '',
          VITE_FIREBASE_MESSAGING_SENDER_ID: process.env.E2E_FIREBASE_MESSAGING_SENDER_ID ?? '',
          VITE_FIREBASE_APP_ID: process.env.E2E_FIREBASE_APP_ID ?? '',
          VITE_SOCKET_URL: process.env.E2E_SOCKET_URL || 'http://localhost:3000',
        },
      },
})
