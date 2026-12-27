/** Lo que se ve cuando una pantalla (o una lista) no tiene aún nada que enseñar, está en ello o no ha podido. */
import { h, type Hijo } from '../h'
import { icono, type Icono } from '../svg'

export interface OpcionesVacio {
  /** Qué pasa, en una frase corta: «Todavía no hay términos». */
  titulo: string
  /** Por qué, o qué viene ahora. */
  texto?: Hijo
  /** Qué se puede hacer: el primero, `.boton.primario`; los demás, `.boton.llano`. */
  acciones?: Hijo[]
  icono?: Icono
}

/** Nada todavía: se dice qué falta y qué se puede hacer, en vez de dejar la pantalla en blanco. */
export function estadoVacio(op: OpcionesVacio): HTMLElement {
  return h(
    'div',
    { class: 'caja vacio' },
    op.icono ? icono(op.icono) : '',
    h('h2', null, op.titulo),
    op.texto ? h('p', null, op.texto) : '',
    op.acciones ?? '',
  )
}

/** Mientras llega algo. Se anuncia en voz alta, y solo se ve si tarda (ver `.cargando`): así no parpadea. */
export function estadoCarga(texto: string): HTMLElement {
  return h('div', { class: 'cargando', role: 'status' }, h('span', { class: 'giro', 'aria-hidden': 'true' }), h('p', null, texto))
}

/** Algo no ha salido: qué ha pasado (con palabras de la calle, y qué sigue igual) y qué se puede hacer. */
export function estadoError(texto: Hijo, acciones: Hijo[] = []): HTMLElement {
  return h(
    'div',
    { class: 'recado mal', role: 'alert' },
    icono('aviso'),
    h('p', null, texto),
    acciones.length ? h('div', { class: 'fila-botones' }, acciones) : '',
  )
}
