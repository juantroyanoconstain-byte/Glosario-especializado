/**
 * Reloj para marcar los cambios: nunca retrocede ni repite.
 * `minimo` sirve para que una edición quede siempre por delante de la versión que modifica,
 * aunque esa versión venga de un dispositivo con la hora adelantada.
 */
export type Reloj = (minimo?: number) => number

export function crearReloj(base: () => number = Date.now): Reloj {
  let ultimo = 0
  return (minimo = 0) => {
    const t = Math.max(Math.trunc(base()), ultimo + 1, Math.trunc(minimo))
    ultimo = t
    return t
  }
}
