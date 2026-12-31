import { estadoVacio } from '../componentes/estados'
import { h } from '../h'
import { enlace } from '../rutas'
import type { Contexto, Vista } from './tipos'

/**
 * El localizador llega con la biblioteca de fuentes, en otra versión. Su sitio en la navegación está desde ahora para que
 * los demás no cambien de lugar después: se dice qué hará, que aún no está, y qué se puede hacer mientras.
 */
export function vistaLocalizar(_ctx: Contexto): Vista {
  return {
    titulo: 'Localizar',
    el: h(
      'section',
      { class: 'vista-localizar' },
      h('h1', { tabindex: '-1' }, 'Localizar'),
      estadoVacio({
        icono: 'localizar',
        titulo: 'Todavía no está en esta versión',
        texto:
          'Aquí buscarás una palabra en los documentos y verás todos los lugares donde aparece. Mientras tanto, puedes añadir a mano las definiciones que encuentres.',
        // Los mismos que en Biblia, y no «Ir a Biblia»: mientras esa pantalla tampoco esté, sería ir de una puerta cerrada a otra.
        acciones: [
          h('a', { class: 'boton primario', href: enlace({ vista: 'nueva' }) }, 'Añadir una definición a mano'),
          h('a', { class: 'boton llano', href: enlace({ vista: 'glosario' }) }, 'Ir al Glosario'),
        ],
      }),
    ),
  }
}
