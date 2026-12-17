/**
 * Cuándo se muestra desplegado el aviso «Instálala antes de guardar datos reales…».
 *
 * - Si el navegador permite instalarla desde aquí (ofrece el botón «Instalar», o es Safari en
 *   iPhone o iPad), el aviso no se puede plegar.
 * - Si no lo permite, se puede plegar, pero vuelve a desplegarse si pasan 7 días sin copia
 *   (contando desde que se plegó o desde la última copia, lo que sea más reciente).
 */

export const SIETE_DIAS = 7 * 24 * 60 * 60 * 1000

/** Dónde se recuerda cuándo se plegó (en este navegador; no forma parte de tus datos ni de las copias). */
export const CLAVE_PLEGADO = 'glosario-espiritual:aviso-instalar-plegado'

export interface DatosAviso {
  /** El navegador permite instalarla desde aquí. */
  permiteInstalar: boolean
  /** Cuándo se plegó (ms), o null si no está plegado. */
  plegadoEn: number | null
  /** Cuándo se descargó la última copia (ms), o null si nunca. */
  ultimaCopia: number | null
  ahora: number
}

export function avisoDesplegado(d: DatosAviso): boolean {
  if (d.permiteInstalar) return true
  // Una fecha «en el futuro» (el reloj estaba adelantado y luego se corrigió) no cuenta:
  // así el aviso no se queda escondido meses.
  if (d.plegadoEn === null || d.plegadoEn > d.ahora) return true
  const copia = d.ultimaCopia !== null && d.ultimaCopia <= d.ahora ? d.ultimaCopia : 0
  return d.ahora - Math.max(d.plegadoEn, copia) >= SIETE_DIAS
}

export function leerPlegado(almacen: Pick<Storage, 'getItem'> | null = almacenLocal()): number | null {
  try {
    const valor = Number(almacen?.getItem(CLAVE_PLEGADO))
    return Number.isFinite(valor) && valor > 0 ? valor : null
  } catch {
    return null
  }
}

export function guardarPlegado(cuando: number | null, almacen: Pick<Storage, 'setItem' | 'removeItem'> | null = almacenLocal()): void {
  try {
    if (cuando === null) almacen?.removeItem(CLAVE_PLEGADO)
    else almacen?.setItem(CLAVE_PLEGADO, String(cuando))
  } catch {
    // Sin almacenamiento (p. ej., algunas ventanas privadas): el aviso simplemente no se recuerda plegado.
  }
}

function almacenLocal(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}
