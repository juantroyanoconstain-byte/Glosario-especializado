/**
 * Versiones de la estructura de los datos: una versión nueva solo puede añadir tablas e índices, para que una
 * pestaña con la versión anterior de la app no intente «arreglar» la base ni eche a la que está al día. Todos
 * los datos son ficticios.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { abrirBaseDatos } from '../../src/datos/apertura'
import { problemasDeVersiones, VERSIONES_BD, type VersionBD } from '../../src/datos/bd'
import { MENSAJE_VERSION_NUEVA } from '../../src/datos/errores'
import { AlmacenInstantaneas, nombreBaseInstantaneas } from '../../src/datos/instantaneas'
import { abrir, anotarAbierto, cierreForzado, limpiarTrasPrueba, nombreNuevo } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

describe('versiones de la estructura de los datos', () => {
  const V2 = VERSIONES_BD.at(-1)!.tablas

  it('una versión nueva solo puede añadir tablas e índices (una pestaña antigua no tendría que «arreglar» nada)', () => {
    expect(problemasDeVersiones(VERSIONES_BD)).toEqual([])
    const con = (numero: number, tablas: VersionBD['tablas']): VersionBD[] => [...VERSIONES_BD, { numero, tablas }]
    expect(problemasDeVersiones(con(3, { ...V2, terminos: 'id, nombre', nueva: 'id' }))).toEqual([])
    // Como Dexie: lo que no se nombra sigue igual.
    expect(problemasDeVersiones(con(3, { terminos: 'id, nombre' }))).toEqual([])
    expect(problemasDeVersiones(con(3, { marcas: null }))).toEqual(['La versión 3 quita la tabla «marcas».'])
    expect(problemasDeVersiones(con(3, { terminos: 'clave' }))).toEqual(['La versión 3 cambia la clave de «terminos» («id» → «clave»).'])
    const conIndice = con(3, { terminos: 'id, nombre' })
    expect(problemasDeVersiones([...conIndice, { numero: 4, tablas: { terminos: 'id' } }])).toEqual(['La versión 4 quita o cambia el índice «nombre» de «terminos».'])
    expect(problemasDeVersiones([...conIndice, { numero: 4, tablas: { terminos: 'id, *nombre' } }])).toEqual([
      'La versión 4 quita o cambia el índice «nombre» de «terminos».',
    ])
  })

  it('una pestaña desfasada que se reconecta después de que otra actualizara la estructura no la toca ni echa a la otra', async () => {
    const CON_V3: VersionBD[] = [...VERSIONES_BD, { numero: 3, tablas: { ...V2, terminos: 'id, nombre', nueva: 'id' } }]
    expect(problemasDeVersiones(CON_V3)).toEqual([])
    const nombre = nombreNuevo('desfasada')
    const vieja = await abrir(nombre)
    await vieja.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    cierreForzado(nombre) // p. ej., iPhone o iPad al volver del segundo plano
    const almacen = new AlmacenInstantaneas(nombreBaseInstantaneas(nombre))
    anotarAbierto(almacen)
    const actual = await abrirBaseDatos(almacen, nombre, CON_V3) // la otra pestaña migra
    anotarAbierto({ cerrar: () => actual.close() })
    let echada = false
    actual.on('versionchange', () => {
      echada = true
    })
    await expect(vieja.guardar('terminos', null, { nombre: 'otro término ficticio', variantes: [] })).rejects.toThrow(MENSAJE_VERSION_NUEVA)
    expect(vieja.incidencia).toBe('version-nueva')
    expect(echada).toBe(false)
    expect(actual.isOpen()).toBe(true)
    expect(actual.backendDB()!.version).toBe(30)
    expect(await actual.table('terminos').count()).toBe(1)
  })
})
