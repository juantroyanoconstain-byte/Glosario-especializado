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
    if (enfocado.matches(':focus-visible')) tira.scrollLeft += hastaElCentro(tira, [...tira.children].find((p) => p.contains(enfocado)) ?? enfocado)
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
