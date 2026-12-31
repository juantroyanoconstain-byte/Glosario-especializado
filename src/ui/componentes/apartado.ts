/** Un renglón que se despliega: lo que no hace falta casi nunca, pero hay que poder encontrar. */
import { h, vaciarYPoner, type Hijo } from '../h'

export interface Apartado {
  el: HTMLDetailsElement
  /** Lo que se dice debajo del título, para saber sin abrirlo qué hay dentro (`tono`: en ámbar o en rojo). */
  decir(texto: string, tono?: 'ojo' | 'mal'): void
  /** Lleva el foco a su título, que se ve también plegado. */
  enfocar(): void
}

/**
 * `clave` lo distingue de los demás de la pantalla: con ella, al volver, sigue abierto o cerrado, como se dejara (ver
 * senas.ts). Va en `data-apartado` o, si es un tramo de un formulario, en `data-seccion`.
 */
export function apartado(clave: string, titulo: string, dentro: Hijo[], dato: 'apartado' | 'seccion' = 'apartado'): Apartado {
  const estado = h('small')
  const resumen = h('summary', null, h('h2', null, titulo), ' ', estado)
  return {
    el: h('details', { class: 'apartado', [`data-${dato}`]: clave }, resumen, h('div', { class: 'dentro' }, dentro)),
    decir: (texto, tono) => {
      estado.className = tono ?? ''
      vaciarYPoner(estado, texto)
    },
    enfocar: () => resumen.focus(),
  }
}
