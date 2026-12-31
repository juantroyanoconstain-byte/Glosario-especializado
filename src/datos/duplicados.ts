import { clave, comparar } from '../dominio/normalizar'
import type { FichaPorTabla, Id } from '../dominio/tipos'
import { vivos } from './estado'
import { claveDeFicha } from './nucleo/crudo'
import type { Calculo } from './nucleo/tipos'

export interface GrupoDuplicados {
  tabla: 'terminos' | 'autores' | 'obras'
  /** Nombre visible del primero, para mostrar el grupo. */
  nombre: string
  ids: Id[]
}

function agrupar<R extends { id: Id; creadoEn: number }>(
  tabla: GrupoDuplicados['tabla'],
  registros: R[],
  claveDe: (r: R) => string,
  nombreDe: (r: R) => string,
): GrupoDuplicados[] {
  const grupos = new Map<string, R[]>()
  for (const r of registros) {
    const k = claveDe(r)
    if (!k) continue
    const g = grupos.get(k)
    if (g) g.push(r)
    else grupos.set(k, [r])
  }
  const salida: GrupoDuplicados[] = []
  for (const g of grupos.values()) {
    if (g.length < 2) continue
    g.sort((a, b) => a.creadoEn - b.creadoEn || (a.id < b.id ? -1 : 1))
    salida.push({ tabla, nombre: nombreDe(g[0]!), ids: g.map((r) => r.id) })
  }
  return salida.sort((a, b) => comparar(a.nombre, b.nombre))
}

/**
 * Posibles duplicados: términos o autores con el mismo nombre normalizado,
 * y obras con el mismo título normalizado y el mismo nombre de autor.
 * No cuentan los que están en la papelera, aunque se vean porque algo los usa: no se pueden unir sin restaurarlos.
 */
export function posiblesDuplicados({ visto, derivado }: Calculo): GrupoDuplicados[] {
  const suyos = <T extends GrupoDuplicados['tabla']>(tabla: T): FichaPorTabla[T][] =>
    vivos(visto, tabla).filter((r) => !derivado.porNecesidad.has(claveDeFicha(tabla, r.id)))
  const nombreAutor = (id: Id | null) => (id ? clave(visto.autores.get(id)?.nombre ?? '') : '')
  return [
    ...agrupar('terminos', suyos('terminos'), (t) => clave(t.nombre), (t) => t.nombre),
    ...agrupar('autores', suyos('autores'), (a) => clave(a.nombre), (a) => a.nombre),
    ...agrupar(
      'obras',
      suyos('obras'),
      (o) => `${clave(o.titulo)}\u0000${nombreAutor(o.autorId)}`,
      (o) => o.titulo,
    ),
  ]
}
