/**
 * El informe de una importación, causa por causa. Cada caso es una historia corta de dos aparatos que parten de lo mismo, y dice, entero, lo que
 * lee el dueño en el que importa. Todos los datos son inventados. Lo que tiene que cumplir siempre lo mira de paso informe-comprobado.ts.
 */
import { describe, expect, it } from 'vitest'
import { loQuePasariaABorradores } from '../../src/datos/informe-borradores'
import { cambiarTerminosDe, fijarPreferida, mandarAPapelera, ponerVersiculo, restaurar, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { unirAutores, unirObras, unirTerminos } from '../../src/datos/nucleo/unir'
import { alImportar, alReemplazar, corregir, crear, despuesDe, enTexto, foto, loQueDice, tras } from './ayudas-informe'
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
      'papelera: El término «lago» está en la papelera, pero se sigue viendo porque se le puso un versículo después. Restáuralo si quieres conservarlo. 2 definiciones suyas ya no se ven: están en la papelera.',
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

describe('lo que decía aquí y ha cambiado por lo que traía la copia', () => {
  it('de una definición: qué ha cambiado, y lo que decía, entero', () => {
    const larga = 'Una nota de aquí.\n\nCon dos párrafos.'
    const aqui = tras(base, corregir('definiciones', 'd1', { miNota: larga, pagina: '12' }))
    const { informe } = alImportar(aqui, despuesDe(aqui, base, corregir('definiciones', 'd1', { cita: 'Cita uno, corregida.' })))
    expect(enTexto(informe)).toEqual(['sustituida: La definición «Cita uno, corregida.» ha cambiado por lo que traía la copia: cita literal, página y mi nota.'])
    expect(informe.lineas[0]?.textos).toEqual([
      { campo: 'cita', etiqueta: 'Cita literal', antes: 'Cita uno.', despues: 'Cita uno, corregida.' },
      { campo: 'pagina', etiqueta: 'Página', antes: '12', despues: '' },
      { campo: 'miNota', etiqueta: 'Mi nota', antes: larga, despues: '' },
    ])
  })

  it('rellenar lo que estaba vacío, o sin elegir, no quita nada: no se dice', () => {
    const verificada = { estado: 'verificada', fechaVerificacion: '2026-12-01', cotejadaCon: 'La edición impresa.', clase: 'formal', pagina: '7' } as const
    expect(loQueDice(base, tras(base, corregir('definiciones', 'd1', verificada)))).toEqual([])
  })

  it('las fechas, lo que se elige de una lista y lo que apunta a otra ficha, como se leen en la app', () => {
    const enLosDos = tras(base, corregir('definiciones', 'd1', { edicionId: 'e1', clase: 'formal', fecha: { precision: 'mes', anio: 1901, mes: 5 }, fechaConsulta: '2026-12-01' }))
    const copia = tras(enLosDos, corregir('definiciones', 'd1', { obraId: 'o2', edicionId: 'e2', clase: 'sin', fecha: null, fechaConsulta: '2026-12-20' }))
    const [linea] = alImportar(enLosDos, copia).informe.lineas
    expect(linea?.textos.map(({ etiqueta, antes, despues }) => `${etiqueta}: ${antes} → ${despues}`)).toEqual([
      'Clase: Definición formal → Sin clasificar',
      'Documento: Carta Inventada → Libro Inventado',
      'Fecha propia: mayo de 1901 → ',
      'Edición: Edición Inventada → Edición Segunda',
      'Fecha de consulta: 01-12-2026 → 20-12-2026',
    ])
  })

  it('lo que apuntaba a otra ficha, con el nombre que tenía entonces', () => {
    const copia = tras(base, corregir('obras', 'o1', { titulo: 'Libro Inventado' }), corregir('definiciones', 'd1', { obraId: 'o2' }))
    const [definicion] = alImportar(base, copia).informe.lineas
    expect(definicion?.textos).toEqual([{ campo: 'obraId', etiqueta: 'Documento', antes: 'Carta Inventada', despues: 'Libro Inventado' }])
  })

  it('de una lista, si falta algo de lo que había; añadir no quita nada', () => {
    const enLosDos = tras(base, corregir('terminos', 't1', { variantes: ['lagos', 'laguna, o charca'] }))
    expect(loQueDice(enLosDos, tras(enLosDos, corregir('terminos', 't1', { variantes: ['lagos', 'laguna, o charca', 'lagunas'] })))).toEqual([])
    const { informe } = alImportar(enLosDos, tras(enLosDos, corregir('terminos', 't1', { variantes: ['lagos'] })))
    expect(enTexto(informe)).toEqual(['sustituida: El término «lago» ha cambiado por lo que traía la copia: variantes.'])
    expect(informe.lineas[0]?.textos).toEqual([{ campo: 'variantes', etiqueta: 'Variantes', antes: 'lagos\nlaguna, o charca', despues: 'lagos' }])
  })

  it('de algo que está en la papelera, o que ya no se ve, también: al devolverlo diría otra cosa', () => {
    const copia = tras(base, corregir('definiciones', 'd1', { cita: 'Cita uno, corregida.' }), borrar('definiciones', 'd1'))
    expect(loQueDice(base, copia)).toEqual([
      'papelera: La definición «Cita uno, corregida.» está en la papelera: en la copia estaba borrada.',
      'sustituida: La definición «Cita uno, corregida.», que está en la papelera, ha cambiado por lo que traía la copia: cita literal.',
    ])
    expect(loQueDice(base, tras(copia, VACIAR))[1]).toBe(
      'sustituida: La definición «Cita uno.», que ya no se ve, ha cambiado por lo que traía la copia: cita literal.',
    )
  })
})

describe('las que estaban documentadas y han pasado a Borradores', () => {
  const entera = { cita: 'Cita entera.', localizacion: 'n. 3', fechaConsulta: '2026-12-01' }
  const documentada = tras(
    base,
    corregir('obras', 'o1', { tipoDocumento: 'Carta', fecha: { precision: 'anio', anio: 1901 }, url: 'https://fuentes.invalid/carta' }),
    corregir('definiciones', 'd1', entera),
    corregir('definiciones', 'd2', { ...entera, cita: 'Otra entera.', obraId: 'o1' }),
    corregir('definiciones', 'd3', { ...entera, cita: 'Una entera.', obraId: 'o1', fecha: { precision: 'anio', anio: 1902 } }),
  )

  it('por algo suyo: su línea, con lo que le falta', () => {
    const { informe } = alImportar(documentada, tras(documentada, corregir('definiciones', 'd1', { localizacion: '' })))
    expect(enTexto(informe)).toEqual([
      'borradores: La definición «Cita entera.» ha pasado a Borradores. Falta la localización exacta (número, capítulo, cuestión y artículo, canon, página…).',
      'sustituida: La definición «Cita entera.» ha cambiado por lo que traía la copia: localización exacta.',
    ])
    expect(informe.lineas[0]?.faltan.map((p) => p.campo)).toEqual(['localizacion'])
  })

  it('por algo de su documento: una sola línea, que las nombra a todas', () => {
    const { informe } = alImportar(documentada, tras(documentada, corregir('obras', 'o1', { fecha: null })))
    const [linea, ...demas] = informe.lineas
    expect(linea?.faltan.map((p) => p.campo)).toEqual(['fecha'])
    expect(linea?.frase).toBe(`2 definiciones del documento «Carta Inventada» han pasado a Borradores. ${linea?.faltan[0]?.mensaje}`)
    expect(linea?.con.map((f) => f.nombre)).toEqual(['Cita entera.', 'Otra entera.'])
    expect(demas.map((l) => l.frase)).toEqual(['El documento «Carta Inventada» ha cambiado por lo que traía la copia: fecha.'])
  })

  it('antes de unir se sabe cuáles pasarían, y no dice que ya haya pasado', () => {
    const alUnir = (gesto: ReturnType<typeof unirObras>) => loQuePasariaABorradores({ antes: foto(documentada), despues: foto(tras(documentada, gesto)) })
    // El que queda no tiene autor, y unir no se lo pone.
    expect(alUnir(unirObras('o2', ['o1'])).map((l) => l.frase)).toEqual([
      '3 definiciones del documento «Libro Inventado» pasarían a Borradores. Falta el autor (persona u organización).',
    ])
    expect(alUnir(unirObras('o1', ['o2']))).toEqual([])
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

  it('de unos datos dañados, en los que el término de una definición solo tiene el nombre: él no se la ha llevado', () => {
    const danados = crudoCon({ definiciones: [definicion('d1', { cita: 'Cita uno.' })], enlaces: [enlace('d1', 't9', { nombre: 'charca' })] })
    const copia = tras(danados, crear('terminos', 't1', { nombre: 'lago' }), cambiarTerminosDe('d1', { poner: ['t1'], quitar: [] }), borrar('terminos', 't1'), VACIAR)
    expect(loQueDice(danados, copia)).toEqual([
      'no-se-ve: La definición «Cita uno.» ya no se ve: se vació de la papelera con sus términos, «lago» y «charca». También se ha ido el término «charca», que solo se seguía viendo por eso.',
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

  it('un documento que se unió a otro, y aquí se sigue usando: dice también por qué se sigue viendo', () => {
    // Aquí tenía una edición que allí no se conocía, y se le puso después una definición más.
    const conOtraEdicion = tras(base, crear('ediciones', 'e9', { obraId: 'o1', titulo: 'Edición Nueva' }))
    const copia = despuesDe(conOtraEdicion, base, unirObras('o2', ['o1']))
    const { informe, despues } = alImportar(despuesDe(copia, conOtraEdicion, corregir('definiciones', 'd3', { obraId: 'o1' })), copia)
    const porQueSeVe = despues.calculo.derivado.avisos.find((a) => a.id === 'o1')?.frase
    expect(enTexto(informe)).toEqual([
      `papelera: El documento «Carta Inventada» se ha unido a «Libro Inventado», como en la copia: una edición y una definición suyas son ahora de «Libro Inventado». Una edición suya se ha ido con él. ${porQueSeVe}`,
    ])
  })

  it('un documento que se unió a otro que después se vació, con lo suyo: se dice, aunque se llamen igual', () => {
    const enLosDos = tras(base, corregir('obras', 'o2', { titulo: 'Carta Inventada' }), borrar('definiciones', 'd1'))
    const copia = tras(enLosDos, unirObras('o2', ['o1']), borrar('obras', 'o2'), VACIAR)
    expect(loQueDice(enLosDos, copia)).toEqual([
      'no-se-ve: El documento «Carta Inventada» y 2 ediciones suyas ya no se ven: en la copia se habían vaciado de la papelera.',
      'vaciada: La definición «Cita uno.» ya no está en la papelera: en la copia se había vaciado.',
      'unida: El documento «Carta Inventada» se ha unido a «Carta Inventada», como en la copia. Pero «Carta Inventada» se vació de la papelera.',
    ])
  })

  it('unido a otro que después se borró: dice de qué término venía cada una', () => {
    expect(loQueDice(base, tras(base, unirTerminos('t2', ['t1']), borrar('terminos', 't2')))).toEqual([
      'papelera: El término «isla» y 3 definiciones suyas están en la papelera: en la copia, el término estaba borrado. 2 de ellas venían de «lago», que se ha unido a «isla».',
      'unida: El término «lago» se ha unido a «isla», como en la copia. Pero «isla» está en la papelera.',
    ])
  })

  it('si se le unieron muchos, cuántos: cada uno tiene su línea', () => {
    const otros = ['t4', 't5', 't6']
    const conMas = tras(base, ...otros.flatMap((t) => [crear('terminos', t, { nombre: `palabra ${t}` }), crear('definiciones', `de ${t}`, { cita: `Cita de ${t}.` }, { [t]: false })]))
    const [primera, ...demas] = loQueDice(conMas, tras(conMas, unirTerminos('t2', ['t1', ...otros]), borrar('terminos', 't2')))
    expect(primera).toBe(
      'papelera: El término «isla» y 6 definiciones suyas están en la papelera: en la copia, el término estaba borrado. 5 de ellas venían de 4 términos que se han unido a «isla».',
    )
    expect(demas).toHaveLength(4)
  })

  it('unido a otro que aquí ya estaba en la papelera: lo suyo se ha ido con él', () => {
    const copia = tras(base, unirTerminos('t2', ['t1']))
    expect(loQueDice(despuesDe(copia, base, borrar('terminos', 't2')), copia)).toEqual([
      'papelera: El término «lago» se ha unido a «isla», como en la copia. Pero «isla» está en la papelera. 2 definiciones suyas se han ido con él.',
    ])
  })

  it('unido a otro después de que la versión 1 le pasara a ese una definición: devolverlo no la trae, y ella tiene su línea', () => {
    const conElPrimero = enlace('d1', 't1', { segunV1: 10 })
    const enLosDos = crudoCon({ terminos: [termino('t1', { nombre: 'lago' }), termino('t2', { nombre: 'laguna' })], definiciones: [definicion('d1', { cita: 'Cita uno.' })], enlaces: [conElPrimero] })
    const copia = tras({ ...enLosDos, enlaces: new Map([conElPrimero, enlace('d1', 't2', { segunV1: 20 })].map((l) => [l.id, l])) }, unirTerminos('t2', ['t1']))
    expect(loQueDice(despuesDe(copia, enLosDos, borrar('terminos', 't2')), copia)).toEqual([
      'papelera: La definición «Cita uno.» está en la papelera con su término, «laguna».',
      'unida: El término «lago» se ha unido a «laguna», como en la copia. Pero «laguna» está en la papelera.',
    ])
  })

  it('una definición que se había quitado de él antes de unirlo no vuelve al devolverlo: también tiene su línea', () => {
    // Las de «lago» se veían en «isla», que se quedó con ellas; de ahí se pasó una a «valle», se unió «isla» a «valle» y se borró «valle».
    const enLosDos = tras(base, unirTerminos('t2', ['t1']))
    const aValle = [crear('terminos', 't9', { nombre: 'valle' }), cambiarTerminosDe('d1', { poner: ['t9'], quitar: ['t2'] })]
    expect(loQueDice(enLosDos, tras(enLosDos, ...aValle, unirTerminos('t9', ['t2']), borrar('terminos', 't9')))).toEqual([
      'papelera: La definición «Cita uno.» está en la papelera con su término, «valle».',
      'papelera: El término «isla» se ha unido a «valle», como en la copia. Pero «valle» está en la papelera. 2 definiciones suyas se han ido con él.',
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

  it('y si algo lo sigue usando, se sigue viendo: se dice también por qué', () => {
    const unidos = tras(base, unirTerminos('t2', ['t1']))
    const copia = tras(unidos, restaurar('terminos', 't1'), borrar('terminos', 't1'))
    // En un tercer aparato, que no sabía nada de eso, se le puso después un versículo; y su copia ya se ha traído aquí.
    const aqui = alImportar(unidos, despuesDe(copia, base, ponerVersiculo('t1', versiculo('2'), false))).despues.crudo
    expect(loQueDice(aqui, copia)).toEqual([
      'papelera: El término «lago» ya no está unido a «isla». El término «lago» está en la papelera, pero se sigue viendo porque se le puso un versículo después. Restáuralo si quieres conservarlo. 2 definiciones suyas ya no se ven: están en la papelera.',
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

describe('las definiciones que han cambiado de término', () => {
  it('quitada de uno, y puesta en otro', () => {
    const enLosDos = tras(base, cambiarTerminosDe('d3', { poner: ['t3'], quitar: [] }))
    expect(loQueDice(enLosDos, tras(enLosDos, cambiarTerminosDe('d3', { poner: ['t1'], quitar: ['t2', 't3'] })))).toEqual([
      'palabras: La definición «Cita tres.» ya no está en «isla» ni en «monte»: en la copia se había quitado. Ahora está en «lago».',
    ])
  })

  it('si se ha ido con un término que se ha separado, lo dice la línea de él', () => {
    const unidos = tras(base, unirTerminos('t2', ['t1']))
    expect(alImportar(unidos, tras(unidos, restaurar('terminos', 't1'))).informe.lineas.map((l) => l.clase)).toEqual(['separada'])
  })

  it('y si el que se ha separado está en la papelera, y ella no, lo dice ella', () => {
    const unidos = tras(base, unirTerminos('t2', ['t1']))
    const copia = tras(unidos, restaurar('terminos', 't1'), borrar('terminos', 't1'), restaurar('definiciones', 'd1'))
    expect(loQueDice(unidos, copia)).toContain('palabras: La definición «Cita uno.» ya no está en «isla». Ahora está en «lago».')
  })
})

describe('las preferidas', () => {
  const conPreferida = tras(base, fijarPreferida('d1', 't1', true))

  it('ahora es otra', () => {
    expect(loQueDice(conPreferida, tras(conPreferida, fijarPreferida('d2', 't1', true)))).toEqual([
      'preferida: En «lago», la preferida es ahora «Cita dos.»; antes era «Cita uno.».',
    ])
  })

  it('ya no hay ninguna, o ahora la hay', () => {
    const sinElla = tras(conPreferida, fijarPreferida('d1', 't1', false))
    expect(loQueDice(conPreferida, sinElla)).toEqual(['preferida: En «lago» ya no hay ninguna marcada como preferida; antes lo era «Cita uno.».'])
    expect(loQueDice(base, conPreferida)).toEqual(['preferida: En «lago» está ahora marcada como preferida «Cita uno.».'])
  })

  it('en una acepción, dice cuál', () => {
    const conAcepcion = tras(base, corregir('definiciones', 'd1', { acepcion: 'de agua dulce' }))
    expect(loQueDice(conAcepcion, tras(conAcepcion, fijarPreferida('d1', 't1', true)))).toEqual([
      'preferida: En «lago» (acepción «de agua dulce») está ahora marcada como preferida «Cita uno.».',
    ])
  })

  it('si la que lo era se ha ido, o la que lo es ha llegado con su marca, no hace falta decirlo', () => {
    expect(alImportar(conPreferida, tras(conPreferida, borrar('definiciones', 'd1'))).informe.lineas.map((l) => l.clase)).toEqual(['papelera'])
    expect(loQueDice(base, tras(base, crear('definiciones', 'd4', { cita: 'Cita cuatro.' }, { t1: true })))).toEqual([])
    expect(loQueDice(conPreferida, tras(conPreferida, corregir('definiciones', 'd1', { acepcion: 'de agua dulce' })))).toEqual([])
  })

  it('si cada aparato marcó una, lo dice el aviso, y nada más', () => {
    const [una, otra] = [tras(base, fijarPreferida('d1', 't1', true)), tras(base, fijarPreferida('d2', 't1', true))]
    expect(loQueDice(una, otra)).toEqual([
      'aviso: En «lago» hay más de una definición marcada como preferida: se enseña «Cita dos.». También: «Cita uno.».',
    ])
  })
})

describe('al reemplazarlo todo por una copia', () => {
  /** Una copia de hace tiempo, hecha antes de que aquí se escribiera «lago» con sus definiciones. */
  const sinLago = crudoCon({
    terminos: [termino('t2', { nombre: 'isla' }), termino('t3', { nombre: 'monte' })],
    autores: [...base.autores.values()],
    obras: [...base.obras.values()],
    ediciones: [...base.ediciones.values()],
    definiciones: [definicion('d3', { cita: 'Cita tres.' })],
    enlaces: [enlace('d3', 't2')],
  })

  it('lo que no trae ya no está: no hay nada que recuperar, y se dice cómo se vuelve', () => {
    const { informe } = alReemplazar(base, sinLago)
    expect(enTexto(informe)).toEqual(['no-se-ve: El término «lago» y 2 definiciones suyas no están en la copia.'])
    expect(informe.lineas[0]).toMatchObject({ donde: 'no se ve', recuperar: null, con: [{ id: 'd1' }, { id: 'd2' }] })
    expect(informe.comoVolver).toBe(
      'Para volver a tener lo que no lleva «Recuperar», ponlo otra vez a mano o, si prefieres dejarlo todo como estaba antes de importar, usa «Deshacer la última importación».',
    )
    expect(informe.contado).toEqual([])
  })

  it('lo que trae en la papelera sí se puede recuperar', () => {
    const { informe } = alReemplazar(base, tras(base, borrar('terminos', 't1')))
    expect(enTexto(informe)).toEqual(['papelera: El término «lago» y 2 definiciones suyas están en la papelera: en la copia, el término estaba borrado.'])
    expect(informe.lineas[0]?.recuperar).not.toBeNull()
    expect(informe.comoVolver).toBeNull()
  })

  it('de una copia dañada, que nombra un término y no lo trae: lo que se veía en él no se ha ido con él, que se sigue viendo', () => {
    const danada = crudoCon({ definiciones: [definicion('d2', { cita: 'Cita dos.' })], enlaces: [enlace('d2', 't1')] })
    const dice = enTexto(alReemplazar(base, danada).informe)
    expect(dice).toContain('no-se-ve: La definición «Cita uno.» no está en la copia.')
    expect(dice).toContain('aviso: El término «palabra ficticia t1» no consta entre tus datos, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.')
  })
})

describe('lo que hay que avisar de lo que se ve ahora', () => {
  it('una definición que se ha quedado sin su palabra se avisa una vez, aunque se enseñe en dos términos sin nombre', () => {
    const danados = crudoCon({ definiciones: [definicion('d1'), definicion('d2')] })
    const [uno = '', otro = ''] = foto(danados).calculo.visto.terminos.keys()
    const { informe } = alImportar(danados, tras(danados, crear('definiciones', 'd3', { cita: 'Cita tres.' }, { [uno]: false, [otro]: false })))
    expect(informe.lineas).toMatchObject([{ clase: 'aviso', id: 'd3', con: [{ id: uno }, { id: otro }] }])
  })
})

describe('un solo aparato que importa su propia copia', () => {
  it('no se ha perdido, ni ha vuelto, ni se ha unido nada', () => {
    const copia = tras(base, unirTerminos('t2', ['t1']), borrar('terminos', 't3'))
    const aqui = tras(copia, VACIAR, corregir('definiciones', 'd3', { cita: 'Cita tres, corregida.' }))
    expect(enTexto(alImportar(aqui, copia).informe)).toEqual([])
  })
})
