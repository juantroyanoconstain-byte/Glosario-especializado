/**
 * Estructura de los datos del glosario.
 *
 * Todo registro lleva un identificador único (UUID), la fecha de creación,
 * la del último cambio y, si está en la papelera, la de borrado. Con eso se
 * pueden fusionar copias de varios dispositivos sin duplicar ni resucitar
 * lo borrado. Las fechas internas son milisegundos desde 1970 (UTC).
 */

export type Id = string

export interface Registro {
  id: Id
  creadoEn: number
  actualizadoEn: number
  /** Si no es null, el registro está en la papelera desde ese momento. */
  borradoEn: number | null
}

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

export interface Termino extends Registro {
  nombre: string
  /** Otras grafías, el término en latín, etc. */
  variantes: string[]
}

export type ClaseAutor = 'persona' | 'organizacion'

export interface Autor extends Registro {
  nombre: string
  clase: ClaseAutor
  /** Varios tipos a la vez: san Juan Pablo II es «Papa» y «Santo/a». */
  tipos: string[]
  /** Fechas de vida o pontificado, en texto libre (opcional). */
  notaFechas: string
}

export interface Obra extends Registro {
  titulo: string
  autorId: Id | null
  /** Quien promulgó el documento (p. ej., el Catecismo lo promulgó san Juan Pablo II). */
  promulgadoPorId: Id | null
  tipoDocumento: string
  fecha: Fecha | null
  /** De dónde sale la datación. */
  notaFecha: string
  idiomaOriginal: string
  /** URL general de la obra. */
  url: string
}

/** Edición o traducción concreta que se consultó (puede haber varias por obra). */
export interface Edicion extends Registro {
  obraId: Id
  titulo: string
  traductor: string
  editorial: string
  lugar: string
  anio: string
  /** Otros datos: número de edición, tomo… */
  detalles: string
  url: string
}

export type ClaseDefinicion = 'formal' | 'ensenanza' | 'sin'
export type EstadoVerificacion = 'verificada' | 'por-cotejar' | 'sin-verificar'

export interface Definicion extends Registro {
  terminoId: Id
  /** Acepción opcional, p. ej. «obediencia de la fe». */
  acepcion: string
  obraId: Id | null
  edicionId: Id | null
  /** Cita literal. */
  cita: string
  textoOriginal: string
  /** Número, capítulo y versículos, cuestión y artículo, canon… */
  localizacion: string
  /** Página en la edición; si no hay páginas fijas, posición o minuto. */
  pagina: string
  /** Fecha propia, cuando no coincide con la de la obra. */
  fecha: Fecha | null
  clase: ClaseDefinicion
  /** URL concreta del texto citado (si falta, vale la de la edición o la de la obra). */
  url: string
  /** AAAA-MM-DD o vacío. */
  fechaConsulta: string
  /** Fuente de segunda mano: obra, página o URL de donde se tomó la cita. */
  tomadaDe: string
  estado: EstadoVerificacion
  /** AAAA-MM-DD o vacío. */
  fechaVerificacion: string
  cotejadaCon: string
  notaVerificacion: string
  /** Paráfrasis o comentario personal: nunca se incluye al copiar la cita. */
  miNota: string
  /** Como máximo una por término y acepción. */
  preferida: boolean
}

export type Tabla = 'terminos' | 'autores' | 'obras' | 'ediciones' | 'definiciones'

export const TABLAS: readonly Tabla[] = ['terminos', 'autores', 'obras', 'ediciones', 'definiciones']

/** Marca mínima que queda al vaciar la papelera, para que ninguna copia antigua resucite el registro. */
export interface Marca {
  id: Id
  tabla: Tabla
  borradoEn: number
  actualizadoEn: number
}

export interface RegistroPorTabla {
  terminos: Termino
  autores: Autor
  obras: Obra
  ediciones: Edicion
  definiciones: Definicion
}

/** Listas editables por el usuario. */
export interface Listas {
  tiposAutor: string[]
  tiposDocumento: string[]
}

/** Todos los datos del glosario, tal como se exportan y se fusionan. */
export interface Datos {
  terminos: Termino[]
  autores: Autor[]
  obras: Obra[]
  ediciones: Edicion[]
  definiciones: Definicion[]
  marcas: Marca[]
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
