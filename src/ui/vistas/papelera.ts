import { describirEdicion } from '../../dominio/cita'
import type { Definicion, Edicion, Registro, Tabla } from '../../dominio/tipos'
import { enPapelera } from '../../datos/estado'
import { nombreRegistro } from '../../datos/integridad'
import { avisar, confirmar } from '../avisos'
import { barraDeMas } from '../componentes/barra'
import { citaVisible, conSuNumero } from '../componentes/cita'
import { estadoVacio } from '../componentes/estados'
import { pintadosDe, porTramos } from '../componentes/por-tramos'
import { h } from '../h'
import { restaurar } from '../restaurar'
import { cuando, mensajeDe, plural } from '../texto'
import type { Contexto, Vista } from './tipos'

const GRUPOS: [tabla: Tabla, titulo: string][] = [
  ['terminos', 'Términos'],
  ['definiciones', 'Definiciones'],
  ['obras', 'Documentos'],
  ['ediciones', 'Ediciones'],
  ['autores', 'Autores y organizaciones'],
]

interface Borrado {
  tabla: Tabla
  registro: Registro
}

export function vistaPapelera(ctx: Contexto): Vista {
  const { repo } = ctx
  const e = repo.estado
  const borrados: Borrado[] = GRUPOS.flatMap(([tabla]) =>
    (enPapelera(e, tabla) as Registro[]).sort((a, b) => (b.borradoEn ?? 0) - (a.borradoEn ?? 0)).map((registro) => ({ tabla, registro })),
  )

  const vaciar = async () => {
    const ok = await confirmar({
      titulo: '¿Vaciar la papelera?',
      texto: `Se borrarán definitivamente ${plural(borrados.length, 'elemento', 'elementos')}. Esto no se puede deshacer (salvo importando una copia anterior con «Reemplazar»).`,
      aceptar: 'Vaciar la papelera',
      peligro: true,
    })
    if (!ok) return
    try {
      const { borrados: n, avisos } = await repo.vaciarPapelera()
      avisar([`Papelera vaciada: ${plural(n, 'elemento borrado', 'elementos borrados')} definitivamente.`, ...avisos].join(' '), 'exito')
    } catch (err) {
      avisar(mensajeDe(err), 'error')
    }
  }

  /** Qué es cada cosa: lo que se ve, de dónde es y cómo la llama su botón (hay uno igual en cada fila). */
  const describir = ({ tabla, registro: r }: Borrado): { que: HTMLElement[]; deDonde?: string; nombre: string } => {
    if (tabla === 'definiciones') {
      const d = r as Definicion
      const termino = e.terminos.get(d.terminoId)?.nombre ?? ''
      return {
        que: [h('p', { class: 'termino-nombre' }, termino), h('p', { class: 'cita-breve' }, d.cita ? citaVisible(d.cita) : '(sin cita)')],
        deDonde: [e.obras.get(d.obraId ?? '')?.titulo, d.localizacion].filter(Boolean).join(', '),
        nombre: `la definición de «${termino}»`,
      }
    }
    const nombre = (tabla === 'ediciones' ? describirEdicion(r as Edicion) : nombreRegistro(tabla, r)) || '(sin nombre)'
    const obra = tabla === 'ediciones' ? e.obras.get((r as Edicion).obraId) : undefined
    return {
      que: [h('p', { class: tabla === 'terminos' ? 'termino-nombre' : '' }, nombre)],
      ...(obra ? { deDonde: `de «${obra.titulo}»` } : {}),
      nombre: `«${nombre}»`,
    }
  }

  const fila = (b: Borrado): HTMLElement => {
    const { que, deDonde, nombre } = describir(b)
    const seBorro = `se borró ${cuando(b.registro.borradoEn ?? 0)}`
    return h(
      'li',
      // De quién es cada «Restaurar»: tras pulsar uno, el foco no pasa al de otro (ver senas.ts).
      { class: 'registro', 'data-registro': b.registro.id, tabindex: '-1' },
      h('div', null, que, h('p', { class: 'ayuda' }, deDonde ? [conSuNumero(deDonde), ' · '] : '', h('span', { class: 'nr' }, seBorro))),
      h(
        'div',
        { class: 'acciones' },
        h('button', { type: 'button', class: 'boton suave', 'aria-label': `Restaurar ${nombre}`, onclick: () => void restaurar(repo, b.tabla, b.registro.id) }, 'Restaurar'),
      ),
    )
  }

  const grupos = h('div', null)
  const listas = new Map<Tabla, HTMLElement>()
  const filas = porTramos({
    datos: borrados,
    lista: grupos,
    hasta: (pintadosDe(ctx.guardado) ?? 0) - 1,
    pintar: (b) => {
      let lista = listas.get(b.tabla)
      if (!lista) {
        lista = h('ul', { class: 'lista lista-papelera' })
        listas.set(b.tabla, lista)
        grupos.append(h('section', { class: 'tramo' }, h('h2', null, GRUPOS.find(([tabla]) => tabla === b.tabla)![1]), lista))
      }
      const li = fila(b)
      lista.append(li)
      return li
    },
  })

  return {
    titulo: 'Papelera',
    estado: () => ({ pintados: filas.pintados }),
    destruir: filas.destruir,
    el: h(
      'section',
      { class: 'vista-papelera' },
      barraDeMas(),
      h('h1', { tabindex: '-1' }, 'Papelera'),
      borrados.length
        ? [
            h('p', { class: 'ayuda' }, 'Lo que borras se queda aquí hasta que vacías la papelera. Al restaurar algo, vuelve también lo que necesita: su término, su documento…'),
            // Arriba, y no al final: una lista larga se va pintando al bajar, y habría que recorrerla entera para llegar a él.
            h(
              'div',
              { class: 'cuanto-hay' },
              h('p', null, plural(borrados.length, 'elemento', 'elementos')),
              h('button', { type: 'button', class: 'boton llano peligro', onclick: () => void vaciar() }, 'Vaciar la papelera'),
            ),
            filas.el,
          ]
        : estadoVacio({ icono: 'papelera', titulo: 'La papelera está vacía', texto: 'Lo que mandes a la papelera se quedará aquí, por si lo quieres de vuelta.' }),
    ),
  }
}
