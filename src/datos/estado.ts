/**
 * Los datos en memoria: lo guardado (`Crudo`) y, calculado de él, lo que se ve (`Estado`). Los dos son del núcleo, que es donde están
 * sus tipos y sus reglas; aquí, lo que se pregunta a lo que se ve desde cualquier parte, y cómo se arma lo guardado con lo que sale de
 * la base de datos.
 *
 * Los registros y las tablas no se modifican nunca: cambiar algo es hacer otro objeto.
 */
import { TABLAS, type FichaPorTabla, type Id, type Tabla } from '../dominio/tipos'
import type { Fuentes } from '../dominio/validacion'
import type { TablaGuardada } from './cambios'
import { crearConsultas } from './nucleo/consultas'
import { TABLAS_DEL_CRUDO } from './nucleo/crudo'
import type { Calculo, Crudo, Estado } from './nucleo/tipos'

export type { Crudo, Estado } from './nucleo/tipos'

export const mapa = <T extends Tabla>(e: Estado, tabla: T): ReadonlyMap<Id, FichaPorTabla[T]> => e[tabla] as ReadonlyMap<Id, FichaPorTabla[T]>

export const esVivo = (r: { borradoEn: number | null } | undefined): boolean => r !== undefined && r.borradoEn === null

export const vivos = <T extends Tabla>(e: Estado, tabla: T): FichaPorTabla[T][] => [...mapa(e, tabla).values()].filter((r) => r.borradoEn === null)

export const enPapelera = <T extends Tabla>(e: Estado, tabla: T): FichaPorTabla[T][] => [...mapa(e, tabla).values()].filter((r) => r.borradoEn !== null)

/** Acceso para la validación y las citas. Devuelve también los registros de la papelera: la validación los descarta. */
export function fuentesDe(e: Pick<Estado, 'autores' | 'obras' | 'ediciones'>): Fuentes {
  return {
    autor: (id) => (id ? e.autores.get(id) : undefined),
    obra: (id) => (id ? e.obras.get(id) : undefined),
    edicion: (id) => (id ? e.ediciones.get(id) : undefined),
  }
}

export interface Recuentos extends Record<Tabla, number> {
  enPapelera: number
}

/** Cuántas fichas se ven de cada clase, y cuántas hay en la papelera. */
export function recuentos(e: Estado): Recuentos {
  const n: Recuentos = { terminos: 0, autores: 0, obras: 0, ediciones: 0, definiciones: 0, enPapelera: 0 }
  for (const tabla of TABLAS) for (const r of e[tabla].values()) n[r.borradoEn === null ? tabla : 'enPapelera']++
  return n
}

export interface RecuentosDeApuntes {
  versiculos: number
  familias: number
  /** Las que están enlazadas con alguna de sus palabras. */
  expresiones: number
  /** Los terminados. */
  capitulos: number
}

/** Cuánto se ve de lo que el dueño ha apuntado y no son fichas: lo mismo que enseñan la Biblia y las fichas de los términos. */
export function recuentosDeApuntes(calculo: Calculo): RecuentosDeApuntes {
  const { terminos, capitulos } = calculo.visto
  const consultas = crearConsultas(calculo)
  const cuenta = { versiculos: 0, familias: 0, expresiones: 0, capitulos: 0 }
  const enUnaFamiliaContada = new Set<Id>()
  for (const id of terminos.keys()) {
    cuenta.versiculos += consultas.versiculosDeTermino(id).length
    if (consultas.palabrasDe(id).length > 0) cuenta.expresiones++
    if (enUnaFamiliaContada.has(id)) continue
    const familia = consultas.familiaDe(id)
    if (familia.length > 0) cuenta.familias++
    for (const otro of familia) enUnaFamiliaContada.add(otro)
  }
  for (const { borradoEn } of capitulos.values()) if (borradoEn === null) cuenta.capitulos++
  return cuenta
}

/** Lo guardado, con los registros de cada tabla tal como salen de la base de datos. */
export function crudoDesdeTablas(filasDe: (tabla: TablaGuardada) => readonly { id: string }[]): Crudo {
  const tablas = TABLAS_DEL_CRUDO.map((tabla) => [tabla, new Map(filasDe(tabla).map((r) => [r.id, r]))] as const)
  // En la base solo escribe la app, y siempre desde un `Crudo`: en cada tabla hay lo que dice su tipo.
  return { clase: 'crudo', ...Object.fromEntries(tablas) } as unknown as Crudo
}
