/** «1 término», «2 términos». */
export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`
}

/** Cuántas definiciones tiene un término, al lado de su nombre. */
export function cuentaDefiniciones(n: number): string {
  return plural(n, 'definición', 'definiciones')
}

const dos = (n: number) => String(n).padStart(2, '0')

/** «18-12-2026» (hora local). */
export function fechaDia(ms: number): string {
  const d = new Date(ms)
  return `${dos(d.getDate())}-${dos(d.getMonth() + 1)}-${d.getFullYear()}`
}

/** «18-12-2026 a las 16:04» (hora local). */
export function fechaHora(ms: number): string {
  const d = new Date(ms)
  return `${fechaDia(ms)} a las ${dos(d.getHours())}:${dos(d.getMinutes())}`
}

/**
 * Cuánto hace de algo, en días del calendario: «hoy», «ayer» o «hace 9 días». Si sale en el futuro (el reloj del aparato
 * iba adelantado), la fecha: otra cosa sería inventarla.
 */
export function haceCuanto(ms: number, ahora = Date.now()): string {
  // El número de cada día se cuenta en UTC, donde todos duran lo mismo: aquí, dos al año tienen 23 o 25 horas.
  const dia = (t: number) => {
    const d = new Date(t)
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000
  }
  const dias = dia(ahora) - dia(ms)
  if (dias < 0) return fechaDia(ms)
  if (dias === 0) return 'hoy'
  return dias === 1 ? 'ayer' : `hace ${dias} días`
}

/** El mensaje de un error, para mostrarlo. */
export function mensajeDe(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
