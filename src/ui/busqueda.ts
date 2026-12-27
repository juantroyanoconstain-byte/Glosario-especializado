/**
 * Une el buscador con los datos de la app: qué se indexa, cuándo se reconstruye el índice y cómo
 * se agrupan los resultados (términos, autores, definiciones y, aparte, borradores).
 */
import { crearBuscador, type Buscador, type DocumentoBusqueda } from '../busqueda/buscador'
import type { Autor, Definicion, Id, Termino } from '../dominio/tipos'
import { autorDe, obraDe } from '../dominio/validacion'
import type { Repositorio } from '../datos/repositorio'
import { indice } from './consultas'

/** Lo que el buscador encuentra en «Borradores»: una definición incompleta o un término sin definiciones documentadas. */
export type ResultadoBorrador = { tipo: 'definicion'; definicion: Definicion } | { tipo: 'termino'; termino: Termino }

export interface Grupo<T> {
  elementos: T[]
  /** Cuántos hay en total (se muestran como mucho `limite`). */
  total: number
}

export interface ResultadosBusqueda {
  terminos: Grupo<Termino>
  autores: Grupo<Autor>
  definiciones: Grupo<Definicion>
  borradores: Grupo<ResultadoBorrador>
  total: number
  /** Las palabras encontradas en cada uno (por su identificador), para señalarlas. */
  palabras: Map<Id, ReadonlySet<string>>
}

function* documentosDe(repo: Repositorio): Generator<DocumentoBusqueda> {
  const e = repo.estado
  const f = repo.fuentes
  const ind = indice(repo)
  const enIndice = new Set(ind.terminosIndice.map((t) => t.id))
  const sinDefiniciones = new Set(ind.terminosSinDefiniciones.map((t) => t.id))
  for (const t of e.terminos.values()) {
    if (t.borradoEn !== null) continue
    // Como en «Borradores», cada cosa pendiente sale una sola vez: un término que solo tiene borradores
    // se encuentra a través de ellos (llevan su nombre y sus variantes).
    if (!enIndice.has(t.id) && !sinDefiniciones.has(t.id)) continue
    yield {
      id: `t:${t.id}`,
      tipo: enIndice.has(t.id) ? 'termino' : 'termino-sin-documentar',
      refId: t.id,
      termino: t.nombre,
      variantes: t.variantes.join(' '),
    }
  }
  for (const a of e.autores.values()) {
    if (a.borradoEn !== null) continue
    yield { id: `a:${a.id}`, tipo: 'autor', refId: a.id, autor: a.nombre }
  }
  const documentadas = new Set<string>()
  for (const lista of ind.documentadasPor.values()) for (const d of lista) documentadas.add(d.id)
  for (const d of e.definiciones.values()) {
    if (d.borradoEn !== null) continue
    const t = e.terminos.get(d.terminoId)
    yield {
      id: `d:${d.id}`,
      tipo: documentadas.has(d.id) ? 'definicion' : 'borrador',
      refId: d.id,
      termino: t?.nombre ?? '',
      variantes: t?.variantes.join(' ') ?? '',
      acepcion: d.acepcion,
      autor: autorDe(d, f)?.nombre ?? '',
      obra: obraDe(d, f)?.titulo ?? '',
      cita: d.cita,
    }
  }
}

let cache: { repo: Repositorio; version: number; buscador: Buscador } | null = null

/** El buscador de los datos actuales (se reconstruye solo cuando cambian los datos). */
export function buscadorDe(repo: Repositorio): Buscador {
  if (cache && cache.repo === repo && cache.version === repo.version) return cache.buscador
  const t0 = performance.now()
  const buscador = crearBuscador(documentosDe(repo))
  cache = { repo, version: repo.version, buscador }
  // Cuánto tardó en construirse el índice, con la API de rendimiento del navegador: lo anota la prueba de rendimiento
  // con 5.000 definiciones (tests/e2e/consulta.spec.ts). Solo se guarda la última medida, para que no se acumulen.
  // Medir es opcional: si el navegador no sabe hacerlo, se busca igual.
  try {
    performance.clearMeasures('glosario:indice')
    performance.measure('glosario:indice', { start: t0 })
  } catch {
    // Sin medida.
  }
  return buscador
}

/** Construye el índice de búsqueda cuando el navegador esté desocupado, para que la primera búsqueda sea rápida. */
export function prepararBuscador(repo: Repositorio): void {
  const tarea = () => {
    buscadorDe(repo)
  }
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(tarea, { timeout: 3000 })
  else window.setTimeout(tarea, 200)
}

function grupo<T>(): Grupo<T> {
  return { elementos: [], total: 0 }
}

function anadir<T>(g: Grupo<T>, x: T | undefined, limite: number): void {
  if (x === undefined) return
  g.total++
  if (g.elementos.length < limite) g.elementos.push(x)
}

/** Busca y agrupa: términos, autores y definiciones documentadas; aparte, los borradores. */
export function buscar(repo: Repositorio, consulta: string, limite = 20): ResultadosBusqueda {
  const e = repo.estado
  const palabras: ResultadosBusqueda['palabras'] = new Map()
  const r: ResultadosBusqueda = { terminos: grupo(), autores: grupo(), definiciones: grupo(), borradores: grupo(), total: 0, palabras }
  for (const c of buscadorDe(repo).buscar(consulta)) {
    palabras.set(c.refId, new Set(c.palabras))
    switch (c.tipo) {
      case 'termino':
        anadir(r.terminos, e.terminos.get(c.refId), limite)
        break
      case 'autor':
        anadir(r.autores, e.autores.get(c.refId), limite)
        break
      case 'definicion':
        anadir(r.definiciones, e.definiciones.get(c.refId), limite)
        break
      case 'borrador': {
        const d = e.definiciones.get(c.refId)
        anadir(r.borradores, d && { tipo: 'definicion', definicion: d }, limite)
        break
      }
      case 'termino-sin-documentar': {
        const t = e.terminos.get(c.refId)
        anadir(r.borradores, t && { tipo: 'termino', termino: t }, limite)
        break
      }
    }
  }
  r.total = r.terminos.total + r.autores.total + r.definiciones.total + r.borradores.total
  return r
}
