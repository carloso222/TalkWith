import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Pruebas unitarias y de componentes. Las pruebas de reglas viven en pruebas/ (TW 04).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      // Capa de datos, guardias y utilidades: donde vive la lógica que más importa probar.
      include: ['src/services/**', 'src/guards/**', 'src/lib/**'],
      exclude: ['**/*.test.{ts,tsx}'],
      reporter: ['text', 'html'],
      reportsDirectory: 'coverage',
      thresholds: { statements: 60, branches: 60, functions: 60, lines: 60 },
    },
  },
})
