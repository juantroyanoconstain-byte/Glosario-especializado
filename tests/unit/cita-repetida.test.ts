/** Si una cita ya está guardada, y dónde. Con las consultas de verdad del núcleo; las citas son frases inventadas. */
import { describe, expect, it } from 'vitest'
import { claveDeCita, crearCitasRepetidas, type CitaGuardada } from '../../src/dominio/cita-repetida'
import { limpiarTexto } from '../../src/dominio/limpiar-texto'
import { crearConsultas } from '../../src/datos/nucleo/consultas'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { borrada, crudoCon, definicion, enlace, familia, obra, termino } from './nucleo/ayudas'
import { ver } from './nucleo/ayudas-vista'
import { crearAzar } from './nucleo/banco/azar'

describe('la clave de una cita', () => {
  const BASE = '«El lago de prueba —decía— tiene 12 orillas […] y ningún pez».'

  it('no mira espacios, saltos, comillas, guiones, puntos suspensivos, mayúsculas ni lo que no se ve', () => {
    const iguales = [
      'El lago de prueba —decía— tiene 12 orillas [...] y ningún pez.',
      '“El lago de prueba –decía– tiene 12 orillas […] y ningún pez”',
      '"El  lago\nde prueba - decía - tiene\u00a012 orillas... y\r\n\r\nningún pez"',
      '\ufeffEL LAGO DE PRUE\u00adBA, —DECÍA— TIENE 12 ORILLAS… Y NIN\u200bGÚN PEZ',
      'El lago de prue-\nba (decía) tiene 12 orillas y ningún pez',
      'El lago de prueba decía tiene 12 orillas y ningu\u0301n pez',
    ]
    for (const igual of iguales) expect(claveDeCita(igual), igual).toBe(claveDeCita(BASE))
    expect(claveDeCita('La conﬁanza ﬂota²')).toBe(claveDeCita('la confianza flota2'))
  })

  it('sí mira las palabras, los números y las tildes', () => {
    const distintas = [
      BASE.replace('lago', 'lagos'), BASE.replace('prueba', 'pruebas'), BASE.replace('12', '13'), BASE.replace('12', '1 2'), BASE.replace('ningún', 'ningun'),
      BASE.replace('decía', 'decia'), BASE.replace('El lago', 'Lago el'), BASE.replace(' y ningún pez', ''), `${BASE} Fin`, BASE.replace('orillas', 'orillas 3'),
    ]
    expect(new Set([BASE, ...distintas].map(claveDeCita)).size).toBe(distintas.length + 1)
    expect(claveDeCita('1.º, 2 y 34')).not.toBe(claveDeCita('1.º, 23 y 4'))
    expect(claveDeCita('año')).not.toBe(claveDeCita('ano'))
  })

  it('no mira los números que pueden ser de una nota al pie: una se pudo guardar con ellos y la otra, no', () => {
    const CITA = 'La canción del lago tiene 12 versos, y así acaba.'
    const conNotas = [
      'La canción1 del lago tiene 12 versos2, y así3 acaba.4',
      'La canción¹ del lago tiene 12 versos,² y así acaba³.',
      'La canción [1] del lago tiene 12 versos[2], y así acaba.',
      // El de un versículo que se quedó pegado a su primera palabra.
      '7La canción del lago tiene 12 versos, y así acaba.',
    ]
    for (const conNota of conNotas.flatMap((c) => [c, c.normalize('NFD'), limpiarTexto(c).limpio])) expect(claveDeCita(conNota), conNota).toBe(claveDeCita(CITA))
    // Los demás cuentan: van sueltos, tras una abreviatura, o son de una cita o una medida.
    const numeros = ['tiene 1 pez', 'tiene 2 peces', 'cap.1', 'cap.2', 'versículo1,2', 'versículo1,3', '4 m²', '4 m³']
    expect(new Set(numeros.map((n) => claveDeCita(`El lago, ${n}`))).size).toBe(numeros.length)
    expect(claveDeCita('entre 1[7]2 y 3')).toBe(claveDeCita('entre 1 2 y 3'))
  })

  it('sin palabras ni números no hay nada que comparar', () => {
    for (const nada of ['', '  \n', '[…]', '«»', '\u200b']) expect(claveDeCita(nada)).toBe('')
  })
})

/** El buscador, preparado como lo hará una pantalla: con las definiciones que se ven vivas. */
function preparar(crudo: Crudo) {
  const calculo = ver(crudo)
  const { terminos, obras, definiciones } = calculo.visto
  const vivas = [...definiciones.values()].filter((d) => d.borradoEn === null)
  return crearCitasRepetidas(vivas, crearConsultas(calculo), {
    termino: (id) => terminos.get(id)?.nombre,
    obra: (id) => obras.get(id)?.titulo,
  })
}

describe('dónde está ya una cita', () => {
  const T = [termino('t1', { nombre: 'testigo' }), termino('t2', { nombre: 'testigos' }), termino('t3', { nombre: 'testiga' }), termino('t9', { nombre: 'lago' }), termino('t8', { nombre: 'isla' })]
  const O = [obra('o1', { titulo: 'Obra Ficticia' }), obra('o2', { titulo: 'Carta Inventada' })]
  const CITA = 'Quien prueba el agua del lago ficticio, vuelve.'
  const guardada = (id: string, cambios: Partial<CitaGuardada> = {}) => definicion(id, { cita: CITA, obraId: 'o1', ...cambios })
  const conFamilia = { terminos: T, obras: O, familias: [familia('t1', 't2'), familia('t2', 't3')] }

  it('en ese mismo término', () => {
    const buscar = preparar(crudoCon({ ...conFamilia, definiciones: [guardada('d1')], enlaces: [enlace('d1', 't1')] }))
    expect(buscar('«quien prueba el agua\ndel lago ficticio, vuelve»', { terminoId: 't1', obraId: 'o1' })).toEqual([
      { definicionId: 'd1', donde: 'aqui', terminos: ['t1'], mismoDocumento: true, frase: 'Esta cita ya está en «testigo».' },
    ])
    expect(buscar('Quien prueba el agua del lago inventado, vuelve.', { terminoId: 't1' })).toEqual([])
  })

  it('si está en ese término, los demás en los que está no se dicen', () => {
    const buscar = preparar(crudoCon({ ...conFamilia, definiciones: [guardada('d1')], enlaces: [enlace('d1', 't9'), enlace('d1', 't2'), enlace('d1', 't1')] }))
    expect(buscar(CITA, { terminoId: 't1', obraId: 'o1' })).toMatchObject([{ donde: 'aqui', terminos: ['t1'], frase: 'Esta cita ya está en «testigo».' }])
  })

  it('en otro de su familia: se dice en cuál, para enlazarla en vez de repetirla', () => {
    const buscar = preparar(crudoCon({ ...conFamilia, definiciones: [guardada('d1')], enlaces: [enlace('d1', 't3'), enlace('d1', 't2'), enlace('d1', 't9')] }))
    expect(buscar(CITA, { terminoId: 't1' })).toEqual([
      { definicionId: 'd1', donde: 'familia', terminos: ['t3', 't2'], mismoDocumento: null, frase: 'Esta cita ya está en «testiga» y «testigos», de su familia. Es de «Obra Ficticia».' },
    ])
  })

  it('en otro término cualquiera, también cuando el que se escribe aún no existe', () => {
    const buscar = preparar(crudoCon({ ...conFamilia, definiciones: [guardada('d1')], enlaces: [enlace('d1', 't9'), enlace('d1', 't8')] }))
    const [enT1, enNinguno] = ['t1', null].map((terminoId) => buscar(CITA, { terminoId }))
    expect(enT1).toMatchObject([{ donde: 'otro', terminos: ['t8', 't9'], frase: 'Esta cita ya está en «isla» y «lago». Es de «Obra Ficticia».' }])
    expect(enNinguno).toEqual(enT1)
    expect(preparar(crudoCon({ ...conFamilia, definiciones: [guardada('d1')], enlaces: [enlace('d1', 't2')] }))(CITA, { terminoId: null })).toMatchObject([{ donde: 'otro' }])
  })

  it('el mismo texto en otro documento no es la misma definición, y se dice', () => {
    const datos = { ...conFamilia, definiciones: [guardada('d1', { obraId: 'o2' }), guardada('d2', { obraId: null }), guardada('d3', { obraId: 'o-que-ya-no-esta' })] }
    const buscar = preparar(crudoCon({ ...datos, enlaces: [enlace('d1', 't1'), enlace('d2', 't2'), enlace('d3', 't9')] }))
    const de = (obraId: string | null) => buscar(CITA, { terminoId: 't1', obraId }).map(({ definicionId, mismoDocumento, frase }) => [definicionId, mismoDocumento, frase])
    expect(de('o1')).toEqual([
      ['d1', false, 'El mismo texto está en «testigo», pero es de otro documento: «Carta Inventada».'],
      ['d2', null, 'Esta cita ya está en «testigos», de su familia.'],
      ['d3', null, 'Esta cita ya está en «lago».'],
    ])
    // Si aún no se ha puesto el documento, no se sabe: se dice de cuál es la otra.
    expect(de(null)[0]).toEqual(['d1', null, 'Esta cita ya está en «testigo». Es de «Carta Inventada».'])
    expect(de('o2')[0]).toEqual(['d1', true, 'Esta cita ya está en «testigo».'])
  })

  it('primero las de ese término, después las de su familia y luego las demás; y en cada grupo, las del mismo documento', () => {
    const ids = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']
    const obras: Record<string, string | null> = { d1: 'o1', d2: 'o2', d3: 'o1', d4: null, d5: 'o1', d6: 'o2' }
    const enTerminos: Record<string, string> = { d1: 't9', d2: 't1', d3: 't2', d4: 't1', d5: 't1', d6: 't8' }
    const buscar = preparar(crudoCon({ ...conFamilia, definiciones: ids.map((id) => guardada(id, { obraId: obras[id] })), enlaces: ids.map((id) => enlace(id, enTerminos[id]!)) }))
    expect(buscar(CITA, { terminoId: 't1', obraId: 'o1' }).map((r) => [r.donde, r.definicionId])).toEqual([
      ['aqui', 'd5'], ['aqui', 'd4'], ['aqui', 'd2'], ['familia', 'd3'], ['otro', 'd1'], ['otro', 'd6'],
    ])
  })

  it('la definición que se corrige no se compara consigo misma; y lo que está en la papelera no cuenta', () => {
    const definiciones = [guardada('d1'), guardada('d2'), borrada(guardada('d3'), 50)]
    const buscar = preparar(crudoCon({ ...conFamilia, definiciones, enlaces: [enlace('d1', 't1'), enlace('d2', 't2'), enlace('d3', 't1')] }))
    expect(buscar(CITA, { terminoId: 't1', salvo: 'd1' }).map((r) => r.definicionId)).toEqual(['d2'])
    expect(buscar(CITA, { terminoId: 't1' }).map((r) => r.definicionId)).toEqual(['d1', 'd2'])
  })

  it('sin nada escrito no se busca, aunque haya borradores sin cita', () => {
    const buscar = preparar(crudoCon({ ...conFamilia, definiciones: [guardada('d1', { cita: '' }), guardada('d2', { cita: '[…]' })], enlaces: [enlace('d1', 't1'), enlace('d2', 't1')] }))
    for (const nada of ['', ' \n ', '[...]']) expect(buscar(nada, { terminoId: 't1' })).toEqual([])
  })

  /** Sin el núcleo, para lo que él no entrega nunca y una pantalla sí podría. */
  const suelto = (definiciones: CitaGuardada[], nombres: Record<string, string>) =>
    crearCitasRepetidas(
      definiciones,
      { familiaDe: () => [], enlacesDeDefinicion: (id) => [{ terminoId: 't1' }, { terminoId: `t-${id}` }] },
      { termino: (id) => nombres[id], obra: (id) => nombres[id] },
    )

  it('lo que no se ve no se nombra, y el orden no depende de cómo lleguen', () => {
    const definiciones = ['d3', 'd1', 'd2'].map((id) => ({ id, cita: CITA, obraId: 'o1' }))
    expect(suelto(definiciones, {})(CITA, { terminoId: 't1', obraId: 'o2' })).toEqual([])
    expect(suelto(definiciones, { t1: 'testigo' })(CITA, { terminoId: null, obraId: 'o2' })).toEqual(
      ['d1', 'd2', 'd3'].map((definicionId) => ({ definicionId, donde: 'otro', terminos: ['t1'], mismoDocumento: null, frase: 'Esta cita ya está en «testigo».' })),
    )
  })

  it('la misma ficha, con otra cita, se busca por la nueva', () => {
    const ficha: CitaGuardada = { id: 'd1', cita: CITA, obraId: null }
    const buscar = (cita: string) => suelto([ficha], { t1: 'testigo' })(cita, { terminoId: 't1' })
    expect(buscar(CITA)).toHaveLength(1)
    ficha.cita = 'Otra frase inventada.'
    expect(buscar(CITA)).toEqual([])
    expect(buscar(ficha.cita)).toHaveLength(1)
  })

  it('encuentra lo mismo que comparando una por una', () => {
    const az = crearAzar(311226)
    const PALABRAS = ['lago', 'Lago', 'isla', '12', '1', '2', 'agua', 'pez', '—', ',', '[…]', '...', 'él', 'el']
    const unaCita = () => Array.from({ length: 1 + az.entero(4) }, () => az.elige(PALABRAS)).join(az.elige([' ', '\n', '  ']))
    let encontradas = 0
    for (let vez = 0; vez < 30; vez++) {
      const definiciones = Array.from({ length: 40 }, (_, i) => guardada(`d${i}`, { cita: unaCita() }))
      const buscar = preparar(crudoCon({ ...conFamilia, definiciones, enlaces: definiciones.map((d) => enlace(d.id, az.elige(T).id)) }))
      for (let i = 0; i < 20; i++) {
        const cita = unaCita()
        const unaAUna = definiciones.filter((d) => claveDeCita(cita) !== '' && claveDeCita(d.cita) === claveDeCita(cita)).map((d) => d.id)
        expect(buscar(cita, { terminoId: 't1' }).map((r) => r.definicionId).sort(), cita).toEqual(unaAUna.sort())
        encontradas += unaAUna.length
      }
    }
    expect(encontradas).toBeGreaterThan(300)
  })
})
