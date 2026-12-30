import { describe, expect, it } from 'vitest'
import {
  borradaDesde,
  clonar,
  conExistencia,
  contenidoDe,
  crudoVacio,
  estadoGuardado,
  existenciaDe,
  fechaMasAlta,
  fechaMasAltaHasta,
  idCapitulo,
  idEnlace,
  idExpresion,
  idFamilia,
  idProvisional,
  idVersiculo,
  iguales,
  marcaDe,
  mismoCrudo,
  partirClave,
  sinMarcasViejas,
  TABLAS_DEL_CRUDO,
  textoCanonico,
} from '../../../src/datos/nucleo/crudo'
import {
  alReves,
  autor,
  borrada,
  capitulo,
  crudoCon,
  definicion,
  edicion,
  enlace,
  expresion,
  familia,
  marca,
  obra,
  termino,
  versiculo,
} from './ayudas'

describe('Identificadores de los apuntes', () => {
  it('salen de lo que unen, así que dos aparatos que apuntan lo mismo escriben el mismo registro', () => {
    expect(idEnlace('d1', 't1')).toBe('d1~t1')
    expect(idExpresion('t9', 't1')).toBe('t9~t1')
    expect(idCapitulo('lucas', 3)).toBe('lucas.3')
    expect(idProvisional('d1')).toBe('p-d1')
  })

  it('un lazo de familia es el mismo se diga en el orden que se diga; una expresión, no', () => {
    expect(idFamilia('t2', 't1')).toBe('t1~t2')
    expect(idFamilia('t1', 't2')).toBe('t1~t2')
    expect(idExpresion('t1', 't2')).not.toBe(idExpresion('t2', 't1'))
  })

  it('un versículo con la misma forma y con otra son dos apuntes', () => {
    const ref = { libro: 'lucas', capitulo: 1, versiculo: '2' }
    expect(idVersiculo('t1', ref, false)).toBe('t1~lucas.1.2')
    expect(idVersiculo('t1', ref, true)).toBe('t1~lucas.1.2~otra')
  })

  it('la clave de una ficha se puede volver a partir', () => {
    expect(partirClave('definiciones:d1')).toEqual({ tabla: 'definiciones', id: 'd1' })
  })
})

describe('Igualdad', () => {
  it('un campo sin definir es como si no estuviera, y el orden de los campos no cuenta', () => {
    expect(iguales({ a: 1, b: undefined }, { a: 1 })).toBe(true)
    expect(iguales({ a: 1 }, { a: 1, b: undefined })).toBe(true)
    expect(iguales({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true)
    expect(iguales({ a: 1 }, { a: 1, b: null })).toBe(false)
    expect(iguales({ a: null }, { a: undefined })).toBe(false)
  })

  it('mira también lo de dentro: listas, fechas y la lista de una marca', () => {
    expect(iguales(termino('t1', { variantes: ['x', 'y'] }), termino('t1', { variantes: ['x', 'y'] }))).toBe(true)
    expect(iguales(termino('t1', { variantes: ['x', 'y'] }), termino('t1', { variantes: ['x'] }))).toBe(false)
    expect(iguales(termino('t1', { variantes: ['x'] }), termino('t1', { variantes: ['x', 'y'] }))).toBe(false)
    expect(iguales(obra('o1', { fecha: { precision: 'anio', anio: 1234 } }), obra('o1', { fecha: { precision: 'anio', anio: 1235 } }))).toBe(false)
    expect(iguales(marca('terminos', 't1', 20, { con: { d1: 10 } }), marca('terminos', 't1', 20, { con: { d1: 11 } }))).toBe(false)
  })

  it('un identificador que se llame como algo que todos los objetos ya tienen cuenta como cualquier otro', () => {
    const lista = (con: Record<string, number>) => marca('terminos', 't1', 20, { con })
    expect(iguales(lista({ d1: 10 }), lista({ d1: 10, constructor: 10 }))).toBe(false)
    expect(iguales(lista({ d1: 10, constructor: 10 }), lista({ d1: 10 }))).toBe(false)
    expect(iguales(lista({ constructor: 10 }), lista({ constructor: 10 }))).toBe(true)
  })

  it('dos crudos son iguales si guardan lo mismo, en el orden que sea', () => {
    const c = crudoCon({
      terminos: [termino('t1'), termino('t2')],
      enlaces: [enlace('d1', 't1'), enlace('d1', 't2')],
      marcas: [marca('obras', 'o1', 5)],
    })
    expect(mismoCrudo(c, alReves(c))).toBe(true)
    expect(mismoCrudo(c, clonar(c))).toBe(true)
  })

  it('y distintos si cambia, falta o sobra algo en cualquiera de las tablas', () => {
    const lleno = crudoCon({
      terminos: [termino('t1')],
      autores: [autor('a1')],
      obras: [obra('o1')],
      ediciones: [edicion('e1', 'o1')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't1')],
      versiculos: [versiculo('t1', '1')],
      familias: [familia('t1', 't2')],
      expresiones: [expresion('t3', 't1')],
      capitulos: [capitulo(1)],
      marcas: [marca('terminos', 't9', 5)],
    })
    expect(TABLAS_DEL_CRUDO).toHaveLength(11)
    for (const t of TABLAS_DEL_CRUDO) {
      const sinEsaTabla = clonar(lleno)
      sinEsaTabla[t].clear()
      expect(mismoCrudo(lleno, sinEsaTabla), t).toBe(false)
      expect(mismoCrudo(sinEsaTabla, lleno), t).toBe(false)
      const cambiado = clonar(lleno)
      const tabla = cambiado[t] as Map<string, { id: string; actualizadoEn: number }>
      for (const [id, r] of tabla) tabla.set(id, { ...r, actualizadoEn: 11 })
      expect(mismoCrudo(lleno, cambiado), t).toBe(false)
    }
  })
})

describe('Texto canónico', () => {
  it('es el mismo se escriban los campos en el orden que se escriban, y no lleva los indefinidos', () => {
    expect(textoCanonico({ b: 2, a: 'x', c: undefined })).toBe('{"a":"x","b":2}')
    expect(textoCanonico({ a: 'x', b: 2 })).toBe('{"a":"x","b":2}')
    expect(textoCanonico({ a: null, b: [2, 1], c: 'dice «ficticia»\n' })).toBe('{"a":null,"b":[2,1],"c":"dice «ficticia»\\n"}')
  })

  it('escribe también lo de dentro: la lista de una marca y las fechas, con sus claves en orden', () => {
    const lista = (con: Record<string, number>) => textoCanonico(marca('terminos', 't1', 20, { con }))
    expect(lista({ d2: 5, d1: 7 })).toBe('{"actualizadoEn":20,"borradoEn":20,"con":{"d1":7,"d2":5},"id":"t1","tabla":"terminos"}')
    expect(lista({ d1: 7, d2: 5 })).toBe(lista({ d2: 5, d1: 7 }))
    expect(lista({ d1: 7, d2: 6 })).not.toBe(lista({ d1: 7, d2: 5 }))
    const conFecha = (anio: number) => textoCanonico(obra('o1', { fecha: { precision: 'anio', anio } }))
    expect(conFecha(1234)).toContain('"fecha":{"anio":1234,"precision":"anio"}')
    expect(conFecha(1234)).not.toBe(conFecha(1235))
  })
})

describe('Los dos registros de una ficha', () => {
  const t = termino('t1', { actualizadoEn: 30, existeEn: 20, borradoEn: 20, unidoA: 't2' })

  it('la existencia son tres campos, y el contenido, lo demás', () => {
    expect(existenciaDe(t)).toEqual({ existeEn: 20, borradoEn: 20, unidoA: 't2' })
    expect(contenidoDe(t)).toEqual({ id: 't1', creadoEn: 10, actualizadoEn: 30, nombre: t.nombre, variantes: [] })
    expect('unidoA' in existenciaDe(termino('t1'))).toBe(false)
  })

  it('se puede juntar el contenido de una versión con la existencia de otra', () => {
    const viva = conExistencia(t, { existeEn: 40, borradoEn: null })
    expect(viva).toEqual(termino('t1', { actualizadoEn: 30, existeEn: 40 }))
    expect('unidoA' in viva).toBe(false)
  })
})

describe('En qué estado está una ficha, y desde cuándo', () => {
  const casos = {
    viva: crudoCon({ terminos: [termino('t1', { existeEn: 15 })] }),
    papelera: crudoCon({ terminos: [borrada(termino('t1'), 20)] }),
    'tapada, con la misma fecha': crudoCon({ terminos: [borrada(termino('t1'), 20)], marcas: [marca('terminos', 't1', 20)] }),
    'tapada, y viva por dentro': crudoCon({ terminos: [termino('t1', { existeEn: 15 })], marcas: [marca('terminos', 't1', 30)] }),
    vaciada: crudoCon({ marcas: [marca('terminos', 't1', 30)] }),
    ausente: crudoVacio(),
    'marca más vieja que su existencia': crudoCon({ terminos: [termino('t1', { existeEn: 31 })], marcas: [marca('terminos', 't1', 30)] }),
    'marca de otra tabla': crudoCon({ terminos: [borrada(termino('t1'), 20)], marcas: [marca('obras', 't1', 30)] }),
    'solo una marca de otra tabla': crudoCon({ marcas: [marca('obras', 't1', 30)] }),
  }

  it.each([
    ['viva', 'viva', 15],
    ['papelera', 'papelera', 20],
    ['tapada, con la misma fecha', 'tapada', 20],
    ['tapada, y viva por dentro', 'tapada', 30],
    ['vaciada', 'vaciada', 30],
    ['ausente', 'ausente', -Infinity],
    ['marca más vieja que su existencia', 'viva', 31],
    ['marca de otra tabla', 'papelera', 20],
    ['solo una marca de otra tabla', 'ausente', -Infinity],
  ] as const)('%s', (caso, estado, desde) => {
    expect(estadoGuardado(casos[caso], 'terminos', 't1')).toBe(estado)
    expect(borradaDesde(casos[caso], 'terminos', 't1')).toBe(desde)
  })

  it('la marca de otra tabla con el mismo identificador no es la suya', () => {
    expect(marcaDe(casos['marca de otra tabla'], 'terminos', 't1')).toBeUndefined()
    expect(marcaDe(casos['marca de otra tabla'], 'obras', 't1')?.actualizadoEn).toBe(30)
  })

  it('solo se quitan las marcas más viejas que la existencia de su ficha', () => {
    for (const [caso, c] of Object.entries(casos)) {
      const limpio = sinMarcasViejas(c)
      if (caso === 'marca más vieja que su existencia') expect(limpio.marcas.size).toBe(0)
      else expect(limpio, caso).toBe(c) // no se toca, ni se copia
    }
    expect(casos['marca más vieja que su existencia'].marcas.size).toBe(1)
  })
})

describe('La fecha más alta de lo guardado, de la que parte el reloj', () => {
  it.each([
    ['creación', { terminos: [termino('t1', { creadoEn: 99 })] }],
    ['contenido', { autores: [autor('a1', { actualizadoEn: 99 })] }],
    ['existencia', { obras: [obra('o1', { existeEn: 99 })] }],
    ['borrado', { ediciones: [edicion('e1', 'o1', { borradoEn: 99 })] }],
    ['último cambio de la cita', { definiciones: [definicion('d1', { contenidoEn: 99 })] }],
    ['un enlace', { enlaces: [enlace('d1', 't1', { actualizadoEn: 99 })] }],
    ['una preferida', { enlaces: [enlace('d1', 't1', { preferidaEn: 99 })] }],
    ['lo que dijo la versión 1', { enlaces: [enlace('d1', 't1', { segunV1: 99 })] }],
    ['un versículo', { versiculos: [versiculo('t1', '1', { actualizadoEn: 99 })] }],
    ['un lazo de familia quitado', { familias: [familia('t1', 't2', { borradoEn: 99 })] }],
    ['una expresión', { expresiones: [expresion('t1', 't2', { actualizadoEn: 99 })] }],
    ['un capítulo', { capitulos: [capitulo(1, { actualizadoEn: 99 })] }],
    ['una marca', { marcas: [marca('terminos', 't1', 5, { actualizadoEn: 99 })] }],
    ['cuándo se vació', { marcas: [marca('terminos', 't1', 5, { borradoEn: 99 })] }],
    ['la lista de una marca', { marcas: [marca('terminos', 't1', 5, { con: { d1: 7, d2: 99 } })] }],
  ])('%s', (_, cosas) => {
    const c = crudoCon({ terminos: [termino('t0')], ...cosas })
    expect(fechaMasAlta(c)).toBe(99)
    // Hasta un tope: la que pasa de él no cuenta, esté donde esté, y queda la siguiente.
    expect([fechaMasAltaHasta(c, 99), fechaMasAltaHasta(c, 98)]).toEqual([99, 10])
  })

  it('sin datos, cero', () => {
    expect(fechaMasAlta(crudoVacio())).toBe(0)
  })

  it('si todas pasan del tope, cero también', () => {
    expect(fechaMasAltaHasta(crudoCon({ terminos: [termino('t0')] }), 9)).toBe(0)
  })

  it('por larga que sea la lista de una marca', () => {
    const con = Object.fromEntries(Array.from({ length: 200_000 }, (_, i) => [`d${i}`, i]))
    expect(fechaMasAlta(crudoCon({ marcas: [marca('terminos', 't1', 10, { con })] }))).toBe(199_999)
  })
})
