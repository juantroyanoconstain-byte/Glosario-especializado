import { consultarProteccion, pedirPersistencia, suscribirProteccion, tamanoLegible, type EstadoProteccion } from '../../datos/proteccion'
import { avisar } from '../avisos'
import { pintarSinPerderFoco } from '../componentes/avisos-fijos'
import { h, vaciarYPoner } from '../h'
import type { Seccion } from './tipos'

function textoProteccion(e: EstadoProteccion): string {
  if (e.persistente === true)
    return 'El navegador ha aceptado conservar los datos de esta app: no debería borrarlos por su cuenta aunque le falte espacio. Aun así, se pierden si borras los datos del navegador o quitas la app, así que sigue haciendo copias.'
  if (e.persistente === false)
    return 'El navegador no se ha comprometido a conservar los datos: si le falta espacio, podría borrarlos. Haz copias a menudo.'
  return 'Este navegador no informa de si conservará los datos. Haz copias a menudo.'
}

function textoEspacio(e: EstadoProteccion): string {
  if (e.uso === null) return 'El navegador no informa del espacio que usa la app.'
  const cuota = e.cuota ? ` El navegador calcula que podría usar hasta unos ${tamanoLegible(e.cuota)}, pero no lo garantiza.` : ''
  return `Espacio usado por la app y tus datos: unos ${tamanoLegible(e.uso)}.${cuota}`
}

/** Protección de los datos (persist y estimate). */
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
        h('p', { class: 'estado-proteccion', tabindex: '-1', 'data-foco': '' }, textoProteccion(e)),
        h('p', { class: 'espacio-usado' }, textoEspacio(e)),
        e.sePuedePedir && e.persistente !== true
          ? h('div', { class: 'acciones' }, h('button', { type: 'button', class: 'boton', onclick: () => void pedirProteccion() }, 'Pedir al navegador que los conserve'))
          : null,
      ),
    )
  }
  const dejarProteccion = suscribirProteccion(() => void pintarProteccion())

  return {
    el: h(
      'section',
      { class: 'bloque proteccion' },
      h('h2', null, 'Protección de tus datos'),
      zonaProteccion,
      h(
        'p',
        { class: 'ayuda' },
        'Pase lo que pase, la única protección segura es tener copias recientes fuera de este dispositivo.',
      ),
    ),
    refrescar: () => void pintarProteccion(),
    destruir: () => {
      activa = false
      dejarProteccion()
    },
  }
}
