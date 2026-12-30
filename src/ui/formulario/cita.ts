/** La cita literal, dónde está en la obra (localización y página) y de qué clase es. */
import { NOMBRE_CLASE, type ClaseDefinicion } from '../../dominio/tipos'
import { grupoRadios } from '../componentes/campos'
import { tramo, type Formulario } from './comun'

export function seccionCita({ s, cambio, registrar, texto }: Formulario): HTMLElement {
  return tramo(
    'cita',
    'Cita',
    texto('cita', 'Cita literal', {
      multilinea: true,
      filas: 5,
      obligatorio: true,
      ayuda: 'Palabra por palabra y sin comillas. Lo que cortes, con […]; lo que añadas, entre corchetes.',
    }),
    texto('localizacion', 'Localización exacta', {
      obligatorio: true,
      ayuda: 'El número, el capítulo, el canon… p.\u00a0ej. «n.\u00a0144» o «II-II, q.\u00a0104, a.\u00a02».',
    }),
    texto('pagina', 'Página', { ayuda: 'La de la edición que usaste. Si no tiene páginas fijas: capítulo, sección o posición; en audio o video, el minuto.' }),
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
