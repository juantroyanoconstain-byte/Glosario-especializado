/**
 * Cuándo dos palabras o expresiones son el mismo término.
 *
 * - Lo que se guarda y se enseña: como lo escribió el dueño, solo sin caracteres invisibles, con las tildes unificadas
 *   (NFC) y con los espacios sencillos (`limpiarTermino`).
 * - Lo que se compara: eso mismo, en minúsculas. Las tildes cuentan: «publicó» y «público» son dos términos
 *   (`claveDeTermino`).
 * - Para avisar: además, sin tildes ni diéresis. Si dos términos solo se distinguen en eso, la app pregunta si son el
 *   mismo (`claveSinTildes`).
 *
 * `clave`, de normalizar.ts, es la de la versión 1: junta lo que solo se distingue por una tilde y no quita los
 * caracteres invisibles.
 */
import { plegar } from '../normalizar'

/**
 * Lo que no se ve: guion blando, espacio de anchura cero, marca de orden de bytes, marcas de dirección, selectores de
 * variante… y los caracteres de control que no son un espacio ni un salto de línea.
 */
const INVISIBLES = /[\p{Cf}\p{Default_Ignorable_Code_Point}\u0000-\u0008\u000e-\u001f\u007f-\u0084\u0086-\u009f]/gu

/** Espacios y saltos de línea de cualquier clase (también U+0085, que `\s` no incluye). */
const ESPACIOS = /[\s\u0085]+/gu

/** El nombre de un término tal como se guarda: con sus mayúsculas y sus tildes, sin nada que no se vea. */
export function limpiarTermino(texto: string): string {
  // Primero los invisibles: uno entre una letra y su tilde suelta impediría juntarlas.
  return texto.replace(INVISIBLES, '').normalize('NFC').replace(ESPACIOS, ' ').trim()
}

/** Dos textos con la misma clave son el mismo término: no cuentan las mayúsculas, pero sí las tildes. */
export function claveDeTermino(texto: string): string {
  return limpiarTermino(texto).toLocaleLowerCase('es')
}

/** Igual para dos términos que solo se distinguen en una tilde o una diéresis. La ñ se conserva: «año» no es «ano». */
export function claveSinTildes(texto: string): string {
  return plegar(claveDeTermino(texto))
}
