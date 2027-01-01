/**
 * De qué término es el campo «Término» del formulario. El nombre no basta para saberlo: una definición puede estar en varios términos (el
 * formulario enseña uno, y los demás los conserva), otro se puede escribir casi igual («Inventó» e «invento», sin unir) y, mientras se
 * escribe, a cualquiera le pueden cambiar el nombre en otra pestaña o unirlo a otro.
 */
import { clave, comparar, limpiar } from '../../dominio/normalizar'
import type { Id, Termino } from '../../dominio/tipos'
import { vivos, type Estado } from '../../datos/estado'
import { porTexto } from '../../datos/nucleo/crudo'

/** El término que enseñaba el campo, con el nombre que tenía entonces: mientras nadie toque el nombre, es ese. */
export interface SuTermino {
  /** '' si no era ninguno: una definición nueva, sin término todavía. */
  id: Id | ''
  nombre: string
}

export const NINGUNO: SuTermino = { id: '', nombre: '' }

/** Lo que hay en el campo, y de qué término era. */
interface CampoTermino {
  termino: string
  suTermino: SuTermino
}

/** Un término en el que está una definición, y si en él es la preferida. */
export interface Puesta {
  termino: Termino
  preferida: boolean
}

/**
 * Los términos en los que está una definición, de la A a la Z. Si también está puesta en uno que no se ve porque está en la papelera, ese no
 * sale: el dueño no lo ve en el formulario, y al guardar no se lo quita nadie. De una definición que se fue a la papelera con ellos, los que
 * tenía: guardarla otra vez sin cambios no es cambiarle el término.
 */
export function terminosDe(e: Estado, definicionId: Id): Puesta[] {
  const enLaPapelera = e.definiciones.get(definicionId)?.borradoEn != null
  const suyos: Puesta[] = []
  for (const l of e.enlaces.values()) {
    if (l.definicionId !== definicionId || l.borradoEn !== null) continue
    const termino = e.terminos.get(l.terminoId)
    if (termino && (enLaPapelera || termino.borradoEn === null)) suyos.push({ termino, preferida: l.preferida })
  }
  return suyos.sort((a, b) => comparar(a.termino.nombre, b.termino.nombre) || porTexto(a.termino.id, b.termino.id))
}

/** El primero que vale, empezando por ese término y siguiendo por aquellos a los que se fue uniendo. */
function siguiendoSusUniones(e: Estado, id: Id | '', vale: (t: Termino) => boolean): Termino | undefined {
  const pasados = new Set<Id>()
  for (let t = e.terminos.get(id); t && !pasados.has(t.id); t = e.terminos.get(t.unidoA ?? '')) {
    if (vale(t)) return t
    pasados.add(t.id)
  }
  return undefined
}

/** Cuál de los términos de la definición (`suyos`) es el del campo. Undefined si la definición ya no está en él. */
export function elDelCampo(e: Estado, suyos: readonly Puesta[], suTermino: SuTermino): Puesta | undefined {
  const deCual = (t: Termino) => suyos.find((x) => x.termino.id === t.id)
  const t = siguiendoSusUniones(e, suTermino.id, (x) => deCual(x) !== undefined)
  return t && deCual(t)
}

/**
 * El término escrito en el campo, si ya existe. Si no se ha tocado el nombre, el que era. Si se ha escrito otro, el que se llame exactamente
 * así; si no lo hay, el que se escriba igual salvo en las tildes y las mayúsculas, y entre varios de esos, antes uno en el que ya está.
 */
export function terminoEscrito(e: Estado, { termino, suTermino }: CampoTermino, suyos: readonly Puesta[] = []): Termino | undefined {
  const nombre = limpiar(termino)
  if (!nombre) return undefined
  const elQueEra = siguiendoSusUniones(e, suTermino.id, (t) => t.borradoEn === null)
  if (elQueEra && nombre === limpiar(suTermino.nombre)) return elQueEra
  const candidatos = [...(elQueEra ? [elQueEra] : []), ...suyos.map((x) => x.termino), ...vivos(e, 'terminos')]
  const k = clave(nombre)
  return candidatos.find((t) => t.nombre === nombre) ?? (k ? candidatos.find((t) => clave(t.nombre) === k) : undefined)
}
