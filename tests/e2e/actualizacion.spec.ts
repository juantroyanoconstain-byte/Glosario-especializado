import { expect, test, type Page } from '@playwright/test'
import { RUTA_BASE } from '../../ruta-base.ts'
import { campo, cargarEjemplos } from './ayudas'

/**
 * Criterio 8: el aviso «Hay una versión nueva — Actualizar» nunca recarga con un formulario a medias.
 * Se usan dos builds reales (A y B) del servidor de tests/e2e/servidor-dos-versiones.mjs.
 */
const ORIGEN = `http://127.0.0.1:${process.env.PUERTO_E2E_DOS_VERSIONES ?? 4174}` // el mismo que en playwright.config.ts
const VERSION_A = '0.0.0-prueba-a'
const VERSION_B = '0.0.0-prueba-b'

test.use({ baseURL: `${ORIGEN}${RUTA_BASE}` })
// Las dos pruebas cambian la versión que sirve el mismo servidor: van una detrás de otra.
test.describe.configure({ mode: 'serial' })

async function publicar(page: Page, version: 'a' | 'b'): Promise<void> {
  const r = await page.request.get(`${ORIGEN}/__version/${version}`)
  expect(r.ok()).toBe(true)
}

async function versionQueSeVe(page: Page): Promise<string> {
  await page.goto('#/ajustes')
  const texto = await page.locator('.vista-ajustes').getByText(/Glosario espiritual, versión/).innerText()
  return texto.replace(/^.*versión\s+/, '').replace(/\.$/, '')
}

/** Abre la versión A y espera a que quede lista sin conexión (el service worker la controla). */
async function abrirVersionA(page: Page): Promise<void> {
  await publicar(page, 'a')
  await page.goto('./')
  await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')
  expect(await versionQueSeVe(page)).toBe(VERSION_A)
}

/** Publica la versión B y hace que la app la busque (el navegador también lo hace al abrirla). */
async function publicarVersionB(page: Page): Promise<void> {
  await publicar(page, 'b')
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration()
    await reg?.update()
  })
  await expect(page.locator('.aviso-actualizacion')).toContainText('Hay una versión nueva —')
}

/** Marca en la página: si se recargara, desaparecería. */
async function marcarSinRecargar(page: Page): Promise<void> {
  await page.evaluate(() => {
    ;(window as unknown as { sinRecargar: boolean }).sinRecargar = true
  })
}

async function sinRecargar(page: Page): Promise<boolean | undefined> {
  return page.evaluate(() => (window as unknown as { sinRecargar?: boolean }).sinRecargar)
}

/** «Editar término» del ejemplo «obediencia» (hay que cargar antes los ejemplos). */
const EDITAR_OBEDIENCIA = '#/editar/terminos/ejemplo-termino-obediencia'
const variantes = (page: Page) => page.getByLabel('Variantes (una por línea)')

const ESPERANDO_FORMULARIO = 'Primero guarda o cancela el formulario: la app se actualizará sola al salir de él.'

/**
 * Los dos tipos de formulario: «Añadir definición» y los de edición. Los dos anotan lo escrito en el
 * navegador (al recargar, se recupera), pero con uno a medias la app tampoco se recarga sola.
 */
const FORMULARIOS = [
  {
    nombre: '«Añadir definición»',
    titulo: 'Añadir definición',
    abrir: async (page: Page) => {
      await page.goto('#/')
      await page.goto('#/nueva')
    },
    campo: (page: Page) => campo(page, 'termino').getByRole('combobox'),
    texto: 'término a medias (ficticio)',
    cancelar: async (page: Page) => {
      await page.getByRole('button', { name: 'Cancelar' }).first().click()
      await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
    },
  },
  {
    nombre: '«Editar término»',
    titulo: 'Editar término',
    abrir: async (page: Page) => {
      await cargarEjemplos(page)
      await page.goto(EDITAR_OBEDIENCIA)
    },
    campo: variantes,
    texto: 'variante a medias (ficticia)',
    cancelar: async (page: Page) => {
      await page.getByRole('button', { name: 'Cancelar' }).click()
    },
  },
]

test.describe('Criterio 8: «Hay una versión nueva — Actualizar»', () => {
  test('sin formulario a medias, «Actualizar» recarga con la versión nueva', async ({ page }) => {
    await abrirVersionA(page)
    await page.goto('#/')
    await publicarVersionB(page)
    const recarga = page.waitForEvent('load')
    await page.getByRole('button', { name: 'Actualizar' }).click()
    await recarga
    expect(await versionQueSeVe(page)).toBe(VERSION_B)
    await expect(page.locator('.aviso-actualizacion')).toHaveCount(0)
  })

  test('en un formulario de edición SIN cambios, «Actualizar» recarga en el acto', async ({ page }) => {
    await abrirVersionA(page)
    await cargarEjemplos(page)
    await page.goto(EDITAR_OBEDIENCIA)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar término')
    await publicarVersionB(page)
    const recarga = page.waitForEvent('load')
    await page.getByRole('button', { name: 'Actualizar' }).click()
    await recarga
    expect(await versionQueSeVe(page)).toBe(VERSION_B)
  })

  for (const f of FORMULARIOS) {
    test(`con ${f.nombre} a medias NO recarga; al cancelarlo, se actualiza sola`, async ({ page }) => {
      await abrirVersionA(page)
      await f.abrir(page)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(f.titulo)
      await f.campo(page).fill(f.texto)
      await marcarSinRecargar(page)

      await publicarVersionB(page)
      await page.getByRole('button', { name: 'Actualizar' }).click()
      await expect(page.locator('.aviso-actualizacion')).toHaveText(ESPERANDO_FORMULARIO)
      // Pasa un rato y nada se recarga: lo escrito sigue ahí.
      await page.waitForTimeout(1500)
      expect(await sinRecargar(page)).toBe(true)
      await expect(f.campo(page)).toHaveValue(f.texto)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(f.titulo)

      // Al cancelar el formulario, la app se actualiza sola.
      const recarga = page.waitForEvent('load')
      await f.cancelar(page)
      await recarga
      expect(await sinRecargar(page)).toBeUndefined()
      expect(await versionQueSeVe(page)).toBe(VERSION_B)
    })
  }

  test('si OTRA pestaña (o la app instalada) pulsa «Actualizar», esta no se recarga y conserva lo escrito', async ({ page, context }) => {
    await abrirVersionA(page)
    // Segunda pestaña con la misma versión (comparten el service worker, como la app instalada y una pestaña).
    const otra = await context.newPage()
    await otra.goto('./')
    await expect(otra.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')

    await cargarEjemplos(page)
    await page.goto(EDITAR_OBEDIENCIA)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar término')
    await variantes(page).fill('variante a medias (ficticia)')
    await marcarSinRecargar(page)

    await publicarVersionB(otra)
    await expect(page.locator('.aviso-actualizacion')).toContainText('Hay una versión nueva —')
    const recargaOtra = otra.waitForEvent('load')
    await otra.getByRole('button', { name: 'Actualizar' }).click()
    await recargaOtra
    expect(await versionQueSeVe(otra)).toBe(VERSION_B)

    // Esta pestaña sigue igual: sin recargar, con lo escrito y con el aviso para actualizar cuando quiera.
    await page.waitForTimeout(1500)
    expect(await sinRecargar(page)).toBe(true)
    await expect(variantes(page)).toHaveValue('variante a medias (ficticia)')
    await expect(page.locator('.aviso-actualizacion')).toContainText('Hay una versión nueva —')

    // Al salir del formulario tampoco se recarga sola (no lo pidió aquí); al pulsar «Actualizar», sí.
    await page.getByRole('button', { name: 'Cancelar' }).click()
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Editar término')
    await page.waitForTimeout(500)
    expect(await sinRecargar(page)).toBe(true)
    const recarga = page.waitForEvent('load')
    await page.getByRole('button', { name: 'Actualizar' }).click()
    await recarga
    expect(await versionQueSeVe(page)).toBe(VERSION_B)
  })
})
