import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Rolldown normaliza las rutas de los módulos a "/", también en Windows.
const enModulos = (...paquetes: string[]) => new RegExp(`node_modules/(${paquetes.join('|')})/`)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        // Vendors en chunks propios: ninguno pasa de 500 kB y el navegador los cachea aparte del código de la app.
        codeSplitting: {
          groups: [
            { name: 'vendor-firestore', test: enModulos('@firebase/firestore', 'firebase/firestore'), priority: 30 },
            { name: 'vendor-auth', test: enModulos('@firebase/auth', 'firebase/auth'), priority: 30 },
            { name: 'vendor-firebase', test: enModulos('@firebase/[^/]+', 'firebase', 'idb'), priority: 20 },
            { name: 'vendor-socket', test: enModulos('socket[.]io-client', 'engine[.]io-client', 'socket[.]io-parser', '@socket[.]io/[^/]+', 'engine[.]io-parser'), priority: 20 },
            { name: 'vendor-react', test: enModulos('react', 'react-dom', 'react-router', 'scheduler'), priority: 20 },
          ],
        },
      },
    },
  },
})
