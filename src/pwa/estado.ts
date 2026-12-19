/**
 * Estado de la app como «app instalable y sin conexión», compartido por las pantallas.
 */
import type { EstadoActualizacion } from './actualizacion'

export interface EstadoPwa {
  /**
   * Esta versión se publicó con el interruptor de emergencia encendido (DESACTIVAR_SIN_CONEXION en vite.config.ts):
   * no se prepara para usarla sin conexión y necesita internet (ver registro.ts).
   */
  desactivada: boolean
  /** Este navegador permite usar un service worker aquí (no lo permiten, p. ej., algunas ventanas privadas). */
  soportado: boolean
  /** Un service worker controla esta página. */
  controlada: boolean
  /** El service worker terminó de guardar la app para usarla sin conexión (precarga). */
  precargaLista: boolean
  actualizacion: EstadoActualizacion
  /** La app está abierta como app instalada (no en una pestaña del navegador). */
  instalada: boolean
  /** El navegador ofrece instalarla con un botón (evento beforeinstallprompt). */
  instalable: boolean
  /**
   * El navegador permite instalarla desde aquí: ofreció el botón (aunque ya se haya usado) o es
   * Safari en iPhone o iPad (Compartir → Añadir a pantalla de inicio). Mientras lo permita, el
   * aviso de instalación no se puede plegar.
   *
   * Límite conocido (sin mirar el nombre del navegador no hay otra señal fiable): Safari en Mac
   * («Añadir al Dock») y Firefox en Android sí permiten instalarla, pero aquí cuentan como que no
   * (el aviso se puede plegar); y los navegadores dentro de otras apps de iPhone cuentan como que sí.
   */
  permiteInstalar: boolean
  /** Se acaba de instalar desde esta pestaña (evento appinstalled). */
  recienInstalada: boolean
}

type Oyente = (e: EstadoPwa) => void

let estado: EstadoPwa = {
  desactivada: false,
  soportado: true,
  controlada: false,
  precargaLista: false,
  actualizacion: 'al-dia',
  instalada: false,
  instalable: false,
  permiteInstalar: false,
  recienInstalada: false,
}
const oyentes = new Set<Oyente>()

export function estadoPwa(): EstadoPwa {
  return estado
}

export function cambiarEstadoPwa(cambios: Partial<EstadoPwa>): void {
  const nuevo = { ...estado, ...cambios }
  const igual = (Object.keys(nuevo) as (keyof EstadoPwa)[]).every((k) => nuevo[k] === estado[k])
  if (igual) return
  estado = nuevo
  for (const fn of oyentes) {
    try {
      fn(estado)
    } catch (err) {
      console.error(err)
    }
  }
}

export function suscribirPwa(fn: Oyente): () => void {
  oyentes.add(fn)
  return () => {
    oyentes.delete(fn)
  }
}

export type SinConexion = 'lista' | 'preparando' | 'no-disponible' | 'desactivada'

/**
 * «Lista» solo cuando un service worker controla la página Y terminó la precarga. Con el interruptor de emergencia
 * encendido, «desactivada» pase lo que pase: esta versión no se prepara para usarla sin conexión.
 */
export function sinConexion(e: EstadoPwa): SinConexion {
  if (e.desactivada) return 'desactivada'
  if (!e.soportado) return 'no-disponible'
  return e.controlada && e.precargaLista ? 'lista' : 'preparando'
}

export const TEXTO_SIN_CONEXION: Record<SinConexion, string> = {
  lista: 'Lista para usar sin conexión',
  preparando: 'Ábrela una vez con internet para prepararla',
  'no-disponible': 'Este navegador no deja prepararla para usarla sin conexión (pasa, por ejemplo, en algunas ventanas privadas o de incógnito)',
  desactivada: 'Uso sin conexión desactivado temporalmente: por ahora necesita internet',
}
