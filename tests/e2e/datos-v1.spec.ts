import { expect, test } from '@playwright/test'
import { copiaV1, formulariosV1, huellasV1, ponerLoDeLaV1 } from '../datos/v1/cargar'
import { campo, descargarCopia, guardar, irA } from './ayudas'

/**
 * Un navegador en el que estuvo la versión 1.0.0 (sus datos congelados: tests/datos/v1, con su LEEME.md), abierto con
 * la app de ahora: sus datos siguen enteros y lo que se dejó escrito a medias se recupera. Todo es ficticio.
 */

/** El contenido de una copia, sin lo que cambia en cada exportación. */
function contenidoDe(copia: object): object {
  const { exportedAt: _fecha, appVersion: _version, ...resto } = copia as Record<string, unknown>
  return resto
}

test.describe('Lo de la versión 1 sigue tras actualizar', () => {
  test.beforeEach(async ({ page }) => {
    await ponerLoDeLaV1(page)
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('todos los términos siguen en la A–Z, también tras recargar, y «Descargar copia» da lo mismo que daba la 1.0.0', async ({ page }) => {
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
    await irA(page, 'glosario')
    await expect(page.locator('.lista-terminos a')).toHaveText(terminos)
    await page.reload()
    await expect(page.locator('.lista-terminos a')).toHaveText(terminos)

    const { texto } = await descargarCopia(page)
    expect(contenidoDe(JSON.parse(texto) as object)).toEqual(contenidoDe(copiaV1()))
  })

  test('los registros «ejemplo-…» que hubiera se quedan hasta que los borre yo: siguen en su ficha, lo que cambie en ellos se conserva y el que borre no vuelve', async ({
    page,
  }) => {
    const { terminos, definiciones } = huellasV1().vi
    const [primera = '', segunda = ''] = definiciones
    const [termino = ''] = terminos
    const tarjeta = (id: string) => page.locator(`.tarjeta[data-definicion="${id}"]`)
    await irA(page, { termino })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('palabra de ejemplo inventada')
    await expect(page.locator('.tarjeta')).toHaveCount(4)
    for (const id of definiciones) await expect(tarjeta(id)).toContainText('texto de relleno sin contenido real')

    // Cambio uno y mando otro a la papelera.
    await tarjeta(primera).getByRole('link', { name: 'Editar' }).click()
    await campo(page, 'cita').getByRole('textbox').fill('Cita inventada de ejemplo, cambiada por mí.')
    await guardar(page)
    await expect(tarjeta(primera)).toContainText('cambiada por mí')
    await tarjeta(segunda).getByRole('button', { name: 'Borrar' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.locator('.tarjeta')).toHaveCount(3)

    // Al volver a abrir la app, sigue todo como lo dejé.
    await page.reload()
    await expect(page.locator('.tarjeta')).toHaveCount(3)
    await expect(tarjeta(primera)).toContainText('cambiada por mí')
    await expect(tarjeta(segunda)).toHaveCount(0)
    await irA(page, 'papelera')
    await expect(page.locator('.lista-papelera li', { hasText: 'Cita inventada de ejemplo dos' })).toHaveCount(1)
  })

  test('los tres formularios que se quedaron a medias se recuperan al volver a su pantalla', async ({ page }) => {
    const { edicionDeDefinicion, edicionDeAutor } = formulariosV1().casos
    const aviso = page.getByText('Se recuperó lo que estabas escribiendo la última vez.')

    // «Añadir definición».
    await irA(page, 'nueva')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    await expect(aviso).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('término escrito a medias ficticio')
    await expect(campo(page, 'acepcion').getByRole('textbox')).toHaveValue('acepción a medias ficticia')
    await expect(campo(page, 'obra').getByRole('combobox')).toHaveValue('Tratado Inventado')
    await expect(campo(page, 'obraRegistrada')).toBeVisible()
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('Cita inventada a medias: texto de relleno que se quedó sin guardar.')
    await expect(campo(page, 'localizacion').getByRole('textbox')).toHaveValue('cap. a medias')

    // «Editar definición»: lo cambiado a medias, sobre lo que hay guardado.
    await irA(page, { definicion: edicionDeDefinicion.definicion })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar definición')
    await expect(aviso).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('palabra ficticia')
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('Cita inventada A02: se llama palabra ficticia a la que solo sirve para hacer pruebas.')
    await expect(campo(page, 'localizacion').getByRole('textbox')).toHaveValue('parte 2, cuestión 10, art. 4 (cambio a medias)')
    await expect(campo(page, 'miNota').getByRole('textbox', { includeHidden: true })).toHaveValue('Nota inventada escrita a medias.')

    // «Editar autor».
    await irA(page, { editar: 'autores', id: edicionDeAutor.autor })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar autor u organización')
    await expect(aviso).toBeVisible()
    await expect(page.getByLabel('Nombre')).toHaveValue('Autora Ficticia Medieval')
    const tipos = page.locator('fieldset.tipos')
    for (const tipo of ['Santo/a', 'Doctor/a de la Iglesia', 'Místico/a']) await expect(tipos.getByLabel(tipo, { exact: true })).toBeChecked()
    await expect(page.getByLabel('Fechas de vida o pontificado')).toHaveValue('fechas inventadas, escritas a medias')
  })
})
