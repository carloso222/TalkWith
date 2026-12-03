import { SESION } from './soporte/entorno'
import { expect, test } from './soporte/fixtures'

/**
 * Flujo 3 · Permisos. El miembro no gestiona el servidor: no ve los botones de configuración,
 * invitar ni crear canales, y /ajustes muestra la vista 403. El caso del propietario es el
 * control: demuestra que esos mismos botones sí existen para quien tiene permiso.
 */
test.describe('como miembro', () => {
  test.use({ storageState: SESION.miembro })

  test('no ve las acciones restringidas y la configuración muestra acceso denegado', async ({ page, servidorConMiembro: s }) => {
    await page.goto(`/app/s/${s.id}/sesiones`)
    await expect(page.getByRole('link', { name: 'general', exact: true })).toBeVisible()

    await expect(page.getByRole('link', { name: 'Configuración del servidor' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Invitar personas' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /^Crear canal en/ })).toHaveCount(0)

    await page.goto(`/app/s/${s.id}/ajustes/canales`)
    await expect(page.getByRole('heading', { name: 'No tienes permiso para ver esto' })).toBeVisible()
    await expect(page.getByText('403', { exact: true })).toBeVisible()
    await expect(page).toHaveTitle(/Acceso denegado/)
  })
})

test.describe('como propietario', () => {
  test.use({ storageState: SESION.propietario })

  test('ve las acciones de gestión y abre la configuración', async ({ page, servidor: s }) => {
    await page.goto(`/app/s/${s.id}/sesiones`)
    await expect(page.getByRole('link', { name: 'general', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Invitar personas' })).toBeVisible()

    await page.getByRole('link', { name: 'Configuración del servidor' }).click()
    await expect(page).toHaveURL(new RegExp(`/app/s/${s.id}/ajustes$`))
    await expect(page.getByRole('heading', { name: 'No tienes permiso para ver esto' })).toHaveCount(0)
  })
})
