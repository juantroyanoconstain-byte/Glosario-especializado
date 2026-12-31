/** Lo que le falta a un borrador, en una línea. */
import type { Problema } from '../dominio/validacion'
import { enumerar } from './textos-ajustes'

/**
 * Cada dato en dos palabras: en una lista se mira qué falta, y cómo se pone ya lo explica el formulario. Son los que puede
 * dar faltantes() (src/dominio/validacion.ts).
 */
const NOMBRES: Partial<Record<Problema['campo'], string>> = {
  termino: 'el término',
  obra: 'el documento',
  autor: 'el autor',
  tipoDocumento: 'el tipo de documento',
  cita: 'la cita literal',
  localizacion: 'la localización exacta',
  fecha: 'la fecha del texto',
  consulta: 'dónde consultarla',
  fechaConsulta: 'la fecha de consulta',
  edicion: 'la editorial y el año de la edición',
  pagina: 'la página',
}

/** «el documento, la localización exacta y dónde consultarla»; de un dato sin nombre corto, su mensaje entero. */
export const loQueFalta = (faltan: Problema[]): string => enumerar(faltan.map((p) => NOMBRES[p.campo] ?? p.mensaje))
