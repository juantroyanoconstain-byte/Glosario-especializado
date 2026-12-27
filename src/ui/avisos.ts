import { MENSAJE_CONEXION_PERDIDA, MENSAJE_DATOS_DESAPARECIDOS, MENSAJE_VERSION_NUEVA } from '../datos/errores'
import type { Incidencia } from '../datos/repositorio'
import { h, type Hijo } from './h'

let region: HTMLElement | null = null

/** Zona de mensajes breves («Definición guardada»…), anunciada a los lectores de pantalla. */
export function montarAvisos(contenedor: HTMLElement): void {
  region = h('div', { class: 'avisos', role: 'status', 'aria-live': 'polite' })
  contenedor.appendChild(region)
}

/**
 * Zona de mensajes breves de un diálogo. Mientras hay un diálogo abierto, lo que queda fuera no responde, apenas
 * se ve y no se lee: los mensajes van dentro de él. Se pone (vacía) al abrirlo, para que se anuncie lo que llegue.
 */
export function zonaAvisosDialogo(): HTMLElement {
  return h('div', { class: 'avisos-dialogo', role: 'status', 'aria-live': 'polite' })
}

/**
 * Zona de mensajes breves del aviso de arriba con los datos borrados (ver avisos-fijos.ts): entre los botones de la
 * copia y «Recargar», como en el diálogo que pregunta antes de recargar. Se pone vacía, para que se anuncie lo que
 * llegue (ver avisarEnElAvisoDeArriba).
 */
export function zonaAvisosIncidencia(): HTMLElement {
  return h('div', { class: 'avisos-incidencia', role: 'status', 'aria-live': 'polite' })
}

/** Dónde va un mensaje: dentro del diálogo abierto (el de encima), si lo hay; si no, en la zona de la página. */
function zonaDeAvisos(): HTMLElement | null {
  if (typeof document === 'undefined') return region
  const abiertos = document.querySelectorAll<HTMLDialogElement>('dialog[open]')
  const dialogo = abiertos[abiertos.length - 1]
  if (!dialogo) return region
  let zona = dialogo.querySelector<HTMLElement>('.avisos-dialogo')
  if (!zona) {
    zona = zonaAvisosDialogo()
    dialogo.appendChild(zona)
  }
  return zona
}

/**
 * El error que da cada problema del almacenamiento que obliga a recargar, y lo que basta decir de él dentro de su
 * aviso de arriba, que ya explica el porqué y qué hacer. (Si se perdió la conexión, no se sabe si lo que se
 * intentaba llegó a guardarse: ver #operacionesEnDuda en el repositorio.)
 */
const ERROR_DE_CADA_INCIDENCIA: Record<Incidencia, { mensaje: string; dentro: string }> = {
  'conexion-perdida': { mensaje: MENSAJE_CONEXION_PERDIDA, dentro: 'No se sabe si se llegó a guardar.' },
  'version-nueva': { mensaje: MENSAJE_VERSION_NUEVA, dentro: 'No se guardó.' },
  'datos-desaparecidos': { mensaje: MENSAJE_DATOS_DESAPARECIDOS, dentro: 'No se guardó.' },
}

/**
 * Cómo se dice un error dentro del aviso de arriba: si es justo lo que ese aviso ya explica, solo lo que pasó con lo
 * que se intentaba («No se guardó.»), sin repetir el resto; si es otro, tal cual. El de la conexión perdida, en
 * cualquiera de ellos: no se sabe si se llegó a guardar (también con otro aviso, puede que sí se guardara: ver
 * conReintentos), y lo demás que dice (recargar) ya lo pide el aviso.
 */
export function errorDentroDelAviso(incidencia: Incidencia, texto: string): string {
  const conexion = ERROR_DE_CADA_INCIDENCIA['conexion-perdida']
  if (texto === conexion.mensaje) return conexion.dentro
  const e = ERROR_DE_CADA_INCIDENCIA[incidencia]
  return texto === e.mensaje ? e.dentro : texto
}

/**
 * Si arriba hay un aviso de que no se puede guardar (hay que recargar) y ningún diálogo abierto, un error va dentro
 * de ese aviso, al principio: ese aviso dice qué hacer y tiene sus botones. Abajo, en un teléfono, el error los
 * taparía (y no se va solo). Si el error viene de lo que la persona acaba de hacer (`enfocar`), se lleva allí el
 * foco, y con él la pantalla: casi seguro viene de ahí. Si llega sin más (p. ej., una importación que termina
 * mientras escribe en otra pantalla), el foco se queda donde está, para no quitárselo mientras escribe: el aviso lo
 * anuncia igual (role=alert). Devuelve false si no hay tal aviso.
 */
function avisarDentroDeLaIncidencia(texto: string, enfocar: boolean): boolean {
  if (typeof document === 'undefined' || document.querySelector('dialog[open]')) return false
  const aviso = document.querySelector<HTMLElement>('.aviso-incidencia')
  if (!aviso) return false
  // El aviso dice cuál es (data-incidencia, ver avisos-fijos.ts). Solo se ve el último error.
  const incidencia = aviso.dataset['incidencia'] as Incidencia | undefined
  aviso.querySelector('.error-incidencia')?.remove()
  aviso.prepend(h('div', { class: 'error-incidencia' }, incidencia ? errorDentroDelAviso(incidencia, texto) : texto))
  if (enfocar) enfocarAviso(aviso)
  return true
}

/**
 * Si el aviso de arriba tiene sitio para mensajes (el de los datos borrados) y no hay ningún diálogo abierto, el
 * mensaje va ahí, antes de «Recargar»: abajo, fijo, en un teléfono pequeño taparía los botones de ese aviso (y
 * «Recargar», el siguiente paso). Se queda (solo el último) hasta que se cierran los avisos o se quita el aviso: así
 * los botones no se mueven solos. No se lleva el foco. Devuelve false si no hay tal sitio.
 */
function avisarEnElAvisoDeArriba(texto: string, tipo: TipoAviso): boolean {
  if (typeof document === 'undefined' || document.querySelector('dialog[open]')) return false
  const zona = document.querySelector<HTMLElement>('.aviso-incidencia .avisos-incidencia')
  if (!zona) return false
  zona.replaceChildren(h('p', { class: `mensaje-incidencia mensaje-${tipo}` }, texto))
  return true
}

/**
 * Lleva el foco a un aviso y lo enseña. Si no cabe entero en la pantalla (un teléfono pequeño, letra grande…), desde
 * el principio: lo que pasó y qué hacer van antes que sus botones, que quedan al bajar. (Por sí solo, el navegador lo
 * centraría y se perdería el principio.)
 */
function enfocarAviso(aviso: HTMLElement): void {
  // Lo que queda a la vista entre las barras fijas: la de arriba de la pantalla y, en el teléfono, las de abajo.
  const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(document.documentElement)
  const hueco = window.innerHeight - (parseFloat(scrollPaddingTop) || 0) - (parseFloat(scrollPaddingBottom) || 0)
  if (aviso.offsetHeight <= hueco) {
    aviso.focus()
    return
  }
  aviso.scrollIntoView({ block: 'start' })
  aviso.focus({ preventScroll: true })
}

export type TipoAviso = 'info' | 'exito' | 'error'

/** Lo menos que se ve un mensaje breve que se cierra solo. */
const DURACION_MINIMA = 6000

/** Lo que aún se ve un mensaje después de quitarle el ratón o el foco (para que no desaparezca de golpe). */
const TRAS_LEERLO = 3000

/**
 * Cuánto se ve un mensaje breve que se cierra solo: más cuanto más largo es el texto (unos 12 caracteres por
 * segundo y 3 s más para darse cuenta de que está), y nunca menos de `minimo`.
 */
export function duracionAviso(texto: string, minimo = DURACION_MINIMA): number {
  return Math.max(minimo, 3000 + texto.length * 80)
}

/**
 * Quita el mensaje cuando pasan `ms`, pero la cuenta atrás se para mientras tiene el ratón encima o el foco dentro
 * (se está leyendo o se va a cerrar), y sigue al quitárselos.
 */
function cerrarSolo(aviso: HTMLElement, ms: number): void {
  let restante = ms
  let fin = 0
  let temporizador: number | undefined
  let raton = false
  let foco = false
  const seguir = () => {
    if (raton || foco || temporizador !== undefined) return
    fin = Date.now() + restante
    temporizador = window.setTimeout(() => aviso.remove(), restante)
  }
  const parar = () => {
    if (temporizador === undefined) return
    window.clearTimeout(temporizador)
    temporizador = undefined
    restante = Math.max(fin - Date.now(), TRAS_LEERLO)
  }
  aviso.addEventListener('mouseenter', () => {
    raton = true
    parar()
  })
  aviso.addEventListener('mouseleave', () => {
    raton = false
    seguir()
  })
  aviso.addEventListener('focusin', () => {
    foco = true
    parar()
  })
  aviso.addEventListener('focusout', (ev) => {
    if (ev.relatedTarget instanceof Node && aviso.contains(ev.relatedTarget)) return
    foco = false
    seguir()
  })
  seguir()
}

export interface OpcionesAviso {
  /** Lo menos que se ve un mensaje que se cierra solo (ver duracionAviso). */
  minimo?: number
  /**
   * Si un error va dentro del aviso de arriba, ¿se lleva allí el foco? Sí (lo normal) si viene de lo que la persona
   * acaba de hacer. No si llega sin más (una importación que termina en otra pantalla, un error inesperado…): puede
   * estar escribiendo.
   */
  enfocar?: boolean
  /**
   * Si arriba está el aviso de los datos borrados, ¿va dentro de él (ver avisarEnElAvisoDeArriba)? Para cómo fue la
   * copia de lo que se ve, la que pide ese aviso con sus botones. (Los errores ya van siempre dentro.)
   */
  enElAvisoDeArriba?: boolean
}

/**
 * Muestra un mensaje breve. Los de error no se cierran solos, solo con «×»: dicen algo que hay que leer y quizá
 * hacer. Los demás se cierran solos al cabo de un rato que depende de lo largo que sea el texto (al menos `minimo`).
 * Con un aviso de arriba de que hay que recargar, los errores van dentro de él (ver avisarDentroDeLaIncidencia), y
 * también lo que se pida con `enElAvisoDeArriba`.
 */
export function avisar(
  texto: string,
  tipo: TipoAviso = 'info',
  { minimo = DURACION_MINIMA, enfocar = true, enElAvisoDeArriba = false }: OpcionesAviso = {},
): void {
  if (tipo === 'error' && avisarDentroDeLaIncidencia(texto, enfocar)) return
  if (tipo !== 'error' && enElAvisoDeArriba && avisarEnElAvisoDeArriba(texto, tipo)) return
  const zona = zonaDeAvisos()
  if (!zona) {
    console.log(texto)
    return
  }
  const aviso = h(
    'div',
    { class: `aviso aviso-${tipo}` },
    h('p', null, texto),
    h('button', { type: 'button', class: 'boton-icono', 'aria-label': 'Cerrar aviso', onclick: () => aviso.remove() }, '×'),
  )
  zona.appendChild(aviso)
  // Como máximo dos avisos a la vista: se va el más antiguo, y antes uno que no sea de error.
  while (zona.children.length > 2) {
    const anteriores = [...zona.children].slice(0, -1)
    ;(anteriores.find((a) => !a.classList.contains('aviso-error')) ?? anteriores[0])?.remove()
  }
  if (tipo !== 'error') cerrarSolo(aviso, duracionAviso(texto, minimo))
}

/**
 * Cierra los avisos que haya a la vista (al abrir un formulario, para que no tapen sus botones), y el error y el
 * mensaje que haya dentro del aviso de arriba: eran de algo de antes.
 */
export function cerrarAvisos(): void {
  region?.replaceChildren()
  document.querySelector('.aviso-incidencia .error-incidencia')?.remove()
  document.querySelector('.aviso-incidencia .avisos-incidencia')?.replaceChildren()
}

export interface OpcionesConfirmar {
  titulo: string
  texto?: Hijo
  aceptar: string
  cancelar?: string
  peligro?: boolean
}

/** Pide confirmación con un cuadro de diálogo accesible. */
export function confirmar(op: OpcionesConfirmar): Promise<boolean> {
  return new Promise((resolver) => {
    const dialogo = document.createElement('dialog')
    if (typeof dialogo.showModal !== 'function') {
      resolver(window.confirm(`${op.titulo}\n\n${typeof op.texto === 'string' ? op.texto : ''}`))
      return
    }
    const idTitulo = `dlg-${Date.now()}`
    dialogo.className = 'dialogo'
    dialogo.setAttribute('aria-labelledby', idTitulo)
    const terminar = (valor: boolean) => {
      dialogo.close()
      dialogo.remove()
      resolver(valor)
    }
    const aceptar = h('button', { type: 'button', class: op.peligro ? 'boton peligro' : 'boton primario', onclick: () => terminar(true) }, op.aceptar)
    const cancelar = h('button', { type: 'button', class: 'boton', onclick: () => terminar(false) }, op.cancelar ?? 'Cancelar')
    dialogo.append(
      h('h2', { id: idTitulo }, op.titulo),
      op.texto ? h('div', { class: 'dialogo-texto' }, op.texto) : '',
      zonaAvisosDialogo(),
      h('div', { class: 'acciones' }, aceptar, cancelar),
    )
    dialogo.addEventListener('cancel', (ev) => {
      ev.preventDefault()
      terminar(false)
    })
    document.body.appendChild(dialogo)
    dialogo.showModal()
    // El foco empieza en «Cancelar» cuando la acción es peligrosa (aunque el texto lleve otros botones, como los de
    // hacer una copia).
    ;(op.peligro ? cancelar : aceptar).focus()
  })
}
