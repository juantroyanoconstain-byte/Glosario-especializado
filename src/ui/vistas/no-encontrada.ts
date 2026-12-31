/** Lo que se ve cuando no está lo que se buscaba: qué pasa y por dónde seguir. */
import { h, type Hijo } from '../h'
import { enlace } from '../rutas'
import type { Vista } from './tipos'

export const NO_ENCONTRADO = 'No encontrado'

const decir = (parrafos: string[], ...botones: Hijo[]): Hijo[] => [
  h('h1', { tabindex: '-1' }, NO_ENCONTRADO),
  parrafos.map((p) => h('p', null, p)),
  h('div', { class: 'fila-botones' }, botones),
]

/**
 * Algo del glosario que ya no está: un enlace de antes, lo que se borró en otra pestaña… `que`: «Ese término», «Ese documento».
 * `nota`: si quedó algo escrito sin guardar, qué pasa con ello (ver notaDeLoAnotado).
 */
export const yaNoEsta = (que: string, nota = ''): Hijo[] =>
  decir(
    [`${que} no existe o está en la papelera.`, nota].filter(Boolean),
    h('a', { class: 'boton', href: enlace({ vista: 'glosario' }) }, 'Ir al Glosario'),
    h('a', { class: 'boton llano', href: enlace({ vista: 'papelera' }) }, 'Mirar en la papelera'),
  )

export const vistaYaNoEsta = (que: string, nota = ''): Vista => ({ titulo: NO_ENCONTRADO, el: h('section', null, yaNoEsta(que, nota)) })

/** Una dirección que no es de ninguna pantalla: mal copiada, por ejemplo. */
export const vistaNoEncontrada = (): Vista => ({
  titulo: NO_ENCONTRADO,
  el: h(
    'section',
    null,
    decir(['Esa dirección no es de ninguna pantalla de la app.'], h('a', { class: 'boton', href: enlace({ vista: 'inicio' }) }, 'Ir a Inicio')),
  ),
})
