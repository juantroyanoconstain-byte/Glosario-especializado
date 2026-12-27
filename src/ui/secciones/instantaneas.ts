import { MAXIMO_INSTANTANEAS, type Instantanea, type ResumenInstantanea } from '../../datos/instantaneas'
import type { InformeRestauracion, UltimaImportacion } from '../../datos/repositorio'
import { avisar, confirmar } from '../avisos'
import { pintarSinPerderFoco } from '../componentes/avisos-fijos'
import { h, vaciarYPoner } from '../h'
import { fechaHora, plural } from '../texto'
import { enumerar, mensajeEnAjustes, textoSiFalla } from '../textos-ajustes'
import type { Contexto } from '../vistas/tipos'
import { listaAvisos } from './comun'
import type { Seccion } from './tipos'

/** Si ya hay tantas instantáneas como se guardan, al guardar otra (antes de deshacer o restaurar) se va la más antigua. */
function avisoUltimasInstantaneas(total: number): HTMLElement | null {
  return total >= MAXIMO_INSTANTANEAS
    ? h('p', { class: 'ayuda' }, `Solo se guardan las ${MAXIMO_INSTANTANEAS} últimas: al guardar la nueva, la más antigua dejará de estar.`)
    : null
}

/** Lo que pasó al deshacer una importación o restaurar una instantánea. */
function informeRestauracion(inf: InformeRestauracion, como: string): HTMLElement {
  const partes = [
    inf.anadidos ? plural(inf.anadidos, 'elemento vuelve o aparece', 'elementos vuelven o aparecen') : '',
    inf.modificados ? plural(inf.modificados, 'elemento cambia', 'elementos cambian') : '',
    inf.borrados ? plural(inf.borrados, 'elemento desaparece', 'elementos desaparecen') : '',
  ].filter(Boolean)
  return h(
    'div',
    { class: 'informe', role: 'status' },
    h(
      'p',
      null,
      inf.cambios
        ? `Listo: tus datos vuelven a estar ${como}${partes.length ? ` (${enumerar(partes)})` : ''}.`
        : 'Tus datos ya estaban exactamente así: no se cambió nada.',
    ),
    inf.cambios ? h('p', { class: 'ayuda' }, 'Cómo estaban justo antes quedó guardado en la instantánea más reciente.') : '',
    listaAvisos(inf.avisos),
  )
}

function textoResumen(r: ResumenInstantanea): string {
  const partes = [
    plural(r.terminos, 'término', 'términos'),
    plural(r.definiciones, 'definición', 'definiciones'),
    plural(r.autores, 'autor u organización', 'autores y organizaciones'),
    plural(r.obras, 'obra', 'obras'),
    plural(r.ediciones, 'edición', 'ediciones'),
  ]
  return `${partes.join(', ')} y ${plural(r.papelera, 'elemento', 'elementos')} en la papelera.`
}

/** Instantáneas: «Deshacer la última importación» y «Restaurar instantánea». */
export function seccionInstantaneas({ repo }: Contexto): Seccion {
  let activa = true
  const zonaDeshacer = h('div', { class: 'zona-deshacer' })
  const zonaInstantaneas = h('div', { class: 'zona-instantaneas' })
  const zonaResultadoInstantaneas = h('div', { class: 'resultado-instantaneas', 'aria-live': 'polite' })
  let turnoInstantaneas = 0
  let firmaInstantaneas = ''

  const deshacer = async (ultima: UltimaImportacion, total: number) => {
    const nombre = ultima.archivo ? `«${ultima.archivo}»` : 'la copia'
    // Lo que dice el diálogo (cuál se deshace y si hubo cambios después) vale para los datos de ahora: si al llegarle el
    // turno ya no es así (otra importación, cambios en otra pestaña…), no se deshace nada (ver deshacerUltimaImportacion).
    const esperada = { instantanea: ultima.instantanea, ultimoCambio: repo.ultimoCambio }
    const ok = await confirmar({
      titulo: '¿Deshacer la última importación?',
      texto: h(
        'div',
        null,
        h('p', null, `Tus datos volverán a estar exactamente como antes de importar ${nombre}.`),
        repo.cambiosDespuesDe(ultima)
          ? h('p', null, h('strong', null, 'Ojo:'), ' después de importar hiciste otros cambios, y también se desharán (aunque quedan en la instantánea que se guarda antes).')
          : null,
        h('p', null, 'Antes se guarda una instantánea de cómo están ahora, por si quieres volver a ello.'),
        avisoUltimasInstantaneas(total),
      ),
      aceptar: 'Deshacer la importación',
      peligro: true,
    })
    if (!ok) return
    try {
      const inf = await repo.deshacerUltimaImportacion(esperada)
      avisar('Importación deshecha.', 'exito')
      vaciarYPoner(zonaResultadoInstantaneas, informeRestauracion(inf, 'como antes de importar'))
    } catch (err) {
      vaciarYPoner(zonaResultadoInstantaneas, h('p', { class: 'error', role: 'alert' }, textoSiFalla('deshacer', err)))
    }
    void pintarInstantaneas()
  }

  const restaurar = async (i: Instantanea, total: number) => {
    const cuando = fechaHora(i.creadaEn)
    const ok = await confirmar({
      titulo: '¿Restaurar esta instantánea?',
      texto: h(
        'div',
        null,
        h('p', null, h('strong', null, `Instantánea del ${cuando}.`), ` ${i.detalle}.`),
        h(
          'p',
          null,
          'Tus datos volverán a estar exactamente como en esa instantánea: se deshará lo que hayas cambiado después. Antes se guarda una instantánea de cómo están ahora, por si quieres volver a ello.',
        ),
        avisoUltimasInstantaneas(total),
      ),
      aceptar: 'Restaurar la instantánea',
      peligro: true,
    })
    if (!ok) return
    try {
      const inf = await repo.restaurarInstantanea(i.id, `Antes de restaurar la instantánea del ${cuando}`)
      avisar('Instantánea restaurada.', 'exito')
      vaciarYPoner(zonaResultadoInstantaneas, informeRestauracion(inf, 'como en la instantánea'))
    } catch (err) {
      vaciarYPoner(zonaResultadoInstantaneas, h('p', { class: 'error', role: 'alert' }, textoSiFalla('restaurar', err)))
    }
    void pintarInstantaneas()
  }

  const pintarInstantaneas = async () => {
    const turno = ++turnoInstantaneas
    let lista: Instantanea[]
    let ultima: UltimaImportacion | null
    try {
      ;[lista, ultima] = await Promise.all([repo.instantaneas(), repo.ultimaImportacion()])
    } catch (err) {
      if (!activa || turno !== turnoInstantaneas) return
      firmaInstantaneas = ''
      vaciarYPoner(zonaDeshacer)
      vaciarYPoner(zonaInstantaneas, h('p', { class: 'error' }, `No se pudieron leer las instantáneas. ${mensajeEnAjustes(err)}`))
      return
    }
    if (!activa || turno !== turnoInstantaneas) return
    const firma = JSON.stringify([lista.map((i) => i.id), ultima])
    if (firma === firmaInstantaneas) return
    firmaInstantaneas = firma
    pintarSinPerderFoco(zonaDeshacer, () =>
      vaciarYPoner(
        zonaDeshacer,
        ultima
          ? [
              h(
                'p',
                { tabindex: '-1', 'data-foco': '' },
                `Última importación: ${ultima.archivo ? `«${ultima.archivo}»` : 'una copia'}, con «${ultima.modo === 'fusionar' ? 'Fusionar' : 'Reemplazar'}», el ${fechaHora(ultima.cuando)}.`,
              ),
              h(
                'div',
                { class: 'acciones' },
                h('button', { type: 'button', class: 'boton', onclick: () => void deshacer(ultima, lista.length) }, 'Deshacer la última importación'),
              ),
            ]
          : h('p', { class: 'ayuda', tabindex: '-1', 'data-foco': '' }, 'No hay ninguna importación que deshacer.'),
      ),
    )
    pintarSinPerderFoco(zonaInstantaneas, () =>
      vaciarYPoner(
        zonaInstantaneas,
        lista.length === 0
          ? h('p', { class: 'ayuda', tabindex: '-1', 'data-foco': '' }, 'Todavía no hay ninguna instantánea.')
          : h(
              'ul',
              { class: 'instantaneas', tabindex: '-1', 'data-foco': '' },
              lista.map((i) =>
                h(
                  'li',
                  null,
                  h('p', null, h('strong', null, fechaHora(i.creadaEn)), ` · ${i.detalle}`),
                  h('p', { class: 'ayuda' }, `Contiene ${textoResumen(i.resumen)}`),
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'boton',
                      'aria-label': `Restaurar la instantánea del ${fechaHora(i.creadaEn)}`,
                      onclick: () => void restaurar(i, lista.length),
                    },
                    'Restaurar',
                  ),
                ),
              ),
            ),
      ),
    )
  }

  return {
    el: h(
      'section',
      { class: 'bloque' },
      h('h2', null, 'Instantáneas'),
      h(
        'p',
        { class: 'ayuda' },
        `Antes de importar una copia, de deshacer, de restaurar o de actualizar la estructura de los datos, la app guarda aquí sola una instantánea completa de tus datos. Se conservan las ${MAXIMO_INSTANTANEAS} últimas, en este mismo dispositivo: no sustituyen a las copias.`,
      ),
      h('h3', null, 'Deshacer la última importación'),
      zonaDeshacer,
      h('h3', null, 'Restaurar una instantánea'),
      zonaInstantaneas,
      zonaResultadoInstantaneas,
    ),
    refrescar: () => void pintarInstantaneas(),
    destruir: () => {
      activa = false
    },
  }
}
