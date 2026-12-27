/**
 * Saltar a una letra de la lista de términos. En un teléfono, una tira que se desliza y se queda arriba al bajar; en un
 * computador, donde la lista va en una columna estrecha al lado de la ficha, un desplegable junto al buscador. Las dos
 * cosas dicen además por qué letra se va.
 */
import { h, vaciarYPoner } from '../h'
import { nombreLetra } from './lista-terminos'

export interface SaltoDeLetras {
  tira: HTMLElement
  desplegable: HTMLSelectElement
  /** Las letras que hay. */
  poner(letras: readonly string[]): void
  /** Por qué letra se va. */
  marcar(letra: string | undefined): void
}

/**
 * `irA` lleva a esa letra; con `enfocar`, también el foco, para seguir con el tabulador por sus términos. (Desde el
 * desplegable, al salir de él: antes, con las flechas se sigue eligiendo.)
 */
export function saltoDeLetras(irA: (letra: string, enfocar: boolean) => void): SaltoDeLetras {
  const tira = h('nav', { class: 'letras solo-telefono', 'aria-label': 'Ir a la letra' })
  const desplegable = h('select', {
    class: 'ir-a-letra solo-computador',
    'aria-label': 'Ir a la letra',
    title: 'Ir a la letra',
    onchange: () => {
      elegida = true
      irA(desplegable.value, false)
    },
    onkeydown: (ev) => {
      const { key, shiftKey } = ev as KeyboardEvent
      if (elegida && key === 'Tab' && !shiftKey) irA(desplegable.value, true)
    },
    onblur: () => (elegida = false),
  })
  const botones = new Map<string, HTMLElement>()
  let actual: string | undefined
  /** Si se acaba de elegir una letra en el desplegable, y el foco sigue en él. */
  let elegida = false

  return {
    tira,
    desplegable,
    poner(letras) {
      if ([...botones.keys()].join('') === letras.join('')) return
      botones.clear()
      for (const l of letras) {
        const nombre = l === '#' ? 'Otros' : `Letra ${l}`
        botones.set(l, h('button', { type: 'button', class: 'letra', 'aria-label': nombre, onclick: () => irA(l, true) }, l))
      }
      vaciarYPoner(tira, [...botones.values()])
      // El signo, como en la tira: con «Otros» escrito, el desplegable le quitaría su sitio al buscador que tiene al lado.
      vaciarYPoner(desplegable, letras.map((l) => h('option', { value: l, 'aria-label': nombreLetra(l) }, l)))
      actual = undefined
    },
    marcar(letra) {
      if (letra === actual) return
      botones.get(actual ?? '')?.removeAttribute('aria-current')
      actual = letra
      const boton = botones.get(letra ?? '')
      if (!letra || !boton) return
      boton.setAttribute('aria-current', 'true')
      desplegable.value = letra
      // Solo se mueve la tira, y lo justo: que se vea entera la letra por la que se va.
      const fila = tira.getBoundingClientRect()
      const suya = boton.getBoundingClientRect()
      if (suya.left < fila.left || suya.right > fila.right) tira.scrollLeft += (suya.left + suya.right - fila.left - fila.right) / 2
    },
  }
}
