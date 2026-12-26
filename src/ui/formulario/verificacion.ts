/** El estado de verificación: sin verificar, por cotejar o verificada (con qué se cotejó y cuándo). */
import { hoyISO } from '../../dominio/fechas'
import type { EstadoVerificacion } from '../../dominio/tipos'
import { campoTexto, grupoRadios } from '../componentes/campos'
import { h, vaciarYPoner } from '../h'
import type { Formulario } from './comun'

export function seccionVerificacion({ s, cambio, registrar }: Formulario): HTMLElement {
  const zonaVerificacion = h('div', { class: 'zona-verificacion' })
  const pintarVerificacion = () => {
    vaciarYPoner(
      zonaVerificacion,
      registrar(
        'estado',
        grupoRadios<EstadoVerificacion>({
          leyenda: 'Estado de verificación',
          nombre: 'estado',
          opciones: [
            { valor: 'sin-verificar', etiqueta: 'Sin verificar', ayuda: 'Aún no la comparé con la fuente.' },
            { valor: 'por-cotejar', etiqueta: 'Por cotejar', ayuda: 'Pendiente de comparar con el original o con la edición.' },
            { valor: 'verificada', etiqueta: 'Verificada', ayuda: 'La comparé palabra por palabra con la fuente.' },
          ],
          valor: s.estado,
          alCambiar: (v) => {
            s.estado = v
            if (v === 'verificada' && !s.fechaVerificacion) s.fechaVerificacion = hoyISO()
            cambio()
            pintarVerificacion()
          },
        }),
      ),
      s.estado === 'verificada'
        ? [
            registrar(
              'fechaVerificacion',
              campoTexto({
                etiqueta: 'Fecha del cotejo',
                tipo: 'date',
                valor: s.fechaVerificacion,
                nombre: 'fechaVerificacion',
                alCambiar: (v) => {
                  s.fechaVerificacion = v
                  cambio()
                },
              }),
            ),
            registrar(
              'cotejadaCon',
              campoTexto({
                etiqueta: 'Cotejada con',
                valor: s.cotejadaCon,
                ayuda: 'Con qué la comparaste: la edición impresa, el PDF, la página web…',
                nombre: 'cotejadaCon',
                alCambiar: (v) => {
                  s.cotejadaCon = v
                  cambio()
                },
              }),
            ),
          ]
        : '',
      registrar(
        'notaVerificacion',
        campoTexto({
          etiqueta: 'Nota de verificación (opcional)',
          valor: s.notaVerificacion,
          multilinea: true,
          filas: 2,
          alCambiar: (v) => {
            s.notaVerificacion = v
            cambio()
          },
        }),
      ),
    )
  }
  pintarVerificacion()

  return h('details', { class: 'seccion plegable', 'data-seccion': 'verificacion' }, h('summary', null, 'Verificación'), zonaVerificacion)
}
