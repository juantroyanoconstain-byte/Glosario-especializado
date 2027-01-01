/**
 * El repositorio con las historias al azar del banco del núcleo. Cada aparato es una base de datos de verdad: lo que hace el dueño se
 * guarda, sale en una copia, se importa, se deshace y se restaura con el repositorio, como hará la app. A la vez, la misma historia
 * ocurre solo en memoria, con el núcleo: a cada paso tienen que tener guardado exactamente lo mismo. Todos los datos son inventados.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { volcar } from '../../src/datos/apertura'
import { crearBaseDatos, VERSIONES_BD } from '../../src/datos/bd'
import { ErrorOperacion } from '../../src/datos/error-operacion'
import { crudoDesdeTablas } from '../../src/datos/estado'
import { crearCopia, textoCopia, type Copia } from '../../src/datos/formato2'
import { clonar, crudoVacio, mismoCrudo } from '../../src/datos/nucleo/crudo'
import { ensayarAhora, noEscribeNada, type Gesto } from '../../src/datos/nucleo/escritura'
import type { Foto } from '../../src/datos/nucleo/informe-union'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import type { Repositorio } from '../../src/datos/repositorio'
import { TABLAS_V1 } from '../datos/v1/cargar'
import type { Estado as EstadoV1 } from '../datos/v1/codigo/datos/estado'
import { abrir, conexion, corte, leida, limpiarTrasPrueba, nombreNuevo } from './ayudas-repositorio'
import { crearAzar, type Azar } from './nucleo/banco/azar'
import { conActualizaciones } from './nucleo/banco/dos-mundos'
import { inventar, PERFILES, type Perfil } from './nucleo/banco/generador'
import { crearMundo, nuevosDe, repetir, suceder, type Aparato, type Historia, type Paso, type Suceso } from './nucleo/banco/mundo'
import { gestoDe, type Pedido } from './nucleo/banco/pedidos'
import { distintas, retrato } from './nucleo/banco/retrato'

afterEach(() => {
  vi.unstubAllGlobals()
  limpiarTrasPrueba()
})

// ---------------------------------------------------------------------------
// Una historia, con repositorios
// ---------------------------------------------------------------------------

const TODOS = Object.keys(PERFILES) as Perfil[]

/** Las historias empiezan un día cualquiera, y la hora de cada aparato es la que ellas digan. */
const EMPIEZA = Date.UTC(2027, 0, 4, 9)
let hora = EMPIEZA

/** En las que nadie se actualiza hasta el final, aquí se actualizan por el camino: con la 1.0.0 no hay repositorio que probar. */
function historiaDe(perfil: Perfil, n: number): Historia {
  const inventada = inventar(perfil, PERFILES[perfil].desde + n).historia
  const historia = 'sinActualizar' in PERFILES[perfil] ? conActualizaciones(inventada, n) : inventada
  return { ...historia, sucesos: historia.sucesos.map((s) => ({ ...s, hora: s.hora + EMPIEZA })) }
}

interface Como {
  /** Cuántas pestañas tiene abiertas cada aparato. Lo que se hace, se hace en una cualquiera. */
  pestanas?: number
  /** Con qué frecuencia se corta la conexión al guardar: unas veces antes de guardar, y otras justo después. */
  cortes?: number
  /** Para mirar cada paso de un aparato con la versión 2, ya guardado. `debe`: lo que tiene que haber. */
  alPasar?: (que: { paso: Paso; repo: Repositorio; nombre: string; debe: Foto; donde: string }) => Promise<void>
}

interface Aparatos {
  /** Los que acaban con la versión 2, con lo que tiene que haber guardado cada uno. */
  conLa2: { quien: string; nombre: string; pestanas: Repositorio[]; debe: Foto }[]
  cuenta: Record<'gestos' | 'negados' | 'importaciones' | 'actualizados' | 'atrasadas' | 'cortes', number>
}

async function hacerla(historia: Historia, az: Azar, { pestanas = 1, cortes = 0, alPasar }: Como): Promise<Aparatos> {
  vi.spyOn(Date, 'now').mockImplementation(() => hora)
  const mundo = crearMundo(historia)
  const nombres = mundo.aparatos.map((_, i) => nombreNuevo(`aparato-${i}`))
  const repos: Repositorio[][] = mundo.aparatos.map(() => [])
  const textos = new Map<string, string>()
  const cuenta: Aparatos['cuenta'] = { gestos: 0, negados: 0, importaciones: 0, actualizados: 0, atrasadas: 0, cortes: 0 }

  const abrirEn = async (i: number): Promise<void> => {
    for (let p = 0; p < pestanas; p++) repos[i]!.push(await abrir(nombres[i]!))
    if (cortes > 0) cortarAVeces(nombres[i]!, az, cortes, () => cuenta.cortes++)
  }
  /** Hace algo en una pestaña cualquiera de ese aparato. */
  const enUna = async <R>(i: number, antes: Aparato, hacer: (repo: Repositorio) => Promise<R>): Promise<R> => {
    const repo = az.elige(repos[i]!)
    if (antes.version === 2 && repos[i]!.some((otra) => otra.revision > repo.revision)) {
      // En la otra se guardó algo que esta aún no ha leído: haga lo que haga, no puede escribir nada encima.
      cuenta.atrasadas++
      await hacer(repo).catch((err: unknown) => expect(err).toBeInstanceOf(ErrorOperacion))
      sonIguales(await enLaBase(nombres[i]!), antes.crudo, 'no guarda nada la pestaña que no está al día')
      await repo.recargar()
    }
    return hacer(repo)
  }

  for (const [i, a] of mundo.aparatos.entries()) if (a.version === 2) await abrirEn(i)
  for (const [n, suceso] of historia.sucesos.entries()) {
    const { aparato: i } = suceso
    const antes = mundo.aparatos[i]!
    const paso = suceder(mundo, suceso, n)
    hora = mundo.hora + antes.desfase
    const donde = `${historia.titulo}, ${n + 1}`

    if (suceso.que === 'copiar') {
      const copia = mundo.copias.get(suceso.copia)!
      textos.set(suceso.copia, copia.version === 1 ? copia.texto : textoCopia(await enUna(i, antes, (repo) => copiar(repo, suceso.sin))))
    } else if (paso?.que === 'actualizar') {
      await baseDeLaV1(nombres[i]!, paso.antes)
      await abrirEn(i)
      cuenta.actualizados++
    } else if (paso?.que === 'importar') {
      const { copia: cual } = suceso as Extract<Suceso, { que: 'importar' }>
      const copia = await leida(paso.copia.version === 1 ? paso.copia.texto : textos.get(cual)!)
      const informe = await enUna(i, antes, (repo) => repo.importar(copia, 'fusionar', 'copia.json'))
      sonIguales(informe.antes.crudo, paso.antes.crudo, `${donde}: antes de importar`)
      sonIguales(informe.despues.crudo, paso.despues.crudo, `${donde}: después de importar`)
      expect(informe).toMatchObject({ gano: paso.gano, cambios: !mismoCrudo(paso.antes.crudo, paso.despues.crudo) })
      cuenta.importaciones++
    } else if (paso?.que === 'vaciarGlosario') {
      await enUna(i, antes, (repo) => repo.importar({ crudo: crudoVacio(), listas: null }, 'reemplazar'))
    } else if (paso?.que === 'gesto') {
      const anunciandolo = az.prob(0.5)
      const [hecho, subio] = await enUna(i, antes, async (repo) => {
        const revision = repo.revision
        const hecho = anunciandolo ? await repo.hacer(repo.preparar(gestoDelPaso(paso))) : await repo.hacer(gestoDelPaso(paso))
        return [hecho, repo.revision - revision]
      })
      expect(hecho, donde).toMatchObject({ hecho: true, efecto: paso.ensayo.efecto })
      expect(subio, `${donde}: se guarda una vez, y solo si hay algo que guardar`).toBe(noEscribeNada(paso.ensayo.escritura) ? 0 : 1)
      cuenta.gestos++
    } else if (paso?.que === 'negado' && antes.version === 2) {
      const motivo = await enUna(i, antes, (repo) => repo.hacer(gestoDelPaso(paso)).then(() => 'lo ha hecho', (err: Error) => err.message))
      // Los nombres que cita pueden ir en otro orden: es el de lo leído de la base.
      expect([...motivo].sort(), donde).toEqual([...paso.motivo].sort())
      cuenta.negados++
    }
    const ahora = mundo.aparatos[i]!
    if (paso && ahora.version === 2) await alPasar?.({ paso, repo: repos[i]![0]!, nombre: nombres[i]!, debe: ahora, donde })
  }
  const conLa2 = mundo.aparatos.flatMap((a, i) => (a.version === 2 ? [{ quien: `${historia.titulo}, aparato ${i + 1}`, nombre: nombres[i]!, pestanas: repos[i]!, debe: a }] : []))
  return { conLa2, cuenta }
}

/** El gesto de un pedido, con los identificadores que le da el banco: así se puede comparar con lo que pasa en memoria. */
const gestoDelPaso = ({ pedido, n }: { pedido: Pedido; n: number }): Gesto => (crudo, calculo) =>
  gestoDe(pedido as Parameters<typeof gestoDe>[0])(crudo, calculo, nuevosDe(pedido, n))

/** Lo que dejó la 1.0.0 en el aparato, justo antes de actualizarlo. */
async function baseDeLaV1(nombre: string, datos: EstadoV1): Promise<void> {
  const bd = crearBaseDatos(nombre, VERSIONES_BD.slice(0, 1))
  for (const tabla of TABLAS_V1) await bd.table(tabla).bulkAdd([...(datos[tabla] as ReadonlyMap<string, unknown>).values()])
  bd.close()
}

/** Una copia hecha ahora; si la historia dice que sale dañada, sin esas filas. */
async function copiar(repo: Repositorio, sin: readonly (readonly [string, string])[] = []): Promise<Copia> {
  const copia = await repo.exportar(new Date(hora))
  if (sin.length === 0) return copia
  const crudo = clonar((await leida(copia)).crudo)
  for (const [tabla, id] of sin) (crudo[tabla as 'terminos'] as Map<string, unknown>).delete(id)
  return crearCopia(crudo, null, new Date(hora), 'pruebas')
}

function cortarAVeces(nombre: string, az: Azar, frecuencia: number, alCortar: () => void): void {
  const bd = conexion(nombre)
  const original = bd.transaction.bind(bd) as (...a: unknown[]) => Promise<unknown>
  let seguidos = 0
  vi.spyOn(bd, 'transaction').mockImplementation((async (modo: unknown, ...resto: unknown[]) => {
    // Con dos cortes seguidos, el tercer intento sale: la app se recupera sola.
    if (modo !== 'rw' || seguidos === 2 || !az.prob(frecuencia)) {
      seguidos = 0
      return original(modo, ...resto)
    }
    seguidos++
    alCortar()
    if (az.prob(0.5)) await original(modo, ...resto)
    throw corte()
  }) as never)
}

function sonIguales(hay: Crudo, debe: Crudo, donde: string): void {
  if (!mismoCrudo(hay, debe)) expect(hay, donde).toEqual(debe)
  expect(mismoCrudo(hay, debe), donde).toBe(true)
}

/** Lo que hay en la base, leído con otra conexión. */
async function enLaBase(nombre: string): Promise<Crudo> {
  const { tablas } = await volcar(nombre)
  return crudoDesdeTablas((tabla) => tablas[tabla] as { id: string }[])
}

// ---------------------------------------------------------------------------

/** Historias de ese perfil, hasta que se han hecho gestos de sobra para que la prueba diga algo. */
async function variasDe(perfil: Perfil, desde: number, como: Como, alTerminar: (a: Aparatos) => Promise<void>): Promise<Aparatos['cuenta']> {
  const total: Aparatos['cuenta'] = { gestos: 0, negados: 0, importaciones: 0, actualizados: 0, atrasadas: 0, cortes: 0 }
  for (let n = desde; total.gestos < 40; n++) {
    const terminada = await hacerla(historiaDe(perfil, n), crearAzar(n), como)
    for (const [que, veces] of Object.entries(terminada.cuenta)) total[que as keyof typeof total] += veces
    await alTerminar(terminada)
    vi.restoreAllMocks()
  }
  expect(total.importaciones).toBeGreaterThan(0)
  return total
}

describe('las historias del banco, guardadas de verdad', () => {
  it.each(TODOS)('«%s»: en cada paso hay lo mismo en memoria, en la base y en una copia', async (perfil) => {
    let deshechas = 0
    const mirar: Como['alPasar'] = async ({ paso, repo, nombre, debe, donde }) => {
      sonIguales(repo.foto.crudo, debe.crudo, `${donde}: en memoria`)
      sonIguales(await enLaBase(nombre), debe.crudo, `${donde}: en la base`)
      const copia = await leida(textoCopia(await copiar(repo)))
      expect(copia.huella, donde).toBe('coincide')
      sonIguales(copia.crudo, debe.crudo, `${donde}: en una copia`)
      if (paso.n % 10 === 0) expect(repo.foto.calculo, donde).toEqual(debe.calculo)

      if (paso.que !== 'importar' || mismoCrudo(paso.antes.crudo, debe.crudo)) return
      sonIguales((await repo.fotoDeAntesDeImportar())!.crudo, paso.antes.crudo, `${donde}: la foto de antes de importar`)
      await repo.deshacerUltimaImportacion()
      sonIguales(await enLaBase(nombre), paso.antes.crudo, `${donde}: la importación, deshecha`)
      expect(await repo.fotoDeAntesDeImportar()).toBeNull()
      await repo.restaurarInstantanea((await repo.instantaneas())[0]!.id)
      sonIguales(await enLaBase(nombre), debe.crudo, `${donde}: y restaurada`)
      deshechas++
    }
    const total = await variasDe(perfil, 0, { alPasar: mirar }, async ({ conLa2 }) => {
      for (const { quien, nombre, pestanas, debe } of conLa2) {
        for (const repo of pestanas) repo.cerrar()
        const otroDia = await abrir(nombre)
        sonIguales(otroDia.foto.crudo, debe.crudo, `${quien}: al abrirla otro día`)
        expect(otroDia.foto.calculo, quien).toEqual(debe.calculo)
        // Con la copia de uno, otro aparato cualquiera se queda exactamente como él.
        const { nombre: otro, debe: suyo } = conLa2.at(-1)!
        if (mismoCrudo(debe.crudo, suyo.crudo)) continue
        const elOtro = await abrir(otro)
        await elOtro.importar(await leida(textoCopia(await copiar(otroDia))), 'reemplazar')
        sonIguales(await enLaBase(otro), debe.crudo, `${quien}: en otro, al reemplazar`)
        await elOtro.deshacerUltimaImportacion()
        sonIguales(await enLaBase(otro), suyo.crudo, `${quien}: en otro, al deshacerlo`)
      }
    })
    // Al que solo importa copias suyas no le cambian nada.
    const unoSolo = 'aparatos' in PERFILES[perfil] && PERFILES[perfil].aparatos === 1
    expect(deshechas > 0, `${deshechas} de ${total.importaciones}`).toBe(!unoSolo)
  })

  const ALGUNOS: Perfil[] = ['general', 'uniones-dias', 'vaciados', 'choques', 'un-aparato']

  it.each(ALGUNOS)('«%s», con dos pestañas que no se avisan: nunca se guarda nada encima de lo que no se ha leído', async (perfil) => {
    vi.stubGlobal('BroadcastChannel', undefined)
    const total = await variasDe(perfil, 20, { pestanas: 2 }, async ({ conLa2 }) => {
      for (const { quien, nombre, pestanas, debe } of conLa2) {
        sonIguales(await enLaBase(nombre), debe.crudo, quien)
        for (const repo of pestanas) {
          await repo.recargar()
          sonIguales(repo.foto.crudo, debe.crudo, quien)
        }
      }
    })
    expect(total.atrasadas).toBeGreaterThan(10)
  })

  it.each(ALGUNOS)('«%s», cortándose la conexión antes o justo después de guardar: todo se guarda, y una sola vez', async (perfil) => {
    // Sin esperar entre un intento y el siguiente.
    vi.stubGlobal('setTimeout', (fn: () => void) => setImmediate(fn))
    const total = await variasDe(perfil, 40, { cortes: 0.3 }, async ({ conLa2 }) => {
      for (const { quien, nombre, pestanas, debe } of conLa2) {
        sonIguales(await enLaBase(nombre), debe.crudo, quien)
        sonIguales(pestanas[0]!.foto.crudo, debe.crudo, quien)
        expect(pestanas[0]!.incidencia).toBeNull()
      }
    })
    expect(total.cortes).toBeGreaterThan(10)
  })
})

/**
 * Entre que se anuncia y se confirma puede pasar un segundo o una semana, y hasta corregirse la hora del aparato. Se guarda lo anunciado,
 * con la fecha de cuando se confirma: tiene que verse lo mismo, y cambiar solo lo que se dijo.
 */
it.each(TODOS)('«%s»: un plan que se confirma más tarde hace lo que se anunció', (perfil) => {
  const az = crearAzar(5)
  const nadaNuevo = () => expect.unreachable('pide otro identificador')
  const MINUTO = 60_000
  let planes = 0
  for (let n = 60; planes < 400; n++) {
    repetir(historiaDe(perfil, n), (paso) => {
      if (paso.que !== 'gesto') return
      planes++
      const { antes, ensayo, T } = paso
      const luego = T + az.elige([-24 * 60, -60, 0, 0.001, 1, 60, 7 * 24 * 60]) * MINUTO
      const confirmado = ensayarAhora(antes.crudo, antes.calculo, () => ensayo.escritura, luego, nadaNuevo)
      expect(confirmado.efecto).toEqual(ensayo.efecto)
      expect(distintas(retrato(confirmado.calculo), retrato(ensayo.calculo))).toEqual([])
      expect(confirmado.calculo.derivado.avisos).toEqual(ensayo.calculo.derivado.avisos)
      // Y sin que pase el tiempo, lo guardado es exactamente lo mismo.
      const alMomento = ensayarAhora(antes.crudo, antes.calculo, () => ensayo.escritura, T, nadaNuevo)
      if (alMomento.T === T) sonIguales(alMomento.crudo, ensayo.crudo, `${paso.n}`)
    })
  }
})
