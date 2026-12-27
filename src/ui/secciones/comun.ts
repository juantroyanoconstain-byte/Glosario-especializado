/** Lo que usan varias secciones. */
import { AJUSTE, type Repositorio } from '../../datos/repositorio'
import { h, vaciarYPoner, type Hijo } from '../h'

/** Lo que se dice si el navegador no deja guardar lo que se elige para este aparato (ver en-este-aparato.ts). */
export const NO_SE_RECORDARA = 'Hecho, pero este navegador no deja guardarlo: la próxima vez que abras la app estará como antes.'

/** Todavía no se ha guardado nunca nada en este aparato. */
export const sinEstrenar = (repo: Repositorio): boolean => !repo.ajuste<number>(AJUSTE.ultimoCambio)

export function listaAvisos(avisos: string[]): HTMLElement[] {
  return avisos.length ? [h('p', null, h('strong', null, 'Avisos:')), h('ul', null, avisos.map((a) => h('li', null, a)))] : []
}

/**
 * ¿Se puede llevar el foco a lo que sale en `zona`? Sí, si estaba en ella, se había perdido o está en algo que no
 * se usa con el teclado (como el contenido principal, que lo recibe al pulsar en un botón desactivado). No, si se
 * está usando otra cosa (un campo, un botón, un enlace…).
 */
export function focoLibre(zona: HTMLElement): boolean {
  const foco = document.activeElement
  return !(foco instanceof HTMLElement) || zona.contains(foco) || foco.tabIndex < 0
}

export interface Apartado {
  el: HTMLDetailsElement
  /** Lo que se dice debajo del título, para saber sin abrirlo si hay algo que hacer (`tono`: en ámbar o en rojo). */
  decir(texto: string, tono?: 'ojo' | 'mal'): void
  /** Lleva el foco a su título, que se ve también plegado. */
  enfocar(): void
}

/**
 * Un renglón que se despliega: lo que no hace falta casi nunca, pero hay que poder encontrar. `clave` lo distingue de los
 * demás para que, al volver a la pantalla, siga como se dejó (ver senas.ts).
 */
export function apartado(clave: string, titulo: string, dentro: Hijo[]): Apartado {
  const estado = h('small')
  const resumen = h('summary', null, h('h2', null, titulo), ' ', estado)
  return {
    el: h('details', { class: 'apartado', 'data-apartado': clave }, resumen, h('div', { class: 'dentro' }, dentro)),
    decir: (texto, tono) => {
      estado.className = tono ?? ''
      vaciarYPoner(estado, texto)
    },
    enfocar: () => resumen.focus(),
  }
}
