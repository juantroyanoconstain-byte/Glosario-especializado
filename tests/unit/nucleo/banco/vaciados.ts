/**
 * P14, sin contar lo vaciado (apartado 12 de DATOS-v2.md, [31-12 b]). Lo que el dueño vació no vuelve: por eso una historia no se ve igual
 * que hecha sin vaciar nunca, ni vaciar antes de juntar se ve igual que vaciar después, y eso no es un fallo. Lo que se compara es todo
 * lo demás: de los dos lados se quita lo vaciado en cualquiera de ellos, con lo que lo une a otras cosas, y lo que solo se ve por ello.
 *
 * Qué está vaciado se lee de lo guardado (guardado.ts), y qué se ve solo por ello lo dicen las reglas (segun-las-reglas.ts). Al núcleo no
 * se le pregunta: si su vista tapara de más, se descontaría solo. Lo que sí se descuenta es lo que él deje mal escrito en lo guardado, y
 * eso lo miran otras: que «Vaciar» no marca nada que la papelera no enseñara, P5 (cada marca y cada lista) y P20 (lo que deja de verse);
 * que al juntar no se cambia ni se pierde ninguna marca, P5 y PM; y que todo lo que no se ve se vació a sabiendas, con esa existencia o
 * una posterior, P7b. Sembrando esos fallos en el núcleo, de uno en uno, los cazan ellas.
 */
import { TABLAS, type Id } from '../../../../src/dominio/tipos'
import { ensayar } from '../../../../src/datos/nucleo/escritura'
import { vaciarPapelera } from '../../../../src/datos/nucleo/gestos'
import { fechaMayor, loVaciado } from './guardado'
import { comparados, distintas, loVivo, retrato, type Retrato } from './retrato'
import { loQueSoloSeVePor } from './segun-las-reglas'
import type { Momento } from './sorpresas'

const nadieCrea = (): Id => {
  throw new Error('Vaciar no crea nada.')
}
/** Ese momento, con la papelera vaciada. */
export const vaciada = (m: Momento): Momento => ensayar(m.crudo, m.calculo, vaciarPapelera(), fechaMayor(m.crudo) + 1, nadieCrea)

/** Las fichas de las que habla una clave del retrato: la suya, o las que une un enlace, un versículo, una expresión o una familia. */
function fichasDe(k: string): string[] {
  const [clase, id] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)]
  const [uno, otro] = [id.slice(0, id.lastIndexOf('~')), id.slice(id.lastIndexOf('~') + 1)]
  if ((TABLAS as readonly string[]).includes(clase)) return [k]
  if (clase === 'en') return [`definiciones:${uno}`, `terminos:${otro}`]
  if (clase === 'expresion') return [`terminos:${uno}`, `terminos:${otro}`]
  if (clase === 'versiculo') return [`terminos:${uno}`]
  return clase === 'familia' ? [`terminos:${id}`] : []
}

/** Lo que se ve vivo, sin esas fichas ni nada que hable de ellas. De una familia quedan los demás. */
function sinEsas(r: Retrato, fuera: ReadonlySet<string>): Retrato {
  const quedan = new Map<string, string>()
  for (const [k, como] of loVivo(r)) {
    if (fuera.has(k) || fichasDe(k).some((f) => fuera.has(f))) continue
    const suyo = k.startsWith('familia:') ? como.split(' ').filter((t) => !fuera.has(`terminos:${t}`)).join(' ') : como
    if (suyo !== '') quedan.set(k, suyo)
  }
  return quedan
}

/**
 * Lo que dos momentos enseñan vivo, sin lo vaciado: lo que en cualquiera de los dos está vaciado, y lo que en alguno se ve como se ve solo
 * por ello. Esto último se busca solo si hace falta: es decir las reglas otra vez.
 */
export function sinLoVaciado(a: Momento, b: Momento): [Retrato, Retrato] {
  const vaciado = new Set([...loVaciado(a.crudo), ...loVaciado(b.crudo)])
  const sin = (fuera: ReadonlySet<string>): [Retrato, Retrato] => [sinEsas(retrato(a.calculo), fuera), sinEsas(retrato(b.calculo), fuera)]
  const sinEllo = sin(vaciado)
  if (distintas(...sinEllo).length === 0) return sinEllo
  return sin(new Set([...vaciado, ...loQueSoloSeVePor(a.crudo, vaciado), ...loQueSoloSeVePor(b.crudo, vaciado)]))
}

/** Dos órdenes de lo mismo, vaciar antes de juntar o después: lo que enseñan vivo de distinta manera, sin contar lo vaciado. */
export function ordenesDistintos(a: Momento, b: Momento): string[] {
  const [x, y] = sinLoVaciado(a, b)
  return distintas(x, y).length > 0 ? [comparados(x, y)] : []
}
