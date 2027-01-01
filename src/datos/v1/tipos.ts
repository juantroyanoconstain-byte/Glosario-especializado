/**
 * CONGELADO. Así eran los datos de la versión 1 de la app (la 1.0.0): sus fichas, sus marcas, sus copias y cómo se
 * tenían en memoria.
 *
 * Hace falta para siempre: con esto se leen las copias y las bases de datos de entonces, antes de convertirlas a los
 * datos de hoy (`desdeV1`, en nucleo/desde-v1.ts). Por eso no se cambia aunque cambien los datos de la app, ni toma
 * nada de los archivos que cambian con ellos: lo nuevo va en los tipos de la versión que toque. Los de la 2
 * (nucleo/tipos.ts) toman de aquí los campos que siguen igual, y por eso es aquí donde se dice qué lleva cada uno.
 */
import type { ClaseAutor, ClaseDefinicion, EstadoVerificacion, Fecha, Id, Listas, Tabla } from '../../dominio/tipos'

/** Una sola fecha de cambio por ficha: valía para el contenido y para estar viva o en la papelera. */
export interface RegistroV1 {
  id: Id
  creadoEn: number
  actualizadoEn: number
  /** Si no es null, está en la papelera desde ese momento. */
  borradoEn: number | null
}

export interface TerminoV1 extends RegistroV1 {
  nombre: string
  /** Otras grafías, el término en latín, etc. */
  variantes: string[]
}

export interface AutorV1 extends RegistroV1 {
  nombre: string
  clase: ClaseAutor
  /** Varios tipos a la vez: una misma persona puede ser «Papa» y «Santo/a». */
  tipos: string[]
  /** Fechas de vida o pontificado, en texto libre (opcional). */
  notaFechas: string
}

export interface ObraV1 extends RegistroV1 {
  titulo: string
  autorId: Id | null
  /** Quien promulgó el documento, si no es su autor. */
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
export interface EdicionV1 extends RegistroV1 {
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

/** La definición llevaba dentro su término y si era la preferida: en la versión 2 eso pasa a un enlace. */
export interface DefinicionV1 extends RegistroV1 {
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

/** Lo que quedaba al vaciar la papelera. */
export interface MarcaV1 {
  id: Id
  tabla: Tabla
  borradoEn: number
  actualizadoEn: number
}

/** Las seis listas de una copia de formato 1, y de la base de datos de la versión 1. */
export interface DatosV1 {
  terminos: TerminoV1[]
  autores: AutorV1[]
  obras: ObraV1[]
  ediciones: EdicionV1[]
  definiciones: DefinicionV1[]
  marcas: MarcaV1[]
}

/** Los mismos datos en memoria: un mapa por tabla, con lo vivo y lo de la papelera, más las marcas. */
export interface EstadoV1 {
  terminos: Map<Id, TerminoV1>
  autores: Map<Id, AutorV1>
  obras: Map<Id, ObraV1>
  ediciones: Map<Id, EdicionV1>
  definiciones: Map<Id, DefinicionV1>
  marcas: Map<Id, MarcaV1>
}

export function estadoV1DesdeDatos(d: DatosV1): EstadoV1 {
  const porId = <R extends { id: Id }>(registros: readonly R[]): Map<Id, R> => new Map(registros.map((r) => [r.id, r]))
  return {
    terminos: porId(d.terminos),
    autores: porId(d.autores),
    obras: porId(d.obras),
    ediciones: porId(d.ediciones),
    definiciones: porId(d.definiciones),
    marcas: porId(d.marcas),
  }
}

export interface RecuentosCopiaV1 {
  terminos: number
  autores: number
  obras: number
  ediciones: number
  definiciones: number
  marcas: number
}

/** Una copia de formato 1, ya leída y comprobada. */
export interface CopiaV1 {
  formato: 'glosario-espiritual'
  schemaVersion: 1
  exportedAt: string
  appVersion: string
  recuentos: RecuentosCopiaV1
  /** Las listas de tipos del dueño; null si usaba las de serie. */
  listas: Listas | null
  datos: DatosV1
}
