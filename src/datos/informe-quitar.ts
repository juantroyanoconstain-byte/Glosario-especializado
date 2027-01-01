/**
 * Lo que se dice ANTES de dejarlo todo como en una copia («Reemplazar») o como en una instantánea («Restaurar» y «Deshacer»): cuánto de lo que
 * hoy se ve dejaría de verse. Lo que solo cambia no se cuenta aquí: lo dirá el informe, con los textos de antes.
 */
import { escribirRef } from '../dominio/biblia/referencias'
import type { Id, Tabla } from '../dominio/tipos'
import { cuantas, lista, seVe } from './informe-linea'
import { crearConsultas } from './nucleo/consultas'
import { efectoDe, estaALaVista, situacionDe } from './nucleo/efecto'
import type { Calculo } from './nucleo/tipos'
import { agrupar } from './nucleo/vista-comun'

const APUNTES = {
  versiculos: ['un versículo', 'versículos'],
  familias: ['una familia de palabras', 'familias de palabras'],
  expresiones: ['una expresión enlazada con sus palabras', 'expresiones enlazadas con sus palabras'],
  capitulos: ['un capítulo terminado', 'capítulos terminados'],
} as const
type DeApuntes = keyof typeof APUNTES

export interface LoQueSeQuita {
  /** Cuántas de cada cosa. Las que no pierden nada no están. */
  cuantas: Readonly<Partial<Record<Tabla | DeApuntes, number>>>
  /** Entera, para la pregunta: «Se quitarán de este aparato 3 términos, 12 versículos y 2 capítulos terminados que esa copia no tiene.» */
  frase: string
}

/** null: todo lo que hoy se ve se seguiría viendo. */
export function loQueSeQuitaria(hoy: Calculo, trae: Calculo, deDonde: 'copia' | 'instantanea'): LoQueSeQuita | null {
  const { fichas, capitulos } = efectoDe(hoy, trae)
  const suyas = fichas.filter((f) => seVe(f.antes) && !seVe(f.despues))
  const apuntes = [...apuntesQueSeVan(hoy, trae), ...capitulos.filter((x) => !x.terminado).map((x) => ({ que: 'capitulos' as const, cual: `${x.libro} ${x.capitulo}`, terminos: [] }))]
  const quitadas = [
    ...(['terminos', 'definiciones', 'obras', 'ediciones', 'autores'] as const).map((tabla) => {
      const n = suyas.filter((f) => f.tabla === tabla).length
      return { que: tabla, n, frase: cuantas(n, tabla) }
    }),
    ...(['versiculos', 'familias', 'expresiones', 'capitulos'] as const).map((que) => {
      const n = new Set(apuntes.filter((a) => a.que === que).map((a) => a.cual)).size
      return { que, n, frase: n === 1 ? APUNTES[que][0] : `${n} ${APUNTES[que][1]}` }
    }),
  ].filter(({ n }) => n > 0)
  if (quitadas.length === 0) return null

  const una = quitadas.length === 1 && quitadas[0]?.n === 1
  const estaUnida = ({ id }: { id: Id }) => trae.derivado.destino.has(id)
  const deLasDemas = new Set(suyas.filter((f) => !estaUnida(f)).map((f) => situacionDe(trae, f.tabla, f.id)))
  const porQue = [
    // Lo de un término que tampoco se vería se va por lo mismo que él.
    ...(deLasDemas.has('no se ve') || apuntes.some((a) => a.terminos.every((t) => estaALaVista(trae, 'terminos', t))) ? ['no tiene'] : []),
    ...(deLasDemas.has('papelera') ? ['tiene en la papelera'] : []),
    ...(suyas.some(estaUnida) ? [una ? 'tiene unido a otro' : 'tiene unidos a otros'] : []),
  ]
  const [verbo, copia] = [una ? 'Se quitará' : 'Se quitarán', deDonde === 'copia' ? 'copia' : 'instantánea']
  return {
    cuantas: Object.fromEntries(quitadas.map(({ que, n }) => [que, n])),
    frase: `${verbo} de este aparato ${lista(quitadas.map((q) => q.frase))} que esa ${copia} ${new Intl.ListFormat('es', { type: 'disjunction' }).format(porQue)}.`,
  }
}

/** Un versículo de un término, o dos términos que van juntos. De una familia y de una expresión hay varios: `cual` es el mismo, y se cuentan una vez. */
interface Apuntado {
  que: DeApuntes
  cual: string
  terminos: readonly Id[]
  /** El versículo. */
  ref?: string
}

function apuntesQueSeVan(hoy: Calculo, trae: Calculo): Apuntado[] {
  const clave = ({ que, ref = '' }: Apuntado, terminos: readonly Id[]): string => [que, ...terminos, ref].join(' ')
  const seVenAlli = new Set(losApuntados(trae).map((a) => clave(a, a.terminos)))
  const alli = dondeSeVe(hoy, trae)
  // Lo de un término que se une a otro, o que deja de estarlo, se ve en el otro: no se va. Y dos palabras que allí son la misma ya no son dos.
  const sigue = (a: Apuntado): boolean => alli(a.terminos).some((terminos) => seVenAlli.has(clave(a, terminos)))
  const sonLaMisma = ({ terminos }: Apuntado): boolean => terminos.length > 1 && new Set(terminos.map((t) => trae.derivado.destino.get(t) ?? t)).size === 1

  const [siguen, seVan] = [new Set<string>(), new Array<Apuntado>()]
  for (const a of losApuntados(hoy)) {
    if (sigue(a)) siguen.add(a.cual)
    else if (!sonLaMisma(a)) seVan.push(a)
  }
  // Una familia no se va porque pierda las palabras que se van: se va si no queda más que una, o si las que quedan ya no van todas juntas.
  return seVan.filter((a) => a.que !== 'familias' || !siguen.has(a.cual) || a.terminos.every((t) => estaALaVista(trae, 'terminos', t)))
}

/**
 * Lo que se ve en unos términos, ¿en cuáles se vería? En los mismos o, si se unen a otro, en él; y lo de los que estaban unidos a uno, donde se
 * vean allí. Todas las combinaciones: así se reconoce algo de dos términos aunque cambien de sitio.
 */
function dondeSeVe(hoy: Calculo, trae: Calculo): (terminos: readonly Id[]) => Id[][] {
  const unidosA = agrupar([...hoy.derivado.destino], ([, aEse]) => aEse)
  const deUno = (id: Id): Id[] => [id, ...(unidosA.get(id) ?? []).map(([unido]) => unido)].map((t) => trae.derivado.destino.get(t) ?? t)
  return (terminos) => terminos.map(deUno).reduce<Id[][]>((hechas, suyos) => hechas.flatMap((h) => suyos.map((t) => [...h, t])), [[]])
}

function losApuntados(c: Calculo): Apuntado[] {
  const consultas = crearConsultas(c)
  return [...c.visto.terminos.values()].flatMap(({ id, borradoEn }): Apuntado[] => {
    if (borradoEn !== null) return []
    const familia = consultas.familiaDe(id)
    const suya = [id, ...familia].sort().join(' ')
    return [
      ...consultas.versiculosDeTermino(id).map((v): Apuntado => ({ que: 'versiculos', cual: `${id} ${escribirRef(v)}`, terminos: [id], ref: escribirRef(v) })),
      ...familia.map((otra): Apuntado => ({ que: 'familias', cual: suya, terminos: [id, otra] })),
      ...consultas.palabrasDe(id).map((palabra): Apuntado => ({ que: 'expresiones', cual: id, terminos: [id, palabra] })),
    ]
  })
}
