/**
 * Limpieza de lo que pudo dejar la página de prueba de la fase 0 de la versión 2 (encargo de la versión 2,
 * sección 11, «La página de prueba»; los nombres están en el apartado 6 de docs/informe-fase-0.md).
 *
 * Aquella página estuvo publicada unos días en otro sitio de la misma cuenta de GitHub Pages: para el navegador era
 * el mismo sitio que esta app, y guardaba lo suyo con nombres fijos que solo usaba ella. La página ya no existe y, con
 * ella, tampoco su botón «Borrar todo lo de la prueba»: lo que hubiera quedado lo quita la app al arrancar.
 *
 * Reglas:
 * - Solo esos nombres, tal cual. El único comodín es el de sus cachés (las que EMPIEZAN por su prefijo). Nunca se
 *   toca nada del glosario (su base, sus instantáneas, lo escrito a medias, su caché, su service worker) ni de otros
 *   sitios de la misma cuenta, por mucho que el nombre se parezca.
 * - Cada paso va por separado y en silencio: si uno falla, o el navegador no tiene esa función, los demás siguen y no
 *   se avisa de nada. No hay pantalla, ni mensaje, ni se anota nada en ningún sitio.
 * - Nadie espera a que termine: la app no depende de ello (main.ts la llama después de pintar, sin `await`).
 * - En cada arranque, no solo la primera vez: así, lo que hoy no se pueda borrar (p. ej., con la página de prueba aún
 *   abierta en otra pestaña) se borra en otro. Si no hay nada, no hace nada.
 */

/** Los nombres fijos de la página de prueba. No se añade ninguno sin que conste en el informe de la fase 0. */
export const RESTOS_FASE0 = {
  /** Bases de datos (IndexedDB). */
  bases: ['prueba-fase0-biblioteca', 'prueba-fase0-copia'],
  /** Carpeta de los archivos privados del sitio (OPFS), en su raíz. */
  carpetaPrivada: '.prueba-fase0-sqlite',
  /** Claves del almacén local (localStorage). */
  clavesLocales: ['prueba-fase0-resultados', 'prueba-fase0-resultados-en-curso'],
  /** Sus cachés empiezan así (único comodín). */
  prefijoCaches: 'prueba-fase0-pagina-',
  /** Alcance exacto de su service worker, en este mismo origen. */
  alcanceServiceWorker: '/prueba-glosario/',
} as const

/** Lo que se usa del navegador (se puede sustituir en las pruebas). Lo que falte, se salta. */
export interface NavegadorParaLimpiar {
  indexedDB?: Pick<IDBFactory, 'deleteDatabase'> | null
  /** La raíz de los archivos privados del sitio: `navigator.storage.getDirectory()`. */
  carpetaPrivada?: (() => Promise<Pick<FileSystemDirectoryHandle, 'removeEntry'>>) | null
  localStorage?: Pick<Storage, 'removeItem'> | null
  caches?: Pick<CacheStorage, 'keys' | 'delete'> | null
  serviceWorker?: Pick<ServiceWorkerContainer, 'getRegistrations'> | null
  /** El origen de la página (`location.origin`): el service worker solo se quita si es de este mismo origen. */
  origen?: string | null
}

/** Devuelve lo que dé `leer`, o null si el navegador no lo tiene o no deja usarlo (hay navegadores que lanzan un error). */
function siSePuede<T>(leer: () => T | null | undefined): T | null {
  try {
    return leer() ?? null
  } catch {
    return null
  }
}

function navegadorReal(): NavegadorParaLimpiar {
  return {
    indexedDB: siSePuede(() => (typeof indexedDB === 'undefined' ? null : indexedDB)),
    carpetaPrivada: siSePuede(() => {
      const almacenamiento = typeof navigator === 'undefined' ? undefined : navigator.storage
      return typeof almacenamiento?.getDirectory === 'function' ? () => almacenamiento.getDirectory() : null
    }),
    localStorage: siSePuede(() => (typeof localStorage === 'undefined' ? null : localStorage)),
    caches: siSePuede(() => (typeof caches === 'undefined' ? null : caches)),
    serviceWorker: siSePuede(() => (typeof navigator === 'undefined' ? null : navigator.serviceWorker)),
    origen: siSePuede(() => (typeof location === 'undefined' ? null : location.origin)),
  }
}

/** Ejecuta un paso; pase lo que pase, termina sin error (y sin decir nada). */
async function enSilencio(paso: () => Promise<void> | void): Promise<void> {
  try {
    await paso()
  } catch {
    // En silencio: ver las reglas de arriba.
  }
}

/**
 * Pide borrar una base de datos. Si otra pestaña la tiene abierta, el navegador deja el borrado pendiente (lo hará
 * cuando la suelte, o se intentará de nuevo en el siguiente arranque): aquí no se espera a eso.
 */
function borrarBase(fabrica: Pick<IDBFactory, 'deleteDatabase'>, nombre: string): Promise<void> {
  return new Promise<void>((resolver) => {
    const peticion = fabrica.deleteDatabase(nombre)
    peticion.onsuccess = () => resolver()
    peticion.onerror = () => resolver()
    peticion.onblocked = () => resolver()
  })
}

/**
 * Borra lo que encuentre con los nombres fijos de la página de prueba de la fase 0, y nada más.
 * Nunca falla ni avisa. La promesa que devuelve solo sirve a las pruebas: la app no la espera.
 */
export async function limpiarRestosFase0(navegador: NavegadorParaLimpiar = navegadorReal()): Promise<void> {
  const pasos: Promise<void>[] = []

  const fabrica = navegador.indexedDB
  if (fabrica) {
    for (const nombre of RESTOS_FASE0.bases) pasos.push(enSilencio(() => borrarBase(fabrica, nombre)))
  }

  const carpetaPrivada = navegador.carpetaPrivada
  if (carpetaPrivada) {
    pasos.push(
      enSilencio(async () => {
        const raiz = await carpetaPrivada()
        // Si no existe, el navegador da un error («no encontrada»): es lo normal, y se calla como los demás.
        await raiz.removeEntry(RESTOS_FASE0.carpetaPrivada, { recursive: true })
      }),
    )
  }

  const almacenLocal = navegador.localStorage
  if (almacenLocal) {
    for (const clave of RESTOS_FASE0.clavesLocales) pasos.push(enSilencio(() => almacenLocal.removeItem(clave)))
  }

  const cachesDelSitio = navegador.caches
  if (cachesDelSitio) {
    pasos.push(
      enSilencio(async () => {
        const nombres = await cachesDelSitio.keys()
        const suyas = nombres.filter((nombre) => nombre.startsWith(RESTOS_FASE0.prefijoCaches))
        await Promise.all(suyas.map((nombre) => enSilencio(async () => void (await cachesDelSitio.delete(nombre)))))
      }),
    )
  }

  const serviceWorker = navegador.serviceWorker
  const origen = navegador.origen
  if (serviceWorker && origen) {
    pasos.push(
      enSilencio(async () => {
        const alcance = new URL(RESTOS_FASE0.alcanceServiceWorker, origen).href
        const registros = await serviceWorker.getRegistrations()
        const suyos = registros.filter((registro) => registro.scope === alcance)
        await Promise.all(suyos.map((registro) => enSilencio(async () => void (await registro.unregister()))))
      }),
    )
  }

  await Promise.all(pasos)
}
