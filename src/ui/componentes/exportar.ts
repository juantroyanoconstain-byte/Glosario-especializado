/**
 * Hacer una copia de los datos:
 * - «Hacer una copia» (descargarla), siempre, y con el mismo nombre en Copias y en los avisos;
 * - «Enviar o guardar en Archivos» (compartir el archivo), si el navegador lo permite: se decide por lo que
 *   admite el navegador (`navigator.canShare`), nunca por el dispositivo. Es lo recomendado en la app instalada
 *   en iPhone o iPad.
 * La copia se prepara antes del toque (ver copia-lista.ts, en src/datos), para llamar a `share()` sin esperas. La «última
 * copia» se anota solo si la descarga se inicia o si el envío termina bien, y solo si mientras tanto no se guardaron
 * cambios que el archivo no lleva (para eso se apunta el último cambio de los datos con que se hizo). El archivo nunca
 * se abre dentro de la app.
 */
import { nombreArchivo } from '../../datos/copias'
import { ErrorCambioAjeno, ErrorCopiaIncompleta, esDatosDesaparecidos, mensajeDeError } from '../../datos/errores'
import { copiaAPunto, type CopiaLista } from '../../datos/copia-lista'
import type { Repositorio } from '../../datos/repositorio'
import { avisar } from '../avisos'
import { despuesDePintar, h } from '../h'
import { icono, type Icono } from '../svg'

/** Descarga un archivo con el contenido indicado. Devuelve true si la descarga se inició. */
export function descargar(texto: string, nombre: string, tipo = 'application/json'): boolean {
  try {
    const blob = new Blob([texto], { type: tipo })
    const url = URL.createObjectURL(blob)
    const a = h('a', { href: url, download: nombre, class: 'oculto' })
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return true
  } catch {
    return false
  }
}

const RECORDATORIO_CONFIANZA = 'Guárdala en un lugar de confianza (no va cifrada).'

/**
 * Si los datos del navegador desaparecieron, una copia ya no se puede anotar en ellos: se recuerda aquí, solo en
 * memoria (hasta recargar), el último cambio de los datos que llevaba la última copia hecha así.
 */
const copiasSinDatosGuardados = new WeakMap<Repositorio, number>()

/**
 * ¿Se ha hecho ya, después de que desaparecieran los datos del navegador, una copia con todo lo que se ve? (Se
 * descargó o se envió bien.) Mientras no, recargar perdería lo que se ve.
 */
export function hayCopiaDeLoQueSeVe(repo: Repositorio): boolean {
  return copiasSinDatosGuardados.get(repo) === repo.ultimoCambio
}

/**
 * Si los datos del navegador desaparecieron, la copia (de lo que hay en pantalla) es lo importante: no se anota en
 * ellos, solo se recuerda en memoria. Se dice dentro del aviso de arriba, junto a sus botones de copia (o en el
 * diálogo abierto): abajo, en un teléfono pequeño, el mensaje taparía esos botones y «Recargar».
 */
function recordarCopiaSinDatos(repo: Repositorio, marca: number, hecho: string): void {
  copiasSinDatosGuardados.set(repo, marca)
  avisar(`${hecho} ${RECORDATORIO_CONFIANZA}`, 'exito', { enElAvisoDeArriba: true })
}

/**
 * Anota la copia ya hecha y lo dice; si no se puede anotar, explica qué pasa con esa copia. `marca` es el último
 * cambio de los datos con que se hizo el archivo (`repo.ultimoCambio`).
 */
async function anotarYAvisar(repo: Repositorio, cuando: number, marca: number, hecho: string): Promise<void> {
  if (repo.incidencia === 'datos-desaparecidos') {
    recordarCopiaSinDatos(repo, marca, hecho)
    return
  }
  try {
    await repo.anotarCopia(cuando, marca)
    avisar(`${hecho} ${RECORDATORIO_CONFIANZA}`, 'exito')
  } catch (err) {
    // Es al ir a anotarla cuando se descubre que los datos desaparecieron: la copia ya está hecha y lleva lo que se
    // ve (que en ese estado ya no cambia), así que cuenta igual que si se hubiera sabido antes.
    if (esDatosDesaparecidos(err)) recordarCopiaSinDatos(repo, marca, hecho)
    else if (err instanceof ErrorCambioAjeno || err instanceof ErrorCopiaIncompleta)
      avisar(`${hecho} Pero mientras se hacía se guardaron cambios (aquí o en otra pestaña o ventana) que no van en esta copia: haz otra.`, 'error')
    else avisar(`${hecho} ${RECORDATORIO_CONFIANZA} No se pudo anotar la fecha de la copia: ${mensajeDeError(err)}`, 'error')
  }
}

/** De dónde sale una copia: de los datos abiertos o, si el glosario no se abre, de lo que se pudo leer de él. */
interface Origen {
  /** La copia de lo de ahora, si ya está hecha. */
  readonly actual: CopiaLista | null
  /** La copia de lo de ahora; si no está hecha, se hace. */
  preparar(): Promise<CopiaLista>
  /** La copia ya ha salido de aquí: se dice y, si está bien y se puede, se anota. */
  hecha(hecho: string, copia: CopiaLista): Promise<void>
}

const deLosDatos = (repo: Repositorio): Origen => ({
  get actual() {
    return copiaAPunto(repo).actual
  },
  preparar: () => copiaAPunto(repo).preparar(),
  // Siempre con la fecha que lleva dentro: es como «Comprobar la copia» sabe después que es la última que se hizo aquí.
  hecha: async (hecho, copia) => {
    if (copia.problema === null) await anotarYAvisar(repo, copia.cuando, copia.marca, hecho)
    else avisar(`${hecho} ${copia.problema}`, 'error')
  },
})

const avisarDeQueNoSeHizo = (err: unknown) => avisar(`No se pudo hacer la copia. ${mensajeDeError(err)}`, 'error')

/** «Hacer una copia»: genera el archivo y, si la descarga se inicia, anota la fecha de la última copia. */
async function descargarCopia(origen: Origen): Promise<void> {
  let copia: CopiaLista
  try {
    copia = await origen.preparar()
  } catch (err) {
    avisarDeQueNoSeHizo(err)
    return
  }
  const nombre = nombreArchivo(new Date(copia.cuando))
  if (descargar(copia.texto, nombre)) await origen.hecha(`Copia descargada: ${nombre}.`, copia)
  else avisar('No se pudo iniciar la descarga de la copia.', 'error')
}

/**
 * El archivo de una copia listo para compartir (.json o, si el navegador no lo admite, .txt),
 * o null si el navegador no permite compartir archivos.
 */
function archivoParaCompartir(texto: string, ahora: Date): File | null {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return null
  const opciones = [
    { extension: 'json', tipo: 'application/json' },
    { extension: 'txt', tipo: 'text/plain' },
  ] as const
  for (const { extension, tipo } of opciones) {
    try {
      const archivo = new File([texto], nombreArchivo(ahora, extension), { type: tipo })
      if (navigator.canShare({ files: [archivo] })) return archivo
    } catch {
      // Se prueba con el siguiente tipo.
    }
  }
  return null
}

/** ¿Deja este navegador enviar una copia? Depende del tipo del archivo, no de lo que lleve: se sabe antes de hacerla. */
const seDejaCompartir = (): boolean => archivoParaCompartir('{}', new Date()) !== null

/** Abre el menú de compartir. Solo vale dentro del toque: antes de llamarla no se puede esperar a nada. */
async function enviarArchivo(archivo: File): Promise<'hecho' | 'cancelado' | 'fallo'> {
  try {
    await navigator.share({ files: [archivo], title: archivo.name })
    return 'hecho'
  } catch (err) {
    // Cerrar el menú sin elegir nada no es un error, pero tampoco cuenta como copia.
    return err instanceof DOMException && err.name === 'AbortError' ? 'cancelado' : 'fallo'
  }
}

const ENVIAR = 'Enviar o guardar en Archivos'
const AYUDA_ENVIAR = 'En iPhone o iPad con la app instalada, usa «Enviar o guardar en Archivos» y elige «Guardar en Archivos».'

export interface BotonesCopia {
  el: HTMLElement
  /** Vuelve a preparar el archivo, si hace falta (llamarlo cuando cambian los datos). */
  refrescar(): void
}

export interface OpcionesCopia {
  /** Cómo se guarda en iPhone o iPad, debajo de los botones (solo si el navegador deja enviar el archivo). */
  ayuda?: boolean
  claseDescargar?: string
  textoDescargar?: string
  /** El dibujo de delante del que descarga. */
  dibujo?: Icono
}

/** Los botones para hacer una copia de los datos, con el archivo para compartir ya preparado. */
export const botonesCopia = (repo: Repositorio, opciones?: OpcionesCopia): BotonesCopia => botones(deLosDatos(repo), opciones)

/** Los de la pantalla de que el glosario no se pudo abrir, con el archivo de lo que se leyó (copiaSinAbrir): no hay dónde anotarla. */
export function botonesDeLoLeido(texto: string): HTMLElement {
  const actual: CopiaLista = { texto, cuando: Date.now(), problema: null, marca: 0 }
  return botones(
    {
      actual,
      preparar: () => Promise.resolve(actual),
      hecha: (hecho) => Promise.resolve(avisar(`${hecho} ${RECORDATORIO_CONFIANZA}`, 'exito')),
    },
    { claseDescargar: 'boton', textoDescargar: 'Guardar una copia' },
  ).el
}

function botones(origen: Origen, opciones: OpcionesCopia = {}): BotonesCopia {
  const { ayuda = true, claseDescargar = 'boton primario', textoDescargar = 'Hacer una copia', dibujo } = opciones
  const conEnviar = seDejaCompartir()

  const enviar = async () => {
    let copia = origen.actual
    if (!copia) {
      try {
        copia = await origen.preparar()
      } catch (err) {
        avisarDeQueNoSeHizo(err)
        return
      }
      // Hacerla ha llevado un momento, y enviarla solo vale dentro del toque.
      if (!navigator.userActivation?.isActive) {
        avisar(`La copia ya está hecha: pulsa otra vez «${ENVIAR}».`, 'info')
        return
      }
    }
    const archivo = archivoParaCompartir(copia.texto, new Date(copia.cuando))
    if (!archivo) {
      avisar(`Este navegador no permite enviar el archivo: usa «${textoDescargar}».`, 'error')
      return
    }
    const como = await enviarArchivo(archivo)
    if (como === 'fallo') avisar(`No se pudo enviar la copia. Prueba con «${textoDescargar}».`, 'error')
    if (como === 'hecho') await origen.hecha(`Copia enviada o guardada: ${archivo.name}.`, copia)
  }

  const el = h(
    'div',
    { class: 'botones-copia' },
    h(
      'div',
      { class: 'acciones' },
      h('button', { type: 'button', class: claseDescargar, onclick: () => void descargarCopia(origen) }, dibujo ? icono(dibujo, true) : null, textoDescargar),
      conEnviar ? h('button', { type: 'button', class: 'boton', onclick: () => void enviar() }, ENVIAR) : null,
    ),
    conEnviar && ayuda ? h('p', { class: 'ayuda' }, AYUDA_ENVIAR) : null,
  )

  // Hacer el archivo cuesta, y esto se llama con cada cosa que se guarda: antes se pinta lo que haya cambiado, y si los botones ya no
  // están en la pantalla, no se hace. Si no se puede, se dirá al ir a enviarlo.
  let pedido = false
  const refrescar = () => {
    if (!conEnviar || pedido || origen.actual) return
    pedido = true
    despuesDePintar(() => {
      pedido = false
      if (el.isConnected) origen.preparar().catch(() => undefined)
    })
  }
  refrescar()
  return { el, refrescar }
}
