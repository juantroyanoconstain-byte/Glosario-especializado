/**
 * Borradores y Papelera: en cada fila se ve de un vistazo qué es y qué le falta, y sus botones dicen de cuál son; las listas
 * largas se pintan por tramos y se vuelve al mismo sitio. Los datos son ficticios.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { campo, guardarComoBorrador, importarFusionando, irA, partidos, rellenarDefinicion } from './ayudas'
import { copiaConDefinicionesBorradas, copiaConTerminos, copiaCuatroFuentesCon, ID_FUENTES, TERMINO_FUENTES } from './sinteticos'

const PALABRAS = ['Aflicción inventada', 'Zozobra de mentira']

/** Manda a la papelera el borrador de un término, confirmando el diálogo. */
async function borrarBorrador(page: Page, termino: string): Promise<void> {
  await page.getByRole('button', { name: `Más acciones de la definición de «${termino}»` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
  await page.getByRole('dialog', { name: '¿Mandar esta definición a la papelera?' }).getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(page.locator('.item-borrador', { hasText: termino })).toHaveCount(0)
}

/** Baja por la lista, que se va pintando, hasta que está entera. */
async function bajarDelTodo(page: Page): Promise<void> {
  const resto = page.locator('.mostrar-mas')
  await expect(async () => {
    await resto.evaluateAll(([e]) => e?.scrollIntoView())
    await expect(resto).toHaveCount(0, { timeout: 200 })
  }).toPass()
}

test('cada borrador dice en dos palabras qué le falta, y sus botones, de cuál son', async ({ page }) => {
  await importarFusionando(page, copiaConTerminos([], PALABRAS, ['Vocablo sin definir']))
  await rellenarDefinicion(page, { termino: 'Palabra apenas empezada' })
  await guardarComoBorrador(page)
  const borrador = (termino: string) => page.locator('.item-borrador', { hasText: termino })
  await expect(page.locator('.item-borrador')).toHaveCount(3)
  await expect(borrador(PALABRAS[0]!).locator('.falta')).toHaveText('Le falta: la localización exacta.')
  await expect(borrador('Palabra apenas empezada').locator('.falta')).toHaveText(
    'Le falta: el documento, la cita literal, la localización exacta, la fecha del texto y dónde consultarla.',
  )

  await page.getByRole('link', { name: 'Añadir definición de «Vocablo sin definir»' }).click()
  await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('Vocablo sin definir')
  await page.goBack()
  await page.getByRole('link', { name: `Completar la definición de «${PALABRAS[1]}»` }).click()
  await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue(PALABRAS[1]!)
  await page.goBack()
  await borrarBorrador(page, PALABRAS[0]!)
  await expect(page.locator('.item-borrador')).toHaveCount(2)
})

test('en cada borrador solo destaca «Completar»: mandarlo a la papelera va en «···», como en la ficha, y no se borra sin preguntar', async ({ page }) => {
  await importarFusionando(page, copiaConTerminos([], PALABRAS))
  await irA(page, 'borradores')
  const fila = page.locator('.item-borrador', { hasText: PALABRAS[0]! })
  await expect(page.locator('.item-borrador .peligro')).toHaveCount(0)
  await expect(fila.getByRole('link')).toHaveText(['Completar'])
  const mas = fila.getByRole('button')
  await expect(mas).toHaveAccessibleName(`Más acciones de la definición de «${PALABRAS[0]}»`)
  // Uno al lado del otro, también en el teléfono más estrecho: suelto debajo, no se sabría de qué es.
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const [completar, masAcciones] = [await fila.getByRole('link').boundingBox(), await mas.boundingBox()]
    expect(Math.abs(completar!.y + completar!.height / 2 - (masAcciones!.y + masAcciones!.height / 2)), `a ${width} px`).toBeLessThanOrEqual(1)
  }

  await mas.click()
  const menu = page.getByRole('dialog', { name: `Definición a medias de «${PALABRAS[0]}»` })
  await expect(menu.getByRole('button')).toHaveText(['Ver la ficha del término', 'Mandar a la papelera', 'Cerrar'])
  await menu.getByRole('button', { name: 'Mandar a la papelera' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.locator('.item-borrador')).toHaveCount(PALABRAS.length)
  await expect(mas).toBeFocused()

  await mas.click()
  await menu.getByRole('button', { name: 'Ver la ficha del término' }).click()
  await expect(page.getByRole('heading', { level: 1, name: PALABRAS[0] })).toBeVisible()
})

test('en la papelera se ve qué es cada cosa, de dónde y desde cuándo está, y cada botón dice qué restaura', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-10T09:00:00') })
  await importarFusionando(page, copiaConTerminos([], PALABRAS))
  await irA(page, 'borradores')
  for (const termino of PALABRAS) await borrarBorrador(page, termino)
  await page.clock.setSystemTime(new Date('2026-03-19T10:00:00'))
  await irA(page, 'papelera')
  await expect(page.getByText('2 elementos', { exact: true })).toBeVisible()
  const fila = page.locator('.lista-papelera li', { hasText: PALABRAS[0]! })
  await expect(fila).toContainText('«Cita inventada para las pruebas.»')
  await expect(fila).toContainText('Tratado Inventado de Pruebas · se borró hace 9 días')
  // Si hace mucho, el número de días no dice nada: la fecha.
  await page.clock.setSystemTime(new Date('2027-04-23T10:00:00'))
  await irA(page, 'borradores')
  await irA(page, 'papelera')
  await expect(fila).toContainText('Tratado Inventado de Pruebas · se borró el 10-03-2026')

  await page.getByRole('button', { name: `Restaurar la definición de «${PALABRAS[0]}»` }).click()
  await expect(fila).toHaveCount(0)
  await expect(page.getByText('1 elemento', { exact: true })).toBeVisible()
  await irA(page, 'borradores')
  await expect(page.locator('.item-borrador')).toHaveCount(1)
  await expect(page.locator('.item-borrador')).toContainText(PALABRAS[0]!)
})

test('en las dos, la cita y su lugar se leen como en la ficha: lo que se saltó, en gris, y ninguna abreviatura separada de su número', async ({ page }) => {
  // Sin dónde consultarla, se queda a medias.
  const aMedias = { edicionId: null, cita: 'Principio inventado […] y final inventado.', localizacion: 'parte de mentira, cap. V, n. 91, 2.º párrafo, vv. 1–2' }
  await importarFusionando(page, copiaCuatroFuentesCon(ID_FUENTES.defRegla, aMedias))
  const comoEnLaFicha = async (fila: Locator) => {
    await expect(fila).toContainText('Regla Inventada, parte de mentira, cap. V, n. 91, 2.º párrafo, vv. 1–2')
    await expect(fila.locator('.cita-breve')).toHaveText('«Principio inventado […] y final inventado.»')
    await expect(fila.locator('.cita-breve .corte')).toHaveText('[…]')
    expect(await partidos(page, /(?:cap|n|vv)\. [\dV–]+|2\.º párrafo/g)).toEqual([])
  }
  await irA(page, 'borradores')
  await comoEnLaFicha(page.locator('.item-borrador'))
  await borrarBorrador(page, TERMINO_FUENTES)
  await irA(page, 'papelera')
  await comoEnLaFicha(page.locator('.lista-papelera li'))
})

test('lo que se hace con cada fila es un botón igual en las dos: «Completar» y «Restaurar»', async ({ page }) => {
  await importarFusionando(page, copiaConTerminos([], PALABRAS))
  const aspecto = (boton: Locator) =>
    boton.evaluate((b) => {
      const { color, backgroundColor, borderTopColor, fontWeight } = getComputedStyle(b)
      return { color, backgroundColor, borderTopColor, fontWeight }
    })
  await irA(page, 'borradores')
  const completar = await aspecto(page.getByRole('link', { name: /^Completar la definición de / }).first())
  await borrarBorrador(page, PALABRAS[0]!)
  await irA(page, 'papelera')
  await page.mouse.move(0, 0)
  expect(await aspecto(page.getByRole('button', { name: /^Restaurar la definición de / }))).toEqual(completar)
})

test('en el teléfono, un término sin definiciones lleva su botón al lado, como lo que hay en la papelera', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await importarFusionando(page, copiaConTerminos([], [], ['palabra ficticia', 'otra palabra inventada, bastante más larga que la primera']))
  await irA(page, 'borradores')
  const filas = page.locator('.sin-definiciones .registro')
  await expect(filas).toHaveCount(2)
  const medir = () =>
    filas.evaluateAll((todas) =>
      todas.map((fila) => {
        const [nombre, boton] = [fila.querySelector('.termino-nombre')!, fila.querySelector('.boton')!].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect]
        return { alLado: boton.top < nombre.bottom && boton.bottom > nombre.top, hastaElBorde: Math.round(fila.getBoundingClientRect().right - boton.right) }
      }),
    )
  const alLado = { alLado: true, hastaElBorde: 16 }
  expect(await medir()).toEqual([alLado, alLado])
  // En el más estrecho ya no caben: baja, sin irse a la otra punta.
  await page.setViewportSize({ width: 320, height: 568 })
  const debajo = { alLado: false, hastaElBorde: 16 }
  expect(await medir()).toEqual([debajo, debajo])
})

test('sin nada que enseñar, las dos dicen qué las llenaría', async ({ page }) => {
  await irA(page, 'borradores')
  await expect(page.getByRole('heading', { name: 'No hay definiciones a medias' })).toBeVisible()
  await irA(page, 'papelera')
  await expect(page.getByRole('heading', { name: 'La papelera está vacía' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Vaciar la papelera' })).toHaveCount(0)
})

test('con cientos, se pintan por tramos, y al volver se está en el mismo sitio', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const muchos = Array.from({ length: 200 }, (_, i) => `término ficticio ${String(i).padStart(3, '0')}`)
  await importarFusionando(page, copiaConTerminos([], muchos, ['vocablo sin definir']))
  await irA(page, 'borradores')
  const borradores = page.locator('.item-borrador')
  await expect(borradores).toHaveCount(80)
  await bajarDelTodo(page)
  await expect(borradores).toHaveCount(200)
  await expect(page.locator('.sin-definiciones li')).toHaveCount(1)
  const completar = page.getByRole('link', { name: 'Completar la definición de «término ficticio 150»' })
  await completar.click()
  await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('término ficticio 150')
  await page.goBack()
  await expect(completar).toBeFocused()
  await expect(completar).toBeInViewport()
})

test('con cientos de cosas en la papelera, «Vaciar la papelera» está arriba: no hay que recorrerla entera para llegar a él', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await importarFusionando(page, copiaConDefinicionesBorradas(Array.from({ length: 200 }, (_, i) => `término ficticio ${i}`)))
  await irA(page, 'papelera')
  const filas = page.locator('.lista-papelera li')
  await expect(filas).toHaveCount(80)
  const vaciar = page.getByRole('button', { name: 'Vaciar la papelera' })
  await expect(vaciar).toBeInViewport({ ratio: 1 })
  await bajarDelTodo(page)
  await expect(filas).toHaveCount(200)

  await vaciar.click()
  await expect(page.getByRole('dialog')).toContainText('Dejarán de verse 200 elementos, aquí y en tus otros aparatos cuando les pases la copia.')
  await page.getByRole('dialog').getByRole('button', { name: 'Vaciar la papelera' }).click()
  await expect(page.getByRole('heading', { name: 'La papelera está vacía' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
})
