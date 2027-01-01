/** El archivo de una copia. Lo que lleva dentro, y cómo se lee, está en formato2.ts (y las de la 1.0.0, en v1/). */
import { hoyISO } from '../dominio/fechas'

/** glosario-AAAA-MM-DD.json (fecha local). */
export function nombreArchivo(ahora: Date, extension: 'json' | 'txt' = 'json'): string {
  return `glosario-${hoyISO(ahora)}.${extension}`
}
