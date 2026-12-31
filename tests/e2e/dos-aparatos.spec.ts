/**
 * Dos aparatos que parten de lo mismo, hacen cada uno lo suyo y se pasan las copias: en los dos órdenes, al final se ve lo mismo en los dos.
 * Cada aparato es un contexto del navegador, con sus datos aparte; todo se hace en la pantalla y todo es ficticio.
 */
import { expect, test, type Browser, type Page } from '@playwright/test'
import { leerCopia } from '../../src/datos/formato2'
import { copiaDe, deLosDosAparatos, terminoDe } from './aparatos'
import { borrarDefinicionDe, crearDocumentada, descargarCopia, editarCitaDe, importarFusionando, irA, nombresEnLaLista, vaciarPapelera } from './ayudas'

const [ISLA, LAGO, MONTE] = ['isla-de-mentira', 'lago-inventado', 'monte-ficticio']

/** Un aparato que solo tiene lo que trae esa copia. */
async function aparatoCon(browser: Browser, texto: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage()
  await importarFusionando(page, texto)
  return page
}

const copia = async (page: Page): Promise<string> => (await descargarCopia(page)).texto

/** Lo que hay guardado, se vea o no, sin lo que cambia en cada copia. */
async function guardado(page: Page) {
  const leida = await leerCopia(await copia(page))
  if (!leida.ok) throw new Error(leida.error)
  return { crudo: leida.crudo, listas: leida.listas }
}

/** Lo que dice cada pantalla, letra por letra. */
async function loQueSeVe(page: Page): Promise<string[]> {
  const dichas: string[] = []
  for (const destino of ['glosarioConLosQueFaltan', 'borradores', 'papelera', 'mas', ...[ISLA, LAGO, MONTE].map((termino) => ({ termino }))] as const) {
    await irA(page, 'ajustes')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ajustes')
    await irA(page, destino)
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Ajustes')
    dichas.push(await page.locator('#contenido').innerText())
  }
  return dichas
}

/** Lo que cuenta de cada cosa, por su nombre, el informe que se acaba de hacer. */
const loQueCuenta = (page: Page) => page.locator('.zona-importacion .lo-que-cambio :is(li, .lo-que-cambio > p) > span')

/** En uno: se borra un término y se vacía la papelera; y se corrige la cita de otro. */
async function loDelPrimero(page: Page, isla: string): Promise<void> {
  await irA(page, { editar: 'terminos', id: isla })
  await page.getByRole('button', { name: 'Mandar a la papelera' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(page.locator('.avisos')).toContainText('Ya está en la papelera.')
  await irA(page, 'glosario')
  await expect(nombresEnLaLista(page)).toHaveText(['lago inventado', 'monte ficticio'])
  await vaciarPapelera(page)
  await editarCitaDe(page, MONTE!, 'Cita del monte, corregida en el primero.')
}

/** En el otro, después: a ese término se le añade una definición, se corrige de otra manera esa misma cita y se borra una definición más. */
async function loDelSegundo(page: Page): Promise<void> {
  await crearDocumentada(page, { termino: 'isla de mentira', obra: 'Segundo Tratado Inventado', autor: 'Otra Autora Ficticia', cita: 'Cita de la isla, añadida en el segundo.' })
  await editarCitaDe(page, MONTE!, 'Cita del monte, corregida después en el segundo.')
  await borrarDefinicionDe(page, LAGO!)
}

test('lo que cada uno hizo por su lado queda igual en los dos, se pasen las copias en el orden que se pasen', async ({ browser }) => {
  const base = deLosDosAparatos()
  const texto = await copiaDe(base)
  const [primero, segundo] = [await aparatoCon(browser, texto), await aparatoCon(browser, texto)]
  await loDelPrimero(primero, terminoDe(base, 'isla de mentira'))
  await loDelSegundo(segundo)
  const [delPrimero, delSegundo] = [await copia(primero), await copia(segundo)]

  // Cruzadas: cada uno trae la que el otro hizo antes de traer nada.
  await importarFusionando(primero, delSegundo)
  await importarFusionando(segundo, delPrimero)

  // El informe de cada uno dice lo que ha cambiado en él, y no lo que ya había hecho allí el dueño.
  const SIGUE_LA_ISLA = 'El término «isla de mentira» se vació de la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.'
  await expect(loQueCuenta(primero)).toHaveText([
    'La definición «Cita inventada para las pruebas.» está en la papelera: en la copia estaba borrada.',
    'La definición «Cita del monte, corregida después en el segundo.» ha cambiado por lo que traía la copia: cita literal.',
    SIGUE_LA_ISLA,
    'Una definición nueva.',
    'Un documento nuevo.',
    'Un autor nuevo.',
  ])
  await expect(loQueCuenta(segundo)).toHaveText([
    `${SIGUE_LA_ISLA} Una definición suya ya no se ve: se vació con él.`,
    'Una definición decía otra cosa en la copia: se ha quedado lo de aquí, que era más reciente.',
  ])

  // De lo que han cambiado los dos vale lo último; y lo que uno añadió se sigue viendo, aunque el otro hubiera vaciado su término.
  await irA(primero, { termino: MONTE! })
  await expect(primero.locator('.tarjeta blockquote.cita')).toHaveText('«Cita del monte, corregida después en el segundo.»')
  await irA(primero, { termino: ISLA! })
  await expect(primero.locator('.tarjeta blockquote.cita')).toHaveText(['«Cita de la isla, añadida en el segundo.»'])
  await irA(primero, 'papelera')
  await expect(primero.getByText('1 elemento, y 1 en uso', { exact: true })).toBeVisible()
  await expect(primero.locator('.lista-papelera')).toContainText(
    ['Cita inventada para las pruebas.', 'El término «isla de mentira» se vació de la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.'],
  )

  const visto = await loQueSeVe(primero)
  const datos = await guardado(primero)
  expect(await loQueSeVe(segundo)).toEqual(visto)
  expect(await guardado(segundo)).toEqual(datos)

  // Una detrás de otra, empezando por cada uno: primero lo junta uno y el otro trae lo que ya está junto.
  for (const [a, b] of [[delPrimero, delSegundo], [delSegundo, delPrimero]] as const) {
    const [uno, otro] = [await aparatoCon(browser, a), await aparatoCon(browser, b)]
    await importarFusionando(uno, b)
    await importarFusionando(otro, await copia(uno))
    for (const page of [uno, otro]) {
      expect(await loQueSeVe(page)).toEqual(visto)
      expect(await guardado(page)).toEqual(datos)
      await page.context().close()
    }
  }

  // Y ya no queda nada que pasarse.
  await importarFusionando(primero, await copia(segundo))
  await expect(primero.locator('.informe')).toContainText('la copia no cambiaba nada')
  await expect(loQueCuenta(primero)).toHaveCount(0)
})
