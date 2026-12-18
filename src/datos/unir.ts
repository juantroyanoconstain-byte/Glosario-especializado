/**
 * «Unir» posibles duplicados: queda uno, recibe lo que colgaba de los otros y los otros van a la papelera
 * (desde donde se pueden restaurar).
 */
import { clave } from '../dominio/normalizar'
import type { Id, RegistroPorTabla } from '../dominio/tipos'
import { clonarEstado, mapa, vivos, type Estado } from './estado'
import type { GrupoDuplicados } from './duplicados'
import { ErrorOperacion, limpiarAutor, limpiarTermino, mandarAPapelera } from './operaciones'
import type { Reloj } from './reloj'

export type TablaUnible = GrupoDuplicados['tabla']

export interface InformeUnion {
  /** Definiciones que pasaron al que se queda (al unir términos u obras). */
  definiciones: number
  /** Obras que pasaron al que se queda (al unir autores). */
  obras: number
  /** Ediciones que pasaron a la obra que se queda (al unir obras). */
  ediciones: number
  /** Cuántos fueron a la papelera. */
  aPapelera: number
}

const QUE: Record<TablaUnible, { uno: string; el: string }> = {
  terminos: { uno: 'término', el: 'El término' },
  autores: { uno: 'autor', el: 'El autor' },
  obras: { uno: 'obra', el: 'La obra' },
}

/**
 * - Términos: las definiciones vivas de los otros pasan al que se queda (si ya tiene una «preferida» para la
 *   misma acepción, la que llega deja de serlo) y sus variantes se añaden a las suyas.
 * - Autores: las obras vivas de los otros (como autor o «promulgado por») pasan al que se queda, y sus tipos
 *   se añaden a los suyos.
 * - Obras: las definiciones y ediciones vivas de las otras pasan a la que se queda.
 * Nada más del que se queda cambia. No modifica `e`.
 */
export function unir(
  e: Estado,
  tabla: TablaUnible,
  conservarId: Id,
  otrosIds: Id[],
  reloj: Reloj,
): { nuevo: Estado; informe: InformeUnion } {
  const otros = [...new Set(otrosIds)].filter((id) => id !== conservarId)
  if (otros.length === 0) throw new ErrorOperacion('Para unir hacen falta al menos dos.')
  for (const id of [conservarId, ...otros]) {
    const r = mapa(e, tabla).get(id)
    if (!r) throw new ErrorOperacion(`Un ${QUE[tabla].uno} de este grupo ya no existe: quizá se borró en otra pestaña.`)
    if (r.borradoEn !== null) throw new ErrorOperacion(`Un ${QUE[tabla].uno} de este grupo está en la papelera: restáuralo o vuelve a mirar los duplicados.`)
  }
  const esOtro = new Set(otros)
  let nuevo = clonarEstado(e)
  const informe: InformeUnion = { definiciones: 0, obras: 0, ediciones: 0, aPapelera: 0 }

  if (tabla === 'terminos') {
    const conPreferida = new Set<string>()
    for (const d of vivos(nuevo, 'definiciones')) if (d.terminoId === conservarId && d.preferida) conPreferida.add(clave(d.acepcion))
    for (const d of vivos(nuevo, 'definiciones')) {
      if (!esOtro.has(d.terminoId)) continue
      const k = clave(d.acepcion)
      const preferida = d.preferida && !conPreferida.has(k)
      if (preferida) conPreferida.add(k)
      nuevo.definiciones.set(d.id, { ...d, terminoId: conservarId, preferida, actualizadoEn: reloj(d.actualizadoEn + 1) })
      informe.definiciones++
    }
    const t = nuevo.terminos.get(conservarId)!
    const extra = otros.flatMap((id) => {
      const o = nuevo.terminos.get(id)!
      return [o.nombre, ...o.variantes]
    })
    const variantes = limpiarTermino({ nombre: t.nombre, variantes: [...t.variantes, ...extra] }).variantes
    if (variantes.length !== t.variantes.length) nuevo.terminos.set(t.id, { ...t, variantes, actualizadoEn: reloj(t.actualizadoEn + 1) })
  }

  if (tabla === 'autores') {
    for (const o of vivos(nuevo, 'obras')) {
      const autor = o.autorId !== null && esOtro.has(o.autorId)
      const promulgador = o.promulgadoPorId !== null && esOtro.has(o.promulgadoPorId)
      if (!autor && !promulgador) continue
      nuevo.obras.set(o.id, {
        ...o,
        autorId: autor ? conservarId : o.autorId,
        promulgadoPorId: promulgador ? conservarId : o.promulgadoPorId,
        actualizadoEn: reloj(o.actualizadoEn + 1),
      })
      informe.obras++
    }
    const a = nuevo.autores.get(conservarId)!
    const tipos = limpiarAutor({ ...a, tipos: [...a.tipos, ...otros.flatMap((id) => nuevo.autores.get(id)!.tipos)] }).tipos
    if (tipos.length !== a.tipos.length) nuevo.autores.set(a.id, { ...a, tipos, actualizadoEn: reloj(a.actualizadoEn + 1) })
  }

  if (tabla === 'obras') {
    for (const d of vivos(nuevo, 'definiciones')) {
      if (d.obraId === null || !esOtro.has(d.obraId)) continue
      nuevo.definiciones.set(d.id, { ...d, obraId: conservarId, actualizadoEn: reloj(d.actualizadoEn + 1) })
      informe.definiciones++
    }
    for (const x of vivos(nuevo, 'ediciones')) {
      if (!esOtro.has(x.obraId)) continue
      nuevo.ediciones.set(x.id, { ...x, obraId: conservarId, actualizadoEn: reloj(x.actualizadoEn + 1) })
      informe.ediciones++
    }
  }

  // Ya no cuelga nada vivo de los otros: van a la papelera solos (sin arrastrar nada).
  for (const id of otros) {
    nuevo = mandarAPapelera(nuevo, tabla, id, reloj).nuevo
    informe.aPapelera++
  }
  return { nuevo, informe }
}

/** El que se propone conservar en un grupo: el que más cosas tiene; en empate, el más antiguo. */
export function propuestaConservar(e: Estado, grupo: GrupoDuplicados): Id {
  const uso = (id: Id): number => {
    switch (grupo.tabla) {
      case 'terminos':
        return vivos(e, 'definiciones').filter((d) => d.terminoId === id).length
      case 'autores':
        return vivos(e, 'obras').filter((o) => o.autorId === id || o.promulgadoPorId === id).length
      case 'obras':
        return vivos(e, 'definiciones').filter((d) => d.obraId === id).length
    }
  }
  let mejor = grupo.ids[0]!
  for (const id of grupo.ids.slice(1)) if (uso(id) > uso(mejor)) mejor = id
  return mejor
}

export type RegistroUnible = RegistroPorTabla[TablaUnible]
