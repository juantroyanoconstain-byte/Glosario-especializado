/**
 * La versión 2 de la base de datos (VERSION_BD_2): definida, pero aún sin usar. Aquí se actualizan de verdad, con abrirBaseDatos,
 * como hará la app, las bases que dejó la 1.0.0: las dos fotos congeladas, la de un aparato recién estrenado y otras muchas, con los
 * datos de historias al azar hechas con su código. Todos los datos son ficticios.
 */
import Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { abrirBaseDatos, MENSAJE_DATOS_MAS_NUEVOS } from '../../src/datos/apertura'
import { crearBaseDatos, FORMATO_DE_VERSION_BD, NOMBRE_BD, problemasDeVersiones, VERSION_BD_2, VERSIONES_BD, type VersionBD } from '../../src/datos/bd'
import { crearCopia, leerCopia, leerCopiaObjeto, textoCopia, VERSION_ESQUEMA, type Lectura } from '../../src/datos/formato2'
import { AlmacenInstantaneas, nombreBaseInstantaneas } from '../../src/datos/instantaneas'
import { crudoVacio, mismoCrudo, TABLAS_DEL_CRUDO } from '../../src/datos/nucleo/crudo'
import { ensayarAhora } from '../../src/datos/nucleo/escritura'
import { restaurar } from '../../src/datos/nucleo/gestos'
import type { Crudo, Estado } from '../../src/datos/nucleo/tipos'
import { vista } from '../../src/datos/nucleo/vista'
import { TABLAS, type Id, type Tabla } from '../../src/dominio/tipos'
import {
  basesRecienEstrenadasV1,
  basesV1,
  huellasBV1,
  huellasV1,
  leerBases,
  sembrarBases,
  TABLAS_V1,
  textoCopiaV1,
  type BaseCongelada,
  type DatosV1,
  type FilaV1,
} from '../datos/v1/cargar'
import { crearCopia as crearCopia100, textoCopia as textoCopia100 } from '../datos/v1/codigo/datos/copias'
import { estadoDesdeDatos as estadoDesdeDatos100, type Estado as Estado100 } from '../datos/v1/codigo/datos/estado'
import { restaurar as restaurarEnV1 } from '../datos/v1/codigo/datos/operaciones'
import { crearReloj as crearReloj100 } from '../datos/v1/codigo/datos/reloj'
import { anotarAbierto, limpiarTrasPrueba, sinEspacio } from './ayudas-repositorio'
import { inventar } from './nucleo/banco/generador'

const VERSIONES = [...VERSIONES_BD, VERSION_BD_2]

const instantaneas = (): AlmacenInstantaneas => anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(NOMBRE_BD)))

/** Abre los datos como los abrirá la app con la versión 2 (o como los abre hoy), y los deja cerrados. */
async function abrir(versiones: readonly VersionBD[] = VERSIONES): Promise<void> {
  const almacen = new AlmacenInstantaneas(nombreBaseInstantaneas(NOMBRE_BD))
  try {
    const bd = await abrirBaseDatos(almacen, NOMBRE_BD, versiones)
    bd.close()
  } finally {
    almacen.cerrar()
  }
}

/** Deja el navegador como si nunca se hubiera abierto la app. */
async function empezarDeCero(): Promise<void> {
  limpiarTrasPrueba()
  for (const { name } of await indexedDB.databases()) await Dexie.delete(name!)
}
afterEach(empezarDeCero)

// ---------------------------------------------------------------------------
// Lo guardado, leído solo con la API del navegador
// ---------------------------------------------------------------------------

const laDelGlosario = (bases: BaseCongelada[]): BaseCongelada => bases.find((b) => b.nombre === NOMBRE_BD)!
const filas = (base: BaseCongelada, tabla: string): FilaV1[] => base.almacenes.find((a) => a.nombre === tabla)!.filas.map((f) => f.valor as FilaV1)
const datosDe = (base: BaseCongelada): DatosV1 => Object.fromEntries(TABLAS_V1.map((t) => [t, filas(base, t)])) as DatosV1
const estructura = (base: BaseCongelada) => ({ version: base.version, almacenes: base.almacenes.map(({ filas: _, ...almacen }) => almacen) })

function crudoDe(base: BaseCongelada): Crudo {
  const crudo = crudoVacio()
  for (const tabla of TABLAS_DEL_CRUDO) for (const fila of filas(base, tabla)) (crudo[tabla] as Map<Id, unknown>).set(fila.id, fila)
  return crudo
}

const estado100 = (datos: DatosV1): Estado100 => estadoDesdeDatos100(datos as never)

function buena(leida: Lectura): Extract<Lectura, { ok: true }> {
  if (!leida.ok) throw new Error(leida.error)
  return leida
}

/** Lo que daría importar en la versión 2 la copia que haría con esos datos la 1.0.0. */
async function exportadoEImportado(datos: DatosV1): Promise<Crudo> {
  return buena(await leerCopia(textoCopia100(crearCopia100(estado100(datos), null, new Date(0), '1.0.0')))).crudo
}

function sonIguales(a: Crudo, b: Crudo): void {
  if (!mismoCrudo(a, b)) expect(a).toEqual(b)
}

/** Ninguna ficha de la 1 falta ni ha perdido nada: a cada una se le añade solo desde cuándo está como está. */
function nadaPerdido(antes: DatosV1, despues: BaseCongelada): void {
  for (const tabla of TABLAS) {
    const nuevas = new Map(filas(despues, tabla).map((f) => [f.id, f]))
    expect([...nuevas.keys()]).toEqual(antes[tabla].map((f) => f.id))
    for (const vieja of antes[tabla]) {
      const { existeEn, borradoEn, ...lodemas } = nuevas.get(vieja.id)!
      expect({ ...lodemas, borradoEn: vieja.borradoEn }).toEqual(vieja)
      expect([vieja.actualizadoEn, vieja.borradoEn]).toContain(existeEn)
      // Lo que se fue con su término o con su documento queda vivo, y es él quien lo tiene en la papelera.
      if (borradoEn !== vieja.borradoEn) {
        const dueno = tabla === 'definiciones' ? antes.terminos.find((t) => t.id === vieja['terminoId']) : antes.obras.find((o) => o.id === vieja['obraId'])
        expect([borradoEn, existeEn, dueno?.borradoEn]).toEqual([null, vieja.borradoEn, vieja.borradoEn])
      }
    }
  }
  expect(filas(despues, 'marcas')).toEqual(antes.marcas)
  expect(filas(despues, 'enlaces').map((l) => [l['definicionId'], l['terminoId'], l['preferida'], l.borradoEn]).sort()).toEqual(
    antes.definiciones.map((d) => [d.id, d['terminoId'], d['preferida'], null]).sort(),
  )
}

/** Una ficha sin lo que la versión 2 dice de otra manera: desde cuándo existe, su término y si es la preferida. */
const sinLoNuevo = ({ existeEn: _e, terminoId: _t, preferida: _p, ...ficha }: FilaV1) => ficha

// ---------------------------------------------------------------------------

describe('la estructura', () => {
  const con = (clave: 'id' | 'clave') => (nombre: string) => ({ nombre, rutaDeClave: clave, autoincremento: false, indices: [] })

  it('la versión 2 solo añade tablas a la 1: una por cada clase de apunte, y la de los formularios a medias', async () => {
    expect(problemasDeVersiones(VERSIONES)).toEqual([])
    expect(FORMATO_DE_VERSION_BD[VERSION_BD_2.numero]).toBe(VERSION_ESQUEMA)
    await sembrarBases(basesV1())
    await abrir()
    const actualizada = estructura(laDelGlosario(await leerBases()))
    expect(actualizada).toEqual({
      version: 20,
      almacenes: [
        ...['ajustes'].map(con('clave')),
        ...['autores', 'capitulos', 'definiciones', 'ediciones', 'enlaces', 'expresiones', 'familias'].map(con('id')),
        ...['formularios'].map(con('clave')),
        ...['marcas', 'obras', 'terminos', 'versiculos'].map(con('id')),
      ],
    })
  })

  it('una base que nace con la versión 2 es igual que una actualizada, está vacía y no necesita instantánea', async () => {
    await sembrarBases(basesRecienEstrenadasV1())
    await abrir()
    const actualizada = estructura(laDelGlosario(await leerBases()))
    await empezarDeCero()

    await abrir()
    const nueva = laDelGlosario(await leerBases())
    expect(estructura(nueva)).toEqual(actualizada)
    expect(nueva.almacenes.flatMap((a) => a.filas)).toEqual([])
    expect(await instantaneas().listar()).toEqual([])
  })
})

describe.each([
  ['la primera foto', () => basesV1('a')],
  ['la segunda foto', () => basesV1('b')],
  ['un aparato recién estrenado', basesRecienEstrenadasV1],
])('actualizar %s de la 1.0.0', (_nombre, congeladas) => {
  /** Lo que había y lo que queda. */
  async function actualizar() {
    await sembrarBases(congeladas())
    await abrir()
    return { antes: laDelGlosario(congeladas()), despues: laDelGlosario(await leerBases()) }
  }

  it('no se pierde nada, y los ajustes siguen como estaban: no cuenta como un cambio del dueño', async () => {
    const { antes, despues } = await actualizar()
    nadaPerdido(datosDe(antes), despues)
    expect(filas(despues, 'ajustes')).toEqual(filas(antes, 'ajustes'))
    for (const tabla of ['versiculos', 'familias', 'expresiones', 'capitulos', 'formularios']) expect(filas(despues, tabla)).toEqual([])
  })

  it('se ve lo mismo que enseñaba la 1.0.0: lo mismo a la vista y en la papelera, y cada definición en su término', async () => {
    const { antes, despues } = await actualizar()
    const { visto } = vista(crudoDe(despues))
    for (const tabla of TABLAS) {
      const seVe = [...visto[tabla].values()].map((f) => sinLoNuevo(f as unknown as FilaV1))
      expect(seVe).toEqual(filas(antes, tabla).map(sinLoNuevo))
    }
    expect([...visto.enlaces.values()].map((l) => [l.definicionId, l.terminoId, l.preferida, l.borradoEn]).sort()).toEqual(
      filas(antes, 'definiciones').map((d) => [d.id, d['terminoId'], d['preferida'], null]).sort(),
    )
  })

  it('da lo mismo que exportar en la 1.0.0 e importar en la versión 2, y se puede volver a exportar y leer igual', async () => {
    const { antes, despues } = await actualizar()
    const crudo = crudoDe(despues)
    sonIguales(crudo, await exportadoEImportado(datosDe(antes)))
    const copia = await crearCopia(crudo, null, new Date(0), 'pruebas')
    sonIguales(buena(await leerCopia(textoCopia(copia))).crudo, crudo)
  })

  it('antes se guarda una instantánea, que se lee con la versión 2 y da lo mismo', async () => {
    const { antes, despues } = await actualizar()
    const almacen = instantaneas()
    const [ultima] = await almacen.listar()
    expect(ultima).toMatchObject({ motivo: 'migrar', detalle: 'Antes de actualizar la estructura de los datos (de la versión 1 a la 2)' })
    const leida = buena(await leerCopiaObjeto(await almacen.contenido(ultima!.id)))
    sonIguales(leida.crudo, crudoDe(despues))
    expect(leida.listas).toEqual(filas(antes, 'ajustes').find((a) => a['clave'] === 'listas')?.['valor'] ?? null)
    // Y las que ya había guardado la 1.0.0 siguen ahí y también se leen.
    for (const { id } of filas(congeladas().find((b) => b.nombre !== NOMBRE_BD)!, 'instantaneas')) {
      expect(buena(await leerCopiaObjeto(await almacen.contenido(id))).migradaDesde).toBe(1)
    }
  })

  it('abrirla otra vez no la vuelve a actualizar: lo que se haya hecho después se queda', async () => {
    await actualizar()
    const bd = crearBaseDatos(NOMBRE_BD, VERSIONES)
    await bd.open()
    // Actualizar otra vez volvería a poner los enlaces y las fechas de la 1.
    await bd.table('enlaces').clear()
    await bd.table('terminos').toCollection().modify({ existeEn: 7 })
    await bd.table('formularios').put({ clave: 'nueva', texto: 'a medias' })
    bd.close()
    const antes = await leerBases()
    for (let vez = 0; vez < 2; vez++) await abrir()
    expect(await leerBases()).toEqual(antes)
  })

  it('una app que siga en la versión 1 ya no la abre, y no la toca', async () => {
    await actualizar()
    const antes = await leerBases()
    await expect(abrir(VERSIONES_BD)).rejects.toThrow(MENSAJE_DATOS_MAS_NUEVOS)
    expect(await leerBases()).toEqual(antes)
  })
})

it.each(['a', 'b'] as const)('actualizar la foto «%s» da lo mismo que importar el archivo que descargó aquella app', async (foto) => {
  await sembrarBases(basesV1(foto))
  await abrir()
  sonIguales(crudoDe(laDelGlosario(await leerBases())), buena(await leerCopia(textoCopiaV1(foto))).crudo)
})

it('dos ventanas que la actualizan a la vez dan lo mismo que una, y se guarda una sola instantánea', async () => {
  await sembrarBases(basesV1('b'))
  await Promise.all([abrir(), abrir()])
  sonIguales(crudoDe(laDelGlosario(await leerBases())), await exportadoEImportado(datosDe(laDelGlosario(basesV1('b')))))
  expect((await instantaneas().listar()).filter((i) => i.motivo === 'migrar')).toHaveLength(1)
})

it('las bases de cien aparatos con la 1.0.0 usada al azar: no se pierde nada, y da lo mismo que exportar e importar', async () => {
  const datos = Array.from({ length: 30 }, (_, i) => inventar(i % 2 ? 'migracion' : 'migracion-dias', 5000 + i).mundo.aparatos).flatMap((aparatos) =>
    aparatos.flatMap((a) => (a.version === 1 ? [a.datos] : [])),
  )
  expect(datos.length).toBeGreaterThan(90)
  let conLoSuyo = 0
  for (const estado of datos) {
    // Hecha con la versión 1 de la base que declara la app, no con la foto.
    const vieja = crearBaseDatos(NOMBRE_BD, VERSIONES_BD.slice(0, 1))
    for (const tabla of TABLAS_V1) await vieja.table(tabla).bulkAdd([...(estado[tabla] as Map<Id, unknown>).values()])
    await vieja.table('ajustes').bulkAdd([{ clave: 'revision', valor: 7 }, { clave: 'ultimoCambio', valor: 9 }])
    vieja.close()
    const antes = datosDe(laDelGlosario(await leerBases()))
    await abrir()
    const despues = laDelGlosario(await leerBases())
    nadaPerdido(antes, despues)
    expect(filas(despues, 'ajustes')).toEqual([{ clave: 'revision', valor: 7 }, { clave: 'ultimoCambio', valor: 9 }])
    sonIguales(crudoDe(despues), await exportadoEImportado(antes))
    conLoSuyo += antes.definiciones.filter((d) => d.borradoEn !== null && antes.terminos.some((t) => t.id === d['terminoId'] && t.borradoEn === d.borradoEn)).length
    await empezarDeCero()
  }
  // Las historias llegan a lo delicado: definiciones que estaban en la papelera por su término.
  expect(conLoSuyo).toBeGreaterThan(20)
})

it('lo que la 1.0.0 no dejaba, pero podría estar: una marca más antigua que su ficha no pasa, y una fecha que hoy no cabe se ajusta', async () => {
  const bases = basesV1()
  const { terminos, marcas } = datosDe(laDelGlosario(bases))
  const [uno, otro] = terminos.filter((t) => t.borradoEn === null)
  const almacen = laDelGlosario(bases).almacenes.find((a) => a.nombre === 'marcas')!
  almacen.filas.push({ clave: uno!.id, valor: { id: uno!.id, tabla: 'terminos', borradoEn: 5, actualizadoEn: 5 } })
  otro!.actualizadoEn = 1e300
  await sembrarBases(bases)
  await abrir()
  const crudo = crudoDe(laDelGlosario(await leerBases()))
  expect([...crudo.marcas.keys()]).toEqual(marcas.map((m) => m.id))
  expect(crudo.terminos.get(otro!.id)).toMatchObject({ actualizadoEn: Date.UTC(9999, 0, 1), existeEn: Date.UTC(9999, 0, 1) })
  const copia = await crearCopia(crudo, null, new Date(0), 'pruebas')
  sonIguales(buena(await leerCopia(textoCopia(copia))).crudo, crudo)
})

// ---------------------------------------------------------------------------

describe('si falla a medias, todo queda como estaba y se puede volver a intentar', () => {
  /** Estropea la petición número `n` de esa clase mientras se actualiza la base del glosario. Da cuántas se han hecho. */
  function estropear(clase: 'put' | 'getAll', n: number, como: (almacen: IDBObjectStore) => void): () => number {
    const deVerdad = IDBObjectStore.prototype[clase] as (...args: unknown[]) => IDBRequest
    let van = 0
    vi.spyOn(IDBObjectStore.prototype, clase).mockImplementation(function (this: IDBObjectStore, ...args: unknown[]) {
      if (this.transaction.db.name === NOMBRE_BD && this.transaction.mode === 'versionchange' && ++van === n) como(this)
      return deVerdad.apply(this, args)
    } as never)
    return () => van
  }
  const noCabe = (): never => {
    throw sinEspacio()
  }
  /** Como cuando el navegador la da por perdida: después, ninguna petición vale. */
  const cortar = (almacen: IDBObjectStore): void => almacen.transaction.abort()

  it.each(['getAll', 'put'] as const)('falle en la petición que falle: «%s»', async (clase) => {
    // Cuántas son, contadas en una que sale bien.
    await sembrarBases(basesV1('b'))
    const contar = estropear(clase, 0, noCabe)
    await abrir()
    const cuantas = contar()
    expect(cuantas).toBeGreaterThan(clase === 'put' ? 90 : 5)
    await empezarDeCero()

    await sembrarBases(basesV1('b'))
    const antes = await leerBases()
    for (let n = 1; n <= cuantas; n++) {
      const llego = estropear(clase, n, n % 2 ? noCabe : cortar)
      await expect(abrir()).rejects.toThrow()
      expect(llego()).toBeGreaterThanOrEqual(n)
      vi.restoreAllMocks()
      // Los datos, su versión y las instantáneas que había: la de antes de actualizar sobra, y se ha quitado.
      expect(await leerBases()).toEqual(antes)
    }

    await abrir()
    nadaPerdido(datosDe(laDelGlosario(antes)), laDelGlosario(await leerBases()))
  })
})

// ---------------------------------------------------------------------------

describe('lo que estaba en la papelera al actualizar, restaurado después', () => {
  const AHORA = Date.UTC(2027, 0, 15)
  const sinNuevos = () => {
    throw new Error('Restaurar no crea nada')
  }

  async function actualizada(foto: 'a' | 'b'): Promise<Crudo> {
    await sembrarBases(basesV1(foto))
    await abrir()
    return crudoDe(laDelGlosario(await leerBases()))
  }
  const restaurada = (crudo: Crudo, tabla: Tabla, id: Id): Estado => ensayarAhora(crudo, vista(crudo), restaurar(tabla, id), AHORA, sinNuevos).calculo.visto
  const enLaPapelera = (visto: Estado, tabla: Tabla, ids: readonly Id[]): boolean[] => ids.map((id) => visto[tabla].get(id)!.borradoEn !== null)

  it('un término trae sus definiciones; la que se había borrado antes a mano sigue en la papelera', async () => {
    const { termino, definicionesArrastradas, definicionBorradaAManoAntes } = huellasV1().i
    const crudo = await actualizada('a')
    const antes = vista(crudo).visto
    const suyas = [...definicionesArrastradas, definicionBorradaAManoAntes]
    expect(definicionesArrastradas).toHaveLength(2)
    expect(enLaPapelera(antes, 'terminos', [termino])).toEqual([true])
    expect(enLaPapelera(antes, 'definiciones', suyas)).toEqual([true, true, true])

    const despues = restaurada(crudo, 'terminos', termino)
    expect(enLaPapelera(despues, 'terminos', [termino])).toEqual([false])
    expect(enLaPapelera(despues, 'definiciones', suyas)).toEqual([false, false, true])
    // Y siguen siendo suyas.
    for (const id of suyas) expect([...despues.enlaces.values()].filter((l) => l.definicionId === id && l.borradoEn === null).map((l) => l.terminoId)).toEqual([termino])
  })

  it('también la que cambió de documento dentro de la papelera, y un documento trae sus ediciones', async () => {
    const { xi, xii } = huellasBV1()
    const crudo = await actualizada('b')
    const conElTermino = restaurada(crudo, 'terminos', xi.termino)
    expect(enLaPapelera(conElTermino, 'definiciones', [xi.definicion])).toEqual([false])
    expect(conElTermino.definiciones.get(xi.definicion)!.obraId).toBe(xi.obra)
    const conElDocumento = restaurada(crudo, 'obras', xii.obra)
    expect(enLaPapelera(conElDocumento, 'ediciones', [xii.edicionArrastrada, xii.edicionBorradaAManoAntes])).toEqual([false, true])
  })

  it.each(['a', 'b'] as const)('todo lo que hay en la papelera de la foto «%s»: vuelve lo mismo que si lo restaurara la 1.0.0', async (foto) => {
    const crudo = await actualizada(foto)
    const deLaV1 = estado100(datosDe(laDelGlosario(basesV1(foto))))
    const aLaVista = (e: Estado | Estado100) => TABLAS.flatMap((t) => [...e[t].values()].filter((f) => f.borradoEn === null).map((f) => `${t}:${f.id}`)).sort()
    let probadas = 0
    for (const tabla of TABLAS) {
      for (const { id, borradoEn } of deLaV1[tabla].values()) {
        if (borradoEn === null) continue
        const [enLa1, enLa2] = [aLaVista(restaurarEnV1(deLaV1, tabla, id, crearReloj100(() => AHORA)).nuevo), aLaVista(restaurada(crudo, tabla, id))]
        expect(enLa1.filter((x) => !enLa2.includes(x))).toEqual([])
        // Con una definición o una edición suelta cuyo documento está en la papelera, la vista de hoy enseña además sus otras ediciones.
        // La regla nueva de los documentos ([27-12] en DATOS-v2, apartado 2 d) las deja en la papelera: con ella, esta condición sobra.
        if (tabla !== 'definiciones' && tabla !== 'ediciones') expect(enLa2).toEqual(enLa1)
        probadas++
      }
    }
    expect(probadas).toBeGreaterThan(5)
  })
})
