/**
 * Buscar en los datos de la versión 2: todos los términos, definiciones que están en varios, lo que se ve porque está en uso, y el índice
 * puesto al día con cada cambio (src/ui/busqueda.ts). Todo es inventado.
 */
import MiniSearch from 'minisearch'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { alReves, autor, borrada, crudoCon, definicion, enlace, obra, termino } from './nucleo/ayudas'
import { Aparato, definicionVacia, obraFicticia } from './ayudas'
import { con, conCrudo, documentada, ids, nombres } from './ayudas-consultas'
import { cambiarTerminosDe, mandarAPapelera, ponerVersiculo, restaurar, unirFamilia } from '../../src/datos/nucleo/gestos'
import { unirAutores, unirTerminos } from '../../src/datos/nucleo/unir'
import type { EntradaDefinicion } from '../../src/datos/guardar-en'
import { buscar } from '../../src/ui/busqueda'
import { datosDe } from '../../src/ui/consultas'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('qué se encuentra', () => {
  it('todos los términos, y el dato de cada uno dice cuáles están sin definir', () => {
    const datos = con({
      terminos: [termino('t1', { nombre: 'lago' }), termino('t2', { nombre: 'lagos' }), termino('t3', { nombre: 'laguna' }), termino('t4', { nombre: 'charca', variantes: ['lagunilla'] })],
      definiciones: [documentada('d'), definicion('b')],
      enlaces: [enlace('d', 't1'), enlace('b', 't2')],
    })
    const r = buscar(datos, 'lag')
    expect(r.terminos.elementos.map((t) => [t.nombre, datosDe(t.id, datos).definiciones]).sort()).toEqual([
      ['charca', 'sin definir'],
      ['lago', '1 definición'],
      ['lagos', 'solo borradores'],
      ['laguna', 'sin definir'],
    ])
    expect(r.terminos.total).toBe(4)
  })

  it('una definición, por el nombre o las variantes de cualquiera de sus términos; y sale una sola vez', () => {
    const datos = con({
      terminos: [termino('t1', { nombre: 'lago', variantes: ['lacus'] }), termino('t2', { nombre: 'charca' }), termino('t3', { nombre: 'río' })],
      definiciones: [documentada('d'), definicion('b')],
      enlaces: [enlace('d', 't1'), enlace('d', 't2'), enlace('b', 't2'), enlace('b', 't1'), enlace('d', 't3', { borradoEn: 20, actualizadoEn: 20 })],
    })
    for (const consulta of ['lago', 'lacus', 'charca', 'lago charca']) {
      const r = buscar(datos, consulta)
      expect([ids(r.definiciones.elementos), r.definiciones.total], consulta).toEqual([['d'], 1])
      expect([ids(r.borradores.elementos), r.borradores.total], consulta).toEqual([['b'], 1])
      expect(r.total, consulta).toBe(r.terminos.total + 2)
    }
    expect([...(buscar(datos, 'charca').palabras.get('d') ?? [])]).toEqual(['charca'])
    // Del término al que ya no está puesta, no.
    expect(buscar(datos, 'río').definiciones.total).toBe(0)
  })

  it('lo que está en la papelera, no; lo que está en la papelera pero en uso, como lo demás que se ve', () => {
    const datos = con({
      terminos: [borrada(termino('t1', { nombre: 'lago' }), 20), borrada(termino('t2', { nombre: 'laguna' }), 20)],
      autores: [borrada(autor('a', { nombre: 'Autor Lago' }), 20), borrada(autor('b', { nombre: 'Autora Laguna' }), 20)],
      definiciones: [documentada('d'), borrada(documentada('e', { cita: 'Una laguna inventada.' }), 20)],
      enlaces: [enlace('d', 't1', { actualizadoEn: 30 }), enlace('e', 't1')],
    })
    const r = buscar(datos, 'lag')
    expect([nombres(r.terminos.elementos), ids(r.autores.elementos), ids(r.definiciones.elementos)]).toEqual([['lago'], ['a'], ['d']])
    expect(buscar(datos, 'laguna').total).toBe(0)
  })

  it('entre los que empatan manda el orden en que se enseñarían en una lista, da igual cuál llegara antes', () => {
    const crudo = crudoCon({
      autores: ['b', 'a', 'c'].map((id) => autor(id, { nombre: `Ficticio Lago ${id.toUpperCase()}` })),
      terminos: [termino('t1', { nombre: 'lago seco' }), termino('t2', { nombre: 'lago hondo' }), termino('t3', { nombre: 'Lago azul' })],
      definiciones: ['d1', 'd2', 'd3'].map((id) => definicion(id, { cita: 'Una barca inventada.' })),
      enlaces: [enlace('d1', 't1'), enlace('d2', 't3'), enlace('d3', 't2')],
    })
    for (const datos of [conCrudo(crudo), conCrudo(alReves(crudo))]) {
      const r = buscar(datos, 'lago')
      expect(nombres(r.terminos.elementos)).toEqual(['Lago azul', 'lago hondo', 'lago seco'])
      expect(ids(r.autores.elementos)).toEqual(['a', 'b', 'c'])
      expect(ids(buscar(datos, 'barca').borradores.elementos)).toEqual(['d2', 'd3', 'd1'])
    }
  })
})

describe('el índice, al día con cada cambio', () => {
  /** «lago» y «laguna», con una definición en común, y otra a medias en «laguna». */
  const aparato = () =>
    new Aparato(
      crudoCon({
        autores: [autor('a', { nombre: 'Autora Orilla' }), autor('b', { nombre: 'Autor Ribera' })],
        obras: [obra('o', { titulo: 'Tratado de Barcas Inventadas', autorId: 'a', fecha: { precision: 'anio', anio: 1900 }, url: 'https://ejemplo.invalid/o' })],
        terminos: [termino('t1', { nombre: 'lago' }), termino('t2', { nombre: 'laguna', variantes: ['lacuna'] }), termino('t3', { nombre: 'charca' })],
        definiciones: [documentada('d1', { cita: 'Agua inventada.' }), documentada('d2', { cita: 'Otra agua inventada.' }), definicion('d3', { cita: 'Agua a medias.' })],
        enlaces: [enlace('d1', 't1'), enlace('d1', 't2'), enlace('d2', 't1'), enlace('d3', 't2')],
      }),
    )
  const aMedias = (cambios: Partial<EntradaDefinicion>): EntradaDefinicion => ({ ...definicionVacia('t2'), cita: 'Agua a medias.', ...cambios })
  const unTermino = (nombre: string, ...variantes: string[]) => ({ nombre, variantes })

  const CAMBIOS: [que: string, hacer: (a: Aparato) => void][] = [
    ['cambiar el nombre de un término', (a) => a.guardar('terminos', 't1', unTermino('mar'))],
    ['ponerle una variante', (a) => a.guardar('terminos', 't1', unTermino('mar', 'piélago'))],
    ['cambiar el nombre de una autora', (a) => a.guardar('autores', 'a', { nombre: 'Autora Playa', clase: 'persona', tipos: [], notaFechas: '' })],
    ['cambiar el título de un documento', (a) => a.guardar('obras', 'o', obraFicticia('a', { titulo: 'Tratado de Remos Inventados' }))],
    ['poner una definición en otro término', (a) => a.hacer(cambiarTerminosDe('d1', { poner: ['t3'], quitar: [] }))],
    ['quitarla de uno', (a) => a.hacer(cambiarTerminosDe('d1', { poner: [], quitar: ['t2'] }))],
    ['mandar una a la papelera', (a) => a.hacer(mandarAPapelera('definiciones', 'd2'))],
    ['restaurarla', (a) => a.hacer(restaurar('definiciones', 'd2'))],
    ['documentar la que estaba a medias', (a) => a.guardar('definiciones', 'd3', aMedias({ obraId: 'o', localizacion: 'cap. 2', fechaConsulta: '2026-01-01' }))],
    ['cambiar su cita', (a) => a.guardar('definiciones', 'd3', aMedias({ cita: 'Orilla inventada.' }))],
    ['unir dos términos', (a) => a.hacer(unirTerminos('t3', ['t2']))],
    ['unir dos autores', (a) => a.hacer(unirAutores('b', ['a']))],
    ['mandar un término a la papelera, con lo suyo', (a) => a.hacer(mandarAPapelera('terminos', 't1'))],
    ['crear un término', (a) => a.guardar('terminos', null, unTermino('orilla'))],
  ]
  const CONSULTAS = ['a', 'agua', 'lago', 'laguna', 'lacuna', 'mar', 'pielago', 'charca', 'orilla', 'playa', 'ribera', 'barcas', 'remos', 'inventada agua']

  it('encuentra lo mismo que recién hecho', () => {
    const a = aparato()
    buscar(a, 'agua')
    const antes = CONSULTAS.map((c) => buscar(a, c))
    for (const [que, hacer] of CAMBIOS) {
      hacer(a)
      const deNuevo = { foto: a.foto }
      for (const consulta of CONSULTAS) expect(buscar(a, consulta), `${que}: «${consulta}»`).toEqual(buscar(deNuevo, consulta))
    }
    // Los cambios se notan: no se está comparando siempre lo mismo.
    expect(CONSULTAS.map((c) => buscar(a, c))).not.toEqual(antes)
    expect(nombres(buscar(a, 'pielago').terminos.elementos)).toEqual([])
    expect(nombres(buscar(a, 'lacuna').terminos.elementos)).toEqual(['charca'])
  })

  it('solo se indexa otra vez lo que cambia de palabras: ni una nota, ni un versículo, ni una familia tocan nada', () => {
    const a = aparato()
    buscar(a, 'agua')
    const poner = vi.spyOn(MiniSearch.prototype, 'add')
    const cuantos = (hacer: () => void) => {
      poner.mockClear()
      hacer()
      buscar(a, 'agua')
      return poner.mock.calls.length
    }
    expect(cuantos(() => a.guardar('definiciones', 'd3', aMedias({ miNota: 'Una nota inventada.' })))).toBe(0)
    expect(cuantos(() => a.hacer(ponerVersiculo('t1', { libro: 'lucas', capitulo: 1, versiculo: '2' }, false)))).toBe(0)
    expect(cuantos(() => a.hacer(unirFamilia('t1', 't2')))).toBe(0)
    expect(cuantos(() => a.guardar('definiciones', 'd3', aMedias({ cita: 'Orilla inventada.' })))).toBe(1)
    // El término y sus dos definiciones.
    expect(cuantos(() => a.guardar('terminos', 't1', unTermino('mar')))).toBe(3)
  })
})
