/**
 * Ajustes y «Cómo instalar»: cortas. En Ajustes, los dos grupos de opciones van iguales; en «Cómo instalar», los pasos de
 * cada aparato están plegados, y solo se abre lo que se sabe que hace falta aquí. Los datos son ficticios.
 */
import { expect, test, type Page } from '@playwright/test'
import { direccionDe, importarFusionando, irA } from './ayudas'
import { copiaConTerminos } from './sinteticos'

/** Safari de iPhone y iPad dice con navigator.standalone si la app está instalada. Es lo único que lo distingue. */
const comoEnIphone = (page: Page, instalada: boolean) =>
  page.addInitScript((valor) => {
    Object.defineProperty(Navigator.prototype, 'standalone', { get: () => valor, configurable: true })
  }, instalada)

/** Los títulos de lo que está desplegado. */
const abiertos = (page: Page) => page.locator('.vista-instalar details[open] h2')

test('en Ajustes, los colores y la letra se eligen igual: en las mismas columnas, sin partir ni cortar una palabra', async ({ page }) => {
  await irA(page, 'ajustes')
  await expect(page.locator('.vista-ajustes .opciones')).toHaveCount(2)
  for (const [ancho, columnas] of [[390, 2], [360, 2], [320, 1], [1280, 3]] as const) {
    await page.setViewportSize({ width: ancho, height: 800 })
    const grupos = await page.locator('.vista-ajustes .opciones').evaluateAll((todos) =>
      todos.map((grupo) =>
        [...grupo.children].map((opcion) => {
          const { x, width, height } = opcion.getBoundingClientRect()
          return { x, width, height, cabe: opcion.scrollWidth <= opcion.clientWidth }
        }),
      ),
    )
    expect(grupos[0], `a ${ancho} px`).toEqual(grupos[1])
    expect(new Set(grupos[0]!.map((o) => o.x)).size, `columnas a ${ancho} px`).toBe(columnas)
    // Un renglón cada una (si no, unas serían más altas que otras) y sin salirse de su recuadro.
    expect(new Set(grupos[0]!.map((o) => o.height)).size, `a ${ancho} px`).toBe(1)
    expect(grupos[0]!.every((o) => o.cabe), `a ${ancho} px`).toBe(true)
  }
})

test('en «Cómo instalar», cada aparato se despliega, y sin abrirlo ya dice con qué navegador', async ({ page }) => {
  await irA(page, 'instalar')
  await expect(page.locator('.vista-instalar summary')).toHaveText([
    'Si ya guardaste datos en la pestaña En iPhone, iPad y Mac, haz antes una copia',
    'iPhone o iPad En Safari',
    'Mac En Safari',
    'Android En Chrome',
    'Windows y Linux En Chrome o Edge',
  ])
  await expect(abiertos(page)).toHaveCount(0)
  await page.locator('summary', { hasText: 'Mac En Safari' }).click()
  await expect(page.getByText('menú Archivo → Añadir al Dock')).toBeVisible()
  await expect(abiertos(page)).toHaveText(['Mac'])
})

test('en un iPhone sin instalar, sus pasos ya están abiertos; y si hay algo guardado, también lo de hacer antes una copia', async ({ page }) => {
  await comoEnIphone(page, false)
  await irA(page, 'instalar')
  await expect(abiertos(page)).toHaveText(['iPhone o iPad'])
  await expect(page.getByText('Añadir a pantalla de inicio')).toBeVisible()

  await importarFusionando(page, copiaConTerminos(['Aflicción inventada']))
  await irA(page, 'instalar')
  await expect(abiertos(page)).toHaveText(['Si ya guardaste datos en la pestaña', 'iPhone o iPad'])
  await page.locator('.vista-instalar details[open]').getByRole('link', { name: 'Copias' }).click()
  await expect(page).toHaveURL(direccionDe('copias'))
})

test('en los demás aparatos no se abre nada, aunque haya algo guardado: lo de Safari no les toca, y ya se lee para quién es', async ({ page }) => {
  await importarFusionando(page, copiaConTerminos(['Aflicción inventada']))
  await irA(page, 'instalar')
  await expect(page.locator('.estado-instalacion')).toContainText('sin instalar')
  await expect(abiertos(page)).toHaveCount(0)
  await expect(page.getByText('En iPhone, iPad y Mac, haz antes una copia')).toBeVisible()
})

test('ya instalada, no se abre nada: los pasos son para otros aparatos', async ({ page }) => {
  await comoEnIphone(page, true)
  await importarFusionando(page, copiaConTerminos(['Aflicción inventada']))
  await irA(page, 'instalar')
  await expect(page.locator('.estado-instalacion')).toHaveText('Ahora la estás usando como app instalada.')
  await expect(abiertos(page)).toHaveCount(0)
})
