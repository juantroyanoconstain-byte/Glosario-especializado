/**
 * Los términos de la A a la Z: cada letra con los suyos y, en cada uno, sus dos datos. Es la lista del Glosario y, en un
 * computador, también la que va al lado de la ficha: la misma, que no se vuelve a hacer al pasar de una ficha a otra.
 *
 * Se pinta por tramos (ver por-tramos.ts) y, cuando cambian los datos, solo se toca lo que ha cambiado: con miles de
 * términos, hacerla entera a cada cambio da un tirón, y se perdería por dónde se iba.
 */
import { datosDeTermino, type CuentaDefiniciones } from '../../dominio/datos-termino'
import { letraIndice } from '../../dominio/normalizar'
import type { Id, Termino } from '../../dominio/tipos'
import { h, type Hijo } from '../h'
import { figura, icono, type Figura } from '../svg'
import { porTramos } from './por-tramos'

export interface TerminoEnLista {
  termino: Termino
  /** «#», si no empieza por una letra. */
  letra: string
}

/** Los términos, que llegan ya en orden, juntos por letras. Los que no empiezan por una letra («#»), al final. */
export function porLetras(terminos: readonly Termino[]): TerminoEnLista[] {
  const grupos = new Map<string, TerminoEnLista[]>()
  for (const termino of terminos) {
    const letra = letraIndice(termino.nombre)
    const g = grupos.get(letra)
    if (g) g.push({ termino, letra })
    else grupos.set(letra, [{ termino, letra }])
  }
  const otros = grupos.get('#') ?? []
  grupos.delete('#')
  return [...[...grupos.values()].flat(), ...otros]
}

/** Cómo va un término en definiciones: ninguna, solo borradores o alguna documentada. */
export function figuraDefiniciones({ documentadas, borradores }: CuentaDefiniciones): Figura {
  if (documentadas > 0) return 'llena'
  return borradores > 0 ? 'media' : 'nada'
}

/** El nombre de una letra, en su rótulo. */
export const nombreLetra = (letra: string): string => (letra === '#' ? 'Otros' : letra)

/** El renglón de un término: su nombre y, debajo, sus dos datos. `nombre` puede llevar algo señalado. */
export function enlaceTermino(op: { href: string; nombre: Hijo; cuenta: CuentaDefiniciones; detalle?: Hijo }): HTMLAnchorElement {
  const dato = (cual: Figura, texto: string) => h('span', { class: cual === 'nada' ? null : 'si' }, figura(cual), h('span', null, texto))
  const datos = datosDeTermino(op.cuenta)
  return h(
    'a',
    { class: 'termino', href: op.href },
    h('span', { class: 'termino-nombre' }, h('span', null, op.nombre), op.detalle ? h('small', null, op.detalle) : ''),
    h('span', { class: 'datos' }, dato(figuraDefiniciones(op.cuenta), datos.definiciones), dato('nada', datos.lugares)),
    icono('der', true),
  )
}

export interface OpcionesLista {
  /** La dirección de su ficha. */
  enlace: (t: Termino) => string
  cuenta: (t: Termino) => CuentaDefiniciones
  /** Hasta qué índice se pinta ya, si se vuelve a la lista. */
  hasta?: number
}

/**
 * Por dónde va la lista: qué término es el primero que se ve entero, y no cuántos puntos se ha bajado. Así vale también
 * si entretanto cambia el ancho de la ventana, el tamaño de la letra o lo que hay antes.
 */
export interface SitioEnLista {
  /** Al recargar no se sabe: en el historial solo van números (ver navegacion.ts). */
  id: Id | null
  /** Qué lugar ocupa en la lista: para cuando no se sabe cuál era, o ya no está. */
  lugar: number
  /** Cuántos puntos por debajo de donde empieza a verse la lista. */
  aCuanto: number
}

export interface ListaTerminos {
  el: HTMLElement
  /** Cuántos hay pintados, para volver al mismo sitio. */
  readonly pintados: number
  /** Las letras que hay, en su orden. */
  readonly letras: string[]
  /** Han cambiado los términos, o cuáles se enseñan. */
  cambiar(terminos: readonly Termino[]): void
  /** Señala el término que se está viendo al lado (null, ninguno). */
  elegir(id: Id | null): void
  /** Su renglón, pintándolo si hace falta. Null, si no está en la lista. */
  fila(id: Id): HTMLElement | null
  /** Pinta de golpe hasta ese lugar de la lista. */
  pintarHasta(indice: number): void
  /** El rótulo de esa letra, pintándola si hace falta. Puede recibir el foco. */
  titulo(letra: string): HTMLElement | null
  /** Por qué letra se va, si la lista se ve desde esa altura de la ventana. */
  letraEn(altura: number): string | undefined
  /** Por dónde se va, si la lista se ve desde esa altura de la ventana. */
  sitioEn(altura: number): SitioEnLista
  /** El renglón de ese sitio, pintándolo si hace falta. */
  filaDe(sitio: SitioEnLista): HTMLElement | null
  destruir(): void
}

/** Con más, el navegador deja sin colocar los que quedan lejos de la pantalla (ver `.larga`, en pantallas/glosario.css). */
const MUCHOS = 300

interface Fila {
  li: HTMLElement
  enlace: HTMLAnchorElement
  /** Lo que dice: si no cambia, no se toca. */
  dice: string
}

interface Grupo {
  el: HTMLElement
  ul: HTMLElement
}

export function listaTerminos(terminos: readonly Termino[], op: OpcionesLista): ListaTerminos {
  let todos = porLetras(terminos)
  const lista = h('div', { class: 'indice-az' })
  const medir = () => lista.classList.toggle('larga', todos.length > MUCHOS)
  medir()
  const filas = new Map<Id, Fila>()
  const grupos = new Map<string, Grupo>()
  let elegido: Id | null = null

  const senalar = (fila: Fila, si: boolean) => {
    fila.enlace.classList.toggle('elegido', si)
    if (si) fila.enlace.setAttribute('aria-current', 'true')
    else fila.enlace.removeAttribute('aria-current')
  }

  const loQueDice = (t: Termino): string => {
    const { documentadas, borradores, enSuFamilia } = op.cuenta(t)
    return [op.enlace(t), t.nombre, documentadas, borradores, enSuFamilia].join('\n')
  }
  const nuevaFila = (t: Termino): Fila => {
    const enlace = enlaceTermino({ href: op.enlace(t), nombre: t.nombre, cuenta: op.cuenta(t) })
    const fila: Fila = { li: h('li', { 'data-termino': t.id }, enlace), enlace, dice: loQueDice(t) }
    if (t.id === elegido) senalar(fila, true)
    filas.set(t.id, fila)
    return fila
  }

  const grupoDe = (letra: string): Grupo => {
    const hecho = grupos.get(letra)
    if (hecho) return hecho
    const ul = h('ul', { class: 'lista-terminos' })
    const nuevo = { el: h('section', { class: 'grupo-letra', 'data-letra': letra }, h('h2', { tabindex: '-1' }, nombreLetra(letra)), ul), ul }
    grupos.set(letra, nuevo)
    return nuevo
  }

  /** Pone `el` en ese lugar entre los hijos de `padre`. Si ya está en él, no se toca: movido, perdería el foco. */
  const colocar = (padre: HTMLElement, el: HTMLElement, lugar: number) => {
    const ahi = padre.children[lugar] ?? null
    if (ahi !== el) padre.insertBefore(el, ahi)
  }

  /** Por dónde se va colocando: qué letra y cuántos van ya en ella. */
  let letraActual: string | null = null
  let grupo = -1
  let enElGrupo = 0
  const pintar = ({ termino: t, letra }: TerminoEnLista): HTMLElement => {
    const g = grupoDe(letra)
    if (letra !== letraActual) {
      letraActual = letra
      grupo++
      enElGrupo = 0
      colocar(lista, g.el, grupo)
    }
    const { li } = filas.get(t.id) ?? nuevaFila(t)
    colocar(g.ul, li, enElGrupo++)
    return li
  }

  const tramos = porTramos({ datos: todos, pintar, lista, ...(op.hasta === undefined ? {} : { hasta: op.hasta }) })
  const indiceDe = (id: Id) => todos.findIndex(({ termino }) => termino.id === id)

  return {
    el: tramos.el,
    get pintados() {
      return tramos.pintados
    },
    get letras() {
      return [...new Set(todos.map(({ letra }) => letra))]
    },
    cambiar(otros) {
      // Los nuevos se suman a los que ya se veían: el que está a la vista no se queda sin pintar porque lleguen otros antes.
      const hasta = tramos.pintados - 1 + Math.max(0, otros.length - todos.length)
      todos = porLetras(otros)
      medir()
      // Primero se quita lo que sobra o ya no dice lo mismo: así lo que se queda no se mueve de donde está, y conserva el foco.
      const siguen = new Set<Id>()
      const letras = new Set<string>()
      for (const { termino, letra } of todos.slice(0, hasta + 1)) {
        letras.add(letra)
        if (filas.get(termino.id)?.dice === loQueDice(termino)) siguen.add(termino.id)
      }
      for (const [id, { li }] of filas) {
        if (siguen.has(id)) continue
        li.remove()
        filas.delete(id)
      }
      for (const [letra, g] of grupos) {
        if (letras.has(letra)) continue
        g.el.remove()
        grupos.delete(letra)
      }
      letraActual = null
      grupo = -1
      tramos.cambiarDatos(todos, hasta)
    },
    elegir(id) {
      if (id === elegido) return
      const antes = elegido === null ? undefined : filas.get(elegido)
      if (antes) senalar(antes, false)
      elegido = id
      const ahora = id === null ? undefined : filas.get(id)
      if (ahora) senalar(ahora, true)
    },
    fila(id) {
      const i = indiceDe(id)
      return i < 0 ? null : tramos.pintarHasta(i)
    },
    pintarHasta: (i) => void tramos.pintarHasta(i),
    titulo(letra) {
      const i = todos.findIndex((t) => t.letra === letra)
      if (i < 0) return null
      tramos.pintarHasta(i)
      return grupos.get(letra)?.el.querySelector('h2') ?? null
    },
    letraEn(altura) {
      let la: string | undefined
      for (const grupo of lista.querySelectorAll<HTMLElement>('.grupo-letra')) {
        if (la !== undefined && grupo.getBoundingClientRect().top > altura) break
        la = grupo.dataset.letra
      }
      return la
    },
    sitioEn(altura) {
      // Por mitades: con miles de términos, preguntarles a todos dónde están se notaría al bajar.
      const arribaDe = (i: number) => tramos.pintarHasta(i)?.getBoundingClientRect().top ?? altura
      let lugar = 0
      let ultimo = tramos.pintados - 1
      while (lugar < ultimo) {
        const medio = (lugar + ultimo) >> 1
        if (arribaDe(medio) < altura) lugar = medio + 1
        else ultimo = medio
      }
      return { id: todos[lugar]?.termino.id ?? null, lugar, aCuanto: Math.max(0, arribaDe(lugar) - altura) }
    },
    filaDe({ id, lugar }) {
      const suyo = id === null ? -1 : indiceDe(id)
      return tramos.pintarHasta(suyo >= 0 ? suyo : Math.min(lugar, todos.length - 1))
    },
    destruir: tramos.destruir,
  }
}
