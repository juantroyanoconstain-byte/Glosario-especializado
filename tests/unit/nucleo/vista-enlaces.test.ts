import { describe, expect, it } from 'vitest'
import type { Calculo, Enlace } from '../../../src/datos/nucleo/tipos'
import { borrada, crudoCon, definicion, enlace, marca, termino } from './ayudas'
import { ver } from './ayudas-vista'

const T = [termino('t1'), termino('t2'), termino('t3')]

/** En qué términos se ve una definición, y en cuáles como preferida (con un asterisco). */
const terminosDe = ({ visto }: Calculo, definicionId: string) =>
  [...visto.enlaces.values()]
    .filter((l) => l.definicionId === definicionId && l.borradoEn === null && visto.terminos.get(l.terminoId)?.borradoEn === null)
    .map((l) => l.terminoId + (l.preferida ? '*' : ''))
    .sort()

describe('a) Enlaces que vienen de la versión 1', () => {
  it('una definición que cambió de término en la versión 1 se ve solo en el último', () => {
    const c = ver(crudoCon({
      terminos: T,
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't1', { segunV1: 30 }), enlace('d1', 't2', { segunV1: 20 })],
    }))
    expect(terminosDe(c, 'd1')).toEqual(['t1'])
    expect(c.visto.enlaces.get('d1~t2')).toMatchObject({ actualizadoEn: 10, borradoEn: 10 }) // quitado, con su misma fecha
  })

  it('en empate, en el de mayor identificador', () => {
    const c = ver(crudoCon({
      terminos: T,
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't2', { segunV1: 20 }), enlace('d1', 't1', { segunV1: 20 })],
    }))
    expect(terminosDe(c, 'd1')).toEqual(['t2'])
  })

  it('un enlace que se ha vuelto a poner a mano ya no se quita', () => {
    const retocado = enlace('d1', 't1', { segunV1: 20, actualizadoEn: 50 })
    const c = ver(crudoCon({ terminos: T, definiciones: [definicion('d1')], enlaces: [retocado, enlace('d1', 't2', { segunV1: 30 })] }))
    expect(terminosDe(c, 'd1')).toEqual(['t1', 't2'])
  })

  it('para saber cuál fue el último cuentan todos los que vienen de la versión 1, también los retocados', () => {
    const quitadoAMano = enlace('d1', 't2', { segunV1: 30, actualizadoEn: 50, borradoEn: 50 })
    const c = ver(crudoCon({
      terminos: T,
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't1', { segunV1: 20 }), quitadoAMano, enlace('d1', 't3', { actualizadoEn: 50 })],
    }))
    expect(terminosDe(c, 'd1')).toEqual(['t3'])
  })

  it('los que se pusieron en la versión 2 ni cuentan ni se quitan', () => {
    const c = ver(crudoCon({ terminos: T, definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1', { segunV1: 20 }), enlace('d1', 't2')] }))
    expect(terminosDe(c, 'd1')).toEqual(['t1', 't2'])
  })
})

describe('a) La marca de preferida que viene de la versión 1', () => {
  /** En la versión 1, d1 fue la preferida de t1 y después pasó a t2, o al revés. En la 2, el dueño la ha vuelto a poner en t1. */
  const conLaMarcaEn = (enT1: Partial<Enlace>, enT2: Partial<Enlace>): Calculo =>
    ver(crudoCon({ terminos: T, definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1', { actualizadoEn: 50, preferida: true, ...enT1 }), enlace('d1', 't2', enT2)] }))

  it('no cuenta si la versión 1 la pasó después a otro término: allí dejó de ser la de este, aunque no lo apuntara', () => {
    const c = conLaMarcaEn({ segunV1: 20 }, { segunV1: 30 })
    expect(terminosDe(c, 'd1')).toEqual(['t1', 't2'])
    expect(c.derivado.avisos).toEqual([])
  })

  it('cuenta si es lo último que dijo de ella', () => {
    expect(terminosDe(conLaMarcaEn({ segunV1: 30 }, { segunV1: 20 }), 'd1')).toEqual(['t1*'])
    expect(terminosDe(conLaMarcaEn({ segunV1: 30 }, {}), 'd1')).toEqual(['t1*', 't2'])
  })

  it('en empate, en el de mayor identificador', () => {
    expect(terminosDe(conLaMarcaEn({ segunV1: 20 }, { segunV1: 20, preferida: true }), 'd1')).toEqual(['t1', 't2*'])
  })

  it('para saber cuál fue el último cuenta también el que se quitó a mano', () => {
    expect(terminosDe(conLaMarcaEn({ segunV1: 20 }, { segunV1: 30, actualizadoEn: 50, borradoEn: 50 }), 'd1')).toEqual(['t1'])
  })

  it('una marca puesta en la versión 2 vale siempre', () => {
    expect(terminosDe(conLaMarcaEn({ segunV1: 20, preferidaEn: 50 }, { segunV1: 30 }), 'd1')).toEqual(['t1*', 't2'])
  })

  it('la que no cuenta no le quita la marca a otra, ni la apaga nadie', () => {
    const c = ver(crudoCon({
      terminos: T,
      definiciones: [definicion('d1'), definicion('d2')],
      enlaces: [enlace('d1', 't1', { actualizadoEn: 50, preferida: true, segunV1: 20 }), enlace('d1', 't2', { segunV1: 30 }), enlace('d2', 't1', { preferida: true, segunV1: 10 })],
    }))
    expect([terminosDe(c, 'd1'), terminosDe(c, 'd2')]).toEqual([['t1', 't2'], ['t1*']])
    expect(c.derivado.apagadas.size).toBe(0)
  })
})

describe('e) Una sola preferida por término y acepción', () => {
  const con = (enlaces: Enlace[], acepciones: Record<string, string> = {}) =>
    crudoCon({ terminos: T, definiciones: ['d1', 'd2', 'd3'].map((id) => definicion(id, { acepcion: acepciones[id] ?? '' })), enlaces })

  it('se ve la que se marcó más tarde, y las demás sin marca', () => {
    const guardado = con([
      enlace('d1', 't1', { preferida: true, preferidaEn: 30 }),
      enlace('d2', 't1', { preferida: true, preferidaEn: 20 }),
      enlace('d3', 't1', { preferida: true, preferidaEn: 25 }),
    ])
    const c = ver(guardado)
    expect([terminosDe(c, 'd1'), terminosDe(c, 'd2'), terminosDe(c, 'd3')]).toEqual([['t1*'], ['t1'], ['t1']])
    expect(Object.fromEntries(c.derivado.apagadas)).toEqual({ 'd2~t1': 'd1~t1', 'd3~t1': 'd1~t1' })
    expect(guardado.enlaces.get('d2~t1')?.preferida).toBe(true) // lo guardado no se toca
    expect(c.derivado.avisos).toEqual([
      {
        clase: 'preferidas',
        tabla: 'terminos',
        id: 't1',
        con: ['definiciones:d1', 'definiciones:d2', 'definiciones:d3'],
        frase: 'En «palabra ficticia t1» hay más de una definición marcada como preferida: se enseña «Cita ficticia d1.». También: «Cita ficticia d2.» y «Cita ficticia d3.».',
      },
    ])
  })

  it('el aviso dice la acepción, si la tiene, y de las otras nombra hasta tres y cuenta las demás', () => {
    const ids = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']
    const c = ver(crudoCon({
      terminos: T,
      definiciones: ids.map((id) => definicion(id, { acepcion: 'Acepción Ficticia' })),
      enlaces: ids.map((id, i) => enlace(id, 't1', { preferida: true, preferidaEn: 20 + i })),
    }))
    expect(c.derivado.avisos.map((a) => a.frase)).toEqual([
      'En «palabra ficticia t1» (acepción «Acepción Ficticia») hay más de una definición marcada como preferida: se enseña «Cita ficticia d6.». ' +
        'También: «Cita ficticia d1.», «Cita ficticia d2.», «Cita ficticia d3.» y 2 más.',
    ])
    const dos = ver(con([enlace('d1', 't1', { preferida: true, preferidaEn: 30 }), enlace('d2', 't1', { preferida: true, preferidaEn: 20 }), enlace('d3', 't1')]))
    expect(dos.derivado.avisos.map((a) => a.frase)).toEqual([
      'En «palabra ficticia t1» hay más de una definición marcada como preferida: se enseña «Cita ficticia d1.». También: «Cita ficticia d2.».',
    ])
  })

  it('en empate, la que cambió más tarde en la versión 1; y si no, la de mayor identificador', () => {
    const v1 = (id: string, segunV1: number) => enlace(id, 't1', { preferida: true, segunV1 })
    expect(terminosDe(ver(con([v1('d1', 30), v1('d2', 20), enlace('d3', 't1')])), 'd1')).toEqual(['t1*'])
    expect(terminosDe(ver(con([v1('d1', 20), v1('d2', 20), enlace('d3', 't1')])), 'd2')).toEqual(['t1*'])
  })

  it('dos acepciones escritas de otra manera son la misma; dos distintas, cada una con la suya', () => {
    const enlaces = [
      enlace('d1', 't1', { preferida: true, preferidaEn: 30 }),
      enlace('d2', 't1', { preferida: true, preferidaEn: 20 }),
      enlace('d3', 't1'),
    ]
    const misma = ver(con(enlaces, { d1: 'Acepción  Ficticia', d2: 'acepcion ficticia' }))
    expect(terminosDe(misma, 'd2')).toEqual(['t1'])
    const distintas = ver(con(enlaces, { d1: 'acepción ficticia', d2: 'otra acepción ficticia' }))
    expect([terminosDe(distintas, 'd1'), terminosDe(distintas, 'd2')]).toEqual([['t1*'], ['t1*']])
    expect(distintas.derivado.apagadas.size).toBe(0)
  })

  it('cada término tiene la suya, aunque la definición sea la misma', () => {
    const c = ver(con([enlace('d1', 't1', { preferida: true }), enlace('d1', 't2', { preferida: true }), enlace('d2', 't2'), enlace('d3', 't3')]))
    expect(terminosDe(c, 'd1')).toEqual(['t1*', 't2*'])
  })

  it('solo compiten las que se ven: una quitada, o de una definición de la papelera, no apaga a nadie', () => {
    const c = ver(
      crudoCon({
        terminos: T,
        definiciones: [definicion('d1'), borrada(definicion('d2'), 90), definicion('d3')],
        enlaces: [
          enlace('d1', 't1', { preferida: true, preferidaEn: 20 }),
          enlace('d2', 't1', { preferida: true, preferidaEn: 90 }),
          enlace('d3', 't1', { preferida: true, preferidaEn: 80, actualizadoEn: 85, borradoEn: 85 }),
          enlace('d3', 't2'),
        ],
      }),
    )
    expect(terminosDe(c, 'd1')).toEqual(['t1*'])
    expect(c.derivado.apagadas.size).toBe(0)
  })

  it('ni la de un término que no se ve: se decide cuando ya se sabe qué términos se ven', () => {
    const c = ver(
      crudoCon({
        terminos: [borrada(termino('t1'), 50)],
        definiciones: [definicion('d1'), definicion('d2')],
        enlaces: [
          enlace('d1', 't1', { preferida: true, preferidaEn: 90 }),
          enlace('d2', 't1', { preferida: true, preferidaEn: 60, actualizadoEn: 60 }),
        ],
        marcas: [marca('terminos', 't1', 50)],
      }),
    )
    // d2 se puso en t1 después de vaciarlo: se ven los dos. d1 no, y su marca de preferida, aunque es posterior, no cuenta.
    expect(terminosDe(c, 'd2')).toEqual(['t1*'])
    expect(c.derivado.apagadas.size).toBe(0)
  })
})
