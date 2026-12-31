/** Lo que está en la papelera y se sigue viendo, porque otra cosa lo usa: se dice por qué, no se edita y se puede restaurar desde ahí mismo. */
import { expect, test, type Page } from '@playwright/test'
import { copiaDe } from './aparatos'
import { direccionDe, importarFusionando, irA } from './ayudas'
import { EN_USO, todoEnUso } from './ayudas-varios'

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const aviso = (page: Page) => page.locator('.avisos')
const letrero = (page: Page) => page.locator('.recado.en-uso')
const porQue = {
  termino: `El término «${EN_USO.termino}» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.`,
  autor: `El autor «${EN_USO.autor}» está en la papelera, pero se sigue viendo porque es el autor de un documento. Restáuralo si quieres conservarlo.`,
  promulgador: `El autor «${EN_USO.promulgador}» está en la papelera, pero se sigue viendo porque promulgó un documento. Restáuralo si quieres conservarlo.`,
  documento: `El documento «${EN_USO.documento}» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.`,
  edicion: `La edición «${EN_USO.edicion}» está en la papelera, pero se sigue viendo porque la usa una definición. Restáurala si quieres conservarla.`,
} as const

async function traerlo(page: Page) {
  const { a, ...ids } = todoEnUso()
  await page.goto('./')
  await importarFusionando(page, await copiaDe(a))
  return ids
}

/** De qué se puede restaurar algo en la papelera. */
const enLaPapelera = async (page: Page): Promise<string> => {
  await irA(page, 'papelera')
  await expect(titulo(page)).toHaveText('Papelera')
  return page.locator('#contenido').innerText()
}

test('la ficha dice por qué se sigue viendo el término; «Restaurar» pregunta antes qué vuelve con él', async ({ page }) => {
  await traerlo(page)
  await irA(page, { termino: 'valle-de-prueba' })
  await expect(letrero(page).locator('p')).toHaveText(porQue.termino)
  await expect(page.locator('.tarjeta')).toHaveCount(1)

  await letrero(page).getByRole('button', { name: `Restaurar «${EN_USO.termino}»` }).click()
  const pregunta = page.getByRole('dialog')
  await expect(pregunta.getByRole('heading')).toHaveText(`¿Restaurar el término «${EN_USO.termino}»?`)
  await expect(pregunta).toContainText(`Vuelve también 1 definición:`)
  await expect(pregunta.locator('li')).toHaveText([`«${EN_USO.otraCita}»`])
  await pregunta.getByRole('button', { name: 'Cancelar' }).click()
  await expect(letrero(page)).toBeVisible()
  await expect(letrero(page).getByRole('button', { name: `Restaurar «${EN_USO.termino}»` })).toBeFocused()

  await page.keyboard.press('Enter')
  await pregunta.getByRole('button', { name: 'Restaurar' }).click()
  await expect(aviso(page)).toContainText('Restaurado.')
  await expect(letrero(page)).toHaveCount(0)
  await expect(page.locator('.tarjeta')).toHaveCount(2)
  // El botón ya no está: el foco pasa al título, no se queda en el aire.
  await expect(titulo(page)).toBeFocused()
  const papelera = await enLaPapelera(page)
  expect(papelera).not.toContain(`«${EN_USO.termino}»`)
  expect(papelera).not.toContain(EN_USO.otraCita)
})

test('en la fuente completa se dice de cada dato, y se restaura solo ese; en el buscador y al copiar, son como los demás', async ({ page }) => {
  await traerlo(page)
  await irA(page, { termino: 'valle-de-prueba' })
  const fuente = page.locator('.detalles-fuente')
  await fuente.locator('summary').click()
  const lineas = fuente.locator('.en-uso')
  // Cada una, con su botón, que dice de qué es.
  await expect(lineas).toHaveText([porQue.autor, porQue.documento, porQue.promulgador, porQue.edicion].map((frase) => `${frase}Restaurar`))
  await fuente.getByRole('button', { name: `Restaurar «${EN_USO.autor}»` }).click()
  await expect(aviso(page)).toContainText('Restaurado.')
  await expect(lineas).toHaveCount(3)
  await expect(fuente.locator('.fuente')).not.toContainText(porQue.autor)
  // Sigue desplegada, y el foco, cerca: en la misma tarjeta.
  await expect(fuente).toHaveAttribute('open', '')
  await expect(page.locator('body')).not.toBeFocused()

  await irA(page, 'glosario')
  await page.getByRole('searchbox').fill('valle')
  await expect(page.locator('[data-grupo="terminos"]').getByRole('link')).toHaveText(/valle de prueba.*1 definición/)
  await expect(page.locator('.resultados-busqueda')).not.toContainText('papelera')
})

test('la página de su autor también lo dice', async ({ page }) => {
  const { autor, promulgador } = await traerlo(page)
  await irA(page, { autor })
  await expect(letrero(page).locator('p')).toHaveText(porQue.autor)
  await expect(page.locator('.tarjeta')).toHaveCount(1)
  await irA(page, { autor: promulgador })
  await expect(letrero(page).locator('p')).toHaveText(porQue.promulgador)
  await letrero(page).getByRole('button', { name: `Restaurar «${EN_USO.promulgador}»` }).click()
  await expect(letrero(page)).toHaveCount(0)
})

test('«Editar» solo enseña lo que tiene y lo que volvería: al restaurarlo, ahí mismo se puede editar', async ({ page }) => {
  await traerlo(page)
  await irA(page, { termino: 'valle-de-prueba' })
  await page.getByRole('link', { name: 'Editar término' }).click()
  await expect(titulo(page)).toHaveText('Este término no se puede editar')
  await expect(letrero(page).locator('p')).toHaveText(porQue.termino)
  await expect(page.locator('#contenido').getByRole('textbox')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Guardar' })).toHaveCount(0)
  await expect(page.locator('.tramo')).toHaveText([
    `Al restaurarloVuelve también 1 definición:«${EN_USO.otraCita}»`,
    `Lo que tieneTérmino${EN_USO.termino}Variantesvalle ficticio`,
  ])

  // Se sale como del formulario: a donde se estaba.
  await page.getByRole('button', { name: 'Volver' }).click()
  await expect(page).toHaveURL(direccionDe({ termino: 'valle-de-prueba' }))
  await page.getByRole('link', { name: 'Editar término' }).click()

  await letrero(page).getByRole('button', { name: `Restaurar «${EN_USO.termino}»` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Restaurar' }).click()
  await expect(titulo(page)).toHaveText('Editar término')
  await expect(titulo(page)).toBeFocused()
  await page.getByLabel('Término').fill('valle cambiado')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(titulo(page)).toHaveText('valle cambiado')
  await expect(page.locator('.tarjeta')).toHaveCount(2)
})

test('lo mismo con el documento, su edición y su autor, cada uno con lo suyo', async ({ page }) => {
  const { obra, edicion, autor } = await traerlo(page)
  await irA(page, { editar: 'obras', id: obra })
  await expect(titulo(page)).toHaveText('Este documento no se puede editar')
  await expect(letrero(page).locator('p')).toHaveText(porQue.documento)
  // Un documento que algo usa no se puede volver a mandar a la papelera: no se ofrece.
  await expect(page.getByRole('button', { name: 'Mandar a la papelera' })).toHaveCount(0)
  const tramos = page.locator('.tramo')
  await expect(tramos.first()).toHaveText('Al restaurarloVuelve también 1 edición:«Edición Inventada que nadie usa»')
  await expect(tramos.nth(1).locator('dt')).toHaveText(['Título', 'Autor', 'Promulgado por', 'Tipo de documento', 'Fecha del texto', 'Enlace general'])

  // De su edición, desde aquí mismo.
  await tramos.last().getByRole('link', { name: /Edición Inventada que se usa/ }).click()
  await expect(page).toHaveURL(direccionDe({ editar: 'ediciones', id: edicion }))
  await expect(titulo(page)).toHaveText('Esta edición no se puede editar')
  await expect(letrero(page).locator('p')).toHaveText(porQue.edicion)
  await expect(tramos.first()).toHaveText('Al restaurarlaNo vuelve nada más con ella.')
  await letrero(page).getByRole('button', { name: `Restaurar «${EN_USO.edicion}»` }).click()
  await expect(titulo(page)).toHaveText('Editar edición')

  await irA(page, { editar: 'autores', id: autor })
  await expect(titulo(page)).toHaveText('Este autor no se puede editar')
  await expect(tramos.first()).toHaveText('Al restaurarloNo vuelve nada más con él.')
})

test('un término en uso se puede volver a mandar a la papelera, con lo que lo usaba, y se dice todo lo que deja de verse', async ({ page }) => {
  const { termino } = await traerlo(page)
  await irA(page, 'glosario')
  await irA(page, { editar: 'terminos', id: termino })
  await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
  const pregunta = page.getByRole('dialog')
  await expect(pregunta.locator('p')).toHaveText([
    `Se mandarán a la papelera «${EN_USO.termino}» y su definición. Al restaurar el término, vuelve con él.`,
    `Dejarán de verse el autor «${EN_USO.autor}», el autor «${EN_USO.promulgador}», el documento «${EN_USO.documento}» y la edición «${EN_USO.edicion}»: solo se veían porque hacían falta.`,
  ])
  await pregunta.getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(aviso(page)).toContainText('Ya está en la papelera.')
  await expect(titulo(page)).toHaveText('Glosario')
  await expect(page.locator('.lista-terminos')).not.toContainText(EN_USO.termino)
})
