/**
 * La pantalla de Copias: lo primero, cómo están los datos y el botón que toca; lo que pasa al traer una copia o al
 * deshacerlo, siempre en un solo sitio y sin contradecirse; y lo que casi nunca hace falta, plegado y con su estado a la
 * vista. Los datos son ficticios.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { crearDocumentada, descargarCopia, elegirCopia, importarFusionando, irA } from './ayudas'
import { copiaConAutoresDuplicados, copiaConObraEnPapelera, copiaConTerminos, juntarCopias } from './sinteticos'

const apartado = (page: Page, clave: string) => page.locator(`details[data-apartado="${clave}"]`)
const elegirArchivo = (page: Page) => page.locator('label', { hasText: 'Elegir archivo de copia…' })

test('empieza diciendo cuándo fue la última copia, y el recordatorio de arriba no lo repite', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-10T09:00:00') })
  await crearDocumentada(page)
  await descargarCopia(page)
  await crearDocumentada(page, { termino: 'otro término de prueba', obra: 'Segundo Tratado Inventado' })
  await page.clock.setSystemTime(new Date('2026-03-19T10:00:00'))

  await irA(page, 'inicio')
  await expect(page.locator('.aviso-recordatorio')).toBeVisible()
  await irA(page, 'copias')
  await expect(page.locator('.ultima-copia strong')).toHaveText('Última copia: hace 9 días.')
  await expect(page.locator('.aviso-recordatorio')).toHaveCount(0)
  // Y al salir de Copias sin haberla hecho, vuelve.
  await irA(page, 'borradores')
  await expect(page.locator('.aviso-recordatorio')).toBeVisible()
})

test('un solo botón principal, el paso siguiente: con el glosario por estrenar, elegir una copia; después, hacer una', async ({ page }) => {
  await irA(page, 'copias')
  const principal = page.locator('.vista-copias .primario')
  await expect(principal).toHaveText('Elegir archivo de copia…')
  await elegirCopia(page, copiaConTerminos(['término ficticio']))
  await expect(principal).toHaveText('Fusionar con mis datos')
  await principal.click()
  await expect(page.locator('.informe')).toBeVisible()
  await expect(principal).toHaveText('Hacer una copia')
})

test('«Cancelar» al elegir una copia deja la pantalla como estaba, con el foco en «Elegir archivo de copia…»', async ({ page }) => {
  await crearDocumentada(page)
  await elegirCopia(page, copiaConTerminos(['término ficticio']))
  await page.locator('.zona-importacion').getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.locator('.zona-importacion')).toBeEmpty()
  await expect(page.locator('input[type="file"]')).toBeFocused()
  await expect(elegirArchivo(page)).toBeInViewport()
})

test('el informe de una importación se quita al deshacerla, y lo que se dijo al deshacer, al importar otra: nunca dos que se contradigan', async ({
  page,
}) => {
  await importarFusionando(page, copiaConTerminos(['primero ficticio']))
  const informes = page.locator('.vista-copias .informe')
  await expect(informes).toHaveCount(1)
  await expect(informes).toContainText('Fusión terminada: 4 nuevos.')

  await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Deshacer la importación' }).click()
  await expect(informes).toHaveCount(1)
  await expect(informes).toContainText('Listo: tus datos vuelven a estar como antes de importar.')
  await expect(page.locator('.zona-deshacer')).toHaveText('No hay ninguna importación que deshacer.')

  await importarFusionando(page, copiaConTerminos(['segundo ficticio']))
  await expect(informes).toHaveCount(1)
  await expect(informes).toContainText('Fusión terminada: 4 nuevos.')
})

/** De cada estado que se ve («Fusión terminada…», «El navegador no se ha…»), cuánto se aparta su dibujo del centro de su primer renglón. */
const dibujosTorcidos = (page: Page) =>
  page.locator('.vista-copias .marca').evaluateAll((marcas) =>
    marcas.flatMap((marca) => {
      const dibujo = marca.querySelector('.i')!.getBoundingClientRect()
      const letra = document.createRange()
      letra.setStart(document.createTreeWalker(marca, NodeFilter.SHOW_TEXT).nextNode()!, 0)
      letra.collapse(true)
      const renglon = letra.getBoundingClientRect()
      const aparta = dibujo.top + dibujo.height / 2 - renglon.top - renglon.height / 2
      return Math.abs(aparta) <= 1 ? [] : [`${marca.textContent}: ${aparta} px`]
    }),
  )

test('el dibujo de cada estado va a la altura de su primer renglón', async ({ page }) => {
  const estados = page.locator('.vista-copias .marca')
  await importarFusionando(page, copiaConTerminos(['primero ficticio']))
  await expect(estados).toHaveCount(2)
  expect(await dibujosTorcidos(page)).toEqual([])
  await page.getByRole('button', { name: 'Deshacer la última importación' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Deshacer la importación' }).click()
  await expect(estados.first()).toContainText('Listo')
  await expect(estados).toHaveCount(2)
  expect(await dibujosTorcidos(page)).toEqual([])
})

test('si el informe no cabe en la pantalla, se abre por el principio, donde dice lo que ha pasado', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await irA(page, 'copias')
  await page.evaluate(() => (document.documentElement.dataset.letra = 'muy-grande'))
  // Con dos cosas que contar: una obra ha salido de la papelera, porque se usa, y hay dos autoras que parecen la misma.
  await elegirCopia(page, juntarCopias(copiaConObraEnPapelera(), copiaConAutoresDuplicados()))
  await page.getByRole('button', { name: 'Fusionar con mis datos' }).click()
  const informe = page.locator('.informe')
  await expect(informe).toBeFocused()
  const { y, height } = (await informe.boundingBox())!
  expect(height).toBeGreaterThan(480)
  expect(y).toBeGreaterThanOrEqual(0)
  expect(y).toBeLessThan(100)
})

/** Las fechas («18-12-2026 a las 16:04») y los tamaños («1,8 MB») que salen en dos renglones dentro de `algo`, y a qué ancho. */
const partidos = (algo: Locator, ancho: number) =>
  algo.evaluate((e, a) => {
    const letras: { nodo: Text; en: number }[] = []
    const paseo = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
    for (let n = paseo.nextNode() as Text | null; n; n = paseo.nextNode() as Text | null) for (let en = 0; en < n.length; en++) letras.push({ nodo: n, en })
    return [...(e.textContent ?? '').matchAll(/\d{2}-\d{2}-\d{4}(?= a las )|[\d,]+ (?:KB|MB|GB)/g)].flatMap((m) => {
      const alturas = letras.slice(m.index, m.index + m[0].length).map(({ nodo, en }) => {
        const letra = document.createRange()
        letra.setStart(nodo, en)
        letra.setEnd(nodo, en + 1)
        return Math.round(letra.getBoundingClientRect().top)
      })
      return new Set(alturas).size === 1 ? [] : [`${m[0]} a ${a} px`]
    })
  }, ancho)

test('ni una fecha ni un tamaño se parten entre dos renglones, a ningún ancho', async ({ page }) => {
  await importarFusionando(page, copiaConAutoresDuplicados())
  await irA(page, 'copias')
  await expect(page.getByText('Última importación: ')).toBeVisible()
  await page.locator('[data-apartado]').evaluateAll((todos) => todos.forEach((d) => ((d as HTMLDetailsElement).open = true)))
  // La copia elegida también dice de cuándo es. Y lo que ocupan los datos se sabe un poco después.
  await elegirCopia(page, copiaConTerminos(['Palabra ficticia']))
  await expect(page.getByText(/Espacio usado .* unos [\d,]+ [KMG]B/)).toBeVisible()
  const mal: string[] = []
  for (let width = 320; width <= 1280; width += 24) {
    await page.setViewportSize({ width, height: 800 })
    mal.push(...(await partidos(page.locator('#contenido'), width)))
  }
  expect(mal).toEqual([])
})

test('lo que casi nunca hace falta está plegado, dice cómo está y se queda como se deje al volver', async ({ page }) => {
  await irA(page, 'copias')
  const [instantaneas, duplicados] = [apartado(page, 'instantaneas'), apartado(page, 'duplicados')]
  await expect(instantaneas.locator('small')).toHaveText('Todavía no hay ninguna')
  await expect(duplicados.locator('small')).toHaveText('No se ha encontrado ninguno')
  for (const plegado of [instantaneas, duplicados]) await expect(plegado).not.toHaveAttribute('open')

  // Los duplicados se despliegan solos cuando los hay; las instantáneas, no.
  await importarFusionando(page, copiaConAutoresDuplicados())
  await expect(instantaneas.locator('small')).toHaveText('1 guardada; la última, hoy')
  await expect(instantaneas).not.toHaveAttribute('open')
  await expect(duplicados.locator('small')).toHaveText('1 grupo por revisar')
  await expect(duplicados).toHaveAttribute('open')

  // Se dejan al revés, y así siguen al volver.
  await instantaneas.locator('summary').click()
  await duplicados.locator('summary').click()
  await irA(page, 'borradores')
  await page.goBack()
  await expect(instantaneas).toHaveAttribute('open')
  await expect(duplicados).not.toHaveAttribute('open')
})
