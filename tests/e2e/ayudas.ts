/**
 * Ayudas para las pruebas de extremo a extremo. Los datos son claramente ficticios.
 */
import { expect, type Download, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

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

/** Carga los 4 ejemplos de «obediencia» desde Ajustes. */
export async function cargarEjemplos(page: Page): Promise<void> {
  await page.goto('#/ajustes')
  await page.getByRole('button', { name: 'Cargar ejemplos' }).click()
  await expect(page.locator('.avisos')).toContainText('Ejemplos cargados: 4 definiciones nuevas de «obediencia».')
}

export function campo(page: Page, nombre: string) {
  return page.locator(`[data-campo="${nombre}"]`)
}

/** Abre el formulario «Añadir definición» y lo rellena (lo que no se indique, queda vacío). */
export async function rellenarDefinicion(page: Page, d: DatosFormulario): Promise<void> {
  await page.goto('#/nueva')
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
  if (d.url || d.tomadaDe) {
    await page.locator('details[data-seccion="consulta"]').evaluate((el) => ((el as HTMLDetailsElement).open = true))
    if (d.url) await campo(page, 'url').getByRole('textbox').fill(d.url)
    if (d.tomadaDe) await campo(page, 'tomadaDe').getByRole('textbox').fill(d.tomadaDe)
  }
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
  await expect(page).toHaveURL(/#\/termino\//)
  await expect(page.locator('.tarjeta').first()).toBeVisible()
}

/** Pulsa «Descargar copia» en Ajustes y devuelve el texto del archivo descargado. */
export async function descargarCopia(page: Page): Promise<{ texto: string; descarga: Download }> {
  await page.goto('#/ajustes')
  // Se quitan los mensajes breves que haya, para que el de esta copia sea nuevo seguro.
  await page.evaluate(() => document.querySelector('.avisos')?.replaceChildren())
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar copia' }).click()])
  const ruta = await descarga.path()
  // La app solo da este mensaje después de guardar la fecha de la copia: así, recargar justo
  // después no la pierde (en GitHub, más lento, a veces se recargaba antes de guardarla).
  await expect(page.locator('.avisos .aviso-exito')).toContainText(`Copia descargada: ${descarga.suggestedFilename()}.`)
  return { texto: await readFile(ruta, 'utf8'), descarga }
}

/** Elige un archivo de copia en Ajustes (sin confirmar todavía la importación). */
export async function elegirCopia(page: Page, texto: string, nombre = 'glosario-prueba.json'): Promise<void> {
  await page.goto('#/ajustes')
  await page.locator('input[type="file"]').setInputFiles({ name: nombre, mimeType: 'application/json', buffer: Buffer.from(texto, 'utf8') })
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

/** Manda a la papelera la (única) definición de la ficha indicada, confirmando el diálogo. */
export async function borrarDefinicionDe(page: Page, slug: string): Promise<void> {
  await page.goto(`#/termino/${slug}`)
  await page.locator('.tarjeta').getByRole('button', { name: 'Borrar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Mandar a la papelera' }).click()
  await expect(page.locator('.tarjeta')).toHaveCount(0)
}

/** Cambia la cita de la (única) definición de la ficha indicada y la guarda. */
export async function editarCitaDe(page: Page, slug: string, cita: string): Promise<void> {
  await page.goto(`#/termino/${slug}`)
  await page.locator('.tarjeta').getByRole('link', { name: 'Editar' }).click()
  await expect(page).toHaveURL(/#\/definicion\//)
  await campo(page, 'cita').getByRole('textbox').fill(cita)
  await guardar(page)
  await expect(page).toHaveURL(/#\/termino\//)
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
 * tiene el foco y se ve, y el mensaje breve del error no lo tapa.
 */
export async function avisoIncidenciaALaVista(page: Page): Promise<void> {
  const aviso = page.locator('.aviso-incidencia')
  await expect(aviso).toBeFocused()
  await expect(aviso.getByRole('button', { name: 'Recargar' })).toBeInViewport()
  const a = (await aviso.boundingBox())!
  expect(a.y).toBeGreaterThanOrEqual(0)
  const m = (await page.locator('.avisos .aviso-error').last().boundingBox())!
  expect(m.y >= a.y + a.height || m.y + m.height <= a.y, 'el mensaje breve tapa el aviso de arriba').toBe(true)
}

/** Vacía la papelera confirmando el diálogo. */
export async function vaciarPapelera(page: Page): Promise<void> {
  await page.goto('#/papelera')
  await page.getByRole('button', { name: 'Vaciar la papelera' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Vaciar la papelera' }).click()
  await expect(page.getByText('La papelera está vacía.')).toBeVisible()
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
