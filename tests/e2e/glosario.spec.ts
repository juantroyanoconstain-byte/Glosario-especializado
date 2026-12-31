/**
 * El Glosario: la lista de términos y, con ella, la ficha del que se elija. En un computador se ven a la vez; en un
 * teléfono, cada una es su pantalla. (Volver al mismo sitio se prueba en navegacion.spec.ts, y lo que hace la ficha, en
 * ficha.spec.ts.)
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  campo,
  cargarCuatroFuentes,
  direccionDe,
  FICTICIA,
  guardar,
  importarFusionando,
  irA,
  listaEntera,
  nombresEnLaLista,
  rellenarDefinicion,
  terminosDeLaLista as terminos,
} from './ayudas'
import { copiaConMuchasDefiniciones, copiaConTerminos, copiaCuatroFuentesCon, ID_FUENTES, SLUG_FUENTES, TERMINO_FUENTES } from './sinteticos'

const COMPUTADOR = { width: 1280, height: 800 }
const TELEFONO = { width: 390, height: 844 }

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
/** La columna de la lista, que en un computador se desplaza por su cuenta. */
const columna = (page: Page) => page.getByRole('region', { name: 'Términos del glosario' })
const elegido = (page: Page) => page.locator('.lista-terminos a.termino[aria-current="true"]')
const interruptor = (page: Page) => page.getByRole('checkbox', { name: /^Mostrar también los que faltan por definir/ })
const letras = (page: Page) => page.getByRole('navigation', { name: 'Ir a la letra' })
/** El renglón de un término, por su nombre entero. */
const renglon = (page: Page, nombre: string) => terminos(page).filter({ has: page.locator('.termino-nombre').getByText(nombre, { exact: true }) })

/** Nombres inventados, en su orden: `cuantos` de cada letra («aente ficticio 01», «aente ficticio 02»…). */
const nombres = (deLetras: string, cuantos: number): string[] =>
  [...deLetras].flatMap((l) => Array.from({ length: cuantos }, (_, i) => `${l}ente ficticio ${String(i + 1).padStart(2, '0')}`))

/**
 * 364 términos, y uno de cada tres con un nombre de varios renglones. Con más de 300, los que quedan lejos no se colocan hasta
 * que hace falta: antes de verlos, cuentan como si todos midieran igual.
 */
const MUCHOS_Y_LARGOS = copiaConTerminos(
  [...'abcdefghijklmnopqrstuv'].flatMap((l, i) =>
    nombres(l, i < 16 ? 22 : 2).map((nombre, n) => (n % 3 ? nombre : `${nombre} con un nombre bastante largo que ocupa más de un renglón en la columna`)),
  ),
)

/** Lo que le sobra al buscador vacío con lo que dice puesto; si no cabe, lo que le falta. */
const sitioDeSobra = (buscador: Locator) =>
  buscador.evaluate((entrada: HTMLInputElement) => {
    const { fontWeight, fontSize, fontFamily, paddingLeft, paddingRight } = getComputedStyle(entrada)
    const medida = document.createElement('canvas').getContext('2d')!
    medida.font = `${fontWeight} ${fontSize} ${fontFamily}`
    return entrada.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) - medida.measureText(entrada.placeholder).width
  })

const bajadaDe = (algo: Locator) => algo.evaluate((e) => Math.round(e.scrollTop))
const alturaDeLaPagina = (page: Page) => page.evaluate(() => Math.round(window.scrollY))

/**
 * Por dónde va la lista: el primer término que se ve entero y a cuántos puntos está de lo que se queda arriba (en un
 * computador, el buscador; en un teléfono, la tira de letras).
 */
const porDondeVa = (page: Page) =>
  page.evaluate(() => {
    const arriba = Math.max(
      0,
      ...[...document.querySelectorAll('.cabeza-lista, .letras')]
        .filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).position === 'sticky')
        .map((e) => e.getBoundingClientRect().bottom),
    )
    const primero = [...document.querySelectorAll('.lista-terminos > li')].find((li) => li.getBoundingClientRect().top >= arriba)
    return {
      termino: primero?.querySelector('.termino-nombre')?.textContent ?? null,
      aCuanto: Math.round((primero?.getBoundingClientRect().top ?? 0) - arriba),
    }
  })

/** La lista va por ese término, y a esa altura (con un punto de margen: los navegadores redondean). */
async function esperarQueVayaPor(page: Page, antes: Awaited<ReturnType<typeof porDondeVa>>): Promise<void> {
  await expect
    .poll(async () => {
      const { termino, aCuanto } = await porDondeVa(page)
      return termino === antes.termino && Math.abs(aCuanto - antes.aCuanto) <= 1 ? 'en su sitio' : `«${termino}», a ${aCuanto}`
    }, `la lista, por «${antes.termino}», a ${antes.aCuanto}`)
    .toBe('en su sitio')
}

/** Baja la lista hasta ese término: con la página o, si se desplaza por su cuenta, sola. Devuelve por dónde va. */
async function bajarHasta(page: Page, nombre: string): Promise<Awaited<ReturnType<typeof porDondeVa>>> {
  await expect(async () => {
    await page.evaluate(() => {
      const panel = document.querySelector('.lista-lado')!
      const quieta = getComputedStyle(panel).position === 'sticky' ? panel : document.documentElement
      quieta.scrollTop = quieta.scrollHeight
    })
    await expect(renglon(page, nombre)).toBeVisible({ timeout: 500 })
  }).toPass()
  await renglon(page, nombre).evaluate((e) => e.scrollIntoView({ block: 'center' }))
  // Por dónde va se anota al pintar la pantalla siguiente.
  await page.evaluate(() => new Promise((ya) => requestAnimationFrame(() => requestAnimationFrame(ya))))
  return porDondeVa(page)
}

/** Deja una señal en cada renglón de la lista: si se vuelve a hacer, la pierde. */
const senalar = (page: Page) => page.locator('.lista-terminos > li').evaluateAll((filas) => filas.forEach((f) => Object.assign(f, { yaEstaba: true })))
const conSenal = (page: Page) => page.locator('.lista-terminos > li').evaluateAll((filas) => filas.filter((f) => 'yaEstaba' in f).length)

test.describe('En un computador, la lista a un lado y la ficha al otro', () => {
  test.use({ viewport: COMPUTADOR })

  test('al pasar de una ficha a otra solo cambia la ficha: la lista sigue como estaba, con la elegida señalada y a la vista', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(nombres('abcdefghij', 8)))
    await irA(page, 'glosario')
    await expect(titulo(page)).toHaveText('Glosario')
    await expect(page.getByText('80 términos definidos.')).toBeVisible()
    await expect(terminos(page)).toHaveCount(80)
    await senalar(page)

    // Se elige uno de en medio: la lista no se mueve.
    const deEnMedio = renglon(page, 'fente ficticio 03')
    await deEnMedio.scrollIntoViewIfNeeded()
    const y = await bajadaDe(columna(page))
    expect(y).toBeGreaterThan(1_000)
    await deEnMedio.click()
    await expect(titulo(page)).toHaveText('fente ficticio 03')
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    await expect(elegido(page)).toHaveText(/^fente ficticio 03/)
    expect(await bajadaDe(columna(page))).toBe(y)
    const lista = (await columna(page).boundingBox())!
    expect((await page.locator('.tarjeta').boundingBox())!.x).toBeGreaterThan(lista.x + lista.width)

    // Se llega a otro que no se ve en la lista: se mueve ella, y la página no.
    await irA(page, { termino: 'bente-ficticio-02' })
    await expect(titulo(page)).toHaveText('bente ficticio 02')
    await expect(elegido(page)).toHaveText(/^bente ficticio 02/)
    await expect(elegido(page)).toBeInViewport({ ratio: 1 })
    expect(await alturaDeLaPagina(page)).toBe(0)

    await page.goBack()
    await expect(titulo(page)).toHaveText('fente ficticio 03')
    await expect(elegido(page)).toHaveText(/^fente ficticio 03/)
    await expect(elegido(page)).toBeInViewport({ ratio: 1 })
    // Son los mismos renglones de antes, no otros iguales.
    expect(await conSenal(page)).toBe(80)
  })

  test('se busca en la lista sin perder la ficha; y al dejar de buscar, la lista sigue por donde iba', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(nombres('abcdefghij', 8)))
    await irA(page, { termino: 'gente-ficticio-04' })
    await expect(elegido(page)).toBeInViewport({ ratio: 1 })
    const y = await bajadaDe(columna(page))
    expect(y).toBeGreaterThan(1_000)

    const buscador = page.getByLabel('Buscar en mi glosario')
    // También con el teclado: el buscador ya se ve, y la lista no tiene que moverse para enseñarlo.
    await page.keyboard.press('/')
    await expect(buscador).toBeFocused()
    expect(await bajadaDe(columna(page))).toBe(y)
    await buscador.fill('cente ficticio 05')
    // Los resultados se ven desde el primero.
    const primero = page.locator('[data-grupo="terminos"] a.termino').first()
    await expect(primero).toHaveText(/^cente ficticio 05/)
    await expect(primero).toBeInViewport({ ratio: 1 })
    await expect(titulo(page)).toHaveText('gente ficticio 04')
    await buscador.fill('')
    await expect(elegido(page)).toBeInViewport({ ratio: 1 })
    expect(await bajadaDe(columna(page))).toBe(y)
  })

  test('con el tabulador se empieza por la lista, no por lo que hay detrás; elegida una letra, se sigue por ella; y elegido un término, por su ficha', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(nombres('abc', 2), [], ['dátil ficticio']))
    await irA(page, 'glosario')
    await expect(titulo(page)).toHaveText('Glosario')
    await expect(titulo(page)).toBeFocused()
    const desplegable = page.getByRole('combobox', { name: 'Ir a la letra' })
    for (const parada of [page.getByLabel('Buscar en mi glosario'), desplegable, interruptor(page), renglon(page, 'aente ficticio 01')]) {
      await page.keyboard.press('Tab')
      await expect(parada).toBeFocused()
    }

    await desplegable.focus()
    await page.keyboard.press('ArrowDown')
    await expect(desplegable).toHaveValue('B')
    // Con las flechas se sigue eligiendo: el foco no se va hasta que se pide.
    await expect(desplegable).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(renglon(page, 'bente ficticio 01')).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(titulo(page)).toHaveText('bente ficticio 01')
    await expect(titulo(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Añadir definición' })).toBeFocused()
  })

  test('«Saltar al contenido», con una ficha abierta, lleva a la ficha: no hay que pasar por toda la lista', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(nombres('abc', 9)))
    await irA(page, { termino: 'bente-ficticio-03' })
    // Tras recargar se empieza por el principio de la página, como al abrirla desde un marcador.
    await page.reload()
    await expect(titulo(page)).toHaveText('bente ficticio 03')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(titulo(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Añadir definición' })).toBeFocused()

    // Sin ninguna abierta, el contenido es la lista.
    await irA(page, 'glosario')
    await page.reload()
    await expect(terminos(page)).toHaveCount(27)
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    await expect(page.getByLabel('Buscar en mi glosario')).toBeFocused()
  })

  test('en una tableta tumbada la columna es más estrecha, y el buscador sigue diciendo entero dónde busca', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    // Con uno que no empieza por una letra: su grupo se llama «Otros», que ocupa más que una letra en el desplegable.
    await importarFusionando(page, copiaConTerminos([...nombres('ab', 2), '7 panes ficticios']))
    await irA(page, 'glosario')
    await expect(terminos(page)).toHaveCount(5)
    await expect(page.getByRole('combobox', { name: 'Ir a la letra' }).getByRole('option', { name: 'Otros' })).toBeAttached()
    expect(await sitioDeSobra(columna(page).getByLabel('Buscar en mi glosario'))).toBeGreaterThanOrEqual(0)
  })

  test('con el aviso de arriba la columna empieza más abajo y no cabe entera; aun así, se ven la última letra y el último término', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(nombres('abcdefg', 3)))
    const desplegable = page.getByRole('combobox', { name: 'Ir a la letra' })
    const seVeElFinal = async (como: string) => {
      await irA(page, 'glosario')
      await irA(page, { termino: 'gente-ficticio-03' })
      await expect(elegido(page)).toHaveText(/^gente ficticio 03/)
      const { y, height } = (await columna(page).boundingBox())!
      // Por lo menos, medio renglón queda fuera de la ventana.
      expect(y + height - COMPUTADOR.height, como).toBeGreaterThan(30)
      await expect(elegido(page), como).toBeInViewport({ ratio: 1 })

      await columna(page).evaluate((lista) => (lista.scrollTop = 0))
      await expect(desplegable).toHaveValue('A')
      await desplegable.selectOption('G')
      await expect(page.getByRole('heading', { level: 2, name: 'G', exact: true }), como).toBeInViewport({ ratio: 1 })
      await expect(elegido(page), como).toBeInViewport({ ratio: 1 })
      expect(await alturaDeLaPagina(page), como).toBe(0)
    }
    await seVeElFinal('desplegado')
    await page.getByRole('button', { name: 'Plegar aviso' }).click()
    await seVeElFinal('plegado')
  })

  test('la primera letra, o el primer grupo de resultados, va pegada al buscador, con una sola línea entre los dos', async ({ page }) => {
    const cabeza = page.locator('.cabeza-lista')
    const primero = columna(page).getByRole('heading', { level: 2 }).first()
    const entreLosDos = async () => {
      const [arriba, abajo] = [(await cabeza.boundingBox())!, (await primero.boundingBox())!]
      return { hueco: Math.round(abajo.y - arriba.y - arriba.height), linea: await primero.evaluate((e) => getComputedStyle(e).borderTopWidth) }
    }
    await importarFusionando(page, copiaConTerminos(['ancla ficticia', 'barca ficticia']))
    await irA(page, 'glosario')
    await expect(primero).toHaveText('A')
    expect(await entreLosDos()).toEqual({ hueco: 0, linea: '0px' })
    const buscador = columna(page).getByRole('searchbox')
    await buscador.fill('ficticia')
    await expect(primero).toHaveText('Términos (2)')
    expect(await entreLosDos()).toEqual({ hueco: 0, linea: '0px' })
    await buscador.fill('')
    await expect(primero).toHaveText('A')

    // Si falta alguno por definir, entre los dos va la casilla para verlos: la letra lleva entonces su línea.
    await importarFusionando(page, copiaConTerminos([], [], ['cesta sin definir']))
    await irA(page, 'glosario')
    await expect(interruptor(page)).toBeVisible()
    await expect(primero).toHaveText('A')
    expect((await entreLosDos()).linea).toBe('1px')
  })

  test('un término que aún no tiene definiciones sale en la lista mientras se ve su ficha', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(['abrigo ficticio', 'escoba ficticia'], [], ['cántaro ficticio']))
    await irA(page, { termino: 'cantaro-ficticio' })
    await expect(nombresEnLaLista(page)).toHaveText(['abrigo ficticio', 'cántaro ficticio', 'escoba ficticia'])
    await expect(elegido(page)).toHaveText(/^cántaro ficticio\s*sin definir/)
    await expect(interruptor(page)).not.toBeChecked()

    await renglon(page, 'escoba ficticia').click()
    await expect(titulo(page)).toHaveText('escoba ficticia')
    await expect(nombresEnLaLista(page)).toHaveText(['abrigo ficticio', 'escoba ficticia'])
  })

  test('si los datos cambian en otra pestaña, en la lista solo cambia lo que ha cambiado', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(nombres('bcdefg', 8)))
    await irA(page, 'glosario')
    await expect(terminos(page)).toHaveCount(48)
    await senalar(page)
    const suyo = renglon(page, 'cente ficticio 05')
    await suyo.focus()

    const otra = await page.context().newPage()
    // (La obra ya está: sus datos no se vuelven a pedir.)
    await rellenarDefinicion(otra, { termino: 'abecedario ficticio', obra: FICTICIA.obra, cita: FICTICIA.cita, localizacion: FICTICIA.localizacion, url: FICTICIA.url })
    await guardar(otra)
    await expect(titulo(otra)).toHaveText('abecedario ficticio')

    await expect(terminos(page)).toHaveCount(49)
    await expect(nombresEnLaLista(page).first()).toHaveText('abecedario ficticio')
    await expect(page.getByText('49 términos definidos.')).toBeVisible()
    await expect(suyo).toBeFocused()
    expect(await conSenal(page)).toBe(48)
  })
})

test.describe('En un teléfono, cada una es su pantalla', () => {
  test.use({ viewport: TELEFONO })

  test('y al pasar a una pantalla ancha, o al volver a una estrecha, no se pierde nada', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(nombres('abcdefghij', 8)))
    await irA(page, 'glosario')
    await expect(titulo(page)).toHaveText('Glosario')
    await expect(page.locator('.principal-col')).toBeHidden()
    await renglon(page, 'hente ficticio 06').click()

    await expect(titulo(page)).toHaveText('hente ficticio 06')
    await expect(page.locator('.tarjeta')).toBeVisible()
    await expect(columna(page)).toBeHidden()
    const volver = page.locator('.barra').getByRole('link', { name: 'Glosario' })
    await expect(volver).toBeVisible()

    await page.setViewportSize(COMPUTADOR)
    await expect(elegido(page)).toHaveText(/^hente ficticio 06/)
    await expect(elegido(page)).toBeInViewport({ ratio: 1 })
    await expect(titulo(page)).toHaveText('hente ficticio 06')
    // La lista está al lado: no hay adónde volver.
    await expect(volver).toBeHidden()

    await page.setViewportSize(TELEFONO)
    await expect(columna(page)).toBeHidden()
    await expect(titulo(page)).toHaveText('hente ficticio 06')
    await volver.click()
    await expect(titulo(page)).toHaveText('Glosario')
    await expect(renglon(page, 'hente ficticio 06')).toBeFocused()
    await expect(renglon(page, 'hente ficticio 06')).toBeInViewport({ ratio: 1 })
  })
})

test.describe('La lista sigue por donde iba', () => {
  const DE_PIE = { width: 820, height: 1180 }
  const TUMBADA = { width: 1180, height: 820 }
  /** 210: la lista se pinta por partes, y los de en medio no salen en la primera. */
  const VARIOS = copiaConTerminos(nombres('abcdefghijklmn', 15), [], nombres('p', 3))

  test('al girar una tableta, o al cambiar el ancho de la ventana, por el mismo término y a la misma altura', async ({ page }) => {
    await importarFusionando(page, VARIOS)
    for (const [de, a] of [
      [DE_PIE, TUMBADA],
      [TUMBADA, DE_PIE],
      [COMPUTADOR, { width: 640, height: 800 }],
    ] as const) {
      await page.setViewportSize(de)
      await irA(page, 'inicio')
      await irA(page, 'glosario')
      await expect(titulo(page).first()).toHaveText('Glosario')
      const antes = await bajarHasta(page, 'lente ficticio 06')
      expect(antes.termino).toMatch(/^[kl]ente ficticio/)
      await page.setViewportSize(a)
      await esperarQueVayaPor(page, antes)
      await page.setViewportSize(de)
      await esperarQueVayaPor(page, antes)
    }
    // Arriba del todo, sigue arriba: en un teléfono se ve además el título, y no solo la lista.
    await page.evaluate(() => (document.querySelector('.lista-lado')!.scrollTop = 0))
    await expect(renglon(page, 'aente ficticio 01')).toBeInViewport({ ratio: 1 })
    await page.setViewportSize(DE_PIE)
    await expect(titulo(page)).toBeInViewport({ ratio: 1 })
    expect(await alturaDeLaPagina(page)).toBe(0)
  })

  test('también si se gira con la ficha de un término abierta, y se vuelve atrás: el término, a la vista y con el foco', async ({ page }) => {
    await importarFusionando(page, VARIOS)
    for (const [de, a] of [
      [TUMBADA, DE_PIE],
      [DE_PIE, TUMBADA],
    ] as const) {
      await page.setViewportSize(de)
      await irA(page, 'inicio')
      await irA(page, 'glosario')
      const antes = await bajarHasta(page, 'lente ficticio 06')
      await renglon(page, 'lente ficticio 06').click()
      await expect(titulo(page)).toHaveText('lente ficticio 06')
      await page.setViewportSize(a)
      if (a === TUMBADA) await esperarQueVayaPor(page, antes)
      await page.goBack()
      await expect(titulo(page).first()).toHaveText('Glosario')
      await esperarQueVayaPor(page, antes)
      await expect(renglon(page, 'lente ficticio 06')).toBeInViewport({ ratio: 1 })
      await expect(renglon(page, 'lente ficticio 06')).toBeFocused()
    }
  })

  test('al recargar en un computador, sola o al lado de una ficha: y si se veían los que faltan por definir, se siguen viendo', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR)
    await importarFusionando(page, VARIOS)
    await irA(page, 'glosario')
    let antes = await bajarHasta(page, 'lente ficticio 06')
    // Lo que tarda en anotarse por dónde va después de moverse.
    await page.waitForTimeout(400)
    await page.reload()
    await esperarQueVayaPor(page, antes)

    await interruptor(page).check()
    await bajarHasta(page, 'kente ficticio 15')
    await renglon(page, 'pente ficticio 02').click()
    await expect(titulo(page)).toHaveText('pente ficticio 02')
    antes = await porDondeVa(page)
    await page.waitForTimeout(400)
    await page.reload()
    await expect(titulo(page)).toHaveText('pente ficticio 02')
    await expect(interruptor(page)).toBeChecked()
    await expect(elegido(page)).toHaveText(/^pente ficticio 02/)
    await esperarQueVayaPor(page, antes)
    // Y lo que se anota para eso son solo números: nada del glosario.
    const anotado = await page.evaluate(() => Object.values(history.state as object).map((v) => typeof v))
    expect(new Set(anotado)).toEqual(new Set(['number']))
  })

  test('si entretanto se agranda la letra, también en un computador', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR)
    await importarFusionando(page, VARIOS)
    await irA(page, 'glosario')
    const antes = await bajarHasta(page, 'lente ficticio 06')
    await irA(page, 'ajustes')
    await page.getByRole('radio', { name: 'Muy grande', exact: true }).check()
    await page.goBack()
    await expect(renglon(page, 'lente ficticio 06')).toBeAttached()
    await esperarQueVayaPor(page, antes)
  })
})

test.describe('Los que faltan por definir', () => {
  test.use({ viewport: TELEFONO })

  test('no salen hasta que se piden; con ellos, la dirección es otra, y se sigue así al ir y volver', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(['abrigo ficticio', 'brújula ficticia']))
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['abrigo ficticio', 'brújula ficticia'])
    // No falta ninguno: no hay nada que mostrar.
    await expect(interruptor(page)).toBeHidden()

    await importarFusionando(page, copiaConTerminos(['abrigo ficticio', 'brújula ficticia'], ['cántaro ficticio'], ['dedal ficticio']))
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['abrigo ficticio', 'brújula ficticia'])
    await expect(interruptor(page)).not.toBeChecked()
    await expect(page.getByText('Mostrar también los que faltan por definir (2)')).toBeVisible()

    await interruptor(page).check()
    await expect(nombresEnLaLista(page)).toHaveText(['abrigo ficticio', 'brújula ficticia', 'cántaro ficticio', 'dedal ficticio'])
    await expect(renglon(page, 'abrigo ficticio')).toContainText('1 definición')
    await expect(renglon(page, 'cántaro ficticio')).toContainText('solo borradores')
    await expect(renglon(page, 'dedal ficticio')).toContainText('sin definir')
    await expect(page).toHaveURL(direccionDe('glosarioConLosQueFaltan'))

    await renglon(page, 'dedal ficticio').click()
    await expect(page.getByRole('heading', { name: '«dedal ficticio» está sin definir' })).toBeVisible()
    await page.goBack()
    await expect(interruptor(page)).toBeChecked()
    await expect(terminos(page)).toHaveCount(4)
    // También entrando directamente en esa dirección.
    await page.reload()
    await expect(interruptor(page)).toBeChecked()
    await expect(terminos(page)).toHaveCount(4)

    await interruptor(page).uncheck()
    await expect(terminos(page)).toHaveCount(2)
    await expect(page).toHaveURL(direccionDe('glosario'))
  })

  test('con ellos a la vista, tocar «Glosario» en la navegación sube arriba: ni los quita, ni añade nada al historial', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(nombres('abc', 9), [], ['dátil ficticio']))
    await irA(page, 'inicio')
    await irA(page, 'glosario')
    await interruptor(page).check()
    const entradas = () => page.evaluate(() => history.length)
    const antes = await entradas()
    for (let vez = 0; vez < 3; vez++) {
      await bajarHasta(page, 'cente ficticio 09')
      await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Glosario' }).click()
      await expect(titulo(page)).toBeFocused()
      expect(await alturaDeLaPagina(page)).toBe(0)
      await expect(interruptor(page)).toBeChecked()
    }
    expect(await entradas()).toBe(antes)
    await page.goBack()
    await expect(titulo(page)).toHaveText('Inicio')
  })

  test('si no hay ninguno definido, lo dice, y lleva a los que faltan', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos([], ['cántaro ficticio'], ['dedal ficticio']))
    await irA(page, 'glosario')
    await expect(page.getByRole('heading', { name: 'Ningún término definido todavía' })).toBeVisible()
    await expect(terminos(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Ver los 2 que faltan por definir' }).click()
    await expect(nombresEnLaLista(page)).toHaveText(['cántaro ficticio', 'dedal ficticio'])
    await expect(interruptor(page)).toBeChecked()
    await expect(interruptor(page)).toBeFocused()
  })
})

test.describe('Las letras', () => {
  /** Más de los que se pintan de una vez, para que haya que pintar hasta la letra a la que se va. */
  const MUCHOS = copiaConTerminos(nombres('abcdefghijlmnoprstuvz', 7))

  test('en un teléfono, la tira de letras se queda arriba, lleva a cada una y dice por cuál se va', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, MUCHOS)
    await irA(page, 'glosario')
    const letra = (l: string) => letras(page).getByRole('button', { name: `Letra ${l}`, exact: true })
    await expect(letras(page).getByRole('button')).toHaveCount(21)
    await expect(letra('A')).toHaveAttribute('aria-current', 'true')
    await expect(page.getByRole('combobox', { name: 'Ir a la letra' })).toBeHidden()

    await letra('U').click()
    const rotulo = page.getByRole('heading', { level: 2, name: 'U', exact: true })
    await expect(rotulo).toBeFocused()
    await expect(rotulo).toBeInViewport({ ratio: 1 })
    // Justo debajo de la tira, que sigue a la vista.
    await expect(letras(page)).toBeInViewport({ ratio: 1 })
    const tira = (await letras(page).boundingBox())!
    const debajo = (await rotulo.boundingBox())!.y - (tira.y + tira.height)
    expect(debajo).toBeGreaterThanOrEqual(0)
    expect(debajo).toBeLessThan(40)
    await expect(renglon(page, 'uente ficticio 01')).toBeInViewport({ ratio: 1 })
    await expect(letra('U')).toHaveAttribute('aria-current', 'true')
    await expect(letra('U')).toBeInViewport({ ratio: 1 })
    await expect(letra('A')).not.toHaveAttribute('aria-current')

    // Bajando a mano, también se dice.
    await renglon(page, 'cente ficticio 07').evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await expect(letra('C')).toHaveAttribute('aria-current', 'true')
  })

  test('en un teléfono, con el teclado, cada letra se ve entera al llegar a ella', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaConTerminos(nombres('abcdefghijlmnoprstuvz', 1)))
    await irA(page, 'glosario')
    const todas = await letras(page).getByRole('button').all()
    await todas[0]!.focus()
    for (const letra of [...todas.slice(1), ...todas.slice(0, -1).reverse()]) {
      const yendo = await letra.evaluate((l) => Boolean(document.activeElement!.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING))
      await page.keyboard.press(yendo ? 'Tab' : 'Shift+Tab')
      await expect(letra).toBeFocused()
      await expect(letra).toBeInViewport({ ratio: 0.99 })
    }
  })

  test('en un computador es un desplegable, y se mueve solo la lista', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR)
    await importarFusionando(page, MUCHOS)
    await irA(page, { termino: 'aente-ficticio-02' })
    await expect(letras(page)).toBeHidden()
    const desplegable = page.getByRole('combobox', { name: 'Ir a la letra' })
    await expect(desplegable).toHaveValue('A')
    await desplegable.focus()
    await desplegable.selectOption('T')
    await expect(page.getByRole('heading', { level: 2, name: 'T', exact: true })).toBeInViewport({ ratio: 1 })
    await expect(renglon(page, 'tente ficticio 01')).toBeInViewport({ ratio: 1 })
    await expect(desplegable).toBeFocused()
    await expect(desplegable).toHaveValue('T')
    expect(await alturaDeLaPagina(page)).toBe(0)
    await expect(titulo(page)).toHaveText('aente ficticio 02')
  })

  test('las últimas no llegan arriba: al ir a una se señala esa, y no la que quede encima, hasta que se mueve la lista', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(nombres('abcdefg', 3)))
    await irA(page, 'glosario')
    const rotulo = (l: string) => page.getByRole('heading', { level: 2, name: l, exact: true })
    /** La letra señalada se cambia al pintar la pantalla siguiente, después de moverse la lista. */
    const yaPintada = () => page.evaluate(() => new Promise((ya) => requestAnimationFrame(() => requestAnimationFrame(ya))))

    await page.setViewportSize(TELEFONO)
    const senalada = letras(page).locator('[aria-current="true"]')
    for (const l of ['F', 'G']) {
      await letras(page).getByRole('button', { name: `Letra ${l}`, exact: true }).click()
      await expect(rotulo(l)).toBeInViewport({ ratio: 1 })
      await yaPintada()
      await expect(senalada).toHaveText(l)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(senalada).toHaveText('A')

    await page.setViewportSize(COMPUTADOR)
    const desplegable = page.getByRole('combobox', { name: 'Ir a la letra' })
    await expect(desplegable).toHaveValue('A')
    await desplegable.selectOption('G')
    expect(await bajadaDe(columna(page))).toBeGreaterThan(0)
    await yaPintada()
    await expect(desplegable).toHaveValue('G')
    await columna(page).evaluate((lista) => (lista.scrollTop = 0))
    await expect(desplegable).toHaveValue('A')
  })

  test('con muchos términos, y nombres que ocupan varios renglones, también se llega a la letra y al término que se elige', async ({ page }) => {
    await importarFusionando(page, MUCHOS_Y_LARGOS)
    await page.setViewportSize(COMPUTADOR)
    await irA(page, 'glosario')
    const rotulo = (l: string) => page.getByRole('heading', { level: 2, name: l, exact: true })
    const debajoDe = async (algo: Locator, l: string) => (await rotulo(l).boundingBox())!.y - (await algo.boundingBox().then((c) => c!.y + c!.height))
    const desplegable = page.getByRole('combobox', { name: 'Ir a la letra' })
    for (const l of ['H', 'P', 'C']) {
      await desplegable.selectOption(l)
      await expect.poll(() => debajoDe(page.locator('.cabeza-lista'), l), l).toBeLessThan(24)
      expect(await debajoDe(page.locator('.cabeza-lista'), l), l).toBeGreaterThanOrEqual(-1)
    }
    for (const termino of ['pente-ficticio-02', 'vente-ficticio-02', 'dente-ficticio-11']) {
      await irA(page, { termino })
      await expect(titulo(page)).toHaveText(termino.replaceAll('-', ' '))
      // Entero, menos una décima de punto: con tantos términos, el navegador recorta cada renglón a puntos enteros.
      await expect(elegido(page), termino).toBeInViewport({ ratio: 0.98 })
    }

    await page.setViewportSize(TELEFONO)
    await irA(page, 'glosario')
    for (const l of ['H', 'P', 'C']) {
      await letras(page).getByRole('button', { name: `Letra ${l}`, exact: true }).click()
      await expect.poll(() => debajoDe(letras(page), l), l).toBeLessThan(40)
      expect(await debajoDe(letras(page), l), l).toBeGreaterThanOrEqual(0)
    }
  })

  test('si nada más llegar a una letra se sigue bajando, la lista no vuelve a ella; y si cambia el ancho de la ventana, sigue por ella', async ({ page }) => {
    await importarFusionando(page, MUCHOS_Y_LARGOS)
    await irA(page, 'glosario')
    await page.setViewportSize(COMPUTADOR)
    const lista = columna(page)
    /** Elige una letra y, sin esperar a que se pinte, hace como quien baja con la rueda. Devuelve dónde la deja, y dónde está al rato. */
    const elegirYBajar = (letra: string) =>
      lista.evaluate(async (panel, l) => {
        const desplegable = panel.querySelector('select')!
        desplegable.value = l
        desplegable.dispatchEvent(new Event('change'))
        const enLaLetra = panel.scrollTop
        panel.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 3000 }))
        panel.scrollTop += 3000
        await new Promise((ya) => setTimeout(ya, 500))
        return panel.scrollTop - enLaLetra
      }, letra)
    // Lo que se ha bajado puede cambiar algo, al colocarse los nombres largos que hay por el camino.
    expect(await elegirYBajar('E')).toBeGreaterThan(2000)

    // Al pasar a ir en su columna, sin esperar a nada: lo que la llevó a la letra movía la página, y ahora se mueve ella.
    await page.setViewportSize(TELEFONO)
    await letras(page).getByRole('button', { name: 'Letra M', exact: true }).click()
    await page.setViewportSize(COMPUTADOR)
    await expect(page.getByRole('combobox', { name: 'Ir a la letra' })).toHaveValue('M')
    await expect(renglon(page, 'mente ficticio 02')).toBeInViewport({ ratio: 1 })
    expect(await alturaDeLaPagina(page)).toBe(0)
    // Y ya nada la sujeta ahí.
    await lista.evaluate((panel) => (panel.scrollTop = 0))
    await page.waitForTimeout(200)
    expect(await bajadaDe(lista)).toBe(0)
  })

  test('con una sola letra no hay adónde saltar: no salen', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaConTerminos(['abrigo ficticio', 'aguja ficticia']))
    await irA(page, 'glosario')
    await expect(terminos(page)).toHaveCount(2)
    await expect(letras(page)).toBeHidden()
  })
})

test.describe('Lo que se busca', () => {
  test('en los resultados se señala la palabra encontrada, y de cada definición se ve el trozo donde está', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await irA(page, 'glosario')
    await page.getByLabel('Buscar en mi glosario').fill('coma ficticia')
    const definiciones = page.locator('[data-grupo="definiciones"] a')
    // «ficticia» está en el nombre del término; «coma», casi al final de su cita: se enseña desde cerca de ahí.
    await expect(definiciones).toHaveCount(1)
    await expect(definiciones.locator('.resultado-termino mark')).toHaveText('ficticia')
    await expect(definiciones.locator('.resultado-cita mark')).toHaveText('coma')
    await expect(definiciones.locator('.resultado-cita')).toHaveText(/^«\[…\] /)
    await expect(definiciones.locator('.resultado-cita mark')).toBeInViewport()
  })

  test('las definiciones de un término salen con su nombre una sola vez, y lo que está en la cita se señala solo en ella', async ({ page }) => {
    await importarFusionando(page, copiaConMuchasDefiniciones('cita ficticia', 3))
    await irA(page, 'glosario')
    await page.getByLabel('Buscar en mi glosario').fill('cita')
    const definiciones = page.locator('[data-grupo="definiciones"]')
    await expect(definiciones.locator('.resultado-cita mark')).toHaveText(['Cita', 'Cita', 'Cita'])
    await expect(definiciones.locator('.resultado-termino')).toHaveText(['cita ficticia'])
    await expect(definiciones.locator('.resultado-termino mark')).toHaveCount(0)
    // Cada una sigue siendo un enlace a la suya, y quien va de enlace en enlace oye en todos de qué término es.
    await expect(definiciones.getByRole('link', { name: /^cita ficticia/ })).toHaveCount(3)
  })

  test('lo que tiene un término se dice igual en la lista, al buscarlo, en su ficha y al ir a añadirle una definición', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(['abrigo ficticio'], ['brújula ficticia'], ['cántaro ficticio']))
    for (const [nombre, su, tiene, grupo] of [
      ['abrigo ficticio', 'abrigo-ficticio', '1 definición', 'terminos'],
      ['brújula ficticia', 'brujula-ficticia', 'solo borradores', 'borradores'],
      ['cántaro ficticio', 'cantaro-ficticio', 'sin definir', 'borradores'],
    ] as const) {
      await irA(page, 'glosarioConLosQueFaltan')
      await expect(renglon(page, nombre)).toContainText(tiene)
      await page.getByLabel('Buscar en mi glosario').fill(nombre)
      await expect(page.locator(`[data-grupo="${grupo}"] a`)).toContainText(tiene)
      await irA(page, { termino: su })
      await expect(page.locator('.dos-datos')).toContainText(tiene)
      await irA(page, 'nueva')
      await campo(page, 'termino').getByRole('combobox').fill(nombre)
      await expect(campo(page, 'termino')).toContainText(`Ya lo tienes: «${nombre}» (${tiene}).`)
    }
  })

  test('de una cita larga se ven tres renglones, y del cuarto no asoma ni lo señalado', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaCuatroFuentesCon(ID_FUENTES.defTratado, { cita: `Una cita con ${'esta palabra remarcada y '.repeat(30)}nada más.` }))
    await irA(page, 'glosario')
    await page.getByLabel('Buscar en mi glosario').fill('remarcada')
    const cita = page.locator('[data-grupo="definiciones"] .resultado-cita')
    await expect(cita).toHaveCount(1)
    for (const letra of ['normal', 'grande', 'muy-grande']) {
      await page.evaluate((l) => (document.documentElement.dataset.letra = l), letra)
      const { renglones, asoma } = await cita.evaluate((c) => {
        const suelo = c.getBoundingClientRect().bottom
        const marcas = [...c.querySelectorAll('mark')].map((m) => m.getClientRects()[0]!)
        return {
          renglones: Math.round(c.clientHeight / parseFloat(getComputedStyle(c).lineHeight)),
          /** Cuánto se ve, por debajo del tercero, de lo que está señalado en el cuarto. */
          asoma: Math.max(...marcas.filter((m) => m.bottom > suelo + 1).map((m) => suelo - m.top)),
        }
      })
      expect(renglones).toBe(3)
      expect(asoma, `con la letra ${letra}`).toBeLessThan(0.3)
    }
  })

  test('si lo que dice el buscador vacío no cabe (un teléfono estrecho, con la letra del navegador al doble), se ve que sigue', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await cargarCuatroFuentes(page)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
    for (const destino of ['inicio', 'glosario'] as const) {
      await irA(page, destino)
      await expect(titulo(page)).toHaveText(destino === 'inicio' ? 'Inicio' : 'Glosario')
      const buscador = page.getByLabel('Buscar en mi glosario')
      expect(await sitioDeSobra(buscador), destino).toBeLessThan(0)
      // Con puntos suspensivos: si no, la última letra que cabe sale partida por la mitad.
      await expect(buscador, destino).toHaveCSS('text-overflow', 'ellipsis')
    }
  })

  test('si no está en el glosario, se puede añadir con lo buscado ya escrito', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await irA(page, 'glosario')
    await page.getByLabel('Buscar en mi glosario').fill('zurrón inventado')
    await expect(page.getByText('No se encontró nada con «zurrón inventado».')).toBeVisible()
    await page.getByRole('link', { name: 'Añadir este término' }).click()
    await expect(titulo(page)).toHaveText('Añadir definición')
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('zurrón inventado')
    await expect(page).toHaveURL(direccionDe({ nuevaDe: 'zurrón inventado' }))
  })

  test('en un computador, el botón principal es uno solo: si lo buscado no está, el de añadirlo; si no, el de siempre', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR)
    await cargarCuatroFuentes(page)
    await irA(page, 'glosario')
    const principales = page.locator('.boton.primario:visible')
    await expect(principales).toHaveText(['Añadir definición'])
    const buscador = page.getByLabel('Buscar en mi glosario')
    for (const [texto, principal] of [['zurrón inventado', 'Añadir este término'], [TERMINO_FUENTES, 'Añadir definición'], ['zurrón', 'Añadir este término'], ['', 'Añadir definición']] as const) {
      await buscador.fill(texto)
      await expect(principales).toHaveText([principal])
      // El de siempre no se va: solo deja de ir en azul.
      await expect(page.getByRole('link', { name: 'Añadir definición' })).toBeVisible()
    }
  })
})

test.describe('Términos que no están, o que son dos', () => {
  test('si el término ya no existe, lo dice, con la lista al lado para elegir otro', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: 'termino-que-no-existe' })
    await expect(titulo(page)).toHaveText('No encontrado')
    await expect(page.getByText('Ese término no existe o está en la papelera.')).toBeVisible()
    await expect(elegido(page)).toHaveCount(0)
    await renglon(page, TERMINO_FUENTES).click()
    await expect(titulo(page)).toHaveText(TERMINO_FUENTES)
    await expect(page).toHaveURL(direccionDe({ termino: SLUG_FUENTES }))
  })

  test('dos términos que se escriben casi igual: cada uno abre el suyo; y un enlace de antes, que valía para los dos, pregunta cuál', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaConTerminos(['Sión Ficticia', 'sion ficticia']))
    await irA(page, 'glosario')
    for (const [cual, nombre] of ['sion ficticia', 'Sión Ficticia'].entries()) {
      await renglon(page, nombre).click()
      await expect(titulo(page), `el ${cual + 1}.º`).toHaveText(nombre)
      await expect(page.locator('.tarjeta')).toHaveCount(1)
      await page.goBack()
    }

    await irA(page, { termino: 'sion-ficticia' })
    await expect(titulo(page)).toHaveText('¿Cuál de ellos?')
    await expect(page.locator('.principal-col a.termino')).toHaveCount(2)
    await page.locator('.principal-col a.termino').filter({ hasText: 'Sión Ficticia' }).click()
    await expect(titulo(page)).toHaveText('Sión Ficticia')
  })
})

test('con 5 000 términos, la pantalla sale en menos de un segundo, se pinta por partes y no se atasca al bajar', async ({ page }) => {
  await page.setViewportSize(TELEFONO)
  await importarFusionando(page, copiaConTerminos(nombres('abcdefghijlmnoprstuvz', 239).slice(0, 5_000)))
  const direccion = (await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Glosario' }).getAttribute('href'))!

  const salir: number[] = []
  for (let vez = 0; vez < 3; vez++) {
    await irA(page, 'borradores')
    await expect(titulo(page)).toHaveText('Borradores')
    // Desde que se pide hasta que está pintada.
    salir.push(
      await page.evaluate(async (hash) => {
        const t0 = performance.now()
        location.hash = hash
        while (!document.querySelector('.lista-terminos a.termino')?.getClientRects().length) await new Promise((r) => setTimeout(r, 1))
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
        return performance.now() - t0
      }, direccion),
    )
  }
  const pintados = await terminos(page).count()

  const cuadros = await page.evaluate(async () => {
    const tardan: number[] = []
    let antes = performance.now()
    for (let i = 0; i < 60; i++) {
      window.scrollBy(0, 600)
      await new Promise((r) => requestAnimationFrame(r))
      const ahora = performance.now()
      tardan.push(ahora - antes)
      antes = ahora
    }
    return tardan.sort((a, b) => a - b)
  })
  const peor = cuadros.at(-1)!
  const resumen = `con 5 000 términos: salir la lista, ${salir.map(Math.round).join(', ')} ms (${pintados} pintados); bajando, ${Math.round(cuadros[30]!)} ms por cuadro, el peor ${Math.round(peor)}`
  test.info().annotations.push({ type: 'rendimiento', description: resumen })
  console.log(`Rendimiento ${resumen}`)

  expect(Math.max(...salir)).toBeLessThan(1_000)
  // Se pintan los que llenan la pantalla y poco más; los demás, al bajar.
  expect(pintados).toBeLessThan(200)
  expect(await terminos(page).count()).toBeGreaterThan(pintados)
  // Un tirón de medio segundo ya se nota.
  expect(peor).toBeLessThan(500)
})

test('con toda la lista pintada, al abrir una ficha no se repasan los renglones uno a uno', async ({ page }) => {
  await page.setViewportSize(TELEFONO)
  await importarFusionando(page, copiaConTerminos(nombres('abcdefghijlmnoprstuv', 20)))
  await irA(page, 'glosario')
  await listaEntera(page)
  await expect(terminos(page)).toHaveCount(400)
  const casiElUltimo = renglon(page, 'vente ficticio 12')
  await casiElUltimo.scrollIntoViewIfNeeded()

  // Es una cuenta, no un tiempo (no depende de la máquina): a cuántos elementos pregunta la app dónde están, y cuántos pide
  // al navegador para mirarlos ella. Para apuntar por dónde iba la página bastan los que se ven; con 5 000 términos, ir
  // uno por uno era medio segundo en un teléfono lento.
  await page.evaluate(() => {
    const cuenta = { mirados: 0 }
    Object.assign(window, { cuenta })
    const { getBoundingClientRect } = Element.prototype
    Element.prototype.getBoundingClientRect = function (this: Element) {
      cuenta.mirados++
      return getBoundingClientRect.call(this)
    }
    for (const de of [Element.prototype, Document.prototype]) {
      const pedir = de.querySelectorAll as (selector: string) => NodeListOf<Element>
      de.querySelectorAll = function (this: Element | Document, selector: string) {
        const pedidos = pedir.call(this, selector)
        cuenta.mirados += pedidos.length
        return pedidos
      }
    }
  })
  await casiElUltimo.click()
  await expect(titulo(page)).toHaveText('vente ficticio 12')
  const mirados = await page.evaluate(() => (window as unknown as { cuenta: { mirados: number } }).cuenta.mirados)
  // Menos que renglones hay: no se pasa por todos ni una vez. (Antes, cinco veces: 2 092.)
  expect(mirados).toBeLessThan(400)

  // Y al volver, la lista sigue donde estaba, con el foco en ese término.
  await page.goBack()
  await expect(titulo(page)).toHaveText('Glosario')
  await expect(casiElUltimo).toBeFocused()
  await expect(casiElUltimo).toBeInViewport({ ratio: 1 })
})
