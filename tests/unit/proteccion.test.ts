/**
 * Protección de los datos: recordatorio de copia, persist()/estimate(), errores del almacenamiento,
 * reconexión y aviso cuando otra pestaña actualiza la estructura. Todos los datos son ficticios.
 */
import Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { crearBaseDatos, VERSIONES_BD } from '../../src/datos/bd'
import { ErrorConexion, esConexionPerdida, esFaltaDeEspacio, MENSAJE_CONEXION_PERDIDA, MENSAJE_VERSION_NUEVA, mensajeDeError } from '../../src/datos/errores'
import { consultarProteccion, pedirPersistencia, suscribirProteccion, tamanoLegible } from '../../src/datos/proteccion'
import { CLAVE_POSPUESTO, guardarPospuesto, leerPospuesto, POSPONER, SIETE_DIAS, tocaRecordarCopia } from '../../src/datos/recordatorio'
import { AJUSTE, Repositorio, type Incidencia } from '../../src/datos/repositorio'

const DIA = 24 * 60 * 60 * 1000
const T0 = Date.UTC(2026, 5, 1)

describe('recordatorio de copia (cambios desde la última copia y 7 días)', () => {
  const caso = (d: Partial<Parameters<typeof tocaRecordarCopia>[0]>) =>
    tocaRecordarCopia({ ultimaCopia: null, ultimoCambio: null, ultimoCambioCopiado: null, primerCambio: null, pospuestoHasta: null, ahora: T0, ...d })

  it('sin datos no recuerda nada', () => {
    expect(caso({})).toBe(false)
  })

  it('con copia: solo si hay cambios después de ella y pasaron 7 días desde ella', () => {
    expect(caso({ ultimaCopia: T0 - 8 * DIA, ultimoCambio: T0 - 9 * DIA })).toBe(false)
    expect(caso({ ultimaCopia: T0 - 8 * DIA, ultimoCambio: T0 - 1 * DIA })).toBe(true)
    expect(caso({ ultimaCopia: T0 - 6 * DIA, ultimoCambio: T0 - 1 * DIA })).toBe(false)
    expect(caso({ ultimaCopia: T0 - SIETE_DIAS, ultimoCambio: T0 - 1 })).toBe(true)
  })

  it('sin ninguna copia: a los 7 días del primer cambio en este dispositivo', () => {
    expect(caso({ primerCambio: T0 - 6 * DIA, ultimoCambio: T0 - DIA })).toBe(false)
    expect(caso({ primerCambio: T0 - 7 * DIA, ultimoCambio: T0 - DIA })).toBe(true)
    // Datos de antes de que se anotara el primer cambio: cuenta el último.
    expect(caso({ ultimoCambio: T0 - 8 * DIA })).toBe(true)
  })

  it('«Ahora no» lo esconde 24 horas como mucho', () => {
    const base = { ultimaCopia: T0 - 10 * DIA, ultimoCambio: T0 - DIA }
    expect(caso({ ...base, pospuestoHasta: T0 + POSPONER })).toBe(false)
    expect(caso({ ...base, pospuestoHasta: T0 - 1 })).toBe(true)
    // Una fecha absurda (reloj adelantado) no lo esconde para siempre.
    expect(caso({ ...base, pospuestoHasta: T0 + 30 * DIA })).toBe(true)
  })

  it('una fecha de copia «en el futuro» (reloj adelantado) no lo esconde', () => {
    expect(caso({ ultimaCopia: T0 + 30 * DIA, ultimoCambio: T0 + 31 * DIA })).toBe(true)
    // La copia se anotó con el reloj adelantado; luego se corrigió la hora y se siguió trabajando sin copia.
    expect(caso({ ultimaCopia: T0 + 300 * DIA, ultimoCambio: T0 - DIA, primerCambio: T0 - 60 * DIA })).toBe(true)
    // «Ahora no» sigue funcionando en ese caso.
    expect(caso({ ultimaCopia: T0 + 300 * DIA, ultimoCambio: T0 - DIA, pospuestoHasta: T0 + POSPONER })).toBe(false)
  })

  it('«Ahora no» se recuerda en este navegador', () => {
    const datos = new Map<string, string>()
    const almacen = {
      getItem: (k: string) => datos.get(k) ?? null,
      setItem: (k: string, v: string) => void datos.set(k, v),
      removeItem: (k: string) => void datos.delete(k),
    }
    guardarPospuesto(T0, almacen)
    expect(datos.get(CLAVE_POSPUESTO)).toBe(String(T0))
    expect(leerPospuesto(almacen)).toBe(T0)
    guardarPospuesto(null, almacen)
    expect(leerPospuesto(almacen)).toBeNull()
  })
})

describe('persist() y estimate()', () => {
  it('cuenta lo que dice el navegador, sin inventar nada si no lo dice', async () => {
    expect(await consultarProteccion(null)).toEqual({ sePuedePedir: false, persistente: null, uso: null, cuota: null })
    const s = { persisted: async () => false, persist: async () => true, estimate: async () => ({ usage: 1500, quota: 2_000_000 }) }
    expect(await consultarProteccion(s)).toEqual({ sePuedePedir: true, persistente: false, uso: 1500, cuota: 2_000_000 })
    const roto = { persisted: async () => Promise.reject(new Error('x')), estimate: async () => Promise.reject(new Error('x')) }
    expect(await consultarProteccion(roto)).toEqual({ sePuedePedir: false, persistente: null, uso: null, cuota: null })
  })

  it('pide la protección solo si aún no la tiene, y avisa al terminar', async () => {
    const persist = vi.fn(async () => true)
    const avisos = vi.fn()
    const dejar = suscribirProteccion(avisos)
    expect(await pedirPersistencia({ persisted: async () => false, persist })).toBe(true)
    expect(persist).toHaveBeenCalledTimes(1)
    expect(await pedirPersistencia({ persisted: async () => true, persist })).toBe(true)
    expect(persist).toHaveBeenCalledTimes(1)
    expect(await pedirPersistencia(null)).toBeNull()
    expect(await pedirPersistencia({ persist: async () => Promise.reject(new Error('x')) })).toBeNull()
    expect(avisos).toHaveBeenCalledTimes(3)
    dejar()
  })

  it('escribe los tamaños de forma legible', () => {
    expect(tamanoLegible(0)).toBe('0 bytes')
    expect(tamanoLegible(850_000)).toBe('850 KB')
    expect(tamanoLegible(1_234_567)).toBe('1,2 MB')
    expect(tamanoLegible(3_000_000_000)).toBe('3 GB')
  })
})

describe('errores del almacenamiento', () => {
  const dexieEnvuelto = (name: string, message: string) => ({ name: 'AbortError', message: 'abortado', inner: { name, message } })

  it('distingue la falta de espacio de la conexión perdida', () => {
    expect(esFaltaDeEspacio(new DOMException('x', 'QuotaExceededError'))).toBe(true)
    expect(esFaltaDeEspacio(dexieEnvuelto('QuotaExceededError', 'x'))).toBe(true)
    expect(esConexionPerdida(dexieEnvuelto('QuotaExceededError', 'x'))).toBe(false)
    expect(esConexionPerdida({ name: 'UnknownError', message: 'Connection to Indexed Database server lost. Refresh the page to try again' })).toBe(true)
    expect(esConexionPerdida({ name: 'DatabaseClosedError', message: 'x' })).toBe(true)
    expect(esConexionPerdida({ name: 'InvalidStateError', message: 'The database connection is closing.' })).toBe(true)
    expect(esConexionPerdida({ name: 'ConstraintError', message: 'x' })).toBe(false)
    expect(esConexionPerdida({ name: 'InvalidStateError', message: 'otra cosa' })).toBe(false)
  })

  it('da mensajes claros', () => {
    // Sin hablar de lo escrito: este mensaje sale también donde no se escribe nada (la papelera, la copia…).
    expect(mensajeDeError(new DOMException('x', 'QuotaExceededError'))).toBe(
      'No queda espacio en este dispositivo para guardar. Libera espacio y vuelve a intentarlo.',
    )
    expect(mensajeDeError({ name: 'UnknownError', message: 'Connection to Indexed Database server lost.' })).toBe(MENSAJE_CONEXION_PERDIDA)
    expect(MENSAJE_CONEXION_PERDIDA).toContain('Recargar')
  })

  it('al pedir recargar, lo que se dice de lo escrito es verdad en cualquier pantalla', () => {
    // Estos avisos salen en todas las pantallas (Copias, Inicio…), y lo escrito solo se conserva en «Añadir
    // definición» y en las pantallas «Editar…»: no se habla de «el formulario».
    expect(MENSAJE_CONEXION_PERDIDA).toBe(
      'La app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar»: lo que estés escribiendo en «Añadir definición» o en una pantalla «Editar…» se conserva.',
    )
    expect(MENSAJE_VERSION_NUEVA).toBe(
      'La app se actualizó en otra pestaña o ventana. Recarga esta para seguir: lo que estés escribiendo en «Añadir definición» o en una pantalla «Editar…» se conserva.',
    )
  })
})

describe('reconexión y versión nueva en otra pestaña', () => {
  let abiertos: { cerrar(): void }[] = []
  afterEach(() => {
    vi.restoreAllMocks()
    for (const r of abiertos) r.cerrar()
    abiertos = []
  })

  async function abrir(nombre: string): Promise<{ repo: Repositorio; bd: Dexie; incidencias: (Incidencia | null)[] }> {
    const repo = await Repositorio.abrir(nombre)
    abiertos.push(repo)
    const bd = (Dexie as unknown as { connections: Dexie[] }).connections.find((d) => d.name === nombre)!
    const incidencias: (Incidencia | null)[] = []
    repo.suscribirIncidencias((i) => incidencias.push(i))
    return { repo, bd, incidencias }
  }

  /** Error como el de Safari en iPhone al volver del segundo plano. */
  const corte = () => Object.assign(new Error('Connection to Indexed Database server lost. Refresh the page to try again'), { name: 'UnknownError' })

  it('si la conexión se corta, la reabre, reintenta y guarda', async () => {
    const nombre = `corte-${Date.now()}`
    const { repo, bd, incidencias } = await abrir(nombre)
    const original = bd.transaction.bind(bd)
    let fallos = 1
    vi.spyOn(bd, 'transaction').mockImplementation(((...args: unknown[]) =>
      fallos-- > 0 ? Promise.reject(corte()) : (original as (...a: unknown[]) => unknown)(...args)) as typeof bd.transaction)
    const t = await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    expect(incidencias).toEqual([])
    repo.cerrar()
    const otra = await Repositorio.abrir(nombre)
    abiertos.push(otra)
    expect(otra.estado.terminos.get(t.id)?.nombre).toBe('término ficticio')
  })

  it('si no se recupera, no cambia nada, da el error con «Recargar» y avisa', async () => {
    const { repo, bd, incidencias } = await abrir(`corte-total-${Date.now()}`)
    vi.spyOn(bd, 'transaction').mockImplementation((() => Promise.reject(corte())) as unknown as typeof bd.transaction)
    const version = repo.version
    const error = await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ErrorConexion)
    expect((error as Error).message).toBe(MENSAJE_CONEXION_PERDIDA)
    expect(repo.version).toBe(version)
    expect(repo.estado.terminos.size).toBe(0)
    expect(incidencias).toEqual(['conexion-perdida'])
    expect(repo.incidencia).toBe('conexion-perdida')
  })

  it('si después la conexión vuelve sola, el aviso se quita en cuanto se guarda o se lee bien', async () => {
    const { repo, bd, incidencias } = await abrir(`corte-y-vuelve-${Date.now()}`)
    const cortar = () => vi.spyOn(bd, 'transaction').mockImplementation((() => Promise.reject(corte())) as unknown as typeof bd.transaction)
    cortar()
    await expect(repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })).rejects.toThrow(MENSAJE_CONEXION_PERDIDA)
    expect(repo.incidencia).toBe('conexion-perdida')
    vi.restoreAllMocks()
    await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    expect(repo.incidencia).toBeNull()
    expect(incidencias).toEqual(['conexion-perdida', null])

    cortar()
    await expect(repo.recargar()).rejects.toThrow(MENSAJE_CONEXION_PERDIDA)
    expect(repo.incidencia).toBe('conexion-perdida')
    vi.restoreAllMocks()
    await repo.recargar()
    expect(repo.incidencia).toBeNull()
    expect(incidencias).toEqual(['conexion-perdida', null, 'conexion-perdida', null])
  })

  it('otros errores no se reintentan', async () => {
    const { repo, bd } = await abrir(`otro-error-${Date.now()}`)
    const espia = vi
      .spyOn(bd, 'transaction')
      .mockImplementation((() => Promise.reject(new DOMException('Sin espacio', 'QuotaExceededError'))) as unknown as typeof bd.transaction)
    await expect(repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })).rejects.toThrow(/No queda espacio/)
    expect(espia).toHaveBeenCalledTimes(1)
  })

  it('si otra pestaña abre una versión más nueva de la estructura, esta deja de escribir y pide recargar', async () => {
    const nombre = `version-nueva-${Date.now()}`
    const { repo, incidencias } = await abrir(nombre)
    await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    // Otra pestaña con una versión 3 (ficticia): no queda bloqueada, porque esta cierra su conexión.
    const nueva = crearBaseDatos(nombre, [...VERSIONES_BD, { numero: 3, tablas: { ...VERSIONES_BD.at(-1)!.tablas, terminos: 'id, nombre' } }])
    await nueva.open()
    abiertos.push({ cerrar: () => nueva.close() })
    expect(incidencias).toEqual(['version-nueva'])
    await expect(repo.guardar('terminos', null, { nombre: 'otro término ficticio', variantes: [] })).rejects.toThrow(MENSAJE_VERSION_NUEVA)
    expect(await nueva.table('terminos').count()).toBe(1)
  })
})

describe('primer cambio', () => {
  it('se anota la primera vez que cambian los datos, y no se mueve después', async () => {
    const repo = await Repositorio.abrir(`primer-cambio-${Date.now()}`)
    expect(repo.ajuste(AJUSTE.primerCambio)).toBeUndefined()
    await repo.anotarCopia(T0, repo.ultimoCambio)
    expect(repo.ajuste(AJUSTE.primerCambio)).toBeUndefined()
    await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    const primero = repo.ajuste<number>(AJUSTE.primerCambio)
    expect(primero).toBeTypeOf('number')
    await new Promise((r) => setTimeout(r, 5))
    await repo.guardar('terminos', null, { nombre: 'otro término ficticio', variantes: [] })
    expect(repo.ajuste(AJUSTE.primerCambio)).toBe(primero)
    expect(repo.ajuste<number>(AJUSTE.ultimoCambio)!).toBeGreaterThan(primero!)
    repo.cerrar()
  })
})
