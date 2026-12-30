import { barraDeMas } from '../componentes/barra'
import { h } from '../h'
import { enlace } from '../rutas'
import { seccionAcerca } from '../secciones/acerca'
import { seccionApariencia } from '../secciones/apariencia'
import { seccionInstalacion } from '../secciones/instalacion'
import { seccionTeclado } from '../secciones/teclado'
import type { Contexto, Vista } from './tipos'

/** Ajustes: cómo se ve y se usa la app en este aparato. Como Copias, solo pone sus secciones (están en ../secciones/). */
export function vistaAjustes(ctx: Contexto): Vista {
  const secciones = [seccionApariencia(), seccionInstalacion(), seccionTeclado(), seccionAcerca(ctx)]
  const refrescar = () => {
    for (const s of secciones) s.refrescar?.()
  }
  refrescar()

  return {
    titulo: 'Ajustes',
    alCambiarDatos: refrescar,
    destruir: () => {
      for (const s of secciones) s.destruir?.()
    },
    el: h(
      'section',
      { class: 'vista-ajustes' },
      barraDeMas(),
      h('h1', { tabindex: '-1' }, 'Ajustes'),
      // Hasta la versión 1, las copias estaban aquí.
      h('p', { class: 'ayuda' }, 'Las copias están ahora en ', h('a', { href: enlace({ vista: 'copias' }) }, 'Copias'), '.'),
      secciones.map((s) => s.el),
    ),
  }
}
