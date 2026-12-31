/**
 * Lo que se dice si el glosario no se puede abrir al arrancar, según el motivo y si aun así se puede guardar una copia, y
 * si la actualización de la estructura de los datos espera a que se cierren otras pestañas o ventanas. Sin nada de
 * pantalla: los textos.
 */
import { MENSAJE_DATOS_MAS_NUEVOS } from '../datos/apertura'
import { ErrorConexion, esConexionPerdida, esFaltaDeEspacio, MENSAJE_VERSION_NUEVA } from '../datos/errores'
import { ErrorInstantanea } from '../datos/instantaneas'

export const TITULO_ERROR_INICIO = 'No se pudo abrir el glosario'

/** Si el glosario no se abre, pero lo guardado se puede leer: lo que se dice junto a «Guardar una copia». */
export const TITULO_GUARDAR_COPIA = 'Antes de nada, guarda una copia'
export const TEXTO_GUARDAR_COPIA = 'Tus datos siguen aquí y se pueden leer. Con una copia los puedes traer a la app, en este aparato o en otro.'

export const TITULO_ACTUALIZACION_BLOQUEADA = 'Falta un paso para terminar de actualizar'

export const TEXTO_ACTUALIZACION_BLOQUEADA =
  'La app tiene que poner al día cómo guarda tus datos, y para eso deben cerrarse las otras pestañas o ventanas donde la tengas abierta. Ciérralas (o recárgalas) y esta seguirá sola; si no, pulsa «Recargar».'

/**
 * Qué decir si no se pudo abrir: `explicacion` (qué pasa y qué hacer) y, si sirve, `detalle` (el error tal cual).
 * La ventana privada solo se menciona cuando no se sabe el motivo.
 */
export function textoErrorApertura(err: unknown): { explicacion: string; detalle: string | null } {
  const mensaje = err instanceof Error ? err.message : String(err)
  if (esFaltaDeEspacio(err) || (err instanceof ErrorInstantanea && err.faltaEspacio))
    return {
      explicacion:
        // Borrar los datos del navegador también libera espacio, y es lo primero que se encuentra al buscar cómo.
        'No queda espacio en este aparato para abrir tus datos con seguridad, así que no se ha tocado nada. Libera espacio y pulsa «Recargar». No borres los datos del navegador: ahí está tu glosario.',
      detalle: null,
    }
  if (mensaje === MENSAJE_DATOS_MAS_NUEVOS) return { explicacion: mensaje, detalle: null }
  if (mensaje === MENSAJE_VERSION_NUEVA)
    return { explicacion: 'La app se actualizó en otra pestaña o ventana. Pulsa «Recargar» para seguir.', detalle: null }
  if (err instanceof ErrorConexion || esConexionPerdida(err))
    // Abrir solo lee (y, si hay que actualizar la estructura, antes guarda cómo estaba todo): que no se ha borrado nada es verdad.
    return {
      explicacion:
        'El navegador dejó de dar acceso a tus datos mientras se abrían. La app no ha borrado nada. Pulsa «Recargar»; si sigue igual, cierra del todo la app o el navegador y vuelve a abrir.',
      detalle: null,
    }
  return {
    explicacion:
      'Este navegador no deja guardar datos aquí (pasa, por ejemplo, en una ventana privada o de incógnito), o falló al abrirlos. Abre la app en una ventana normal; si ya lo es, pulsa «Recargar».',
    detalle: mensaje,
  }
}
