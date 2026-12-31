/** «Más datos», todos opcionales: la fecha propia de la cita, el texto original, la nota y si es la preferida. */
import { limpiar } from '../../dominio/normalizar'
import { apartado } from '../componentes/apartado'
import { campoFecha, casilla } from '../componentes/campos'
import type { Formulario } from './comun'

export function seccionMasDatos({ s, cambio, registrar, texto }: Formulario): HTMLElement {
  const dentro = [
    registrar(
      'fechaPropia',
      campoFecha({
        leyenda: 'Fecha propia de esta cita (opcional)',
        valor: s.fechaPropia,
        permitirVacia: true,
        ayuda: 'Solo si no coincide con la del documento.',
        siVacia: 'Se mostrará la del documento.',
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
  ]
  const mas = apartado('mas', 'Más datos', dentro, 'seccion')
  // Plegado, dice si ya tiene algo: si no, al editar, una nota escrita hace meses pasaría por no estar.
  const pintar = () => {
    const tiene = [
      s.fechaPropia.precision && 'fecha propia',
      limpiar(s.textoOriginal) && 'texto original',
      limpiar(s.miNota) && 'mi nota',
      s.preferida && 'preferida',
    ].filter(Boolean)
    mas.decir(tiene.length ? `Ya tiene: ${tiene.join(', ')}` : 'Fecha propia, texto original, mi nota, preferida')
  }
  mas.el.addEventListener('input', pintar)
  mas.el.addEventListener('change', pintar)
  pintar()
  return mas.el
}
