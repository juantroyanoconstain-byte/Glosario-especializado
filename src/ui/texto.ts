/** «1 término», «2 términos». */
export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`
}

/** Cuántas definiciones tiene un término, al lado de su nombre. */
export function cuentaDefiniciones(n: number): string {
  return plural(n, 'definición', 'definiciones')
}

/** «18-12-2026 a las 16:04» (hora local). */
export function fechaHora(ms: number): string {
  const d = new Date(ms)
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(d.getDate())}-${dos(d.getMonth() + 1)}-${d.getFullYear()} a las ${dos(d.getHours())}:${dos(d.getMinutes())}`
}

/** El mensaje de un error, para mostrarlo. */
export function mensajeDe(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
