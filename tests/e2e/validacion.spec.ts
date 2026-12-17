import { expect, test } from '@playwright/test'
import { campo, crearDocumentada, FICTICIA, guardar, guardarComoBorrador, rellenarDefinicion } from './ayudas'

test.describe('Criterio 1: validación', () => {
  test('sin localización no se guarda como documentada y el error aparece junto al campo', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, localizacion: '' })
    await guardar(page)
    const localizacion = campo(page, 'localizacion')
    await expect(localizacion.locator('.error-campo')).toHaveText(/Falta la localización exacta/)
    await expect(localizacion.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator('.resumen-errores')).toContainText('faltan datos para que esté documentada')
    await expect(page).toHaveURL(/#\/nueva$/)
    // Nada se guardó.
    await page.goto('#/')
    await expect(page.getByText(FICTICIA.termino)).toHaveCount(0)
  })

  test('como borrador va a «Borradores», no a la ficha, y el término no sale en la A–Z', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'término solo en borrador', localizacion: '' })
    await guardarComoBorrador(page)
    await expect(page).toHaveURL(/#\/borradores$/)
    const borrador = page.locator('.item-borrador')
    await expect(borrador).toHaveCount(1)
    await expect(borrador).toContainText('término solo en borrador')
    await expect(borrador).toContainText('Falta la localización exacta')
    await expect(borrador).toContainText('no sale en el índice A–Z')
    await expect(borrador.locator('.etiqueta.sin-documentar')).toHaveText('sin definiciones documentadas')
    // Cada cosa pendiente cuenta una sola vez.
    await expect(page.getByRole('navigation').getByRole('link', { name: /Borradores\s*\(1\)/ })).toBeVisible()
    await expect(page.locator('.sin-definiciones')).toHaveCount(0)

    await page.goto('#/')
    await expect(page.locator('.lista-terminos')).toHaveCount(0)
    await expect(page.getByText('término solo en borrador')).toHaveCount(0)

    await page.goto('#/termino/termino-solo-en-borrador')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('término solo en borrador')
    await expect(page.locator('.tarjeta')).toHaveCount(0)
    await expect(page.getByText('aún no tiene definiciones documentadas')).toBeVisible()
  })

  test('una definición documentada sale en la ficha y en la A–Z', async ({ page }) => {
    await crearDocumentada(page)
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText(`«${FICTICIA.cita}»`)
    await expect(page.locator('.tarjeta .referencia')).toHaveText(`— ${FICTICIA.autor}, ${FICTICIA.obra}, ${FICTICIA.localizacion} (${FICTICIA.anio})`)
    await page.goto('#/')
    await expect(page.locator('.lista-terminos a', { hasText: FICTICIA.termino })).toBeVisible()
  })

  test('una definición «tomada de» no se puede marcar como verificada', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, tomadaDe: 'Libro Ficticio de Citas, p. 7' })
    await page.locator('details[data-seccion="verificacion"]').evaluate((el) => ((el as HTMLDetailsElement).open = true))
    await campo(page, 'estado').getByLabel('Verificada').check()
    await campo(page, 'cotejadaCon').getByRole('textbox').fill('Edición ficticia')
    await guardar(page)
    await expect(campo(page, 'tomadaDe').locator('.error-campo')).toHaveText(/no puede marcarse como verificada/)
    await expect(page).toHaveURL(/#\/nueva$/)
    // Como borrador tampoco: es un error que impide guardar.
    await guardarComoBorrador(page)
    await expect(page).toHaveURL(/#\/nueva$/)
    await expect(campo(page, 'tomadaDe').locator('.error-campo')).toBeVisible()
  })

  test('lo escrito se conserva si se sale del formulario sin guardar', async ({ page }) => {
    await rellenarDefinicion(page, { termino: 'término a medio escribir', cita: 'Cita ficticia a medias.' })
    await page.waitForTimeout(500)
    await page.goto('#/ajustes')
    await page.goto('#/nueva')
    await expect(page.getByText('Se recuperó lo que estabas escribiendo')).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('término a medio escribir')
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('Cita ficticia a medias.')
  })
})
