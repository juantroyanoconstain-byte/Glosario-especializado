import { expect, test, type Locator } from '@playwright/test'
import {
  avisoIncidenciaALaVista,
  borrarDatosDelSitio,
  campo,
  crearDocumentada,
  descargarCopia,
  direccionDe,
  elegirCopia,
  EN_NUEVA_DE_UN_TERMINO,
  FICTICIA,
  guardar,
  importarFusionando,
  irA,
  rellenarDefinicion,
  respuestaShare,
  simularCompartir,
  simularVersionNueva,
} from './ayudas'
import { copiaConAutoresDuplicados } from './sinteticos'

test.describe('Interfaz en tamaño de teléfono', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('después de guardar, ningún aviso tapa los botones del siguiente formulario', async ({ page }) => {
    await crearDocumentada(page)
    await expect(page.locator('.aviso')).toContainText('Definición guardada')
    await page.getByRole('link', { name: 'Añadir definición' }).click()
    await expect(page).toHaveURL(EN_NUEVA_DE_UN_TERMINO)
    await expect(page.getByRole('combobox', { name: /Término/ })).toHaveValue(FICTICIA.termino)
    // «trial» comprueba que el botón recibiría el toque, sin pulsarlo.
    await page.getByRole('button', { name: 'Guardar', exact: true }).click({ trial: true, timeout: 1000 })
    await page.getByRole('button', { name: 'Guardar como borrador' }).click({ trial: true, timeout: 1000 })
    await page.getByRole('button', { name: 'Cancelar' }).click({ trial: true, timeout: 1000 })
  })

  test('las barras fijas no tapan lo que recibe el foco (p. ej., un título al que la app lleva): ni la de arriba ni la de navegar', async ({ page }) => {
    await importarFusionando(page, copiaConAutoresDuplicados())
    const titulo = page.locator('summary', { hasText: 'Posibles duplicados' })
    await expect(titulo).toBeVisible()
    const [barra, nav] = [(await page.locator('.barra').boundingBox())!, (await page.locator('.nav').boundingBox())!]
    const [bordeDeArriba, bordeDeAbajo] = [barra.height, nav.y]
    const llevar = async (alto: number) => {
      await titulo.evaluate((el, y) => {
        ;(el as HTMLElement).blur()
        window.scrollBy(0, el.getBoundingClientRect().top - y)
      }, alto)
      return (await titulo.boundingBox())!
    }

    // El título queda justo debajo del borde de arriba, es decir, detrás de la barra.
    expect((await llevar(10)).y).toBeLessThan(bordeDeArriba)
    await titulo.evaluate((el) => (el as HTMLElement).focus())
    await expect(titulo).toBeFocused()
    await expect.poll(async () => (await titulo.boundingBox())!.y).toBeGreaterThanOrEqual(bordeDeArriba)

    // Y ahora, abajo del todo: detrás de la de navegar.
    const detras = await llevar(nav.y + 20)
    expect(detras.y + detras.height).toBeGreaterThan(bordeDeAbajo)
    await titulo.evaluate((el) => (el as HTMLElement).focus())
    await expect.poll(async () => (await titulo.boundingBox())!.y + detras.height).toBeLessThanOrEqual(bordeDeAbajo)
  })

  test('el formulario de definición lleva un solo «Cancelar», al final (la barra fija solo lleva los de guardar)', async ({ page }) => {
    await irA(page, 'inicio')
    await irA(page, 'nueva')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    // Solo cuenta los que se ven: los ocultos no son botones para quien usa la página.
    const cancelar = page.getByRole('button', { name: 'Cancelar', exact: true })
    await expect(cancelar).toHaveCount(1)
    await expect(page.locator('.cancelar-al-final')).toBeVisible()
    await expect(page.locator('.acciones-formulario').getByRole('button', { name: 'Cancelar', exact: true })).toHaveCount(0)
    // Y funciona (es el único que se ve en el teléfono): con algo escrito, pregunta antes de descartarlo y, al
    // descartarlo, sale del formulario.
    await campo(page, 'termino').getByRole('combobox').fill('término ficticio a medias')
    await cancelar.click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toContainText('¿Descartar lo escrito?')
    await dialogo.getByRole('button', { name: 'Descartar' }).click()
    await expect(page).toHaveURL(direccionDe('inicio'))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Primeros pasos')
  })

  test('si no se puede guardar (hay que recargar), se ve el aviso de arriba, con el error dentro, y nada tapa sus botones', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'escrito en el teléfono' })
    await simularVersionNueva(page)
    // «Guardar» está abajo del todo; el aviso, arriba.
    await guardar(page)
    await avisoIncidenciaALaVista(page, 'No se guardó.')
  })

  test('si se guarda con Intro desde un campo y no se puede (hay que recargar), el foco también va al aviso de arriba', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'guardado con Intro' })
    await simularVersionNueva(page)
    await campo(page, 'localizacion').getByRole('textbox').click()
    await expect(page.locator('.aviso-incidencia')).not.toBeInViewport()
    // Como «Ir» en el teclado del teléfono: el error viene de lo que se acaba de hacer, aunque el foco esté en un campo.
    await page.keyboard.press('Enter')
    await avisoIncidenciaALaVista(page, 'No se guardó.')
  })

  test('un error inesperado, con el aviso de arriba a la vista, no se lleva el foco del campo donde se escribe', async ({ page }) => {
    await irA(page, 'nueva')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    await simularVersionNueva(page)
    const aviso = page.locator('.aviso-incidencia')
    await expect(aviso).toContainText('La app se actualizó en otra pestaña o ventana.')
    const termino = campo(page, 'termino').getByRole('combobox')
    await termino.click()
    await page.keyboard.type('obediencia ficticia')
    // Algo falla sin que la persona acabe de hacer nada (un error que la app no esperaba): sale dentro del aviso, que
    // lo anuncia (role=alert), pero el foco sigue en el campo y lo que se escribe entra en él.
    await page.evaluate(() => {
      void Promise.reject(new Error('fallo inesperado ficticio'))
    })
    await expect(aviso.locator('.error-incidencia')).toHaveText(/^Algo ha fallado\. .* \(Error inesperado: fallo inesperado ficticio\)$/)
    await expect(aviso).toHaveAttribute('role', 'alert')
    await expect(termino).toBeFocused()
    await page.keyboard.type(' y algo más')
    await expect(termino).toHaveValue('obediencia ficticia y algo más')
  })

  test('un fallo que la app no esperaba dice qué hacer, y lo del navegador, al final; si el navegador solo avisa de una medida, no se dice nada', async ({ page }) => {
    await irA(page, 'nueva')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    const errores = page.locator('.avisos .aviso-error')
    // Un aviso de los de verdad: la caja crece cada vez que se mide, y el navegador deja la última para el siguiente dibujo.
    const avisoDelNavegador = await page.evaluate(
      () =>
        new Promise<string>((resolver) => {
          window.addEventListener('error', (ev) => window.setTimeout(() => resolver(ev.message)), { once: true })
          const caja = document.createElement('div')
          document.body.append(caja)
          const vigia = new ResizeObserver(() => {
            if (caja.childElementCount > 2) vigia.disconnect()
            else caja.append(Object.assign(document.createElement('p'), { textContent: 'más alta' }))
          })
          vigia.observe(caja)
        }),
    )
    expect(avisoDelNavegador).toMatch(/^ResizeObserver loop/)
    await expect(errores).toHaveCount(0)

    await page.evaluate(() => window.setTimeout(() => { throw new Error('fallo inesperado ficticio') }))
    await expect(errores).toContainText([
      /^Algo ha fallado\. Si la app deja de ir bien, ciérrala y vuelve a abrirla: lo que estés escribiendo en «Añadir definición».* se conserva\. \(Error inesperado: .*fallo inesperado ficticio\)/,
    ])
  })

  // Con los datos del sitio borrados, el aviso de arriba es alto: lo explica y tiene los botones para hacer la copia.
  for (const { width, height } of [
    { width: 390, height: 844 },
    { width: 375, height: 667 },
  ]) {
    test.describe(`a ${width}×${height}`, () => {
      test.use({ viewport: { width, height } })

      test('si se borraron los datos del sitio, ningún error tapa los botones del aviso de arriba', async ({ page }) => {
        await simularCompartir(page, { aceptaJson: true })
        await crearDocumentada(page)
        const aviso = await borrarDatosDelSitio(page)
        await avisoIncidenciaALaVista(page, 'No se guardó.')
        // «trial» comprueba que el botón recibiría el toque, sin pulsarlo.
        await aviso.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click({ trial: true, timeout: 1000 })
        await aviso.getByRole('button', { name: 'Recargar' }).click({ trial: true, timeout: 1000 })

        // Si después falla otra cosa (aquí, enviar la copia), su error sustituye al de antes, también dentro.
        await respuestaShare(page, 'fallar')
        await aviso.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click()
        await avisoIncidenciaALaVista(page, 'No se pudo enviar la copia. Prueba con «Hacer una copia».')
        await aviso.getByRole('button', { name: 'Recargar' }).click({ trial: true, timeout: 1000 })

        // Al abrir un formulario, el error ya es de algo de antes y se quita; el aviso sigue.
        await irA(page, 'inicio')
        await irA(page, 'nueva')
        await expect(aviso).toContainText('Los datos guardados en este navegador se han borrado o sustituido')
        await expect(aviso.locator('.error-incidencia')).toHaveCount(0)
      })
    })
  }

  test.describe('a 320×568, donde ese aviso no cabe entero', () => {
    test.use({ viewport: { width: 320, height: 568 } })

    test('si se borraron los datos del sitio, el aviso se ve desde el principio, con el error, y se llega a sus botones', async ({ page }) => {
      await simularCompartir(page, { aceptaJson: true })
      await crearDocumentada(page)
      const aviso = await borrarDatosDelSitio(page)
      await expect(aviso).toBeFocused()
      // Lo primero que se ve es lo que pasó y qué hacer; los botones quedan al bajar.
      expect((await aviso.boundingBox())!.y).toBeGreaterThanOrEqual(0)
      await expect(aviso.locator('.error-incidencia')).toHaveText('No se guardó.')
      await expect(aviso.locator('.error-incidencia')).toBeInViewport()
      await expect(page.locator('.avisos .aviso-error')).toHaveCount(0)
      for (const nombre of ['Hacer una copia', 'Enviar o guardar en Archivos', 'Recargar'])
        await aviso.getByRole('button', { name: nombre }).click({ trial: true, timeout: 1000 })
    })
  })

  test('si ese aviso cabe en la pantalla, pero no con las barras, también se ve desde el principio', async ({ page }) => {
    await crearDocumentada(page)
    const aviso = await borrarDatosDelSitio(page)
    // La pantalla se deja con el alto justo: el del aviso y lo que se guarda arriba, sin contar las barras de abajo. (Lo de
    // arriba también depende del alto: con poca altura, la barra de esa parte no se queda fija.)
    for (let vez = 0; vez < 2; vez++) {
      const arriba = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop))
      await page.setViewportSize({ width: 390, height: Math.ceil((await aviso.boundingBox())!.height + arriba) })
    }
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(aviso).not.toBeInViewport()
    await guardar(page)
    await expect(aviso).toBeFocused()
    // Tal como ha quedado, sin mover la página.
    expect((await aviso.locator('.error-incidencia').boundingBox())!.y).toBeGreaterThanOrEqual(0)
  })

  /**
   * Los botones del aviso que se ven (aunque sea en parte) y que algo tapa, sin mover la página: cada uno se mira en
   * nueve puntos, como en avisoIncidenciaALaVista. Lo que se ve acaba donde empieza la barra de navegar.
   */
  const botonesTapados = (aviso: Locator) =>
    aviso.evaluate((el) => {
      const partes = [0.25, 0.5, 0.75]
      const suelo = document.querySelector('.nav')!.getBoundingClientRect().top
      return [...el.querySelectorAll('button')]
        .filter((b) => {
          const r = b.getBoundingClientRect()
          const puntos = partes.flatMap((x) => partes.map((y) => [r.left + r.width * x, r.top + r.height * y] as const))
          return puntos
            .filter(([, y]) => y >= 0 && y < suelo)
            .some(([x, y]) => {
              const e = document.elementFromPoint(x, y)
              return e === null || !b.contains(e)
            })
        })
        .map((b) => b.textContent)
    })

  // Con los datos del sitio borrados, cómo fue la copia hecha con los botones del aviso de arriba se dice dentro de
  // él, antes de «Recargar»: abajo, fijo, el mensaje taparía sus botones en un teléfono pequeño.
  for (const { width, height } of [
    { width: 390, height: 844 },
    { width: 375, height: 667 },
    { width: 320, height: 568 },
  ]) {
    test.describe(`a ${width}×${height}, con la copia hecha desde el aviso de los datos borrados`, () => {
      test.use({ viewport: { width, height } })

      for (const forma of ['Hacer una copia', 'Enviar o guardar en Archivos'] as const) {
        test(`(«${forma}») el mensaje sale dentro del aviso, antes de «Recargar», y no tapa sus botones`, async ({ page }) => {
          await simularCompartir(page, { aceptaJson: true })
          await crearDocumentada(page)
          const aviso = await borrarDatosDelSitio(page)
          const boton = aviso.getByRole('button', { name: forma })
          if (forma === 'Hacer una copia') await Promise.all([page.waitForEvent('download'), boton.click()])
          else await boton.click()
          const mensaje = aviso.locator('.avisos-incidencia')
          await expect(mensaje).toHaveText(
            /^Copia (descargada|enviada o guardada): glosario-\d{4}-\d{2}-\d{2}\.json\. Guárdala en un lugar de confianza \(no va cifrada\)\.$/,
          )
          await expect(mensaje).toHaveAttribute('role', 'status')
          await expect(page.locator('.avisos .aviso')).toHaveCount(0)
          // Entre los botones de la copia y «Recargar».
          const partes = await aviso.evaluate((el) => [...el.children].map((e) => e.className))
          expect(partes.slice(-3)).toEqual(['botones-copia', 'avisos-incidencia', 'acciones'])
          // El foco sigue donde estaba, y nada tapa los botones del aviso que se ven…
          await expect(boton).toBeFocused()
          expect(await botonesTapados(aviso)).toEqual([])
          // …ni «Recargar», el siguiente paso, si hay que bajar para verlo (lo justo, como con el dedo).
          const recargar = aviso.getByRole('button', { name: 'Recargar' })
          const r = (await recargar.boundingBox())!
          const suelo = (await page.locator('.nav').boundingBox())!.y
          if (r.y + r.height > suelo) await page.evaluate((d) => window.scrollBy({ top: d, behavior: 'instant' }), r.y + r.height - suelo + 8)
          await expect(recargar).toBeInViewport()
          expect(await botonesTapados(aviso)).toEqual([])
          await expect(mensaje).toHaveText(/^Copia /)

          // Al abrir un formulario, ese mensaje ya es de algo de antes y se quita; el aviso sigue.
          await irA(page, 'inicio')
          await irA(page, 'nueva')
          await expect(aviso).toContainText('Los datos guardados en este navegador se han borrado o sustituido')
          await expect(mensaje).toBeEmpty()
        })
      }
    })
  }

  test('un nombre de archivo largo y sin espacios no se sale de la pantalla ni de los diálogos', async ({ page }) => {
    const nombre = 'CopiaDelGlosarioFicticiaConUnNombreMuyLargoYSinEspaciosParaProbarElTelefono_version_final_2.json'
    /** Cuánto sobresale de lado lo que hay (0 si nada): la página y, si hay un diálogo abierto, lo de dentro. */
    const sobresale = () =>
      page.evaluate(() => {
        const raiz = document.documentElement
        const dialogo = document.querySelector('dialog[open]')
        return { pagina: raiz.scrollWidth - raiz.clientWidth, dialogo: dialogo ? dialogo.scrollWidth - dialogo.clientWidth : 0 }
      })
    const nada = { pagina: 0, dialogo: 0 }
    await crearDocumentada(page)
    const { texto } = await descargarCopia(page)
    // Algo que la copia no tiene, para que «Reemplazar» cambie algo y quede una importación que deshacer.
    await crearDocumentada(page, { termino: 'escrito después de la copia', obra: 'Segundo Tratado Inventado' })

    // En Copias, al elegir el archivo, su nombre sale en negrita.
    await elegirCopia(page, texto, nombre)
    await expect(page.locator('.zona-importacion strong')).toHaveText(nombre)
    expect(await sobresale()).toEqual(nada)

    // En el diálogo de «Reemplazar».
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toContainText(`se sustituirá por el contenido de la copia «${nombre}».`)
    expect(await sobresale()).toEqual(nada)
    await dialogo.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    await expect(page.locator('.informe')).toContainText('Datos reemplazados')

    // En «Última importación» y en el diálogo de deshacerla.
    await expect(page.locator('.zona-deshacer')).toContainText(`Última importación: «${nombre}», con «Reemplazar»`)
    expect(await sobresale()).toEqual(nada)
    await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
    await expect(dialogo).toContainText(`como antes de importar «${nombre}».`)
    expect(await sobresale()).toEqual(nada)
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await expect(dialogo).toHaveCount(0)
  })
})

test.describe('Interfaz en pantallas anchas', () => {
  test.use({ viewport: { width: 1280, height: 700 } })

  test('el formulario de definición lleva un solo «Cancelar», el de la barra de botones', async ({ page }) => {
    await irA(page, 'inicio')
    await irA(page, 'nueva')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    // Solo cuenta los que se ven: los ocultos no son botones para quien usa la página.
    const cancelar = page.getByRole('button', { name: 'Cancelar', exact: true })
    await expect(cancelar).toHaveCount(1)
    await expect(page.locator('.acciones-formulario').getByRole('button', { name: 'Cancelar', exact: true })).toBeVisible()
    await expect(page.locator('.cancelar-al-final')).toBeHidden()
    // Y funciona: con algo escrito, pregunta antes de descartarlo y, al descartarlo, sale del formulario.
    await campo(page, 'termino').getByRole('combobox').fill('término ficticio a medias')
    await cancelar.click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toContainText('¿Descartar lo escrito?')
    await dialogo.getByRole('button', { name: 'Descartar' }).click()
    await expect(page).toHaveURL(direccionDe('inicio'))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Primeros pasos')
  })
})

// Las dos reglas que esconden un «Cancelar» u otro son justo contrarias (40rem, 640 px con la letra por defecto): a
// cualquier ancho se ve uno solo. Aquí, a cada lado del límite. (Chromium no da anchos con decimales, como 639,9 px.)
test.describe('Formulario de definición, a cada lado del límite entre teléfono y pantalla ancha', () => {
  for (const { width, queSeVe } of [
    { width: 639, queSeVe: '.cancelar-al-final' },
    { width: 640, queSeVe: '.acciones-formulario .cancelar-en-barra' },
  ]) {
    test.describe(`a ${width} px de ancho`, () => {
      test.use({ viewport: { width, height: 800 } })

      test('se ve un solo «Cancelar»', async ({ page }) => {
        await irA(page, 'nueva')
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
        await expect(page.getByRole('button', { name: 'Cancelar', exact: true })).toHaveCount(1)
        await expect(page.locator(queSeVe)).toBeVisible()
      })
    })
  }
})

test.describe('Avisos breves', () => {
  test('con un diálogo abierto salen dentro de él: se ven, se anuncian y se pueden cerrar', async ({ page }) => {
    await crearDocumentada(page)
    const { texto } = await descargarCopia(page)
    await elegirCopia(page, texto, 'copia-ficticia.json')
    await page.evaluate(() => document.querySelector('.avisos')?.replaceChildren())
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    const dialogo = page.getByRole('dialog')
    // Su zona de mensajes está desde que se abre (así el lector de pantalla anuncia lo que llegue).
    const zona = dialogo.getByRole('status')
    await expect(zona).toHaveCount(1)
    await expect(zona).toBeEmpty()

    const [descarga] = await Promise.all([page.waitForEvent('download'), dialogo.getByRole('button', { name: 'Hacer una copia de lo actual' }).click()])
    const aviso = zona.locator('.aviso')
    await expect(aviso).toContainText(`Copia descargada: ${descarga.suggestedFilename()}.`)
    await expect(aviso).toBeVisible()
    await expect(page.locator('.avisos')).toBeEmpty()
    await aviso.getByRole('button', { name: 'Cerrar aviso' }).click()
    await expect(aviso).toHaveCount(0)
    await expect(dialogo).toBeVisible()
  })

  test('los de error no se cierran solos: solo con «×»', async ({ page }) => {
    await page.clock.install()
    await simularCompartir(page, { aceptaJson: true })
    await crearDocumentada(page)
    await irA(page, 'copias')
    await respuestaShare(page, 'fallar')
    await page.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click()
    const error = page.locator('.avisos .aviso-error')
    await expect(error).toContainText('No se pudo enviar la copia. Prueba con «Hacer una copia».')
    await page.clock.runFor(10 * 60_000)
    await expect(error).toBeVisible()

    // Tampoco lo quitan los que llegan después: si ya hay dos a la vista, se va antes uno que no sea de error.
    await respuestaShare(page, 'ok')
    await page.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click()
    await expect(page.locator('.avisos')).toContainText('Copia enviada o guardada')
    await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Hacer una copia' }).click()])
    await expect(page.locator('.avisos')).toContainText('Copia descargada')
    await expect(page.locator('.avisos .aviso')).toHaveCount(2)
    await expect(page.locator('.avisos')).not.toContainText('Copia enviada o guardada')
    await expect(error).toBeVisible()

    await error.getByRole('button', { name: 'Cerrar aviso' }).click()
    await expect(error).toHaveCount(0)
  })

  test('los demás duran más si el texto es largo, y no se van con el ratón encima o el foco dentro', async ({ page }) => {
    await page.clock.install()
    await crearDocumentada(page)
    await irA(page, 'copias')
    // Desde aquí, el reloj de la página solo avanza cuando lo dice la prueba.
    await page.clock.pauseAt(Date.now() + 60 * 60_000)
    const aviso = page.locator('.avisos .aviso-exito')
    const descargar = async () => {
      await page.evaluate(() => document.querySelector('.avisos')?.replaceChildren())
      await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Hacer una copia' }).click()])
      // El ratón, lejos del mensaje.
      await page.mouse.move(0, 0)
      await expect(aviso).toContainText(/^Copia descargada: glosario-\d{4}-\d{2}-\d{2}\.json\. Guárdala en un lugar de confianza \(no va cifrada\)\./)
    }

    // Este texto (94 caracteres) se ve más de los 6 s de uno corto, y luego se va solo.
    await descargar()
    await page.clock.runFor(8000)
    await expect(aviso).toBeVisible()
    await page.clock.runFor(4000)
    await expect(aviso).toHaveCount(0)

    // Con el ratón encima, la cuenta atrás se para; al quitarlo, sigue.
    await descargar()
    await aviso.hover()
    await page.clock.runFor(10 * 60_000)
    await expect(aviso).toBeVisible()
    await page.mouse.move(0, 0)
    await page.clock.runFor(12_000)
    await expect(aviso).toHaveCount(0)

    // Igual con el foco dentro (p. ej., en su «×»).
    await descargar()
    await aviso.getByRole('button', { name: 'Cerrar aviso' }).focus()
    await page.clock.runFor(10 * 60_000)
    await expect(aviso).toBeVisible()
    await page.locator('#contenido h1').focus()
    await page.clock.runFor(12_000)
    await expect(aviso).toHaveCount(0)
  })

  test('si salen a la vez, uno corto se va antes que uno largo', async ({ page }) => {
    await page.clock.install()
    await crearDocumentada(page)
    await rellenarDefinicion(page, { ...FICTICIA, termino: 'otro término ficticio', obra: 'Segundo Tratado Inventado' })
    // Desde aquí, el reloj de la página solo avanza cuando lo dice la prueba: los dos salen en el mismo instante.
    await page.clock.pauseAt(Date.now() + 60 * 60_000)
    await guardar(page)
    const corto = page.locator('.avisos .aviso-exito', { hasText: 'Definición guardada.' })
    await expect(corto).toBeVisible()
    await irA(page, 'copias')
    await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Hacer una copia' }).click()])
    const largo = page.locator('.avisos .aviso-exito', { hasText: 'Copia descargada' })
    await expect(largo).toBeVisible()
    await expect(corto).toBeVisible()
    // El ratón, lejos de los mensajes.
    await page.mouse.move(0, 0)

    // «Definición guardada.» (20 caracteres) se ve 6 s; «Copia descargada: …» (94), más de 10 s.
    await page.clock.runFor(7000)
    await expect(corto).toHaveCount(0)
    await expect(largo).toBeVisible()
    await page.clock.runFor(4000)
    await expect(largo).toHaveCount(0)
  })
})

test.describe('Diálogos', () => {
  test('si la acción es peligrosa, el foco empieza en «Cancelar», aunque el texto lleve otros botones', async ({ page }) => {
    await crearDocumentada(page)
    const { texto } = await descargarCopia(page)
    await elegirCopia(page, texto, 'copia-ficticia.json')
    await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
    const dialogo = page.getByRole('dialog')
    // Su texto lleva «Hacer una copia de lo actual» antes de «Reemplazar mis datos» y «Cancelar».
    await expect(dialogo.getByRole('button')).toHaveText(['Hacer una copia de lo actual', 'Reemplazar mis datos', 'Cancelar'])
    await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialogo).toHaveCount(0)
    await expect(page.locator('.zona-instantaneas')).toHaveText('Todavía no hay ninguna instantánea.')
    await expect(page.locator('.zona-deshacer')).toBeEmpty()
  })
})
