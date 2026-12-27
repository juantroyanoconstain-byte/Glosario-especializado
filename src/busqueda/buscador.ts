/**
 * Buscador del glosario.
 *
 * Las pantallas solo usan esta interfaz (crearBuscador / Buscador): MiniSearch queda escondido aquí
 * dentro, para poder cambiarlo por otra biblioteca sin tocar el resto de la app.
 *
 * - Lo indexado y lo buscado pasan por el MISMO plegado (`plegar`): sin mayúsculas, tildes ni diéresis,
 *   pero conservando la ñ («obediéncia» → «obediencia», «pingüino» → «pinguino», «año» ≠ «ano»).
 * - Busca por prefijo (responde mientras escribes) y tolera erratas solo en palabras de 5 letras o más.
 * - Todas las palabras de la búsqueda deben aparecer (en uno u otro campo).
 */
import MiniSearch from 'minisearch'
import { plegar } from '../dominio/normalizar'
import type { Id } from '../dominio/tipos'

/** Qué representa cada documento del índice. */
export type TipoDocumento = 'termino' | 'termino-sin-documentar' | 'autor' | 'definicion' | 'borrador'

export interface DocumentoBusqueda {
  /** Único en todo el índice (p. ej. «d:<id>»). */
  id: string
  tipo: TipoDocumento
  /** Identificador del registro al que apunta. */
  refId: Id
  termino?: string
  variantes?: string
  acepcion?: string
  autor?: string
  obra?: string
  cita?: string
}

export interface Coincidencia {
  tipo: TipoDocumento
  refId: Id
  puntuacion: number
  /** Las palabras suyas que coinciden, plegadas: para señalarlas en lo que se enseñe (ver dondeEstan). */
  palabras: string[]
}

export interface Buscador {
  /** Coincidencias de mayor a menor relevancia. Una consulta vacía no devuelve nada. */
  buscar(consulta: string): Coincidencia[]
  /** Número de documentos indexados. */
  readonly tamano: number
}

const CAMPOS = ['termino', 'variantes', 'acepcion', 'autor', 'obra', 'cita'] as const

/** Más peso para el término; luego sus variantes; la cita, el que menos. */
const PESOS: Record<(typeof CAMPOS)[number], number> = {
  termino: 3,
  variantes: 2,
  acepcion: 1.5,
  autor: 1.5,
  obra: 1.5,
  cita: 1,
}

/** El mismo plegado al indexar y al buscar. Devuelve null para descartar palabras vacías. */
export function procesarPalabra(palabra: string): string | null {
  const p = plegar(palabra)
  return p === '' ? null : p
}

/** Una palabra: lo que hay entre espacios y signos de puntuación, que es por donde las parte MiniSearch. */
const PALABRA = /[^\n\r\p{Z}\p{P}]+/gu

/** Dónde está en un texto cada una de las palabras encontradas: su principio y su final. */
export function dondeEstan(texto: string, encontradas: ReadonlySet<string>): [desde: number, hasta: number][] {
  if (encontradas.size === 0) return []
  return [...texto.matchAll(PALABRA)].filter((m) => encontradas.has(plegar(m[0]))).map((m) => [m.index, m.index + m[0].length])
}

/** Búsqueda aproximada solo en palabras de 5 letras o más (así «ano» nunca encuentra «año»). */
export function tolerancia(palabra: string): number | false {
  return palabra.length >= 5 ? 0.2 : false
}

export function crearBuscador(documentos: Iterable<DocumentoBusqueda>): Buscador {
  const motor = new MiniSearch<DocumentoBusqueda>({
    fields: [...CAMPOS],
    storeFields: ['tipo', 'refId'],
    processTerm: procesarPalabra,
    searchOptions: {
      processTerm: procesarPalabra,
      boost: PESOS,
      prefix: true,
      fuzzy: tolerancia,
      combineWith: 'AND',
    },
  })
  motor.addAll([...documentos])
  return {
    get tamano() {
      return motor.documentCount
    },
    buscar(consulta: string): Coincidencia[] {
      if (consulta.trim() === '') return []
      return motor.search(consulta).map((r) => ({
        tipo: r['tipo'] as TipoDocumento,
        refId: r['refId'] as Id,
        puntuacion: r.score,
        palabras: r.terms,
      }))
    },
  }
}
