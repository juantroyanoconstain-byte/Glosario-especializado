import Dexie, { type DexieOptions, type EntityTable, type Transaction } from 'dexie'
import { TABLAS_DEL_CRUDO } from './nucleo/crudo'
import type { ApuntePorTabla, GuardadaPorTabla, Marca } from './nucleo/tipos'
import { convertirV1 } from './v1/convertir'
import type { DatosV1 } from './v1/tipos'

/** Nombre de la base de datos del glosario en el navegador. No cambiarlo nunca: se perderían de vista los datos. */
export const NOMBRE_BD = 'glosario-espiritual'

export interface Ajuste {
  clave: string
  valor: unknown
}

/** Lo que se está escribiendo en un formulario, sin guardar (ver formularios.ts). Con el texto a null: ya no hace falta. */
export interface FormularioAnotado {
  clave: string
  texto: string | null
  /** Cuándo se anotó (ms). Siempre avanza, aunque el reloj retroceda. */
  cuando: number
  /** Solo si el mismo formulario se quedó a medias en varias pestañas: lo de todas, con `texto` al final. */
  todos?: string[]
}

/** La base, con la estructura de hoy: guarda cada cosa como la maneja el núcleo (`Crudo`). */
export type BaseDatos = Dexie & { [T in keyof GuardadaPorTabla]: EntityTable<GuardadaPorTabla[T], 'id'> } & {
  [T in keyof ApuntePorTabla]: EntityTable<ApuntePorTabla[T], 'id'>
} & {
  marcas: EntityTable<Marca, 'id'>
  ajustes: EntityTable<Ajuste, 'clave'>
  formularios: EntityTable<FormularioAnotado, 'clave'>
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
  {
    // Las tablas de la 1, una por cada clase de apunte y «formularios», para lo que se está escribiendo, que no viaja en las copias.
    // Sin índices: la app lo lee todo a la memoria.
    numero: 2,
    tablas: { enlaces: 'id', versiculos: 'id', familias: 'id', expresiones: 'id', capitulos: 'id', formularios: 'clave' },
    migrar: convertirBase1,
  },
]

/**
 * Los datos de la 1 se convierten igual que una copia suya. Va todo en la transacción en la que el navegador cambia la estructura: o se
 * convierte entera o se queda como estaba. Los ajustes no se tocan: actualizar no es un cambio del dueño, y no puede contar como algo
 * que le falte por copiar.
 */
async function convertirBase1(tx: Transaction): Promise<void> {
  const datos: DatosV1 = {
    terminos: await tx.table('terminos').toArray(),
    autores: await tx.table('autores').toArray(),
    obras: await tx.table('obras').toArray(),
    ediciones: await tx.table('ediciones').toArray(),
    definiciones: await tx.table('definiciones').toArray(),
    marcas: await tx.table('marcas').toArray(),
  }
  const crudo = convertirV1(datos)
  for (const tabla of TABLAS_DEL_CRUDO) await tx.table(tabla).bulkPut([...crudo[tabla].values()])
  // La marca que su ficha ya había superado no pasa a la 2 (desdeV1).
  await tx.table('marcas').bulkDelete(datos.marcas.map((m) => m.id).filter((id) => !crudo.marcas.has(id)))
}

/** Formato de copia que corresponde a los datos de cada versión de la base de datos (ver `copiaDesdeVolcado`, en apertura.ts). */
export const FORMATO_DE_VERSION_BD: Readonly<Record<number, number>> = { 1: 1, 2: 2 }

/**
 * Para las bases con lo del dueño: que lo que la app da por guardado esté de verdad en el disco, aunque se vaya la luz justo después. Si no
 * se pide, el navegador lo da por guardado al pasárselo al sistema, que lo escribe cuando le parece; y como cada base va por su lado, podría
 * quedar hecho un vaciado, y no la instantánea de antes. (Dexie se lo pide a todos, no solo a Chrome; el que no lo entiende no hace caso.)
 */
export const EN_FIRME: DexieOptions = { chromeTransactionDurability: 'strict' }

export function crearBaseDatos(nombre: string = NOMBRE_BD, versiones: readonly VersionBD[] = VERSIONES_BD): BaseDatos {
  const bd = new Dexie(nombre, EN_FIRME) as BaseDatos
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
