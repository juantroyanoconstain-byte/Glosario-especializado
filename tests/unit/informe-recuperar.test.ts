/**
 * Lo que se le dice al dueño al pulsar «Recuperar» en una línea del informe, antes de hacerlo: sale de ensayar el gesto, no de una cuenta aparte.
 * Historias cortas de dos aparatos, con datos inventados. Lo que tiene que cumplir siempre lo mira de paso informe-vuelve-comprobado.ts.
 */
import { describe, expect, it } from 'vitest'
import type { Id } from '../../src/dominio/tipos'
import { loQueVolveria } from '../../src/datos/informe-recuperar'
import { mandarAPapelera, ponerVersiculo, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { unirAutores, unirObras, unirTerminos } from '../../src/datos/nucleo/unir'
import { alImportar, corregir, crear, despuesDe, planDe, tras } from './ayudas-informe'
import { loQueVolveriaDiceMal } from './informe-vuelve-comprobado'
import { autor, crudoCon, definicion, edicion, enlace, obra, termino } from './nucleo/ayudas'

/** «lago» tiene dos definiciones y «isla», una; las tres de «Carta Inventada», y sin enlace, ni propio ni del documento. */
const deLaCarta = { obraId: 'o1', localizacion: 'n. 3', fechaConsulta: '2026-12-01' }
const base = crudoCon({
  terminos: [termino('t1', { nombre: 'lago' }), termino('t2', { nombre: 'isla' })],
  autores: [autor('a1', { nombre: 'Autor Ficticio' }), autor('a2', { nombre: 'Autor Segundo' })],
  obras: [obra('o1', { titulo: 'Carta Inventada', autorId: 'a1', tipoDocumento: 'Carta', fecha: { precision: 'anio', anio: 1901 } }), obra('o2', { titulo: 'Libro Inventado' })],
  ediciones: [edicion('e1', 'o1', { titulo: 'Edición Inventada' })],
  definiciones: [definicion('d1', { ...deLaCarta, cita: 'Cita uno.' }), definicion('d2', { ...deLaCarta, cita: 'Cita dos.' }), definicion('d3', { ...deLaCarta, cita: 'Cita tres.' })],
  enlaces: [enlace('d1', 't1'), enlace('d2', 't1'), enlace('d3', 't2')],
})
const borrar = mandarAPapelera
const VACIAR = vaciarPapelera()
const ENLACE = 'https://fuentes.invalid/carta'

/** Lo que se le dice al pulsar «Recuperar» en la línea de esa ficha, después de importar esa copia. */
function alRecuperar(aqui: Crudo, copia: Crudo, id: Id): readonly string[] {
  const { informe, antes, despues: ahora } = alImportar(aqui, copia)
  const linea = informe.lineas.find((l) => l.id === id && l.recuperar)
  if (!linea?.recuperar) return expect.unreachable('no hay línea que recuperar')
  const plan = planDe(ahora, linea.recuperar)
  const vuelve = loQueVolveria(plan, linea, antes)
  expect(loQueVolveriaDiceMal(vuelve, linea, { ahora, despues: plan.despues, deAntes: antes })).toEqual([])
  return vuelve.frases
}

describe('qué vuelve', () => {
  it('un término, con sus definiciones; un documento, con sus ediciones', () => {
    expect(alRecuperar(base, tras(base, borrar('terminos', 't1')), 't1')).toEqual(['El término «lago» y 2 definiciones suyas volverán a verse.'])
    expect(alRecuperar(base, tras(base, borrar('terminos', 't1'), VACIAR), 't1')).toEqual(['El término «lago» y 2 definiciones suyas volverán a verse.'])
    const sinUsarlo = tras(base, crear('obras', 'o3', { titulo: 'Tercero Inventado' }), crear('ediciones', 'e3', { obraId: 'o3', titulo: 'Su edición' }))
    expect(alRecuperar(sinUsarlo, tras(sinUsarlo, borrar('obras', 'o3')), 'o3')).toEqual(['El documento «Tercero Inventado» y una edición suya volverán a verse.'])
  })

  it('una definición sin ningún término a la vista: vuelve con el suyo, y dice por qué', () => {
    const aqui = tras(base, crear('definiciones', 'd4', { cita: 'Cita cuatro.' }, { t2: false }))
    const [primera, segunda, aviso] = alRecuperar(aqui, tras(aqui, borrar('definiciones', 'd4'), borrar('terminos', 't2'), VACIAR), 'd4')
    expect([primera, segunda]).toEqual(['La definición «Cita cuatro.» volverá a verse.', 'También volverá a verse el término «isla».'])
    expect(aviso).toMatch(/^El término «isla» se vació de la papelera, pero se sigue viendo porque lo usa una definición\./)
  })

  it('un término que se seguía viendo porque algo lo usa: se queda, y vuelve lo suyo', () => {
    const copia = tras(base, borrar('terminos', 't1'))
    const usado = ponerVersiculo('t1', { libro: 'lucas', capitulo: 1, versiculo: '2' }, false)
    expect(alRecuperar(despuesDe(copia, base, usado), copia, 't1')).toEqual(['El término «lago» ya no estará en la papelera, y volverán a verse 2 definiciones suyas.'])
    const vaciada = tras(copia, VACIAR)
    expect(alRecuperar(despuesDe(vaciada, base, usado), vaciada, 't1')).toEqual(['El término «lago» se conservará aunque nada lo use, y volverán a verse 2 definiciones suyas.'])
  })

  it('un término unido a otro: lo suyo se verá otra vez en él', () => {
    expect(alRecuperar(base, tras(base, unirTerminos('t2', ['t1'])), 't1')).toEqual([
      'El término «lago» volverá a verse.',
      '2 definiciones suyas se verán otra vez en «lago», y ya no en «isla».',
    ])
  })

  it('un documento o un autor unidos a otro: lo suyo se queda en el otro', () => {
    expect(alRecuperar(base, tras(base, unirObras('o2', ['o1'])), 'o1')).toEqual([
      'El documento «Carta Inventada» volverá a verse.',
      'No vuelven con él 3 definiciones y una edición, que ahora son de «Libro Inventado».',
    ])
    expect(alRecuperar(base, tras(base, unirAutores('a2', ['a1'])), 'a1')).toEqual([
      'El autor «Autor Ficticio» volverá a verse.',
      'No vuelve con él un documento, que ahora es de «Autor Segundo».',
    ])
  })

  it('si mientras tanto ha cambiado de nombre por lo que traía la copia, con cuál vuelve', () => {
    const copia = tras(base, corregir('terminos', 't1', { nombre: 'laguna' }), corregir('definiciones', 'd3', { cita: 'Cita tres, corregida.' }), borrar('terminos', 't1'), borrar('definiciones', 'd3'), VACIAR)
    expect(alRecuperar(base, copia, 't1')).toEqual(['El término «lago» y 2 definiciones suyas volverán a verse.', 'Volverá con el nombre «laguna», que es el que tiene ahora.'])
    expect(alRecuperar(base, copia, 'd3')).toEqual(['La definición «Cita tres.» volverá a verse.', 'Volverá con la cita «Cita tres, corregida.», que es la que tiene ahora.'])
  })
})

describe('si no vuelve como se fue', () => {
  it('con el enlace de su documento, que lo tiene desde entonces', () => {
    const copia = tras(base, borrar('terminos', 't1'), borrar('definiciones', 'd3'), corregir('obras', 'o1', { url: ENLACE }))
    expect(alRecuperar(base, copia, 'd3')).toEqual(['La definición «Cita tres.» volverá a verse.', 'Se verá con el enlace de su documento, que antes no enseñaba.'])
    expect(alRecuperar(base, copia, 't1')).toEqual([
      'El término «lago» y 2 definiciones suyas volverán a verse.',
      '2 definiciones suyas se verán con el enlace de su documento, que antes no enseñaban.',
    ])
  })

  it('con el de su edición, o con otro suyo', () => {
    const conEdicion = tras(base, corregir('definiciones', 'd3', { edicionId: 'e1' }))
    const copia = tras(conEdicion, corregir('definiciones', 'd1', { url: ENLACE }), borrar('definiciones', 'd3'), borrar('definiciones', 'd1'), corregir('ediciones', 'e1', { url: 'https://fuentes.invalid/edicion' }))
    expect(alRecuperar(conEdicion, copia, 'd3')).toEqual(['La definición «Cita tres.» volverá a verse.', 'Se verá con el enlace de su edición, que antes no enseñaba.'])
    expect(alRecuperar(conEdicion, copia, 'd1')).toEqual(['La definición «Cita uno.» volverá a verse.', 'Se verá con otro enlace, que antes no enseñaba.'])
  })

  it('si se fue enseñando ese mismo enlace, o vuelve sin ninguno, no hay nada que decir', () => {
    const conEnlace = tras(base, corregir('obras', 'o1', { url: ENLACE }))
    expect(alRecuperar(conEnlace, tras(conEnlace, borrar('definiciones', 'd3')), 'd3')).toEqual(['La definición «Cita tres.» volverá a verse.'])
    expect(alRecuperar(conEnlace, tras(conEnlace, borrar('definiciones', 'd3'), corregir('obras', 'o1', { url: '' })), 'd3')).toContain('La definición «Cita tres.» volverá a verse.')
  })

  it('a Borradores, si estaba documentada y ya no lo estaría, con lo que le falta', () => {
    const conEnlace = tras(base, corregir('obras', 'o1', { url: ENLACE }))
    const copia = tras(conEnlace, borrar('terminos', 't1'), borrar('definiciones', 'd3'), corregir('obras', 'o1', { autorId: null }))
    expect(alRecuperar(conEnlace, copia, 'd3')).toEqual(['La definición «Cita tres.» volverá a verse.', 'Volverá a Borradores. Falta el autor (persona u organización).'])
    expect(alRecuperar(conEnlace, copia, 't1')).toEqual([
      'El término «lago» y 2 definiciones suyas volverán a verse.',
      '2 definiciones suyas volverán a Borradores. Falta el autor (persona u organización).',
    ])
  })
})
