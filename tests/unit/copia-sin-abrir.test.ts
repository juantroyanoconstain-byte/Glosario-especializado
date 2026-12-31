/**
 * Si el glosario no se puede abrir pero lo guardado se puede leer, se ofrece una copia. Tiene que ser buena: la lee esta versión y, si los
 * datos eran de la 1.0.0, también ella. Todos los datos son ficticios.
 */
import Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { abrirBaseDatos } from '../../src/datos/apertura'
import { crearBaseDatos, NOMBRE_BD, VERSIONES_BD } from '../../src/datos/bd'
import { copiaSinAbrir } from '../../src/datos/copia-sin-abrir'
import { textoCopia } from '../../src/datos/formato2'
import { AlmacenInstantaneas, ErrorInstantanea, nombreBaseInstantaneas } from '../../src/datos/instantaneas'
import { mandarAPapelera, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { mismoCrudo } from '../../src/datos/nucleo/crudo'
import { basesRecienEstrenadasV1, basesV1, copiaV1, FOTOS_V1, leerBases, sembrarBases, textoCopiaV1 } from '../datos/v1/cargar'
import { leerCopia as leerCopia100 } from '../datos/v1/codigo/datos/copias'
import { abrir, anotarAbierto, conDatos, leida, limpiarTrasPrueba, sinEspacio } from './ayudas-repositorio'

const AHORA = new Date('2026-12-31T10:00:00.000Z')

/** Los registros de una copia de la 1.0.0, sin mirar en qué orden van. */
const enOrden = (datos: object) => Object.fromEntries(Object.entries(datos as Record<string, { id: string }[]>).map(([t, filas]) => [t, [...filas].sort((a, b) => (a.id < b.id ? -1 : 1))]))

/** Deja el navegador como si nunca se hubiera abierto la app. */
afterEach(async () => {
  limpiarTrasPrueba()
  for (const { name } of await indexedDB.databases()) await Dexie.delete(name!)
})

describe('una copia de lo guardado, sin abrir el glosario', () => {
  it.each(FOTOS_V1)('lo de la 1.0.0 (foto «%s»), si no cabe la instantánea de antes de actualizar: la leen la 1.0.0 y esta, con todo, y no se ha tocado nada', async (foto) => {
    await sembrarBases(basesV1(foto).filter((base) => base.nombre === NOMBRE_BD))
    const original = Dexie.prototype.transaction
    vi.spyOn(Dexie.prototype, 'transaction').mockImplementation(function (this: Dexie, ...args: unknown[]) {
      if (this.name === nombreBaseInstantaneas(NOMBRE_BD) && args[0] === 'rw') return Promise.reject(sinEspacio())
      return (original as (...a: unknown[]) => unknown).apply(this, args)
    } as never)
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(NOMBRE_BD)))
    await expect(abrirBaseDatos(almacen, NOMBRE_BD)).rejects.toBeInstanceOf(ErrorInstantanea)

    const texto = (await copiaSinAbrir(AHORA))!
    const [enLa1, deAquella] = [leerCopia100(texto), copiaV1(foto)]
    if (!enLa1.ok) throw new Error(enLa1.error)
    expect(enOrden(enLa1.copia.datos)).toEqual(enOrden(deAquella.datos))
    expect(enLa1.copia).toMatchObject({ listas: deAquella.listas, exportedAt: AHORA.toISOString() })
    const [aqui, original100] = [await leida(texto), await leida(textoCopiaV1(foto))]
    expect(mismoCrudo(aqui.crudo, original100.crudo)).toBe(true)
    expect(aqui.listas).toEqual(original100.listas)
    // Tal como estaba, y con la estructura de la 1.0.0.
    expect((await leerBases()).filter((base) => base.nombre === NOMBRE_BD)).toEqual(basesV1(foto).filter((base) => base.nombre === NOMBRE_BD))
  })

  it('lo de esta versión: la misma que daría «Hacer una copia», también con lo de la papelera y lo vaciado', async () => {
    const repo = await abrir(NOMBRE_BD)
    const uno = await conDatos(repo, 'término que se queda')
    const dos = await conDatos(repo, 'término que se vacía')
    await repo.hacer(mandarAPapelera('terminos', dos.termino.id))
    await repo.hacer(vaciarPapelera())
    await repo.hacer(mandarAPapelera('definiciones', uno.definicion.id))
    const deSiempre = textoCopia(await repo.exportar(AHORA))
    repo.cerrar()
    expect(await copiaSinAbrir(AHORA)).toBe(deSiempre)
  })
})

describe('si no se puede hacer una copia buena, no hay ninguna', () => {
  it('sin nada guardado: ni en un navegador en el que nunca se abrió (y no se crea nada), ni recién estrenada', async () => {
    expect(await copiaSinAbrir(AHORA)).toBeNull()
    expect(await indexedDB.databases()).toEqual([])
    await sembrarBases(basesRecienEstrenadasV1())
    expect(await copiaSinAbrir(AHORA)).toBeNull()
  })

  it('con los datos de una versión más nueva de la app: de ellos no se sabe todo', async () => {
    const repo = await abrir(NOMBRE_BD)
    await conDatos(repo)
    repo.cerrar()
    expect(await copiaSinAbrir(AHORA)).not.toBeNull()
    const masNueva = crearBaseDatos(NOMBRE_BD, [...VERSIONES_BD, { numero: 3, tablas: { ...VERSIONES_BD.at(-1)!.tablas, otraDeMentira: 'id' } }])
    await masNueva.open()
    masNueva.close()
    expect(await copiaSinAbrir(AHORA)).toBeNull()
  })

  it('si el navegador no deja leerlos', async () => {
    await sembrarBases(basesV1())
    vi.spyOn(Dexie.prototype, 'transaction').mockImplementation((() => Promise.reject(new DOMException('fallo ficticio', 'UnknownError'))) as never)
    expect(await copiaSinAbrir(AHORA)).toBeNull()
  })

  it('si están estropeados y después no se podría traer', async () => {
    const [base] = basesV1().filter((b) => b.nombre === NOMBRE_BD)
    const almacenes = base!.almacenes.map((a) => (a.nombre === 'terminos' ? { ...a, filas: a.filas.map((f) => ({ ...f, valor: { ...(f.valor as object), nombre: 7 } })) } : a))
    await sembrarBases([{ ...base!, almacenes }])
    expect(await copiaSinAbrir(AHORA)).toBeNull()
  })
})
