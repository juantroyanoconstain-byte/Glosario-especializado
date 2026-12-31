/** En qué orden se nombra lo que cambia con algo: por clases (términos, autores…) y, dentro de cada una, de la A a la Z. */
import type { CambioDeFicha } from '../datos/nucleo/efecto'
import { comparar } from '../dominio/normalizar'
import { TABLAS } from '../dominio/tipos'

/** El efecto de un cambio las da por sus identificadores, que son al azar: la misma pregunta las diría cada vez de una manera. */
export const porNombre = (fichas: readonly CambioDeFicha[]): CambioDeFicha[] =>
  [...fichas].sort((a, b) => TABLAS.indexOf(a.tabla) - TABLAS.indexOf(b.tabla) || comparar(a.nombre, b.nombre))
