import { h } from '../h'
import { seccionAcerca } from '../secciones/acerca'
import { seccionCopia } from '../secciones/copia'
import { seccionDuplicados } from '../secciones/duplicados'
import { seccionInstalacion } from '../secciones/instalacion'
import { seccionInstantaneas } from '../secciones/instantaneas'
import { seccionPapelera } from '../secciones/papelera'
import { seccionProteccion } from '../secciones/proteccion'
import { seccionTusDatos } from '../secciones/tus-datos'
import type { Contexto, Vista } from './tipos'

/**
 * Ajustes: solo pone sus secciones, una debajo de otra, y les dice cuándo cambian los datos y cuándo se sale. Lo que
 * hace cada una está en su archivo, en ../secciones/.
 */
export function vistaAjustes(ctx: Contexto): Vista {
  const copia = seccionCopia(ctx)
  const proteccion = seccionProteccion()
  const instantaneas = seccionInstantaneas(ctx)
  const duplicados = seccionDuplicados(ctx)
  const tusDatos = seccionTusDatos(ctx)
  const papelera = seccionPapelera(ctx)
  const acerca = seccionAcerca(ctx)

  // --- Partes que se actualizan solas al cambiar los datos ---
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

  const instalacion = seccionInstalacion()

  return {
    titulo: 'Ajustes',
    alCambiarDatos: pintarDatos,
    destruir: () => {
      instantaneas.destruir?.()
      copia.destruir?.()
      instalacion.destruir?.()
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
      instalacion.el,
      papelera.el,
      duplicados.el,
      acerca.el,
    ),
  }
}
