/**
 * Apertura de la base de datos. Si la estructura guardada en el navegador es de una versión anterior,
 * antes de migrarla se guarda una instantánea completa de los datos tal como están.
 */
import Dexie from 'dexie'
import type { Datos, Listas } from '../dominio/tipos'
import { crearBaseDatos, FORMATO_DE_VERSION_BD, NOMBRE_BD, VERSIONES_BD, type BaseDatos, type VersionBD } from './bd'
import { FORMATO, recuentosDe } from './copias'
import type { AlmacenInstantaneas } from './instantaneas'
import { ErrorOperacion } from './operaciones'

/** Abre la base tal como esté en el navegador (sin declarar versión: Dexie la lee de la base). */
function abrirSinVersion(nombre: string): Dexie {
  return new Dexie(nombre, { addons: [] })
}

/**
 * Versión de la estructura guardada en el navegador (0 si la base no existe), sin crearla ni cambiarla.
 * Dexie la expresa dividida entre 10 (puede tener decimales si Dexie la ajustó él solo: se redondea abajo).
 */
export async function versionInstalada(nombre: string): Promise<number> {
  const bd = abrirSinVersion(nombre)
  try {
    await bd.open()
    return Math.floor(bd.verno + 1e-9)
  } catch (err) {
    if ((err as { name?: unknown } | null)?.name === 'NoSuchDatabaseError') return 0
    throw err
  } finally {
    bd.close()
  }
}

/** Todas las tablas de la base tal como están guardadas. */
export async function volcar(nombre: string): Promise<Record<string, unknown[]>> {
  const bd = abrirSinVersion(nombre)
  try {
    await bd.open()
    const salida: Record<string, unknown[]> = {}
    await bd.transaction('r', bd.tables, async () => {
      for (const t of bd.tables) salida[t.name] = await t.toArray()
    })
    return salida
  } finally {
    bd.close()
  }
}

/**
 * Convierte las tablas guardadas por una versión de la base en una copia del formato que le corresponde
 * (el mismo que el de los archivos exportados por esa versión), para guardarla como instantánea.
 * Al restaurarla, pasa por las mismas migraciones que una copia antigua.
 */
export function copiaDesdeVolcado(volcado: Record<string, unknown[]>, versionBD: number, ahora: Date): unknown {
  const lista = (t: string) => (Array.isArray(volcado[t]) ? volcado[t] : [])
  const datos = {
    terminos: lista('terminos'),
    autores: lista('autores'),
    obras: lista('obras'),
    ediciones: lista('ediciones'),
    definiciones: lista('definiciones'),
    marcas: lista('marcas'),
  } as unknown as Datos
  const ajustes = lista('ajustes') as { clave?: unknown; valor?: unknown }[]
  const listas = (ajustes.find((a) => a?.clave === 'listas')?.valor ?? null) as Listas | null
  return {
    formato: FORMATO,
    schemaVersion: FORMATO_DE_VERSION_BD[versionBD] ?? versionBD,
    exportedAt: ahora.toISOString(),
    appVersion: __VERSION_APP__,
    recuentos: recuentosDe(datos),
    listas,
    datos,
  }
}

export const MENSAJE_DATOS_MAS_NUEVOS =
  'Tus datos los guardó una versión más nueva de la app. Para no estropearlos, esta versión no los abre: recarga la página con internet para actualizar la app.'

/**
 * Abre la base de datos con la estructura actual. Si la guardada es de una versión anterior, primero guarda
 * una instantánea completa (si no se puede guardar, no migra y lanza el error). Si es de una versión más nueva
 * que esta app, no la abre.
 */
export async function abrirBaseDatos(
  almacen: AlmacenInstantaneas,
  nombre: string = NOMBRE_BD,
  versiones: readonly VersionBD[] = VERSIONES_BD,
  ahora: () => Date = () => new Date(),
): Promise<BaseDatos> {
  const ultima = versiones[versiones.length - 1]!.numero
  const instalada = await versionInstalada(nombre)
  if (instalada > ultima) throw new ErrorOperacion(MENSAJE_DATOS_MAS_NUEVOS)
  if (instalada > 0 && instalada < ultima) {
    const copia = copiaDesdeVolcado(await volcar(nombre), instalada, ahora())
    await almacen.guardar('migrar', `Antes de actualizar la estructura de los datos (de la versión ${instalada} a la ${ultima})`, copia)
  }
  const bd = crearBaseDatos(nombre, versiones)
  await bd.open()
  return bd
}
