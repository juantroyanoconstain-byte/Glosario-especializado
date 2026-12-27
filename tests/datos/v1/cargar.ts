/**
 * Pone en un navegador (o en la IndexedDB simulada de Vitest), tal cual, lo que dejó la versión 1.0.0: los datos
 * congelados de esta carpeta (ver LEEME.md).
 *
 * A propósito, aquí no se usa nada del código de la app ni de Dexie: solo la API del navegador. Así, lo que se
 * carga sigue siendo «lo que dejó la 1.0.0» aunque el código de la app cambie.
 */
import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'

// ---------------------------------------------------------------------------------------------------------------
// La forma de los archivos
// ---------------------------------------------------------------------------------------------------------------

export interface AlmacenCongelado {
  nombre: string
  rutaDeClave: string | string[] | null
  autoincremento: boolean
  indices: { nombre: string; rutaDeClave: string | string[]; unico: boolean; multiEntrada: boolean }[]
  filas: { clave: IDBValidKey; valor: unknown }[]
}

/** Una base de IndexedDB entera. `version` es la del navegador (la versión 1 de la app es para él la 10). */
export interface BaseCongelada {
  nombre: string
  version: number
  almacenes: AlmacenCongelado[]
}

/** Un registro de la 1.0.0 (término, autor, obra, edición o definición) o una marca de borrado, sin más detalle. */
export interface FilaV1 {
  id: string
  borradoEn: number | null
  actualizadoEn: number
  [campo: string]: unknown
}

export const TABLAS_V1 = ['terminos', 'autores', 'obras', 'ediciones', 'definiciones', 'marcas'] as const
export type DatosV1 = Record<(typeof TABLAS_V1)[number], FilaV1[]>

/** Una copia (archivo .json) de la 1.0.0. */
export interface CopiaV1 {
  formato: string
  schemaVersion: number
  exportedAt: string
  appVersion: string
  recuentos: Record<string, number>
  listas: { tiposAutor: string[]; tiposDocumento: string[] } | null
  datos: DatosV1
}

/** Lo que había en localStorage, y qué anotación es cada formulario a medias. */
export interface FormulariosV1 {
  casos: {
    definicionNueva: { clave: string }
    edicionDeDefinicion: { clave: string; definicion: string }
    edicionDeAutor: { clave: string; autor: string }
  }
  localStorage: Record<string, string>
}

/** Lo mismo en la segunda foto: uno de cada pantalla en la que se escribe, con todos sus campos llenos. */
export interface FormulariosBV1 {
  casos: FormulariosV1['casos'] & {
    edicionDeTermino: { clave: string; termino: string }
    edicionDeObra: { clave: string; obra: string }
    edicionDeEdicion: { clave: string; edicion: string }
  }
  localStorage: Record<string, string>
}

/** Qué registros llevan cada huella de la primera foto (LEEME.md las explica). */
export interface HuellasV1 {
  i: { termino: string; definicionBorradaAManoAntes: string; definicionesArrastradas: string[] }
  ii: { termino: string; definicionRestaurada: string; definicionQueSigueEnLaPapelera: string }
  iii: {
    borradosDelTodo: Record<'definiciones' | 'ediciones' | 'obras' | 'autores' | 'terminos', string[]>
    terminoQueSeQuedoSinDefiniciones: string
    despues: { definicionSuelta: string; obra: string; edicionDeEsaObra: string; definicionDeEsaObra: string }
  }
  iv: {
    autores: { seQueda: string; aLaPapelera: string; aviso: string }
    obras: {
      seQueda: string
      aLaPapelera: string
      definicionEnLaPapeleraAlUnir: string
      definicionesVivasQueCambiaronDeObra: string[]
      edicionQueCambioDeObra: string
      aviso: string
    }
  }
  v: { definicion: string; fechaVerificacion: string; editadaEl: string }
  vi: Record<'terminos' | 'autores' | 'obras' | 'ediciones' | 'definiciones', string[]>
  vii: { instantaneas: { id: string; motivo: string; detalle: string }[] }
  viii: { seQueda: string; aLaPapelera: string; definicionQueCambioDeTermino: string; preferidaQueSeQuedo: string; aviso: string }
  ix: { terminos: string[]; definicionDelQueLlegoDelTelefono: string }
  x: { termino: string; preferidaEnLaPapelera: string; preferidaViva: string }
}

/** Qué registros llevan cada huella de la segunda. */
export interface HuellasBV1 {
  xi: { termino: string; definicion: string; obraDeAntes: string; obra: string }
  xii: { definiciones: string[]; edicionArrastrada: string; edicionBorradaAManoAntes: string; obra: string; autor: string }
  xiii: { obra: string; definicion: string; cambiadasDeObraAlUnir: { definicion: string; edicion: string }; edicion: string }
  xiv: { termino: string; conObra: { definicion: string; obra: string; edicion: string }; sinObra: { definicion: string; obra: string } }
  xv: { termino: string; definicion: string }
  xvi: { porCotejar: string; sinVerificar: string }
  xvii: { obra: string; tipoDocumento: string }
  xviii: { obras: string[]; definiciones: string[] }
  xix: { termino: string; obra: string; autor: string; edicion: string; definicionEnLaPapelera: string }
  xx: { autores: string[]; obras: string[] }
  xxi: { terminoDeAntes: string; termino: string; definicion: string }
  xxii: { instantaneas: { id: string; motivo: string; detalle: string; pendiente: boolean }[] }
}

// ---------------------------------------------------------------------------------------------------------------
// Leer los archivos (cada llamada da objetos nuevos: cambiarlos no estropea nada)
// ---------------------------------------------------------------------------------------------------------------

/** Las dos fotos: «a», la primera (generar.mjs), y «b», las formas que le faltan a la primera (generar-b.mjs). */
export const FOTOS_V1 = ['a', 'b'] as const
export type FotoV1 = (typeof FOTOS_V1)[number]

const COPIA = { a: 'copia-1.0.0.json', b: 'copia-1.0.0-b.json' } as const
const BASE = { a: 'base-1.0.0.json', b: 'base-1.0.0-b.json' } as const

/** Todos los archivos congelados. */
export const ARCHIVOS_V1 = [
  COPIA.a,
  BASE.a,
  'formularios-a-medias-1.0.0.json',
  'huellas-1.0.0.json',
  COPIA.b,
  BASE.b,
  'formularios-a-medias-1.0.0-b.json',
  'huellas-1.0.0-b.json',
  'base-1.0.0-recien-estrenada.json',
] as const

/** El texto de un archivo congelado (en Windows, Git puede descargarlo con otros saltos de línea). */
export const textoV1 = (archivo: (typeof ARCHIVOS_V1)[number]): string => readFileSync(new URL(archivo, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

const leer = <T>(archivo: (typeof ARCHIVOS_V1)[number]): T => JSON.parse(textoV1(archivo)) as T

/** El archivo que dio el botón «Descargar copia» de la 1.0.0, letra por letra. */
export const textoCopiaV1 = (foto: FotoV1 = 'a'): string => textoV1(COPIA[foto])
export const copiaV1 = (foto: FotoV1 = 'a'): CopiaV1 => leer<CopiaV1>(COPIA[foto])
/** Todo lo que la 1.0.0 tenía en IndexedDB. */
export const basesV1 = (foto: FotoV1 = 'a'): BaseCongelada[] => leer<{ bases: BaseCongelada[] }>(BASE[foto]).bases
/** Lo mismo, en un aparato en el que solo se abrió la app. */
export const basesRecienEstrenadasV1 = (): BaseCongelada[] => leer<{ bases: BaseCongelada[] }>('base-1.0.0-recien-estrenada.json').bases
/** Todo lo que la 1.0.0 tenía en localStorage en la primera foto, con tres formularios a medias. */
export const formulariosV1 = (): FormulariosV1 => leer<FormulariosV1>('formularios-a-medias-1.0.0.json')
/** Y en la segunda, con seis formularios a medias, llenos. */
export const formulariosBV1 = (): FormulariosBV1 => leer<FormulariosBV1>('formularios-a-medias-1.0.0-b.json')
export const huellasV1 = (): HuellasV1 => leer<{ huellas: HuellasV1 }>('huellas-1.0.0.json').huellas
export const huellasBV1 = (): HuellasBV1 => leer<{ huellas: HuellasBV1 }>('huellas-1.0.0-b.json').huellas

// ---------------------------------------------------------------------------------------------------------------
// Ponerlos en IndexedDB y volver a leerla, solo con la API del navegador
// ---------------------------------------------------------------------------------------------------------------

/**
 * Crea cada base tal como estaba (nombre, versión, almacenes con su clave y sus índices, y filas). Si alguna ya
 * existe, falla sin tocarla. No usa nada de fuera de la función: Playwright la manda entera al navegador.
 */
export async function sembrarBases(bases: BaseCongelada[]): Promise<void> {
  for (const base of bases) {
    let creada = false
    const bd = await new Promise<IDBDatabase>((resolver, rechazar) => {
      const peticion = indexedDB.open(base.nombre, base.version)
      peticion.onupgradeneeded = (ev) => {
        if (ev.oldVersion !== 0) {
          peticion.transaction?.abort()
          return
        }
        creada = true
        for (const a of base.almacenes) {
          const almacen = peticion.result.createObjectStore(a.nombre, { keyPath: a.rutaDeClave, autoIncrement: a.autoincremento })
          for (const i of a.indices) almacen.createIndex(i.nombre, i.rutaDeClave, { unique: i.unico, multiEntry: i.multiEntrada })
          for (const f of a.filas) {
            if (a.rutaDeClave === null) almacen.add(f.valor, f.clave)
            else almacen.add(f.valor)
          }
        }
      }
      peticion.onsuccess = () => resolver(peticion.result)
      peticion.onerror = () => rechazar(peticion.error)
      peticion.onblocked = () => rechazar(new Error(`La base «${base.nombre}» está abierta en otro sitio.`))
    })
    bd.close()
    if (!creada) throw new Error(`La base «${base.nombre}» ya existía: los datos congelados se cargan en un navegador vacío.`)
  }
}

/**
 * Todas las bases tal como están ahora, con la misma forma que las congeladas y el mismo orden (por nombre). No
 * usa nada de fuera de la función: Playwright la manda entera al navegador.
 */
export async function leerBases(): Promise<BaseCongelada[]> {
  const pedir = <T>(peticion: IDBRequest<T>) =>
    new Promise<T>((resolver, rechazar) => {
      peticion.onsuccess = () => resolver(peticion.result)
      peticion.onerror = () => rechazar(peticion.error)
    })
  const nombres = (await indexedDB.databases()).flatMap((b) => (b.name ? [b.name] : [])).sort()
  const bases: BaseCongelada[] = []
  for (const nombre of nombres) {
    const bd = await pedir(indexedDB.open(nombre))
    try {
      const almacenes: AlmacenCongelado[] = []
      for (const a of [...bd.objectStoreNames].sort()) {
        const almacen = bd.transaction(a, 'readonly').objectStore(a)
        const [claves, valores] = await Promise.all([pedir(almacen.getAllKeys()), pedir(almacen.getAll() as IDBRequest<unknown[]>)])
        almacenes.push({
          nombre: a,
          rutaDeClave: almacen.keyPath,
          autoincremento: almacen.autoIncrement,
          indices: [...almacen.indexNames].sort().map((i) => {
            const indice = almacen.index(i)
            return { nombre: indice.name, rutaDeClave: indice.keyPath, unico: indice.unique, multiEntrada: indice.multiEntry }
          }),
          filas: claves.map((clave, i) => ({ clave, valor: valores[i] })),
        })
      }
      bases.push({ nombre, version: bd.version, almacenes })
    } finally {
      bd.close()
    }
  }
  return bases
}

/** Las filas de todas las bases, cada una con su sitio: «base/almacén/clave». Así se comparan una a una. */
export function filasDe(bases: BaseCongelada[]): Record<string, unknown> {
  return Object.fromEntries(bases.flatMap((b) => b.almacenes.flatMap((a) => a.filas.map((f) => [`${b.nombre}/${a.nombre}/${String(f.clave)}`, f.valor] as const))))
}

const PAGINA_EN_BLANCO = 'pagina-en-blanco-de-las-pruebas.html'

/**
 * Playwright: deja el navegador como si la 1.0.0 hubiera estado instalada en él (sus bases y lo anotado en
 * localStorage). Lo hace desde una página en blanco del mismo sitio, antes de que se abra la app, y se queda en
 * ella: después, cada prueba abre la app (`page.goto('./')`).
 */
export async function ponerLoDeLaV1(page: Page, que: { bases?: BaseCongelada[]; localStorage?: Record<string, string> } = {}): Promise<void> {
  await page.route(`**/${PAGINA_EN_BLANCO}`, (ruta) => ruta.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>Página en blanco de las pruebas</title>' }))
  await page.goto(`./${PAGINA_EN_BLANCO}`)
  // (Van como «unknown»: los tipos de Playwright se pierden con el de una clave de IndexedDB, que se contiene a sí mismo.)
  const bases: unknown = que.bases ?? basesV1()
  await page.evaluate(sembrarBases as (bases: unknown) => Promise<void>, bases)
  await page.evaluate((anotado) => {
    for (const [clave, valor] of Object.entries(anotado)) localStorage.setItem(clave, valor)
  }, que.localStorage ?? formulariosV1().localStorage)
}
