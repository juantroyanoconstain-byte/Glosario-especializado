import { AJUSTE } from '../../datos/repositorio'
import { h, vaciarYPoner } from '../h'
import { fechaHora } from '../texto'
import type { Contexto } from '../vistas/tipos'
import type { Seccion } from './tipos'

/** La versión de la app y cuándo cambiaron los datos por última vez. */
export function seccionAcerca({ repo }: Contexto): Seccion {
  const zonaAcerca = h('div')

  const pintarAcerca = () => {
    const ultimoCambio = repo.ajuste<number>(AJUSTE.ultimoCambio)
    vaciarYPoner(
      zonaAcerca,
      h('p', null, `Glosario espiritual, versión ${__VERSION_APP__}.`),
      ultimoCambio ? h('p', { class: 'ayuda' }, `Último cambio: ${fechaHora(ultimoCambio)}.`) : '',
    )
  }

  return {
    el: h('section', { class: 'bloque' }, h('h2', null, 'Acerca de'), zonaAcerca),
    refrescar: pintarAcerca,
  }
}
