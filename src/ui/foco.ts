/**
 * El foco, cuando ya no está lo que lo tenía: porque se ha borrado, o porque la pantalla se ha vuelto a pintar mientras se
 * estaba en un mensaje o en un cuadro (los datos cambiaron en otra pestaña).
 */
import type { Id } from '../dominio/tipos'
import { buscarPorSenas, senasDe, type Senas } from './senas'

/** Dónde estaba el foco, para poder volver. */
export interface SitioDelFoco {
  el: HTMLElement
  /** Por si mientras tanto se vuelve a pintar la pantalla. */
  senas: Senas
  /** Lo que lo envuelve, de dentro afuera: por si ya no está. */
  dentroDe: HTMLElement[]
}

export function sitioDelFoco(el: Element | null): SitioDelFoco | null {
  if (!(el instanceof HTMLElement) || el === document.body) return null
  const dentroDe: HTMLElement[] = []
  for (let p = el.parentElement; p; p = p.parentElement) dentroDe.push(p)
  return { el, senas: senasDe(el, document.body), dentroDe }
}

/**
 * Devuelve el foco a donde estaba, sin mover la página. Si aquello ya no está, a lo más cercano que quede: lo mismo,
 * pintado otra vez; el título del apartado en el que estaba; o el de la pantalla.
 */
export function volverAlFoco(sitio: SitioDelFoco | null): void {
  const enfocar = (el: HTMLElement | null | undefined): boolean => {
    el?.focus({ preventScroll: true })
    return el != null && document.activeElement === el
  }
  if (enfocar(sitio?.el) || enfocar(sitio && buscarPorSenas(sitio.senas, document.body))) return
  const dialogo = [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1)
  for (const caja of [...(sitio?.dentroDe ?? []), dialogo, document.querySelector('#contenido')]) {
    const titulo = caja?.isConnected ? caja.querySelector<HTMLElement>('h1, h2, h3') : null
    if (titulo && !titulo.hasAttribute('tabindex')) titulo.tabIndex = -1
    if (enfocar(titulo)) return
  }
}

/** Si el foco se ha quedado en el aire. */
export const sinFoco = (): boolean => !document.activeElement || document.activeElement === document.body

/** Lo que tiene que verse de algo para saber qué es: por dónde empieza, y dos o tres renglones (en puntos). */
const SU_PRINCIPIO = 100

/** Si se ve su principio, entre las barras de arriba y de abajo. */
export function seVeSuPrincipio(el: HTMLElement): boolean {
  const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(document.documentElement)
  const { top, height } = el.getBoundingClientRect()
  const fondo = window.innerHeight - (parseFloat(scrollPaddingBottom) || 0)
  return top >= (parseFloat(scrollPaddingTop) || 0) && top + Math.min(height, SU_PRINCIPIO) <= fondo
}

/** Pasa el foco a algo entero (una tarjeta, una fila), nunca a uno de sus botones; si no se ve por dónde empieza, lo pone a la vista. */
export function pasarA(el: HTMLElement): void {
  el.focus({ preventScroll: true })
  if (!seVeSuPrincipio(el)) el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
}

const laDe = (id: Id): string => `#contenido :is(article, li):is([data-definicion="${id}"], [data-registro="${id}"])`

/** La misma, en la pantalla de ahora: al cambiar los datos se pintan todas otra vez. */
const nuevaDe = ({ dataset }: HTMLElement): HTMLElement | null => document.querySelector<HTMLElement>(laDe(dataset['definicion'] ?? dataset['registro'] ?? ''))

/**
 * Quita algo de la lista que se está viendo (`quitar`): una tarjeta o una fila. Si el foco se va con ello, pasa a lo que
 * queda en su lugar, y así se sigue por donde se iba: a la siguiente o, si era la última, a la de antes. A la tarjeta
 * entera, nunca a uno de sus botones: haría lo mismo, pero con otra cosa.
 */
export async function alQuitar<T>(id: Id, quitar: () => Promise<T>): Promise<T> {
  const suya = document.querySelector<HTMLElement>(laDe(id))
  const todas = [...document.querySelectorAll<HTMLElement>('#contenido :is(article, li):is([data-definicion], [data-registro])')]
  const lugar = suya ? todas.indexOf(suya) : -1
  const candidatas = lugar < 0 ? [] : [...todas.slice(lugar + 1), ...todas.slice(0, lugar).reverse()]
  const suFoco = suya?.contains(document.activeElement) ?? false
  const resultado = await quitar()
  // Si sigue ahí (no se quitó), el foco también.
  const queda = !suFoco || document.querySelector(laDe(id)) ? undefined : candidatas.map(nuevaDe).find((el) => el !== null)
  if (queda) pasarA(queda)
  return resultado
}
