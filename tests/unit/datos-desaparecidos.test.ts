/**
 * El navegador borra los datos con la app abierta (p. ej., «Borrar datos del sitio»): la pestaña no sustituye lo
 * que tiene en memoria por una base vacía ni escribe en ella; avisa de descargar una copia. Todos los datos son
 * ficticios.
 */
import Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { crearBaseDatos, VERSIONES_BD, type VersionBD } from '../../src/datos/bd'
import { MENSAJE_CAMBIO_AJENO, MENSAJE_DATOS_DESAPARECIDOS, MENSAJE_VERSION_NUEVA } from '../../src/datos/errores'
import { mandarAPapelera, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { AJUSTE, type Incidencia, type Repositorio } from '../../src/datos/repositorio'
import {
  abrir,
  anotarAbierto,
  borrarBase,
  cierreForzado,
  conDatos,
  conexion,
  copiaDeOtro,
  corte,
  escriturasFallan,
  limpiarTrasPrueba,
  nombreNuevo,
  nombres,
  sinEspacio,
} from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

/** La base tal como la dejaba la 1.0.0. */
const CON_V1: VersionBD[] = VERSIONES_BD.slice(0, 1)
/** Una versión más nueva (ficticia, solo para las pruebas) de la estructura de los datos. */
const CON_V3: VersionBD[] = [...VERSIONES_BD, { numero: 3, tablas: { ...VERSIONES_BD.at(-1)!.tablas, terminos: 'id, nombre' } }]

describe('el navegador borra los datos con la app abierta', () => {
  it('el siguiente guardado no tira lo que hay en memoria ni culpa a otra pestaña: avisa de descargar una copia', async () => {
    const nombre = nombreNuevo('borrada')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término que solo queda en memoria')
    const incidencias: (Incidencia | null)[] = []
    repo.suscribirIncidencias((i) => incidencias.push(i))
    // «Borrar datos del sitio» con la app abierta: cierre forzado de la conexión y la base desaparece.
    cierreForzado(nombre)
    await borrarBase(nombre)

    await expect(repo.guardar('terminos', null, { nombre: 'término nuevo', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect(incidencias).toEqual(['datos-desaparecidos'])
    // Lo que hay en memoria sigue entero y se puede descargar.
    expect((await repo.exportar()).datos.definiciones).toHaveLength(1)
    expect(nombres(repo)).toEqual(['término que solo queda en memoria'])
    // No se escribe nada más en la base nueva (hasta recargar).
    await expect(repo.importar(await copiaDeOtro('de otra copia'), 'fusionar', 'x.json')).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect((await repo.exportar()).datos.definiciones).toHaveLength(1)
  })

  it('si otra pestaña empieza de cero en la base nueva, esta no sustituye lo que tiene por lo de esa base', async () => {
    const nombre = nombreNuevo('base-nueva')
    const vieja = await abrir(nombre)
    await conDatos(vieja, 'término de la base de antes')
    cierreForzado(nombre)
    await borrarBase(nombre)
    // Se abre la app en otra pestaña (vacía) y se guarda algo: el aviso llega a la pestaña de antes, que relee.
    const nueva = await abrir(nombre)
    await nueva.guardar('terminos', null, { nombre: 'término de la base nueva', variantes: [] })
    await expect(vieja.recargar('otra-pestana')).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect(vieja.incidencia).toBe('datos-desaparecidos')
    expect(nombres(vieja)).toEqual(['término de la base de antes'])
    // La pestaña nueva sigue con lo suyo.
    expect(nombres(nueva)).toEqual(['término de la base nueva'])
  })

  it('aunque la base nueva haya llegado justo a la misma revisión, no se escribe en ella lo de la de antes', async () => {
    const nombre = nombreNuevo('misma-revision')
    const vieja = await abrir(nombre)
    await vieja.guardar('terminos', null, { nombre: 'término de la base de antes', variantes: [] })
    const revision = vieja.revision
    cierreForzado(nombre)
    await borrarBase(nombre)
    const nueva = await abrir(nombre)
    while (nueva.revision < revision) await nueva.guardar('terminos', null, { nombre: `término nuevo ${nueva.revision}`, variantes: [] })
    expect(nueva.revision).toBe(revision)
    const antes = nombres(nueva)
    // La pestaña de antes guarda antes de enterarse de nada: la revisión coincide, pero la base es otra.
    await expect(vieja.guardar('terminos', null, { nombre: 'otro término de antes', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect(nombres(vieja)).toEqual(['término de la base de antes'])
    const comprobar = await abrir(nombre)
    expect(nombres(comprobar)).toEqual(antes)
  })

  it('si se borra la base desde una pestaña (deleteDatabase), también se avisa y no se pierde lo que hay en memoria', async () => {
    const nombre = nombreNuevo('borrada-desde-pestana')
    const repo = await abrir(nombre)
    await conDatos(repo)
    await borrarBase(nombre)
    expect(repo.incidencia).toBe('datos-desaparecidos')
    expect((await repo.exportar()).datos.terminos).toHaveLength(1)
    await expect(repo.guardar('terminos', null, { nombre: 'otro', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
  })

  it('si antes se perdió la conexión, que luego desaparezcan los datos se avisa igual (con «Descargar copia»)', async () => {
    const nombre = nombreNuevo('conexion-y-borrado')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término que solo queda en memoria')
    escriturasFallan(nombre, corte)
    await expect(repo.guardar('terminos', null, { nombre: 'término nuevo', variantes: [] })).rejects.toThrow(/Recargar/)
    expect(repo.incidencia).toBe('conexion-perdida')
    vi.restoreAllMocks()
    await borrarBase(nombre)
    await expect(repo.guardar('terminos', null, { nombre: 'término nuevo', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect(repo.incidencia).toBe('datos-desaparecidos')
    expect(nombres(repo)).toEqual(['término que solo queda en memoria'])
  })

  it('si después otra pestaña abre una versión más nueva de la app, se sigue avisando de los datos borrados', async () => {
    const nombre = nombreNuevo('borrada-y-version-nueva')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término que solo queda en memoria')
    const incidencias: (Incidencia | null)[] = []
    repo.suscribirIncidencias((i) => incidencias.push(i))
    cierreForzado(nombre)
    await borrarBase(nombre)
    await expect(repo.guardar('terminos', null, { nombre: 'término nuevo', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    // Al intentar guardar, la conexión se volvió a abrir (con la base nueva): le llega el aviso de la versión nueva.
    let avisada = false
    conexion(nombre).on('versionchange', () => {
      avisada = true
    })
    const nueva = crearBaseDatos(nombre, CON_V3)
    anotarAbierto({ cerrar: () => nueva.close() })
    await nueva.open()
    expect(avisada).toBe(true)

    // Lo que se ve sigue siendo lo único que queda: el aviso (con la copia) no se cambia por el de recargar sin más.
    expect(repo.incidencia).toBe('datos-desaparecidos')
    expect(incidencias).toEqual(['datos-desaparecidos'])
    await expect(repo.guardar('terminos', null, { nombre: 'término nuevo', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect(nombres(repo)).toEqual(['término que solo queda en memoria'])
  })

  it('si otra pestaña con una versión más nueva crea la base de nuevo antes de que esta note el borrado, se avisa de los datos borrados', async () => {
    const nombre = nombreNuevo('borrada-luego-version-nueva')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término que solo queda en memoria')
    const incidencias: (Incidencia | null)[] = []
    repo.suscribirIncidencias((i) => incidencias.push(i))
    cierreForzado(nombre)
    await borrarBase(nombre)
    // Otra pestaña, con una versión más nueva de la app, abre la base: ya no existe, así que la crea vacía (versión 2).
    const nueva = crearBaseDatos(nombre, CON_V3)
    anotarAbierto({ cerrar: () => nueva.close() })
    await nueva.open()
    expect(await nueva.table('terminos').count()).toBe(0)
    nueva.close()

    // Al guardar, esta descubre a la vez la versión nueva y que la base es otra: lo que ve es lo único que queda, así
    // que el aviso es el de los datos borrados (con la copia), y no el de recargar sin más.
    await expect(repo.guardar('terminos', null, { nombre: 'término nuevo', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect(repo.incidencia).toBe('datos-desaparecidos')
    expect(incidencias).toEqual(['datos-desaparecidos'])
    expect(nombres(repo)).toEqual(['término que solo queda en memoria'])
    expect((await repo.exportar()).datos.definiciones).toHaveLength(1)
  })

  it('si es la misma base, que otra pestaña actualizó mientras esta no tenía conexión, el aviso sigue siendo el de la versión nueva', async () => {
    const nombre = nombreNuevo('misma-base-version-nueva')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término guardado ficticio')
    const incidencias: (Incidencia | null)[] = []
    repo.suscribirIncidencias((i) => incidencias.push(i))
    // Se pierde la conexión (no se borra nada) y, mientras, otra pestaña actualiza la estructura: mismos datos y mismo
    // identificador de la base.
    cierreForzado(nombre)
    const nueva = crearBaseDatos(nombre, CON_V3)
    anotarAbierto({ cerrar: () => nueva.close() })
    await nueva.open()
    expect(await nueva.table('terminos').count()).toBe(1)
    nueva.close()

    await expect(repo.guardar('terminos', null, { nombre: 'término nuevo', variantes: [] })).rejects.toThrow(MENSAJE_VERSION_NUEVA)
    expect(repo.incidencia).toBe('version-nueva')
    expect(incidencias).toEqual(['version-nueva'])
  })

  it('al abrir, una base sin identificador recibe uno (también las guardadas por versiones anteriores de la app)', async () => {
    const nombre = nombreNuevo('sin-id')
    const vieja = crearBaseDatos(nombre, CON_V1)
    await vieja.open()
    await vieja.table('terminos').put({ id: 'termino-ficticio', nombre: 'término ficticio', variantes: [], creadoEn: 1, actualizadoEn: 1, borradoEn: null })
    vieja.close()
    const repo = await abrir(nombre)
    expect(repo.ajuste(AJUSTE.idBase)).toEqual(expect.any(String))
    const otra = await abrir(nombre)
    expect(otra.ajuste(AJUSTE.idBase)).toBe(repo.ajuste(AJUSTE.idBase))
  })
})

describe('datos de una versión anterior (sin identificador) a los que no se pudo poner uno al abrir', () => {
  /**
   * Una base como las de la versión anterior (sin identificador ni revisión; con esos términos y autores) que se abre sin
   * poder escribir nada (p. ej., falta espacio): no se le pone identificador.
   */
  async function abrirSinPoderPonerId(nombre: string, terminos = ['término de antes ficticio'], autores: string[] = []): Promise<Repositorio> {
    const vieja = crearBaseDatos(nombre, CON_V1)
    await vieja.open()
    for (const [i, t] of terminos.entries())
      await vieja.table('terminos').put({ id: `termino-ficticio-${i}`, nombre: t, variantes: [], creadoEn: 1, actualizadoEn: 1, borradoEn: null })
    for (const [i, a] of autores.entries()) {
      const autor = { id: `autor-ficticio-${i}`, nombre: a, clase: 'persona', tipos: [], notaFechas: '' }
      await vieja.table('autores').put({ ...autor, creadoEn: 1, actualizadoEn: 1, borradoEn: null })
    }
    vieja.close()
    const original = Dexie.prototype.transaction
    let fallar = true
    vi.spyOn(Dexie.prototype, 'transaction').mockImplementation(function (this: Dexie, ...args: unknown[]) {
      if (fallar && this.name === nombre && args[0] === 'rw') {
        fallar = false
        return Promise.reject(sinEspacio())
      }
      return (original as (...a: unknown[]) => unknown).apply(this, args)
    } as never)
    const repo = await abrir(nombre)
    vi.restoreAllMocks()
    expect(fallar).toBe(false)
    expect(repo.ajuste(AJUSTE.idBase)).toBeUndefined()
    return repo
  }

  it('si el navegador borra los datos, el siguiente guardado avisa y no escribe en la base nueva', async () => {
    const nombre = nombreNuevo('sin-id-borrada')
    const repo = await abrirSinPoderPonerId(nombre)
    cierreForzado(nombre)
    await borrarBase(nombre)
    await expect(repo.guardar('terminos', null, { nombre: 'término nuevo ficticio', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect(repo.incidencia).toBe('datos-desaparecidos')
    expect(nombres(repo)).toEqual(['término de antes ficticio'])
    expect(nombres(await abrir(nombre))).toEqual([])
  })

  it('también si lo único que había era un autor', async () => {
    const nombre = nombreNuevo('sin-id-un-autor')
    const repo = await abrirSinPoderPonerId(nombre, [], ['Autor Ficticio de antes'])
    cierreForzado(nombre)
    await borrarBase(nombre)
    await expect(repo.guardar('terminos', null, { nombre: 'término nuevo ficticio', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect([...repo.estado.autores.values()].map((a) => a.nombre)).toEqual(['Autor Ficticio de antes'])
  })

  it('si además otra pestaña ya empezó de cero en la base nueva, esta no se queda vacía: avisa', async () => {
    const nombre = nombreNuevo('sin-id-otra')
    const repo = await abrirSinPoderPonerId(nombre)
    cierreForzado(nombre)
    await borrarBase(nombre)
    await abrir(nombre) // otra pestaña: crea la base nueva, con su identificador
    await expect(repo.guardar('terminos', null, { nombre: 'término nuevo ficticio', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect(repo.incidencia).toBe('datos-desaparecidos')
    expect(nombres(repo)).toEqual(['término de antes ficticio'])
  })

  it('sin borrar nada, el primer guardado que sale bien le pone identificador (y con él se detecta un borrado después)', async () => {
    const nombre = nombreNuevo('sin-id-guarda')
    const repo = await abrirSinPoderPonerId(nombre)
    await repo.guardar('terminos', null, { nombre: 'término nuevo ficticio', variantes: [] })
    expect(repo.incidencia).toBeNull()
    expect(repo.ajuste(AJUSTE.idBase)).toEqual(expect.any(String))
    const otra = await abrir(nombre)
    expect(otra.ajuste(AJUSTE.idBase)).toBe(repo.ajuste(AJUSTE.idBase))
    expect(nombres(otra)).toEqual(['término de antes ficticio', 'término nuevo ficticio'])
  })

  it('si otra pestaña guarda (y le pone identificador), al leerlo no hay falsa alarma y después se guarda bien', async () => {
    const nombre = nombreNuevo('sin-id-otra-guarda')
    const repo = await abrirSinPoderPonerId(nombre)
    const otra = await abrir(nombre)
    await otra.guardar('terminos', null, { nombre: 'término de la otra pestaña', variantes: [] })
    await repo.recargar('otra-pestana')
    expect(repo.incidencia).toBeNull()
    expect(nombres(repo)).toEqual(['término de antes ficticio', 'término de la otra pestaña'])
    expect(repo.ajuste(AJUSTE.idBase)).toBe(otra.ajuste(AJUSTE.idBase))
    await repo.guardar('terminos', null, { nombre: 'término de esta pestaña', variantes: [] })
    expect(nombres(await abrir(nombre))).toEqual(['término de antes ficticio', 'término de esta pestaña', 'término de la otra pestaña'])
  })

  it('si guarda otra pestaña sin que esta se entere, el conflicto es el de siempre (no una falsa alarma)', async () => {
    const nombre = nombreNuevo('sin-id-conflicto')
    const repo = await abrirSinPoderPonerId(nombre)
    const otra = await abrir(nombre)
    await otra.guardar('terminos', null, { nombre: 'término de la otra pestaña', variantes: [] })
    await expect(repo.guardar('terminos', null, { nombre: 'término de esta pestaña', variantes: [] })).rejects.toThrow(MENSAJE_CAMBIO_AJENO)
    expect(repo.incidencia).toBeNull()
    expect(nombres(repo)).toEqual(['término de antes ficticio', 'término de la otra pestaña'])
  })

  it('si otra pestaña borra para siempre uno de sus registros (no todos), al leerlo no hay falsa alarma', async () => {
    const nombre = nombreNuevo('sin-id-papelera')
    const repo = await abrirSinPoderPonerId(nombre, ['término uno ficticio', 'término dos ficticio'])
    const otra = await abrir(nombre)
    await otra.hacer(mandarAPapelera('terminos', 'termino-ficticio-0'))
    await otra.hacer(vaciarPapelera())
    await repo.recargar('otra-pestana')
    expect(repo.incidencia).toBeNull()
    expect(nombres(repo)).toEqual(['término dos ficticio'])
  })

  it('si otra pestaña quita uno de sus registros (no todos) al importar con «Reemplazar», tampoco', async () => {
    const nombre = nombreNuevo('sin-id-reemplazar')
    const repo = await abrirSinPoderPonerId(nombre, ['término uno ficticio', 'término dos ficticio'])
    const otra = await abrir(nombre)
    const { crudo } = otra.foto
    await otra.importar({ crudo: { ...crudo, terminos: new Map([...crudo.terminos].slice(1)) }, listas: null }, 'reemplazar')
    await repo.recargar('otra-pestana')
    expect(repo.incidencia).toBeNull()
    expect(nombres(repo)).toEqual(['término dos ficticio'])
  })

  it('una base vacía (nada que perder): el primer guardado sale bien', async () => {
    const nombre = nombreNuevo('sin-id-vacia')
    const repo = await abrirSinPoderPonerId(nombre, [])
    await repo.guardar('terminos', null, { nombre: 'primer término ficticio', variantes: [] })
    expect(repo.incidencia).toBeNull()
    expect(nombres(await abrir(nombre))).toEqual(['primer término ficticio'])
  })
})
