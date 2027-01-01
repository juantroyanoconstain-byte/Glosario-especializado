/**
 * Instantáneas «pendientes»: la de antes de importar o restaurar no cuenta ni se ve hasta que consta que la
 * operación se hizo. Así, una operación a medias (conexión perdida, sin espacio, otra pestaña que se abre o
 * actualiza la app) no se lleva por delante la instantánea que se quería usar. Todos los datos son ficticios.
 */
import type Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { abrirBaseDatos } from '../../src/datos/apertura'
import { crearBaseDatos, VERSIONES_BD, type VersionBD } from '../../src/datos/bd'
import { MENSAJE_VERSION_NUEVA } from '../../src/datos/errores'
import { AlmacenInstantaneas, nombreBaseInstantaneas, PLAZO_PENDIENTE, resumenDe, type Instantanea } from '../../src/datos/instantaneas'
import { Repositorio } from '../../src/datos/repositorio'
import { Aparato } from './ayudas'
import {
  abrir,
  anotarAbierto,
  conDatos,
  conexion,
  copiaDeOtro,
  corte,
  cortarTrasGuardar,
  DIA,
  escriturasFallan,
  esperar,
  limpiarTrasPrueba,
  nombreNuevo,
  nombres,
  sinEspacio,
  tresImportaciones,
} from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

const HORA = 60 * 60 * 1000

/** El resumen de una copia vacía: aquí da igual lo que diga. */
const SIN_NADA = resumenDe(new Aparato().calculo)

/** Anota el identificador de cada instantánea que se guarda (también las pendientes). */
function anotarInstantaneas(): string[] {
  const ids: string[] = []
  const guardarOriginal = AlmacenInstantaneas.prototype.guardar
  vi.spyOn(AlmacenInstantaneas.prototype, 'guardar').mockImplementation(async function (this: AlmacenInstantaneas, ...args) {
    const r = await guardarOriginal.apply(this, args)
    ids.push(r.id)
    return r
  })
  return ids
}

describe('instantáneas pendientes: una operación a medias no se lleva por delante la instantánea que se quería usar', () => {
  it('se pierde la conexión al restaurar la más antigua y se pulsa «Recargar»: sigue ahí y se puede volver a intentar', async () => {
    const nombre = nombreNuevo('recargar')
    const { repo, lista, masAntigua } = await tresImportaciones(nombre)
    // iPhone: la conexión con la base principal se pierde y no se recupera reintentando.
    escriturasFallan(nombre, corte)
    await expect(repo.restaurarInstantanea(masAntigua.id)).rejects.toThrow(/Recargar/)
    expect(repo.incidencia).toBe('conexion-perdida')
    vi.restoreAllMocks()
    expect(nombres(repo)).toEqual(['término tres ficticio']) // no se restauró nada

    // «Recargar»: la app se abre de nuevo. Las 3 siguen (la de antes de restaurar, pendiente, ni cuenta ni se ve).
    repo.cerrar()
    const otra = await abrir(nombre)
    expect((await otra.instantaneas()).map((i) => i.id)).toEqual(lista.map((i) => i.id))
    await otra.restaurarInstantanea(masAntigua.id)
    expect(nombres(otra)).toEqual(['término original ficticio'])
    expect((await otra.instantaneas())[0]).toMatchObject({ motivo: 'restaurar' })
  })

  it('si la conexión se cortó justo después de guardar la restauración, al recargar consta como hecha', async () => {
    const nombre = nombreNuevo('hecha-sin-saberlo')
    const { repo, masAntigua } = await tresImportaciones(nombre)
    // Cada intento llega a guardarse (el primero de verdad; los demás ven que ya está), pero la respuesta se pierde.
    cortarTrasGuardar(conexion(nombre), 3)
    await expect(repo.restaurarInstantanea(masAntigua.id)).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()
    repo.cerrar()
    const otra = await abrir(nombre)
    expect(nombres(otra)).toEqual(['término original ficticio'])
    // La instantánea de antes de restaurar cuenta (y se ve): se puede volver a lo de antes.
    const lista = await otra.instantaneas()
    expect(lista.map((i) => i.detalle)).toEqual([
      'Antes de restaurar una instantánea',
      'Antes de importar «tres.json» (Reemplazar)',
      'Antes de importar «dos.json» (Reemplazar)',
    ])
    await otra.restaurarInstantanea(lista[0]!.id)
    expect(nombres(otra)).toEqual(['término tres ficticio'])
  })

  it('si restaurar la más antigua falla mientras otra pestaña se abre (y poda), esa instantánea no desaparece', async () => {
    const nombre = nombreNuevo('podar-ajeno')
    const { repo, lista, masAntigua } = await tresImportaciones(nombre)
    escriturasFallan(nombre, sinEspacio)
    // Mientras se restaura (ya guardada la instantánea nueva), se abre la app en otra pestaña.
    const guardarOriginal = AlmacenInstantaneas.prototype.guardar
    vi.spyOn(AlmacenInstantaneas.prototype, 'guardar').mockImplementation(async function (this: AlmacenInstantaneas, ...args) {
      const nueva = await guardarOriginal.apply(this, args)
      await abrir(nombre)
      return nueva
    })
    await expect(repo.restaurarInstantanea(masAntigua.id)).rejects.toThrow(/No queda espacio/)
    vi.restoreAllMocks()
    // No se restauró nada: siguen las mismas 3 (la nueva se descartó) y se puede volver a intentar.
    expect((await repo.instantaneas()).map((i) => i.id)).toEqual(lista.map((i) => i.id))
    const almacen = new AlmacenInstantaneas(nombreBaseInstantaneas(nombre))
    anotarAbierto(almacen)
    expect(await almacen.listar()).toHaveLength(3)
    await repo.restaurarInstantanea(masAntigua.id)
    expect(nombres(repo)).toEqual(['término original ficticio'])
  })

  it('al poner orden (pendientes sin revisión, de versiones anteriores): la que consta como hecha cuenta; la que no, se borra pasada una hora; la reciente se deja', async () => {
    const almacen = new AlmacenInstantaneas(nombreNuevo('almacen'))
    anotarAbierto(almacen)
    const T = 100 * PLAZO_PENDIENTE
    const [c1, c2, c3] = [
      await almacen.guardar('importar', 'confirmada 1', { n: 1 }, SIN_NADA, T),
      await almacen.guardar('importar', 'confirmada 2', { n: 2 }, SIN_NADA, T + 1),
      await almacen.guardar('importar', 'confirmada 3', { n: 3 }, SIN_NADA, T + 2),
    ]
    const vieja = await almacen.guardar('importar', 'pendiente que no se hizo', { n: 4 }, SIN_NADA, T + 3, { pendiente: true })
    const hecha = await almacen.guardar('restaurar', 'pendiente que sí se hizo', { n: 5 }, SIN_NADA, T + 4, { pendiente: true })
    const reciente = await almacen.guardar('importar', 'pendiente en curso en otra pestaña', { n: 6 }, SIN_NADA, T + PLAZO_PENDIENTE, { pendiente: true })
    // Las pendientes no salen (salvo la que consta como hecha) ni cuentan para el máximo.
    expect((await almacen.listar()).map((i) => i.detalle)).toEqual(['confirmada 3', 'confirmada 2', 'confirmada 1'])
    expect((await almacen.listar([hecha.id])).map((i) => i.detalle)).toEqual(['pendiente que sí se hizo', 'confirmada 3', 'confirmada 2', 'confirmada 1'])

    await almacen.podar([hecha.id], { ahora: T + PLAZO_PENDIENTE + 10 })
    expect((await almacen.listar()).map((i) => i.detalle)).toEqual(['pendiente que sí se hizo', 'confirmada 3', 'confirmada 2'])
    expect(await almacen.existe(c1.id)).toBe(false) // sobraba (quedan las 3 más recientes que cuentan)
    expect(await almacen.existe(vieja.id)).toBe(false) // pendiente de hace más de una hora y no consta
    expect(await almacen.existe(reciente.id)).toBe(true) // puede ser de una operación aún en curso
    expect(await almacen.contenido(reciente.id)).toEqual({ n: 6 })
    expect(await almacen.contenido(c2.id)).toEqual({ n: 2 })
    expect(await almacen.contenido(c3.id)).toEqual({ n: 3 })
    expect(await almacen.contenido(hecha.id)).toEqual({ n: 5 })
  })

  it('dos pestañas que arrancan a la vez la versión nueva: una sola instantánea «migrar», y no desplazan las de antes', async () => {
    const CON_V3: VersionBD[] = [...VERSIONES_BD, { numero: 3, tablas: { ...VERSIONES_BD.at(-1)!.tablas, terminos: 'id, nombre' } }]
    const nombre = nombreNuevo('dos-arrancan')
    const repo = await Repositorio.abrir(nombre)
    await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    for (const n of ['uno', 'dos']) await repo.importar(await copiaDeOtro(`término ${n}`), 'fusionar', `${n}.json`)
    repo.cerrar()
    const almacenA = new AlmacenInstantaneas(nombreBaseInstantaneas(nombre))
    const almacenB = new AlmacenInstantaneas(nombreBaseInstantaneas(nombre))
    anotarAbierto(almacenA)
    anotarAbierto(almacenB)
    // P. ej., el navegador restaura dos pestañas de la app al arrancar, justo después de una actualización.
    const [a, b] = await Promise.all([abrirBaseDatos(almacenA, nombre, CON_V3), abrirBaseDatos(almacenB, nombre, CON_V3)])
    anotarAbierto({ cerrar: () => a.close() })
    anotarAbierto({ cerrar: () => b.close() })
    await almacenA.podar()
    const lista = await almacenA.listar()
    expect(lista.filter((i) => i.motivo === 'migrar')).toHaveLength(1)
    expect(lista.map((i) => i.detalle)).toEqual([
      'Antes de actualizar la estructura de los datos (de la versión 2 a la 3)',
      'Antes de importar «dos.json» (Fusionar)',
      'Antes de importar «uno.json» (Fusionar)',
    ])
  })

  it('si otra pestaña actualiza la app mientras se guarda la instantánea de importar, no se importa y la instantánea no se queda', async () => {
    const CON_V3: VersionBD[] = [...VERSIONES_BD, { numero: 3, tablas: { ...VERSIONES_BD.at(-1)!.tablas, terminos: 'id, nombre' } }]
    const nombre = nombreNuevo('actualiza-mientras')
    const repo = await abrir(nombre)
    await conDatos(repo)
    const copia = await copiaDeOtro('de la copia')
    const guardarOriginal = AlmacenInstantaneas.prototype.guardar
    let nueva: Dexie | undefined
    let guardada = ''
    vi.spyOn(AlmacenInstantaneas.prototype, 'guardar').mockImplementation(async function (this: AlmacenInstantaneas, ...args) {
      const r = await guardarOriginal.apply(this, args)
      guardada = r.id
      nueva = crearBaseDatos(nombre, CON_V3)
      await nueva.open() // la otra pestaña (versión nueva de la app) migra justo ahora
      return r
    })
    await expect(repo.importar(copia, 'reemplazar', 'copia.json')).rejects.toThrow(MENSAJE_VERSION_NUEVA)
    vi.restoreAllMocks()
    anotarAbierto({ cerrar: () => nueva!.close() })
    expect(await nueva!.table('terminos').count()).toBe(1) // no se importó nada
    const almacen = new AlmacenInstantaneas(nombreBaseInstantaneas(nombre))
    anotarAbierto(almacen)
    expect(guardada).not.toBe('')
    expect(await almacen.existe(guardada)).toBe(false) // ni siquiera pendiente: no se llegó a intentar
  })
})

describe('una pendiente se queda mientras su operación pueda hacerse, pase el tiempo que pase', () => {
  it('al poner orden se mira la revisión que leyó su operación: se deja mientras la base siga en ella y se borra en cuanto pasa', async () => {
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreNuevo('por-revision')))
    const T = 100 * PLAZO_PENDIENTE
    // La base principal va por la revisión 5.
    const enCurso = await almacen.guardar('importar', 'su operación leyó la 5', { n: 1 }, SIN_NADA, T, { pendiente: true, revisionBase: 5 })
    const imposible = await almacen.guardar('importar', 'su operación leyó la 3', { n: 2 }, SIN_NADA, T + 1, { pendiente: true, revisionBase: 3 })
    const hecha = await almacen.guardar('restaurar', 'consta como hecha', { n: 3 }, SIN_NADA, T + 2, { pendiente: true, revisionBase: 4 })
    const antigua = await almacen.guardar('importar', 'sin revisión (versión anterior)', { n: 4 }, SIN_NADA, T + 3, { pendiente: true })

    // Un mes después (la pestaña que importaba se quedó suspendida), con la base aún en la revisión 5.
    await almacen.podar([hecha.id], { revisionActual: 5, ahora: T + 30 * DIA })
    expect(await almacen.contenido(enCurso.id)).toEqual({ n: 1 }) // su operación aún puede hacerse
    expect(await almacen.existe(imposible.id)).toBe(false) // la base ya pasó de la revisión que leyó
    expect(await almacen.existe(antigua.id)).toBe(false) // sin revisión: pasada una hora
    expect((await almacen.listar()).map((i) => i.detalle)).toEqual(['consta como hecha']) // ya cuenta del todo

    // Una reciente: si la base ya pasó de la revisión que leyó, se borra aunque sea de hace un instante.
    const T2 = T + 30 * DIA
    const desdeCero = await almacen.guardar('importar', 'su operación leyó la base vacía', { n: 5 }, SIN_NADA, T2, { pendiente: true, revisionBase: 0 })
    const antiguaReciente = await almacen.guardar('importar', 'sin revisión, reciente', { n: 6 }, SIN_NADA, T2 + 1, { pendiente: true })
    await almacen.podar([], { revisionActual: 0, ahora: T2 + 2 })
    expect(await almacen.existe(desdeCero.id)).toBe(true)
    await almacen.podar([], { revisionActual: 6, ahora: T2 + 3 })
    expect(await almacen.existe(desdeCero.id)).toBe(false)
    expect(await almacen.existe(enCurso.id)).toBe(false)
    expect(await almacen.existe(antiguaReciente.id)).toBe(true) // sin revisión: hasta que pase una hora
    expect(await almacen.existe(hecha.id)).toBe(true)
  })

  it('la que esperaba y se va a usar ahora se renueva: aguanta como si se acabara de guardar y, al contar, es la última; la que ya cuenta no se toca', async () => {
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreNuevo('renovar')))
    const T = 100 * PLAZO_PENDIENTE
    const { id } = await almacen.guardar('vaciar', 'la que esperaba', { n: 0 }, SIN_NADA, T, { pendiente: true, revisionBase: 5 })
    for (const n of [1, 2, 3]) await almacen.guardar('importar', `después ${n}`, { n }, SIN_NADA, T + n)
    expect(await almacen.renovar(id, 9)).toMatchObject({ id, pendiente: true, revisionBase: 9 })
    await almacen.podar([], { revisionActual: 9 })
    expect(await almacen.contenido(id)).toEqual({ n: 0 })
    await almacen.podar([id], { revisionActual: 10 })
    const lista = await almacen.listar()
    expect(lista.map((i) => i.detalle)).toEqual(['la que esperaba', 'después 3', 'después 2'])

    expect(await almacen.renovar(id, 11)).toBeNull()
    expect(await almacen.renovar('una que no está', 11)).toBeNull()
    expect(await almacen.listar()).toEqual(lista)
  })

  it('«migrar»: con los mismos datos y el mismo detalle se reutiliza la que ya hay; si cambia algo, se guarda otra', async () => {
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreNuevo('migrar-repetida')))
    const copia = (termino: string, listas: unknown = null) => ({ schemaVersion: 1, listas, datos: { terminos: [{ id: 't1', nombre: termino }] } })
    const detalle = 'Antes de actualizar la estructura de los datos (de la versión 1 a la 2)'
    const otroMotivo = await almacen.guardar('importar', detalle, copia('término ficticio'), SIN_NADA)
    const a = await almacen.guardar('migrar', detalle, copia('término ficticio'), SIN_NADA)
    expect((await almacen.guardar('migrar', detalle, copia('término ficticio'), SIN_NADA)).id).toBe(a.id)
    const otrosDatos = await almacen.guardar('migrar', detalle, copia('otro término ficticio'), SIN_NADA)
    const otrasListas = await almacen.guardar('migrar', detalle, copia('término ficticio', { tiposAutor: ['tipo ficticio'] }), SIN_NADA)
    const otroDetalle = await almacen.guardar('migrar', 'Antes de actualizar la estructura de los datos (de la versión 2 a la 3)', copia('término ficticio'), SIN_NADA)
    const ids = [a.id, otrosDatos.id, otrasListas.id, otroDetalle.id, otroMotivo.id]
    expect(new Set(ids).size).toBe(5)
    expect(await almacen.contenido(otrosDatos.id)).toEqual(copia('otro término ficticio'))
    expect(await almacen.contenido(a.id)).toEqual(copia('término ficticio'))
  })

  it('una pestaña suspendida justo después de guardar la instantánea: aunque pasen horas y se abra la app en otra, sigue y la importación se puede deshacer', async () => {
    const nombre = nombreNuevo('suspendida')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término de antes')
    const copia = await copiaDeOtro('término de la copia')
    const guardarOriginal = AlmacenInstantaneas.prototype.guardar
    let otra: Repositorio | undefined
    vi.spyOn(AlmacenInstantaneas.prototype, 'guardar').mockImplementation(async function (this: AlmacenInstantaneas, ...args) {
      const r = await guardarOriginal.apply(this, args)
      // El sistema suspende la pestaña (p. ej., en iPhone, al pasar a otra app) y vuelve 3 horas después.
      // Mientras tanto se abre la app en otra pestaña, que pone en orden las instantáneas.
      vi.spyOn(Date, 'now').mockReturnValue(r.creadaEn + 3 * HORA)
      otra = await abrir(nombre)
      return r
    })
    await repo.importar(copia, 'reemplazar', 'copia.json')
    vi.restoreAllMocks()
    expect(otra).toBeDefined()
    expect(nombres(repo)).toEqual(['término de la copia'])
    expect(await repo.ultimaImportacion()).toMatchObject({ archivo: 'copia.json' })
    expect((await repo.instantaneas()).map((i) => i.detalle)).toEqual(['Antes de importar «copia.json» (Reemplazar)'])
    await repo.deshacerUltimaImportacion()
    expect(nombres(repo)).toEqual(['término de antes'])
  })

  it('se pierde la conexión al importar y la pestaña se suspende: al volver horas después (ya abierta la app en otra), el reintento la importa y se puede deshacer', async () => {
    const nombre = nombreNuevo('suspendida-reintento')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término de antes')
    const copia = await copiaDeOtro('término de la copia')
    const bd = conexion(nombre)
    const original = bd.transaction.bind(bd) as (...a: unknown[]) => unknown
    let primera = true
    vi.spyOn(bd, 'transaction').mockImplementation((async (...args: unknown[]) => {
      if (args[0] !== 'rw' || !primera) return original(...args)
      primera = false
      // La conexión se pierde antes de guardar nada; la pestaña vuelve 3 horas después, ya abierta la app en otra.
      vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3 * HORA)
      await abrir(nombre)
      throw corte()
    }) as never)
    await repo.importar(copia, 'reemplazar', 'copia.json')
    vi.restoreAllMocks()
    expect(primera).toBe(false)
    expect(nombres(repo)).toEqual(['término de la copia'])
    expect(await repo.ultimaImportacion()).toMatchObject({ archivo: 'copia.json' })
    await repo.deshacerUltimaImportacion()
    expect(nombres(repo)).toEqual(['término de antes'])
  })

  it('la de una importación que no se sabe si se hizo: se queda (sin verse) mientras pueda hacerse, y se borra en cuanto se guarda otra cosa', async () => {
    const nombre = nombreNuevo('en-duda')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término de antes')
    const copia = await copiaDeOtro('término de la copia')
    const ids = anotarInstantaneas()
    escriturasFallan(nombre, corte)
    await expect(repo.importar(copia, 'reemplazar', 'copia.json')).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()
    expect(ids).toHaveLength(1)
    repo.cerrar() // «Recargar»
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(nombre)))

    const tras = await abrir(nombre)
    expect(nombres(tras)).toEqual(['término de antes']) // no se importó
    expect(await tras.instantaneas()).toEqual([]) // no se ve...
    expect(await almacen.existe(ids[0]!)).toBe(true) // ...pero sigue: nadie ha guardado nada desde entonces

    await tras.guardar('terminos', null, { nombre: 'término nuevo ficticio', variantes: [] })
    await abrir(nombre)
    expect(await almacen.existe(ids[0]!)).toBe(false) // ya no puede hacerse: la base cambió
  })

  it('…y si lo siguiente que se guarda es otra importación, la que estaba en duda se borra al poner orden tras ella', async () => {
    const nombre = nombreNuevo('en-duda-importar')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término de antes')
    const [copia, otraCopia] = [await copiaDeOtro('término de la copia'), await copiaDeOtro('término de otra copia')]
    const ids = anotarInstantaneas()
    escriturasFallan(nombre, corte)
    await expect(repo.importar(copia, 'reemplazar', 'copia.json')).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()
    repo.cerrar() // «Recargar»
    const tras = await abrir(nombre)
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(nombre)))
    expect(await almacen.existe(ids[0]!)).toBe(true)

    const ids2 = anotarInstantaneas()
    await tras.importar(otraCopia, 'reemplazar', 'otra.json')
    expect(await almacen.existe(ids[0]!)).toBe(false)
    expect((await tras.instantaneas()).map((i) => i.id)).toEqual(ids2)
    expect(nombres(tras)).toEqual(['término de otra copia'])
  })

  it('si poner orden falla tras importar, la instantánea ya se ve; y al volver a abrir horas después siguen las dos', async () => {
    const nombre = nombreNuevo('podar-falla')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término de antes')
    const [uno, dos] = [await copiaDeOtro('término uno'), await copiaDeOtro('término dos')]
    vi.spyOn(AlmacenInstantaneas.prototype, 'podar').mockRejectedValue(new Error('fallo ficticio al poner orden'))
    await repo.importar(uno, 'reemplazar', 'uno.json')
    expect((await repo.instantaneas()).map((i) => i.detalle)).toEqual(['Antes de importar «uno.json» (Reemplazar)'])
    await repo.importar(dos, 'reemplazar', 'dos.json')
    const esperadas = ['Antes de importar «dos.json» (Reemplazar)', 'Antes de importar «uno.json» (Reemplazar)']
    expect((await repo.instantaneas()).map((i) => i.detalle)).toEqual(esperadas)
    vi.restoreAllMocks()
    repo.cerrar()

    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2 * HORA)
    const otra = await abrir(nombre)
    expect((await otra.instantaneas()).map((i) => i.detalle)).toEqual(esperadas)
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(nombre)))
    expect((await almacen.listar()).map((i) => i.detalle)).toEqual(esperadas) // ya cuentan del todo
    await otra.deshacerUltimaImportacion()
    expect(nombres(otra)).toEqual(['término uno'])
  })
})

describe('lo que se enseña de las instantáneas al terminar una operación, aquí y en otra pestaña', () => {
  it.each<[string, (repo: Repositorio, masAntigua: Instantanea) => Promise<unknown>]>([
    ['importar', async (repo) => repo.importar(await copiaDeOtro('término cuatro ficticio'), 'reemplazar', 'cuatro.json')],
    ['deshacer la última importación', (repo) => repo.deshacerUltimaImportacion()],
    ['restaurar una instantánea', (repo, masAntigua) => repo.restaurarInstantanea(masAntigua.id)],
  ])('al %s, quien se entera ve tres, y las tres se pueden restaurar', async (_que, hacer) => {
    const nombre = nombreNuevo('tres-y-no-cuatro')
    const { repo, masAntigua } = await tresImportaciones(nombre)
    const otra = await abrir(nombre)
    // Quitar la que sobra tarda un poco, como en un teléfono con muchos datos.
    const podar = AlmacenInstantaneas.prototype.podar
    vi.spyOn(AlmacenInstantaneas.prototype, 'podar').mockImplementation(async function (this: AlmacenInstantaneas, ...args) {
      await esperar(40)
      return podar.apply(this, args)
    })
    // Lo que pinta cada pestaña en cuanto se le avisa de que algo ha cambiado.
    const pintadas: Promise<Instantanea[]>[] = []
    const enterada = new Promise<void>((resolver) => {
      repo.suscribir(() => void pintadas.push(repo.instantaneas()))
      otra.suscribir(() => {
        pintadas.push(otra.instantaneas())
        resolver()
      })
    })
    await hacer(repo, masAntigua)
    await enterada

    expect(pintadas.length).toBeGreaterThanOrEqual(2)
    const guardadas = (await repo.instantaneas()).map((i) => i.id)
    for (const lista of await Promise.all(pintadas)) expect(lista.map((i) => i.id)).toEqual(guardadas)
    expect(guardadas).toHaveLength(3)
    expect(guardadas).not.toContain(masAntigua.id)
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(nombre)))
    for (const id of guardadas) expect(await almacen.contenido(id), 'su contenido sigue ahí').toBeDefined()
  })
})
