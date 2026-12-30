import { estadoPwa, suscribirPwa } from '../../pwa/estado'
import { h, vaciarYPoner } from '../h'
import { enlace } from '../rutas'
import { indicadorSinConexion } from '../vistas/instalar'
import type { Seccion } from './tipos'

/** Instalar y usar sin conexión: cómo está ahora la app. No depende de los datos: se pinta y se pone al día sola. */
export function seccionInstalacion(): Seccion {
  const indicador = indicadorSinConexion()
  const zonaInstalacion = h('div', { class: 'zona-bloque' })
  const pintarInstalacion = () =>
    vaciarYPoner(
      zonaInstalacion,
      h('p', null, estadoPwa().instalada ? 'La estás usando como app instalada.' : 'La estás usando en el navegador, sin instalar.'),
    )
  pintarInstalacion()
  const dejarPwa = suscribirPwa(pintarInstalacion)

  return {
    el: h(
      'section',
      { class: 'bloque instalacion' },
      h('h2', null, 'Instalar y usar sin conexión'),
      zonaInstalacion,
      indicador.el,
      h('div', { class: 'acciones' }, h('a', { class: 'boton', href: enlace({ vista: 'instalar' }) }, 'Cómo instalar')),
    ),
    destruir: () => {
      indicador.destruir()
      dejarPwa()
    },
  }
}
