/** Azar con semilla (mulberry32): con la misma semilla sale siempre la misma historia. */
export interface Azar {
  /** De 0 a 1, sin llegar a 1. */
  (): number
  /** De 0 a n − 1. */
  entero(n: number): number
  elige<T>(lista: readonly T[]): T
  prob(p: number): boolean
}

export function crearAzar(semilla: number): Azar {
  let a = semilla >>> 0
  const azar = (): number => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const entero = (n: number): number => Math.floor(azar() * n)
  return Object.assign(azar, { entero, elige: <T>(lista: readonly T[]): T => lista[entero(lista.length)]!, prob: (p: number) => azar() < p })
}

/** Una de las opciones: cuanto más pesa, más veces sale. */
export function segunPeso<T>(az: Azar, opciones: readonly (readonly [T, number])[]): T {
  let x = az() * opciones.reduce((suma, [, peso]) => suma + peso, 0)
  for (const [opcion, peso] of opciones) {
    x -= peso
    if (x < 0) return opcion
  }
  return opciones[opciones.length - 1]![0]
}

export function barajar<T>(az: Azar, lista: readonly T[]): T[] {
  const salida = [...lista]
  for (let i = salida.length - 1; i > 0; i--) {
    const j = az.entero(i + 1)
    ;[salida[i], salida[j]] = [salida[j]!, salida[i]!]
  }
  return salida
}
