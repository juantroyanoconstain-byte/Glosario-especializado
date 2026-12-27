/**
 * Las preguntas de la app (confirmar, en src/ui/avisos.ts) cuando no caben enteras: un teléfono pequeño con la letra muy
 * grande, uno tumbado, la página ampliada… Se abren por el principio, se desplazan por dentro y ni se salen de la pantalla ni
 * esconden sus botones o lo que se avisa desde ellas. Los datos son ficticios.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { elegirCopia, importarFusionando, irA } from './ayudas'
import { copiaConTerminos } from './sinteticos'

const dialogo = (page: Page) => page.getByRole('dialog', { name: '¿Reemplazar todos tus datos?' })
const boton = (page: Page, nombre: string) => dialogo(page).getByRole('button', { name: nombre })

/** Abre la pregunta más larga: la de reemplazarlo todo por una copia, que lleva además un botón para guardar antes lo actual. */
async function preguntar(page: Page): Promise<void> {
  await importarFusionando(page, copiaConTerminos(['Aflicción inventada']))
  await irA(page, 'copias')
  await elegirCopia(page, copiaConTerminos(['Zozobra de mentira']), 'glosario-de-prueba-con-un-nombre-bastante-largo.json')
  await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
  await expect(dialogo(page)).toBeVisible()
}

/** Si algo se ve entero, dentro de la pantalla y sin nada encima (tampoco los botones de la pregunta). */
const seVeEntero = (algo: Locator) =>
  algo.evaluate((e) => {
    const { top, bottom, left, right } = e.getBoundingClientRect()
    const suyo = (x: number, y: number) => e.contains(document.elementFromPoint(x, y))
    const medio = (left + right) / 2
    return top >= 0 && bottom <= innerHeight && left >= 0 && right <= innerWidth && suyo(medio, top + 4) && suyo(medio, bottom - 4)
  })

const TAMANOS = [
  { nombre: 'un teléfono pequeño con la letra muy grande', width: 320, height: 568, letra: 'muy-grande' },
  { nombre: 'un teléfono tumbado', width: 740, height: 340, letra: 'normal' },
]

for (const { nombre, width, height, letra } of TAMANOS) {
  test(`en ${nombre}, la pregunta se abre por el principio, con sus botones a la vista, y lo demás se lee desplazándola`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.addInitScript((l) => localStorage.setItem('glosario-espiritual:letra', l), letra)
    await preguntar(page)

    // No cabe entera, pero el cuadro no se sale de la pantalla: se desplaza por dentro.
    const caja = (await dialogo(page).boundingBox())!
    expect(caja.y).toBeGreaterThanOrEqual(0)
    expect(caja.y + caja.height).toBeLessThanOrEqual(height)
    expect(await dialogo(page).evaluate((d) => d.scrollHeight - d.clientHeight)).toBeGreaterThan(20)

    expect(await seVeEntero(dialogo(page).getByRole('heading'))).toBe(true)
    await expect(boton(page, 'Cancelar')).toBeFocused()
    for (const n of ['Reemplazar mis datos', 'Cancelar']) expect(await seVeEntero(boton(page, n)), n).toBe(true)

    // Con el teclado se llega a lo que quedaba más abajo, y los botones no lo tapan.
    const descargar = boton(page, 'Descargar copia de lo actual')
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(descargar).toBeFocused()
    expect(await seVeEntero(descargar)).toBe(true)

    // Lo que se avisa desde ella también se ve, y los botones siguen estando.
    await page.keyboard.press('Enter')
    const mensaje = dialogo(page).locator('.aviso')
    await expect(mensaje).toContainText('Copia descargada')
    expect(await seVeEntero(mensaje)).toBe(true)
    expect(await seVeEntero(boton(page, 'Cancelar'))).toBe(true)
  })
}

test('con la página muy ampliada, los botones van al final para no tapar lo que se pregunta, y el foco empieza en el título', async ({ page }) => {
  await preguntar(page)
  await boton(page, 'Cancelar').click()
  // Lo que queda de una pantalla de 1 280 × 1 024 al 400 %.
  await page.setViewportSize({ width: 320, height: 256 })
  await page.getByRole('button', { name: 'Reemplazar mis datos' }).click()
  const titulo = dialogo(page).getByRole('heading')
  await expect(titulo).toBeFocused()
  expect(await seVeEntero(titulo)).toBe(true)
  for (const n of ['Descargar copia de lo actual', 'Reemplazar mis datos', 'Cancelar']) {
    await page.keyboard.press('Tab')
    await expect(boton(page, n)).toBeFocused()
    expect(await seVeEntero(boton(page, n)), n).toBe(true)
  }
  await page.keyboard.press('Enter')
  await expect(dialogo(page)).toHaveCount(0)
  await expect(page.locator('.maneras')).toBeVisible()
})
