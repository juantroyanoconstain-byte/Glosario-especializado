/**
 * Lo que queda apuntado del informe de una importación, para poder repetirlo cuando se recargue la app.
 *
 * Al repetirlo se compara cómo estaba todo antes de importar con cómo está ahora, y ahí está también lo que el dueño haya hecho después: borrar,
 * vaciar, unir, corregir… Las fechas no bastan para distinguirlo: vaciar no pone ninguna, y el reloj del otro aparato puede ir adelantado. Con
 * esto se sabe: de lo que no se habló al importar, no se habla.
 */
import type { ClaseDeLinea, Contado, Informe, Linea, Nombrada, Reabiertos } from './informe-linea'
import { claveDeFicha } from './nucleo/crudo'

export interface LoDicho {
  /** De qué se habló: qué se dijo, y de qué ficha o de qué capítulo. */
  deQue: readonly string[]
  /** Lo que se contó: se repite tal cual, porque es lo que hizo la importación aunque después haya cambiado. */
  contado: readonly Contado[]
  seVeIgual: boolean
}

export const loDicho = ({ lineas, reabiertos, contado, seVeIgual }: Informe): LoDicho => ({
  deQue: [...lineas.flatMap(deQueHabla), ...(reabiertos?.capitulos ?? []).map(delCapitulo)],
  // Las listas enteras pueden ser de miles de renglones: para repetirlo basta con las frases.
  contado: contado.map((x) => ({ ...x, lista: [] })),
  seVeIgual,
})

/** Lo que estaba en la papelera ha podido vaciarse después: sigue siendo la misma pérdida. */
const COMO_UNA: Partial<Record<ClaseDeLinea, string>> = { 'no-se-ve': 'perdida', papelera: 'perdida', vaciada: 'perdida' }

/** De una familia se habla de todas sus palabras; de las que han pasado a Borradores, de cada una; de lo demás, de aquello de lo que es la línea. */
export function deQueHabla({ clase, con, ...suya }: Linea): string[] {
  const deQuienes: readonly Pick<Nombrada, 'tabla' | 'id'>[] = clase === 'familias' ? [suya, ...con] : clase === 'borradores' && con.length > 0 ? con : [suya]
  return deQuienes.map((f) => deLaFicha(COMO_UNA[clase] ?? clase, f))
}

export const deLaFicha = (que: string, { tabla, id }: Pick<Nombrada, 'tabla' | 'id'>): string => `${que} ${claveDeFicha(tabla, id)}`
export const delCapitulo = ({ libro, capitulo }: Reabiertos['capitulos'][number]): string => `capitulo ${libro}.${capitulo}`
