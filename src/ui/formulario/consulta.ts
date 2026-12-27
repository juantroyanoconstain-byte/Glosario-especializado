/** Dónde consultar la cita: el enlace con su fecha, la edición usada (ver edicion.ts) y «Tomada de». */
import { h } from '../h'
import type { Formulario } from './comun'

export function seccionConsulta({ texto }: Formulario, zonaEdicion: HTMLElement): HTMLElement {
  return h(
    'details',
    { class: 'seccion plegable', 'data-seccion': 'consulta' },
    h('summary', null, 'Dónde consultarla'),
    h('p', { class: 'ayuda' }, 'Hace falta un enlace que lleve al texto citado (con su fecha de consulta) o una edición con editorial, año y página.'),
    texto('url', 'Enlace concreto de la cita', {
      tipo: 'url',
      modoEntrada: 'url',
      ayuda: 'Si lo dejas vacío, vale el de la edición o el de la obra.',
    }),
    texto('fechaConsulta', 'Fecha de consulta', { tipo: 'date' }),
    zonaEdicion,
    texto('tomadaDe', 'Tomada de (si es de segunda mano)', {
      ayuda: 'Libro, página o web de donde copiaste la cita, si no la tomaste del original.',
    }),
  )
}
