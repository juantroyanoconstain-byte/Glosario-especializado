/**
 * Ir de una pantalla a otra y volver al mismo sitio. (Las direcciones se leen y se escriben en rutas.ts.)
 *
 * - Una pantalla nueva empieza arriba, con el foco en su título; o por lo que se viene a ver, si lo dice la dirección.
 * - Al volver a una (atrás o adelante) sale como se dejó, a la misma altura y con el foco donde estaba.
 * - Al recargar, la página sigue a la misma altura, y una lista que va en su columna, por donde iba.
 * - Cambiar un filtro cambia la dirección, pero ni llena el historial, ni sube, ni mueve el foco.
 *
 * Cada entrada del historial lleva en history.state su número y por dónde iba la página: solo números, nada del glosario
 * (ver Marca). Lo demás (el foco, lo desplegado, lo que cada pantalla cuente de sí misma que no sea un número) se guarda
 * en memoria: al recargar se pierde, y entonces se vuelve a la misma altura, con el foco en el título.
 */
import { seVeSuPrincipio } from './foco'
import { vaciarYPoner } from './h'
import { conSusFiltros, enlace, leerRuta, mismaPantalla, sinFiltros, type Ruta } from './rutas'
import { buscarPorSenas, desplegados, desplegar, senasDe, type Desplegados, type Senas } from './senas'
import type { Vista } from './vistas/tipos'

/** Lo que lleva cada entrada del historial. Sigue ahí al recargar. */
export interface Marca {
  /** Su lugar en el historial de esta pestaña. La 0 es la primera: detrás de ella ya no está la app. */
  n: number
  /** Por dónde iba la página. */
  y: number
  /** La huella de la pantalla de la que se venía, para saber también tras recargar adónde lleva «atrás». */
  antes?: number
  /** Los números que la pantalla cuenta de sí misma (ver Vista.estado): cuántos hay pintados de una lista larga, por dónde va… */
  [suyo: string]: number | undefined
}

type Numeros = Readonly<Record<string, number | undefined>>

const esCantidad = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0

/** De lo que cuenta una pantalla, lo que puede ir en el historial: los números. */
function numerosDe(estado: unknown): Numeros {
  if (typeof estado !== 'object' || estado === null) return {}
  return Object.fromEntries(Object.entries(estado).filter((par): par is [string, number] => esCantidad(par[1])))
}

/** Lo que hay en history.state, si es una marca de las nuestras (puede no haber nada o ser de otro programa). */
export function leerMarca(estado: unknown): Marca | null {
  const { n, y, ...lodemas } = numerosDe(estado)
  return n === undefined || !Number.isInteger(n) || y === undefined ? null : { n, y, ...lodemas }
}

/** Lo que la pantalla contó de sí misma, como lo recibe al volver a crearse. Nada, si no contó nada. */
function suyosDe({ n, y, antes, ...suyos }: Marca): Numeros | undefined {
  return Object.keys(suyos).length ? suyos : undefined
}

/**
 * Un número que sale siempre igual de la misma pantalla (sin contar sus filtros): sirve para reconocerla sin guardar su
 * dirección, que dice de qué término es.
 */
export function huella(ruta: Ruta): number {
  let suma = 0x811c9dc5
  for (const c of enlace(sinFiltros(ruta))) suma = Math.imul(suma ^ (c.codePointAt(0) ?? 0), 0x01000193) >>> 0
  return suma
}

/** La entrada del historial en la que se está. */
interface Entrada {
  n: number
  hash: string
  ruta: Ruta
  antes: number | undefined
}

/** Algo a la vista y a qué altura estaba: si lo que hay encima cambia de tamaño, se le busca y se le deja donde estaba. */
interface Ancla {
  senas: Senas
  arriba: number
}

/** Por dónde se iba en una pantalla. */
interface Sitio {
  y: number
  foco: Senas | null
  anclas: Ancla[]
  desplegados: Desplegados
}

/** Una pantalla de la que se salió. */
interface Recuerdo {
  hash: string
  ruta: Ruta
  sitio: Sitio
  /** Lo que dio su Vista.estado(). */
  estado: unknown
}

export interface OpcionesNavegacion {
  /** Donde va la pantalla. */
  contenido: HTMLElement
  /** `guardado`: ver Contexto.guardado. */
  crear: (ruta: Ruta, guardado: unknown) => Vista
  /** Ya hay otra pantalla (o la misma con otra dirección): el título de la pestaña, lo señalado en la navegación… */
  alMostrar: (vista: Vista, ruta: Ruta) => void
}

let op: OpcionesNavegacion
let contenido: HTMLElement
let vista: Vista | null = null
let actual: Entrada = { n: 0, hash: '#/', ruta: { vista: 'inicio' }, antes: undefined }
const recuerdos = new Map<number, Recuerdo>()

/** El título de la pantalla. Con una lista a un lado y su ficha al otro puede haber dos: el primero que esté puesto (ver vistas/glosario.ts). */
function titulo(): HTMLElement | null {
  const titulos = [...contenido.querySelectorAll('h1')]
  return titulos.find((t) => t.getClientRects().length > 0) ?? titulos[0] ?? null
}
/** La app sin nada detrás es Inicio. */
const direccion = (): string => location.hash || '#/'
const esLaDeAhora = (ruta: Ruta): boolean => ruta.vista === actual.ruta.vista && enlace(ruta) === enlace(actual.ruta)

// ---------------------------------------------------------------------------
// Por dónde va la página
// ---------------------------------------------------------------------------

/**
 * Lo último que se pulsó, si después no ha cambiado el foco: Safari no se lo da a los enlaces ni a los botones al
 * pulsarlos, y es ahí donde se estaba.
 */
let pulsado: HTMLElement | null = null
const PULSABLE = 'a[href], button, summary, input, select, textarea'

/** Mientras se sostiene la página en un sitio (ver sostener): cuál, si ya se llegó y cómo dejar de hacerlo. */
let sosten: { sitio: Sitio; llego: boolean; soltar: () => void } | null = null
const soltar = (): void => sosten?.soltar()

/** El panel que en un computador se queda quieto al lado y se desplaza por su cuenta, si lo hay (ver .panel, en armazon.css). */
const panelQuieto = (): Element | undefined => [...contenido.querySelectorAll('.panel')].find((p) => getComputedStyle(p).position === 'sticky')

/** Lo que sirve para saber por dónde va la página: un título, un renglón, un párrafo o una tarjeta. */
const SE_VE_ENTERO = 'h2, h3, li, p, article'

/**
 * Lo primero que se ve entero por arriba. Nada de las barras ni del panel de al lado: no se mueven con la página.
 *
 * Se baja solo por lo que asoma: lo que está escondido, o ha quedado entero por encima o por debajo, no se mira por
 * dentro. Con miles de términos pintados, preguntarle a cada renglón dónde está hacía que abrir una ficha se notara.
 */
function primeroALaVista(panel = panelQuieto()): HTMLElement | null {
  const fondo = window.innerHeight
  /** null: aquí dentro no hay ninguno. false: lo que sigue ya queda por debajo de la ventana, y no hay que mirar más. */
  const en = (donde: Element): HTMLElement | null | false => {
    for (const el of donde.children as HTMLCollectionOf<HTMLElement>) {
      if (el === panel) continue
      const { top, bottom, height } = el.getBoundingClientRect()
      if (height > 0) {
        if (bottom <= 0) continue
        if (el.matches(SE_VE_ENTERO)) {
          if (top >= fondo) return false
          if (top >= 0) return el
        } else if (top >= fondo) continue
      } else if (el.getClientRects().length === 0 && getComputedStyle(el).display !== 'contents') {
        // Escondido. (Lo que no tiene caja porque solo agrupa a los de dentro, «display: contents», sí se mira.)
        continue
      }
      const dentro = en(el)
      if (dentro !== null) return dentro
    }
    return null
  }
  return en(contenido) || null
}

function fotografiar(foco: HTMLElement | null): Sitio {
  const resto = { foco: foco && senasDe(foco, contenido), desplegados: desplegados(contenido) }
  // Se sale antes de que la página creciera lo bastante para llegar a su sitio: el sitio sigue siendo aquel.
  if (sosten && !sosten.llego) return { ...sosten.sitio, ...resto }
  const anclas: Ancla[] = []
  const panel = panelQuieto()
  for (const el of [foco, primeroALaVista(panel)]) {
    if (!el || panel?.contains(el)) continue
    const { top, bottom } = el.getBoundingClientRect()
    if (bottom > 0 && top < window.innerHeight) anclas.push({ senas: senasDe(el, contenido), arriba: top })
  }
  return { y: window.scrollY, anclas, ...resto }
}

/** Pone la página como estaba. Devuelve si se pudo: quizá aún no es lo bastante larga. */
function situar({ y, anclas }: Sitio): boolean {
  const mover = (top: number) => window.scrollTo({ top, left: 0, behavior: 'instant' })
  mover(y)
  // Arriba del todo no se busca nada: lo que haya aparecido encima (un aviso) se tiene que ver.
  if (y <= 0) return true
  for (const { senas, arriba } of anclas) {
    const el = buscarPorSenas(senas, contenido)
    if (!el || el.getClientRects().length === 0) continue
    const debe = window.scrollY + el.getBoundingClientRect().top - arriba
    if (Math.abs(debe - window.scrollY) >= 1) mover(debe)
    return Math.abs(debe - window.scrollY) <= 1
  }
  return Math.abs(y - window.scrollY) <= 1
}

/** Le da el foco sin mover la página. Devuelve false si no está o no lo puede recibir. */
function enfocar(el: HTMLElement | null): boolean {
  el?.focus({ preventScroll: true })
  return el !== null && document.activeElement === el
}

/** Lo que hace la persona: en cuanto toca algo, la página deja de colocarse sola. */
const TOCAR = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
/** Cuánto se espera a lo que llega después de pintar (milisegundos). */
const SOSTENER = 2_000

/**
 * Vuelve a poner la página en su sitio, y la sostiene ahí un momento: puede crecer después de pintarla (lo que se lee de
 * la base de datos, las letras…), y hasta entonces quizá ni llegue. Mientras tanto, <html> lleva data-colocando, para que
 * el navegador no la mueva por su cuenta (ver base.css).
 */
function volverAlSitio(sitio: Sitio, conFoco: boolean): void {
  soltar()
  const { dataset } = document.documentElement
  dataset.colocando = ''
  const suyo = () => sitio.foco && buscarPorSenas(sitio.foco, contenido)
  desplegar(contenido, sitio.desplegados)
  const poner = () => vista?.colocar?.() || situar(sitio)
  const llego = poner()
  // Si lo que tenía el foco aún no está (o ya no estará), en el título.
  const enElTitulo = conFoco && !enfocar(suyo()) && enfocar(titulo())

  let alto = document.documentElement.scrollHeight
  const vigia = new ResizeObserver(() => {
    if (!sosten || document.documentElement.scrollHeight === alto) return
    desplegar(contenido, sitio.desplegados)
    sosten.llego = poner()
    // Si entretanto el foco se lo ha llevado otra cosa, no se le quita.
    if (enElTitulo && document.activeElement === titulo()) enfocar(suyo())
    alto = document.documentElement.scrollHeight
  })
  vigia.observe(document.body)
  const dejar = () => {
    sosten = null
    delete dataset.colocando
    vigia.disconnect()
    window.clearTimeout(tiempo)
    for (const t of TOCAR) window.removeEventListener(t, dejar, true)
    guardarSitio()
  }
  const tiempo = window.setTimeout(dejar, SOSTENER)
  for (const t of TOCAR) window.addEventListener(t, dejar, { capture: true, passive: true })
  sosten = { sitio, llego, soltar: dejar }
}

/** Pone en el historial la entrada de ahora: su dirección y su marca. */
function anotar(y: number, suyos?: Numeros): void {
  const marca: Marca = { ...suyos, ...(actual.antes === undefined ? {} : { antes: actual.antes }), n: actual.n, y }
  const mismaDireccion = direccion() === actual.hash
  // Si ya dice lo mismo, no se escribe otra vez. (Siempre van en ese orden.)
  if (mismaDireccion && JSON.stringify(history.state) === JSON.stringify(marca)) return
  try {
    history.replaceState(marca, '', mismaDireccion ? undefined : actual.hash)
  } catch {
    // Safari no deja hacerlo más de 100 veces cada 30 segundos: ya se anotará la próxima vez.
  }
}

/** Anota por dónde va la página, para cuando se recargue. */
function guardarSitio(): void {
  if (leerMarca(history.state)?.n !== actual.n || (sosten && !sosten.llego)) return
  anotar(window.scrollY, numerosDe(vista?.estado?.()))
}

// ---------------------------------------------------------------------------
// Poner una pantalla
// ---------------------------------------------------------------------------

function pintar(guardado?: unknown): void {
  const anterior = vista
  vista = null
  anterior?.destruir?.()
  vista = op.crear(actual.ruta, guardado)
  vaciarYPoner(contenido, vista.el)
}

/** Los diálogos de la pantalla de la que se sale se cierran como con Escape: no se hace lo que preguntaban. */
function cerrarDialogos(): void {
  for (const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]')) {
    d.dispatchEvent(new Event('cancel', { cancelable: true }))
    if (d.open) d.close()
  }
}

/**
 * Empieza una pantalla: arriba, con el foco en su título; o, si la dirección lleva a algo de dentro (Vista.llegada), por
 * ahí.
 */
export function alPrincipio(): void {
  const destino = vista?.llegada?.() ?? null
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  if (destino) llegarA(destino)
  else enfocar(titulo())
}

/** Va a algo de dentro de la pantalla, con el foco, y lo sostiene a la vista mientras la página termina de crecer. */
function llegarA(destino: HTMLElement): void {
  soltar()
  destino.scrollIntoView({ block: 'start', behavior: 'instant' })
  volverAlSitio(fotografiar(destino), true)
}

/** Que se vea lo que se acaba de guardar: si desde donde se está no se ve su principio, se va a ello. */
function asomar(guardado: HTMLElement | null): void {
  // Si se está en ello (se corrigió desde ahí), ya se ve.
  if (guardado && !guardado.contains(document.activeElement) && !seVeSuPrincipio(guardado)) llegarA(guardado)
}

/** Enseña la pantalla de la entrada de ahora. Si la que hay la atiende ella misma, la página y el foco son cosa suya. */
function mostrarNueva(): void {
  cerrarDialogos()
  const atendida = vista?.cambiarRuta?.(actual.ruta) ?? false
  if (!atendida) pintar()
  if (vista) op.alMostrar(vista, actual.ruta)
  if (!atendida) alPrincipio()
}

/** Se sale de la pantalla: se recuerda cómo queda, por si se vuelve. */
function salir(): void {
  const el = pulsado?.isConnected ? pulsado : document.activeElement
  const foco = el instanceof HTMLElement && el !== contenido && contenido.contains(el) ? el : null
  recuerdos.set(actual.n, { hash: actual.hash, ruta: actual.ruta, sitio: fotografiar(foco), estado: vista?.estado?.() })
  soltar()
}

function entrar(hash: string): void {
  actual = { n: actual.n + 1, hash, ruta: leerRuta(hash), antes: huella(actual.ruta) }
  // Lo que hubiera por delante ya no está en el historial.
  for (const n of recuerdos.keys()) if (n >= actual.n) recuerdos.delete(n)
  anotar(0)
  mostrarNueva()
}

function volver(marca: Marca, hash: string): void {
  const recuerdo = recuerdos.get(marca.n)
  const suyo = recuerdo?.hash === hash ? recuerdo : undefined
  let ruta = leerRuta(hash)
  if (enCamino?.ruta && enCamino.n === marca.n) {
    // La pantalla es la misma, pero ahora tiene otra dirección: se cambió el nombre del término.
    ruta = conSusFiltros(enCamino.ruta, ruta)
    hash = enlace(ruta)
  }
  actual = { n: marca.n, hash, ruta, antes: marca.antes }
  if (hash !== direccion()) anotar(marca.y, suyosDe(marca))
  const guardado = suyo ? suyo.estado : suyosDe(marca)
  cerrarDialogos()
  if (!vista?.cambiarRuta?.(actual.ruta, guardado)) pintar(guardado)
  // Antes de colocar la página: si un filtro lo escondía, ahora se ven más cosas.
  const loGuardado = enCamino?.guardado && enCamino.n === marca.n ? (vista?.ensenar?.(enCamino.guardado) ?? null) : null
  if (vista) op.alMostrar(vista, actual.ruta)
  volverAlSitio(suyo?.sitio ?? { y: marca.y, foco: null, anclas: [], desplegados: new Map() }, true)
  asomar(loGuardado)
}

/** Cambió la dirección: por un enlace, por «atrás» o «adelante», o porque se escribió a mano. */
function alCambiar(): void {
  const hash = direccion()
  const marca = leerMarca(history.state)
  // Cada cambio avisa dos veces (popstate y hashchange): la segunda ya no trae nada nuevo.
  if (hash === actual.hash && (!marca || marca.n === actual.n)) {
    // La misma dirección, escrita otra vez a mano: el navegador le ha quitado la marca.
    if (!marca) anotar(window.scrollY, numerosDe(vista?.estado?.()))
    return
  }
  salir()
  if (marca) volver(marca, hash)
  else entrar(hash)
  terminarVuelta()
}

// ---------------------------------------------------------------------------
// Lo que usan las pantallas
// ---------------------------------------------------------------------------

/** Va a una pantalla, como al pulsar un enlace. Al volver de aquí, ya está puesta. */
export function ir(ruta: Ruta): void {
  if (esLaDeAhora(ruta)) {
    alPrincipio()
    return
  }
  guardarSitio()
  salir()
  const hash = enlace(ruta)
  history.pushState(null, '', hash)
  entrar(hash)
}

/** Pone una pantalla en el lugar de esta: atrás ya no vuelve a la de ahora. */
export function sustituirPor(ruta: Ruta): void {
  soltar()
  recuerdos.delete(actual.n)
  actual = { ...actual, hash: enlace(ruta), ruta }
  anotar(0)
  mostrarNueva()
}

/** Vuelve a abrir esta misma pantalla, desde el principio. */
export function abrirDeNuevo(): void {
  soltar()
  pintar()
  if (vista) op.alMostrar(vista, actual.ruta)
  alPrincipio()
}

/**
 * Cambia la dirección sin añadir nada al historial. Es para lo que solo cambia cómo se ve la pantalla (un filtro, una
 * etiqueta), y la pantalla ya lo ha hecho: aquí no se pinta nada.
 */
export function cambiarDireccion(ruta: Ruta): void {
  const marca = leerMarca(history.state)
  actual = { ...actual, hash: enlace(ruta), ruta }
  anotar(marca?.y ?? window.scrollY, marca ? suyosDe(marca) : undefined)
}

/** Si «atrás» lleva a esa pantalla (con los filtros que sea). */
function esLaAnterior(ruta: Ruta): boolean {
  if (actual.n === 0) return false
  const anterior = recuerdos.get(actual.n - 1)
  return anterior ? mismaPantalla(anterior.ruta, ruta) : actual.antes === huella(ruta)
}

/** Si «atrás» lleva a `ruta`, pero cuando se salió de ella tenía otra dirección: `antigua` (se cambió el nombre del término). */
function esLaAnteriorConOtroNombre(ruta: Ruta, antigua: Ruta | undefined): boolean {
  return antigua?.vista === ruta.vista && !mismaPantalla(antigua, ruta) && esLaAnterior(antigua)
}

/** «Atrás» tarda un poco: mientras, un segundo toque no vuelve atrás otra vez (sacaría de la app). */
const EN_CAMINO = 1_000
let enCamino: { n: number; ruta: Ruta | undefined; guardado: string | undefined; tiempo: number } | null = null

function terminarVuelta(): void {
  window.clearTimeout(enCamino?.tiempo)
  enCamino = null
}

/** `ruta`: la dirección que tiene ahora la pantalla a la que se vuelve, si ha cambiado. `guardado`, como en terminarEn. */
function atras(pasos = 1, ruta?: Ruta, guardado?: string): void {
  if (enCamino) return
  guardarSitio()
  enCamino = { n: actual.n - pasos, ruta, guardado, tiempo: window.setTimeout(terminarVuelta, EN_CAMINO) }
  history.go(-pasos)
}

/**
 * Sale de esta pantalla (al cancelar o al guardar un formulario): a la anterior, si es de la app; si no, a `ruta`, en
 * lugar de esta. Así nunca saca de la app. Si lo que se guardó cambia la dirección de la anterior (el nombre de un
 * término), `antigua` es la que tenía.
 */
export function volverO(ruta: Ruta, antigua?: Ruta): void {
  if (actual.n === 0) sustituirPor(ruta)
  else atras(1, esLaAnteriorConOtroNombre(ruta, antigua) ? ruta : undefined)
}

/**
 * Termina en `ruta`: vuelve a ella, a donde se estaba, si es la anterior; si no, la pone en lugar de esta. En los dos
 * casos, atrás ya no enseña el formulario recién guardado. `antigua`, como en volverO. `guardado`: lo que se acaba de
 * guardar (su identificador), que allí se tiene que ver (ver Vista.ensenar).
 */
export function terminarEn(ruta: Ruta, antigua?: Ruta, guardado?: string): void {
  if (esLaAnterior(ruta)) atras(1, undefined, guardado)
  else if (esLaAnteriorConOtroNombre(ruta, antigua)) atras(1, ruta, guardado)
  else {
    sustituirPor(ruta)
    asomar((guardado && vista?.ensenar?.(guardado)) || null)
  }
}

/**
 * Vuelve a la primera de las anteriores que sigue teniendo algo que enseñar (`vale`); si no la hay, pone `ruta` en lugar
 * de esta. Es para cuando se borra lo que se estaba viendo: la ficha del término borrado no se salta sola.
 */
export function volverDonde(vale: (ruta: Ruta) => boolean, ruta: Ruta): void {
  for (let pasos = 1; pasos <= actual.n; pasos++) {
    const anterior = recuerdos.get(actual.n - pasos)
    if (!anterior) break
    if (!vale(anterior.ruta)) continue
    atras(pasos)
    return
  }
  sustituirPor(ruta)
}

// ---------------------------------------------------------------------------
// Pulsar un enlace
// ---------------------------------------------------------------------------

/**
 * Los enlaces de la app los sigue el navegador, salvo tres casos:
 * - `data-volver` («‹ Glosario»): es «atrás», si se venía de allí.
 * - `data-filtra` (una etiqueta): cambia cómo se ve esta misma pantalla, sin añadir nada al historial.
 * - el que lleva adonde ya se está: sube arriba. Los de la navegación (`data-destino`), también si lo que se ve lleva
 *   algún filtro (los que faltan por definir).
 */
function alPulsar(ev: MouseEvent): void {
  const donde = ev.target instanceof Element ? ev.target : null
  pulsado = donde?.closest<HTMLElement>(PULSABLE) ?? null
  // Con el ratón y una tecla (o con otro botón), el navegador abre otra pestaña: es cosa suya.
  if (ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return
  const a = donde?.closest<HTMLAnchorElement>('a[href^="#/"]')
  if (!a) return
  const ruta = leerRuta(a.getAttribute('href') ?? '')
  if ('volver' in a.dataset && esLaAnterior(ruta)) {
    ev.preventDefault()
    atras()
  } else if ('filtra' in a.dataset && mismaPantalla(ruta, actual.ruta)) {
    ev.preventDefault()
    if (!esLaDeAhora(ruta)) filtrar(ruta)
  } else if (esLaDeAhora(ruta) || ('destino' in a.dataset && mismaPantalla(ruta, actual.ruta))) {
    ev.preventDefault()
    alPrincipio()
  } else {
    guardarSitio()
  }
}

function filtrar(ruta: Ruta): void {
  cambiarDireccion(ruta)
  if (!vista?.cambiarRuta?.(ruta, undefined, true)) {
    const guardado = vista?.estado?.()
    // Lo desplegado, no: con otro filtro son otras tarjetas, y salen como toque.
    conservarSitio(() => pintar(guardado), false)
  }
  if (vista) op.alMostrar(vista, actual.ruta)
}

// ---------------------------------------------------------------------------
// Cambian los datos
// ---------------------------------------------------------------------------

/** Cambia lo que hay en la pantalla sin que se note: la misma altura, lo desplegado y el foco, si se pierde. */
function conservarSitio(cambiar: () => void, conDesplegados = true): void {
  const activo = document.activeElement
  const foco = activo instanceof HTMLElement && activo !== contenido && contenido.contains(activo) ? activo : null
  const sitio = fotografiar(foco)
  cambiar()
  if (conDesplegados) desplegar(contenido, sitio.desplegados)
  situar(sitio)
  if (foco && !contenido.contains(document.activeElement) && !enfocar(sitio.foco && buscarPorSenas(sitio.foco, contenido))) enfocar(titulo())
}

/** Si en la pantalla hay algo a medias que se perdería al volver a pintarla. */
const aMedias = (): boolean => vista?.tieneCambios?.() ?? vista?.esFormulario ?? false

export interface Navegacion {
  /** Si en la pantalla de ahora hay algo a medias: mientras, la app no se recarga para actualizarse. */
  aMedias: () => boolean
  /** Pone al día la pantalla con los datos de ahora, sin moverla. Devuelve false si no se toca, porque hay algo a medias. */
  alCambiarDatos: () => boolean
}

/** Pone la pantalla que indique la dirección y, desde entonces, atiende sus cambios. */
export function montarNavegacion(opciones: OpcionesNavegacion): Navegacion {
  op = opciones
  contenido = op.contenido
  // La página la coloca la app: el navegador lo intentaría antes de que estuviera pintada.
  history.scrollRestoration = 'manual'
  const marca = leerMarca(history.state)
  actual = { n: marca?.n ?? 0, hash: direccion(), ruta: leerRuta(direccion()), antes: marca?.antes }
  pintar(marca ? suyosDe(marca) : undefined)
  if (vista) op.alMostrar(vista, actual.ruta)
  // Al recargar no se toca el foco: el navegador lo deja al principio de la página, como siempre.
  if (marca) volverAlSitio({ y: marca.y, foco: null, anclas: [], desplegados: new Map() }, false)
  else {
    anotar(window.scrollY)
    // Salvo si la dirección lleva a algo de dentro (el resultado de una búsqueda, abierto en otra pestaña): se va a ello.
    if (vista?.llegada?.()) alPrincipio()
  }

  window.addEventListener('popstate', alCambiar)
  window.addEventListener('hashchange', alCambiar)
  document.addEventListener('click', alPulsar)
  document.addEventListener('focusin', () => (pulsado = null))
  let espera = 0
  window.addEventListener(
    'scroll',
    () => {
      window.clearTimeout(espera)
      espera = window.setTimeout(guardarSitio, 250)
    },
    // Al pasar («capture»), para enterarse también de una lista que se desplaza por su cuenta.
    { passive: true, capture: true },
  )
  // Al recargar o cerrar (en «pagehide» ya es tarde: Chrome no conserva lo que se anote) y al pasar a otra app, que en un
  // teléfono puede acabar cerrando esta sin decir más.
  window.addEventListener('beforeunload', guardarSitio)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') guardarSitio()
  })

  return {
    aMedias,
    alCambiarDatos: () => {
      if (!vista) return true
      if (vista.alCambiarDatos) {
        conservarSitio(vista.alCambiarDatos)
        // Con los datos puede haber cambiado el nombre de la pantalla: el del término que se está viendo.
        if (!vista.esFormulario) op.alMostrar(vista, actual.ruta)
        return true
      }
      if (vista.esFormulario || aMedias()) return false
      const guardado = vista.estado?.()
      conservarSitio(() => pintar(guardado))
      op.alMostrar(vista, actual.ruta)
      return true
    },
  }
}
