/**
 * Recordatorio de copia: aparece si hubo cambios desde la última copia y pasaron 7 días
 * (desde la última copia o, si nunca se hizo ninguna, desde el primer cambio en este dispositivo).
 */

export const SIETE_DIAS = 7 * 24 * 60 * 60 * 1000

/** «Ahora no» lo esconde durante este tiempo. */
export const POSPONER = 24 * 60 * 60 * 1000

/** Dónde se recuerda «Ahora no» (en este navegador; no forma parte de tus datos ni de las copias). */
export const CLAVE_POSPUESTO = 'glosario-espiritual:recordatorio-copia-pospuesto'

export interface DatosRecordatorio {
  /** Cuándo se hizo la última copia (ms), o null si nunca. */
  ultimaCopia: number | null
  /** Cuándo cambiaron los datos por última vez (ms), o null si nunca. */
  ultimoCambio: number | null
  /** Cuándo cambiaron por primera vez en este dispositivo (ms), o null si no se sabe. */
  primerCambio: number | null
  /** Hasta cuándo está pospuesto con «Ahora no» (ms), o null. */
  pospuestoHasta: number | null
  ahora: number
}

export function tocaRecordarCopia(d: DatosRecordatorio): boolean {
  if (d.ultimoCambio === null) return false
  if (d.pospuestoHasta !== null && d.ahora < d.pospuestoHasta && d.pospuestoHasta - d.ahora <= POSPONER) return false
  // Una copia con fecha «en el futuro» no es fiable (el reloj estaba adelantado y luego se corrigió): no se
  // puede saber si los cambios son de después, así que se recuerda hacer otra.
  if (d.ultimaCopia !== null && d.ultimaCopia > d.ahora) return true
  // Sin cambios desde la última copia, no hace falta otra.
  if (d.ultimaCopia !== null && d.ultimoCambio <= d.ultimaCopia) return false
  const desde = d.ultimaCopia ?? d.primerCambio ?? d.ultimoCambio
  // Una fecha «en el futuro» (el reloj estaba adelantado y luego se corrigió) no esconde el recordatorio.
  if (desde > d.ahora) return true
  return d.ahora - desde >= SIETE_DIAS
}

export function leerPospuesto(almacen: Pick<Storage, 'getItem'> | null = almacenLocal()): number | null {
  try {
    const valor = Number(almacen?.getItem(CLAVE_POSPUESTO))
    return Number.isFinite(valor) && valor > 0 ? valor : null
  } catch {
    return null
  }
}

export function guardarPospuesto(hasta: number | null, almacen: Pick<Storage, 'setItem' | 'removeItem'> | null = almacenLocal()): void {
  try {
    if (hasta === null) almacen?.removeItem(CLAVE_POSPUESTO)
    else almacen?.setItem(CLAVE_POSPUESTO, String(hasta))
  } catch {
    // Sin almacenamiento: el recordatorio simplemente no se recuerda pospuesto.
  }
}

function almacenLocal(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}
