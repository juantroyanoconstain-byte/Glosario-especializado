/** El atajo «/» (src/ui/atajos.ts): lleva al buscador de mi glosario, salvo que se esté haciendo otra cosa. */
import { expect, test, type Page } from '@playwright/test'
import { campo, cargarCuatroFuentes, direccionDe, enElMenuDe, irA } from './ayudas'
import { SLUG_FUENTES } from './sinteticos'

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const buscador = (page: Page) => page.getByRole('searchbox', { name: 'Buscar en mi glosario' })
const interruptor = (page: Page) => page.getByRole('checkbox', { name: 'Ir al buscador con la tecla «/»' })
const guardado = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter((clave) => clave.includes('atajo')))

/** Pulsa «/» como en un teclado español: con Mayúsculas y la tecla del 7. */
const barraEnEspanol = (page: Page) =>
  page.evaluate(() => {
    const ev = new KeyboardEvent('keydown', { key: '/', code: 'Digit7', shiftKey: true, bubbles: true, cancelable: true })
    ;(document.activeElement ?? document.body).dispatchEvent(ev)
  })

/** Que no ha pasado nada: ni se ha cambiado de pantalla ni el foco está en un buscador. */
async function nada(page: Page, pantalla: string): Promise<void> {
  // Si fuera a pasar algo, ya habría pasado: el atajo no espera a nada.
  await expect(titulo(page)).toHaveText(pantalla)
  expect(await page.evaluate(() => document.activeElement?.matches('.entrada-busqueda') ?? false)).toBe(false)
}

test('en Inicio y en Glosario enfoca su buscador, con lo que hubiera escrito ya seleccionado', async ({ page }) => {
  await cargarCuatroFuentes(page)
  for (const pantalla of ['inicio', 'glosario'] as const) {
    await irA(page, pantalla)
    await expect(titulo(page)).toBeVisible()
    await page.keyboard.press('/')
    await expect(buscador(page)).toBeFocused()
    await expect(buscador(page)).toHaveValue('')
    await expect(page).toHaveURL(direccionDe(pantalla))
    // Al escribir otra vez, se cambia lo de antes; y una «/» dentro del buscador es una «/».
    await page.keyboard.type('algo')
    await titulo(page).focus()
    await page.keyboard.press('/')
    await expect(buscador(page)).toBeFocused()
    await page.keyboard.type('y/o')
    await expect(buscador(page)).toHaveValue('y/o')
  }
})

test('desde otra pantalla va a Glosario y lo enfoca; atrás vuelve a donde se estaba', async ({ page }) => {
  // En una tableta con teclado. (En un computador, al lado de la ficha hay ya un buscador: ver la prueba siguiente.)
  await page.setViewportSize({ width: 768, height: 600 })
  await cargarCuatroFuentes(page)
  await irA(page, { termino: SLUG_FUENTES })
  const nombre = (await titulo(page).textContent())!
  await page.evaluate(() => window.scrollTo(0, 300))
  await barraEnEspanol(page)
  await expect(page).toHaveURL(direccionDe('glosario'))
  await expect(buscador(page)).toBeFocused()
  await expect(buscador(page)).toHaveValue('')
  await page.goBack()
  await expect(titulo(page)).toHaveText(nombre)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(300)
})

test('en un computador, desde una ficha va al buscador de la lista de al lado, sin salir de ella', async ({ page }) => {
  await cargarCuatroFuentes(page)
  await irA(page, { termino: SLUG_FUENTES })
  await expect(titulo(page)).toBeFocused()
  await page.keyboard.press('/')
  await expect(buscador(page)).toBeFocused()
  await expect(page).toHaveURL(direccionDe({ termino: SLUG_FUENTES }))
  // Se busca ahí mismo, con la ficha a la vista.
  await page.keyboard.type('catecismo')
  await expect(page.locator('.lista-lado .estado-busqueda')).toContainText('para «catecismo»')
  await expect(titulo(page)).toHaveText('palabra ficticia')
  await expect(page.locator('.tarjeta')).toHaveCount(4)
})

test('no hace nada si se está escribiendo, con una pregunta abierta, con otra tecla a la vez o con algo a medias', async ({ page }) => {
  await cargarCuatroFuentes(page)

  // Con Ctrl, Alt o Cmd es otra cosa: del navegador o del sistema.
  await irA(page, 'copias')
  await titulo(page).focus()
  for (const tecla of ['Control', 'Alt', 'Meta']) {
    await page.keyboard.press(`${tecla}+/`)
    await nada(page, 'Copias')
  }

  // Con una pregunta abierta, primero se contesta.
  await irA(page, { termino: SLUG_FUENTES })
  const nombre = (await titulo(page).textContent())!
  await enElMenuDe(page.locator('.tarjeta').first(), 'Mandar a la papelera…')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('/')
  await nada(page, nombre)
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')

  // Escribiendo, en cualquier campo.
  await irA(page, 'nueva')
  const cita = campo(page, 'cita').getByRole('textbox')
  await cita.focus()
  await page.keyboard.type('uno / dos')
  await expect(cita).toHaveValue('uno / dos')
  // Y fuera de los campos, con algo sin guardar: no se sale del formulario por una tecla.
  await titulo(page).focus()
  await page.keyboard.press('/')
  await nada(page, 'Añadir definición')
  await expect(cita).toHaveValue('uno / dos')
  // Si no se ha escrito nada en él, sí.
  await page.getByRole('button', { name: 'Cancelar' }).filter({ visible: true }).click()
  await page.getByRole('button', { name: 'Descartar' }).click()
  await expect(titulo(page)).toHaveText(nombre)
  await irA(page, 'nueva')
  await expect(titulo(page)).toBeFocused()
  await page.keyboard.press('/')
  await expect(buscador(page)).toBeFocused()
})

test('se apaga y se enciende en Ajustes, en este aparato y en todas las pestañas', async ({ page, context }) => {
  // Con el glosario vacío no hay nada que buscar: Glosario no lleva buscador.
  await cargarCuatroFuentes(page)
  await irA(page, 'ajustes')
  await expect(interruptor(page)).toBeChecked()
  expect(await guardado(page)).toEqual([])
  const otra = await context.newPage()
  await irA(otra, 'ajustes')
  await expect(interruptor(otra)).toBeChecked()

  await interruptor(page).uncheck()
  await expect(interruptor(otra)).not.toBeChecked()
  for (const p of [page, otra]) {
    await titulo(p).focus()
    await p.keyboard.press('/')
    await nada(p, 'Ajustes')
  }
  await page.reload()
  await expect(interruptor(page)).not.toBeChecked()
  await titulo(page).focus()
  await page.keyboard.press('/')
  await nada(page, 'Ajustes')

  // Encendido otra vez, no queda nada guardado: es lo de siempre.
  await interruptor(page).check()
  expect(await guardado(page)).toEqual([])
  await expect(interruptor(otra)).toBeChecked()
  // Con el foco en una casilla no se está escribiendo.
  await expect(interruptor(page)).toBeFocused()
  await page.keyboard.press('/')
  await expect(page).toHaveURL(direccionDe('glosario'))
  await expect(buscador(page)).toBeFocused()
})
