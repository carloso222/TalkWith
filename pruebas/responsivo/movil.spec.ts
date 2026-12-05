import { expect, test, type Page } from '@playwright/test'

const ANCHO = 375

/** Pantallas públicas: [ruta, nombre de la captura (sin captura si es null)]. */
const pantallas: [string, string | null][] = [
  ['/', 'landing'],
  ['/login', 'login'],
  ['/registro', null],
]

/** Junta los errores de consola y las excepciones de la página. */
function vigilarErrores(page: Page): string[] {
  const errores: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errores.push(`console.error: ${m.text()}`) })
  page.on('pageerror', (e) => errores.push(`pageerror: ${e.message}`))
  return errores
}

for (const [ruta, captura] of pantallas) {
  test(`${ruta} no tiene scroll horizontal a ${ANCHO} px`, async ({ page }) => {
    const errores = vigilarErrores(page)
    await page.goto(ruta)
    await page.waitForLoadState('networkidle')

    const ancho = await page.evaluate<number>('document.documentElement.scrollWidth')
    console.log(`${ruta}: scrollWidth = ${ancho}`)
    expect(ancho).toBeLessThanOrEqual(ANCHO)

    if (captura) await page.screenshot({ path: `docs/capturas/movil/${captura}.png`, fullPage: true })
    expect(errores).toEqual([])
  })
}
