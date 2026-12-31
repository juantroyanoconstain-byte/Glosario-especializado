/** Lo que se mira al importar: la hora de la copia, las listas de tipos y cuántas cosas cambian. Todo es ficticio. */
import { describe, expect, it } from 'vitest'
import { diferencias } from '../../src/datos/cambios'
import { avisosNuevos, balanceDeFusion, balanceDeReemplazo, copiaDelFuturo, fusionarListas } from '../../src/datos/importacion'
import { clonar } from '../../src/datos/nucleo/crudo'
import type { Gesto } from '../../src/datos/nucleo/escritura'
import { MARGEN_DEL_RELOJ } from '../../src/datos/nucleo/escritura'
import { fusionarCrudo } from '../../src/datos/nucleo/fusion'
import {
  cambiarTerminosDe,
  crearTerminos,
  fijarPreferida,
  mandarAPapelera,
  ponerExpresion,
  ponerVersiculo,
  restaurar,
  terminarCapitulo,
  unirFamilia,
  vaciarPapelera,
} from '../../src/datos/nucleo/gestos'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { vista } from '../../src/datos/nucleo/vista'
import { autor, borrada, crudoCon, definicion, edicion, enlace, familia, marca, obra, termino } from './nucleo/ayudas'
import { hacer } from './nucleo/ayudas-gestos'

const base = crudoCon({
  terminos: [termino('t1'), termino('t2'), termino('t3')],
  autores: [autor('a1')],
  obras: [obra('o1', { autorId: 'a1' })],
  ediciones: [edicion('e1', 'o1')],
  definiciones: [definicion('d1', { obraId: 'o1', edicionId: 'e1' }), definicion('d2')],
  enlaces: [enlace('d1', 't1'), enlace('d2', 't2')],
  familias: [familia('t1', 't2')],
})
const TODAS = 8 // las fichas de la base

const foto = (crudo: Crudo) => ({ crudo, calculo: vista(crudo) })
/** Lo que queda en otro aparato que parte de lo mismo y hace esos gestos, uno tras otro. */
const enElOtro = (...gestos: Gesto[]): Crudo => gestos.reduce((c, gesto, i) => hacer(c, gesto, 200 + i).crudo, base)
/** Lo que se cuenta al fusionar aquí esa copia. */
const alFusionar = (aqui: Crudo, copia: Crudo) => balanceDeFusion(foto(aqui), foto(fusionarCrudo(aqui, copia).crudo), copia)
const NADA = { anadidos: 0, restaurados: 0, borrados: 0, actualizados: 0, otros: 0, conservados: 0 }

describe('Qué hay que escribir para pasar de lo guardado a lo de después', () => {
  it('nada, si dicen lo mismo aunque no sean los mismos objetos', () => {
    const copiado = structuredClone(base)
    expect(diferencias(base, base)).toEqual([])
    expect(diferencias(base, copiado)).toEqual([])
  })

  it('tabla a tabla, lo que cambia, lo nuevo y lo que ya no está', () => {
    const despues = clonar(base)
    despues.terminos.set('t1', termino('t1', { nombre: 'otra palabra ficticia' }))
    despues.terminos.set('t4', termino('t4'))
    despues.definiciones.delete('d2')
    despues.enlaces.set('d1~t1', enlace('d1', 't1', { preferida: true }))
    despues.marcas.set('o1', marca('obras', 'o1', 50))
    expect(diferencias(base, despues)).toEqual([
      { tabla: 'terminos', poner: [despues.terminos.get('t1'), despues.terminos.get('t4')], quitar: [] },
      { tabla: 'definiciones', poner: [], quitar: ['d2'] },
      { tabla: 'enlaces', poner: [despues.enlaces.get('d1~t1')], quitar: [] },
      { tabla: 'marcas', poner: [despues.marcas.get('o1')], quitar: [] },
    ])
  })
})

describe('Cuántas cosas cambian al fusionar', () => {
  it('ninguna, con la misma copia: se quedan todas como estaban', () => {
    expect(alFusionar(base, structuredClone(base))).toEqual({ ...NADA, conservados: TODAS })
  })

  it('en un aparato vacío, todas son nuevas', () => {
    expect(alFusionar(crudoCon({}), base)).toEqual({ ...NADA, anadidos: TODAS })
  })

  it('un término que se borró allí se cuenta con su definición, que se va con él; ninguna de las dos «se quedó como estaba»', () => {
    const { borrados, conservados } = alFusionar(base, enElOtro(mandarAPapelera('terminos', 't1')))
    expect([borrados, conservados]).toEqual([2, TODAS - 2])
  })

  it('lo que vuelve es restaurado, y lo que este aparato no conocía, nuevo', () => {
    const sinT1 = enElOtro(mandarAPapelera('terminos', 't1'))
    const conT1 = hacer(sinT1, restaurar('terminos', 't1'), 300).crudo
    expect(alFusionar(sinT1, conT1)).toEqual({ ...NADA, restaurados: 2, conservados: TODAS - 2 })
    const vaciada = hacer(sinT1, vaciarPapelera(), 250).crudo
    expect(alFusionar(vaciada, conT1)).toEqual({ ...NADA, restaurados: 2, conservados: TODAS - 2 })
    expect(alFusionar(base, enElOtro(crearTerminos({ ref: null, terminos: [{ nombre: 'otra ficticia', existente: null, otraForma: false }], familias: [], expresiones: [] })))).toEqual({ ...NADA, anadidos: 1, conservados: TODAS })
  })

  it('lo que ya se había vaciado no resucita: se queda como estaba', () => {
    const vaciada = [mandarAPapelera('terminos', 't1'), vaciarPapelera()].reduce((c, gesto, i) => hacer(c, gesto, 200 + i).crudo, base)
    expect(alFusionar(vaciada, base)).toEqual({ ...NADA, conservados: TODAS })
  })

  it('de lo que se vació con la versión 1 solo queda la marca: si aquí ya estaba, también se queda como estaba', () => {
    const conMarca = crudoCon({ marcas: [marca('terminos', 't9', 50)] })
    expect(alFusionar(conMarca, structuredClone(conMarca))).toEqual({ ...NADA, conservados: 1 })
  })

  it('cada ficha cuenta una sola vez, aunque le cambien varias cosas', () => {
    const copia = clonar(enElOtro(cambiarTerminosDe('d1', { poner: ['t2'], quitar: ['t1'] }), fijarPreferida('d1', 't2', true)))
    copia.definiciones.set('d1', { ...copia.definiciones.get('d1')!, cita: 'Cita ficticia corregida.', actualizadoEn: 300 })
    expect(alFusionar(base, copia)).toEqual({ ...NADA, actualizados: 1, conservados: TODAS - 1 })
  })

  it.each<[string, Gesto, number]>([
    ['otro término en una definición', cambiarTerminosDe('d1', { poner: ['t3'], quitar: [] }), 1],
    ['la preferida', fijarPreferida('d1', 't1', true), 1],
    ['un versículo', ponerVersiculo('t3', { libro: 'lucas', capitulo: 1, versiculo: '2' }, false), 1],
    ['la familia, que es de todos los suyos', unirFamilia('t1', 't3'), 3],
    ['una expresión, que es de las dos', ponerExpresion('t3', 't1'), 2],
  ])('también es cambiar: %s', (_, gesto, cuantas) => {
    expect(alFusionar(base, enElOtro(gesto))).toEqual({ ...NADA, actualizados: cuantas, conservados: TODAS - cuantas })
  })

  it('si se va un término, su familia y las definiciones que tiene en otro no cuentan como cambiadas', () => {
    const aqui = hacer(base, cambiarTerminosDe('d1', { poner: ['t3'], quitar: [] }), 150).crudo
    const copia = hacer(aqui, mandarAPapelera('terminos', 't1'), 200).crudo
    expect(alFusionar(aqui, copia)).toEqual({ ...NADA, borrados: 1, conservados: TODAS - 1 })
  })

  it('lo que cambia sin que se note va aparte: una fecha más reciente, o algo que ya no se veía', () => {
    const copia = clonar(base)
    copia.autores.set('a1', autor('a1', { actualizadoEn: 60 }))
    expect(alFusionar(base, copia)).toEqual({ ...NADA, otros: 1, conservados: TODAS - 1 })
    const papelera = enElOtro(mandarAPapelera('definiciones', 'd2'))
    expect(alFusionar(papelera, hacer(papelera, vaciarPapelera(), 300).crudo)).toEqual({ ...NADA, otros: 1, conservados: TODAS - 1 })
    expect(alFusionar(base, enElOtro(terminarCapitulo('lucas', 1)))).toEqual({ ...NADA, conservados: TODAS })
  })
})

describe('Cuántas cosas cambian al reemplazar o al volver a una instantánea', () => {
  it('lo que aparece, lo que desaparece y lo que queda distinto', () => {
    const otro = crudoCon({ terminos: [termino('t1', { nombre: 'otra ficticia' }), termino('t2'), termino('t9')] })
    // El segundo término también queda distinto: ya no es de la familia del primero.
    expect(balanceDeReemplazo(vista(base), vista(otro))).toEqual({ ...NADA, anadidos: 1, borrados: 6, actualizados: 2 })
  })

  it('lo que vuelve de la papelera cuenta como lo que aparece', () => {
    expect(balanceDeReemplazo(vista(enElOtro(mandarAPapelera('terminos', 't1'))), vista(base))).toEqual({ ...NADA, anadidos: 2 })
  })
})

describe('Lo que se dice después', () => {
  it('solo los avisos que antes no estaban', () => {
    const aqui = crudoCon({
      terminos: [termino('t1')],
      obras: [borrada(obra('o1'), 50), obra('o2')],
      definiciones: [definicion('d1', { obraId: 'o1' }), definicion('d2', { obraId: 'o2' })],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't1')],
    })
    const copia = clonar(aqui)
    copia.obras.set('o2', borrada(obra('o2'), 60))
    const [antes, despues] = [vista(aqui), vista(fusionarCrudo(aqui, copia).crudo)]
    expect([antes, despues].map((c) => c.derivado.avisos.length)).toEqual([1, 2])
    expect(avisosNuevos(antes, despues)).toEqual([despues.derivado.avisos.find((a) => a.id === 'o2')?.frase])
    expect(avisosNuevos(despues, despues)).toEqual([])
  })
})

describe('Antes de juntar: la hora de la copia', () => {
  const HORA = Date.UTC(2030, 0, 1)
  const tope = HORA + MARGEN_DEL_RELOJ
  it('no hay nada que preguntar si es de antes o si va poco adelantada', () => {
    expect(copiaDelFuturo({ hechaEn: HORA - 1000, fechaMasAlta: HORA - 5000 }, HORA)).toBeNull()
    expect(copiaDelFuturo({ hechaEn: tope, fechaMasAlta: tope }, HORA)).toBeNull()
    expect(copiaDelFuturo({ hechaEn: null, fechaMasAlta: 0 }, HORA)).toBeNull()
  })

  it('si dice que se hizo después de ahora, se pregunta con esa hora', () => {
    expect(copiaDelFuturo({ hechaEn: tope + 1, fechaMasAlta: tope + 9000 }, HORA)).toEqual({ que: 'hecha', cuando: tope + 1 })
  })

  it('y si lo que va adelantado son sus cambios, con la del último', () => {
    expect(copiaDelFuturo({ hechaEn: HORA - 1000, fechaMasAlta: tope + 1 }, HORA)).toEqual({ que: 'cambios', cuando: tope + 1 })
    expect(copiaDelFuturo({ hechaEn: null, fechaMasAlta: tope + 1 }, HORA)).toEqual({ que: 'cambios', cuando: tope + 1 })
  })
})

describe('Las listas de tipos', () => {
  const aqui = { tiposAutor: ['Papa', 'Otro'], tiposDocumento: ['Carta'] }
  it('se juntan sin repetir, sin mirar mayúsculas ni tildes', () => {
    expect(fusionarListas(aqui, { tiposAutor: ['papa', 'Ficticio', 'FICTICIO'], tiposDocumento: ['Sermón'] })).toEqual({
      tiposAutor: ['Papa', 'Otro', 'Ficticio'],
      tiposDocumento: ['Carta', 'Sermón'],
    })
  })

  it('si la copia no añade ninguna, siguen siendo las de aquí', () => {
    expect(fusionarListas(aqui, { tiposAutor: ['PAPA'], tiposDocumento: [] })).toBe(aqui)
    expect(fusionarListas(aqui, null)).toBe(aqui)
    expect(fusionarListas(null, aqui)).toBe(aqui)
    expect(fusionarListas(null, null)).toBeNull()
  })
})
