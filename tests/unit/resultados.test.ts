/**
 * Los resultados del buscador (src/ui/componentes/buscador.ts), en lo que no hace falta un navegador: qué definiciones van
 * juntas y en qué texto se señala cada palabra encontrada. Cómo se ven está en tests/e2e/glosario.spec.ts.
 */
import { describe, expect, it } from 'vitest'
import type { Definicion } from '../../src/dominio/tipos'
import { lasQueFaltan, porTermino } from '../../src/ui/componentes/buscador'

const definicion = (id: string, terminoId: string) => ({ id, terminoId }) as Definicion

it('las definiciones de un término van juntas, donde iba la primera, y sin cambiar de orden entre ellas', () => {
  const halladas = [definicion('1', 'a'), definicion('2', 'b'), definicion('3', 'a'), definicion('4', 'c'), definicion('5', 'b')]
  expect(porTermino(halladas).map((suyas) => suyas.map((d) => d.id))).toEqual([['1', '3'], ['2', '5'], ['4']])
  expect(porTermino([])).toEqual([])
})

describe('cada palabra encontrada se señala en un solo sitio', () => {
  // Las palabras llegan como las da el buscador: en minúsculas y sin tildes.
  const halladas = new Set(['barca', 'rio', 'niebla'])

  it('quedan las que no están en ninguno de esos textos, aunque allí lleven tilde o mayúscula', () => {
    expect([...lasQueFaltan(halladas, 'Una barca inventada.', 'Tratado ficticio del Río')]).toEqual(['niebla'])
    expect([...lasQueFaltan(halladas, 'Las barcas y los ríos.')]).toEqual(['barca', 'rio', 'niebla'])
  })

  it('sin textos quedan todas, y sin palabras no queda ninguna', () => {
    expect([...lasQueFaltan(halladas)]).toEqual([...halladas])
    expect([...lasQueFaltan(new Set(), 'Una barca inventada.')]).toEqual([])
  })
})
