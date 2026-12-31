/**
 * Lo que se apunta de un término sin que sea una ficha: sus versículos, su familia y las palabras de una expresión; y los capítulos terminados.
 * Lo que se ha quitado va por su nombre, en su línea; lo que se ha puesto, contado.
 */
import { buscarLibro, type Ref } from '../dominio/biblia/libros'
import { compararRefs, escribirRef } from '../dominio/biblia/referencias'
import { comparar as porNombre } from '../dominio/normalizar'
import type { Id } from '../dominio/tipos'
import {
  conMayuscula,
  cual,
  linea,
  losPrimeros,
  nombrar,
  nombres,
  seVeSinHaberVuelto,
  type Comparacion,
  type Contado,
  type Linea,
  type Nombrada,
  type QueSeCuenta,
} from './informe-linea'
import { estaALaVista } from './nucleo/efecto'
import { agrupar } from './nucleo/vista-comun'

interface Apuntes {
  quitados: Linea[]
  puestos: Contado[]
}

export function losApuntes(c: Comparacion): Apuntes {
  const partes = [losVersiculos(c), lasFamilias(c), lasExpresiones(c)]
  return { quitados: partes.flatMap((p) => p.quitados), puestos: [...partes.flatMap((p) => p.puestos), ...losCapitulos(c)] }
}

/** Algo que se ve en esos términos y antes no, o al revés. */
interface Cambio {
  aparece: boolean
  terminos: readonly Id[]
}

/**
 * Lo que de verdad se ha puesto y se ha quitado: no lo que llega, vuelve o se va con su término, ni lo que ahora se ve en otro porque los dos se
 * han unido o separado. De eso habla la línea del término. `queEs`: qué se apunta de ellos, para reconocerlo en el otro.
 */
function losDeVerdad<A extends Cambio>(c: Comparacion, cambios: readonly A[], queEs: (a: A) => string = () => ''): { puestos: A[]; quitados: A[] } {
  const elMismo = (t: Id): Id => c.ahora.calculo.derivado.destino.get(t) ?? c.antes.calculo.derivado.destino.get(t) ?? t
  const clave = (a: A): string => [...a.terminos.map(elMismo).sort(), queEs(a)].join(' ')
  const losQue = (aparece: boolean) => new Set(cambios.filter((a) => a.aparece === aparece).map(clave))
  const [aparecen, seVan] = [losQue(true), losQue(false)]
  return {
    puestos: cambios.filter((a) => a.aparece && !seVan.has(clave(a)) && a.terminos.every((t) => seVeSinHaberVuelto(c, 'terminos', t))),
    quitados: cambios.filter((a) => !a.aparece && !aparecen.has(clave(a)) && a.terminos.every((t) => estaALaVista(c.ahora.calculo, 'terminos', t))),
  }
}

const contar = (que: QueSeCuenta, cuantas: number, frase: string): Contado[] => (cuantas > 0 ? [{ que, cuantas, frase, terminos: [] }] : [])

const terminosPorNombre = (c: Comparacion, ids: Iterable<Id>): Nombrada[] =>
  [...new Set(ids)].map((id) => nombrar(c, 'terminos', id)).sort((a, b) => porNombre(a.nombre, b.nombre))

function losVersiculos(c: Comparacion): Apuntes {
  const cambios = c.efecto.versiculos.map((v) => ({ ...v, terminos: [v.terminoId], aparece: v.antes === null }))
  const conOtraForma = cambios.filter((v) => v.antes !== null && v.despues !== null)
  const { puestos, quitados } = losDeVerdad(c, cambios.filter((v) => v.antes === null || v.despues === null), escribirRef)
  const refs = (suyos: readonly Ref[]) => losPrimeros([...suyos].sort((a, b) => compararRefs(a, b)).map((r) => escribirRef(r)))

  const terminos = terminosPorNombre(c, puestos.map((v) => v.terminoId))
  const [unico] = terminos
  const frase =
    unico && terminos.length === 1
      ? `«${unico.nombre}» tiene ${puestos.length === 1 ? 'un versículo nuevo' : `${puestos.length} versículos nuevos`}: ${refs(puestos)}.`
      : `${puestos.length} versículos nuevos, en ${terminos.length} términos.`
  return {
    puestos: [
      ...contar('versiculos', puestos.length, frase),
      ...contar(
        'versiculos',
        conOtraForma.length,
        `En ${conOtraForma.length === 1 ? 'un versículo' : `${conOtraForma.length} versículos`} ha cambiado cómo aparece un término: tal cual o en otra forma.`,
      ),
    ],
    quitados: [...agrupar(quitados, (v) => v.terminoId)].map(([id, suyos]) => {
      const suyo = nombrar(c, 'terminos', id)
      const cuales = suyos.length === 1 ? 'el versículo' : `${suyos.length} versículos:`
      return linea({ ...suyo, clase: 'apuntes', frase: `${conMayuscula(cual(suyo))} ya no tiene ${cuales} ${refs(suyos)}.` })
    }),
  }
}

function lasFamilias(c: Comparacion): Apuntes {
  // Cada pareja que se ve en la misma familia y antes no, o al revés, con la familia de la que se habla: la de ahora o la de antes.
  const parejas = c.efecto.familias.flatMap(({ terminoId: a, antes, despues }) => {
    const deUna = (familia: readonly Id[], otra: readonly Id[], aparece: boolean) => {
      const cual = [a, ...familia].sort()[0] ?? a
      return familia.filter((b) => a < b && !otra.includes(b)).map((b) => ({ terminos: [a, b], aparece, familia: cual }))
    }
    return [...deUna(despues, antes, true), ...deUna(antes, despues, false)]
  })
  const { puestos, quitados } = losDeVerdad(c, parejas)
  const porFamilia = (suyas: typeof parejas) =>
    [...agrupar(suyas, (p) => p.familia).values()].map((deEsa) => terminosPorNombre(c, deEsa.flatMap((p) => p.terminos)))

  const juntas = porFamilia(puestos)
  const [una] = juntas
  return {
    puestos: contar(
      'familias',
      juntas.length,
      una && juntas.length === 1 ? `${nombres(una)} están ahora en la misma familia.` : `${juntas.length} familias de palabras son nuevas o tienen más palabras.`,
    ),
    quitados: porFamilia(quitados).flatMap((suyos) => {
      const [primero, ...demas] = suyos
      const frase = `Los términos ${nombres(suyos)} ya no están ${suyos.length > 2 ? 'todos ' : ''}en la misma familia.`
      return primero ? [linea({ ...primero, clase: 'apuntes', con: demas, frase })] : []
    }),
  }
}

function lasExpresiones(c: Comparacion): Apuntes {
  const cambios = c.efecto.expresiones.map(({ expresionId, palabraId, aparece }) => ({ aparece, terminos: [expresionId, palabraId] as const }))
  const { puestos, quitados } = losDeVerdad(c, cambios)
  const porExpresion = (suyos: typeof cambios) =>
    [...agrupar(suyos, (x) => x.terminos[0])].map(([id, suyas]) => ({
      expresion: nombrar(c, 'terminos', id),
      palabras: terminosPorNombre(c, suyas.map((x) => x.terminos[1])),
    }))

  const conMas = porExpresion(puestos)
  const [una] = conMas
  return {
    puestos: contar(
      'expresiones',
      conMas.length,
      una && conMas.length === 1
        ? `La expresión «${una.expresion.nombre}» está ahora enlazada con ${nombres(una.palabras)}.`
        : `${conMas.length} expresiones están ahora enlazadas con más palabras suyas.`,
    ),
    quitados: porExpresion(quitados).map(({ expresion, palabras }) =>
      linea({ ...expresion, clase: 'apuntes', con: palabras, frase: `La expresión «${expresion.nombre}» ya no está enlazada con ${nombres(palabras)}.` }),
    ),
  }
}

function losCapitulos({ efecto }: Comparacion): Contado[] {
  const contarlos = (terminado: boolean, uno: string, varios: string) => {
    const suyos = efecto.capitulos.filter((x) => x.terminado === terminado).map((x) => ({ ...x, versiculo: '' }))
    const cuales = suyos.sort((a, b) => compararRefs(a, b)).map((x) => `${buscarLibro(x.libro)?.nombre ?? x.libro} ${x.capitulo}`)
    return contar('capitulos', suyos.length, `${suyos.length === 1 ? uno : `${suyos.length} ${varios}`}: ${losPrimeros(cuales)}.`)
  }
  return [
    ...contarlos(true, 'Un capítulo terminado', 'capítulos terminados'),
    ...contarlos(false, 'Un capítulo que ya no está terminado', 'capítulos que ya no están terminados'),
  ]
}
