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
 * Una versión nueva solo puede AÑADIR tablas e índices: nunca quitarlos ni cambiarlos (ver `problemasDeVersiones`).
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

/** Clave e índices de una tabla, a partir de la sintaxis de Dexie («id, nombre, *tipos»). */
function partes(definicion: string): { clave: string; indices: Set<string> } {
  const [clave = '', ...indices] = definicion.split(',').map((x) => x.trim())
  return { clave, indices: new Set(indices.filter(Boolean)) }
}

/**
 * Lo que no se permite al pasar de una versión a la siguiente: quitar una tabla o un índice, o cambiar la clave
 * de una tabla. Si se hiciera, una pestaña que aún tuviera abierta la versión anterior, al volver a conectarse,
 * vería que «faltan» y Dexie los volvería a crear él solo: subiría la versión de la base y echaría a las
 * pestañas que están al día. Devuelve la lista de problemas (vacía si no hay ninguno): lo comprueba una prueba.
 */
export function problemasDeVersiones(versiones: readonly VersionBD[]): string[] {
  const problemas: string[] = []
  let antes: Record<string, string> = {}
  for (const v of versiones) {
    // Como hace Dexie: cada versión parte de la anterior; lo que no se nombra sigue igual y `null` borra la tabla.
    const ahora: Record<string, string> = { ...antes }
    for (const [tabla, def] of Object.entries(v.tablas)) {
      if (def === null) delete ahora[tabla]
      else ahora[tabla] = def
    }
    for (const [tabla, def] of Object.entries(antes)) {
      const nueva = ahora[tabla]
      if (nueva === undefined) {
        problemas.push(`La versión ${v.numero} quita la tabla «${tabla}».`)
        continue
      }
      const a = partes(def)
      const b = partes(nueva)
      if (a.clave !== b.clave) problemas.push(`La versión ${v.numero} cambia la clave de «${tabla}» («${a.clave}» → «${b.clave}»).`)
      for (const indice of a.indices) if (!b.indices.has(indice)) problemas.push(`La versión ${v.numero} quita o cambia el índice «${indice}» de «${tabla}».`)
    }
    antes = ahora
  }
  return problemas
}
