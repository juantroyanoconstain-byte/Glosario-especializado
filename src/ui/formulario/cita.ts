/** La cita literal, dónde está en la obra (localización y página) y de qué clase es. */
import { NOMBRE_CLASE, type ClaseDefinicion } from '../../dominio/tipos'
import { grupoRadios } from '../componentes/campos'
import { h } from '../h'
import type { Formulario } from './comun'

export function seccionCita({ s, cambio, registrar, texto }: Formulario): HTMLElement {
  return h(
    'fieldset',
    { class: 'seccion' },
    h('legend', null, 'Cita'),
    texto('cita', 'Cita literal', {
      multilinea: true,
      filas: 5,
      obligatorio: true,
      ayuda: 'Copiada palabra por palabra, sin comillas. Marca los cortes con […] y los añadidos entre corchetes.',
    }),
    texto('localizacion', 'Localización exacta', {
      obligatorio: true,
      ayuda: 'Número, capítulo y versículos, cuestión y artículo, canon… p. ej. «n. 144» o «II-II, q. 104, a. 2».',
    }),
    texto('pagina', 'Página', { ayuda: 'En la edición usada. Si no hay páginas fijas: capítulo, sección o posición; en audio o video, el minuto.' }),
    registrar(
      'clase',
      grupoRadios<ClaseDefinicion>({
        leyenda: 'Clase',
        opciones: (['formal', 'ensenanza', 'sin'] as const).map((c) => ({ valor: c, etiqueta: NOMBRE_CLASE[c] })),
        valor: s.clase,
        alCambiar: (v) => {
          s.clase = v
          cambio()
        },
      }),
    ),
  )
}
