/**
 * Une el buscador con los datos de la app: qué se indexa, cuándo se pone al día el índice y cómo
 * se agrupan los resultados (términos, autores, definiciones y, aparte, borradores).
 *
 * Se encuentran todos los términos, también los que aún no tienen ninguna definición: al enseñarlos, su dato dice cuáles son (`cuentaDe`).
 */
import { crearBuscador, type Buscador, type Coincidencia, type DocumentoBusqueda } from '../busqueda/buscador'
import { comparar } from '../dominio/normalizar'
import type { Autor, Definicion, Id, Termino } from '../dominio/tipos'
import { autorDe, obraDe } from '../dominio/validacion'
import { fuentesDe, vivos } from '../datos/estado'
import { porTexto } from '../datos/nucleo/crudo'
import type { Calculo } from '../datos/nucleo/tipos'
import { indice, terminosDeDefinicion, type ConFoto } from './consultas'

export interface Grupo<T> {
  elementos: T[]
  /** Cuántos hay en total (se muestran como mucho `limite`). */
  total: number
}

/** Una definición sale una sola vez, aunque esté en varios términos y se haya encontrado por el nombre de todos. */
export interface ResultadosBusqueda {
  terminos: Grupo<Termino>
  autores: Grupo<Autor>
  definiciones: Grupo<Definicion>
  borradores: Grupo<Definicion>
  total: number
  /** Las palabras encontradas en cada uno de los que se enseñan (por su identificador), para señalarlas. */
  palabras: Map<Id, ReadonlySet<string>>
}

/** Todo lo que se ve. Va en el orden en que se enseñaría en una lista: es el que decide entre dos resultados igual de buenos. */
function* documentosDe(repo: ConFoto): Generator<DocumentoBusqueda> {
  const { visto } = repo.foto.calculo
  const f = fuentesDe(visto)
  const ind = indice(repo)
  const nombres = (terminos: readonly Termino[]) => ({
    termino: terminos.map((t) => t.nombre).join(' '),
    variantes: terminos.flatMap((t) => t.variantes).join(' '),
  })
  const deDefinicion = (tipo: 'definicion' | 'borrador', d: Definicion, terminos: readonly Termino[]): DocumentoBusqueda => ({
    id: `d:${d.id}`,
    tipo,
    refId: d.id,
    ...nombres(terminos),
    acepcion: d.acepcion,
    autor: autorDe(d, f)?.nombre ?? '',
    obra: obraDe(d, f)?.titulo ?? '',
    cita: d.cita,
  })
  for (const t of ind.terminos) yield { id: `t:${t.id}`, tipo: 'termino', refId: t.id, ...nombres([t]) }
  const autores = vivos(visto, 'autores').sort((a, b) => comparar(a.nombre, b.nombre) || a.creadoEn - b.creadoEn || porTexto(a.id, b.id))
  for (const a of autores) yield { id: `a:${a.id}`, tipo: 'autor', refId: a.id, autor: a.nombre }
  for (const d of ind.documentadas.values()) yield deDefinicion('definicion', d, terminosDeDefinicion(d.id, repo))
  for (const { definicion, terminos } of ind.borradores) yield deDefinicion('borrador', definicion, terminos)
}

const buscadores = new WeakMap<ConFoto, { calculo: Calculo; buscador: Buscador }>()

/** El buscador de los datos actuales. Se hace la primera vez que hace falta, y se pone al día cuando cambian los datos. */
export function buscadorDe(repo: ConFoto): Buscador {
  const { calculo } = repo.foto
  const anterior = buscadores.get(repo)
  if (anterior?.calculo === calculo) return anterior.buscador
  const t0 = performance.now()
  let buscador = anterior?.buscador
  if (buscador) buscador.poner(documentosDe(repo))
  else buscador = crearBuscador(documentosDe(repo))
  buscadores.set(repo, { calculo, buscador })
  // Cuánto tardó en estar listo el índice, con la API de rendimiento del navegador: lo anota la prueba de rendimiento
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

/** Prepara el índice de búsqueda cuando el navegador esté desocupado, para que la primera búsqueda sea rápida. */
export function prepararBuscador(repo: ConFoto): void {
  const tarea = () => {
    buscadorDe(repo)
  }
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(tarea, { timeout: 3000 })
  else window.setTimeout(tarea, 200)
}

/** Busca y agrupa: términos, autores y definiciones documentadas; aparte, los borradores. */
export function buscar(repo: ConFoto, consulta: string, limite = 20): ResultadosBusqueda {
  const { visto } = repo.foto.calculo
  const grupo = <T>(): Grupo<T> => ({ elementos: [], total: 0 })
  const r: ResultadosBusqueda = { terminos: grupo(), autores: grupo(), definiciones: grupo(), borradores: grupo(), total: 0, palabras: new Map() }
  const anadir = <T>(g: Grupo<T>, x: T | undefined, { refId, palabras }: Coincidencia): void => {
    if (x === undefined) return
    g.total++
    if (g.elementos.length >= limite) return
    g.elementos.push(x)
    r.palabras.set(refId, new Set(palabras))
  }
  for (const c of buscadorDe(repo).buscar(consulta)) {
    switch (c.tipo) {
      case 'termino':
        anadir(r.terminos, visto.terminos.get(c.refId), c)
        break
      case 'autor':
        anadir(r.autores, visto.autores.get(c.refId), c)
        break
      case 'definicion':
        anadir(r.definiciones, visto.definiciones.get(c.refId), c)
        break
      case 'borrador':
        anadir(r.borradores, visto.definiciones.get(c.refId), c)
        break
    }
  }
  r.total = r.terminos.total + r.autores.total + r.definiciones.total + r.borradores.total
  return r
}
