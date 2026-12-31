/**
 * Las situaciones en las que más se cruza todo. Al azar, algunas salen una vez en mil historias: por eso hay unas cuantas elegidas porque
 * pasan por ellas, y se cuentan. Si el generador cambia y dejan de salir, la prueba lo dice, y hay que elegir otras: vale cualquiera.
 */
import type { Id } from '../../../../src/dominio/tipos'
import type { Calculo, Crudo } from '../../../../src/datos/nucleo/tipos'
import type { Perfil } from './generador'
import { comoEsta } from './guardado'

/** Las que tienen que salir. «Aviso» es que la vista lo dice; «en uso», que se ve algo de la papelera, vaciado o que nunca llegó. */
export const SITUACIONES = [
  ...['por-necesidad', 'sin-palabra', 'devuelta', 'circulo', 'termino-vaciado', 'documento-vaciado', 'preferidas'].map((x) => `aviso: ${x}`),
  ...['sin-obra', 'sin-edicion', 'edicion-de-otra-obra', 'sin-autor', 'sin-promulgador'].map((x) => `aviso: ${x}`),
  ...['terminos, papelera', 'terminos, tapada', 'terminos, recreada', 'autores, papelera', 'autores, tapada'].map((x) => `en uso: ${x}`),
  ...['obras, papelera', 'obras, tapada', 'ediciones, papelera', 'ediciones, tapada'].map((x) => `en uso: ${x}`),
  'tres uniones seguidas',
  'un término con tres lazos de familia',
]

/** El perfil y la semilla de las elegidas: con ellas, cada situación sale en tres historias por lo menos; y «Vaciar el glosario», en dos más. */
export const ELEGIDAS: readonly (readonly [Perfil, number])[] = [
  ['dano', 22582], ['dano', 23990], ['dano', 24848], ['dano', 25505], ['dano', 27409], ['dano', 27925], ['dano', 27928], ['dano', 30072],
  ['dano', 30143], ['dano', 33038], ['dano', 33398], ['dano', 35307], ['dano', 35368], ['dano', 35764], ['dano', 38604], ['dano', 38853],
  ['dano', 39945], ['vaciados', 41060], ['vaciados', 41337], ['choques', 141052], ['empates', 130542], ['empates', 130571], ['empates', 131403],
  ['choques-dias', 150462], ['choques-dias', 150837], ['solo-nuevos-uniones', 121042], ['general', 1345],
]

export function situacionesDe({ crudo, calculo: { visto, derivado } }: { crudo: Crudo; calculo: Calculo }): Set<string> {
  const hay = new Set<string>()
  for (const { clase } of derivado.avisos) hay.add(`aviso: ${clase}`)
  for (const [clave, { desde }] of derivado.porNecesidad) hay.add(`en uso: ${clave.slice(0, clave.indexOf(':'))}, ${desde}`)
  if ([...crudo.terminos.keys(), ...crudo.marcas.keys()].some((t) => unionesSeguidas(crudo, t) > 2)) hay.add('tres uniones seguidas')
  const lados = [...visto.familias.values()].flatMap(({ a, b, borradoEn }) => (borradoEn === null ? [a, b] : [])).sort()
  if (lados.some((t, i) => t === lados[i + 2])) hay.add('un término con tres lazos de familia')
  return hay
}

/** Con cuántos términos, uno detrás de otro, se ha ido uniendo este. */
function unionesSeguidas(c: Crudo, termino: Id): number {
  const vistos: Id[] = []
  let t: Id | undefined = termino
  while (t !== undefined && !vistos.includes(t)) {
    vistos.push(t)
    t = comoEsta(c, 'terminos', t) === 'viva' ? undefined : (c.terminos.get(t) ?? c.marcas.get(t))?.unidoA
  }
  return vistos.length - 1
}
