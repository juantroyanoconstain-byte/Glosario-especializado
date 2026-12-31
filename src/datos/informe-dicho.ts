/**
 * Lo que queda apuntado del informe de una importación, para poder repetirlo cuando se recargue la app.
 *
 * Al repetirlo se compara cómo estaba todo antes de importar con cómo está ahora, y ahí está también lo que el dueño haya hecho después: borrar,
 * vaciar, unir, corregir… Las fechas no bastan para distinguirlo: vaciar no pone ninguna, y el reloj del otro aparato puede ir adelantado. Con
 * esto se sabe: de lo que no se habló al importar, no se habla; y tampoco de lo que se perdió, volvió y ha borrado otra vez él.
 */
import { seVe, type ClaseDeLinea, type Contado, type Informe, type Linea, type Nombrada, type Reabiertos } from './informe-linea'
import { borradaDesde, claveDeFicha } from './nucleo/crudo'
import type { Crudo } from './nucleo/tipos'

export interface LoDicho {
  /**
   * Cada ficha que se perdió de vista o se unió a otra, también las que se fueron con otra, y la fecha de su existencia. Mientras sea esa, no se ha
   * devuelto ni borrado por sí misma: vaciar la papelera no la cambia.
   */
  perdidas: Readonly<Record<string, number>>
  /** De lo demás: qué se dijo, y de qué ficha o de qué capítulo. */
  deQue: readonly string[]
  /** Lo que se contó: se repite tal cual, porque es lo que hizo la importación aunque después haya cambiado. */
  contado: readonly Contado[]
  seVeIgual: boolean
}

/** `despues`: lo guardado al terminar de importar. */
export const loDicho = ({ lineas, reabiertos, contado, seVeIgual }: Informe, despues: Crudo): LoDicho => ({
  perdidas: Object.fromEntries(lineas.flatMap(lasQueSePerdieron).map((f) => [claveDeFicha(f.tabla, f.id), desdeCuando(despues, f)])),
  deQue: [...lineas.flatMap(deQueHabla), ...(reabiertos?.capitulos ?? []).map(delCapitulo)],
  // Las listas enteras pueden ser de miles de renglones: para repetirlo basta con las frases.
  contado: contado.map((x) => ({ ...x, lista: [] })),
  seVeIgual,
})

/** ¿Es de lo que ya se habló al importar? `ahora`: lo guardado cuando se repite. */
export function yaSeDijo({ perdidas, deQue }: LoDicho, ahora: Crudo): (l: Linea) => boolean {
  const dicho = new Set(deQue)
  // Si a ella la ha borrado otra vez el dueño, pero alguna de las que lleva es de entonces, no se sabe si había vuelto: ante la duda, se dice.
  const esDeEntonces = (f: Ficha): boolean => desdeCuando(ahora, f) <= (perdidas[claveDeFicha(f.tabla, f.id)] ?? -1)
  return (l) => (DE_LO_PERDIDO.has(l.clase) ? lasQueSePerdieron(l).some(esDeEntonces) : deQueHabla(l).some((que) => dicho.has(que)))
}

type Ficha = Pick<Nombrada, 'tabla' | 'id'>
const DE_LO_PERDIDO: ReadonlySet<ClaseDeLinea> = new Set(['no-se-ve', 'papelera', 'vaciada', 'unida'])

/** De una que se ha unido a otra, lo suyo se ve en la otra: no se ha perdido. Y la causa de una línea se puede seguir viendo, «en uso». */
function lasQueSePerdieron(l: Linea): Ficha[] {
  if (l.clase === 'unida') return [l]
  return DE_LO_PERDIDO.has(l.clase) ? [l, ...l.con].filter((f) => !seVe(f.donde)) : []
}
/** Cero, si no queda nada guardado de ella. */
const desdeCuando = (crudo: Crudo, { tabla, id }: Ficha): number => Math.max(0, borradaDesde(crudo, tabla, id))

/** De una familia se habla de todas sus palabras; de las que han pasado a Borradores, de cada una; de lo demás, de aquello de lo que es la línea. */
function deQueHabla({ clase, con, ...suya }: Linea): string[] {
  if (DE_LO_PERDIDO.has(clase)) return []
  const deQuienes: readonly Ficha[] = clase === 'familias' ? [suya, ...con] : clase === 'borradores' && con.length > 0 ? con : [suya]
  return deQuienes.map((f) => deLaFicha(clase, f))
}

export const deLaFicha = (que: ClaseDeLinea, { tabla, id }: Ficha): string => `${que} ${claveDeFicha(tabla, id)}`
export const delCapitulo = ({ libro, capitulo }: Reabiertos['capitulos'][number]): string => `capitulo ${libro}.${capitulo}`
