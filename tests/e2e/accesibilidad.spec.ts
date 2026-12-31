import { expect, test } from '@playwright/test'
import { campo, cargarCuatroFuentes, FICTICIA, irA, rellenarDefinicion, rutaDe, type Destino } from './ayudas'
import { SLUG_FUENTES } from './sinteticos'

test.describe('Los campos, con un lector de pantalla', () => {
  test('la ayuda de cada opción se oye con su opción', async ({ page }) => {
    await irA(page, 'nueva')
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

test('el texto que se va a copiar tiene un papel, además de su etiqueta: si no, puede callarse', async ({ page }) => {
  await cargarCuatroFuentes(page)
  await irA(page, { termino: SLUG_FUENTES })
  await page.getByRole('button', { name: /^Copiar la cita de / }).first().click()
  await expect(page.getByRole('dialog').getByRole('group', { name: 'Texto que se copiará' })).toContainText('Cita inventada')
})

test.describe('El campo con el foco', () => {
  for (const [width, height] of [[390, 844], [1280, 700]] as const) {
    test(`al llegar con el tabulador a un campo alto, la barra de guardar no tapa ni una parte (${width}×${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await irA(page, 'nueva')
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

test.describe('El aro del foco', () => {
  test('se ve en todo lo que se recorre con el tabulador, y no tapa las letras de lo que señala', async ({ page }) => {
    await cargarCuatroFuentes(page)
    await page.setViewportSize({ width: 390, height: 844 })
    const PANTALLAS = [['glosario', 'Glosario'], [{ termino: SLUG_FUENTES }, 'palabra ficticia'], ['nueva', 'Añadir definición']] satisfies [Destino, string][]
    for (const [destino, titulo] of PANTALLAS) {
      await irA(page, destino)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(titulo)
      await page.evaluate(() => (document.querySelector('.saltar') as HTMLElement).focus())
      const [sinAro, tapadas]: [string[], string[]] = [[], []]
      let paradas = 0
      for (;;) {
        await page.keyboard.press('Tab')
        const parada = await page.evaluate(() => {
          const e = document.activeElement
          if (!e || e === document.body) return null
          // (El del buscador va en la caja, que lleva dentro el campo y su lupa; el de una opción, en su recuadro.)
          const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(e.closest('.entrada, .opciones > .opcion') ?? e)
          // Si va por dentro (lo que llega de lado a lado), ocupa los primeros píxeles del borde hacia dentro.
          const dentro = outlineStyle === 'none' ? 0 : Math.max(0, -Number.parseFloat(outlineOffset))
          const caja = e.getBoundingClientRect()
          const letras = document.createRange()
          letras.selectNodeContents(e)
          const tapa = [...letras.getClientRects()].some((r) => r.width > 1 && (r.left < caja.left + dentro || r.right > caja.right - dentro))
          return { que: `${e.tagName} «${e.textContent!.trim()}»`, tapa: tapa && !e.matches('input, select, textarea'), hayAro: Number.parseFloat(outlineWidth) >= 2 }
        })
        if (!parada) break
        paradas++
        if (!parada.hayAro) sinAro.push(parada.que)
        if (parada.tapa) tapadas.push(parada.que)
      }
      expect(paradas, rutaDe(destino)).toBeGreaterThan(9)
      expect(sinAro, rutaDe(destino)).toEqual([])
      expect(tapadas, rutaDe(destino)).toEqual([])
    }
  })
})
