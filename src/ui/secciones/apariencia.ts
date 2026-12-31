import { letra, tema } from '../apariencia'
import { avisar } from '../avisos'
import { grupoRadios } from '../componentes/campos'
import { h } from '../h'
import { NO_SE_RECORDARA } from './comun'
import type { Seccion } from './tipos'

/** El tema y el tamaño de la letra, en este aparato. */
export function seccionApariencia(): Seccion {
  const colores = grupoRadios({
    leyenda: 'Colores',
    ayuda: 'En automático, según esté el aparato.',
    opciones: [
      { valor: 'automatico', etiqueta: 'Automático' },
      { valor: 'claro', etiqueta: 'Claro' },
      { valor: 'oscuro', etiqueta: 'Oscuro' },
    ],
    valor: tema.valor(),
    alCambiar: (v) => {
      if (!tema.elegir(v)) avisar(NO_SE_RECORDARA, 'info')
    },
    nombre: 'tema',
  })
  const tamano = grupoRadios({
    leyenda: 'Tamaño de la letra',
    opciones: [
      { valor: 'normal', etiqueta: 'Normal' },
      { valor: 'grande', etiqueta: 'Grande' },
      { valor: 'muy-grande', etiqueta: 'Muy grande' },
    ],
    valor: letra.valor(),
    alCambiar: (v) => {
      const altura = () => tamano.control.querySelector(':checked')?.getBoundingClientRect().top ?? 0
      const antes = altura()
      if (!letra.elegir(v)) avisar(NO_SE_RECORDARA, 'info')
      // Lo de encima ocupa ahora más, o menos: lo que se acaba de tocar sigue donde estaba.
      window.scrollBy({ top: altura() - antes, behavior: 'instant' })
    },
    nombre: 'letra',
  })

  // Si se elige en otra pestaña, aquí se marca también. Sin volver a pintarlos: el foco puede estar en ellos.
  const marcar = () => {
    for (const [grupo, valor] of [[colores, tema.valor()], [tamano, letra.valor()]] as const) {
      for (const radio of grupo.control.querySelectorAll('input')) radio.checked = radio.value === valor
    }
  }
  const dejar = [tema.suscribir(marcar), letra.suscribir(marcar)]

  return {
    el: h(
      'section',
      { class: 'bloque' },
      h('h2', null, 'Cómo se ve'),
      h('p', { class: 'ayuda' }, 'Solo en este aparato: no va en las copias.'),
      colores.envoltorio,
      tamano.envoltorio,
    ),
    destruir: () => dejar.forEach((fn) => fn()),
  }
}
