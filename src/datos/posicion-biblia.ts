/**
 * El versículo en el que va el dueño, para «seguir donde lo dejé».
 *
 * Vive en este navegador (localStorage), no entre los datos: no viaja en las copias ni cuenta como un cambio que haya
 * que copiar. Nunca falla: si el navegador no deja guardar, o lo guardado no sirve, simplemente no se recuerda.
 */
import { existeRef, LIBROS, type Libro, type Ref } from '../dominio/biblia/libros'

export const CLAVE_POSICION = 'glosario-espiritual:biblia:posicion'

/** La posición guardada; null si no hay ninguna, está rota o es de un versículo que no existe. */
export function leerPosicion(almacen: Pick<Storage, 'getItem'> | null = almacenLocal(), libros: readonly Libro[] = LIBROS): Ref | null {
  try {
    const guardada = almacen?.getItem(CLAVE_POSICION)
    if (!guardada) return null
    const { libro, capitulo, versiculo } = JSON.parse(guardada) as Partial<Record<string, unknown>>
    if (typeof libro !== 'string' || typeof capitulo !== 'number' || typeof versiculo !== 'string') return null
    const ref: Ref = { libro, capitulo, versiculo }
    return existeRef(ref, libros) ? ref : null
  } catch {
    return null
  }
}

/** Guarda la posición, o la olvida con null. Si el versículo no existe, no cambia nada. */
export function guardarPosicion(
  ref: Ref | null,
  almacen: Pick<Storage, 'setItem' | 'removeItem'> | null = almacenLocal(),
  libros: readonly Libro[] = LIBROS,
): void {
  try {
    if (ref === null) almacen?.removeItem(CLAVE_POSICION)
    else if (existeRef(ref, libros)) almacen?.setItem(CLAVE_POSICION, JSON.stringify({ libro: ref.libro, capitulo: ref.capitulo, versiculo: ref.versiculo }))
  } catch {
    // Almacén lleno o bloqueado (p. ej., algunas ventanas privadas): al volver, no se recordará.
  }
}

function almacenLocal(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}
