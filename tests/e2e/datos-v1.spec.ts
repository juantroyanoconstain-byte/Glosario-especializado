import { expect, test } from '@playwright/test'
import { copiaV1, formulariosV1, huellasV1, ponerLoDeLaV1 } from '../datos/v1/cargar'
import { campo, descargarCopia } from './ayudas'

/**
 * Un navegador en el que estuvo la versión 1.0.0 (sus datos congelados: tests/datos/v1, con su LEEME.md), abierto con
 * la app de ahora: sus datos siguen enteros y lo que se dejó escrito a medias se recupera. Todo es ficticio.
 */

/** El contenido de una copia, sin lo que cambia en cada exportación. */
function contenidoDe(copia: object): object {
  const { exportedAt: _fecha, appVersion: _version, ...resto } = copia as Record<string, unknown>
  return resto
}

test.describe('Lo que dejó la versión 1.0.0', () => {
  test.beforeEach(async ({ page }) => {
    await ponerLoDeLaV1(page)
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('sigue entero: se ve en la A–Z, también tras recargar, y «Descargar copia» da lo mismo que daba la 1.0.0', async ({ page }) => {
    const terminos = [
      'palabra de ejemplo inventada',
      'palabra ficticia',
      // Dos con el mismo nombre, salvo las mayúsculas (cuál va antes no importa).
      /^término de muestra$/i,
      /^término de muestra$/i,
      'término restaurado a medias ficticio',
      'término traído del teléfono ficticio',
      'vocablo imaginario',
    ]
    await expect(page.locator('.lista-terminos a')).toHaveText(terminos)
    await page.reload()
    await expect(page.locator('.lista-terminos a')).toHaveText(terminos)

    const { texto } = await descargarCopia(page)
    expect(contenidoDe(JSON.parse(texto) as object)).toEqual(contenidoDe(copiaV1()))
  })

  test('los registros con identificadores «ejemplo-…» siguen en su ficha, con sus cuatro definiciones', async ({ page }) => {
    const { terminos, definiciones } = huellasV1().vi
    await page.goto(`#/termino/${terminos[0]}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('palabra de ejemplo inventada')
    await expect(page.locator('.tarjeta')).toHaveCount(definiciones.length)
    for (const id of definiciones) await expect(page.locator(`.tarjeta[data-definicion="${id}"]`)).toContainText('texto de relleno sin contenido real')
  })

  test('los tres formularios que se quedaron a medias se recuperan al volver a su pantalla', async ({ page }) => {
    const { edicionDeDefinicion, edicionDeAutor } = formulariosV1().casos
    const aviso = page.getByText('Se recuperó lo que estabas escribiendo la última vez.')

    // «Añadir definición».
    await page.goto('#/nueva')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    await expect(aviso).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('término escrito a medias ficticio')
    await expect(campo(page, 'acepcion').getByRole('textbox')).toHaveValue('acepción a medias ficticia')
    await expect(campo(page, 'obra').getByRole('combobox')).toHaveValue('Tratado Inventado')
    await expect(campo(page, 'obraRegistrada')).toBeVisible()
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('Cita inventada a medias: texto de relleno que se quedó sin guardar.')
    await expect(campo(page, 'localizacion').getByRole('textbox')).toHaveValue('cap. a medias')

    // «Editar definición»: lo cambiado a medias, sobre lo que hay guardado.
    await page.goto(`#/definicion/${edicionDeDefinicion.definicion}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar definición')
    await expect(aviso).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('palabra ficticia')
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('Cita inventada A02: se llama palabra ficticia a la que solo sirve para hacer pruebas.')
    await expect(campo(page, 'localizacion').getByRole('textbox')).toHaveValue('parte 2, cuestión 10, art. 4 (cambio a medias)')
    await expect(campo(page, 'miNota').getByRole('textbox', { includeHidden: true })).toHaveValue('Nota inventada escrita a medias.')

    // «Editar autor».
    await page.goto(`#/editar/autores/${edicionDeAutor.autor}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar autor u organización')
    await expect(aviso).toBeVisible()
    await expect(page.getByLabel('Nombre')).toHaveValue('Autora Ficticia Medieval')
    const tipos = page.locator('fieldset.tipos')
    for (const tipo of ['Santo/a', 'Doctor/a de la Iglesia', 'Místico/a']) await expect(tipos.getByLabel(tipo, { exact: true })).toBeChecked()
    await expect(page.getByLabel('Fechas de vida o pontificado')).toHaveValue('fechas inventadas, escritas a medias')
  })
})
