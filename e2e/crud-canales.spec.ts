import { nombresCanales } from './soporte/api'
import { unico } from './soporte/entorno'
import { expect, iniciarSesionPorInterfaz, test } from './soporte/fixtures'

/**
 * Flujo 1 · CRUD completo de canales (el CRUD de la Entrega 2) contra la API real.
 * Es la única prueba que también cubre el login por la interfaz con la cuenta del propietario.
 */
test('el propietario inicia sesión, crea, ve, edita y elimina un canal', async ({ page, servidor }) => {
  await page.goto('/login')
  await iniciarSesionPorInterfaz(page, 'propietario')
  await expect(page).toHaveURL(/\/app$/)

  await page.goto(`/app/s/${servidor.id}/ajustes/canales`)
  await expect(page.getByRole('heading', { name: 'Canales', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ver detalle de general' })).toBeVisible()

  // Crear
  const nombre = unico('e2e')
  await page.getByRole('button', { name: 'Crear canal' }).first().click()
  const formulario = page.getByRole('dialog', { name: 'Crear canal' })
  await formulario.getByLabel('Nombre del canal').fill(nombre)
  await formulario.getByLabel('Descripción').fill('Canal de la prueba e2e')
  await formulario.getByRole('button', { name: 'Crear canal' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Canal creado correctamente' })).toBeVisible()
  await expect(formulario).toBeHidden()

  // Verlo en la lista (y en Firestore)
  await expect(page.getByRole('button', { name: `Ver detalle de ${nombre}`, exact: true })).toBeVisible()
  await expect.poll(() => nombresCanales(servidor.id)).toContain(nombre)

  // Editar
  const editado = `${nombre}-editado`
  await page.getByRole('button', { name: `Editar ${nombre}`, exact: true }).click()
  const edicion = page.getByRole('dialog', { name: 'Editar canal' })
  await expect(edicion.getByLabel('Nombre del canal')).toHaveValue(nombre)
  await edicion.getByLabel('Nombre del canal').fill(editado)
  await edicion.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Canal actualizado' })).toBeVisible()
  await expect(page.getByRole('button', { name: `Ver detalle de ${editado}`, exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: `Ver detalle de ${nombre}`, exact: true })).toHaveCount(0)
  await expect.poll(() => nombresCanales(servidor.id)).toContain(editado)

  // Eliminar con confirmación: primero se cancela y el canal sigue ahí
  await page.getByRole('button', { name: `Eliminar ${editado}`, exact: true }).click()
  const confirmacion = page.getByRole('dialog', { name: `¿Eliminar #${editado}?` })
  await confirmacion.getByRole('button', { name: 'Cancelar' }).click()
  await expect(confirmacion).toBeHidden()
  await expect(page.getByRole('button', { name: `Ver detalle de ${editado}`, exact: true })).toBeVisible()

  await page.getByRole('button', { name: `Eliminar ${editado}`, exact: true }).click()
  await confirmacion.getByRole('button', { name: 'Eliminar canal' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Canal eliminado' })).toBeVisible()
  await expect(page.getByRole('button', { name: `Ver detalle de ${editado}`, exact: true })).toHaveCount(0)
  await expect.poll(() => nombresCanales(servidor.id)).not.toContain(editado)
})
