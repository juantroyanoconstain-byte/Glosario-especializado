/**
 * «Vaciar el glosario» (apartado 10 de DATOS-v2, criterio 20 del encargo). Es lo que más datos quita de una vez: aquí se comprueba que no se
 * puede sin la instantánea y sin la copia comprobada, que las tres vueltas atrás lo devuelven todo exactamente igual, que no viaja a otros
 * aparatos, y que cortarlo en cualquier sitio lo deja entero, hecho o sin hacer. Todos los datos son ficticios.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { esLoMismo, type LoGuardado } from '../../src/datos/comprobar-copia'
import { ErrorConexion } from '../../src/datos/errores'
import { crudoDesdeTablas } from '../../src/datos/estado'
import { textoCopia, type Copia } from '../../src/datos/formato2'
import { formularios } from '../../src/datos/formularios'
import type { CopiaLeida } from '../../src/datos/importacion'
import { AlmacenInstantaneas, nombreBaseInstantaneas, type Instantanea } from '../../src/datos/instantaneas'
import { crudoVacio, TABLAS_DEL_CRUDO } from '../../src/datos/nucleo/crudo'
import {
  fijarPreferida,
  mandarAPapelera,
  ponerExpresion,
  ponerVersiculo,
  reabrirCapitulo,
  terminarCapitulo,
  unirFamilia,
  vaciarPapelera,
} from '../../src/datos/nucleo/gestos'
import { guardarPosicion, leerPosicion } from '../../src/datos/posicion-biblia'
import { tocaRecordarCopia } from '../../src/datos/recordatorio'
import type { Repositorio } from '../../src/datos/repositorio'
import { ErrorVaciadoCaducado, type PruebaDeCopia, type VaciadoPreparado } from '../../src/datos/vaciar'
import type { Listas } from '../../src/dominio/tipos'
import { textoCopiaV1 } from '../datos/v1/cargar'
import { antesDeCadaEscritura, FALLOS, fallarEn, sinFallos, type Fallo } from './ayudas-cortes'
import { listasAlAzar } from './ayudas-formato2'
import { abrir, borrarBase, cierreForzado, conDatos, conexion, copiaDeOtro, DIA, leida, limpiarTrasPrueba, nombreNuevo, nombres, tresImportaciones } from './ayudas-repositorio'
import { crearAzar } from './nucleo/banco/azar'
import { inventar, PERFILES, type Perfil } from './nucleo/banco/generador'
import { crudoDe } from './nucleo/banco/mundo'

/** El localStorage de un navegador inventado. */
class Navegador {
  readonly datos = new Map<string, string>()
  get length(): number {
    return this.datos.size
  }
  key = (i: number): string | null => [...this.datos.keys()][i] ?? null
  getItem = (clave: string): string | null => this.datos.get(clave) ?? null
  setItem = (clave: string, valor: string): void => void this.datos.set(clave, valor)
  removeItem = (clave: string): void => void this.datos.delete(clave)
}

beforeEach(() => vi.stubGlobal('localStorage', new Navegador()))
afterEach(() => {
  sinFallos()
  vi.unstubAllGlobals()
  limpiarTrasPrueba()
})

const lucas = (capitulo: number, versiculo: string) => ({ libro: 'lucas', capitulo, versiculo })
const LISTAS: Listas = { tiposAutor: ['Tipo de autor inventado'], tiposDocumento: ['Tipo de documento inventado'] }
const termino = (repo: Repositorio, nombre: string) => repo.guardar('terminos', null, { nombre, variantes: [] })

/** Un glosario con algo de todo: también papelera, lo que ya se vació de ella y tipos propios. */
async function completo(repo: Repositorio): Promise<void> {
  const [uno, dos] = [await conDatos(repo, 'palabra uno'), await conDatos(repo, 'palabra dos')]
  const [tres, cuatro, cinco, expresion, enLaPapelera, vaciado] = [
    await termino(repo, 'palabra tres'),
    await termino(repo, 'palabra cuatro'),
    await termino(repo, 'palabra cinco'),
    await termino(repo, 'palabra uno y palabra dos'),
    await termino(repo, 'palabra de la papelera'),
    await termino(repo, 'palabra ya vaciada'),
  ]
  const edicion = { obraId: uno.definicion.obraId!, titulo: '', traductor: '', editorial: 'Editorial Ficticia', lugar: '', anio: '1999', detalles: '', url: '' }
  await repo.guardar('ediciones', null, edicion)
  for (const gesto of [
    mandarAPapelera('terminos', vaciado.id),
    vaciarPapelera(),
    mandarAPapelera('terminos', enLaPapelera.id),
    fijarPreferida(uno.definicion.id, uno.termino.id, true),
    ponerVersiculo(uno.termino.id, lucas(3, '2'), false),
    ponerVersiculo(dos.termino.id, lucas(4, '1'), false),
    unirFamilia(uno.termino.id, dos.termino.id),
    unirFamilia(dos.termino.id, tres.id),
    unirFamilia(cuatro.id, cinco.id),
    ponerExpresion(expresion.id, uno.termino.id),
    ponerExpresion(expresion.id, dos.termino.id),
    terminarCapitulo('lucas', 3),
    terminarCapitulo('lucas', 4),
    reabrirCapitulo('lucas', 4),
  ]) {
    await repo.hacer(gesto)
  }
  await repo.guardarListas(LISTAS)
}
const QUITA = {
  ...{ terminos: 6, definiciones: 2, autores: 2, obras: 2, ediciones: 1, papelera: 1 },
  ...{ versiculos: 2, familias: 2, expresiones: 1, capitulos: 1 },
}

const loGuardado = (repo: Repositorio): LoGuardado => ({ crudo: repo.foto.crudo, listas: repo.listasPersonalizadas })
/** Lo que hay de verdad en la base, sin pasar por el repositorio. */
async function enLaBase(nombre: string): Promise<LoGuardado> {
  const bd = conexion(nombre)
  const filas = new Map(await Promise.all(TABLAS_DEL_CRUDO.map(async (tabla) => [tabla, await bd.table<{ id: string }>(tabla).toArray()] as const)))
  return { crudo: crudoDesdeTablas((tabla) => filas.get(tabla) ?? []), listas: (await bd.table('ajustes').get('listas'))?.valor ?? null }
}
/** Todas las instantáneas de la base, también las pendientes. */
const todasLasInstantaneas = (nombre: string) => conexion(nombreBaseInstantaneas(nombre)).table<Instantanea>('instantaneas').toArray()
const cuales = async (repo: Repositorio) => (await repo.instantaneas()).map((i) => i.id)

/** Lo que hace el dueño antes de escribir VACIAR: guarda la copia, vuelve a elegir el archivo y la app lo comprueba. */
async function guardarYComprobar(repo: Repositorio): Promise<{ preparado: VaciadoPreparado; prueba: PruebaDeCopia; texto: string }> {
  const preparado = await repo.prepararVaciado()
  const { texto } = preparado.copia
  return { preparado, prueba: await probar(repo, texto), texto }
}
async function probar(repo: Repositorio, texto: string): Promise<PruebaDeCopia> {
  const comprobacion = await repo.comprobarCopia(texto)
  if (!comprobacion.igual) throw new Error(comprobacion.frase)
  return comprobacion.prueba
}
/** De principio a fin. */
async function vaciarEntero(repo: Repositorio): Promise<{ instantanea: string; texto: string }> {
  const { preparado, prueba, texto } = await guardarYComprobar(repo)
  return { instantanea: await repo.vaciar(preparado, prueba), texto }
}

const VACIO: LoGuardado = { crudo: crudoVacio(), listas: LISTAS }

describe('vaciar', () => {
  it('dice con números lo que va a quitar, y lo quita todo de una vez, sin dejar marcas', async () => {
    const nombre = nombreNuevo('vaciar')
    const repo = await abrir(nombre)
    await completo(repo)
    const { preparado, prueba } = await guardarYComprobar(repo)
    expect(preparado.quita).toEqual(QUITA)
    expect(repo.foto.crudo.marcas.size).toBe(1)

    const antes = repo.revision
    const avisos: string[] = []
    repo.suscribir((origen) => avisos.push(origen))
    await repo.vaciar(preparado, prueba)
    expect(loGuardado(repo)).toEqual(VACIO)
    expect(await enLaBase(nombre)).toEqual(VACIO)
    expect(repo.revision, 'en una sola transacción').toBe(antes + 1)
    expect(avisos).toEqual(['aqui'])
    expect(loGuardado(await abrir(nombre))).toEqual(VACIO)
  })

  it('un versículo apuntado en dos aparatos, en uno con la misma forma y en el otro con otra, se cuenta una vez', async () => {
    const [repo, otro] = [await abrir(), await abrir()]
    const { id } = await termino(repo, 'palabra ficticia')
    await otro.importar(await leida(await repo.exportar()), 'fusionar')
    await repo.hacer(ponerVersiculo(id, lucas(3, '2'), false))
    await otro.hacer(ponerVersiculo(id, lucas(3, '2'), true))
    await repo.importar(await leida(await otro.exportar()), 'fusionar')
    expect(repo.estado.versiculos.size).toBe(2)
    expect((await repo.prepararVaciado()).quita).toMatchObject({ terminos: 1, versiculos: 1 })
  })

  it('conserva los ajustes, las listas de tipos y las instantáneas; y ya no hay importación que deshacer ni sitio en el que seguir', async () => {
    const nombre = nombreNuevo('conserva')
    const { repo, lista } = await tresImportaciones(nombre)
    await completo(repo)
    await repo.guardarAjuste('de prueba', { algo: 'mío' })
    guardarPosicion(lucas(3, '2'))
    expect(await repo.ultimaImportacion()).not.toBeNull()

    const { instantanea } = await vaciarEntero(repo)
    expect(repo.listasPersonalizadas).toEqual(LISTAS)
    expect(repo.ajuste('de prueba')).toEqual({ algo: 'mío' })
    expect(leerPosicion()).toBeNull()
    expect(await repo.ultimaImportacion()).toBeNull()
    await expect(repo.deshacerUltimaImportacion()).rejects.toThrow('No hay ninguna importación que deshacer.')
    // La de antes de vaciar es una más: quedan las tres últimas.
    const [laDeAntes, ...otras] = await repo.instantaneas()
    expect(laDeAntes).toMatchObject({ id: instantanea, motivo: 'vaciar', detalle: 'Antes de vaciar el glosario', resumen: { terminos: 7, papelera: 1 } })
    expect(otras.map((i) => i.id)).toEqual(lista.slice(0, 2).map((i) => i.id))
    expect(await todasLasInstantaneas(nombre)).toHaveLength(3)
  })

  it('no pide después una copia del glosario vacío: la que se comprobó lo lleva todo. Y en cuanto se apunta algo, vuelve a contar', async () => {
    const repo = await abrir()
    await completo(repo)
    const { preparado, prueba } = await guardarYComprobar(repo)
    await repo.vaciar(preparado, prueba)
    const copia = { cuando: preparado.copia.cuando, dias: 0, alDia: true }
    expect(repo.situacionDeLasCopias()).toEqual({ ultima: copia, comprobada: copia, ultimaComprobada: true })
    const toca = () => {
      const dato = (clave: string) => repo.ajuste<number>(clave) ?? null
      const de = { ultimaCopia: dato('ultimaCopia'), ultimoCambio: dato('ultimoCambio'), ultimoCambioCopiado: dato('ultimoCambioCopiado') }
      return tocaRecordarCopia({ ...de, primerCambio: dato('primerCambio'), pospuestoHasta: null, ahora: Date.now() + 8 * DIA })
    }
    expect(toca()).toBe(false)
    await termino(repo, 'palabra de después')
    expect(toca()).toBe(true)
    expect(repo.situacionDeLasCopias()).toMatchObject({ ultima: { alDia: false }, comprobada: { alDia: false } })
  })

  it('otro toque no lo hace dos veces', async () => {
    const nombre = nombreNuevo('dos-toques')
    const repo = await abrir(nombre)
    await completo(repo)
    const { preparado, prueba } = await guardarYComprobar(repo)
    const [uno, otro] = await Promise.all([repo.vaciar(preparado, prueba), repo.vaciar(preparado, prueba)])
    expect(otro).toBe(uno)
    expect((await todasLasInstantaneas(nombre)).map((i) => i.id)).toEqual([uno])
  })
})

// ---------------------------------------------------------------------------
// Volver atrás
// ---------------------------------------------------------------------------

const VUELTAS: [que: string, volver: (repo: Repositorio, de: { instantanea: string; texto: string }) => Promise<unknown>][] = [
  ['«Restaurar» la instantánea', (repo, { instantanea }) => repo.restaurarInstantanea(instantanea)],
  ['«Reemplazar» con la copia', async (repo, { texto }) => repo.importar(await leida(texto), 'reemplazar', 'mi-copia.json')],
  ['«Fusionar» la copia', async (repo, { texto }) => repo.importar(await leida(texto), 'fusionar', 'mi-copia.json')],
]

describe.each(VUELTAS)('volver atrás: %s', (_que, volver) => {
  /** Vacía, vuelve atrás y mira que esté todo exactamente igual: en esta pestaña, en la base y al abrir otra vez. */
  async function idaYVuelta(nombre: string, repo: Repositorio, que: string): Promise<void> {
    const antes = loGuardado(repo)
    const vaciado = await vaciarEntero(repo)
    expect(repo.foto.crudo.terminos.size + repo.foto.crudo.marcas.size, que).toBe(0)
    await volver(repo, vaciado)
    expect(esLoMismo(loGuardado(repo), antes), que).toBe(true)
    expect(esLoMismo(await enLaBase(nombre), antes), que).toBe(true)
  }

  it('un glosario con algo de todo, y otra vez', async () => {
    const nombre = nombreNuevo('ida-y-vuelta')
    const repo = await abrir(nombre)
    await completo(repo)
    const antes = loGuardado(repo)
    await idaYVuelta(nombre, repo, 'la primera vez')
    await idaYVuelta(nombre, repo, 'la segunda')
    expect(esLoMismo(loGuardado(await abrir(nombre)), antes)).toBe(true)
  })

  it('lo que viene de la 1.0.0', async () => {
    const nombre = nombreNuevo('ida-y-vuelta-v1')
    const repo = await abrir(nombre)
    for (const foto of ['a', 'b'] as const) {
      await repo.importar(await leida(textoCopiaV1(foto)), 'reemplazar')
      await idaYVuelta(nombre, repo, `la foto «${foto}»`)
    }
  })

  // Lo que acaban teniendo guardado los aparatos de las historias del banco: papelera, uniones, vaciados, copias cruzadas y dañadas…
  it.each(Object.keys(PERFILES) as Perfil[])('lo que deja una historia al azar: «%s»', async (perfil) => {
    const nombre = nombreNuevo('ida-y-vuelta-banco')
    const repo = await abrir(nombre)
    for (let n = 0; n < 2; n++) {
      const semilla = PERFILES[perfil].desde + n
      const { mundo } = inventar(perfil, semilla)
      const listas = listasAlAzar(crearAzar(semilla))
      for (const [i, aparato] of mundo.aparatos.entries()) {
        const crudo = crudoDe(aparato)
        if (TABLAS_DEL_CRUDO.every((tabla) => crudo[tabla].size === 0)) continue
        await repo.importar({ crudo, listas }, 'reemplazar')
        await idaYVuelta(nombre, repo, `semilla ${semilla}, aparato ${i}`)
      }
    }
  })
})

describe('no es un borrado: no viaja', () => {
  it('la copia de un aparato vaciado no quita nada en otro, y la del otro le trae todo', async () => {
    const [aqui, otro] = [await abrir(), await abrir()]
    await completo(aqui)
    await otro.importar(await leida(await aqui.exportar()), 'fusionar', 'de-aqui.json')
    await conDatos(otro, 'palabra del otro')
    const antes = loGuardado(otro)
    await vaciarEntero(aqui)
    await conDatos(aqui, 'palabra de empezar de cero')

    const { cambios, gano } = await otro.importar(await leida(await aqui.exportar()), 'fusionar', 'del-vaciado.json')
    expect(cambios).toBe(true)
    expect([...gano!.contenido.values(), ...gano!.existencia.values(), ...gano!.apuntes.values()].every((lado) => lado === 'llega')).toBe(true)
    for (const tabla of TABLAS_DEL_CRUDO) {
      for (const [id, registro] of antes.crudo[tabla]) expect(otro.foto.crudo[tabla].get(id)).toEqual(registro)
    }
    expect(otro.foto.crudo.terminos.size).toBe(antes.crudo.terminos.size + 1)

    await aqui.importar(await leida(await otro.exportar()), 'fusionar', 'del-otro.json')
    expect(esLoMismo(loGuardado(aqui), loGuardado(otro))).toBe(true)
  })

  it('fusionar una copia vacía no cambia nada', async () => {
    const [vacio, otro] = [await abrir(), await abrir()]
    await completo(otro)
    await completo(vacio)
    await vaciarEntero(vacio)
    const antes = otro.foto
    expect(await otro.importar(await leida(await vacio.exportar()), 'fusionar', 'vacia.json')).toMatchObject({ cambios: false })
    expect(otro.foto).toBe(antes)
  })
})

// ---------------------------------------------------------------------------
// Negarse
// ---------------------------------------------------------------------------

/** Comprueba que mientras se hace eso no cambia nada: ni lo guardado ni las instantáneas que se ven. */
async function sinCambiarNada(nombre: string, repo: Repositorio, hacer: () => Promise<unknown>): Promise<void> {
  const antes = { base: await enLaBase(nombre), instantaneas: await cuales(repo) }
  await hacer()
  expect(esLoMismo(await enLaBase(nombre), antes.base)).toBe(true)
  expect(esLoMismo(loGuardado(repo), antes.base)).toBe(true)
  expect(await cuales(repo)).toEqual(antes.instantaneas)
}

describe('no se puede vaciar sin la instantánea y sin la copia comprobada', () => {
  const FALTA_ALGO = 'Para vaciar el glosario hay que guardar antes una copia y comprobarla. No se ha vaciado nada.'

  it('ni lo deja el tipo ni, saltándoselo, el código', async () => {
    const nombre = nombreNuevo('sin-nada')
    const [repo, otra] = [await abrir(nombre), await abrir(nombre)]
    await completo(repo)
    await otra.recargar()
    const { preparado, prueba, texto } = await guardarYComprobar(repo)
    await otra.recargar()
    const deOtra = { preparado: await otra.prepararVaciado(), prueba: await probar(otra, texto) }
    await repo.recargar()
    await sinCambiarNada(nombre, repo, async () => {
      // Lo que está mal escrito a propósito lo comprueba `npm run tipos`: si un día se dejara escribir, avisaría.
      const sinNada: (() => Promise<string>)[] = [
        // @ts-expect-error: sin nada
        () => repo.vaciar(),
        // @ts-expect-error: sin la prueba
        () => repo.vaciar(preparado),
        // @ts-expect-error: una prueba inventada
        () => repo.vaciar(preparado, {}),
        // @ts-expect-error: lo que dice la comprobación, en vez de la prueba
        () => repo.vaciar(preparado, { igual: true, frase: '' }),
        // @ts-expect-error: lo preparado, inventado
        () => repo.vaciar({ copia: preparado.copia, quita: preparado.quita }, prueba),
        // @ts-expect-error: cambiados
        () => repo.vaciar(prueba, preparado),
        // Con el tipo bueno, pero no los que dio este repositorio.
        () => repo.vaciar(structuredClone(preparado), prueba),
        () => repo.vaciar({ ...preparado }, prueba),
        () => repo.vaciar(preparado, structuredClone(prueba)),
        () => repo.vaciar(deOtra.preparado, prueba),
        () => repo.vaciar(preparado, deOtra.prueba),
      ]
      for (const [i, vaciar] of sinNada.entries()) await expect(vaciar(), `caso ${i}`).rejects.toThrow(FALTA_ALGO)
    })
    // Y con lo suyo, sí.
    await repo.vaciar(preparado, prueba)
    expect(await enLaBase(nombre)).toEqual(VACIO)
  })

  it('una copia que no es la de ahora no da ninguna prueba', async () => {
    const repo = await abrir()
    await completo(repo)
    const { copia } = await repo.prepararVaciado()
    const otro = await abrir()
    await conDatos(otro)
    for (const texto of ['', copia.texto.slice(0, -100), copia.texto.replace('palabra uno', 'palabra una'), textoCopia(await otro.exportar())]) {
      expect(await repo.comprobarCopia(texto)).not.toHaveProperty('prueba')
    }
    expect(await repo.comprobarCopia(copia.texto)).toHaveProperty('prueba')
  })

  it('si ya está vacío, lo dice', async () => {
    const nombre = nombreNuevo('ya-vacio')
    const repo = await abrir(nombre)
    await expect(repo.prepararVaciado()).rejects.toThrow('El glosario de este aparato ya está vacío: no hay nada que quitar.')
    // Pero si lo único que queda son las marcas de lo que ya se vació de la papelera, se puede: también se quitan.
    await repo.hacer(mandarAPapelera('terminos', (await termino(repo, 'palabra ficticia')).id))
    await repo.hacer(vaciarPapelera())
    const { preparado, prueba } = await guardarYComprobar(repo)
    expect(new Set(Object.values(preparado.quita))).toEqual(new Set([0]))
    await repo.vaciar(preparado, prueba)
    expect(await enLaBase(nombre)).toEqual({ crudo: crudoVacio(), listas: null })
  })

  it('si la copia no sale bien, no se empieza: dice qué falla, y no deja una instantánea a medias', async () => {
    const nombre = nombreNuevo('copia-mala')
    const repo = await abrir(nombre)
    const { id } = await termino(repo, 'palabra ficticia')
    // Algo que el lector no admite: no debería pasar nunca.
    await conexion(nombre).table('terminos').update(id, { variantes: 'esto no es una lista' })
    await repo.recargar()
    await expect(repo.prepararVaciado()).rejects.toThrow(
      /^No se puede vaciar el glosario sin una copia buena\. Esta copia no ha salido bien: algo falla en el término «palabra ficticia»/,
    )
    expect(await todasLasInstantaneas(nombre)).toEqual([])
    expect(repo.estado.terminos.size).toBe(1)
  })
})

describe('si cambia algo por el camino, no se vacía nada', () => {
  const CADUCADO = 'Mientras tanto cambió algo en tus datos (quizá en otra pestaña o ventana), y tu copia no lo lleva: no se ha vaciado nada. Empieza de nuevo.'
  const llamado = (repo: Repositorio, nombre: string) => [...repo.estado.terminos.values()].find((t) => t.nombre === nombre)!.id
  /** Cada vez, un cambio distinto. */
  const CAMBIOS: [que: string, cambiar: (repo: Repositorio, vez: 0 | 1) => Promise<unknown>][] = [
    ['un término nuevo', (repo, vez) => termino(repo, `palabra de última hora ${vez}`)],
    ['un versículo', (repo, vez) => repo.hacer(ponerVersiculo(llamado(repo, 'palabra tres'), lucas(5, ['1', '2'][vez]!), false))],
    ['algo a la papelera', (repo, vez) => repo.hacer(mandarAPapelera('terminos', llamado(repo, ['palabra tres', 'palabra cuatro'][vez]!)))],
    ['las listas de tipos', (repo, vez) => repo.guardarListas({ tiposAutor: [`Tipo ${vez}`], tiposDocumento: [] })],
    ['una importación', async (repo, vez) => repo.importar(await leida(textoCopiaV1((['a', 'b'] as const)[vez])), 'fusionar', 'otra.json')],
  ]

  // Sin que la otra pestaña avise a esta: lo tiene que ver en la base.
  beforeEach(() => vi.stubGlobal('BroadcastChannel', undefined))

  describe.each(CAMBIOS)('%s', (_que, cambiar) => {
    it.each(['en esta pestaña', 'en otra'])('%s', async (donde) => {
      const nombre = nombreNuevo('por-el-camino')
      const { repo } = await tresImportaciones(nombre)
      await completo(repo)
      const cambiarlo = async (vez: 0 | 1) => {
        if (donde === 'en esta pestaña') return void (await cambiar(repo, vez))
        const otra = await abrir(nombre)
        await cambiar(otra, vez)
        otra.cerrar()
      }
      const { preparado, prueba } = await guardarYComprobar(repo)
      await cambiarlo(0)
      const queda = await enLaBase(nombre)
      const seVen = (await todasLasInstantaneas(nombre)).filter((i) => !i.pendiente).map((i) => i.id)
      await expect(repo.vaciar(preparado, prueba)).rejects.toThrow(new ErrorVaciadoCaducado())
      expect(new ErrorVaciadoCaducado().message).toBe(CADUCADO)
      expect(esLoMismo(await enLaBase(nombre), queda)).toBe(true)
      // La pestaña ya ve lo que hay, y las instantáneas buenas siguen siendo las mismas.
      expect(esLoMismo(loGuardado(repo), queda)).toBe(true)
      expect(new Set(await cuales(repo))).toEqual(new Set(seVen))

      // Entre preparar y comprobar: la copia preparada ya no es la de ahora.
      const segundo = await repo.prepararVaciado()
      await cambiarlo(1)
      if (donde === 'en esta pestaña') expect(await repo.comprobarCopia(segundo.copia.texto)).toMatchObject({ igual: false })
      // Y una prueba nueva no vale con lo preparado antes, ni lo preparado ahora con una prueba de antes.
      const { preparado: tercero, prueba: laTercera } = await guardarYComprobar(repo)
      await expect(repo.vaciar(segundo, laTercera)).rejects.toThrow(CADUCADO)
      await expect(repo.vaciar(tercero, prueba)).rejects.toThrow(CADUCADO)
      const antes = loGuardado(repo)
      await repo.importar(await leida(tercero.copia.texto), 'reemplazar')
      expect(esLoMismo(loGuardado(repo), antes), 'no se ha perdido nada').toBe(true)

      // Empezando de nuevo, sí; y la copia lleva lo que cambió.
      const { instantanea } = await vaciarEntero(repo)
      expect((await enLaBase(nombre)).crudo).toEqual(crudoVacio())
      await repo.restaurarInstantanea(instantanea)
      expect(esLoMismo(loGuardado(repo), antes)).toBe(true)
    })
  })

  it('si se vacía en las dos pestañas a la vez, la segunda dice que ya está vacío', async () => {
    const nombre = nombreNuevo('las-dos')
    const [una, otra] = [await abrir(nombre), await abrir(nombre)]
    await completo(una)
    await otra.recargar()
    const deUna = await guardarYComprobar(una)
    await otra.recargar()
    const deOtra = await guardarYComprobar(otra)
    const instantanea = await una.vaciar(deUna.preparado, deUna.prueba)
    await expect(otra.vaciar(deOtra.preparado, deOtra.prueba)).rejects.toThrow('El glosario de este aparato ya está vacío: no hay nada que quitar.')
    expect(loGuardado(otra)).toEqual(VACIO)
    expect(await cuales(otra)).toEqual([instantanea])
    // Lo que se escriba después en cualquiera de las dos se guarda con normalidad.
    await termino(otra, 'palabra de después')
    await una.recargar()
    expect(nombres(una)).toEqual(['palabra de después'])
  })

  it('la pantalla se entera de que en la otra cambió algo, pero no de que ha cambiado nada si no es así', async () => {
    const nombre = nombreNuevo('se-entera')
    const repo = await abrir(nombre)
    await completo(repo)
    const avisos: string[] = []
    repo.suscribir((origen) => avisos.push(origen))
    const { preparado } = await guardarYComprobar(repo)
    // Solo lo que anota la comprobación.
    expect(avisos.splice(0)).toEqual(['aqui'])
    const otra = await abrir(nombre)
    await termino(otra, 'palabra de la otra')
    await repo.prepararVaciado()
    expect(avisos.splice(0)).toEqual(['otra-pestana'])
    const prueba = await probar(repo, await repo.exportar().then(textoCopia))
    avisos.length = 0
    await otra.recargar()
    await termino(otra, 'otra palabra de la otra')
    await expect(repo.vaciar(preparado, prueba)).rejects.toThrow(CADUCADO)
    expect(avisos).toEqual(['otra-pestana'])
    expect(nombres(repo)).toEqual(expect.arrayContaining(['palabra de la otra', 'otra palabra de la otra']))
  })

  it('volver atrás y repetir con lo de antes no vale: hay que empezar de nuevo', async () => {
    const repo = await abrir()
    await completo(repo)
    const { preparado, prueba } = await guardarYComprobar(repo)
    const antes = loGuardado(repo)
    await repo.restaurarInstantanea(await repo.vaciar(preparado, prueba))
    await expect(repo.vaciar(preparado, prueba)).rejects.toThrow(CADUCADO)
    expect(esLoMismo(loGuardado(repo), antes)).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Que falle algo por el camino
// ---------------------------------------------------------------------------

let hecho: LoGuardado | null = null
/** Lo mismo que deja `completo`, ya hecho: para ponerlo muchas veces con una sola importación. */
async function yaCompleto(): Promise<LoGuardado> {
  if (!hecho) {
    const repo = await abrir()
    await completo(repo)
    hecho = loGuardado(repo)
  }
  return hecho
}

/** Tres instantáneas buenas de antes y un glosario con algo de todo, con la copia ya comprobada. `podada`: otra pestaña quitó la pendiente. */
async function aPuntoDeVaciar(podada = false) {
  const nombre = nombreNuevo('a-punto')
  const repo = await abrir(nombre)
  for (const palabra of ['palabra de antes', 'otra palabra de antes']) await repo.importar(await copiaDeOtro(palabra), 'reemplazar', `${palabra}.json`)
  const antes = await yaCompleto()
  await repo.importar(antes, 'reemplazar', 'completo.json')
  const buenas = await cuales(repo)
  expect(buenas).toHaveLength(3)
  const listo = await guardarYComprobar(repo)
  if (podada) (await abrir(nombre)).cerrar()
  expect((await todasLasInstantaneas(nombre)).filter((i) => i.pendiente)).toHaveLength(podada ? 0 : 1)
  return { nombre, repo, antes, buenas, ...listo }
}

/** Lo que tiene que quedar siempre: todo o nada, y las tres instantáneas buenas (o las dos últimas y la de antes de vaciar). */
async function comprobarQueQuedaEntero({ nombre, repo, antes, buenas }: Awaited<ReturnType<typeof aPuntoDeVaciar>>, que: string): Promise<'sí' | 'no'> {
  const base = await enLaBase(nombre)
  const vacio = esLoMismo(base, VACIO)
  expect(vacio || esLoMismo(base, antes), `${que}: queda a medias`).toBe(true)
  const seVen = await repo.instantaneas()
  if (!vacio) {
    expect(seVen.map((i) => i.id), `${que}: no se hizo, y las instantáneas son otras`).toEqual(buenas)
    return 'no'
  }
  expect(seVen.map((i) => i.id).slice(1), `${que}: se hizo, y falta alguna de las de antes`).toEqual(buenas.slice(0, 2))
  expect(seVen[0], que).toMatchObject({ motivo: 'vaciar' })
  await repo.restaurarInstantanea(seVen[0]!.id)
  expect(esLoMismo(await enLaBase(nombre), antes), `${que}: la instantánea no lo devuelve todo`).toBe(true)
  return 'sí'
}

/** Al reintentar, la app espera un poco cada vez: aquí, nada. */
function sinEsperas(): void {
  const deVerdad = globalThis.setTimeout
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((hacer: () => void) => deVerdad(hacer, 0)) as typeof setTimeout)
}

// Las escrituras son: mirar que sigue ahí la instantánea que se guardó al prepararlo (o guardar otra, si no está), los datos, y quitar la
// instantánea que sobra. Se vacía si se llega a guardar la de los datos, se entere la app o no.
describe.each<{ que: string; podada: boolean; seHace: Record<Fallo, string> }>([
  {
    que: 'con la instantánea que se guardó al prepararlo',
    podada: false,
    seHace: {
      'se cierra': 'no no sí',
      'se corta': 'sí sí sí',
      'se corta después de guardar': 'sí sí sí',
      'no vuelve': 'no no sí',
      'no vuelve después de guardar': 'no sí sí',
      'no cabe': 'sí no sí',
    },
  },
  {
    que: 'si otra pestaña la había quitado',
    podada: true,
    seHace: {
      'se cierra': 'no no no sí',
      'se corta': 'sí sí sí sí',
      'se corta después de guardar': 'sí sí sí sí',
      'no vuelve': 'no no no sí',
      'no vuelve después de guardar': 'no no sí sí',
      'no cabe': 'sí no no sí',
    },
  },
])('cortar al vaciar lo deja todo como estaba, o hecho del todo: $que', ({ podada, seHace }) => {
  beforeEach(sinEsperas)

  it('sin fallos, son esas escrituras', async () => {
    const { repo, preparado, prueba } = await aPuntoDeVaciar(podada)
    const van = fallarEn(0)
    await repo.vaciar(preparado, prueba)
    expect(van()).toBe(podada ? 4 : 3)
  })

  it.each(FALLOS)('%s', async (fallo) => {
    const seHizo: string[] = []
    for (let cual = 1; cual <= (podada ? 4 : 3); cual++) {
      for (const despues of ['reintentar', 'abrir otra vez'] as const) {
        // Con la app cerrada, no hay quien reintente.
        if (fallo === 'se cierra' && despues === 'reintentar') continue
        const que = `«${fallo}» en la escritura ${cual}, y ${despues}`
        const escena = await aPuntoDeVaciar(podada)
        const { nombre, repo, preparado, prueba } = escena
        guardarPosicion(lucas(3, '2'))
        fallarEn(cual, fallo)
        const dicho = await repo.vaciar(preparado, prueba).catch((err: Error) => err)
        sinFallos()

        // Lo que dice es verdad; o que no lo sabe, y hay que recargar.
        const vacio = esLoMismo(await enLaBase(nombre), VACIO)
        const loSabe = !(dicho instanceof ErrorConexion)
        if (fallo !== 'se cierra' && loSabe) expect(typeof dicho === 'string', `${que}: ${String(dicho)}`).toBe(vacio)
        // Si se vació, aunque no se sepa, no queda sitio en el que seguir. Y si seguro que no, sigue ahí.
        if (fallo !== 'se cierra' && (vacio || loSabe)) expect(leerPosicion(), `${que}: el sitio de la Biblia`).toEqual(vacio ? null : lucas(3, '2'))
        if (despues === 'reintentar') {
          const instantanea = await repo.vaciar(preparado, prueba)
          if (typeof dicho === 'string') expect(instantanea, que).toBe(dicho)
          expect(await comprobarQueQuedaEntero(escena, que), que).toBe('sí')
        } else {
          repo.cerrar()
          seHizo.push(await comprobarQueQuedaEntero({ ...escena, repo: await abrir(nombre) }, que))
        }
        expect((await todasLasInstantaneas(nombre)).length, `${que}: sobran instantáneas`).toBeLessThanOrEqual(4)
      }
    }
    expect(seHizo.join(' ')).toBe(seHace[fallo])
  })
})

describe('cortar antes, mientras se prepara o se comprueba, no cambia nada, y se puede seguir', () => {
  beforeEach(sinEsperas)

  it.each(FALLOS)('al prepararlo la primera vez, y al volver a prepararlo con otros datos: %s', async (fallo) => {
    // La primera vez se guarda la instantánea; la segunda se mira la de antes, se quita y se guarda otra.
    for (const [veces, escrituras] of [
      [0, 1],
      [1, 3],
    ] as const) {
      for (let cual = 1; cual <= escrituras; cual++) {
        const que = `«${fallo}» en la escritura ${cual} de ${escrituras}`
        const nombre = nombreNuevo('al-preparar')
        const { repo, lista } = await tresImportaciones(nombre)
        if (veces === 1) {
          await repo.prepararVaciado()
          await conDatos(repo, 'palabra de entretanto')
        }
        const buenas = lista.map((i) => i.id)
        const antes = loGuardado(repo)
        const van = fallarEn(cual, fallo)
        const dicho = await repo.prepararVaciado().catch((err: Error) => err)
        sinFallos()
        expect(van(), que).toBeGreaterThanOrEqual(cual)
        if (fallo === 'no cabe' && cual === escrituras) {
          expect((dicho as Error).message).toBe(
            'No queda espacio en este dispositivo para guardar la instantánea de seguridad, así que no se cambió nada. Libera espacio en el dispositivo y vuelve a intentarlo.',
          )
        }
        expect(esLoMismo(await enLaBase(nombre), antes), que).toBe(true)
        expect(await cuales(repo), que).toEqual(buenas)
        if (fallo === 'se cierra') {
          repo.cerrar()
          expect(await cuales(await abrir(nombre)), que).toEqual(buenas)
          continue
        }
        const { instantanea } = await vaciarEntero(repo)
        expect(await cuales(repo), que).toEqual([instantanea, ...buenas.slice(0, 2)])
        expect((await todasLasInstantaneas(nombre)).length, `${que}: sobran instantáneas`).toBeLessThanOrEqual(4)
        await repo.restaurarInstantanea(instantanea)
        expect(esLoMismo(await enLaBase(nombre), antes), que).toBe(true)
      }
    }
  })

  it.each(FALLOS.filter((fallo) => fallo !== 'se cierra'))('al comprobar la copia: %s. Lo que dice del archivo sigue siendo verdad, y la prueba vale', async (fallo) => {
    const nombre = nombreNuevo('al-comprobar')
    const repo = await abrir(nombre)
    await completo(repo)
    const preparado = await repo.prepararVaciado()
    const van = fallarEn(1, fallo)
    const comprobacion = await repo.comprobarCopia(preparado.copia.texto)
    sinFallos()
    expect(van()).toBeGreaterThanOrEqual(1)
    if (!comprobacion.igual) throw new Error(comprobacion.frase)
    expect(comprobacion.anotada).toBe(fallo.startsWith('se corta'))
    await repo.vaciar(preparado, comprobacion.prueba)
    expect(await enLaBase(nombre)).toEqual(VACIO)
    expect(repo.situacionDeLasCopias()).toMatchObject({ comprobada: { dias: 0, alDia: true }, ultimaComprobada: true })
  })

  it('empezar muchas veces y dejarlo no llena el aparato de instantáneas ni quita ninguna de las buenas', async () => {
    const nombre = nombreNuevo('muchas-veces')
    const { repo, lista } = await tresImportaciones(nombre)
    for (let vez = 0; vez < 5; vez++) {
      await conDatos(repo, `palabra ${vez}`)
      const [uno, otro] = [await repo.prepararVaciado(), await repo.prepararVaciado()]
      expect(otro.copia.texto === uno.copia.texto || otro.copia.cuando > uno.copia.cuando).toBe(true)
      expect(await repo.instantaneas()).toEqual(lista)
      expect((await todasLasInstantaneas(nombre)).filter((i) => i.pendiente)).toHaveLength(1)
    }
    // La que quedó a medias no se ve nunca, y se quita sola al abrir la app después de cualquier otro cambio.
    await conDatos(repo, 'otra palabra')
    repo.cerrar()
    expect(await (await abrir(nombre)).instantaneas()).toEqual(lista)
    expect(await todasLasInstantaneas(nombre)).toHaveLength(3)
  })
})

describe('dos pestañas', () => {
  beforeEach(() => vi.stubGlobal('BroadcastChannel', undefined))

  it('si la otra solo anota algo suyo, antes o justo mientras se vacía, se vacía igual', async () => {
    const escena = await aPuntoDeVaciar()
    const { nombre, repo, preparado, prueba } = escena
    const otra = await abrir(nombre)
    await otra.guardarAjuste('de prueba', 'antes')
    const cuenta = antesDeCadaEscritura(nombre, async (vez) => void (vez <= 2 && (await otra.recargar(), await otra.guardarAjuste('de prueba', vez))))
    await repo.vaciar(preparado, prueba)
    expect(cuenta.veces, 'a la tercera').toBe(3)
    expect(repo.ajuste('de prueba')).toBe(2)
    expect(await comprobarQueQuedaEntero(escena, 'con la otra')).toBe('sí')
  })

  it('si la otra no para de anotar cosas, lo deja, sin haber cambiado nada; y después se puede', async () => {
    const escena = await aPuntoDeVaciar()
    const { nombre, repo, preparado, prueba } = escena
    const otra = await abrir(nombre)
    const cuenta = antesDeCadaEscritura(nombre, async (vez) => (await otra.recargar(), await otra.guardarAjuste('de prueba', vez)))
    await expect(repo.vaciar(preparado, prueba)).rejects.toThrow('vuelve a intentarlo')
    expect(cuenta.veces).toBe(3)
    vi.restoreAllMocks()
    expect(await comprobarQueQuedaEntero(escena, 'con la otra')).toBe('no')
    await repo.vaciar(preparado, prueba)
    expect(await comprobarQueQuedaEntero(escena, 'después')).toBe('sí')
  })

  it('si la otra guarda un término justo mientras se vacía, no se vacía nada y el término está', async () => {
    const { nombre, repo, antes, buenas, preparado, prueba } = await aPuntoDeVaciar()
    const otra = await abrir(nombre)
    antesDeCadaEscritura(nombre, async (vez) => void (vez === 1 && (await termino(otra, 'palabra de última hora'))))
    await expect(repo.vaciar(preparado, prueba)).rejects.toThrow(new ErrorVaciadoCaducado())
    vi.restoreAllMocks()
    const queda = await enLaBase(nombre)
    expect(queda.crudo.terminos.size).toBe(antes.crudo.terminos.size + 1)
    expect(esLoMismo(loGuardado(repo), queda)).toBe(true)
    expect(await cuales(repo)).toEqual(buenas)
    // Volviendo a empezar, la copia ya lo lleva.
    const { texto } = await vaciarEntero(repo)
    expect(texto).toContain('palabra de última hora')
  })

  it('si se abre otra justo antes de guardar, no quita la instantánea de antes: aún no consta, pero se va a hacer', async () => {
    const escena = await aPuntoDeVaciar()
    const { nombre, repo, preparado, prueba } = escena
    const [pendiente] = (await todasLasInstantaneas(nombre)).filter((i) => i.pendiente)
    const cuenta = antesDeCadaEscritura(nombre, async () => void (await abrir(nombre)).cerrar())
    expect(await repo.vaciar(preparado, prueba)).toBe(pendiente!.id)
    expect(cuenta.veces).toBe(1)
    vi.restoreAllMocks()
    expect(await comprobarQueQuedaEntero(escena, 'con otra que se abre')).toBe('sí')
  })

  it('la otra, que tenía abierto lo de antes, no lo vuelve a guardar por su cuenta', async () => {
    const { nombre, repo, preparado, prueba } = await aPuntoDeVaciar()
    const otra = await abrir(nombre)
    await repo.vaciar(preparado, prueba)
    expect(otra.estado.terminos.size).toBeGreaterThan(0)
    await expect(termino(otra, 'palabra de después')).rejects.toThrow('los datos cambiaron en otra pestaña')
    expect(loGuardado(otra)).toEqual(VACIO)
    expect(await enLaBase(nombre)).toEqual(VACIO)
    await termino(otra, 'palabra de después')
    expect((await enLaBase(nombre)).crudo.terminos.size).toBe(1)
  })
})

describe('lo que ya se hizo no se confunde con lo que se va a hacer', () => {
  beforeEach(sinEsperas)

  it('si no se supo que se había vaciado, al reintentar se ve; y si se empieza de nuevo, también', async () => {
    for (const despues of ['reintentar', 'empezar de nuevo'] as const) {
      const escena = await aPuntoDeVaciar()
      const { nombre, repo, preparado, prueba } = escena
      fallarEn(2, 'no vuelve después de guardar')
      await expect(repo.vaciar(preparado, prueba)).rejects.toThrow(ErrorConexion)
      sinFallos()
      expect(loGuardado(repo), 'aquí aún no se sabe').toEqual(escena.antes)
      const avisos: string[] = []
      repo.suscribir((origen) => avisos.push(origen))
      if (despues === 'reintentar') await repo.vaciar(preparado, prueba)
      else await expect(repo.prepararVaciado()).rejects.toThrow('El glosario de este aparato ya está vacío: no hay nada que quitar.')
      // Fue cosa de esta pestaña, no de otra.
      expect(avisos).toEqual(['aqui'])
      repo.cerrar()
      expect(await comprobarQueQuedaEntero({ ...escena, repo: await abrir(nombre) }, despues)).toBe('sí')
    }
  })

  it('la instantánea de un vaciado ya hecho no sirve para otro ni se quita, aunque no se pudieran poner en orden', async () => {
    const escena = await aPuntoDeVaciar()
    const { nombre, repo, preparado, prueba, antes } = escena
    // No se pudo decir que ya cuenta: sigue anotada como pendiente.
    vi.spyOn(AlmacenInstantaneas.prototype, 'podar').mockRejectedValue(new Error('No se puede'))
    const primera = await repo.vaciar(preparado, prueba)
    await repo.importar(await leida(preparado.copia.texto), 'reemplazar', 'mi-copia.json')
    // Con los mismos datos de antes…
    const deNuevo = await guardarYComprobar(repo)
    expect(await cuales(repo)).toContain(primera)
    const segunda = await repo.vaciar(deNuevo.preparado, deNuevo.prueba)
    expect(segunda).not.toBe(primera)
    expect(await enLaBase(nombre)).toEqual(VACIO)
    // …y con otros.
    await conDatos(repo, 'palabra de después')
    await repo.prepararVaciado()
    vi.restoreAllMocks()
    expect(await cuales(repo)).toEqual(expect.arrayContaining([primera, segunda]))
    await repo.restaurarInstantanea(segunda)
    expect(esLoMismo(loGuardado(repo), antes)).toBe(true)
  })

  it('si el navegador borró los datos, o se abrió una versión más nueva de la app, no se vacía: lo que se ve puede ser lo único que queda', async () => {
    guardarPosicion(lucas(3, '2'))
    const desaparecidos = await aPuntoDeVaciar()
    cierreForzado(desaparecidos.nombre)
    await borrarBase(desaparecidos.nombre)
    const actualizada = await aPuntoDeVaciar()
    conexion(actualizada.nombre).on('versionchange').fire({ newVersion: 30 } as IDBVersionChangeEvent)
    for (const [{ repo, preparado, prueba, antes }, dice] of [
      [desaparecidos, 'los datos de este navegador se han borrado o sustituido fuera de esta ventana'],
      [actualizada, 'La app se actualizó en otra pestaña o ventana.'],
    ] as const) {
      await expect(repo.vaciar(preparado, prueba)).rejects.toThrow(dice)
      await expect(repo.prepararVaciado()).rejects.toThrow(dice)
      expect(esLoMismo(loGuardado(repo), antes)).toBe(true)
      expect(leerPosicion()).toEqual(lucas(3, '2'))
    }
  })
})

describe('la instantánea no se da por buena sin volver a leerla', () => {
  const contenidos = (nombre: string) => conexion(nombreBaseInstantaneas(nombre)).table<{ id: string; copia: Partial<Copia> }>('contenidos')

  it.each<[que: string, estropear: (nombre: string, id: string) => Promise<unknown>]>([
    ['ya no está lo que llevaba', (nombre, id) => contenidos(nombre).delete(id)],
    ['le falta algo', (nombre, id) => contenidos(nombre).toCollection().modify((fila) => void (fila.id === id && (fila.copia.datos!.versiculos = [])))],
    ['no es una copia', (nombre, id) => contenidos(nombre).put({ id, copia: {} })],
  ])('si mientras se esperaba al dueño se estropeó, se guarda otra: %s', async (_que, estropear) => {
    const escena = await aPuntoDeVaciar()
    const { nombre, repo, preparado, prueba } = escena
    const [pendiente] = (await todasLasInstantaneas(nombre)).filter((i) => i.pendiente)
    await estropear(nombre, pendiente!.id)
    expect(await repo.vaciar(preparado, prueba)).not.toBe(pendiente!.id)
    expect(await comprobarQueQuedaEntero(escena, 'con otra')).toBe('sí')
    expect((await todasLasInstantaneas(nombre)).map((i) => i.id)).not.toContain(pendiente!.id)
  })

  it('si lo que se guarda no se puede volver a leer, no se vacía', async () => {
    const escena = await aPuntoDeVaciar()
    const { nombre, repo, preparado, prueba } = escena
    vi.spyOn(AlmacenInstantaneas.prototype, 'contenido').mockRejectedValue(new Error('No se puede leer'))
    const NO_SE_LEE = 'La instantánea de seguridad no se puede volver a leer, así que no se ha cambiado nada.'
    await expect(repo.vaciar(preparado, prueba)).rejects.toThrow(NO_SE_LEE)
    await expect(repo.prepararVaciado()).rejects.toThrow(NO_SE_LEE)
    vi.restoreAllMocks()
    expect(await comprobarQueQuedaEntero(escena, 'sin instantánea')).toBe('no')
    expect(await todasLasInstantaneas(nombre), 'ni deja nada a medias').toHaveLength(3)
  })
})

describe('con el reloj hacia atrás', () => {
  const a = (hora: string) => vi.setSystemTime(new Date(hora))
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }))

  it.each(VUELTAS)('entre preparar y vaciar se atrasa años, y %s lo devuelve todo igual', async (_que, volver) => {
    a('2026-12-31T10:00:00')
    const nombre = nombreNuevo('reloj')
    const { repo, lista } = await tresImportaciones(nombre)
    await completo(repo)
    const antes = loGuardado(repo)
    const preparado = await repo.prepararVaciado()
    a('2001-01-01T00:00:00')
    const prueba = await probar(repo, preparado.copia.texto)
    a('1999-05-05T00:00:00')
    const ultimo = repo.ultimoCambio
    const instantanea = await repo.vaciar(preparado, prueba)
    expect(repo.ultimoCambio).toBeGreaterThan(ultimo)
    expect(await cuales(repo)).toEqual([instantanea, ...lista.slice(0, 2).map((i) => i.id)])
    expect(repo.situacionDeLasCopias()).toMatchObject({ ultima: { alDia: true }, comprobada: { alDia: true }, ultimaComprobada: true })
    await volver(repo, { instantanea, texto: preparado.copia.texto })
    expect(esLoMismo(loGuardado(repo), antes)).toBe(true)
    expect(repo.ultimoCambio).toBeGreaterThan(ultimo + 1)
  })

  it('lo que se apunta después, con la hora mal, y lo que devuelve la copia no se estorban', async () => {
    a('2026-12-31T10:00:00')
    const repo = await abrir()
    await completo(repo)
    const { texto } = await vaciarEntero(repo)
    a('1999-05-05T00:00:00')
    await conDatos(repo, 'palabra de después')
    const despues = repo.foto.crudo
    await repo.importar(await leida(texto), 'fusionar', 'mi-copia.json')
    const { crudo } = await leida(texto)
    for (const tabla of TABLAS_DEL_CRUDO) expect(repo.foto.crudo[tabla].size, tabla).toBe(crudo[tabla].size + despues[tabla].size)
  })
})

// ---------------------------------------------------------------------------
// Lo que se está escribiendo
// ---------------------------------------------------------------------------

describe('lo que está a medias en un formulario no es del glosario: no se toca', () => {
  const NUEVA = JSON.stringify({ v: 1, cita: 'Cita inventada a medias.' })
  const EDICION = JSON.stringify({ v: 1, nombre: 'palabra a medias' })

  it.each<[que: string, hacer: (repo: Repositorio, deOtro: CopiaLeida) => Promise<unknown>]>([
    ['«Vaciar el glosario»', vaciarEntero],
    ['«Reemplazar»', (repo, deOtro) => repo.importar(deOtro, 'reemplazar', 'otra.json')],
    ['«Fusionar»', (repo, deOtro) => repo.importar(deOtro, 'fusionar', 'otra.json')],
    ['«Restaurar» una instantánea', async (repo) => repo.restaurarInstantanea((await cuales(repo))[0]!)],
    ['«Deshacer la última importación»', (repo) => repo.deshacerUltimaImportacion()],
  ])('%s', async (_que, hacer) => {
    const nombre = nombreNuevo('a-medias')
    ;(await tresImportaciones(nombre)).repo.cerrar()
    const deOtro = await copiaDeOtro('palabra de otro')
    // El último que se abre: es en su base donde se anota lo escrito.
    const repo = await abrir(nombre)
    const { termino: uno } = await conDatos(repo)
    await formularios.anotar('nueva', NUEVA)
    await formularios.anotar(`terminos:${uno.id}`, EDICION)
    const antes = { lista: formularios.aMedias(), base: await conexion(nombre).table('formularios').toArray() }
    expect(antes.lista).toHaveLength(2)
    expect(antes.base).toHaveLength(2)

    await hacer(repo, deOtro)
    const comprobar = async () => {
      expect(formularios.aMedias()).toEqual(antes.lista)
      expect([formularios.leer('nueva'), formularios.leer(`terminos:${uno.id}`)]).toEqual([NUEVA, EDICION])
      expect(await conexion(nombre).table('formularios').toArray()).toEqual(antes.base)
    }
    await comprobar()
    // Ni al abrir otra vez, aunque se borrara lo del otro almacén.
    vi.stubGlobal('localStorage', new Navegador())
    repo.cerrar()
    await abrir(nombre)
    await comprobar()
    // El dueño puede descartarlos todos.
    await formularios.descartarTodos()
    expect(formularios.aMedias()).toEqual([])
  })

  it('escribir en un formulario mientras se vacía no es un cambio: la copia comprobada sigue valiendo', async () => {
    const repo = await abrir()
    await completo(repo)
    const { preparado, prueba } = await guardarYComprobar(repo)
    await formularios.anotar('nueva', NUEVA)
    await repo.vaciar(preparado, prueba)
    expect(formularios.leer('nueva')).toBe(NUEVA)
  })
})
