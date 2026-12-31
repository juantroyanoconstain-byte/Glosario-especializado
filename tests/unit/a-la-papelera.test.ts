/** Lo que se dice antes de mandar algo a la papelera, y después: los números y los nombres salen siempre del ensayo. Todo es ficticio. */
import { describe, expect, it } from 'vitest'
import { nuevoId } from '../../src/datos/guardar-en'
import { ensayarAhora, type Gesto } from '../../src/datos/nucleo/escritura'
import { cambiarTerminosDe, mandarAPapelera, restaurar } from '../../src/datos/nucleo/gestos'
import type { Id, Tabla } from '../../src/dominio/tipos'
import { comoQueda, loQueSeVa } from '../../src/ui/a-la-papelera'
import { Aparato, crearBasicos, definicionVacia } from './ayudas'
import { autor, borrada, crudoCon, definicion, enlace, obra, termino } from './nucleo/ayudas'

/** Lo mismo que `repo.preparar`, sin repositorio. */
function ensayar(a: Aparato, gesto: Gesto) {
  const { crudo, calculo, efecto } = ensayarAhora(a.crudo, a.calculo, gesto, a.hora, nuevoId)
  return { antes: a.foto, despues: { crudo, calculo }, efecto }
}
const alMandar = (a: Aparato, tabla: Tabla, id: Id) => loQueSeVa(ensayar(a, mandarAPapelera(tabla, id)), tabla, id)
const queda = (a: Aparato, id: Id) => comoQueda(ensayar(a, mandarAPapelera('definiciones', id)))

function hacer(a: Aparato, gesto: Gesto) {
  a.avanzar()
  a.hacer(gesto)
  a.avanzar()
}

/** «lago», con una definición documentada y, además, una por cada cita (documentadas también, si la cita no está vacía). */
function conDefiniciones(...citas: string[]) {
  const a = new Aparato()
  const b = crearBasicos(a, 'lago')
  const otras = citas.map((cita) => a.guardar('definiciones', null, { ...definicionVacia(b.termino.id), obraId: b.obra.id, cita, localizacion: 'cap. 2', fechaConsulta: '2026-01-01' }))
  const otroTermino = (nombre: string) => a.guardar('terminos', null, { nombre, variantes: [] })
  const poner = (definicionId: Id, ...terminos: Id[]) => hacer(a, cambiarTerminosDe(definicionId, { poner: terminos, quitar: [] }))
  a.avanzar()
  return { a, b, otras, otroTermino, poner }
}

const PODRAS = 'Podrás restaurarla desde la papelera (en Más).'

describe('una definición', () => {
  it('si a su término le queda otra documentada, solo dice dónde estará', () => {
    const { a, b } = conDefiniciones('Otra cita inventada.')
    expect(alMandar(a, 'definiciones', b.definicion.id)).toEqual([PODRAS])
    expect(queda(a, b.definicion.id)).toEqual([])
  })

  it('si es la última documentada, dice cómo queda su término: sin definir, o solo con borradores', () => {
    const { a, b } = conDefiniciones()
    expect(alMandar(a, 'definiciones', b.definicion.id)).toEqual([
      'Es la última definición documentada de «lago»: el término quedará entre los que faltan por definir.',
      PODRAS,
    ])
    expect(queda(a, b.definicion.id)).toEqual(['«lago» queda sin definir.'])

    const conBorrador = conDefiniciones('')
    expect(queda(conBorrador.a, conBorrador.b.definicion.id)).toEqual(['«lago» queda solo con borradores.'])
  })

  it('en varios términos: dice que se va de todos, y cuáles se quedan sin definir', () => {
    const { a, b, otroTermino, poner } = conDefiniciones()
    const rio = otroTermino('río')
    poner(b.definicion.id, rio.id)
    expect(alMandar(a, 'definiciones', b.definicion.id)).toEqual([
      'Está en «lago» y «río»: dejará de verse en los dos.',
      'Es la última definición documentada de «lago» y «río»: quedarán entre los que faltan por definir.',
      PODRAS,
    ])
    expect(queda(a, b.definicion.id)).toEqual(['«lago» y «río» quedan sin definir.'])
  })

  it('de esos, unos pueden quedarse sin definir y otros solo con borradores', () => {
    const { a, b, otras, otroTermino, poner } = conDefiniciones('')
    const [rio, mar] = [otroTermino('río'), otroTermino('mar')]
    poner(b.definicion.id, rio.id, mar.id)
    poner(otras[0]!.id, mar.id)
    expect(alMandar(a, 'definiciones', b.definicion.id)[0]).toBe('Está en «lago», «mar» y «río»: dejará de verse en todos.')
    expect(queda(a, b.definicion.id)).toEqual(['«río» queda sin definir.', '«lago» y «mar» quedan solo con borradores.'])
  })

  it('en muchos términos: los primeros nombres, y cuántos más', () => {
    const { a, b, otroTermino, poner } = conDefiniciones()
    poner(b.definicion.id, ...['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].map((n) => otroTermino(n).id))
    expect(alMandar(a, 'definiciones', b.definicion.id)[0]).toBe('Está en «lago», «p1», «p2», «p3», «p4» y 3 más: dejará de verse en todos.')
  })

  it('un borrador no es «la última documentada»', () => {
    const { a, otras } = conDefiniciones('')
    expect(alMandar(a, 'definiciones', otras[0]!.id)).toEqual([PODRAS])
  })

  it('si algo de la papelera solo se veía porque ella lo usaba, se dice por su nombre', () => {
    const { a, b } = conDefiniciones()
    hacer(a, mandarAPapelera('definiciones', b.definicion.id))
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    hacer(a, mandarAPapelera('obras', b.obra.id))
    hacer(a, restaurar('definiciones', b.definicion.id))
    expect(alMandar(a, 'definiciones', b.definicion.id)).toEqual([
      'Dejarán de verse el término «lago» y el documento «Tratado Inventado de Pruebas»: solo se veían porque hacían falta.',
      PODRAS,
    ])
    expect(queda(a, b.definicion.id)).toEqual([])
  })

  it('y si son varios de la misma clase, de la A a la Z', () => {
    // Los identificadores son al azar: el orden no puede salir de ellos.
    const suyo = { autorId: 'a1', promulgadoPorId: 'a2' }
    const a = new Aparato(crudoCon({
      terminos: [termino('t')],
      autores: [borrada(autor('a1', { nombre: 'Zacarías Ficticio' }), 20), borrada(autor('a2', { nombre: 'Ángela Ficticia' }), 20)],
      obras: [borrada(obra('o', { ...suyo, titulo: 'Tratado Inventado' }), 20)],
      definiciones: [definicion('d', { obraId: 'o' })],
      enlaces: [enlace('d', 't')],
    }))
    expect(alMandar(a, 'definiciones', 'd')).toEqual([
      'Dejarán de verse el autor «Ángela Ficticia», el autor «Zacarías Ficticio» y el documento «Tratado Inventado»: solo se veían porque hacían falta.',
      PODRAS,
    ])
  })
})

describe('un término', () => {
  it('sin definiciones, solo él', () => {
    const { a, otroTermino } = conDefiniciones()
    expect(alMandar(a, 'terminos', otroTermino('río').id)).toEqual(['Se mandará «río» a la papelera.'])
  })

  it('con las suyas: cuántas, también las que están a medias', () => {
    const una = conDefiniciones()
    expect(alMandar(una.a, 'terminos', una.b.termino.id)).toEqual(['Se mandarán a la papelera «lago» y su definición. Al restaurar el término, vuelve con él.'])
    const tres = conDefiniciones('Otra cita inventada.', '')
    expect(alMandar(tres.a, 'terminos', tres.b.termino.id)).toEqual([
      'Se mandarán a la papelera «lago» y sus 3 definiciones. Al restaurar el término, vuelven con él.',
    ])
  })

  it('las que están también en otro término se quedan en él, y se dice', () => {
    const { a, b, otras, otroTermino, poner } = conDefiniciones('Otra cita inventada.', 'Una más.')
    poner(b.definicion.id, otroTermino('río').id)
    expect(alMandar(a, 'terminos', b.termino.id)).toEqual([
      'Se mandarán a la papelera «lago» y 2 de sus 3 definiciones. Al restaurar el término, vuelven con él.',
      'La otra está también en «río»: ahí se queda.',
    ])
    poner(otras[0]!.id, otroTermino('mar').id)
    expect(alMandar(a, 'terminos', b.termino.id)).toEqual([
      'Se mandarán a la papelera «lago» y 1 de sus 3 definiciones. Al restaurar el término, vuelve con él.',
      'Las otras 2 están también en «mar» y «río»: ahí se quedan.',
    ])
  })

  it('si se quedan todas, solo se va él', () => {
    const { a, b, otras, otroTermino, poner } = conDefiniciones('Otra cita inventada.')
    const rio = otroTermino('río')
    poner(b.definicion.id, rio.id)
    poner(otras[0]!.id, rio.id)
    expect(alMandar(a, 'terminos', b.termino.id)).toEqual(['Se mandará «lago» a la papelera.', 'Sus 2 definiciones están también en «río»: ahí se quedan.'])
    hacer(a, mandarAPapelera('definiciones', otras[0]!.id))
    expect(alMandar(a, 'terminos', b.termino.id)).toEqual(['Se mandará «lago» a la papelera.', 'Su definición está también en «río»: ahí se queda.'])
  })

  it('uno que sigue en uso se va con lo que lo usaba', () => {
    const { a, b } = conDefiniciones()
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    hacer(a, restaurar('definiciones', b.definicion.id))
    expect(alMandar(a, 'terminos', b.termino.id)).toEqual(['Se mandarán a la papelera «lago» y su definición. Al restaurar el término, vuelve con él.'])
  })
})

describe('un documento, una edición y un autor', () => {
  it('el documento se lleva sus ediciones, y dice cuántas', () => {
    const { a, b } = conDefiniciones()
    hacer(a, mandarAPapelera('definiciones', b.definicion.id))
    const titulo = '«Tratado Inventado de Pruebas»'
    expect(alMandar(a, 'obras', b.obra.id)).toEqual([`Se mandarán a la papelera ${titulo} y su edición. Al restaurar el documento, vuelve con él.`])
    const { id: _id, creadoEn: _c, actualizadoEn: _a, existeEn: _e, borradoEn: _b, ...campos } = b.edicion
    a.guardar('ediciones', null, { ...campos, titulo: 'Otra edición de prueba' })
    expect(alMandar(a, 'obras', b.obra.id)).toEqual([`Se mandarán a la papelera ${titulo} y sus 2 ediciones. Al restaurar el documento, vuelven con él.`])
    expect(alMandar(a, 'ediciones', b.edicion.id)).toEqual(['Se mandará «Edición de prueba» a la papelera.'])
    hacer(a, mandarAPapelera('obras', b.obra.id))
    expect(alMandar(a, 'autores', b.autor.id)).toEqual(['Se mandará «Autor Ficticio» a la papelera.'])
  })
})
