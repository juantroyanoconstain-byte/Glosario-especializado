import { h, type Hijo } from '../h'
import { icono, type Icono } from '../svg'

/** Verde (hecho, comprobado), ámbar (falta algo o hay que mirarlo) o gris (un dato más). */
export type TonoMarca = 'bien' | 'ojo' | ''

/**
 * Un estado: su dibujo y sus palabras («por cotejar», «al día»…). El color y el dibujo no lo dicen solos: quien no los
 * ve, o no los distingue, lee lo mismo. Varias seguidas van en `<ul class="marcas">`, una por `<li>`.
 */
export function marca(dibujo: Icono, texto: Hijo, tono: TonoMarca = ''): HTMLElement {
  return h('span', { class: tono ? `marca ${tono}` : 'marca' }, icono(dibujo, true), h('span', null, texto))
}
