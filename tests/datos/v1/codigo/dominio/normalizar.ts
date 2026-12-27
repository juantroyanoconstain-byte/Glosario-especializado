/**
 * Normalización de textos.
 *
 * - Lo que se guarda: tal cual, solo unificado a NFC (misma forma interna de las tildes).
 * - Lo que se compara o se busca: sin mayúsculas, tildes ni diéresis, pero la ñ se conserva
 *   («año» ≠ «ano»).
 */

const MARCA_ENIE = '\u0001'

/** Unifica cómo se guardan las tildes, sin cambiar el texto visible. */
export function nfc(texto: string): string {
  return texto.normalize('NFC')
}

/** Pliega un texto para buscar o comparar: minúsculas, sin tildes ni diéresis, conservando la ñ. */
export function plegar(texto: string): string {
  return texto
    .normalize('NFC')
    .toLocaleLowerCase('es')
    .replaceAll('ñ', MARCA_ENIE)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll(MARCA_ENIE, 'ñ')
}

/** Clave para detectar nombres iguales (duplicados): plegado y con espacios unificados. */
export function clave(texto: string): string {
  return plegar(texto).replace(/\s+/gu, ' ').trim()
}

/** Identificador legible para enlaces: «Obediencia de la fe» → «obediencia-de-la-fe». */
export function slug(texto: string): string {
  return plegar(texto)
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
}

/** Ordena como en un diccionario español: la ñ va después de la n. */
export const colador = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

export function comparar(a: string, b: string): number {
  return colador.compare(a, b)
}

/** Letra del índice A–Z: sin tildes, con Ñ propia; «#» si no empieza por letra. */
export function letraIndice(texto: string): string {
  const primera = plegar(texto.trim()).charAt(0)
  if (!primera) return '#'
  return /\p{L}/u.test(primera) ? primera.toLocaleUpperCase('es') : '#'
}

/** Solo admite enlaces http: y https: (vacío también es válido). */
export function urlSegura(url: string): boolean {
  const t = url.trim()
  if (t === '') return true
  try {
    const u = new URL(t)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

/** Limpia y unifica un texto antes de guardarlo. */
export function limpiar(texto: unknown): string {
  return typeof texto === 'string' ? nfc(texto).trim() : ''
}

/** Limpia un texto largo (cita, nota) conservando los saltos de línea internos. */
export function limpiarLargo(texto: unknown): string {
  if (typeof texto !== 'string') return ''
  return nfc(texto).replace(/\r\n?/g, '\n').trim()
}
