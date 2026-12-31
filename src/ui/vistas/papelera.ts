import { describirEdicion } from '../../dominio/cita'
import { enumerar } from '../../dominio/enumerar'
import { comparar } from '../../dominio/normalizar'
import type { Definicion, Edicion, Id, Registro, Tabla } from '../../dominio/tipos'
import { enPapelera } from '../../datos/estado'
import { avisosNuevos } from '../../datos/importacion'
import { nombreDe } from '../../datos/nucleo/avisos'
import { porTexto } from '../../datos/nucleo/crudo'
import { vaciarPapelera } from '../../datos/nucleo/gestos'
import { anunciarYHacer } from '../anunciar'
import { avisar, confirmar } from '../avisos'
import { barraDeMas } from '../componentes/barra'
import { citaVisible, conSuNumero } from '../componentes/cita'
import { estadoVacio } from '../componentes/estados'
import { marca } from '../componentes/marca'
import { parrafos } from '../componentes/parrafos'
import { pintadosDe, porTramos } from '../componentes/por-tramos'
import { consultas } from '../consultas'
import { h } from '../h'
import { restaurar } from '../restaurar'
import { cuando, mensajeDe, plural } from '../texto'
import { conQueSeFue, enUso, letrerosDe, loQueQuita, seVacio } from '../textos-papelera'
import type { Contexto, Vista } from './tipos'

const GRUPOS: [tabla: Tabla, titulo: string][] = [
  ['terminos', 'Términos'],
  ['definiciones', 'Definiciones'],
  ['obras', 'Documentos'],
  ['ediciones', 'Ediciones'],
  ['autores', 'Autores y organizaciones'],
]

const EN_USO = 'En la papelera, pero en uso'

interface Fila {
  /** El título del apartado en el que va. */
  grupo: string
  tabla: Tabla
  registro: Registro
  /** De lo que está en uso, por qué se sigue viendo. */
  porque?: string[]
}

export function vistaPapelera(ctx: Contexto): Vista {
  const { repo } = ctx
  const e = repo.estado
  const { calculo } = repo.foto

  /** Lo que se quita al vaciar. */
  const borrados: Fila[] = GRUPOS.flatMap(([tabla, grupo]) =>
    (enPapelera(e, tabla) as Registro[])
      // Lo que se fue con su término lleva la misma fecha que él: entonces, por su identificador, que es igual en todos sus aparatos.
      .sort((a, b) => (b.borradoEn ?? 0) - (a.borradoEn ?? 0) || porTexto(a.id, b.id))
      .map((registro) => ({ grupo, tabla, registro })),
  )
  /** Lo que se queda, porque se sigue viendo en el glosario. */
  const usados: Fila[] = enUso(calculo).flatMap(({ tabla, id, porque }) => {
    const registro: Registro | undefined = e[tabla].get(id)
    return registro ? [{ grupo: EN_USO, tabla, registro, porque }] : []
  })

  const vaciar = async () => {
    let quedabaAlgo = true
    try {
      const hecho = await anunciarYHacer(repo, vaciarPapelera(), (plan, haCambiado) => {
        const quita = loQueQuita(plan)
        quedabaAlgo = quita.length > 0
        if (!quedabaAlgo) return false
        return confirmar({ titulo: '¿Vaciar la papelera?', texto: parrafos(quita, haCambiado), aceptar: 'Vaciar la papelera', peligro: true })
      })
      if (hecho) avisar([seVacio(hecho), ...avisosNuevos(hecho.antes.calculo, hecho.despues.calculo)].join(' '), 'exito')
      else if (!quedabaAlgo) avisar('No queda nada que vaciar: la papelera se vació en otra pestaña o ventana.', 'info')
    } catch (err) {
      avisar(mensajeDe(err), 'error')
    }
  }

  /** Los términos de una definición. De uno que se vació, el nombre que recuerda ella. */
  const susTerminos = (definicionId: Id): string[] =>
    consultas(repo)
      .enlacesDeDefinicion(definicionId)
      .map((l) => e.terminos.get(l.terminoId)?.nombre || l.nombre)
      .sort(comparar)

  /** Qué es cada cosa: lo que se ve, de dónde es y cómo la llama su botón (hay uno igual en cada fila). */
  const describir = ({ tabla, registro: r }: Fila): { que: HTMLElement[]; deDonde: string; nombre: string } => {
    if (tabla === 'definiciones') {
      const d = r as Definicion
      const terminos = susTerminos(d.id)
      return {
        que: [h('p', { class: 'termino-nombre' }, terminos.join(', ')), h('p', { class: 'cita-breve' }, d.cita ? citaVisible(d.cita) : '(sin cita)')],
        deDonde: [e.obras.get(d.obraId ?? '')?.titulo, d.localizacion].filter(Boolean).join(', '),
        nombre: `la definición de ${enumerar(terminos)}`,
      }
    }
    const nombre = (tabla === 'ediciones' && describirEdicion(r as Edicion)) || nombreDe(e, tabla, r.id)
    const documento = tabla === 'ediciones' ? e.obras.get((r as Edicion).obraId) : undefined
    return {
      que: [h('p', { class: tabla === 'terminos' ? 'termino-nombre' : '' }, nombre)],
      deDonde: documento ? `de «${documento.titulo}»` : '',
      nombre: `«${nombre}»`,
    }
  }

  const filaDe = (f: Fila): HTMLElement => {
    const { tabla, registro: r, porque } = f
    const { que, deDonde, nombre } = describir(f)
    const letreros = porque ?? letrerosDe(calculo, tabla, r.id)
    // Lo que está en uso, o se quedó sin su palabra, lo dice su letrero: a eso no lo borró nadie ese día.
    const conQue = conQueSeFue(calculo, tabla, r.id)
    const seBorro = letreros.length > 0 ? [] : [h('span', { class: 'nr' }, `se borró ${cuando(r.borradoEn ?? 0)}`), conQue && `, ${conQue}`]
    return h(
      'li',
      // De quién es cada «Restaurar»: tras pulsar uno, el foco no pasa al de otro (ver senas.ts).
      { class: 'registro', 'data-registro': r.id, tabindex: '-1' },
      h(
        'div',
        null,
        que,
        deDonde || seBorro.length > 0 ? h('p', { class: 'ayuda' }, conSuNumero(deDonde), deDonde && seBorro.length > 0 ? ' · ' : '', seBorro) : '',
        letreros.map((frase) => h('p', null, marca('aviso', frase, 'ojo'))),
      ),
      h(
        'div',
        { class: 'acciones' },
        h('button', { type: 'button', class: 'boton suave', 'aria-label': `Restaurar ${nombre}`, onclick: () => void restaurar(repo, tabla, r.id) }, 'Restaurar'),
      ),
    )
  }

  const grupos = h('div', null)
  const listas = new Map<string, HTMLElement>()
  const filas = porTramos({
    datos: [...borrados, ...usados],
    lista: grupos,
    hasta: (pintadosDe(ctx.guardado) ?? 0) - 1,
    pintar: (f) => {
      let lista = listas.get(f.grupo)
      if (!lista) {
        lista = h('ul', { class: 'lista lista-papelera' })
        listas.set(f.grupo, lista)
        const nota = f.grupo === EN_USO ? h('p', { class: 'nota-tramo' }, 'Se sigue viendo porque algo lo usa, y no se va al vaciar la papelera.') : ''
        grupos.append(h('section', { class: 'tramo' }, h('h2', null, f.grupo), nota, lista))
      }
      const li = filaDe(f)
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
      borrados.length + usados.length > 0
        ? [
            h(
              'p',
              { class: 'ayuda' },
              'Lo que borras queda aquí hasta que vacías la papelera. Al restaurar un término vuelven sus definiciones, y al restaurar un documento, sus ediciones.',
            ),
            // Arriba, y no al final: una lista larga se va pintando al bajar, y habría que recorrerla entera para llegar a él.
            borrados.length > 0
              ? h(
                  'div',
                  { class: 'cuanto-hay' },
                  h('p', null, plural(borrados.length, 'elemento', 'elementos'), usados.length > 0 ? `, y ${usados.length} en uso` : ''),
                  h('button', { type: 'button', class: 'boton llano peligro', onclick: () => void vaciar() }, 'Vaciar la papelera'),
                )
              : '',
            filas.el,
          ]
        : estadoVacio({ icono: 'papelera', titulo: 'La papelera está vacía', texto: 'Lo que mandes a la papelera se quedará aquí, por si lo quieres de vuelta.' }),
    ),
  }
}
