import { describe, expect, it } from 'vitest'
import { clonar, crudoVacio, mismoCrudo } from '../../../src/datos/nucleo/crudo'
import { fusionarCrudo, mezclarEnlaces } from '../../../src/datos/nucleo/fusion'
import type { Crudo, Enlace, Marca, Termino } from '../../../src/datos/nucleo/tipos'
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

/** Junta las dos copias en los dos sentidos: tiene que dar lo mismo. */
function juntar(a: Crudo, b: Crudo): Crudo {
  const ida = fusionarCrudo(a, b).crudo
  const vuelta = fusionarCrudo(b, a).crudo
  expect(mismoCrudo(ida, vuelta), 'juntar A con B y B con A da lo mismo').toBe(true)
  expect(mismoCrudo(fusionarCrudo(ida, b).crudo, ida), 'juntar otra vez no cambia nada').toBe(true)
  return ida
}

const juntarTerminos = (a: Termino, b: Termino) => juntar(crudoCon({ terminos: [a] }), crudoCon({ terminos: [b] })).terminos.get('t1')
const juntarEnlaces = (a: Partial<Enlace>, b: Partial<Enlace>) =>
  juntar(crudoCon({ enlaces: [enlace('d1', 't1', a)] }), crudoCon({ enlaces: [enlace('d1', 't1', b)] })).enlaces.get('d1~t1')
const juntarMarcas = (a: Marca, b: Marca) => juntar(crudoCon({ marcas: [a] }), crudoCon({ marcas: [b] })).marcas.get('t1')

describe('Una ficha: el contenido y la existencia van por separado', () => {
  it('se queda el contenido más reciente, aunque el otro tenga una existencia más reciente', () => {
    const editado = termino('t1', { nombre: 'ficticio nuevo', actualizadoEn: 30 })
    const mandado = borrada(termino('t1', { nombre: 'ficticio viejo', actualizadoEn: 20 }), 40)
    expect(juntarTerminos(editado, mandado)).toEqual(borrada(editado, 40))
  })

  it('en empate de contenido, el texto canónico mayor', () => {
    const b = termino('t1', { nombre: 'b ficticio', actualizadoEn: 30 })
    expect(juntarTerminos(termino('t1', { nombre: 'a ficticio', actualizadoEn: 30 }), b)).toEqual(b)
  })

  it('el empate mira también lo de dentro de una fecha', () => {
    const conAnio = (anio: number) => crudoCon({ obras: [obra('o1', { fecha: { precision: 'anio', anio } })] })
    expect(juntar(conAnio(1234), conAnio(1235)).obras.get('o1')?.fecha?.anio).toBe(1235)
  })

  it('se queda la existencia más reciente: restaurar después de borrar, y borrar después de restaurar', () => {
    const viva = (en: number) => termino('t1', { existeEn: en })
    expect(juntarTerminos(borrada(termino('t1'), 20), viva(21))?.borradoEn).toBeNull()
    expect(juntarTerminos(borrada(termino('t1'), 21), viva(20))?.borradoEn).toBe(21)
  })

  it('en empate de existencia, la borrada', () => {
    expect(juntarTerminos(borrada(termino('t1'), 20), termino('t1', { existeEn: 20 }))?.borradoEn).toBe(20)
  })

  it('en empate entre dos borradas, el texto canónico mayor: el destino de la unión no depende de quién lo cuente', () => {
    expect(juntarTerminos(borrada(termino('t1'), 20, 't2'), borrada(termino('t1'), 20, 't3'))?.unidoA).toBe('t3')
    // «…20}» va detrás de «…20,"unidoA":…»: entre unirlo y solo mandarlo a la papelera, en el mismo instante, lo segundo.
    expect(juntarTerminos(borrada(termino('t1'), 20, 't2'), borrada(termino('t1'), 20))?.unidoA).toBeUndefined()
  })

  it('el destino de una unión es de la existencia: al restaurar en otro aparato, desaparece', () => {
    const restaurado = juntarTerminos(borrada(termino('t1', { actualizadoEn: 15 }), 20, 't2'), termino('t1', { existeEn: 30 }))
    expect(restaurado).toEqual(termino('t1', { actualizadoEn: 15, existeEn: 30 }))
    expect(restaurado && 'unidoA' in restaurado).toBe(false)
  })

  it('vale igual para las cinco tablas', () => {
    const viejas = crudoCon({
      terminos: [termino('t1')],
      autores: [autor('a1')],
      obras: [obra('o1')],
      ediciones: [edicion('e1', 'o1')],
      definiciones: [definicion('d1')],
    })
    const nuevas = crudoCon({
      terminos: [borrada(termino('t1'), 20)],
      autores: [borrada(autor('a1'), 20)],
      obras: [borrada(obra('o1'), 20)],
      ediciones: [borrada(edicion('e1', 'o1'), 20)],
      definiciones: [borrada(definicion('d1'), 20)],
    })
    expect(mismoCrudo(juntar(viejas, nuevas), nuevas)).toBe(true)
  })
})

describe('Un enlace: si está puesto y si es el preferido van por separado', () => {
  it('se queda la existencia más reciente, con su nombre', () => {
    const quitado = juntarEnlaces({ actualizadoEn: 20, nombre: 'ficticio viejo' }, { actualizadoEn: 30, borradoEn: 30, nombre: 'ficticio nuevo' })
    expect(quitado).toMatchObject({ actualizadoEn: 30, borradoEn: 30, nombre: 'ficticio nuevo' })
    expect(juntarEnlaces({ actualizadoEn: 31 }, { actualizadoEn: 30, borradoEn: 30 })?.borradoEn).toBeNull()
  })

  it('en empate, el quitado', () => {
    expect(juntarEnlaces({ actualizadoEn: 20 }, { actualizadoEn: 20, borradoEn: 20 })?.borradoEn).toBe(20)
  })

  it('en empate entre dos puestos, el nombre mayor', () => {
    expect(juntarEnlaces({ nombre: 'a ficticio' }, { nombre: 'b ficticio' })?.nombre).toBe('b ficticio')
  })

  it('se queda la preferida más reciente, aunque la existencia gane en el otro', () => {
    const l = juntarEnlaces(
      { actualizadoEn: 30, borradoEn: 30, preferida: false, preferidaEn: 10 },
      { actualizadoEn: 20, preferida: true, preferidaEn: 40 },
    )
    expect(l).toMatchObject({ actualizadoEn: 30, borradoEn: 30, preferida: true, preferidaEn: 40 })
    expect(juntarEnlaces({ preferida: true, preferidaEn: 40 }, { preferida: false, preferidaEn: 41 })?.preferida).toBe(false)
  })

  it('en empate de fecha, gana «sí»', () => {
    expect(juntarEnlaces({ preferida: true, preferidaEn: 40 }, { preferida: false, preferidaEn: 40 })?.preferida).toBe(true)
    // Decidido a mano, lo que dijera la versión 1 ya no cuenta.
    expect(juntarEnlaces({ preferida: true, preferidaEn: 40, segunV1: 20 }, { preferida: false, preferidaEn: 40, segunV1: 30 })?.preferida).toBe(true)
  })

  it('entre dos que vienen de la versión 1, manda el de la definición más reciente', () => {
    const l = juntarEnlaces({ preferida: true, segunV1: 20 }, { preferida: false, segunV1: 30 })
    expect(l).toMatchObject({ preferida: false, preferidaEn: 0, segunV1: 30 })
    expect(juntarEnlaces({ preferida: true, segunV1: 20 }, { preferida: false, segunV1: 20 })?.preferida).toBe(true)
  })

  it('lo que se decidió a mano en la versión 2 gana siempre a lo que viene de la 1', () => {
    expect(juntarEnlaces({ preferida: true, segunV1: 9999 }, { preferida: false, preferidaEn: 1 })?.preferida).toBe(false)
  })

  it('«segunV1» es el mayor de los dos, gane quien gane lo demás', () => {
    const l = juntarEnlaces({ actualizadoEn: 50, segunV1: 20, preferidaEn: 50 }, { segunV1: 30 })
    expect(l).toMatchObject({ actualizadoEn: 50, preferidaEn: 50, segunV1: 30 })
    expect(juntarEnlaces({ actualizadoEn: 50 }, { segunV1: 30 })?.segunV1).toBe(30)
    expect(Object.keys(juntarEnlaces({ actualizadoEn: 50 }, { preferidaEn: 60 }) ?? {})).not.toContain('segunV1')
  })

  it('es la misma regla con la que la vista junta los de dos términos unidos: cada cosa, del que mande', () => {
    const a = enlace('d1', 't1', { actualizadoEn: 30, preferidaEn: 5 })
    const b = enlace('d1', 't1', { nombre: 'otra ficticia', actualizadoEn: 20, preferida: true, preferidaEn: 8, segunV1: 9 })
    expect(mezclarEnlaces(a, b)).toEqual({ ...a, preferida: true, preferidaEn: 8, segunV1: 9 })
    expect(mezclarEnlaces(b, a)).toEqual(mezclarEnlaces(a, b))
    const viejo = enlace('d1', 't1', { preferidaEn: 1 })
    expect(mezclarEnlaces(a, viejo)).toBe(a)
    expect(mezclarEnlaces(viejo, a)).toBe(a)
  })
})

describe('Los demás apuntes: gana el más reciente entero', () => {
  const casos = [
    ['versiculos', (x: object) => crudoCon({ versiculos: [versiculo('t1', '1', x)] })],
    ['familias', (x: object) => crudoCon({ familias: [familia('t1', 't2', x)] })],
    ['expresiones', (x: object) => crudoCon({ expresiones: [expresion('t1', 't2', x)] })],
    ['capitulos', (x: object) => crudoCon({ capitulos: [capitulo(1, x)] })],
  ] as const

  it.each(casos)('%s', (tabla, con) => {
    const queda = (a: object, b: object) => [...juntar(con(a), con(b))[tabla].values()][0]?.borradoEn
    expect(queda({ actualizadoEn: 20 }, { actualizadoEn: 30, borradoEn: 30 })).toBe(30)
    expect(queda({ actualizadoEn: 31 }, { actualizadoEn: 30, borradoEn: 30 })).toBeNull()
    // En empate, el quitado; entre dos quitados, el texto canónico mayor.
    expect(queda({ actualizadoEn: 30 }, { actualizadoEn: 30, borradoEn: 30 })).toBe(30)
    expect(queda({ actualizadoEn: 30, borradoEn: 28 }, { actualizadoEn: 30, borradoEn: 29 })).toBe(29)
  })
})

describe('Las marcas de lo vaciado', () => {
  it('la más reciente gana entera, con su lista', () => {
    const vieja = marca('terminos', 't1', 20, { con: { d1: 10, d2: 11 } })
    const nueva = marca('terminos', 't1', 30, { con: { d3: 12 } })
    expect(juntarMarcas(vieja, nueva)).toEqual(nueva)
    const sinLista = marca('terminos', 't1', 30)
    expect(juntarMarcas(vieja, sinLista)).toEqual(sinLista)
  })

  it('con la misma fecha son el mismo vaciado: se juntan las listas, y de cada definición, la fecha mayor', () => {
    const juntas = juntarMarcas(marca('terminos', 't1', 20, { con: { d2: 15, d1: 10 } }), marca('terminos', 't1', 20, { con: { d3: 9, d1: 12 } }))
    expect(juntas).toEqual(marca('terminos', 't1', 20, { con: { d1: 12, d2: 15, d3: 9 } }))
  })

  it('con la misma fecha y una sola lista, se queda la lista', () => {
    const conLista = marca('terminos', 't1', 20, { con: { d1: 10 } })
    expect(juntarMarcas(conLista, marca('terminos', 't1', 20))).toEqual(conLista)
  })

  it('con la misma fecha y otros datos, el texto canónico mayor sin mirar la lista, y las listas juntas', () => {
    const a = marca('terminos', 't1', 20, { borradoEn: 25, con: { d1: 10 } })
    const b = marca('terminos', 't1', 20, { borradoEn: 24, unidoA: 't2', con: { d2: 10 } })
    expect(juntarMarcas(a, b)).toEqual({ ...a, con: { d1: 10, d2: 10 } })
    const unidos = juntarMarcas(
      marca('terminos', 't1', 20, { unidoA: 't2', con: { d2: 10 } }),
      marca('terminos', 't1', 20, { unidoA: 't3', con: { d1: 10 } }),
    )
    expect(unidos?.unidoA).toBe('t3') // con la lista en el texto habría ganado «t2», por «d2»
  })

  it('una ficha y su marca se guardan las dos', () => {
    const c = juntar(crudoCon({ terminos: [borrada(termino('t1'), 20)] }), crudoCon({ marcas: [marca('terminos', 't1', 20)] }))
    expect(c.terminos.has('t1')).toBe(true)
    expect(c.marcas.has('t1')).toBe(true)
  })

  it('salvo que la marca sea más vieja que la existencia de la ficha: alguien la siguió usando', () => {
    const c = juntar(crudoCon({ terminos: [termino('t1', { existeEn: 21 })] }), crudoCon({ marcas: [marca('terminos', 't1', 20)] }))
    expect(c.terminos.has('t1')).toBe(true)
    expect(c.marcas.has('t1')).toBe(false)
  })
})

describe('Qué se queda y quién ganó', () => {
  const aqui = crudoCon({
    terminos: [termino('t1', { actualizadoEn: 30 }), termino('t2'), termino('t3', { existeEn: 40 })],
    enlaces: [enlace('d1', 't1', { actualizadoEn: 30 }), enlace('d1', 't2')],
    versiculos: [versiculo('t1', '1'), versiculo('t1', '2', { actualizadoEn: 30 })],
    marcas: [marca('obras', 'o1', 20)],
  })
  const copia = crudoCon({
    terminos: [borrada(termino('t1'), 20), termino('t2'), termino('t4')],
    enlaces: [enlace('d1', 't1', { preferida: true, preferidaEn: 40 }), enlace('d1', 't2'), enlace('d2', 't2')],
    versiculos: [versiculo('t1', '1'), versiculo('t1', '2'), versiculo('t1', '3')],
    marcas: [marca('obras', 'o1', 30), marca('terminos', 't3', 20)],
  })
  const [aquiAntes, copiaAntes] = [clonar(aqui), clonar(copia)]
  const { crudo, gano } = fusionarCrudo(aqui, copia)

  it('se dice registro a registro, y solo de lo que trae la copia y no estaba igual', () => {
    expect(Object.fromEntries(gano.contenido)).toEqual({ 'terminos:t1': 'aqui', 'terminos:t4': 'llega' })
    expect(Object.fromEntries(gano.existencia)).toEqual({ 'terminos:t1': 'llega', 'terminos:t4': 'llega' })
    expect(Object.fromEntries(gano.apuntes)).toEqual({
      'enlaces:d1~t1': 'aqui',
      'enlaces:d2~t2': 'llega',
      'versiculos:t1~lucas.1.2': 'aqui',
      'versiculos:t1~lucas.1.3': 'llega',
    })
    expect(Object.fromEntries(gano.preferidas)).toEqual({ 'enlaces:d1~t1': 'llega', 'enlaces:d2~t2': 'llega' })
    expect(gano.fichasIguales).toBe(1)
  })

  it('una marca que llega y se descarta por vieja no ha ganado', () => {
    expect(Object.fromEntries(gano.marcas)).toEqual({ 'obras:o1': 'llega', 'terminos:t3': 'aqui' })
    expect(crudo.marcas.has('t3')).toBe(false)
  })

  it('lo que solo cambia en una parte no dice nada de la otra', () => {
    const { gano: g } = fusionarCrudo(crudoCon({ terminos: [termino('t1')] }), crudoCon({ terminos: [borrada(termino('t1'), 20)] }))
    expect(g.contenido.size).toBe(0)
    expect(Object.fromEntries(g.existencia)).toEqual({ 'terminos:t1': 'llega' })
  })

  it('lo que gana o empata sigue siendo el mismo objeto, y una tabla que no cambia, la misma tabla', () => {
    expect(crudo.terminos.get('t2')).toBe(aqui.terminos.get('t2'))
    expect(crudo.versiculos.get('t1~lucas.1.2')).toBe(aqui.versiculos.get('t1~lucas.1.2'))
    expect(crudo.versiculos.get('t1~lucas.1.3')).toBe(copia.versiculos.get('t1~lucas.1.3'))
    const igual = crudoCon({ terminos: [termino('t2')], enlaces: [enlace('d1', 't2')], versiculos: [versiculo('t1', '1')] })
    const misma = fusionarCrudo(aqui, igual).crudo
    for (const t of ['terminos', 'enlaces', 'versiculos', 'marcas', 'capitulos'] as const) expect(misma[t], t).toBe(aqui[t])
  })

  it('no cambia ninguna de las dos copias', () => {
    expect(mismoCrudo(aquiAntes, aqui)).toBe(true)
    expect(mismoCrudo(copiaAntes, copia)).toBe(true)
  })

  it('en un aparato vacío reproduce la copia exactamente', () => {
    expect(mismoCrudo(fusionarCrudo(crudoVacio(), copia).crudo, copia)).toBe(true)
    expect(mismoCrudo(fusionarCrudo(copia, crudoVacio()).crudo, copia)).toBe(true)
  })
})

describe('Con datos al azar', () => {
  /** Pocos identificadores y pocas fechas, para que haya muchos empates. */
  function alAzar(semilla: number): Crudo {
    let x = semilla * 7919 + 1
    const n = (hasta: number) => (x = (x * 48271) % 2147483647) % hasta
    const algunas = <R>(hacer: (i: number) => R) => [0, 1, 2].filter(() => n(3) > 0).map(hacer)
    const fechas = () => ({ actualizadoEn: 10 + n(3), borradoEn: n(2) ? null : 10 + n(2) })
    const ficha = () => ({ ...fechas(), existeEn: 10 + n(3) })
    return crudoCon({
      terminos: algunas((i) => termino(`t${i}`, { ...ficha(), nombre: `ficticio ${n(2)}`, ...(n(2) ? { unidoA: `t${n(3)}` } : {}) })),
      obras: algunas((i) => obra(`o${i}`, { ...ficha(), fecha: n(2) ? null : { precision: 'anio', anio: n(2) } })),
      definiciones: algunas((i) => definicion(`d${i}`, { ...ficha(), obraId: n(2) ? 'o0' : null })),
      enlaces: algunas((i) => {
        const preferencia = { preferida: n(2) === 0, preferidaEn: n(3), ...(n(2) ? { segunV1: 10 + n(2) } : {}) }
        return enlace(`d${i}`, `t${n(2)}`, { ...fechas(), ...preferencia, nombre: `ficticio ${n(2)}` })
      }),
      versiculos: algunas((i) => versiculo(`t${i}`, '1', fechas())),
      familias: algunas((i) => familia(`t${i}`, 't9', fechas())),
      expresiones: algunas((i) => expresion(`t${i}`, 't9', fechas())),
      capitulos: algunas((i) => capitulo(i + 1, fechas())),
      marcas: algunas((i) => {
        const lista = n(2) ? { con: { [`d${n(3)}`]: 10 + n(3), [`d${n(3)}`]: 10 } } : {}
        return marca('terminos', `t${i}`, 10 + n(3), { ...lista, ...(n(3) ? {} : { unidoA: `t${n(3)}` }) })
      }),
    })
  }
  const semillas = Array.from({ length: 300 }, (_, i) => i + 1)

  it('juntar dos copias da lo mismo en los dos sentidos, y repetirlo no cambia nada', () => {
    for (const s of semillas) juntar(alAzar(s), alAzar(s + 1000))
  })

  it('no importa en qué orden se junten tres', () => {
    for (const s of semillas) {
      const [a, b, c] = [alAzar(s), alAzar(s + 1000), alAzar(s + 2000)]
      const f = (x: Crudo, y: Crudo) => fusionarCrudo(x, y).crudo
      expect(mismoCrudo(f(f(a, b), c), f(a, f(b, c))), `semilla ${s}`).toBe(true)
      expect(mismoCrudo(f(f(c, a), b), f(a, f(b, c))), `semilla ${s}`).toBe(true)
    }
  })

  it('no importa el orden interno de las tablas, sea el mismo en las dos o no', () => {
    for (const s of semillas) {
      const [a, b] = [alAzar(s), alAzar(s + 1000)]
      const { crudo } = fusionarCrudo(a, b)
      for (const [x, y] of [[a, alReves(b)], [alReves(a), b], [alReves(a), alReves(b)]] as const) {
        expect(mismoCrudo(fusionarCrudo(x, y).crudo, crudo), `semilla ${s}`).toBe(true)
      }
    }
  })
})
