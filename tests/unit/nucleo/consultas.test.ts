import { describe, expect, it } from 'vitest'
import { crearConsultas, type Consultas } from '../../../src/datos/nucleo/consultas'
import { alReves, borrada, capitulo, crudoCon, definicion, enlace, expresion, familia, marca, termino, versiculo } from './ayudas'
import { ver } from './ayudas-vista'

const preguntar = (cosas: Parameters<typeof crudoCon>[0]): Consultas => crearConsultas(ver(crudoCon(cosas)))
const quitado = (en: number) => ({ actualizadoEn: en, borradoEn: en })

describe('Términos de una definición, y definiciones de un término', () => {
  const c = preguntar({
    terminos: [termino('t1'), termino('t2'), borrada(termino('t3'), 50)],
    definiciones: [definicion('d1'), definicion('d2'), definicion('d3'), borrada(definicion('d4'), 60)],
    enlaces: [
      enlace('d1', 't2'),
      enlace('d1', 't1', { preferida: true }),
      enlace('d1', 't3'),
      enlace('d2', 't1'),
      enlace('d2', 't2', quitado(40)),
      enlace('d3', 't3'),
      enlace('d4', 't1'),
      enlace('d4', 't3'),
    ],
  })
  const terminosDe = (d: string) => c.enlacesDeDefinicion(d).map((l) => l.terminoId)
  const definicionesDe = (t: string) => c.enlacesDeTermino(t).map((l) => l.definicionId)

  it('de una que se ve, los términos en los que se ve', () => {
    expect(terminosDe('d1')).toEqual(['t1', 't2'])
    expect(terminosDe('d2')).toEqual(['t1'])
  })

  it('de una de la papelera, todos los que tenía puestos, estén como estén', () => {
    expect(terminosDe('d3')).toEqual(['t3'])
    expect(terminosDe('d4')).toEqual(['t1', 't3'])
  })

  it('de un término, solo las que se ven, y si es la preferida', () => {
    expect(definicionesDe('t1')).toEqual(['d1', 'd2'])
    expect(c.enlacesDeTermino('t1').map((l) => l.preferida)).toEqual([true, false])
    expect(definicionesDe('t2')).toEqual(['d1'])
    expect(definicionesDe('t3')).toEqual([])
  })

  it('de lo que no existe, nada', () => {
    expect([terminosDe('d9'), definicionesDe('t9')]).toEqual([[], []])
  })

  it('de una que no se ve, porque se vació, tampoco: la vista no entrega sus enlaces', () => {
    const vaciada = { terminos: [termino('t1')], definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1')], marcas: [marca('definiciones', 'd1', 50)] }
    expect(preguntar(vaciada).enlacesDeDefinicion('d1')).toEqual([])
  })
})

describe('Familias', () => {
  const lazos = [familia('t1', 't2'), familia('t2', 't3'), familia('t4', 't5')]

  it('todos los que se alcanzan de lazo en lazo, menos él', () => {
    const c = preguntar({ terminos: ['t1', 't2', 't3', 't4', 't5', 't6'].map((t) => termino(t)), familias: lazos })
    expect([c.familiaDe('t1'), c.familiaDe('t3'), c.familiaDe('t5'), c.familiaDe('t6')]).toEqual([['t2', 't3'], ['t1', 't2'], ['t4'], []])
  })

  it('un lazo quitado no une', () => {
    const c = preguntar({ terminos: ['t1', 't2', 't3'].map((t) => termino(t)), familias: [familia('t1', 't2'), familia('t2', 't3', quitado(40))] })
    expect([c.familiaDe('t1'), c.familiaDe('t3')]).toEqual([['t2'], []])
  })

  it('un término que no se ve sigue uniendo a los demás, sin salir', () => {
    const [t1, t3] = [termino('t1'), termino('t3')]
    const deLaPapelera = borrada(termino('t2'), 50)
    for (const enMedio of [
      { terminos: [t1, t3, deLaPapelera] },
      { terminos: [t1, t3, deLaPapelera], marcas: [marca('terminos', 't2', 50)] },
      { terminos: [t1, t3], marcas: [marca('terminos', 't2', 50)] },
      { terminos: [t1, t3] },
    ]) {
      const c = preguntar({ ...enMedio, familias: lazos })
      expect([c.familiaDe('t1'), c.familiaDe('t2'), c.familiaDe('t3')]).toEqual([['t3'], [], ['t1']])
    }
  })

  it('y tampoco uno que se ve solo en parte: sus lazos se fueron con él', () => {
    const c = preguntar({
      terminos: [termino('t1'), borrada(termino('t2'), 50), termino('t3')],
      versiculos: [versiculo('t2', '1', { actualizadoEn: 60 })],
      familias: lazos,
    })
    expect(c.versiculosDeTermino('t2')).toHaveLength(1) // se ve
    expect([c.familiaDe('t1'), c.familiaDe('t2')]).toEqual([['t3'], []])
  })

  it('el que queda de un círculo de uniones sí: se ve entero, con los lazos de todos', () => {
    const c = preguntar({
      terminos: [borrada(termino('t1'), 50, 't2'), borrada(termino('t2'), 50, 't1'), termino('t3')],
      familias: [familia('t2', 't3')],
    })
    expect([c.familiaDe('t1'), c.familiaDe('t3')]).toEqual([['t3'], ['t1']])
  })

  it('un lazo de un término consigo mismo (una copia dañada) no lo pone en su familia', () => {
    expect(preguntar({ terminos: [termino('t1')], familias: [familia('t1', 't1')] }).familiaDe('t1')).toEqual([])
  })
})

describe('Expresiones', () => {
  const c = preguntar({
    terminos: [termino('x1'), termino('x2'), termino('p1'), termino('p2'), borrada(termino('p3'), 50), borrada(termino('x3'), 50)],
    expresiones: [
      expresion('x1', 'p2'),
      expresion('x1', 'p1'),
      expresion('x2', 'p1'),
      expresion('x2', 'p2', quitado(40)),
      expresion('x1', 'p3'),
      expresion('x3', 'p1'),
    ],
  })

  it('las de una palabra y las palabras de una expresión, si se ven las dos', () => {
    expect([c.expresionesDe('p1'), c.expresionesDe('p2'), c.expresionesDe('p3')]).toEqual([['x1', 'x2'], ['x1'], []])
    expect([c.palabrasDe('x1'), c.palabrasDe('x2'), c.palabrasDe('x3')]).toEqual([['p1', 'p2'], ['p1'], []])
  })

  it('no juntan familias', () => {
    expect(c.familiaDe('p1')).toEqual([])
  })
})

describe('Versículos', () => {
  const cosas = {
    terminos: [termino('t1'), termino('t2'), borrada(termino('t3'), 50)],
    versiculos: [
      versiculo('t1', '10'),
      versiculo('t1', '1', { capitulo: 10 }),
      versiculo('t1', '2'),
      versiculo('t1', '1', { capitulo: 2 }),
      versiculo('t1', '5', quitado(40)),
      versiculo('t2', '2', { otraForma: true }),
      versiculo('t3', '2'),
    ],
  }

  it('los de un término, por su puesto en la Biblia y no por orden de letras', () => {
    expect(preguntar(cosas).versiculosDeTermino('t1').map((v) => `${v.capitulo},${v.versiculo}`)).toEqual(['1,2', '1,10', '2,1', '10,1'])
  })

  it('los términos de cada versículo de un capítulo: solo los que se ven', () => {
    const c = preguntar(cosas)
    expect(Object.fromEntries(c.terminosDe('lucas', 1))).toEqual({
      '2': [
        { terminoId: 't1', otraForma: false },
        { terminoId: 't2', otraForma: true },
      ],
      '10': [{ terminoId: 't1', otraForma: false }],
    })
    expect([...c.terminosDe('lucas', 1).keys()]).toEqual(['2', '10'])
    expect(c.terminosDe('lucas', 3).size).toBe(0)
    expect(c.versiculosDeTermino('t3')).toEqual([])
  })

  it('puesto con la misma forma y con otra, vale la misma; la otra vuelve a contar si la misma se quita', () => {
    // Entre «1,2» y «1,2 con otra forma» caben más por orden de letras: que salga una sola vez no puede depender de eso.
    const demas = [versiculo('t1', '2', { otraForma: true }), versiculo('t1', '20'), versiculo('t1', '21')]
    const formas = (c: Consultas) => c.versiculosDeTermino('t1').map((v) => v.versiculo + (v.otraForma ? ' otra' : ''))
    expect(formas(preguntar({ terminos: [termino('t1')], versiculos: [versiculo('t1', '2'), ...demas] }))).toEqual(['2', '20', '21'])
    expect(formas(preguntar({
      terminos: [termino('t1')],
      versiculos: [versiculo('t1', '2', quitado(40)), ...demas],
    }))).toEqual(['2 otra', '20', '21'])
  })

  it('en un término que se ve en parte, solo los que se ven en él', () => {
    const c = preguntar({ terminos: [borrada(termino('t1'), 50)], versiculos: [versiculo('t1', '1'), versiculo('t1', '2', { actualizadoEn: 60 })] })
    expect(c.versiculosDeTermino('t1').map((v) => v.versiculo)).toEqual(['2'])
    expect([...c.terminosDe('lucas', 1).keys()]).toEqual(['2'])
  })

  it('los de un término unido a otro salen en el otro, una sola vez', () => {
    const c = preguntar({
      terminos: [termino('n'), borrada(termino('x'), 50, 'n')],
      versiculos: [versiculo('x', '1'), versiculo('n', '1'), versiculo('x', '2')],
    })
    const enN = [{ terminoId: 'n', otraForma: false }]
    expect(Object.fromEntries(c.terminosDe('lucas', 1))).toEqual({ '1': enN, '2': enN })
    expect(c.versiculosDeTermino('x')).toEqual([])
  })
})

describe('Capítulos terminados', () => {
  it('los que ha marcado el dueño y no ha desmarcado', () => {
    const c = preguntar({ capitulos: [capitulo(1), capitulo(2, quitado(40))] })
    expect([1, 2, 3].map((n) => c.estaTerminado('lucas', n))).toEqual([true, false, false])
  })
})

describe('El orden', () => {
  it('es siempre el mismo, estén como estén guardados', () => {
    const guardado = crudoCon({
      terminos: ['t1', 't2', 't3', 't4'].map((t) => termino(t)),
      definiciones: [definicion('d1'), definicion('d2')],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't1'), enlace('d1', 't2')],
      versiculos: [versiculo('t1', '2'), versiculo('t2', '2'), versiculo('t1', '1')],
      familias: [familia('t1', 't2'), familia('t1', 't3')],
      expresiones: [expresion('t3', 't1'), expresion('t4', 't1'), expresion('t3', 't2')],
    })
    const respuestas = (c: Consultas) =>
      JSON.stringify([
        c.enlacesDeDefinicion('d1'),
        c.enlacesDeTermino('t1'),
        c.familiaDe('t1'),
        c.expresionesDe('t1'),
        c.palabrasDe('t3'),
        c.versiculosDeTermino('t1'),
        [...c.terminosDe('lucas', 1)],
      ])
    expect(respuestas(crearConsultas(ver(alReves(guardado))))).toBe(respuestas(crearConsultas(ver(guardado))))
  })
})
