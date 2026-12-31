/** Lo que se dice detrás de «Guardado» si ha cambiado algo que el dueño no pidió. Todos los datos son ficticios. */
import { describe, expect, it } from 'vitest'
import { gestoDeFormulario, guardarDefinicionEn, type EntradaDefinicion } from '../../src/datos/guardar-en'
import type { Gesto } from '../../src/datos/nucleo/escritura'
import { cambiarTerminosDe, fijarPreferida } from '../../src/datos/nucleo/gestos'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import type { Id } from '../../src/dominio/tipos'
import { loNoPedido, type LoPedido } from '../../src/ui/lo-no-pedido'
import { Aparato, definicionVacia } from './ayudas'
import { borrada, crudoCon, definicion, enlace, marca, termino } from './nucleo/ayudas'

/** Lo hace, y lo que se diría después. */
function queDice(datos: Crudo | Aparato, gesto: Gesto, pedido?: LoPedido): string[] {
  const a = datos instanceof Aparato ? datos : new Aparato(datos)
  const antes = a.foto
  const efecto = a.hacer(gesto)
  return loNoPedido({ antes, despues: a.foto, efecto }, pedido)
}

const guardarla = (id: Id, terminos: EntradaDefinicion['terminos'], cambios: Partial<EntradaDefinicion> = {}): Gesto =>
  gestoDeFormulario((e) => void guardarDefinicionEn(e, id, { ...definicionVacia(''), cita: `cita inventada ${id}`, ...cambios, terminos }))

const palabra = (id: Id) => termino(id, { nombre: id })
const cita = (id: Id, cambios = {}) => definicion(id, { cita: `cita inventada ${id}`, ...cambios })

describe('lo que se dice después de guardar sin preguntar', () => {
  it('con lo de todos los días, nada: ni lo que se guarda, ni el término que se cambia, ni la preferida que se marca o se pone en lugar de otra', () => {
    const datos = crudoCon({
      terminos: [palabra('lago'), palabra('río')],
      definiciones: [cita('d1'), cita('d2')],
      enlaces: [enlace('d1', 'lago', { preferida: true }), enlace('d2', 'lago')],
    })
    expect(queDice(datos, guardarla('d2', [{ id: 'lago', preferida: false }], { cita: 'otra cita inventada' }), { definicionId: 'd2', terminos: ['lago'] })).toEqual([])
    expect(queDice(datos, guardarla('d2', [{ id: 'río', preferida: true }]), { definicionId: 'd2', terminos: ['lago', 'río'] })).toEqual([])
    expect(queDice(datos, guardarla('d2', [{ id: 'lago', preferida: true }]), { definicionId: 'd2', terminos: ['lago', undefined] })).toEqual([])
    expect(queDice(datos, fijarPreferida('d2', 'lago', true), { definicionId: 'd2', terminos: ['lago'] })).toEqual([])
    expect(queDice(datos, fijarPreferida('d1', 'lago', false), { definicionId: 'd1', terminos: ['lago'] })).toEqual([])
  })

  it('un término de la papelera que se veía porque esta lo usaba, y ya no', () => {
    const datos = crudoCon({
      terminos: [borrada(palabra('lago'), 20), palabra('río')],
      definiciones: [cita('d1')],
      enlaces: [enlace('d1', 'lago', { actualizadoEn: 30 })],
    })
    expect(queDice(datos, guardarla('d1', [{ id: 'río', preferida: false }]), { definicionId: 'd1', terminos: ['lago', 'río'] })).toEqual([
      'El término «lago» ya no se ve: está en la papelera, y solo se veía porque hacía falta.',
    ])
  })

  it('si es más de una cosa, por sus nombres, de la A a la Z', () => {
    // Los identificadores son al azar: el orden no puede salir de ellos.
    const [nube, mar, lago, rio] = [termino('t1', { nombre: 'nube' }), termino('t2', { nombre: 'mar' }), termino('t3', { nombre: 'lago' }), termino('t4', { nombre: 'río' })]
    const enUso = crudoCon({
      terminos: [borrada(nube, 20), borrada(mar, 20), rio],
      definiciones: [cita('d1')],
      enlaces: [enlace('d1', 't1', { actualizadoEn: 30 }), enlace('d1', 't2', { actualizadoEn: 30 })],
    })
    expect(queDice(enUso, cambiarTerminosDe('d1', { poner: ['t4'], quitar: ['t1', 't2'] }))).toEqual([
      'El término «mar» ya no se ve: está en la papelera, y solo se veía porque hacía falta.',
      'El término «nube» ya no se ve: está en la papelera, y solo se veía porque hacía falta.',
    ])
    const preferida = crudoCon({
      terminos: [nube, mar, lago],
      definiciones: [cita('d1')],
      enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d1', 't2', { preferida: true }), enlace('d1', 't3')],
    })
    const terminos = [{ id: 't1', preferida: true }, { id: 't2', preferida: true }, { id: 't3', preferida: false }]
    expect(queDice(preferida, guardarla('d1', terminos, { acepcion: 'otra' }), { definicionId: 'd1', terminos: ['t3'] })).toEqual([
      'En «mar» (acepción «otra»), la preferida es ahora esta definición.',
      'En «nube» (acepción «otra»), la preferida es ahora esta definición.',
    ])
  })

  it('uno vaciado, o que no consta: por qué no se ve. El que no tenía ni nombre se hizo para ella, y no se echa de menos', () => {
    const pasarla = cambiarTerminosDe('d1', { poner: ['río'], quitar: ['lago'] })
    const sinLago = { terminos: [palabra('río')], definiciones: [cita('d1')], enlaces: [enlace('d1', 'lago', { nombre: 'lago' })] }
    const conMarca = crudoCon({ ...sinLago, enlaces: [enlace('d1', 'lago', { nombre: 'lago', actualizadoEn: 30 })], marcas: [marca('terminos', 'lago', 20)] })
    const sinNombre = crudoCon({ ...sinLago, enlaces: [enlace('d1', 'lago', { nombre: '' })] })
    for (const datos of [crudoCon(sinLago), conMarca, sinNombre]) expect(new Aparato(datos).terminosDe('d1')).toEqual([{ id: 'lago', preferida: false }])
    expect(queDice(conMarca, pasarla)).toEqual(['El término «lago» ya no se ve: se vació de la papelera, y solo se veía porque hacía falta.'])
    expect(queDice(crudoCon(sinLago), pasarla)).toEqual(['El término «lago» ya no se ve: no consta entre tus datos, y solo se veía porque hacía falta.'])
    expect(queDice(sinNombre, pasarla)).toEqual([])
  })

  it('al cambiarle la acepción, en otro de sus términos pasa a ser la preferida en lugar de la que había', () => {
    const datos = crudoCon({
      terminos: [palabra('lago'), palabra('río')],
      definiciones: [cita('d1', { acepcion: 'inventada' }), cita('d2')],
      enlaces: [enlace('d1', 'lago'), enlace('d1', 'río', { preferida: true, preferidaEn: 30 }), enlace('d2', 'río', { preferida: true, preferidaEn: 20 })],
    })
    const pedido = { definicionId: 'd1', terminos: ['lago'] }
    const enLosDos = [{ id: 'lago', preferida: false }, { id: 'río', preferida: true }]
    // Sigue siendo la preferida en «río»: solo se dice la que ha perdido el sitio, no que «ya no es la preferida» de la acepción de antes.
    expect(queDice(datos, guardarla('d1', enLosDos), pedido)).toEqual(['En «río», la preferida es ahora esta definición.'])
    // Y con otra acepción en la que no había ninguna: no le ha quitado el sitio a nadie, pero en «río» se ve distinto.
    expect(queDice(datos, guardarla('d1', enLosDos, { acepcion: 'otra' }), pedido)).toEqual(['En «río» (acepción «otra»), la preferida es ahora esta definición.'])
  })
})
