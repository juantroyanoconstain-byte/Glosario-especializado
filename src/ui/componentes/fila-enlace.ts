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
      op.cuenta ? h('b', null, op.cuenta) : '',
      icono('der', true),
    ),
  )
}
