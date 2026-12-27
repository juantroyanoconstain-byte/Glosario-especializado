/**
 * «Seguir donde lo dejé»: el versículo al que se vuelve.
 *
 * La posición es el versículo en el que va el dueño. Cambia al abrir uno para añadir palabras y con «Siguiente
 * versículo» (`siguiente`, en libros.ts: tras el último de un capítulo, el primero del siguiente). Por eso «Seguir» lleva
 * a ese mismo versículo y no al que viene detrás: puede haberse quedado a medias.
 */
import { existeRef, LIBROS, primeroDe, versiculosDe, type IdLibro, type Libro, type Ref } from './libros'

/**
 * Dónde seguir. Si el capítulo de la posición está terminado, en el primer versículo del primer capítulo de ese libro
 * sin terminar. null: todavía no hay posición, o es de un versículo que no existe.
 */
export function dondeSeguir(
  posicion: Ref | null,
  terminados: readonly { libro: IdLibro; capitulo: number }[],
  libros: readonly Libro[] = LIBROS,
): Ref | 'todos-terminados' | null {
  if (!posicion || !existeRef(posicion, libros)) return null
  const { libro } = posicion
  const acabados = new Set(terminados.filter((t) => t.libro === libro).map((t) => t.capitulo))
  if (!acabados.has(posicion.capitulo)) return posicion
  for (let capitulo = 1; versiculosDe(libro, capitulo, libros); capitulo++) {
    if (!acabados.has(capitulo)) return primeroDe(libro, capitulo, libros)
  }
  return 'todos-terminados'
}
