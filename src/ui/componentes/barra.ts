import { h, type Hijo } from '../h'
import { enlace, type Ruta } from '../rutas'
import { icono } from '../svg'

export interface OpcionesBarra {
  /** A qué pantalla se vuelve y cómo se llama («Glosario», «Más»): se dice adónde, no «Atrás». */
  volver?: { texto: string; ruta: Ruta }
  /** Lo que se puede hacer con la pantalla entera, a la derecha. */
  acciones?: Hijo[]
}

/**
 * La barra de arriba de cada pantalla. «Volver» es un enlace normal (funciona también al entrar directamente en la
 * pantalla); `data-volver` deja que la navegación lo convierta en «atrás», para volver al sitio donde se estaba.
 */
export function barra(op: OpcionesBarra): HTMLElement {
  return h(
    'header',
    { class: 'barra' },
    op.volver
      ? h('a', { class: 'boton llano volver', href: enlace(op.volver.ruta), 'data-volver': '' }, icono('izq', true), op.volver.texto)
      : '',
    h('span', { class: 'hueco' }),
    op.acciones ?? '',
  )
}
