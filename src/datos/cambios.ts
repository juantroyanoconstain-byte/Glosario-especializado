/**
 * Lo que hay que escribir en la base de datos para pasar de lo guardado a lo guardado de después: tabla a tabla, los registros
 * que se ponen y los que se quitan. Los registros no se modifican nunca, así que casi siempre basta con ver si son el mismo
 * objeto; si no lo son (una copia que se importa trae los suyos), se mira si dicen lo mismo: entonces no hay nada que escribir.
 */
import { iguales, TABLAS_DEL_CRUDO } from './nucleo/crudo'
import type { Crudo } from './nucleo/tipos'

export type TablaGuardada = (typeof TABLAS_DEL_CRUDO)[number]

export interface CambiosDeTabla {
  tabla: TablaGuardada
  poner: readonly { id: string }[]
  quitar: readonly string[]
}

/** Solo las tablas en las que cambia algo. Vacío: dicen lo mismo. */
export function diferencias(antes: Crudo, despues: Crudo): CambiosDeTabla[] {
  return TABLAS_DEL_CRUDO.flatMap((tabla) => {
    const a: ReadonlyMap<string, { id: string }> = antes[tabla]
    const b: ReadonlyMap<string, { id: string }> = despues[tabla]
    if (a === b) return []
    const poner = [...b.values()].filter((r) => !iguales(a.get(r.id), r))
    const quitar = [...a.keys()].filter((id) => !b.has(id))
    return poner.length + quitar.length > 0 ? [{ tabla, poner, quitar }] : []
  })
}
