/**
 * Los límites de lo que se puede guardar: cómo es un identificador y entre qué momentos cabe una fecha interna.
 *
 * Los comprueba el lector de copias (formato2.ts), que rechaza entera la copia que no los cumple. Por eso nada de lo que se
 * guarde puede pasarlos: sería algo guardado que no se podría exportar y volver a leer.
 */
import type { Id } from '../../dominio/tipos'

/**
 * El último momento del 31-12-9999. Con una fecha mayor, de una copia tocada a mano, el reloj de la app (que escribe por
 * encima de todo lo guardado) se quedaría sin sitio.
 */
export const FECHA_INTERNA_MAXIMA = Date.UTC(9999, 11, 31, 23, 59, 59, 999)

/** Una fecha interna (`creadoEn`, `actualizadoEn`, `existeEn`, `borradoEn`…): milisegundos enteros, de 0 a ese momento. */
export function esFechaInterna(x: unknown): x is number {
  return typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= FECHA_INTERNA_MAXIMA
}

const ID = /^[0-9A-Za-z][0-9A-Za-z_-]*$/

/**
 * ¿Sirve como identificador? Letras sin tilde, cifras, guion y guion bajo, sin empezar por guion; hasta 100 caracteres, o
 * 102 si empieza por «p-», que es como se llama el término recuperado de una definición (`idProvisional`).
 */
export function idValido(x: unknown): x is Id {
  return typeof x === 'string' && x.length <= (x.startsWith('p-') ? 102 : 100) && ID.test(x)
}
