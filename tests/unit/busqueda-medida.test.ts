/**
 * La medida «glosario:indice» que toma `buscadorDe` (src/ui/busqueda.ts), y que anota la prueba de rendimiento con
 * 5.000 definiciones (tests/e2e/consulta.spec.ts), abarca la construcción entera del índice de búsqueda. Para saberlo,
 * aquí construirlo tarda adrede al menos 40 ms: la medida no puede durar menos. Va en un archivo aparte porque ese
 * retraso (vi.mock) vale para todo el archivo.
 */
import { describe, expect, it, vi } from 'vitest'
import { Repositorio } from '../../src/datos/repositorio'
import { buscar } from '../../src/ui/busqueda'

vi.mock('../../src/busqueda/buscador', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/busqueda/buscador')>()
  return {
    ...original,
    crearBuscador: (...args: Parameters<typeof original.crearBuscador>) => {
      const buscador = original.crearBuscador(...args)
      // Espera activa: construir el índice tarda así, como mínimo, 40 ms.
      const fin = performance.now() + 40
      while (performance.now() < fin) {
        // nada: solo pasa el tiempo
      }
      return buscador
    },
  }
})

describe('lo que tarda en construirse el índice de búsqueda', () => {
  it('la medida abarca toda la construcción: si construirlo tarda 40 ms, la medida no dura menos', async () => {
    performance.clearMeasures('glosario:indice')
    const repo = await Repositorio.abrir(`busqueda-medida-${Date.now()}`)
    try {
      buscar(repo, 'obediencia')
      const medidas = performance.getEntriesByName('glosario:indice', 'measure')
      expect(medidas).toHaveLength(1)
      expect(medidas[0]?.duration).toBeGreaterThanOrEqual(40)
    } finally {
      repo.cerrar()
    }
  })
})
