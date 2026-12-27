/** «Seguir donde lo dejé»: a qué versículo se vuelve. Los libros con letras y saltos son inventados. */
import { describe, expect, it } from 'vitest'
import { LIBROS, siguiente, type Libro, type Ref } from '../../src/dominio/biblia/libros'
import { dondeSeguir } from '../../src/dominio/biblia/seguir'
import { FICTICIOS } from './ayudas-biblia'

const TODOS: readonly Libro[] = [...LIBROS, ...FICTICIOS]

const lucas = (capitulo: number, versiculo: string): Ref => ({ libro: 'lucas', capitulo, versiculo })
const ficticio = (capitulo: number, versiculo: string): Ref => ({ libro: 'ficticio-a', capitulo, versiculo })
/** Capítulos de un libro, terminados. */
const terminados = (libro: string, ...capitulos: number[]) => capitulos.map((capitulo) => ({ libro, capitulo }))
const DEL_1_AL_24 = Array.from({ length: 24 }, (_, i) => i + 1)

describe('dónde seguir', () => {
  it('en el versículo donde iba, esté al principio, en medio o al final del capítulo', () => {
    for (const ref of [lucas(1, '1'), lucas(1, '3'), lucas(1, '80'), lucas(24, '53')]) expect(dondeSeguir(ref, [])).toEqual(ref)
    expect(dondeSeguir(ficticio(1, '3b'), [], TODOS)).toEqual(ficticio(1, '3b'))
  })

  it('con «Siguiente versículo», tras el último versículo de un capítulo, el primero del siguiente', () => {
    expect(dondeSeguir(siguiente(lucas(1, '79')), [])).toEqual(lucas(1, '80'))
    expect(dondeSeguir(siguiente(lucas(1, '80')), [])).toEqual(lucas(2, '1'))
    expect(dondeSeguir(siguiente(ficticio(1, '20'), TODOS), [], TODOS)).toEqual(ficticio(2, '1a'))
  })

  it('si su capítulo está terminado, en el primer versículo del primero sin terminar, aunque esté antes', () => {
    expect(dondeSeguir(lucas(1, '80'), terminados('lucas', 1))).toEqual(lucas(2, '1'))
    expect(dondeSeguir(lucas(5, '3'), terminados('lucas', 5))).toEqual(lucas(1, '1'))
    expect(dondeSeguir(lucas(3, '3'), terminados('lucas', 4, 3, 1, 2, 6))).toEqual(lucas(5, '1'))
    expect(dondeSeguir(ficticio(1, '20'), terminados('ficticio-a', 1), TODOS)).toEqual(ficticio(2, '1a'))
  })

  it('si están terminados otros capítulos y no el suyo, sigue donde iba', () => {
    expect(dondeSeguir(lucas(2, '7'), terminados('lucas', 1, 3))).toEqual(lucas(2, '7'))
  })

  it('si están todos terminados, lo dice', () => {
    expect(dondeSeguir(lucas(1, '3'), terminados('lucas', ...DEL_1_AL_24))).toBe('todos-terminados')
    expect(dondeSeguir({ libro: '2-ficticio-c', capitulo: 1, versiculo: '2' }, terminados('2-ficticio-c', 1), TODOS)).toBe('todos-terminados')
    expect(dondeSeguir(lucas(1, '3'), terminados('lucas', ...DEL_1_AL_24.slice(0, 23)))).toEqual(lucas(24, '1'))
  })

  it('solo cuentan los capítulos de su libro, estén como estén en la lista', () => {
    expect(dondeSeguir(lucas(1, '3'), terminados('ficticio-a', 1, 2))).toEqual(lucas(1, '3'))
    expect(dondeSeguir(lucas(1, '3'), [...terminados('ficticio-a', 2), ...terminados('lucas', 1, 1, 0, 25)])).toEqual(lucas(2, '1'))
    // Muchos terminados que no existen no hacen que «estén todos».
    expect(dondeSeguir(lucas(1, '3'), terminados('lucas', 1, ...DEL_1_AL_24.map((n) => n + 24)))).toEqual(lucas(2, '1'))
  })

  it('sin posición, o con una que no existe, no hay dónde seguir', () => {
    expect(dondeSeguir(null, [])).toBeNull()
    expect(dondeSeguir(null, terminados('lucas', ...DEL_1_AL_24))).toBeNull()
    for (const ref of [lucas(1, '81'), lucas(25, '1'), lucas(1, '2a'), ficticio(1, '1'), { libro: 'ficticio-b', capitulo: 1, versiculo: '1' }]) {
      expect(dondeSeguir(ref, terminados('lucas', 1, 25)), JSON.stringify(ref)).toBeNull()
    }
    expect(dondeSeguir({ libro: 'ficticio-b', capitulo: 1, versiculo: '1' }, [], TODOS)).toBeNull()
  })

  it('terminando cada capítulo al llegar a su final, «Seguir» lleva por los 24 en orden', () => {
    const acabados: { libro: string; capitulo: number }[] = []
    let donde: ReturnType<typeof dondeSeguir> = lucas(1, '80')
    for (const capitulo of DEL_1_AL_24) {
      acabados.push({ libro: 'lucas', capitulo })
      donde = dondeSeguir(donde === 'todos-terminados' ? null : donde, acabados)
      expect(donde).toEqual(capitulo < 24 ? lucas(capitulo + 1, '1') : 'todos-terminados')
    }
  })
})
