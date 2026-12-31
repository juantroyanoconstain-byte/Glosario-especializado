/**
 * Cómo se ve la app en este aparato (src/ui/apariencia.ts): el tema y el tamaño de la letra, que se eligen en Ajustes. Se
 * mira lo que se ve de verdad (el fondo, lo que mide la letra, el color que se le pide al navegador para su barra).
 */
import { expect, test, type Page } from '@playwright/test'
import { crearDocumentada, descargarCopia, irA, sinFecha } from './ayudas'

const opcion = (page: Page, nombre: string) => page.getByRole('radio', { name: nombre, exact: true })
const grupo = (page: Page, nombre: string) => page.getByRole('group', { name: nombre, exact: true })

/** Lo que se ve: si el fondo es claro u oscuro, si la barra del navegador lleva ese mismo color y lo que mide la letra. */
const seVe = (page: Page) =>
  page.evaluate(() => {
    const barra = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find((m) => !m.media || matchMedia(m.media).matches)
    const muestra = document.body.appendChild(document.createElement('p'))
    muestra.style.color = barra?.content ?? ''
    const color = getComputedStyle(muestra).color
    muestra.remove()
    const fondo = getComputedStyle(document.body).backgroundColor
    const [r = 0, g = 0, b = 0] = (fondo.match(/\d+/g) ?? []).map(Number)
    return {
      tema: r + g + b > 3 * 128 ? 'claro' : 'oscuro',
      barra: color === fondo ? 'a juego' : `${color}, y el fondo es ${fondo}`,
      letra: getComputedStyle(document.documentElement).fontSize,
    }
  })

/** Lo que haya guardado este navegador sobre cómo se ve la app. */
const guardado = (page: Page) => page.evaluate(() => Object.entries(localStorage).filter(([clave]) => /tema|letra/.test(clave)))

const CLARO = { tema: 'claro', barra: 'a juego', letra: '16px' }
const OSCURO = { tema: 'oscuro', barra: 'a juego', letra: '16px' }

test.describe('El tema', () => {
  test('sin elegir nada es el del aparato, y no se guarda nada', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await irA(page, 'ajustes')
    expect(await seVe(page)).toEqual(CLARO)
    await page.emulateMedia({ colorScheme: 'dark' })
    expect(await seVe(page)).toEqual(OSCURO)
    await expect(opcion(page, 'Automático')).toBeChecked()
    await expect(opcion(page, 'Normal')).toBeChecked()
    expect(await guardado(page)).toEqual([])
  })

  test('elegido uno, se ve al momento, manda sobre el del aparato y sigue al volver a abrir la app', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await irA(page, 'ajustes')
    await opcion(page, 'Oscuro').check()
    expect(await seVe(page)).toEqual(OSCURO)
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Primeros pasos')
    expect(await seVe(page)).toEqual(OSCURO)

    await page.emulateMedia({ colorScheme: 'dark' })
    await irA(page, 'ajustes')
    await expect(opcion(page, 'Oscuro')).toBeChecked()
    await opcion(page, 'Claro').check()
    expect(await seVe(page)).toEqual(CLARO)
    await page.reload()
    await expect(opcion(page, 'Claro')).toBeChecked()
    expect(await seVe(page)).toEqual(CLARO)

    // Volver a lo automático es no haber elegido nada.
    await opcion(page, 'Automático').check()
    expect(await seVe(page)).toEqual(OSCURO)
    await page.emulateMedia({ colorScheme: 'light' })
    expect(await seVe(page)).toEqual(CLARO)
    expect(await guardado(page)).toEqual([])
  })
})

test.describe('La letra', () => {
  test('grande o muy grande, crece toda la app; lo que se acaba de tocar no se mueve, y sigue así al recargar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await irA(page, 'ajustes')
    const arriba = async (nombre: string) => (await opcion(page, nombre).boundingBox())!.y
    for (const [nombre, letra] of [['Grande', '18px'], ['Muy grande', '20px']] as const) {
      await opcion(page, nombre).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const antes = await arriba(nombre)
      await opcion(page, nombre).check()
      expect(await seVe(page)).toEqual({ ...CLARO, letra })
      expect(Math.abs((await arriba(nombre)) - antes), nombre).toBeLessThan(4)
      await expect(opcion(page, nombre)).toBeFocused()
    }
    await page.reload()
    await expect(opcion(page, 'Muy grande')).toBeChecked()
    expect(await seVe(page)).toEqual({ ...CLARO, letra: '20px' })
    await opcion(page, 'Normal').check()
    expect(await seVe(page)).toEqual(CLARO)
    expect(await guardado(page)).toEqual([])
  })

  test('con el teclado: con las flechas se cambia de una a otra', async ({ page }) => {
    await irA(page, 'ajustes')
    await opcion(page, 'Normal').focus()
    await page.keyboard.press('ArrowDown')
    await expect(opcion(page, 'Grande')).toBeFocused()
    expect((await seVe(page)).letra).toBe('18px')
    await page.keyboard.press('ArrowUp')
    expect((await seVe(page)).letra).toBe('16px')
    // Son dos grupos: cambiar la letra no toca el tema.
    await expect(grupo(page, 'Colores').getByRole('radio', { checked: true })).toHaveCount(1)
    await expect(opcion(page, 'Automático')).toBeChecked()
  })
})

test('lo que se elige es de este aparato: las demás pestañas se ponen al día solas, y las copias no lo llevan', async ({ page, context }) => {
  await crearDocumentada(page)
  const antes = sinFecha((await descargarCopia(page)).texto)
  const otra = await context.newPage()
  await irA(otra, 'ajustes')
  await irA(page, 'ajustes')
  await opcion(page, 'Oscuro').check()
  await opcion(page, 'Grande').check()
  await expect.poll(() => seVe(otra)).toEqual({ ...OSCURO, letra: '18px' })
  await expect(opcion(otra, 'Oscuro')).toBeChecked()
  await expect(opcion(otra, 'Grande')).toBeChecked()
  // Y al volver a lo de antes, también.
  await opcion(page, 'Automático').check()
  await expect(opcion(otra, 'Automático')).toBeChecked()
  await expect.poll(() => seVe(otra)).toEqual({ ...CLARO, letra: '18px' })
  await otra.close()

  await opcion(page, 'Claro').check()
  expect(sinFecha((await descargarCopia(page)).texto)).toEqual(antes)
})

test.describe('Si el navegador falla', () => {
  test('lo guardado no vale: como si no se hubiera elegido nada', async ({ page }) => {
    const errores: string[] = []
    page.on('pageerror', (e) => errores.push(e.message))
    await irA(page, 'ajustes')
    await opcion(page, 'Oscuro').check()
    await opcion(page, 'Grande').check()
    // Las claves son las suyas: se les pone algo que no es ninguna de las opciones.
    await page.evaluate(() => {
      for (const clave of Object.keys(localStorage)) if (/tema|letra/.test(clave)) localStorage.setItem(clave, 'raro "><')
    })
    await page.reload()
    await expect(opcion(page, 'Automático')).toBeChecked()
    await expect(opcion(page, 'Normal')).toBeChecked()
    expect(await seVe(page)).toEqual(CLARO)
    expect(errores).toEqual([])
  })

  test('no deja guardar: se ve lo elegido mientras la app siga abierta, y se dice que no se recordará', async ({ page }) => {
    const errores: string[] = []
    page.on('pageerror', (e) => errores.push(e.message))
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('No se puede leer (prueba).', 'SecurityError')
        },
      })
    })
    await irA(page, 'ajustes')
    await expect(opcion(page, 'Automático')).toBeChecked()
    await opcion(page, 'Oscuro').check()
    expect(await seVe(page)).toEqual(OSCURO)
    await expect(page.locator('.avisos')).toContainText('no deja guardarlo')
    await page.getByRole('link', { name: 'Copias', exact: true }).first().click()
    await page.goBack()
    await expect(opcion(page, 'Oscuro')).toBeChecked()
    expect(await seVe(page)).toEqual(OSCURO)
    expect(errores).toEqual([])
  })
})
