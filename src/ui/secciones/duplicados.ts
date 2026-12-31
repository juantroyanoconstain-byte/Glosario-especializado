import { enumerar } from '../../dominio/enumerar'
import { fechaCorta } from '../../dominio/fechas'
import type { Definicion, Id } from '../../dominio/tipos'
import { posiblesDuplicados, type GrupoDuplicados } from '../../datos/duplicados'
import { enPapelera as enPapeleraDe, vivos } from '../../datos/estado'
import { nombreDe } from '../../datos/nucleo/avisos'
import type { Gesto } from '../../datos/nucleo/escritura'
import { informeDeUnion, propuestaConservar, type Foto } from '../../datos/nucleo/informe-union'
import { unirAutores, unirObras, unirTerminos, type TablaUnible } from '../../datos/nucleo/unir'
import type { Plan } from '../../datos/repositorio'
import { anunciarYHacer } from '../anunciar'
import { avisar, confirmar } from '../avisos'
import { apartado } from '../componentes/apartado'
import { pintarSinPerderFoco } from '../componentes/avisos-fijos'
import { parrafos } from '../componentes/parrafos'
import { sinPartir } from '../componentes/sin-partir'
import { consultas, indice, terminosDeDefinicion } from '../consultas'
import { h, idUnico, vaciarYPoner } from '../h'
import { fechaHora, plural } from '../texto'
import { textoAyudaUnion, textoCompletados, textoDesdocumentadas, textoRecibe, textoSiFalla, textoTipos, textoUnion } from '../textos-ajustes'
import type { Contexto } from '../vistas/tipos'
import type { Seccion } from './tipos'

/** El comienzo de un texto, para reconocerlo (sin cortar palabras). */
function extracto(texto: string, maximo = 60): string {
  const limpio = texto.replace(/\s+/g, ' ').trim()
  if (limpio.length <= maximo) return limpio
  const corte = limpio.slice(0, maximo)
  const espacio = corte.lastIndexOf(' ')
  return `${(espacio > maximo / 2 ? corte.slice(0, espacio) : corte).replace(/[\s,.;:]+$/u, '')}…`
}

/** Como mucho `maximo` líneas: si hay más, la última dice cuántas faltan. */
function recortarLista(lineas: string[], maximo = 3): string[] {
  return lineas.length > maximo ? [...lineas.slice(0, maximo - 1), `y ${lineas.length - (maximo - 1)} más`] : lineas
}

const QUE: Record<TablaUnible, string> = { terminos: 'Término', autores: 'Autor', obras: 'Documento' }
const TIPO: Record<TablaUnible, string> = { terminos: 'términos', autores: 'autores', obras: 'documentos' }
const UNIR: Record<TablaUnible, (queda: Id, otros: readonly Id[]) => Gesto> = { terminos: unirTerminos, autores: unirAutores, obras: unirObras }

/** Las que estaban documentadas y, con ese cambio, pasan a Borradores. */
function dejanDeEstarDocumentadas({ antes, despues }: Pick<Plan, 'antes' | 'despues'>): Id[] {
  const { documentadas } = indice({ foto: despues })
  return [...indice({ foto: antes }).documentadas.keys()].filter((id) => !documentadas.has(id))
}

/** Posibles duplicados, con «Unir». */
export function seccionDuplicados({ repo }: Contexto): Seccion {
  const zonaDuplicados = h('div', { class: 'zona-duplicados' })
  const duplicados = apartado('duplicados', 'Posibles duplicados', [zonaDuplicados])
  let habia = 0
  /** El que eligió quedarse en cada grupo (si cambió la propuesta), para no perderlo al repintar. */
  const elegidos = new Map<string, Id>()
  let firmaDuplicados = ''

  /** Las que se ven en un término: también las que están a la vez en otro. */
  const definicionesDeTermino = (id: Id): Definicion[] => consultas(repo).enlacesDeTermino(id).flatMap((l) => repo.estado.definiciones.get(l.definicionId) ?? [])

  /** Cómo se llama cada candidato al elegir. Las obras de un grupo se llaman igual: se dice si tienen enlace (de eso depende cuál se puede conservar). */
  const etiquetaCandidato = (tabla: TablaUnible, id: Id): string => {
    const nombre = `«${nombreDe(repo.estado, tabla, id)}»`
    if (tabla !== 'obras') return nombre
    return `${nombre} (${repo.estado.obras.get(id)?.url ? 'con enlace' : 'sin enlace'})`
  }

  /** Lo que distingue a cada candidato: lo que tiene y cuándo se añadió. */
  const detalleCandidato = (tabla: TablaUnible, id: Id): string => {
    const e = repo.estado
    switch (tabla) {
      case 'terminos': {
        const t = e.terminos.get(id)
        if (!t) return ''
        const n = definicionesDeTermino(id).length
        return [plural(n, 'definición', 'definiciones'), t.variantes.length ? `variantes: ${t.variantes.join(', ')}` : '', `añadido el ${fechaHora(t.creadoEn)}`]
          .filter(Boolean)
          .join(' · ')
      }
      case 'autores': {
        const a = e.autores.get(id)
        if (!a) return ''
        const n = vivos(e, 'obras').filter((o) => o.autorId === id || o.promulgadoPorId === id).length
        return [plural(n, 'documento', 'documentos'), a.tipos.join(', '), a.notaFechas, `añadido el ${fechaHora(a.creadoEn)}`].filter(Boolean).join(' · ')
      }
      case 'obras': {
        const o = e.obras.get(id)
        if (!o) return ''
        const n = vivos(e, 'definiciones').filter((d) => d.obraId === id).length
        // También las de la papelera: cuentan al unir (al restaurarlas, vuelven a esta obra).
        const enPapelera = enPapeleraDe(e, 'definiciones').filter((d) => d.obraId === id).length
        const m = vivos(e, 'ediciones').filter((x) => x.obraId === id).length
        return [
          o.tipoDocumento,
          fechaCorta(o.fecha),
          `${plural(n, 'definición', 'definiciones')}${enPapelera ? ` y ${enPapelera} en la papelera` : ''}`,
          plural(m, 'edición', 'ediciones'),
          `añadido el ${fechaHora(o.creadoEn)}`,
        ]
          .filter(Boolean)
          .join(' · ')
      }
    }
  }

  /** De quién y de dónde es una definición, y cómo empieza su cita. */
  const resumenDefinicion = (d: Definicion, conTermino: boolean): string => {
    const e = repo.estado
    const obra = d.obraId ? e.obras.get(d.obraId) : undefined
    const autor = obra?.autorId ? e.autores.get(obra.autorId) : undefined
    const suyos = conTermino ? terminosDeDefinicion(d.id, repo).map((t) => t.nombre) : []
    const origen = conTermino ? enumerar(suyos) : [autor?.nombre, obra ? `«${obra.titulo}»` : ''].filter(Boolean).join(', ')
    const cita = d.cita.trim() ? `«${extracto(d.cita)}»` : 'sin cita'
    return origen ? `${origen}: ${cita}` : cita
  }

  /** Lo que contiene cada candidato, para reconocerlo aunque tengan el mismo nombre y la misma fecha. */
  const contenidoCandidato = (tabla: TablaUnible, id: Id): string[] => {
    const e = repo.estado
    const porFecha = <T extends { creadoEn: number }>(lista: T[]) => [...lista].sort((x, y) => x.creadoEn - y.creadoEn)
    switch (tabla) {
      case 'terminos':
        return recortarLista(porFecha(definicionesDeTermino(id)).map((d) => resumenDefinicion(d, false)))
      case 'autores':
        return recortarLista(
          porFecha(vivos(e, 'obras').filter((o) => o.autorId === id || o.promulgadoPorId === id)).map((o) =>
            [`«${o.titulo}»`, fechaCorta(o.fecha), o.autorId === id ? '' : 'lo promulgó'].filter(Boolean).join(', '),
          ),
        )
      case 'obras':
        return recortarLista(porFecha(vivos(e, 'definiciones').filter((d) => d.obraId === id)).map((d) => resumenDefinicion(d, true)))
    }
  }

  const unirGrupo = async (g: GrupoDuplicados, grupo: HTMLElement, claveGrupo: string, rechazo: HTMLElement) => {
    const elegido = grupo.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.value
    if (!elegido || !g.ids.includes(elegido)) return
    const otros = g.ids.filter((id) => id !== elegido)
    vaciarYPoner(rechazo)
    // Todo lo que se pregunta y lo que se dice al terminar sale de lo mismo: cómo estaba y cómo queda (antes, en el ensayo).
    const nombreEn = ({ calculo }: Foto) => nombreDe(calculo.visto, g.tabla, elegido)
    const informe = ({ antes, despues }: Pick<Plan, 'antes' | 'despues'>) => informeDeUnion(g.tabla, elegido, otros, antes, despues)
    let preguntado = false
    const preguntar = (plan: Plan, haCambiado: boolean): Promise<boolean> => {
      preguntado = true
      const nombre = nombreEn(plan.antes)
      const { completados, tipos, avisos } = informe(plan)
      const desdocumentadas = textoDesdocumentadas(dejanDeEstarDocumentadas(plan).length)
      return confirmar({
        titulo: '¿Unir estos duplicados?',
        texto: parrafos(
          [
            h('p', null, sinPartir(`Se queda «${nombre}» (${detalleCandidato(g.tabla, elegido)}).`)),
            textoRecibe(g.tabla, nombre, otros.length),
            textoCompletados(completados, 'recibe'),
            textoTipos(tipos, 'recibe'),
            ...avisos,
            desdocumentadas && h('p', null, h('strong', null, desdocumentadas)),
            h('p', { class: 'ayuda' }, textoAyudaUnion(g.tabla, otros.length)),
          ],
          haCambiado,
        ),
        aceptar: 'Unir',
      })
    }
    try {
      const hecho = await anunciarYHacer(repo, UNIR[g.tabla](elegido, otros), preguntar)
      if (!hecho) return
      elegidos.delete(claveGrupo)
      avisar(textoUnion(g.tabla, nombreEn(hecho.despues), informe(hecho), dejanDeEstarDocumentadas(hecho).length), 'exito')
      duplicados.enfocar()
    } catch (err) {
      const mensaje = textoSiFalla('unir', err)
      // Si así no se puede unir (un documento con enlace recibiría definiciones que no tienen ninguno), se explica sin preguntar,
      // dentro del grupo y sin que se cierre solo: dice a cuál cambiar.
      if (preguntado) avisar(mensaje, 'error')
      else vaciarYPoner(rechazo, h('p', { class: 'error', role: 'alert' }, mensaje))
    }
  }

  const propuesta = ({ tabla, ids }: GrupoDuplicados): Id => {
    const { documentadas } = indice(repo)
    return propuestaConservar(repo.foto.crudo, repo.foto.calculo, tabla, ids, (d) => documentadas.has(d.id))
  }

  const grupoDuplicados = (g: GrupoDuplicados): HTMLElement => {
    const claveGrupo = `${g.tabla}:${g.ids.join(',')}`
    const previo = elegidos.get(claveGrupo)
    const conservar = previo && g.ids.includes(previo) ? previo : propuesta(g)
    const nombreRadios = idUnico('duplicado')
    // Aquí sale por qué no se puede unir así (se quita al elegir otro).
    const rechazo = h('div', { class: 'rechazo-union' })
    const grupo = h(
      'fieldset',
      { class: 'grupo-duplicados' },
      h('legend', null, `${QUE[g.tabla]}: «${g.nombre}». ¿Cuál se queda?`),
      g.ids.map((id) => {
        const idOpcion = idUnico('candidato')
        const idDetalle = idUnico('candidato-detalle')
        const contenido = contenidoCandidato(g.tabla, id)
        return h(
          'div',
          { class: 'opcion' },
          h(
            'label',
            { for: idOpcion },
            h('input', {
              type: 'radio',
              id: idOpcion,
              name: nombreRadios,
              value: id,
              checked: id === conservar,
              'aria-describedby': idDetalle,
              onchange: () => {
                elegidos.set(claveGrupo, id)
                vaciarYPoner(rechazo)
              },
            }),
            etiquetaCandidato(g.tabla, id),
          ),
          h(
            'div',
            { class: 'ayuda', id: idDetalle },
            h('p', null, sinPartir(detalleCandidato(g.tabla, id))),
            contenido.length ? h('ul', { class: 'contenido-candidato' }, contenido.map((c) => h('li', null, c))) : null,
          ),
        )
      }),
      h(
        'div',
        { class: 'acciones' },
        h(
          'button',
          { type: 'button', class: 'boton', 'aria-label': `Unir «${g.nombre}» (${TIPO[g.tabla]})`, onclick: () => void unirGrupo(g, grupo, claveGrupo, rechazo) },
          'Unir',
        ),
      ),
      rechazo,
    )
    return grupo
  }

  const pintarDuplicados = () => {
    const grupos = posiblesDuplicados(repo.foto.calculo)
    const firma = JSON.stringify(
      grupos.map((g) => [g.tabla, g.nombre, g.ids.map((id) => [id, etiquetaCandidato(g.tabla, id), detalleCandidato(g.tabla, id), contenidoCandidato(g.tabla, id)])]),
    )
    if (firma === firmaDuplicados) return
    firmaDuplicados = firma
    duplicados.decir(grupos.length ? `${plural(grupos.length, 'grupo', 'grupos')} por revisar` : 'No se ha encontrado ninguno', grupos.length ? 'ojo' : undefined)
    // Si aparecen (al abrir la pantalla o al juntar una copia), a la vista; si ya estaban, como se dejara. La navegación
    // deja lo desplegado como estaba (senas.ts): con cuántos hay entre sus señas, sabe que esto ya no es lo mismo.
    duplicados.el.dataset.grupos = String(grupos.length)
    if (grupos.length > habia) duplicados.el.open = true
    habia = grupos.length
    pintarSinPerderFoco(zonaDuplicados, () =>
      vaciarYPoner(
        zonaDuplicados,
        grupos.length === 0
          ? h('p', { class: 'ayuda', tabindex: '-1', 'data-foco': '' }, 'Aquí salen los términos, los autores y los documentos que parecen repetidos, para unirlos si quieres.')
          : [
              h(
                'p',
                { class: 'ayuda', tabindex: '-1', 'data-foco': '' },
                'Tienen el mismo nombre (los documentos, el mismo título y autor). Si de verdad son el mismo, elige cuál se queda y pulsa «Unir»: ese recibe lo que tenían los otros, y los otros van a la papelera. Si son distintos, déjalos como están.',
              ),
              grupos.map(grupoDuplicados),
            ],
      ),
    )
  }

  return { el: duplicados.el, refrescar: pintarDuplicados }
}
