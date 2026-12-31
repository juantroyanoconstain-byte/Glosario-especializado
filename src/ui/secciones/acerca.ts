import { NOMBRE_APP } from '../../configuracion'
import { AJUSTE } from '../../datos/repositorio'
import { sinPartir } from '../componentes/sin-partir'
import { h, vaciarYPoner } from '../h'
import { fechaHora } from '../texto'
import type { Contexto } from '../vistas/tipos'
import type { Seccion } from './tipos'

/** La licencia de una letra, tal como la dan sus autores (public/licencias/). Va aparte: si no, no habría cómo volver a la app. */
const licencia = (letra: string, archivo: string) =>
  h('a', { href: `${import.meta.env.BASE_URL}licencias/${archivo}`, target: '_blank', rel: 'noopener' }, `la licencia de ${letra}`)

/** La versión de la app, cuándo cambiaron los datos por última vez y de quién son las letras. */
export function seccionAcerca({ repo }: Contexto): Seccion {
  const zonaAcerca = h('div', { class: 'zona-bloque' })

  const pintarAcerca = () => {
    const ultimoCambio = repo.ajuste<number>(AJUSTE.ultimoCambio)
    vaciarYPoner(
      zonaAcerca,
      h('p', null, `${NOMBRE_APP}, versión ${__VERSION_APP__}.`),
      ultimoCambio ? h('p', { class: 'ayuda' }, sinPartir(`Último cambio: ${fechaHora(ultimoCambio)}.`)) : '',
    )
  }

  return {
    el: h(
      'section',
      { class: 'bloque' },
      h('h2', null, 'Acerca de'),
      zonaAcerca,
      h(
        'p',
        { class: 'ayuda' },
        'Las letras son Literata y Source Sans 3, que son libres. En inglés: ',
        licencia('Literata', 'letra-literata-OFL.txt'),
        ' y ',
        licencia('Source Sans 3', 'letra-source-sans-3-OFL.txt'),
        '.',
      ),
    ),
    refrescar: pintarAcerca,
  }
}
