import { test as base, expect, type Page } from '@playwright/test'
import { cerrarSesiones, crearServidor, eliminarServidor, unirMiembro, type ServidorPrueba } from './api'
import { credenciales, type Rol } from './entorno'

/**
 * Fixtures de datos: cada prueba que los pide obtiene un servidor propio con nombre único,
 * creado en la API real antes de empezar y borrado al terminar (aunque la prueba falle).
 */
// Playwright exige desestructurar el primer argumento de cada fixture, aunque no use ninguna (`{}`).
// oxlint-disable no-empty-pattern
export const test = base.extend<{ servidor: ServidorPrueba; servidorConMiembro: ServidorPrueba }, { conexionesFirebase: void }>({
  // cierra las sesiones de Firebase del worker al terminar, para que Node no se quede colgado
  conexionesFirebase: [
    async ({}, usar) => {
      await usar()
      await cerrarSesiones()
    },
    { scope: 'worker', auto: true },
  ],
  servidor: async ({}, usar) => {
    const servidor = await crearServidor()
    try {
      await usar(servidor)
    } finally {
      await eliminarServidor(servidor)
    }
  },
  servidorConMiembro: async ({ servidor }, usar) => {
    await unirMiembro(servidor)
    await usar(servidor)
  },
})

export { expect }

/** Llena y envía el formulario de /login con el usuario de prueba de un rol. */
export async function iniciarSesionPorInterfaz(page: Page, rol: Rol, contrasena?: string): Promise<void> {
  const datos = credenciales(rol)
  await page.getByLabel('Correo').fill(datos.correo)
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena ?? datos.contrasena)
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
}
