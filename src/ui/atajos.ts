/**
 * El atajo «/»: lleva al buscador de mi glosario; en Inicio y en Glosario, al suyo, y desde otra pantalla, al de Glosario.
 *
 * Se puede apagar en Ajustes: es una tecla suelta, y a quien dicta o maneja la app con otros programas le puede saltar sin
 * querer. (Ctrl o Cmd + Intro, que guarda un formulario, es cosa del formulario.)
 */
import { eleccion } from './en-este-aparato'
import { ir } from './navegacion'

export const atajoBuscar = eleccion('glosario-espiritual:atajo-buscar', ['encendido', 'apagado'])

/** Donde se escribe: ahí, «/» es una letra más. En una casilla o en un botón, no. */
const PARA_ESCRIBIR = 'textarea, select, [contenteditable], input:not([type="checkbox"], [type="radio"], [type="file"])'

/** El de la pantalla de ahora, si tiene y se ve. */
const buscador = (): HTMLInputElement | undefined =>
  [...document.querySelectorAll<HTMLInputElement>('#contenido .entrada-busqueda')].find((el) => el.getClientRects().length > 0)

/** `aMedias`: si en la pantalla hay algo sin guardar; no se sale de ella por una tecla. */
export function montarAtajos({ aMedias }: { aMedias: () => boolean }): void {
  window.addEventListener('keydown', (ev) => {
    // Con Mayúsculas sí vale: en un teclado español, «/» está en la tecla del 7.
    if (ev.key !== '/' || ev.ctrlKey || ev.altKey || ev.metaKey || ev.repeat || ev.isComposing || ev.defaultPrevented) return
    if (ev.target instanceof Element && ev.target.closest(PARA_ESCRIBIR)) return
    if (document.querySelector('dialog[open]') || atajoBuscar.valor() === 'apagado' || aMedias()) return
    // Si no, la propia «/» acabaría escrita en el buscador.
    ev.preventDefault()
    if (!buscador()) ir({ vista: 'glosario' })
    // Lo que hubiera escrito, seleccionado: al escribir se cambia, y con las flechas se sigue con ello.
    buscador()?.focus()
    buscador()?.select()
  })
}
