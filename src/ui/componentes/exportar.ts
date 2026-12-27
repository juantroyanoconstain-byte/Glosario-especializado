/**
 * Hacer una copia de los datos:
 * - «Hacer una copia» (descargarla), siempre, y con el mismo nombre en Copias y en los avisos;
 * - «Enviar o guardar en Archivos» (compartir el archivo), si el navegador lo permite: se decide por lo que
 *   admite el navegador (`navigator.canShare`), nunca por el dispositivo. Es lo recomendado en la app instalada
 *   en iPhone o iPad.
 * El archivo se prepara antes del toque, para llamar a `share()` sin esperas. La «última copia» se anota solo si
 * la descarga se inicia o si el envío termina bien, y solo si mientras tanto no se guardaron cambios que el
 * archivo no lleva (para eso se apunta el último cambio de los datos con que se hizo). El archivo nunca se abre
 * dentro de la app.
 */
import { hoyISO } from '../../dominio/fechas'
import { nombreArchivo, textoCopia } from '../../datos/copias'
import { ErrorCambioAjeno, ErrorCopiaIncompleta, esDatosDesaparecidos, mensajeDeError } from '../../datos/errores'
import type { Repositorio } from '../../datos/repositorio'
import { avisar } from '../avisos'
import { h, vaciarYPoner } from '../h'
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

/** «Hacer una copia»: genera el archivo y, si la descarga se inicia, anota la fecha de la última copia. */
export async function descargarCopia(repo: Repositorio): Promise<boolean> {
  const ahora = new Date()
  // La marca y el archivo, juntos: son de los mismos datos.
  const marca = repo.ultimoCambio
  const ok = descargar(textoCopia(repo.exportar(ahora)), nombreArchivo(ahora))
  if (ok) {
    await anotarYAvisar(repo, ahora.getTime(), marca, `Copia descargada: ${nombreArchivo(ahora)}.`)
  } else {
    avisar('No se pudo iniciar la descarga de la copia.', 'error')
  }
  return ok
}

/**
 * El archivo de la copia listo para compartir (.json o, si el navegador no lo admite, .txt),
 * o null si el navegador no permite compartir archivos.
 */
export function archivoParaCompartir(repo: Repositorio, ahora: Date = new Date()): File | null {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return null
  const texto = textoCopia(repo.exportar(ahora))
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

export const AYUDA_ENVIAR = 'En iPhone o iPad con la app instalada, usa «Enviar o guardar en Archivos» y elige «Guardar en Archivos».'

export interface BotonesCopia {
  el: HTMLElement
  /** Vuelve a preparar el archivo (llamarlo cuando cambian los datos). */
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

/** Los botones para hacer una copia, con el archivo para compartir ya preparado. */
export function botonesCopia(repo: Repositorio, opciones: OpcionesCopia = {}): BotonesCopia {
  const { ayuda = true, claseDescargar = 'boton primario', textoDescargar = 'Hacer una copia', dibujo } = opciones
  const el = h('div', { class: 'botones-copia' })
  let preparado: { archivo: File; version: number; marca: number; dia: string } | null = null
  let pintadoConEnviar: boolean | null = null

  const preparar = () => {
    const ahora = new Date()
    const marca = repo.ultimoCambio
    const archivo = archivoParaCompartir(repo, ahora)
    preparado = archivo ? { archivo, version: repo.version, marca, dia: hoyISO(ahora) } : null
  }

  const enviar = async () => {
    // Si los datos o el día cambiaron desde que se preparó, se prepara otra vez, sin esperas: share() necesita el toque.
    if (!preparado || preparado.version !== repo.version || preparado.dia !== hoyISO(new Date())) preparar()
    const p = preparado
    if (!p) {
      avisar(`Este navegador no permite enviar el archivo: usa «${textoDescargar}».`, 'error')
      return
    }
    const cuando = Date.now()
    try {
      await navigator.share({ files: [p.archivo], title: p.archivo.name })
    } catch (err) {
      // Cerrar el menú sin elegir nada no es un error, pero tampoco cuenta como copia.
      if (err instanceof DOMException && err.name === 'AbortError') return
      avisar(`No se pudo enviar la copia. Prueba con «${textoDescargar}».`, 'error')
      return
    }
    await anotarYAvisar(repo, cuando, p.marca, `Copia enviada o guardada: ${p.archivo.name}.`)
  }

  const pintar = () => {
    preparar()
    const conEnviar = preparado !== null
    if (conEnviar === pintadoConEnviar) return
    pintadoConEnviar = conEnviar
    vaciarYPoner(
      el,
      h(
        'div',
        { class: 'acciones' },
        h('button', { type: 'button', class: claseDescargar, onclick: () => void descargarCopia(repo) }, dibujo ? icono(dibujo, true) : null, textoDescargar),
        conEnviar ? h('button', { type: 'button', class: 'boton', onclick: () => void enviar() }, 'Enviar o guardar en Archivos') : null,
      ),
      conEnviar && ayuda ? h('p', { class: 'ayuda' }, AYUDA_ENVIAR) : null,
    )
  }
  pintar()
  return { el, refrescar: pintar }
}
