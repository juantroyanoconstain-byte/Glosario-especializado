import { apariencia, elegirApariencia, suscribirApariencia, type Apariencia } from '../apariencia'
import { avisar } from '../avisos'
import { grupoRadios } from '../componentes/campos'
import { h } from '../h'
import type { Seccion } from './tipos'

/** Lo que se dice cuando el navegador no deja guardar lo que se elige en Ajustes para este aparato. */
export const NO_SE_RECORDARA = 'Hecho, pero este navegador no deja guardarlo: la próxima vez que abras la app estará como antes.'

/** El tema y el tamaño de la letra, en este aparato. */
export function seccionApariencia(): Seccion {
  const elegir = (cambio: Partial<Apariencia>) => {
    const tocado = document.activeElement
    const altura = () => tocado?.getBoundingClientRect().top ?? 0
    const antes = altura()
    if (!elegirApariencia(cambio)) avisar(NO_SE_RECORDARA, 'info')
    // Con otra letra, lo de encima ocupa otro tanto: lo que se acaba de tocar sigue debajo del dedo.
    window.scrollBy({ top: altura() - antes, behavior: 'instant' })
  }
  const { tema, letra } = apariencia()
  const colores = grupoRadios({
    leyenda: 'Colores',
    opciones: [
      { valor: 'automatico', etiqueta: 'Automático', ayuda: 'Claro u oscuro, según esté el aparato.' },
      { valor: 'claro', etiqueta: 'Claro' },
      { valor: 'oscuro', etiqueta: 'Oscuro' },
    ],
    valor: tema,
    alCambiar: (v) => elegir({ tema: v }),
    nombre: 'tema',
  })
  const tamano = grupoRadios({
    leyenda: 'Tamaño de la letra',
    opciones: [
      { valor: 'normal', etiqueta: 'Normal' },
      { valor: 'grande', etiqueta: 'Grande' },
      { valor: 'muy-grande', etiqueta: 'Muy grande' },
    ],
    valor: letra,
    alCambiar: (v) => elegir({ letra: v }),
    nombre: 'letra',
  })

  // Si se cambia en otra pestaña, aquí se marca también. Sin volver a pintarlos: el foco puede estar en ellos.
  const marcar = () => {
    const elegido: string[] = Object.values(apariencia())
    for (const grupo of [colores, tamano]) {
      for (const radio of grupo.control.querySelectorAll('input')) radio.checked = elegido.includes(radio.value)
    }
  }
  const dejar = suscribirApariencia(marcar)

  return {
    el: h(
      'section',
      { class: 'bloque' },
      h('h2', null, 'Cómo se ve'),
      h('p', { class: 'ayuda' }, 'Solo en este aparato: no va en las copias.'),
      colores.envoltorio,
      tamano.envoltorio,
    ),
    destruir: dejar,
  }
}
