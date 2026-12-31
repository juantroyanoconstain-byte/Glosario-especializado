/**
 * Las señas de un elemento: para dar con él después de volver a pintar la pantalla y devolverle el foco, o dejarlo a la
 * altura a la que estaba.
 *
 * Se le reconoce por lo que es (adónde lleva, cómo se llama, qué dice, en qué tarjeta está y qué lugar ocupa entre los
 * iguales), no por su identificador: los de idUnico (h.ts) cambian cada vez que se pinta.
 */
export interface Senas {
  /**
   * Por dónde se empieza a buscar: qué es (A, BUTTON…), con los atributos que dicen cuál. Así es el navegador quien da con
   * él entre miles de renglones, sin leerlos aquí uno a uno: con un glosario grande, abrir una ficha se notaba.
   */
  selector: string
  /** Adónde lleva, su nombre y sus datos (data-…). Con esto basta para saber cuál es, aunque ahora diga otra cosa. */
  propias: string
  texto: string
  /**
   * Los datos de la tarjeta, el grupo o el campo en el que está. El «Borrar» de otra definición dice lo mismo, pero no es
   * el mismo: si se tomara por él, el foco pasaría a algo que borra lo que no se quería.
   */
  dentro: string
  /** Su lugar entre los que tienen esas mismas señas. */
  orden: number
}

const LARGO = 100

/** Los atributos que dicen cuál es. Los nombres que pone idUnico («radio-12») no: son de cada pintado. */
const queDicenCual = (el: Element, soloDatos: boolean): Attr[] =>
  [...el.attributes].filter(
    ({ name, value }) => value !== '' && (name.startsWith('data-') || (!soloDatos && (name === 'href' || (name === 'name' && !/-\d+$/.test(value))))),
  )

function propias(el: Element, soloDatos = false): string {
  return queDicenCual(el, soloDatos)
    .map(({ name, value }) => `${name}=${value}`)
    .sort()
    .join('\n')
}

/** Lo mismo, como se lo pregunta al navegador: `A[href="#/termino/palabra"]`. */
const selectorDe = (el: Element): string =>
  el.tagName + queDicenCual(el, false).map(({ name, value }) => `[${CSS.escape(name)}="${CSS.escape(value)}"]`).join('')

function texto(el: Element): string {
  const esCampo = el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement
  const dice = el.getAttribute('aria-label') ?? (esCampo ? el.labels?.[0]?.textContent : el.textContent) ?? ''
  return dice.replace(/\s+/g, ' ').trim().slice(0, LARGO)
}

function dentro(el: Element, raiz: Element): string {
  for (let p = el.parentElement; p && p !== raiz; p = p.parentElement) {
    const datos = propias(p, true)
    if (datos) return datos
  }
  return ''
}

const coincide = (el: Element, s: Senas, raiz: Element, conTexto = true): boolean =>
  propias(el) === s.propias && (!conTexto || texto(el) === s.texto) && dentro(el, raiz) === s.dentro

export function senasDe(el: HTMLElement, raiz: HTMLElement): Senas {
  const s: Senas = { selector: selectorDe(el), propias: propias(el), texto: texto(el), dentro: dentro(el, raiz), orden: 0 }
  for (const otro of raiz.querySelectorAll(s.selector)) {
    if (otro === el) break
    if (coincide(otro, s, raiz)) s.orden++
  }
  return s
}

/** El elemento de `raiz` con esas señas o, si ya no hay ninguno, null: nunca uno que solo se le parezca. */
export function buscarPorSenas(s: Senas, raiz: HTMLElement): HTMLElement | null {
  const todos = [...raiz.querySelectorAll<HTMLElement>(s.selector)]
  let iguales = todos.filter((el) => coincide(el, s, raiz))
  if (iguales.length === 0 && s.propias) iguales = todos.filter((el) => coincide(el, s, raiz, false))
  return iguales[Math.min(s.orden, iguales.length - 1)] ?? null
}

/** Qué hay desplegado y qué no, para que siga igual al volver a pintar. */
export type Desplegados = ReadonlyMap<string, boolean>

function* desplegables(raiz: HTMLElement): Generator<[string, HTMLDetailsElement]> {
  const veces = new Map<string, number>()
  for (const d of raiz.querySelectorAll('details')) {
    const clave = [d.className, propias(d), dentro(d, raiz)].join('\n')
    const orden = veces.get(clave) ?? 0
    veces.set(clave, orden + 1)
    yield [`${clave}\n${orden}`, d]
  }
}

export function desplegados(raiz: HTMLElement): Desplegados {
  return new Map([...desplegables(raiz)].map(([clave, d]) => [clave, d.open]))
}

/** Deja cada cosa desplegada o no, como en `antes`. Lo que entonces no estaba, se queda como salga. */
export function desplegar(raiz: HTMLElement, antes: Desplegados): void {
  for (const [clave, d] of desplegables(raiz)) d.open = antes.get(clave) ?? d.open
}
