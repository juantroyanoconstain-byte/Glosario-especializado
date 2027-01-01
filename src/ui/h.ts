/**
 * Ayuda mínima para crear elementos del DOM.
 * Todo el texto se inserta como texto (nodos de texto / textContent): NUNCA con innerHTML,
 * así una cita con «<b>&</b>» se ve tal cual y no se interpreta como código.
 */

export type Hijo = Node | string | number | null | undefined | false | Hijo[]

type Manejador = (ev: Event) => void

export type Atributos = Record<string, string | number | boolean | null | undefined | Manejador>

const PROPIEDADES = new Set(['value', 'checked', 'selected', 'disabled', 'hidden', 'indeterminate', 'open'])

export function agregarHijos(padre: Node, hijos: Hijo[]): void {
  for (const hijo of hijos) {
    if (hijo === null || hijo === undefined || hijo === false) continue
    if (Array.isArray(hijo)) agregarHijos(padre, hijo)
    else if (hijo instanceof Node) padre.appendChild(hijo)
    else padre.appendChild(document.createTextNode(String(hijo)))
  }
}

export function h<K extends keyof HTMLElementTagNameMap>(
  etiqueta: K,
  atributos?: Atributos | null,
  ...hijos: Hijo[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(etiqueta)
  if (atributos) {
    for (const [nombre, valor] of Object.entries(atributos)) {
      if (valor === null || valor === undefined || valor === false) continue
      if (nombre.startsWith('on') && typeof valor === 'function') {
        el.addEventListener(nombre.slice(2), valor as EventListener)
      } else if (nombre === 'class') {
        el.className = String(valor)
      } else if (PROPIEDADES.has(nombre)) {
        ;(el as unknown as Record<string, unknown>)[nombre] = valor
      } else if (nombre === 'style') {
        throw new Error('No se usan estilos en línea (la política de seguridad los bloquea): usa clases.')
      } else {
        el.setAttribute(nombre, valor === true ? '' : String(valor))
      }
    }
  }
  agregarHijos(el, hijos)
  return el
}

/** Sustituye el contenido de un elemento. */
export function vaciarYPoner(el: Element, ...hijos: Hijo[]): void {
  el.replaceChildren()
  agregarHijos(el, hijos)
}

/** Con la pantalla ya pintada: después del siguiente dibujo del navegador (con la página oculta, cuando se vea). */
export function despuesDePintar(fn: () => void): void {
  window.requestAnimationFrame(() => window.setTimeout(fn, 0))
}

let contadorIds = 0
/** Identificador único para enlazar etiquetas, ayudas y errores con sus campos. */
export function idUnico(prefijo = 'c'): string {
  contadorIds++
  return `${prefijo}-${contadorIds}`
}
