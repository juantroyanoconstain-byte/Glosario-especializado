/**
 * Apertura de la base de datos. Si la estructura guardada en el navegador es de una versión anterior,
 * antes de migrarla se guarda una instantánea completa de los datos tal como están.
 */
import Dexie from 'dexie'
import type { Listas } from '../dominio/tipos'
import { crearBaseDatos, FORMATO_DE_VERSION_BD, NOMBRE_BD, VERSIONES_BD, type BaseDatos, type VersionBD } from './bd'
import { ErrorOperacion } from './error-operacion'
import { crudoDesdeTablas } from './estado'
import { crearCopia, FORMATO } from './formato2'
import { resumenDe, type AlmacenInstantaneas, type Instantanea } from './instantaneas'
import type { Crudo } from './nucleo/tipos'
import { vista } from './nucleo/vista'
import { convertirV1 } from './v1/convertir'
import type { DatosV1 } from './v1/tipos'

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

/**
 * Todas las tablas de la base tal como están guardadas, con la versión de la estructura que tenían (leídas
 * juntas: si otra pestaña la migra mientras tanto, la versión dice de cuál son los datos).
 */
export async function volcar(nombre: string): Promise<{ version: number; tablas: Record<string, unknown[]> }> {
  const bd = abrirSinVersion(nombre)
  try {
    await bd.open()
    const tablas: Record<string, unknown[]> = {}
    await bd.transaction('r', bd.tables, async () => {
      for (const t of bd.tables) tablas[t.name] = await t.toArray()
    })
    return { version: Math.floor(bd.verno + 1e-9), tablas }
  } finally {
    bd.close()
  }
}

/** Versión de la estructura de la base que está abierta (Dexie guarda la versión multiplicada por 10). */
export function versionAbierta(bd: Dexie): number {
  return Math.floor((bd.backendDB()?.version ?? 0) / 10 + 1e-9)
}

/**
 * Las tablas guardadas por una versión de la base, como una copia del formato que le corresponde (el mismo que el de los archivos que
 * exportaba la app con esa versión), para guardarla como instantánea: al restaurarla, pasa por lo mismo que una copia antigua. Y lo
 * guardado que llevan, para poder decir cuánto había.
 */
export async function copiaDesdeVolcado(volcado: Record<string, unknown[]>, versionBD: number, ahora: Date): Promise<{ copia: unknown; crudo: Crudo }> {
  const lista = (t: string) => (Array.isArray(volcado[t]) ? volcado[t] : []) as { id: string }[]
  const ajustes = lista('ajustes') as { clave?: unknown; valor?: unknown }[]
  const listas = (ajustes.find((a) => a?.clave === 'listas')?.valor ?? null) as Listas | null
  if (FORMATO_DE_VERSION_BD[versionBD] !== 1) {
    const crudo = crudoDesdeTablas(lista)
    return { copia: await crearCopia(crudo, listas, ahora, __VERSION_APP__), crudo }
  }
  // Las de la 1, tal como están: sin convertir ni comprobar nada.
  const datos = {
    terminos: lista('terminos'),
    autores: lista('autores'),
    obras: lista('obras'),
    ediciones: lista('ediciones'),
    definiciones: lista('definiciones'),
    marcas: lista('marcas'),
  } as unknown as DatosV1
  const recuentos = Object.fromEntries(Object.entries(datos).map(([t, registros]) => [t, (registros as unknown[]).length]))
  return {
    copia: { formato: FORMATO, schemaVersion: 1, exportedAt: ahora.toISOString(), appVersion: __VERSION_APP__, recuentos, listas, datos },
    crudo: convertirV1(datos),
  }
}

/** Mirar qué versión hay es cosa de un momento: si en este rato (ms) el navegador no contesta, se mira por qué (ver quedaPorActualizar). */
const ESPERA_SIN_RESPUESTA = 2000

/**
 * Cuando la base no contesta: ¿es de una versión anterior? Entonces otra pestaña la tiene cogida, y una página que ya no está pidió
 * actualizarla: lo que se pida después espera detrás de ella, y de eso el navegador no avisa (`blocked` solo lo recibe quien lo pidió).
 * Pasa al recargar la app sin haber cerrado antes la otra pestaña. Si ya es la de ahora, es que el aparato va lento. La lista de las bases
 * se puede leer aunque estén cogidas; si este navegador no la da, no se sabe, y no se dice nada.
 */
async function quedaPorActualizar(nombre: string, ultima: number): Promise<boolean> {
  try {
    const bases = await indexedDB.databases()
    return bases.some((b) => b.name === nombre && b.version !== undefined && b.version < ultima * 10)
  } catch {
    return false
  }
}

export const MENSAJE_DATOS_MAS_NUEVOS =
  'Tus datos los guardó una versión más nueva de la app. Para no estropearlos, esta versión no los abre: recarga la página con internet para actualizar la app.'

/**
 * Los ajustes guardados en una base ya abierta, leídos tal cual (sin la estructura de esta versión de la app: todas
 * las versiones tienen la tabla de ajustes, ver problemasDeVersiones en bd.ts), o null si no se pueden leer.
 */
function leerAjustesTalCual(idb: IDBDatabase | null): Promise<Map<string, unknown> | null> {
  return new Promise((resolver) => {
    try {
      if (!idb?.objectStoreNames.contains('ajustes')) {
        resolver(null)
        return
      }
      const peticion = idb.transaction('ajustes', 'readonly').objectStore('ajustes').getAll()
      peticion.onsuccess = () => {
        const filas = (Array.isArray(peticion.result) ? peticion.result : []) as { clave?: unknown; valor?: unknown }[]
        resolver(new Map(filas.flatMap((f) => (typeof f?.clave === 'string' ? [[f.clave, f.valor] as const] : []))))
      }
      peticion.onerror = () => resolver(null)
    } catch {
      resolver(null)
    }
  })
}

/**
 * Abre la base de datos con la estructura actual. Si la guardada es de una versión anterior, primero guarda
 * una instantánea completa (si no se puede guardar, no migra y lanza el error). Si es de una versión más nueva
 * que esta app, no la abre. Lo comprueba en cada apertura, también cuando Dexie la vuelve a abrir solo (tras
 * perderse la conexión): si para entonces otra ventana la actualizó, llama a `alVersionNueva` y no la abre. Antes
 * le pasa los ajustes de esa base, leídos tal cual (o null si no se pudieron leer): con ellos se sabe si es la misma
 * base u otra (p. ej., se borraron los datos del sitio y otra ventana, ya actualizada, la creó de nuevo, vacía).
 * Si para actualizar la estructura hay que esperar a que otra pestaña o ventana cierre la base (p. ej., una
 * suspendida, que no atiende el aviso), también si el navegador ni siquiera la deja mirar (ver quedaPorActualizar), llama a
 * `alBloquear` y sigue esperando: termina en cuanto la cierra.
 */
export async function abrirBaseDatos(
  almacen: AlmacenInstantaneas,
  nombre: string = NOMBRE_BD,
  versiones: readonly VersionBD[] = VERSIONES_BD,
  opciones: { ahora?: () => Date; alVersionNueva?: (ajustes: Map<string, unknown> | null) => void; alBloquear?: () => void } = {},
): Promise<BaseDatos> {
  const { ahora = () => new Date(), alVersionNueva = () => undefined, alBloquear = () => undefined } = opciones
  const ultima = versiones[versiones.length - 1]!.numero
  let contesta = false
  const sinRespuesta = setTimeout(() => {
    void quedaPorActualizar(nombre, ultima).then((queda) => {
      if (queda && !contesta) alBloquear()
    })
  }, ESPERA_SIN_RESPUESTA)
  const instalada = await versionInstalada(nombre).finally(() => {
    contesta = true
    clearTimeout(sinRespuesta)
  })
  if (instalada > ultima) throw new ErrorOperacion(MENSAJE_DATOS_MAS_NUEVOS)
  let instantanea: Instantanea | null = null
  if (instalada > 0 && instalada < ultima) {
    const volcado = await volcar(nombre)
    // Otra pestaña pudo migrarla entre medias: manda la versión de los datos volcados.
    if (volcado.version > ultima) throw new ErrorOperacion(MENSAJE_DATOS_MAS_NUEVOS)
    if (volcado.version > 0 && volcado.version < ultima) {
      const { copia, crudo } = await copiaDesdeVolcado(volcado.tablas, volcado.version, ahora())
      instantanea = await almacen.guardar(
        'migrar',
        `Antes de actualizar la estructura de los datos (de la versión ${volcado.version} a la ${ultima})`,
        copia,
        // Si no se pudiera calcular lo que se va a ver, falla aquí, antes de haber tocado nada.
        resumenDe(vista(crudo)),
      )
    }
  }
  const bd = crearBaseDatos(nombre, versiones)
  bd.on('blocked', () => alBloquear())
  bd.on(
    'ready',
    () => {
      if (versionAbierta(bd) <= ultima) return
      // Dexie espera a esta promesa antes de terminar de abrirla (y no la abre, porque falla).
      return leerAjustesTalCual(bd.backendDB()).then((ajustes) => {
        alVersionNueva(ajustes)
        throw new ErrorOperacion(MENSAJE_DATOS_MAS_NUEVOS)
      })
    },
    true,
  )
  try {
    await bd.open()
  } catch (err) {
    bd.close()
    // Una migración que falla no cambia nada (va en una sola transacción): su instantánea sobra.
    if (instantanea) {
      const despues = await versionInstalada(nombre).catch(() => null)
      if (despues !== null && despues < ultima) await almacen.descartar(instantanea.id).catch(() => undefined)
    }
    throw err
  }
  // Las instantáneas que sobren se borran después, al abrir los datos (Repositorio.abrir), cuando ya se sabe qué
  // operaciones se hicieron: así no se borra ninguna que aún haga falta.
  return bd
}
