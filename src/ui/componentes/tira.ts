/** La pastilla elegida, como se marca en todas: con un botón o con un enlace. */
const ELEGIDA = '[aria-pressed="true"], [aria-current]:not([aria-current="false"])'

/**
 * Pone una tira de pastillas (`.tira`) en una sola fila que se desliza hacia un lado, y la devuelve. Para un teléfono:
 * varios renglones de pastillas echarían lo que importa fuera de la pantalla.
 *
 * Deslizarse es cosa del estilo (`.en-fila`). Aquí, que quede a la vista lo que hay que ver:
 * - la elegida, al poner la tira en la página: cada vez que se pinta la pantalla, la fila empieza por el principio;
 * - la que recibe el foco con el teclado, entera: a Chrome le basta con que asome un trozo. Al pulsarla, no: la fila se
 *   movería debajo del dedo.
 */
export function enFila(tira: HTMLElement): HTMLElement {
  tira.classList.add('en-fila')
  // Se mueve solo la fila, nunca la página, que puede estar volviendo a su sitio.
  const centrar = (pastilla: Element): void => {
    const fila = tira.getBoundingClientRect()
    const caja = pastilla.getBoundingClientRect()
    tira.scrollLeft += (caja.left + caja.right - fila.left - fila.right) / 2
  }
  tira.addEventListener('focusin', (e) => {
    const enfocado = e.target as Element
    if (enfocado.matches(':focus-visible')) centrar(enfocado.closest('.tira > *') ?? enfocado)
  })
  // Aún no está en la página: esto avisa en cuanto tiene sitio en ella, antes de que se vea.
  const alPonerla = new ResizeObserver(() => {
    alPonerla.disconnect()
    const elegida = tira.querySelector(ELEGIDA)
    if (elegida) centrar(elegida)
  })
  alPonerla.observe(tira)
  return tira
}
