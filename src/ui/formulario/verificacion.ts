/** El estado de verificación: sin verificar, por cotejar o verificada (con qué se cotejó y cuándo). */
import { hoyISO } from '../../dominio/fechas'
import type { EstadoVerificacion } from '../../dominio/tipos'
import { apartado } from '../componentes/apartado'
import { campoTexto, grupoRadios } from '../componentes/campos'
import { h, vaciarYPoner } from '../h'
import type { Formulario } from './comun'

const NOMBRE_ESTADO: Record<EstadoVerificacion, string> = { 'sin-verificar': 'Sin verificar', 'por-cotejar': 'Por cotejar', verificada: 'Verificada' }

export function seccionVerificacion({ s, cambio, registrar }: Formulario): HTMLElement {
  const zonaVerificacion = h('div', { class: 'zona-verificacion' })
  const verificacion = apartado('verificacion', 'Verificación', [zonaVerificacion], 'seccion')
  const pintarVerificacion = () => {
    verificacion.decir(NOMBRE_ESTADO[s.estado])
    vaciarYPoner(
      zonaVerificacion,
      registrar(
        'estado',
        grupoRadios<EstadoVerificacion>({
          leyenda: 'Estado de verificación',
          nombre: 'estado',
          opciones: [
            { valor: 'sin-verificar', etiqueta: NOMBRE_ESTADO['sin-verificar'], ayuda: 'Aún no la comparé con la fuente.' },
            { valor: 'por-cotejar', etiqueta: NOMBRE_ESTADO['por-cotejar'], ayuda: 'Pendiente de comparar con el original o con la edición.' },
            { valor: 'verificada', etiqueta: NOMBRE_ESTADO.verificada, ayuda: 'La comparé palabra por palabra con la fuente.' },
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

  return verificacion.el
}
