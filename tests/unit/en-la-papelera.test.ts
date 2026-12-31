/** Lo que se dice de lo que está en la papelera, en su ficha y en los formularios, y qué se ofrece restaurar. Todos los datos son ficticios. */
import { describe, expect, it } from 'vitest'
import { cambiarTerminosDe, mandarAPapelera, restaurar } from '../../src/datos/nucleo/gestos'
import type { Id, Tabla } from '../../src/dominio/tipos'
import { loQueLoTrae, porQueSeVe, queHaPasado } from '../../src/ui/componentes/en-la-papelera'
import { Aparato, crearBasicos } from './ayudas'
import { borrada, crudoCon, definicion, enlace, marca, termino } from './nucleo/ayudas'

/** Un término, un documento con una edición y una definición, y otro término en el que también se puede poner. */
function conTodo() {
  const a = new Aparato()
  const b = crearBasicos(a, 'lago')
  const rio = a.guardar('terminos', null, { nombre: 'río', variantes: [] })
  return { a, b, rio }
}

const dice = (a: Aparato, tabla: Tabla, id: Id) =>
  (['ya guardada', 'sin guardar', 'al abrir'] as const).map((momento) => queHaPasado(a.calculo, tabla, id, momento))

describe('la definición que se quiere guardar está en la papelera', () => {
  it('porque se fue con su término: dice con cuál, y lo que se restaura es el término', () => {
    const { a, b } = conTodo()
    a.hacer(mandarAPapelera('terminos', b.termino.id))
    expect(dice(a, 'definiciones', b.definicion.id)).toEqual([
      'Esta definición ya estaba guardada, pero no se ve. Está en la papelera: se fue con su término «lago». Restáuralo para volver a verla.',
      'No se ha guardado. Esta definición está en la papelera: se fue con su término «lago». Restáuralo y vuelve a guardar: lo que has escrito sigue aquí.',
      'Esta definición ya se había guardado antes. Está en la papelera: se fue con su término «lago». Restáuralo antes de guardar lo que ves aquí.',
    ])
    expect(loQueLoTrae(a.calculo, 'definiciones', b.definicion.id)).toEqual([{ tabla: 'terminos', id: b.termino.id }])
    a.hacer(restaurar('terminos', b.termino.id))
    expect(a.e.definiciones.get(b.definicion.id)?.borradoEn).toBeNull()
  })

  it('se fue con los dos términos en los que estaba: vale restaurar cualquiera', () => {
    const { a, b, rio } = conTodo()
    a.hacer(cambiarTerminosDe(b.definicion.id, { poner: [rio.id], quitar: [] }))
    for (const t of [rio.id, b.termino.id]) a.hacer(mandarAPapelera('terminos', t))
    expect(dice(a, 'definiciones', b.definicion.id)[1]).toMatch(
      /se fue con sus términos «(lago» y «río|río» y «lago)»\. Restaura uno de ellos y vuelve a guardar: lo que has escrito sigue aquí\.$/,
    )
    const losDos = loQueLoTrae(a.calculo, 'definiciones', b.definicion.id)
    expect(losDos.map((x) => x.id).sort()).toEqual([b.termino.id, rio.id].sort())
    for (const { tabla, id } of losDos) {
      const otro = a.otro()
      otro.hacer(restaurar(tabla, id))
      expect(otro.e.definiciones.get(b.definicion.id)?.borradoEn).toBeNull()
    }
  })

  it('la mandó alguien: se restaura ella', () => {
    const { a, b } = conTodo()
    a.hacer(mandarAPapelera('definiciones', b.definicion.id))
    expect(dice(a, 'definiciones', b.definicion.id)[1]).toBe(
      'No se ha guardado. Esta definición está en la papelera. Restáurala y vuelve a guardar: lo que has escrito sigue aquí.',
    )
    expect(loQueLoTrae(a.calculo, 'definiciones', b.definicion.id)).toEqual([{ tabla: 'definiciones', id: b.definicion.id }])
  })
})

describe('las demás fichas', () => {
  it('una edición que se fue con su documento: se restaura el documento', () => {
    const { a, b } = conTodo()
    a.hacer(mandarAPapelera('definiciones', b.definicion.id))
    a.hacer(mandarAPapelera('obras', b.obra.id))
    expect(dice(a, 'ediciones', b.edicion.id)[0]).toBe(
      'Esta edición ya estaba guardada, pero no se ve. Está en la papelera: se fue con su documento «Tratado Inventado de Pruebas». Restáuralo para volver a verla.',
    )
    expect(loQueLoTrae(a.calculo, 'ediciones', b.edicion.id)).toEqual([{ tabla: 'obras', id: b.obra.id }])
    a.hacer(restaurar('obras', b.obra.id))
    expect(a.e.ediciones.get(b.edicion.id)?.borradoEn).toBeNull()
  })

  it('un término, un autor o un documento: con su concordancia', () => {
    const { a, b } = conTodo()
    a.hacer(mandarAPapelera('terminos', b.termino.id))
    expect(dice(a, 'terminos', b.termino.id)[1]).toBe('No se ha guardado. Este término está en la papelera. Restáuralo y vuelve a guardar: lo que has escrito sigue aquí.')
    a.hacer(mandarAPapelera('obras', b.obra.id))
    a.hacer(mandarAPapelera('autores', b.autor.id))
    expect(dice(a, 'autores', b.autor.id)[1]).toBe('No se ha guardado. Este autor está en la papelera. Restáuralo y vuelve a guardar: lo que has escrito sigue aquí.')
  })
})

describe('su término se vació en otro aparato, que no llegó a verla', () => {
  it('ya no hay término con el que se fuera: se dice por qué está sin su palabra, y se restaura ella', () => {
    const a = new Aparato(
      crudoCon({
        terminos: [borrada(termino('t', { nombre: 'lago' }), 50)],
        definiciones: [definicion('d', { cita: 'Cita inventada.' })],
        enlaces: [enlace('d', 't')],
        marcas: [marca('terminos', 't', 50)],
      }),
    )
    expect(dice(a, 'definiciones', 'd')[1]).toBe(
      'No se ha guardado. La definición «Cita inventada.» se ha quedado sin su palabra, «lago», que se vació de la papelera: está en la papelera. Restáurala y vuelve a guardar: lo que has escrito sigue aquí.',
    )
    expect(loQueLoTrae(a.calculo, 'definiciones', 'd')).toEqual([{ tabla: 'definiciones', id: 'd' }])
    a.hacer(restaurar('definiciones', 'd'))
    expect(a.terminosDe('d')).toEqual([{ id: 't', preferida: false }])
  })
})

describe('está en la papelera, pero se sigue viendo porque otra cosa lo usa', () => {
  const EN_USO = 'El término «lago» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.'

  it('dice por qué se ve, que no se ha guardado y que lo escrito sigue ahí', () => {
    const { a, b } = conTodo()
    a.hacer(mandarAPapelera('terminos', b.termino.id))
    a.avanzar()
    a.hacer(restaurar('definiciones', b.definicion.id))
    expect(porQueSeVe(a.calculo, 'terminos', b.termino.id)).toBe(EN_USO)
    expect(dice(a, 'terminos', b.termino.id)).toEqual(Array(3).fill(`No se ha guardado. ${EN_USO} Lo que has escrito sigue aquí: después, vuelve a guardar.`))
    expect(loQueLoTrae(a.calculo, 'terminos', b.termino.id)).toEqual([{ tabla: 'terminos', id: b.termino.id }])
  })

  it('de lo que no está en la papelera no se dice nada, ni de lo que está solo en ella', () => {
    const { a, b, rio } = conTodo()
    a.hacer(mandarAPapelera('terminos', rio.id))
    expect([porQueSeVe(a.calculo, 'terminos', b.termino.id), porQueSeVe(a.calculo, 'terminos', rio.id)]).toEqual(['', ''])
  })

  it('un término del que no queda ni el nombre: lo dice la frase de su definición o, si son varias, una sola para todas', () => {
    const conEstas = (...ids: string[]) =>
      new Aparato(crudoCon({ definiciones: ids.map((id) => definicion(id, { cita: `Cita inventada ${id}.` })), enlaces: ids.map((id) => enlace(id, 't', { nombre: '' })) })).calculo
    expect(porQueSeVe(conEstas('d1'), 'terminos', 't')).toBe(
      'La definición «Cita inventada d1.» se ha quedado sin su palabra: se enseña en «Término sin nombre (recuperado)». Ponle la que le corresponda.',
    )
    expect(porQueSeVe(conEstas('d1', 'd2', 'd3'), 'terminos', 't')).toBe(
      '3 definiciones se han quedado sin su palabra: se enseñan en «Término sin nombre (recuperado)». Ponles la que les corresponda.',
    )
  })
})
