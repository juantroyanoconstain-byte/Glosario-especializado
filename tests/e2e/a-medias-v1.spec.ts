import { expect, test, type Page } from '@playwright/test'
import { leerCopia } from '../../src/datos/formato2'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { basesV1, copiaV1, formulariosBV1, huellasBV1, huellasV1, ponerLoDeLaV1, type FilaV1 } from '../datos/v1/cargar'
import { campo, descargarCopia, EN_UNA_FICHA, guardar, guardarComoBorrador, irA, type Destino } from './ayudas'

/**
 * Lo que la 1.0.0 dejó a medio escribir (los formularios congelados de tests/datos/v1, uno de cada clase y con todos sus campos llenos): se
 * abre con la app de ahora, se guarda, y lo guardado es lo que se escribió, letra por letra. (Que al abrirlos se ve todo en su campo lo mira
 * datos-v1.spec.ts.) Y lo que dejó guardado se ve entero, cada definición en la ficha de su término. Todo es ficticio.
 */

const RECUPERADO = 'Se recuperó lo que estabas escribiendo la última vez.'
const { casos, localStorage: anotado } = formulariosBV1()

/** Lo que hay guardado, leído de una copia recién hecha. */
async function loGuardado(page: Page): Promise<Crudo> {
  const copia = await leerCopia((await descargarCopia(page)).texto)
  if (!copia.ok) throw new Error(copia.error)
  return copia.crudo
}

const vivos = <T extends { borradoEn: number | null }>(fichas: ReadonlyMap<string, T>): T[] => [...fichas.values()].filter((x) => x.borradoEn === null)
/** La única que cumple eso. */
function unica<T>(cuales: T[]): T {
  expect(cuales).toHaveLength(1)
  return cuales[0]!
}

type Escrito = Record<string, unknown>
/** Lo congelado de un formulario: lo que se había escrito en él. */
function escritoEn(clave: string): Escrito {
  const leido = JSON.parse(anotado[clave]!) as Escrito & { escrito?: Escrito }
  return leido.escrito ?? leido
}
/** Lo mismo, sin los espacios que sobran a los lados y con cada tilde en su letra: así lo guardaba ya la 1.0.0. */
const limpio = (x: unknown) => (x as string).normalize('NFC').trim()

async function abrir(page: Page, destino: Destino, titulo: string): Promise<void> {
  await irA(page, destino)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(titulo)
  await expect(page.getByText(RECUPERADO)).toBeVisible()
}

/** Ya no queda nada anotado de ese formulario: se ha guardado. */
async function yaNoEstaAnotado(page: Page, clave: string): Promise<void> {
  expect(await page.evaluate((k) => localStorage.getItem(k), clave)).toBeNull()
}

// ---------------------------------------------------------------------------------------------------------------
// Los formularios a medias
// ---------------------------------------------------------------------------------------------------------------

test.describe('Lo que la 1.0.0 dejó a medio escribir se guarda sin perder ni una letra', () => {
  test.beforeEach(async ({ page }) => {
    await ponerLoDeLaV1(page, { bases: basesV1('b'), localStorage: anotado })
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  /** Una definición guardada y todo lo que cuelga de ella, con el nombre que tiene cada campo en lo que anotaba la 1.0.0. */
  function comoSeEscribio(crudo: Crudo, id: string): Escrito {
    const { terminoId, preferida } = unica(vivos(crudo.enlaces).filter((l) => l.definicionId === id))
    const d = crudo.definiciones.get(id)!
    const obra = crudo.obras.get(d.obraId!)!
    const autor = crudo.autores.get(obra.autorId!)!
    const { titulo, traductor, editorial, lugar, anio, detalles, url } = crudo.ediciones.get(d.edicionId!)!
    const { acepcion, cita, localizacion, pagina, clase, fechaConsulta, tomadaDe, estado, fechaVerificacion, cotejadaCon, notaVerificacion, textoOriginal, miNota } = d
    return {
      termino: crudo.terminos.get(terminoId)!.nombre,
      preferida,
      ...{ acepcion, cita, localizacion, pagina, clase, fechaConsulta, tomadaDe, estado, fechaVerificacion, cotejadaCon, notaVerificacion, textoOriginal, miNota },
      url: d.url,
      fechaPropia: d.fecha,
      obra: obra.titulo,
      autor: autor.nombre,
      autorClase: autor.clase,
      autorTipos: autor.tipos,
      promulgadoPor: crudo.autores.get(obra.promulgadoPorId!)!.nombre,
      tipoDocumento: obra.tipoDocumento,
      fechaObra: obra.fecha,
      notaFechaObra: obra.notaFecha,
      idiomaObra: obra.idiomaOriginal,
      urlObra: obra.url,
      edicionNueva: { titulo, traductor, editorial, lugar, anio, detalles, url },
    }
  }

  /** Lo escrito en el formulario de una definición. Las fechas se escribían por partes: «305 a. C.» se guarda como −305. */
  function loEscrito(clave: string): Escrito {
    const { v: _v, ids: _ids, base: _base, obraElegida: _obra, edicion: _edicion, ...escrito } = escritoEn(clave)
    return {
      ...escrito,
      termino: limpio(escrito['termino']),
      fechaPropia: { precision: 'dia', anio: -305, mes: 6, dia: 7 },
      fechaObra: { precision: 'intervalo', anio: -312, anioFin: -300, aprox: true },
    }
  }

  test('una definición nueva, con su documento, sus dos autores y su edición, nuevos', async ({ page }) => {
    const { clave } = casos.definicionNueva
    const antes = copiaV1('b').datos
    await abrir(page, 'nueva', 'Añadir definición')
    // Estaba «verificada» y, además, «tomada de» otro libro. Las dos cosas a la vez ya no se guardaban en la 1.0.0: se dice, y no se pierde nada.
    await guardar(page)
    await expect(page.locator('.resumen-errores')).toContainText('No se guardó: revisa estos datos')
    await expect(page.locator('.resumen-errores')).toContainText('Una cita tomada de segunda mano no puede marcarse como verificada')
    await campo(page, 'tomadaDe').getByRole('textbox').fill('')
    await guardar(page)
    await expect(page).toHaveURL(EN_UNA_FICHA)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^término 1\s+a medias$/)
    await expect(page.locator('.tarjeta blockquote.cita')).toContainText('Cita inventada 1 a medias.')
    await expect(page.locator('.avisos .aviso-exito').last()).toContainText('Definición guardada.')
    await yaNoEstaAnotado(page, clave)

    const crudo = await loGuardado(page)
    const { id } = unica(vivos(crudo.definiciones).filter((d) => d.cita === escritoEn(clave)['cita']))
    expect(comoSeEscribio(crudo, id)).toEqual({ ...loEscrito(clave), tomadaDe: '' })
    // Ni se ha quitado nada ni se ha creado nada más.
    const mas = { terminos: 1, autores: 2, obras: 1, ediciones: 1, definiciones: 1 }
    for (const [tabla, cuantos] of Object.entries(mas) as [keyof typeof mas, number][]) expect(crudo[tabla].size, tabla).toBe(antes[tabla].length + cuantos)
  })

  test('una definición que se estaba editando: queda en el término escrito, y lo que tenía antes sigue en su sitio', async ({ page }) => {
    const { clave, definicion } = casos.edicionDeDefinicion
    const antes = copiaV1('b').datos
    const { terminoId, obraId, edicionId } = antes.definiciones.find((d) => d.id === definicion) as FilaV1 & Record<'terminoId' | 'obraId' | 'edicionId', string>
    await abrir(page, { definicion }, 'Editar definición')
    // También estaba «verificada» y «tomada de». Esta vez se arregla al revés.
    await page.locator('details[data-seccion="verificacion"] summary').click()
    await campo(page, 'estado').getByRole('radio', { name: 'Por cotejar' }).check()
    await guardar(page)
    await expect(page).toHaveURL(EN_UNA_FICHA)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^término 2\s+a medias$/)
    await yaNoEstaAnotado(page, clave)

    const crudo = await loGuardado(page)
    expect(comoSeEscribio(crudo, definicion)).toEqual({ ...loEscrito(clave), estado: 'por-cotejar' })
    expect(crudo.definiciones.size).toBe(antes.definiciones.length)
    for (const [tabla, id] of [['terminos', terminoId], ['obras', obraId], ['ediciones', edicionId]] as const) expect(crudo[tabla].get(id)?.borradoEn, tabla).toBeNull()
  })

  test('«Editar término», «Editar autor», «Editar documento» y «Editar edición»', async ({ page }) => {
    const { edicionDeTermino, edicionDeAutor, edicionDeObra, edicionDeEdicion } = casos
    const antes = copiaV1('b').datos
    const guardarlo = async (destino: Destino, titulo: string, clave: string) => {
      await abrir(page, destino, titulo)
      await guardar(page)
      await expect(page.locator('.avisos .aviso-exito').last()).toContainText('Cambios guardados.')
      await expect(page.locator('form.formulario')).toHaveCount(0)
      await yaNoEstaAnotado(page, clave)
    }
    await guardarlo({ editar: 'terminos', id: edicionDeTermino.termino }, 'Editar término', edicionDeTermino.clave)
    await guardarlo({ editar: 'autores', id: edicionDeAutor.autor }, 'Editar autor u organización', edicionDeAutor.clave)
    await guardarlo({ editar: 'obras', id: edicionDeObra.obra }, 'Editar documento', edicionDeObra.clave)
    await guardarlo({ editar: 'ediciones', id: edicionDeEdicion.edicion }, 'Editar edición', edicionDeEdicion.clave)

    const crudo = await loGuardado(page)
    const termino = escritoEn(edicionDeTermino.clave)
    expect(crudo.terminos.get(edicionDeTermino.termino)).toMatchObject({
      nombre: limpio(termino['nombre']),
      variantes: ['variante ficticia una', 'variante ficticia dos', 'variante ficticia tres'],
    })

    const { otroTipo, tipos, ...autor } = escritoEn(edicionDeAutor.clave) as { otroTipo: string; tipos: string[] }
    expect(crudo.autores.get(edicionDeAutor.autor)).toMatchObject({ ...autor, tipos: [...tipos, otroTipo] })

    const { autor: suAutor, promulgadoPor, fecha: _fecha, ...documento } = escritoEn(edicionDeObra.clave)
    const obra = crudo.obras.get(edicionDeObra.obra)!
    expect(obra).toMatchObject({ ...documento, fecha: { precision: 'siglo', siglo: -4 } })
    // Los dos son nuevos: el autor de antes se queda como estaba.
    expect(crudo.autores.get(obra.autorId!)?.nombre).toBe(suAutor)
    expect(crudo.autores.get(obra.promulgadoPorId!)?.nombre).toBe(promulgadoPor)
    expect(crudo.autores.size).toBe(antes.autores.length + 2)

    expect(crudo.ediciones.get(edicionDeEdicion.edicion)).toMatchObject(escritoEn(edicionDeEdicion.clave))
    for (const tabla of ['terminos', 'obras', 'ediciones', 'definiciones'] as const) expect(crudo[tabla].size, tabla).toBe(antes[tabla].length)
  })
})

// ---------------------------------------------------------------------------------------------------------------
// Lo guardado
// ---------------------------------------------------------------------------------------------------------------

// En la 1.0.0, al guardar cualquier otra cosa, todas pasaban al mismo de los dos sin decirlo.

test('con dos términos que se llaman igual, al cambiar solo la nota cada definición sigue en el suyo', async ({ page }) => {
  const { ix } = huellasV1()
  const deCadaUno = copiaV1().datos.definiciones.filter((d) => d.borradoEn === null && ix.terminos.includes(d['terminoId'] as string))
  // Hay al menos una de cada término: con uno solo, se acertaría por casualidad.
  expect(new Set(deCadaUno.map((d) => d['terminoId'])).size).toBe(2)
  await ponerLoDeLaV1(page)
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  for (const { id } of deCadaUno) {
    await irA(page, { definicion: id })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar definición')
    await page.locator('form.formulario details').evaluateAll((todas) => todas.forEach((d) => ((d as HTMLDetailsElement).open = true)))
    await campo(page, 'miNota').getByRole('textbox').fill('Nota inventada, puesta después.')
    // Una es un borrador; las demás, aunque se pulse esto, están completas y siguen en su ficha.
    await guardarComoBorrador(page)
    await expect(page.locator('form.formulario')).toHaveCount(0)
  }
  const crudo = await loGuardado(page)
  for (const { id, terminoId } of deCadaUno) {
    expect(crudo.definiciones.get(id)?.miNota).toBe('Nota inventada, puesta después.')
    expect(vivos(crudo.enlaces).filter((l) => l.definicionId === id).map((l) => l.terminoId)).toEqual([terminoId])
  }
})

test('con dos autores que se llaman igual, al cambiar otra cosa cada documento sigue con el suyo', async ({ page }) => {
  const { xx } = huellasBV1()
  const conAutorRepetido = copiaV1('b').datos.obras.filter((o) => o.borradoEn === null && xx.autores.includes(o['autorId'] as string))
  // Hay al menos uno de cada autor: con uno solo, se acertaría por casualidad.
  expect(new Set(conAutorRepetido.map((o) => o['autorId'])).size).toBe(2)
  await ponerLoDeLaV1(page, { bases: basesV1('b') })
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  for (const { id } of conAutorRepetido) {
    await irA(page, { editar: 'obras', id })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar documento')
    await page.getByLabel('Idioma original').fill('idioma inventado')
    await guardar(page)
    await expect(page.locator('form.formulario')).toHaveCount(0)
  }
  const crudo = await loGuardado(page)
  for (const { id, autorId } of conAutorRepetido) {
    expect(crudo.obras.get(id)?.idiomaOriginal).toBe('idioma inventado')
    expect(crudo.obras.get(id)?.autorId).toBe(autorId)
  }
})

for (const foto of ['a', 'b'] as const) {
  test(`lo que dejó guardado se ve entero: cada definición, en la ficha de su término o en Borradores (foto «${foto}»)`, async ({ page }) => {
    const { terminos, autores, obras, definiciones } = copiaV1(foto).datos
    const texto = (filas: FilaV1[], id: unknown, dato: string) => filas.find((x) => x.id === id)?.[dato] as string | undefined
    await ponerLoDeLaV1(page, { bases: basesV1(foto) })
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    await irA(page, 'borradores')
    const filas = page.locator('.item-borrador')
    await expect(filas.first()).toBeVisible()
    const aMedias = await filas.evaluateAll((todas) => todas.map((x) => (x as HTMLElement).dataset['definicion']!))
    const enFichas: string[] = []
    for (const t of terminos.filter((x) => x.borradoEn === null)) {
      // Con el identificador: hay dos que se llaman igual.
      await irA(page, { termino: t.id })
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(limpio(t['nombre']))
      const suyas = definiciones.filter((d) => d.borradoEn === null && d['terminoId'] === t.id && !aMedias.includes(d.id))
      await expect(page.locator('.tarjeta')).toHaveCount(suyas.length)
      for (const d of suyas) {
        const tarjeta = page.locator(`.tarjeta[data-definicion="${d.id}"]`)
        const obra = obras.find((o) => o.id === d['obraId'])!
        // Los espacios y los renglones de la cita no cuentan aquí: solo que estén todas sus palabras.
        const palabras = (s: string) => s.replace(/\s+/gu, ' ').trim()
        expect(palabras(await tarjeta.locator('blockquote.cita').innerText())).toBe(`«${palabras(d['cita'] as string)}»`)
        await expect(tarjeta).toContainText(obra['titulo'] as string)
        await expect(tarjeta).toContainText(texto(autores, obra['autorId'], 'nombre')!)
        if (d['miNota']) await expect(tarjeta.locator('.mi-nota')).toContainText(d['miNota'] as string)
        await expect(tarjeta.getByText('preferida', { exact: true })).toHaveCount(d['preferida'] ? 1 : 0)
        enFichas.push(d.id)
      }
    }
    // Todas las que no estaban en la papelera (ni sus términos) están en uno de los dos sitios, y ninguna otra.
    const enSitio = definiciones.filter((d) => d.borradoEn === null).map((d) => d.id)
    expect([...enFichas, ...aMedias].sort()).toEqual(enSitio.sort())
    expect(enFichas.length).toBeGreaterThan(aMedias.length)
  })
}
