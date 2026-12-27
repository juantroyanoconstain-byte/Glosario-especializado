/**
 * Limpieza de lo que pudo dejar la página de prueba de la fase 0 (src/datos/limpieza-fase0.ts; encargo de la
 * versión 2, sección 11): borra SOLO sus nombres fijos, cada paso por separado y en silencio.
 *
 * Sin navegador: IndexedDB es la simulada de fake-indexeddb (una nueva por prueba) y lo demás (archivos privados,
 * localStorage, cachés y service workers) son dobles sencillos que apuntan cada llamada. Con un navegador de verdad
 * lo comprueba tests/e2e/limpieza-fase0.spec.ts. Todos los nombres y contenidos son ficticios.
 */
import { IDBFactory } from 'fake-indexeddb'
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { limpiarRestosFase0, RESTOS_FASE0, type NavegadorParaLimpiar } from '../../src/datos/limpieza-fase0'

/** En GitHub Pages, todos los sitios de una misma cuenta comparten este origen (la cuenta es ficticia). */
const ORIGEN = 'https://cuenta-ficticia.github.io'

// --- Lo que dejó la página de prueba (sus nombres fijos) ---------------------------------------------------------
const BASES_DE_LA_PRUEBA = ['prueba-fase0-biblioteca', 'prueba-fase0-copia']
const CARPETA_DE_LA_PRUEBA = '.prueba-fase0-sqlite'
const CLAVES_DE_LA_PRUEBA = ['prueba-fase0-resultados', 'prueba-fase0-resultados-en-curso']
const CACHES_DE_LA_PRUEBA = ['prueba-fase0-pagina-v1', 'prueba-fase0-pagina-2026-12-23', 'prueba-fase0-pagina-']
const ALCANCE_DE_LA_PRUEBA = `${ORIGEN}/prueba-glosario/`

// --- Vecinos: lo del glosario, lo de otros sitios y nombres que se parecen -----------------------------------------
const BASES_VECINAS = [
  'glosario-espiritual',
  'glosario-espiritual-instantaneas',
  'prueba-fase0',
  'prueba-fase0-otra',
  'prueba-fase0-biblioteca-2',
  'prueba-fase0-copia-de-seguridad',
  'otra-prueba-fase0-copia',
  'PRUEBA-FASE0-COPIA',
  'base-de-otro-sitio-ficticio',
]
const CARPETAS_VECINAS = ['.prueba-fase0-sqlite-2', 'prueba-fase0-sqlite', '.prueba-fase0', '.otra-carpeta-ficticia', 'carpeta-de-otro-sitio-ficticio']
const CLAVES_VECINAS = [
  'glosario-espiritual:formulario:nueva',
  'glosario-espiritual:aviso-instalar-plegado',
  'glosario-espiritual:recordatorio-copia-pospuesto',
  'prueba-fase0-turno',
  'prueba-fase0-resultados-2',
  'prueba-fase0-resultados-en-curso-2',
  'prueba-fase0-resultado',
  'otra-prueba-fase0-resultados',
  'clave-de-otro-sitio-ficticio',
]
const CACHES_VECINAS = [
  `workbox-precache-v2-${ORIGEN}/Glosario-especializado/`,
  'prueba-fase0-pagina',
  'prueba-fase0-otra-pagina-v1',
  'otra-prueba-fase0-pagina-v1',
  'Prueba-Fase0-Pagina-v1',
  'cache-de-otro-sitio-ficticio',
]
const ALCANCES_VECINOS = [
  `${ORIGEN}/Glosario-especializado/`,
  `${ORIGEN}/otro-sitio-ficticio/`,
  `${ORIGEN}/prueba-glosario/dentro/`,
  `${ORIGEN}/prueba-glosario-2/`,
  `${ORIGEN}/prueba-glosario`,
  `${ORIGEN}/`,
  'https://otra-cuenta-ficticia.github.io/prueba-glosario/',
]

// --- IndexedDB (fake-indexeddb) ----------------------------------------------------------------------------------

function pedir<T>(peticion: IDBRequest<T>): Promise<T> {
  return new Promise((resolver, rechazar) => {
    peticion.onsuccess = () => resolver(peticion.result)
    peticion.onerror = () => rechazar(peticion.error)
  })
}

/** Crea una base con un registro ficticio y la cierra (o la deja abierta, si se pide). */
async function crearBase(fabrica: IDBFactory, nombre: string, dejarAbierta = false): Promise<IDBDatabase> {
  const peticion = fabrica.open(nombre, 1)
  peticion.onupgradeneeded = () => peticion.result.createObjectStore('datos')
  const bd = await pedir(peticion)
  const tx = bd.transaction('datos', 'readwrite')
  tx.objectStore('datos').put(`contenido ficticio de ${nombre}`, 'registro')
  await new Promise<void>((resolver, rechazar) => {
    tx.oncomplete = () => resolver()
    tx.onerror = () => rechazar(tx.error)
  })
  if (!dejarAbierta) bd.close()
  return bd
}

async function nombresDeBases(fabrica: IDBFactory): Promise<string[]> {
  return (await fabrica.databases()).map((b) => b.name ?? '').sort()
}

/** El registro ficticio de una base (sin versión: abre la que haya, sin cambiar nada). */
async function contenidoDe(fabrica: IDBFactory, nombre: string): Promise<unknown> {
  const bd = await pedir(fabrica.open(nombre))
  try {
    return await pedir(bd.transaction('datos').objectStore('datos').get('registro'))
  } finally {
    bd.close()
  }
}

// --- Dobles de lo demás ------------------------------------------------------------------------------------------

/** Un error como los del navegador (p. ej., «NotFoundError» al borrar una carpeta que no existe). */
function errorDelNavegador(nombre: string): Error {
  const error = new Error(`${nombre} (simulado)`)
  error.name = nombre
  return error
}

/** Carpeta de archivos privados simulada: cada entrada es un archivo (texto) o una carpeta (otro mapa). */
type Carpeta = Map<string, string | Carpeta>

function carpetaConArchivos(etiqueta: string): Carpeta {
  return new Map<string, string | Carpeta>([
    ['datos-ficticios.sqlite3', `contenido ficticio de ${etiqueta}`],
    ['subcarpeta', new Map<string, string | Carpeta>([['otro-archivo-ficticio', 'más contenido ficticio']])],
  ])
}

interface Mundo {
  navegador: Required<{ [K in keyof NavegadorParaLimpiar]: NonNullable<NavegadorParaLimpiar[K]> }>
  fabrica: IDBFactory
  raiz: Carpeta
  local: Map<string, string>
  caches: Map<string, string>
  registros: { scope: string; unregister: () => Promise<boolean> }[]
  /** Todo lo que la limpieza le pidió al navegador, en orden, salvo lo de IndexedDB (que se mira en la propia base). */
  usos: string[]
}

/** Un navegador simulado con todo lo de la página de prueba, lo del glosario y los vecinos de nombre parecido. */
async function sembrar(): Promise<Mundo> {
  const usos: string[] = []
  const fabrica = new IDBFactory()
  for (const nombre of [...BASES_DE_LA_PRUEBA, ...BASES_VECINAS]) await crearBase(fabrica, nombre)

  const raiz: Carpeta = new Map()
  for (const nombre of [CARPETA_DE_LA_PRUEBA, ...CARPETAS_VECINAS]) raiz.set(nombre, carpetaConArchivos(nombre))
  raiz.set('archivo-suelto-ficticio', 'contenido ficticio')

  const local = new Map<string, string>()
  for (const clave of [...CLAVES_DE_LA_PRUEBA, ...CLAVES_VECINAS]) local.set(clave, `valor ficticio de ${clave}`)

  const caches = new Map<string, string>()
  for (const nombre of [...CACHES_DE_LA_PRUEBA, ...CACHES_VECINAS]) caches.set(nombre, `contenido ficticio de ${nombre}`)

  const registros: Mundo['registros'] = []
  for (const scope of [ALCANCE_DE_LA_PRUEBA, ...ALCANCES_VECINOS]) {
    const registro = {
      scope,
      unregister: async () => {
        usos.push(`serviceWorker.unregister(${scope})`)
        registros.splice(registros.indexOf(registro), 1)
        return true
      },
    }
    registros.push(registro)
  }

  const navegador: Mundo['navegador'] = {
    indexedDB: fabrica,
    carpetaPrivada: async () => ({
      removeEntry: async (nombre: string, opciones?: FileSystemRemoveOptions) => {
        usos.push(`carpetaPrivada.removeEntry(${nombre}, recursive: ${String(opciones?.recursive)})`)
        const entrada = raiz.get(nombre)
        if (entrada === undefined) throw errorDelNavegador('NotFoundError')
        // Como el navegador: una carpeta con cosas dentro solo se borra si se pide «recursive».
        if (typeof entrada !== 'string' && entrada.size > 0 && !opciones?.recursive) throw errorDelNavegador('InvalidModificationError')
        raiz.delete(nombre)
      },
    }),
    localStorage: {
      removeItem: (clave: string) => {
        usos.push(`localStorage.removeItem(${clave})`)
        local.delete(clave)
      },
    },
    caches: {
      keys: async () => {
        usos.push('caches.keys()')
        return [...caches.keys()]
      },
      delete: async (nombre: string) => {
        usos.push(`caches.delete(${nombre})`)
        return caches.delete(nombre)
      },
    },
    serviceWorker: {
      getRegistrations: async () => {
        usos.push('serviceWorker.getRegistrations()')
        return [...registros] as unknown as readonly ServiceWorkerRegistration[]
      },
    },
    origen: ORIGEN,
  }
  return { navegador, fabrica, raiz, local, caches, registros, usos }
}

/** Comprueba que de la página de prueba no queda nada (salvo lo que se diga) y que los vecinos siguen intactos. */
async function comprobarLimpio(mundo: Mundo, sigue: { bases?: string[]; carpeta?: boolean; claves?: string[]; caches?: string[]; alcance?: boolean } = {}) {
  expect(await nombresDeBases(mundo.fabrica)).toEqual([...BASES_VECINAS, ...(sigue.bases ?? [])].sort())
  for (const nombre of BASES_VECINAS) expect(await contenidoDe(mundo.fabrica, nombre)).toBe(`contenido ficticio de ${nombre}`)

  expect([...mundo.raiz.keys()].sort()).toEqual([...CARPETAS_VECINAS, 'archivo-suelto-ficticio', ...(sigue.carpeta ? [CARPETA_DE_LA_PRUEBA] : [])].sort())
  for (const nombre of CARPETAS_VECINAS) expect(mundo.raiz.get(nombre)).toEqual(carpetaConArchivos(nombre))

  expect([...mundo.local.keys()].sort()).toEqual([...CLAVES_VECINAS, ...(sigue.claves ?? [])].sort())
  for (const clave of CLAVES_VECINAS) expect(mundo.local.get(clave)).toBe(`valor ficticio de ${clave}`)

  expect([...mundo.caches.keys()].sort()).toEqual([...CACHES_VECINAS, ...(sigue.caches ?? [])].sort())
  for (const nombre of CACHES_VECINAS) expect(mundo.caches.get(nombre)).toBe(`contenido ficticio de ${nombre}`)

  expect(mundo.registros.map((r) => r.scope).sort()).toEqual([...ALCANCES_VECINOS, ...(sigue.alcance ? [ALCANCE_DE_LA_PRUEBA] : [])].sort())
}

/** La limpieza no dice nada: ni un mensaje en la consola. */
function vigilarConsola() {
  return (['error', 'warn', 'log', 'info', 'debug'] as const).map((metodo) => vi.spyOn(console, metodo).mockImplementation(() => undefined))
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('limpieza de la página de prueba de la fase 0', () => {
  it('los nombres son los que dejó apuntados el informe de la fase 0, ni uno más ni uno menos', () => {
    // El informe los escribe con formato de código (apartado 6). Se buscan los nombres, no la frase que los rodea.
    const informe = readFileSync(new URL('../../docs/informe-fase-0.md', import.meta.url), 'utf8')
    const enElInforme = [...new Set([...informe.matchAll(/`(\.?prueba-fase0[^`]*|\/prueba-glosario\/)`/g)].map((m) => m[1] ?? ''))].sort()
    const enElCodigo = [
      ...RESTOS_FASE0.bases,
      RESTOS_FASE0.carpetaPrivada,
      ...RESTOS_FASE0.clavesLocales,
      RESTOS_FASE0.prefijoCaches,
      RESTOS_FASE0.alcanceServiceWorker,
    ].sort()
    expect(enElCodigo).toEqual(enElInforme)
    // Y son los que siembran estas pruebas (así no se comprueba la limpieza contra sus propias constantes).
    expect([...RESTOS_FASE0.bases]).toEqual(BASES_DE_LA_PRUEBA)
    expect(RESTOS_FASE0.carpetaPrivada).toBe(CARPETA_DE_LA_PRUEBA)
    expect([...RESTOS_FASE0.clavesLocales]).toEqual(CLAVES_DE_LA_PRUEBA)
    for (const nombre of CACHES_DE_LA_PRUEBA) expect(nombre.startsWith(RESTOS_FASE0.prefijoCaches)).toBe(true)
    expect(new URL(RESTOS_FASE0.alcanceServiceWorker, ORIGEN).href).toBe(ALCANCE_DE_LA_PRUEBA)
  })

  it('borra lo que dejó la página de prueba y nada más: lo del glosario, lo de otros sitios y los nombres parecidos siguen intactos', async () => {
    const mundo = await sembrar()
    await limpiarRestosFase0(mundo.navegador)
    await comprobarLimpio(mundo)
  })

  it('solo borra por esos nombres: no abre, no lee ni anota nada, y la carpeta se borra con todo lo que tenga dentro', async () => {
    const mundo = await sembrar()
    const consola = vigilarConsola()
    await limpiarRestosFase0(mundo.navegador)
    expect([...mundo.usos].sort()).toEqual(
      [
        `carpetaPrivada.removeEntry(${CARPETA_DE_LA_PRUEBA}, recursive: true)`,
        ...CLAVES_DE_LA_PRUEBA.map((clave) => `localStorage.removeItem(${clave})`),
        'caches.keys()',
        ...CACHES_DE_LA_PRUEBA.map((nombre) => `caches.delete(${nombre})`),
        'serviceWorker.getRegistrations()',
        `serviceWorker.unregister(${ALCANCE_DE_LA_PRUEBA})`,
      ].sort(),
    )
    for (const espia of consola) expect(espia).not.toHaveBeenCalled()
  })

  it('una segunda pasada, ya sin nada que limpiar, tampoco toca nada ni se queja (la carpeta ya no existe)', async () => {
    const mundo = await sembrar()
    await limpiarRestosFase0(mundo.navegador)
    const consola = vigilarConsola()
    await expect(limpiarRestosFase0(mundo.navegador)).resolves.toBeUndefined()
    await comprobarLimpio(mundo)
    for (const espia of consola) expect(espia).not.toHaveBeenCalled()
  })

  describe('si un paso falla, los demás siguen y nadie se entera', () => {
    const fallo = () => {
      throw errorDelNavegador('SecurityError')
    }
    const rechazo = async () => fallo()
    const casos: { nombre: string; estropear: (m: Mundo) => void; sigue: Parameters<typeof comprobarLimpio>[1] }[] = [
      {
        nombre: 'IndexedDB no se deja usar',
        estropear: (m) => (m.navegador.indexedDB = { deleteDatabase: fallo }),
        sigue: { bases: BASES_DE_LA_PRUEBA },
      },
      {
        nombre: 'no se puede abrir la carpeta de archivos privados',
        estropear: (m) => (m.navegador.carpetaPrivada = rechazo),
        sigue: { carpeta: true },
      },
      {
        nombre: 'la carpeta de la prueba no se deja borrar',
        estropear: (m) => (m.navegador.carpetaPrivada = async () => ({ removeEntry: rechazo })),
        sigue: { carpeta: true },
      },
      {
        nombre: 'localStorage no se deja usar',
        estropear: (m) => (m.navegador.localStorage = { removeItem: fallo }),
        sigue: { claves: CLAVES_DE_LA_PRUEBA },
      },
      {
        nombre: 'no se pueden listar las cachés',
        estropear: (m) => (m.navegador.caches = { keys: rechazo, delete: m.navegador.caches.delete }),
        sigue: { caches: CACHES_DE_LA_PRUEBA },
      },
      {
        nombre: 'una de sus cachés no se deja borrar (las otras sí se borran)',
        estropear: (m) => {
          const borrar = m.navegador.caches.delete
          m.navegador.caches = { keys: m.navegador.caches.keys, delete: async (n) => (n === CACHES_DE_LA_PRUEBA[0] ? rechazo() : borrar(n)) }
        },
        sigue: { caches: CACHES_DE_LA_PRUEBA.slice(0, 1) },
      },
      {
        nombre: 'no se pueden consultar los service workers',
        estropear: (m) => (m.navegador.serviceWorker = { getRegistrations: rechazo }),
        sigue: { alcance: true },
      },
      {
        nombre: 'su service worker no se deja quitar',
        estropear: (m) => {
          for (const r of m.registros) if (r.scope === ALCANCE_DE_LA_PRUEBA) r.unregister = rechazo
        },
        sigue: { alcance: true },
      },
      {
        nombre: 'el origen de la página no vale como dirección',
        estropear: (m) => (m.navegador.origen = 'null'),
        sigue: { alcance: true },
      },
    ]
    it.each(casos)('$nombre', async ({ estropear, sigue }) => {
      const mundo = await sembrar()
      estropear(mundo)
      const consola = vigilarConsola()
      await expect(limpiarRestosFase0(mundo.navegador)).resolves.toBeUndefined()
      await comprobarLimpio(mundo, sigue)
      for (const espia of consola) expect(espia).not.toHaveBeenCalled()
    })
  })

  describe('si el navegador no tiene alguna de esas funciones, se salta ese paso y hace los demás', () => {
    const casos: { falta: keyof NavegadorParaLimpiar; sigue: Parameters<typeof comprobarLimpio>[1] }[] = [
      { falta: 'indexedDB', sigue: { bases: BASES_DE_LA_PRUEBA } },
      { falta: 'carpetaPrivada', sigue: { carpeta: true } },
      { falta: 'localStorage', sigue: { claves: CLAVES_DE_LA_PRUEBA } },
      { falta: 'caches', sigue: { caches: CACHES_DE_LA_PRUEBA } },
      { falta: 'serviceWorker', sigue: { alcance: true } },
      { falta: 'origen', sigue: { alcance: true } },
    ]
    it.each(casos)('sin $falta', async ({ falta, sigue }) => {
      for (const valor of [undefined, null]) {
        const mundo = await sembrar()
        const navegador: NavegadorParaLimpiar = { ...mundo.navegador, [falta]: valor }
        if (valor === undefined) delete navegador[falta]
        await expect(limpiarRestosFase0(navegador)).resolves.toBeUndefined()
        await comprobarLimpio(mundo, sigue)
      }
    })

    it('sin ninguna (y también sin navegador, como aquí), no hace nada y no falla', async () => {
      const mundo = await sembrar()
      await expect(limpiarRestosFase0({})).resolves.toBeUndefined()
      await comprobarLimpio(mundo, {
        bases: BASES_DE_LA_PRUEBA,
        carpeta: true,
        claves: CLAVES_DE_LA_PRUEBA,
        caches: CACHES_DE_LA_PRUEBA,
        alcance: true,
      })
      // Con lo que haya de verdad en este entorno (Node: sin archivos privados, sin cachés, sin service workers).
      await expect(limpiarRestosFase0()).resolves.toBeUndefined()
    })
  })

  it('si el navegador no deja ni mirar (algunos dan un error con solo leer «localStorage», en ventanas privadas o con el almacenamiento bloqueado), no falla ni se queja', async () => {
    const prohibido: PropertyDescriptor = {
      configurable: true,
      get: () => {
        throw errorDelNavegador('SecurityError')
      },
    }
    const navegadorBloqueado = Object.defineProperties({}, { storage: prohibido, serviceWorker: prohibido })
    const globales: Record<string, PropertyDescriptor> = {
      indexedDB: prohibido,
      localStorage: prohibido,
      caches: prohibido,
      navigator: { configurable: true, value: navegadorBloqueado },
      location: prohibido,
    }
    const deAntes = Object.keys(globales).map((nombre) => [nombre, Object.getOwnPropertyDescriptor(globalThis, nombre)] as const)
    const consola = vigilarConsola()
    try {
      Object.defineProperties(globalThis, globales)
      expect(() => localStorage, 'así responde un navegador que no deja ni mirar').toThrow('SecurityError')
      await expect(limpiarRestosFase0()).resolves.toBeUndefined()
    } finally {
      for (const [nombre, descriptor] of deAntes) {
        if (descriptor) Object.defineProperty(globalThis, nombre, descriptor)
        else Reflect.deleteProperty(globalThis, nombre)
      }
    }
    for (const espia of consola) expect(espia).not.toHaveBeenCalled()
  })

  it('una base que otra pestaña tiene abierta no deja colgada la limpieza: lo demás se borra ya y ella, cuando la suelten', async () => {
    const mundo = await sembrar()
    const [abierta, otra] = BASES_DE_LA_PRUEBA as [string, string]
    // «Otra pestaña» con la base abierta, que no la cierra aunque se lo pidan.
    const conexion = await pedir(mundo.fabrica.open(abierta))
    await limpiarRestosFase0(mundo.navegador)
    await comprobarLimpio(mundo, { bases: [abierta] })
    expect(await nombresDeBases(mundo.fabrica)).not.toContain(otra)
    // La otra pestaña se cierra: el borrado pendiente termina solo.
    conexion.close()
    await expect.poll(() => nombresDeBases(mundo.fabrica)).toEqual([...BASES_VECINAS].sort())
    await comprobarLimpio(mundo)
  })
})
