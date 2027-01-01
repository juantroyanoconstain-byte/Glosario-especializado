/** Lo que la papelera dice antes y después de restaurar o de vaciar: los números y los nombres salen siempre del ensayo. */
import { describe, expect, it } from 'vitest'
import { nuevoId } from '../../src/datos/guardar-en'
import { ensayarAhora, type Gesto } from '../../src/datos/nucleo/escritura'
import { fusionarCrudo } from '../../src/datos/nucleo/fusion'
import { mandarAPapelera, restaurar, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import { unirTerminos } from '../../src/datos/nucleo/unir'
import { vista } from '../../src/datos/nucleo/vista'
import type { Id, Tabla } from '../../src/dominio/tipos'
import { conQueSeFue, enUso, letrerosDe, loQueQuita, loQueRecupera, loQueVuelve, seVacio } from '../../src/ui/textos-papelera'
import { Aparato, crearBasicos, definicionVacia, obraFicticia } from './ayudas'

/** Lo mismo que `repo.preparar`, sin repositorio. */
function ensayar(a: Aparato, gesto: Gesto) {
  const { crudo, calculo, efecto } = ensayarAhora(a.crudo, a.calculo, gesto, a.hora, nuevoId)
  return { antes: a.foto, despues: { crudo, calculo }, efecto }
}
const alRestaurar = (a: Aparato, tabla: Tabla, id: Id) => loQueVuelve(ensayar(a, restaurar(tabla, id)), id)
const alVaciar = (a: Aparato) => loQueQuita(ensayar(a, vaciarPapelera()))

function hacer(a: Aparato, gesto: Gesto) {
  a.avanzar()
  return a.hacer(gesto)
}

/** Un término, un documento con una edición, y esas definiciones del término. */
function conDefiniciones(...citas: string[]) {
  const a = new Aparato()
  const b = crearBasicos(a, 'lago inventado')
  const otras = citas.map((cita) => a.guardar('definiciones', null, { ...definicionVacia(b.termino.id), obraId: b.obra.id, cita, localizacion: 'cap. 2' }))
  a.avanzar()
  return { a, b, otras }
}

/** Lo que trae otro aparato, junto con lo de este. */
function juntar(a: Aparato, otro: Aparato): Aparato {
  return new Aparato(fusionarCrudo(a.crudo, otro.crudo).crudo, Math.max(a.hora, otro.hora) + 1000)
}

describe('restaurar: se pregunta solo si vuelve algo más que lo que se restaura', () => {
  it('una definición sola, con su término y su documento a la vista: nada que preguntar', () => {
    const { a, b } = conDefiniciones()
    hacer(a, mandarAPapelera('definiciones', b.definicion.id))
    expect(alRestaurar(a, 'definiciones', b.definicion.id)).toEqual([])
  })

  it('un término trae sus definiciones, por su nombre y de la A a la Z', () => {
    // Los identificadores son al azar: el orden no puede salir de ellos.
    const { a, b } = conDefiniciones('Una cita inventada.', 'Otra cita inventada.', 'Breve cita inventada.', 'Ánfora inventada.')
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    expect(alRestaurar(a, 'terminos', b.termino.id)).toEqual([
      'Vuelven también 5 definiciones:',
      ['«Ánfora inventada.»', '«Breve cita inventada.»', '«Cita inventada para las pruebas.»', '«Otra cita inventada.»', '«Una cita inventada.»'],
    ])
  })

  it('con una sola, en singular; y con muchas, las primeras y cuántas más', () => {
    const { a, b } = conDefiniciones()
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    expect(alRestaurar(a, 'terminos', b.termino.id)).toEqual(['Vuelve también 1 definición:', ['«Cita inventada para las pruebas.»']])

    const muchas = conDefiniciones(...Array.from({ length: 11 }, (_, i) => `Cita inventada número ${i}.`))
    hacer(muchas.a, mandarAPapelera('terminos', muchas.b.termino.id))
    const [frase, nombres] = alRestaurar(muchas.a, 'terminos', muchas.b.termino.id)
    expect(frase).toBe('Vuelven también 12 definiciones:')
    expect(nombres).toHaveLength(6)
    expect(nombres!.at(-1)).toBe('y 7 más')
  })

  it('un documento trae sus ediciones', () => {
    const { a, b } = conDefiniciones()
    hacer(a, mandarAPapelera('definiciones', b.definicion.id))
    hacer(a, mandarAPapelera('obras', b.obra.id))
    expect(alRestaurar(a, 'obras', b.obra.id)).toEqual(['Vuelve también 1 edición:', ['«Edición de prueba»']])
  })

  it('una definición cuyo término está en la papelera: vuelve a verse él, y se dice', () => {
    const { a, b } = conDefiniciones()
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    expect(alRestaurar(a, 'definiciones', b.definicion.id)).toEqual(['También volverá a verse el término «lago inventado», porque hace falta.'])
  })

  it('y si hacen falta más cosas, todas', () => {
    const { a, b } = conDefiniciones()
    hacer(a, mandarAPapelera('definiciones', b.definicion.id))
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    hacer(a, mandarAPapelera('obras', b.obra.id))
    hacer(a, mandarAPapelera('autores', b.autor.id))
    expect(alRestaurar(a, 'definiciones', b.definicion.id)).toEqual([
      'También volverán a verse el término «lago inventado», el autor «Autor Ficticio» y el documento «Tratado Inventado de Pruebas», porque hacen falta.',
    ])
  })

  it('restaurar uno de sus dos términos hace que el otro vuelva a la papelera: también se dice', () => {
    const { a, b } = conDefiniciones()
    const isla = a.guardar('terminos', null, { nombre: 'isla inventada', variantes: [] })
    const deLosDos = a.guardar('definiciones', null, {
      ...definicionVacia(b.termino.id),
      terminos: [b.termino.id, isla.id].map((id) => ({ id, preferida: false })),
      obraId: b.obra.id,
      cita: 'Cita inventada de los dos.',
    })
    hacer(a, mandarAPapelera('definiciones', b.definicion.id))
    hacer(a, mandarAPapelera('definiciones', deLosDos.id))
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    hacer(a, mandarAPapelera('terminos', isla.id))
    hacer(a, restaurar('definiciones', deLosDos.id))
    a.avanzar()
    expect(alRestaurar(a, 'terminos', b.termino.id)).toEqual(['Dejará de verse el término «isla inventada»: solo se veía porque hacía falta.'])
    // La definición ya se veía en él: no la recupera del otro.
    expect(loQueRecupera(ensayar(a, restaurar('terminos', b.termino.id)), b.termino.id)).toEqual([])
  })

  it('lo que se vació con un término, y vuelve con él, se nombra antes', () => {
    // Aquí se vació el término con sus dos definiciones; en el otro aparato se siguió usando.
    const { a, b } = conDefiniciones('Otra cita inventada.')
    const otro = a.otro()
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    hacer(a, vaciarPapelera())
    otro.hora = a.hora + 10_000
    otro.guardar('definiciones', null, { ...definicionVacia(b.termino.id), obraId: b.obra.id, cita: 'Cita inventada en el otro aparato.' })
    const juntos = juntar(a, otro)
    expect(juntos.e.terminos.get(b.termino.id)!.borradoEn).toBeNull()
    const [frase, nombres] = alRestaurar(juntos, 'terminos', b.termino.id)
    expect(frase).toBe('Vuelven también 2 definiciones:')
    expect([...nombres!].sort()).toEqual(['«Cita inventada para las pruebas.»', '«Otra cita inventada.»'])
  })
})

describe('después de restaurar', () => {
  it('uno que se unió a otro recupera lo suyo, y se dice de dónde sale', () => {
    const { a, b } = conDefiniciones('Otra cita inventada.')
    const isla = a.guardar('terminos', null, { nombre: 'isla inventada', variantes: [] })
    hacer(a, unirTerminos(isla.id, [b.termino.id]))
    a.avanzar()
    expect(alRestaurar(a, 'terminos', b.termino.id)).toEqual([])
    expect(loQueRecupera(ensayar(a, restaurar('terminos', b.termino.id)), b.termino.id)).toEqual(['Recupera 2 definiciones que se veían en «isla inventada».'])
  })

  it('si no recupera nada de otro, no se dice nada', () => {
    const { a, b } = conDefiniciones()
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    expect(loQueRecupera(ensayar(a, restaurar('terminos', b.termino.id)), b.termino.id)).toEqual([])
  })
})

describe('vaciar', () => {
  it('cuenta lo que deja de verse, y dice que sigue guardado', () => {
    const { a, b } = conDefiniciones('Otra cita inventada.')
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    expect(alVaciar(a)).toEqual([
      'Dejarán de verse 3 elementos, aquí y en tus otros aparatos cuando les pases la copia. No se podrán restaurar desde la papelera. Siguen guardados sin verse, también en las copias: solo «Vaciar el glosario» los borra de verdad.',
    ])
    expect(seVacio(ensayar(a, vaciarPapelera()))).toBe('Papelera vaciada: 3 elementos ya no se ven.')
  })

  it('con uno solo, en singular', () => {
    const { a, b } = conDefiniciones()
    hacer(a, mandarAPapelera('definiciones', b.definicion.id))
    expect(alVaciar(a)).toEqual([
      'Dejará de verse 1 elemento, aquí y en tus otros aparatos cuando les pases la copia. No se podrá restaurar desde la papelera. Sigue guardado sin verse, también en las copias: solo «Vaciar el glosario» lo borra de verdad.',
    ])
    expect(seVacio(ensayar(a, vaciarPapelera()))).toBe('Papelera vaciada: 1 elemento ya no se ve.')
  })

  it('lo que está en uso no se cuenta, y se dice por su nombre que se queda', () => {
    const { a, b } = conDefiniciones('Otra cita inventada.')
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    hacer(a, restaurar('definiciones', b.definicion.id))
    a.avanzar()
    const [frase, seQueda] = alVaciar(a)
    expect(frase).toMatch(/^Dejará de verse 1 elemento, /)
    expect(seQueda).toBe('Se queda, porque está en uso: el término «lago inventado».')
    expect(seVacio(ensayar(a, vaciarPapelera()))).toBe('Papelera vaciada: 1 elemento ya no se ve.')
  })

  it('si lo que se queda es mucho, los primeros y cuántos más', () => {
    const a = new Aparato()
    const { termino, definicion } = crearBasicos(a, 'otro término inventado')
    const deCada = Array.from({ length: 7 }, (_, i) => {
      const obra = a.guardar('obras', null, obraFicticia(null, { titulo: `Tratado inventado ${i}` }))
      const d = a.guardar('definiciones', null, { ...definicionVacia(termino.id), obraId: obra.id, cita: `Cita inventada ${i}.` })
      return { obra, d }
    })
    for (const { d } of deCada) hacer(a, mandarAPapelera('definiciones', d.id))
    for (const { obra } of deCada) hacer(a, mandarAPapelera('obras', obra.id))
    for (const { d } of deCada) hacer(a, restaurar('definiciones', d.id))
    hacer(a, mandarAPapelera('definiciones', definicion.id))
    const seQueda = loQueQuita(ensayar(a, vaciarPapelera())).at(-1)
    expect(seQueda).toMatch(/^Se quedan, porque están en uso: (?:el documento «Tratado inventado \d», ){4}el documento «Tratado inventado \d» y 2 más\.$/)
  })

  it('si no hay nada que vaciar (se vació en otra pestaña), no hay pregunta', () => {
    expect(alVaciar(new Aparato())).toEqual([])
  })
})

describe('lo que dice cada línea', () => {
  it('con qué se fue: su término, sus términos o su documento', () => {
    const { a, b } = conDefiniciones()
    const otros = ['monte inventado', 'arroyo inventado', 'isla inventada'].map((nombre) => a.guardar('terminos', null, { nombre, variantes: [] }).id)
    const deVarios = a.guardar('definiciones', null, {
      ...definicionVacia(b.termino.id),
      terminos: [b.termino.id, ...otros].map((id) => ({ id, preferida: false })),
      obraId: b.obra.id,
      cita: 'Cita inventada de varios.',
    })
    const sola = a.guardar('definiciones', null, { ...definicionVacia(b.termino.id), obraId: b.obra.id, cita: 'Cita inventada, borrada aparte.' })
    hacer(a, mandarAPapelera('definiciones', sola.id))
    for (const id of [b.termino.id, ...otros]) hacer(a, mandarAPapelera('terminos', id))
    hacer(a, mandarAPapelera('obras', b.obra.id))
    expect(conQueSeFue(a.calculo, 'definiciones', b.definicion.id)).toBe('con su término «lago inventado»')
    // De la A a la Z, y no según se crearon.
    expect(conQueSeFue(a.calculo, 'definiciones', deVarios.id)).toBe(
      'con sus términos «arroyo inventado», «isla inventada», «lago inventado» y «monte inventado»',
    )
    expect(conQueSeFue(a.calculo, 'ediciones', b.edicion.id)).toBe('con su documento «Tratado Inventado de Pruebas»')
    expect(conQueSeFue(a.calculo, 'definiciones', sola.id)).toBe('')
    expect(conQueSeFue(a.calculo, 'terminos', b.termino.id)).toBe('')
  })

  it('lo que se quedó sin su palabra en otro aparato lleva su letrero', () => {
    const { a, b } = conDefiniciones()
    const otro = a.otro()
    hacer(otro, mandarAPapelera('definiciones', b.definicion.id))
    hacer(otro, vaciarPapelera())
    hacer(otro, mandarAPapelera('terminos', b.termino.id))
    hacer(otro, vaciarPapelera())
    // Aquí, mientras tanto, se le ha puesto otra: el otro aparato no la vio con su palabra cuando la vació.
    a.guardar('definiciones', null, { ...definicionVacia(b.termino.id), obraId: b.obra.id, cita: 'Cita inventada de aquí.' })
    const juntos = juntar(a, otro)
    const suya = [...juntos.e.definiciones.values()].find((d) => d.cita === 'Cita inventada de aquí.')!
    expect(suya.borradoEn).not.toBeNull()
    expect(letrerosDe(juntos.calculo, 'definiciones', suya.id)).toEqual([
      'La definición «Cita inventada de aquí.» se ha quedado sin su palabra, «lago inventado», que se vació de la papelera: está en la papelera.',
    ])
    expect(conQueSeFue(juntos.calculo, 'definiciones', suya.id)).toBe('')
    // Ese letrero es solo suyo.
    expect(letrerosDe(juntos.calculo, 'definiciones', b.definicion.id)).toEqual([])
  })

  it('lo que está en uso va aparte, cada cosa con su porqué', () => {
    const { a, b } = conDefiniciones()
    hacer(a, mandarAPapelera('terminos', b.termino.id))
    hacer(a, restaurar('definiciones', b.definicion.id))
    expect(enUso(a.calculo)).toEqual([
      {
        tabla: 'terminos',
        id: b.termino.id,
        porque: ['El término «lago inventado» está en la papelera, pero se sigue viendo porque lo usa una definición. Restáuralo si quieres conservarlo.'],
      },
    ])
  })

  it('lo que está en uso va por clases, y en cada una de la A a la Z', () => {
    const { a, b } = conDefiniciones()
    const isla = crearBasicos(a, 'isla inventada')
    const cosas: [Tabla, Id][] = [['terminos', b.termino.id], ['terminos', isla.termino.id], ['obras', b.obra.id], ['autores', b.autor.id]]
    for (const [tabla, id] of cosas) hacer(a, mandarAPapelera(tabla, id))
    for (const d of [b.definicion, isla.definicion]) hacer(a, restaurar('definiciones', d.id))
    expect(enUso(a.calculo).map(({ tabla, id }) => [tabla, id])).toEqual([
      ['terminos', isla.termino.id],
      ['terminos', b.termino.id],
      ['autores', b.autor.id],
      ['obras', b.obra.id],
    ])
  })

  it('de un término del que no queda ni el nombre, lo dice la definición que se enseña en él', () => {
    // Así quedaba una definición de la 1.0.0 cuyo término se había vaciado: en sus copias no iba el nombre.
    const { a, b } = conDefiniciones()
    const enlaces = new Map([...a.crudo.enlaces].map(([id, l]) => [id, { ...l, nombre: '' }]))
    expect(enUso(vista({ ...a.crudo, terminos: new Map(), enlaces }))).toEqual([
      {
        tabla: 'terminos',
        id: b.termino.id,
        porque: [
          'La definición «Cita inventada para las pruebas.» se ha quedado sin su palabra: se enseña en «Término sin nombre (recuperado)». Ponle la que le corresponda.',
        ],
      },
    ])
  })
})
