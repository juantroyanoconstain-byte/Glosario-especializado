import { expect, test, type Page } from '@playwright/test'
import { RUTA_BASE } from '../../ruta-base.ts'
import { aparatoDe, apuntar, copiaDe } from './aparatos'
import { borrarDefinicionDe, campo, cargarCuatroFuentes, crearDocumentada, importarFusionando, irA, vaciarPapelera } from './ayudas'
import { copiaConTerminos, copiaCuatroFuentes, ID_FUENTES, juntarCopias, TERMINO_FUENTES } from './sinteticos'

/**
 * Criterio 8: el aviso «Hay una versión nueva.», con «Actualizar», nunca recarga con un formulario a medias.
 * Se usan dos builds reales (A y B) del servidor de tests/e2e/servidor-dos-versiones.mjs.
 * Al final, el interruptor de emergencia (versión C, con DESACTIVAR_SIN_CONEXION): ver más abajo.
 */
const ORIGEN = `http://127.0.0.1:${process.env.PUERTO_E2E_DOS_VERSIONES ?? 4174}` // el mismo que en playwright.config.ts
const VERSION_A = '0.0.0-prueba-a'
const VERSION_B = '0.0.0-prueba-b'

test.use({ baseURL: `${ORIGEN}${RUTA_BASE}` })
// Las pruebas cambian la versión que sirve el mismo servidor: van una detrás de otra.
test.describe.configure({ mode: 'serial' })

async function publicar(page: Page, version: 'a' | 'b' | 'c'): Promise<void> {
  const r = await page.request.get(`${ORIGEN}/__version/${version}`)
  expect(r.ok()).toBe(true)
}

async function versionQueSeVe(page: Page): Promise<string> {
  await irA(page, 'ajustes')
  const texto = await page.locator('.vista-ajustes').getByText(/Glosario bíblico, versión/).innerText()
  return texto.replace(/^.*versión\s+/, '').replace(/\.$/, '')
}

/** Abre la versión A y espera a que quede lista sin conexión (el service worker la controla). */
async function abrirVersionA(page: Page): Promise<void> {
  await publicar(page, 'a')
  await page.goto('./')
  await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')
  expect(await versionQueSeVe(page)).toBe(VERSION_A)
}

/** Publica la versión B y hace que la app la busque (el navegador también lo hace al abrirla). */
async function publicarVersionB(page: Page): Promise<void> {
  await publicar(page, 'b')
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration()
    await reg?.update()
  })
  await expect(page.locator('.aviso-actualizacion')).toContainText('Hay una versión nueva.')
}

/** Marca en la página: si se recargara, desaparecería. */
async function marcarSinRecargar(page: Page): Promise<void> {
  await page.evaluate(() => {
    ;(window as unknown as { sinRecargar: boolean }).sinRecargar = true
  })
}

async function sinRecargar(page: Page): Promise<boolean | undefined> {
  return page.evaluate(() => (window as unknown as { sinRecargar?: boolean }).sinRecargar)
}

/** «Editar término» de «palabra ficticia» (hay que traer antes las cuatro fuentes ficticias). */
const EDITAR_PALABRA = { editar: 'terminos', id: ID_FUENTES.termino } as const
const variantes = (page: Page) => page.getByLabel('Variantes (una por línea)')

const ESPERANDO_FORMULARIO = 'Primero guarda o cancela el formulario: la app se actualizará sola al salir de él.'

/**
 * Los dos tipos de formulario: «Añadir definición» y los de edición. Los dos anotan lo escrito en el
 * navegador (al recargar, se recupera), pero con uno a medias la app tampoco se recarga sola.
 */
const FORMULARIOS = [
  {
    nombre: '«Añadir definición»',
    titulo: 'Añadir definición',
    abrir: async (page: Page) => {
      await irA(page, 'inicio')
      await irA(page, 'nueva')
    },
    campo: (page: Page) => campo(page, 'termino').getByRole('combobox'),
    texto: 'término a medias (ficticio)',
    cancelar: async (page: Page) => {
      await page.getByRole('button', { name: 'Cancelar' }).first().click()
      await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
    },
  },
  {
    nombre: '«Editar término»',
    titulo: 'Editar término',
    abrir: async (page: Page) => {
      await cargarCuatroFuentes(page)
      await irA(page, EDITAR_PALABRA)
    },
    campo: variantes,
    texto: 'variante a medias (ficticia)',
    cancelar: async (page: Page) => {
      await page.getByRole('button', { name: 'Cancelar' }).click()
    },
  },
]

test.describe('Criterio 8: «Hay una versión nueva.», con «Actualizar»', () => {
  test('sin formulario a medias, «Actualizar» recarga con la versión nueva', async ({ page }) => {
    await abrirVersionA(page)
    await irA(page, 'inicio')
    await publicarVersionB(page)
    // En un teléfono, el botón va al lado del texto: el aviso ocupa un renglón, no dos.
    await page.setViewportSize({ width: 390, height: 844 })
    const aviso = page.locator('.aviso-actualizacion')
    const [texto, boton] = [(await aviso.locator('p').boundingBox())!, (await aviso.getByRole('button').boundingBox())!]
    expect(boton.x).toBeGreaterThanOrEqual(texto.x + texto.width)
    const recarga = page.waitForEvent('load')
    await page.getByRole('button', { name: 'Actualizar' }).click()
    await recarga
    expect(await versionQueSeVe(page)).toBe(VERSION_B)
    await expect(page.locator('.aviso-actualizacion')).toHaveCount(0)
  })

  test('en un formulario de edición SIN cambios, «Actualizar» recarga en el acto', async ({ page }) => {
    await abrirVersionA(page)
    await cargarCuatroFuentes(page)
    await irA(page, EDITAR_PALABRA)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar término')
    await publicarVersionB(page)
    const recarga = page.waitForEvent('load')
    await page.getByRole('button', { name: 'Actualizar' }).click()
    await recarga
    expect(await versionQueSeVe(page)).toBe(VERSION_B)
  })

  for (const f of FORMULARIOS) {
    test(`con ${f.nombre} a medias NO recarga; al cancelarlo, se actualiza sola`, async ({ page }) => {
      await abrirVersionA(page)
      await f.abrir(page)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(f.titulo)
      await f.campo(page).fill(f.texto)
      await marcarSinRecargar(page)

      await publicarVersionB(page)
      await page.getByRole('button', { name: 'Actualizar' }).click()
      await expect(page.locator('.aviso-actualizacion')).toHaveText(ESPERANDO_FORMULARIO)
      // Pasa un rato y nada se recarga: lo escrito sigue ahí.
      await page.waitForTimeout(1500)
      expect(await sinRecargar(page)).toBe(true)
      await expect(f.campo(page)).toHaveValue(f.texto)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(f.titulo)

      // Al cancelar el formulario, la app se actualiza sola.
      const recarga = page.waitForEvent('load')
      await f.cancelar(page)
      await recarga
      expect(await sinRecargar(page)).toBeUndefined()
      expect(await versionQueSeVe(page)).toBe(VERSION_B)
    })
  }

  test('si OTRA pestaña (o la app instalada) pulsa «Actualizar», esta no se recarga y conserva lo escrito', async ({ page, context }) => {
    await abrirVersionA(page)
    // Segunda pestaña con la misma versión (comparten el service worker, como la app instalada y una pestaña).
    const otra = await context.newPage()
    await otra.goto('./')
    await expect(otra.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')

    await cargarCuatroFuentes(page)
    await irA(page, EDITAR_PALABRA)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar término')
    await variantes(page).fill('variante a medias (ficticia)')
    await marcarSinRecargar(page)

    await publicarVersionB(otra)
    await expect(page.locator('.aviso-actualizacion')).toContainText('Hay una versión nueva.')
    const recargaOtra = otra.waitForEvent('load')
    await otra.getByRole('button', { name: 'Actualizar' }).click()
    await recargaOtra
    expect(await versionQueSeVe(otra)).toBe(VERSION_B)

    // Esta pestaña sigue igual: sin recargar, con lo escrito y con el aviso para actualizar cuando quiera.
    await page.waitForTimeout(1500)
    expect(await sinRecargar(page)).toBe(true)
    await expect(variantes(page)).toHaveValue('variante a medias (ficticia)')
    await expect(page.locator('.aviso-actualizacion')).toContainText('Hay una versión nueva.')

    // Al salir del formulario tampoco se recarga sola (no lo pidió aquí); al pulsar «Actualizar», sí.
    await page.getByRole('button', { name: 'Cancelar' }).click()
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Editar término')
    await page.waitForTimeout(500)
    expect(await sinRecargar(page)).toBe(true)
    const recarga = page.waitForEvent('load')
    await page.getByRole('button', { name: 'Actualizar' }).click()
    await recarga
    expect(await versionQueSeVe(page)).toBe(VERSION_B)
  })
})

// ---------------------------------------------------------------------------
// Interruptor de emergencia: versión C, construida con DESACTIVAR_SIN_CONEXION (vite.config.ts)
// ---------------------------------------------------------------------------
//
// Estas pruebas van aquí, y no en un archivo aparte, porque usan este mismo servidor (que construye también la
// versión C) y este archivo va en serie: nunca se cambia la versión publicada mientras otra prueba la usa. En un
// archivo aparte irían a la vez que las de arriba (las pruebas van en paralelo) y se pisarían; con un servidor
// aparte harían falta otro puerto más y otras tres builds.

const VERSION_C = '0.0.0-prueba-c'
const DESACTIVADO = 'Uso sin conexión desactivado temporalmente: por ahora necesita internet'
const NUESTRO_ALCANCE = `${ORIGEN}${RUTA_BASE}`
const NUESTRO_SW = `${NUESTRO_ALCANCE}sw.js`

// Datos claramente ficticios.
const TERMINO_PROPIO = 'término de prueba del interruptor'
const TERMINO_PAPELERA = 'término de prueba para la papelera'
const TERMINO_IMPORTADO = 'término ficticio importado'
const A_MEDIAS = { termino: 'término a medias (ficticio)', cita: 'Texto de prueba a medias, no es una cita real.' }
/** Donde anota el navegador lo escrito en «Añadir definición» (ver src/ui/componentes/borrador-local.ts). */
const CLAVE_BORRADOR = 'glosario-espiritual:formulario:nueva'
/**
 * Lo demás que recuerda el navegador aparte de los datos: cuándo se plegó el aviso de instalar (ver
 * src/pwa/aviso-instalar.ts) y hasta cuándo está pospuesto el recordatorio de copia con «Ahora no» (ver
 * src/datos/recordatorio.ts).
 */
const CLAVE_PLEGADO = 'glosario-espiritual:aviso-instalar-plegado'
const CLAVE_POSPUESTO = 'glosario-espiritual:recordatorio-copia-pospuesto'
/** La caché de otro sitio, ficticio, del mismo origen (como otro proyecto de la misma cuenta de GitHub Pages). */
const CACHE_OTRO_SITIO = 'cache-de-otro-sitio-ficticio'
const OTRO_SITIO = { alcance: `${ORIGEN}/otro-sitio-ficticio/`, script: `${ORIGEN}/otro-sitio-ficticio/sw.js` }

interface Volcado {
  /** Todas las bases IndexedDB del origen: su versión y, por almacén, sus claves y sus valores. */
  bases: Record<string, { version: number; almacenes: Record<string, { claves: unknown[]; valores: unknown[] }> }>
  localStorage: Record<string, string>
}

/** Volcado completo de todas las bases IndexedDB del origen (las que da indexedDB.databases()) y de localStorage. */
function volcar(page: Page): Promise<Volcado> {
  return page.evaluate(async () => {
    const pedir = <T>(peticion: IDBRequest<T>) =>
      new Promise<T>((resolver, rechazar) => {
        peticion.onsuccess = () => resolver(peticion.result)
        peticion.onerror = () => rechazar(peticion.error)
      })
    const abrir = (nombre: string) => {
      // Sin versión: abre la que haya, sin cambiar nada (si no existiera, falla en vez de crearla).
      const peticion = indexedDB.open(nombre)
      peticion.onupgradeneeded = () => peticion.transaction?.abort()
      return pedir(peticion)
    }
    const bases: Volcado['bases'] = {}
    const nombres = (await indexedDB.databases()).flatMap((b) => (b.name ? [b.name] : [])).sort()
    for (const nombre of nombres) {
      const bd = await abrir(nombre)
      try {
        const almacenes = [...bd.objectStoreNames].sort()
        const contenido: Volcado['bases'][string]['almacenes'] = {}
        if (almacenes.length > 0) {
          const tx = bd.transaction(almacenes, 'readonly')
          // Todas las lecturas a la vez, en la misma transacción.
          await Promise.all(
            almacenes.map(async (a) => {
              const almacen = tx.objectStore(a)
              const [claves, valores] = await Promise.all([pedir(almacen.getAllKeys()), pedir(almacen.getAll())])
              contenido[a] = { claves, valores }
            }),
          )
        }
        bases[nombre] = { version: bd.version, almacenes: contenido }
      } finally {
        bd.close()
      }
    }
    const local: Record<string, string> = {}
    for (let i = 0; i < localStorage.length; i++) {
      const clave = localStorage.key(i)
      if (clave !== null) local[clave] = localStorage.getItem(clave) ?? ''
    }
    return { bases, localStorage: local }
  })
}

const FICHAS = ['autores', 'definiciones', 'ediciones', 'marcas', 'obras', 'terminos']
const APUNTES = ['capitulos', 'enlaces', 'expresiones', 'familias', 'versiculos']
/** Lo que se está escribiendo, que se anota también en localStorage. */
const TABLA_DE_FORMULARIOS = 'formularios'

/** El volcado tiene de todo: así no se comparan tablas vacías. */
function comprobarQueHayDeTodo(v: Volcado): void {
  const datos = v.bases['glosario-espiritual']?.almacenes ?? {}
  expect(Object.keys(datos).sort()).toEqual(['ajustes', ...FICHAS, ...APUNTES, TABLA_DE_FORMULARIOS].sort())
  for (const [tabla, { valores }] of Object.entries(datos)) expect(valores.length, `filas de «${tabla}»`).toBeGreaterThan(0)
  const terminos = (datos['terminos']?.valores ?? []).map((t) => (t as { nombre: string }).nombre)
  expect(terminos).toEqual(expect.arrayContaining([TERMINO_FUENTES, TERMINO_PROPIO, TERMINO_PAPELERA, TERMINO_IMPORTADO]))
  // La instantánea que guardó la importación, en la base local aparte.
  const instantaneas = v.bases['glosario-espiritual-instantaneas']?.almacenes ?? {}
  expect(instantaneas['instantaneas']?.valores).toHaveLength(1)
  expect(instantaneas['contenidos']?.valores).toHaveLength(1)
  // Lo escrito en el formulario a medias.
  expect(v.localStorage[CLAVE_BORRADOR]).toContain(A_MEDIAS.termino)
  expect(v.localStorage[CLAVE_BORRADOR]).toContain(A_MEDIAS.cita)
  // El aviso de instalar plegado y el recordatorio de copia pospuesto: así se compara también que siguen.
  expect(Number(v.localStorage[CLAVE_PLEGADO]), 'aviso de instalar plegado').toBeGreaterThan(0)
  expect(Number(v.localStorage[CLAVE_POSPUESTO]), 'recordatorio de copia pospuesto').toBeGreaterThan(0)
}

/**
 * Lo de después es idéntico a lo de antes: todas las bases (datos, ajustes, instantáneas) y localStorage. Con
 * `trasAbrirElFormulario`, de lo anotado del formulario a medias no cuentan sus identificadores internos ni cuándo se
 * anotó: al abrirlo, el formulario recupera lo escrito con identificadores nuevos (no se ven: ver formularioRecuperado
 * en src/ui/vistas/formulario.ts) y, al salir de él, lo vuelve a anotar con ellos. Lo escrito es lo mismo.
 */
function comprobarIntacto(despues: Volcado, antes: Volcado, trasAbrirElFormulario = false): void {
  const [queda, habia] = trasAbrirElFormulario ? [soloLoEscrito(despues), soloLoEscrito(antes)] : [despues, antes]
  expect(Object.keys(queda.bases), 'bases IndexedDB del origen').toEqual(Object.keys(habia.bases))
  for (const [nombre, base] of Object.entries(habia.bases)) expect(queda.bases[nombre], `base «${nombre}»`).toStrictEqual(base)
  expect(queda.localStorage, 'localStorage').toStrictEqual(habia.localStorage)
}

/** El volcado, con el formulario a medias sin sus identificadores ni su fecha en los dos sitios en los que se anota. */
function soloLoEscrito(volcado: Volcado): Volcado {
  const v = structuredClone(volcado)
  const sinIdentificadores = (anotado: string): string => {
    const { ids, ...escrito } = JSON.parse(anotado) as Record<string, unknown>
    expect(ids, 'identificadores internos del formulario').toBeTruthy()
    return JSON.stringify(escrito)
  }
  v.localStorage[CLAVE_BORRADOR] = sinIdentificadores(v.localStorage[CLAVE_BORRADOR] ?? '{}')
  delete v.localStorage[CLAVE_BORRADOR.replace('formulario:', 'formulario-cuando:')]
  for (const fila of (v.bases['glosario-espiritual']?.almacenes[TABLA_DE_FORMULARIOS]?.valores ?? []) as { texto: string; cuando?: number }[]) {
    fila.texto = sinIdentificadores(fila.texto)
    delete fila.cuando
  }
  return v
}

/** Los registros de service worker del origen, según la página. */
const registrosDeLaPagina = (page: Page) =>
  page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistrations()).map((r) => ({
      alcance: r.scope,
      script: (r.active ?? r.waiting ?? r.installing)?.scriptURL ?? null,
    })),
  )

const controlador = (page: Page) => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? null)
const cachesDelOrigen = (page: Page) => page.evaluate(() => caches.keys())

interface Vigilancia {
  /** Identificadores de todos los registros que ha visto el navegador hasta ahora (también los ya quitados). */
  ids(): Set<string>
  /** Los registros vistos que no estaban en `antes`. */
  nuevos(antes: Set<string>): string[]
}

/**
 * Los registros de service worker que ve el navegador (Chromium, por CDP), también los que duran un instante: así se
 * nota si algo vuelve a registrar el sw.js de emergencia, aunque se quite solo enseguida.
 */
async function vigilarRegistros(page: Page): Promise<Vigilancia> {
  const cdp = await page.context().newCDPSession(page)
  const vistos = new Map<string, string>()
  cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
    for (const r of registrations) vistos.set(r.registrationId, r.scopeURL)
  })
  await cdp.send('ServiceWorker.enable')
  return {
    ids: () => new Set(vistos.keys()),
    nuevos: (antes) => [...vistos].filter(([id]) => !antes.has(id)).map(([id, alcance]) => `${id}: ${alcance}`),
  }
}

/** Cuenta, desde ahora, las navegaciones del marco principal (también las recargas). */
function contarNavegaciones(page: Page): () => number {
  let n = 0
  page.on('framenavigated', (marco) => {
    if (marco === page.mainFrame()) n++
  })
  return () => n
}

/**
 * Sin bucle: durante 5 s no hay ninguna navegación más del marco principal, no queda ningún registro y no se ha
 * registrado ningún service worker desde `desde` (ni siquiera uno que se quitara solo enseguida).
 */
async function comprobarSinBucle(page: Page, vigilancia: Vigilancia, desde: Set<string>): Promise<void> {
  await marcarSinRecargar(page)
  const navegaciones = contarNavegaciones(page)
  await page.waitForTimeout(5000)
  expect(navegaciones(), 'navegaciones del marco principal en 5 s').toBe(0)
  expect(await sinRecargar(page)).toBe(true)
  expect(await registrosDeLaPagina(page)).toEqual([])
  expect(vigilancia.nuevos(desde), 'service workers registrados').toEqual([])
}

/**
 * «Cómo instalar», con el interruptor encendido: no promete que funcione sin internet ni dice que se espere a ver
 * «Lista para usar sin conexión», que no va a salir. Su indicador dice que por ahora necesita internet. Y, para cuando
 * vuelva la versión normal, dice qué hacer si sigue diciendo que necesita internet: el navegador puede seguir abriendo
 * unos minutos esta página, que no busca versiones nuevas.
 */
async function comprobarInstalarSinPromesas(page: Page): Promise<void> {
  const vista = page.locator('.vista-instalar')
  await expect(vista.locator('.estado-sin-conexion')).toHaveText(DESACTIVADO)
  await expect(vista).toContainText('Por ahora necesita internet: el uso sin conexión está desactivado temporalmente.')
  await expect(vista.locator('h2:text-is("Después de instalar") + p')).toHaveText(
    'Por ahora necesita internet: el uso sin conexión está desactivado temporalmente. Cuando vuelva, ábrela una vez con internet y espera hasta ver «Lista para usar sin conexión». Si sigue diciendo que necesita internet, espera unos minutos, ciérrala del todo y vuelve a abrirla.',
  )
  await expect(vista).not.toContainText('funciona sin internet')
}

test.describe('Interruptor de emergencia (versión C, con DESACTIVAR_SIN_CONEXION)', () => {
  test('quita el service worker y la caché sin bucle y sin tocar los datos; al apagarlo (versión B), todo vuelve', async ({ page }) => {
    test.slow()
    const vigilancia = await vigilarRegistros(page)

    // a) La versión A, normal y lista sin conexión, con datos de todo tipo (ficticios) y un formulario a medias.
    await abrirVersionA(page)
    await crearDocumentada(page, {
      termino: TERMINO_PROPIO,
      obra: 'Obra Ficticia del Interruptor',
      autor: 'Autor Ficticio del Interruptor',
      cita: 'Texto de prueba, no es una cita real.',
    })
    // Una definición a la papelera, y la papelera vaciada: queda una marca de borrado.
    await crearDocumentada(page, {
      termino: TERMINO_PAPELERA,
      obra: 'Obra Ficticia para la Papelera',
      autor: 'Autor Ficticio de la Papelera',
      cita: 'Otro texto de prueba, no es una cita real.',
    })
    await borrarDefinicionDe(page, 'termino-de-prueba-para-la-papelera')
    await vaciarPapelera(page)
    // Una copia de otro aparato, con las cuatro fuentes ficticias, un término más y un apunte de cada clase. Antes de
    // importarla, la app guarda una instantánea en su base local aparte.
    const otro = await aparatoDe(juntarCopias(copiaCuatroFuentes(), copiaConTerminos([TERMINO_IMPORTADO])))
    apuntar(otro, TERMINO_FUENTES, TERMINO_IMPORTADO)
    await importarFusionando(page, await copiaDe(otro))
    // El aviso de instalar, plegado con su botón, y el recordatorio de copia, pospuesto con «Ahora no» (ese botón solo
    // sale a los 7 días: se anota como lo haría él, un día más tarde).
    await page.getByRole('button', { name: 'Plegar aviso' }).click()
    await expect(page.getByRole('button', { name: 'Mostrar aviso' })).toBeVisible()
    await page.evaluate((c) => localStorage.setItem(c, String(Date.now() + 24 * 60 * 60 * 1000)), CLAVE_POSPUESTO)
    // Lo escrito en un formulario a medias se anota en el navegador (localStorage).
    await irA(page, 'nueva')
    await campo(page, 'termino').getByRole('combobox').fill(A_MEDIAS.termino)
    await campo(page, 'cita').getByRole('textbox').fill(A_MEDIAS.cita)
    await expect.poll(() => page.evaluate((c) => localStorage.getItem(c) ?? '', CLAVE_BORRADOR)).toContain(A_MEDIAS.cita)
    // Otro sitio del mismo origen con su caché (su service worker, en la prueba de la recarga forzada).
    await page.evaluate(async (nombre) => {
      await (await caches.open(nombre)).put('/otro-sitio-ficticio/', new Response('Texto de prueba de otro sitio ficticio.'))
    }, CACHE_OTRO_SITIO)
    expect((await cachesDelOrigen(page)).sort()).toEqual([CACHE_OTRO_SITIO, `workbox-precache-v2-${NUESTRO_ALCANCE}`])
    const antes = await volcar(page)
    comprobarQueHayDeTodo(antes)

    // b) Se publica C y la app la busca: el sw.js de emergencia se instala, se activa, se quita y recarga la página
    //    él solo (aunque haya un formulario a medias).
    const registrosHastaC = vigilancia.ids()
    await publicar(page, 'c')
    const recargaForzada = page.waitForEvent('load')
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration()
      await reg?.update()
    })
    await recargaForzada
    await expect.poll(() => registrosDeLaPagina(page)).toEqual([])
    expect(await versionQueSeVe(page)).toBe(VERSION_C)

    // c) Sin cachés ni service worker, y lo dice. OJO: el sw.js de emergencia borra TODAS las cachés del origen,
    //    también la del otro sitio.
    await expect.poll(() => cachesDelOrigen(page)).toEqual([])
    expect(await controlador(page)).toBeNull()
    await expect(page.locator('.estado-sin-conexion')).toHaveText(DESACTIVADO)
    await expect(page.locator('.aviso-actualizacion')).toHaveCount(0)
    // Los datos, las instantáneas y lo escrito a medias: idénticos.
    comprobarIntacto(await volcar(page), antes)
    // Y se ven en la app: el término en la A–Z y, en el formulario, lo que se estaba escribiendo.
    await irA(page, 'inicio')
    await expect(page.locator('.estado-sin-conexion')).toHaveText(DESACTIVADO)
    await irA(page, 'glosario')
    for (const termino of [TERMINO_FUENTES, TERMINO_PROPIO, TERMINO_IMPORTADO]) {
      await expect(page.locator('.lista-terminos a', { hasText: termino })).toHaveCount(1)
    }
    await irA(page, 'nueva')
    await expect(page.getByText('Se recuperó lo que estabas escribiendo la última vez.')).toBeVisible()
    await expect(campo(page, 'termino').getByRole('combobox')).toHaveValue(A_MEDIAS.termino)
    await expect(campo(page, 'cita').getByRole('textbox')).toHaveValue(A_MEDIAS.cita)
    await irA(page, 'inicio')
    // Sin bucle: ninguna navegación más en 5 s y nada vuelve a registrarse; tampoco tras otra recarga.
    await comprobarSinBucle(page, vigilancia, registrosHastaC)
    await page.reload()
    await expect(page.locator('.estado-sin-conexion')).toHaveText(DESACTIVADO)
    await comprobarSinBucle(page, vigilancia, registrosHastaC)
    expect(await controlador(page)).toBeNull()

    // d) Vuelta a la normalidad: se publica B (interruptor apagado) y, al recargar, se prepara otra vez.
    await publicar(page, 'b')
    await page.reload()
    await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')
    expect(await versionQueSeVe(page)).toBe(VERSION_B)
    expect(await registrosDeLaPagina(page)).toEqual([{ alcance: NUESTRO_ALCANCE, script: NUESTRO_SW }])
    expect(await controlador(page)).toBe(NUESTRO_SW)
    // (Arriba, en C, se abrió el formulario a medias: ver comprobarIntacto.)
    comprobarIntacto(await volcar(page), antes, true)
    await irA(page, 'glosario')
    await expect(page.locator('.lista-terminos a', { hasText: TERMINO_PROPIO })).toHaveCount(1)
  })

  test('quien abre la versión C por primera vez: no se registra nada, no hay bucle y lo dice', async ({ page }) => {
    const vigilancia = await vigilarRegistros(page)
    await publicar(page, 'c')
    await page.goto('./')
    await expect(page.locator('.estado-sin-conexion')).toHaveText(DESACTIVADO)
    expect(await versionQueSeVe(page)).toBe(VERSION_C)
    // También en Ajustes.
    await expect(page.locator('.estado-sin-conexion')).toHaveText(DESACTIVADO)
    // Y en «Cómo instalar», que tampoco promete lo contrario.
    await irA(page, 'instalar')
    await comprobarInstalarSinPromesas(page)
    await irA(page, 'inicio')
    await comprobarSinBucle(page, vigilancia, new Set())
    expect(await controlador(page)).toBeNull()
    expect(await cachesDelOrigen(page)).toEqual([])
    await page.reload()
    await expect(page.locator('.estado-sin-conexion')).toHaveText(DESACTIVADO)
    await comprobarSinBucle(page, vigilancia, new Set())
    // Abriéndola directamente en «Cómo instalar», igual.
    await irA(page, 'instalar')
    await page.reload()
    await comprobarInstalarSinPromesas(page)
  })

  test('si C se abre saltándose el service worker (recarga forzada), la app quita el de esta app y no el de otro sitio', async ({ page }) => {
    await abrirVersionA(page)
    // Otro sitio, ficticio, del mismo origen con su service worker (como otro proyecto de la misma cuenta).
    await page.evaluate(async (script) => {
      await navigator.serviceWorker.register(script, { scope: '/otro-sitio-ficticio/' })
    }, OTRO_SITIO.script)
    await expect
      .poll(async () => (await registrosDeLaPagina(page)).sort((x, y) => x.alcance.localeCompare(y.alcance)))
      .toEqual([{ alcance: NUESTRO_ALCANCE, script: NUESTRO_SW }, OTRO_SITIO])
    const cachesDeA = await cachesDelOrigen(page)
    expect(cachesDeA).toEqual([`workbox-precache-v2-${NUESTRO_ALCANCE}`])
    const jsDeA = await page.evaluate(() => document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? '')
    expect(jsDeA).toContain('/assets/')

    // Se publica C y se fuerza la recarga (como Mayús+Recargar): la página llega de la red sin pasar por el service
    // worker de A, que sigue registrado. La app lo quita ella misma (y solo ese).
    await publicar(page, 'c')
    const cdp = await page.context().newCDPSession(page)
    const recarga = page.waitForEvent('load')
    await cdp.send('Page.reload', { ignoreCache: true })
    await recarga
    await expect(page.locator('.estado-sin-conexion')).toHaveText(DESACTIVADO)
    await expect.poll(() => registrosDeLaPagina(page)).toEqual([OTRO_SITIO])
    expect(await versionQueSeVe(page)).toBe(VERSION_C)
    expect(await controlador(page)).toBeNull()
    // La app no toca las cachés: la de A se queda, sin uso…
    expect(await cachesDelOrigen(page)).toEqual(cachesDeA)

    // … hasta que vuelve la normalidad (B): su precarga reaprovecha esa caché y quita lo que era solo de A.
    await publicar(page, 'b')
    await page.reload()
    await expect(page.locator('.estado-sin-conexion')).toHaveText('Lista para usar sin conexión')
    expect(await versionQueSeVe(page)).toBe(VERSION_B)
    expect(await cachesDelOrigen(page)).toEqual(cachesDeA)
    const enLaCache = () => page.evaluate(async (nombre) => (await (await caches.open(nombre)).keys()).map((r) => r.url), cachesDeA[0] ?? '')
    // (Lo quita al activarse, quizá un poco después de tomar el control: se espera.)
    await expect.poll(enLaCache).not.toContain(jsDeA)
    expect((await enLaCache()).some((u) => u.includes('/assets/') && u.endsWith('.js'))).toBe(true)
    expect((await registrosDeLaPagina(page)).sort((x, y) => x.alcance.localeCompare(y.alcance))).toEqual([
      { alcance: NUESTRO_ALCANCE, script: NUESTRO_SW },
      OTRO_SITIO,
    ])
  })
})
