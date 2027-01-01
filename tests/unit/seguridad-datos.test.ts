/**
 * Los datos, a salvo en los casos difíciles (encontrados al revisar la fase 4): falta de espacio, escrituras
 * que fallan después de guardar la instantánea, otra pestaña con una versión más nueva de la app, cortes de
 * conexión, migraciones que fallan o que coinciden en dos pestañas y dos pestañas guardando a la vez.
 * Todos los datos son ficticios.
 */
import Dexie, { type Table } from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { abrirBaseDatos, versionInstalada } from '../../src/datos/apertura'
import { crearBaseDatos, VERSIONES_BD, type VersionBD } from '../../src/datos/bd'
import { MENSAJE_CAMBIO_AJENO, MENSAJE_CONEXION_PERDIDA, MENSAJE_VERSION_NUEVA } from '../../src/datos/errores'
import { leerCopiaObjeto, textoCopia, type Copia } from '../../src/datos/formato2'
import { guardarAutorEn, guardarDefinicionEn, guardarObraEn, guardarTerminoEn } from '../../src/datos/guardar-en'
import type { CopiaLeida } from '../../src/datos/importacion'
import { AlmacenInstantaneas, nombreBaseInstantaneas } from '../../src/datos/instantaneas'
import { mandarAPapelera, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { AJUSTE, Repositorio, type Incidencia } from '../../src/datos/repositorio'
import { ID_FUENTES } from '../e2e/sinteticos'
import { definicionVacia, obraFicticia } from './ayudas'
import { cargarCuatroFuentes, leida } from './ayudas-repositorio'

const conexion = (nombre: string) => (Dexie as unknown as { connections: Dexie[] }).connections.find((d) => d.name === nombre)!

/** La tabla tal como la usa el código (`bd.contenidos`; `bd.table()` devuelve otro objeto). */
function tablaContenidos(nombreBase: string): Table {
  return (conexion(nombreBase) as unknown as Record<string, Table>)['contenidos']!
}

let contador = 0
const nombreNuevo = (base: string) => `seg-${base}-${Date.now()}-${contador++}`
let abiertos: { cerrar(): void }[] = []

afterEach(() => {
  vi.restoreAllMocks()
  for (const r of abiertos) r.cerrar()
  abiertos = []
})

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function abrir(nombre = nombreNuevo('repo')): Promise<Repositorio> {
  const r = await Repositorio.abrir(nombre)
  abiertos.push(r)
  return r
}

/** Un término con una definición documentada, todo ficticio. */
async function conDatos(repo: Repositorio, nombre = 'término de prueba') {
  const { resultado } = await repo.modificar((e) => {
    const terminoId = guardarTerminoEn(e, null, { nombre, variantes: [] })
    const autorId = guardarAutorEn(e, null, { nombre: `Autor Ficticio de ${nombre}`, clase: 'persona', tipos: [], notaFechas: '' })
    const obraId = guardarObraEn(e, null, obraFicticia(autorId, { titulo: `Tratado Inventado de ${nombre}` }))
    const def = { ...definicionVacia(terminoId), obraId, cita: `Cita inventada sobre ${nombre}.`, localizacion: 'cap. 1', fechaConsulta: '2026-01-01' }
    return { terminoId, definicionId: guardarDefinicionEn(e, null, def) }
  })
  return resultado
}

/** La copia completa sin la fecha de exportación, para comparar datos. */
async function sinFecha(repo: Repositorio): Promise<unknown> {
  const c = JSON.parse(textoCopia(await repo.exportar())) as Partial<Copia>
  delete c.exportedAt
  return c
}

/** Una copia hecha en otro «dispositivo» (otra base de datos). */
async function copiaDeOtro(nombreTermino: string): Promise<CopiaLeida> {
  const otro = await abrir()
  await conDatos(otro, nombreTermino)
  return leida(await otro.exportar())
}

const sinEspacio = () => new DOMException('Sin espacio', 'QuotaExceededError')
/** Error como el de Safari en iPhone y iPad al volver del segundo plano. */
const corte = () => Object.assign(new Error('Connection to Indexed Database server lost. Refresh the page to try again'), { name: 'UnknownError' })

/** Una versión 3 ficticia de la estructura (solo para las pruebas): añade un índice y marca cada término. */
const CON_V3: VersionBD[] = [
  ...VERSIONES_BD,
  {
    numero: 3,
    tablas: { ...VERSIONES_BD.at(-1)!.tablas, terminos: 'id, nombre' },
    migrar: (tx) =>
      tx
        .table('terminos')
        .toCollection()
        .modify((t: Record<string, unknown>) => {
          t['migradoEnPrueba'] = true
        }),
  },
]

describe('sin espacio para la instantánea de seguridad', () => {
  it('«Deshacer la última importación» no cambia nada ni borra la instantánea: al liberar espacio, se puede deshacer', async () => {
    const nombre = nombreNuevo('deshacer-lleno')
    const repo = await abrir(nombre)
    await conDatos(repo, 'mis datos de verdad')
    const misDatos = await sinFecha(repo)
    await repo.importar(await copiaDeOtro('archivo equivocado'), 'reemplazar', 'equivocado.json')
    const importados = await sinFecha(repo)
    expect(importados).not.toEqual(misDatos)
    const lista = await repo.instantaneas()

    // Dispositivo lleno: no cabe la instantánea «Antes de deshacer…».
    const espia = vi.spyOn(tablaContenidos(nombreBaseInstantaneas(nombre)), 'add').mockImplementation(() => Promise.reject(sinEspacio()) as never)
    await expect(repo.deshacerUltimaImportacion()).rejects.toThrow(/No queda espacio.*no se cambió nada.*Libera espacio/)
    espia.mockRestore()

    expect(await sinFecha(repo)).toEqual(importados)
    expect(await repo.instantaneas()).toEqual(lista)
    expect((await repo.ultimaImportacion())?.archivo).toBe('equivocado.json')
    // La persona libera espacio y lo intenta otra vez, como dice el mensaje: ahora sí.
    await repo.deshacerUltimaImportacion()
    expect(await sinFecha(repo)).toEqual(misDatos)
  })

  it('importar no cambia nada y conserva las instantáneas (y el «Deshacer») de antes', async () => {
    const nombre = nombreNuevo('importar-lleno')
    const repo = await abrir(nombre)
    await conDatos(repo)
    await repo.importar(await copiaDeOtro('uno'), 'reemplazar', 'uno.json')
    const datos = await sinFecha(repo)
    const lista = await repo.instantaneas()
    const copia = await copiaDeOtro('dos')
    vi.spyOn(tablaContenidos(nombreBaseInstantaneas(nombre)), 'add').mockImplementation(() => Promise.reject(sinEspacio()) as never)
    await expect(repo.importar(copia, 'reemplazar', 'dos.json')).rejects.toThrow(/No queda espacio/)
    vi.restoreAllMocks()
    expect(await sinFecha(repo)).toEqual(datos)
    expect(await repo.instantaneas()).toEqual(lista)
    expect((await repo.ultimaImportacion())?.archivo).toBe('uno.json')
  })
})

describe('si la escritura falla después de guardar la instantánea', () => {
  it('restaurar la más antigua de 3: no cambia nada, siguen las mismas 3 y se puede volver a intentar', async () => {
    const nombre = nombreNuevo('restaurar-falla')
    const repo = await abrir(nombre)
    await conDatos(repo)
    const inicial = await sinFecha(repo)
    for (const n of ['uno', 'dos', 'tres']) await repo.importar(await copiaDeOtro(n), 'fusionar', `${n}.json`)
    const lista = await repo.instantaneas()
    expect(lista).toHaveLength(3)
    const masAntigua = lista[2]!
    expect(masAntigua.detalle).toContain('uno.json')
    const datos = await sinFecha(repo)

    // Falla la escritura en la base principal (p. ej., sin espacio al reescribir todos los registros).
    vi.spyOn(conexion(nombre), 'transaction').mockImplementation((() => Promise.reject(sinEspacio())) as never)
    await expect(repo.restaurarInstantanea(masAntigua.id)).rejects.toThrow(/No queda espacio/)
    vi.restoreAllMocks()

    expect(await sinFecha(repo)).toEqual(datos)
    expect(await repo.instantaneas()).toEqual(lista)
    const informe = await repo.restaurarInstantanea(masAntigua.id)
    expect(informe.cambios).toBe(true)
    expect(await sinFecha(repo)).toEqual(inicial)
  })

  it('importaciones que fallan no dejan instantáneas: el «Deshacer» de la que sí se hizo sigue', async () => {
    const nombre = nombreNuevo('fallidas')
    const repo = await abrir(nombre)
    await conDatos(repo, 'mis datos')
    const misDatos = await sinFecha(repo)
    await repo.importar(await copiaDeOtro('archivo A'), 'reemplazar', 'a.json')
    const lista = await repo.instantaneas()
    const copias = [await copiaDeOtro('B1'), await copiaDeOtro('B2'), await copiaDeOtro('B3')]
    vi.spyOn(conexion(nombre), 'transaction').mockImplementation((() => Promise.reject(sinEspacio())) as never)
    for (const c of copias) await expect(repo.importar(c, 'reemplazar', 'b.json')).rejects.toThrow(/No queda espacio/)
    vi.restoreAllMocks()
    expect(await repo.instantaneas()).toEqual(lista)
    expect((await repo.ultimaImportacion())?.archivo).toBe('a.json')
    await repo.deshacerUltimaImportacion()
    expect(await sinFecha(repo)).toEqual(misDatos)
  })
})

describe('otra pestaña o ventana con una versión más nueva de la estructura', () => {
  it('corte de conexión y, mientras, otra pestaña la actualiza: el reintento no escribe en la estructura nueva', async () => {
    const nombre = nombreNuevo('reintento-v3')
    const repo = await abrir(nombre)
    const incidencias: (Incidencia | null)[] = []
    repo.suscribirIncidencias((i) => incidencias.push(i))
    const bd = conexion(nombre)
    const original = bd.transaction.bind(bd) as (...a: unknown[]) => unknown
    let nueva: Dexie | undefined
    let abierta: Promise<unknown> | undefined
    let fallos = 1
    vi.spyOn(bd, 'transaction').mockImplementation(((...args: unknown[]) => {
      if (fallos-- > 0) {
        setTimeout(() => {
          nueva = crearBaseDatos(nombre, CON_V3)
          abierta = nueva.open()
        }, 10)
        return Promise.reject(corte())
      }
      return original(...args)
    }) as never)

    // Tras el corte no se sabe si el primer intento llegó a guardarse (aquí no, pero también se corta justo después de
    // guardar): el error es el de la conexión perdida, que no asegura que no se guardara. El aviso sigue siendo el de
    // la versión nueva.
    await expect(repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })).rejects.toThrow(MENSAJE_CONEXION_PERDIDA)
    await abierta
    abiertos.push({ cerrar: () => nueva!.close() })
    expect(repo.incidencia).toBe('version-nueva')
    expect(incidencias).toContain('version-nueva')
    expect(await nueva!.table('terminos').count()).toBe(0)
  })

  it('el navegador cierra la conexión y otra pestaña la actualiza: la siguiente escritura no va a la estructura nueva', async () => {
    const nombre = nombreNuevo('close-v3')
    const repo = await abrir(nombre)
    const bd = conexion(nombre)
    ;(bd.backendDB() as unknown as { onclose: (ev: Event) => void }).onclose(new Event('close'))
    const nueva = crearBaseDatos(nombre, CON_V3)
    await nueva.open()
    abiertos.push({ cerrar: () => nueva.close() })
    await expect(repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })).rejects.toThrow(MENSAJE_VERSION_NUEVA)
    expect(repo.incidencia).toBe('version-nueva')
    expect(await nueva.table('terminos').count()).toBe(0)
  })

  it('si la conexión se reabre sola después de que otra ventana la actualizara, no escribe y pide recargar', async () => {
    const nombre = nombreNuevo('reapertura')
    const repo = await abrir(nombre)
    await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    // Lo que hacen Dexie y los reintentos cuando se pierde la conexión: cerrar con reapertura automática.
    conexion(nombre).close({ disableAutoOpen: false })
    const nueva = crearBaseDatos(nombre, CON_V3)
    await nueva.open()
    nueva.close()
    expect(await versionInstalada(nombre)).toBe(3)

    await expect(repo.guardar('terminos', null, { nombre: 'otro término ficticio', variantes: [] })).rejects.toThrow(MENSAJE_VERSION_NUEVA)
    expect(repo.incidencia).toBe('version-nueva')
    const comprobar = crearBaseDatos(nombre, CON_V3)
    await comprobar.open()
    const terminos = (await comprobar.table('terminos').toArray()) as Record<string, unknown>[]
    comprobar.close()
    expect(terminos.map((t) => [t['nombre'], t['migradoEnPrueba']])).toEqual([['término ficticio', true]])
  })

  it('si otra pestaña actualiza la app justo cuando termina de guardarse algo aquí, el aviso de versión nueva se queda', async () => {
    const nombre = nombreNuevo('version-al-terminar')
    const repo = await abrir(nombre)
    const bd = conexion(nombre)
    const original = bd.transaction.bind(bd) as (...a: unknown[]) => Promise<unknown>
    let nueva: Dexie | undefined
    vi.spyOn(bd, 'transaction').mockImplementationOnce(((...args: unknown[]) =>
      original(...args).then(async (r) => {
        // Ya guardado, y antes de que se entere quien lo pidió, otra pestaña abre una versión más nueva.
        const avisada = new Promise<void>((ok) => bd.on('versionchange', () => ok()))
        nueva = crearBaseDatos(nombre, CON_V3)
        void nueva.open()
        await avisada
        return r
      })) as never)
    await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    abiertos.push({ cerrar: () => nueva?.close() })
    expect(repo.incidencia).toBe('version-nueva')
    await expect(repo.guardar('terminos', null, { nombre: 'otro término ficticio', variantes: [] })).rejects.toThrow(MENSAJE_VERSION_NUEVA)
  })

  it('restaurar, deshacer o importar en una pestaña desfasada no toca las instantáneas', async () => {
    const nombre = nombreNuevo('desfasada')
    const repo = await abrir(nombre)
    await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    for (const t of ['uno', 'dos', 'tres']) await repo.importar(await copiaDeOtro(`término ${t}`), 'fusionar', `${t}.json`)
    const lista = await repo.instantaneas()
    const copia = await copiaDeOtro('término cuatro')
    const nueva = crearBaseDatos(nombre, CON_V3)
    await nueva.open()
    abiertos.push({ cerrar: () => nueva.close() })
    expect(repo.incidencia).toBe('version-nueva')
    await expect(repo.restaurarInstantanea(lista[2]!.id)).rejects.toThrow(MENSAJE_VERSION_NUEVA)
    await expect(repo.deshacerUltimaImportacion()).rejects.toThrow(MENSAJE_VERSION_NUEVA)
    await expect(repo.importar(copia, 'fusionar', 'cuatro.json')).rejects.toThrow(MENSAJE_VERSION_NUEVA)
    expect(await repo.instantaneas()).toEqual(lista)
  })
})

describe('cortes de conexión en la base de las instantáneas', () => {
  it('un corte se reintenta y la importación sale bien, sin pedir recargar', async () => {
    const nombre = nombreNuevo('inst-corte')
    const repo = await abrir(nombre)
    await conDatos(repo)
    await repo.instantaneas() // se abre la base de instantáneas
    const copia = await copiaDeOtro('uno')
    const bdInst = conexion(nombreBaseInstantaneas(nombre))
    const original = bdInst.transaction.bind(bdInst) as (...a: unknown[]) => unknown
    let fallos = 1
    const espia = vi.spyOn(bdInst, 'transaction').mockImplementation(((...args: unknown[]) =>
      fallos-- > 0 ? Promise.reject(corte()) : original(...args)) as never)
    const informe = await repo.importar(copia, 'reemplazar', 'uno.json')
    expect(informe.cambios).toBe(true)
    expect(espia.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(repo.incidencia).toBeNull()
    expect((await repo.ultimaImportacion())?.archivo).toBe('uno.json')
  })

  it('si no se puede abrir, ofrece «Recargar»; cuando el almacenamiento vuelve, funciona sin recargar', async () => {
    const nombre = nombreNuevo('inst-apertura')
    const copia = await copiaDeOtro('uno')
    const nombreInst = nombreBaseInstantaneas(nombre)
    const fabrica = indexedDB as IDBFactory
    const abrirOriginal = fabrica.open.bind(fabrica)
    let fallando = true
    vi.spyOn(fabrica, 'open').mockImplementation(((n: string, v?: number) => {
      if (n !== nombreInst || !fallando) return abrirOriginal(n, v)
      const req = {} as { onerror?: (ev: unknown) => void }
      setTimeout(() => req.onerror?.({ target: { error: corte() }, preventDefault() {}, stopPropagation() {} }), 1)
      return req as unknown as IDBOpenDBRequest
    }) as never)
    // La app se abre aunque la base de las instantáneas falle desde el principio.
    const repo = await abrir(nombre)
    await conDatos(repo)
    await expect(repo.instantaneas()).rejects.toThrow(/Recargar/)
    expect(repo.incidencia).toBe('conexion-perdida')

    fallando = false // el almacenamiento vuelve a funcionar
    expect(await repo.instantaneas()).toEqual([])
    const informe = await repo.importar(copia, 'reemplazar', 'uno.json')
    expect(informe.cambios).toBe(true)
    expect((await repo.ultimaImportacion())?.archivo).toBe('uno.json')
  })
})

/** `transaction` de esa conexión: las primeras `cortes` veces guarda de verdad y después «se corta la conexión». */
function cortarTrasGuardar(bd: Dexie, cortes: number) {
  const original = bd.transaction.bind(bd) as (...a: unknown[]) => unknown
  let quedan = cortes
  return vi.spyOn(bd, 'transaction').mockImplementation(((...args: unknown[]) =>
    Promise.resolve(original(...args)).then((r) => {
      if (quedan-- > 0) throw corte()
      return r
    })) as never)
}

describe('si la conexión se corta justo después de guardar', () => {
  it('la instantánea no se guarda dos veces (no ocupa el sitio de otra)', async () => {
    const nombre = nombreNuevo('corte-tras-instantanea')
    const repo = await abrir(nombre)
    await conDatos(repo)
    await repo.importar(await copiaDeOtro('uno'), 'fusionar', 'uno.json')
    await repo.importar(await copiaDeOtro('dos'), 'fusionar', 'dos.json')
    const antes = await repo.instantaneas()
    expect(antes).toHaveLength(2)

    const espia = cortarTrasGuardar(conexion(nombreBaseInstantaneas(nombre)), 1)
    await repo.importar(await copiaDeOtro('tres'), 'fusionar', 'tres.json')
    expect(espia.mock.calls.length).toBeGreaterThanOrEqual(2)
    const despues = await repo.instantaneas()
    // Una sola nueva: las dos de antes siguen y ninguna está repetida.
    expect(despues).toHaveLength(3)
    expect(despues.map((i) => i.detalle)).toEqual([
      'Antes de importar «tres.json» (Fusionar)',
      'Antes de importar «dos.json» (Fusionar)',
      'Antes de importar «uno.json» (Fusionar)',
    ])
    expect(repo.incidencia).toBeNull()
    expect((await repo.ultimaImportacion())?.instantanea).toBe(despues[0]!.id)
  })

  it('un cambio que sí se guardó no se toma por uno de otra pestaña: no da error y no se repite', async () => {
    const nombre = nombreNuevo('corte-tras-guardar')
    const repo = await abrir(nombre)
    await conDatos(repo, 'primero')
    const avisos: string[] = []
    repo.suscribir((origen) => avisos.push(origen))
    const espia = cortarTrasGuardar(conexion(nombre), 1)
    await conDatos(repo, 'segundo')
    expect(espia.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(repo.incidencia).toBeNull()
    expect(avisos).not.toContain('otra-pestana')
    const nombres = [...repo.estado.terminos.values()].map((t) => t.nombre).sort()
    expect(nombres).toEqual(['primero', 'segundo'])

    // Lo guardado está en la base (al reabrir) y se puede seguir guardando sin conflictos.
    await conDatos(repo, 'tercero')
    const otra = await abrir(nombre)
    expect([...otra.estado.terminos.values()].map((t) => t.nombre).sort()).toEqual(['primero', 'segundo', 'tercero'])
  })
})

describe('migraciones', () => {
  it('una migración que falla no deja instantáneas «migrar» ni desplaza la de antes de importar', async () => {
    const V3_ROTA: VersionBD[] = [
      ...VERSIONES_BD,
      {
        numero: 3,
        tablas: { ...VERSIONES_BD.at(-1)!.tablas, terminos: 'id, nombre' },
        migrar: () => Promise.reject(new Error('Fallo ficticio de la migración')),
      },
    ]
    const nombre = nombreNuevo('migrar-rota')
    const repo = await Repositorio.abrir(nombre)
    await conDatos(repo)
    await repo.importar(await copiaDeOtro('término de la copia'), 'reemplazar', 'copia-ficticia.json')
    const deImportar = (await repo.ultimaImportacion())!.instantanea
    repo.cerrar()

    const almacen = new AlmacenInstantaneas(nombreBaseInstantaneas(nombre))
    abiertos.push(almacen)
    for (let i = 0; i < 3; i++) await expect(abrirBaseDatos(almacen, nombre, V3_ROTA)).rejects.toThrow()
    expect(await versionInstalada(nombre)).toBe(2)
    expect((await almacen.listar()).map((x) => x.motivo)).toEqual(['importar'])
    expect(await almacen.existe(deImportar)).toBe(true)
  })

  it('dos pestañas migrando a la vez: una sola instantánea, con los datos tal como estaban antes de migrar', async () => {
    const nombre = nombreNuevo('dos-migran')
    const repo = await Repositorio.abrir(nombre)
    await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    repo.cerrar()
    const almacen = new AlmacenInstantaneas(nombreBaseInstantaneas(nombre))
    abiertos.push(almacen)

    // La pestaña B es más lenta: su segunda apertura sin versión (la de leer los datos) llega cuando A ya migró.
    const fabrica = indexedDB as IDBFactory
    const abrirOriginal = fabrica.open.bind(fabrica)
    let sinVersion = 0
    let liberar!: () => void
    const liberada = new Promise<void>((r) => (liberar = r))
    let llegaB!: () => void
    const bLlego = new Promise<void>((r) => (llegaB = r))
    vi.spyOn(fabrica, 'open').mockImplementation(((n: string, v?: number) => {
      if (n !== nombre || v !== undefined || ++sinVersion !== 2) return abrirOriginal(n, v)
      llegaB()
      const req: Record<string, unknown> = {}
      void liberada.then(() => {
        const real = abrirOriginal(n)
        for (const ev of ['success', 'error', 'blocked', 'upgradeneeded'] as const) {
          ;(real as unknown as Record<string, unknown>)[`on${ev}`] = (e: Event) => {
            req['result'] = real.result
            req['transaction'] = real.transaction
            req['error'] = real.error
            ;(req[`on${ev}`] as ((e: Event) => void) | undefined)?.(e)
          }
        }
      })
      return req as unknown as IDBOpenDBRequest
    }) as never)

    const pB = abrirBaseDatos(almacen, nombre, CON_V3) // B ve la versión 2 y se retrasa al leer los datos
    await bLlego
    const bdA = await abrirBaseDatos(almacen, nombre, CON_V3) // A guarda su instantánea y migra
    abiertos.push({ cerrar: () => bdA.close() })
    liberar()
    const bdB = await pB
    abiertos.push({ cerrar: () => bdB.close() })

    expect(await versionInstalada(nombre)).toBe(3)
    const lista = await almacen.listar()
    expect(lista.map((i) => i.motivo)).toEqual(['migrar'])
    const contenido = (await almacen.contenido(lista[0]!.id)) as { schemaVersion: number; datos: { terminos: Record<string, unknown>[] } }
    expect(contenido.schemaVersion).toBe(2)
    expect(contenido.datos.terminos[0]!['migradoEnPrueba']).toBeUndefined()
    expect((await leerCopiaObjeto(contenido)).ok).toBe(true)
  })
})

describe('dos pestañas guardando a la vez', () => {
  it('si otra pestaña guardó algo que esta aún no había leído, no se pisa: no se guarda nada y se ven los datos al día', async () => {
    const nombre = nombreNuevo('choque')
    const a = await abrir(nombre)
    const b = await abrir(nombre)
    const t = await a.guardar('terminos', null, { nombre: 'término ficticio', variantes: ['de la pestaña A'] })
    // B guarda antes de enterarse de lo de A (el aviso entre pestañas llega un poco después).
    const vistos: string[] = []
    b.suscribir((origen) => vistos.push(origen))
    await expect(b.guardar('terminos', null, { nombre: 'otro término ficticio', variantes: [] })).rejects.toThrow(MENSAJE_CAMBIO_AJENO)
    expect(b.estado.terminos.get(t.id)?.variantes).toEqual(['de la pestaña A'])
    expect([...b.estado.terminos.values()].map((x) => x.nombre)).toEqual(['término ficticio'])
    expect(vistos).toContain('otra-pestana')

    // Al volver a intentarlo, se guarda sin pisar lo de A.
    await b.guardar('terminos', null, { nombre: 'otro término ficticio', variantes: [] })
    // El aviso de B llega a A, que relee.
    await vi.waitFor(() => expect([...a.estado.terminos.values()].map((x) => x.nombre).sort()).toEqual(['otro término ficticio', 'término ficticio']))
    expect(a.estado.terminos.get(t.id)?.variantes).toEqual(['de la pestaña A'])
  })

  it('lo guardado en otra pestaña mientras se importa no se pierde: no se importa, y al reintentar «Deshacer» lo devuelve', async () => {
    const nombre = nombreNuevo('dos-pestanas')
    const a = await abrir(nombre)
    const b = await abrir(nombre)
    const { resultado } = await a.modificar((e) => guardarTerminoEn(e, null, { nombre: 'término', variantes: ['versión 1'] }))
    const t = { id: resultado }
    await vi.waitFor(() => expect(b.estado.terminos.get(t.id)?.variantes).toEqual(['versión 1'])) // el aviso de A llega a B
    const copia = await copiaDeOtro('copia')

    // La instantánea de A tarda (muchos datos, móvil lento); mientras, en B se guarda una edición.
    const guardarOriginal = AlmacenInstantaneas.prototype.guardar
    let unaVez = true
    vi.spyOn(AlmacenInstantaneas.prototype, 'guardar').mockImplementation(async function (this: AlmacenInstantaneas, ...args) {
      if (unaVez) {
        unaVez = false
        await b.guardar('terminos', t.id, { nombre: 'término', variantes: ['versión 2, de la otra pestaña'] })
      }
      return guardarOriginal.apply(this, args)
    })
    await expect(a.importar(copia, 'reemplazar', 'copia.json')).rejects.toThrow(MENSAJE_CAMBIO_AJENO)
    vi.restoreAllMocks()

    // No se importó nada, la instantánea que sobraba se quitó y A ya ve lo de la otra pestaña.
    expect(a.estado.terminos.get(t.id)?.variantes).toEqual(['versión 2, de la otra pestaña'])
    expect(await a.instantaneas()).toEqual([])
    expect(await a.ultimaImportacion()).toBeNull()

    // Al volver a intentarlo se importa, y «Deshacer» devuelve también lo de la otra pestaña.
    await a.importar(copia, 'reemplazar', 'copia.json')
    expect(a.estado.terminos.get(t.id)).toBeUndefined()
    await a.deshacerUltimaImportacion()
    expect(a.estado.terminos.get(t.id)?.variantes).toEqual(['versión 2, de la otra pestaña'])
  })
})

describe('recordatorio de copia y deshacer', () => {
  it('cambiar las listas de tipos (que van en la copia) cuenta como cambio; guardarlas iguales, no', async () => {
    const repo = await abrir()
    await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    await repo.anotarCopia(Date.now(), repo.ultimoCambio)
    const cambioAntes = repo.ajuste<number>(AJUSTE.ultimoCambio)!
    await esperar(5)
    const listas = { tiposAutor: ['Tipo Ficticio'], tiposDocumento: ['Documento Ficticio'] }
    await repo.guardarListas(listas)
    expect((await repo.exportar()).listas).toEqual(listas)
    const ultimoCambio = repo.ajuste<number>(AJUSTE.ultimoCambio)!
    expect(ultimoCambio).toBeGreaterThan(cambioAntes)
    expect(ultimoCambio).toBeGreaterThan(repo.ajuste<number>(AJUSTE.ultimaCopia)!)
    await esperar(5)
    await repo.guardarListas({ ...listas })
    expect(repo.ajuste<number>(AJUSTE.ultimoCambio)).toBe(ultimoCambio)
  })

  it('deshacer una importación después de seguir trabajando cuenta también lo que cambia', async () => {
    const repo = await abrir()
    const { terminoId, definicionId } = await conDatos(repo)
    await repo.importar(await copiaDeOtro('término de otra copia'), 'fusionar', 'otra.json')

    // Días después: la persona corrige la cita y añade «Mi nota».
    const d = repo.estado.definiciones.get(definicionId)!
    const { id: _id, creadoEn: _c, actualizadoEn: _a, existeEn: _e, borradoEn: _b, ...campos } = d
    const terminos = [{ id: terminoId, preferida: false }]
    await repo.guardar('definiciones', definicionId, { ...campos, terminos, cita: 'Cita inventada, corregida.', miNota: 'Nota ficticia.' })

    const ultima = (await repo.ultimaImportacion())!
    expect(repo.cambiosDespuesDe(ultima)).toBe(true)
    const informe = await repo.deshacerUltimaImportacion()
    expect(repo.estado.definiciones.get(definicionId)!.cita).toBe(d.cita)
    expect(repo.estado.definiciones.get(definicionId)!.miNota).toBe('')
    // Desaparece lo importado (término, autor, obra y definición) y cambia la definición corregida.
    expect(informe).toMatchObject({ anadidos: 0, borrados: 4, modificados: 1, avisos: [], cambios: true })
  })

  it('un cambio en el mismo milisegundo que la importación (o con el reloj atrasado) cuenta como posterior', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const copia = await copiaDeOtro('término de otra copia')
    const t = Date.now() + 60_000
    const reloj = vi.spyOn(Date, 'now').mockReturnValue(t)
    await repo.importar(copia, 'fusionar', 'otra.json')
    const ultima = (await repo.ultimaImportacion())!
    expect(repo.cambiosDespuesDe(ultima)).toBe(false)
    await repo.guardar('terminos', null, { nombre: 'término ficticio nuevo', variantes: [] })
    expect(repo.cambiosDespuesDe(ultima)).toBe(true)
    // Con el reloj atrasado, un cambio nuevo también cuenta como posterior.
    reloj.mockReturnValue(t - 3_600_000)
    const antes = repo.ajuste<number>(AJUSTE.ultimoCambio)!
    await repo.guardar('terminos', null, { nombre: 'otro término ficticio nuevo', variantes: [] })
    expect(repo.ajuste<number>(AJUSTE.ultimoCambio)).toBeGreaterThan(antes)
  })

  it('con cuatro definiciones (una borrada definitivamente y otra en la papelera), reemplazar y deshacer deja todo igual, también al reabrir', async () => {
    const nombre = nombreNuevo('exacto')
    const repo = await abrir(nombre)
    await cargarCuatroFuentes(repo)
    await repo.hacer(mandarAPapelera('definiciones', ID_FUENTES.defExhortacion))
    await repo.hacer(vaciarPapelera())
    await repo.hacer(mandarAPapelera('definiciones', ID_FUENTES.defTratado))
    await repo.guardarAjuste(AJUSTE.ultimaCopia, 123)
    const antes = await sinFecha(repo)
    const otro = await abrir()
    await otro.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    await repo.importar(await leida(await otro.exportar()), 'reemplazar', 'x.json')
    expect(await sinFecha(repo)).not.toEqual(antes)
    await repo.deshacerUltimaImportacion()
    expect(await sinFecha(repo)).toEqual(antes)
    repo.cerrar()
    const re = await abrir(nombre)
    expect(await sinFecha(re)).toEqual(antes)
  })
})
