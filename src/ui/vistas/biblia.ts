import { estadoVacio } from '../componentes/estados'
import { h } from '../h'
import { enlace } from '../rutas'
import type { Contexto, Vista } from './tipos'

/** Provisional: los libros, los capítulos y sus versículos llegan con la pantalla de Biblia de esta misma fase. */
export function vistaBiblia(_ctx: Contexto): Vista {
  return {
    titulo: 'Biblia',
    el: h(
      'section',
      { class: 'vista-biblia estrecha' },
      h('h1', { tabindex: '-1' }, 'Biblia'),
      estadoVacio({
        icono: 'biblia',
        titulo: 'Todavía no está en esta versión',
        texto:
          'Aquí elegirás un capítulo y apuntarás sus palabras, versículo a versículo. Mientras tanto, puedes añadir a mano las definiciones que encuentres.',
        acciones: [
          h('a', { class: 'boton primario', href: enlace({ vista: 'nueva' }) }, 'Añadir una definición a mano'),
          h('a', { class: 'boton llano', href: enlace({ vista: 'glosario' }) }, 'Ir al glosario'),
        ],
      }),
    ),
  }
}
