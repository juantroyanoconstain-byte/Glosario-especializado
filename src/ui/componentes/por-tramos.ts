import { h, idUnico } from '../h'

export interface OpcionesTramos<T> {
  /** Todo lo que hay que enseñar, en su orden. */
  datos: readonly T[]
  /**
   * Pinta un elemento, normalmente su `<li>`. Si lo que devuelve ya está puesto en algún sitio (p. ej., en el grupo de su
   * letra, que `pintar` va añadiendo a la lista), se queda ahí; si no, va al final de la lista.
   */
  pintar: (dato: T, indice: number) => HTMLElement
  /** Dónde van. Si no se dice, en una `<ul class="lista">`. */
  lista?: HTMLElement
  /** Cuántos se pintan cada vez. */
  tramo?: number
  /** El índice hasta el que se pinta ya, si se vuelve a un sitio de la lista (ver `pintarHasta`). */
  hasta?: number
}

export interface ListaPorTramos<T = unknown> {
  /** La lista con su botón, para poner en la pantalla. */
  el: HTMLElement
  /** Cuántos hay pintados. Para volver al mismo sitio, se guarda al salir de la pantalla. */
  readonly pintados: number
  /** Pinta de golpe hasta el elemento de ese índice (y no menos de lo que ya hay) y lo devuelve, si existe. */
  pintarHasta(indice: number): HTMLElement | null
  /**
   * Lo que hay que enseñar es otro (cambiaron los datos): vuelve a pedirle a `pintar` los del principio, hasta el índice
   * `hasta`, sin sacar la lista de la página. Es para las listas en las que `pintar` pone cada uno en su sitio: puede
   * devolver los que ya estaban, y quitar los que sobren es cosa de quien los puso.
   */
  cambiarDatos(datos: readonly T[], hasta?: number): void
  /** Al salir de la pantalla: deja de mirar cuándo se llega abajo, o si se va a imprimir. */
  destruir(): void
}

/** Cuántos caben de sobra en la pantalla más alta: el primer tramo la llena y no se nota que falta el resto. */
export const TRAMO = 80

/** Cuánto antes de llegar abajo se pinta el tramo siguiente: casi una pantalla. */
const AL_ACERCARSE = '0px 0px 80% 0px'

/** Hasta dónde se pinta: un tramo más de lo que hay o, si se pide un índice más lejano, hasta el final del suyo. */
export function finDeTramo(op: { total: number; pintados: number; tramo: number; hasta?: number }): number {
  const pedidos = Math.min(op.hasta ?? -1, op.total - 1) + 1
  const fin = pedidos > op.pintados ? Math.ceil(pedidos / op.tramo) * op.tramo : op.pintados + op.tramo
  return Math.min(op.total, fin)
}

/**
 * Cuántos había pintados al salir de una pantalla con una lista larga: los que su Vista.estado() dio en `pintados`. Para
 * que al volver salgan de golpe, `hasta: (pintadosDe(guardado) ?? 0) - 1`.
 */
export function pintadosDe(guardado: unknown): number | undefined {
  if (typeof guardado !== 'object' || guardado === null || !('pintados' in guardado)) return undefined
  const { pintados } = guardado
  return typeof pintados === 'number' && Number.isInteger(pintados) && pintados > 0 ? pintados : undefined
}

const ENFOCABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]'

/** Lleva el foco a lo primero que se puede tocar de un elemento o, si no hay nada, a él mismo. */
function enfocar(el: HTMLElement): void {
  const destino = el.matches(ENFOCABLE) ? el : el.querySelector<HTMLElement>(ENFOCABLE)
  if (!destino) el.tabIndex = -1
  // Ya está a la vista (sale donde estaba el botón): la página no tiene que moverse.
  ;(destino ?? el).focus({ preventScroll: true })
}

/**
 * Una lista larga que se pinta por tramos: con miles de términos, ponerlos todos de una vez tarda y atasca el teléfono.
 *
 * El tramo siguiente se pinta solo un poco antes de llegar abajo. El botón «Mostrar más» hace lo mismo y funciona
 * siempre: con el teclado, con un lector de pantalla o si el navegador no sabe avisar de que se ha llegado abajo.
 *
 * El foco no se pierde: si se pulsa el botón, pasa al primero de los nuevos (que sale en su sitio); si se llega bajando,
 * no se mueve de donde está. Y con el foco en el botón no se pinta nada solo: los nuevos saldrían antes de él y quien va
 * con el teclado se los saltaría.
 */
export function porTramos<T>(op: OpcionesTramos<T>): ListaPorTramos<T> {
  let { datos } = op
  const tramo = Math.max(1, op.tramo ?? TRAMO)
  const lista = op.lista ?? h('ul', { class: 'lista' })
  const elementos: HTMLElement[] = []

  const idCuenta = idUnico('tramos')
  const cuenta = h('span', { class: 'muda', id: idCuenta })
  const boton = h('button', { type: 'button', class: 'boton llano', 'aria-describedby': idCuenta }, 'Mostrar más')
  const pie = h('div', { class: 'mostrar-mas' }, cuenta, boton)

  const pintarSiguientes = (hasta?: number): void => {
    const total = datos.length
    const fin = finDeTramo({ total, pintados: elementos.length, tramo, ...(hasta === undefined ? {} : { hasta }) })
    // De una sola vez: el navegador coloca la página una vez, no una por elemento.
    const nuevos = document.createDocumentFragment()
    for (let i = elementos.length; i < fin; i++) {
      const el = op.pintar(datos[i] as T, i)
      if (!el.parentNode) nuevos.appendChild(el)
      elementos.push(el)
    }
    lista.appendChild(nuevos)
    cuenta.textContent = `Se ven ${elementos.length.toLocaleString('es')} de ${total.toLocaleString('es')}`
    if (elementos.length >= total) {
      vigia?.disconnect()
      pie.remove()
    }
  }

  // Avisa cuando falta poco (menos de una pantalla) para llegar al botón.
  const vigia =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(
          (entradas) => {
            if (!entradas.some((e) => e.isIntersecting) || document.activeElement === boton) return
            pintarSiguientes()
            vigilar()
          },
          // El segundo es para una lista que se desplaza por su cuenta, como la de al lado de la ficha en un computador.
          { rootMargin: AL_ACERCARSE, scrollMargin: AL_ACERCARSE },
        )
      : null
  /** Al salir de la pantalla con el foco en el botón, Chrome avisa de que lo pierde: ya no hay que volver a mirar. */
  let fuera = false
  /** Solo avisa cuando algo cambia: si tras pintar un tramo el botón sigue cerca, hay que volver a preguntar. */
  const vigilar = (): void => {
    vigia?.unobserve(pie)
    if (!fuera && elementos.length < datos.length) vigia?.observe(pie)
  }
  /** Al imprimir, o al guardar la página en un PDF, sale lo que haya pintado: se pinta todo. */
  const alImprimir = (): void => {
    if (elementos.length < datos.length) pintarSiguientes(datos.length - 1)
  }
  if (typeof window !== 'undefined') window.addEventListener('beforeprint', alImprimir)
  const destruir = (): void => {
    fuera = true
    vigia?.disconnect()
    if (typeof window !== 'undefined') window.removeEventListener('beforeprint', alImprimir)
  }

  boton.addEventListener('click', () => {
    const desde = elementos.length
    pintarSiguientes()
    const primero = elementos[desde]
    if (primero) enfocar(primero)
    vigilar()
  })
  boton.addEventListener('blur', vigilar)

  const el = h('div', { class: 'por-tramos' }, lista, pie)
  pintarSiguientes(op.hasta)
  vigilar()

  return {
    el,
    get pintados() {
      return elementos.length
    },
    pintarHasta(indice) {
      if (indice >= elementos.length && elementos.length < datos.length) {
        pintarSiguientes(indice)
        vigilar()
      }
      return elementos[indice] ?? null
    },
    cambiarDatos(otros, hasta) {
      datos = otros
      elementos.length = 0
      if (!pie.parentNode) el.appendChild(pie)
      pintarSiguientes(hasta)
      vigilar()
    },
    destruir,
  }
}
