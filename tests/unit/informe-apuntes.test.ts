/**
 * Lo que el informe de una importación dice de lo que no son fichas (versículos, familias, expresiones y capítulos terminados), lo que cuenta sin
 * nombrarlo, y cómo lo agrupa si es mucho. Historias cortas de dos aparatos, con datos inventados.
 */
import { describe, expect, it } from 'vitest'
import {
  cambiarTerminosDe,
  mandarAPapelera,
  ponerExpresion,
  ponerVersiculo,
  quitarExpresion,
  quitarVersiculo,
  reabrirCapitulo,
  restaurar,
  sacarDeFamilia,
  terminarCapitulo,
  unirFamilia,
  vaciarPapelera,
} from '../../src/datos/nucleo/gestos'
import type { Gesto } from '../../src/datos/nucleo/escritura'
import { unirTerminos } from '../../src/datos/nucleo/unir'
import { alImportar, alReemplazar, corregir, crear, despuesDe, enTexto, loQueCuenta, loQueDice, tras } from './ayudas-informe'
import { autor, crudoCon, definicion, enlace, obra, termino } from './nucleo/ayudas'

/** «lago» tiene una definición; «lagos», «laguna» y «agua de lago», ninguna. */
const base = crudoCon({
  terminos: [
    termino('t1', { nombre: 'lago' }),
    termino('t2', { nombre: 'lagos' }),
    termino('t3', { nombre: 'laguna' }),
    termino('t4', { nombre: 'agua de lago' }),
    termino('t5', { nombre: 'agua' }),
  ],
  autores: [autor('a1', { nombre: 'Autor Ficticio' })],
  obras: [obra('o1', { titulo: 'Carta Inventada', autorId: 'a1' })],
  definiciones: [definicion('d1', { cita: 'Cita uno.', obraId: 'o1' })],
  enlaces: [enlace('d1', 't1')],
})
const en = (versiculo: string | number, capitulo = 1) => ({ libro: 'lucas', capitulo, versiculo: String(versiculo) })
const poner = (id: string, versiculo: string | number, capitulo?: number): Gesto => ponerVersiculo(id, en(versiculo, capitulo), false)
const quitar = (id: string, versiculo: string | number): Gesto => quitarVersiculo(id, en(versiculo))
const DESHACER =
  'Para volver a tener lo que no lleva «Recuperar», ponlo otra vez a mano o, si prefieres dejarlo todo como estaba antes de importar, usa «Deshacer la última importación».'

describe('versículos', () => {
  it('uno que se quitó en el otro aparato, por su nombre; y cómo se vuelve a tener, porque no lleva «Recuperar»', () => {
    const enLosDos = tras(base, poner('t1', 2), poner('t1', 5))
    const { informe } = alImportar(enLosDos, tras(enLosDos, quitar('t1', 5)))
    expect(enTexto(informe)).toEqual(['versiculos: El término «lago» ya no tiene el versículo Lucas 1,5.'])
    expect(informe).toMatchObject({ comoVolver: DESHACER, seVeIgual: false, contado: [], lineas: [{ tabla: 'terminos', id: 't1', donde: 'viva', recuperar: null, lista: [] }] })
  })

  it('muchos del mismo término: diez en la frase, y todos en la lista', () => {
    const doce = Array.from({ length: 12 }, (_, i) => i + 1)
    const enLosDos = tras(base, ...doce.map((n) => poner('t1', n)))
    const [linea] = alImportar(enLosDos, tras(enLosDos, ...doce.map((n) => quitar('t1', n)))).informe.lineas
    expect(linea?.frase).toBe(
      'El término «lago» ya no tiene 12 versículos: Lucas 1,1, Lucas 1,2, Lucas 1,3, Lucas 1,4, Lucas 1,5, Lucas 1,6, Lucas 1,7, Lucas 1,8, Lucas 1,9, Lucas 1,10 y 2 más.',
    )
    expect(linea?.lista).toEqual(doce.map((n) => `Lucas 1,${n}`))
  })

  it('los nuevos, contados: de un término, cuáles; de varios, cuántos, y cuáles en la lista', () => {
    expect(loQueCuenta(base, tras(base, poner('t1', 2)))).toEqual(['Un versículo nuevo en «lago»: Lucas 1,2.'])
    expect(loQueCuenta(base, tras(base, poner('t1', 5), poner('t1', 2)))).toEqual(['2 versículos nuevos en «lago»: Lucas 1,2 y Lucas 1,5.'])
    const { contado, lineas, comoVolver } = alImportar(base, tras(base, poner('t2', 1), poner('t1', 5), poner('t1', 2, 3))).informe
    expect(contado).toEqual([
      { que: 'versiculos', cuantas: 3, frase: '3 versículos nuevos, en 2 términos.', terminos: [], lista: ['«lago»: Lucas 1,5, Lucas 3,2', '«lagos»: Lucas 1,1'] },
    ])
    expect({ lineas, comoVolver }).toEqual({ lineas: [], comoVolver: null })
  })

  it('en el que solo cambia cómo aparece el término', () => {
    const enLosDos = tras(base, poner('t1', 2), poner('t2', 2))
    const otraForma = (id: string): Gesto[] => [quitar(id, 2), ponerVersiculo(id, en(2), true)]
    expect(loQueCuenta(enLosDos, tras(enLosDos, ...otraForma('t1')))).toEqual(['Un versículo en el que ha cambiado cómo aparece el término: «lago», en Lucas 1,2: en otra forma.'])
    const [cambiados] = alImportar(enLosDos, tras(enLosDos, ...otraForma('t1'), ...otraForma('t2'))).informe.contado
    expect(cambiados?.frase).toBe('2 versículos en los que ha cambiado cómo aparece el término: tal cual o en otra forma.')
    expect(cambiados?.lista).toEqual(['«lago», en Lucas 1,2: en otra forma', '«lagos», en Lucas 1,2: en otra forma'])
  })

  it('los que se van o llegan con su término no se dicen aparte: lo dice la línea del término', () => {
    const enLosDos = tras(base, poner('t2', 2))
    expect(loQueDice(enLosDos, tras(enLosDos, mandarAPapelera('terminos', 't2')))).toEqual([
      'papelera: El término «lagos» está en la papelera: en la copia estaba borrado. Tenía el versículo Lucas 1,2.',
    ])
    const borrado = tras(enLosDos, mandarAPapelera('terminos', 't2'))
    const devuelto = alImportar(borrado, tras(borrado, restaurar('terminos', 't2'))).informe
    expect(enTexto(devuelto)).toEqual(['vuelve: El término «lagos» ha vuelto a verse: en la copia no estaba borrado.'])
    expect(devuelto.contado).toEqual([])
  })

  it('de un término que se ha unido a otro, se ven en el otro: no se han ido ni son nuevos', () => {
    const enLosDos = tras(base, poner('t2', 2))
    const { informe } = alImportar(enLosDos, tras(enLosDos, unirTerminos('t1', ['t2'])))
    expect(enTexto(informe).map((l) => l.split(':')[0])).toEqual(['sustituida', 'unida'].filter((clase) => enTexto(informe).some((l) => l.startsWith(clase))))
    expect(informe.contado.filter((x) => x.que === 'versiculos')).toEqual([])
  })
})

describe('familias y expresiones', () => {
  it('una familia que ya no está igual: con todas sus palabras, y sin decirlo una vez por cada una', () => {
    const enLosDos = tras(base, unirFamilia('t1', 't2'), unirFamilia('t2', 't3'))
    const { informe } = alImportar(enLosDos, tras(enLosDos, sacarDeFamilia('t3')))
    expect(enTexto(informe)).toEqual(['familias: Los términos «lago», «lagos» y «laguna» ya no están todos en la misma familia.'])
    expect(informe.lineas[0]?.con.map((t) => t.id)).toEqual(['t2', 't3'])
    expect(informe.comoVolver).toBe(DESHACER)
  })

  it('una pareja que se deshace', () => {
    const enLosDos = tras(base, unirFamilia('t1', 't2'))
    expect(loQueDice(enLosDos, tras(enLosDos, sacarDeFamilia('t1')))).toEqual(['familias: Los términos «lago» y «lagos» ya no están en la misma familia.'])
  })

  it('las nuevas, contadas', () => {
    expect(loQueCuenta(base, tras(base, unirFamilia('t1', 't2')))).toEqual(['Una familia nueva o con más palabras: «lago» y «lagos».'])
    const [dos] = alImportar(base, tras(base, unirFamilia('t1', 't2'), unirFamilia('t4', 't5'))).informe.contado
    expect(dos).toMatchObject({ que: 'familias', cuantas: 2, frase: '2 familias nuevas o con más palabras.', lista: ['«lago» y «lagos»', '«agua» y «agua de lago»'] })
  })

  it('una expresión sin una de sus palabras, y otra con más', () => {
    const enLosDos = tras(base, ponerExpresion('t4', 't1'), ponerExpresion('t4', 't5'))
    const { informe } = alImportar(enLosDos, tras(enLosDos, quitarExpresion('t4', 't1')))
    expect(enTexto(informe)).toEqual(['expresiones: La expresión «agua de lago» ya no está enlazada con «lago».'])
    expect(informe.lineas[0]).toMatchObject({ id: 't4', con: [{ id: 't1' }] })
    expect(loQueCuenta(base, enLosDos)).toEqual(['Una expresión enlazada con más palabras: «agua de lago», con «agua» y «lago».'])
  })
})

describe('lo que se va con su término, por su nombre', () => {
  it('sus versículos, su familia y las palabras con las que iba', () => {
    const enLosDos = tras(base, poner('t1', 5), poner('t1', 2), unirFamilia('t1', 't2'), unirFamilia('t2', 't3'), ponerExpresion('t4', 't1'), ponerExpresion('t4', 't5'))
    expect(loQueDice(enLosDos, tras(enLosDos, mandarAPapelera('terminos', 't1')))).toEqual([
      'papelera: El término «lago» y una definición suya están en la papelera: en la copia, el término estaba borrado. Tenía 2 versículos: Lucas 1,2 y Lucas 1,5. Era de la familia de «lagos» y «laguna». Era una de las palabras de «agua de lago».',
    ])
    expect(loQueDice(enLosDos, tras(enLosDos, mandarAPapelera('terminos', 't4')))).toEqual([
      'papelera: El término «agua de lago» está en la papelera: en la copia estaba borrado. Era una expresión enlazada con «agua» y «lago».',
    ])
  })

  it('si la copia que lo reemplaza todo no lo trae, tampoco se callan: si son muchos, todos en la lista', () => {
    const doce = Array.from({ length: 12 }, (_, i) => i + 1)
    const { informe } = alReemplazar(tras(base, crear('terminos', 't6', { nombre: 'río' }), ...doce.map((n) => poner('t6', n))), base)
    expect(enTexto(informe)).toEqual([
      'no-se-ve: El término «río» no está en la copia. Tenía 12 versículos: Lucas 1,1, Lucas 1,2, Lucas 1,3, Lucas 1,4, Lucas 1,5, Lucas 1,6, Lucas 1,7, Lucas 1,8, Lucas 1,9, Lucas 1,10 y 2 más.',
    ])
    expect(informe.lineas[0]?.lista).toEqual(doce.map((n) => `Lucas 1,${n}`))
  })
})

describe('capítulos terminados', () => {
  const seis = [1, 2, 3, 4, 5, 6].map((n) => terminarCapitulo('lucas', n))

  it('si solo llega eso, el informe lo dice: no puede decir que todo sigue igual', () => {
    const { informe } = alImportar(base, tras(base, terminarCapitulo('lucas', 3)))
    expect(informe).toMatchObject({ lineas: [], reabiertos: null, seVeIgual: false, comoVolver: null })
    expect(informe.contado.map((x) => x.frase)).toEqual(['Un capítulo terminado más: Lucas 3.'])
  })

  it('si solo se va eso, también, y dice cómo se vuelve', () => {
    const enLosDos = tras(base, ...seis)
    const { informe } = alImportar(enLosDos, tras(enLosDos, reabrirCapitulo('lucas', 5), reabrirCapitulo('lucas', 2)))
    expect(informe).toMatchObject({ lineas: [], contado: [], seVeIgual: false, comoVolver: DESHACER })
    expect(informe.reabiertos).toEqual({
      frase: '2 capítulos que ya no están terminados: Lucas 2 y Lucas 5.',
      capitulos: [{ libro: 'lucas', capitulo: 2 }, { libro: 'lucas', capitulo: 5 }],
      lista: [],
    })
  })

  it('muchos: diez en la frase, y todos en la lista', () => {
    const todos = Array.from({ length: 24 }, (_, i) => i + 1)
    const enLosDos = tras(base, ...todos.map((n) => terminarCapitulo('lucas', n)))
    const { reabiertos } = alReemplazar(enLosDos, base).informe
    expect(reabiertos?.frase).toBe(
      '24 capítulos que ya no están terminados: Lucas 1, Lucas 2, Lucas 3, Lucas 4, Lucas 5, Lucas 6, Lucas 7, Lucas 8, Lucas 9, Lucas 10 y 14 más.',
    )
    expect(reabiertos?.lista).toEqual(todos.map((n) => `Lucas ${n}`))
  })
})

it('al reemplazar con una copia de la versión 1, que no trae nada de esto, se dice todo lo que se va', () => {
  const conTodo = tras(base, poner('t1', 2), poner('t2', 3), unirFamilia('t1', 't2'), ponerExpresion('t4', 't5'), terminarCapitulo('lucas', 1))
  const { informe } = alReemplazar(conTodo, base)
  expect(enTexto(informe)).toEqual([
    'versiculos: El término «lago» ya no tiene el versículo Lucas 1,2.',
    'versiculos: El término «lagos» ya no tiene el versículo Lucas 1,3.',
    'familias: Los términos «lago» y «lagos» ya no están en la misma familia.',
    'expresiones: La expresión «agua de lago» ya no está enlazada con «agua».',
  ])
  expect(informe.reabiertos?.frase).toBe('Un capítulo que ya no está terminado: Lucas 1.')
  expect(informe).toMatchObject({ comoVolver: DESHACER, seVeIgual: false })
})

describe('lo que se cuenta sin nombrarlo', () => {
  it('las fichas nuevas: los términos, por su nombre', () => {
    const copia = tras(
      base,
      crear('terminos', 't8', { nombre: 'monte' }),
      crear('terminos', 't9', { nombre: 'isla' }),
      crear('autores', 'a9', { nombre: 'Autora Inventada', clase: 'persona', tipos: [] }),
      crear('obras', 'o9', { titulo: 'Libro Inventado', autorId: 'a9' }),
      crear('definiciones', 'd9', { cita: 'Cita nueve.', obraId: 'o9' }, { t9: false }),
    )
    const { contado, seVeIgual } = alImportar(base, copia).informe
    expect(contado.map((x) => x.frase)).toEqual(['2 términos nuevos: «isla» y «monte».', 'Una definición nueva.', 'Un documento nuevo.', 'Un autor nuevo.'])
    expect(contado[0]).toMatchObject({ que: 'terminos', cuantas: 2, lista: [], terminos: [{ tabla: 'terminos', id: 't9', nombre: 'isla', donde: 'viva' }, { id: 't8' }] })
    expect(seVeIgual).toBe(false)
  })

  it('muchos términos nuevos: diez en la frase, para enlazarlos, y todos en la lista', () => {
    const trece = Array.from({ length: 13 }, (_, i) => `palabra ${String.fromCharCode(97 + i)}`)
    const [nuevos] = alImportar(base, tras(base, ...trece.map((nombre, i) => crear('terminos', `n${i}`, { nombre })))).informe.contado
    expect(nuevos?.frase).toMatch(/^13 términos nuevos: «palabra a», «palabra b», .*«palabra j» y 3 más\.$/)
    expect(nuevos?.terminos).toHaveLength(10)
    expect(nuevos?.lista).toEqual(trece)
  })

  it('las que solo tienen algo que no tenían, y las que están también en otro término', () => {
    const copia = tras(base, corregir('definiciones', 'd1', { miNota: 'Una nota.' }), corregir('obras', 'o1', { url: 'https://fuentes.invalid/carta' }))
    expect(loQueCuenta(base, copia)).toEqual(['Un documento y una definición con algún dato que no tenían.'])
    expect(loQueCuenta(base, tras(base, cambiarTerminosDe('d1', { poner: ['t2'], quitar: [] })))).toEqual(['Una definición que ya tenías se ha puesto también en otro término.'])
  })

  it('las de la copia que no han entrado porque lo de aquí era más reciente', () => {
    const copia = tras(base, corregir('definiciones', 'd1', { cita: 'Cita uno, de allí.' }), corregir('terminos', 't1', { nombre: 'Lago' }))
    const aqui = despuesDe(copia, base, corregir('definiciones', 'd1', { cita: 'Cita uno, de aquí.' }), corregir('terminos', 't1', { nombre: 'lago', variantes: ['lagunajo'] }))
    const { lineas, contado, seVeIgual } = alImportar(aqui, copia).informe
    expect({ lineas, seVeIgual }).toEqual({ lineas: [], seVeIgual: true })
    expect(contado.map((x) => x.frase)).toEqual(['Un término y una definición decían otra cosa en la copia: se ha quedado lo de aquí, que era más reciente.'])
  })

  it('si solo ha cambiado algo de la papelera, dice que se ve igual', () => {
    const borrado = tras(base, mandarAPapelera('terminos', 't2'))
    const { informe } = alImportar(borrado, tras(borrado, vaciarPapelera()))
    expect(enTexto(informe)).toEqual(['vaciada: El término «lagos» ya no está en la papelera: en la copia se había vaciado.'])
    expect(informe).toMatchObject({ seVeIgual: true, contado: [] })
  })
})

describe('si son muchas líneas', () => {
  const muchos = Array.from({ length: 22 }, (_, i) => `v${String(i).padStart(2, '0')}`)
  const enLosDos = tras(base, ...muchos.map((id) => crear('terminos', id, { nombre: `palabra ${id}` })), poner('t1', 2))

  it('desde veinte, por clases: de cada una las tres primeras y cuántas son; y la lista entera, aparte', () => {
    const { informe } = alImportar(enLosDos, tras(enLosDos, ...muchos.slice(0, 19).map((id) => mandarAPapelera('terminos', id)), quitar('t1', 2)))
    expect(informe.lineas).toHaveLength(20)
    expect(informe.grupos?.map(({ clase, titulo, cuantas, primeras }) => ({ clase, titulo, cuantas, primeras: primeras.map((l) => l.nombre) }))).toEqual([
      { clase: 'papelera', titulo: 'Está en la papelera', cuantas: 19, primeras: ['palabra v00', 'palabra v01', 'palabra v02'] },
      { clase: 'versiculos', titulo: 'Versículos que ya no están', cuantas: 1, primeras: ['lago'] },
    ])
  })

  it('con diecinueve, todas seguidas', () => {
    const { informe } = alImportar(enLosDos, tras(enLosDos, ...muchos.slice(0, 19).map((id) => mandarAPapelera('terminos', id))))
    expect(informe.lineas).toHaveLength(19)
    expect(informe.grupos).toBeNull()
  })
})
