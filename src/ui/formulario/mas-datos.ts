/** «Más datos», todos opcionales: la fecha propia de la cita, el texto original, la nota y si es la preferida. */
import { campoFecha, casilla } from '../componentes/campos'
import { h } from '../h'
import type { Formulario } from './comun'

export function seccionMasDatos({ s, cambio, registrar, texto }: Formulario): HTMLElement {
  return h(
    'details',
    { class: 'seccion plegable', 'data-seccion': 'mas' },
    h('summary', null, 'Más datos'),
    registrar(
      'fechaPropia',
      campoFecha({
        leyenda: 'Fecha propia de esta cita (opcional)',
        valor: s.fechaPropia,
        permitirVacia: true,
        ayuda: 'Solo si no coincide con la de la obra; si la pones, es la que se muestra.',
        nombre: 'fechaPropia',
        alCambiar: (v) => {
          s.fechaPropia = v
          cambio()
        },
      }),
    ),
    texto('textoOriginal', 'Texto en el idioma original (opcional)', { multilinea: true, filas: 3 }),
    texto('miNota', 'Mi nota (opcional)', {
      multilinea: true,
      filas: 3,
      ayuda: 'Tus comentarios o paráfrasis. Nunca se copian con la cita.',
    }),
    registrar(
      'preferida',
      casilla({
        etiqueta: 'Preferida para este término (y acepción)',
        valor: s.preferida,
        ayuda: 'Sale primero en la ficha. Si otra era la preferida, deja de serlo.',
        alCambiar: (v) => {
          s.preferida = v
          cambio()
        },
      }),
    ),
  )
}
