/**
 * Protección del almacenamiento: pedir al navegador que no borre los datos por su cuenta
 * (`navigator.storage.persist()`) y saber cuánto espacio se usa (`estimate()`). Sin prometer nada:
 * aunque el navegador acepte, los datos se pierden si se borran los datos del navegador o se desinstala la app.
 */

export interface EstadoProteccion {
  /** El navegador permite pedir que conserve los datos. */
  sePuedePedir: boolean
  /** true: dice que no los borrará por su cuenta; false: puede borrarlos si le falta espacio; null: no lo dice. */
  persistente: boolean | null
  /** Espacio que usa este sitio y el que el navegador dice que podría usar (bytes), o null si no lo dice. */
  uso: number | null
  cuota: number | null
}

/** Lo que se usa de `navigator.storage` (se puede sustituir en las pruebas). */
export type AlmacenamientoNavegador = Partial<Pick<StorageManager, 'persist' | 'persisted' | 'estimate'>>

function almacenamiento(): AlmacenamientoNavegador | null {
  try {
    return typeof navigator !== 'undefined' && navigator.storage ? navigator.storage : null
  } catch {
    return null
  }
}

const oyentes = new Set<() => void>()

/** Avisa cuando cambia algo (p. ej., después de pedir la protección). */
export function suscribirProteccion(fn: () => void): () => void {
  oyentes.add(fn)
  return () => oyentes.delete(fn)
}

function avisar(): void {
  for (const fn of oyentes) {
    try {
      fn()
    } catch (err) {
      console.error(err)
    }
  }
}

export async function consultarProteccion(s: AlmacenamientoNavegador | null = almacenamiento()): Promise<EstadoProteccion> {
  const estado: EstadoProteccion = { sePuedePedir: typeof s?.persist === 'function', persistente: null, uso: null, cuota: null }
  try {
    if (typeof s?.persisted === 'function') estado.persistente = await s.persisted()
  } catch {
    // El navegador no lo dice.
  }
  try {
    if (typeof s?.estimate === 'function') {
      const e = await s.estimate()
      estado.uso = typeof e.usage === 'number' ? e.usage : null
      estado.cuota = typeof e.quota === 'number' ? e.quota : null
    }
  } catch {
    // El navegador no lo dice.
  }
  return estado
}

/**
 * Pide al navegador que conserve los datos. Devuelve lo que contestó (null si no se puede pedir).
 * Si ya los conserva, no vuelve a pedirlo.
 */
export async function pedirPersistencia(s: AlmacenamientoNavegador | null = almacenamiento()): Promise<boolean | null> {
  if (typeof s?.persist !== 'function') return null
  try {
    if (typeof s.persisted === 'function' && (await s.persisted())) return true
    return await s.persist()
  } catch {
    return null
  } finally {
    avisar()
  }
}

/** Tamaño legible: «850 KB», «1,2 MB», «3 GB». */
export function tamanoLegible(bytes: number): string {
  const unidades = ['bytes', 'KB', 'MB', 'GB', 'TB']
  let valor = Math.max(0, bytes)
  let i = 0
  while (valor >= 1000 && i < unidades.length - 1) {
    valor /= 1000
    i++
  }
  const formato = new Intl.NumberFormat('es', { maximumFractionDigits: i === 0 || valor >= 100 ? 0 : 1 })
  return `${formato.format(valor)} ${unidades[i]}`
}
