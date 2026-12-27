import { entrecomillar, referenciaBreve } from '../../dominio/cita'
import { letraIndice } from '../../dominio/normalizar'
import type { Termino } from '../../dominio/tipos'
import { autorDe } from '../../dominio/validacion'
import type { Repositorio } from '../../datos/repositorio'
import { buscar, prepararBuscador, type Grupo, type ResultadosBusqueda } from '../busqueda'
import { cuentaPendientes, indice, slugDe, type Indice } from '../consultas'
import { h, idUnico, vaciarYPoner, type Hijo } from '../h'
import { enlace } from '../rutas'
import { plural } from '../texto'
import { indicadorSinConexion } from './instalar'
import type { Contexto, Vista } from './tipos'

/** Mínimo de letras para empezar a buscar. */
const MINIMO = 2
/** Espera tras la última tecla antes de buscar (milisegundos). */
const ESPERA = 80
/** Resultados que se muestran por grupo. */
const LIMITE = 20

/** La última búsqueda se recuerda al volver a Inicio. */
let ultimaConsulta = ''

function cuentaDefiniciones(n: number): string {
  return plural(n, 'definición', 'definiciones')
}

function indiceAZ(repo: Repositorio, ind: Indice): Hijo {
  const grupos = new Map<string, Termino[]>()
  for (const t of ind.terminosIndice) {
    const letra = letraIndice(t.nombre)
    const g = grupos.get(letra)
    if (g) g.push(t)
    else grupos.set(letra, [t])
  }
  // Los términos ya vienen en orden alfabético español (la ñ después de la n); «#» va al final.
  const letras = [...grupos.keys()].sort((a, b) => (a === '#' ? 1 : b === '#' ? -1 : 0))
  const idLetra = (l: string) => `letra-${l === '#' ? 'otros' : l}`

  if (ind.terminosIndice.length === 0) {
    // Texto provisional: la pantalla definitiva de «Primeros pasos» llega con la de consulta de la versión 2.
    return h(
      'div',
      { class: 'vacio primeros-pasos' },
      h('h2', null, 'Primeros pasos'),
      h('p', null, 'Aún no hay términos con definiciones documentadas.'),
      h('p', null, 'Empieza con «Añadir definición». Lo que guardes incompleto quedará en «Borradores».'),
      h(
        'p',
        null,
        '¿Tienes una copia de tu glosario? Tráela desde ',
        h('a', { href: enlace({ vista: 'ajustes' }) }, 'Ajustes'),
        ', con el botón «Elegir archivo de copia…».',
      ),
    )
  }
  return [
    h(
      'nav',
      { class: 'letras', 'aria-label': 'Ir a la letra' },
      letras.map((l) =>
        h(
          'button',
          {
            type: 'button',
            class: 'letra',
            'aria-label': l === '#' ? 'Otros' : `Letra ${l}`,
            onclick: () => {
              const destino = document.getElementById(idLetra(l))
              destino?.scrollIntoView({ block: 'start' })
              destino?.focus({ preventScroll: true })
            },
          },
          l,
        ),
      ),
    ),
    h(
      'div',
      { class: 'indice-az' },
      letras.map((l) =>
        h(
          'section',
          { class: 'grupo-letra' },
          h('h2', { id: idLetra(l), tabindex: '-1' }, l === '#' ? 'Otros' : l),
          h(
            'ul',
            { class: 'lista-terminos' },
            (grupos.get(l) ?? []).map((t) =>
              h(
                'li',
                null,
                h('a', { href: enlace({ vista: 'termino', slug: slugDe(t, repo) }) }, t.nombre),
                h('span', { class: 'cuenta' }, ` ${cuentaDefiniciones(ind.documentadasPor.get(t.id)?.length ?? 0)}`),
              ),
            ),
          ),
        ),
      ),
    ),
  ]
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

export function vistaInicio(ctx: Contexto): Vista {
  const { repo } = ctx
  const idEntrada = idUnico('buscar')
  const idEstado = idUnico('estado-busqueda')
  const entrada = h('input', {
    id: idEntrada,
    type: 'search',
    class: 'entrada-busqueda',
    value: ultimaConsulta,
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    enterkeyhint: 'search',
    placeholder: 'Término, autor, obra o cita',
    'aria-describedby': idEstado,
  })
  const estado = h('p', { id: idEstado, class: 'estado-busqueda', role: 'status' })
  const zonaResultados = h('div', { class: 'resultados-busqueda' })
  const zonaIndice = h('div', { class: 'zona-indice' })
  const botonBorradores = h('a', { class: 'boton', href: enlace({ vista: 'borradores' }) })

  const pintarBusqueda = () => {
    const consulta = entrada.value.trim()
    ultimaConsulta = entrada.value
    if (consulta.length < MINIMO) {
      zonaResultados.hidden = true
      zonaIndice.hidden = false
      vaciarYPoner(zonaResultados)
      estado.textContent = consulta.length > 0 ? `Escribe al menos ${MINIMO} letras para buscar.` : ''
      return
    }
    const r = buscar(repo, consulta, LIMITE)
    zonaIndice.hidden = true
    zonaResultados.hidden = false
    vaciarYPoner(zonaResultados, resultados(repo, r))
    estado.textContent =
      r.total === 0 ? `No se encontró nada con «${consulta}».` : `${plural(r.total, 'resultado', 'resultados')} para «${consulta}».`
  }

  const pintarDatos = () => {
    const ind = indice(repo)
    botonBorradores.textContent = `Borradores (${cuentaPendientes(ind)})`
    vaciarYPoner(zonaIndice, indiceAZ(repo, ind))
    pintarBusqueda()
    prepararBuscador(repo)
  }

  let espera = 0
  entrada.addEventListener('input', () => {
    window.clearTimeout(espera)
    espera = window.setTimeout(pintarBusqueda, ESPERA)
  })

  const formulario = h(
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
    h('label', { for: idEntrada }, 'Buscar'),
    entrada,
    estado,
  )

  pintarDatos()

  const indicador = indicadorSinConexion()
  return {
    titulo: 'Inicio',
    alCambiarDatos: pintarDatos,
    destruir: () => {
      window.clearTimeout(espera)
      indicador.destruir()
    },
    el: h(
      'section',
      { class: 'vista-inicio' },
      h('h1', { tabindex: '-1' }, 'Glosario'),
      indicador.el,
      formulario,
      h(
        'div',
        { class: 'acciones' },
        h('a', { class: 'boton primario', href: enlace({ vista: 'nueva' }) }, 'Añadir definición'),
        botonBorradores,
      ),
      zonaResultados,
      zonaIndice,
    ),
  }
}
