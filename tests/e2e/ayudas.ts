/**
 * Ayudas para las pruebas de extremo a extremo. Los datos son claramente ficticios.
 */
import { expect, type BrowserContext, type Download, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { NOMBRE_BD } from '../../src/datos/bd'
import { leerCopia } from '../../src/datos/formato2'
import { ponerLoDeLaV1 } from '../datos/v1/cargar'
import { copiaCuatroFuentes } from './sinteticos'

export interface DatosFormulario {
  termino: string
  obra?: string
  autor?: string
  tipoDocumento?: string
  anio?: string
  cita?: string
  localizacion?: string
  url?: string
  tomadaDe?: string
}

export const FICTICIA: Required<DatosFormulario> = {
  termino: 'término de prueba',
  obra: 'Tratado Inventado de Pruebas',
  autor: 'Autor Ficticio',
  tipoDocumento: 'Tratado',
  anio: '1900',
  cita: 'Cita inventada para las pruebas.',
  localizacion: 'cap. 1',
  url: 'https://ejemplo.invalid/tratado',
  tomadaDe: '',
}

// ---------------------------------------------------------------------------
// Adónde van las pruebas
// ---------------------------------------------------------------------------

/**
 * Las pantallas con dirección fija, llamadas por lo que las pruebas van a hacer en ellas. Este apartado es lo único de
 * las pruebas que sabe en qué dirección (#/…) está cada cosa: si cambia, se cambia aquí y en ningún otro sitio.
 * (`page.goto('./')` no es ir a una pantalla: es abrir la app desde cero, y eso lo dice cada prueba.)
 */
const PANTALLAS = {
  /** El buscador, los avisos y «Primeros pasos»; también, «otra pantalla» cuando solo hace falta salir de donde se está. */
  inicio: '#/',
  biblia: '#/biblia',
  /** El índice A–Z, con su buscador. */
  glosario: '#/glosario',
  /** El mismo, con los términos que aún no tienen ninguna definición. */
  glosarioConLosQueFaltan: '#/glosario?faltan=1',
  localizar: '#/localizar',
  mas: '#/mas',
  nueva: '#/nueva',
  borradores: '#/borradores',
  papelera: '#/papelera',
  /** Cómo están los datos y hacer una copia, traer una, las instantáneas, los posibles duplicados y lo que hay en este aparato. */
  copias: '#/copias',
  /** Los colores, el tamaño de la letra, el atajo del teclado, instalar, el uso sin conexión y «Acerca de». */
  ajustes: '#/ajustes',
  instalar: '#/instalar',
} as const

export type Destino =
  | keyof typeof PANTALLAS
  /**
   * La ficha de un término, por su enlace («slug»). Con `autor` (su identificador), con ese autor ya elegido; con
   * `definicion` (el suyo), en esa definición.
   */
  | { termino: string; autor?: string; definicion?: string }
  /** «Añadir definición», con el nombre de un término que aún no existe ya escrito. */
  | { nuevaDe: string }
  /**
   * «Editar definición», por el identificador de la definición. Si está en varios términos, `deTermino` (el identificador de uno) dice cuál
   * es el del formulario: el de la ficha de la que se viene.
   */
  | { definicion: string; deTermino?: string }
  /** La página de un autor u organización, por su identificador. */
  | { autor: string }
  /** «Editar término», «Editar documento»…, por el identificador de lo que se edita. */
  | { editar: 'terminos' | 'autores' | 'obras' | 'ediciones'; id: string }
  /** Una dirección que da la propia app: el `href` de uno de sus enlaces. */
  | { enlace: string }

/** La dirección (#/…) de un destino. */
export function rutaDe(destino: Destino): string {
  if (typeof destino === 'string') return PANTALLAS[destino]
  if ('termino' in destino) {
    const detras = [destino.autor && `autor=${destino.autor}`, destino.definicion && `definicion=${destino.definicion}`].filter(Boolean).join('&')
    return `#/termino/${destino.termino}${detras && `?${detras}`}`
  }
  if ('nuevaDe' in destino) return `#/nueva?nombre=${encodeURIComponent(destino.nuevaDe)}`
  if ('definicion' in destino) return `#/definicion/${destino.definicion}${destino.deTermino ? `?termino=${destino.deTermino}` : ''}`
  if ('autor' in destino) return `#/autor/${destino.autor}`
  if ('editar' in destino) return `#/editar/${destino.editar}/${destino.id}`
  return destino.enlace
}

/** Va a una pantalla de la app (si ya está abierta, sin recargarla). */
export async function irA(page: Page, destino: Destino): Promise<void> {
  await page.goto(rutaDe(destino))
}

/** Para comprobar en qué pantalla está la app: `await expect(page).toHaveURL(direccionDe('borradores'))`. */
export function direccionDe(destino: Destino): RegExp {
  return new RegExp(`${rutaDe(destino).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)
}

/** Lo mismo, cuando da igual de qué término o de qué definición sea la pantalla. */
export const EN_UNA_FICHA = /#\/termino\//
export const EN_EDITAR_DEFINICION = /#\/definicion\//
/** «Añadir definición» abierta desde la ficha de un término, con él ya puesto. */
export const EN_NUEVA_DE_UN_TERMINO = /#\/nueva\?termino=/

// ---------------------------------------------------------------------------

export function campo(page: Page, nombre: string) {
  return page.locator(`[data-campo="${nombre}"]`)
}

/** Abre el formulario «Añadir definición» y lo rellena (lo que no se indique, queda vacío). */
export async function rellenarDefinicion(page: Page, d: DatosFormulario): Promise<void> {
  await irA(page, 'nueva')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Añadir definición')
  await campo(page, 'termino').getByRole('combobox').fill(d.termino)
  if (d.obra) {
    await campo(page, 'obra').getByRole('combobox').fill(d.obra)
    if (d.autor) await campo(page, 'autor').getByRole('combobox').fill(d.autor)
    if (d.tipoDocumento) await campo(page, 'tipoDocumento').getByRole('combobox').fill(d.tipoDocumento)
    if (d.anio) {
      const fecha = campo(page, 'fechaObra')
      await fecha.getByLabel('Precisión').selectOption('anio')
      await fecha.getByLabel('Año', { exact: true }).fill(d.anio)
    }
  }
  if (d.cita) await campo(page, 'cita').getByRole('textbox').fill(d.cita)
  if (d.localizacion) await campo(page, 'localizacion').getByRole('textbox').fill(d.localizacion)
  if (d.url) await campo(page, 'url').getByRole('textbox').fill(d.url)
  if (d.tomadaDe) await campo(page, 'tomadaDe').getByRole('textbox').fill(d.tomadaDe)
}

export async function guardar(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
}

export async function guardarComoBorrador(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Guardar como borrador' }).click()
}

/** Crea una definición documentada y espera a ver su ficha. */
export async function crearDocumentada(page: Page, d: Partial<DatosFormulario> = {}): Promise<void> {
  await rellenarDefinicion(page, { ...FICTICIA, ...d })
  await guardar(page)
  await expect(page).toHaveURL(EN_UNA_FICHA)
  await expect(page.locator('.tarjeta').first()).toBeVisible()
}

/** Pulsa «Hacer una copia» en Copias y devuelve el texto del archivo descargado. */
export async function descargarCopia(page: Page): Promise<{ texto: string; descarga: Download }> {
  await irA(page, 'copias')
  // Se quitan los mensajes breves que haya, para que el de esta copia sea nuevo seguro.
  await page.evaluate(() => document.querySelector('.avisos')?.replaceChildren())
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Hacer una copia' }).click()])
  const ruta = await descarga.path()
  // La app solo da este mensaje después de guardar la fecha de la copia: así, recargar justo
  // después no la pierde (en GitHub, más lento, a veces se recargaba antes de guardarla).
  await expect(page.locator('.avisos .aviso-exito')).toContainText(`Copia descargada: ${descarga.suggestedFilename()}.`)
  return { texto: await readFile(ruta, 'utf8'), descarga }
}

/**
 * Lo que lleva una copia, leído por la app: los datos, se vean o no, y las listas de tipos; sin lo que cambia en cada una, como su fecha. (Que al
 * leer una de la 1.0.0 no se pierde ni un campo lo mira tests/unit/datos-v1.test.ts.)
 */
export async function contenidoDe(texto: string) {
  const copia = await leerCopia(texto)
  if (!copia.ok) throw new Error(copia.error)
  return { crudo: copia.crudo, listas: copia.listas }
}

/** Lo que hay guardado, leído de una copia recién hecha. */
export const guardado = async (page: Page) => contenidoDe((await descargarCopia(page)).texto)

/**
 * Lo que dice cada pantalla, letra por letra, para comparar dos aparatos, dos pestañas o un antes y un después: las listas, la papelera, «Más» y la
 * ficha de cada uno de esos `terminos` (por su enlace o por su identificador).
 */
export async function loQueSeVe(page: Page, terminos: readonly string[]): Promise<string[]> {
  const dichas: string[] = []
  for (const destino of ['glosarioConLosQueFaltan', 'borradores', 'papelera', 'mas', ...terminos.map((termino) => ({ termino }))] as const) {
    // Pasando por otra: así, lo que se lee es lo que se acaba de pintar.
    await irA(page, 'ajustes')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ajustes')
    await irA(page, destino)
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Ajustes')
    dichas.push(await page.locator('#contenido').innerText())
  }
  return dichas
}

/** Elige un archivo de copia en Copias (sin confirmar todavía la importación). */
export async function elegirCopia(page: Page, texto: string, nombre = 'glosario-prueba.json'): Promise<void> {
  await irA(page, 'copias')
  await page.locator('input[type="file"]').setInputFiles({ name: nombre, mimeType: 'application/json', buffer: Buffer.from(texto, 'utf8') })
}

/** Despliega las instantáneas, que en Copias están plegadas (si ya lo están, no hace nada). */
export async function abrirInstantaneas(page: Page): Promise<void> {
  const apartado = page.locator('details[data-apartado="instantaneas"]')
  if (!(await apartado.evaluate((d) => (d as HTMLDetailsElement).open))) await apartado.locator('summary').click()
}

/** Quita la fecha de exportación para comparar copias hechas en momentos distintos. */
export function sinFecha(texto: string): unknown {
  const o = JSON.parse(texto) as Record<string, unknown>
  delete o['exportedAt']
  return o
}

/** Enlace de la ficha del término ficticio por defecto. */
export const SLUG = 'termino-de-prueba'

/** Importa una copia con «Fusionar con mis datos» y espera el informe. */
export async function importarFusionando(page: Page, texto: string): Promise<void> {
  await elegirCopia(page, texto)
  await page.getByRole('button', { name: 'Fusionar con mis datos' }).click()
  await expect(page.locator('.informe')).toContainText('Fusión terminada')
}

/** Trae las cuatro fuentes ficticias de «palabra ficticia» (ver copiaCuatroFuentes), importándolas en Copias. */
export async function cargarCuatroFuentes(page: Page): Promise<void> {
  await importarFusionando(page, copiaCuatroFuentes())
}

/** Los nombres de los términos de la lista del Glosario. (Cada renglón lleva además sus dos datos.) */
export const nombresEnLaLista = (page: Page): Locator => page.locator('.lista-terminos .termino-nombre')

/** Los renglones de esa lista: lo que se pulsa para abrir la ficha de cada término. */
export const terminosDeLaLista = (page: Page): Locator => page.locator('.lista-terminos a.termino')

/** Baja por una lista larga, que se pinta por tramos, hasta que está entera. */
export async function listaEntera(page: Page): Promise<void> {
  const resto = page.locator('.mostrar-mas')
  await expect(async () => {
    if (await resto.count()) await resto.evaluate((e) => e.scrollIntoView())
    await expect(resto).toHaveCount(0, { timeout: 200 })
  }).toPass()
}

/** Abre el menú «···» de una tarjeta y elige una de las cosas que se pueden hacer con ella. */
export async function enElMenuDe(
  tarjeta: Locator,
  accion: 'Editar' | 'Marcar como preferida' | 'Quitar como preferida' | 'Mandar a la papelera',
): Promise<void> {
  await tarjeta.getByRole('button', { name: /^Más acciones de / }).click()
  await tarjeta.page().getByRole('dialog').getByRole('button', { name: accion, exact: true }).click()
}

/** Manda a la papelera la (única) definición de la ficha indicada, confirmando el diálogo. */
export async function borrarDefinicionDe(page: Page, slug: string): Promise<void> {
  await irA(page, { termino: slug })
  await enElMenuDe(page.locator('.tarjeta'), 'Mandar a la papelera')
  await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(page.locator('.tarjeta')).toHaveCount(0)
}

/** Cambia la cita de la (única) definición de la ficha indicada y la guarda. */
export async function editarCitaDe(page: Page, slug: string, cita: string): Promise<void> {
  await irA(page, { termino: slug })
  await enElMenuDe(page.locator('.tarjeta'), 'Editar')
  await expect(page).toHaveURL(EN_EDITAR_DEFINICION)
  await campo(page, 'cita').getByRole('textbox').fill(cita)
  await guardar(page)
  await expect(page).toHaveURL(EN_UNA_FICHA)
  await expect(page.locator('.tarjeta blockquote.cita')).toHaveText(`«${cita}»`)
}

/**
 * Otra pestaña abre una versión más nueva de la base de datos (y la cancela, para no cambiar nada de verdad):
 * esta pestaña debe dejar de guardar y pedir «Recargar».
 */
export function simularVersionNueva(page: Page): Promise<void> {
  return page.evaluate(
    () =>
      new Promise<void>((resolver) => {
        const peticion = indexedDB.open('glosario-espiritual', 99_990)
        peticion.onupgradeneeded = () => peticion.transaction?.abort()
        peticion.onerror = () => resolver()
        peticion.onsuccess = () => {
          peticion.result.close()
          resolver()
        }
      }),
  )
}

/**
 * Tras un error por un problema del almacenamiento, el aviso de arriba (el que dice qué hacer, con sus botones)
 * tiene el foco y se ve, y nada tapa sus botones; el error (`error`, lo que pasó con lo que se intentaba) sale dentro
 * de él, al principio, y no además abajo, como mensaje breve.
 */
export async function avisoIncidenciaALaVista(page: Page, error: string): Promise<void> {
  const aviso = page.locator('.aviso-incidencia')
  await expect(aviso).toBeFocused()
  await expect(aviso.getByRole('button', { name: 'Recargar' })).toBeInViewport()
  const a = (await aviso.boundingBox())!
  expect(a.y).toBeGreaterThanOrEqual(0)
  // Sin mover la página, cada botón del aviso recibe el toque en toda su superficie (se mira en nueve puntos): no hay
  // nada encima, ni siquiera en parte. (Un clic con «trial» no basta: si algo tapa el botón, prueba a mover la página
  // hasta que no lo tape.)
  for (const boton of await aviso.getByRole('button').all()) {
    const libre = await boton.evaluate((b) => {
      const r = b.getBoundingClientRect()
      const partes = [0.25, 0.5, 0.75]
      return partes.every((x) =>
        partes.every((y) => {
          const e = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)
          return e !== null && b.contains(e)
        }),
      )
    })
    expect(libre, `algo tapa «${await boton.textContent()}» (o no se ve)`).toBe(true)
  }
  await expect(aviso.locator('.error-incidencia')).toHaveText(error)
  await expect(aviso.locator('> *').first()).toHaveClass('error-incidencia')
  await expect(page.locator('.avisos .aviso-error')).toHaveCount(0)
}

/**
 * Como «Borrar datos del sitio» en los ajustes del navegador, con la app abierta. Después se intenta guardar una
 * definición nueva: la app nota que sus datos ya no están y lo avisa. Devuelve ese aviso.
 */
export async function borrarDatosDelSitio(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Storage.clearDataForOrigin', { origin: new URL(page.url()).origin, storageTypes: 'indexeddb' })
  await rellenarDefinicion(page, { ...FICTICIA, termino: 'escrito después de borrar', obra: 'Segundo Tratado Inventado', cita: 'Cita inventada escrita después de borrar.' })
  await guardar(page)
  const aviso = page.locator('.aviso-incidencia')
  await expect(aviso).toContainText('Los datos guardados en este navegador se han borrado o sustituido')
  return aviso
}

/** Vacía la papelera confirmando el diálogo. */
export async function vaciarPapelera(page: Page): Promise<void> {
  await irA(page, 'papelera')
  await page.getByRole('button', { name: 'Vaciar la papelera' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Vaciar la papelera' }).click()
  await expect(page.getByText('La papelera está vacía')).toBeVisible()
}

/**
 * Desde la próxima página que se abra, en el almacén de las instantáneas no cabe nada, hasta que se libera espacio (liberarEspacio): la app
 * no puede actualizar los datos de una versión anterior.
 */
export async function sinEspacioParaLaInstantanea(page: Page): Promise<void> {
  await page.addInitScript(() => {
    for (const como of ['add', 'put'] as const) {
      const original = IDBObjectStore.prototype[como]
      IDBObjectStore.prototype[como] = function (this: IDBObjectStore, ...args: [unknown, IDBValidKey?]) {
        if (this.transaction.db.name.endsWith('-instantaneas') && !localStorage.getItem('prueba-hay-espacio')) throw new DOMException('Sin espacio', 'QuotaExceededError')
        return original.apply(this, args)
      }
    }
  })
}

export const liberarEspacio = (page: Page) => page.evaluate(() => localStorage.setItem('prueba-hay-espacio', 'sí'))

/** La ventana de esa pestaña: la base que tiene cogida, y si ya le han dicho que la suelte. */
export type Vieja = Window & { bd: IDBDatabase; avisada: boolean }

/**
 * Una pestaña en la que sigue abierta la 1.0.0, con sus datos: tiene cogida su base. Cuando otra la quiere actualizar, el navegador se lo dice, y
 * la 1.0.0 la suelta en el acto (`loAtiende`), salvo que el navegador la tenga dormida.
 */
export async function pestanaVieja(context: BrowserContext, loAtiende: boolean): Promise<Page> {
  const vieja = await context.newPage()
  await ponerLoDeLaV1(vieja)
  await vieja.evaluate(
    ([nombre, loAtiende]) =>
      new Promise<void>((ya, mal) => {
        const peticion = indexedDB.open(nombre)
        peticion.onsuccess = () => {
          const w = window as unknown as Vieja
          w.bd = peticion.result
          w.bd.onversionchange = () => {
            w.avisada = true
            if (loAtiende) w.bd.close()
          }
          ya()
        }
        peticion.onerror = () => mal(peticion.error)
      }),
    [NOMBRE_BD, loAtiende] as const,
  )
  return vieja
}

/**
 * Simula Web Share: `canShare` acepta .json o solo .txt; `share` termina bien, se cancela, falla o se queda
 * esperando (el menú de compartir sigue abierto) hasta que la prueba llama a terminarShare.
 */
export async function simularCompartir(page: Page, opciones: { aceptaJson: boolean }): Promise<void> {
  await page.addInitScript(({ aceptaJson }) => {
    const w = window as unknown as {
      compartidos: { nombre: string; tipo: string; texto: string; dentroDelClic: boolean }[]
      respuestaShare: 'ok' | 'cancelar' | 'fallar' | 'esperar'
      terminarShare?: () => void
    }
    w.compartidos = []
    w.respuestaShare = 'ok'
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: (d?: ShareData) => Boolean(d?.files?.length) && d!.files!.every((f) => f.type === 'text/plain' || (aceptaJson && f.type === 'application/json')),
    })
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (d: ShareData) => {
        // share() debe llamarse en el mismo toque, sin esperas (si no, Safari lo rechaza).
        const dentroDelClic = window.event?.type === 'click'
        const f = d.files![0]!
        w.compartidos.push({ nombre: f.name, tipo: f.type, texto: await f.text(), dentroDelClic })
        if (w.respuestaShare === 'esperar') await new Promise<void>((terminar) => (w.terminarShare = terminar))
        if (w.respuestaShare === 'cancelar') throw new DOMException('Cancelado', 'AbortError')
        if (w.respuestaShare === 'fallar') throw new DOMException('No permitido', 'NotAllowedError')
      },
    })
  }, opciones)
}

/** Lo que hará el próximo `share` simulado (ver simularCompartir). */
export const respuestaShare = (page: Page, r: 'ok' | 'cancelar' | 'fallar' | 'esperar') =>
  page.evaluate((x) => ((window as unknown as { respuestaShare: string }).respuestaShare = x), r)

/** Termina bien el `share` simulado que estaba esperando (como si se eligiera «Guardar en Archivos»). */
export const terminarShare = (page: Page) => page.evaluate(() => (window as unknown as { terminarShare: () => void }).terminarShare())

/** Los archivos que recibió el `share` simulado, con su texto y si se llamó dentro del toque. */
export const compartidos = (page: Page) =>
  page.evaluate(() => (window as unknown as { compartidos: { nombre: string; tipo: string; texto: string; dentroDelClic: boolean }[] }).compartidos)

/**
 * De lo que encaja con `patron` en la pantalla abierta, lo que queda repartido entre dos renglones y con qué ancho: se mira
 * desde un teléfono pequeño hasta un computador. Lo que está plegado no cuenta; y si no hay nada que mirar, falla.
 */
export async function partidos(page: Page, patron: RegExp): Promise<string[]> {
  const mal: string[] = []
  for (let ancho = 320; ancho <= 1280; ancho += 24) {
    await page.setViewportSize({ width: ancho, height: 800 })
    const vistos = await page.locator('#contenido').evaluate((e, patron) => {
      const letras: { nodo: Text; en: number }[] = []
      const paseo = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
      for (let n = paseo.nextNode() as Text | null; n; n = paseo.nextNode() as Text | null) for (let en = 0; en < n.length; en++) letras.push({ nodo: n, en })
      return [...(e.textContent ?? '').matchAll(patron)].flatMap((m) => {
        const alturas = letras.slice(m.index, m.index + m[0].length).map(({ nodo, en }) => {
          const letra = document.createRange()
          letra.setStart(nodo, en)
          letra.setEnd(nodo, en + 1)
          const { top, height } = letra.getBoundingClientRect()
          return height ? Math.round(top) : null
        })
        return alturas.includes(null) ? [] : [{ texto: m[0], entero: new Set(alturas).size === 1 }]
      })
    }, patron)
    expect(vistos.length, `nada que encaje con ${patron} a ${ancho} px`).toBeGreaterThan(0)
    mal.push(...vistos.filter((v) => !v.entero).map((v) => `${v.texto} a ${ancho} px`))
  }
  return mal
}
