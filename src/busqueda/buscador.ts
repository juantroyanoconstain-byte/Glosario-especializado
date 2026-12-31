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
 * - Al cambiar los datos no se empieza de nuevo: se cambia en el índice solo lo que haya cambiado, y se
 *   encuentra lo mismo y en el mismo orden que si se hubiera hecho entero.
 */
import MiniSearch from 'minisearch'
import { plegar } from '../dominio/normalizar'
import type { Id } from '../dominio/tipos'

/** Qué representa cada documento del índice. */
export type TipoDocumento = 'termino' | 'autor' | 'definicion' | 'borrador'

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
  /**
   * Coincidencias de mayor a menor relevancia; las que empatan, en el orden en que se dieron los documentos. Una consulta vacía no
   * devuelve nada.
   */
  buscar(consulta: string): Coincidencia[]
  /** Lo pone al día: se le dan otra vez todos los documentos, y solo cuestan los que han cambiado. */
  poner(documentos: Iterable<DocumentoBusqueda>): void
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

const nuevoMotor = (alIndexar: typeof procesarPalabra) =>
  new MiniSearch<DocumentoBusqueda>({
    fields: [...CAMPOS],
    // Los campos que un documento no lleva se le dan vacíos: MiniSearch no los cuenta al calcular lo que mide de media cada campo, y al
    // quitar documentos esa media, que entra en la relevancia, dejaría de ser la suya.
    extractField: (documento, campo) => documento[campo as keyof DocumentoBusqueda] ?? '',
    processTerm: alIndexar,
    searchOptions: {
      processTerm: procesarPalabra,
      boost: PESOS,
      prefix: true,
      fuzzy: tolerancia,
      combineWith: 'AND',
    },
  })

const dicenLoMismo = (a: DocumentoBusqueda, b: DocumentoBusqueda): boolean => CAMPOS.every((campo) => a[campo] === b[campo])

export function crearBuscador(documentos: Iterable<DocumentoBusqueda>): Buscador {
  // Las mismas palabras salen una y otra vez en las citas: mientras se indexa, cada una se pliega una sola vez.
  const plegadas = new Map<string, string | null>()
  const alIndexar = (palabra: string): string | null => {
    let plegada = plegadas.get(palabra)
    if (plegada === undefined) plegadas.set(palabra, (plegada = procesarPalabra(palabra)))
    return plegada
  }
  let motor = nuevoMotor(alIndexar)
  /** Lo que hay en el índice, y en qué lugar se dio. */
  let puestos = new Map<string, { documento: DocumentoBusqueda; lugar: number }>()

  const buscador: Buscador = {
    get tamano() {
      return motor.documentCount
    },
    poner(documentos) {
      const ahora: typeof puestos = new Map()
      for (const documento of documentos) ahora.set(documento.id, { documento, lugar: ahora.size })
      const sigueIgual = (documento: DocumentoBusqueda, otros: typeof puestos) => {
        const otro = otros.get(documento.id)
        return otro !== undefined && dicenLoMismo(documento, otro.documento)
      }
      const sobran = [...puestos.values()].filter((p) => !sigueIgual(p.documento, ahora))
      let faltan = [...ahora.values()].filter((p) => !sigueIgual(p.documento, puestos))
      // Quitar cuesta como poner: si cambia más de la mitad, se tarda menos empezando de nuevo.
      if (sobran.length > ahora.size / 2) {
        motor = nuevoMotor(alIndexar)
        faltan = [...ahora.values()]
      } else for (const p of sobran) motor.remove(p.documento)
      motor.addAll(faltan.map((p) => p.documento))
      plegadas.clear()
      puestos = ahora
    },
    buscar(consulta) {
      if (consulta.trim() === '') return []
      return motor
        .search(consulta)
        .flatMap((r) => {
          const suyo = puestos.get(r.id as string)
          // Lo mismo, sumado en otro orden, sale con otras cifras al final, y dos que empatan dejarían de hacerlo: se quitan.
          return suyo ? [{ ...suyo, puntuacion: Math.fround(r.score), palabras: r.terms }] : []
        })
        .sort((a, b) => b.puntuacion - a.puntuacion || a.lugar - b.lugar)
        .map(({ documento: { tipo, refId }, puntuacion, palabras }) => ({ tipo, refId, puntuacion, palabras }))
    },
  }
  buscador.poner(documentos)
  return buscador
}
