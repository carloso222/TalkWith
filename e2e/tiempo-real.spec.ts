import { SESION, unico } from './soporte/entorno'
import { expect, test } from './soporte/fixtures'

/**
 * Flujo 4 · Tiempo real con dos sesiones a la vez. El propietario crea y borra un canal en la
 * configuración; la barra lateral del miembro (escuchas de Firestore) lo muestra y lo quita sin
 * recargar la página. Corre contra la API real: no necesita el servidor de Socket.io.
 *
 * Margen amplio solo para lo que cruza de una sesión a otra: Firestore lo entrega en ~150 ms
 * (medido desde Node), pero el canal de streaming del navegador a veces lo retiene 15-30 s.
 */
const ENTRE_SESIONES = { timeout: 45_000 }

test('un canal creado por el propietario aparece y desaparece en la sesión del miembro sin recargar', async ({ browser, servidorConMiembro: s }) => {
  test.setTimeout(150_000)
  const contextoPropietario = await browser.newContext({ storageState: SESION.propietario })
  const contextoMiembro = await browser.newContext({ storageState: SESION.miembro })
  try {
    const propietario = await contextoPropietario.newPage()
    const miembro = await contextoMiembro.newPage()

    await miembro.goto(`/app/s/${s.id}/sesiones`)
    await expect(miembro.getByRole('link', { name: 'general', exact: true })).toBeVisible()
    // marca en la página: si se recarga, desaparece
    await miembro.evaluate(() => Object.assign(globalThis, { __sinRecargar: true }))

    await propietario.goto(`/app/s/${s.id}/ajustes/canales`)
    const nombre = unico('vivo')
    await propietario.getByRole('button', { name: 'Crear canal' }).first().click()
    const formulario = propietario.getByRole('dialog', { name: 'Crear canal' })
    await formulario.getByLabel('Nombre del canal').fill(nombre)
    await formulario.getByRole('button', { name: 'Crear canal' }).click()
    await expect(propietario.getByRole('status').filter({ hasText: 'Canal creado correctamente' })).toBeVisible()

    const enlace = miembro.getByRole('link', { name: nombre, exact: true })
    await expect(enlace).toBeVisible(ENTRE_SESIONES)

    await propietario.getByRole('button', { name: `Eliminar ${nombre}`, exact: true }).click()
    await propietario.getByRole('dialog', { name: `¿Eliminar #${nombre}?` }).getByRole('button', { name: 'Eliminar canal' }).click()
    await expect(propietario.getByRole('status').filter({ hasText: 'Canal eliminado' })).toBeVisible()

    await expect(enlace).toHaveCount(0, ENTRE_SESIONES)
    expect(await miembro.evaluate(() => (globalThis as { __sinRecargar?: boolean }).__sinRecargar)).toBe(true)
  } finally {
    await contextoPropietario.close()
    await contextoMiembro.close()
  }
})
