/**
 * P14, con las dos excepciones decididas el 31-12-2026 (apartados 4 y 12 de DATOS-v2.md). Vaciar antes de juntar, o después, se ve igual
 * en lo vivo, menos en dos cosas. Las dos pasan solo con varios aparatos, y aquí se reconocen por lo que las causa, no por lo que se ve:
 *
 * 1. Lo que la papelera enseñaba con algo «en uso» se vacía con su propia marca, y esa marca vale también donde eso seguía vivo (caso
 *    A8). Se reconoce quitándola: sin las marcas propias de lo que se vació solo, los dos órdenes se ven igual.
 * 2. La fecha de una definición no vale para un término vaciado si ella tiene otra palabra en la papelera sin vaciar (2 c 2, caso A1):
 *    según se junte antes o después, esa otra palabra está vaciada o no. Se reconoce por su huella: lo único que cambia es esa definición
 *    en ese término y, si nada más lo pide, él y lo que se vería en él.
 */
import type { Id } from '../../../../src/dominio/tipos'
import { ensayar } from '../../../../src/datos/nucleo/escritura'
import { vaciarPapelera } from '../../../../src/datos/nucleo/gestos'
import { vista } from '../../../../src/datos/nucleo/vista'
import { fechaMayor } from './guardado'
import { comparados, distintas, loVivo, retrato, situacion } from './retrato'
import { loQueNoPideLaFecha, loQueSeVaciaSolo } from './segun-las-reglas'
import type { Momento } from './sorpresas'

export const SE_VACIO_SOLO = 'lo que se vació solo, porque la papelera lo enseñaba con algo «en uso», deja de verse también donde eso seguía vivo'
export const NO_VUELVE_EN_USO = 'un término vaciado no se ve «en uso», ni en él la definición, donde solo lo pedía la fecha de ella y tiene otra palabra en la papelera'

const nadieCrea = (): Id => {
  throw new Error('Vaciar no crea nada.')
}
/** Ese momento, con la papelera vaciada. */
export const vaciada = (m: Momento): Momento => ensayar(m.crudo, m.calculo, vaciarPapelera(), fechaMayor(m.crudo) + 1, nadieCrea)

/** Las marcas propias que deja vaciar en ese momento: las de lo que se vacía solo. */
export function marcasPropias(m: Momento, vaciado = vaciada(m).crudo): Id[] {
  return [...loQueSeVaciaSolo(m).keys()].map((k) => k.slice(k.indexOf(':') + 1)).filter((id) => vaciado.marcas.get(id) !== m.crudo.marcas.get(id))
}

/** Lo mismo que `vaciada`, sin esas marcas: como si lo que se vacía solo siguiera en la papelera. */
export function vaciadaSinLoSolo(m: Momento): Momento {
  const { crudo } = vaciada(m)
  const marcas = new Map(crudo.marcas)
  for (const id of marcasPropias(m, crudo)) {
    const era = m.crudo.marcas.get(id)
    if (era) marcas.set(id, era)
    else marcas.delete(id)
  }
  const sin = { ...crudo, marcas }
  return { crudo: sin, calculo: vista(sin) }
}

/**
 * La huella de la segunda excepción en un momento: las definiciones que no piden un término vaciado, en él; y, si nada más lo pide y no se
 * ve, él y lo que se vería en él.
 */
export function huellaDeLosQueNoVuelven(m: Momento): (k: string) => boolean {
  const r = retrato(m.calculo)
  const enlaces = new Set([...loQueNoPideLaFecha(m.crudo)].filter((l) => !r.has(`en:${l}`)))
  const deQue = (enlace: string): Id => enlace.slice(enlace.lastIndexOf('~') + 1)
  const terminos = new Set([...enlaces].map(deQue).filter((t) => situacion(r, `terminos:${t}`) === 'no se ve'))
  return (k) => (k.startsWith('terminos:') && terminos.has(k.slice('terminos:'.length))) || (k.startsWith('en:') && (enlaces.has(k.slice('en:'.length)) || terminos.has(deQue(k))))
}

export interface Diferencia {
  clase: string
  detalle: string
  admitida: boolean
}

/**
 * Dos órdenes que tendrían que verse igual en lo vivo: `a`, vaciando antes de juntar; `b`, después. `aSinLoSolo` es el primero sin las
 * marcas propias. Lo que cambia y no es de ninguna de las dos excepciones, falla con la clase de siempre.
 */
export function ordenesDistintos(clase: string, a: Momento, b: Momento, aSinLoSolo: () => Momento): Diferencia[] {
  const [va, vb] = [loVivo(retrato(a.calculo)), loVivo(retrato(b.calculo))]
  const claves = distintas(va, vb)
  if (claves.length === 0) return []
  const sin = aSinLoSolo()
  const vs = loVivo(retrato(sin.calculo))
  const [enUno, enOtro] = [huellaDeLosQueNoVuelven(sin), huellaDeLosQueNoVuelven(b)]
  const quedan = distintas(vs, vb)
  const noVuelven = quedan.filter((k) => enUno(k) || enOtro(k))
  if (noVuelven.length < quedan.length) return [{ clase, detalle: comparados(va, vb), admitida: false }]
  const solas = claves.filter((k) => vs.get(k) === vb.get(k))
  return [
    ...(solas.length > 0 ? [{ clase: SE_VACIO_SOLO, detalle: `${clase}: ${comparados(va, vb, solas)}`, admitida: true }] : []),
    ...(noVuelven.length > 0 ? [{ clase: NO_VUELVE_EN_USO, detalle: `${clase}: ${comparados(vs, vb, noVuelven)}`, admitida: true }] : []),
  ]
}
