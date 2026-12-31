import { h } from '../h'

/** La pastilla elegida, como se marca en todas: con un botón o con un enlace. */
const ELEGIDA = '[aria-pressed="true"], [aria-current]:not([aria-current="false"])'

/** Lo que hay que deslizar la fila para que esa pastilla quede en medio. (Se mueve solo la fila: la página puede estar volviendo a su sitio.) */
function hastaElCentro(tira: HTMLElement, pastilla: Element): number {
  const fila = tira.getBoundingClientRect()
  const caja = pastilla.getBoundingClientRect()
  return (caja.left + caja.right - fila.left - fila.right) / 2
}

/** Si se ve entera, sin deslizar la fila. */
function seVeEntera(tira: HTMLElement, pastilla: Element): boolean {
  const fila = tira.getBoundingClientRect()
  const caja = pastilla.getBoundingClientRect()
  return caja.left >= fila.left && caja.right <= fila.right
}

/** Desliza la fila, si hace falta, hasta que se ve entera. */
export function asomarEnLaFila(tira: HTMLElement, pastilla: Element): void {
  if (!seVeEntera(tira, pastilla)) tira.scrollLeft += hastaElCentro(tira, pastilla)
}

/**
 * En una fila que se desliza, la que recibe el foco con el teclado se ve entera: a Chrome le basta con que asome un trozo.
 * Al pulsarla, no se mueve: se movería debajo del dedo.
 */
export function seguirElFoco(tira: HTMLElement): void {
  tira.addEventListener('focusin', (e) => {
    const enfocado = e.target as Element
    if (enfocado.matches(':focus-visible')) tira.scrollLeft += hastaElCentro(tira, enfocado.closest('.tira > *') ?? enfocado)
  })
}

/**
 * Pone una tira de pastillas (`.tira`) en una sola fila que se desliza hacia un lado, y la devuelve. Para un teléfono:
 * varios renglones de pastillas echarían lo que importa fuera de la pantalla.
 *
 * Deslizarse es cosa del estilo (`.en-fila`). Aquí, que quede a la vista lo que hay que ver: la que recibe el foco con el
 * teclado y, al poner la tira en la página, la elegida (cada vez que se pinta la pantalla, la fila empieza por el principio).
 */
export function enFila(tira: HTMLElement): HTMLElement {
  tira.classList.add('en-fila')
  seguirElFoco(tira)
  // Aún no está en la página: esto avisa en cuanto tiene sitio en ella, antes de que se vea.
  const alPonerla = new ResizeObserver(() => {
    alPonerla.disconnect()
    const elegida = tira.querySelector(ELEGIDA)
    if (elegida) tira.scrollLeft += hastaElCentro(tira, elegida)
  })
  alPonerla.observe(tira)
  return tira
}

/**
 * Para llamarla al elegir otra pastilla (ya levantado el dedo). Si se pulsó una que solo asomaba por el borde, la fila se
 * desliza hasta que se lee entera: dice qué se está viendo. Si ya se veía, no se mueve.
 */
export function asomarElegida(tira: HTMLElement): void {
  const elegida = tira.querySelector(ELEGIDA)
  if (!elegida || seVeEntera(tira, elegida)) return
  const sinPrisa = window.matchMedia('(prefers-reduced-motion: no-preference)').matches
  tira.scrollBy({ left: hastaElCentro(tira, elegida), behavior: sinPrisa ? 'smooth' : 'instant' })
}

/** Cuántos renglones se ven de una tira que salta de línea, mientras no se pidan todos. */
const RENGLONES = 2

/** Los renglones que ocupan unas cajas de esos anchos, una detrás de otra. */
export function renglonesDe(anchos: readonly number[], hueco: number, caben: number): number {
  let renglones = 0
  let llevaba = Number.POSITIVE_INFINITY
  for (const ancho of anchos) {
    // Medio punto de margen: los anchos salen redondeados.
    if (llevaba + hueco + ancho > caben + 0.5) {
      renglones++
      llevaba = ancho
    } else {
      llevaba += hueco + ancho
    }
  }
  return renglones
}

export interface TiraPlegada {
  /** Si se han pedido todas. */
  readonly entera: boolean
  /** Vuelve a mirar cuáles caben: para llamarla al elegir otra. */
  ajustar(): void
}

/**
 * Pliega una tira que salta de renglón (enFila, en un computador): con veinte autores ocuparía diez y echaría la cita fuera
 * de la pantalla. Se ven las que caben en dos y, detrás, «y 12 más», que las enseña todas. La elegida se ve siempre.
 *
 * `regla` es algo de su mismo ancho: mirar el de la propia tira no vale, porque al plegarla cambia de alto y habría que
 * volver a mirar. `entera`: si ya se habían pedido todas (al volver a la pantalla).
 */
export function plegarTira(tira: HTMLElement, regla: HTMLElement, entera: boolean): TiraPlegada {
  const boton = h('button', { type: 'button', class: 'boton llano' })
  const resto = h('li', null, boton)
  const todas = [...tira.children] as HTMLElement[]

  const ajustar = () => {
    for (const t of todas) t.hidden = false
    tira.append(resto)
    boton.textContent = entera ? 'Ver menos' : `y ${todas.length} más`
    boton.setAttribute('aria-expanded', String(entera))
    const { flexWrap, columnGap } = getComputedStyle(tira)
    const ancho = (el: HTMLElement) => el.getBoundingClientRect().width
    const anchos = todas.map(ancho)
    const renglones = (cuales: number[]) => renglonesDe(cuales, parseFloat(columnGap) || 0, ancho(tira))
    if (flexWrap === 'nowrap' || renglones(anchos) <= RENGLONES) {
      resto.remove()
      return
    }
    if (entera) return
    const elegida = todas.findIndex((t) => t.querySelector(ELEGIDA))
    let hasta = todas.length - 1
    const caben = () => renglones([...anchos.slice(0, hasta), ...(elegida >= hasta ? [anchos[elegida]!] : []), ancho(resto)]) <= RENGLONES
    while (hasta > 1 && !caben()) hasta--
    todas.forEach((t, i) => (t.hidden = i >= hasta && i !== elegida))
    boton.textContent = `y ${todas.filter((t) => t.hidden).length} más`
  }

  boton.addEventListener('click', () => {
    const primeraNueva = todas.find((t) => t.hidden)
    entera = !entera
    ajustar()
    // Se sigue por la primera que no se veía. Al plegar, el botón sube: que siga a la vista, con el foco.
    if (primeraNueva) primeraNueva.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true })
    else {
      boton.focus({ preventScroll: true })
      boton.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
  })
  // Avisa al ponerla en la página y cuando cambia el ancho; y otra vez cuando llegan las letras, que lo cambian todo.
  new ResizeObserver(ajustar).observe(regla)
  void document.fonts?.ready.then(() => tira.isConnected && ajustar())

  return {
    get entera() {
      return entera
    },
    ajustar,
  }
}
