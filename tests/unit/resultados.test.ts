/**
 * Los resultados del buscador (src/ui/componentes/buscador.ts), en lo que no hace falta un navegador: qué definiciones van
 * juntas y en qué texto se señala cada palabra encontrada. Cómo se ven está en tests/e2e/glosario.spec.ts.
 */
import { describe, expect, it } from 'vitest'
import { terminosDeDefinicion } from '../../src/ui/consultas'
import { elQueSeBuscaba, lasQueFaltan, porTermino } from '../../src/ui/componentes/buscador'
import { con, documentada, ids, nombres, palabras } from './ayudas-consultas'
import { enlace, termino } from './nucleo/ayudas'

it('las definiciones de un término van juntas, donde iba la primera, y sin cambiar de orden entre ellas', () => {
  const definiciones = ['1', '2', '3', '4', '5'].map((id) => documentada(id))
  const repo = con({
    terminos: palabras('barca', 'cesta', 'duna'),
    definiciones,
    enlaces: [enlace('1', 'barca'), enlace('2', 'cesta'), enlace('3', 'barca'), enlace('4', 'duna'), enlace('5', 'cesta')],
  })
  const juntas = porTermino(definiciones, (id) => terminosDeDefinicion(id, repo))
  expect(juntas.map((g) => ids(g.definiciones))).toEqual([['1', '3'], ['2', '5'], ['4']])
  expect(porTermino([], () => [])).toEqual([])
})

it('la que está en varios términos sale una sola vez, con todos sus nombres, y junto a las que están en los mismos', () => {
  const definiciones = ['1', '2', '3', '4'].map((id) => documentada(id))
  const repo = con({
    terminos: palabras('barca', 'cesta'),
    definiciones,
    enlaces: [enlace('1', 'barca'), enlace('2', 'cesta'), enlace('2', 'barca'), enlace('3', 'barca'), enlace('4', 'barca'), enlace('4', 'cesta')],
  })
  const juntas = porTermino(definiciones, (id) => terminosDeDefinicion(id, repo))
  expect(juntas.map((g) => [nombres(g.terminos), ids(g.definiciones)])).toEqual([
    [['barca'], ['1', '3']],
    [['barca', 'cesta'], ['2', '4']],
  ])
})

it('de varios términos, se va a la ficha del que se buscaba: por su nombre, por otra grafía suya o, si no era por eso, al primero', () => {
  const suyos = [termino('1', { nombre: 'arroyo' }), termino('2', { nombre: 'río', variantes: ['ribera'] }), termino('3', { nombre: 'ribera' })]
  // Las palabras llegan como las da el buscador: en minúsculas y sin tildes.
  const va = (...halladas: string[]) => elQueSeBuscaba(suyos, new Set(halladas))?.id
  expect([va('rio'), va('ribera'), va('barca'), va()]).toEqual(['2', '3', '1', '1'])
  expect(elQueSeBuscaba(suyos.slice(0, 2), new Set(['ribera']))?.id).toBe('2')
  expect(elQueSeBuscaba([], new Set())).toBeUndefined()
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
