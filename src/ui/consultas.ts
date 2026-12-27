import type { CuentaDefiniciones } from '../dominio/datos-termino'
import { valorOrden } from '../dominio/fechas'
import { comparar, slug } from '../dominio/normalizar'
import type { Definicion, Id, Termino } from '../dominio/tipos'
import { autorDe, estaDocumentada, faltantes, fechaEfectiva, type Problema } from '../dominio/validacion'
import type { Repositorio } from '../datos/repositorio'
import type { Ruta } from './rutas'

/** Datos derivados (qué está documentado, qué es borrador, índice A–Z…), recalculados solo cuando cambian los datos. */
export interface Indice {
  /** Definiciones documentadas por término, ya ordenadas (preferida primero y luego cronológico). */
  documentadasPor: Map<Id, Definicion[]>
  /** Definiciones vivas que aún no están documentadas, con lo que les falta. */
  borradores: { definicion: Definicion; faltan: Problema[] }[]
  /** Cuántas de esas tiene cada término (los que no tienen ninguna no están). */
  borradoresPor: Map<Id, number>
  /** Términos con al menos una definición documentada, en orden alfabético. */
  terminosIndice: Termino[]
  /** Términos vivos sin ninguna definición (ni documentada ni en borrador). */
  terminosSinDefiniciones: Termino[]
  porSlug: Map<string, Termino[]>
}

let cache: { repo: Repositorio; version: number; indice: Indice } | null = null

export function ordenarDefiniciones(defs: Definicion[], repo: Repositorio, inverso = false): Definicion[] {
  const f = repo.fuentes
  const clave = (d: Definicion) => valorOrden(fechaEfectiva(d, f))
  return [...defs].sort((a, b) => {
    if (a.preferida !== b.preferida) return a.preferida ? -1 : 1
    const fa = clave(a)
    const fb = clave(b)
    if (fa !== fb) {
      // Las fechas desconocidas van siempre al final, también en orden inverso.
      if (fa === Number.POSITIVE_INFINITY) return 1
      if (fb === Number.POSITIVE_INFINITY) return -1
      return inverso ? fb - fa : fa - fb
    }
    const porAutor = comparar(autorDe(a, f)?.nombre ?? '', autorDe(b, f)?.nombre ?? '')
    return porAutor || a.creadoEn - b.creadoEn
  })
}

export function indice(repo: Repositorio): Indice {
  if (cache && cache.repo === repo && cache.version === repo.version) return cache.indice
  const e = repo.estado
  const f = repo.fuentes
  const documentadasPor = new Map<Id, Definicion[]>()
  const borradores: Indice['borradores'] = []
  for (const d of e.definiciones.values()) {
    if (d.borradoEn !== null) continue
    if (estaDocumentada(d, f)) {
      const lista = documentadasPor.get(d.terminoId)
      if (lista) lista.push(d)
      else documentadasPor.set(d.terminoId, [d])
    } else {
      borradores.push({ definicion: d, faltan: faltantes(d, f) })
    }
  }
  for (const [id, lista] of documentadasPor) documentadasPor.set(id, ordenarDefiniciones(lista, repo))

  const terminosIndice: Termino[] = []
  const terminosSinDefiniciones: Termino[] = []
  const borradoresPor = new Map<Id, number>()
  for (const { definicion: d } of borradores) borradoresPor.set(d.terminoId, (borradoresPor.get(d.terminoId) ?? 0) + 1)
  const porSlug = new Map<string, Termino[]>()
  for (const t of e.terminos.values()) {
    if (t.borradoEn !== null) continue
    if (documentadasPor.has(t.id)) terminosIndice.push(t)
    else if (!borradoresPor.has(t.id)) terminosSinDefiniciones.push(t)
    const s = slug(t.nombre)
    const lista = porSlug.get(s)
    if (lista) lista.push(t)
    else porSlug.set(s, [t])
  }
  terminosIndice.sort((a, b) => comparar(a.nombre, b.nombre))
  terminosSinDefiniciones.sort((a, b) => comparar(a.nombre, b.nombre))
  borradores.sort((a, b) =>
    comparar(e.terminos.get(a.definicion.terminoId)?.nombre ?? '', e.terminos.get(b.definicion.terminoId)?.nombre ?? '') ||
    b.definicion.actualizadoEn - a.definicion.actualizadoEn,
  )
  const resultado: Indice = { documentadasPor, borradores, borradoresPor, terminosIndice, terminosSinDefiniciones, porSlug }
  cache = { repo, version: repo.version, indice: resultado }
  return resultado
}

/** Lo pendiente en «Borradores»: definiciones incompletas y términos sin ninguna definición (cada cosa una sola vez). */
export function cuentaPendientes(ind: Indice): number {
  return ind.borradores.length + ind.terminosSinDefiniciones.length
}

/** Cuántas definiciones tiene un término, y de qué clase. (Las familias de términos aún no existen.) */
export function cuentaDe(t: Termino, repo: Repositorio): CuentaDefiniciones {
  const ind = indice(repo)
  return { documentadas: ind.documentadasPor.get(t.id)?.length ?? 0, borradores: ind.borradoresPor.get(t.id) ?? 0, enSuFamilia: 0 }
}

/** Los que faltan de cada índice: ordenarlos cuesta, y se piden varias veces por pantalla. */
const faltanDe = new WeakMap<Indice, Termino[]>()

/** Los términos que aún no tienen ninguna definición documentada, de la A a la Z. */
export function terminosQueFaltan(repo: Repositorio): Termino[] {
  const ind = indice(repo)
  let faltan = faltanDe.get(ind)
  if (!faltan) {
    faltan = [...repo.estado.terminos.values()].filter((t) => t.borradoEn === null && !ind.documentadasPor.has(t.id))
    faltan.sort((a, b) => comparar(a.nombre, b.nombre))
    faltanDe.set(ind, faltan)
  }
  return faltan
}

/** Los definidos y, con ellos, esos otros: todos de la A a la Z. */
export function terminosDefinidosY(otros: readonly Termino[], repo: Repositorio): Termino[] {
  const { terminosIndice } = indice(repo)
  // Son dos listas ya ordenadas: ordenarlas juntas cuesta poco más que recorrerlas.
  return otros.length ? [...terminosIndice, ...otros].sort((a, b) => comparar(a.nombre, b.nombre)) : terminosIndice
}

/** Enlace legible del término; si hay otro con el mismo enlace, se usa su identificador. */
export function slugDe(t: Termino, repo: Repositorio): string {
  const s = slug(t.nombre)
  const mismos = indice(repo).porSlug.get(s)
  return s && mismos && mismos.length === 1 ? s : t.id
}

/**
 * Los términos a los que lleva un enlace: casi siempre uno. Pueden ser varios si sus nombres se escriben casi igual
 * («Sión» y «sion»): los enlaces de la app llevan entonces el identificador, pero uno guardado de antes, no.
 */
export function terminosDeSlug(s: string, repo: Repositorio): Termino[] {
  const porId = repo.estado.terminos.get(s)
  if (porId && porId.borradoEn === null) return [porId]
  return indice(repo).porSlug.get(slug(s)) ?? []
}

export function terminoDeSlug(s: string, repo: Repositorio): Termino | undefined {
  return terminosDeSlug(s, repo)[0]
}

/** Si esa pantalla sigue teniendo algo que enseñar: no es la de algo que se ha borrado. */
export function sigueExistiendo(ruta: Ruta, repo: Repositorio): boolean {
  const e = repo.estado
  const vivo = (r: { borradoEn: number | null } | undefined) => r?.borradoEn === null
  switch (ruta.vista) {
    case 'termino':
      return terminoDeSlug(ruta.slug, repo) !== undefined
    case 'nueva':
      return !ruta.terminoId || vivo(e.terminos.get(ruta.terminoId))
    case 'definicion':
      return vivo(e.definiciones.get(ruta.id))
    case 'autor':
      return vivo(e.autores.get(ruta.id))
    case 'editar':
      return vivo(e[ruta.tabla].get(ruta.id))
    case 'no-encontrada':
      return false
    default:
      return true
  }
}
