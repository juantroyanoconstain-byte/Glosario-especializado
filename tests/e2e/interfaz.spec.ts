import { expect, test } from '@playwright/test'
import { avisoIncidenciaALaVista, crearDocumentada, descargarCopia, elegirCopia, FICTICIA, guardar, rellenarDefinicion, simularVersionNueva } from './ayudas'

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

  test('si no se puede guardar (hay que recargar), se ve el aviso de arriba y el mensaje del error no lo tapa', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'escrito en el teléfono' })
    await simularVersionNueva(page)
    // «Guardar» está abajo del todo; el aviso, arriba.
    await guardar(page)
    await expect(page.locator('.avisos')).toContainText('La app se actualizó en otra pestaña o ventana.')
    await avisoIncidenciaALaVista(page)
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

test.describe('Avisos breves', () => {
  test('con un diálogo abierto salen dentro de él: se ven, se anuncian y se pueden cerrar', async ({ page }) => {
    await crearDocumentada(page)
    const { texto } = await descargarCopia(page)
    await elegirCopia(page, texto, 'copia-ficticia.json')
    await page.evaluate(() => document.querySelector('.avisos')?.replaceChildren())
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    const dialogo = page.getByRole('dialog')
    // Su zona de mensajes está desde que se abre (así el lector de pantalla anuncia lo que llegue).
    const zona = dialogo.getByRole('status')
    await expect(zona).toHaveCount(1)
    await expect(zona).toBeEmpty()

    const [descarga] = await Promise.all([page.waitForEvent('download'), dialogo.getByRole('button', { name: 'Descargar copia de lo actual' }).click()])
    const aviso = zona.locator('.aviso')
    await expect(aviso).toContainText(`Copia descargada: ${descarga.suggestedFilename()}.`)
    await expect(aviso).toBeVisible()
    await expect(page.locator('.avisos')).toBeEmpty()
    await aviso.getByRole('button', { name: 'Cerrar aviso' }).click()
    await expect(aviso).toHaveCount(0)
    await expect(dialogo).toBeVisible()
  })
})

test.describe('Diálogos', () => {
  test('si la acción es peligrosa, el foco empieza en «Cancelar», aunque el texto lleve otros botones', async ({ page }) => {
    await crearDocumentada(page)
    const { texto } = await descargarCopia(page)
    await elegirCopia(page, texto, 'copia-ficticia.json')
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    const dialogo = page.getByRole('dialog')
    // Su texto lleva «Descargar copia de lo actual» antes de «Reemplazar mis datos» y «Cancelar».
    await expect(dialogo.getByRole('button')).toHaveText(['Descargar copia de lo actual', 'Reemplazar mis datos', 'Cancelar'])
    await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialogo).toHaveCount(0)
    await expect(page.locator('.zona-deshacer')).toContainText('No hay ninguna importación que deshacer.')
  })
})
