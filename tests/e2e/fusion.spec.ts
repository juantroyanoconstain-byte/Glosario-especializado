import { expect, test, type Browser, type Page } from '@playwright/test'
import {
  borrarDefinicionDe,
  crearDocumentada,
  descargarCopia,
  editarCitaDe,
  FICTICIA,
  importarFusionando,
  irA,
  SLUG,
  vaciarPapelera,
} from './ayudas'

/** Dos «dispositivos»: dos contextos del navegador con almacenamiento separado. */
async function dosDispositivos(browser: Browser): Promise<{ a: Page; b: Page; cerrar: () => Promise<void> }> {
  const ca = await browser.newContext()
  const cb = await browser.newContext()
  return {
    a: await ca.newPage(),
    b: await cb.newPage(),
    cerrar: async () => {
      await ca.close()
      await cb.close()
    },
  }
}

const copiaDe = async (page: Page) => (await descargarCopia(page)).texto

test.describe('Criterio 7 (parte): fusión de copias entre dispositivos', () => {
  test('si borro en A y después edito en B, se conserva la edición', async ({ browser }) => {
    const { a, b, cerrar } = await dosDispositivos(browser)
    await crearDocumentada(a)
    await importarFusionando(b, await copiaDe(a))
    await borrarDefinicionDe(a, SLUG)
    // La copia de A con el borrado, hecha antes de que A reciba la edición de B: al final se fusiona en B.
    const copiaA = await copiaDe(a)
    await editarCitaDe(b, SLUG, 'Cita corregida en B.')
    await importarFusionando(a, await copiaDe(b))
    await irA(a, { termino: SLUG })
    await expect(a.locator('.tarjeta blockquote.cita')).toHaveText('«Cita corregida en B.»')
    // Al revés también: B recibe el borrado de A, que es anterior a su edición, y la conserva. No gana la copia que
    // llega, sino el cambio más reciente.
    await importarFusionando(b, copiaA)
    await irA(b, { termino: SLUG })
    await expect(b.locator('.tarjeta blockquote.cita')).toHaveText('«Cita corregida en B.»')
    await cerrar()
  })

  test('si edito en A y después borro en B, queda borrado', async ({ browser }) => {
    const { a, b, cerrar } = await dosDispositivos(browser)
    await crearDocumentada(a)
    await importarFusionando(b, await copiaDe(a))
    await editarCitaDe(a, SLUG, 'Cita corregida en A.')
    // La copia de A con la edición, hecha antes de que A reciba el borrado de B: al final se fusiona en B.
    const copiaA = await copiaDe(a)
    await borrarDefinicionDe(b, SLUG)
    await importarFusionando(a, await copiaDe(b))
    await irA(a, { termino: SLUG })
    // Primero, que ya se ve la ficha (si no, «ninguna tarjeta» se cumpliría con la pantalla anterior aún puesta).
    await expect(a.getByRole('heading', { name: `«${FICTICIA.termino}» todavía no tiene definiciones` })).toBeVisible()
    await expect(a.locator('.tarjeta')).toHaveCount(0)
    await irA(a, 'papelera')
    await expect(a.locator('.lista-papelera')).toContainText(FICTICIA.termino)
    // Al revés también: B recibe la edición de A, que es anterior a su borrado, y la definición sigue borrada. No gana
    // la copia que llega, sino el cambio más reciente.
    await importarFusionando(b, copiaA)
    await irA(b, { termino: SLUG })
    await expect(b.getByRole('heading', { name: `«${FICTICIA.termino}» todavía no tiene definiciones` })).toBeVisible()
    await expect(b.locator('.tarjeta')).toHaveCount(0)
    await irA(b, 'papelera')
    await expect(b.locator('.lista-papelera')).toContainText(FICTICIA.termino)
    await cerrar()
  })

  test('vaciar la papelera y fusionar una copia antigua no resucita nada', async ({ page }) => {
    await crearDocumentada(page)
    const antigua = await copiaDe(page)
    await borrarDefinicionDe(page, SLUG)
    // Sin definiciones, el término sale aparte en «Borradores».
    await irA(page, 'borradores')
    await expect(page.locator('.sin-definiciones')).toContainText(FICTICIA.termino)
    await expect(page.locator('.sin-definiciones')).toContainText('sin definiciones documentadas')
    await vaciarPapelera(page)
    await importarFusionando(page, antigua)
    await irA(page, { termino: SLUG })
    await expect(page.locator('.tarjeta')).toHaveCount(0)
    await irA(page, 'papelera')
    await expect(page.getByText('La papelera está vacía.')).toBeVisible()
    await irA(page, 'glosario')
    await expect(page.locator('.lista-terminos')).toHaveCount(0)
  })

  test('un mismo término creado en dos dispositivos aparece como posible duplicado', async ({ browser }) => {
    const { a, b, cerrar } = await dosDispositivos(browser)
    await crearDocumentada(a)
    await crearDocumentada(b)
    await importarFusionando(b, await copiaDe(a))
    await expect(b.locator('.informe')).toContainText('posibles duplicados')
    // En Copias, el grupo muestra los dos (para elegir cuál se queda al unirlos).
    const grupo = b.getByRole('group', { name: `Término: «${FICTICIA.termino}». ¿Cuál se queda?` })
    await expect(grupo.getByRole('radio', { name: `«${FICTICIA.termino}»` })).toHaveCount(2)
    // Los dos siguen accesibles: cada uno con su propio enlace.
    await irA(b, 'glosario')
    const enlaces = b.locator('.lista-terminos a', { hasText: FICTICIA.termino })
    await expect(enlaces).toHaveCount(2)
    const destinos = await enlaces.evaluateAll((els) => els.map((e) => e.getAttribute('href')))
    expect(new Set(destinos).size).toBe(2)
    await cerrar()
  })
})
