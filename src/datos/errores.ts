/**
 * Errores del almacenamiento del navegador, traducidos a mensajes claros, y reintentos cuando se pierde
 * la conexión con la base de datos.
 */
import type Dexie from 'dexie'
import { ErrorOperacion } from './error-operacion'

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

/**
 * Lo que se dice de lo escrito al pedir que se recargue la app. Es verdad en cualquier pantalla (estos avisos salen en
 * todas): solo «Añadir definición» y las pantallas «Editar…» anotan lo escrito en el dispositivo y lo recuperan al
 * volver (ver borrador-local.ts); lo de «Buscar», por ejemplo, no se conserva.
 */
export const LO_ESCRITO_SE_CONSERVA = 'lo que estés escribiendo en «Añadir definición» o en una pantalla «Editar…» se conserva'

export const MENSAJE_CONEXION_PERDIDA = `La app perdió el acceso a los datos guardados en este navegador. Pulsa «Recargar»: ${LO_ESCRITO_SE_CONSERVA}.`

export const MENSAJE_VERSION_NUEVA = `La app se actualizó en otra pestaña o ventana. Recarga esta para seguir: ${LO_ESCRITO_SE_CONSERVA}.`

/** No habla de lo escrito: sale también donde no se escribe nada (la papelera, «Unir», la copia…). */
export const MENSAJE_SIN_ESPACIO = 'No queda espacio en este dispositivo para guardar. Libera espacio y vuelve a intentarlo.'

export const MENSAJE_CAMBIO_AJENO =
  'Mientras se guardaba, los datos cambiaron en otra pestaña o ventana, así que no se guardó nada. Ya ves los datos al día: vuelve a intentarlo.'

/** Lo que se dice si la base cambió porque sí se guardó algo de esta pestaña que parecía perdido. */
export const MENSAJE_YA_GUARDADO =
  'Esto no se guardó, pero lo que intentaste guardar antes sí se había guardado (la app perdió el acceso a los datos guardados justo después). Ya ves los datos al día: comprueba si falta algo antes de volver a intentarlo.'

/** La conexión no se pudo recuperar ni reintentando: hay que recargar la app. */
export class ErrorConexion extends ErrorOperacion {
  constructor(mensaje: string = MENSAJE_CONEXION_PERDIDA) {
    super(mensaje)
    this.name = 'ErrorConexion'
  }
}

/**
 * La base cambió desde que esta pestaña la leyó (otra pestaña o ventana guardó, o se guardó algo de esta que
 * parecía perdido): no se guarda nada de esta operación.
 */
export class ErrorCambioAjeno extends ErrorOperacion {
  constructor(mensaje: string = MENSAJE_CAMBIO_AJENO) {
    super(mensaje)
    this.name = 'ErrorCambioAjeno'
  }
}

/** ¿Es (o envuelve) un ErrorCambioAjeno? (Dexie puede envolver los errores lanzados dentro de una transacción). */
export function esCambioAjeno(err: unknown): boolean {
  return cadena(err).nombres.includes('ErrorCambioAjeno')
}

export const MENSAJE_DATOS_DESAPARECIDOS =
  'No se guardó: los datos de este navegador se han borrado o sustituido fuera de esta ventana (por ejemplo, al borrar los datos del sitio). Lo que ves sigue aquí: haz una copia ahora, antes de recargar.'

/**
 * Los datos guardados en el navegador ya no son los que leyó esta pestaña: la base se borró (y quizá se creó
 * otra vacía). Lo que la pestaña tiene en memoria puede ser lo único que queda: no se escribe ni se relee.
 */
export class ErrorDatosDesaparecidos extends ErrorOperacion {
  constructor() {
    super(MENSAJE_DATOS_DESAPARECIDOS)
    this.name = 'ErrorDatosDesaparecidos'
  }
}

/** ¿Es (o envuelve) un ErrorDatosDesaparecidos? */
export function esDatosDesaparecidos(err: unknown): boolean {
  return cadena(err).nombres.includes('ErrorDatosDesaparecidos')
}

/** La copia ya hecha no lleva cambios guardados mientras se hacía: no se anota como «última copia». */
export class ErrorCopiaIncompleta extends ErrorOperacion {
  constructor() {
    super('Mientras se hacía la copia se guardaron cambios que no van en ella: haz otra.')
    this.name = 'ErrorCopiaIncompleta'
  }
}

export function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, ms))
}

/** Cuántas veces se reintenta una operación si se perdió la conexión con la base de datos. */
export const REINTENTOS = 2

/** ¿Es el error de que otra pestaña o ventana actualizó la app (el que da el repositorio para no seguir)? */
function esVersionNueva(err: unknown): boolean {
  return err instanceof ErrorConexion && err.message === MENSAJE_VERSION_NUEVA
}

/**
 * Hace una operación con una base de datos. Si se perdió la conexión (iPhone y iPad la cortan a veces al
 * volver del segundo plano), la cierra para que Dexie la vuelva a abrir y lo reintenta. Si no se recupera,
 * llama a `alAgotar` (para ofrecer «Recargar») y lanza ErrorConexion. `comprobar` se llama antes de cada
 * intento y al fallar: puede lanzar un error para no seguir (p. ej., si otra pestaña actualizó la app). Pero si un
 * intento ya falló por la conexión, puede que sí llegara a guardarse (se cortó justo después): entonces, en vez del
 * error de la versión nueva (que da a entender que no se guardó nada), se lanza ErrorConexion, que no lo asegura.
 */
export async function conReintentos<T>(
  bd: Dexie,
  op: () => Promise<T>,
  opciones: { comprobar?: () => void; alAgotar?: () => void } = {},
): Promise<T> {
  let enDuda = false
  const comprobar = () => {
    try {
      opciones.comprobar?.()
    } catch (err) {
      throw enDuda && esVersionNueva(err) ? new ErrorConexion() : err
    }
  }
  for (let intento = 0; ; intento++) {
    comprobar()
    try {
      return await op()
    } catch (err) {
      const perdida = esConexionPerdida(err)
      // Si se cortó la conexión, no se sabe si este intento llegó a guardarse.
      if (perdida) enDuda = true
      comprobar()
      if (!perdida) throw err
      if (intento >= REINTENTOS) {
        opciones.alAgotar?.()
        throw new ErrorConexion()
      }
      bd.close({ disableAutoOpen: false })
      await esperar(100 * (intento + 1))
    }
  }
}

/** Traduce los errores de almacenamiento a mensajes claros. */
export function mensajeDeError(err: unknown): string {
  if (err instanceof ErrorOperacion) return err.message
  if (esFaltaDeEspacio(err)) return MENSAJE_SIN_ESPACIO
  if (esConexionPerdida(err)) return MENSAJE_CONEXION_PERDIDA
  const texto = err instanceof Error ? err.message : String(err)
  return `No se pudo guardar: ${texto}`
}

/**
 * Lo que se dice si falla al leer algo (`que`: «No se pudo leer la instantánea»…). Si es un error que mensajeDeError
 * explica (falta de espacio, conexión perdida o uno ya traducido), con esa explicación; si no, con su detalle, sin
 * «No se pudo guardar»: no se estaba guardando nada.
 */
export function mensajeAlLeer(que: string, err: unknown): string {
  if (err instanceof ErrorOperacion || esFaltaDeEspacio(err) || esConexionPerdida(err)) return `${que}. ${mensajeDeError(err)}`
  return `${que}: ${err instanceof Error ? err.message : String(err)}`
}
