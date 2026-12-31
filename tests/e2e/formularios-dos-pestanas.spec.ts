/**
 * El mismo formulario abierto en dos pestañas. Se anota en el mismo sitio, pero no se pierde lo de ninguna, se cierren en el orden que se
 * cierren y aunque el teléfono descarte la que no se ve. (Las demás combinaciones, sin navegador y con la 1.0.0 en una de ellas, en
 * tests/unit/borrador-dos-pestanas.test.ts.) Los datos son ficticios.
 */
import { expect, test, type Page } from '@playwright/test'
import { campo, guardarComoBorrador, importarFusionando, irA, type Destino } from './ayudas'
import { copiaParaEditar } from './sinteticos'

const RECUPERADO = 'Se recuperó lo que estabas escribiendo la última vez.'
const termino = (page: Page) => campo(page, 'termino').getByRole('combobox')
const cita = (page: Page) => campo(page, 'cita').getByRole('textbox')

/** Otra pestaña con la app, en esa pantalla. */
async function otraPestana(page: Page, destino: Destino): Promise<Page> {
  const otra = await page.context().newPage()
  await irA(otra, destino)
  await expect(otra.getByRole('heading', { level: 1 })).toBeVisible()
  return otra
}

/** Escribe en ese campo y espera a que esté anotado en el aparato. */
async function escribir(page: Page, clave: string, donde: ReturnType<typeof cita>, texto: string): Promise<void> {
  await donde.fill(texto)
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k) ?? '', `glosario-espiritual:formulario:${clave}`)).toContain(JSON.stringify(texto).slice(1, -1))
}

/** Como el teléfono cuando le falta memoria: se la lleva de golpe, sin que la app se entere. */
async function descartar(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page)
  const caida = page.waitForEvent('crash')
  cdp.send('Page.crash').catch(() => undefined)
  await caida
}

test('se empieza en una, se sigue en otra y la vieja se cierra la última: al volver está lo último que se escribió', async ({ page }) => {
  await irA(page, 'nueva')
  await escribir(page, 'nueva', cita(page), 'Primera frase inventada.')
  const nueva = await otraPestana(page, 'nueva')
  await expect(cita(nueva)).toHaveValue('Primera frase inventada.')
  await escribir(nueva, 'nueva', cita(nueva), 'Primera frase inventada. Y media hora más de trabajo, también inventada.')
  const otroDia = await otraPestana(page, 'inicio')
  await nueva.close()
  await page.close()

  await irA(otroDia, 'nueva')
  await expect(otroDia.getByText(RECUPERADO)).toBeVisible()
  await expect(cita(otroDia)).toHaveValue('Primera frase inventada. Y media hora más de trabajo, también inventada.')
})

test('dos definiciones a la vez: al terminar una sale la otra, aunque el teléfono haya descartado su pestaña, y ninguna se repite', async ({ page }) => {
  await irA(page, 'nueva')
  const otra = await otraPestana(page, 'nueva')
  await escribir(otra, 'nueva', termino(otra), 'término dos ficticio')
  await escribir(otra, 'nueva', cita(otra), 'Segunda cita inventada.')
  await escribir(page, 'nueva', termino(page), 'término uno ficticio')
  await escribir(page, 'nueva', cita(page), 'Primera cita inventada.')
  await guardarComoBorrador(page)
  await expect(page.locator('.avisos')).toContainText('Guardada como borrador')
  await descartar(otra)

  await irA(page, 'nueva')
  await expect(page.getByText(RECUPERADO)).toBeVisible()
  await expect(termino(page)).toHaveValue('término dos ficticio')
  await expect(cita(page)).toHaveValue('Segunda cita inventada.')
  await guardarComoBorrador(page)
  await irA(page, 'borradores')
  await expect(page.locator('.item-borrador')).toHaveCount(2)
  for (const n of ['uno', 'dos']) await expect(page.locator('.item-borrador', { hasText: `término ${n} ficticio` })).toHaveCount(1)

  // Terminadas las dos, no queda nada a medias.
  await irA(page, 'nueva')
  await expect(cita(page)).toHaveValue('')
  await expect(page.getByText(RECUPERADO)).toHaveCount(0)
})

test('«Cancelar» en la pestaña en la que no se ha escrito nada no quita lo que se escribió en la otra', async ({ page }) => {
  await importarFusionando(page, copiaParaEditar())
  const editar = { editar: 'terminos', id: 'prueba-termino-editar' } as const
  const variantes = (p: Page) => p.getByLabel('Variantes (una por línea)')
  const otra = await otraPestana(page, editar)
  await irA(page, editar)
  await expect(variantes(page)).toHaveValue('')
  await escribir(otra, 'terminos:prueba-termino-editar', variantes(otra), 'variante inventada uno\nvariante inventada dos')
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(variantes(page)).toHaveCount(0)
  await descartar(otra)

  await irA(page, editar)
  await expect(page.getByText(RECUPERADO)).toBeVisible()
  await expect(variantes(page)).toHaveValue('variante inventada uno\nvariante inventada dos')
})
