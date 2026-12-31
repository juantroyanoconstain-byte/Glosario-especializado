/**
 * Una definición que se quedó a medias en su formulario (lo anotado: ver formularios.ts), leída como la necesita el de ahora. La 1.0.0
 * anotaba su término por el nombre, uno solo, y si ella era la preferida; ahora puede ir en varios, y la preferida se dice de cada uno. Lo
 * demás no ha cambiado y se deja tal cual, letra a letra: aquí no se limpia ni se comprueba lo escrito.
 *
 * El formulario de ahora anota lo mismo y, además, `terminos`. Con uno o con varios se lee por aquí: el formato ya no tiene que cambiar.
 */
import type { Id } from '../dominio/tipos'
import { idDeTerminoValido } from './nucleo/limites'

/** Un término de la definición que se está escribiendo. */
export interface TerminoEscrito {
  /** El registrado que es, o null si solo se sabe cómo se escribió: uno nuevo, o el que se llame así. */
  id: Id | null
  /** Tal como se escribió. */
  nombre: string
  /** Si la definición es la preferida en él. */
  preferida: boolean
}

export interface DefinicionAMedias {
  /** Lo escrito en cada campo. */
  [campo: string]: unknown
  /** Al menos uno, aunque esté por escribir. */
  terminos: TerminoEscrito[]
  /** Si se corregía una ya guardada: cómo estaba al empezar a escribir. */
  base?: DefinicionAMedias
}

type Anotado = Readonly<Record<string, unknown>>
const esObjeto = (x: unknown): x is Anotado => typeof x === 'object' && x !== null && !Array.isArray(x)

/**
 * Lo anotado (`leido`), o null si no es de este formulario. `suyos`: los términos en los que está ahora la definición que se corregía.
 * Si en el formulario no se tocó el término, es ese, aunque entretanto le hayan cambiado el nombre: por el nombre se podría dar con otro.
 */
export function definicionAMedias(leido: unknown, suyos: readonly { id: Id; nombre: string }[] = []): DefinicionAMedias | null {
  if (!esObjeto(leido) || leido['v'] !== 1) return null
  const { base, ...escrito } = leido
  if (!esObjeto(base)) return { ...escrito, terminos: terminosDe(escrito, null) }
  const [unico, ...mas] = suyos
  const elDeAntes = (mas.length === 0 ? unico : suyos.find((t) => t.nombre === base['termino']))?.id ?? null
  return {
    ...escrito,
    terminos: terminosDe(escrito, escrito['termino'] === base['termino'] ? elDeAntes : null),
    base: { ...base, terminos: terminosDe(base, elDeAntes) },
  }
}

/** `id`: de cuál es el nombre que anotaba la 1.0.0, si se sabe. */
function terminosDe({ terminos, termino, preferida }: Anotado, id: Id | null): TerminoEscrito[] {
  const buenos = Array.isArray(terminos) ? terminos.filter(esTerminoEscrito) : []
  if (buenos.length > 0) return buenos
  return [{ id, nombre: typeof termino === 'string' ? termino : '', preferida: preferida === true }]
}

function esTerminoEscrito(x: unknown): x is TerminoEscrito {
  return esObjeto(x) && (x['id'] === null || idDeTerminoValido(x['id'])) && typeof x['nombre'] === 'string' && typeof x['preferida'] === 'boolean'
}
