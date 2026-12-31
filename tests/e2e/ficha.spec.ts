/**
 * La ficha de un término: elegir de quién se ven las definiciones, lo que se hace con cada una y llegar a una en concreto.
 * (La lista que va a su lado en un computador se prueba en glosario.spec.ts; volver al mismo sitio, en navegacion.spec.ts.)
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  cargarCuatroFuentes,
  direccionDe,
  enElMenuDe,
  EN_NUEVA_DE_UN_TERMINO,
  EN_UNA_FICHA,
  guardarComoBorrador,
  importarFusionando,
  irA,
  nombresEnLaLista,
  rellenarDefinicion,
  simularCompartir,
} from './ayudas'
import { copiaConMuchasDefiniciones, copiaConMuchosAutores, copiaConTerminos, copiaCuatroFuentesCon, ID_FUENTES, SLUG_FUENTES, TERMINO_FUENTES } from './sinteticos'

const TELEFONO = { width: 390, height: 844 }
/** El más pequeño que se atiende: casi todo queda fuera de la pantalla. */
const PEQUENO = { width: 320, height: 568 }
const COMPUTADOR = { width: 1280, height: 800 }

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const tarjetas = (page: Page) => page.locator('.tarjeta')
const tarjetaDe = (page: Page, definicion: string) => page.locator(`[data-definicion="${definicion}"]`)
const etiquetas = (page: Page) => page.locator('.selector-autor .chip')
const filtros = (page: Page) => page.locator('[data-accion="filtros"]')
const masDe = (tarjeta: Locator) => tarjeta.getByRole('button', { name: /^Más acciones de / })
const caja = async (algo: Locator) => (await algo.boundingBox())!

/** Los nombres de lo que se puede pulsar en las tarjetas, tal como los dice un lector de pantalla. */
const nombresDeLosBotones = (page: Page) =>
  tarjetas(page).locator('button, summary').evaluateAll((botones) => botones.map((b) => b.getAttribute('aria-label') ?? b.textContent ?? ''))

test.describe('De quién se ven las definiciones', () => {
  test('en un teléfono, las etiquetas van en una fila que se desliza, con la elegida a la vista; y al elegir una se ve su cita', async ({ page }) => {
    await cargarCuatroFuentes(page)
    for (const pantalla of [TELEFONO, PEQUENO]) {
      await page.setViewportSize(pantalla)
      await irA(page, 'inicio')
      await irA(page, { termino: SLUG_FUENTES })
      await expect(titulo(page)).toHaveText(TERMINO_FUENTES)
      await expect(etiquetas(page)).toHaveCount(5)
      const alturas = await etiquetas(page).evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().top)))
      expect(new Set(alturas).size, `a ${pantalla.width} px, en un solo renglón`).toBe(1)
      await expect(etiquetas(page).first()).toHaveAttribute('aria-current', 'true')

      // La última no se ve hasta que se desliza la fila (aquí, al ir a pulsarla).
      const ultima = etiquetas(page).last()
      await ultima.click()
      await expect(tarjetas(page)).toHaveCount(1)
      await expect(ultima).toHaveAttribute('aria-current', 'true')
      // Lo primero de la cita, sin nada delante: ni la barra de abajo.
      const loQueSeVeDeLaCita = async () => (await caja(page.getByRole('navigation', { name: 'Principal' }))).y - (await caja(page.locator('.tarjeta .cita'))).y
      expect(await loQueSeVeDeLaCita(), `a ${pantalla.width} px, lo que se ve de la cita`).toBeGreaterThan(80)

      // Al abrir la ficha con ella ya elegida, la fila empieza donde se vea.
      await page.reload()
      await expect(ultima).toHaveAttribute('aria-current', 'true')
      await expect(ultima).toBeInViewport({ ratio: 0.99 })

      // Con los filtros desplegados, que ocupan toda la pantalla (de la cita no se lee nada), al elegir otra baja lo justo para que se vea.
      await filtros(page).click()
      await expect(page.getByLabel('Siglo')).toBeVisible()
      expect(await loQueSeVeDeLaCita()).toBeLessThan(10)
      // Las etiquetas van detrás de los filtros: se baja hasta que se ven, y ni un renglón más.
      await etiquetas(page).nth(1).evaluate((e) => e.scrollIntoView({ block: 'end' }))
      expect(await loQueSeVeDeLaCita()).toBeLessThan(10)
      await etiquetas(page).nth(1).click()
      await expect(etiquetas(page).nth(1)).toHaveAttribute('aria-current', 'true')
      const seVe = await loQueSeVeDeLaCita()
      expect(seVe, `a ${pantalla.width} px, con los filtros desplegados`).toBeGreaterThan(80)
      expect(seVe).toBeLessThan(140)
    }
  })

  test('al pulsar una etiqueta que solo asoma por el borde, la fila se desliza hasta que se lee entera; si ya se veía, no se mueve', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await page.emulateMedia({ reducedMotion: 'reduce' }) // de golpe: así se puede medir en cuanto se elige
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    const deslizada = () => page.locator('.selector-autor').evaluate((fila) => fila.scrollLeft)
    const orillas = (e: Locator) => caja(e).then(({ x, width }) => ({ izquierda: x, derecha: x + width }))

    const entera = etiquetas(page).nth(1)
    expect((await orillas(entera)).derecha).toBeLessThan(TELEFONO.width)
    await entera.click()
    await expect(tarjetas(page)).toHaveCount(1)
    expect(await deslizada()).toBe(0)

    const cortada = etiquetas(page).nth(2)
    const { izquierda, derecha } = await orillas(cortada)
    expect(izquierda).toBeLessThan(TELEFONO.width - 20)
    expect(derecha).toBeGreaterThan(TELEFONO.width)
    // En el trozo que asoma, como con el dedo (click() la traería antes a la vista).
    await page.mouse.click((izquierda + TELEFONO.width) / 2, (await caja(cortada)).y + 20)
    await expect(cortada).toHaveAttribute('aria-current', 'true')
    const despues = await orillas(cortada)
    expect(despues.izquierda).toBeGreaterThanOrEqual(0)
    expect(despues.derecha).toBeLessThanOrEqual(TELEFONO.width)
  })

  test('en un computador, con muchos autores las etiquetas ocupan dos renglones y un botón enseña las demás; la elegida se ve siempre', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR)
    await importarFusionando(page, copiaConMuchosAutores(TERMINO_FUENTES, 16))
    await irA(page, { termino: SLUG_FUENTES })
    const aLaVista = etiquetas(page).filter({ visible: true })
    const renglones = async () => new Set(await aLaVista.evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().top)))).size
    const mas = page.locator('.selector-autor').getByRole('button')
    await expect(mas).toHaveText(/^y \d+ más$/)
    await expect(mas).toHaveAttribute('aria-expanded', 'false')
    expect(await renglones()).toBe(2)
    // Los que no se ven son los que dice.
    const vistas = await aLaVista.count()
    await expect(mas).toHaveText(`y ${17 - vistas} más`)
    await expect(page.locator('.tarjeta .cita').first()).toBeInViewport({ ratio: 1 })

    // Con el teclado: al pedirlas, se sigue por la primera que no se veía.
    await mas.focus()
    await page.keyboard.press('Enter')
    await expect(aLaVista).toHaveCount(17)
    await expect(etiquetas(page).nth(vistas)).toBeFocused()
    expect(await renglones()).toBeGreaterThan(2)
    // Al volver de otra pantalla, como se dejaron.
    await irA(page, 'inicio')
    await page.goBack()
    await expect(aLaVista).toHaveCount(17)
    await expect(mas).toHaveText('Ver menos')
    await expect(mas).toHaveAttribute('aria-expanded', 'true')

    // Se elige una de las del final y se pliegan: esa sigue a la vista.
    const ultimo = page.locator('.selector-autor').getByRole('link', { name: 'Autor Inventado 16' })
    await ultimo.click()
    await expect(tarjetas(page)).toHaveCount(1)
    await mas.click()
    await expect(mas).toBeFocused()
    await expect(mas).toBeInViewport({ ratio: 1 })
    await expect(ultimo).toBeVisible()
    await expect(ultimo).toHaveAttribute('aria-current', 'true')
    expect(await renglones()).toBe(2)
    await page.reload()
    await expect(ultimo).toBeVisible()
    expect(await renglones()).toBe(2)
    await etiquetas(page).first().click()
    await expect(ultimo).toBeHidden()
    expect(await renglones()).toBe(2)

    // Al estrechar la ventana, donde se deslizan, están todas.
    await page.setViewportSize(TELEFONO)
    await expect(mas).toBeHidden()
    await expect(aLaVista).toHaveCount(17)
  })

  test('con el teclado, los filtros que se abren son lo siguiente a su botón; y cuántas quedan se dice encima de ellos', async ({ page }) => {
    await page.setViewportSize(PEQUENO)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    await filtros(page).focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    await expect(page.getByLabel('Orden')).toBeFocused()

    const cuantas = page.locator('.estado-lista')
    const siglo = page.getByLabel('Siglo')
    await expect(cuantas).toHaveText('Sin ningún filtro: 4 definiciones.')
    await siglo.focus()
    const antes = (await caja(siglo)).y
    await siglo.selectOption({ label: 'Siglo XX' })
    await expect(cuantas).toHaveText('Se muestran 2 de 4 definiciones.')
    // Lo que se está tocando no se mueve de su sitio.
    expect(Math.abs((await caja(siglo)).y - antes)).toBeLessThanOrEqual(1)
    await page.getByLabel('Orden').focus()
    await expect(cuantas).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Quitar filtros' })).toBeInViewport({ ratio: 1 })
  })

  test('al poner un filtro, cambiarlo o quitarlo no se mueve lo que se está tocando, tampoco con la letra más grande', async ({ page }) => {
    await cargarCuatroFuentes(page)
    const casos = [[PEQUENO, ''], [PEQUENO, 'muy-grande'], [TELEFONO, 'grande'], [TELEFONO, 'muy-grande'], [COMPUTADOR, '']] as const
    for (const [pantalla, letra] of casos) {
      await page.setViewportSize(pantalla)
      await irA(page, 'inicio')
      await irA(page, { termino: SLUG_FUENTES })
      await page.evaluate((l) => {
        document.documentElement.dataset.letra = l
        // Si crece algo de más arriba, hay navegadores que corren la página para que no se note, y otros que no (y Chrome, según
        // la versión). Aquí, sin esa ayuda: lo que cuenta es que la app no mueva nada.
        document.documentElement.style.overflowAnchor = 'none'
      }, letra)
      await filtros(page).click()
      const siglo = page.getByLabel('Siglo')
      const documento = page.getByLabel('Tipo de documento')
      for (const [campo, opcion, cuantas] of [
        [siglo, 'Siglo XX', 'Se muestran 2 de 4 definiciones.'],
        [siglo, 'Siglo VI', 'Se muestran 1 de 4 definiciones.'],
        [documento, 'Catecismo', 'Se muestran 0 de 4 definiciones.'],
        [siglo, 'Todos', 'Se muestran 1 de 4 definiciones.'],
        [documento, 'Todos', 'Sin ningún filtro: 4 definiciones.'],
      ] as const) {
        await campo.focus()
        const antes = (await caja(campo)).y
        await campo.selectOption({ label: opcion })
        await expect(page.locator('.estado-lista')).toHaveText(cuantas)
        expect(Math.abs((await caja(campo)).y - antes), `a ${pantalla.width} px, letra «${letra}», al elegir «${opcion}»`).toBeLessThanOrEqual(1)
      }
      await filtros(page).click()
    }
  })

  test('en los filtros se lee entero lo que se elige', async ({ page }) => {
    await cargarCuatroFuentes(page)
    for (const pantalla of [TELEFONO, COMPUTADOR]) {
      await page.setViewportSize(pantalla)
      await irA(page, 'inicio')
      await irA(page, { termino: SLUG_FUENTES })
      await filtros(page).click()
      for (const [nombre, opcion] of [['Orden', 'Recientes primero'], ['Clase', 'Definición formal'], ['Siglo', 'Siglo XX'], ['Estado', 'Sin verificar']] as const) {
        const cabe = await page.getByLabel(nombre).evaluate((el, texto) => {
          const estilo = getComputedStyle(el)
          const lienzo = document.createElement('canvas').getContext('2d')!
          lienzo.font = estilo.font
          return el.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight) - lienzo.measureText(texto).width
        }, opcion)
        expect(cabe, `a ${pantalla.width} px, «${opcion}»`).toBeGreaterThanOrEqual(0)
      }
    }
  })

  test('con el teclado, cada etiqueta se ve entera al llegar a ella', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    await filtros(page).focus()
    for (const etiqueta of await etiquetas(page).all()) {
      await page.keyboard.press('Tab')
      await expect(etiqueta).toBeFocused()
      await expect(etiqueta).toBeInViewport({ ratio: 0.99 })
    }
  })

  test('los demás filtros están plegados; se ve cuántos hay puestos aunque se plieguen', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    const siglo = page.getByLabel('Siglo')
    await expect(filtros(page)).toHaveText('Filtros')
    await expect(filtros(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(siglo).toBeHidden()
    await filtros(page).click()
    await expect(filtros(page)).toHaveAttribute('aria-expanded', 'true')
    await siglo.selectOption({ label: 'Siglo XX' })
    await filtros(page).click()
    await expect(siglo).toBeHidden()
    await expect(filtros(page)).toHaveText('Filtros (1)')
    await expect(page.getByText('Se muestran 2 de 4 definiciones.')).toBeVisible()
    await page.getByRole('button', { name: 'Quitar filtros' }).click()
    await expect(tarjetas(page)).toHaveCount(4)
    await expect(filtros(page)).toHaveText('Filtros')
  })
})

test.describe('Lo que se hace con cada definición', () => {
  test('en un teléfono, al desplegar los filtros se baja hasta verlos, con su botón a mano para plegarlos', async ({ page }) => {
    await cargarCuatroFuentes(page)
    for (const [pantalla, ultimo] of [[TELEFONO, 'Estado'], [PEQUENO, 'Tipo de documento']] as const) {
      await page.setViewportSize(pantalla)
      await irA(page, 'inicio')
      await irA(page, { termino: SLUG_FUENTES })
      await filtros(page).click()
      const arriba = await caja(filtros(page))
      const barra = await caja(page.locator('.vista-termino > .barra'))
      expect(arriba.y, `a ${pantalla.width} px, el botón`).toBeGreaterThanOrEqual(barra.y + barra.height)
      const hasta = await caja(page.getByLabel(ultimo))
      const nav = await caja(page.getByRole('navigation', { name: 'Principal' }))
      expect(hasta.y + hasta.height, `a ${pantalla.width} px, hasta «${ultimo}»`).toBeLessThanOrEqual(nav.y)
    }
  })

  test('ningún botón se llama igual que otro: cada uno dice de cuál es', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    await expect(tarjetas(page)).toHaveCount(4)
    const deLaFicha = await nombresDeLosBotones(page)
    expect(deLaFicha).toHaveLength(12)
    expect(new Set(deLaFicha).size).toBe(12)
    expect(deLaFicha).toContain('Copiar la cita de Catecismo Inventado, n. 144')

    // En la página de un autor, con definiciones de varios términos, dice también de cuál.
    await irA(page, 'inicio')
    await page.getByLabel('Buscar').fill('papa ficticio')
    await page.locator('[data-grupo="autores"] a').click()
    await expect(titulo(page)).toHaveText('Papa Ficticio')
    expect(await nombresDeLosBotones(page)).toContain('Copiar la cita de palabra ficticia: Exhortación Inventada, n. 91, 2.º párrafo')
    // Y se ve: encima de la cita, con su enlace.
    await tarjetas(page).getByRole('link', { name: TERMINO_FUENTES }).click()
    await expect(page).toHaveURL(EN_UNA_FICHA)
  })

  test('el menú «···» dice de cuál es y, al cerrarlo, se sigue donde se estaba', async ({ page }) => {
    await page.setViewportSize(PEQUENO)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    const mas = masDe(tarjetaDe(page, ID_FUENTES.defCatecismo))
    const menu = page.getByRole('dialog', { name: 'Catecismo Inventado, n. 144' })
    for (const cerrar of [() => page.keyboard.press('Escape'), () => menu.getByRole('button', { name: 'Cerrar' }).click()]) {
      await mas.click()
      await expect(menu.getByRole('button')).toHaveText(['Editar', 'Marcar como preferida', 'Mandar a la papelera', 'Cerrar'])
      await cerrar()
      await expect(menu).toBeHidden()
      await expect(mas).toBeFocused()
    }
  })

  test('la preferida se marca y se quita desde ahí: sale la primera, y solo hay una', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    const enOrden = () => tarjetas(page).evaluateAll((ts) => ts.map((t) => t.getAttribute('data-definicion')))
    const deSiempre = [ID_FUENTES.defRegla, ID_FUENTES.defTratado, ID_FUENTES.defCatecismo, ID_FUENTES.defExhortacion]
    const marcada = (id: string) => tarjetaDe(page, id).locator('.marcas').getByText('preferida', { exact: true })
    expect(await enOrden()).toEqual(deSiempre)

    await enElMenuDe(tarjetaDe(page, ID_FUENTES.defExhortacion), 'Marcar como preferida')
    await expect(page.locator('.avisos')).toContainText('Es la preferida: sale la primera.')
    await expect(marcada(ID_FUENTES.defExhortacion)).toBeVisible()
    expect((await enOrden())[0]).toBe(ID_FUENTES.defExhortacion)
    await expect(masDe(tarjetaDe(page, ID_FUENTES.defExhortacion))).toBeFocused()

    await enElMenuDe(tarjetaDe(page, ID_FUENTES.defTratado), 'Marcar como preferida')
    await expect(marcada(ID_FUENTES.defTratado)).toBeVisible()
    await expect(marcada(ID_FUENTES.defExhortacion)).toHaveCount(0)

    await enElMenuDe(tarjetaDe(page, ID_FUENTES.defTratado), 'Quitar como preferida')
    await expect(marcada(ID_FUENTES.defTratado)).toHaveCount(0)
    expect(await enOrden()).toEqual(deSiempre)
  })

  test('tras mandar una a la papelera, el mensaje lleva «Deshacer», que la devuelve a su ficha', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    const suya = tarjetaDe(page, ID_FUENTES.defCatecismo)
    await enElMenuDe(suya, 'Mandar a la papelera')
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(tarjetas(page)).toHaveCount(3)
    await expect(suya).toHaveCount(0)
    // Con las mismas palabras que al borrar un término o una obra desde su pantalla (avisos.spec.ts).
    await page.locator('.avisos .aviso', { hasText: 'Enviado a la papelera.' }).getByRole('button', { name: 'Deshacer' }).click()
    await expect(page.locator('.avisos .aviso')).toContainText(['Restaurado.'])
    await expect(suya).toBeVisible()
    await expect(tarjetas(page)).toHaveCount(4)
  })

  test('si es la última de su término, se avisa antes de mandarla a la papelera; el término queda entre los que faltan por definir', async ({ page }) => {
    await importarFusionando(page, copiaConTerminos(['abrigo ficticio', 'brújula ficticia']))
    await irA(page, { termino: 'abrigo-ficticio' })
    const dialogo = page.getByRole('dialog')
    await enElMenuDe(tarjetas(page), 'Mandar a la papelera')
    await expect(dialogo).toContainText('Es la última definición documentada de «abrigo ficticio»: el término quedará entre los que faltan por definir.')
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await expect(tarjetas(page)).toHaveCount(1)

    await enElMenuDe(tarjetas(page), 'Mandar a la papelera')
    await dialogo.getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.getByRole('heading', { name: '«abrigo ficticio» todavía no tiene definiciones' })).toBeVisible()
    await expect(page.locator('.avisos .aviso')).toContainText(['Enviado a la papelera. «abrigo ficticio» ya no tiene definiciones documentadas.'])
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(['brújula ficticia'])
    await irA(page, 'glosarioConLosQueFaltan')
    await expect(nombresEnLaLista(page)).toHaveText(['abrigo ficticio', 'brújula ficticia'])
  })

  test('si es la última y aún le queda algún borrador, el mensaje lo dice: no está «sin definir»', async ({ page }) => {
    await importarFusionando(page, copiaConMuchasDefiniciones('abrigo ficticio', 1, 1))
    await irA(page, { termino: 'abrigo-ficticio' })
    await enElMenuDe(tarjetas(page), 'Mandar a la papelera')
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.locator('.avisos .aviso')).toContainText(['Ya está en la papelera. «abrigo ficticio» queda solo con borradores.'])
    await expect(page.locator('.dos-datos')).toContainText('solo borradores')
  })

  test('con qué se cotejó solo se dice de las verificadas: si dejó de estarlo, ya no vale', async ({ page }) => {
    await importarFusionando(page, copiaCuatroFuentesCon(ID_FUENTES.defTratado, { cotejadaCon: 'una edición inventada de antes' }))
    await irA(page, { termino: SLUG_FUENTES })
    const verificacion = (id: string) => tarjetaDe(page, id).locator('dt').filter({ hasText: 'Verificación' }).locator('+ dd')
    for (const id of [ID_FUENTES.defTratado, ID_FUENTES.defRegla]) await tarjetaDe(page, id).locator('summary').click()
    await expect(verificacion(ID_FUENTES.defRegla)).toContainText('cotejada con: la edición impresa ficticia de 2008')
    await expect(verificacion(ID_FUENTES.defTratado)).toContainText('Por cotejar')
    await expect(verificacion(ID_FUENTES.defTratado)).not.toContainText('cotejada con')
  })

  test('en el teléfono más pequeño, «Copiar» y «Compartir» se abren por arriba, con lo que se pulsó por delante', async ({ page }) => {
    await simularCompartir(page, { aceptaJson: true })
    await page.setViewportSize(PEQUENO)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    const tarjeta = tarjetaDe(page, ID_FUENTES.defExhortacion)
    const dialogo = page.getByRole('dialog', { name: 'Copiar o compartir la cita' })
    for (const accion of ['Copiar', 'Compartir']) {
      await tarjeta.getByRole('button', { name: new RegExp(`^${accion} la cita de `) }).click()
      await expect(dialogo.getByRole('heading')).toBeInViewport({ ratio: 1 })
      expect(await dialogo.evaluate((d) => d.scrollTop)).toBe(0)
      const suyo = dialogo.getByRole('button', { name: accion, exact: true })
      await expect(suyo).toHaveClass(/primario/)
      await expect(suyo).toBeFocused()
      await dialogo.getByRole('button', { name: 'Cerrar' }).click()
      await expect(dialogo).toBeHidden()
    }
  })
})

test('un término que solo tiene borradores lo dice, con lo que les falta, y lleva a completarlos', async ({ page }) => {
  await importarFusionando(page, copiaConTerminos([], ['zozobra ficticia']))
  await irA(page, { termino: 'zozobra-ficticia' })
  await expect(page.locator('.dos-datos b')).toHaveText('solo borradores')
  const recuadro = page.locator('.caja.vacio')
  await expect(recuadro.getByRole('heading')).toHaveText('«zozobra ficticia» solo tiene un borrador')
  await expect(recuadro).toContainText('Le falta: la localización exacta.')
  await recuadro.getByRole('link', { name: 'Completar el borrador' }).click()
  await expect(page).toHaveURL(direccionDe({ definicion: 'prueba-definicion-0' }))
  await page.goBack()
  await recuadro.getByRole('link', { name: 'Añadir otra definición' }).click()
  await expect(page).toHaveURL(EN_NUEVA_DE_UN_TERMINO)

  // Con otro más, a la lista de todos.
  await rellenarDefinicion(page, { termino: 'zozobra ficticia', cita: 'Otra cita inventada, a medias.' })
  await guardarComoBorrador(page)
  await irA(page, { termino: 'zozobra-ficticia' })
  await expect(recuadro.getByRole('heading')).toHaveText('«zozobra ficticia» solo tiene borradores')
  await expect(recuadro).toContainText('Tiene 2 definiciones a medias.')
  await recuadro.getByRole('link', { name: 'Ver los borradores' }).click()
  await expect(titulo(page)).toHaveText('Borradores')
  await expect(page.locator('.item-borrador')).toHaveCount(2)
})

test.describe('Llegar a una definición en concreto', () => {
  const MUCHAS = 70
  const idDe = (n: number) => `prueba-definicion-${n - 1}`

  test('aunque sea de las del final: se pinta, se ve y tiene el foco; al recargar o al volver, también', async ({ page }) => {
    await page.setViewportSize(TELEFONO)
    await importarFusionando(page, copiaConMuchasDefiniciones('palabra repetida ficticia', MUCHAS))
    const suya = tarjetaDe(page, idDe(65))
    // Como al abrir el enlace en otra pestaña.
    await irA(page, { termino: 'palabra-repetida-ficticia', definicion: idDe(65) })
    await page.reload()
    await expect(suya.locator('.cita')).toHaveText('«Cita inventada número 65.»')
    await expect(suya).toBeInViewport({ ratio: 0.99 })
    await expect(suya).toHaveClass(/elegida/)
    await expect(page.locator('.tarjeta.elegida')).toHaveCount(1)
    const y = (await caja(suya)).y

    await irA(page, 'inicio')
    await expect(titulo(page)).toHaveText('Inicio')
    await page.goBack()
    await expect(suya).toBeInViewport({ ratio: 0.99 })
    expect(Math.abs((await caja(suya)).y - y)).toBeLessThanOrEqual(1)
  })

  test('desde un resultado se llega a ella aunque la escondiera un filtro; en un computador, de una a otra sin salir de la ficha', async ({ page }) => {
    await page.setViewportSize(COMPUTADOR)
    await cargarCuatroFuentes(page)
    await irA(page, { termino: SLUG_FUENTES })
    await filtros(page).click()
    await page.getByLabel('Siglo').selectOption({ label: 'Siglo XX' })
    await expect(tarjetas(page)).toHaveCount(2)

    const resultado = page.locator('[data-grupo="definiciones"] a')
    for (const [palabra, id] of [
      ['tratado', ID_FUENTES.defTratado],
      ['catecismo', ID_FUENTES.defCatecismo],
    ] as const) {
      await page.getByLabel('Buscar en mi glosario').fill(`${palabra} inventado`)
      await expect(resultado.first()).toContainText(new RegExp(palabra, 'i'))
      await resultado.first().click()
      await expect(page).toHaveURL(direccionDe({ termino: SLUG_FUENTES, definicion: id }))
      await expect(tarjetaDe(page, id)).toBeFocused()
      await expect(tarjetaDe(page, id)).toHaveClass(/elegida/)
      await expect(page.locator('.tarjeta.elegida')).toHaveCount(1)
      await expect(tarjetaDe(page, id).locator('.cita')).toBeInViewport({ ratio: 1 })
      // El filtro que la escondía ya no está: se ven todas.
      await expect(tarjetas(page)).toHaveCount(4)
    }
  })
})
