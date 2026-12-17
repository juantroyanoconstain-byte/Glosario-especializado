import Dexie, { type EntityTable } from 'dexie'
import type { Autor, Definicion, Edicion, Marca, Obra, Termino } from '../dominio/tipos'

/** Nombre de la base de datos del glosario en el navegador. No cambiarlo nunca: se perderían de vista los datos. */
export const NOMBRE_BD = 'glosario-espiritual'

export interface Ajuste {
  clave: string
  valor: unknown
}

export type BaseDatos = Dexie & {
  terminos: EntityTable<Termino, 'id'>
  autores: EntityTable<Autor, 'id'>
  obras: EntityTable<Obra, 'id'>
  ediciones: EntityTable<Edicion, 'id'>
  definiciones: EntityTable<Definicion, 'id'>
  marcas: EntityTable<Marca, 'id'>
  ajustes: EntityTable<Ajuste, 'clave'>
}

/**
 * Esquema versionado. Una versión publicada NUNCA se modifica: para cambiar algo se añade
 * `bd.version(2).stores(...).upgrade(...)` con su prueba de migración (y antes se guarda una instantánea).
 */
export function crearBaseDatos(nombre: string = NOMBRE_BD): BaseDatos {
  const bd = new Dexie(nombre) as BaseDatos
  bd.version(1).stores({
    terminos: 'id',
    autores: 'id',
    obras: 'id',
    ediciones: 'id',
    definiciones: 'id',
    marcas: 'id',
    ajustes: 'clave',
  })
  return bd
}
