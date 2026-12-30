/** Lo que usan varias secciones. */
import { AJUSTE, type Repositorio } from '../../datos/repositorio'
import { h } from '../h'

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
