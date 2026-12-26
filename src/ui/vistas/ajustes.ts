import { estadoPwa, suscribirPwa } from '../../pwa/estado'
import { h, vaciarYPoner } from '../h'
import { enlace } from '../rutas'
import { seccionAcerca } from '../secciones/acerca'
import { seccionCopia } from '../secciones/copia'
import { seccionDuplicados } from '../secciones/duplicados'
import { seccionInstantaneas } from '../secciones/instantaneas'
import { seccionPapelera } from '../secciones/papelera'
import { seccionProteccion } from '../secciones/proteccion'
import { seccionTusDatos } from '../secciones/tus-datos'
import { indicadorSinConexion } from './instalar'
import type { Contexto, Vista } from './tipos'

export function vistaAjustes(ctx: Contexto): Vista {
  const copia = seccionCopia(ctx)
  const proteccion = seccionProteccion()
  const instantaneas = seccionInstantaneas(ctx)
  const duplicados = seccionDuplicados(ctx)
  const tusDatos = seccionTusDatos(ctx)
  const papelera = seccionPapelera(ctx)
  const acerca = seccionAcerca(ctx)

  const pintarDatos = () => {
    tusDatos.refrescar?.()
    copia.refrescarUltimaCopia()
    papelera.refrescar?.()
    acerca.refrescar?.()
    duplicados.refrescar?.()
    copia.refrescarBotones()
    instantaneas.refrescar?.()
    proteccion.refrescar?.()
  }
  pintarDatos()

  const indicador = indicadorSinConexion()
  const zonaInstalacion = h('div')
  const pintarInstalacion = () =>
    vaciarYPoner(
      zonaInstalacion,
      h('p', null, estadoPwa().instalada ? 'La estás usando como app instalada.' : 'La estás usando en el navegador, sin instalar.'),
    )
  pintarInstalacion()
  const dejarPwa = suscribirPwa(pintarInstalacion)

  return {
    titulo: 'Ajustes',
    alCambiarDatos: pintarDatos,
    destruir: () => {
      instantaneas.destruir?.()
      copia.destruir?.()
      indicador.destruir()
      dejarPwa()
      proteccion.destruir?.()
    },
    el: h(
      'section',
      { class: 'vista-ajustes' },
      h('h1', { tabindex: '-1' }, 'Ajustes'),
      tusDatos.el,
      copia.el,
      proteccion.el,
      instantaneas.el,
      h(
        'section',
        { class: 'bloque instalacion' },
        h('h2', null, 'Instalar y usar sin conexión'),
        zonaInstalacion,
        indicador.el,
        h('div', { class: 'acciones' }, h('a', { class: 'boton', href: enlace({ vista: 'instalar' }) }, 'Cómo instalar')),
      ),
      papelera.el,
      duplicados.el,
      acerca.el,
    ),
  }
}
