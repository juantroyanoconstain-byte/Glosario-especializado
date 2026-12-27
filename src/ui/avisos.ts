import { MENSAJE_CONEXION_PERDIDA, MENSAJE_DATOS_DESAPARECIDOS, MENSAJE_VERSION_NUEVA } from '../datos/errores'
import type { Incidencia } from '../datos/repositorio'
import { h, idUnico, type Hijo } from './h'
import { buscarPorSenas, senasDe, type Senas } from './senas'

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

/** El diálogo abierto (el de encima, si hay varios). Lo que queda fuera de él no responde. */
const dialogoAbierto = (): HTMLDialogElement | null => [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1) ?? null

/** Dónde va un mensaje: dentro del diálogo abierto, si lo hay; si no, en la zona de la página. */
function zonaDeAvisos(): HTMLElement | null {
  const dialogo = typeof document === 'undefined' ? null : dialogoAbierto()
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
  if (typeof document === 'undefined' || dialogoAbierto()) return false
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
  if (typeof document === 'undefined' || dialogoAbierto()) return false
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
export function enfocarAviso(aviso: HTMLElement): void {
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

// --- El foco: al pasar a un mensaje, al cerrarlo y al salir de él ---

/** Dónde estaba el foco antes de pasar a los mensajes. */
interface SitioDelFoco {
  el: HTMLElement
  /** Por si mientras tanto se vuelve a pintar la pantalla. */
  senas: Senas
  /** Lo que lo envuelve, de dentro afuera: por si ya no está. */
  dentroDe: HTMLElement[]
}

let antesDelMensaje: SitioDelFoco | null = null

const esDeUnMensaje = (el: Element): boolean => el.closest('.aviso') !== null

/** Apunta dónde estaba el foco. De un mensaje a otro no cuenta: se vuelve a donde se estaba antes de todos. */
function apuntarFoco(el: EventTarget | null): void {
  if (el instanceof HTMLElement && esDeUnMensaje(el)) return
  antesDelMensaje = null
  if (!(el instanceof HTMLElement) || el === document.body) return
  const dentroDe: HTMLElement[] = []
  for (let p = el.parentElement; p; p = p.parentElement) dentroDe.push(p)
  antesDelMensaje = { el, senas: senasDe(el, document.body), dentroDe }
}

/**
 * Devuelve el foco a donde estaba antes de pasar a los mensajes, sin mover la página. Si aquello ya no está, a lo más
 * cercano que quede: lo mismo, pintado otra vez; el título del apartado en el que estaba; o el de la pantalla.
 */
function volverAlFoco(): void {
  const sitio = antesDelMensaje
  antesDelMensaje = null
  const enfocar = (el: HTMLElement | null | undefined): boolean => {
    el?.focus({ preventScroll: true })
    return el != null && document.activeElement === el
  }
  if (enfocar(sitio?.el) || enfocar(sitio && buscarPorSenas(sitio.senas, document.body))) return
  for (const caja of [...(sitio?.dentroDe ?? []), dialogoAbierto(), document.querySelector('#contenido')]) {
    const titulo = caja?.isConnected ? caja.querySelector<HTMLElement>('h1, h2, h3') : null
    if (titulo && !titulo.hasAttribute('tabindex')) titulo.tabIndex = -1
    if (enfocar(titulo)) return
  }
}

/** Lo ha cerrado la persona, con «×» o con su botón: el foco no se pierde con él. */
function cerrar(aviso: HTMLElement): void {
  const activo = document.activeElement
  // Safari no le da el foco a un botón al pulsarlo, pero sí se lo quita a lo que lo tenía.
  const seQuedaSinFoco = !activo || activo === document.body || aviso.contains(activo)
  aviso.remove()
  if (seQuedaSinFoco) volverAlFoco()
}

const esTab = (ev: KeyboardEvent): boolean => ev.key === 'Tab' && !ev.ctrlKey && !ev.altKey && !ev.metaKey

let esperandoTab: AbortController | null = null

/**
 * Deja a mano del teclado un mensaje con botón. Está al final de la página: para cuando se llegara a él recorriéndola, ya
 * se habría ido. Por eso, el primer Tab después de que salga lleva a su botón y, al pasar del último, se sigue por donde
 * se iba (con Mayúsculas y Tab, desde el primero, se vuelve a donde se estaba). Si antes se escribe o se toca algo, ya no:
 * se está a otra cosa, y el mensaje queda en su sitio, al final.
 */
function ponerAMano(aviso: HTMLElement): void {
  esperandoTab?.abort()
  esperandoTab = new AbortController()
  const { signal } = esperandoTab
  const dejar = () => esperandoTab?.abort()
  const botones = [...aviso.querySelectorAll('button')]
  let seSalto = false
  document.addEventListener('input', dejar, { signal })
  document.addEventListener('pointerdown', dejar, { signal })
  document.addEventListener(
    'keydown',
    (ev) => {
      if (!esTab(ev)) return
      dejar()
      if (ev.shiftKey || ev.defaultPrevented || !aviso.isConnected || dialogoAbierto()) return
      ev.preventDefault()
      seSalto = true
      botones[0]?.focus()
    },
    { signal },
  )
  aviso.addEventListener('keydown', (ev) => {
    if (!seSalto || !esTab(ev) || document.activeElement !== (ev.shiftKey ? botones[0] : botones.at(-1))) return
    seSalto = false
    volverAlFoco()
    if (ev.shiftKey) {
      ev.preventDefault()
      return
    }
    // El navegador sigue desde ahí. Si aquello era lo último de la página, lo siguiente sería otra vez este mensaje, y no
    // se saldría nunca de él: por esta vez, se lo salta.
    for (const b of botones) b.tabIndex = -1
    window.setTimeout(() => {
      for (const b of botones) b.removeAttribute('tabindex')
    })
  })
}

/** Lo que se puede hacer desde un mensaje. */
export interface AccionAviso {
  /** Lo que dice su botón: «Deshacer». */
  texto: string
  /** El mensaje ya está cerrado, y el foco, donde estaba. Si no se puede hacer, que lo diga con otro mensaje. */
  alPulsar: () => void
}

/** Lo menos que se ve un mensaje con botón: hay que leerlo, decidirse y llegar a él. */
const MINIMO_CON_ACCION = 10_000

export interface OpcionesAviso {
  /**
   * Un botón en el propio mensaje, casi siempre «Deshacer». No es para los errores: con un aviso de arriba de que hay que
   * recargar, van dentro de él y sin botón (no se puede guardar nada).
   */
  accion?: AccionAviso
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
 * hacer. Los demás se cierran solos al cabo de un rato que depende de lo largo que sea el texto (al menos `minimo`), pero
 * no mientras tengan el foco o el ratón. Con un aviso de arriba de que hay que recargar, los errores van dentro de él (ver
 * avisarDentroDeLaIncidencia), y también lo que se pida con `enElAvisoDeArriba`.
 */
export function avisar(
  texto: string,
  tipo: TipoAviso = 'info',
  { accion, minimo = accion ? MINIMO_CON_ACCION : DURACION_MINIMA, enfocar = true, enElAvisoDeArriba = false }: OpcionesAviso = {},
): void {
  if (tipo === 'error' && avisarDentroDeLaIncidencia(texto, enfocar)) return
  if (tipo !== 'error' && enElAvisoDeArriba && avisarEnElAvisoDeArriba(texto, tipo)) return
  const zona = zonaDeAvisos()
  if (!zona) {
    console.log(texto)
    return
  }
  const aviso: HTMLElement = h(
    'div',
    { class: `aviso aviso-${tipo}` },
    accion
      ? h(
          'div',
          { class: 'aviso-con-accion' },
          h('p', null, texto),
          h(
            'button',
            {
              type: 'button',
              class: 'boton llano',
              onclick: () => {
                cerrar(aviso)
                accion.alPulsar()
              },
            },
            accion.texto,
          ),
        )
      : h('p', null, texto),
    h('button', { type: 'button', class: 'boton-icono', 'aria-label': 'Cerrar aviso', onclick: () => cerrar(aviso) }, '×'),
  )
  // (Al volver de otra ventana, el foco no viene de ningún sitio: sigue valiendo lo apuntado.)
  aviso.addEventListener('focusin', (ev) => {
    if (ev.relatedTarget) apuntarFoco(ev.relatedTarget)
  })
  aviso.addEventListener('pointerdown', () => apuntarFoco(document.activeElement))
  zona.appendChild(aviso)
  salioA.set(aviso, Date.now())
  hacerSitio(zona)
  if (accion && zona === region) ponerAMano(aviso)
  if (tipo !== 'error') cerrarSolo(aviso, duracionAviso(texto, minimo))
}

/**
 * Como máximo dos mensajes a la vista: se va el más antiguo, y antes uno que no sea de error. Nunca el que se está leyendo o
 * se va a pulsar (tiene el foco o el ratón): si no queda otro que quitar, siguen los tres.
 */
function hacerSitio(zona: HTMLElement): void {
  const avisos = [...zona.children]
  const esError = (a: Element) => a.classList.contains('aviso-error')
  const seUsa = (a: Element) => a.matches(':hover') || a.contains(document.activeElement)
  const anteriores = avisos.slice(0, -1)
  const sobran = anteriores.every(esError) ? anteriores : anteriores.filter((a) => !esError(a))
  if (avisos.length > 2) sobran.find((a) => !seUsa(a))?.remove()
}

/** Cuándo salió cada mensaje. */
const salioA = new WeakMap<Element, number>()

/** Lo que se tarda, como mucho, en volver a la pantalla de antes tras guardar o borrar algo. */
const RECIEN_SALIDO = 1000

/**
 * Cierra los avisos que haya a la vista (al abrir un formulario, para que no estorben), y el error y el mensaje que haya
 * dentro del aviso de arriba: eran de algo de antes. El que acaba de salir se queda: si se vuelve a un formulario después
 * de guardar o borrar en otro (la edición de una obra), nadie llegaría a leerlo, ni a pulsar su «Deshacer».
 */
export function cerrarAvisos(): void {
  for (const aviso of [...(region?.children ?? [])]) if (Date.now() - (salioA.get(aviso) ?? 0) > RECIEN_SALIDO) aviso.remove()
  document.querySelector('.aviso-incidencia .error-incidencia')?.remove()
  document.querySelector('.aviso-incidencia .avisos-incidencia')?.replaceChildren()
}

/**
 * Abre un cuadro por el principio, donde dice qué es, con el foco en el botón que toca: dárselo sin más a uno que no cabe
 * en la pantalla lo abriría por el final. Si es tan baja que los botones no se quedan a la vista (.pie-dialogo), empieza en
 * el título.
 */
export function abrirPorElPrincipio(dialogo: HTMLDialogElement, titulo: HTMLElement, boton: HTMLElement): void {
  document.body.appendChild(dialogo)
  dialogo.showModal()
  dialogo.scrollTop = 0
  const seVe = boton.getBoundingClientRect().bottom <= dialogo.getBoundingClientRect().bottom
  if (!seVe) titulo.tabIndex = -1
  ;(seVe ? boton : titulo).focus({ preventScroll: true })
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
    const idTitulo = idUnico('dialogo')
    dialogo.className = 'dialogo'
    dialogo.setAttribute('aria-labelledby', idTitulo)
    const terminar = (valor: boolean) => {
      dialogo.close()
      dialogo.remove()
      resolver(valor)
    }
    const titulo = h('h2', { id: idTitulo }, op.titulo)
    const aceptar = h('button', { type: 'button', class: op.peligro ? 'boton peligro' : 'boton primario', onclick: () => terminar(true) }, op.aceptar)
    const cancelar = h('button', { type: 'button', class: 'boton', onclick: () => terminar(false) }, op.cancelar ?? 'Cancelar')
    dialogo.append(
      titulo,
      op.texto ? h('div', { class: 'dialogo-texto' }, op.texto) : '',
      // Si no cabe entero, lo que se desplaza es lo de encima: los botones, y lo que se avise desde él, se quedan a la vista.
      h('div', { class: 'acciones pie-dialogo' }, zonaAvisosDialogo(), aceptar, cancelar),
    )
    dialogo.addEventListener('cancel', (ev) => {
      ev.preventDefault()
      terminar(false)
    })
    // Empieza en «Cancelar» si la acción es peligrosa, aunque el texto lleve otros botones, como los de hacer una copia.
    abrirPorElPrincipio(dialogo, titulo, op.peligro ? cancelar : aceptar)
  })
}
