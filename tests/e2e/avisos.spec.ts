/**
 * Los mensajes breves: los que llevan un botón («Deshacer»), cómo se llega a ellos con el teclado y adónde va el foco al
 * cerrarlos. (Cuánto se ven los demás y qué pasa con un diálogo abierto: interfaz.spec.ts.)
 */
import { expect, test, type Page } from '@playwright/test'
import { crearDocumentada, descargarCopia, direccionDe, elegirCopia, importarFusionando, irA } from './ayudas'
import { copiaConTerminos, copiaParaEditar, juntarCopias } from './sinteticos'

const TERMINO = 'término para editar ficticio'

const mensaje = (page: Page, texto: string) => page.locator('.avisos .aviso', { hasText: texto })
const cerrarMensaje = (page: Page, texto: string) => mensaje(page, texto).getByRole('button', { name: 'Cerrar aviso' })

/**
 * Con el Glosario detrás, manda el término ficticio a la papelera. Devuelve el mensaje que sale, con su botón. Queda otro
 * término: así el Glosario sigue teniendo su lista y su buscador.
 */
async function mandarALaPapelera(page: Page) {
  await page.goto('./')
  await importarFusionando(page, juntarCopias(copiaParaEditar(), copiaConTerminos(['otro término ficticio'])))
  await irA(page, 'glosario')
  await irA(page, { editar: 'terminos', id: 'prueba-termino-editar' })
  await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(page).toHaveURL(direccionDe('glosario'))
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  return mensaje(page, 'Ya está en la papelera.')
}

/** Si el foco está en lo primero que se puede pulsar o escribir después del título: adonde iría Tab si no hubiera mensaje. */
const sigueTrasElTitulo = (page: Page) =>
  page.getByRole('heading', { level: 1 }).evaluate((titulo) => {
    const todos = [...document.querySelectorAll('#contenido :is(a[href], button, input)')].filter((el) => el.checkVisibility())
    return document.activeElement === todos.find((el) => titulo.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
  })

/** Dos términos sueltos en la papelera, con su pantalla abierta. */
async function abrirPapeleraConDos(page: Page) {
  await page.goto('./')
  await importarFusionando(page, copiaConTerminos([], [], ['primero ficticio', 'segundo ficticio']))
  for (const n of [0, 1]) {
    await irA(page, { editar: 'terminos', id: `prueba-termino-solo-${n}` })
    await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.locator('.vista-editar')).toHaveCount(0)
  }
  await irA(page, 'papelera')
  const fila = (nombre: string) => page.locator('.lista-papelera li', { hasText: nombre }).getByRole('button')
  await expect(fila('segundo ficticio')).toBeVisible()
  return fila
}

/** En otra pestaña con los mismos datos, saca un término de la papelera. */
async function restaurarEnOtraPestana(page: Page, nombre: string) {
  const otra = await page.context().newPage()
  await otra.goto('./')
  await irA(otra, 'papelera')
  await otra.locator('.lista-papelera li', { hasText: nombre }).getByRole('button').click()
  await expect(otra.locator('.avisos')).toContainText('Restaurado.')
  await otra.close()
  await page.bringToFront()
  await expect(page.locator('.lista-papelera li', { hasText: nombre })).toHaveCount(0)
}

test.describe('Un mensaje con botón', () => {
  test('«Deshacer» saca de la papelera lo que se acaba de mandar, con lo que se fue con ello, y cierra el mensaje', async ({ page }) => {
    const aviso = await mandarALaPapelera(page)
    await expect(page.locator('#contenido')).not.toContainText(TERMINO)
    await aviso.getByRole('button', { name: 'Deshacer' }).click()
    await expect(aviso).toHaveCount(0)
    await expect(mensaje(page, 'Restaurado.')).toBeVisible()
    // Vuelve al Glosario, que es donde se ve si tiene alguna definición documentada: volvió con la suya.
    await expect(page.locator('#contenido').getByRole('link', { name: TERMINO })).toBeVisible()
    await irA(page, 'papelera')
    await expect(page.getByText('La papelera está vacía')).toBeVisible()
  })

  test('se ve 10 segundos, y no se va mientras tenga el ratón o el foco', async ({ page }) => {
    await page.clock.install()
    const aviso = await mandarALaPapelera(page)
    // Desde aquí, el reloj de la página solo avanza cuando lo dice la prueba.
    await page.clock.pauseAt(Date.now() + 60 * 60_000)
    await expect(aviso).toHaveCount(0)

    const borrar = async (tabla: 'obras' | 'ediciones' | 'autores', id: string) => {
      await irA(page, { editar: tabla, id })
      await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
      await page.mouse.move(0, 0)
      await expect(aviso).toBeVisible()
    }

    await borrar('ediciones', 'prueba-edicion-2')
    await page.clock.runFor(9_500)
    await expect(aviso).toBeVisible()
    await page.clock.runFor(1_000)
    await expect(aviso).toHaveCount(0)

    await borrar('obras', 'prueba-obra-2')
    await aviso.getByRole('button', { name: 'Deshacer' }).focus()
    await page.clock.runFor(10 * 60_000)
    await expect(aviso).toBeVisible()
    await page.getByRole('heading', { level: 1 }).focus()
    await page.clock.runFor(11_000)
    await expect(aviso).toHaveCount(0)

    await borrar('autores', 'prueba-autor-2')
    await aviso.getByRole('button', { name: 'Deshacer' }).hover()
    await page.clock.runFor(10 * 60_000)
    await expect(aviso).toBeVisible()
    await page.mouse.move(0, 0)
    await page.clock.runFor(11_000)
    await expect(aviso).toHaveCount(0)
  })

  test('con el teclado, el primer Tab lleva a su botón y, después de la «×», se sigue por donde se iba', async ({ page }) => {
    const aviso = await mandarALaPapelera(page)
    const titulo = page.getByRole('heading', { level: 1 })
    await page.keyboard.press('Tab')
    await expect(aviso.getByRole('button', { name: 'Deshacer' })).toBeFocused()
    // Con Mayúsculas y Tab se vuelve a donde se estaba.
    await page.keyboard.press('Shift+Tab')
    await expect(titulo).toBeFocused()
    // A partir de ahí, Tab lleva a lo siguiente de la pantalla, como siempre.
    await page.keyboard.press('Tab')
    await expect.poll(() => sigueTrasElTitulo(page)).toBe(true)
  })

  test('al pasar de su último botón, sigue por lo que iba después', async ({ page }) => {
    const aviso = await mandarALaPapelera(page)
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(aviso.getByRole('button', { name: 'Cerrar aviso' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect.poll(() => sigueTrasElTitulo(page)).toBe(true)
  })

  test('no se queda atrapado en él quien estaba en lo último de la página', async ({ page }) => {
    const aviso = await mandarALaPapelera(page)
    const ultimo = await page.evaluateHandle(() => {
      const todos = [...document.querySelectorAll<HTMLElement>('a[href], button, input')]
      return todos.filter((el) => !el.closest('.avisos') && el.checkVisibility()).at(-1)!
    })
    await ultimo.asElement()!.focus()
    for (const nombre of ['Deshacer', 'Cerrar aviso']) {
      await page.keyboard.press('Tab')
      await expect(aviso.getByRole('button', { name: nombre })).toBeFocused()
    }
    await page.keyboard.press('Tab')
    await expect(aviso.locator(':focus')).toHaveCount(0)
    // Y se puede volver a él: es solo por esa vez.
    await expect(aviso.locator('button[tabindex]')).toHaveCount(0)
  })

  test('si antes se escribe algo, Tab va al campo siguiente, y no al mensaje', async ({ page }) => {
    const aviso = await mandarALaPapelera(page)
    const buscador = page.locator('#contenido .entrada-busqueda')
    await buscador.focus()
    await expect(buscador).toBeFocused()
    await page.keyboard.type('ficticio')
    await page.keyboard.press('Tab')
    await expect(aviso).toBeVisible()
    await expect(aviso.locator(':focus')).toHaveCount(0)
  })

  test('con el teclado, tras «Deshacer» el foco sigue donde estaba', async ({ page }) => {
    await mandarALaPapelera(page)
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(mensaje(page, 'Restaurado.')).toBeVisible()
    await expect(page.locator('#contenido').getByRole('link', { name: TERMINO })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })
})

test.describe('Al cerrar un mensaje con «×»', () => {
  test('el foco vuelve a donde estaba', async ({ page }) => {
    await crearDocumentada(page)
    await irA(page, 'copias')
    const boton = page.locator('#contenido').getByRole('button', { name: 'Hacer una copia' })
    await Promise.all([page.waitForEvent('download'), boton.click()])
    await cerrarMensaje(page, 'Copia descargada').click()
    await expect(mensaje(page, 'Copia descargada')).toHaveCount(0)
    await expect(boton).toBeFocused()
  })

  test('si mientras tanto se volvió a pintar la pantalla, a lo mismo de antes', async ({ page }) => {
    const fila = await abrirPapeleraConDos(page)
    await fila('segundo ficticio').focus()
    await cerrarMensaje(page, 'Ya está en la papelera.').last().focus()
    await restaurarEnOtraPestana(page, 'primero ficticio')
    await page.keyboard.press('Enter')
    await expect(fila('segundo ficticio')).toBeFocused()
  })

  test('si aquello ya no está, a lo más cercano que quede: el título de su apartado', async ({ page }) => {
    const fila = await abrirPapeleraConDos(page)
    await fila('segundo ficticio').focus()
    await cerrarMensaje(page, 'Ya está en la papelera.').last().focus()
    await restaurarEnOtraPestana(page, 'segundo ficticio')
    await page.keyboard.press('Enter')
    await expect(page.locator('#contenido').getByRole('heading').locator(':scope:focus')).toHaveCount(1)
  })

  test('en un diálogo, el foco no sale de él', async ({ page }) => {
    await crearDocumentada(page)
    const { texto } = await descargarCopia(page)
    await elegirCopia(page, texto, 'copia-ficticia.json')
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    const dialogo = page.getByRole('dialog')
    const boton = dialogo.getByRole('button', { name: 'Hacer una copia de lo actual' })
    await Promise.all([page.waitForEvent('download'), boton.click()])
    await dialogo.getByRole('button', { name: 'Cerrar aviso' }).click()
    await expect(boton).toBeFocused()
  })
})

test('al volver a un formulario, el mensaje de lo que se acaba de hacer se queda; los de antes, no', async ({ page }) => {
  await page.clock.install()
  await page.goto('./')
  await importarFusionando(page, copiaParaEditar())
  await page.clock.pauseAt(Date.now() + 60 * 60_000)
  const ediciones = page.locator('#contenido li', { hasText: 'Otra Editorial Inventada' })
  await irA(page, { editar: 'obras', id: 'prueba-obra-2' })
  await ediciones.getByRole('link', { name: 'Editar' }).click()
  await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar documento')
  await expect(ediciones).toHaveCount(0)
  const aviso = mensaje(page, 'Ya está en la papelera.')
  await aviso.getByRole('button', { name: 'Deshacer' }).click()
  await expect(ediciones).toBeVisible()

  await expect(mensaje(page, 'Restaurado.')).toBeVisible()
  await page.clock.runFor(2000)
  await irA(page, { editar: 'autores', id: 'prueba-autor-2' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar autor u organización')
  await expect(page.locator('.avisos .aviso')).toHaveCount(0)
})

test('como mucho dos mensajes a la vista, pero nunca se quita el que tiene el ratón o el foco', async ({ page }) => {
  await crearDocumentada(page)
  await irA(page, 'copias')
  await page.evaluate(() => document.querySelector('.avisos')?.replaceChildren())
  const avisos = page.locator('.avisos .aviso')
  // Sin mover el ratón ni el foco: el botón se pulsa desde la propia página.
  const descargar = () =>
    Promise.all([
      page.waitForEvent('download'),
      page.locator('#contenido').getByRole('button', { name: 'Hacer una copia' }).evaluate((b) => (b as HTMLElement).click()),
    ])
  const senalar = (n: number, nombre: string) => avisos.nth(n).evaluate((a, x) => a.setAttribute('data-prueba', x), nombre)
  const nombres = () => avisos.evaluateAll((as) => as.map((a) => a.getAttribute('data-prueba')))

  await descargar()
  await expect(avisos).toHaveCount(1)
  await senalar(0, 'primero')
  await avisos.first().hover()
  await descargar()
  await expect(avisos).toHaveCount(2)
  await senalar(1, 'segundo')
  await descargar()
  await expect.poll(nombres).toEqual(['primero', null])

  await senalar(1, 'tercero')
  await avisos.nth(1).getByRole('button').focus()
  await descargar()
  await expect.poll(nombres).toEqual(['primero', 'tercero', null])
})
