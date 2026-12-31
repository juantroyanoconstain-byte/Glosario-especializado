import { expect, test, type Locator, type Page } from '@playwright/test'
import { leerCopia } from '../../src/datos/formato2'
import { basesV1, copiaV1, formulariosBV1, formulariosV1, huellasV1, ponerLoDeLaV1, textoCopiaV1 } from '../datos/v1/cargar'
import { campo, descargarCopia, enElMenuDe, guardar, irA, nombresEnLaLista, type Destino } from './ayudas'

/**
 * Un navegador en el que estuvo la versión 1.0.0 (sus datos congelados: tests/datos/v1, con su LEEME.md), abierto con
 * la app de ahora: sus datos siguen enteros y lo que se dejó escrito a medias se recupera. Son dos fotos: la primera y
 * otra con las formas que le faltaban. Todo es ficticio.
 */

/**
 * Lo que lleva una copia, sea de hoy o de la 1.0.0 (que se escribía de otra manera): lo guardado y las listas de tipos, tal como los lee la
 * app. (Que al leer la de entonces no se pierda ni cambie nada lo comprueba tests/unit/datos-v1.test.ts, sin usar el código que convierte.)
 */
async function contenidoDe(texto: string) {
  const copia = await leerCopia(texto)
  if (!copia.ok) throw new Error(copia.error)
  return { crudo: copia.crudo, listas: copia.listas }
}

test.describe('Lo de la versión 1 sigue tras actualizar', () => {
  test.beforeEach(async ({ page }) => {
    await ponerLoDeLaV1(page)
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('todos los términos siguen en la A–Z, también tras recargar, y la copia lleva lo mismo que la de la 1.0.0', async ({ page }) => {
    const terminos = [
      'palabra de ejemplo inventada',
      'palabra ficticia',
      // Dos con el mismo nombre, salvo las mayúsculas (cuál va antes no importa).
      /^término de muestra$/i,
      /^término de muestra$/i,
      'término restaurado a medias ficticio',
      'término traído del teléfono ficticio',
      'vocablo imaginario',
    ]
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText(terminos)
    await page.reload()
    await expect(nombresEnLaLista(page)).toHaveText(terminos)

    const { texto } = await descargarCopia(page)
    const contenido = await contenidoDe(texto)
    expect(contenido.crudo.definiciones.size).toBe(copiaV1().recuentos['definiciones'])
    expect(contenido).toEqual(await contenidoDe(textoCopiaV1()))
  })

  test('los registros «ejemplo-…» que hubiera se quedan hasta que los borre yo: siguen en su ficha, lo que cambie en ellos se conserva y el que borre no vuelve', async ({
    page,
  }) => {
    const { terminos, definiciones } = huellasV1().vi
    const [primera = '', segunda = ''] = definiciones
    const [termino = ''] = terminos
    const tarjeta = (id: string) => page.locator(`.tarjeta[data-definicion="${id}"]`)
    await irA(page, { termino })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('palabra de ejemplo inventada')
    await expect(page.locator('.tarjeta')).toHaveCount(4)
    for (const id of definiciones) await expect(tarjeta(id)).toContainText('texto de relleno sin contenido real')

    // Cambio uno y mando otro a la papelera.
    await enElMenuDe(tarjeta(primera), 'Editar')
    await campo(page, 'cita').getByRole('textbox').fill('Cita inventada de ejemplo, cambiada por mí.')
    await guardar(page)
    await expect(tarjeta(primera)).toContainText('cambiada por mí')
    await enElMenuDe(tarjeta(segunda), 'Mandar a la papelera')
    await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
    await expect(page.locator('.tarjeta')).toHaveCount(3)

    // Al volver a abrir la app, sigue todo como lo dejé.
    await page.reload()
    await expect(page.locator('.tarjeta')).toHaveCount(3)
    await expect(tarjeta(primera)).toContainText('cambiada por mí')
    await expect(tarjeta(segunda)).toHaveCount(0)
    await irA(page, 'papelera')
    await expect(page.locator('.lista-papelera li', { hasText: 'Cita inventada de ejemplo dos' })).toHaveCount(1)
  })

  test('los tres formularios que se quedaron a medias se recuperan al volver a su pantalla', async ({ page }) => {
    const { edicionDeDefinicion, edicionDeAutor } = formulariosV1().casos
    const aviso = page.getByText('Se recuperó lo que estabas escribiendo la última vez.')

    // «Añadir definición».
    await irA(page, 'nueva')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
    await expect(aviso).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('término escrito a medias ficticio')
    await expect(campo(page, 'acepcion').getByRole('textbox')).toHaveValue('acepción a medias ficticia')
    await expect(campo(page, 'obra').getByRole('combobox')).toHaveValue('Tratado Inventado')
    await expect(campo(page, 'obraRegistrada')).toBeVisible()
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('Cita inventada a medias: texto de relleno que se quedó sin guardar.')
    await expect(campo(page, 'localizacion').getByRole('textbox')).toHaveValue('cap. a medias')

    // «Editar definición»: lo cambiado a medias, sobre lo que hay guardado.
    await irA(page, { definicion: edicionDeDefinicion.definicion })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar definición')
    await expect(aviso).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue('palabra ficticia')
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue('Cita inventada A02: se llama palabra ficticia a la que solo sirve para hacer pruebas.')
    await expect(campo(page, 'localizacion').getByRole('textbox')).toHaveValue('parte 2, cuestión 10, art. 4 (cambio a medias)')
    await expect(campo(page, 'miNota').getByRole('textbox', { includeHidden: true })).toHaveValue('Nota inventada escrita a medias.')

    // «Editar autor».
    await irA(page, { editar: 'autores', id: edicionDeAutor.autor })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar autor u organización')
    await expect(aviso).toBeVisible()
    await expect(page.getByLabel('Nombre')).toHaveValue('Autora Ficticia Medieval')
    const tipos = page.locator('fieldset.tipos')
    for (const tipo of ['Santo/a', 'Doctor/a de la Iglesia', 'Místico/a']) await expect(tipos.getByLabel(tipo, { exact: true })).toBeChecked()
    await expect(page.getByLabel('Fechas de vida o pontificado')).toHaveValue('fechas inventadas, escritas a medias')
  })
})

// ---------------------------------------------------------------------------------------------------------------
// La segunda foto
// ---------------------------------------------------------------------------------------------------------------

const formulario = (page: Page) => page.locator('form.formulario')

/** Lo escrito en una casilla de texto o lo elegido en unos botones de opción. Tiene que estar a la vista. */
async function leer(control: Locator): Promise<string> {
  await expect(control).toBeVisible()
  return control.inputValue()
}

const marcadoEn = (grupo: Locator) => leer(grupo.locator('input[type="radio"]:checked'))
const tiposMarcadosEn = (zona: Locator) => zona.locator('fieldset.tipos label:has(input:checked)').allInnerTexts()
/** Una fecha, como dice la app que se verá. */
const fechaEn = async (zona: Locator) => (await zona.locator('.vista-previa').innerText()).replace(/^Se mostrará: «(.*)»\.$/, '$1')

/** Lo que se ve en el formulario de una definición, con el nombre que tiene cada campo en lo que anota la app. */
async function definicionALaVista(page: Page): Promise<Record<string, unknown>> {
  const form = formulario(page)
  // También lo que va plegado.
  await form.locator('details').evaluateAll((todas) => todas.forEach((d) => ((d as HTMLDetailsElement).open = true)))
  const texto = (nombre: string) => leer(campo(page, nombre).locator('input, textarea'))
  const conEtiqueta = (etiqueta: string | RegExp, zona = form) => leer(zona.getByLabel(etiqueta))
  const edicion = campo(page, 'edicionNueva')
  // Hay una obra registrada con ese título, pero se había dicho que es otra: se puede volver atrás.
  await expect(form.getByRole('button', { name: 'Usar el documento ya registrado con este título' })).toBeVisible()
  await expect(campo(page, 'obraRegistrada')).toHaveCount(0)
  return {
    termino: await texto('termino'),
    acepcion: await texto('acepcion'),
    obra: await texto('obra'),
    obraElegida: 'nueva',
    autor: await texto('autor'),
    autorClase: await marcadoEn(form.getByRole('group', { name: '¿Es una persona o una organización?' })),
    autorTipos: await tiposMarcadosEn(form.locator('.zona-autor')),
    tipoDocumento: await texto('tipoDocumento'),
    fechaObra: await fechaEn(campo(page, 'fechaObra')),
    notaFechaObra: await conEtiqueta('¿De dónde sale esa fecha?'),
    idiomaObra: await conEtiqueta(/^Idioma original/),
    urlObra: await texto('urlObra'),
    promulgadoPor: await conEtiqueta('Promulgado por'),
    cita: await texto('cita'),
    localizacion: await texto('localizacion'),
    pagina: await texto('pagina'),
    clase: await marcadoEn(form.getByRole('group', { name: 'Clase', exact: true })),
    url: await texto('url'),
    fechaConsulta: await texto('fechaConsulta'),
    edicion: await marcadoEn(campo(page, 'edicion')),
    edicionNueva: {
      titulo: await conEtiqueta('Título de la edición', edicion),
      traductor: await conEtiqueta('Traductor', edicion),
      editorial: await conEtiqueta('Editorial', edicion),
      lugar: await conEtiqueta('Lugar', edicion),
      anio: await conEtiqueta('Año de la edición', edicion),
      detalles: await conEtiqueta('Otros datos', edicion),
      url: await conEtiqueta('Enlace de la edición', edicion),
    },
    tomadaDe: await texto('tomadaDe'),
    estado: await marcadoEn(campo(page, 'estado')),
    fechaVerificacion: await texto('fechaVerificacion'),
    cotejadaCon: await texto('cotejadaCon'),
    notaVerificacion: await conEtiqueta('Nota de verificación'),
    fechaPropia: await fechaEn(campo(page, 'fechaPropia')),
    textoOriginal: await texto('textoOriginal'),
    miNota: await texto('miNota'),
    preferida: await form.getByLabel('Preferida para este término').isChecked(),
  }
}

/** Lo que se ve en una pantalla «Editar…», igual: cada campo de texto por su etiqueta y, además, lo que no es texto. */
async function edicionALaVista(page: Page, etiquetas: Record<string, string>, mas: Record<string, () => Promise<unknown>> = {}) {
  const visto: Record<string, unknown> = {}
  for (const [nombre, etiqueta] of Object.entries(etiquetas)) visto[nombre] = await leer(formulario(page).getByLabel(etiqueta))
  for (const [nombre, leerlo] of Object.entries(mas)) visto[nombre] = await leerlo()
  return visto
}

test.describe('Lo de la versión 1 sigue tras actualizar: la segunda foto', () => {
  const { casos, localStorage: anotado } = formulariosBV1()

  test.beforeEach(async ({ page }) => {
    await ponerLoDeLaV1(page, { bases: basesV1('b'), localStorage: anotado })
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  /** Lo congelado de un formulario. Con «Editar…», lo escrito y lo que había guardado van aparte. */
  const congelado = (clave: string) => JSON.parse(anotado[clave]!) as Record<string, unknown>
  /** Abre la pantalla de un formulario a medias y comprueba que la app dice que lo recuperó, sin ningún «Ojo». */
  async function abrir(page: Page, destino: Destino, titulo: string): Promise<void> {
    await irA(page, destino)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(titulo)
    await expect(page.getByText('Se recuperó lo que estabas escribiendo la última vez.')).toBeVisible()
    await expect(page.getByText('Ojo: después de que empezaras a escribir')).toHaveCount(0)
  }
  /** Al salir sin tocar nada, sigue anotado lo mismo (los identificadores internos cambian al abrir; y ahora se anota también el del término). */
  async function salirSinPerderNada(page: Page, clave: string): Promise<void> {
    await irA(page, 'inicio')
    await expect(formulario(page)).toHaveCount(0)
    const ahora = await page.evaluate((k) => localStorage.getItem(k), clave)
    const sinIds = (texto: string) => JSON.parse(texto, (nombre, valor: unknown) => (nombre === 'ids' || nombre === 'suTermino' ? undefined : valor)) as unknown
    expect(sinIds(ahora ?? '{}')).toEqual(sinIds(anotado[clave]!))
  }

  test('un formulario de definición lleno se recupera entero, campo a campo: el nuevo y el de una ya guardada', async ({ page }) => {
    const pantallas: [{ clave: string }, Destino, string][] = [
      [casos.definicionNueva, 'nueva', 'Añadir definición'],
      [casos.edicionDeDefinicion, { definicion: casos.edicionDeDefinicion.definicion }, 'Editar definición'],
    ]
    for (const [{ clave }, destino, titulo] of pantallas) {
      await abrir(page, destino, titulo)
      // Se compara todo lo que hay en lo congelado: si un campo no saliera en pantalla, se notaría.
      const { v: _v, ids: _ids, base: _base, ...escrito } = congelado(clave)
      const enPantalla = { ...escrito, fechaObra: 'c. 312–300 a. C.', fechaPropia: '7 de junio de 305 a. C.' }
      expect(await definicionALaVista(page), titulo).toEqual(enPantalla)
      await salirSinPerderNada(page, clave)
    }
  })

  test('«Editar término», «Editar autor», «Editar documento» y «Editar edición» a medias se recuperan enteros, campo a campo', async ({ page }) => {
    const { edicionDeTermino, edicionDeAutor, edicionDeObra, edicionDeEdicion } = casos
    const escritoEn = (clave: string) => congelado(clave)['escrito']

    await abrir(page, { editar: 'terminos', id: edicionDeTermino.termino }, 'Editar término')
    expect(await edicionALaVista(page, { nombre: 'Término', variantes: 'Variantes' })).toEqual(escritoEn(edicionDeTermino.clave))
    await salirSinPerderNada(page, edicionDeTermino.clave)

    await abrir(page, { editar: 'autores', id: edicionDeAutor.autor }, 'Editar autor u organización')
    const autor = await edicionALaVista(
      page,
      { nombre: 'Nombre', otroTipo: 'Otro tipo', notaFechas: 'Fechas de vida o pontificado' },
      {
        clase: () => marcadoEn(page.getByRole('group', { name: '¿Persona u organización?' })),
        tipos: () => tiposMarcadosEn(formulario(page)),
      },
    )
    expect(autor).toEqual(escritoEn(edicionDeAutor.clave))
    await salirSinPerderNada(page, edicionDeAutor.clave)

    await abrir(page, { editar: 'obras', id: edicionDeObra.obra }, 'Editar documento')
    const obra = await edicionALaVista(
      page,
      {
        titulo: 'Título',
        autor: 'Autor',
        promulgadoPor: 'Promulgado por',
        tipoDocumento: 'Tipo de documento',
        notaFecha: '¿De dónde sale esa fecha?',
        idiomaOriginal: 'Idioma original',
        url: 'Enlace general',
      },
      { fecha: () => fechaEn(campo(page, 'fechaObra')) },
    )
    expect(obra).toEqual({ ...(escritoEn(edicionDeObra.clave) as object), fecha: 's. IV a. C.' })
    await salirSinPerderNada(page, edicionDeObra.clave)

    await abrir(page, { editar: 'ediciones', id: edicionDeEdicion.edicion }, 'Editar edición')
    const edicion = await edicionALaVista(page, {
      titulo: 'Título de la edición',
      traductor: 'Traductor',
      editorial: 'Editorial',
      lugar: 'Lugar',
      anio: 'Año de la edición',
      detalles: 'Otros datos',
      url: 'Enlace',
    })
    expect(edicion).toEqual(escritoEn(edicionDeEdicion.clave))
    await salirSinPerderNada(page, edicionDeEdicion.clave)
  })

  test('cada cosa sigue donde estaba (A–Z, Borradores, papelera, copias e instantáneas) y la copia lleva lo mismo que la de la 1.0.0', async ({
    page,
  }) => {
    const { terminos, autores, obras, ediciones, definiciones } = copiaV1('b').datos
    const enLaPapelera = [terminos, autores, obras, ediciones, definiciones].flat().filter((r) => r.borradoEn !== null)
    await irA(page, 'glosario')
    await expect(nombresEnLaLista(page)).toHaveText([
      'término completo ficticio',
      'término de apoyo ficticio',
      'término de la instantánea ficticio',
      'término de las fechas ficticio',
      'voz ficticia primera',
    ])
    // Un borrador que solo tiene el término, y un término cuya única definición está en la papelera.
    await irA(page, 'borradores')
    await expect(page.locator('main')).toContainText('término apuntado sin cita ficticio')
    await expect(page.locator('main')).toContainText('término que se quedó sin nada ficticio')
    await irA(page, 'papelera')
    await expect(page.locator('.lista-papelera li')).toHaveCount(enLaPapelera.length)
    // Sabe cuándo se hizo la última copia y no enseña la instantánea de la importación que se cortó.
    await irA(page, 'copias')
    await expect(page.locator('.ultima-copia')).toContainText(/^Última copia: hace \d+ días\. 30-03-2026 a las /)
    await expect(page.locator('main')).toContainText('No hay cambios desde entonces.')
    await expect(page.locator('.zona-instantaneas li')).toHaveCount(3)
    const { texto } = await descargarCopia(page)
    const contenido = await contenidoDe(texto)
    expect(contenido.crudo.definiciones.size).toBe(copiaV1('b').recuentos['definiciones'])
    expect(contenido).toEqual(await contenidoDe(textoCopiaV1('b')))
  })
})
