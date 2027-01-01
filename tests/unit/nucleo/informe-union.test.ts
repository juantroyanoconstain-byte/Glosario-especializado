import { describe, expect, it } from 'vitest'
import type { Id } from '../../../src/dominio/tipos'
import type { Gesto } from '../../../src/datos/nucleo/escritura'
import { informeDeUnion, propuestaConservar } from '../../../src/datos/nucleo/informe-union'
import type { Crudo } from '../../../src/datos/nucleo/tipos'
import { unirAutores, unirObras, unirTerminos, type TablaUnible } from '../../../src/datos/nucleo/unir'
import { autor, borrada, crudoCon, definicion, edicion, enlace, obra, termino } from './ayudas'
import { hacer } from './ayudas-gestos'
import { ver } from './ayudas-vista'

const UNIR: Record<TablaUnible, (queda: Id, otros: readonly Id[]) => Gesto> = { terminos: unirTerminos, autores: unirAutores, obras: unirObras }
const informe = (crudo: Crudo, tabla: TablaUnible, queda: Id, otros: Id[]) =>
  informeDeUnion(tabla, queda, otros, { crudo, calculo: ver(crudo) }, hacer(crudo, UNIR[tabla](queda, otros)))
const NADA = { definiciones: 0, obras: 0, ediciones: 0, aPapelera: 1, completados: [], tipos: [], avisos: [] }

const URL_1 = 'https://fuentes.invalid/uno'
const URL_2 = 'https://fuentes.invalid/dos'
const anio = (n: number) => ({ precision: 'anio', anio: n }) as const

describe('Lo que recibe la que queda', () => {
  it('un término: las definiciones que pasan a verse en él; las que ya se veían, las de la papelera y las que se repiten, no', () => {
    const base = crudoCon({
      terminos: [termino('t1'), termino('t2'), termino('t3')],
      definiciones: [definicion('d1'), definicion('d2'), definicion('d3'), borrada(definicion('d4'), 50)],
      enlaces: [enlace('d1', 't1'), enlace('d1', 't2'), enlace('d2', 't2'), enlace('d2', 't3'), enlace('d3', 't3'), enlace('d4', 't2')],
    })
    expect(informe(base, 'terminos', 't1', ['t2', 't3', 't2', 't1'])).toEqual({ ...NADA, definiciones: 2, aPapelera: 2 })
  })

  it('un autor: las obras que se ven, sus tipos y las fechas', () => {
    const base = crudoCon({
      autores: [autor('a1', { tipos: ['Santo/a'] }), autor('a2', { tipos: ['santo/a', 'Papa'], notaFechas: 'fechas ficticias' })],
      obras: [obra('o1', { autorId: 'a2', promulgadoPorId: 'a2' }), obra('o2', { promulgadoPorId: 'a2' }), borrada(obra('o3', { autorId: 'a2' }), 50), obra('o4', { autorId: 'a1' }), obra('o5')],
    })
    expect(informe(base, 'autores', 'a1', ['a2'])).toEqual({ ...NADA, obras: 2, completados: ['fechas'], tipos: ['Papa'] })
    expect(informe(base, 'autores', 'a2', ['a1'])).toEqual({ ...NADA, obras: 1 })
  })

  it('una obra: las definiciones y ediciones que se ven, y los datos que le faltaban', () => {
    const base = crudoCon({
      terminos: [termino('t1')],
      autores: [autor('a1')],
      obras: [obra('o1'), obra('o2', { tipoDocumento: 'Carta', fecha: anio(1900), notaFecha: 'nota ficticia', idiomaOriginal: 'latín', url: URL_2, promulgadoPorId: 'a1' })],
      ediciones: [edicion('e1', 'o2'), edicion('e2', 'o2'), borrada(edicion('e3', 'o2'), 50), edicion('e4', 'o1')],
      definiciones: [definicion('d1', { obraId: 'o2' }), borrada(definicion('d2', { obraId: 'o2' }), 50), definicion('d3', { obraId: 'o1', url: URL_1 }), definicion('d4')],
      enlaces: ['d1', 'd2', 'd3', 'd4'].map((d) => enlace(d, 't1')),
    })
    expect(informe(base, 'obras', 'o1', ['o2'])).toEqual({
      ...NADA,
      definiciones: 1,
      ediciones: 2,
      completados: ['tipo de documento', 'fecha', 'idioma original', 'enlace', 'promulgado por'],
    })
  })

  it('la nota de la fecha solo se nombra si llega sola', () => {
    const con = (fecha: ReturnType<typeof anio> | null) =>
      informe(crudoCon({ obras: [obra('o1', { fecha }), obra('o2', { fecha: anio(1900), notaFecha: 'nota ficticia' })] }), 'obras', 'o1', ['o2']).completados
    expect([con(null), con(anio(1900)), con(anio(1901))]).toEqual([['fecha'], ['nota sobre la fecha'], []])
  })
})

describe('Lo que se avisa al unir obras', () => {
  /** Dos obras con la misma URL; de o2 llegan `n` definiciones, las `enPapelera` primeras en la papelera. */
  const avisos = (queda: Parameters<typeof obra>[1], otra: Parameters<typeof obra>[1], n = 1, enPapelera = 0, d: Parameters<typeof definicion>[1] = {}, otras = ['o2']) => {
    const definiciones = Array.from({ length: n }, (_, i) => definicion(`d${i}`, { obraId: 'o2', ...d })).map((x, i) => (i < enPapelera ? borrada(x, 50) : x))
    const base = crudoCon({
      terminos: [termino('t1')],
      autores: [autor('a1'), autor('a2')],
      obras: [obra('o1', { url: URL_1, ...queda }), obra('o2', { url: URL_1, ...otra }), obra('o3', { url: URL_1 })],
      definiciones,
      enlaces: definiciones.map((x) => enlace(x.id, 't1')),
    })
    return informe(base, 'obras', 'o1', otras).avisos
  }

  it('por qué no recibe la URL', () => {
    expect(avisos({ url: '' }, { url: '' }, 1, 0, {}, ['o2', 'o3'])).toEqual([
      'No recibe el enlace de los otros documentos: 1 definición no tiene enlace y parecería que se consultó en él. Las definiciones que usaban ese enlace lo conservan.',
    ])
    expect(avisos({ url: '' }, { url: '' }), 'ninguna tiene: no hay nada que explicar').toEqual([])
    const base = crudoCon({
      terminos: [termino('t1')],
      obras: [obra('o1'), obra('o2', { url: URL_2 })],
      definiciones: [definicion('d1', { obraId: 'o1' }), borrada(definicion('d2', { obraId: 'o1' }), 50), borrada(definicion('d3', { obraId: 'o1' }), 50)],
      enlaces: ['d1', 'd2', 'd3'].map((d) => enlace(d, 't1')),
    })
    expect(informe(base, 'obras', 'o1', ['o2']).avisos).toEqual([
      'No recibe el enlace del otro documento: 3 definiciones no tienen enlace (2 están en la papelera) y parecería que se consultaron en él. Las definiciones que usaban ese enlace lo conservan.',
    ])
  })

  it('una fecha que pasa a verse como propia de la cita, y sin su nota', () => {
    const suya = { fecha: { precision: 'intervalo', anio: 1800, anioFin: 1810, aprox: true } as const, notaFecha: 'datación ficticia' }
    expect(avisos({ fecha: anio(1900) }, suya)).toEqual(['1 definición del otro documento pasa a mostrar su fecha (c. 1800–1810) como propia de la cita, sin la nota «datación ficticia».'])
    expect(avisos({ fecha: anio(1900) }, { fecha: anio(1901) }, 2)).toEqual(['2 definiciones del otro documento pasan a mostrar su fecha (1901) como propia de la cita.'])
    expect(avisos({ fecha: anio(1900) }, suya, 1, 0, { fecha: anio(1850) }), 'ya era propia').toEqual([])
  })

  it('los datos que pasan a verse distintos, siempre en el mismo orden, y cuántas de ellas están en la papelera', () => {
    const queda = { tipoDocumento: 'Carta', idiomaOriginal: 'latín', fecha: anio(1900), notaFecha: 'nota de la que queda', promulgadoPorId: 'a1' }
    const otra = { tipoDocumento: 'Decreto', idiomaOriginal: 'griego', fecha: anio(1900), notaFecha: 'nota de la otra', promulgadoPorId: 'a2' }
    expect(avisos(queda, otra, 3, 1)).toEqual([
      '3 definiciones del otro documento (1 está en la papelera) pasan a mostrar el tipo de documento «Carta» en vez de «Decreto».',
      '3 definiciones del otro documento (1 está en la papelera) pasan a mostrar como «Promulgado por» a «Autor Ficticio a1» en vez de «Autor Ficticio a2».',
      '3 definiciones del otro documento (1 está en la papelera) pasan a mostrar la nota de la fecha «nota de la que queda» en vez de «nota de la otra».',
      '3 definiciones del otro documento (1 está en la papelera) pasan a mostrar el idioma original «latín» en vez de «griego».',
    ])
  })

  it('en el mismo orden aunque la primera definición cambie en lo último', () => {
    const base = crudoCon({
      terminos: [termino('t1')],
      obras: [obra('o1', { url: URL_1, tipoDocumento: 'Carta', idiomaOriginal: 'latín' }), obra('o2', { url: URL_1, idiomaOriginal: 'griego' }), obra('o3', { url: URL_1, tipoDocumento: 'Decreto' })],
      definiciones: [definicion('d1', { obraId: 'o2' }), definicion('d2', { obraId: 'o3' })],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't1')],
    })
    expect(informe(base, 'obras', 'o1', ['o2', 'o3']).avisos).toEqual([
      '1 definición de los otros documentos pasa a mostrar el tipo de documento «Carta» en vez de «Decreto».',
      '1 definición de los otros documentos pasa a mostrar el idioma original «latín» en vez de «griego».',
    ])
  })

  it('los datos que dejan de verse', () => {
    // La que queda tiene la misma fecha y una nota en blanco: no hay nota que enseñar, y la de la otra ya no se ve.
    const base = crudoCon({
      terminos: [termino('t1')],
      obras: [obra('o1', { url: URL_1, fecha: anio(1900) }), obra('o2', { url: URL_1, fecha: anio(1900) }), obra('o3', { url: URL_1, notaFecha: 'nota sin fecha' })],
      definiciones: [definicion('d1', { obraId: 'o3' })],
      enlaces: [enlace('d1', 't1')],
    })
    expect(informe(base, 'obras', 'o1', ['o2', 'o3']).avisos).toEqual(['1 definición de los otros documentos deja de mostrar la nota de la fecha «nota sin fecha».'])
  })

  it('nada, si se ve lo mismo o solo se añade lo que faltaba; ni por las definiciones de otras obras', () => {
    expect(avisos({}, {})).toEqual([])
    expect(avisos({ tipoDocumento: 'Carta', idiomaOriginal: 'latín', notaFecha: 'nota ficticia' }, {})).toEqual([])
    expect(avisos({ tipoDocumento: 'Carta' }, { tipoDocumento: ' Carta ' })).toEqual([])
    expect(avisos({ tipoDocumento: 'Carta' }, { tipoDocumento: 'Decreto' }, 1, 0, { obraId: 'o3' })).toEqual([])
  })
})

describe('Cuál se propone conservar', () => {
  /** Documentada, en estas pruebas, es la que tiene la localización escrita. */
  const propone = (crudo: Crudo, tabla: TablaUnible, ...ids: Id[]) => propuestaConservar(crudo, ver(crudo), tabla, ids, (d) => d.localizacion !== '')
  const DOCUMENTADA = { localizacion: 'n. 1' }

  it('de los términos: el que tiene más definiciones documentadas, más variantes, más definiciones; y si no, el más antiguo', () => {
    const terminos = [termino('t1', { creadoEn: 5 }), termino('t2', { creadoEn: 4 }), termino('t3', { variantes: ['otra ficticia'] })]
    const definiciones = [definicion('d1'), definicion('d2', DOCUMENTADA), borrada(definicion('d3', DOCUMENTADA), 50), borrada(definicion('d4', DOCUMENTADA), 50)]
    const con = (...enlaces: ReturnType<typeof enlace>[]) => crudoCon({ terminos, definiciones, enlaces: [enlace('d3', 't3'), enlace('d4', 't3'), ...enlaces] })
    expect(propone(con(), 'terminos', 't1', 't2')).toBe('t2')
    expect(propone(con(enlace('d1', 't1')), 'terminos', 't1', 't2')).toBe('t1')
    expect(propone(con(enlace('d1', 't1')), 'terminos', 't1', 't2', 't3')).toBe('t3')
    expect(propone(con(enlace('d1', 't1'), enlace('d2', 't2')), 'terminos', 't1', 't2', 't3')).toBe('t2')
  })

  it('de dos iguales en todo, el primero', () => {
    expect(propone(crudoCon({ terminos: [termino('t1'), termino('t2')] }), 'terminos', 't2', 't1')).toBe('t2')
  })

  it('de los autores: cuentan las definiciones de sus obras, sus tipos y sus fechas, y cuántas obras tiene', () => {
    const autores = [autor('a1'), autor('a2'), autor('a3', { tipos: ['Papa'] }), autor('a4', { tipos: ['Papa'], notaFechas: 'fechas ficticias' })]
    const base = crudoCon({
      terminos: [termino('t1')],
      autores,
      obras: [obra('o1', { autorId: 'a1' }), obra('o2', { promulgadoPorId: 'a2' }), obra('o3', { autorId: 'a2' }), borrada(obra('o4', { autorId: 'a1' }), 50), borrada(obra('o5', { autorId: 'a1' }), 50)],
      definiciones: [definicion('d1', { obraId: 'o1', ...DOCUMENTADA })],
      enlaces: [enlace('d1', 't1')],
    })
    expect(propone(base, 'autores', 'a2', 'a1')).toBe('a1')
    expect(propone(base, 'autores', 'a2', 'a3', 'a4')).toBe('a4')
    const sinDefiniciones = { ...base, definiciones: new Map() }
    expect(propone(sinDefiniciones, 'autores', 'a1', 'a2')).toBe('a2')
    expect(propone(sinDefiniciones, 'autores', 'a2', 'a3')).toBe('a3')
  })

  it('de las obras: antes que nada, una que se pueda conservar; después, la más completa', () => {
    const base = crudoCon({
      terminos: [termino('t1')],
      autores: [autor('a1')],
      obras: [
        obra('o1', { url: URL_1, tipoDocumento: 'Carta', fecha: anio(1900) }),
        obra('o2'),
        obra('o3', { tipoDocumento: 'Carta', fecha: anio(1900), notaFecha: 'nota', idiomaOriginal: 'latín', promulgadoPorId: 'a1' }),
        obra('o4', { tipoDocumento: ' ', notaFecha: ' ', idiomaOriginal: ' ' }),
      ],
      definiciones: [definicion('d1', { obraId: 'o1', ...DOCUMENTADA }), definicion('d2', { obraId: 'o2' })],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't1')],
    })
    expect(propone(base, 'obras', 'o1', 'o2')).toBe('o2') // d2 no tiene URL: no puede ir a la que la tiene
    expect(propone(base, 'obras', 'o1', 'o3')).toBe('o1')
    expect(propone(base, 'obras', 'o1', 'o2', 'o3')).toBe('o3')
    expect(propone(base, 'obras', 'o4', 'o2'), 'lo que está en blanco no es un dato').toBe('o2')
  })
})
