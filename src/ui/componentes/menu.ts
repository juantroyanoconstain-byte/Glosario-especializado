import { sitioDelFoco, volverAlFoco } from '../foco'
import { h, idUnico } from '../h'
import { icono, type Icono } from '../svg'

export interface OpcionMenu {
  icono: Icono
  texto: string
  /** Lo que se hace al elegirla, con el menú ya cerrado y el foco otra vez en el botón que lo abrió. */
  hacer: () => void
  /** Borra o quita algo: en rojo. */
  peligro?: boolean
}

/**
 * El menú de un botón «···»: un diálogo con lo que se puede hacer, una cosa por renglón. `titulo` dice de qué es (de cuál
 * de las definiciones), porque el diálogo la tapa. Al cerrarlo, el foco vuelve a `boton` (o al que haya en su lugar, si
 * mientras tanto se pintó otra vez la pantalla): Safari no se lo da a los botones al pulsarlos y, si no, se quedaría en el
 * aire.
 */
export function abrirMenu(boton: HTMLElement, titulo: string, opciones: OpcionMenu[]): void {
  const dialogo = h('dialog', { class: 'dialogo dialogo-menu' })
  const idTitulo = idUnico('menu')
  const suSitio = sitioDelFoco(boton)
  dialogo.setAttribute('aria-labelledby', idTitulo)
  const cerrar = () => {
    dialogo.close()
    dialogo.remove()
    volverAlFoco(suSitio)
  }
  dialogo.append(
    h('h2', { id: idTitulo }, titulo),
    h(
      'ul',
      { class: 'lista' },
      opciones.map((o) =>
        h(
          'li',
          null,
          h(
            'button',
            {
              type: 'button',
              class: o.peligro ? 'enlace-fila peligro' : 'enlace-fila',
              onclick: () => {
                cerrar()
                o.hacer()
              },
            },
            icono(o.icono),
            h('span', null, o.texto),
          ),
        ),
      ),
    ),
    h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'boton', onclick: cerrar }, 'Cerrar')),
  )
  dialogo.addEventListener('cancel', (ev) => {
    ev.preventDefault()
    cerrar()
  })
  document.body.appendChild(dialogo)
  dialogo.showModal()
}
