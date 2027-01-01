import { HA_CAMBIADO } from '../anunciar'
import { h } from '../h'
import { sinPartir } from './sin-partir'

/** Una frase, o una lista de nombres que va debajo de la anterior. */
export type Dicho = string | string[]
/** Lo que se dice, o algo ya hecho. Una frase vacía no se pone. */
export type Parrafo = Dicho | HTMLElement

/**
 * Lo que se lee en una pregunta (`confirmar`): frases y listas, una debajo de otra. `haCambiado`, de `anunciarYHacer`: los datos ya no son
 * los de la pregunta de antes, y eso va lo primero.
 */
export function parrafos(dichos: readonly Parrafo[], haCambiado = false): HTMLElement {
  return h(
    'div',
    null,
    haCambiado ? h('p', { class: 'nota' }, HA_CAMBIADO) : '',
    dichos.map((dicho) => {
      if (typeof dicho === 'string') return dicho && h('p', null, sinPartir(dicho))
      if (!Array.isArray(dicho)) return dicho
      return h(
        'ul',
        { class: 'vinetas' },
        dicho.map((x) => h('li', null, x)),
      )
    }),
  )
}
