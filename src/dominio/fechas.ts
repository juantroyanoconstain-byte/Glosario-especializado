import type { Fecha, Precision } from './tipos'

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const

export const NOMBRE_PRECISION: Record<Precision, string> = {
  dia: 'Día exacto',
  mes: 'Mes y año',
  anio: 'Año',
  intervalo: 'Intervalo de años',
  antes: 'Antes de un año',
  despues: 'Después de un año',
  siglo: 'Siglo',
  desconocida: 'Desconocida (a propósito)',
}

export function nombreMes(mes: number): string {
  return MESES[mes - 1] ?? ''
}

/** Número romano (1–3999). */
export function romano(n: number): string {
  const valores: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ]
  let resto = Math.trunc(Math.abs(n))
  let salida = ''
  for (const [valor, letra] of valores) {
    while (resto >= valor) {
      salida += letra
      resto -= valor
    }
  }
  return salida
}

function anioTexto(anio: number): string {
  return anio < 0 ? `${-anio} a. C.` : String(anio)
}

function esEntero(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n)
}

function diasDelMes(mes: number, anio: number): number {
  if (mes === 2) {
    const bisiesto = (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0
    return bisiesto ? 29 : 28
  }
  return [4, 6, 9, 11].includes(mes) ? 30 : 31
}

function errorAnio(anio: unknown, etiqueta = 'el año'): string | null {
  if (!esEntero(anio)) return `Falta ${etiqueta}.`
  if (anio === 0) return 'El año 0 no existe: usa 1 o 1 a. C.'
  if (anio < -5000 || anio > 3000) return `Revisa ${etiqueta}: parece fuera de rango.`
  return null
}

/** Devuelve un mensaje si la fecha no es válida; null si es válida (o si no hay fecha). */
export function validarFecha(f: Fecha | null | undefined): string | null {
  if (!f) return null
  switch (f.precision) {
    case 'dia': {
      const e = errorAnio(f.anio)
      if (e) return e
      if (!esEntero(f.mes) || f.mes < 1 || f.mes > 12) return 'Falta el mes (1–12).'
      if (!esEntero(f.dia) || f.dia < 1 || f.dia > diasDelMes(f.mes, f.anio as number)) return 'Revisa el día: no existe en ese mes.'
      return null
    }
    case 'mes': {
      const e = errorAnio(f.anio)
      if (e) return e
      if (!esEntero(f.mes) || f.mes < 1 || f.mes > 12) return 'Falta el mes (1–12).'
      return null
    }
    case 'anio':
    case 'antes':
    case 'despues':
      return errorAnio(f.anio)
    case 'intervalo': {
      const e = errorAnio(f.anio, 'el año inicial') ?? errorAnio(f.anioFin, 'el año final')
      if (e) return e
      if ((f.anioFin as number) <= (f.anio as number)) return 'El año final debe ser posterior al inicial.'
      return null
    }
    case 'siglo':
      if (!esEntero(f.siglo) || f.siglo === 0 || Math.abs(f.siglo) > 50) return 'Falta el siglo (por ejemplo, 6 para el s. VI).'
      return null
    case 'desconocida':
      return null
    default:
      return 'Precisión de fecha desconocida.'
  }
}

/**
 * Deja en la fecha solo los datos que corresponden a su precisión (y «c.» solo en año e intervalo),
 * para que nunca se guarde ni se muestre un dato que no se introdujo.
 */
export function limpiarFecha(f: Fecha | null | undefined): Fecha | null {
  if (!f || typeof f !== 'object') return null
  const aprox = f.aprox === true ? { aprox: true } : {}
  switch (f.precision) {
    case 'dia':
      return { precision: 'dia', anio: f.anio, mes: f.mes, dia: f.dia }
    case 'mes':
      return { precision: 'mes', anio: f.anio, mes: f.mes }
    case 'anio':
      return { precision: 'anio', anio: f.anio, ...aprox }
    case 'intervalo':
      return { precision: 'intervalo', anio: f.anio, anioFin: f.anioFin, ...aprox }
    case 'antes':
    case 'despues':
      return { precision: f.precision, anio: f.anio }
    case 'siglo':
      return { precision: 'siglo', siglo: f.siglo }
    case 'desconocida':
      return { precision: 'desconocida' }
    default:
      return { precision: f.precision }
  }
}

/** Fecha breve, tal como se introdujo: «1992», «c. 1271–1272», «s. VI»… */
export function fechaCorta(f: Fecha | null | undefined): string {
  if (!f) return ''
  const c = f.aprox ? 'c. ' : ''
  switch (f.precision) {
    case 'dia':
    case 'mes':
      return anioTexto(f.anio ?? 0)
    case 'anio':
      return c + anioTexto(f.anio ?? 0)
    case 'intervalo': {
      const a = f.anio ?? 0
      const b = f.anioFin ?? 0
      if (a < 0 && b < 0) return `${c}${-a}–${-b} a. C.`
      return `${c}${anioTexto(a)}–${anioTexto(b)}`
    }
    case 'antes':
      return `antes de ${anioTexto(f.anio ?? 0)}`
    case 'despues':
      return `después de ${anioTexto(f.anio ?? 0)}`
    case 'siglo': {
      const s = f.siglo ?? 0
      return `s. ${romano(s)}${s < 0 ? ' a. C.' : ''}`
    }
    case 'desconocida':
      return 'fecha desconocida'
    default:
      return ''
  }
}

/** Fecha completa: «11 de octubre de 1992», «octubre de 1992»… */
export function fechaLarga(f: Fecha | null | undefined): string {
  if (!f) return ''
  if (f.precision === 'dia') return `${f.dia} de ${nombreMes(f.mes ?? 0)} de ${anioTexto(f.anio ?? 0)}`
  if (f.precision === 'mes') return `${nombreMes(f.mes ?? 0)} de ${anioTexto(f.anio ?? 0)}`
  return fechaCorta(f)
}

/**
 * Número que solo sirve para ordenar cronológicamente.
 * Las fechas desconocidas (o ausentes) van siempre al final.
 */
export function valorOrden(f: Fecha | null | undefined): number {
  if (!f) return Number.POSITIVE_INFINITY
  const anio = f.anio ?? 0
  switch (f.precision) {
    case 'dia':
      return anio + ((f.mes ?? 1) - 1) / 12 + ((f.dia ?? 1) - 1) / 372
    case 'mes':
      return anio + ((f.mes ?? 1) - 1) / 12
    case 'anio':
    case 'intervalo':
      return anio
    case 'antes':
      return anio - 0.5
    case 'despues':
      return anio + 0.5
    case 'siglo': {
      const s = f.siglo ?? 0
      return s > 0 ? (s - 1) * 100 + 50 : -((-s - 1) * 100 + 50)
    }
    case 'desconocida':
    default:
      return Number.POSITIVE_INFINITY
  }
}

/** Siglo al que pertenece la fecha (6 = s. VI; negativo = a. C.), o null si no se sabe. */
export function sigloDe(f: Fecha | null | undefined): number | null {
  if (!f || f.precision === 'desconocida') return null
  if (f.precision === 'siglo') return f.siglo ?? null
  const anio = f.anio
  if (!esEntero(anio) || anio === 0) return null
  return anio > 0 ? Math.ceil(anio / 100) : -Math.ceil(-anio / 100)
}

export function nombreSiglo(s: number): string {
  return `Siglo ${romano(s)}${s < 0 ? ' a. C.' : ''}`
}

/** Fecha de hoy en formato AAAA-MM-DD (hora local). */
export function hoyISO(ahora: Date = new Date()): string {
  const a = ahora.getFullYear()
  const m = String(ahora.getMonth() + 1).padStart(2, '0')
  const d = String(ahora.getDate()).padStart(2, '0')
  return `${a}-${m}-${d}`
}

/** AAAA-MM-DD → DD-MM-AAAA (para mostrar). */
export function isoADma(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso
}

export function esFechaISO(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const mes = Number(m[2])
  const dia = Number(m[3])
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= diasDelMes(mes, Number(m[1]))
}
