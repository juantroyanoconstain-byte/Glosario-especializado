/** Dónde consultar la cita: el enlace con su fecha, la edición usada (ver edicion.ts) y «Tomada de». */
import { h } from '../h'
import { tramo, type Formulario } from './comun'

export function seccionConsulta({ texto }: Formulario, zonaEdicion: HTMLElement): HTMLElement {
  return tramo(
    'consulta',
    'Dónde consultarla',
    h('p', { class: 'ayuda' }, 'Con un enlace que lleve al texto citado y el día en que lo consultaste, o con la edición que usaste: editorial, año y página.'),
    texto('url', 'Enlace concreto de la cita', {
      tipo: 'url',
      modoEntrada: 'url',
      ayuda: 'Si lo dejas vacío, vale el de la edición o el del documento.',
    }),
    texto('fechaConsulta', 'Fecha de consulta', { tipo: 'date' }),
    zonaEdicion,
    texto('tomadaDe', 'Tomada de (si es de segunda mano)', {
      ayuda: 'Libro, página o web de donde copiaste la cita, si no la tomaste del original.',
    }),
  )
}
