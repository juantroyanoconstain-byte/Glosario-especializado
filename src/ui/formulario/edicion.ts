/**
 * La edición o traducción que se usó: ninguna, una registrada de esa obra o una nueva. Se ve en «Dónde consultarla» y
 * se vuelve a pintar cada vez que cambia la obra (ver obra.ts).
 */
import { describirEdicion } from '../../dominio/cita'
import { vivos } from '../../datos/estado'
import { campoTexto, grupoRadios } from '../componentes/campos'
import { h, vaciarYPoner } from '../h'
import type { Formulario } from './comun'
import type { EdicionNueva } from './estado'
import { resolverObra } from './guardar'

export function parteEdicion({ repo, s, cambio, campos, registrar }: Formulario): { zona: HTMLElement; pintar: () => void } {
  const zonaEdicion = h('div', { class: 'zona-edicion' })

  const pintarEdicionNueva = (): HTMLElement => {
    const en = s.edicionNueva
    const texto = (etiqueta: string, k: keyof EdicionNueva, ayuda?: string, tipo?: 'url') =>
      registrar(
        k === 'url' ? 'urlEdicion' : `edicion-${k}`,
        campoTexto({
          etiqueta,
          valor: en[k],
          ayuda,
          tipo,
          modoEntrada: tipo === 'url' ? 'url' : undefined,
          nombre: k === 'url' ? 'urlEdicion' : undefined,
          alCambiar: (v) => {
            en[k] = v
            cambio()
          },
        }),
      )
    const zona = h(
      'div',
      { class: 'edicion-nueva', 'data-campo': 'edicionNueva' },
      texto('Título de la edición (si difiere)', 'titulo'),
      texto('Traductor', 'traductor'),
      texto('Editorial', 'editorial'),
      texto('Lugar', 'lugar'),
      texto('Año de la edición', 'anio'),
      texto('Otros datos', 'detalles', 'Número de edición, tomo… p.\u00a0ej. «3.ª\u00a0ed.».'),
      texto('Enlace de la edición (opcional)', 'url', undefined, 'url'),
    )
    const error = h('p', { class: 'error-campo', hidden: true })
    zona.appendChild(error)
    campos.set('edicionNueva', {
      envoltorio: zona,
      control: zona,
      mostrarError: (m) => {
        error.textContent = m ?? ''
        error.hidden = !m
      },
    })
    return zona
  }

  function pintarEdicion(): void {
    const r = resolverObra(repo.estado, s)
    if (r.tipo === 'vacia' || r.tipo === 'varias') {
      vaciarYPoner(zonaEdicion, h('p', { class: 'ayuda' }, 'Para indicar la edición que usaste, primero di cuál es el documento.'))
      return
    }
    // La edición nueva de este formulario, si ya se guardó, no sale entre las registradas: es la «nueva».
    const ediciones =
      r.tipo === 'existente' ? vivos(repo.estado, 'ediciones').filter((x) => x.obraId === r.obra.id && x.id !== s.ids.edicion) : []
    if (s.edicion && s.edicion !== 'nueva' && !ediciones.some((x) => x.id === s.edicion)) s.edicion = ''
    const radios = grupoRadios({
      leyenda: 'Edición o traducción que usaste',
      ayuda: 'Hace falta si no hay ningún enlace.',
      nombre: 'edicion',
      opciones: [
        { valor: '', etiqueta: 'No indicar edición' },
        ...ediciones.map((x) => ({ valor: x.id, etiqueta: describirEdicion(x) })),
        { valor: 'nueva', etiqueta: ediciones.length ? 'Otra edición (nueva)' : 'Añadir la edición que usé' },
      ],
      valor: s.edicion,
      alCambiar: (v) => {
        s.edicion = v
        cambio()
        pintarEdicion()
      },
    })
    vaciarYPoner(zonaEdicion, registrar('edicion', radios), s.edicion === 'nueva' ? pintarEdicionNueva() : '')
  }

  return { zona: zonaEdicion, pintar: pintarEdicion }
}
