/**
 * Una copia de lo guardado cuando el glosario no se puede abrir (p. ej., si al actualizar desde la 1.0.0 no cabe la instantánea de antes):
 * así el dueño no se queda sin sus datos hasta que se arregle. Se lee tal como está, sin cambiar nada.
 */
import { copiaDesdeVolcado, volcar } from './apertura'
import { FORMATO_DE_VERSION_BD, NOMBRE_BD } from './bd'
import { leerCopia, textoCopia, type Copia } from './formato2'
import { TABLAS_DEL_CRUDO } from './nucleo/crudo'

/**
 * El contenido del archivo, en el formato que exportaba la versión que guardó los datos (así, los de la 1.0.0 también los lee ella). O null
 * si no hay nada guardado o no se puede hacer una copia buena: o no se dejan leer, o los guardó una versión más nueva, y de lo suyo no se
 * sabe todo, o esta misma versión no podría traer ese archivo.
 */
export async function copiaSinAbrir(ahora: Date, nombre: string = NOMBRE_BD): Promise<string | null> {
  try {
    const { version, tablas } = await volcar(nombre)
    const formato = FORMATO_DE_VERSION_BD[version]
    if (formato === undefined) return null
    const { copia, crudo } = await copiaDesdeVolcado(tablas, version, ahora)
    if (TABLAS_DEL_CRUDO.every((tabla) => crudo[tabla].size === 0)) return null
    const texto = formato === 1 ? `${JSON.stringify(copia, null, 2)}\n` : textoCopia(copia as Copia)
    return (await leerCopia(texto)).ok ? texto : null
  } catch {
    return null
  }
}
