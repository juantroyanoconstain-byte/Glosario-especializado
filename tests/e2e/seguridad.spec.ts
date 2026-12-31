import { expect, test, type Page } from '@playwright/test'
import { campo, cargarCuatroFuentes, crearDocumentada, direccionDe, FICTICIA, guardar, irA, rellenarDefinicion } from './ayudas'
import { SLUG_FUENTES } from './sinteticos'

/**
 * Lo que la política de seguridad bloquea antes de pedirlo (un `fetch` o un `sendBeacon` a otro sitio) no llega a
 * verse como petición: se anota aparte, con el evento «securitypolicyviolation» de cada documento que cargue `page`.
 */
async function vigilarBloqueos(page: Page): Promise<string[]> {
  const bloqueos: string[] = []
  await page.exposeFunction('anotarBloqueo', (texto: string) => bloqueos.push(texto))
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) =>
      (window as unknown as { anotarBloqueo: (texto: string) => void }).anotarBloqueo(`${e.violatedDirective} ${e.blockedURI}`),
    ),
  )
  return bloqueos
}

test.describe('Criterio 9: seguridad', () => {
  test('una cita con <b>&</b> se ve tal cual (como texto, no como código)', async ({ page }) => {
    await crearDocumentada(page, { cita: '<b>&</b>' })
    const cita = page.locator('.tarjeta blockquote.cita')
    await expect(cita).toHaveText('«<b>&</b>»')
    await expect(cita.locator('b')).toHaveCount(0)
  })

  test('un enlace javascript: se rechaza', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, url: 'javascript:alert(1)' })
    await guardar(page)
    await expect(campo(page, 'url').locator('.error-campo')).toHaveText('El enlace debe empezar por http:// o https://.')
    // No es que falte un dato: el resumen no lo dice, ni aconseja «Guardar como borrador» (también se rechazaría).
    await expect(page.locator('.resumen-errores h2')).toHaveText('No se guardó: revisa estos datos')
    await expect(page.locator('.resumen-errores')).not.toContainText('Guardar como borrador')
    await expect(page).toHaveURL(direccionDe('nueva'))
    await irA(page, 'glosario')
    await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0)
    await expect(page.getByText(FICTICIA.termino)).toHaveCount(0)
  })

  test('la página publicada lleva una política de seguridad que solo permite el propio origen', async ({ page }) => {
    await page.goto('./')
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("script-src 'self'")
  })
})

test.describe('Criterio 8 (parte): nada de otros orígenes', () => {
  test('la app no pide nada a otro origen (tampoco su service worker)', async ({ page, context, baseURL }) => {
    const origen = new URL(baseURL ?? 'http://localhost').origin
    const ajenas: string[] = []
    const vistas = new Set<string>()
    // En el contexto se ven también las peticiones del service worker (precarga incluida).
    context.on('request', (r) => {
      const u = new URL(r.url())
      vistas.add(u.pathname)
      if (u.protocol !== 'data:' && u.protocol !== 'blob:' && u.origin !== origen) ajenas.push(r.url())
    })
    const bloqueos = await vigilarBloqueos(page)
    await page.goto('./')
    await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')
    await crearDocumentada(page)
    await page.locator('.tarjeta summary').click()
    for (const pantalla of ['inicio', 'glosario', 'borradores', 'copias', 'ajustes', 'papelera', 'nueva', 'instalar'] as const) {
      await irA(page, pantalla)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    }
    // Se vigiló de verdad: aparecen el service worker y lo que precarga.
    expect([...vistas].some((p) => p.endsWith('/sw.js'))).toBe(true)
    expect([...vistas].some((p) => p.endsWith('/icons/icon-512.png'))).toBe(true)
    expect(ajenas).toEqual([])
    // Lo que la página tenga aún en cola (como el aviso de un bloqueo) llega antes de mirar.
    await page.evaluate(() => new Promise((listo) => setTimeout(listo, 0)))
    expect(bloqueos).toEqual([])
  })

  test('tampoco con fuentes que enlazan a otros sitios: la ficha con sus fuentes completas y la página de un autor', async ({
    page,
    context,
    baseURL,
  }) => {
    const origen = new URL(baseURL ?? 'http://localhost').origin
    const ajenas: string[] = []
    const vistas = new Set<string>()
    // La misma vigilancia que en la prueba anterior: el contexto ve también las peticiones del service worker.
    context.on('request', (r) => {
      const u = new URL(r.url())
      vistas.add(u.pathname)
      if (u.protocol !== 'data:' && u.protocol !== 'blob:' && u.origin !== origen) ajenas.push(r.url())
    })
    const bloqueos = await vigilarBloqueos(page)
    await page.goto('./')
    await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')
    await cargarCuatroFuentes(page)

    // La ficha de «palabra ficticia», con las 4 fuentes completas desplegadas: cada una enlaza a otro sitio.
    await irA(page, { termino: SLUG_FUENTES })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('palabra ficticia')
    const tarjetas = page.locator('.tarjeta')
    await expect(tarjetas).toHaveCount(4)
    for (const resumen of await tarjetas.getByText('Ver fuente completa').all()) await resumen.click()
    for (const fuente of await tarjetas.locator('.fuente').all()) await expect(fuente).toBeVisible()
    const enlaces = tarjetas.locator('.fuente a.enlace-externo')
    await expect(enlaces).toHaveCount(4)
    for (const enlace of await enlaces.all()) {
      await expect(enlace).toBeVisible()
      expect(new URL((await enlace.getAttribute('href')) ?? '').origin).not.toBe(origen)
    }

    // La página de Papa Ficticio (desde la fuente de su exhortación), con «Documentos que promulgó» y su definición
    // con la fuente completa desplegada.
    await tarjetas.filter({ hasText: 'Exhortación Inventada' }).locator('.fuente').getByRole('link', { name: 'Papa Ficticio' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Papa Ficticio')
    const promulgados = page.locator('.documentos-promulgados')
    await expect(promulgados.getByRole('heading')).toHaveText('Documentos que promulgó (1)')
    await expect(promulgados.locator('.documento-promulgado')).toContainText('Catecismo Inventado')
    const suya = page.locator('.definiciones-autor .tarjeta')
    await expect(suya).toHaveCount(1)
    await suya.getByText('Ver fuente completa').click()
    await expect(suya.locator('.fuente a.enlace-externo')).toBeVisible()

    // Se vigiló de verdad: aparecen el service worker y lo que precarga.
    expect([...vistas].some((p) => p.endsWith('/sw.js'))).toBe(true)
    expect([...vistas].some((p) => p.endsWith('/icons/icon-512.png'))).toBe(true)
    expect(ajenas).toEqual([])
    // Lo que la página tenga aún en cola (como el aviso de un bloqueo) llega antes de mirar.
    await page.evaluate(() => new Promise((listo) => setTimeout(listo, 0)))
    expect(bloqueos).toEqual([])
  })
})
