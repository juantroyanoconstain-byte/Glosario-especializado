/**
 * El buscador de mi glosario (términos, autores, definiciones y, aparte, borradores) y sus resultados: el mismo en
 * Inicio y en Glosario. (Buscar en los documentos es otra cosa: el localizador.)
 */
import { entrecomillar, referenciaBreve } from '../../dominio/cita'
import { autorDe } from '../../dominio/validacion'
import type { Repositorio } from '../../datos/repositorio'
import { atajoBuscar } from '../atajos'
import { buscar, prepararBuscador, type Grupo, type ResultadosBusqueda } from '../busqueda'
import { indice, slugDe } from '../consultas'
import { h, idUnico, vaciarYPoner, type Hijo } from '../h'
import { enlace } from '../rutas'
import { icono } from '../svg'
import { cuentaDefiniciones, plural } from '../texto'
import type { Contexto } from '../vistas/tipos'

/** Mínimo de letras para empezar a buscar. */
const MINIMO = 2
/** Espera tras la última tecla antes de buscar (milisegundos). */
const ESPERA = 80
/** Resultados que se muestran por grupo. */
const LIMITE = 20

/** La última búsqueda de cada pantalla se recuerda al volver a ella, mientras la app está abierta. */
const ultimas = { inicio: '', glosario: '' }

export interface OpcionesBuscador {
  /** La pantalla donde está. */
  en: keyof typeof ultimas
  /** Se empieza o se deja de buscar: la pantalla quita lo suyo o lo vuelve a poner. */
  alBuscar?: (buscando: boolean) => void
}

export interface BuscadorGlosario {
  /** El campo y, debajo, cuántos resultados hay. */
  el: HTMLElement
  /** Donde salen los resultados: cada pantalla los pone donde le convenga. */
  resultados: HTMLElement
  /** Lo que hay escrito, para volver a la pantalla tal como estaba (va en Vista.estado). */
  estado(): { consulta: string }
  /** Vuelve a buscar lo escrito: al crear la pantalla y cuando cambian los datos. */
  refrescar(): void
  /** Al salir de la pantalla. */
  destruir(): void
}

/** Lo escrito al salir de la pantalla, si se vuelve a ella (lo que se recibe se comprueba siempre: ver Contexto). */
function consultaGuardada(guardado: unknown): string | null {
  if (typeof guardado !== 'object' || guardado === null || !('consulta' in guardado)) return null
  return typeof guardado.consulta === 'string' ? guardado.consulta : null
}

function grupoResultados<T>(clave: string, titulo: string, g: Grupo<T>, item: (x: T) => HTMLElement): Hijo {
  if (g.total === 0) return ''
  return h(
    'section',
    { class: 'grupo-resultados', 'data-grupo': clave },
    h('h2', null, `${titulo} (${g.total})`),
    h('ul', { class: 'lista-resultados' }, g.elementos.map(item)),
    g.total > g.elementos.length
      ? h('p', { class: 'ayuda' }, `Y ${g.total - g.elementos.length} más: añade otra palabra para afinar la búsqueda.`)
      : '',
  )
}

function resultados(repo: Repositorio, r: ResultadosBusqueda): Hijo[] {
  const f = repo.fuentes
  const ind = indice(repo)
  const e = repo.estado
  return [
    grupoResultados('terminos', 'Términos', r.terminos, (t) =>
      h(
        'li',
        null,
        h('a', { href: enlace({ vista: 'termino', slug: slugDe(t, repo) }) }, t.nombre),
        h('span', { class: 'cuenta' }, ` ${cuentaDefiniciones(ind.documentadasPor.get(t.id)?.length ?? 0)}`),
      ),
    ),
    grupoResultados('autores', 'Autores y organizaciones', r.autores, (a) =>
      h(
        'li',
        { class: 'resultado-autor' },
        h(
          'a',
          { href: enlace({ vista: 'autor', id: a.id }) },
          h('span', { class: 'resultado-termino' }, a.nombre),
          a.tipos.length ? h('span', { class: 'resultado-referencia' }, a.tipos.join(', ')) : '',
        ),
      ),
    ),
    grupoResultados('definiciones', 'Definiciones', r.definiciones, (d) => {
      const t = e.terminos.get(d.terminoId)
      const autor = autorDe(d, f)
      const href = t
        ? enlace(autor ? { vista: 'termino', slug: slugDe(t, repo), autor: autor.id } : { vista: 'termino', slug: slugDe(t, repo) })
        : enlace({ vista: 'inicio' })
      return h(
        'li',
        { class: 'resultado-definicion' },
        h(
          'a',
          { href },
          h('span', { class: 'resultado-termino' }, t?.nombre ?? ''),
          h('span', { class: 'resultado-cita' }, entrecomillar(d.cita)),
          h('span', { class: 'resultado-referencia' }, `— ${referenciaBreve(d, f)}`),
        ),
      )
    }),
    grupoResultados('borradores', 'Borradores', r.borradores, (b) => {
      if (b.tipo === 'termino') {
        return h(
          'li',
          { class: 'resultado-borrador' },
          h(
            'a',
            { href: enlace({ vista: 'termino', slug: slugDe(b.termino, repo) }) },
            h('span', { class: 'etiqueta pendiente' }, 'Borrador'),
            ' ',
            h('span', { class: 'resultado-termino' }, b.termino.nombre),
            ' ',
            h('span', { class: 'etiqueta sin-documentar' }, 'sin definiciones documentadas'),
          ),
        )
      }
      const d = b.definicion
      return h(
        'li',
        { class: 'resultado-borrador' },
        h(
          'a',
          { href: enlace({ vista: 'definicion', id: d.id }) },
          h('span', { class: 'etiqueta pendiente' }, 'Borrador'),
          ' ',
          h('span', { class: 'resultado-termino' }, e.terminos.get(d.terminoId)?.nombre ?? ''),
          ind.documentadasPor.has(d.terminoId) ? '' : [' ', h('span', { class: 'etiqueta sin-documentar' }, 'sin definiciones documentadas')],
          h('span', { class: 'resultado-cita' }, d.cita ? entrecomillar(d.cita) : '(sin cita)'),
        ),
      )
    }),
  ]
}

export function buscadorDelGlosario(ctx: Contexto, op: OpcionesBuscador): BuscadorGlosario {
  const { repo } = ctx
  const idEstado = idUnico('estado-busqueda')
  const entrada = h('input', {
    type: 'search',
    class: 'entrada-busqueda',
    value: consultaGuardada(ctx.guardado) ?? ultimas[op.en],
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    enterkeyhint: 'search',
    placeholder: 'Buscar en mi glosario',
    'aria-describedby': idEstado,
    'aria-keyshortcuts': atajoBuscar.valor() === 'encendido' ? '/' : null,
  })
  const estado = h('p', { id: idEstado, class: 'estado-busqueda', role: 'status' })
  const zonaResultados = h('div', { class: 'resultados-busqueda' })

  const pintarBusqueda = () => {
    const consulta = entrada.value.trim()
    ultimas[op.en] = entrada.value
    const buscando = consulta.length >= MINIMO
    op.alBuscar?.(buscando)
    zonaResultados.hidden = !buscando
    if (!buscando) {
      vaciarYPoner(zonaResultados)
      estado.textContent = consulta.length > 0 ? `Escribe al menos ${MINIMO} letras para buscar.` : ''
      return
    }
    const r = buscar(repo, consulta, LIMITE)
    vaciarYPoner(zonaResultados, resultados(repo, r))
    estado.textContent =
      r.total === 0 ? `No se encontró nada con «${consulta}».` : `${plural(r.total, 'resultado', 'resultados')} para «${consulta}».`
  }

  let espera = 0
  entrada.addEventListener('input', () => {
    window.clearTimeout(espera)
    espera = window.setTimeout(pintarBusqueda, ESPERA)
  })

  return {
    el: h(
      'form',
      {
        class: 'busqueda',
        role: 'search',
        onsubmit: (ev: Event) => {
          ev.preventDefault()
          window.clearTimeout(espera)
          pintarBusqueda()
        },
      },
      h('label', { class: 'entrada' }, icono('localizar'), h('span', { class: 'visualmente-oculto' }, 'Buscar en mi glosario'), entrada),
      estado,
    ),
    resultados: zonaResultados,
    estado: () => ({ consulta: entrada.value }),
    refrescar: () => {
      window.clearTimeout(espera)
      pintarBusqueda()
      prepararBuscador(repo)
    },
    destruir: () => window.clearTimeout(espera),
  }
}
