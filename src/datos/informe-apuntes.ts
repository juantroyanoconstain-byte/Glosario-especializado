/**
 * Lo que se apunta de un término sin que sea una ficha: sus versículos, su familia y las palabras de una expresión; y los capítulos terminados.
 * Lo que se ha quitado va por su nombre, en su línea; lo que se ha puesto, contado.
 *
 * Nada de esto lleva «Recuperar»: no hay ficha que devolver. Cómo se vuelve a tener lo dice `comoVolver` (informe.ts).
 */
import { buscarLibro, type Ref } from '../dominio/biblia/libros'
import { compararRefs, escribirRef } from '../dominio/biblia/referencias'
import { comparar as porNombre } from '../dominio/normalizar'
import type { Id } from '../dominio/tipos'
import {
  conMayuscula,
  cual,
  HASTA,
  linea,
  losPrimeros,
  nombrar,
  nombres,
  seVeSinHaberVuelto,
  todosPorSuNombre,
  type Comparacion,
  type Contado,
  type Linea,
  type Nombrada,
  type QueSeCuenta,
  type Reabiertos,
} from './informe-linea'
import { estaALaVista, type Efecto } from './nucleo/efecto'
import { agrupar } from './nucleo/vista-comun'

interface Apuntes {
  quitados: Linea[]
  puestos: Contado[]
  /** Lo que tenían los términos que ya no se ven: se ha ido con ellos, y si vuelven, vuelve. */
  conSuTermino: LoQueTenia[]
}

/** «Tenía el versículo Lucas 3,5.» */
interface LoQueTenia extends Pick<Linea, 'frase' | 'lista'> {
  terminoId: Id
}

export function losApuntes(c: Comparacion): Apuntes {
  const partes = [losVersiculos(c), lasFamilias(c), lasExpresiones(c)]
  return {
    quitados: partes.flatMap((p) => p.quitados),
    puestos: [...partes.flatMap((p) => p.puestos), ...losTerminados(c)],
    conSuTermino: partes.flatMap((p) => p.conSuTermino),
  }
}

/** Las líneas de lo que se ha ido, y en las de un término, también lo que tenía. */
export function conLoQueTenian(lineas: readonly Linea[], { conSuTermino }: Pick<Apuntes, 'conSuTermino'>): Linea[] {
  const deCada = agrupar(conSuTermino, (x) => x.terminoId)
  return lineas.map((l) => {
    const suyo = deCada.get(l.id)
    return suyo ? { ...l, frase: [l, ...suyo].map((x) => x.frase).join(' '), lista: [l, ...suyo].flatMap((x) => x.lista) } : l
  })
}

/** Algo que se ve en esos términos y antes no, o al revés. En su orden: «agua de lago» lleva «lago», y no al revés. */
interface Cambio {
  aparece: boolean
  terminos: readonly Id[]
}

/**
 * Lo que de verdad se ha puesto y se ha quitado, y lo que se ha ido con su término. No lo que vuelve con él, ni lo que ahora se ve en otro porque
 * los dos se han unido o separado: de eso habla la línea del término. `queEs`: qué se apunta de ellos, para reconocerlo en el otro.
 */
function losDeVerdad<A extends Cambio>(c: Comparacion, cambios: readonly A[], queEs: (a: A) => string = () => ''): Record<'puestos' | 'quitados' | 'seVanConEl', A[]> {
  const elMismo = (t: Id): Id => c.ahora.calculo.derivado.destino.get(t) ?? c.antes.calculo.derivado.destino.get(t) ?? t
  const clave = (a: A): string => [...a.terminos.map(elMismo), queEs(a)].join(' ')
  const losQue = (aparece: boolean): Set<string> => new Set(cambios.filter((a) => a.aparece === aparece).map(clave))
  /** Si solo hay de los que se van, o solo de los que aparecen, no hay otro en el que mirar: casi siempre es así, y pueden ser miles. */
  const deLosDos = cambios.some((a) => a.aparece) && cambios.some((a) => !a.aparece)
  const [aparecen, seVan] = deLosDos ? [losQue(true), losQue(false)] : [null, null]
  const yaNo = cambios.filter((a) => !a.aparece && !aparecen?.has(clave(a)))
  const siguen = (a: A): boolean => a.terminos.every((t) => sigueALaVista(c, t))
  return {
    puestos: cambios.filter((a) => a.aparece && !seVan?.has(clave(a)) && a.terminos.every((t) => seVeSinHaberVuelto(c, 'terminos', t))),
    quitados: yaNo.filter(siguen),
    seVanConEl: yaNo.filter((a) => !siguen(a)),
  }
}

const sigueALaVista = (c: Comparacion, termino: Id): boolean => estaALaVista(c.ahora.calculo, 'terminos', termino)

const contar = (que: QueSeCuenta, cuantas: number, frase: string, lista: readonly string[] = []): Contado[] =>
  cuantas > 0 ? [{ que, cuantas, frase, terminos: [], lista }] : []

const terminosPorNombre = (c: Comparacion, ids: Iterable<Id>): Nombrada[] =>
  [...new Set(ids)].map((id) => nombrar(c, 'terminos', id)).sort((a, b) => porNombre(a.nombre, b.nombre))

const siNoCaben = (todos: readonly string[]): readonly string[] => (todos.length > HASTA ? todos : [])

/** De cada término que ya no se ve, con cuáles iba. */
const conCualesIban = (c: Comparacion, parejas: readonly (readonly [Id, Id])[], decir: (cuales: string) => string): LoQueTenia[] =>
  [...agrupar(parejas.filter(([suyo]) => !sigueALaVista(c, suyo)), ([suyo]) => suyo)].map(([terminoId, suyas]) => {
    const otros = terminosPorNombre(c, suyas.map(([, otro]) => otro))
    return { terminoId, frase: decir(nombres(otros)), lista: siNoCaben(otros.map((t) => `«${t.nombre}»`)) }
  })

// ---------------------------------------------------------------------------
// Versículos
// ---------------------------------------------------------------------------

type DeUnVersiculo = Efecto['versiculos'][number]

function losVersiculos(c: Comparacion): Apuntes {
  const cambios = c.efecto.versiculos.map((v) => ({ ...v, terminos: [v.terminoId], aparece: v.antes === null }))
  const conOtraForma = cambios.filter((v) => v.antes !== null && v.despues !== null)
  const { puestos, quitados, seVanConEl } = losDeVerdad(c, cambios.filter((v) => v.antes === null || v.despues === null), escribirRef)
  const deCadaUno = (suyos: readonly DeUnVersiculo[]) =>
    [...agrupar(suyos, (v) => v.terminoId)].map(([terminoId, versiculos]) => {
      const refs = enOrden(versiculos)
      return { terminoId, cuales: `${refs.length === 1 ? 'el versículo' : `${refs.length} versículos:`} ${losPrimeros(refs)}`, lista: siNoCaben(refs) }
    })
  return {
    puestos: [...losPuestos(c, puestos), ...losDeOtraForma(c, conOtraForma)],
    quitados: deCadaUno(quitados).map(({ terminoId, cuales, lista }) => {
      const suyo = nombrar(c, 'terminos', terminoId)
      return linea({ ...suyo, clase: 'versiculos', frase: `${conMayuscula(cual(suyo))} ya no tiene ${cuales}.`, lista })
    }),
    conSuTermino: deCadaUno(seVanConEl).map(({ terminoId, cuales, lista }) => ({ terminoId, frase: `Tenía ${cuales}.`, lista })),
  }
}

const enOrden = (refs: readonly Ref[]): string[] => [...refs].sort((a, b) => compararRefs(a, b)).map((r) => escribirRef(r))

function losPuestos(c: Comparacion, puestos: readonly DeUnVersiculo[]): Contado[] {
  const terminos = terminosPorNombre(c, puestos.map((v) => v.terminoId))
  const porTermino = agrupar(puestos, (v) => v.terminoId)
  const refsDe = ({ id }: Nombrada) => enOrden(porTermino.get(id) ?? [])
  const [unico] = terminos
  const n = puestos.length
  if (unico && terminos.length === 1) {
    const refs = refsDe(unico)
    return contar('versiculos', n, `${n === 1 ? 'Un versículo nuevo' : `${n} versículos nuevos`} en «${unico.nombre}»: ${losPrimeros(refs)}.`, siNoCaben(refs))
  }
  return contar('versiculos', n, `${n} versículos nuevos, en ${terminos.length} términos.`, terminos.map((t) => `«${t.nombre}»: ${refsDe(t).join(', ')}`))
}

function losDeOtraForma(c: Comparacion, versiculos: readonly DeUnVersiculo[]): Contado[] {
  const decir = (v: DeUnVersiculo) => `«${nombrar(c, 'terminos', v.terminoId).nombre}», en ${escribirRef(v)}: ${v.despues === 'otra' ? 'en otra forma' : 'tal cual'}`
  const [unico] = versiculos
  if (unico && versiculos.length === 1) return contar('versiculos', 1, `Un versículo en el que ha cambiado cómo aparece el término: ${decir(unico)}.`)
  const frase = `${versiculos.length} versículos en los que ha cambiado cómo aparece el término: tal cual o en otra forma.`
  return contar('versiculos', versiculos.length, frase, versiculos.map(decir).sort(porNombre))
}

// ---------------------------------------------------------------------------
// Familias y expresiones
// ---------------------------------------------------------------------------

function lasFamilias(c: Comparacion): Apuntes {
  // Cada pareja que se ve en la misma familia y antes no, o al revés, en los dos sentidos, y con la familia de la que se habla: la de ahora o la de antes.
  const parejas = c.efecto.familias.flatMap(({ terminoId: a, antes, despues }) => {
    const deUna = (familia: readonly Id[], otra: readonly Id[], aparece: boolean) => {
      const cual = [a, ...familia].sort()[0] ?? a
      return familia.filter((b) => !otra.includes(b)).map((b) => ({ terminos: [a, b] as const, aparece, familia: cual }))
    }
    return [...deUna(despues, antes, true), ...deUna(antes, despues, false)]
  })
  const { puestos, quitados, seVanConEl } = losDeVerdad(c, parejas)
  const porFamilia = (suyas: typeof parejas) =>
    [...agrupar(suyas, (p) => p.familia).values()].map((deEsa) => terminosPorNombre(c, deEsa.flatMap((p) => p.terminos)))

  const juntas = porFamilia(puestos)
  const [una] = juntas
  const sola = una !== undefined && juntas.length === 1
  return {
    puestos: contar(
      'familias',
      juntas.length,
      sola ? `Una familia nueva o con más palabras: ${nombres(una)}.` : `${juntas.length} familias nuevas o con más palabras.`,
      sola && una.length <= HASTA ? [] : juntas.map(todosPorSuNombre),
    ),
    quitados: porFamilia(quitados).flatMap((suyos) => {
      const [primero, ...demas] = suyos
      const frase = `Los términos ${nombres(suyos)} ya no están ${suyos.length > 2 ? 'todos ' : ''}en la misma familia.`
      return primero ? [linea({ ...primero, clase: 'familias', con: demas, frase })] : []
    }),
    conSuTermino: conCualesIban(c, seVanConEl.map((p) => p.terminos), (cuales) => `Era de la familia de ${cuales}.`),
  }
}

function lasExpresiones(c: Comparacion): Apuntes {
  const cambios = c.efecto.expresiones.map(({ expresionId, palabraId, aparece }) => ({ aparece, terminos: [expresionId, palabraId] as const }))
  const { puestos, quitados, seVanConEl } = losDeVerdad(c, cambios)
  const porExpresion = (suyos: typeof cambios) =>
    [...agrupar(suyos, (x) => x.terminos[0])].map(([id, suyas]) => ({
      expresion: nombrar(c, 'terminos', id),
      palabras: terminosPorNombre(c, suyas.map((x) => x.terminos[1])),
    }))

  const conMas = porExpresion(puestos).map(({ expresion, palabras }) => `«${expresion.nombre}», con ${todosPorSuNombre(palabras)}`)
  const [una] = conMas
  return {
    puestos:
      conMas.length === 1
        ? contar('expresiones', 1, `Una expresión enlazada con más palabras: ${una}.`)
        : contar('expresiones', conMas.length, `${conMas.length} expresiones enlazadas con más palabras.`, conMas.sort(porNombre)),
    quitados: porExpresion(quitados).map(({ expresion, palabras }) =>
      linea({ ...expresion, clase: 'expresiones', con: palabras, frase: `La expresión «${expresion.nombre}» ya no está enlazada con ${nombres(palabras)}.` }),
    ),
    conSuTermino: [
      ...conCualesIban(c, seVanConEl.map((x) => x.terminos), (palabras) => `Era una expresión enlazada con ${palabras}.`),
      ...conCualesIban(c, seVanConEl.map(({ terminos: [expresion, palabra] }) => [palabra, expresion] as const), (expresiones) => `Era una de las palabras de ${expresiones}.`),
    ],
  }
}

// ---------------------------------------------------------------------------
// Capítulos
// ---------------------------------------------------------------------------

type DeUnCapitulo = Efecto['capitulos'][number]

function losTerminados({ efecto }: Comparacion): Contado[] {
  const { capitulos, ...dicho } = decirCapitulos(efecto.capitulos.filter((x) => x.terminado), 'Un capítulo terminado más', 'capítulos terminados más')
  return contar('capitulos', capitulos.length, dicho.frase, dicho.lista)
}

/** `cuales`: de los que hay que hablar. */
export function losReabiertos({ efecto }: Comparacion, cuales: (capitulo: DeUnCapitulo) => boolean): Reabiertos | null {
  const suyos = efecto.capitulos.filter((x) => !x.terminado && cuales(x))
  return suyos.length > 0 ? decirCapitulos(suyos, 'Un capítulo que ya no está terminado', 'capítulos que ya no están terminados') : null
}

function decirCapitulos(suyos: readonly DeUnCapitulo[], uno: string, varios: string): Reabiertos {
  const enSuOrden = suyos.map(({ libro, capitulo }) => ({ libro, capitulo, versiculo: '' })).sort((a, b) => compararRefs(a, b))
  const nombresDeEllos = enSuOrden.map((x) => `${buscarLibro(x.libro)?.nombre ?? x.libro} ${x.capitulo}`)
  return {
    capitulos: enSuOrden.map(({ libro, capitulo }) => ({ libro, capitulo })),
    frase: `${suyos.length === 1 ? uno : `${suyos.length} ${varios}`}: ${losPrimeros(nombresDeEllos)}.`,
    lista: siNoCaben(nombresDeEllos),
  }
}
