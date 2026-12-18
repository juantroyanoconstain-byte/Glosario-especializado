/**
 * Errores del almacenamiento del navegador, traducidos a mensajes claros.
 */
import { ErrorOperacion } from './operaciones'

/** Nombres y mensajes del error y de los que envuelve (Dexie guarda el original en `inner`). */
function cadena(err: unknown): { nombres: string[]; textos: string[] } {
  const nombres: string[] = []
  const textos: string[] = []
  let e: unknown = err
  for (let i = 0; i < 4 && e && typeof e === 'object'; i++) {
    const n = (e as { name?: unknown }).name
    const m = (e as { message?: unknown }).message
    if (typeof n === 'string') nombres.push(n)
    if (typeof m === 'string') textos.push(m)
    e = (e as { inner?: unknown }).inner
  }
  if (typeof err === 'string') textos.push(err)
  return { nombres, textos }
}

/** No queda espacio para guardar. */
export function esFaltaDeEspacio(err: unknown): boolean {
  return cadena(err).nombres.includes('QuotaExceededError')
}

/**
 * Se perdió (o se está cerrando) la conexión con la base de datos del navegador. Pasa, sobre todo en
 * iPhone y iPad, al volver del segundo plano («Connection to Indexed Database server lost»).
 * Se arregla volviendo a abrir la conexión.
 */
export function esConexionPerdida(err: unknown): boolean {
  if (esFaltaDeEspacio(err)) return false
  const { nombres, textos } = cadena(err)
  const texto = textos.join(' ')
  return (
    /connection to indexed database server lost/i.test(texto) ||
    nombres.includes('DatabaseClosedError') ||
    nombres.includes('UnknownError') ||
    (nombres.includes('InvalidStateError') && /clos/i.test(texto))
  )
}

export const MENSAJE_CONEXION_PERDIDA =
  'Se perdió la conexión con el almacenamiento del navegador. Pulsa «Recargar»: lo escrito en el formulario se conserva.'

export const MENSAJE_VERSION_NUEVA =
  'La app se actualizó en otra pestaña o ventana. Recarga esta para seguir: lo escrito en el formulario se conserva.'

/** La conexión no se pudo recuperar ni reintentando: hay que recargar la app. */
export class ErrorConexion extends ErrorOperacion {
  constructor(mensaje: string = MENSAJE_CONEXION_PERDIDA) {
    super(mensaje)
    this.name = 'ErrorConexion'
  }
}

/** Traduce los errores de almacenamiento a mensajes claros. */
export function mensajeDeError(err: unknown): string {
  if (err instanceof ErrorOperacion) return err.message
  if (esFaltaDeEspacio(err))
    return 'No queda espacio en este dispositivo para guardar. Libera espacio y vuelve a intentarlo: lo escrito no se ha perdido.'
  if (esConexionPerdida(err)) return MENSAJE_CONEXION_PERDIDA
  const texto = err instanceof Error ? err.message : String(err)
  return `No se pudo guardar: ${texto}`
}
