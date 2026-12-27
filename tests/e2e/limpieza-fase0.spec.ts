import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { RUTA_BASE } from '../../ruta-base.ts'
import { campo, crearDocumentada, irA } from './ayudas'

/**
 * Limpieza de lo que pudo dejar en el aparato la página de prueba de la fase 0 (src/datos/limpieza-fase0.ts, llamada
 * desde src/main.ts; encargo de la versión 2, sección 11), con lo de verdad: bases IndexedDB, archivos privados del
 * sitio, localStorage, cachés y service workers de Chromium.
 *
 * Se usa el servidor de tests/e2e/servidor-dos-versiones.mjs, que sirve otros sitios, ficticios, del mismo origen: así
 * se siembra todo desde la página del sitio /prueba-glosario/, como lo hacía la de verdad, sin la app delante. Con la
 * cookie `version-fija` se recibe siempre la versión A, aunque actualizacion.spec.ts publique otra a la vez. Cada
 * prueba tiene su propio navegador vacío. Todos los nombres y contenidos son ficticios, salvo los nombres fijos.
 */
const ORIGEN = `http://127.0.0.1:${process.env.PUERTO_E2E_DOS_VERSIONES ?? 4174}` // el mismo que en playwright.config.ts

test.use({ baseURL: `${ORIGEN}${RUTA_BASE}` })

// --- Lo que dejó la página de prueba (los nombres fijos, escritos aquí otra vez a propósito) -----------------------
const DE_LA_PRUEBA = {
  bases: ['prueba-fase0-biblioteca', 'prueba-fase0-copia'],
  carpetas: ['.prueba-fase0-sqlite'],
  local: ['prueba-fase0-resultados', 'prueba-fase0-resultados-en-curso'],
  caches: ['prueba-fase0-pagina-v1', 'prueba-fase0-pagina-2026-12-23'],
  sitios: ['/prueba-glosario/'],
}

// --- Vecinos: lo de otros sitios de la misma cuenta y nombres que se parecen ---------------------------------------
const VECINOS = {
  bases: ['prueba-fase0-otra', 'prueba-fase0-copia-2', 'base-de-otro-sitio-ficticio'],
  carpetas: ['.prueba-fase0-sqlite-2', 'prueba-fase0-sqlite', 'carpeta-de-otro-sitio-ficticio'],
  local: ['prueba-fase0-turno', 'prueba-fase0-resultados-2', 'clave-de-otro-sitio-ficticio'],
  caches: ['prueba-fase0-otra-pagina-v1', 'otra-prueba-fase0-pagina-v1', 'cache-de-otro-sitio-ficticio'],
  sitios: ['/otro-sitio-ficticio/', '/prueba-glosario-2/'],
}

const CACHE_DEL_GLOSARIO = `workbox-precache-v2-${ORIGEN}${RUTA_BASE}`
/** Donde anota el navegador lo escrito en «Añadir definición» (ver src/ui/componentes/borrador-local.ts). */
const CLAVE_A_MEDIAS = 'glosario-espiritual:formulario:nueva'
const A_MEDIAS = 'término a medias (ficticio)'

interface Volcado {
  /** Todas las bases IndexedDB del origen: su versión y, por almacén, sus claves y sus valores. */
  bases: Record<string, { version: number; almacenes: Record<string, { claves: unknown[]; valores: unknown[] }> }>
  /** Todos los archivos privados del origen: ruta → contenido (de las carpetas, solo la ruta). */
  archivos: Record<string, string | null>
  local: Record<string, string>
  /** Todas las cachés del origen: nombre → direcciones guardadas y longitud de cada respuesta. */
  caches: Record<string, [string, number][]>
  /** Los alcances de todos los service workers registrados en el origen. */
  sitios: string[]
}

/**
 * Todo lo que guarda el navegador para este origen, sea de quien sea. No crea ni cambia nada. Lo abre todo para leerlo: si
 * la app borrara algo a la vez, fallaría. Tras arrancar la app, antes hay que esperar a que limpie (con quedaPorBorrar).
 */
function volcar(page: Page): Promise<Volcado> {
  return page.evaluate(async () => {
    const pedir = <T>(peticion: IDBRequest<T>) =>
      new Promise<T>((resolver, rechazar) => {
        peticion.onsuccess = () => resolver(peticion.result)
        peticion.onerror = () => rechazar(peticion.error)
      })
    const bases: Volcado['bases'] = {}
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue
      // Sin versión: abre la que haya, sin cambiar nada (si no existiera, falla en vez de crearla).
      const peticion = indexedDB.open(name)
      peticion.onupgradeneeded = () => peticion.transaction?.abort()
      const bd = await pedir(peticion)
      const almacenes: Volcado['bases'][string]['almacenes'] = {}
      const nombres = [...bd.objectStoreNames].sort()
      if (nombres.length > 0) {
        const tx = bd.transaction(nombres, 'readonly')
        await Promise.all(
          nombres.map(async (n) => {
            const almacen = tx.objectStore(n)
            const [claves, valores] = await Promise.all([pedir(almacen.getAllKeys()), pedir(almacen.getAll())])
            almacenes[n] = { claves, valores }
          }),
        )
      }
      bases[name] = { version: bd.version, almacenes }
      bd.close()
    }

    const archivos: Volcado['archivos'] = {}
    const recorrer = async (carpeta: FileSystemDirectoryHandle, ruta: string): Promise<void> => {
      const entradas = carpeta as unknown as { values(): AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle> }
      for await (const entrada of entradas.values()) {
        if (entrada.kind === 'file') archivos[ruta + entrada.name] = await (await entrada.getFile()).text()
        else {
          archivos[`${ruta}${entrada.name}/`] = null
          await recorrer(entrada, `${ruta}${entrada.name}/`)
        }
      }
    }
    await recorrer(await navigator.storage.getDirectory(), '')

    const local: Record<string, string> = {}
    for (let i = 0; i < localStorage.length; i++) {
      const clave = localStorage.key(i)
      if (clave !== null) local[clave] = localStorage.getItem(clave) ?? ''
    }

    const guardadas: Volcado['caches'] = {}
    for (const nombre of (await caches.keys()).sort()) {
      const cache = await caches.open(nombre)
      const entradas: [string, number][] = []
      for (const peticion of await cache.keys()) {
        entradas.push([peticion.url, (await (await cache.match(peticion))!.arrayBuffer()).byteLength])
      }
      guardadas[nombre] = entradas.sort((a, b) => (a[0] < b[0] ? -1 : 1))
    }

    const sitios = (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort()
    return { bases, archivos, local, caches: guardadas, sitios }
  })
}

/** Siembra, desde la página de un sitio ficticio (sin la app), algo guardado con cada nombre de la lista. */
async function sembrar(page: Page, nombres: typeof DE_LA_PRUEBA): Promise<void> {
  await page.evaluate(async (n) => {
    for (const nombre of n.bases) {
      const bd = await new Promise<IDBDatabase>((resolver, rechazar) => {
        const peticion = indexedDB.open(nombre, 3)
        peticion.onupgradeneeded = () => peticion.result.createObjectStore('trozos', { keyPath: 'id' })
        peticion.onsuccess = () => resolver(peticion.result)
        peticion.onerror = () => rechazar(peticion.error)
      })
      await new Promise<void>((resolver, rechazar) => {
        const tx = bd.transaction('trozos', 'readwrite')
        for (let id = 1; id <= 20; id++) tx.objectStore('trozos').put({ id, texto: `contenido ficticio ${id} de ${nombre}` })
        tx.oncomplete = () => resolver()
        tx.onerror = () => rechazar(tx.error)
      })
      bd.close()
    }
    const raiz = await navigator.storage.getDirectory()
    const escribir = async (carpeta: FileSystemDirectoryHandle, nombre: string, texto: string) => {
      const archivo = await (await carpeta.getFileHandle(nombre, { create: true })).createWritable()
      await archivo.write(texto)
      await archivo.close()
    }
    for (const nombre of n.carpetas) {
      const carpeta = await raiz.getDirectoryHandle(nombre, { create: true })
      await escribir(carpeta, 'indice-ficticio', `contenido ficticio de ${nombre}`)
      await escribir(await carpeta.getDirectoryHandle('.dentro', { create: true }), 'trozo-ficticio', `más contenido ficticio de ${nombre}`)
    }
    for (const clave of n.local) localStorage.setItem(clave, `valor ficticio de ${clave}`)
    for (const nombre of n.caches) {
      const cache = await caches.open(nombre)
      for (const pieza of ['pagina', 'programa']) await cache.put(`/sitio-ficticio/${nombre}/${pieza}`, new Response(`${pieza} ficticia de ${nombre}`))
    }
    for (const sitio of n.sitios) {
      const registro = await navigator.serviceWorker.register(`${sitio}sw.js`, { scope: sitio })
      const trabajador = registro.installing ?? registro.waiting ?? registro.active
      if (trabajador && trabajador.state !== 'activated') {
        await new Promise<void>((resolver) =>
          trabajador.addEventListener('statechange', () => {
            if (trabajador.state === 'activated') resolver()
          }),
        )
      }
    }
  }, nombres)
}

/** Lo que queda en el navegador con los nombres fijos de la página de prueba. */
function quedaDeLaPrueba(v: Volcado): string[] {
  return [
    ...Object.keys(v.bases).filter((n) => DE_LA_PRUEBA.bases.includes(n)),
    ...Object.keys(v.archivos).filter((r) => DE_LA_PRUEBA.carpetas.some((c) => r.startsWith(`${c}/`))),
    ...Object.keys(v.local).filter((n) => DE_LA_PRUEBA.local.includes(n)),
    ...Object.keys(v.caches).filter((n) => DE_LA_PRUEBA.caches.includes(n)),
    ...v.sitios.filter((s) => DE_LA_PRUEBA.sitios.includes(s)),
  ].sort()
}

/**
 * Lo mismo, pero se puede mirar mientras la app limpia: solo los nombres de lo que hay en el navegador, sin abrir nada (lo
 * que se abre puede no estar ya, y una caché se crearía otra vez).
 */
function quedaPorBorrar(page: Page): Promise<string[]> {
  return page.evaluate(async (deLaPrueba) => {
    const carpetas: string[] = []
    const raiz = (await navigator.storage.getDirectory()) as unknown as { keys(): AsyncIterable<string> }
    for await (const nombre of raiz.keys()) carpetas.push(nombre)
    const hay = {
      bases: (await indexedDB.databases()).map((b) => b.name),
      carpetas,
      local: Object.keys(localStorage),
      caches: await caches.keys(),
      sitios: (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname),
    }
    return (Object.keys(hay) as (keyof typeof hay)[]).flatMap((donde) => deLaPrueba[donde].filter((nombre) => hay[donde].includes(nombre)))
  }, DE_LA_PRUEBA)
}

/** El volcado, sin nada de lo que dejó la página de prueba: lo que tiene que quedar tras la limpieza. */
function sinLoDeLaPrueba(v: Volcado): Volcado {
  const sin = <T>(objeto: Record<string, T>, sobra: (clave: string) => boolean): Record<string, T> =>
    Object.fromEntries(Object.entries(objeto).filter(([clave]) => !sobra(clave)))
  return {
    bases: sin(v.bases, (n) => DE_LA_PRUEBA.bases.includes(n)),
    archivos: sin(v.archivos, (r) => DE_LA_PRUEBA.carpetas.some((c) => r.startsWith(`${c}/`))),
    local: sin(v.local, (n) => DE_LA_PRUEBA.local.includes(n)),
    caches: sin(v.caches, (n) => DE_LA_PRUEBA.caches.includes(n)),
    sitios: v.sitios.filter((s) => !DE_LA_PRUEBA.sitios.includes(s)),
  }
}

/** Todo lo que diga la consola y todo error de la página, desde ahora. La limpieza no dice nada, falle lo que falle. */
function escuchar(page: Page): string[] {
  const oido: string[] = []
  page.on('console', (m) => oido.push(`${m.type()}: ${m.text()}`))
  page.on('pageerror', (e) => oido.push(`error: ${e.message}`))
  return oido
}

/** Abre la app (siempre la versión A) y espera a que esté lista, también sin conexión. */
async function abrirApp(page: Page): Promise<void> {
  await page.goto('./')
  await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')
}

/** Ninguna pantalla, mensaje ni aviso habla de la limpieza. */
async function comprobarSinAvisos(page: Page): Promise<void> {
  await expect(page.locator('.avisos .aviso')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText(/fase 0|página de prueba|limpieza|Error inesperado/i)
}

async function fijarVersion(context: BrowserContext): Promise<void> {
  await context.addCookies([{ name: 'version-fija', value: 'a', url: ORIGEN }])
}

test.describe('Limpieza de la página de prueba de la fase 0', () => {
  test('al arrancar, borra lo que dejó la página de prueba y nada más: los datos del glosario y lo de otros sitios siguen idénticos', async ({
    page,
    context,
  }) => {
    await fijarVersion(context)
    // El glosario, con datos (ficticios), un formulario a medias y listo para usarse sin conexión.
    await abrirApp(page)
    await crearDocumentada(page)
    await irA(page, 'nueva')
    await campo(page, 'termino').getByRole('combobox').fill(A_MEDIAS)
    await expect.poll(() => page.evaluate((c) => localStorage.getItem(c) ?? '', CLAVE_A_MEDIAS)).toContain(A_MEDIAS)

    // La página de prueba, en su sitio del mismo origen, deja lo suyo; y los vecinos, lo de ellos.
    await page.goto(`${ORIGEN}/prueba-glosario/`)
    await expect(page.locator('p')).toHaveText('Página de un sitio ficticio, solo para las pruebas.')
    await sembrar(page, DE_LA_PRUEBA)
    await sembrar(page, VECINOS)
    const antes = await volcar(page)

    // Se sembró todo, y lo del glosario está: no se compara nada vacío.
    expect(quedaDeLaPrueba(antes)).toEqual(
      [
        ...DE_LA_PRUEBA.bases,
        '.prueba-fase0-sqlite/',
        '.prueba-fase0-sqlite/.dentro/',
        '.prueba-fase0-sqlite/.dentro/trozo-ficticio',
        '.prueba-fase0-sqlite/indice-ficticio',
        ...DE_LA_PRUEBA.local,
        ...DE_LA_PRUEBA.caches,
        ...DE_LA_PRUEBA.sitios,
      ].sort(),
    )
    for (const nombre of [...DE_LA_PRUEBA.bases, ...VECINOS.bases]) expect(antes.bases[nombre]?.almacenes['trozos']?.valores).toHaveLength(20)
    expect(Object.keys(antes.bases)).toEqual(expect.arrayContaining(['glosario-espiritual', 'glosario-espiritual-instantaneas', ...VECINOS.bases]))
    expect(antes.bases['glosario-espiritual']?.almacenes['definiciones']?.valores).toHaveLength(1)
    expect(Object.keys(antes.archivos)).toEqual(expect.arrayContaining(VECINOS.carpetas.map((c) => `${c}/.dentro/trozo-ficticio`)))
    expect(Object.keys(antes.local)).toEqual(expect.arrayContaining([CLAVE_A_MEDIAS, ...VECINOS.local]))
    expect(Object.keys(antes.caches)).toEqual(expect.arrayContaining([CACHE_DEL_GLOSARIO, ...VECINOS.caches]))
    expect(antes.caches[CACHE_DEL_GLOSARIO]?.length).toBeGreaterThan(3)
    expect(antes.sitios).toEqual([RUTA_BASE, ...DE_LA_PRUEBA.sitios, ...VECINOS.sitios].sort())

    // Se abre la app: lo de la página de prueba desaparece solo, y todo lo demás queda idéntico, byte a byte.
    const oido = escuchar(page)
    await abrirApp(page)
    await expect.poll(() => quedaPorBorrar(page)).toEqual([])
    expect(await volcar(page)).toStrictEqual(sinLoDeLaPrueba(antes))
    await comprobarSinAvisos(page)

    // Y la app sigue como siempre: el término en la A–Z, lo escrito a medias y su propio service worker al mando.
    await irA(page, 'glosario')
    await expect(page.locator('.lista-terminos a')).toHaveCount(1)
    expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? null)).toBe(`${ORIGEN}${RUTA_BASE}sw.js`)
    await irA(page, 'nueva')
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue(A_MEDIAS)
    expect(oido).toEqual([])
  })

  test('aunque el glosario no se pueda abrir, también limpia (si falta espacio, puede ser justo por eso), sin tocar los datos', async ({ page, context }) => {
    await fijarVersion(context)
    await page.goto(`${ORIGEN}/prueba-glosario/`)
    await sembrar(page, DE_LA_PRUEBA)
    // Los datos del glosario son de una versión de la app mucho más nueva: esta no los abre, y lo dice.
    await page.evaluate(async () => {
      await new Promise<void>((resolver, rechazar) => {
        const peticion = indexedDB.open('glosario-espiritual', 99_990)
        peticion.onupgradeneeded = () => peticion.result.createObjectStore('terminos').put('término ficticio de otra versión', 1)
        peticion.onsuccess = () => resolver(peticion.result.close())
        peticion.onerror = () => rechazar(peticion.error)
      })
    })
    const antes = await volcar(page)
    expect(quedaDeLaPrueba(antes)).not.toEqual([])

    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('No se pudo abrir el glosario')
    await expect.poll(() => quedaPorBorrar(page)).toEqual([])
    const despues = await volcar(page)
    expect(quedaDeLaPrueba(despues)).toEqual([])
    expect(despues.bases['glosario-espiritual']).toStrictEqual(antes.bases['glosario-espiritual'])
  })

  test('donde nunca se abrió la página de prueba, la limpieza no deja nada suyo ni se nota', async ({ page, context }) => {
    await fijarVersion(context)
    const oido = escuchar(page)
    await abrirApp(page)
    // Un segundo arranque, con un rato de espera: las limpiezas de los dos han terminado.
    await page.reload()
    await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')
    await page.waitForTimeout(1000)
    const queda = await volcar(page)
    expect(Object.keys(queda.bases).sort()).toEqual(['glosario-espiritual', 'glosario-espiritual-instantaneas'])
    expect(queda.archivos).toEqual({})
    expect(queda.local).toEqual({})
    expect(Object.keys(queda.caches)).toEqual([CACHE_DEL_GLOSARIO])
    expect(queda.sitios).toEqual([RUTA_BASE])
    await comprobarSinAvisos(page)
    expect(oido).toEqual([])
  })

  test('con la página de prueba aún abierta en otra pestaña, la app no espera ni avisa: borra lo que puede y, lo demás, en otro arranque', async ({
    page,
    context,
  }) => {
    await fijarVersion(context)
    const otra = await context.newPage()
    await otra.goto(`${ORIGEN}/prueba-glosario/`)
    await sembrar(otra, DE_LA_PRUEBA)
    // La otra pestaña tiene en uso una de sus bases (y no la suelta) y un archivo de su carpeta.
    await otra.evaluate(async () => {
      const w = window as unknown as { enUso: unknown[] }
      const bd = await new Promise<IDBDatabase>((resolver, rechazar) => {
        const peticion = indexedDB.open('prueba-fase0-biblioteca')
        peticion.onsuccess = () => resolver(peticion.result)
        peticion.onerror = () => rechazar(peticion.error)
      })
      const carpeta = await (await navigator.storage.getDirectory()).getDirectoryHandle('.prueba-fase0-sqlite')
      w.enUso = [bd, await (await carpeta.getFileHandle('indice-ficticio')).createWritable()]
    })

    const oido = escuchar(page)
    await abrirApp(page)
    // Se borra todo lo que no está en uso (lo que está en uso no estorba a lo demás)…
    const leerNombres = () =>
      page.evaluate(async () => ({
        bases: (await indexedDB.databases()).map((b) => b.name ?? '').filter((n) => n.startsWith('prueba-')),
        local: Object.keys(localStorage),
        caches: (await caches.keys()).filter((n) => n.startsWith('prueba-')),
      }))
    await expect.poll(leerNombres).toEqual({ bases: ['prueba-fase0-biblioteca'], local: [], caches: [] })
    // …y mientras tanto la app funciona, sin decir nada.
    await comprobarSinAvisos(page)
    await crearDocumentada(page)

    // Se cierra la otra pestaña y se vuelve a abrir la app: ya no queda nada, y lo del glosario sigue.
    await otra.close()
    await abrirApp(page)
    await expect.poll(() => quedaPorBorrar(page)).toEqual([])
    expect(quedaDeLaPrueba(await volcar(page))).toEqual([])
    await irA(page, 'glosario')
    await expect(page.locator('.lista-terminos a')).toHaveCount(1)
    await comprobarSinAvisos(page)
    expect(oido).toEqual([])
  })
})
