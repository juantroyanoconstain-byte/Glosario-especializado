/** Lo que se dice antes de «Reemplazar» y de «Restaurar»: cuánto de lo que hoy se ve dejaría de verse. Datos inventados. */
import { describe, expect, it } from 'vitest'
import { loQueSeQuitaria } from '../../src/datos/informe-quitar'
import { crudoVacio } from '../../src/datos/nucleo/crudo'
import { mandarAPapelera, ponerExpresion, ponerVersiculo, quitarExpresion, sacarDeFamilia, terminarCapitulo, unirFamilia, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { unirTerminos } from '../../src/datos/nucleo/unir'
import { corregir, crear, foto, tras } from './ayudas-informe'
import { autor, crudoCon, definicion, edicion, enlace, obra, termino } from './nucleo/ayudas'

const base = crudoCon({
  terminos: [termino('t1', { nombre: 'lago' }), termino('t2', { nombre: 'lagos' }), termino('t3', { nombre: 'agua de lago' }), termino('t4', { nombre: 'agua' })],
  autores: [autor('a1', { nombre: 'Autor Ficticio' })],
  obras: [obra('o1', { titulo: 'Carta Inventada', autorId: 'a1' })],
  ediciones: [edicion('e1', 'o1', { titulo: 'Edición Inventada' })],
  definiciones: [definicion('d1', { cita: 'Cita uno.', obraId: 'o1' }), definicion('d2', { cita: 'Cita dos.' })],
  enlaces: [enlace('d1', 't1'), enlace('d2', 't2')],
})
const en = (versiculo: number) => ({ libro: 'lucas', capitulo: 1, versiculo: String(versiculo) })
const conApuntes = tras(
  base,
  ponerVersiculo('t1', en(1), false),
  ponerVersiculo('t1', en(2), true),
  ponerVersiculo('t2', en(2), false),
  unirFamilia('t1', 't2'),
  ponerExpresion('t3', 't1'),
  ponerExpresion('t3', 't4'),
  terminarCapitulo('lucas', 1),
  terminarCapitulo('lucas', 2),
)

const seQuita = (hoy: Crudo, trae: Crudo, deDonde: 'copia' | 'instantanea' = 'copia') => loQueSeQuitaria(foto(hoy).calculo, foto(trae).calculo, deDonde)
const frase = (hoy: Crudo, trae: Crudo): string | undefined => seQuita(hoy, trae)?.frase

describe('lo que se quitaría', () => {
  it('nada, si todo lo que se ve se seguiría viendo: aunque cambie, o llegue más', () => {
    expect(seQuita(conApuntes, conApuntes)).toBeNull()
    expect(seQuita(base, conApuntes)).toBeNull()
    expect(seQuita(base, tras(base, corregir('definiciones', 'd1', { cita: 'Cita uno, corregida.' }), crear('terminos', 't9', { nombre: 'isla' })))).toBeNull()
  })

  it('una copia de la versión 1 no trae versículos, familias, expresiones ni capítulos terminados', () => {
    expect(seQuita(conApuntes, base)).toEqual({
      cuantas: { versiculos: 3, familias: 1, expresiones: 1, capitulos: 2 },
      frase: 'Se quitarán de este aparato 3 versículos, una familia de palabras, una expresión enlazada con sus palabras y 2 capítulos terminados que esa copia no tiene.',
    })
  })

  it('todo, si no trae nada', () => {
    expect(seQuita(conApuntes, crudoVacio())).toEqual({
      cuantas: { terminos: 4, definiciones: 2, obras: 1, ediciones: 1, autores: 1, versiculos: 3, familias: 1, expresiones: 1, capitulos: 2 },
      frase:
        'Se quitarán de este aparato 4 términos, 2 definiciones, un documento, una edición, un autor, 3 versículos, una familia de palabras, una expresión enlazada con sus palabras y 2 capítulos terminados que esa copia no tiene.',
    })
  })

  it('una sola cosa; y de una instantánea', () => {
    const masTarde = tras(base, crear('terminos', 't9', { nombre: 'isla' }))
    expect(frase(masTarde, base)).toBe('Se quitará de este aparato un término que esa copia no tiene.')
    expect(seQuita(masTarde, base, 'instantanea')?.frase).toBe('Se quitará de este aparato un término que esa instantánea no tiene.')
  })

  it('lo que se va con su término también se cuenta; y si está en la papelera de la copia, o unido a otro, se dice', () => {
    const borrado = tras(conApuntes, mandarAPapelera('terminos', 't1'))
    expect(seQuita(conApuntes, borrado)).toEqual({
      cuantas: { terminos: 1, definiciones: 1, versiculos: 2, familias: 1, expresiones: 1 },
      frase:
        'Se quitarán de este aparato un término, una definición, 2 versículos, una familia de palabras y una expresión enlazada con sus palabras que esa copia tiene en la papelera.',
    })
    // Vaciarla es no tenerlo.
    expect(frase(conApuntes, tras(borrado, vaciarPapelera()))).toMatch(/ que esa copia no tiene\.$/)
    // Con algo más que tampoco tiene.
    const masTarde = tras(conApuntes, terminarCapitulo('lucas', 3))
    expect(frase(masTarde, borrado)).toMatch(/ y un capítulo terminado que esa copia no tiene o tiene en la papelera\.$/)
  })

  it('un término que allí está unido a otro: lo suyo se vería en el otro, y no se cuenta', () => {
    // Los dos tienen Lucas 1,2 y son de la misma familia: al ser uno, no se ha quitado nada de eso.
    expect(seQuita(conApuntes, tras(conApuntes, unirTerminos('t1', ['t2'])))).toEqual({
      cuantas: { terminos: 1 },
      frase: 'Se quitará de este aparato un término que esa copia tiene unido a otro.',
    })
  })

  it('unidos en los dos sitios, pero al revés: lo que se ve en uno se vería en el otro', () => {
    const conAgua = tras(conApuntes, unirFamilia('t1', 't4'))
    const [aqui, alli] = [tras(conAgua, unirTerminos('t1', ['t2'])), tras(conAgua, unirTerminos('t2', ['t1']))]
    expect(seQuita(aqui, alli)).toEqual({ cuantas: { terminos: 1 }, frase: 'Se quitará de este aparato un término que esa copia tiene unido a otro.' })
  })

  it('una familia que solo pierde una palabra sigue siendo una familia; y una expresión pierde el enlace con una', () => {
    const deTres = tras(conApuntes, unirFamilia('t2', 't4'))
    expect(frase(deTres, tras(deTres, mandarAPapelera('terminos', 't4')))).toBe(
      'Se quitarán de este aparato un término y una expresión enlazada con sus palabras que esa copia tiene en la papelera.',
    )
    expect(frase(deTres, tras(deTres, sacarDeFamilia('t4')))).toBe('Se quitará de este aparato una familia de palabras que esa copia no tiene.')
    expect(frase(deTres, tras(deTres, quitarExpresion('t3', 't4')))).toBe('Se quitará de este aparato una expresión enlazada con sus palabras que esa copia no tiene.')
  })
})
