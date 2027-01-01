import { h, type Hijo } from '../h'

/**
 * Un texto en el que las fechas («el 18-12-2026 a las 16:04», ver fechaHora) y los tamaños («1,8 MB», ver tamanoLegible) no
 * se parten al final de un renglón: el navegador corta por los guiones y por el espacio, y ni «18-12-» ni «1,8» dicen nada
 * solos. El texto sigue siendo el mismo, letra por letra.
 */
export const sinPartir = (texto: string): Hijo[] =>
  // De las fechas, solo las que van sueltas: el nombre de un archivo de copia también puede llevar una, y es largo.
  texto.split(/(\d{2}-\d{2}-\d{4}(?=[.,;:)]*(?:\s|$))|\d[\d.]*(?:,\d+)? (?:bytes|[KMGT]B)\b)/).map((trozo, i) => (i % 2 ? h('span', { class: 'nr' }, trozo) : trozo))
