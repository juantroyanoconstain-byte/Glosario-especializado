import { recuentos } from '../../datos/estado'
import { h, vaciarYPoner } from '../h'
import { enlace } from '../rutas'
import { plural } from '../texto'
import type { Contexto } from '../vistas/tipos'
import type { Seccion } from './tipos'

/** Cuánto hay en la papelera y el enlace para abrirla. */
export function seccionPapelera({ repo }: Contexto): Seccion {
  const zonaPapelera = h('div')

  const pintarPapelera = () => {
    const r = recuentos(repo.estado)
    vaciarYPoner(
      zonaPapelera,
      h(
        'p',
        null,
        `${plural(r.enPapelera, 'elemento', 'elementos')} en la papelera. `,
        h('a', { href: enlace({ vista: 'papelera' }) }, 'Abrir la papelera'),
      ),
    )
  }

  return {
    el: h('section', { class: 'bloque' }, h('h2', null, 'Papelera'), zonaPapelera),
    refrescar: pintarPapelera,
  }
}
