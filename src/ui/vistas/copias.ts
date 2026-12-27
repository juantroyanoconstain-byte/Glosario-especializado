import { barraDeMas } from '../componentes/barra'
import { h } from '../h'
import { seccionCopia } from '../secciones/copia'
import { seccionDuplicados } from '../secciones/duplicados'
import { seccionInstantaneas } from '../secciones/instantaneas'
import { seccionProteccion } from '../secciones/proteccion'
import { seccionTusDatos } from '../secciones/tus-datos'
import type { Contexto, Vista } from './tipos'

/**
 * Copias: lo que hay guardado y cómo no perderlo. Solo pone sus secciones, una debajo de otra, y les dice cuándo cambian
 * los datos y cuándo se sale; lo que hace cada una está en su archivo, en ../secciones/. Es una sola pantalla porque lo
 * suyo va unido: al importar una copia se guarda antes una instantánea, y lo que se junta puede traer duplicados.
 */
export function vistaCopias(ctx: Contexto): Vista {
  const secciones = [seccionTusDatos(ctx), seccionCopia(ctx), seccionProteccion(), seccionInstantaneas(ctx), seccionDuplicados(ctx)]
  const refrescar = () => {
    for (const s of secciones) s.refrescar?.()
  }
  refrescar()

  return {
    titulo: 'Copias',
    alCambiarDatos: refrescar,
    destruir: () => {
      for (const s of secciones) s.destruir?.()
    },
    el: h(
      'section',
      { class: 'vista-copias' },
      barraDeMas(),
      h('h1', { tabindex: '-1' }, 'Copias'),
      secciones.map((s) => s.el),
    ),
  }
}
