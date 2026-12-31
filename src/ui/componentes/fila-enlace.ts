import { h, type Hijo } from '../h'
import { enlace, type Ruta } from '../rutas'
import { icono, type Icono } from '../svg'

export interface OpcionesFila {
  ruta: Ruta
  texto: Hijo
  /** Segunda línea, más pequeña. */
  detalle?: Hijo
  /** Cuántos hay; el 0 no se enseña. */
  cuenta?: number
  /** Lo que se cuenta aparte, debajo de la cifra: «y 2 en uso». */
  aparte?: string
  icono?: Icono
}

/** Una fila que lleva a otra pantalla, dentro de una `<ul class="lista">`. */
export function filaEnlace(op: OpcionesFila): HTMLLIElement {
  return h(
    'li',
    null,
    h(
      'a',
      { class: 'enlace-fila', href: enlace(op.ruta) },
      op.icono ? icono(op.icono) : '',
      h('span', null, op.texto, op.detalle ? h('small', null, op.detalle) : ''),
      op.aparte ? h('span', { class: 'con-aparte' }, op.cuenta ? h('b', null, op.cuenta) : '', ' ', h('small', null, op.aparte)) : op.cuenta ? h('b', null, op.cuenta) : '',
      icono('der', true),
    ),
  )
}
