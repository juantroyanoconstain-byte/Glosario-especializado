import { describe, expect, it } from 'vitest'
import { TABLAS, type Tabla } from '../../../src/dominio/tipos'
import { claveDeAviso } from '../../../src/datos/nucleo/avisos'
import { APUNTES, type Aviso, type Calculo, type Crudo } from '../../../src/datos/nucleo/tipos'
import { vista } from '../../../src/datos/nucleo/vista'
import { autor, borrada, capitulo, crudoCon, definicion, edicion, enlace, expresion, familia, marca, obra, termino, versiculo } from './ayudas'
import { situacion, ver } from './ayudas-vista'

describe('Lo guardado y lo que se ve', () => {
  it('sin nada raro, se ve lo guardado tal cual, y las tablas ni se copian', () => {
    const guardado = crudoCon({
      terminos: [termino('t1'), termino('t2')],
      autores: [autor('a1')],
      obras: [obra('o1', { autorId: 'a1' })],
      ediciones: [edicion('e1', 'o1')],
      definiciones: [definicion('d1', { obraId: 'o1', edicionId: 'e1' })],
      enlaces: [enlace('d1', 't1', { preferida: true })],
      versiculos: [versiculo('t1', '1')],
      familias: [familia('t1', 't2')],
      expresiones: [expresion('t2', 't1')],
      capitulos: [capitulo(1)],
    })
    const { visto, derivado } = ver(guardado)
    for (const t of [...TABLAS, ...APUNTES]) {
      expect(visto[t], t).toBe(guardado[t])
    }
    expect(visto.marcas.size).toBe(0)
    expect(derivado.avisos).toEqual([])
  })

  it('lo que se ve no se puede tomar por lo guardado, ni al compilar ni al ejecutar', () => {
    const { visto } = vista(crudoCon({ terminos: [termino('t1')] }))
    // @ts-expect-error Un «Estado» no es un «Crudo»: si algún día esta línea compila, se podría guardar una vista.
    const guardado: Crudo = visto
    expect(guardado.clase).toBe('visto')
  })
})

describe('Lo que no se enseña («visto.marcas»)', () => {
  it('es lo tapado, lo que solo tiene marca y lo que se vació con su término o con su documento', () => {
    const c = ver(
      crudoCon({
        terminos: [borrada(termino('tapado'), 50), borrada(termino('en-la-papelera'), 50)],
        definiciones: [definicion('d-con-su-termino')],
        enlaces: [enlace('d-con-su-termino', 'tapado')],
        ediciones: [edicion('e-con-su-documento', 'o-vaciado')],
        marcas: [
          marca('terminos', 'tapado', 50, { con: { 'd-con-su-termino': 10 } }),
          marca('obras', 'o-vaciado', 50, { con: { 'e-con-su-documento': 10 } }),
          marca('autores', 'a-vaciado', 50),
        ],
      }),
    )
    expect(Object.fromEntries([...c.visto.marcas.values()].map((m) => [m.id, m.tabla]))).toEqual({
      tapado: 'terminos',
      'd-con-su-termino': 'definiciones',
      'o-vaciado': 'obras',
      'e-con-su-documento': 'ediciones',
      'a-vaciado': 'autores',
    })
  })

  it('no lleva lo vaciado que se sigue viendo porque hace falta', () => {
    const c = ver(crudoCon({
      terminos: [borrada(termino('t1'), 50)],
      definiciones: [definicion('d1', { existeEn: 60 })],
      enlaces: [enlace('d1', 't1')],
      marcas: [marca('terminos', 't1', 50)],
    }))
    expect(situacion(c, 'terminos', 't1')).toBe('en uso')
    expect(c.visto.marcas.size).toBe(0)
  })

  it('ni la marca de una tabla cuyo identificador se ve en otra (una copia dañada)', () => {
    const c = ver(crudoCon({ terminos: [termino('t1')], marcas: [marca('obras', 't1', 50)] }))
    expect(situacion(c, 'terminos', 't1')).toBe('viva')
    expect(c.visto.marcas.size).toBe(0)
  })
})

describe('Los enlaces de una definición que no se ve', () => {
  /** Los enlaces que entrega la vista, y cómo: puesto («sí» o «preferida») o «quitado». */
  const enlaces = ({ visto }: Calculo) =>
    Object.fromEntries([...visto.enlaces.values()].map((l) => [l.id, l.borradoEn !== null ? 'quitado' : l.preferida ? 'preferida' : 'sí']))
  const SUYA = marca('definiciones', 'd1', 50)

  it('no se entregan: quien los lee no tiene que mirar si su definición está', () => {
    const c = ver(crudoCon({
      terminos: [termino('t1')],
      definiciones: [definicion('d1'), definicion('d2')],
      enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d2', 't1')],
      marcas: [SUYA],
    }))
    expect(situacion(c, 'definiciones', 'd1')).toBe('no se ve')
    expect(enlaces(c)).toEqual({ 'd2~t1': 'sí' })
  })

  it('tampoco los que le quitaron, ni los que le llegan de un término unido a otro', () => {
    const c = ver(crudoCon({
      terminos: [termino('t1'), termino('t2'), borrada(termino('x'), 40, 't1')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'x'), enlace('d1', 't2', { actualizadoEn: 30, borradoEn: 30 })],
      marcas: [SUYA],
    }))
    expect(enlaces(c)).toEqual({})
  })

  it('ni los de la que se vació con su término, aunque él se siga viendo porque otra lo usa', () => {
    const c = ver(crudoCon({
      terminos: [borrada(termino('t1'), 50)],
      definiciones: [definicion('d1'), definicion('d2', { existeEn: 60 })],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't1')],
      marcas: [marca('terminos', 't1', 50, { con: { d1: 10 } })],
    }))
    expect([situacion(c, 'terminos', 't1'), situacion(c, 'definiciones', 'd1')]).toEqual(['en uso', 'no se ve'])
    expect(enlaces(c)).toEqual({ 'd2~t1': 'sí' })
  })

  it('ni los de una de la que solo queda la marca, o que no consta (una copia dañada)', () => {
    const c = ver(crudoCon({ terminos: [termino('t1')], enlaces: [enlace('d1', 't1'), enlace('d-que-no-consta', 't1')], marcas: [SUYA] }))
    expect(enlaces(c)).toEqual({})
  })

  it('los de una que está en la papelera sí, aunque su término no se vea: dicen de qué palabras era', () => {
    const c = ver(crudoCon({
      terminos: [termino('t1'), borrada(termino('t2'), 50)],
      definiciones: [borrada(definicion('d1'), 40), definicion('d2'), definicion('d3')],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't2'), enlace('d3', 'vaciado')],
      marcas: [marca('terminos', 'vaciado', 50)],
    }))
    expect(['d1', 'd2', 'd3'].map((d) => situacion(c, 'definiciones', d))).toEqual(['papelera', 'papelera', 'papelera'])
    expect(enlaces(c)).toEqual({ 'd1~t1': 'sí', 'd2~t2': 'sí', 'd3~vaciado': 'sí' })
  })

  it('si vuelve a verse, los trae como están guardados: no se ha quitado nada', () => {
    const guardado = crudoCon({
      terminos: [termino('t1')],
      definiciones: [definicion('d1', { existeEn: 60 })],
      enlaces: [enlace('d1', 't1', { preferida: true })],
      marcas: [SUYA],
    })
    const c = ver(guardado)
    expect(situacion(c, 'definiciones', 'd1')).toBe('viva')
    expect(c.visto.enlaces).toBe(guardado.enlaces)
  })
})

describe('Avisos de lo que se ve por necesidad', () => {
  const unaDefinicion = { terminos: [termino('t1')], enlaces: [enlace('d1', 't1')] }
  const frase = (cosas: Parameters<typeof crudoCon>[0], tabla: Tabla) => {
    const avisos = ver(crudoCon(cosas)).derivado.avisos.filter((a) => a.tabla === tabla)
    expect(avisos.map((a) => a.clase)).toEqual(['por-necesidad'])
    return avisos[0]?.frase
  }

  it('dicen dónde está, qué la usa y qué hacer, con su género', () => {
    expect(frase({ ...unaDefinicion, definiciones: [definicion('d1', { obraId: 'o1' })], obras: [borrada(obra('o1'), 50)] }, 'obras')).toBe(
      'El documento «Obra Ficticia o1» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.',
    )
    const puestaDespues = { terminos: [borrada(termino('t1'), 50)], enlaces: [enlace('d1', 't1', { actualizadoEn: 60 })] }
    expect(frase({ ...puestaDespues, definiciones: [definicion('d1')] }, 'terminos')).toBe(
      'El término «palabra ficticia t1» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.',
    )
    const conEdicion = { ...unaDefinicion, definiciones: [definicion('d1', { obraId: 'o1', edicionId: 'e1' })], obras: [obra('o1')] }
    const sinTitulo = borrada(edicion('e1', 'o1', { titulo: '', editorial: 'Editorial Ficticia' }), 50)
    expect(frase({ ...conEdicion, ediciones: [sinTitulo] }, 'ediciones')).toBe(
      'La edición «Editorial Ficticia» está en la papelera, pero se sigue viendo porque la usa una definición. Restáurala si quieres conservarla.',
    )
    expect(frase({ obras: [obra('o1', { autorId: 'a1' })], autores: [borrada(autor('a1'), 50)] }, 'autores')).toBe(
      'El autor «Autor Ficticio a1» está en la papelera, pero se sigue viendo porque es el autor de un documento. Restáuralo si quieres conservarlo.',
    )
  })

  it('si se vació, lo dicen', () => {
    const vaciada = { obras: [borrada(obra('o1'), 50)], marcas: [marca('obras', 'o1', 50)] }
    expect(frase({ ...unaDefinicion, ...vaciada, definiciones: [definicion('d1', { obraId: 'o1' })] }, 'obras')).toBe(
      'El documento «Obra Ficticia o1» se vació de la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.',
    )
  })

  it('si no hay ni ficha ni marca (una copia dañada), no dicen que se vaciara', () => {
    expect(frase({ definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1')] }, 'terminos')).toBe(
      'El término «palabra ficticia t1» no consta entre tus datos, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.',
    )
  })

  it('cada motivo, con sus palabras', () => {
    const porque = (cosas: Parameters<typeof crudoCon>[0], tabla: Tabla) => /porque (.*?)\. Rest/.exec(frase(cosas, tabla) ?? '')?.[1]
    const t1 = borrada(termino('t1'), 50)
    expect(porque({ terminos: [t1], versiculos: [versiculo('t1', '1', { actualizadoEn: 60 })] }, 'terminos')).toBe('se le puso un versículo después')
    const enUnaExpresion = { terminos: [t1, termino('t2')], expresiones: [expresion('t2', 't1', { actualizadoEn: 60 })] }
    expect(porque(enUnaExpresion, 'terminos')).toBe('se usó después en una expresión')
    expect(porque({ obras: [borrada(obra('o1'), 50)], ediciones: [edicion('e1', 'o1', { existeEn: 60 })] }, 'obras')).toBe('se guardó o se restauró después una edición suya')
    expect(porque({ obras: [obra('o1', { promulgadoPorId: 'a1' })], autores: [borrada(autor('a1'), 50)] }, 'autores')).toBe('promulgó un documento')
  })

  it('llevan también los datos: de qué ficha se habla y quién la necesita', () => {
    const c = ver(
      crudoCon({
        terminos: [borrada(termino('t1'), 50), termino('t2')],
        definiciones: [definicion('d2'), definicion('d1')],
        enlaces: [enlace('d1', 't1', { actualizadoEn: 60 }), enlace('d2', 't1', { actualizadoEn: 60 })],
        versiculos: [versiculo('t1', '1', { actualizadoEn: 60 })],
        expresiones: [expresion('t2', 't1', { actualizadoEn: 60 })],
      }),
    )
    expect(c.derivado.avisos).toMatchObject([
      {
        clase: 'por-necesidad',
        tabla: 'terminos',
        id: 't1',
        con: ['definiciones:d1', 'definiciones:d2', 'expresiones:t2~t1', 'versiculos:t1~lucas.1.1'],
      },
    ])
  })
})

it('un aviso de lo mismo, pero con otra cosa, es otro aviso: si no, después de importar no se contaría entre los nuevos', () => {
  const aviso = (...con: Aviso['con'][number][]): Aviso => ({ clase: 'preferidas', tabla: 'terminos', id: 't1', con, frase: '' })
  expect(claveDeAviso(aviso('definiciones:d1', 'definiciones:d2'))).not.toBe(claveDeAviso(aviso('definiciones:d1', 'definiciones:d3')))
})

describe('Con datos al azar, también dañados', () => {
  /** Referencias a lo que no existe, uniones en círculo, marcas de otra tabla, enlaces repetidos… y muchas fechas iguales. */
  function alAzar(semilla: number): Crudo {
    let x = semilla * 7919 + 1
    const n = (hasta: number) => (x = (x * 48271) % 2147483647) % hasta
    const uno = (prefijo: string, cuantos: number) => `${prefijo}${n(cuantos)}`
    const talVez = (id: string) => (n(3) ? id : null)
    /** Unas cuantas de esas: tres de cada cuatro. */
    const algunas = <R>(cuantas: number, hacer: (i: number) => R): R[] => {
      const hechas: R[] = []
      for (let i = 0; i < cuantas; i++) if (n(4) > 0) hechas.push(hacer(i))
      return hechas
    }
    const fechas = () => ({ actualizadoEn: 10 + n(8), borradoEn: n(3) ? null : 10 + n(8) })
    const ficha = () => ({ actualizadoEn: 10 + n(8), existeEn: 10 + n(8), borradoEn: n(2) ? null : 10 + n(8) })
    const unida = () => (n(2) ? { unidoA: uno('t', 6) } : {})

    return crudoCon({
      terminos: algunas(5, (i) => termino(`t${i}`, { ...ficha(), ...unida(), nombre: n(5) ? `ficticio ${i}` : '' })),
      autores: algunas(2, (i) => autor(`a${i}`, ficha())),
      obras: algunas(3, (i) => obra(`o${i}`, { ...ficha(), autorId: talVez(uno('a', 3)), promulgadoPorId: talVez(uno('a', 3)) })),
      ediciones: algunas(4, (i) => edicion(`e${i}`, uno('o', 4), ficha())),
      definiciones: algunas(5, (i) => {
        const [obraId, edicionId] = [talVez(uno('o', 4)), talVez(uno('e', 5))]
        return definicion(`d${i}`, { ...ficha(), acepcion: n(2) ? 'Una' : 'otra', obraId, edicionId })
      }),
      enlaces: algunas(12, () => {
        const preferencia = { preferida: n(2) === 0, preferidaEn: n(12), ...(n(2) ? { segunV1: 10 + n(5) } : {}) }
        return enlace(uno('d', 6), uno('t', 7), { ...fechas(), ...preferencia, nombre: n(2) ? '' : 'ficticio del enlace' })
      }),
      versiculos: algunas(6, () => versiculo(uno('t', 7), String(1 + n(2)), { ...fechas(), otraForma: n(2) === 0 })),
      familias: algunas(5, () => familia(uno('t', 7), uno('t', 7), fechas())),
      expresiones: algunas(5, () => expresion(uno('t', 7), uno('t', 7), fechas())),
      marcas: algunas(6, () => {
        const tabla = (['terminos', 'terminos', 'obras', 'definiciones', 'ediciones', 'autores'] as const)[n(6)] ?? 'terminos'
        // Casi siempre, de una ficha de su tabla; a veces, con el identificador de otra.
        const id = uno(n(12) ? tabla.charAt(0) : 't', 6)
        const lista = n(2) ? { con: { [uno('d', 6)]: 10 + n(8), [uno('e', 5)]: 10 + n(8) } } : {}
        return marca(tabla, id, 10 + n(8), { ...lista, ...(n(3) ? {} : unida()) })
      }),
    })
  }

  it('nunca falla, y lo que se ve siempre casa', () => {
    const vistas = { enUso: 0, circulos: 0, unidos: 0, avisos: 0 }
    for (let s = 1; s <= 400; s++) {
      const { derivado } = ver(alAzar(s))
      vistas.enUso += derivado.porNecesidad.size
      vistas.circulos += derivado.avisos.filter((a) => a.clase === 'circulo').length
      vistas.unidos += derivado.destino.size
      vistas.avisos += derivado.avisos.length
    }
    // Que los datos al azar pasan de verdad por todo eso, y no se han quedado en casos vacíos.
    expect(Math.min(...Object.values(vistas))).toBeGreaterThan(50)
  })

  it('al término que queda de un círculo no lo pide nada más: cuenta como vivo, y su aviso es siempre el del círculo', () => {
    let circulos = 0
    for (let s = 1; s <= 400; s++) {
      const { derivado } = ver(alAzar(s))
      for (const [clave, { por }] of derivado.porNecesidad) {
        if (por.circulo.length === 0) continue
        circulos++
        expect({ ...por, circulo: [] }).toEqual({ definiciones: [], obras: [], ediciones: [], apuntes: [], circulo: [] })
        expect(derivado.avisos.filter((a) => `${a.tabla}:${a.id}` === clave).map((a) => a.clase)).toEqual(['circulo'])
      }
    }
    expect(circulos).toBeGreaterThan(50)
  })
})
