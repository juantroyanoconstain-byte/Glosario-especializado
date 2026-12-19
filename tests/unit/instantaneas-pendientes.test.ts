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
import { AlmacenInstantaneas, nombreBaseInstantaneas, PLAZO_PENDIENTE } from '../../src/datos/instantaneas'
import { Repositorio } from '../../src/datos/repositorio'
import {
  abrir,
  anotarAbierto,
  conDatos,
  conexion,
  copiaDeOtro,
  corte,
  cortarTrasGuardar,
  escriturasFallan,
  limpiarTrasPrueba,
  nombreNuevo,
  nombres,
  sinEspacio,
  tresImportaciones,
} from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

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

  it('al poner orden: la pendiente que consta como hecha cuenta; la que no, se borra pasada una hora; la reciente se deja', async () => {
    const almacen = new AlmacenInstantaneas(nombreNuevo('almacen'))
    anotarAbierto(almacen)
    const T = 100 * PLAZO_PENDIENTE
    const [c1, c2, c3] = [
      await almacen.guardar('importar', 'confirmada 1', { n: 1 }, T),
      await almacen.guardar('importar', 'confirmada 2', { n: 2 }, T + 1),
      await almacen.guardar('importar', 'confirmada 3', { n: 3 }, T + 2),
    ]
    const vieja = await almacen.guardar('importar', 'pendiente que no se hizo', { n: 4 }, T + 3, { pendiente: true })
    const hecha = await almacen.guardar('restaurar', 'pendiente que sí se hizo', { n: 5 }, T + 4, { pendiente: true })
    const reciente = await almacen.guardar('importar', 'pendiente en curso en otra pestaña', { n: 6 }, T + PLAZO_PENDIENTE, { pendiente: true })
    // Las pendientes no salen (salvo la que consta como hecha) ni cuentan para el máximo.
    expect((await almacen.listar()).map((i) => i.detalle)).toEqual(['confirmada 3', 'confirmada 2', 'confirmada 1'])
    expect((await almacen.listar([hecha.id])).map((i) => i.detalle)).toEqual(['pendiente que sí se hizo', 'confirmada 3', 'confirmada 2', 'confirmada 1'])

    await almacen.podar([hecha.id], T + PLAZO_PENDIENTE + 10)
    expect((await almacen.listar()).map((i) => i.detalle)).toEqual(['pendiente que sí se hizo', 'confirmada 3', 'confirmada 2'])
    expect(await almacen.existe(c1.id)).toBe(false) // sobraba (quedan las 3 más recientes que cuentan)
    expect(await almacen.existe(vieja.id)).toBe(false) // pendiente de hace más de una hora y no consta
    expect(await almacen.existe(reciente.id)).toBe(true) // puede ser de una operación aún en curso
    expect(await almacen.contenido(reciente.id)).toEqual({ n: 6 })
    expect([c2.id, c3.id].every((id) => id)).toBe(true)
  })

  it('dos pestañas que arrancan a la vez la versión nueva: una sola instantánea «migrar», y no desplazan las de antes', async () => {
    const CON_V2: VersionBD[] = [...VERSIONES_BD, { numero: 2, tablas: { ...VERSIONES_BD[0]!.tablas, terminos: 'id, nombre' } }]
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
    const [a, b] = await Promise.all([abrirBaseDatos(almacenA, nombre, CON_V2), abrirBaseDatos(almacenB, nombre, CON_V2)])
    anotarAbierto({ cerrar: () => a.close() })
    anotarAbierto({ cerrar: () => b.close() })
    await almacenA.podar()
    const lista = await almacenA.listar()
    expect(lista.filter((i) => i.motivo === 'migrar')).toHaveLength(1)
    expect(lista.map((i) => i.detalle)).toEqual([
      'Antes de actualizar la estructura de los datos (de la versión 1 a la 2)',
      'Antes de importar «dos.json» (Fusionar)',
      'Antes de importar «uno.json» (Fusionar)',
    ])
  })

  it('si otra pestaña actualiza la app mientras se guarda la instantánea de importar, no se importa y la instantánea no se queda', async () => {
    const CON_V2: VersionBD[] = [...VERSIONES_BD, { numero: 2, tablas: { ...VERSIONES_BD[0]!.tablas, terminos: 'id, nombre' } }]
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
      nueva = crearBaseDatos(nombre, CON_V2)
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
