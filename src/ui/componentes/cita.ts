/**
 * Cómo se ven una cita y su lugar en la pantalla. Solo cambia el aspecto: el texto es el mismo, letra por letra, que el
 * que se copia (eso lo hace src/dominio/cita.ts).
 */
import { dondeEstan } from '../../busqueda/buscador'
import { entrecomillar } from '../../dominio/cita'
import { h, type Hijo } from '../h'

/** Un trozo de texto; los `juntos` no se parten al final de un renglón. */
export interface Trozo {
  texto: string
  junto: boolean
}

/**
 * «n. 12», «cap. V», «vv. 1–2», «s. VI», «§ 3»: una abreviatura con su número; o «2.º párrafo»: un ordinal con lo suyo.
 * El primer paréntesis es lo que hay delante (nada, un espacio, «(»…): así no se toma por abreviatura el final de una
 * palabra. (Se podría mirar hacia atrás con «(?<!…)», pero hay versiones de Safari que no lo entienden.)
 */
const CON_SU_NUMERO = /(^|[^\p{L}\p{N}])((?:\p{L}{1,6}\.[ºª]?|§§?)\s(?:\d[\p{N}.,:–—/-]*|[IVXLCDM]+(?:[–—-][IVXLCDM]+)*(?!\p{L}))|\d+\.[ºª]\s\p{L}+)/gu

/** Parte un texto para que ninguna abreviatura se separe de su número. Al juntar los trozos sale el mismo texto. */
export function trozosConSuNumero(texto: string): Trozo[] {
  const trozos: Trozo[] = []
  let desde = 0
  for (const m of texto.matchAll(CON_SU_NUMERO)) {
    const junto = m[2] ?? ''
    const donde = m.index + (m[1] ?? '').length
    if (donde > desde) trozos.push({ texto: texto.slice(desde, donde), junto: false })
    trozos.push({ texto: junto, junto: true })
    desde = donde + junto.length
  }
  if (desde < texto.length) trozos.push({ texto: texto.slice(desde), junto: false })
  return trozos
}

/** Ese texto, con cada abreviatura junto a su número. */
export const conSuNumero = (texto: string): Hijo[] =>
  trozosConSuNumero(texto).map((t) => (t.junto ? h('span', { class: 'nr' }, t.texto) : t.texto))

/** Lo que se saltó de una cita: «[…]». */
const CORTE = /(\[(?:…|\.\.\.)\])/u

/** El texto, con las palabras encontradas señaladas. */
export function conLoHallado(texto: string, halladas: ReadonlySet<string>): Hijo[] {
  const trozos: Hijo[] = []
  let desde = 0
  for (const [principio, final] of dondeEstan(texto, halladas)) {
    trozos.push(texto.slice(desde, principio), h('mark', null, texto.slice(principio, final)))
    desde = final
  }
  trozos.push(texto.slice(desde))
  return trozos
}

/** En un resultado caben unos tres renglones: si lo encontrado empieza más allá de esta letra, no se vería. */
const LEJOS = 80
/** Cuánto se deja delante de lo encontrado, para que se entienda. */
const DELANTE = 30

/** La cita, ya entre comillas, a partir de lo encontrado si queda lejos del principio: «[…] …». */
export function desdeLoHallado(cita: string, halladas: ReadonlySet<string>): string {
  const primera = dondeEstan(cita, halladas)[0]?.[0] ?? 0
  if (primera <= LEJOS) return cita
  const corte = cita.lastIndexOf(' ', primera - DELANTE)
  return `«[…] ${cita.slice(corte + 1)}`
}

/** La cita entre comillas, con los cortes («[…]») en gris; y, si viene de una búsqueda, con lo encontrado señalado y a la vista. */
export function citaVisible(cita: string, halladas: ReadonlySet<string> = new Set()): Hijo[] {
  return desdeLoHallado(entrecomillar(cita), halladas)
    .split(CORTE)
    .map((t, i) => (i % 2 ? h('span', { class: 'corte' }, t) : conLoHallado(t, halladas)))
}
