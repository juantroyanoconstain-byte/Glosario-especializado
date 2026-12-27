import { clave, comparar } from '../dominio/normalizar'
import type { Id } from '../dominio/tipos'
import { vivos, type Estado } from './estado'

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
 */
export function posiblesDuplicados(e: Estado): GrupoDuplicados[] {
  const nombreAutor = (id: Id | null) => (id ? clave(e.autores.get(id)?.nombre ?? '') : '')
  return [
    ...agrupar('terminos', vivos(e, 'terminos'), (t) => clave(t.nombre), (t) => t.nombre),
    ...agrupar('autores', vivos(e, 'autores'), (a) => clave(a.nombre), (a) => a.nombre),
    ...agrupar(
      'obras',
      vivos(e, 'obras'),
      (o) => `${clave(o.titulo)}\u0000${nombreAutor(o.autorId)}`,
      (o) => o.titulo,
    ),
  ]
}
