/**
 * El navegador borra los datos con la app abierta (p. ej., «Borrar datos del sitio»): la pestaña no sustituye lo
 * que tiene en memoria por una base vacía ni escribe en ella; avisa de descargar una copia. Todos los datos son
 * ficticios.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { crearBaseDatos } from '../../src/datos/bd'
import { MENSAJE_DATOS_DESAPARECIDOS } from '../../src/datos/errores'
import { AJUSTE, type Incidencia } from '../../src/datos/repositorio'
import { abrir, borrarBase, cierreForzado, conDatos, copiaDeOtro, limpiarTrasPrueba, nombreNuevo, nombres } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

describe('el navegador borra los datos con la app abierta', () => {
  it('el siguiente guardado no tira lo que hay en memoria ni culpa a otra pestaña: avisa de descargar una copia', async () => {
    const nombre = nombreNuevo('borrada')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término que solo queda en memoria')
    const incidencias: Incidencia[] = []
    repo.suscribirIncidencias((i) => incidencias.push(i))
    // «Borrar datos del sitio» con la app abierta: cierre forzado de la conexión y la base desaparece.
    cierreForzado(nombre)
    await borrarBase(nombre)

    await expect(repo.guardar('terminos', null, { nombre: 'término nuevo', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect(incidencias).toEqual(['datos-desaparecidos'])
    // Lo que hay en memoria sigue entero y se puede descargar.
    expect(repo.exportar().datos.definiciones).toHaveLength(1)
    expect(nombres(repo)).toEqual(['término que solo queda en memoria'])
    // No se escribe nada más en la base nueva (hasta recargar).
    await expect(repo.importar(await copiaDeOtro('de otra copia'), 'fusionar', 'x.json')).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
    expect(repo.exportar().datos.definiciones).toHaveLength(1)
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
    expect(repo.exportar().datos.terminos).toHaveLength(1)
    await expect(repo.guardar('terminos', null, { nombre: 'otro', variantes: [] })).rejects.toThrow(MENSAJE_DATOS_DESAPARECIDOS)
  })

  it('al abrir, una base sin identificador recibe uno (también las guardadas por versiones anteriores de la app)', async () => {
    const nombre = nombreNuevo('sin-id')
    const vieja = crearBaseDatos(nombre)
    await vieja.open()
    await vieja.table('terminos').put({ id: 'termino-ficticio', nombre: 'término ficticio', variantes: [], creadoEn: 1, actualizadoEn: 1, borradoEn: null })
    vieja.close()
    const repo = await abrir(nombre)
    expect(repo.ajuste(AJUSTE.idBase)).toEqual(expect.any(String))
    const otra = await abrir(nombre)
    expect(otra.ajuste(AJUSTE.idBase)).toBe(repo.ajuste(AJUSTE.idBase))
  })
})
