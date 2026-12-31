/**
 * Lo del aspecto que se estropea sin que falle nada más: una barra que se despega del borde, un botón suelto en medio de
 * un renglón, un recuadro que se queda sin vestir. Los colores y las letras los vigila tests/unit/estilos.test.ts.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { vivos } from '../../src/datos/estado'
import { copiaV1, textoCopiaV1, type FilaV1 } from '../datos/v1/cargar'
import { campo, cargarCuatroFuentes, crearDocumentada, importarFusionando, irA, listaEntera, rellenarDefinicion, respuestaShare, rutaDe, simularCompartir, type Destino } from './ayudas'
import { dosPreferidas, todoEnUso, traer } from './ayudas-varios'
import { copiaConTerminos, ID_FUENTES, SLUG_FUENTES } from './sinteticos'

const TELEFONO = { width: 390, height: 844 }
const COMPUTADOR = { width: 1280, height: 800 }

test.describe('La barra de guardar', () => {
  /** Lo que queda por debajo de la barra, ya en el final de la página: hasta la de navegar, si está abajo, o hasta el borde. */
  const loDeDebajo = async (page: Page) => {
    await expect(page.locator('.acciones-formulario')).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return page.locator('.acciones-formulario').evaluate((b) => {
      const nav = document.querySelector('.nav')!.getBoundingClientRect()
      const suelo = nav.width === document.documentElement.clientWidth ? nav.top : window.innerHeight
      return Math.round(suelo - b.getBoundingClientRect().bottom)
    })
  }

  test('al llegar al final de la página sigue pegada abajo, sin una franja de fondo debajo', async ({ page }) => {
    await cargarCuatroFuentes(page)
    for (const pantalla of [TELEFONO, COMPUTADOR]) {
      await page.setViewportSize(pantalla)
      await irA(page, { editar: 'obras', id: ID_FUENTES.tratado })
      expect(await loDeDebajo(page), `editar, a ${pantalla.width} px`).toBe(0)
    }
    // En el computador también al añadir. (En el teléfono, no: ahí «Cancelar» va después de la barra.)
    await irA(page, 'nueva')
    expect(await loDeDebajo(page), 'añadir, en el computador').toBe(0)
  })

  test('en un formulario corto también está abajo, y no en medio de la pantalla', async ({ page }) => {
    await cargarCuatroFuentes(page)
    // Una pantalla alta, donde caben todos los campos y sobra sitio.
    await page.setViewportSize({ width: 1280, height: 1200 })
    await irA(page, { termino: SLUG_FUENTES })
    await page.getByRole('link', { name: 'Editar término' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar término')
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0)
    expect(await loDeDebajo(page)).toBe(0)
  })

  test('al editar solo lleva «Guardar» y «Cancelar»; «Mandar a la papelera» va al final de los campos, donde se llega a él', async ({ page }) => {
    await cargarCuatroFuentes(page)
    const pantallas = [
      { editar: 'terminos', id: ID_FUENTES.termino },
      { editar: 'autores', id: ID_FUENTES.papa },
      { editar: 'obras', id: ID_FUENTES.regla },
      { editar: 'ediciones', id: ID_FUENTES.edicionRegla },
    ] satisfies Destino[]
    const barra = page.locator('.acciones-formulario')
    const papelera = page.getByRole('button', { name: 'Mandar a la papelera' })
    for (const ancho of [320, 1280]) {
      await page.setViewportSize({ width: ancho, height: 568 })
      for (const destino of pantallas) {
        await irA(page, destino)
        const cual = `${rutaDe(destino)}, a ${ancho} px`
        await expect(barra.getByRole('button'), cual).toHaveText(['Guardar', 'Cancelar'])
        await papelera.scrollIntoViewIfNeeded()
        await papelera.click({ trial: true })
        // Debajo del último campo, y encima de la barra: nunca debajo de ella ni al lado de «Guardar».
        const [suya, deLaBarra] = [(await papelera.boundingBox())!, (await barra.boundingBox())!]
        const ultimo = await page.locator('.formulario').evaluate((f) => Math.max(...[...f.querySelectorAll('input, select, textarea, a')].map((e) => e.getBoundingClientRect().bottom)))
        expect(suya.y, cual).toBeGreaterThanOrEqual(ultimo)
        expect(suya.y + suya.height, cual).toBeLessThanOrEqual(deLaBarra.y)
      }
    }
  })

  test('sus botones miden lo mismo de alto, aunque el texto de uno no quepa en un renglón', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await irA(page, 'nueva')
    await expect(page.locator('.acciones-formulario')).toBeVisible()
    await page.evaluate(() => (document.documentElement.dataset.letra = 'muy-grande'))
    // «Cancelar» no se cuenta: en un teléfono va al final del formulario.
    const botones = await page.locator('.acciones-formulario > .boton:visible').evaluateAll((todos) =>
      todos.map((b) => {
        const texto = document.createRange()
        texto.selectNodeContents(b)
        return { alto: Math.round(b.getBoundingClientRect().height), renglones: new Set([...texto.getClientRects()].map((r) => Math.round(r.top))).size }
      }),
    )
    expect(botones).toHaveLength(2)
    expect(Math.max(...botones.map((b) => b.renglones)), 'uno no cabe en un renglón').toBeGreaterThan(1)
    expect(new Set(botones.map((b) => b.alto)).size, JSON.stringify(botones)).toBe(1)
  })

  test('con el renglón «Faltan 3 datos», los botones siguen centrados en la barra donde ese renglón no sale', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR)
    await irA(page, 'nueva')
    // Hoy no lo lleva ninguna pantalla: se pone donde irá. En el computador lo que falta se ve entero, a un lado.
    const { renglon, arriba, abajo } = await page.locator('.acciones-formulario').evaluate((barra) => {
      const falta = document.createElement('button')
      falta.className = 'boton llano que-falta'
      falta.textContent = 'Faltan 3 datos'
      barra.prepend(falta)
      const [caja, guardar] = [barra.getBoundingClientRect(), barra.querySelector('.primario')!.getBoundingClientRect()]
      const linea = Number.parseFloat(getComputedStyle(barra).borderTopWidth)
      return { renglon: falta.getBoundingClientRect().height, arriba: guardar.top - caja.top - linea, abajo: caja.bottom - guardar.bottom }
    })
    expect(renglon).toBe(0)
    expect(Math.abs(arriba - abajo), `${arriba} px por arriba y ${abajo} por abajo`).toBeLessThan(1)
  })

  test('encima del formulario, un botón o una etiqueta sueltos miden lo que su texto: no se estiran de lado a lado', async ({ page }) => {
    await cargarCuatroFuentes(page)
    // Una lleva el formulario en la columna principal (al lado, en el computador, dice lo que hace falta); la otra, suelto.
    for (const destino of ['nueva', { editar: 'obras', id: ID_FUENTES.tratado }] satisfies Destino[]) {
      await irA(page, destino)
      // Hoy no los lleva ninguna pantalla, pero es un descuido fácil: con esa barra, la pantalla es una columna que se llena.
      const anchos = await page.locator('form.formulario').evaluate((formulario) =>
        (['button.boton', 'a.boton.llano', 'span.etiqueta', 'span.num'] as const).map((cual) => {
          const [etiqueta, ...clases] = cual.split('.')
          const pieza = document.createElement(etiqueta!)
          pieza.className = clases.join(' ')
          pieza.textContent = 'Uno'
          formulario.parentElement!.prepend(pieza)
          return { cual, ancho: pieza.getBoundingClientRect().width }
        }),
      )
      expect(anchos.filter((p) => p.ancho > 120), rutaDe(destino)).toEqual([])
    }
  })
})

test('en «Copiar o compartir», el texto que se va a copiar va en su recuadro', async ({ page }) => {
  await crearDocumentada(page)
  await page.locator('.tarjeta').getByRole('button', { name: /^Copiar la cita de / }).click()
  const dialogo = page.getByRole('dialog')
  const texto = dialogo.getByLabel('Texto que se copiará')
  await expect(texto).toBeVisible()
  await expect(texto).toHaveCSS('border-top-width', '1px')
  const margen = await texto.evaluate((e) => Number.parseFloat(getComputedStyle(e).paddingLeft))
  expect(margen).toBeGreaterThanOrEqual(8)
  // Y «Formato» se lee como lo que es: el nombre de lo que se elige debajo.
  await expect(dialogo.getByText('Formato', { exact: true })).toHaveCSS('font-weight', '600')
})

test('los mensajes breves no tapan lo que recibe el foco al ir con el tabulador', async ({ page }) => {
  await simularCompartir(page, { aceptaJson: true })
  await cargarCuatroFuentes(page)
  await irA(page, 'copias')
  await respuestaShare(page, 'fallar')
  await page.getByRole('button', { name: 'Enviar o guardar en Archivos' }).click()
  // El de error no se va solo. Se guarda para ponerlo en cada pantalla: al abrir un formulario la app cierra los que haya,
  // pero puede salir otro con él ya abierto (cambian los datos en otra pestaña, acaba una importación…).
  const aviso = await page.locator('.avisos > .aviso-error').elementHandle()
  // Con 420 px de alto se queda un teléfono con el teclado abierto.
  for (const pantalla of [TELEFONO, { width: 390, height: 420 }]) {
    await page.setViewportSize(pantalla)
    for (const [destino, titulo] of [[{ termino: SLUG_FUENTES }, 'palabra ficticia'], ['nueva', 'Añadir definición']] satisfies [Destino, string][]) {
      const donde = `${rutaDe(destino)}, a ${pantalla.width}×${pantalla.height}`
      await irA(page, 'borradores')
      await irA(page, destino)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(titulo)
      await page.evaluate((a) => document.querySelector('.avisos')!.replaceChildren(a!), aviso)
      await page.getByRole('heading', { level: 1 }).focus()
      const paradas: { que: string; tapado: boolean }[] = []
      for (;;) {
        await page.keyboard.press('Tab')
        const parada = await page.evaluate(() => {
          const e = document.activeElement
          if (!e?.closest('#contenido')) return null
          // Al principio y al final de la página no hay más que subir o bajar: ahí hay que cerrarlos.
          const tope = window.scrollY < 1 || window.scrollY + window.innerHeight > document.documentElement.scrollHeight - 1
          const tapado = [...document.querySelectorAll('.avisos > .aviso')].some((aviso) => {
            const [a, b] = [e.getBoundingClientRect(), aviso.getBoundingClientRect()]
            return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
          })
          return { que: `${e.tagName} «${e.textContent!.trim()}»`, tapado: tapado && !tope }
        })
        if (!parada) break
        paradas.push(parada)
      }
      expect(paradas.length, donde).toBeGreaterThan(9)
      expect(paradas.filter((p) => p.tapado), donde).toEqual([])
      // Y seguía ahí.
      await expect(page.locator('.avisos > .aviso-error'), donde).toBeInViewport()
    }
  }
})

test.describe('Los avisos que se quedan arriba', () => {
  test.use({ timezoneId: 'UTC' })

  test('el recordatorio de copia lleva sus dos botones en el mismo renglón', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-03-02T10:00:00Z') })
    await crearDocumentada(page)
    await page.clock.setSystemTime(new Date('2026-03-20T10:00:00Z'))
    await irA(page, 'borradores')
    const aviso = page.locator('.aviso-recordatorio')
    const [copiar, despues] = [aviso.getByRole('button', { name: 'Hacer una copia' }), aviso.getByRole('button', { name: 'Ahora no' })]
    for (const pantalla of [TELEFONO, COMPUTADOR]) {
      await page.setViewportSize(pantalla)
      await expect(despues).toBeVisible()
      const [a, b] = [(await copiar.boundingBox())!, (await despues.boundingBox())!]
      expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)), `a ${pantalla.width} px`).toBeLessThan(2)
    }
  })
})

test('el número de un lugar baja entero al renglón siguiente, y solo se parte si ni así cabe', async ({ page }) => {
  await cargarCuatroFuentes(page)
  await page.setViewportSize({ width: 320, height: 568 })
  await irA(page, { termino: SLUG_FUENTES })
  // Las pantallas de hoy no lo llevan todavía: se pone donde irá, en la referencia de una tarjeta.
  const medidas = await page.locator('.tarjeta .referencia').first().evaluate((referencia) =>
    ['n.º 12', 'párrafo ficticio 5', 'parte ficticia, cuestión inventada 104, artículo 2, respuesta de prueba'].map((lugar) => {
      const numero = document.createElement('span')
      numero.className = 'num'
      numero.textContent = lugar
      referencia.replaceChildren('Tratado Inventado de Prueba, ', numero)
      const [caja, tarjeta] = [numero.getBoundingClientRect(), referencia.closest('.tarjeta')!.getBoundingClientRect()]
      const renglones = Math.round(caja.height / Number.parseFloat(getComputedStyle(numero).lineHeight))
      return { lugar, renglones, cabe: caja.right <= tarjeta.right }
    }),
  )
  expect(medidas.map((m) => m.cabe), JSON.stringify(medidas)).toEqual([true, true, true])
  expect(medidas.map((m) => m.renglones > 1)).toEqual([false, false, true])
})

test('si el glosario no se puede abrir, lo que lo dice lleva su margen a los dos lados y no pasa de un ancho cómodo de leer', async ({ page }) => {
  // El navegador no deja usar su almacenamiento: no hay navegación ni ninguna otra pantalla.
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('fallo ficticio', 'UnknownError')
    }
  })
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No se pudo abrir el glosario')
  for (const width of [320, 390, 820, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    const texto = (await page.locator('.error-inicio p').first().boundingBox())!
    expect(texto.x, `margen de la izquierda a ${width} px`).toBeGreaterThanOrEqual(16)
    expect(width - texto.x - texto.width, `margen de la derecha a ${width} px`).toBeGreaterThanOrEqual(16)
    expect(texto.width, `ancho del texto a ${width} px`).toBeLessThanOrEqual(44 * 16)
  }
})

test('en el índice, los datos de un término no estrujan su nombre, y con la letra más grande van debajo, en línea con él', async ({ page }) => {
  await cargarCuatroFuentes(page)
  await page.setViewportSize({ width: 320, height: 568 })
  await irA(page, 'glosario')
  const fila = page.locator('.lista-terminos > li').first()
  const parte = await fila.evaluate((f) => {
    const cuenta = f.querySelector('.datos > span > span')!
    const antes = cuenta.textContent
    cuenta.textContent = '12 definiciones y 3 borradores de prueba'
    const ancho = f.querySelector('.termino-nombre')!.getBoundingClientRect().width / f.getBoundingClientRect().width
    cuenta.textContent = antes
    return ancho
  })
  expect(parte).toBeGreaterThan(0.4)

  await page.evaluate(() => (document.documentElement.dataset.letra = 'muy-grande'))
  const { nombre, datos, renglones } = await fila.evaluate((f) => {
    const letras = (e: Element) => {
      const r = document.createRange()
      r.selectNodeContents(e)
      return r
    }
    const caja = (e: Element) => {
      const { left, top } = letras(e).getBoundingClientRect()
      return { left, top }
    }
    return {
      nombre: caja(f.querySelector('.termino-nombre')!),
      datos: caja(f.querySelector('.datos')!),
      renglones: [...f.querySelectorAll('.datos > span > span')].map((e) => letras(e).getClientRects().length),
    }
  })
  expect(datos.top).toBeGreaterThan(nombre.top)
  expect(Math.abs(datos.left - nombre.left)).toBeLessThan(2)
  expect(renglones).toEqual([1, 1])
})

test('una palabra larguísima se parte: no se sale de ninguna pantalla donde salga', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const LARGA = 'palabralarguisimaeinventadaquenocabeenunrenglon'
  await importarFusionando(page, copiaConTerminos([LARGA]))
  await irA(page, { termino: LARGA })
  const autor = (await page.locator('dl.fuente a').first().getAttribute('href'))!
  for (const donde of ['glosario', { termino: LARGA }, { enlace: autor }, 'inicio'] satisfies Destino[]) {
    await irA(page, donde)
    if (donde === 'inicio') await page.getByLabel('Buscar').fill('palabralarguisima')
    await expect(page.locator('h1, .termino, .tarjeta-termino, .resultado-termino').filter({ hasText: LARGA, visible: true }).first()).toBeVisible()
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(sobra, JSON.stringify(donde)).toBe(0)
  }
})

test.describe('Piezas que todavía no lleva ninguna pantalla, a cualquier ancho de teléfono', () => {
  /** De uno en uno: un tope mal puesto puede fallar en un solo píxel (pasó a 375, lo que mide un iPhone pequeño). */
  const ANCHOS = Array.from({ length: 111 }, (_, i) => 320 + i)

  /** Mira la pieza, ya puesta en la pantalla, a cada ancho, y devuelve los anchos donde no está bien. */
  const enCadaAncho = async <T>(page: Page, mirar: () => T, bien: (visto: T) => boolean) => {
    const mal: { ancho: number; visto: T }[] = []
    for (const width of ANCHOS) {
      await page.setViewportSize({ width, height: 700 })
      const visto = await page.evaluate(mirar)
      if (!bien(visto)) mal.push({ ancho: width, visto })
    }
    return mal
  }

  test('el pie de una tarjeta cabe en un renglón a cualquier ancho, con «···» al final', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    await page.locator('.tarjeta').first().evaluate((tarjeta) => {
      const pie = document.createElement('footer')
      for (const texto of ['Copiar', 'Compartir', 'Comparar']) {
        const boton = document.createElement('button')
        boton.className = 'boton llano'
        const dibujo = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        dibujo.setAttribute('class', 'i s')
        boton.append(dibujo, texto)
        pie.append(boton)
      }
      const mas = document.createElement('button')
      mas.className = 'solo-icono'
      pie.append(mas)
      tarjeta.querySelector('footer')!.replaceWith(pie)
    })
    const renglones = () => {
      const centros = [...document.querySelector('.tarjeta > footer')!.children].map((b) => {
        const { top, bottom } = b.getBoundingClientRect()
        return Math.round((top + bottom) / 2)
      })
      return new Set(centros).size
    }
    expect(await enCadaAncho(page, renglones, (n) => n === 1)).toEqual([])
  })

  test('en la cabeza de un capítulo, las dos barras de avance van a la misma altura', async ({ page }) => {
    await irA(page, 'borradores')
    await page.locator('#contenido > section').evaluate((pantalla) => {
      const cabeza = document.createElement('div')
      cabeza.className = 'cabeza'
      const medidas = document.createElement('dl')
      medidas.className = 'medidas'
      for (const [nombre, cifras] of [['Con definiciones', '12 de 40'], ['Revisión terminada', '5 de 40']]) {
        const medida = document.createElement('div')
        const [dt, dd] = [document.createElement('dt'), document.createElement('dd')]
        dt.textContent = nombre!
        dd.textContent = cifras!
        const barra = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        barra.setAttribute('class', 'medidor')
        medida.append(dt, dd, barra)
        medidas.append(medida)
      }
      cabeza.append(medidas)
      pantalla.replaceChildren(cabeza)
    })
    const alturas = () => [...document.querySelectorAll('.medidas .medidor')].map((b) => Math.round(b.getBoundingClientRect().top))
    expect(await enCadaAncho(page, alturas, ([a, b]) => a === b)).toEqual([])
  })
})

test('el botón que cierra un capítulo va de lado a lado en un teléfono y mide lo que su texto en el computador', async ({ page }) => {
  await irA(page, 'borradores')
  await page.locator('#contenido > section').evaluate((pantalla) => {
    const fin = document.createElement('div')
    fin.className = 'fin'
    const boton = document.createElement('button')
    boton.className = 'boton ancho'
    boton.textContent = 'Marcar capítulo como terminado'
    fin.append(boton)
    pantalla.replaceChildren(fin)
  })
  const anchos: number[] = []
  for (const pantalla of [TELEFONO, COMPUTADOR]) {
    await page.setViewportSize(pantalla)
    anchos.push((await page.locator('.fin > .boton').boundingBox())!.width)
  }
  expect(anchos[0]).toBeGreaterThan(350)
  expect(anchos[1]).toBeLessThan(300)
})

test('en la lista de al lado de la ficha, los términos van en línea con las letras, también en una tableta tumbada', async ({ page }) => {
  await cargarCuatroFuentes(page)
  await irA(page, { termino: SLUG_FUENTES })
  for (const { width, letra } of [{ width: 1024, letra: '' }, { width: 1280, letra: '' }, { width: 1280, letra: 'muy-grande' }]) {
    await page.setViewportSize({ width, height: 768 })
    await page.evaluate((l) => (document.documentElement.dataset.letra = l), letra)
    const [rotulo, nombre] = await page.locator('.lista-lado').evaluate((lado) =>
      [lado.querySelector('h2')!, lado.querySelector('.termino-nombre')!].map((e) => {
        const letras = document.createRange()
        letras.selectNodeContents(e)
        return letras.getBoundingClientRect().left
      }),
    )
    expect(Math.abs(nombre! - rotulo!), `a ${width} px${letra ? `, letra ${letra}` : ''}`).toBeLessThan(1.5)
  }
})

test('el pie de una tarjeta empieza donde el texto de encima', async ({ page }) => {
  await cargarCuatroFuentes(page)
  await irA(page, { termino: SLUG_FUENTES })
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const [referencia, primero] = await page.locator('.tarjeta').first().evaluate((tarjeta) =>
      [tarjeta.querySelector('.referencia')!, tarjeta.querySelector('footer > .boton')!].map((e) => {
        // Con un dibujo delante, empieza donde su tinta: su cuadro (de 24 × 24) tiene algo de aire, y su trazo, grosor.
        const dibujo = e.querySelector('svg')
        if (dibujo?.getClientRects().length) {
          const grosor = (Number.parseFloat(getComputedStyle(dibujo).strokeWidth) * dibujo.getBoundingClientRect().width) / 24
          return Math.min(...[...dibujo.children].map((trazo) => trazo.getBoundingClientRect().left)) - grosor / 2
        }
        const letras = document.createRange()
        letras.selectNodeContents(e)
        return letras.getBoundingClientRect().left
      }),
    )
    expect(Math.abs(primero! - referencia!), `a ${width} px`).toBeLessThan(1)
  }
})

/** Cuántos elementos vuelve a vestir el navegador tras un cambio. Es una cuenta, no un tiempo: no depende de la máquina. */
async function vestidos(page: Page, cambio: () => void): Promise<number> {
  const cdp = await page.context().newCDPSession(page)
  const sucesos: { name: string; args: { elementCount?: number } }[] = []
  cdp.on('Tracing.dataCollected', ({ value }) => sucesos.push(...(value as unknown as typeof sucesos)))
  await page.evaluate(() => document.body.offsetHeight) // lo que hubiera pendiente, antes de empezar a contar
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', categories: 'devtools.timeline' })
  await page.evaluate(cambio)
  const fin = new Promise((listo) => cdp.once('Tracing.tracingComplete', listo))
  await cdp.send('Tracing.end')
  await fin
  await cdp.detach()
  // El del cambio está entero: acaba antes de dejar de grabar. Si algo se mueve en la pantalla (un mensaje breve que se va),
  // de vez en cuando se deja de grabar a mitad de otro, de después: ese llega sin su cuenta.
  const veces = sucesos.flatMap((s) => (s.name === 'UpdateLayoutTree' && s.args.elementCount !== undefined ? [s.args.elementCount] : []))
  expect(veces.length).toBeGreaterThan(0)
  return veces.reduce((n, cuantos) => n + cuantos, 0)
}

test('con el glosario entero a la vista, un mensaje breve o una fila nueva no obligan a repasar toda la página', async ({ page }) => {
  await importarFusionando(page, copiaConTerminos(Array.from({ length: 400 }, (_, i) => `palabra inventada ${i}`)))
  await irA(page, 'glosario')
  await listaEntera(page)
  await expect(page.locator('.lista-terminos > li')).toHaveCount(400)
  await page.evaluate(() => document.querySelector('.avisos')!.replaceChildren())

  // Con reglas del tipo «…:has(x) > span», el navegador tiene que mirar otra vez todos los «span» de la página.
  expect(
    await vestidos(page, () => {
      const aviso = document.createElement('div')
      aviso.className = 'aviso'
      document.querySelector('.avisos')!.append(aviso)
      void document.body.offsetHeight
    }),
    'al sacar un mensaje',
  ).toBeLessThan(50)
  expect(
    await vestidos(page, () => {
      const lista = document.querySelector('.lista-terminos')!
      lista.append(lista.lastElementChild!.cloneNode(true))
      void document.body.offsetHeight
    }),
    'al añadir una fila',
  ).toBeLessThan(50)
})

test('con el glosario entero a la vista, que la pantalla cambie de clase tampoco obliga a repasar lo que tiene dentro', async ({ page }) => {
  await importarFusionando(page, copiaConTerminos(Array.from({ length: 400 }, (_, i) => `palabra inventada ${i}`)))
  await irA(page, 'glosario')
  await listaEntera(page)
  await expect(page.locator('.lista-terminos > li')).toHaveCount(400)

  // Es lo que pasa al abrir una ficha al lado de la lista, y al cerrarla: la pantalla lleva una clase más, o una menos. Con
  // una regla que pregunte por el atributo «class» entero («div:not([class]) > *»), cualquier clase que cambie, la que sea,
  // hace que el navegador vuelva a vestir todo lo de dentro: aquí, los 400 renglones.
  expect(
    await vestidos(page, () => {
      document.querySelector('.vista-glosario')!.classList.add('con-ficha')
      void document.body.offsetHeight
    }),
    'al poner la ficha al lado',
  ).toBeLessThan(50)
  expect(
    await vestidos(page, () => {
      document.querySelector('.vista-glosario')!.classList.remove('con-ficha')
      void document.body.offsetHeight
    }),
    'al quitarla',
  ).toBeLessThan(50)
})

test('lo que se despliega y el nombre de un término cambian al pasar el ratón, como todo lo que se pulsa', async ({ page }) => {
  await page.setViewportSize(COMPUTADOR)
  await importarFusionando(page, copiaConTerminos(['palabra ficticia'], [], ['vocablo sin definir']))
  const cambia = async (que: Locator) => {
    const como = () =>
      que.evaluate((e) => {
        const { backgroundColor, textDecorationLine } = getComputedStyle(e)
        return { backgroundColor, textDecorationLine }
      })
    await page.mouse.move(0, 0)
    const antes = await como()
    await que.hover()
    await expect.poll(como).not.toEqual(antes)
  }
  await irA(page, { termino: 'palabra-ficticia' })
  await cambia(page.locator('.tarjeta summary'))
  await irA(page, 'nueva')
  await cambia(page.locator('[data-seccion="mas"] > summary'))
  await irA(page, 'borradores')
  await cambia(page.getByRole('link', { name: 'vocablo sin definir', exact: true }))
  // El aviso de instalar, en su palabra: entero, serían tres renglones subrayados.
  await cambia(page.getByText('Más motivos', { exact: true }))
})

test('un renglón que se despliega se pulsa de un borde al otro, como los que llevan a otro sitio', async ({ page }) => {
  await irA(page, 'instalar')
  const renglon = page.locator('.vista-instalar .lista > li').nth(1)
  const { width, height } = (await renglon.boundingBox())!
  for (const [x, abierto] of [[2, true], [width - 3, false]] as const) {
    await renglon.click({ position: { x, y: Math.min(height, 60) / 2 } })
    await expect(renglon.locator('details[open]')).toHaveCount(abierto ? 1 : 0)
  }
})

test('un botón sin borde que no cabe al lado baja, y su texto queda en línea con lo de encima', async ({ page }) => {
  await importarFusionando(page, textoCopiaV1())
  await page.getByRole('button', { name: 'Plegar aviso' }).click()
  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => (document.documentElement.dataset.letra = 'muy-grande'))
  /** De los que empiezan un renglón sin ser los primeros de su fila: cuánto se separa su texto de donde empieza la fila. */
  const bajados = () =>
    page.locator(':is(.fila-botones, .acciones, .cuanto-hay, .plegado) > .boton.llano:not(:first-child)').evaluateAll((todos) =>
      todos.flatMap((b) => {
        if (b.getBoundingClientRect().top < b.previousElementSibling!.getBoundingClientRect().bottom) return []
        const texto = document.createRange()
        texto.selectNodeContents(b)
        const fila = b.parentElement!
        return [Math.round(texto.getBoundingClientRect().left - fila.getBoundingClientRect().left - parseFloat(getComputedStyle(fila).paddingLeft))]
      }),
    )
  const noEsta = 'algo-que-no-existe'
  // Al editar una definición, su obra lleva dos: «Editar los datos del documento» y «Es otro con el mismo título».
  const conSuObra = copiaV1().datos.definiciones.find((d) => d.obraId && !d.borradoEn)!.id
  for (const destino of [{ definicion: conSuObra }, 'papelera', { termino: noEsta }, { autor: noEsta }, { definicion: noEsta }, { editar: 'obras', id: noEsta }] satisfies Destino[]) {
    await irA(page, destino)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    const separados = await bajados()
    // Uno es el del aviso de instalar, que está en todas.
    expect(separados.length, `alguno baja en ${rutaDe(destino)}`).toBeGreaterThan(1)
    // (Un píxel es su borde, que no se ve.)
    expect(separados.filter((d) => Math.abs(d) > 1), rutaDe(destino)).toEqual([])
  }
})

test('si el texto de un botón sin borde no cabe en un renglón, todos sus renglones empiezan en el mismo sitio', async ({ page }) => {
  const copia = copiaV1()
  const autor = copia.datos.autores.find((a) => a.nombre === 'Organización Ficticia')!
  autor.nombre = 'Organización Ficticia de Prueba con un Nombre que no Cabe en un Renglón'
  await importarFusionando(page, JSON.stringify(copia))
  await page.setViewportSize({ width: 320, height: 568 })
  await irA(page, { termino: 'palabra-ficticia', autor: autor.id })
  const suPagina = page.getByRole('link', { name: `Ver la página de ${autor.nombre}` })
  await expect(suPagina).toBeVisible()
  const empiezan = await suPagina.evaluate((a) => {
    const texto = document.createRange()
    texto.selectNodeContents(a.firstChild!)
    return [...texto.getClientRects()].map((r) => Math.round(r.left))
  })
  expect(empiezan.length).toBeGreaterThan(1)
  expect(new Set(empiezan).size, empiezan.join(', ')).toBe(1)
})

test('en la ficha, si «Añadir» no cabe al lado de cuántas definiciones hay, nada se pega al borde de su recuadro', async ({ page }) => {
  await cargarCuatroFuentes(page)
  await page.setViewportSize({ width: 340, height: 700 })
  for (const letra of ['grande', 'muy-grande']) {
    await page.evaluate((l) => (document.documentElement.dataset.letra = l), letra)
    await irA(page, { termino: SLUG_FUENTES })
    const fila = page.locator('.dos-datos > li').first()
    await expect(fila.getByRole('link', { name: 'Añadir definición' })).toBeVisible()
    const { arriba, abajo, baja } = await fila.evaluate((li) => {
      const [caja, texto, boton] = [li, li.querySelector('p')!, li.querySelector('a')!].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect]
      return { arriba: texto.top - caja.top, abajo: caja.bottom - boton.bottom, baja: boton.top >= texto.bottom - 1 }
    })
    expect(baja, `con la letra ${letra}, baja`).toBe(true)
    expect(Math.min(arriba, abajo), `con la letra ${letra}`).toBeGreaterThan(5)
  }
})

test('lo que aún no cuenta nada no echa la cita hacia abajo: los dos datos caben en un renglón de la lista y en un recuadro corto de la ficha', async ({ page }) => {
  await cargarCuatroFuentes(page)
  const alto = (algo: Locator) => algo.evaluate((e) => e.getBoundingClientRect().height)
  // En el más estrecho, en la lista: el nombre y un renglón.
  await page.setViewportSize({ width: 320, height: 568 })
  await irA(page, 'glosario')
  const [uno, otro] = await page.locator('.lista-terminos .datos > span').evaluateAll((dos) => dos.map((d) => d.getBoundingClientRect().top))
  expect(uno).toBe(otro)
  expect(await alto(page.locator('.lista-terminos .termino'))).toBeLessThan(70)
  // En la ficha, el que no cuenta nada va en gris y sin renglón propio; y «Ver fuente completa» ocupa lo que se toca, y nada más.
  await irA(page, { termino: SLUG_FUENTES })
  expect(await alto(page.locator('.dos-datos'))).toBeLessThan(80)
  const tarjeta = page.locator('.tarjeta').first()
  const deMas = await tarjeta.evaluate((t) => t.querySelector('footer')!.getBoundingClientRect().top - t.querySelector('.marcas')!.getBoundingClientRect().bottom)
  expect(deMas).toBeGreaterThanOrEqual(44)
  expect(deMas).toBeLessThan(46)
})

test('una casilla y su texto empiezan a la misma altura, aunque el texto ocupe más de un renglón', async ({ page }) => {
  const medir = (raiz: Locator) =>
    raiz.locator('.casilla > label, .opcion > label').evaluateAll((etiquetas) =>
      etiquetas.map((l) => {
        const dibujo = l.querySelector('input')!.getBoundingClientRect()
        // Renglón a renglón, solo las letras: las cajas que las envuelven no cuentan.
        const renglones: DOMRect[] = []
        const textos = document.createTreeWalker(l, NodeFilter.SHOW_TEXT)
        while (textos.nextNode()) {
          const trozo = document.createRange()
          trozo.selectNodeContents(textos.currentNode)
          renglones.push(...[...trozo.getClientRects()].filter((r) => r.width > 1))
        }
        const primero = renglones[0]!
        return {
          texto: l.textContent!.trim(),
          renglones: new Set(renglones.map((r) => Math.round(r.top))).size,
          diferencia: Math.abs((dibujo.top + dibujo.bottom) / 2 - (primero.top + primero.bottom) / 2),
          alto: l.getBoundingClientRect().height,
        }
      }),
    )
  const comprobar = (medidas: Awaited<ReturnType<typeof medir>>, algunaLarga = true) => {
    expect(medidas.some((m) => m.renglones > 1), 'alguna ocupa más de un renglón').toBe(algunaLarga)
    expect(medidas.filter((m) => m.diferencia > 1.5)).toEqual([])
    expect(medidas.filter((m) => m.alto < 43.9)).toEqual([])
  }
  await cargarCuatroFuentes(page)
  // En un teléfono no caben en un renglón ni algún tipo de autor ni una edición, con su traductor, su editorial y su año.
  await page.setViewportSize({ width: 390, height: 844 })
  await irA(page, { editar: 'autores', id: ID_FUENTES.medieval })
  await expect(page.getByRole('group', { name: 'Tipos (puedes marcar varios)' })).toBeVisible()
  comprobar(await medir(page.locator('form')))
  await irA(page, { definicion: ID_FUENTES.defRegla })
  await expect(campo(page, 'edicion')).toBeVisible()
  comprobar(await medir(campo(page, 'edicion')))

  // Los formatos de una cita son cortos, y llevan su ayuda debajo.
  await page.setViewportSize({ width: 768, height: 1024 })
  await irA(page, { termino: SLUG_FUENTES })
  await page.locator('.tarjeta').first().getByRole('button', { name: /^Copiar la cita de / }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  comprobar(await medir(page.getByRole('dialog')), false)
})

test('lo que se aclara entre paréntesis al final del nombre de un campo va en gris y sin negrita, también en el de un grupo', async ({ page }) => {
  await cargarCuatroFuentes(page)
  /** Todos los nombres de campos y de grupos que acaban en un paréntesis, y cómo se ve lo de dentro. */
  const parentesis = () =>
    page.locator('form :is(label, legend)').evaluateAll((todos) =>
      todos
        .filter((e) => /\S \([^()]+\)$/.test(e.textContent!.trim()) && !e.querySelector('input'))
        .map((e) => {
          const ultimo = e.lastElementChild ?? e
          const { color, fontWeight } = getComputedStyle(ultimo)
          return { nombre: e.textContent!.trim(), solo: /^ ?\([^()]+\)$/.test(ultimo.textContent!), como: `${color}, ${fontWeight}` }
        }),
    )
  const vistos: Awaited<ReturnType<typeof parentesis>> = []
  const formularios: Destino[] = [
    { definicion: ID_FUENTES.defRegla },
    { editar: 'terminos', id: ID_FUENTES.termino },
    { editar: 'autores', id: ID_FUENTES.medieval },
    { editar: 'obras', id: ID_FUENTES.tratado },
    { editar: 'ediciones', id: ID_FUENTES.edicionRegla },
  ]
  for (const destino of formularios) {
    await irA(page, destino)
    await expect(page.locator('form')).toBeVisible()
    vistos.push(...(await parentesis()))
  }
  // Los datos de una obra y de un autor nuevos salen al escribir unos que no están.
  await rellenarDefinicion(page, { termino: 'palabra inventada', obra: 'Obra inventada que no está', autor: 'Autor Ficticio que no está' })
  vistos.push(...(await parentesis()))

  expect(vistos.map((v) => v.nombre)).toEqual(expect.arrayContaining(['Tipos (puedes marcar varios)', 'Fecha propia de esta cita (opcional)', 'Término (obligatorio)']))
  expect(vistos.filter((v) => !v.solo), 'el paréntesis va aparte').toEqual([])
  expect([...new Set(vistos.map((v) => v.como))], 'todos iguales').toHaveLength(1)
})

test('en una fecha, cada «a. C.» va al lado de su año, también en un teléfono', async ({ page }) => {
  await cargarCuatroFuentes(page)
  await irA(page, { editar: 'obras', id: ID_FUENTES.tratado })
  const fecha = page.getByRole('group', { name: 'Fecha del texto' })
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    for (const precision of ['dia', 'mes', 'anio', 'intervalo', 'antes', 'siglo']) {
      await fecha.getByLabel('Precisión').selectOption(precision)
      const alLado = await fecha.getByRole('checkbox', { name: 'a. C.' }).evaluateAll((casillas) =>
        casillas.map((c) => {
          const antes = [...c.closest('fieldset')!.querySelectorAll('input.corto')].filter((n) => n.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)
          const [a, b] = [antes.at(-1)!.getBoundingClientRect(), c.getBoundingClientRect()]
          return b.left > a.right && b.top > a.top && b.bottom < a.bottom
        }),
      )
      expect(alLado, `${precision}, a ${width} px`).toEqual(precision === 'intervalo' ? [true, true] : [true])
    }
  }
})

test.describe('Todas las pantallas, con datos y con todo desplegado', () => {
  /** Las de la copia congelada de la versión 1: nombres largos, varios autores, borradores y papelera. Todo es ficticio. */
  const { autores, obras, ediciones, definiciones, terminos } = copiaV1().datos
  /** Y lo que la versión 1 no podía tener: una definición en dos términos, con dos preferidas en uno; y de todo en la papelera, pero en uso. */
  const [VARIOS, USADO] = [dosPreferidas(), todoEnUso()]
  const vivas = (filas: FilaV1[]) => filas.filter((f) => !f.borradoEn)
  const idDe = (filas: FilaV1[]) => vivas(filas)[0]!.id
  const PANTALLAS: Destino[] = [
    'inicio',
    'biblia',
    'glosario',
    'glosarioConLosQueFaltan',
    { termino: 'palabra-ficticia' },
    // Con las etiquetas de los autores y, al final, el enlace a la página del elegido.
    { termino: 'palabra-ficticia', autor: autores.find((a) => a.nombre === 'Organización Ficticia')!.id },
    { termino: 'termino-solo-con-borradores-ficticio' },
    { termino: 'un-termino-que-no-existe' },
    'nueva',
    { nuevaDe: 'una palabra que no está' },
    { definicion: idDe(definiciones) },
    { editar: 'terminos', id: idDe(terminos) },
    { editar: 'autores', id: idDe(autores) },
    { editar: 'obras', id: idDe(obras) },
    { editar: 'ediciones', id: idDe(ediciones) },
    { termino: VARIOS.lago },
    { definicion: VARIOS.compartida },
    { termino: USADO.termino },
    { editar: 'terminos', id: USADO.termino },
    { editar: 'autores', id: USADO.autor },
    { editar: 'obras', id: USADO.obra },
    { editar: 'ediciones', id: USADO.edicion },
    'localizar',
    'mas',
    'borradores',
    'papelera',
    'copias',
    'ajustes',
    'instalar',
  ]

  /** La página de cada autor: se llega desde el buscador, que los da todos (en su nombre todos dicen que son ficticios). */
  const paginasDeAutores = async (page: Page): Promise<Destino[]> => {
    await irA(page, 'glosario')
    await page.getByRole('searchbox').fill('fictici')
    const enlaces = page.locator('.resultado-autor > a')
    await expect(enlaces).toHaveCount(vivas(autores).length + vivos(VARIOS.a.e, 'autores').length + vivos(USADO.a.e, 'autores').length)
    return enlaces.evaluateAll((todos) => todos.map((a) => ({ enlace: a.getAttribute('href')! })))
  }

  /** Pone todos los datos y dice todas las pantallas que hay que mirar. */
  const conTodo = async (page: Page): Promise<Destino[]> => {
    await importarFusionando(page, textoCopiaV1())
    await traer(page, VARIOS)
    await traer(page, USADO)
    return [...PANTALLAS, ...(await paginasDeAutores(page))]
  }

  /**
   * Lo que sobra por la derecha y lo que se toca y mide menos de 44 px. Un enlace dentro de una frase, o entre los datos
   * de una fuente, no cuenta: mide lo que su renglón.
   */
  const mirar = (page: Page) =>
    page.evaluate(() => {
      const pequenos: string[] = []
      for (const e of document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary')) {
        if (!e.checkVisibility({ visibilityProperty: true })) continue
        const texto = (e.textContent || e.getAttribute('aria-label') || '').trim()
        if (getComputedStyle(e).display === 'inline' && (e.parentElement!.textContent!.trim() !== texto || e.closest('dd'))) continue
        // Una casilla, o el botón de elegir un archivo, se toca en toda su etiqueta.
        const zona = (e.matches('[type="checkbox"], [type="radio"], [type="file"]') && (e as HTMLInputElement).labels?.[0]) || e
        const { width, height } = zona.getBoundingClientRect()
        if (width < 43.9 || height < 43.9) pequenos.push(`${e.tagName.toLowerCase()} «${texto}» ${width} × ${height}`)
      }
      return { sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth, pequenos }
    })

  test('los títulos que van fuera de una caja son iguales en todas: del mismo tamaño y a la misma distancia de lo suyo', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR)
    const vistos: Record<string, string[]> = {}
    for (const destino of await conTodo(page)) {
      await irA(page, destino)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const suyos = await page.locator('#contenido h2').evaluateAll((todos) =>
        todos
          // «Ver definiciones de:» no es el título de un trozo de la pantalla: es la etiqueta de la fila que lleva debajo.
          .filter((h2) => h2.checkVisibility() && !h2.closest('.ver-de'))
          .filter((h2) => {
            for (let e = h2.parentElement!; e.id !== 'contenido'; e = e.parentElement!) {
              const { backgroundColor, borderLeftWidth } = getComputedStyle(e)
              if (backgroundColor !== 'rgba(0, 0, 0, 0)' || borderLeftWidth !== '0px') return false
            }
            return true
          })
          .map((h2) => {
            // En un formulario, el título de un tramo es el de su grupo de campos.
            const aire = (h2.closest('legend') ?? h2).nextElementSibling!.getBoundingClientRect().top - h2.getBoundingClientRect().bottom
            return { como: `${getComputedStyle(h2).fontSize}, a ${Math.round(aire)} px`, texto: h2.textContent! }
          }),
      )
      for (const { como, texto } of suyos) (vistos[como] ??= []).push(`${rutaDe(destino)}: ${texto}`)
    }
    expect(Object.keys(vistos), JSON.stringify(vistos, null, 2)).toHaveLength(1)
  })

  for (const { pantalla, letra } of [
    { pantalla: { width: 320, height: 568 }, letra: null },
    { pantalla: { width: 320, height: 568 }, letra: 'muy-grande' },
    { pantalla: COMPUTADOR, letra: null },
  ]) {
    test(`a ${pantalla.width} px${letra ? ' y con la letra más grande' : ''}, nada se sale por los lados y todo se toca bien`, async ({ page }) => {
      await page.setViewportSize(pantalla)
      const todas = await conTodo(page)
      if (letra) await page.evaluate((l) => (document.documentElement.dataset.letra = l), letra)
      for (const destino of todas) {
        await irA(page, destino)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await page.locator('details').evaluateAll((todos) => todos.forEach((d) => ((d as HTMLDetailsElement).open = true)))
        const filtros = page.locator('[data-accion="filtros"][aria-expanded="false"]')
        if (await filtros.count()) await filtros.click()
        expect(await mirar(page), rutaDe(destino)).toEqual({ sobra: 0, pequenos: [] })
      }
    })
  }
})
