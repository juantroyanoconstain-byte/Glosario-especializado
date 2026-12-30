/**
 * Inicio, con algo ya en el glosario: el buscador, lo que queda pendiente y los avisos. (Con el glosario vacío, los
 * «Primeros pasos», se prueba en consulta.spec.ts.) Y la página de un autor, a la que se llega desde el buscador.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { crearDocumentada, descargarCopia, direccionDe, editarCitaDe, importarFusionando, irA, SLUG } from './ayudas'
import { copiaConTerminos, copiaSintetica } from './sinteticos'

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const pendientes = (page: Page) => page.locator('.pendientes')
const avisos = (page: Page) => page.locator('.avisos-inicio')

test('«Pendientes» dice cuántos borradores hay y lleva a ellos; sin ninguno, «Todo al día»', async ({ page }) => {
  await importarFusionando(page, copiaConTerminos(['abrigo ficticio']))
  await irA(page, 'inicio')
  await expect(titulo(page)).toHaveText('Inicio')
  await expect(pendientes(page)).toContainText('Todo al día')
  await expect(pendientes(page).getByRole('link')).toHaveCount(0)

  await importarFusionando(page, copiaConTerminos(['abrigo ficticio'], ['cántaro ficticio', 'dedal ficticio']))
  await irA(page, 'inicio')
  await expect(pendientes(page)).not.toContainText('Todo al día')
  await expect(pendientes(page).getByRole('link')).toHaveText(/^Borradores\s*2$/)
  await pendientes(page).getByRole('link').click()
  await expect(page).toHaveURL(direccionDe('borradores'))
  await expect(titulo(page)).toHaveText('Borradores')
})

test.describe('La última copia', () => {
  test.use({ timezoneId: 'UTC' })

  test('se dice si hay cambios que no están en ninguna; y no se repite cuando ya lo dice el aviso de arriba', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-03-02T10:00:00Z') })
    await crearDocumentada(page)
    await irA(page, 'inicio')
    await expect(avisos(page).getByRole('link')).toContainText('Aún no has hecho ninguna copia')

    await descargarCopia(page)
    await irA(page, 'inicio')
    await expect(pendientes(page)).toBeVisible()
    await expect(avisos(page)).toHaveCount(0)

    await page.clock.setSystemTime(new Date('2026-03-04T10:00:00Z'))
    await editarCitaDe(page, SLUG, 'Cita inventada y cambiada después de la copia.')
    await irA(page, 'inicio')
    await expect(avisos(page).getByRole('link')).toContainText('Última copia: hace 2 días')
    await expect(page.locator('.aviso-recordatorio')).toHaveCount(0)

    // Pasada una semana, lo recuerda el aviso de arriba, que sale en todas las pantallas.
    await page.clock.setSystemTime(new Date('2026-03-20T10:00:00Z'))
    await irA(page, 'borradores')
    await expect(page.locator('.aviso-recordatorio')).toBeVisible()
    await irA(page, 'inicio')
    await expect(pendientes(page)).toBeVisible()
    await expect(avisos(page)).toHaveCount(0)

    // Si se deja para luego, lo dice Inicio: ahí mismo, y la próxima vez que se entra.
    await page.locator('.aviso-recordatorio').getByRole('button', { name: 'Ahora no' }).click()
    await expect(avisos(page).getByRole('link')).toContainText('Última copia: hace 18 días')
    await expect(titulo(page)).toBeFocused()
    await irA(page, 'borradores')
    await irA(page, 'inicio')
    await expect(avisos(page).getByRole('link')).toContainText('Última copia: hace 18 días')

    // Y si toca recordarlo de nuevo estando en Inicio (la app se quedó abierta), tampoco se dice dos veces.
    await page.clock.setSystemTime(new Date('2026-03-28T10:00:00Z'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(page.locator('.aviso-recordatorio')).toBeVisible()
    await expect(avisos(page)).toHaveCount(0)
    await page.locator('.aviso-recordatorio').getByRole('button', { name: 'Ahora no' }).click()
    await avisos(page).getByRole('link').click()
    await expect(titulo(page)).toHaveText('Copias')
  })
})

test('en una tableta empieza en la misma línea que el aviso de arriba, como las demás pantallas', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 })
  await importarFusionando(page, copiaConTerminos(['abrigo ficticio']))
  const orilla = async (algo: Locator) => (await algo.boundingBox())!.x
  for (const pantalla of ['inicio', 'glosario'] as const) {
    await irA(page, pantalla)
    await expect(titulo(page)).toHaveText(pantalla === 'inicio' ? 'Inicio' : 'Glosario')
    expect(await orilla(page.locator('.entrada:visible')), pantalla).toBe(await orilla(page.locator('.aviso-instalar')))
  }
})

test('mientras se busca, los resultados ocupan el sitio de lo demás, que vuelve al borrar', async ({ page }) => {
  await importarFusionando(page, copiaConTerminos(['abrigo ficticio', 'brújula ficticia']))
  await irA(page, 'inicio')
  await expect(pendientes(page)).toBeVisible()
  await page.getByLabel('Buscar').fill('brujula')
  await expect(page.locator('[data-grupo="terminos"] a.termino')).toHaveCount(1)
  // Aunque se escriba sin tilde, se señala la palabra tal como está escrita.
  await expect(page.locator('[data-grupo="terminos"] mark')).toHaveText('brújula')
  await expect(pendientes(page)).toBeHidden()
  await page.getByLabel('Buscar').fill('')
  await expect(pendientes(page)).toBeVisible()
})

test('la página de un autor con muchas definiciones se pinta por partes, y al volver a ella se sigue por donde se iba', async ({ page }) => {
  // Cien autores y diez mil definiciones: cien de cada uno.
  await importarFusionando(page, copiaSintetica(10_000))
  await irA(page, 'inicio')
  await page.getByLabel('Buscar').fill('autor sintético 7')
  await page.locator('[data-grupo="autores"] a').filter({ hasText: /^Autor Sintético 7(?!\d)/ }).click()
  await expect(titulo(page)).toHaveText('Autor Sintético 7')
  await expect(page.getByRole('heading', { name: 'Sus definiciones (100)' })).toBeVisible()
  const tarjetas = page.locator('.tarjeta')
  expect(await tarjetas.count()).toBeLessThan(100)

  const lejos = tarjetas.nth(70)
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(lejos).toBeVisible({ timeout: 500 })
  }).toPass()
  const enlace = lejos.locator('.tarjeta-termino a')
  await enlace.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  const donde = (await enlace.boundingBox())!.y
  await enlace.click()
  await expect(titulo(page)).not.toHaveText('Autor Sintético 7')
  await page.goBack()
  await expect(titulo(page)).toHaveText('Autor Sintético 7')
  await expect(enlace).toBeFocused()
  expect(Math.abs((await enlace.boundingBox())!.y - donde)).toBeLessThanOrEqual(1)
})
