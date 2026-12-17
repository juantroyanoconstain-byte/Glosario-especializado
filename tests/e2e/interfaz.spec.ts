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
