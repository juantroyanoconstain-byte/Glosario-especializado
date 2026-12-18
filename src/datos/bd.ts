import Dexie, { type EntityTable, type Transaction } from 'dexie'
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

/** Una versión de la estructura de la base de datos. */
export interface VersionBD {
  numero: number
  /** Tablas e índices, con la sintaxis de Dexie (`null` borra una tabla). */
  tablas: Record<string, string | null>
  /** Convierte los datos de la versión anterior (solo en versiones nuevas, con su prueba). */
  migrar?: (tx: Transaction) => PromiseLike<unknown> | void
}

/**
 * Esquema versionado. Una versión publicada NUNCA se modifica: para cambiar algo se añade otra al final,
 * con su `migrar` y su prueba de migración, y se actualizan FORMATO_DE_VERSION_BD y, si hace falta,
 * `copiaDesdeVolcado` (apertura.ts). Antes de migrar, la app guarda sola una instantánea de los datos.
 */
export const VERSIONES_BD: readonly VersionBD[] = [
  {
    numero: 1,
    tablas: {
      terminos: 'id',
      autores: 'id',
      obras: 'id',
      ediciones: 'id',
      definiciones: 'id',
      marcas: 'id',
      ajustes: 'clave',
    },
  },
]

/** Formato de copia (copias.ts) que corresponde a los datos de cada versión de la base de datos. */
export const FORMATO_DE_VERSION_BD: Readonly<Record<number, number>> = { 1: 1 }

export function crearBaseDatos(nombre: string = NOMBRE_BD, versiones: readonly VersionBD[] = VERSIONES_BD): BaseDatos {
  const bd = new Dexie(nombre) as BaseDatos
  for (const v of versiones) {
    const version = bd.version(v.numero).stores(v.tablas)
    if (v.migrar) version.upgrade(v.migrar)
  }
  return bd
}
