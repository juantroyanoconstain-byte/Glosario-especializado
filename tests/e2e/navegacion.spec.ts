/**
 * Ir a otra pantalla y volver al mismo sitio: a la misma altura, con el foco donde estaba y la pantalla como se dejó.
 * (Qué guarda cada pantalla y cuándo: src/ui/navegacion.ts.)
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  campo,
  cargarCuatroFuentes,
  crearDocumentada,
  direccionDe,
  enElMenuDe,
  EN_NUEVA_DE_UN_TERMINO,
  FICTICIA,
  guardar,
  guardarComoBorrador,
  importarFusionando,
  irA,
  rellenarDefinicion,
  SLUG,
  terminosDeLaLista as terminos,
  type Destino,
} from './ayudas'
import { copiaConTerminos, copiaSintetica, ID_FUENTES, SLUG_FUENTES, TERMINO_FUENTES } from './sinteticos'

/** Otra definición de la misma obra ficticia, que ya está guardada: sus datos no se vuelven a pedir. */
const DE_LA_MISMA_OBRA = { obra: FICTICIA.obra, cita: 'Otra cita inventada para las pruebas.', localizacion: 'cap. 2', url: FICTICIA.url }

const TELEFONO = { width: 390, height: 844 }
/** Muy baja: así, casi todo queda fuera de la vista y hay que bajar a buscarlo. */
const TELEFONO_BAJO = { width: 390, height: 480 }

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const nav = (page: Page) => page.getByRole('navigation', { name: 'Principal' })
/** Cómo se llama el término de un renglón de la lista. */
const nombreDe = async (renglon: Locator) => (await renglon.locator('.termino-nombre').textContent())!
/** El botón «···» de la tarjeta de una definición, con lo que se puede hacer con ella. */
const masDe = (tarjeta: Locator) => tarjeta.getByRole('button', { name: /^Más acciones de / })
const cancelar = (page: Page) => page.getByRole('button', { name: 'Cancelar' }).filter({ visible: true })

const altura = (page: Page) => page.evaluate(() => Math.round(window.scrollY))
/** Cuántas entradas hay en el historial de esta pestaña. */
const entradas = (page: Page) => page.evaluate(() => history.length)
const bajarA = (page: Page, y: number) => page.evaluate((v) => window.scrollTo(0, v), y)
/** A qué altura de la pantalla se ve algo. */
const donde = async (algo: Locator) => (await algo.boundingBox())!.y

/** Deja algo a la vista sin nada que lo tape, para que pulsarlo no mueva la página. Devuelve por dónde va la página. */
async function ponerALaVista(algo: Locator): Promise<number> {
  await algo.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await algo.click({ trial: true })
  return altura(algo.page())
}

/** Un término de una lista larga, que se pinta por tramos: baja hasta que sale. */
async function bajarHastaElTermino(page: Page, n: number): Promise<Locator> {
  const elegido = terminos(page).nth(n)
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(elegido).toBeVisible({ timeout: 500 })
  }).toPass()
  return elegido
}

/** La página está en esa altura (con un punto de margen: los navegadores redondean). */
async function esperarAltura(page: Page, y: number): Promise<void> {
  await expect.poll(async () => Math.abs((await altura(page)) - y), { message: `la página, en ${y}` }).toBeLessThanOrEqual(1)
}

/** Una pantalla nueva empieza arriba, con el foco en su título. */
async function esperarPrincipio(page: Page, texto: string): Promise<void> {
  await expect(titulo(page)).toHaveText(texto)
  await expect(titulo(page)).toBeFocused()
  expect(await altura(page)).toBe(0)
}

async function otraPestana(page: Page): Promise<Page> {
  const otra = await page.context().newPage()
  await otra.setViewportSize(page.viewportSize()!)
  return otra
}

test.describe('Volver al mismo sitio', () => {
  test('de una lista larga a una ficha y volver, las veces que sea: la misma altura y el foco en ese término', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaSintetica(2_000))
    await irA(page, 'glosario')
    const elegido = await bajarHastaElTermino(page, 120)
    const nombre = await nombreDe(elegido)
    const y = await ponerALaVista(elegido)
    expect(y).toBeGreaterThan(2_000)

    await elegido.click()
    await esperarPrincipio(page, nombre)
    await bajarA(page, 900)
    for (let vez = 0; vez < 3; vez++) {
      await page.goBack()
      await expect(titulo(page)).toHaveText('Glosario')
      await expect(elegido).toBeFocused()
      await esperarAltura(page, y)
      await page.goForward()
      await expect(titulo(page)).toHaveText(nombre)
      await esperarAltura(page, 900)
    }
    // Lo que va con cada entrada del historial son solo números: nada del glosario.
    const guardado = await page.evaluate(() => history.state as Record<string, unknown>)
    expect(Object.values(guardado).map((v) => typeof v)).toEqual(Object.keys(guardado).map(() => 'number'))
  })

  test('al recargar a media pantalla se sigue ahí; y al volver atrás después, también', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaSintetica(2_000))
    await irA(page, 'glosario')
    const elegido = await bajarHastaElTermino(page, 90)
    const nombre = await nombreDe(elegido)
    const y = await ponerALaVista(elegido)
    await elegido.click()
    await expect(titulo(page)).toHaveText(nombre)

    // Sin esperar a nada entre bajar y recargar.
    await bajarA(page, 1_100)
    await page.reload()
    await expect(titulo(page)).toHaveText(nombre)
    await esperarAltura(page, 1_100)
    await page.goBack()
    await expect(titulo(page)).toHaveText('Glosario')
    await esperarAltura(page, y)
    await page.goForward()
    await expect(titulo(page)).toHaveText(nombre)
    await esperarAltura(page, 1_100)
  })

  test('por muchas veces que se recargue, la página no se va corriendo poco a poco', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    // Pocos términos, para que la página esté pintada enseguida, antes de que lleguen las letras.
    await importarFusionando(page, copiaConTerminos(Array.from({ length: 140 }, (_, i) => `término ficticio ${i}`)))
    await irA(page, 'glosario')
    await bajarA(page, 1_500)
    for (let vez = 0; vez < 3; vez++) {
      await page.reload()
      await expect(titulo(page)).toHaveText('Glosario')
      // Lo que tarda en anotarse por dónde va la página después de moverse.
      await page.waitForTimeout(400)
    }
    await esperarAltura(page, 1_500)
  })

  test('si entretanto se agranda la letra, al volver se ve lo mismo, aunque ya no esté al mismo número de puntos', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaSintetica(2_000))
    await irA(page, 'glosario')
    const elegido = await bajarHastaElTermino(page, 150)
    const y = await ponerALaVista(elegido)
    const antes = await donde(elegido)
    await elegido.click()
    await expect(titulo(page)).not.toHaveText('Glosario')
    await nav(page).getByRole('link', { name: 'Más', exact: true }).click()
    await page.locator('#contenido').getByRole('link', { name: 'Ajustes' }).click()
    await page.getByRole('radio', { name: 'Muy grande', exact: true }).check()

    for (const pantalla of ['Más', /./, 'Glosario']) {
      await page.goBack()
      await expect(titulo(page)).toHaveText(pantalla)
    }
    await expect(elegido).toBeFocused()
    await expect.poll(async () => Math.abs((await donde(elegido)) - antes)).toBeLessThanOrEqual(1)
    // Con la letra más grande, la lista es más larga: está más abajo.
    expect(await altura(page)).toBeGreaterThan(y + 500)
  })

  test('con el teclado: al volver, el foco está donde estaba, y se puede seguir desde ahí', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaConTerminos(Array.from({ length: 60 }, (_, i) => `palabra inventada ${i + 10}`)))
    await irA(page, 'glosario')
    await terminos(page).nth(38).focus()
    await page.keyboard.press('Tab')
    await expect(terminos(page).nth(39)).toBeFocused()
    const y = await altura(page)
    await page.keyboard.press('Enter')
    await esperarPrincipio(page, 'palabra inventada 49')
    await page.goBack()
    await expect(terminos(page).nth(39)).toBeFocused()
    await esperarAltura(page, y)
    await page.keyboard.press('Tab')
    await expect(terminos(page).nth(40)).toBeFocused()

    // «‹ Glosario», también con el teclado.
    await page.keyboard.press('Enter')
    await expect(titulo(page)).toHaveText('palabra inventada 50')
    await page.locator('.barra').getByRole('link', { name: 'Glosario' }).press('Enter')
    await expect(terminos(page).nth(40)).toBeFocused()
  })

  test('la pantalla sale como se dejó: lo que se buscaba, los filtros, el orden y lo que estaba desplegado', async ({ page }) => {
    await page.setViewportSize(TELEFONO_BAJO)
    await cargarCuatroFuentes(page)
    await crearDocumentada(page)
    await irA(page, 'inicio')
    await page.getByRole('searchbox').fill('ficticia')
    await page.locator('[data-grupo="terminos"] a').click()
    await expect(titulo(page)).toHaveText(TERMINO_FUENTES)
    await page.locator('[data-accion="filtros"]').click()
    await page.locator('[data-filtro="siglo"]').selectOption({ label: 'Siglo XX' })
    await page.locator('[data-orden]').selectOption('inverso')
    await expect(page.locator('.tarjeta')).toHaveCount(2)
    const tarjeta = page.locator(`[data-definicion="${ID_FUENTES.defCatecismo}"]`)
    await tarjeta.locator('summary').click()
    const autor = tarjeta.getByRole('link', { name: 'Organización Ficticia' })
    await ponerALaVista(autor)
    const alto = await donde(autor)
    await autor.click()
    await esperarPrincipio(page, 'Organización Ficticia')
    // Entre medias se mira la ficha de otro término, con sus propios filtros.
    await irA(page, { termino: SLUG })
    await expect(titulo(page)).toHaveText(FICTICIA.termino)

    await page.goBack()
    await page.goBack()
    await expect(titulo(page)).toHaveText(TERMINO_FUENTES)
    await expect(page.locator('.tarjeta')).toHaveCount(2)
    await expect(page.locator('[data-orden]')).toHaveValue('inverso')
    await expect(tarjeta.locator('details')).toHaveAttribute('open')
    await expect(autor).toBeFocused()
    expect(Math.abs((await donde(autor)) - alto)).toBeLessThanOrEqual(1)

    await page.goBack()
    await expect(titulo(page)).toHaveText('Inicio')
    await expect(page.getByRole('searchbox')).toHaveValue('ficticia')
    await expect(page.locator('[data-grupo="terminos"] a')).toBeFocused()
  })

  test('elegir de quién se ven las definiciones no llena el historial, ni sube, ni mueve el foco', async ({ page }) => {
    await page.setViewportSize(TELEFONO_BAJO)
    await cargarCuatroFuentes(page)
    await irA(page, 'glosario')
    await terminos(page).click()
    await expect(titulo(page)).toHaveText(TERMINO_FUENTES)
    const antes = await entradas(page)
    const etiqueta = (nombre: string) => page.locator('.selector-autor').getByRole('link', { name: nombre })
    const y = await ponerALaVista(etiqueta('Santo Ficticio Antiguo'))
    expect(y).toBeGreaterThan(0)
    for (const [nombre, autor, cuantas] of [
      ['Santo Ficticio Antiguo', ID_FUENTES.antiguo, 1],
      ['Papa Ficticio', ID_FUENTES.papa, 1],
      ['Todas', undefined, 4],
      ['Autora Ficticia Medieval', ID_FUENTES.medieval, 1],
    ] as const) {
      const alto = await ponerALaVista(etiqueta(nombre))
      await etiqueta(nombre).click()
      await expect(page).toHaveURL(direccionDe(autor ? { termino: SLUG_FUENTES, autor } : { termino: SLUG_FUENTES }))
      await expect(etiqueta(nombre)).toHaveAttribute('aria-current', 'true')
      await expect(page.locator('.tarjeta')).toHaveCount(cuantas)
      await expect(etiqueta(nombre)).toBeFocused()
      await esperarAltura(page, alto)
    }
    expect(await entradas(page)).toBe(antes)
    await page.goBack()
    await expect(titulo(page)).toHaveText('Glosario')
    // La dirección es la de lo último elegido: al volver a ella, sigue así.
    await page.goForward()
    await expect(etiqueta('Autora Ficticia Medieval')).toHaveAttribute('aria-current', 'true')
  })

  test('tocar en la navegación el sitio en el que ya se está sube arriba, sin añadir nada al historial', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaConTerminos(Array.from({ length: 60 }, (_, i) => `palabra inventada ${i + 10}`)))
    await nav(page).getByRole('link', { name: 'Inicio' }).click()
    await nav(page).getByRole('link', { name: 'Glosario' }).click()
    await expect(titulo(page)).toHaveText('Glosario')
    const antes = await entradas(page)
    await bajarA(page, 1_500)
    await nav(page).getByRole('link', { name: 'Glosario' }).click()
    await esperarPrincipio(page, 'Glosario')
    expect(await entradas(page)).toBe(antes)
    await page.goBack()
    await expect(titulo(page)).toHaveText('Inicio')
  })

  test('«‹ Glosario» vuelve al mismo sitio si se venía de allí (también tras recargar); si no, va a Glosario', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaConTerminos(Array.from({ length: 60 }, (_, i) => `palabra inventada ${i + 10}`)))
    await irA(page, 'glosario')
    const elegido = terminos(page).nth(30)
    const volver = page.locator('.barra').getByRole('link', { name: 'Glosario' })
    const y = await ponerALaVista(elegido)
    for (const recargar of [false, true]) {
      await elegido.click()
      await expect(titulo(page)).toHaveText('palabra inventada 40')
      const antes = await entradas(page)
      if (recargar) await page.reload()
      await volver.click()
      await expect(titulo(page)).toHaveText('Glosario')
      await esperarAltura(page, y)
      expect(await entradas(page)).toBe(antes)
    }

    // Desde otra pantalla: a Glosario, desde el principio.
    await irA(page, 'inicio')
    await page.getByRole('searchbox').fill('inventada 40')
    await page.locator('[data-grupo="terminos"] a').first().click()
    await expect(titulo(page)).toHaveText('palabra inventada 40')
    await volver.click()
    await esperarPrincipio(page, 'Glosario')
    await page.goBack()
    await expect(titulo(page)).toHaveText('palabra inventada 40')
  })

  test('al cambiar de pantalla no queda abierto ningún diálogo de la anterior', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await irA(page, 'glosario')
    await terminos(page).click()
    for (const boton of [/^Copiar la cita de /, /^Más acciones de /]) {
      await page.locator('.tarjeta').first().getByRole('button', { name: boton }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.goBack()
      await expect(titulo(page)).toHaveText('Glosario')
      await expect(page.locator('dialog')).toHaveCount(0)
      // Y no se hizo nada de lo que preguntaba.
      await page.goForward()
      await expect(page.locator('.tarjeta')).toHaveCount(4)
    }
  })
})

test.describe('Al salir de un formulario', () => {
  test('entrando directamente, «Cancelar» lleva a su sitio en la app: no saca de ella', async ({ page }) => {
    await cargarCuatroFuentes(page)
    for (const [destino, formulario, sitio] of [
      ['nueva', 'Añadir definición', 'Inicio'],
      [{ definicion: ID_FUENTES.defRegla }, 'Editar definición', TERMINO_FUENTES],
      [{ editar: 'terminos', id: ID_FUENTES.termino }, 'Editar término', TERMINO_FUENTES],
      [{ editar: 'autores', id: ID_FUENTES.papa }, 'Editar autor u organización', 'Papa Ficticio'],
      [{ editar: 'obras', id: ID_FUENTES.regla }, 'Editar documento', 'Inicio'],
      [{ editar: 'ediciones', id: ID_FUENTES.edicionRegla }, 'Editar edición', 'Inicio'],
    ] satisfies [Destino, string, string][]) {
      const otra = await otraPestana(page)
      // Se viene de otra página web.
      await otra.goto('data:text/html,<h1>Otra web</h1>')
      await irA(otra, destino)
      await expect(titulo(otra)).toHaveText(formulario)
      const antes = await entradas(otra)
      await cancelar(otra).click()
      await expect(titulo(otra)).toHaveText(sitio)
      // Sustituye al formulario: atrás no vuelve a él.
      expect(await entradas(otra)).toBe(antes)
      await otra.close()
    }
  })

  test('«Guardar» desde la ficha vuelve a ella, al mismo sitio; después, atrás no enseña el formulario', async ({ page }) => {
    await page.setViewportSize(TELEFONO_BAJO)
    await crearDocumentada(page)
    await irA(page, 'glosario')
    await terminos(page).click()
    await expect(titulo(page)).toHaveText(FICTICIA.termino)
    const mas = masDe(page.locator('.tarjeta'))
    const y = await ponerALaVista(mas)
    expect(y).toBeGreaterThan(0)
    await enElMenuDe(page.locator('.tarjeta'), 'Editar')
    await esperarPrincipio(page, 'Editar definición')
    const antes = await entradas(page)
    await campo(page, 'localizacion').getByRole('textbox').fill('cap. 7')
    await guardar(page)
    await expect(page.locator('.tarjeta .referencia')).toContainText('cap. 7')
    await expect(mas).toBeFocused()
    await esperarAltura(page, y)

    // Y otra nueva del mismo término.
    await page.locator('.dos-datos').getByRole('link', { name: 'Añadir definición' }).click()
    await expect(page).toHaveURL(EN_NUEVA_DE_UN_TERMINO)
    await campo(page, 'obra').getByRole('combobox').fill(DE_LA_MISMA_OBRA.obra)
    await campo(page, 'cita').getByRole('textbox').fill(DE_LA_MISMA_OBRA.cita)
    await campo(page, 'localizacion').getByRole('textbox').fill(DE_LA_MISMA_OBRA.localizacion)
    await campo(page, 'url').getByRole('textbox').fill(DE_LA_MISMA_OBRA.url)
    await guardar(page)
    await expect(titulo(page)).toHaveText(FICTICIA.termino)
    await expect(page.locator('.tarjeta')).toHaveCount(2)
    expect(await entradas(page)).toBe(antes)
    await page.goBack()
    await expect(titulo(page)).toHaveText('Glosario')
  })

  test('lo que se acaba de guardar se ve: ni la etiqueta de otro autor ni un filtro lo esconden, y si queda lejos se va a ello', async ({ page }) => {
    await page.setViewportSize(TELEFONO_BAJO)
    await cargarCuatroFuentes(page)
    await irA(page, 'glosario')
    await terminos(page).click()
    const etiqueta = (nombre: string) => page.locator('.selector-autor').getByRole('link', { name: nombre })
    const conLaCita = (cita: string) => page.locator('.tarjeta').filter({ hasText: cita })
    const anadir = async (obra: string, cita: string) => {
      await page.locator('.dos-datos').getByRole('link', { name: 'Añadir definición' }).click()
      await campo(page, 'obra').getByRole('combobox').fill(obra)
      await campo(page, 'cita').getByRole('textbox').fill(cita)
      await campo(page, 'localizacion').getByRole('textbox').fill('n. 9')
      await campo(page, 'url').getByRole('textbox').fill('https://ejemplo.invalid/nueve')
      await guardar(page)
      await expect(titulo(page)).toHaveText(TERMINO_FUENTES)
    }

    // Con la etiqueta de un autor, una de otro.
    await etiqueta('Santo Ficticio Antiguo').click()
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    await anadir('Catecismo Inventado', 'Primera cita añadida, inventada.')
    await expect(page.locator('.tarjeta')).toHaveCount(5)
    await expect(etiqueta('Todas')).toHaveAttribute('aria-current', 'true')
    await expect(page).toHaveURL(direccionDe({ termino: SLUG_FUENTES }))
    await expect(conLaCita('Primera cita')).toHaveClass(/elegida/)
    await expect(conLaCita('Primera cita').locator('.cita')).toBeInViewport({ ratio: 1 })
    await expect(conLaCita('Primera cita')).toBeFocused()

    // Con un filtro que no cumple.
    await page.locator('[data-accion="filtros"]').click()
    await page.locator('[data-filtro="siglo"]').selectOption({ label: 'Siglo VI' })
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    await anadir('Exhortación Inventada', 'Segunda cita añadida, inventada.')
    await expect(page.locator('.tarjeta')).toHaveCount(6)
    await expect(page.locator('[data-filtro="siglo"]')).toHaveValue('')
    await expect(conLaCita('Segunda cita').locator('.cita')).toBeInViewport({ ratio: 1 })

    // Al corregir una y cambiarla de obra, deja de ser del autor de la etiqueta: se vuelve a ella, con las demás alrededor.
    await etiqueta('Santo Ficticio Antiguo').click()
    await enElMenuDe(page.locator('.tarjeta'), 'Editar')
    await campo(page, 'obra').getByRole('combobox').fill('Tratado Inventado')
    await campo(page, 'cita').getByRole('textbox').fill('Tercera cita, corregida e inventada.')
    await guardar(page)
    await expect(page.locator('.tarjeta')).toHaveCount(6)
    const mas = masDe(conLaCita('Tercera cita'))
    await expect(mas).toBeFocused()
    await expect(mas).toBeInViewport({ ratio: 1 })

    // Si no la esconde nada y ya se ve, no se mueve nada: ni la página ni la etiqueta.
    await etiqueta('Autora Ficticia Medieval').click()
    await expect(page.locator('.tarjeta')).toHaveCount(2)
    const y = await ponerALaVista(mas)
    await enElMenuDe(conLaCita('Tercera cita'), 'Editar')
    await campo(page, 'localizacion').getByRole('textbox').fill('n. 10')
    await guardar(page)
    await expect(conLaCita('Tercera cita').locator('.referencia')).toContainText('n. 10')
    await expect(etiqueta('Autora Ficticia Medieval')).toHaveAttribute('aria-current', 'true')
    await expect(mas).toBeFocused()
    await esperarAltura(page, y)
    await page.goBack()
    await expect(titulo(page)).toHaveText('Glosario')
  })

  test('«Guardar» viniendo de otra pantalla lleva a la ficha, en el lugar del formulario; sin completar, a Borradores', async ({ page }) => {
    await irA(page, 'glosario')
    await rellenarDefinicion(page, FICTICIA)
    const antes = await entradas(page)
    await guardar(page)
    await esperarPrincipio(page, FICTICIA.termino)
    expect(await entradas(page)).toBe(antes)
    await page.goBack()
    await expect(titulo(page)).toHaveText('Glosario')

    await rellenarDefinicion(page, { ...DE_LA_MISMA_OBRA, termino: 'otra palabra ficticia', localizacion: '' })
    await guardarComoBorrador(page)
    await esperarPrincipio(page, 'Borradores')
    // Desde Borradores se vuelve a Borradores (sigue sin completar) y, completada, lleva a su ficha.
    const completar = page.locator('.item-borrador').getByRole('link', { name: 'Completar' })
    await completar.click()
    await expect(titulo(page)).toHaveText('Editar definición')
    await guardarComoBorrador(page)
    await expect(titulo(page)).toHaveText('Borradores')
    await expect(completar).toBeFocused()
    await completar.click()
    await campo(page, 'localizacion').getByRole('textbox').fill('cap. 3')
    await guardar(page)
    await esperarPrincipio(page, 'otra palabra ficticia')
    await page.goBack()
    await expect(titulo(page)).toHaveText('Borradores')
    await page.goBack()
    await expect(titulo(page)).toHaveText('Glosario')
  })

  test('al renombrar un término desde su ficha se vuelve a ella, con su nombre y su dirección nuevos (también si se recargó)', async ({ page }) => {
    await crearDocumentada(page)
    await irA(page, 'glosario')
    await terminos(page).click()
    let actual = { nombre: FICTICIA.termino, slug: SLUG }
    for (const [nombre, slug, recargar] of [['palabra renombrada ficticia', 'palabra-renombrada-ficticia', false], ['otra vez ficticia', 'otra-vez-ficticia', true]] as const) {
      await expect(titulo(page)).toHaveText(actual.nombre)
      await page.getByRole('link', { name: 'Editar término' }).click()
      await page.getByLabel('Término').fill(nombre)
      if (recargar) {
        await page.reload()
        await expect(page.getByLabel('Término')).toHaveValue(nombre)
      }
      await guardar(page)
      await expect(titulo(page)).toHaveText(nombre)
      await expect(page).toHaveURL(direccionDe({ termino: slug }))
      await expect(page.locator('.tarjeta')).toHaveCount(1)
      actual = { nombre, slug }
    }
    await page.goBack()
    await expect(titulo(page)).toHaveText('Glosario')
    await page.goForward()
    await expect(titulo(page)).toHaveText(actual.nombre)
  })

  test('si a una definición se le cambia el término, se va a la ficha del nuevo, que es donde está; atrás, a la de antes', async ({ page }) => {
    await crearDocumentada(page)
    await irA(page, 'glosario')
    await terminos(page).click()
    await enElMenuDe(page.locator('.tarjeta'), 'Editar')
    await campo(page, 'termino').getByRole('combobox').fill('otra palabra ficticia')
    const antes = await entradas(page)
    await guardar(page)
    await esperarPrincipio(page, 'otra palabra ficticia')
    await expect(page.locator('.tarjeta')).toContainText(FICTICIA.cita)
    expect(await entradas(page)).toBe(antes)
    await page.goBack()
    await expect(titulo(page)).toHaveText(FICTICIA.termino)
    await expect(page.locator('.tarjeta')).toHaveCount(0)
  })

  test('al mandar un término a la papelera se vuelve a donde se estaba antes de su ficha', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaConTerminos(Array.from({ length: 60 }, (_, i) => `palabra inventada ${i + 10}`)))
    await irA(page, 'glosario')
    const elegido = terminos(page).nth(30)
    const y = await ponerALaVista(elegido)
    await elegido.click()
    await expect(titulo(page)).toHaveText('palabra inventada 40')
    await page.getByRole('link', { name: 'Editar término' }).click()
    await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(titulo(page)).toHaveText('Glosario')
    await expect(terminos(page)).toHaveCount(59)
    await esperarAltura(page, y)

    // Entrando directamente en «Editar término» no hay adonde volver: a Glosario.
    const otra = await otraPestana(page)
    await otra.goto('data:text/html,<h1>Otra web</h1>')
    await irA(otra, { editar: 'terminos', id: 'prueba-termino-5' })
    await otra.getByRole('button', { name: 'Mandar a la papelera' }).click()
    await otra.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(titulo(otra)).toHaveText('Glosario')
    await expect(terminos(otra)).toHaveCount(58)
  })

  test('pulsar «Cancelar» dos veces seguidas vuelve atrás una sola vez', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await irA(page, 'glosario')
    await terminos(page).click()
    await page.getByRole('link', { name: 'Editar término' }).click()
    await expect(titulo(page)).toHaveText('Editar término')
    await cancelar(page).evaluate((b) => {
      ;(b as HTMLButtonElement).click()
      ;(b as HTMLButtonElement).click()
    })
    await expect(titulo(page)).toHaveText(TERMINO_FUENTES)
    // Si hubiera otro «atrás» en camino, ya habría llegado.
    await page.waitForTimeout(300)
    await expect(titulo(page)).toHaveText(TERMINO_FUENTES)
  })
})

test.describe('Cuando los datos cambian en otra pestaña', () => {
  test('la ficha se pone al día sin moverse: la misma altura, el foco y lo desplegado', async ({ page }) => {
    await page.setViewportSize(TELEFONO_BAJO)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    const tarjeta = page.locator(`[data-definicion="${ID_FUENTES.defCatecismo}"]`)
    await tarjeta.locator('summary').click()
    const mas = masDe(tarjeta)
    await ponerALaVista(mas)
    await mas.focus()
    const alto = await donde(mas)

    // En la otra se alarga la cita de la primera: empuja hacia abajo todo lo demás.
    const LARGA = Array.from({ length: 60 }, (_, i) => `inventada${i}`).join(' ')
    const otra = await otraPestana(page)
    await irA(otra, { definicion: ID_FUENTES.defRegla })
    await campo(otra, 'cita').getByRole('textbox').fill(LARGA)
    await guardar(otra)
    await expect(titulo(otra)).toHaveText(TERMINO_FUENTES)

    await expect(page.locator('.tarjeta blockquote.cita').first()).toHaveText(`«${LARGA}»`)
    await expect(mas).toBeFocused()
    await expect(tarjeta.locator('details')).toHaveAttribute('open')
    expect(Math.abs((await donde(mas)) - alto)).toBeLessThanOrEqual(1)
  })

  test('en Glosario, el término con el foco no se mueve aunque lleguen otros antes que él', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    const nombres = Array.from({ length: 60 }, (_, i) => `palabra inventada ${i + 10}`)
    await importarFusionando(page, copiaConTerminos(nombres))
    await irA(page, 'glosario')
    const elegido = page.locator('.lista-terminos').getByRole('link', { name: 'palabra inventada 40' })
    await ponerALaVista(elegido)
    await elegido.focus()
    const alto = await donde(elegido)

    const otra = await otraPestana(page)
    await rellenarDefinicion(otra, { ...DE_LA_MISMA_OBRA, termino: 'abecedario ficticio' })
    await guardar(otra)
    await expect(titulo(otra)).toHaveText('abecedario ficticio')

    await expect(terminos(page)).toHaveCount(61)
    await expect(elegido).toBeFocused()
    expect(Math.abs((await donde(elegido)) - alto)).toBeLessThanOrEqual(1)
  })

  test('si lo que tenía el foco ya no está, no pasa a lo de otro: va al título, sin mover la página', async ({ page }) => {
    await page.setViewportSize(TELEFONO_BAJO)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    const laDelTratado = (p: Page) => p.locator(`[data-definicion="${ID_FUENTES.defTratado}"]`)
    const y = await ponerALaVista(masDe(laDelTratado(page)))
    await masDe(laDelTratado(page)).focus()

    const otra = await otraPestana(page)
    await irA(otra, { termino: SLUG_FUENTES })
    await enElMenuDe(laDelTratado(otra), 'Mandar a la papelera')
    await otra.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()

    await expect(page.locator('.tarjeta')).toHaveCount(3)
    await expect(titulo(page)).toBeFocused()
    await esperarAltura(page, y)
  })

  test('si llegan mientras hay un cuadro abierto, al cerrarlo el foco vuelve al botón que lo abrió, aunque se haya vuelto a pintar', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    const tarjeta = page.locator(`[data-definicion="${ID_FUENTES.defRegla}"]`)
    const otra = await otraPestana(page)
    /** En la otra pestaña se cambia algo de la ficha: aquí se vuelve a pintar entera. */
    const cambiarEnLaOtra = async (localizacion: string) => {
      await irA(otra, { definicion: ID_FUENTES.defTratado })
      await campo(otra, 'localizacion').getByRole('textbox').fill(localizacion)
      await guardar(otra)
      await expect(titulo(otra)).toHaveText(TERMINO_FUENTES)
      await expect(page.locator(`[data-definicion="${ID_FUENTES.defTratado}"] .referencia`)).toContainText(localizacion)
    }

    await masDe(tarjeta).click()
    await cambiarEnLaOtra('n. 21')
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()
    await expect(masDe(tarjeta)).toBeFocused()

    const copiar = tarjeta.getByRole('button', { name: /^Copiar la cita de / })
    await copiar.click()
    await cambiarEnLaOtra('n. 22')
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()
    await expect(copiar).toBeFocused()

    // El de confirmar, que se abre desde el menú.
    await enElMenuDe(tarjeta, 'Mandar a la papelera')
    await cambiarEnLaOtra('n. 23')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
    await expect(masDe(tarjeta)).toBeFocused()
  })

  test('si allí se renombra el término, aquí sigue su ficha, con el nombre nuevo', async ({ page }) => {
    await crearDocumentada(page)
    const otra = await otraPestana(page)
    await irA(otra, { termino: SLUG })
    await otra.getByRole('link', { name: 'Editar término' }).click()
    await otra.getByLabel('Término').fill('palabra renombrada ficticia')
    await guardar(otra)
    await expect(titulo(otra)).toHaveText('palabra renombrada ficticia')

    await expect(titulo(page)).toHaveText('palabra renombrada ficticia')
    await expect(page).toHaveURL(direccionDe({ termino: 'palabra-renombrada-ficticia' }))
    await expect(page.locator('.tarjeta')).toHaveCount(1)
  })
})

test.describe('Al quitar lo que se tenía delante', () => {
  const AL_ACEPTAR = 'Mandar a la papelera'

  test('en una ficha, el foco pasa a la definición que queda en su lugar, a la vista: no hay que volver a bajar desde el título', async ({ page }) => {
    await page.setViewportSize(TELEFONO_BAJO)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    const tarjetas = page.locator('.tarjeta')
    const quitar = async (n: number) => {
      await ponerALaVista(masDe(tarjetas.nth(n)))
      await enElMenuDe(tarjetas.nth(n), 'Mandar a la papelera')
      await page.getByRole('dialog').getByRole('button', { name: AL_ACEPTAR }).click()
    }
    const cual = (n: number) => tarjetas.nth(n).getAttribute('data-definicion')

    const siguiente = await cual(2)
    await quitar(1)
    await expect(tarjetas).toHaveCount(3)
    await expect(page.locator(`[data-definicion="${siguiente}"]`)).toBeFocused()
    await expect(page.locator(`[data-definicion="${siguiente}"] .cita`)).toBeInViewport()

    // La última: a la de antes.
    const anterior = await cual(1)
    await quitar(2)
    await expect(tarjetas).toHaveCount(2)
    await expect(page.locator(`[data-definicion="${anterior}"]`)).toBeFocused()

    // Y con «Deshacer», sigue ahí.
    await page.getByRole('button', { name: 'Deshacer' }).click()
    await expect(tarjetas).toHaveCount(3)
    await expect(page.locator(`[data-definicion="${anterior}"]`)).toBeFocused()

    // Sin ninguna, al título.
    for (const quedan of [2, 1, 0]) {
      await quitar(0)
      await expect(tarjetas).toHaveCount(quedan)
    }
    await expect(titulo(page)).toBeFocused()
  })

  test('en Borradores y en la papelera, a la fila siguiente, entera: nunca a su botón', async ({ page }) => {
    await page.setViewportSize(TELEFONO_BAJO)
    await importarFusionando(page, copiaConTerminos([], Array.from({ length: 12 }, (_, i) => `borrador inventado ${10 + i}`)))
    await irA(page, 'borradores')
    const filas = page.locator('.item-borrador')
    for (let n = 6; n < 9; n++) {
      // Las siguientes van ocupando su sitio.
      await enElMenuDe(filas.nth(6), 'Mandar a la papelera')
      await page.getByRole('dialog').getByRole('button', { name: AL_ACEPTAR }).click()
      await expect(filas.nth(6)).toContainText(`borrador inventado ${11 + n}`)
      await expect(filas.nth(6)).toBeFocused()
      await expect(filas.nth(6)).toBeInViewport()
    }

    await irA(page, 'papelera')
    const borrados = page.locator('.lista-papelera li')
    await expect(borrados).toHaveCount(3)
    const segundo = await borrados.nth(1).textContent()
    await borrados.first().getByRole('button', { name: /^Restaurar/ }).click()
    await expect(borrados).toHaveCount(2)
    await expect(borrados.first()).toHaveText(segundo!)
    await expect(borrados.first()).toBeFocused()
  })
})
