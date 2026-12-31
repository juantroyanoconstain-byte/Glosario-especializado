/**
 * El recorrido entero, como lo hará el dueño: su glosario de la 1.0.0 (los datos congelados de tests/datos/v1) se abre con la app de ahora, trabaja
 * un rato en él, se lleva una copia a otro aparato, sigue allí y la trae de vuelta. También con dos pestañas a la vez y con una pestaña vieja
 * abierta al actualizar. Cada paso por separado, con todos sus casos, lo miran otras pruebas; aquí, que uno detrás de otro no se pierde nada
 * y que en todas partes se ve lo mismo. Todo se hace en la pantalla y todo es ficticio.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { NOMBRE_BD } from '../../src/datos/bd'
import { basesV1, copiaV1, formulariosV1, huellasV1, ponerLoDeLaV1, textoCopiaV1, type FilaV1 } from '../datos/v1/cargar'
import {
  campo,
  contenidoDe,
  descargarCopia,
  direccionDe,
  enElMenuDe,
  EN_UNA_FICHA,
  guardado,
  guardar,
  importarFusionando,
  irA,
  loQueSeVe,
  nombresEnLaLista,
  pestanaVieja,
  rellenarDefinicion,
  type Vieja,
} from './ayudas'

const { datos } = copiaV1()
const vivos = (filas: readonly FilaV1[]) => filas.filter((x) => x.borradoEn === null)

/** De esa foto, la definición cuya cita empieza por «Cita inventada A01…». */
const laDe = (numero: string): string => datos.definiciones.find((d) => (d['cita'] as string).startsWith(`Cita inventada ${numero}`))!.id

/** «palabra ficticia»: cinco definiciones, y dos preferidas, una en cada acepción. */
const PALABRA = 'palabra-ficticia'
const [PRIMERA, PREFERIDA, FIGURADA, ULTIMA] = [laDe('A01'), laDe('A04'), laDe('A03'), laDe('A05')]
/** El primero de dos términos que se llaman igual, salvo las mayúsculas. */
const MUESTRA = huellasV1().ix.terminos[0]!
/** Está en la papelera con dos de sus definiciones; la tercera se había borrado antes, sola. */
const { termino: BORRADO, definicionesArrastradas, definicionBorradaAManoAntes } = huellasV1().i
const { edicionDeDefinicion } = formulariosV1().casos

const titulo = (page: Page) => page.getByRole('heading', { level: 1 })
const tarjetas = (page: Page) => page.locator('.tarjeta')
const tarjeta = (page: Page, definicion: string): Locator => page.locator(`.tarjeta[data-definicion="${definicion}"]`)
const cita = (page: Page, definicion: string) => tarjeta(page, definicion).locator('blockquote.cita')
const preferida = (page: Page, definicion: string) => tarjeta(page, definicion).getByText('preferida', { exact: true })
const mensaje = (page: Page) => page.locator('.avisos .aviso-exito').last()
const dialogo = (page: Page) => page.getByRole('dialog')
/** Lo que cuenta de cada cosa, por su nombre, el informe que se acaba de hacer. */
const loQueCuenta = (page: Page) => page.locator('.zona-importacion .lo-que-cambio :is(li, .lo-que-cambio > p) > span')

/** Abre la app desde cero. */
async function abrirLaApp(page: Page): Promise<void> {
  await page.goto('./')
  await expect(titulo(page)).toBeVisible()
}

/** Corrige la cita de una definición desde su tarjeta, que está a la vista. */
async function corregir(page: Page, definicion: string, texto: string): Promise<void> {
  await enElMenuDe(tarjeta(page, definicion), 'Editar')
  await campo(page, 'cita').getByRole('textbox').fill(texto)
  await guardar(page)
  await expect(cita(page, definicion)).toHaveText(`«${texto}»`)
}

/** Desde su tarjeta, que está a la vista. */
async function mandarALaPapelera(page: Page, definicion: string): Promise<void> {
  await enElMenuDe(tarjeta(page, definicion), 'Mandar a la papelera')
  await dialogo(page).getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(tarjeta(page, definicion)).toHaveCount(0)
}

/** En Copias, «Unir» los dos que se llaman igual: abre la pregunta. */
async function pedirUnirLasMuestras(page: Page): Promise<Locator> {
  await irA(page, 'copias')
  const grupo = page.getByRole('group', { name: /^Término: «término de muestra»/i })
  await grupo.locator(`input[value="${MUESTRA}"]`).check()
  await grupo.getByRole('button', { name: /^Unir / }).click()
  return dialogo(page)
}

/** Las pantallas y las fichas que se comparan de un sitio a otro. */
const SE_MIRAN = [PALABRA, MUESTRA, BORRADO, 'vocablo-imaginario', 'termino-escrito-a-medias-ficticio']

test('de la 1.0.0 a la de ahora: se ve todo, se trabaja un rato, y la copia entra en otro aparato y vuelve sin perder nada', async ({ page, browser }) => {
  await test.step('se abre con todo, y lo que se quedó a medias se termina', async () => {
    await ponerLoDeLaV1(page)
    await abrirLaApp(page)
    await irA(page, 'glosarioConLosQueFaltan')
    await expect(nombresEnLaLista(page)).toHaveCount(vivos(datos.terminos).length)
    expect(await contenidoDe((await descargarCopia(page)).texto)).toEqual(await contenidoDe(textoCopiaV1()))

    await irA(page, 'nueva')
    await expect(page.getByText('Se recuperó lo que estabas escribiendo la última vez.')).toBeVisible()
    await guardar(page)
    await expect(titulo(page)).toHaveText('término escrito a medias ficticio')
    await expect(page.locator('.tarjeta blockquote.cita')).toHaveText('«Cita inventada a medias: texto de relleno que se quedó sin guardar.»')
  })

  await test.step('se corrige una cita y se cambia la preferida', async () => {
    await irA(page, { termino: PALABRA })
    await corregir(page, PRIMERA, 'Cita inventada A01, corregida en la versión nueva.')
    await enElMenuDe(tarjeta(page, PRIMERA), 'Marcar como preferida')
    await expect(preferida(page, PRIMERA)).toBeVisible()
    await expect(preferida(page, PREFERIDA)).toHaveCount(0)
    // La de la otra acepción sigue siendo la suya.
    await expect(preferida(page, FIGURADA)).toBeVisible()
  })

  await test.step('se manda algo a la papelera y se restaura, también lo que ya estaba en ella', async () => {
    await mandarALaPapelera(page, ULTIMA)
    await irA(page, 'papelera')
    await page.locator('.lista-papelera li', { hasText: 'Cita inventada A05' }).getByRole('button').click()
    await expect(mensaje(page)).toContainText('Restaurado.')
    await irA(page, { termino: PALABRA })
    await expect(tarjetas(page)).toHaveCount(5)

    await irA(page, 'papelera')
    await page.getByRole('button', { name: 'Restaurar «término de tres definiciones ficticio»' }).click()
    await expect(dialogo(page)).toContainText('Vuelven también 2 definiciones:')
    await dialogo(page).getByRole('button', { name: 'Restaurar' }).click()
    await irA(page, { termino: BORRADO })
    await expect(tarjetas(page)).toHaveCount(2)
    for (const id of definicionesArrastradas) await expect(tarjeta(page, id)).toBeVisible()
    await expect(tarjeta(page, definicionBorradaAManoAntes)).toHaveCount(0)
  })

  await test.step('se unen los dos términos que se llaman igual', async () => {
    await irA(page, { termino: MUESTRA })
    const suyas = await tarjetas(page).count()
    const pregunta = await pedirUnirLasMuestras(page)
    await pregunta.getByRole('button', { name: 'Unir' }).click()
    await expect(mensaje(page)).toContainText('Unidos: «término de muestra» recibió 1 definición; 1 término fue a la papelera.')
    await irA(page, { termino: MUESTRA })
    await expect(tarjetas(page)).toHaveCount(suyas + 1)
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page).filter({ hasText: /^término de muestra$/i })).toHaveCount(1)
  })

  const aqui = await loQueSeVe(page, SE_MIRAN)
  const datosDeAqui = await guardado(page)
  await page.reload()
  expect(await loQueSeVe(page, SE_MIRAN), 'tras recargar').toEqual(aqui)

  const otro = await (await browser.newContext({ locale: 'es-ES' })).newPage()
  await test.step('la copia entra en otro aparato, y allí se ve y hay lo mismo', async () => {
    await importarFusionando(otro, (await descargarCopia(page)).texto)
    expect(await loQueSeVe(otro, SE_MIRAN)).toEqual(aqui)
    expect(await guardado(otro)).toEqual(datosDeAqui)
  })

  await test.step('allí se sigue trabajando', async () => {
    await irA(otro, { termino: PALABRA })
    await corregir(otro, PRIMERA, 'Cita inventada A01, corregida otra vez en el otro aparato.')
    await mandarALaPapelera(otro, PREFERIDA)
    await rellenarDefinicion(otro, {
      termino: 'palabra del otro aparato',
      obra: 'Tratado Inventado del Otro Aparato',
      autor: 'Autora Ficticia del Otro Aparato',
      tipoDocumento: 'Tratado',
      anio: '1910',
      cita: 'Cita inventada en el otro aparato.',
      localizacion: 'cap. 1',
      url: 'https://ejemplo.invalid/otro-aparato',
    })
    await guardar(otro)
    await expect(otro).toHaveURL(EN_UNA_FICHA)
  })

  await test.step('y vuelve: el primero dice lo que ha cambiado, y los dos quedan iguales', async () => {
    await importarFusionando(page, (await descargarCopia(otro)).texto)
    await expect(loQueCuenta(page)).toHaveText([
      /^La definición «Cita inventada A04.*» está en la papelera: en la copia estaba borrada\.$/,
      'La definición «Cita inventada A01, corregida otra vez en el otro aparato.» ha cambiado por lo que traía la copia: cita literal.',
      'Un término nuevo: «palabra del otro aparato».',
      'Una definición nueva.',
      'Un documento nuevo.',
      'Un autor nuevo.',
    ])
    const seMiran = [...SE_MIRAN, 'palabra-del-otro-aparato']
    const visto = await loQueSeVe(page, seMiran)
    expect(visto).not.toEqual(aqui)
    expect(await loQueSeVe(otro, seMiran)).toEqual(visto)
    expect(await guardado(otro)).toEqual(await guardado(page))

    // La copia que se guardó antes de actualizar, traída ahora, no deshace nada de lo hecho después.
    await importarFusionando(page, textoCopiaV1())
    await expect(page.locator('.informe')).toContainText('la copia no cambiaba nada')
    await page.reload()
    expect(await loQueSeVe(page, seMiran)).toEqual(visto)
  })
})

test('con dos pestañas, lo que se hace en una se ve en la otra sin recargar, y ninguna deshace lo de la otra', async ({ page, context }) => {
  await ponerLoDeLaV1(page, { localStorage: {} })
  await abrirLaApp(page)
  const otra = await context.newPage()
  for (const p of [page, otra]) await irA(p, { termino: PALABRA })
  await expect(tarjetas(otra)).toHaveCount(5)

  // En una, la cita; en la otra, sin recargar, la localización de la misma definición: se quedan las dos cosas.
  await corregir(page, PRIMERA, 'Cita inventada A01, corregida en la primera pestaña.')
  await expect(cita(otra, PRIMERA)).toHaveText('«Cita inventada A01, corregida en la primera pestaña.»')
  await enElMenuDe(tarjeta(otra, PRIMERA), 'Editar')
  await campo(otra, 'localizacion').getByRole('textbox').fill('cap. 5, corregido en la segunda')
  await guardar(otra)
  await expect(tarjeta(page, PRIMERA)).toContainText('cap. 5, corregido en la segunda')
  await expect(cita(page, PRIMERA)).toHaveText('«Cita inventada A01, corregida en la primera pestaña.»')

  await enElMenuDe(tarjeta(otra, PRIMERA), 'Marcar como preferida')
  await expect(preferida(page, PRIMERA)).toBeVisible()
  await expect(preferida(page, PREFERIDA)).toHaveCount(0)

  await mandarALaPapelera(page, ULTIMA)
  await expect(tarjetas(otra)).toHaveCount(4)
  await irA(otra, 'papelera')
  await otra.locator('.lista-papelera li', { hasText: 'Cita inventada A05' }).getByRole('button').click()
  await expect(tarjetas(page)).toHaveCount(5)

  // Mientras en una se lee la pregunta de «Unir», en la otra cambia uno de los dos: no se une nada sin decir lo de ahora.
  const pregunta = await pedirUnirLasMuestras(page)
  await expect(pregunta).toContainText('Se queda «término de muestra»')
  await expect(pregunta).not.toContainText('algo cambió en tus datos')
  await irA(otra, { editar: 'terminos', id: MUESTRA })
  await otra.getByLabel('Variantes (una por línea)').fill('variante de la otra pestaña')
  await guardar(otra)
  await expect(otra).not.toHaveURL(direccionDe({ editar: 'terminos', id: MUESTRA }))
  await pregunta.getByRole('button', { name: 'Unir' }).click()
  await expect(pregunta).toContainText('Mientras leías esto, algo cambió en tus datos y no se ha hecho nada. Así quedaría ahora:')
  await expect(pregunta).toContainText('variantes: variante de la otra pestaña')
  await pregunta.getByRole('button', { name: 'Unir' }).click()
  await expect(mensaje(page)).toContainText('Unidos: «término de muestra» recibió 1 definición; 1 término fue a la papelera.')

  // Lo que enseña cada una es lo que hay guardado: al recargar no cambia nada.
  const visto = await loQueSeVe(page, SE_MIRAN)
  expect(visto.join('\n')).toContain('variante de la otra pestaña')
  expect(await loQueSeVe(otra, SE_MIRAN)).toEqual(visto)
  for (const p of [page, otra]) {
    await p.reload()
    expect(await loQueSeVe(p, SE_MIRAN)).toEqual(visto)
  }
})

// ---------------------------------------------------------------------------------------------------------------
// Actualizar con una pestaña vieja abierta
// ---------------------------------------------------------------------------------------------------------------

/** Lo que hay en la base de los datos, leído con la conexión de la pestaña vieja: por almacenes, y en cada uno, las filas por su clave. */
const loQueTiene = (vieja: Page): Promise<Record<string, unknown[]>> =>
  vieja.evaluate(async () => {
    const { bd } = window as unknown as Vieja
    const almacenes = [...bd.objectStoreNames]
    const leer = bd.transaction(almacenes, 'readonly')
    const filas = almacenes.map((a) => new Promise<unknown[]>((ya) => Object.assign(leer.objectStore(a).getAll(), { onsuccess: (ev: Event) => ya((ev.target as IDBRequest<unknown[]>).result) })))
    return Object.fromEntries((await Promise.all(filas)).map((f, i) => [almacenes[i]!, f]))
  })

const deLaV1 = () => Object.fromEntries(basesV1().find((b) => b.nombre === NOMBRE_BD)!.almacenes.map((a) => [a.nombre, a.filas.map((f) => f.valor)]))

test('actualizar con la 1.0.0 abierta en otra pestaña: se abre sin esperar a nada, con todo, y lo que se siga escribiendo en la vieja no se pierde', async ({ page, context }) => {
  const vieja = await pestanaVieja(context, true)
  await abrirLaApp(page)
  await irA(page, 'glosarioConLosQueFaltan')
  await expect(nombresEnLaLista(page)).toHaveCount(vivos(datos.terminos).length)
  expect(await vieja.evaluate(() => (window as unknown as Vieja).avisada)).toBe(true)
  expect(await contenidoDe((await descargarCopia(page)).texto)).toEqual(await contenidoDe(textoCopiaV1()))

  // En la nueva se mira lo que se quedó a medias, sin tocarlo: desde entonces lo tiene anotado también ella.
  const { clave, definicion } = edicionDeDefinicion
  await irA(page, { definicion })
  await expect(page.getByText('Se recuperó lo que estabas escribiendo la última vez.')).toBeVisible()
  await irA(page, 'glosario')
  await expect(titulo(page)).toHaveText('Glosario')

  // En la vieja ya no se puede guardar, pero lo que se escriba en su formulario se sigue anotando donde lo anotaba.
  await vieja.evaluate((clave) => {
    const escrito = JSON.parse(localStorage.getItem(clave)!) as Record<string, unknown>
    localStorage.setItem(clave, JSON.stringify({ ...escrito, miNota: 'Nota inventada, terminada en la pestaña vieja.' }))
  }, clave)
  // Al recargarla, ya es la de ahora, y ahí está.
  await abrirLaApp(vieja)
  await irA(vieja, { definicion })
  await expect(vieja.getByText('Se recuperó lo que estabas escribiendo la última vez.')).toBeVisible()
  await guardar(vieja)
  await expect(tarjeta(vieja, definicion).locator('.mi-nota')).toContainText('Nota inventada, terminada en la pestaña vieja.')
  // Y la otra, que sigue abierta, se entera.
  await irA(page, { termino: PALABRA })
  await expect(tarjeta(page, definicion).locator('.mi-nota')).toContainText('Nota inventada, terminada en la pestaña vieja.')
})

test('actualizar con la 1.0.0 dormida en otra pestaña: se dice qué hay que hacer, no se toca nada y, al cerrarla, se abre con todo', async ({ page, context }) => {
  const vieja = await pestanaVieja(context, false)
  const FALTA_UN_PASO = 'Falta un paso para terminar de actualizar'
  // Dos veces: si se pulsa «Recargar» sin haberla cerrado, sigue igual.
  await page.goto('./')
  await expect(titulo(page)).toHaveText(FALTA_UN_PASO)
  await expect(page.locator('#contenido')).toContainText('deben cerrarse las otras pestañas o ventanas donde la tengas abierta. Ciérralas (o recárgalas) y esta seguirá sola')
  await page.getByRole('button', { name: 'Recargar' }).click()
  await expect(titulo(page)).toHaveText(FALTA_UN_PASO)
  expect(await vieja.evaluate(() => (window as unknown as Vieja).avisada)).toBe(true)
  // Mientras tanto, todo sigue como lo dejó la 1.0.0: se puede seguir en la vieja, o dejarlo para otro día.
  expect(await loQueTiene(vieja)).toEqual(deLaV1())

  await vieja.close()
  await expect(titulo(page)).not.toHaveText(FALTA_UN_PASO)
  await irA(page, 'glosarioConLosQueFaltan')
  await expect(nombresEnLaLista(page)).toHaveCount(vivos(datos.terminos).length)
  expect(await contenidoDe((await descargarCopia(page)).texto)).toEqual(await contenidoDe(textoCopiaV1()))
})
