import { expect, test } from '@playwright/test'
import { campo, crearDocumentada, FICTICIA, guardar, rellenarDefinicion } from './ayudas'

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
    await expect(campo(page, 'url').locator('.error-campo')).toHaveText('La URL debe empezar por http:// o https://.')
    await expect(page).toHaveURL(/#\/nueva$/)
    await page.goto('#/')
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
    await page.goto('./')
    await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')
    await crearDocumentada(page)
    await page.locator('.tarjeta summary').click()
    for (const ruta of ['#/', '#/borradores', '#/ajustes', '#/papelera', '#/nueva', '#/instalar']) {
      await page.goto(ruta)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    }
    // Se vigiló de verdad: aparecen el service worker y lo que precarga.
    expect([...vistas].some((p) => p.endsWith('/sw.js'))).toBe(true)
    expect([...vistas].some((p) => p.endsWith('/icons/icon-512.png'))).toBe(true)
    expect(ajenas).toEqual([])
  })
})
