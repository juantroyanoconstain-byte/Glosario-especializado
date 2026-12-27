/**
 * Lo que se elige para este aparato (cómo se ve la app, el atajo del buscador). Se guarda en el navegador (localStorage),
 * no entre los datos del glosario: ni va en las copias ni cuenta como un cambio que haya que copiar.
 *
 * Nunca falla: si el navegador no deja usarlo (algunas ventanas privadas), es como si no se hubiera elegido nada.
 */

function almacenLocal(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** Lo que se eligió, o null si no se eligió nada o no se puede saber. */
export function leerEleccion(clave: string, almacen: Pick<Storage, 'getItem'> | null = almacenLocal()): string | null {
  try {
    return almacen?.getItem(clave) ?? null
  } catch {
    return null
  }
}

/** Guarda lo elegido; con null, lo olvida. Devuelve false si el navegador no deja: al volver a abrir la app no estará. */
export function guardarEleccion(
  clave: string,
  valor: string | null,
  almacen: Pick<Storage, 'setItem' | 'removeItem'> | null = almacenLocal(),
): boolean {
  try {
    if (!almacen) return false
    if (valor === null) almacen.removeItem(clave)
    else almacen.setItem(clave, valor)
    return true
  } catch {
    return false
  }
}
