/**
 * Lo del aspecto que se estropea sin que falle nada más: una barra que se despega del borde, un botón suelto en medio de
 * un renglón, un recuadro que se queda sin vestir. Los colores y las letras los vigila tests/unit/estilos.test.ts.
 */
import { expect, test, type Page } from '@playwright/test'
import { cargarCuatroFuentes, crearDocumentada } from './ayudas'

const TELEFONO = { width: 390, height: 844 }
const COMPUTADOR = { width: 1280, height: 800 }

test.describe('La barra de guardar', () => {
  /** Lo que queda por debajo de la barra, ya en el final de la página. */
  const loDeDebajo = async (page: Page) => {
    await expect(page.locator('.acciones-formulario')).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return page.locator('.acciones-formulario').evaluate((b) => Math.round(window.innerHeight - b.getBoundingClientRect().bottom))
  }

  test('al llegar al final de la página sigue pegada abajo, sin una franja de fondo debajo', async ({ page }) => {
    await cargarCuatroFuentes(page)
    for (const pantalla of [TELEFONO, COMPUTADOR]) {
      await page.setViewportSize(pantalla)
      await page.goto('#/editar/obras/prueba-obra-tratado')
      expect(await loDeDebajo(page), `editar, a ${pantalla.width} px`).toBe(0)
    }
    // En el computador también al añadir. (En el teléfono, no: ahí «Cancelar» va después de la barra.)
    await page.goto('#/nueva')
    expect(await loDeDebajo(page), 'añadir, en el computador').toBe(0)
  })

  test('en un formulario corto también está abajo, y no en medio de la pantalla', async ({ page }) => {
    await cargarCuatroFuentes(page)
    // Una pantalla alta, donde caben todos los campos y sobra sitio.
    await page.setViewportSize({ width: 1280, height: 1200 })
    await page.goto('#/termino/palabra-ficticia')
    await page.getByRole('link', { name: 'Editar término' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar término')
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0)
    expect(await loDeDebajo(page)).toBe(0)
  })

  test('sus botones miden lo mismo de alto, aunque el texto de uno no quepa en un renglón', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('#/editar/obras/prueba-obra-tratado')
    const altos = await page.locator('.acciones-formulario > .boton').evaluateAll((b) => b.map((x) => Math.round(x.getBoundingClientRect().height)))
    expect(altos).toHaveLength(3)
    expect(new Set(altos).size, altos.join(', ')).toBe(1)
  })
})

test('en «Copiar o compartir», el texto que se va a copiar va en su recuadro', async ({ page }) => {
  await crearDocumentada(page)
  await page.locator('.tarjeta').getByRole('button', { name: 'Copiar o compartir' }).click()
  const dialogo = page.getByRole('dialog')
  const texto = dialogo.getByLabel('Texto que se copiará')
  await expect(texto).toBeVisible()
  await expect(texto).toHaveCSS('border-top-width', '1px')
  const margen = await texto.evaluate((e) => Number.parseFloat(getComputedStyle(e).paddingLeft))
  expect(margen).toBeGreaterThanOrEqual(8)
  // Y «Formato» se lee como lo que es: el nombre de lo que se elige debajo.
  await expect(dialogo.getByText('Formato', { exact: true })).toHaveCSS('font-weight', '600')
})
