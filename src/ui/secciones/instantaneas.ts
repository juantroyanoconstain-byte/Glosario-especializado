import { MAXIMO_INSTANTANEAS, type Instantanea, type ResumenInstantanea } from '../../datos/instantaneas'
import type { InformeRestauracion, UltimaImportacion } from '../../datos/repositorio'
import { avisar, confirmar } from '../avisos'
import { apartado } from '../componentes/apartado'
import { pintarSinPerderFoco } from '../componentes/avisos-fijos'
import { estadoError } from '../componentes/estados'
import { sinPartir } from '../componentes/sin-partir'
import { h, vaciarYPoner } from '../h'
import { icono } from '../svg'
import { fechaHora, haceCuanto, plural } from '../texto'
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
      { class: inf.cambios ? 'marca bien' : 'marca' },
      icono(inf.cambios ? 'hecho' : 'info', true),
      h('strong', null, inf.cambios ? `Listo: tus datos vuelven a estar ${como}.` : 'Tus datos ya estaban exactamente así: no se cambió nada.'),
    ),
    partes.length ? h('p', null, `${enumerar(partes)}.`) : '',
    listaAvisos(inf.avisos),
    inf.cambios ? h('p', { class: 'ayuda' }, 'Cómo estaban justo antes quedó guardado en la instantánea más reciente.') : '',
  )
}

/** Lo que hay dentro, sin lo que no hay. */
function textoResumen(r: ResumenInstantanea): string {
  const partes = [
    r.terminos ? plural(r.terminos, 'término', 'términos') : '',
    r.definiciones ? plural(r.definiciones, 'definición', 'definiciones') : '',
    r.autores ? plural(r.autores, 'autor u organización', 'autores y organizaciones') : '',
    r.obras ? plural(r.obras, 'documento', 'documentos') : '',
    r.ediciones ? plural(r.ediciones, 'edición', 'ediciones') : '',
    r.papelera ? `${r.papelera} en la papelera` : '',
  ].filter(Boolean)
  return partes.length ? `Contiene ${enumerar(partes)}.` : 'No contiene nada: el glosario estaba vacío.'
}

export interface SeccionInstantaneas extends Seccion {
  /**
   * «Deshacer la última importación», con lo que pasa al pulsarlo: es la última instantánea de antes de importar, pero se
   * busca donde se importa, y ahí la pone Copias.
   */
  deshacer: HTMLElement
  /** Lo que pasó la última vez que se deshizo algo deja de contarse. */
  olvidarResultado(): void
}

/** Instantáneas: cómo estaban los datos antes de cada cambio grande, para volver a ello. */
export function seccionInstantaneas({ repo }: Contexto, { alVolverAtras }: { alVolverAtras(): void }): SeccionInstantaneas {
  let activa = true
  /** Ya se ha visto una importación que se podía deshacer: si deja de haberla, se dice. Si nunca la hubo, no hace falta. */
  let huboImportacion = false
  const zonaDeshacer = h('div', { class: 'zona-deshacer' })
  const zonaInstantaneas = h('div', { class: 'zona-instantaneas' })
  /** Qué pasó al deshacer y al restaurar: cada cosa, donde se pulsó. */
  const resultadoDeshacer = h('div', { class: 'resultado-instantaneas', 'aria-live': 'polite' })
  const resultadoRestaurar = h('div', { class: 'resultado-instantaneas', 'aria-live': 'polite' })
  /** Solo vale el último: el otro contaba cómo estaban los datos antes. */
  const decirResultado = (donde: HTMLElement, que: HTMLElement) => {
    vaciarYPoner(resultadoDeshacer)
    vaciarYPoner(resultadoRestaurar)
    vaciarYPoner(donde, que)
  }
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
      alVolverAtras()
      decirResultado(resultadoDeshacer, informeRestauracion(inf, 'como antes de importar'))
    } catch (err) {
      decirResultado(resultadoDeshacer, estadoError(textoSiFalla('deshacer', err)))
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
        h('p', null, h('strong', null, sinPartir(`Instantánea del ${cuando}.`)), sinPartir(` ${i.detalle}.`)),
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
      alVolverAtras()
      decirResultado(resultadoRestaurar, informeRestauracion(inf, 'como en la instantánea'))
    } catch (err) {
      decirResultado(resultadoRestaurar, estadoError(textoSiFalla('restaurar', err)))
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
      guardadas.decir('No se pudieron leer', 'mal')
      guardadas.el.open = true
      return
    }
    if (!activa || turno !== turnoInstantaneas) return
    const firma = JSON.stringify([lista.map((i) => i.id), ultima])
    if (firma === firmaInstantaneas) return
    firmaInstantaneas = firma
    const ultimaGuardada = lista[0]
    guardadas.decir(ultimaGuardada ? `${plural(lista.length, 'guardada', 'guardadas')}; la última, ${haceCuanto(ultimaGuardada.creadaEn)}` : 'Todavía no hay ninguna')
    pintarSinPerderFoco(zonaDeshacer, () =>
      vaciarYPoner(
        zonaDeshacer,
        ultima
          ? [
              h(
                'p',
                { tabindex: '-1', 'data-foco': '' },
                sinPartir(
                  `Última importación: ${ultima.archivo ? `«${ultima.archivo}»` : 'una copia'}, con «${ultima.modo === 'fusionar' ? 'Fusionar' : 'Reemplazar'}», el ${fechaHora(ultima.cuando)}.`,
                ),
              ),
              h(
                'div',
                { class: 'acciones' },
                h('button', { type: 'button', class: 'boton', onclick: () => void deshacer(ultima, lista.length) }, 'Deshacer la última importación'),
              ),
            ]
          : huboImportacion
            ? h('p', { class: 'ayuda', tabindex: '-1', 'data-foco': '' }, 'No hay ninguna importación que deshacer.')
            : null,
      ),
    )
    huboImportacion ||= ultima !== null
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
                  { 'data-instantanea': i.id },
                  h('div', null, h('strong', null, sinPartir(i.detalle)), h('p', { class: 'ayuda' }, `${fechaHora(i.creadaEn)}. ${textoResumen(i.resumen)}`)),
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'boton suave',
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

  const guardadas = apartado('instantaneas', 'Instantáneas', [
    h(
      'p',
      { class: 'ayuda' },
      `Antes de importar una copia, de deshacer, de restaurar o de que una versión nueva cambie cómo se guardan tus datos, la app guarda aquí cómo estaban. Se conservan las ${MAXIMO_INSTANTANEAS} últimas y solo en este aparato: no sustituyen a las copias.`,
    ),
    zonaInstantaneas,
    resultadoRestaurar,
  ])

  return {
    el: guardadas.el,
    deshacer: h('div', { class: 'deshacer' }, zonaDeshacer, resultadoDeshacer),
    olvidarResultado: () => {
      vaciarYPoner(resultadoDeshacer)
      vaciarYPoner(resultadoRestaurar)
    },
    refrescar: () => void pintarInstantaneas(),
    destruir: () => {
      activa = false
    },
  }
}
