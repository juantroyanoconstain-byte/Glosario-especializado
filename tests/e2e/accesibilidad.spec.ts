import { expect, test } from '@playwright/test'
import { campo, FICTICIA, rellenarDefinicion } from './ayudas'

test.describe('Los campos, con un lector de pantalla', () => {
  test('la ayuda de cada opción se oye con su opción', async ({ page }) => {
    await page.goto('#/nueva')
    await page.locator('details[data-seccion="verificacion"]').evaluate((el) => ((el as HTMLDetailsElement).open = true))
    const estado = campo(page, 'estado')
    for (const [opcion, ayuda] of [
      ['Sin verificar', 'Aún no la comparé con la fuente.'],
      ['Por cotejar', 'Pendiente de comparar con el original o con la edición.'],
      ['Verificada', 'La comparé palabra por palabra con la fuente.'],
    ] as const) {
      await expect(estado.getByRole('radio', { name: opcion, exact: true })).toHaveAccessibleDescription(ayuda)
    }
  })

  test('en un intervalo de años se oye de qué año es cada «a. C.»', async ({ page }) => {
    await rellenarDefinicion(page, { ...FICTICIA, anio: '' })
    const fecha = campo(page, 'fechaObra')
    await fecha.getByLabel('Precisión').selectOption('intervalo')
    const eras = fecha.getByRole('checkbox', { name: 'a. C.' })
    await expect(eras).toHaveCount(2)
    await expect(eras.first()).toHaveAccessibleDescription('Desde el año')
    await expect(eras.last()).toHaveAccessibleDescription('hasta el año')
  })

  test('cómo queda la fecha se dice al dejar de escribir, y solo si cambió', async ({ page }) => {
    await page.clock.install()
    await rellenarDefinicion(page, { ...FICTICIA, anio: '' })
    const fecha = campo(page, 'fechaObra')
    await fecha.getByLabel('Precisión').selectOption('anio')
    // Desde aquí, el reloj de la página solo avanza cuando lo dice la prueba. Se deja pasar lo que se dice al elegir «Año».
    await page.clock.pauseAt(Date.now() + 60 * 60_000)
    await page.clock.runFor(6000)
    const anio = fecha.getByLabel('Año', { exact: true })
    const enVozAlta = fecha.locator('[aria-live="polite"]')
    await expect(enVozAlta).toHaveText('')

    // Escribiendo se ve al momento, pero no se dice nada.
    await anio.pressSequentially('1900')
    await expect(fecha.locator('.vista-previa')).toHaveText('Se mostrará: «1900».')
    await expect(fecha.locator('.vista-previa')).not.toHaveAttribute('aria-live')
    await expect(enVozAlta).toHaveText('')
    await page.clock.runFor(600)
    await expect(enVozAlta).toHaveText('')
    await page.clock.runFor(200)
    await expect(enVozAlta).toHaveText('Fecha del texto: 1900')

    // Lo dicho se quita a los pocos segundos, aunque entretanto se siga escribiendo.
    await anio.press('Backspace')
    await anio.press('0')
    await page.clock.runFor(6000)
    await expect(enVozAlta).toHaveText('')

    // Si queda como estaba, no se repite; si cambia, sí se dice.
    await anio.press('Backspace')
    await anio.press('0')
    await page.clock.runFor(1000)
    await expect(enVozAlta).toHaveText('')
    await anio.press('Backspace')
    await anio.press('1')
    await page.clock.runFor(1000)
    await expect(enVozAlta).toHaveText('Fecha del texto: 1901')
  })
})

test.describe('El campo con el foco', () => {
  for (const [width, height] of [[390, 844], [1280, 700]] as const) {
    test(`al llegar con el tabulador a un campo alto, la barra de guardar no tapa ni una parte (${width}×${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('#/nueva')
      const cita = campo(page, 'cita').getByRole('textbox')
      const barra = page.locator('.acciones-formulario')
      // El foco está en el campo de antes, y media «Cita literal» queda debajo de la barra.
      await campo(page, 'obra').getByRole('combobox').focus()
      await cita.evaluate((el) => {
        const tope = document.querySelector('.acciones-formulario')!.getBoundingClientRect().top
        window.scrollBy(0, el.getBoundingClientRect().bottom - el.clientHeight / 2 - tope)
      })
      const donde = async () => {
        const [c, b] = await Promise.all([cita.boundingBox(), barra.boundingBox()])
        return { arriba: c!.y, sobra: c!.y + c!.height - b!.y }
      }
      expect((await donde()).sobra).toBeGreaterThan(20)

      await page.keyboard.press('Tab')
      await expect(cita).toBeFocused()
      expect((await donde()).sobra).toBeLessThanOrEqual(0)
      expect((await donde()).arriba).toBeGreaterThanOrEqual(0)
    })
  }
})
