import { h, type Hijo } from '../h'

/**
 * Un texto con las fechas que lleve («el 18-12-2026 a las 16:04», ver fechaHora) enteras: por sus guiones, el navegador las
 * parte al final de un renglón, y «18-12-» no dice nada. El texto sigue siendo el mismo, palabra por palabra.
 */
export const conFechasEnteras = (texto: string): Hijo[] =>
  // Solo las que llevan su hora detrás: el nombre de un archivo de copia también lleva números y guiones, y es largo.
  texto.split(/(\d{2}-\d{2}-\d{4})(?= a las )/).map((trozo, i) => (i % 2 ? h('span', { class: 'nr' }, trozo) : trozo))
