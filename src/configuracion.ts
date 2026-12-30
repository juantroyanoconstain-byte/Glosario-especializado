/**
 * Ajustes de la app que se deciden al publicar (no los cambia quien la usa).
 */

/**
 * Cómo se llama. Lo escribe también index.html (el título, mientras se abre). Por dentro, lo que ya está guardado en los
 * aparatos conserva su nombre de siempre, «glosario-espiritual»: si cambiara, la app no encontraría los datos.
 */
export const NOMBRE_APP = 'Glosario bíblico'

/**
 * Mientras sea true, todas las pantallas muestran «Versión de prueba: aún no guardes datos reales».
 * Está en false desde que terminó la protección de datos (fase 4): copias, instantáneas y deshacer.
 */
export const VERSION_DE_PRUEBA = false

export const TEXTO_VERSION_DE_PRUEBA = 'Versión de prueba: aún no guardes datos reales'
