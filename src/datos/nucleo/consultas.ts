/**
 * Preguntas sobre lo que se ve. Los apuntes de la vista llevan también los quitados y los de términos que no se enseñan:
 * cuáles cuentan se decide aquí, en un solo sitio.
 *
 * Son para una vista ya calculada: al cambiar los datos se crean otras. Cada índice se prepara la primera vez que hace
 * falta, y una sola vez. Las listas salen siempre en el mismo orden (por identificador, los versículos por su puesto en
 * la Biblia): quien las enseñe por nombre las ordena después.
 */
import type { IdLibro } from '../../dominio/biblia/libros'
import { compararRefs } from '../../dominio/biblia/referencias'
import type { Id } from '../../dominio/tipos'
import { claveDeFicha, idCapitulo, idVersiculo, porTexto } from './crudo'
import type { Apunte, Calculo, Enlace, VersiculoDeTermino } from './tipos'
import { agrupar } from './vista-comun'

export interface TerminoEnVersiculo {
  terminoId: Id
  otraForma: boolean
}

export interface Consultas {
  /**
   * Los enlaces de una definición. Si se ve viva, los de los términos en los que se ve, que es al menos uno; si está en la
   * papelera, todos los que tiene puestos: dicen de qué palabras era. Si no se ve, ninguno: la vista no los entrega.
   */
  enlacesDeDefinicion(definicionId: Id): readonly Enlace[]
  /** Los de las definiciones que se ven en un término. Cada uno dice si es la preferida. */
  enlacesDeTermino(terminoId: Id): readonly Enlace[]
  /** Los demás términos de su familia. Uno que no se ve, o que se ve solo en parte, hace de puente pero no sale. */
  familiaDe(terminoId: Id): readonly Id[]
  /** Las expresiones de las que forma parte una palabra. */
  expresionesDe(palabraId: Id): readonly Id[]
  /** Las palabras de una expresión. */
  palabrasDe(expresionId: Id): readonly Id[]
  /** Dónde está un término. Si un versículo está puesto con la misma forma y con otra, vale la misma. */
  versiculosDeTermino(terminoId: Id): readonly VersiculoDeTermino[]
  /** Versículo → los términos que están en él. Solo los versículos que tienen alguno. */
  terminosDe(libro: IdLibro, capitulo: number): ReadonlyMap<string, readonly TerminoEnVersiculo[]>
  /** ¿Lo ha dado el dueño por terminado? */
  estaTerminado(libro: IdLibro, capitulo: number): boolean
}

export function crearConsultas({ visto, derivado }: Calculo): Consultas {
  const seVe = (tabla: 'terminos' | 'definiciones', id: Id) => visto[tabla].get(id)?.borradoEn === null
  const enSuFamilia = (id: Id) => seVe('terminos', id) && !derivado.porNecesidad.get(claveDeFicha('terminos', id))?.parcial
  const puestos = <A extends Apunte>(apuntes: ReadonlyMap<string, A>, cuenta: (a: A) => boolean) =>
    [...apuntes.values()].filter((a) => a.borradoEn === null && cuenta(a))

  const enlaces = unaVez(() => puestos(visto.enlaces, () => true))
  const porDefinicion = unaVez(() => agrupar(enlaces(), (l) => l.definicionId))
  const porTermino = unaVez(() => {
    const seVen = enlaces().filter((l) => seVe('terminos', l.terminoId) && seVe('definiciones', l.definicionId))
    return agrupar(seVen, (l) => l.terminoId)
  })
  const expresiones = unaVez(() => puestos(visto.expresiones, (x) => seVe('terminos', x.expresionId) && seVe('terminos', x.palabraId)))
  const porPalabra = unaVez(() => agrupar(expresiones(), (x) => x.palabraId))
  const porExpresion = unaVez(() => agrupar(expresiones(), (x) => x.expresionId))
  const conLaMisma = (a: VersiculoDeTermino) => a.otraForma && visto.versiculos.get(idVersiculo(a.terminoId, a, false))?.borradoEn === null
  const versiculos = unaVez(() => puestos(visto.versiculos, (a) => seVe('terminos', a.terminoId) && !conLaMisma(a)))
  const versiculosPorTermino = unaVez(() => agrupar(versiculos(), (a) => a.terminoId))
  const versiculosPorCapitulo = unaVez(() => agrupar(versiculos(), (a) => idCapitulo(a.libro, a.capitulo)))
  const vecinos = unaVez(() => {
    const lazos = puestos(visto.familias, () => true)
    return agrupar([...lazos.map(({ a, b }) => ({ de: a, a: b })), ...lazos.map(({ a, b }) => ({ de: b, a }))], (v) => v.de)
  })

  return {
    enlacesDeDefinicion(id) {
      const suyos = porDefinicion().get(id) ?? []
      return ordenados(seVe('definiciones', id) ? suyos.filter((l) => seVe('terminos', l.terminoId)) : suyos)
    },
    enlacesDeTermino: (id) => ordenados(porTermino().get(id) ?? []),
    familiaDe(id) {
      if (!enSuFamilia(id)) return []
      const alcanzados = new Set([id])
      for (const x of alcanzados) for (const v of vecinos().get(x) ?? []) alcanzados.add(v.a)
      return [...alcanzados].filter((x) => x !== id && enSuFamilia(x)).sort()
    },
    expresionesDe: (id) => (porPalabra().get(id) ?? []).map((x) => x.expresionId).sort(),
    palabrasDe: (id) => (porExpresion().get(id) ?? []).map((x) => x.palabraId).sort(),
    versiculosDeTermino: (id) => ordenados(versiculosPorTermino().get(id) ?? []).sort(compararRefs),
    terminosDe(libro, capitulo) {
      const delCapitulo = ordenados(versiculosPorCapitulo().get(idCapitulo(libro, capitulo)) ?? []).sort(compararRefs)
      const terminos = new Map<string, TerminoEnVersiculo[]>()
      for (const [versiculo, suyos] of agrupar(delCapitulo, (a) => a.versiculo)) {
        terminos.set(versiculo, suyos.map(({ terminoId, otraForma }) => ({ terminoId, otraForma })))
      }
      return terminos
    },
    estaTerminado: (libro, capitulo) => visto.capitulos.get(idCapitulo(libro, capitulo))?.borradoEn === null,
  }
}

function unaVez<T>(calcular: () => T): () => T {
  let hecho: { valor: T } | null = null
  return () => (hecho ??= { valor: calcular() }).valor
}

const ordenados = <A extends Apunte>(apuntes: readonly A[]): A[] => [...apuntes].sort((a, b) => porTexto(a.id, b.id))
