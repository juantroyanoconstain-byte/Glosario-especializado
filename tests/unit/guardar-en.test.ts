/** Los formularios: qué limpian, qué comprueban y qué escriben en lo guardado. Todo es ficticio. */
import { describe, expect, it } from 'vitest'
import { ErrorValidacion } from '../../src/datos/error-operacion'
import {
  gestoDeFormulario,
  guardarAutorEn,
  guardarDefinicionEn,
  guardarEdicionEn,
  guardarEn,
  guardarObraEn,
  guardarTerminoEn,
  registroEditable,
  type Clon,
  type Destino,
  type EntradaDefinicion,
  type EntradaObra,
} from '../../src/datos/guardar-en'
import type { Gesto } from '../../src/datos/nucleo/escritura'
import { EN_LA_PAPELERA, mandarAPapelera, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import type { Tabla } from '../../src/dominio/tipos'
import { autor, borrada, crudoCon, definicion, edicion, enlace, obra, termino } from './nucleo/ayudas'
import { hacer, noHaceNada, PREFERIDA, seNiega, SIGUE_VIVA, SIN_PREFERIDA, T } from './nucleo/ayudas-gestos'
import { ver } from './nucleo/ayudas-vista'

const enUnFormulario = (cambia: (e: Clon) => unknown): Gesto => gestoDeFormulario((e) => void cambia(e))
const base = crudoCon({
  terminos: [termino('t1', { variantes: ['otra grafía'] }), termino('t2'), termino('t3')],
  autores: [autor('a1')],
  obras: [obra('o1', { autorId: 'a1', fecha: { precision: 'anio', anio: 1234 } }), obra('o2')],
  ediciones: [edicion('e1', 'o1'), edicion('e2', 'o1')],
  definiciones: [definicion('d1', { obraId: 'o1', edicionId: 'e1' }), definicion('d2')],
  enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d1', 't2'), enlace('d2', 't1')],
})

const deObra = (cambios: Partial<EntradaObra> = {}): EntradaObra => ({ ...obra('x'), titulo: 'Tratado Inventado', ...cambios })
/** Lo que manda el formulario de una definición: todos sus campos y todos sus términos. */
const deDefinicion = (terminos: EntradaDefinicion['terminos'], cambios: Partial<EntradaDefinicion> = {}): EntradaDefinicion => ({
  ...definicion('x'),
  cita: 'Cita ficticia nueva.',
  ...cambios,
  terminos,
})
const en = (...ids: string[]) => ids.map((id) => ({ id, preferida: false }))

function noValida(gesto: Gesto): { campo: string; mensaje: string }[] {
  try {
    gesto(base, ver(base), () => 'nuevo')
  } catch (err) {
    if (err instanceof ErrorValidacion) return err.problemas
    throw err
  }
  throw new Error('no se ha quejado')
}

describe('Lo que se escribe, limpio', () => {
  it('un término: tildes unificadas, sin espacios de sobra y sin variantes repetidas ni iguales a su nombre', () => {
    const x = hacer(base, enUnFormulario((e) => guardarTerminoEn(e, null, { nombre: '  Prueba con tilde\u0301 ', variantes: ['PRUEBA', 'otra', 'Otra', ' ', 'prueba con tildé'] })))
    expect(x.calculo.visto.terminos.get('nuevo-1')).toMatchObject({ nombre: 'Prueba con tildé', variantes: ['PRUEBA', 'otra'] })
  })

  it('una definición: los saltos de línea de la cita se conservan, y de la fecha queda lo que dice su precisión', () => {
    const x = hacer(base, enUnFormulario((e) => guardarDefinicionEn(e, null, deDefinicion(en('t1'), { cita: ' uno ficticio\r\ndos ', fecha: { precision: 'anio', anio: 1999, mes: 3 } }))))
    expect(x.calculo.visto.definiciones.get('nuevo-1')).toMatchObject({ cita: 'uno ficticio\ndos', fecha: { precision: 'anio', anio: 1999 }, obraId: null })
  })

  it('una clase o un estado que no existen (de un borrador local estropeado) pasan a ser los de siempre', () => {
    const raros = { clase: 'otra', estado: 'otro' } as unknown as Partial<EntradaDefinicion>
    const x = hacer(base, enUnFormulario((e) => guardarDefinicionEn(e, null, deDefinicion(en('t1'), raros))))
    expect(x.calculo.visto.definiciones.get('nuevo-1')).toMatchObject({ clase: 'sin', estado: 'sin-verificar' })
  })
})

describe('Guardar sin haber cambiado nada', () => {
  const { visto } = ver(base)
  it.each<[Tabla, (e: Clon) => string]>([
    ['terminos', (e) => guardarTerminoEn(e, 't1', visto.terminos.get('t1')!)],
    ['autores', (e) => guardarAutorEn(e, 'a1', visto.autores.get('a1')!)],
    ['obras', (e) => guardarObraEn(e, 'o1', visto.obras.get('o1')!)],
    ['ediciones', (e) => guardarEdicionEn(e, 'e1', visto.ediciones.get('e1')!)],
    ['definiciones', (e) => guardarDefinicionEn(e, 'd1', { ...visto.definiciones.get('d1')!, terminos: [{ id: 't1', preferida: true }, { id: 't2', preferida: false }] })],
  ])('%s: no escribe nada', (_, cambia) => noHaceNada(base, enUnFormulario(cambia)))
})

describe('Lo que no se puede guardar', () => {
  it('un enlace que no es de una página web, un nombre vacío o una definición sin término, junto a su campo', () => {
    expect(noValida(enUnFormulario((e) => guardarDefinicionEn(e, null, deDefinicion(en('t1'), { url: 'javascript:alert(1)' })))).map((p) => p.campo)).toEqual(['url'])
    expect(noValida(enUnFormulario((e) => guardarObraEn(e, 'o1', deObra({ url: 'javascript:void(0)' })))).map((p) => p.campo)).toEqual(['urlObra'])
    expect(noValida(enUnFormulario((e) => guardarTerminoEn(e, 't1', { nombre: ' ', variantes: [] }))).map((p) => p.campo)).toEqual(['nombre'])
    expect(noValida(enUnFormulario((e) => guardarDefinicionEn(e, null, deDefinicion([]))))).toEqual([{ campo: 'termino', mensaje: 'Elige o escribe el término.' }])
    expect(noValida(enUnFormulario((e) => guardarDefinicionEn(e, 'd1', deDefinicion(en('t1'), { obraId: 'o2', edicionId: 'e1' }))))).toEqual([
      { campo: 'edicion', mensaje: 'La edición tiene que ser del documento elegido.' },
    ])
  })

  it('algo que se eligió y ya no está, o está en la papelera: lo dice con la concordancia de cada uno', () => {
    const conBorradas = crudoCon({
      terminos: [termino('t1'), borrada(termino('t2'), 50)],
      autores: [borrada(autor('a1'), 50)],
      obras: [obra('o1'), borrada(obra('o2'), 50)],
      ediciones: [borrada(edicion('e1', 'o1'), 50)],
    })
    const define = (terminos: string[], cambios: Partial<EntradaDefinicion> = {}) => enUnFormulario((e) => guardarDefinicionEn(e, null, deDefinicion(en(...terminos), cambios)))
    seNiega(conBorradas, define(['t1', 't2']), 'El término elegido está en la papelera: restáuralo o elige otro.')
    seNiega(conBorradas, define(['t9']), 'El término elegido ya no existe: quizá se borró en otra pestaña. Elige otro.')
    seNiega(conBorradas, define(['t1'], { obraId: 'o2' }), 'El documento elegido está en la papelera: restáuralo o elige otro.')
    seNiega(conBorradas, define(['t1'], { obraId: 'o9' }), 'El documento elegido ya no existe: quizá se borró en otra pestaña. Elige otro.')
    seNiega(conBorradas, define(['t1'], { obraId: 'o1', edicionId: 'e1' }), 'La edición elegida está en la papelera: restáurala o elige otra.')
    seNiega(conBorradas, enUnFormulario((e) => guardarObraEn(e, null, deObra({ autorId: 'a1' }))), 'El autor elegido está en la papelera: restáuralo o elige otro.')
    seNiega(conBorradas, enUnFormulario((e) => guardarObraEn(e, null, deObra({ promulgadoPorId: 'a9' }))), 'El autor elegido ya no existe: quizá se borró en otra pestaña. Elige otro.')
    seNiega(conBorradas, enUnFormulario((e) => guardarEdicionEn(e, null, edicion('x', 'o2'))), 'El documento elegido está en la papelera: restáuralo o elige otro.')
  })

  it('una ficha que ya no está, o que está en la papelera', () => {
    const conBorrado = crudoCon({ terminos: [borrada(termino('t1'), 50)] })
    seNiega(conBorrado, enUnFormulario((e) => guardarTerminoEn(e, 't1', { nombre: 'otra ficticia', variantes: [] })), EN_LA_PAPELERA)
    seNiega(conBorrado, enUnFormulario((e) => guardarTerminoEn(e, 't9', { nombre: 'otra ficticia', variantes: [] })), 'No se encontró lo que intentas modificar: quizá se borró en otra pestaña.')
    expect(() => registroEditable(ver(conBorrado).visto, 'terminos', 't1')).toThrow(EN_LA_PAPELERA)
    expect(registroEditable(ver(base).visto, 'obras', 'o2')).toBe(base.obras.get('o2'))
  })

  it('mudar de obra una edición que usa una definición; si no la usa ninguna, sí', () => {
    const mudar = (id: string) => enUnFormulario((e) => guardarEdicionEn(e, id, { ...e.ediciones.get(id)!, obraId: 'o2' }))
    seNiega(base, mudar('e1'), 'Esta edición la usan definiciones de su documento: no se puede pasar a otro.')
    expect(hacer(base, mudar('e2')).cambios).toEqual({ 'ediciones:e2': { obraId: 'o2', actualizadoEn: T, ...SIGUE_VIVA } })
    const soloEnLaPapelera = hacer(base, mandarAPapelera('definiciones', 'd1'), 50).crudo
    expect(Object.keys(hacer(soloEnLaPapelera, mudar('e1')).cambios)).toEqual(['ediciones:e1'])
  })
})

describe('Los términos de una definición', () => {
  const corregir = (id: string, terminos: EntradaDefinicion['terminos']) => enUnFormulario((e) => guardarDefinicionEn(e, id, { ...e.definiciones.get(id)!, terminos }))

  it('quedan los de la lista: se ponen los que faltan y se quitan los que sobran', () => {
    expect(hacer(base, corregir('d1', [{ id: 't1', preferida: true }, { id: 't3', preferida: false }])).cambios).toEqual({
      'definiciones:d1': SIGUE_VIVA,
      'enlaces:d1~t2': { actualizadoEn: T, borradoEn: T },
      'enlaces:d1~t3': enlace('d1', 't3', { actualizadoEn: T, preferidaEn: 0 }),
    })
  })

  it('uno que se quitó se puede volver a poner, y no trae la marca de preferida que tenía', () => {
    const quitado = hacer(base, corregir('d1', en('t2')), 50).crudo
    const x = hacer(quitado, corregir('d1', en('t1', 't2')))
    expect(x.cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t1': { actualizadoEn: T, borradoEn: null, ...SIN_PREFERIDA } })
    expect(x.calculo.visto.enlaces.get('d1~t1')).toMatchObject({ borradoEn: null, preferida: false })
  })

  it('marcar la preferida desmarca a la que lo era', () => {
    expect(hacer(base, corregir('d2', [{ id: 't1', preferida: true }])).cambios).toEqual({
      'definiciones:d2': SIGUE_VIVA,
      'enlaces:d2~t1': { actualizadoEn: T, ...PREFERIDA },
      'enlaces:d1~t1': SIN_PREFERIDA,
    })
  })

  it('de uno que no se ve, el formulario no sabe nada: no se le quita', () => {
    const conBorrado = crudoCon({
      terminos: [termino('t1'), borrada(termino('t2'), 50), termino('t3')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't1'), enlace('d1', 't2')],
    })
    expect(Object.keys(hacer(conBorrado, corregir('d1', en('t3'))).cambios)).toEqual(['definiciones:d1', 'enlaces:d1~t1', 'enlaces:d1~t3'])
  })
})

describe('Un formulario nuevo', () => {
  /** «Añadir definición» con todo nuevo: el término, el autor, la obra, la edición y ella. Los identificadores los trae el formulario. */
  const todoNuevo = (cita: string, titulo = 'Tratado Inventado') => enUnFormulario((e) => {
    const nuevo = (id: string): Destino => ({ nuevo: id })
    const t = guardarTerminoEn(e, nuevo('t9'), { nombre: 'palabra ficticia nueva', variantes: [] })
    const a = guardarAutorEn(e, nuevo('a9'), { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    const o = guardarObraEn(e, nuevo('o9'), deObra({ titulo, autorId: a }))
    const ed = guardarEdicionEn(e, nuevo('e9'), edicion('x', o))
    guardarDefinicionEn(e, nuevo('d9'), deDefinicion([{ id: t, preferida: true }], { cita, obraId: o, edicionId: ed }))
  })
  const guardada = hacer(base, todoNuevo('Cita ficticia nueva.')).crudo

  it('crea cada cosa con el identificador que trae, todo con la misma fecha', () => {
    const nuevas = ['terminos:t9', 'autores:a9', 'obras:o9', 'ediciones:e9', 'definiciones:d9', 'enlaces:d9~t9']
    const { cambios } = hacer(base, todoNuevo('Cita ficticia nueva.'))
    expect(Object.keys(cambios)).toEqual(nuevas)
    expect(cambios['definiciones:d9']).toMatchObject({ creadoEn: T, actualizadoEn: T, existeEn: T, borradoEn: null, obraId: 'o9', edicionId: 'e9' })
    expect(guardada.definiciones.get('d9')).not.toHaveProperty('terminos')
  })

  it('guardado otra vez sin cambios no escribe nada; con cambios, sobre las mismas fichas', () => {
    noHaceNada(guardada, todoNuevo('Cita ficticia nueva.'))
    const x = hacer(guardada, todoNuevo('Cita ficticia corregida.', 'Tratado Inventado y Corregido'), 200)
    expect(Object.keys(x.cambios)).toEqual(['obras:o9', 'definiciones:d9'])
  })

  it('si entretanto se mandó a la papelera, se crea otra: ni se resucita ni se pierde lo escrito', () => {
    const borrada = hacer(guardada, mandarAPapelera('definiciones', 'd9'), 150).crudo
    const { cambios } = hacer(borrada, todoNuevo('Cita ficticia nueva.'), 200)
    expect(Object.keys(cambios)).toEqual(['definiciones:nuevo-1', 'enlaces:d9~t9', 'enlaces:nuevo-1~t9'])
    expect(cambios['enlaces:d9~t9']).toEqual({ preferida: false, preferidaEn: 200 }) // la preferida es ahora la nueva
  })

  it('si se fue a la papelera con su término, sin cambios no escribe nada; con ellos dice dónde está', () => {
    const suya = (cita: string, terminos = [{ id: 't9', preferida: true }]) =>
      enUnFormulario((e) => guardarDefinicionEn(e, { nuevo: 'd9' }, deDefinicion(terminos, { cita, obraId: 'o9', edicionId: 'e9' })))
    const sinT9 = hacer(guardada, mandarAPapelera('terminos', 't9'), 150).crudo
    noHaceNada(sinT9, suya('Cita ficticia nueva.'))
    seNiega(sinT9, suya('Cita ficticia corregida.'), EN_LA_PAPELERA)
    seNiega(sinT9, suya('Cita ficticia nueva.', en('t1')), EN_LA_PAPELERA)
    const vacia = hacer(sinT9, vaciarPapelera(), 160).crudo
    expect(Object.keys(hacer(vacia, suya('Cita ficticia nueva.', en('t1')), 200).cambios)).toEqual(['definiciones:nuevo-1', 'enlaces:nuevo-1~t1'])
  })

  it('con un identificador que una copia no admitiría, se crea con uno bueno', () => {
    const conMalo = enUnFormulario((e) => guardarTerminoEn(e, { nuevo: 'no vale!' }, { nombre: 'palabra ficticia nueva', variantes: [] }))
    expect(Object.keys(hacer(base, conMalo).cambios)).toEqual(['terminos:nuevo-1'])
  })

  it('en un mismo guardado, lo que se acaba de crear se puede elegir, y crearlo dos veces es crearlo una', () => {
    const dosVeces = enUnFormulario((e) => {
      const a = guardarAutorEn(e, { nuevo: 'a9' }, { nombre: 'Autor Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
      guardarAutorEn(e, { nuevo: 'a9' }, { nombre: 'Autor Ficticio Corregido', clase: 'persona', tipos: [], notaFechas: '' })
      guardarEn.obras(e, 'o2', { ...e.obras.get('o2')!, autorId: a })
    })
    const x = hacer(base, dosVeces)
    expect(Object.keys(x.cambios)).toEqual(['autores:a9', 'obras:o2'])
    expect(x.crudo.autores.get('a9')?.nombre).toBe('Autor Ficticio Corregido')
  })
})
