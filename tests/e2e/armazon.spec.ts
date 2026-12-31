/** El armazón: la navegación (abajo en el teléfono, a un lado en el computador) y las pantallas a las que lleva. */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { cargarCuatroFuentes, crearDocumentada, descargarCopia, direccionDe, FICTICIA, guardarComoBorrador, irA, rellenarDefinicion, rutaDe, SLUG, type Destino } from './ayudas'
import { ID_FUENTES, SLUG_FUENTES } from './sinteticos'

const TELEFONO = { width: 390, height: 844 }
const COMPUTADOR = { width: 1280, height: 800 }

const nav = (page: Page) => page.getByRole('navigation', { name: 'Principal' })
const enlace = (page: Page, nombre: string) => nav(page).getByRole('link', { name: nombre, exact: true })
const titulo = (page: Page) => page.getByRole('heading', { level: 1 })

/** Lo que está señalado en la navegación, y cómo: «page», justo esa pantalla; «true», más adentro. */
const senalado = (page: Page) =>
  nav(page)
    .locator('a[aria-current]')
    .evaluateAll((todos) => todos.filter((a) => a.checkVisibility()).map((a) => `${a.textContent!.trim()}: ${a.getAttribute('aria-current')}`))

test.describe('La navegación', () => {
  test('en el teléfono, los cinco destinos abajo: cada uno lleva a su pantalla y se señala', async ({ page }) => {
    // Con algo ya en el glosario: vacío, Inicio enseña los «Primeros pasos».
    await crearDocumentada(page)
    await page.setViewportSize(TELEFONO)
    await irA(page, 'inicio')
    await expect(nav(page).getByRole('link')).toHaveText(['Inicio', 'Biblia', 'Glosario', 'Localizar', 'Más'])
    const caja = (await nav(page).boundingBox())!
    expect(caja.y + caja.height).toBe(TELEFONO.height)
    expect(caja.width).toBe(TELEFONO.width)

    for (const [nombre, destino] of [['Biblia', 'biblia'], ['Glosario', 'glosario'], ['Localizar', 'localizar'], ['Más', 'mas'], ['Inicio', 'inicio']] satisfies [string, Destino][]) {
      await enlace(page, nombre).click()
      await expect(page).toHaveURL(direccionDe(destino))
      await expect(titulo(page)).toHaveText(nombre)
      expect(await senalado(page)).toEqual([`${nombre}: page`])
    }
  })

  test('dentro de una sección, sigue señalada; en el computador, a un lado, también se ve lo de «Más»', async ({ page }) => {
    await crearDocumentada(page)
    const casos: [Destino, string[], string[]][] = [
      ['inicio', ['Inicio: page'], ['Inicio: page']],
      [{ termino: SLUG }, ['Glosario: true'], ['Glosario: true']],
      ['nueva', ['Glosario: true'], ['Glosario: true']],
      ['mas', ['Más: page'], ['Más: page']],
      ['copias', ['Más: true'], ['Más: true', 'Copias: page']],
      ['borradores', ['Más: true'], ['Más: true', 'Borradores: page']],
      ['papelera', ['Más: true'], ['Más: true', 'Papelera: page']],
      ['ajustes', ['Más: true'], ['Más: true', 'Ajustes: page']],
      ['instalar', ['Más: true'], ['Más: true', 'Ajustes: true']],
    ]
    for (const [destino, enTelefono, enComputador] of casos) {
      await irA(page, destino)
      await page.setViewportSize(TELEFONO)
      await expect.poll(() => senalado(page)).toEqual(enTelefono)
      await page.setViewportSize(COMPUTADOR)
      await expect.poll(() => senalado(page)).toEqual(enComputador)
    }
    // Está a un lado, de arriba abajo, y la pantalla empieza donde ella acaba.
    const [barra, contenido] = [(await nav(page).boundingBox())!, (await page.locator('#contenido').boundingBox())!]
    expect(barra.height).toBe(COMPUTADOR.height)
    expect(contenido.x).toBe(barra.x + barra.width)
  })

  test('en el computador dice cuántos borradores hay y cuánto hace de la última copia; con el glosario vacío, nada', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR)
    await page.clock.install({ time: new Date('2026-03-10T09:00:00') })
    const pie = nav(page).locator('.nav-pie')
    await irA(page, 'inicio')
    await expect(enlace(page, 'Borradores')).toBeVisible()
    await expect(pie).toHaveText('')

    await rellenarDefinicion(page, { ...FICTICIA, localizacion: '' })
    await guardarComoBorrador(page)
    await expect(enlace(page, 'Borradores 1')).toBeVisible()
    await expect(pie).toHaveText('Aún no has hecho ninguna copia')

    await descargarCopia(page)
    await expect(pie).toHaveText('Última copia: hoy')
    // Con la app abierta de un día para otro: al volver a ella, ya no dice «hoy».
    await page.clock.setSystemTime(new Date('2026-03-19T09:00:00'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(pie).toHaveText('Última copia: hace 9 días')
  })

  test('en el teléfono, la barra de guardar queda encima de la de navegar, sin taparse', async ({ page }) => {
    for (const [pantalla, letra] of [[TELEFONO, ''], [{ width: 320, height: 844 }, 'muy-grande']] as const) {
      await page.setViewportSize(pantalla)
      await irA(page, 'nueva')
      await page.evaluate((l) => (l ? (document.documentElement.dataset.letra = l) : delete document.documentElement.dataset.letra), letra)
      for (const parte of [0.5, 1]) {
        await page.evaluate((p) => window.scrollTo(0, document.documentElement.scrollHeight * p), parte)
        const [guardar, navegar] = [(await page.locator('.acciones-formulario').boundingBox())!, (await nav(page).boundingBox())!]
        expect(guardar.y + guardar.height, `a ${pantalla.width} px`).toBeLessThanOrEqual(navegar.y + 0.5)
      }
      await page.getByRole('button', { name: 'Guardar', exact: true }).click({ trial: true })
      await enlace(page, 'Más').click({ trial: true })
    }
  })
})

test.describe('Lo que hay en cada destino', () => {
  /** Cada fila: su nombre, para qué sirve y cuántos hay. */
  const fila = (page: Page, nombre: string): Locator => page.locator('.vista-mas .enlace-fila').filter({ hasText: nombre })

  test('«Más» lleva a Copias, Borradores (con cuántos hay), Papelera y Ajustes; y desde cada una se vuelve', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await rellenarDefinicion(page, { ...FICTICIA, localizacion: '' })
    await guardarComoBorrador(page)
    await expect(page.locator('.item-borrador')).toHaveCount(1)

    await irA(page, 'mas')
    await expect(page.locator('.vista-mas .enlace-fila')).toHaveCount(4)
    await expect(fila(page, 'Borradores').locator('b')).toHaveText('1')
    // Lo que aún no está en esta versión, tampoco sale.
    await expect(page.locator('.vista-mas')).not.toContainText(/Fuentes|Ayuda/)
    for (const [nombre, destino] of [['Copias', 'copias'], ['Borradores', 'borradores'], ['Papelera', 'papelera'], ['Ajustes', 'ajustes']] satisfies [string, Destino][]) {
      await expect(fila(page, nombre).locator('small')).not.toBeEmpty()
      await fila(page, nombre).click()
      await expect(page).toHaveURL(direccionDe(destino))
      await expect(titulo(page)).toHaveText(nombre)
      await page.locator('.barra').getByRole('link', { name: 'Más' }).click()
      await expect(titulo(page)).toHaveText('Más')
    }
  })

  test('Ajustes dice dónde están ahora las copias', async ({ page }) => {
    await irA(page, 'ajustes')
    await expect(page.locator('.vista-ajustes')).toContainText('Las copias están ahora en Copias.')
    await page.locator('.vista-ajustes').getByRole('link', { name: 'Copias', exact: true }).click()
    await expect(page).toHaveURL(direccionDe('copias'))
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Traer una copia', 'Instantáneas', 'Posibles duplicados', 'En este aparato', 'Conviene saber'])
  })

  test('Localizar y Biblia dicen que todavía no están, y sus botones llevan a algo que ya sirve', async ({ page }) => {
    const AUN_NO = 'Todavía no está en esta versión'
    const salidas: [string, Destino][] = [['Añadir una definición a mano', 'nueva'], ['Ir al Glosario', 'glosario']]
    for (const destino of ['localizar', 'biblia'] satisfies Destino[]) {
      for (const [texto, adonde] of salidas) {
        await irA(page, destino)
        await expect(page.getByRole('heading', { level: 2 })).toHaveText(AUN_NO)
        // Ni un buscador ni nada apagado: lo que se ve, funciona.
        await expect(page.locator('#contenido').locator('input, [disabled], [aria-disabled]')).toHaveCount(0)
        await page.locator('#contenido').getByRole('link', { name: texto }).click()
        await expect(page).toHaveURL(direccionDe(adonde))
        await expect(page.getByText(AUN_NO)).toHaveCount(0)
      }
    }
  })
})

test('en el teléfono, el título está a la misma altura en todas las pantallas que empiezan igual', async ({ page }) => {
  await crearDocumentada(page)
  await page.setViewportSize(TELEFONO)
  const alturas = async (destinos: Destino[]) => {
    const ys: number[] = []
    for (const destino of destinos) {
      await irA(page, destino)
      await expect(page).toHaveURL(direccionDe(destino))
      await expect(titulo(page)).toBeFocused()
      ys.push((await titulo(page).boundingBox())!.y)
    }
    return Math.max(...ys) - Math.min(...ys)
  }
  // Con un aviso encima (el de instalar), que es cuando se separaban.
  await expect(page.locator('.aviso-instalar')).toBeVisible()
  expect(await alturas(['inicio', 'biblia', 'glosario', 'localizar', 'mas', 'nueva']), 'por el título').toBeLessThan(2)
  expect(await alturas([{ termino: SLUG }, 'borradores', 'papelera', 'ajustes', 'instalar']), 'por una barra').toBeLessThan(2)
})

test('en un computador, el título está en el mismo sitio en todas las pantallas que empiezan igual, haya o no un aviso encima', async ({ page }) => {
  await cargarCuatroFuentes(page)
  await page.setViewportSize(COMPUTADOR)
  /** Dónde está el título de cada una; la altura, desde el aviso (que en las más anchas ocupa menos renglones) o desde arriba. */
  const sitios = async (destinos: Destino[]) => {
    const vistos: { x: number; y: number }[] = []
    for (const destino of destinos) {
      await irA(page, destino)
      await expect(page).toHaveURL(direccionDe(destino))
      await expect(titulo(page)).toBeFocused()
      const { x, y } = (await titulo(page).boundingBox())!
      const aviso = await page.locator('.zona-instalar').evaluate((e) => e.getBoundingClientRect().bottom)
      vistos.push({ x: Math.round(x), y: Math.round(y - aviso) })
    }
    return vistos
  }
  const mirar = async (como: string) => {
    const porTitulo = await sitios(['inicio', 'biblia', 'localizar', 'mas', 'copias', 'borradores', 'papelera', 'ajustes', 'instalar', 'nueva'])
    expect(new Set(porTitulo.map(({ x, y }) => `${x}, ${y}`)).size, `${como}, por el título: ${JSON.stringify(porTitulo)}`).toBe(1)
    // Por una barra, a la misma altura (una lleva la lista al lado).
    const porBarra = await sitios([{ termino: SLUG_FUENTES }, { autor: ID_FUENTES.papa }])
    expect(new Set(porBarra.map(({ y }) => y)).size, `${como}, por una barra: ${JSON.stringify(porBarra)}`).toBe(1)
  }
  await expect(page.locator('.aviso-instalar')).toBeVisible()
  await mirar('con el aviso de instalar')
  // Ya instalada (así lo dice Safari), no hay aviso.
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }))
  await page.reload()
  // Con la app ya puesta: antes tampoco hay avisos, y si se cambia de pantalla entonces, el foco no va a su título.
  await expect(titulo(page)).toBeVisible()
  await expect(page.locator('.avisos-fijos > :not(:empty)')).toHaveCount(0)
  await mirar('sin ninguno')
})

test('en una pantalla muy ancha, todo va junto y en el centro, y las barras llegan hasta el borde', async ({ page }) => {
  await crearDocumentada(page)
  for (const pantalla of [{ width: 1920, height: 1080 }, { width: 2560, height: 1440 }]) {
    await page.setViewportSize(pantalla)
    for (const destino of ['inicio', 'copias', 'nueva', { termino: SLUG }] satisfies Destino[]) {
      const donde = `${rutaDe(destino)}, a ${pantalla.width} px`
      await irA(page, destino)
      await expect(titulo(page)).toBeFocused()
      const { izquierda, derecha, deMas, tope } = await page.evaluate(() => {
        const [nav, contenido] = [document.querySelector('.nav')!, document.querySelector('#contenido')!].map((e) => e.getBoundingClientRect())
        const { scrollWidth, clientWidth } = document.documentElement
        return { izquierda: nav!.left, derecha: clientWidth - contenido!.right, deMas: scrollWidth - clientWidth, tope: contenido!.right - nav!.left }
      })
      expect(Math.abs(izquierda - derecha), donde).toBeLessThan(2)
      expect(tope, donde).toBeLessThan(1400)
      expect(deMas, donde).toBe(0)
    }
  }
})

test('en una tableta y en un computador, el aviso de arriba empieza y acaba donde la pantalla que tiene debajo', async ({ page }) => {
  /** Dónde empieza y dónde acaba lo de dentro del aviso, y lo de la pantalla (con su margen quitado). */
  const columnas = () =>
    page.evaluate(() => {
      const dentro = (e: Element) => {
        const { left, right } = e.getBoundingClientRect()
        const { paddingLeft, paddingRight } = getComputedStyle(e)
        return [left + parseFloat(paddingLeft), right - parseFloat(paddingRight)].map(Math.round)
      }
      const h1 = [...document.querySelectorAll('h1')].find((t) => t.checkVisibility())!
      return { aviso: dentro(document.querySelector('.zona-instalar')!), pantalla: dentro(h1.closest('.hoja, #contenido > section')!) }
    })
  const mirar = async (destinos: Destino[]) => {
    for (const { ancho, alto } of [{ ancho: 768, alto: 1024 }, { ancho: 1280, alto: 800 }]) {
      await page.setViewportSize({ width: ancho, height: alto })
      for (const destino of destinos) {
        await irA(page, destino)
        await expect(titulo(page)).toBeFocused()
        const { aviso, pantalla } = await columnas()
        expect(aviso, `${rutaDe(destino)}, a ${ancho} px`).toEqual(pantalla)
      }
    }
  }
  // (Al abrir la app, el foco no va al título: por eso se entra por otra.)
  await irA(page, 'ajustes')
  await expect(titulo(page)).toHaveText('Ajustes')
  await mirar(['inicio', 'glosario', 'biblia', 'localizar', 'mas', 'papelera'])
  await page.setViewportSize(TELEFONO)
  await crearDocumentada(page)
  await mirar(['inicio', 'biblia', 'localizar', 'mas', 'papelera', 'instalar'])
})

test('si ya no está lo que se buscaba, todas las pantallas lo dicen igual y dan por dónde seguir', async ({ page }) => {
  await crearDocumentada(page)
  const contenido = page.locator('#contenido')
  const papelera = contenido.getByRole('link', { name: 'Mirar en la papelera' })
  const id = 'no-esta'
  for (const [destino, que] of [
    [{ termino: id }, 'Ese término'],
    [{ autor: id }, 'Ese autor u organización'],
    [{ definicion: id }, 'Esa definición'],
    [{ editar: 'terminos', id }, 'Ese término'],
    [{ editar: 'autores', id }, 'Ese autor u organización'],
    [{ editar: 'obras', id }, 'Ese documento'],
    [{ editar: 'ediciones', id }, 'Esa edición'],
  ] satisfies [Destino, string][]) {
    await irA(page, destino)
    await expect(titulo(page), rutaDe(destino)).toHaveText('No encontrado')
    await expect(page).toHaveTitle(/^No encontrado/)
    await expect(contenido.getByText(`${que} no existe o está en la papelera.`, { exact: true }), rutaDe(destino)).toBeVisible()
    await expect(papelera).toHaveAttribute('href', rutaDe('papelera'))
    await contenido.getByRole('link', { name: 'Ir al Glosario' }).click()
    await expect(titulo(page)).toHaveText('Glosario')
  }
  // Una dirección que no es de ninguna pantalla (mal copiada, por ejemplo): eso no se busca en la papelera, y la
  // navegación no señala ninguno de sus sitios.
  await irA(page, { enlace: `${rutaDe('copias')}/${id}` })
  await expect(titulo(page)).toHaveText('No encontrado')
  await expect(papelera).toHaveCount(0)
  expect(await senalado(page)).toEqual([])
  await contenido.getByRole('link', { name: 'Ir a Inicio' }).click()
  await expect(titulo(page)).toHaveText('Inicio')
})

test('en un teléfono, lo que ya no está se ve igual sea lo que sea: el título en el mismo sitio y los mismos enlaces', async ({ page }) => {
  await page.setViewportSize(TELEFONO)
  await crearDocumentada(page)
  const id = 'no-esta'
  const comoSeVe = async (destino: Destino) => {
    // Pasando antes por otra pantalla: si no, el «No encontrado» que se mira podría ser todavía el anterior.
    await irA(page, 'mas')
    await expect(titulo(page)).toHaveText('Más')
    await irA(page, destino)
    await expect(titulo(page), rutaDe(destino)).toHaveText('No encontrado')
    return { y: (await titulo(page).boundingBox())!.y, enlaces: await page.locator('#contenido').getByRole('link').allTextContents() }
  }
  const deUnAutor = await comoSeVe({ autor: id })
  expect(deUnAutor.enlaces).toEqual(['Ir al Glosario', 'Mirar en la papelera'])
  for (const destino of [{ termino: id }, { definicion: id }, { editar: 'terminos', id }, { editar: 'obras', id }] satisfies Destino[]) {
    expect(await comoSeVe(destino), rutaDe(destino)).toEqual(deUnAutor)
  }
})

test('si abrir los datos tarda, dice que está en ello; en cuanto se abren, la app', async ({ page, context }) => {
  await crearDocumentada(page)
  // Otra pestaña tiene cogidos los datos: esta los tiene que esperar.
  await page.evaluate(async () => {
    const bd = await new Promise<IDBDatabase>((resolver, fallar) => {
      const peticion = indexedDB.open('glosario-espiritual')
      peticion.onsuccess = () => resolver(peticion.result)
      peticion.onerror = () => fallar(peticion.error!)
    })
    const tx = bd.transaction([...bd.objectStoreNames], 'readwrite')
    const w = window as unknown as { soltar?: boolean }
    const seguir = () => {
      if (!w.soltar) tx.objectStore('terminos').count().onsuccess = seguir
      else bd.close()
    }
    seguir()
  })
  const otra = await context.newPage()
  await otra.goto('./')
  const espera = otra.getByRole('status')
  await expect(espera).toHaveText('Abriendo tu glosario…')
  // Si es un momento no llega a verse, para que no parpadee: sale a los 300 ms.
  expect(await espera.evaluate((el) => el.getAnimations().map((a) => a.effect?.getTiming().delay))).toEqual([300])
  await expect(espera).toHaveCSS('opacity', '1')
  const caja = (await espera.boundingBox())!
  expect(caja.width).toBe(otra.viewportSize()!.width)
  await expect(otra.locator('.nav')).toHaveCount(0)

  await page.evaluate(() => void ((window as unknown as { soltar?: boolean }).soltar = true))
  await expect(titulo(otra)).toHaveText('Inicio')
  await expect(otra.getByText('Abriendo tu glosario…')).toHaveCount(0)
})
