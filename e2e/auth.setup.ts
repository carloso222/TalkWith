import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { test as setup } from '@playwright/test'
import { cerrarSesiones, usuarioPersistido } from './soporte/api'
import { SESION, type Rol } from './soporte/entorno'

/**
 * Inicia sesión por la API (sin el formulario) y guarda el storageState de cada rol.
 * Firebase Auth lee al usuario del localStorage y lo pasa a IndexedDB al cargar la app;
 * el login por la interfaz se prueba aparte en crud-canales.spec.ts y sesion.spec.ts.
 */
for (const rol of ['propietario', 'miembro'] as Rol[]) {
  setup(`sesión por la API: ${rol}`, async ({ baseURL }) => {
    const { clave, valor } = await usuarioPersistido(rol)
    const estado = {
      cookies: [],
      origins: [{ origin: new URL(baseURL!).origin, localStorage: [{ name: clave, value: valor }] }],
    }
    await mkdir(dirname(SESION[rol]), { recursive: true })
    await writeFile(SESION[rol], JSON.stringify(estado, null, 2))
  })
}

setup.afterAll(cerrarSesiones)
