/**
 * El índice del buscador se pone al día con lo que cambia, sin hacerlo entero otra vez (src/busqueda/buscador.ts). Aquí se comprueba que da
 * igual: con muchas historias de cambios al azar, encuentra lo mismo y en el mismo orden que uno hecho de nuevo. Todo es inventado.
 */
import MiniSearch from 'minisearch'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { crearBuscador, type Buscador, type Coincidencia, type DocumentoBusqueda, type TipoDocumento } from '../../src/busqueda/buscador'
import { barajar, crearAzar, type Azar } from './nucleo/banco/azar'

afterEach(() => {
  vi.restoreAllMocks()
})

/** Pocas palabras y parecidas entre sí: así hay prefijos, erratas, repeticiones y muchos empates. */
const PALABRAS = ['lago', 'lagos', 'laguna', 'lagunas', 'testigo', 'testigos', 'testiga', 'año', 'ano', 'ñandú', 'pingüino', 'pinguinos', 'barca', 'barcas', 'orilla', '«orilla»']
const CONSULTAS = ['l', 'lag', 'lago', 'lagos', 'laguna', 'laguan', 'testigo', 'testigos lago', 'año', 'ano', 'pinguino', 'barcaz', 'orilla barca', 'o', 'nada de esto']
const TIPOS: TipoDocumento[] = ['termino', 'autor', 'definicion', 'borrador']

const texto = (azar: Azar, hasta: number): string => Array.from({ length: azar.entero(hasta + 1) }, () => azar.elige(PALABRAS)).join(' ')

function documento(azar: Azar, id: string): DocumentoBusqueda {
  const tipo = azar.elige(TIPOS)
  const base = { id, tipo, refId: `ref-${id}` }
  if (tipo === 'termino') return { ...base, termino: azar.elige(PALABRAS), variantes: texto(azar, 2) }
  if (tipo === 'autor') return { ...base, autor: azar.elige(PALABRAS) }
  return { ...base, termino: texto(azar, 2), variantes: '', acepcion: texto(azar, 1), autor: texto(azar, 1), obra: texto(azar, 2), cita: texto(azar, 12) }
}

/** Quita unos, cambia otros, pone nuevos y, a veces, los da en otro orden. */
function cambiar(azar: Azar, documentos: readonly DocumentoBusqueda[], nuevo: () => string): DocumentoBusqueda[] {
  const cuanto = azar.elige([0, 0.03, 0.1, 0.6, 1])
  const quedan = documentos.flatMap((d): DocumentoBusqueda[] => {
    if (!azar.prob(cuanto)) return [d]
    return azar.prob(0.5) ? [] : [documento(azar, d.id)]
  })
  const puestos = Array.from({ length: azar.entero(6) }, () => documento(azar, nuevo()))
  const todos = [...quedan, ...puestos]
  return azar.prob(0.25) ? barajar(azar, todos) : todos
}

const encontrado = (b: Buscador, consulta: string) => b.buscar(consulta).map((c: Coincidencia) => ({ ...c, palabras: [...c.palabras].sort() }))

/** Con las cuatro últimas, dos que empatan salían en otro orden: lo mismo, sumado en otro orden, no daba las mismas cifras al final. */
const SEMILLAS = [...Array.from({ length: 60 }, (_, i) => i + 1), 111, 407, 414, 552]

describe('poner al día el índice', () => {
  it('encuentra lo mismo, en el mismo orden y con la misma puntuación que hecho de nuevo', () => {
    for (const semilla of SEMILLAS) {
      const azar = crearAzar(semilla)
      let n = 0
      const nuevo = () => `d${n++}`
      let documentos = Array.from({ length: azar.entero(40) }, () => documento(azar, nuevo()))
      const alDia = crearBuscador(documentos)
      for (let paso = 1; paso <= 12; paso++) {
        documentos = cambiar(azar, documentos, nuevo)
        alDia.poner(documentos)
        const deNuevo = crearBuscador(documentos)
        expect(alDia.tamano).toBe(documentos.length)
        for (const consulta of CONSULTAS) expect(encontrado(alDia, consulta), `semilla ${semilla}, paso ${paso}, «${consulta}»`).toEqual(encontrado(deNuevo, consulta))
      }
    }
  })

  it('entre los que empatan, manda el orden en que se dan ahora', () => {
    const iguales = ['a', 'b', 'c', 'd'].map((id): DocumentoBusqueda => ({ id, tipo: 'termino', refId: id, termino: 'lago' }))
    const buscador = crearBuscador(iguales)
    const quienes = () => buscador.buscar('lago').map((c) => c.refId)
    expect(quienes()).toEqual(['a', 'b', 'c', 'd'])
    buscador.poner([...iguales].reverse())
    expect(quienes()).toEqual(['d', 'c', 'b', 'a'])
  })

  it('solo toca lo que cambia; y si cambia casi todo, empieza de nuevo', () => {
    const documentos = Array.from({ length: 10 }, (_, i): DocumentoBusqueda => ({ id: `d${i}`, tipo: 'borrador', refId: `${i}`, termino: 'lago', cita: `barca ${i}` }))
    const buscador = crearBuscador(documentos)
    const poner = vi.spyOn(MiniSearch.prototype, 'add')
    const quitar = vi.spyOn(MiniSearch.prototype, 'remove')
    const cuenta = (ahora: DocumentoBusqueda[]) => {
      poner.mockClear()
      quitar.mockClear()
      buscador.poner(ahora)
      return [quitar.mock.calls.length, poner.mock.calls.length]
    }
    expect(cuenta(documentos.map((d) => ({ ...d })))).toEqual([0, 0])
    // Que un borrador pase a estar documentado no cambia sus palabras: se sabe, pero no se indexa otra vez.
    expect(cuenta(documentos.map((d, i) => (i === 3 ? { ...d, tipo: 'definicion' } : d)))).toEqual([0, 0])
    expect(buscador.buscar('barca').map((c) => c.tipo)[3]).toBe('definicion')
    expect(cuenta(documentos.map((d, i) => (i === 5 ? { ...d, cita: 'orilla' } : d)).slice(1))).toEqual([2, 1])
    expect(cuenta(documentos.map((d) => ({ ...d, termino: 'laguna' })))).toEqual([0, 10])
    expect(buscador.buscar('lago')).toEqual([])
    expect(buscador.buscar('laguna')).toHaveLength(10)
  })
})
