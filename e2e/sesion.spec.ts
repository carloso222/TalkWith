import { expect, iniciarSesionPorInterfaz, test } from './soporte/fixtures'

/** Flujo 2 · Sesión y redirección, sin sesión guardada (contexto limpio). */
test.describe('sesión y redirección', () => {
  test('una ruta privada sin sesión manda al login y, al entrar, regresa a ella', async ({ page, servidor }) => {
    const privada = `/app/s/${servidor.id}/ajustes/canales`
    await page.goto(privada)
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Bienvenido a TalkWith' })).toBeVisible()

    await iniciarSesionPorInterfaz(page, 'propietario')
    await expect(page).toHaveURL(new RegExp(`${privada}$`))
    await expect(page.getByRole('heading', { name: 'Canales', exact: true })).toBeVisible()
  })

  test('con credenciales inválidas se queda en el login con el error de la API', async ({ page }) => {
    await page.goto('/login')
    // revisa (sin reemplazar) la respuesta real de Firebase Auth
    const respuesta = page.waitForResponse((r) => r.url().includes('identitytoolkit.googleapis.com') && r.request().method() === 'POST')
    await iniciarSesionPorInterfaz(page, 'propietario', `incorrecta-${Date.now()}`)

    const res = await respuesta
    expect(res.status()).toBe(400)
    expect((await res.json()).error.message).toMatch(/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD/)

    await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.')
    await expect(page).toHaveURL(/\/login$/)
  })
})
