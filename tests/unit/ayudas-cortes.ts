/**
 * Fallos del navegador a la carta, sobre la base de datos falsa de las pruebas: que se cierre de golpe, que se corte la conexión o que no quede
 * sitio justo en la escritura número tal, sea en la base de los datos o en la de las instantáneas. Sirve para recorrer una operación entera,
 * escritura a escritura, y mirar qué queda en cada caso. Quien las use debe llamar a `afterEach(sinFallos)`.
 */
import { vi } from 'vitest'
import { conexion, corte, sinEspacio } from './ayudas-repositorio'

export const FALLOS = [
  /** Se cierra el navegador: ni esa escritura ni nada de lo que venga después. */
  'se cierra',
  /** Se corta la conexión antes de guardar, y al reintentar ya ha vuelto. */
  'se corta',
  /** Se guarda, pero se corta la conexión antes de saberlo; y al reintentar ya ha vuelto. */
  'se corta después de guardar',
  /** Se corta la conexión antes de guardar, y no vuelve hasta recargar. */
  'no vuelve',
  /** Se guarda, pero se corta la conexión antes de saberlo, y no vuelve hasta recargar. */
  'no vuelve después de guardar',
  /** No queda sitio: esa escritura se deshace entera. */
  'no cabe',
] as const
export type Fallo = (typeof FALLOS)[number]

type Abrir = typeof IDBDatabase.prototype.transaction
type AlAbrir = (seguir: () => IDBTransaction, ...que: Parameters<Abrir>) => IDBTransaction

// Dexie se queda con la función al abrir la base: hay que ponerse en medio antes de que se abra ninguna, y para siempre.
let alAbrir: AlAbrir | null = null
const original = IDBDatabase.prototype.transaction
IDBDatabase.prototype.transaction = function (this: IDBDatabase, ...que: Parameters<Abrir>) {
  const seguir = () => original.apply(this, que)
  return alAbrir ? alAbrir(seguir, ...que) : seguir()
}

/** El navegador vuelve a ir bien. */
export function sinFallos(): void {
  alAbrir = null
}

/** Desde ahora, la escritura número `cual` (la primera es la 1) falla así; sin fallo, solo se cuentan. Devuelve cuántas van. */
export function fallarEn(cual: number, fallo: Fallo | null = null): () => number {
  let escrituras = 0
  let yaNoVa: (() => Error) | null = null
  alAbrir = (seguir, _almacenes, modo) => {
    if (yaNoVa) throw yaNoVa()
    if (modo !== 'readwrite' || ++escrituras !== cual || !fallo) return seguir()
    if (fallo === 'se cierra') yaNoVa = () => new DOMException('Esta página ya no existe', 'NotAllowedError')
    if (fallo === 'no vuelve') yaNoVa = corte
    if (yaNoVa) throw yaNoVa()
    if (fallo === 'se corta') throw corte()
    const transaccion = seguir()
    if (fallo === 'no cabe') noCabe(transaccion)
    else {
      noEnterarse(transaccion, () => {
        if (fallo === 'no vuelve después de guardar') yaNoVa = corte
      })
    }
    return transaccion
  }
  return () => escrituras
}

/** Antes de cada escritura de la primera pestaña que abrió esa base, pasa algo en otra. `veces` dice cuántas llevamos. */
export function antesDeCadaEscritura(nombre: string, pasa: (vez: number) => Promise<unknown>): { veces: number } {
  const bd = conexion(nombre)
  const suya = bd.transaction.bind(bd) as (...que: unknown[]) => unknown
  const cuenta = { veces: 0 }
  vi.spyOn(bd, 'transaction').mockImplementation(((...que: unknown[]) => (que[0] === 'rw' ? pasa(++cuenta.veces).then(() => suya(...que)) : suya(...que))) as never)
  return cuenta
}

/** Se guarda de verdad, pero a quien espera le llega que se cortó la conexión. */
function noEnterarse(transaccion: IDBTransaction, alCortarse: () => void): void {
  let siSeCorta: IDBTransaction['onabort'] = null
  Object.defineProperty(transaccion, 'onabort', { set: (fn: IDBTransaction['onabort']) => (siSeCorta = fn), get: () => siSeCorta })
  Object.defineProperty(transaccion, 'oncomplete', { set: () => undefined, get: () => null })
  transaccion.addEventListener('complete', () => {
    Object.defineProperty(transaccion, 'error', { get: corte })
    alCortarse()
    siSeCorta?.call(transaccion, new Event('abort'))
  })
}

/** Al ir a guardar lo primero, no cabe. Borrar no pide sitio. */
function noCabe(transaccion: IDBTransaction): void {
  const almacenDe = transaccion.objectStore.bind(transaccion)
  const noHaySitio = () => {
    throw sinEspacio()
  }
  transaccion.objectStore = (nombre) => Object.assign(almacenDe(nombre), { put: noHaySitio, add: noHaySitio })
}
