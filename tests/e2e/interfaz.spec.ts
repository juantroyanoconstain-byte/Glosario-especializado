import { expect, test } from '@playwright/test'
import { crearDocumentada, FICTICIA } from './ayudas'

test.describe('Interfaz en tamaño de teléfono', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('después de guardar, ningún aviso tapa los botones del siguiente formulario', async ({ page }) => {
    await crearDocumentada(page)
    await expect(page.locator('.aviso')).toContainText('Definición guardada')
    await page.getByRole('link', { name: 'Añadir definición' }).click()
    await expect(page).toHaveURL(/#\/nueva\?termino=/)
    await expect(page.getByRole('combobox', { name: /Término/ })).toHaveValue(FICTICIA.termino)
    // «trial» comprueba que el botón recibiría el toque, sin pulsarlo.
    await page.getByRole('button', { name: 'Guardar', exact: true }).click({ trial: true, timeout: 1000 })
    await page.getByRole('button', { name: 'Guardar como borrador' }).click({ trial: true, timeout: 1000 })
    await page.getByRole('button', { name: 'Cancelar' }).click({ trial: true, timeout: 1000 })
  })
})

test.describe('Interfaz en pantallas anchas (con la cabecera fija)', () => {
  test.use({ viewport: { width: 1280, height: 700 } })

  test('la cabecera no tapa lo que recibe el foco (p. ej., un título al que la app lleva)', async ({ page }) => {
    await page.goto('#/ajustes')
    const titulo = page.getByRole('heading', { level: 2, name: 'Copias de seguridad' })
    await expect(titulo).toBeVisible()
    const cabecera = (await page.locator('.cabecera').boundingBox())!
    const bordeCabecera = cabecera.y + cabecera.height
    // El título queda justo debajo del borde de arriba, es decir, detrás de la cabecera.
    await titulo.evaluate((el) => {
      ;(el as HTMLElement).tabIndex = -1
      window.scrollBy(0, el.getBoundingClientRect().top - 10)
    })
    expect((await titulo.boundingBox())!.y).toBeLessThan(bordeCabecera)
    await titulo.evaluate((el) => (el as HTMLElement).focus())
    await expect(titulo).toBeFocused()
    await expect.poll(async () => (await titulo.boundingBox())!.y).toBeGreaterThanOrEqual(bordeCabecera)
  })
})
