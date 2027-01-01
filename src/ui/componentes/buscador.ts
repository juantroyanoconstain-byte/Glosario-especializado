/**
 * El buscador de mi glosario (términos, autores, definiciones y, aparte, borradores) y sus resultados: el mismo en
 * Inicio y en Glosario. (Buscar en los documentos es otra cosa: el localizador.)
 */
import { dondeEstan } from '../../busqueda/buscador'
import { referenciaBreve } from '../../dominio/cita'
import { textoDefiniciones } from '../../dominio/datos-termino'
import { plegar } from '../../dominio/normalizar'
import type { Autor, Definicion, Id, Termino } from '../../dominio/tipos'
import type { Repositorio } from '../../datos/repositorio'
import { atajoBuscar } from '../atajos'
import { buscar, prepararBuscador, type Grupo, type ResultadosBusqueda } from '../busqueda'
import { cuentaDe, indice, paraEditar, slugDe, terminosDeDefinicion } from '../consultas'
import { h, idUnico, vaciarYPoner, type Hijo } from '../h'
import { enlace } from '../rutas'
import { icono } from '../svg'
import { plural } from '../texto'
import type { Contexto } from '../vistas/tipos'
import { citaVisible, conLoHallado } from './cita'
import { enlaceTermino } from './lista-terminos'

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
  /** Se empieza o se deja de buscar: la pantalla quita lo suyo o lo vuelve a poner. `nada`: se busca, y no está. */
  alBuscar?: (buscando: boolean, nada: boolean) => void
  /** Empieza vacío, aunque la última vez se buscara algo (si no se vuelve a la pantalla). */
  vacio?: boolean
}

export interface BuscadorGlosario {
  /** El campo y, debajo, cuántos resultados hay. */
  el: HTMLElement
  /** Donde salen los resultados: cada pantalla los pone donde le convenga. */
  resultados: HTMLElement
  /** Lo que hay escrito, para volver a la pantalla tal como estaba (va en Vista.estado). */
  estado(): { consulta: string }
  /** Pone otra cosa en el campo: lo que había al salir de la pantalla, si se vuelve a ella. */
  poner(guardado: unknown): void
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

export interface DeUnTermino {
  /** Casi siempre, uno. */
  terminos: readonly Termino[]
  definiciones: Definicion[]
}

/**
 * Las definiciones de un mismo término, juntas y en su orden: van donde iba la primera. La que está en varios sale una sola vez, con las
 * que estén en los mismos.
 */
export function porTermino(halladas: readonly Definicion[], terminosDe: (definicionId: Id) => readonly Termino[]): DeUnTermino[] {
  const grupos = new Map<string, DeUnTermino>()
  for (const d of halladas) {
    const terminos = terminosDe(d.id)
    const cuales = terminos.map((t) => t.id).join(' ')
    const suyas = grupos.get(cuales)
    if (suyas) suyas.definiciones.push(d)
    else grupos.set(cuales, { terminos, definiciones: [d] })
  }
  return [...grupos.values()]
}

/** De los términos de una definición, a la ficha de cuál se va: la del que se buscaba, si es por su nombre o por otra grafía suya. */
export function elQueSeBuscaba(terminos: readonly Termino[], palabras: ReadonlySet<string>): Termino | undefined {
  const esta = (texto: string) => dondeEstan(texto, palabras).length > 0
  return terminos.find((t) => esta(t.nombre)) ?? terminos.find((t) => t.variantes.some(esta)) ?? terminos[0]
}

/**
 * De las palabras encontradas, las que no están en esos textos. Cada una se señala en un solo sitio (en la cita, si está
 * en ella; si no, en su referencia; y si no, en el nombre del término): si se señalaran todas en todos, no destacaría nada.
 */
export function lasQueFaltan(palabras: ReadonlySet<string>, ...textos: string[]): ReadonlySet<string> {
  const estan = new Set(textos.flatMap((texto) => dondeEstan(texto, palabras).map(([desde, hasta]) => plegar(texto.slice(desde, hasta)))))
  return new Set([...palabras].filter((p) => !estan.has(p)))
}

function grupoResultados<T>(clave: string, titulo: string, g: Grupo<T>, filas: HTMLElement[]): Hijo {
  if (g.total === 0) return ''
  return h(
    'section',
    { class: 'grupo-resultados', 'data-grupo': clave },
    h('h2', null, `${titulo} (${g.total})`),
    h('ul', { class: 'lista-resultados' }, filas),
    g.total > g.elementos.length
      ? h('p', { class: 'ayuda' }, `Y ${g.total - g.elementos.length} más: añade otra palabra para afinar la búsqueda.`)
      : '',
  )
}

/** Un término encontrado: como en la lista del Glosario. Si es por otra grafía suya, se dice cuál. */
function terminoHallado(repo: Repositorio, t: Termino, palabras: ReadonlySet<string>): HTMLElement {
  const grafias = dondeEstan(t.nombre, palabras).length ? [] : t.variantes.filter((v) => dondeEstan(v, palabras).length)
  return h(
    'li',
    null,
    enlaceTermino({
      href: enlace({ vista: 'termino', slug: slugDe(t, repo) }),
      nombre: conLoHallado(t.nombre, palabras),
      cuenta: cuentaDe(t, repo),
      ...(grafias.length ? { detalle: ['también: ', conLoHallado(grafias.join(', '), palabras)] } : {}),
    }),
  )
}

function resultados(repo: Repositorio, r: ResultadosBusqueda): Hijo[] {
  const f = repo.fuentes
  const ind = indice(repo)
  const nombres = (terminos: readonly Termino[]) => terminos.map((t) => t.nombre).join(', ')
  const palabrasDe = (id: Id): ReadonlySet<string> => r.palabras.get(id) ?? new Set()
  const nombre = (texto: string, palabras: ReadonlySet<string>) => h('span', { class: 'resultado-termino' }, conLoHallado(texto, palabras))

  const autorHallado = (a: Autor) =>
    h(
      'li',
      { class: 'resultado-autor' },
      h(
        'a',
        { href: enlace({ vista: 'autor', id: a.id }) },
        nombre(a.nombre, palabrasDe(a.id)),
        a.tipos.length ? h('span', { class: 'resultado-referencia' }, a.tipos.join(', ')) : '',
      ),
    )

  /** Las de un término, con su nombre encima de la primera. */
  const definicionesHalladas = ({ terminos, definiciones: suyas }: DeUnTermino) => {
    const suNombre = nombres(terminos)
    const todas = new Set(suyas.flatMap((d) => [...palabrasDe(d.id)]))
    const enElNombre = lasQueFaltan(todas, ...suyas.flatMap((d) => [d.cita, referenciaBreve(d, f)]))
    return suyas.map((d, n) => {
      const t = elQueSeBuscaba(terminos, palabrasDe(d.id))
      return h(
        'li',
        { class: 'resultado-definicion' },
        h(
          'a',
          // Lleva a la ficha de su término, y en ella a esta definición.
          { href: enlace(t ? { vista: 'termino', slug: slugDe(t, repo), definicion: d.id } : { vista: 'inicio' }) },
          // En las demás no se ve, pero se oye: quien va de enlace en enlace sabe de qué término es cada una.
          n === 0 ? nombre(suNombre, enElNombre) : h('span', { class: 'visualmente-oculto' }, `${suNombre}: `),
          h('span', { class: 'resultado-cita' }, citaVisible(d.cita, palabrasDe(d.id))),
          h('span', { class: 'resultado-referencia' }, '— ', conLoHallado(referenciaBreve(d, f), lasQueFaltan(palabrasDe(d.id), d.cita))),
        ),
      )
    })
  }

  const borradorHallado = (d: Definicion) => {
    const terminos = terminosDeDefinicion(d.id, repo)
    const palabras = palabrasDe(d.id)
    // De uno solo se dice también cómo va, si no tiene ninguna documentada.
    const [t] = terminos.length === 1 ? terminos : []
    return h(
      'li',
      { class: 'resultado-borrador' },
      h(
        'a',
        { href: enlace(paraEditar(d.id, elQueSeBuscaba(terminos, palabras)?.id, repo)) },
        h('span', { class: 'etiqueta pendiente' }, 'Borrador'),
        ' ',
        nombre(nombres(terminos), lasQueFaltan(palabras, d.cita)),
        t && !ind.documentadasPor.has(t.id) ? [' ', h('span', { class: 'etiqueta sin-documentar' }, textoDefiniciones(cuentaDe(t, repo)))] : '',
        h('span', { class: 'resultado-cita' }, d.cita ? citaVisible(d.cita, palabras) : '(sin cita)'),
      ),
    )
  }

  return [
    grupoResultados('terminos', 'Términos', r.terminos, r.terminos.elementos.map((t) => terminoHallado(repo, t, palabrasDe(t.id)))),
    grupoResultados('autores', 'Autores y organizaciones', r.autores, r.autores.elementos.map(autorHallado)),
    grupoResultados('definiciones', 'Definiciones', r.definiciones, porTermino(r.definiciones.elementos, (id) => terminosDeDefinicion(id, repo)).flatMap(definicionesHalladas)),
    grupoResultados('borradores', 'Borradores', r.borradores, r.borradores.elementos.map(borradorHallado)),
  ]
}

/** No está en el glosario: se puede añadir, con lo buscado ya puesto como nombre. */
const paraAnadirlo = (nombre: string): HTMLElement =>
  h(
    'div',
    { class: 'caja vacio' },
    h('p', null, 'Puedes añadirlo, con su primera definición.'),
    h('a', { class: 'boton primario', href: enlace({ vista: 'nueva', nombre }) }, icono('suma', true), 'Añadir este término'),
  )

export function buscadorDelGlosario(ctx: Contexto, op: OpcionesBuscador): BuscadorGlosario {
  const { repo } = ctx
  const idEstado = idUnico('estado-busqueda')
  const entrada = h('input', {
    type: 'search',
    class: 'entrada-busqueda',
    value: consultaGuardada(ctx.guardado) ?? (op.vacio ? '' : ultimas[op.en]),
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
    const r = consulta.length >= MINIMO ? buscar(repo, consulta, LIMITE) : null
    // Los resultados van delante de la lista. Se avisa cuando no están (aún, o ya), para que quien quiera anotar por dónde
    // va la lista, o volver a ponerla ahí, no tenga que descontar lo que ocupan.
    if (r) op.alBuscar?.(true, r.total === 0)
    zonaResultados.hidden = !r
    if (!r) {
      vaciarYPoner(zonaResultados)
      estado.textContent = consulta.length > 0 ? `Escribe al menos ${MINIMO} letras para buscar.` : ''
      op.alBuscar?.(false, false)
      return
    }
    vaciarYPoner(zonaResultados, r.total === 0 ? paraAnadirlo(consulta) : resultados(repo, r))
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
    poner: (guardado) => {
      const consulta = consultaGuardada(guardado)
      if (consulta === null || consulta === entrada.value) return
      window.clearTimeout(espera)
      entrada.value = consulta
      pintarBusqueda()
    },
    refrescar: () => {
      window.clearTimeout(espera)
      pintarBusqueda()
      prepararBuscador(repo)
    },
    destruir: () => window.clearTimeout(espera),
  }
}
