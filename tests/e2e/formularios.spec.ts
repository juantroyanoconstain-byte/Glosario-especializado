/**
 * Formularios: lo escrito se conserva en este dispositivo (borrador local) si la app se recarga, se cierra o se
 * sale de la pantalla, y se borra al guardar, al cancelar o al descartarlo. Los datos son ficticios.
 */
import { expect, test, type Page } from '@playwright/test'
import { campo, rellenarDefinicion } from './ayudas'

const RECUPERADO = 'Se recuperó lo que estabas escribiendo la última vez.'

/** Sale del formulario y vuelve a él (sin recargar). */
async function salirYVolver(page: Page, ruta: string): Promise<void> {
  await page.goto('#/ajustes')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ajustes')
  await page.goto(ruta)
}

test.describe('«Añadir definición»', () => {
  test('«Descartar lo recuperado» vacía el formulario, y lo descartado no vuelve', async ({ page }) => {
    await rellenarDefinicion(page, { termino: 'término a medio escribir ficticio', cita: 'Cita ficticia a medias.' })
    await salirYVolver(page, '#/nueva')
    await expect(page.getByText(RECUPERADO)).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('término a medio escribir ficticio')

    await page.getByRole('button', { name: 'Descartar lo recuperado' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('')
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('')

    // Ni al salir y volver, ni al recargar.
    await salirYVolver(page, '#/nueva')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    await expect(page.getByText(RECUPERADO)).toHaveCount(0)
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('')
  })
})
