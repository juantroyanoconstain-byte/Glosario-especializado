/**
 * La pantalla de añadir y editar una definición, y las de «Editar…»: el resumen de los errores lleva a cada campo; lo que
 * hace falta está a la vista, y lo opcional, plegado y diciendo cómo está; cada opción se toca entera; y ninguna barra tapa
 * el campo en el que se está. Los datos son ficticios.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { campo, cargarCuatroFuentes, FICTICIA, guardar, irA, partidos, rutaDe, type Destino } from './ayudas'
import { ID_FUENTES, SLUG_FUENTES } from './sinteticos'

const TELEFONO = { width: 390, height: 844 }
const COMPUTADOR = { width: 1280, height: 800 }

const resumen = (page: Page) => page.locator('.resumen-errores')
const tramo = (page: Page, clave: string) => page.locator(`[data-seccion="${clave}"]`)

/** Si algo se ve entero: ni se sale de la pantalla ni lo tapan la barra de guardar o la de navegar. */
const seVeEntero = (algo: Locator) =>
  algo.evaluate((e) => {
    const { top, bottom } = e.getBoundingClientRect()
    const suelo = Math.min(
      window.innerHeight,
      ...[...document.querySelectorAll('.acciones-formulario, .nav')].map((b) => b.getBoundingClientRect()).filter((b) => b.top > 0).map((b) => b.top),
    )
    return top >= 0 && bottom <= suelo
  })

test.describe('El resumen de los errores', () => {
  test('cada uno es un enlace que lleva a su campo, y allí se ven su etiqueta y su mensaje', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await irA(page, 'nueva')
    await campo(page, 'termino').getByRole('combobox').fill(FICTICIA.termino)
    await campo(page, 'obra').getByRole('combobox').fill(FICTICIA.obra)
    await guardar(page)
    await expect(resumen(page)).toBeFocused()
    const enlaces = resumen(page).locator('li > a')
    for (const nombre of ['autor', 'tipoDocumento', 'cita', 'localizacion', 'fechaObra', 'url']) {
      const suyo = campo(page, nombre)
      const mensaje = (await suyo.locator('.error-campo').textContent())!
      const enlace = enlaces.filter({ hasText: mensaje })
      await expect(enlace, nombre).toHaveCount(1)
      await enlace.click()
      await expect(suyo.locator('input, select, textarea').first(), nombre).toBeFocused()
      expect(await seVeEntero(suyo), nombre).toBe(true)
      await expect(page).toHaveURL(new RegExp(`${rutaDe('nueva')}$`))
    }
    // No queda ninguno sin enlace.
    await expect(enlaces).toHaveCount(await resumen(page).locator('li').count())
  })

  for (const letra of ['', 'muy-grande']) {
    test(`si no cabe en la pantalla, se abre por el principio, donde dice que no se guardó${letra && ' (con la letra muy grande)'}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 })
      await irA(page, 'nueva')
      await page.evaluate((l) => (document.documentElement.dataset.letra = l), letra)
      await campo(page, 'termino').getByRole('combobox').fill(FICTICIA.termino)
      await campo(page, 'obra').getByRole('combobox').fill(FICTICIA.obra)
      await guardar(page)
      await expect(resumen(page)).toBeFocused()
      expect((await resumen(page).boundingBox())!.height).toBeGreaterThan(400)
      expect(await seVeEntero(resumen(page).getByRole('heading', { name: 'No se guardó' }))).toBe(true)
    })
  }

  test('si el campo está en un tramo plegado, lo despliega', async ({ page }) => {
    await irA(page, 'nueva')
    await campo(page, 'termino').getByRole('combobox').fill(FICTICIA.termino)
    const verificacion = tramo(page, 'verificacion')
    await verificacion.locator('summary').click()
    await campo(page, 'estado').getByLabel('Verificada').check()
    await guardar(page)
    await expect(resumen(page)).toBeFocused()
    await verificacion.locator('summary').click()
    await expect(campo(page, 'cotejadaCon')).toBeHidden()
    await resumen(page).getByRole('link', { name: 'Para marcarla como verificada, indica con qué la cotejaste.' }).click()
    await expect(campo(page, 'cotejadaCon').getByRole('textbox')).toBeFocused()
  })

  test('si su grupo no cabe en la pantalla, lo que se ve es dónde se escribe', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await irA(page, 'nueva')
    await campo(page, 'termino').getByRole('combobox').fill(FICTICIA.termino)
    await campo(page, 'obra').getByRole('combobox').fill(FICTICIA.obra)
    await campo(page, 'edicion').getByLabel('Añadir la edición que usé').check()
    await guardar(page)
    await resumen(page).getByRole('link', { name: 'Indica al menos el título, el traductor o la editorial de la edición.' }).click()
    const primero = campo(page, 'edicionNueva').locator('.campo').first()
    await expect(primero.getByRole('textbox')).toBeFocused()
    expect(await seVeEntero(primero)).toBe(true)
  })

  test('también en «Editar documento»', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await page.setViewportSize(TELEFONO)
    await irA(page, { editar: 'obras', id: ID_FUENTES.tratado })
    await campo(page, 'titulo').getByRole('textbox').fill('')
    await campo(page, 'urlObra').getByRole('textbox').fill('sin principio')
    await guardar(page)
    await expect(resumen(page)).toBeFocused()
    for (const [mensaje, nombre] of [['El enlace debe empezar por http:// o https://.', 'urlObra'], ['Escribe el título del documento.', 'titulo']] as const) {
      await resumen(page).getByRole('link', { name: mensaje }).click()
      await expect(campo(page, nombre).getByRole('textbox')).toBeFocused()
      expect(await seVeEntero(campo(page, nombre)), nombre).toBe(true)
    }
  })
})

test('en el teléfono, el título de «Añadir definición» y el de «Editar…» quedan a la misma altura', async ({ page }) => {
  await cargarCuatroFuentes(page)
  await page.setViewportSize(TELEFONO)
  const alto = async (destino: Destino, titulo: string) => {
    await irA(page, destino)
    const h1 = page.getByRole('heading', { level: 1, name: titulo })
    await expect(h1).toBeVisible()
    return Math.round((await h1.boundingBox())!.y)
  }
  // Con un aviso encima (el de instalar), que es cuando se separaban.
  await expect(page.locator('.aviso-instalar')).toBeVisible()
  expect(await alto('nueva', 'Añadir definición')).toBe(await alto({ editar: 'terminos', id: ID_FUENTES.termino }, 'Editar término'))
})

test.describe('Lo que hace falta y lo opcional', () => {
  test('lo que hace falta se dice arriba en el teléfono y, en el computador, al lado, con un enlace a cada campo', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await page.setViewportSize(TELEFONO)
    await irA(page, 'nueva')
    const frase = page.getByText('Para que salga en la ficha necesita:')
    const alLado = page.getByRole('complementary', { name: 'Para que salga en la ficha' })
    await expect(frase).toBeVisible()
    await expect(alLado).toBeHidden()

    await page.setViewportSize(COMPUTADOR)
    await expect(frase).toBeHidden()
    const lleva = async (enlace: string, nombre: string) => {
      const a = alLado.getByRole('link', { name: enlace })
      await expect(a).toHaveAttribute('href', rutaDe('nueva'))
      await a.click()
      await expect(campo(page, nombre).locator('input, select, textarea').first(), enlace).toBeFocused()
      expect(await seVeEntero(campo(page, nombre)), enlace).toBe(true)
    }
    await lleva('Dónde consultarla', 'url')
    await lleva('Localización exacta', 'localizacion')
    await lleva('Cita literal', 'cita')
    await lleva('Documento, con su autor', 'obra')
    await lleva('Término', 'termino')
    // La fecha es de la obra: hasta que se sabe cuál es, no hay dónde ponerla.
    await lleva('Fecha del texto', 'obra')
    await campo(page, 'obra').getByRole('combobox').fill('Obra Inventada Sin Registrar')
    await lleva('Fecha del texto', 'fechaObra')
    await campo(page, 'obra').getByRole('combobox').fill('Tratado Inventado')
    await expect(campo(page, 'obraRegistrada')).toContainText('c. 1301–1305')
    await lleva('Fecha del texto', 'obra')
  })

  test('todo lo que hace falta está a la vista sin abrir nada; lo opcional, plegado y diciendo cómo está', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await irA(page, 'nueva')
    for (const nombre of ['termino', 'obra', 'cita', 'localizacion', 'url', 'fechaConsulta', 'tomadaDe']) await expect(campo(page, nombre), nombre).toBeVisible()
    // Con un enlace hace falta el día en que se consultó; sin él, la edición: se dice antes de guardar, donde se rellena.
    await expect(tramo(page, 'consulta').locator('.ayuda').first()).toContainText('el día en que lo consultaste')
    const [verificacion, mas] = [tramo(page, 'verificacion'), tramo(page, 'mas')]
    await expect(campo(page, 'estado')).toBeHidden()
    await expect(campo(page, 'miNota')).toBeHidden()
    await expect(verificacion.locator('summary')).toHaveText('Verificación Sin verificar')
    await expect(mas.locator('summary')).toHaveText('Más datos Fecha propia, texto original, mi nota, preferida')

    // Al editar, lo que ya tiene se sabe sin abrirlo, y va cambiando.
    await irA(page, { definicion: ID_FUENTES.defCatecismo })
    await expect(campo(page, 'edicion').locator('.ayuda').first()).toHaveText('Hace falta si no hay ningún enlace.')
    await expect(verificacion.locator('summary')).toHaveText('Verificación Verificada')
    await verificacion.locator('summary').click()
    await campo(page, 'estado').getByLabel('Por cotejar').check()
    await expect(verificacion.locator('summary')).toHaveText('Verificación Por cotejar')
    await mas.locator('summary').click()
    await campo(page, 'miNota').getByRole('textbox').fill('Una nota inventada.')
    await mas.getByLabel('Preferida para este término (y acepción)').check()
    await expect(mas.locator('summary')).toHaveText('Más datos Ya tiene: mi nota, preferida')
  })
})

test('sin fecha propia, la cita dice de dónde sale la que se verá; a la obra sin fecha no se le habla de una «propia»', async ({ page }) => {
  await irA(page, 'nueva')
  await campo(page, 'obra').getByRole('combobox').fill(FICTICIA.obra)
  const [deLaObra, propia] = [campo(page, 'fechaObra'), campo(page, 'fechaPropia')]
  await expect(deLaObra.getByLabel('Precisión')).toHaveValue('')
  await expect(deLaObra).not.toContainText('propia')
  await tramo(page, 'mas').locator('summary').click()
  await expect(propia.locator('.vista-previa')).toHaveText('Se mostrará la del documento.')
  await propia.getByLabel('Precisión').selectOption('anio')
  await propia.getByRole('textbox', { name: 'Año' }).fill('1900')
  await expect(propia.locator('.vista-previa')).toHaveText('Se mostrará: «1900».')
  await propia.getByLabel('Fecha aproximada').check()
  await expect(propia.locator('.vista-previa')).toHaveText('Se mostrará: «c. 1900».')
  await propia.getByLabel('Precisión').selectOption('')
  await expect(propia.locator('.vista-previa')).toHaveText('Se mostrará la del documento.')
})

test('los ejemplos de las ayudas («p. ej. «n. 144»») no se parten por dentro, a ningún ancho', async ({ page }) => {
  await cargarCuatroFuentes(page)
  const EJEMPLOS = /p\.\sej\.|\b[anq]\.\s\d+|\d\.ª\sed\./g
  await irA(page, 'nueva')
  // Con todos a la vista: la obra y su edición son nuevas, y se piden sus datos.
  await campo(page, 'obra').getByRole('combobox').fill(FICTICIA.obra)
  await campo(page, 'edicion').getByLabel('Añadir la edición que usé').check()
  expect(await partidos(page, EJEMPLOS)).toEqual([])
  await irA(page, { editar: 'autores', id: ID_FUENTES.papa })
  expect(await partidos(page, EJEMPLOS)).toEqual([])
})

test('en la obra registrada, su fecha («s. VI», «c. 1301–1305») tampoco se parte', async ({ page }) => {
  await cargarCuatroFuentes(page)
  await irA(page, 'nueva')
  for (const [obra, fecha] of [['Regla Inventada', /s\. VI/g], ['Tratado Inventado', /c\. 1301–1305/g]] as const) {
    await campo(page, 'obra').getByRole('combobox').fill(obra)
    await expect(campo(page, 'obraRegistrada')).toContainText(obra)
    expect(await partidos(page, fecha)).toEqual([])
  }
})

test('una opción se elige tocando en cualquier sitio de su recuadro, también en su ayuda o en una esquina', async ({ page }) => {
  await page.setViewportSize(TELEFONO)
  await irA(page, 'nueva')
  await tramo(page, 'verificacion').locator('summary').click()
  await campo(page, 'estado').getByText('Pendiente de comparar con el original o con la edición.').click({ force: true })
  await expect(campo(page, 'estado').getByLabel('Por cotejar')).toBeChecked()

  const clase = page.getByRole('group', { name: 'Clase' })
  const recuadro = clase.locator('.opcion', { hasText: 'Enseñanza o descripción' })
  const { width, height } = (await recuadro.boundingBox())!
  await recuadro.click({ position: { x: width - 6, y: height - 6 } })
  await expect(clase.getByLabel('Enseñanza o descripción')).toBeChecked()

  // Y así en toda la app: también al elegir cómo se copia una cita.
  await cargarCuatroFuentes(page)
  await irA(page, { termino: SLUG_FUENTES })
  await page.locator('.tarjeta').first().getByRole('button', { name: /^Copiar la cita de / }).click()
  const formato = page.getByRole('dialog').getByRole('group', { name: 'Formato' })
  const completa = formato.locator('.opcion', { hasText: 'Completa' })
  await expect(completa).toHaveCSS('border-top-width', '1px')
  const suya = (await completa.boundingBox())!
  await completa.click({ position: { x: suya.width - 6, y: suya.height - 6 } })
  await expect(formato.getByRole('radio', { name: 'Completa', exact: true })).toBeChecked()
})

test.describe('Ninguna barra tapa el campo en el que se está', () => {
  const CASOS: { nombre: string; pantalla: { width: number; height: number }; letra?: string; delNavegador?: number }[] = [
    { nombre: 'en un teléfono', pantalla: TELEFONO },
    // Lo que queda con el teclado abierto en los navegadores que encogen la página. (En los demás, el teclado tapa las barras.)
    { nombre: 'con el teclado del teléfono abierto', pantalla: { width: 390, height: 508 } },
    { nombre: 'en un teléfono pequeño, con la letra muy grande', pantalla: { width: 320, height: 568 }, letra: 'muy-grande' },
    { nombre: 'en un teléfono, con la letra del navegador al doble', pantalla: TELEFONO, delNavegador: 32 },
    { nombre: 'en un computador bajo', pantalla: { width: 1024, height: 600 } },
  ]
  for (const c of CASOS) {
    test(`${c.nombre}: al recorrerlo entero con el tabulador, hacia delante y hacia atrás`, async ({ page }) => {
      await cargarCuatroFuentes(page)
      await page.setViewportSize(c.pantalla)
      if (c.delNavegador) {
        const cdp = await page.context().newCDPSession(page)
        await cdp.send('Page.setFontSizes', { fontSizes: { standard: c.delNavegador } })
        expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(`${c.delNavegador}px`)
      }
      if (c.letra) await page.evaluate((l) => (document.documentElement.dataset.letra = l), c.letra)
      for (const destino of ['nueva', { editar: 'obras', id: ID_FUENTES.tratado }] satisfies Destino[]) {
        await irA(page, destino)
        const formulario = page.locator('form.formulario')
        await expect(formulario).toBeVisible()
        if (destino === 'nueva') {
          // Con todo lo que puede llevar: una obra, un autor y una edición nuevos, y lo opcional desplegado.
          await campo(page, 'obra').getByRole('combobox').fill('Obra Inventada Sin Registrar')
          await campo(page, 'autor').getByRole('combobox').fill('Autora Inventada Sin Registrar')
          await campo(page, 'edicion').getByLabel('Añadir la edición que usé').check()
          await tramo(page, 'verificacion').locator('summary').click()
          await campo(page, 'estado').getByLabel('Verificada').check()
          await tramo(page, 'mas').locator('summary').click()
        }
        await page.getByRole('heading', { level: 1 }).focus()
        for (const tecla of ['Tab', 'Shift+Tab']) {
          const tapados: string[] = []
          let paradas = 0
          // Si el foco se sale del formulario, ya se ha recorrido entero en ese sentido.
          for (let dentro = false; ; ) {
            await page.keyboard.press(tecla)
            const parada = await page.evaluate(() => {
              const e = document.activeElement
              if (!e?.closest('form.formulario')) return null
              const suyo = e.getBoundingClientRect()
              const barras = [...document.querySelectorAll('.acciones-formulario, .nav, .avisos-fijos > *')].filter((b) => !b.contains(e))
              const tapan = barras.some((b) => {
                const { width, height, left, right, top, bottom } = b.getBoundingClientRect()
                return width > 0 && height > 0 && left < suyo.right && suyo.left < right && top < suyo.bottom && suyo.top < bottom
              })
              const seSale = suyo.top < 0 || suyo.bottom > window.innerHeight
              return { que: `${e.tagName} «${((e as HTMLInputElement).labels?.[0] ?? e).textContent!.trim()}»`, mal: tapan || (seSale && suyo.height < window.innerHeight) }
            })
            if (!parada) {
              if (dentro) break
              continue
            }
            dentro = true
            paradas++
            if (parada.mal) tapados.push(parada.que)
          }
          expect(paradas, `${rutaDe(destino)}, con ${tecla}`).toBeGreaterThan(destino === 'nueva' ? 50 : 10)
          expect(tapados, `${rutaDe(destino)}, con ${tecla}`).toEqual([])
        }
      }
    })
  }

  test('al pulsar en uno que queda medio tapado y escribir, sube; y una cita larga se ve entera mientras crece', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await irA(page, 'nueva')
    const barra = page.locator('.acciones-formulario')
    const sobra = async (algo: Locator) => {
      const [a, b] = [(await algo.boundingBox())!, (await barra.boundingBox())!]
      return a.y + a.height - b.y
    }
    const localizacion = campo(page, 'localizacion').getByRole('textbox')
    await localizacion.evaluate((e) => {
      const tope = document.querySelector('.acciones-formulario')!.getBoundingClientRect().top
      window.scrollBy(0, e.getBoundingClientRect().top + e.clientHeight / 2 - tope)
    })
    expect(await sobra(localizacion)).toBeGreaterThan(10)
    await localizacion.click({ position: { x: 20, y: 6 } })
    await page.keyboard.type('n. 1')
    await expect.poll(() => sobra(localizacion)).toBeLessThanOrEqual(0)

    const cita = campo(page, 'cita').getByRole('textbox')
    await cita.click()
    await page.keyboard.type('Texto inventado que ocupa un renglón entero y algo más. '.repeat(20))
    await expect.poll(() => sobra(cita)).toBeLessThanOrEqual(0)
    expect(await cita.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1)
  })
})
