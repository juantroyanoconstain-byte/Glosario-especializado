/**
 * La lista de términos del Glosario (src/ui/componentes/lista-terminos.ts), en lo que no hace falta un navegador: cómo se
 * juntan por letras y qué dibujo lleva cada uno. Lo demás (que no se rehaga, que se vaya a cada letra) está en
 * tests/e2e/glosario.spec.ts.
 */
import { describe, expect, it } from 'vitest'
import { comparar } from '../../src/dominio/normalizar'
import type { Termino } from '../../src/dominio/tipos'
import { figuraDefiniciones, nombreLetra, porLetras } from '../../src/ui/componentes/lista-terminos'

/** Como llegan de la app: ya en orden. */
const terminos = (nombres: string[]): Termino[] =>
  nombres
    .map((nombre, i): Termino => ({ id: `termino-${i}`, nombre, variantes: [], creadoEn: i, actualizadoEn: i, existeEn: i, borradoEn: null }))
    .sort((a, b) => comparar(a.nombre, b.nombre))

const enLista = (nombres: string[]) => porLetras(terminos(nombres)).map(({ termino, letra }) => `${letra}: ${termino.nombre}`)

describe('los términos, juntos por letras', () => {
  it('en el orden del español: las tildes y las mayúsculas no cambian de letra, y la ñ va después de la n', () => {
    expect(enLista(['ñandú inventado', 'nube inventada', 'Ánfora inventada', 'arca inventada', 'óleo inventado'])).toEqual([
      'A: Ánfora inventada',
      'A: arca inventada',
      'N: nube inventada',
      'Ñ: ñandú inventado',
      'O: óleo inventado',
    ])
  })

  it('los que no empiezan por una letra van al final, juntos y en su orden, aunque al ordenar salgan los primeros', () => {
    expect(terminos(['arca inventada', '7 panes inventados'])[0]?.nombre).toBe('7 panes inventados')
    expect(enLista(['arca inventada', '7 panes inventados', '3 cestas inventadas'])).toEqual([
      'A: arca inventada',
      '#: 3 cestas inventadas',
      '#: 7 panes inventados',
    ])
    expect(nombreLetra('#')).toBe('Otros')
    expect(nombreLetra('Ñ')).toBe('Ñ')
  })

  it('sin ninguno, nada', () => {
    expect(porLetras([])).toEqual([])
  })
})

it('el dibujo dice si tiene alguna definición, solo borradores o nada', () => {
  expect(figuraDefiniciones({ documentadas: 2, borradores: 1, enSuFamilia: 0 })).toBe('llena')
  expect(figuraDefiniciones({ documentadas: 0, borradores: 1, enSuFamilia: 0 })).toBe('media')
  expect(figuraDefiniciones({ documentadas: 0, borradores: 0, enSuFamilia: 0 })).toBe('nada')
})
