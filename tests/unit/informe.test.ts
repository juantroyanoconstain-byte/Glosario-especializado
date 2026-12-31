/**
 * El informe de una importación, causa por causa. Cada caso es una historia corta de dos aparatos que parten de lo mismo, y dice, entero, lo que
 * lee el dueño en el que importa. Todos los datos son inventados. Lo que tiene que cumplir siempre lo mira de paso informe-comprobado.ts.
 */
import { describe, expect, it } from 'vitest'
import { cambiarTerminosDe, mandarAPapelera, ponerVersiculo, restaurar, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { unirAutores, unirObras, unirTerminos } from '../../src/datos/nucleo/unir'
import { alImportar, corregir, crear, despuesDe, enTexto, loQueDice, tras } from './ayudas-informe'
import { autor, crudoCon, definicion, edicion, enlace, obra, termino } from './nucleo/ayudas'

/** «lago» tiene dos definiciones, d1 y d2; «isla», una, d3; y «monte», ninguna. De los documentos, solo el primero está en uso. */
const base = crudoCon({
  terminos: [termino('t1', { nombre: 'lago' }), termino('t2', { nombre: 'isla' }), termino('t3', { nombre: 'monte' })],
  autores: [autor('a1', { nombre: 'Autor Ficticio' })],
  obras: [obra('o1', { titulo: 'Carta Inventada', autorId: 'a1' }), obra('o2', { titulo: 'Libro Inventado' })],
  ediciones: [edicion('e1', 'o1', { titulo: 'Edición Inventada' }), edicion('e2', 'o2', { titulo: 'Edición Segunda' })],
  definiciones: [definicion('d1', { cita: 'Cita uno.', obraId: 'o1' }), definicion('d2', { cita: 'Cita dos.' }), definicion('d3', { cita: 'Cita tres.' })],
  enlaces: [enlace('d1', 't1'), enlace('d2', 't1'), enlace('d3', 't2')],
})
const VACIAR = vaciarPapelera()
const borrar = mandarAPapelera
const versiculo = (numero: string) => ({ libro: 'lucas', capitulo: 1, versiculo: numero })

describe('lo que se ha ido a la papelera', () => {
  it('un término, con sus definiciones: una sola línea', () => {
    expect(loQueDice(base, tras(base, borrar('terminos', 't1')))).toEqual([
      'papelera: El término «lago» y 2 definiciones suyas están en la papelera: en la copia, el término estaba borrado.',
    ])
  })

  it('una definición sola', () => {
    expect(loQueDice(base, tras(base, borrar('definiciones', 'd1')))).toEqual(['papelera: La definición «Cita uno.» está en la papelera: en la copia estaba borrada.'])
  })

  it('un documento que aquí no usa nada, con sus ediciones', () => {
    expect(loQueDice(base, tras(base, borrar('obras', 'o2')))).toEqual([
      'papelera: El documento «Libro Inventado» y una edición suya están en la papelera: en la copia, el documento estaba borrado.',
    ])
  })

  it('una definición de dos términos: allí se quitó de uno y se borró el otro', () => {
    const enLosDos = tras(base, cambiarTerminosDe('d3', { poner: ['t3'], quitar: [] }), crear('definiciones', 'd4', { cita: 'Cita cuatro.' }, { t2: false }))
    const copia = tras(enLosDos, cambiarTerminosDe('d3', { poner: [], quitar: ['t3'] }), borrar('definiciones', 'd4'), borrar('terminos', 't2'))
    expect(loQueDice(enLosDos, copia)).toEqual([
      'papelera: La definición «Cita cuatro.» está en la papelera: en la copia estaba borrada.',
      'papelera: El término «isla» y una definición suya están en la papelera: en la copia, el término estaba borrado.',
    ])
  })

  it('una definición que se quitó allí del único término que aquí se sigue viendo: dice con quién está', () => {
    const enLosDos = tras(base, cambiarTerminosDe('d3', { poner: ['t3'], quitar: [] }))
    const aqui = tras(enLosDos, borrar('terminos', 't2'))
    const copia = tras(enLosDos, cambiarTerminosDe('d3', { poner: [], quitar: ['t3'] }))
    expect(loQueDice(aqui, copia)).toEqual(['papelera: La definición «Cita tres.» está en la papelera con su término, «isla»: en la copia se había quitado de «monte».'])
  })

  it('un término que aquí se sigue usando se sigue viendo, pero sus definiciones no', () => {
    const copia = tras(base, borrar('terminos', 't1'))
    const aqui = despuesDe(copia, base, ponerVersiculo('t1', versiculo('2'), false))
    expect(loQueDice(aqui, copia)).toEqual([
      'papelera: El término «lago» está en la papelera, pero se sigue viendo porque se le puso un versículo después. Restáuralo si quieres conservarlo. 2 definiciones suyas ya no se ven: están en la papelera con él.',
    ])
  })

  it('con lo que se va se va también lo que ya estaba borrado y solo se veía por ello', () => {
    // Aquí se borraron el documento y su autor cuando nada los usaba; en el otro aparato, una definición los seguía usando.
    const sinUso = tras(base, corregir('definiciones', 'd1', { obraId: null }), borrar('obras', 'o1'), borrar('autores', 'a1'))
    const enUso = tras(sinUso, corregir('definiciones', 'd2', { miNota: 'Una nota.' }))
    const junto = alImportar(enUso, despuesDe(enUso, base, corregir('definiciones', 'd1', { cita: 'Cita uno, corregida.' }))).despues.crudo
    expect(loQueDice(junto, tras(junto, borrar('definiciones', 'd1')))).toEqual([
      'papelera: La definición «Cita uno, corregida.» está en la papelera: en la copia estaba borrada. También se han ido el autor «Autor Ficticio» y el documento «Carta Inventada», que solo se seguían viendo por eso.',
    ])
  })
})

describe('lo que ya no se ve en ningún sitio', () => {
  it('un término vaciado, con sus definiciones: una sola línea', () => {
    expect(loQueDice(base, tras(base, borrar('terminos', 't1'), VACIAR))).toEqual([
      'no-se-ve: El término «lago» y 2 definiciones suyas ya no se ven: en la copia se habían vaciado de la papelera.',
    ])
  })

  it('una definición, con su propia marca', () => {
    expect(loQueDice(base, tras(base, borrar('definiciones', 'd1'), VACIAR))).toEqual([
      'no-se-ve: La definición «Cita uno.» ya no se ve: en la copia se había vaciado de la papelera.',
    ])
  })

  it('un documento, con sus ediciones', () => {
    expect(loQueDice(base, tras(base, borrar('obras', 'o2'), VACIAR))).toEqual([
      'no-se-ve: El documento «Libro Inventado» y una edición suya ya no se ven: en la copia se habían vaciado de la papelera.',
    ])
  })

  it('la definición que aquí se le puso y allí no se conocía no se vació: está en la papelera', () => {
    const aqui = tras(base, crear('definiciones', 'd4', { cita: 'Cita cuatro.' }, { t1: false }))
    expect(loQueDice(aqui, tras(base, borrar('terminos', 't1'), VACIAR))).toEqual([
      'no-se-ve: El término «lago» y 2 definiciones suyas ya no se ven: en la copia se habían vaciado de la papelera. Una definición suya se ha quedado sin él y está en la papelera.',
    ])
  })

  it('lo que aquí estaba en la papelera, y allí se vació, se dice aparte y no como una pérdida', () => {
    const borrado = tras(base, borrar('terminos', 't1'), borrar('definiciones', 'd3'))
    expect(loQueDice(borrado, tras(borrado, VACIAR))).toEqual([
      'vaciada: La definición «Cita tres.» ya no está en la papelera: en la copia se había vaciado.',
      'vaciada: El término «lago» y 2 definiciones suyas ya no están en la papelera: en la copia se habían vaciado.',
    ])
  })

  it('una definición que aquí estaba en la papelera con su término, y allí se vació con él', () => {
    const aqui = tras(base, borrar('terminos', 't1'))
    const copia = tras(base, borrar('terminos', 't1'), VACIAR)
    expect(loQueDice(aqui, copia)).toEqual(['vaciada: El término «lago» y 2 definiciones suyas ya no están en la papelera: en la copia se habían vaciado.'])
  })
})

describe('lo que se ha unido, o ya no lo está', () => {
  it('un término unido a otro: lo suyo se ve en el otro', () => {
    expect(loQueDice(base, tras(base, unirTerminos('t2', ['t1'])))).toEqual([
      'unida: El término «lago» se ha unido a «isla», como en la copia: 2 definiciones suyas se ven ahora en «isla».',
    ])
  })

  it('si no tenía definiciones, se dice sin más', () => {
    expect(loQueDice(base, tras(base, unirTerminos('t2', ['t3'])))).toEqual(['unida: El término «monte» se ha unido a «isla», como en la copia.'])
  })

  it('un documento y un autor: lo suyo es ahora del otro', () => {
    const conOtro = tras(base, crear('autores', 'a2', { nombre: 'Autora Ficticia' }))
    expect(loQueDice(conOtro, tras(conOtro, unirAutores('a2', ['a1']), unirObras('o2', ['o1'])))).toEqual([
      'unida: El autor «Autor Ficticio» se ha unido a «Autora Ficticia», como en la copia: un documento suyo es ahora de «Autora Ficticia».',
      'unida: El documento «Carta Inventada» se ha unido a «Libro Inventado», como en la copia: una edición y una definición suyas son ahora de «Libro Inventado».',
    ])
  })

  it('unido a otro que después se borró: dice de qué término venía cada una', () => {
    expect(loQueDice(base, tras(base, unirTerminos('t2', ['t1']), borrar('terminos', 't2')))).toEqual([
      'papelera: El término «isla» y 3 definiciones suyas están en la papelera: en la copia, el término estaba borrado. 2 de ellas venían de «lago», que se ha unido a «isla».',
      'unida: El término «lago» se ha unido a «isla», como en la copia. Pero «isla» está en la papelera.',
    ])
  })

  it('unido a otro que aquí ya estaba en la papelera: lo suyo se ha ido con él', () => {
    const copia = tras(base, unirTerminos('t2', ['t1']))
    expect(loQueDice(despuesDe(copia, base, borrar('terminos', 't2')), copia)).toEqual([
      'papelera: El término «lago» se ha unido a «isla», como en la copia. Pero «isla» está en la papelera. 2 definiciones suyas se han ido con él.',
    ])
  })

  it('una unión deshecha: el término vuelve a verse aparte, con lo suyo', () => {
    const unidos = tras(base, unirTerminos('t2', ['t1']))
    expect(loQueDice(unidos, tras(unidos, restaurar('terminos', 't1')))).toEqual([
      'separada: El término «lago» ya no está unido a «isla»: en la copia se había cambiado o restaurado después de unirlos. 2 definiciones suyas se ven otra vez en «lago».',
    ])
  })

  it('una unión deshecha de un término que después se borró: lo suyo se ha ido con él', () => {
    const unidos = tras(base, unirTerminos('t2', ['t1']))
    expect(loQueDice(unidos, tras(unidos, restaurar('terminos', 't1'), borrar('terminos', 't1')))).toEqual([
      'papelera: El término «lago» ya no está unido a «isla», y está en la papelera con 2 definiciones suyas que se veían en «isla».',
    ])
  })

  it('unidos en los dos aparatos, cada uno por su lado y al revés: no se dice que se han separado', () => {
    const { informe } = alImportar(tras(base, unirTerminos('t2', ['t1'])), tras(base, unirTerminos('t1', ['t2'])))
    expect(informe.lineas.filter((l) => l.clase !== 'aviso').map((l) => l.frase)).toEqual([
      'El término «isla» se ha unido a «lago», como en la copia: 3 definiciones suyas se ven ahora en «lago».',
    ])
  })
})

describe('lo que ha vuelto', () => {
  it('un término que aquí se borró, y allí se usó después, con lo suyo', () => {
    const aqui = tras(base, borrar('terminos', 't1'))
    expect(loQueDice(aqui, despuesDe(aqui, base, corregir('terminos', 't1', { variantes: ['lagos'] })))[0]).toBe(
      'vuelve: El término «lago» y 2 definiciones suyas han vuelto a verse: en la copia no estaban borrados.',
    )
  })

  it('una definición que solo se había ido con su término, y allí está también en otro', () => {
    const aqui = tras(base, borrar('terminos', 't2'))
    expect(loQueDice(aqui, tras(base, cambiarTerminosDe('d3', { poner: ['t3'], quitar: [] })))).toEqual(['vuelve: La definición «Cita tres.» ha vuelto a verse, en «monte».'])
  })

  it('lo que se había vaciado aquí y allí se borró otra vez está en la papelera', () => {
    const aqui = tras(base, borrar('terminos', 't3'), VACIAR)
    const copia = despuesDe(aqui, base, borrar('terminos', 't3'))
    expect(loQueDice(aqui, copia)).toEqual(['vuelve: El término «monte» está otra vez en la papelera.'])
  })
})

describe('un solo aparato que importa su propia copia', () => {
  it('no se ha perdido, ni ha vuelto, ni se ha unido nada', () => {
    const copia = tras(base, unirTerminos('t2', ['t1']), borrar('terminos', 't3'))
    const aqui = tras(copia, VACIAR, corregir('definiciones', 'd3', { cita: 'Cita tres, corregida.' }))
    expect(enTexto(alImportar(aqui, copia).informe)).toEqual([])
  })
})
