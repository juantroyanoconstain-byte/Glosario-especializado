/**
 * Lo que se está escribiendo en un formulario, cuando su ficha se va a la papelera desde otra pestaña (casi siempre, porque se manda su
 * término): no se guarda ni se dice «guardada» sin más. Se dice que está allí y con qué se fue, y desde ahí mismo se restaura y se guarda, sin
 * volver a escribir nada. Los datos son ficticios.
 */
import { expect, test, type Page } from '@playwright/test'
import { campo, crearDocumentada, direccionDe, enElMenuDe, EN_EDITAR_DEFINICION, FICTICIA, guardar, importarFusionando, irA, rellenarDefinicion, SLUG } from './ayudas'
import { copiaParaEditar } from './sinteticos'

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const aviso = (page: Page) => page.locator('.avisos')
const recado = (page: Page) => page.locator('.formulario .recado')
const botonGuardar = (page: Page) => page.getByRole('button', { name: 'Guardar', exact: true })
const localizacion = (page: Page) => campo(page, 'localizacion').getByRole('textbox')

async function otraPestana(page: Page): Promise<Page> {
  const otra = await page.context().newPage()
  await irA(otra, 'glosario')
  await expect(titulo(otra)).toHaveText('Glosario')
  return otra
}

/** En la otra pestaña, manda a la papelera algo desde su pantalla de editar. */
async function mandar(otra: Page): Promise<void> {
  await otra.getByRole('button', { name: 'Mandar a la papelera' }).click()
  await otra.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(aviso(otra)).toContainText('Ya está en la papelera.')
}

/** En la otra pestaña, manda a la papelera el término de siempre, y con él su definición. */
async function mandarSuTermino(page: Page): Promise<Page> {
  const otra = await otraPestana(page)
  await irA(otra, { termino: SLUG })
  await otra.getByRole('link', { name: 'Editar término' }).click()
  await mandar(otra)
  return otra
}

/** Pulsa en el recado «Restaurar «…»» y confirma lo que vuelve con ello. */
async function restaurarDesdeElRecado(page: Page, boton: string, vuelve: string): Promise<void> {
  await recado(page).getByRole('button', { name: boton }).click()
  const pregunta = page.getByRole('dialog')
  await expect(pregunta).toContainText(vuelve)
  await pregunta.getByRole('button', { name: 'Restaurar' }).click()
}

async function abrirEditarDefinicion(page: Page): Promise<void> {
  await irA(page, { termino: SLUG })
  await enElMenuDe(page.locator('.tarjeta'), 'Editar')
  await expect(page).toHaveURL(EN_EDITAR_DEFINICION)
}

test('si su término se mandó a la papelera en otra pestaña, lo cambiado aquí no se guarda ni se pierde: se restaura y se guarda', async ({ page }) => {
  await crearDocumentada(page)
  await abrirEditarDefinicion(page)
  await localizacion(page).fill('cap. 9')
  await mandarSuTermino(page)

  await guardar(page)
  await expect(recado(page).locator('p')).toHaveText(
    `No se ha guardado. Esta definición está en la papelera: se fue con su término «${FICTICIA.termino}». Restáuralo y vuelve a guardar: lo que has escrito sigue aquí.`,
  )
  // Se está abajo, en la barra, y sale arriba: se va a él, y se oye.
  await expect(recado(page)).toBeFocused()
  await expect(recado(page)).toBeInViewport()
  await expect(recado(page)).toHaveAttribute('role', 'alert')
  await expect(aviso(page)).not.toContainText('guardada')
  await expect(localizacion(page)).toHaveValue('cap. 9')

  await restaurarDesdeElRecado(page, `Restaurar «${FICTICIA.termino}»`, 'Vuelve también 1 definición:')
  await expect(recado(page)).toHaveCount(0)
  await expect(botonGuardar(page)).toBeFocused()
  await expect(localizacion(page)).toHaveValue('cap. 9')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
  await expect(page.locator('.tarjeta')).toHaveCount(1)
  await expect(page.locator('.tarjeta')).toContainText('cap. 9')
})

/**
 * Añade una definición, pero el formulario no llega a enterarse, como si la respuesta se hubiera perdido justo después de guardar: lo escrito
 * sigue anotado. Entretanto, su término se manda a la papelera en otra pestaña, y ella con él. Después se vuelve a «Añadir definición».
 */
async function volverAUnaQueSeFue(page: Page): Promise<void> {
  await rellenarDefinicion(page, FICTICIA)
  await page.evaluate(() => {
    const quitar = Storage.prototype.removeItem
    Storage.prototype.removeItem = function (k: string) {
      if (k !== 'glosario-espiritual:formulario:nueva') quitar.call(this, k)
    }
  })
  await guardar(page)
  await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
  await page.reload()
  await expect(page.locator('.tarjeta')).toHaveCount(1)
  await mandarSuTermino(page)
  await irA(page, 'nueva')
}

test('una recién añadida que se fue con su término antes de que el formulario se enterara: ni se repite ni se pierde lo corregido después', async ({ page }) => {
  await volverAUnaQueSeFue(page)
  await expect(recado(page).locator('p')).toHaveText(
    `Esta definición ya se había guardado antes. Está en la papelera: se fue con su término «${FICTICIA.termino}». Restáuralo antes de guardar lo que ves aquí.`,
  )
  // Se ve al abrir: no hace falta anunciarlo, y el foco va al título, como siempre.
  await expect(recado(page)).not.toHaveAttribute('role', 'alert')
  await expect(titulo(page)).toBeFocused()
  await localizacion(page).fill('cap. 9')
  await restaurarDesdeElRecado(page, `Restaurar «${FICTICIA.termino}»`, 'Vuelve también 1 definición:')
  await expect(recado(page)).toHaveCount(0)
  await guardar(page)
  await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
  await expect(page.locator('.tarjeta')).toHaveCount(1)
  await expect(page.locator('.tarjeta')).toContainText('cap. 9')
})

test('y si se guarda tal cual, no se dice «guardada» sin más: está en la papelera, y se dice con qué se fue', async ({ page }) => {
  await volverAUnaQueSeFue(page)
  await guardar(page)
  await expect(recado(page).locator('p')).toHaveText(
    `Esta definición ya estaba guardada, pero no se ve. Está en la papelera: se fue con su término «${FICTICIA.termino}». Restáuralo para volver a verla.`,
  )
  await expect(recado(page)).toBeFocused()
  await expect(aviso(page)).not.toContainText('guardada')
  await restaurarDesdeElRecado(page, `Restaurar «${FICTICIA.termino}»`, 'Vuelve también 1 definición:')
  await expect(botonGuardar(page)).toBeFocused()
  await guardar(page)
  await expect(aviso(page)).toContainText('Definición guardada.')
  await expect(page).toHaveURL(direccionDe({ termino: SLUG }))
  await expect(page.locator('.tarjeta')).toHaveCount(1)
})

test('en «Editar documento», lo mismo: se restaura el documento y se guarda', async ({ page }) => {
  await irA(page, 'inicio')
  await importarFusionando(page, copiaParaEditar())
  await irA(page, { editar: 'obras', id: 'prueba-obra-2' })
  await expect(titulo(page)).toHaveText('Editar documento')
  await page.getByLabel('Título').fill('Tratado Inventado con otro título')
  const otra = await otraPestana(page)
  await irA(otra, { editar: 'obras', id: 'prueba-obra-2' })
  await mandar(otra)

  await guardar(page)
  await expect(recado(page).locator('p')).toHaveText(
    'No se ha guardado. Este documento está en la papelera. Restáuralo y vuelve a guardar: lo que has escrito sigue aquí.',
  )
  await expect(recado(page)).toBeFocused()
  await restaurarDesdeElRecado(page, 'Restaurar', 'Vuelve también 1 edición:')
  await expect(recado(page)).toHaveCount(0)
  await expect(botonGuardar(page)).toBeFocused()
  await expect(page.getByLabel('Título')).toHaveValue('Tratado Inventado con otro título')
  await guardar(page)
  await expect(aviso(page)).toContainText('Cambios guardados.')
  await irA(page, { editar: 'obras', id: 'prueba-obra-2' })
  await expect(page.getByLabel('Título')).toHaveValue('Tratado Inventado con otro título')
})

test('en «Editar término», si allí solo se restauró su definición, se dice que está en la papelera y por qué se sigue viendo', async ({ page }) => {
  await crearDocumentada(page)
  await page.getByRole('link', { name: 'Editar término' }).click()
  await page.getByLabel('Término').fill('término cambiado')
  const otra = await mandarSuTermino(page)
  await irA(otra, 'papelera')
  await otra.getByRole('button', { name: `Restaurar la definición de «${FICTICIA.termino}»` }).click()
  const pregunta = otra.getByRole('dialog')
  await expect(pregunta).toContainText(`También volverá a verse el término «${FICTICIA.termino}», porque hace falta.`)
  await pregunta.getByRole('button', { name: 'Restaurar' }).click()
  await expect(aviso(otra)).toContainText('Restaurado.')

  await guardar(page)
  await expect(recado(page).locator('p')).toHaveText(
    `No se ha guardado. El término «${FICTICIA.termino}» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo. Lo que has escrito sigue aquí: después, vuelve a guardar.`,
  )
  await recado(page).getByRole('button', { name: 'Restaurar' }).click()
  await expect(recado(page)).toHaveCount(0)
  await expect(botonGuardar(page)).toBeFocused()
  await guardar(page)
  await expect(titulo(page)).toHaveText('término cambiado')
  await expect(page.locator('.tarjeta')).toHaveCount(1)
})
