/**
 * Al arrancar: qué se dice si el glosario no se puede abrir (según el motivo) y qué pasa si la actualización de la
 * estructura de los datos tiene que esperar a otra pestaña o ventana. Todos los datos son ficticios.
 */
import Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { abrirBaseDatos, MENSAJE_DATOS_MAS_NUEVOS, versionAbierta } from '../../src/datos/apertura'
import { VERSIONES_BD, type VersionBD } from '../../src/datos/bd'
import { ErrorOperacion } from '../../src/datos/error-operacion'
import { ErrorConexion, MENSAJE_VERSION_NUEVA } from '../../src/datos/errores'
import { AlmacenInstantaneas, ErrorInstantanea, nombreBaseInstantaneas } from '../../src/datos/instantaneas'
import { textoErrorApertura } from '../../src/ui/error-inicio'
import { abrir, anotarAbierto, corte, limpiarTrasPrueba, nombreNuevo, sinEspacio } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

const CON_V3: VersionBD[] = [...VERSIONES_BD, { numero: 3, tablas: { ...VERSIONES_BD.at(-1)!.tablas, terminos: 'id, nombre' } }]
const PRIVADA = /ventana privada/
const ABRIR = Dexie.prototype.open

/** Una base con un término, guardada por la versión actual. */
async function baseConUnTermino(nombre: string): Promise<void> {
  const repo = await abrir(nombre)
  await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
  repo.cerrar()
}

describe('si el glosario no se puede abrir al arrancar, se dice el motivo y qué hacer', () => {
  it('sin espacio al guardar la instantánea de antes de actualizar: liberar espacio (no se habla de ventana privada)', async () => {
    const nombre = nombreNuevo('sin-espacio-al-migrar')
    await baseConUnTermino(nombre)
    const original = Dexie.prototype.transaction
    vi.spyOn(Dexie.prototype, 'transaction').mockImplementation(function (this: Dexie, ...args: unknown[]) {
      if (this.name === nombreBaseInstantaneas(nombre) && args[0] === 'rw') return Promise.reject(sinEspacio())
      return (original as (...a: unknown[]) => unknown).apply(this, args)
    } as never)
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(nombre)))
    const error = await abrirBaseDatos(almacen, nombre, CON_V3).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ErrorInstantanea)
    const texto = textoErrorApertura(error)
    expect(texto.explicacion).toMatch(/Libera espacio y pulsa «Recargar»/)
    expect(texto.explicacion).not.toMatch(PRIVADA)
    expect(texto.detalle).toBeNull()
  })

  it('sin espacio al abrir o actualizar la base', () => {
    const texto = textoErrorApertura(sinEspacio())
    expect(texto.explicacion).toMatch(/No queda espacio en este aparato.*Libera espacio/)
    expect(texto.explicacion).not.toMatch(PRIVADA)
  })

  it('datos guardados por una versión más nueva de la app: solo eso', () => {
    expect(textoErrorApertura(new ErrorOperacion(MENSAJE_DATOS_MAS_NUEVOS))).toEqual({ explicacion: MENSAJE_DATOS_MAS_NUEVOS, detalle: null })
  })

  it('la app se actualizó en otra pestaña mientras se abría', () => {
    const texto = textoErrorApertura(new ErrorConexion(MENSAJE_VERSION_NUEVA))
    expect(texto.explicacion).toBe('La app se actualizó en otra pestaña o ventana. Pulsa «Recargar» para seguir.')
  })

  it('se perdió la conexión (iPhone o iPad), también si llega tal cual del navegador', () => {
    const esperado = {
      explicacion:
        'El navegador dejó de dar acceso a tus datos mientras se abrían. La app no ha borrado nada. Pulsa «Recargar»; si sigue igual, cierra del todo la app o el navegador y vuelve a abrir.',
      detalle: null,
    }
    expect(textoErrorApertura(new ErrorConexion())).toEqual(esperado)
    expect(textoErrorApertura(corte())).toEqual(esperado)
  })

  it('si no se sabe el motivo: la ventana privada como ejemplo, y el error tal cual', () => {
    const texto = textoErrorApertura(new DOMException('A mutation operation was attempted on a database that did not allow mutations.', 'InvalidStateError'))
    expect(texto.explicacion).toMatch(PRIVADA)
    expect(texto.detalle).toBe('A mutation operation was attempted on a database that did not allow mutations.')
  })
})

describe('si para actualizar la estructura hay que esperar a otra pestaña o ventana', () => {
  it('una pestaña suspendida que no cierra la base: avisa, sigue esperando y termina en cuanto la cierra', async () => {
    const nombre = nombreNuevo('bloqueada')
    await baseConUnTermino(nombre)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined) // Dexie también lo dice en la consola
    // La pestaña suspendida (versión anterior de la app): tiene la base abierta y no atiende el aviso de cerrarla.
    const suspendida = await new Promise<IDBDatabase>((ok, mal) => {
      const r = indexedDB.open(nombre)
      r.onsuccess = () => ok(r.result)
      r.onerror = () => mal(r.error)
    })
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(nombre)))
    let avisar!: () => void
    const avisada = new Promise<void>((ok) => (avisar = ok))
    let abierta = false
    const apertura = abrirBaseDatos(almacen, nombre, CON_V3, { alBloquear: () => avisar() }).then((bd) => {
      abierta = true
      anotarAbierto({ cerrar: () => bd.close() })
      return bd
    })
    await avisada
    expect(abierta).toBe(false)
    suspendida.close()
    const bd = await apertura
    expect(versionAbierta(bd)).toBe(3)
    expect(await bd.table('terminos').count()).toBe(1)
  })

  /** Lo que se pida de esa base se queda esperando hasta que se suelte, como al recargar sin haber cerrado la otra pestaña. */
  function sinRespuesta(nombre: string): () => void {
    let soltar!: () => void
    const cogida = new Promise<void>((ok) => (soltar = ok))
    vi.spyOn(Dexie.prototype, 'open').mockImplementation(function (this: Dexie) {
      return Dexie.Promise.resolve(this.name === nombre ? cogida : undefined).then(() => ABRIR.call(this))
    })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    return () => {
      vi.useRealTimers()
      soltar()
    }
  }

  it('si el navegador ni siquiera deja mirar la base (se recargó sin haber cerrado la otra pestaña), se avisa al poco, y termina en cuanto deja', async () => {
    const nombre = nombreNuevo('sin-respuesta')
    await baseConUnTermino(nombre)
    const soltar = sinRespuesta(nombre)
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(nombre)))
    const alBloquear = vi.fn()
    const apertura = abrirBaseDatos(almacen, nombre, CON_V3, { alBloquear })
    await vi.advanceTimersByTimeAsync(1500)
    expect(alBloquear).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    await vi.waitFor(() => expect(alBloquear).toHaveBeenCalledTimes(1))
    soltar()
    const bd = await apertura
    anotarAbierto({ cerrar: () => bd.close() })
    expect(await bd.table('terminos').count()).toBe(1)
  })

  it('si tarda, pero la base ya es la de ahora (un aparato lento), no se dice que falte nada por actualizar; ni si aún no hay ninguna', async () => {
    const nombre = nombreNuevo('lento')
    await baseConUnTermino(nombre)
    for (const cual of [nombre, nombreNuevo('lento-y-vacio')]) {
      const soltar = sinRespuesta(cual)
      const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(cual)))
      const alBloquear = vi.fn()
      const apertura = abrirBaseDatos(almacen, cual, VERSIONES_BD, { alBloquear })
      await vi.advanceTimersByTimeAsync(20_000)
      soltar()
      const bd = await apertura
      anotarAbierto({ cerrar: () => bd.close() })
      expect(alBloquear).not.toHaveBeenCalled()
    }
  })

  it('si la otra pestaña cierra la base al recibir el aviso (lo normal), no se avisa de nada', async () => {
    const nombre = nombreNuevo('no-bloqueada')
    await baseConUnTermino(nombre)
    const otra = await abrir(nombre) // la otra pestaña: cierra la base al saber que hay una versión nueva
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(nombre)))
    const alBloquear = vi.fn()
    const bd = await abrirBaseDatos(almacen, nombre, CON_V3, { alBloquear })
    anotarAbierto({ cerrar: () => bd.close() })
    expect(alBloquear).not.toHaveBeenCalled()
    expect(otra.incidencia).toBe('version-nueva')
  })
})
