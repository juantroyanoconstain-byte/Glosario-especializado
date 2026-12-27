import { consultarProteccion, pedirPersistencia, suscribirProteccion, tamanoLegible, type EstadoProteccion } from '../../datos/proteccion'
import { avisar } from '../avisos'
import { pintarSinPerderFoco } from '../componentes/avisos-fijos'
import { sinPartir } from '../componentes/sin-partir'
import { h, vaciarYPoner } from '../h'
import { icono } from '../svg'
import type { Seccion } from './tipos'

function textoProteccion(e: EstadoProteccion): string {
  if (e.persistente === true)
    return 'El navegador ha aceptado conservar los datos de esta app. Aun así, se pierden si borras los datos del navegador o quitas la app: sigue haciendo copias.'
  if (e.persistente === false)
    return 'El navegador no se ha comprometido a conservar los datos: si le falta espacio, podría borrarlos. Haz copias a menudo.'
  return 'Este navegador no informa de si conservará los datos. Haz copias a menudo.'
}

function textoEspacio(e: EstadoProteccion): string {
  if (e.uso === null) return 'El navegador no informa del espacio que usa la app.'
  const cuota = e.cuota ? ` El navegador calcula que podría usar hasta unos ${tamanoLegible(e.cuota)}, pero no lo garantiza.` : ''
  return `Espacio usado por la app y tus datos: unos ${tamanoLegible(e.uso)}.${cuota}`
}

/** Si el navegador se compromete a conservar los datos y cuánto ocupan (persist y estimate). Va dentro de «En este aparato». */
export function seccionProteccion(): Seccion {
  let activa = true
  const zonaProteccion = h('div', { class: 'zona-proteccion' })
  let turnoProteccion = 0
  let firmaProteccion = ''
  const pedirProteccion = async () => {
    const r = await pedirPersistencia()
    if (r === true) avisar('El navegador ha aceptado conservar los datos.', 'exito')
    else if (r === false)
      avisar('El navegador no lo ha aceptado por ahora. Puede depender de si la app está instalada o de cuánto la usas. Sigue haciendo copias.', 'info')
    else avisar('El navegador no ha contestado. Sigue haciendo copias.', 'info')
  }
  const pintarProteccion = async () => {
    const turno = ++turnoProteccion
    const e = await consultarProteccion()
    if (!activa || turno !== turnoProteccion) return
    const firma = JSON.stringify([e.sePuedePedir, e.persistente, e.uso === null ? null : tamanoLegible(e.uso), e.cuota === null ? null : tamanoLegible(e.cuota)])
    if (firma === firmaProteccion) return
    firmaProteccion = firma
    pintarSinPerderFoco(zonaProteccion, () =>
      vaciarYPoner(
        zonaProteccion,
        h(
          'p',
          { class: `estado-proteccion marca${e.persistente === true ? ' bien' : ''}`, tabindex: '-1', 'data-foco': '' },
          icono(e.persistente === true ? 'escudo' : 'info', true),
          h('span', null, textoProteccion(e)),
        ),
        h('p', { class: 'espacio-usado' }, sinPartir(textoEspacio(e))),
        e.sePuedePedir && e.persistente !== true
          ? h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'boton', onclick: () => void pedirProteccion() }, 'Pedir al navegador que los conserve'))
          : null,
      ),
    )
  }
  const dejarProteccion = suscribirProteccion(() => void pintarProteccion())

  return {
    el: zonaProteccion,
    refrescar: () => void pintarProteccion(),
    destruir: () => {
      activa = false
      dejarProteccion()
    },
  }
}
