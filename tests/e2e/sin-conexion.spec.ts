import { expect, test, type Page } from '@playwright/test'
import { cargarCuatroFuentes, crearDocumentada, descargarCopia, editarCitaDe, irA, rutaDe, SLUG } from './ayudas'
import { SLUG_FUENTES } from './sinteticos'

/** Abre la app y espera a que el service worker la controle con la precarga terminada. */
async function prepararSinConexion(page: Page): Promise<void> {
  await page.goto('./')
  await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
}

/** Comprueba que de verdad no hay red: lo que no está en la precarga no se puede pedir. */
async function comprobarSinRed(page: Page): Promise<void> {
  const r = await page.evaluate(() =>
    fetch(`./no-esta-en-la-precarga-${Date.now()}.txt`, { cache: 'no-store' }).then(
      () => 'respondió',
      () => 'sin red',
    ),
  )
  expect(r).toBe('sin red')
}

const NO_DISPONIBLE =
  'Este navegador no deja prepararla para usarla sin conexión (pasa, por ejemplo, en algunas ventanas privadas o de incógnito)'

test.describe('Si el navegador no deja usar un service worker', () => {
  test('sin service worker (p. ej., algunas ventanas privadas), lo dice en vez de prometer prepararla', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => undefined, configurable: true })
    })
    await page.goto('./')
    await expect(page.locator('.estado-sin-conexion')).toHaveText(NO_DISPONIBLE)
  })

  test('si el navegador lo prohíbe (SecurityError), también lo dice', async ({ page }) => {
    await page.addInitScript(() => {
      ServiceWorkerContainer.prototype.register = () => Promise.reject(new DOMException('prohibido', 'SecurityError'))
    })
    await page.goto('./')
    await expect(page.locator('.estado-sin-conexion')).toHaveText(NO_DISPONIBLE)
  })

  test('si falla por otro motivo (p. ej., sin red), sigue diciendo «Ábrela una vez con internet…»', async ({ page }) => {
    await page.addInitScript(() => {
      ServiceWorkerContainer.prototype.register = () => Promise.reject(new TypeError('fallo de red'))
    })
    const fallo = page.waitForEvent('console', (m) => m.text().includes('No se pudo registrar el service worker'))
    await page.goto('./')
    await fallo
    await expect(page.locator('.estado-sin-conexion')).toHaveText('Ábrela una vez con internet para prepararla')
  })
})

test.describe('Criterio 6: sin conexión', () => {
  test('sin service worker que la controle (bloqueado), dice «Ábrela una vez con internet…»', async ({ browser }) => {
    // Sin service worker (como un navegador que aún no la preparó): nunca dice «Lista».
    const contexto = await browser.newContext({ serviceWorkers: 'block' })
    const page = await contexto.newPage()
    await page.goto('./')
    await expect(page.locator('.estado-sin-conexion')).toHaveText('Ábrela una vez con internet para prepararla')
    await contexto.close()
  })

  test('mientras se prepara dice «Ábrela una vez con internet…»; solo al terminar la precarga, «Lista para usar sin conexión»', async ({ page, context }) => {
    // Se retiene un archivo de la precarga: el service worker se queda instalándose hasta soltarlo.
    let soltar = () => {}
    const retenida = new Promise<void>((resolver) => {
      soltar = resolver
    })
    let pedidaPorElServiceWorker = false
    await context.route(
      (url) => url.pathname.endsWith('/icons/icon-512.png'),
      async (route) => {
        if (route.request().serviceWorker()) pedidaPorElServiceWorker = true
        await retenida
        await route.continue()
      },
    )
    await page.goto('./')
    await expect.poll(() => pedidaPorElServiceWorker).toBe(true)
    const instalandose = () =>
      page.evaluate(async () => {
        const registro = await navigator.serviceWorker.getRegistration()
        return { instalandose: Boolean(registro?.installing), controlada: navigator.serviceWorker.controller !== null }
      })
    await expect.poll(instalandose).toEqual({ instalandose: true, controlada: false })
    // Pasa un rato con la precarga sin terminar: no promete nada.
    await page.waitForTimeout(800)
    await expect(page.locator('.estado-sin-conexion')).toHaveText('Ábrela una vez con internet para prepararla')
    expect(await instalandose()).toEqual({ instalandose: true, controlada: false })

    soltar()
    await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  })

  test('sin red también se leen las licencias de las letras, desde «Acerca de», sin salir de la app', async ({ page, context }) => {
    await prepararSinConexion(page)
    await context.setOffline(true)
    await comprobarSinRed(page)
    await irA(page, 'ajustes')
    for (const letra of ['Literata', 'Source Sans 3']) {
      const abierta = context.waitForEvent('page')
      await page.getByRole('link', { name: `la licencia de ${letra}`, exact: true }).click()
      const licencia = await abierta
      await expect(licencia.locator('body')).toContainText('SIL OPEN FONT LICENSE Version 1.1')
      await licencia.close()
    }
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ajustes')
  })

  test('sin red: responde el service worker; se crea, edita, busca, elige por autor y exporta; todo persiste', async ({ page, context }) => {
    await prepararSinConexion(page)

    await context.setOffline(true)
    const recarga = await page.reload()
    expect(recarga?.fromServiceWorker()).toBe(true)
    await comprobarSinRed(page)
    await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')

    // Crear y editar.
    await crearDocumentada(page)
    await editarCitaDe(page, SLUG, 'Cita inventada y corregida sin conexión.')

    // Traer 4 definiciones de una copia tampoco necesita red.
    await cargarCuatroFuentes(page)

    // Buscar.
    await irA(page, 'inicio')
    await page.getByLabel('Buscar').fill('corregida')
    await expect(page.locator('.estado-busqueda')).toContainText('«corregida»')
    await expect(page.locator('.grupo-resultados[data-grupo="definiciones"]')).toContainText('término de prueba')

    // Elegir por autor.
    await irA(page, { termino: SLUG_FUENTES })
    await page.getByRole('link', { name: 'Papa Ficticio · 1975' }).click()
    await expect(page.locator('.tarjeta')).toHaveCount(1)
    await expect(page.locator('.tarjeta .referencia')).toHaveText('Exhortación Inventada, n. 91, 2.º párrafo Papa Ficticio · 1975 · enseñanza o descripción')

    // Exportar.
    const { texto } = await descargarCopia(page)
    const copia = JSON.parse(texto) as { datos: { definiciones: { cita: string }[] } }
    expect(copia.datos.definiciones.map((d) => d.cita)).toContain('Cita inventada y corregida sin conexión.')
    expect(copia.datos.definiciones).toHaveLength(5)

    // Todo persiste al recargar (todavía sin red).
    const otraRecarga = await page.reload()
    expect(otraRecarga?.fromServiceWorker()).toBe(true)
    await irA(page, { termino: SLUG })
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText('«Cita inventada y corregida sin conexión.»')

    // Abrir directamente la ficha de «palabra ficticia» (navegación completa, como desde un marcador).
    await page.goto('about:blank')
    const directa = await page.goto(`./${rutaDe({ termino: SLUG_FUENTES })}`)
    expect(directa?.fromServiceWorker()).toBe(true)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('palabra ficticia')
    await expect(page.locator('.tarjeta')).toHaveCount(4)
    await comprobarSinRed(page)
  })
})
