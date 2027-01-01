/**
 * Lo que las fichas del glosario tienen dentro (fechas, tipos, clases y estados) y cómo se llaman sus tablas.
 *
 * Las fichas en sí son las de los datos (datos/nucleo/tipos.ts): aquí solo se nombran, para que las reglas y las pantallas las
 * tomen de un sitio y no haya dos definiciones de lo mismo. Son las que se ven; lo que se guarda (`Crudo`) no sale de datos/.
 */
export type { Autor, Definicion, Edicion, FichaPorTabla, Obra, Registro, Termino } from '../datos/nucleo/tipos'

export type Id = string

/** Precisión con la que se conoce una fecha. */
export type Precision = 'dia' | 'mes' | 'anio' | 'intervalo' | 'antes' | 'despues' | 'siglo' | 'desconocida'

/**
 * Fecha con su precisión real. Los años antes de Cristo son negativos
 * (−400 = 400 a. C.). Nunca se completa un dato que no se introdujo.
 */
export interface Fecha {
  precision: Precision
  /** Año (día, mes, año, intervalo —inicio—, antes de, después de). */
  anio?: number
  /** Mes, 1–12 (día, mes). */
  mes?: number
  /** Día, 1–31 (día). */
  dia?: number
  /** Año final de un intervalo. */
  anioFin?: number
  /** Fecha aproximada («c.»): solo para año e intervalo. */
  aprox?: boolean
  /** Siglo: 6 = s. VI; negativo = antes de Cristo. */
  siglo?: number
}

export type ClaseAutor = 'persona' | 'organizacion'

export type ClaseDefinicion = 'formal' | 'ensenanza' | 'sin'
export type EstadoVerificacion = 'verificada' | 'por-cotejar' | 'sin-verificar'

export type Tabla = 'terminos' | 'autores' | 'obras' | 'ediciones' | 'definiciones'

export const TABLAS: readonly Tabla[] = ['terminos', 'autores', 'obras', 'ediciones', 'definiciones']

/** Listas editables por el usuario. */
export interface Listas {
  tiposAutor: string[]
  tiposDocumento: string[]
}

export const LISTAS_POR_DEFECTO: Listas = {
  tiposAutor: [
    'Papa',
    'Santo/a',
    'Beato/a',
    'Doctor/a de la Iglesia',
    'Padre de la Iglesia',
    'Concilio',
    'Magisterio',
    'Dicasterio',
    'Conferencia episcopal',
    'Obispo',
    'Fundador/a',
    'Místico/a',
    'Teólogo/a',
    'Orden religiosa',
    'Organización',
  ],
  tiposDocumento: [
    'Encíclica',
    'Exhortación apostólica',
    'Carta apostólica',
    'Constitución',
    'Decreto',
    'Declaración',
    'Catecismo',
    'Código',
    'Audiencia general',
    'Homilía',
    'Mensaje',
    'Regla',
    'Tratado',
    'Sermón',
    'Carta',
    'Obra mística',
    'Libro',
    'Diccionario',
    'Otro',
  ],
}

export const NOMBRE_CLASE: Record<ClaseDefinicion, string> = {
  formal: 'Definición formal',
  ensenanza: 'Enseñanza o descripción',
  sin: 'Sin clasificar',
}

export const NOMBRE_ESTADO: Record<EstadoVerificacion, string> = {
  verificada: 'Verificada',
  'por-cotejar': 'Por cotejar',
  'sin-verificar': 'Sin verificar',
}

export const NOMBRE_CLASE_AUTOR: Record<ClaseAutor, string> = {
  persona: 'Persona',
  organizacion: 'Organización',
}
