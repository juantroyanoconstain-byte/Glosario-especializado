/**
 * Instalación: saber si la app ya está instalada y ofrecer el botón «Instalar» cuando el
 * navegador lo permite. Nunca se mira el «user agent» (el nombre del navegador): solo lo que
 * el navegador dice que puede hacer.
 */
import { cambiarEstadoPwa } from './estado'

/** Evento que lanzan Chrome, Edge y otros cuando la app se puede instalar con un botón. */
interface EventoInstalacion extends Event {
  prompt(): Promise<unknown>
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let guardado: EventoInstalacion | null = null
/** El navegador ofreció instalarla (beforeinstallprompt) y aún no se ha instalado. */
let ofrecida = false

/** true si la app está abierta como app instalada (y no en una pestaña del navegador). */
export function estaInstalada(w: Window = window): boolean {
  const pantallaCompleta = typeof w.matchMedia === 'function' && w.matchMedia('(display-mode: standalone)').matches
  // Safari en iPhone y iPad lo indica con navigator.standalone.
  const iosInstalada = (w.navigator as Navigator & { standalone?: boolean }).standalone === true
  return pantallaCompleta || iosInstalada
}

/**
 * true en Safari de iPhone y iPad (y en los demás navegadores de iPhone y iPad, que usan su
 * mismo motor): permiten «Añadir a pantalla de inicio» aunque nunca lanzan beforeinstallprompt.
 * Lo delata que exista navigator.standalone (la misma propiedad que dice si está instalada).
 */
export function permiteAnadirAInicio(w: Window = window): boolean {
  return 'standalone' in w.navigator
}

/**
 * Empieza a escuchar los eventos de instalación. Se llama lo antes posible al abrir la app,
 * porque el navegador puede lanzar «beforeinstallprompt» muy pronto.
 */
export function escucharInstalacion(w: Window = window): void {
  const actualizar = () => {
    const instalada = estaInstalada(w)
    cambiarEstadoPwa({
      instalada,
      instalable: guardado !== null,
      permiteInstalar: !instalada && (ofrecida || permiteAnadirAInicio(w)),
    })
  }
  w.addEventListener('beforeinstallprompt', (ev) => {
    // Así el navegador no muestra su propio aviso: la app ofrece su botón «Instalar».
    ev.preventDefault()
    guardado = ev as EventoInstalacion
    ofrecida = true
    actualizar()
  })
  w.addEventListener('appinstalled', () => {
    // Ya instalada, el navegador deja de ofrecer instalarla.
    guardado = null
    ofrecida = false
    cambiarEstadoPwa({ recienInstalada: true })
    actualizar()
  })
  if (typeof w.matchMedia === 'function') {
    const consulta = w.matchMedia('(display-mode: standalone)')
    consulta.addEventListener?.('change', actualizar)
  }
  actualizar()
}

export type ResultadoInstalar = 'aceptada' | 'rechazada' | 'no-disponible'

/** Muestra el diálogo de instalación del navegador (solo se puede usar una vez por evento). */
export async function instalar(): Promise<ResultadoInstalar> {
  const ev = guardado
  if (!ev) return 'no-disponible'
  guardado = null
  cambiarEstadoPwa({ instalable: false })
  try {
    await ev.prompt()
    const { outcome } = await ev.userChoice
    return outcome === 'accepted' ? 'aceptada' : 'rechazada'
  } catch {
    return 'no-disponible'
  }
}
