import { describe, expect, it } from 'vitest'
import { TABLAS, type Tabla } from '../../../src/dominio/tipos'
import { EN_LA_PAPELERA, mandarAPapelera, restaurar, vaciarPapelera } from '../../../src/datos/nucleo/gestos'
import type { Calculo, Crudo } from '../../../src/datos/nucleo/tipos'
import { autor, borrada, crudoCon, definicion, edicion, enlace, marca, obra, termino, versiculo } from './ayudas'
import { A_LA_PAPELERA, contador, hacer, noHaceNada, seNiega, SIN_PREFERIDA, T, VIVA, type Hecho } from './ayudas-gestos'
import { seVeEn, situacion, ver } from './ayudas-vista'

const quitado = (en: number) => ({ actualizadoEn: en, borradoEn: en })
/** Lo que enseña la papelera, sin lo que está «en uso». */
const enLaPapelera = (c: Calculo) => TABLAS.flatMap((tabla) => [...c.visto[tabla].keys()].filter((id) => situacion(c, tabla, id) === 'papelera'))
/** Lo que cambia de sitio, en una línea por ficha. */
const movimientos = ({ efecto }: Hecho) => efecto.fichas.map((f) => `${f.id}: ${f.antes} → ${f.despues}`)

/** Una ficha de cada clase, sin que ninguna obra ni definición use a otra. */
const UNA_DE_CADA: [Tabla, string][] = [['terminos', 't2'], ['autores', 'a1'], ['obras', 'o2'], ['ediciones', 'e1'], ['definiciones', 'd1']]
const sueltas = crudoCon({
  terminos: [termino('t1'), termino('t2')],
  autores: [autor('a1')],
  obras: [obra('o1'), obra('o2')],
  ediciones: [edicion('e1', 'o1')],
  definiciones: [definicion('d1')],
  enlaces: [enlace('d1', 't1')],
})

describe('Mandar a la papelera', () => {
  it.each(UNA_DE_CADA)('%s: solo la existencia de esa ficha', (tabla, id) => {
    const x = hacer(sueltas, mandarAPapelera(tabla, id))
    expect(x.cambios).toEqual({ [`${tabla}:${id}`]: A_LA_PAPELERA })
    expect(movimientos(x)).toEqual([`${id}: viva → papelera`])
  })

  it('un término se lleva las definiciones que solo están en él, sin tocarlas', () => {
    const base = crudoCon({
      terminos: [termino('t1'), termino('t2')],
      definiciones: [definicion('d1'), definicion('d2')],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't1'), enlace('d2', 't2')],
    })
    const x = hacer(base, mandarAPapelera('terminos', 't1'))
    expect(x.cambios).toEqual({ 'terminos:t1': A_LA_PAPELERA })
    expect(movimientos(x)).toEqual(['t1: viva → papelera', 'd1: viva → papelera'])
    expect(seVeEn(x.calculo, 'd2')).toEqual(['t2'])
  })

  describe('de las preferidas de un término no se escribe nada: su grupo se va entero, y vuelve igual', () => {
    const SI = (preferidaEn: number) => ({ preferida: true, preferidaEn })
    const con = (...marcadas: ReturnType<typeof enlace>[]) =>
      crudoCon({
        terminos: [termino('t1'), termino('t2')],
        definiciones: [definicion('d1'), definicion('d2'), definicion('d3')],
        enlaces: [enlace('d1', 't1'), enlace('d2', 't1'), enlace('d3', 't1'), enlace('d3', 't2'), ...marcadas],
      })
    const dondeEstan = (c: Calculo) => [['d1', 'd2', 'd3'].map((d) => seVeEn(c, d).join(' y ')), c.derivado.avisos.map((a) => a.clase)]
    /** Lo manda a la papelera y lo restaura: qué escribe cada gesto, y cómo se ve al final. */
    const idaYVuelta = (base: Crudo) => {
      const ida = hacer(base, mandarAPapelera('terminos', 't1'))
      const vuelta = hacer(ida.crudo, restaurar('terminos', 't1'), 200)
      return { ida: ida.cambios, vuelta: vuelta.cambios, alFinal: dondeEstan(vuelta.calculo) }
    }
    const SOLO_EL_TERMINO = { ida: { 'terminos:t1': A_LA_PAPELERA }, vuelta: { 'terminos:t1': { existeEn: 200, borradoEn: null } } }

    it('con una preferida', () => {
      const base = con(enlace('d1', 't1', SI(20)))
      expect(idaYVuelta(base)).toEqual({ ...SOLO_EL_TERMINO, alFinal: dondeEstan(ver(base)) })
      expect(dondeEstan(ver(base))).toEqual([['t1*', 't1', 't1 y t2'], []])
    })

    it('con dos marcadas, cada una en un aparato: a la que la vista tenía apagada tampoco se le quita la marca', () => {
      const base = con(enlace('d1', 't1', SI(20)), enlace('d2', 't1', SI(30)))
      expect(idaYVuelta(base)).toEqual({ ...SOLO_EL_TERMINO, alFinal: dondeEstan(ver(base)) })
      expect(dondeEstan(ver(base))).toEqual([['t1', 't1*', 't1 y t2'], ['preferidas']])
    })

    it('ni a la apagada que se sigue viendo en otro término', () => {
      const base = con(enlace('d3', 't1', SI(20)), enlace('d2', 't1', SI(30)))
      expect(idaYVuelta(base)).toEqual({ ...SOLO_EL_TERMINO, alFinal: dondeEstan(ver(base)) })
    })
  })

  it('un documento se lleva sus ediciones, sin tocarlas', () => {
    const x = hacer(sueltas, mandarAPapelera('obras', 'o1'))
    expect(x.cambios).toEqual({ 'obras:o1': A_LA_PAPELERA })
    expect(movimientos(x)).toEqual(['o1: viva → papelera', 'e1: viva → papelera'])
  })

  describe('lo que se está usando no se puede', () => {
    const enUso = crudoCon({
      terminos: [termino('t1')],
      autores: [autor('a1'), autor('a2'), autor('a3')],
      obras: [obra('o1', { autorId: 'a1' }), obra('o2', { promulgadoPorId: 'a2' }), obra('o3', { autorId: 'a2' }), borrada(obra('o4', { autorId: 'a3' }), 50)],
      ediciones: [edicion('e1', 'o1')],
      definiciones: ['d1', 'd2', 'd3', 'd4'].map((d) => definicion(d, { obraId: 'o1', edicionId: d === 'd1' ? 'e1' : null })),
      enlaces: ['d1', 'd2', 'd3', 'd4'].map((d) => enlace(d, 't1')),
    })
    it.each<[Tabla, string, string]>([
      ['autores', 'a1', 'No se puede borrar este autor: lo usa el documento «Obra Ficticia o1». Cámbialo o bórralo antes.'],
      ['autores', 'a2', 'No se puede borrar este autor: lo usan los documentos «Obra Ficticia o2», «Obra Ficticia o3». Cámbialos o bórralos antes.'],
      ['ediciones', 'e1', 'No se puede borrar esta edición: la usa la definición «Cita ficticia d1.». Cámbiala o bórrala antes.'],
      [
        'obras',
        'o1',
        'No se puede borrar este documento: lo usan las definiciones «Cita ficticia d1.», «Cita ficticia d2.», «Cita ficticia d3.» y 1 más. Cámbialas o bórralas antes.',
      ],
    ])('%s:%s', (tabla, id, frase) => seNiega(enUso, mandarAPapelera(tabla, id), frase))

    it('lo de la papelera no cuenta', () => {
      expect(hacer(enUso, mandarAPapelera('autores', 'a3')).cambios).toEqual({ 'autores:a3': A_LA_PAPELERA })
    })
  })

  it('lo que ya está en la papelera se queda como está', () => {
    noHaceNada(crudoCon({ terminos: [borrada(termino('t1'), 50)] }), mandarAPapelera('terminos', 't1'))
    // Y lo que se fue con su término, aunque en lo guardado siga vivo.
    noHaceNada(crudoCon({ terminos: [borrada(termino('t1'), 50)], definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1')] }), mandarAPapelera('definiciones', 'd1'))
  })

  describe('un término que se sigue viendo porque algo lo usa se puede volver a mandar', () => {
    const usado = { definiciones: [definicion('d1', { existeEn: 60 })], enlaces: [enlace('d1', 't1', { nombre: 'recordada ficticia' })] }
    const SE_VAN = ['t1: en uso → papelera', 'd1: viva → papelera']

    it('lo que lo usaba se va con él, y con él vuelve', () => {
      const x = hacer(crudoCon({ ...usado, terminos: [borrada(termino('t1'), 50)] }), mandarAPapelera('terminos', 't1'))
      expect([x.cambios, movimientos(x)]).toEqual([{ 'terminos:t1': A_LA_PAPELERA }, SE_VAN])
      expect(movimientos(hacer(x.crudo, restaurar('terminos', 't1'), 200))).toEqual(['t1: papelera → viva', 'd1: papelera → viva'])
    })

    it('también el que se vació: vuelve a estar en la papelera', () => {
      const x = hacer(crudoCon({ ...usado, terminos: [borrada(termino('t1'), 50)], marcas: [marca('terminos', 't1', 50)] }), mandarAPapelera('terminos', 't1'))
      expect([x.cambios, movimientos(x)]).toEqual([{ 'terminos:t1': A_LA_PAPELERA, 'marcas:t1': 'quitado' }, SE_VAN])
    })

    it('y el que no tiene ficha, que se guarda con el nombre que se recordaba', () => {
      const x = hacer(crudoCon(usado), mandarAPapelera('terminos', 't1'))
      expect(x.cambios).toEqual({
        'terminos:t1': { id: 't1', nombre: 'recordada ficticia', variantes: [], creadoEn: 0, actualizadoEn: 0, existeEn: T, borradoEn: T },
      })
      expect(movimientos(x)).toEqual(SE_VAN)
    })

    it('el que se ve por un versículo que se le puso después', () => {
      const base = crudoCon({ terminos: [borrada(termino('t1'), 50)], versiculos: [versiculo('t1', '2', { actualizadoEn: 60 })] })
      const x = hacer(base, mandarAPapelera('terminos', 't1'))
      expect([x.cambios, movimientos(x)]).toEqual([{ 'terminos:t1': A_LA_PAPELERA }, ['t1: en uso → papelera']])
    })
  })

  it('un documento, una edición o un autor que se ven porque algo los usa, no: como siempre', () => {
    const base = crudoCon({
      terminos: [termino('t1')],
      autores: [borrada(autor('a1'), 50)],
      obras: [borrada(obra('o1', { autorId: 'a1' }), 50)],
      ediciones: [borrada(edicion('e1', 'o1'), 50)],
      definiciones: [definicion('d1', { obraId: 'o1', edicionId: 'e1' })],
      enlaces: [enlace('d1', 't1')],
    })
    for (const [tabla, id] of [['autores', 'a1'], ['obras', 'o1'], ['ediciones', 'e1']] as const) {
      expect(situacion(ver(base), tabla, id)).toBe('en uso')
      seNiega(base, mandarAPapelera(tabla, id), EN_LA_PAPELERA)
    }
  })

  it('lo que ya no está', () => {
    seNiega(sueltas, mandarAPapelera('terminos', 't9'), 'No se encontró: quizá ya se borró en otra pestaña.')
  })
})

describe('Restaurar', () => {
  const enLaPapelera = crudoCon({
    terminos: [termino('t1'), borrada(termino('t2'), 50)],
    autores: [borrada(autor('a1'), 50)],
    obras: [obra('o1'), borrada(obra('o2'), 50)],
    ediciones: [borrada(edicion('e1', 'o1'), 50)],
    definiciones: [borrada(definicion('d1'), 50)],
    enlaces: [enlace('d1', 't1')],
  })
  it.each(UNA_DE_CADA)('%s: solo la existencia de esa ficha', (tabla, id) => {
    const x = hacer(enLaPapelera, restaurar(tabla, id))
    expect(x.cambios).toEqual({ [`${tabla}:${id}`]: VIVA })
    expect(movimientos(x)).toEqual([`${id}: papelera → viva`])
  })

  it('lo que está vivo se queda como está', () => {
    for (const [tabla, id] of UNA_DE_CADA) noHaceNada(sueltas, restaurar(tabla, id))
  })

  it('lo que no está en la papelera', () => {
    const frase = 'No se encontró en la papelera.'
    seNiega(enLaPapelera, restaurar('terminos', 't9'), frase)
    seNiega(crudoCon({ terminos: [borrada(termino('t1'), 50)], marcas: [marca('terminos', 't1', 50)] }), restaurar('terminos', 't1'), frase)
  })

  describe('un término', () => {
    it('vuelve con las definiciones que se fueron con él', () => {
      const base = crudoCon({ terminos: [borrada(termino('t1'), 50)], definiciones: [definicion('d1'), borrada(definicion('d2'), 40)], enlaces: [enlace('d1', 't1'), enlace('d2', 't1')] })
      const x = hacer(base, restaurar('terminos', 't1'))
      expect(x.cambios).toEqual({ 'terminos:t1': VIVA })
      expect(movimientos(x)).toEqual(['t1: papelera → viva', 'd1: papelera → viva']) // d2 la borró el dueño por su lado
    })

    it('que se veía porque algo lo usa: vuelven a verse los demás apuntes que tenía', () => {
      const base = crudoCon({
        terminos: [borrada(termino('t1'), 50)],
        definiciones: [definicion('d1', { existeEn: 60 })],
        enlaces: [enlace('d1', 't1')],
        versiculos: [versiculo('t1', '2')],
      })
      expect(situacion(ver(base), 'terminos', 't1')).toBe('en uso')
      const x = hacer(base, restaurar('terminos', 't1'))
      expect([x.cambios, movimientos(x)]).toEqual([{ 'terminos:t1': VIVA }, ['t1: en uso → viva']])
      expect(x.efecto.versiculos).toEqual([{ terminoId: 't1', libro: 'lucas', capitulo: 1, versiculo: '2', antes: null, despues: 'misma' }])
    })

    it('trae también las que se vaciaron con él: otro aparato lo siguió usando', () => {
      const base = crudoCon({
        terminos: [borrada(termino('t1'), 50)],
        definiciones: [definicion('d1'), definicion('d2', { existeEn: 60 })],
        enlaces: [enlace('d1', 't1'), enlace('d2', 't1')],
        marcas: [marca('terminos', 't1', 50, { con: { d1: 10 } })],
      })
      expect([situacion(ver(base), 'terminos', 't1'), situacion(ver(base), 'definiciones', 'd1')]).toEqual(['en uso', 'no se ve'])
      const x = hacer(base, restaurar('terminos', 't1'))
      expect(x.cambios).toEqual({ 'terminos:t1': VIVA, 'marcas:t1': 'quitado' })
      expect(x.efecto.fichas).toMatchObject([
        { id: 't1', antes: 'en uso', despues: 'viva' },
        { id: 'd1', nombre: 'Cita ficticia d1.', antes: 'no se ve', despues: 'viva', nueva: false },
      ])
    })

    it('unido a otro vuelve por separado, y lo suyo con él', () => {
      const base = crudoCon({
        terminos: [termino('queda'), borrada(termino('otro'), 50, 'queda')],
        definiciones: [definicion('d1'), definicion('d2')],
        enlaces: [enlace('d1', 'otro'), enlace('d2', 'queda')],
      })
      const x = hacer(base, restaurar('terminos', 'otro'))
      expect(x.cambios).toEqual({ 'terminos:otro': { ...VIVA, unidoA: 'quitado' } })
      expect([seVeEn(x.calculo, 'd1'), seVeEn(x.calculo, 'd2')]).toEqual([['otro'], ['queda']])
    })

    it('del que no hay ficha se guarda con el nombre que se recordaba', () => {
      const base = crudoCon({ definiciones: [definicion('d1')], enlaces: [enlace('d1', 't9', { nombre: 'recordada ficticia' })] })
      const x = hacer(base, restaurar('terminos', 't9'))
      expect(x.cambios).toEqual({
        'terminos:t9': { id: 't9', nombre: 'recordada ficticia', variantes: [], creadoEn: 0, actualizadoEn: 0, existeEn: T, borradoEn: null },
      })
      expect(movimientos(x)).toEqual(['t9: en uso → viva'])
    })
  })

  describe('una definición o una edición sola', () => {
    it('si su término sigue en la papelera, se ve porque ella lo usa', () => {
      const base = crudoCon({
        terminos: [borrada(termino('t1'), 50)],
        definiciones: [borrada(definicion('d1'), 40), definicion('d2')],
        enlaces: [enlace('d1', 't1'), enlace('d2', 't1')],
      })
      const x = hacer(base, restaurar('definiciones', 'd1'))
      expect(x.cambios).toEqual({ 'definiciones:d1': VIVA })
      expect(movimientos(x)).toEqual(['t1: papelera → en uso', 'd1: papelera → viva']) // d2 se queda donde estaba
    })

    it('que se fue con su término también se puede restaurar sola', () => {
      const base = crudoCon({ terminos: [borrada(termino('t1'), 50)], definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1')] })
      const x = hacer(base, restaurar('definiciones', 'd1'))
      expect([x.cambios, movimientos(x)]).toEqual([{ 'definiciones:d1': { existeEn: T } }, ['t1: papelera → en uso', 'd1: papelera → viva']])
    })

    it('igual una edición con su documento, esté en la papelera o vaciado', () => {
      const base = { obras: [borrada(obra('o1'), 50)], ediciones: [borrada(edicion('e1', 'o1'), 40)] }
      const x = hacer(crudoCon(base), restaurar('ediciones', 'e1'))
      expect([x.cambios, movimientos(x)]).toEqual([{ 'ediciones:e1': VIVA }, ['o1: papelera → en uso', 'e1: papelera → viva']])
      const y = hacer(crudoCon({ ...base, marcas: [marca('obras', 'o1', 50)] }), restaurar('ediciones', 'e1'))
      expect([y.cambios, movimientos(y)]).toEqual([{ 'ediciones:e1': VIVA }, ['o1: no se ve → en uso', 'e1: papelera → viva']])
    })

    it('una edición cuyo documento no existe no se puede ver: lo dice', () => {
      const frase = 'No se puede restaurar esta edición: su documento ya no existe, y una edición no se puede ver sin él.'
      seNiega(crudoCon({ ediciones: [edicion('e1', 'o9')] }), restaurar('ediciones', 'e1'), frase)
      seNiega(crudoCon({ ediciones: [borrada(edicion('e1', 'o9'), 50)], marcas: [marca('obras', 'o9', 40)] }), restaurar('ediciones', 'e1'), frase)
    })
  })

  describe('una definición que era la preferida', () => {
    const PREFERIDA = { preferida: true }
    const con = (terminos: Parameters<typeof crudoCon>[0]['terminos'], d2: Parameters<typeof definicion>[1], enlaces: Parameters<typeof crudoCon>[0]['enlaces']): Crudo =>
      crudoCon({ terminos, definiciones: [borrada(definicion('d1'), 40), definicion('d2', d2)], enlaces })

    it('lo sigue siendo', () => {
      const base = con([termino('t1')], {}, [enlace('d1', 't1', PREFERIDA), enlace('d2', 't1')])
      const x = hacer(base, restaurar('definiciones', 'd1'))
      expect([x.cambios, seVeEn(x.calculo, 'd1')]).toEqual([{ 'definiciones:d1': VIVA }, ['t1*']])
    })

    it('salvo donde ya hay otra', () => {
      const base = con([termino('t1'), termino('t2')], {}, [enlace('d1', 't1', PREFERIDA), enlace('d1', 't2', PREFERIDA), enlace('d2', 't1', PREFERIDA)])
      const x = hacer(base, restaurar('definiciones', 'd1'))
      expect(x.cambios).toEqual({ 'definiciones:d1': VIVA, 'enlaces:d1~t1': SIN_PREFERIDA })
      expect([seVeEn(x.calculo, 'd1'), seVeEn(x.calculo, 'd2')]).toEqual([['t1', 't2*'], ['t1*']])
    })

    it('ni donde la va a haber, si su término vuelve a verse con ella', () => {
      const base = con([borrada(termino('t1'), 50), termino('t2')], { existeEn: 60 }, [enlace('d1', 't1', PREFERIDA), enlace('d2', 't1', { ...PREFERIDA, actualizadoEn: 60 }), enlace('d2', 't2')])
      expect(seVeEn(ver(base), 'd2')).toEqual(['t2'])
      const x = hacer(base, restaurar('definiciones', 'd1'))
      expect(x.cambios).toEqual({ 'definiciones:d1': VIVA, 'enlaces:d1~t1': SIN_PREFERIDA })
      expect([seVeEn(x.calculo, 'd1'), seVeEn(x.calculo, 'd2')]).toEqual([['t1'], ['t1*', 't2']])
    })

    // Un término que se le devuelve para que no se quede sin ninguno vuelve sin la marca: no hay nada que quitarle.
    it('si su término se lo habían quitado y se ve en él para no quedarse sin ninguno, vuelve sin la marca y no se escribe nada de ella', () => {
      const base = con([termino('t1')], {}, [enlace('d1', 't1', { ...PREFERIDA, ...quitado(30) }), enlace('d2', 't1', PREFERIDA)])
      const x = hacer(base, restaurar('definiciones', 'd1'))
      expect(x.cambios).toEqual({ 'definiciones:d1': VIVA })
      expect([seVeEn(x.calculo, 'd1'), seVeEn(x.calculo, 'd2'), x.calculo.derivado.apagadas.size]).toEqual([['t1'], ['t1*'], 0])
      const sola = hacer(con([termino('t1')], {}, [enlace('d1', 't1', { ...PREFERIDA, ...quitado(30) })]), restaurar('definiciones', 'd1'))
      expect([sola.cambios, seVeEn(sola.calculo, 'd1')]).toEqual([{ 'definiciones:d1': VIVA }, ['t1']])
    })

    it('igual si la marca llega de un término unido, y el que queda tenía quitada la suya', () => {
      const base = con(
        [termino('t1'), borrada(termino('otro'), 50, 't1')],
        {},
        [enlace('d1', 'otro', { ...PREFERIDA, ...quitado(35) }), enlace('d1', 't1', { ...PREFERIDA, ...quitado(30) }), enlace('d2', 't1', PREFERIDA)],
      )
      const x = hacer(base, restaurar('definiciones', 'd1'))
      expect(x.cambios).toEqual({ 'definiciones:d1': VIVA })
      expect([seVeEn(x.calculo, 'd1'), seVeEn(x.calculo, 'd2'), x.calculo.derivado.apagadas.size]).toEqual([['t1'], ['t1*'], 0])
    })
  })
})

describe('Vaciar la papelera', () => {
  it('una marca por cada ficha, de las cinco tablas, con la fecha que tenía su existencia; ninguna ficha se quita', () => {
    const base = crudoCon({
      terminos: [termino('t1'), borrada(termino('t2'), 50)],
      autores: [borrada(autor('a1'), 51)],
      obras: [obra('o1'), borrada(obra('o2'), 52)],
      ediciones: [borrada(edicion('e1', 'o1'), 53)],
      definiciones: [definicion('d1', { borradoEn: 54, existeEn: 55 }), definicion('d2')],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't1')],
    })
    const x = hacer(base, vaciarPapelera())
    expect(x.cambios).toEqual({
      'marcas:t2': marca('terminos', 't2', 50),
      'marcas:a1': marca('autores', 'a1', 51),
      'marcas:o2': marca('obras', 'o2', 52),
      'marcas:e1': marca('ediciones', 'e1', 53),
      'marcas:d1': { id: 'd1', tabla: 'definiciones', borradoEn: 54, actualizadoEn: 55 },
    })
    expect(movimientos(x)).toEqual(['t2', 'a1', 'o2', 'e1', 'd1'].map((id) => `${id}: papelera → no se ve`))
  })

  it('la de un término unido a otro lo recuerda: lo suyo se sigue viendo en el que queda', () => {
    const base = crudoCon({ terminos: [termino('queda'), borrada(termino('otro'), 50, 'queda')], definiciones: [definicion('d1')], enlaces: [enlace('d1', 'otro')] })
    const x = hacer(base, vaciarPapelera())
    expect(x.cambios).toEqual({ 'marcas:otro': marca('terminos', 'otro', 50, { unidoA: 'queda' }) })
    expect([movimientos(x), seVeEn(x.calculo, 'd1')]).toEqual([['otro: papelera → no se ve'], ['queda']])
  })

  it('la de un término lleva las definiciones que la papelera enseñaba con él, y la de un documento, sus ediciones', () => {
    const base = crudoCon({
      terminos: [termino('t1'), borrada(termino('t2'), 50), borrada(termino('t3'), 51)],
      obras: [borrada(obra('o1'), 52)],
      ediciones: [edicion('e1', 'o1', { existeEn: 20 }), borrada(edicion('e2', 'o1'), 30)],
      definiciones: [
        definicion('d1', { existeEn: 21 }),
        definicion('d2', { existeEn: 22 }), // en dos de la papelera
        definicion('d3'), // también en uno que está vivo: ahí se ve
        borrada(definicion('d4'), 40), // la borró el dueño por su lado
      ],
      enlaces: [enlace('d1', 't2'), enlace('d2', 't2'), enlace('d2', 't3'), enlace('d3', 't1'), enlace('d3', 't2'), enlace('d4', 't2')],
    })
    const x = hacer(base, vaciarPapelera())
    expect(x.cambios).toEqual({
      'marcas:t2': marca('terminos', 't2', 50, { con: { d1: 21, d2: 22 } }),
      'marcas:t3': marca('terminos', 't3', 51, { con: { d2: 22 } }),
      'marcas:o1': marca('obras', 'o1', 52, { con: { e1: 20 } }),
      'marcas:e2': marca('ediciones', 'e2', 30),
      'marcas:d4': marca('definiciones', 'd4', 40),
    })
    expect(movimientos(x)).toEqual(['t2', 't3', 'o1', 'e1', 'e2', 'd1', 'd2', 'd4'].map((id) => `${id}: papelera → no se ve`))
    expect(seVeEn(x.calculo, 'd3')).toEqual(['t1'])
  })

  describe('lo que está «en uso» no se marca: sigue en uso, y se podrá vaciar cuando nada lo use', () => {
    const enUso = crudoCon({
      terminos: [borrada(termino('t1'), 50), borrada(termino('t2'), 55)],
      obras: [borrada(obra('o1'), 52)],
      ediciones: [edicion('e1', 'o1', { existeEn: 20 }), edicion('e2', 'o1')],
      definiciones: [
        definicion('d1', { existeEn: 60, obraId: 'o1', edicionId: 'e2' }), // se restauró sola: t1, o1 y e2 se ven por ella
        definicion('d2', { existeEn: 12 }), // se fue con t1, y con él sigue
        definicion('d3', { existeEn: 13 }), // se fue con t1 y con t2
      ],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't1'), enlace('d3', 't1'), enlace('d3', 't2')],
    })
    const vaciada = hacer(enUso, vaciarPapelera())

    it('lo que la papelera enseñaba con ello recibe su propia marca, con la fecha de su existencia', () => {
      expect(vaciada.cambios).toEqual({
        'marcas:t2': marca('terminos', 't2', 55, { con: { d3: 13 } }),
        'marcas:e1': marca('ediciones', 'e1', 20),
        'marcas:d2': marca('definiciones', 'd2', 12),
        'marcas:d3': marca('definiciones', 'd3', 13),
      })
      expect(movimientos(vaciada)).toEqual(['t2', 'e1', 'd2', 'd3'].map((id) => `${id}: papelera → no se ve`))
      expect([situacion(vaciada.calculo, 'terminos', 't1'), situacion(vaciada.calculo, 'obras', 'o1')]).toEqual(['en uso', 'en uso'])
    })

    it('y no vuelve al restaurar el término o el documento: el dueño lo vació', () => {
      expect(movimientos(hacer(vaciada.crudo, restaurar('terminos', 't1'), 200))).toEqual(['t1: en uso → viva'])
      expect(movimientos(hacer(vaciada.crudo, restaurar('obras', 'o1'), 200))).toEqual(['o1: en uso → viva'])
    })

    it('cuando ya nada lo usa, se ve en la papelera y se vacía como lo demás', () => {
      const sinUsar = hacer(vaciada.crudo, mandarAPapelera('definiciones', 'd1'), 200)
      expect(movimientos(sinUsar)).toEqual(['t1: en uso → papelera', 'o1: en uso → papelera', 'e2: viva → papelera', 'd1: viva → papelera'])
      const x = hacer(sinUsar.crudo, vaciarPapelera(), 300)
      expect(x.cambios).toEqual({
        'marcas:t1': marca('terminos', 't1', 50),
        'marcas:o1': marca('obras', 'o1', 52, { con: { e2: 10 } }),
        'marcas:d1': marca('definiciones', 'd1', 200),
      })
      expect(enLaPapelera(x.calculo)).toEqual([])
    })

    it('una edición que se quedó sin documento se apunta en su marca aunque él se vea porque algo lo usa', () => {
      const base = crudoCon({
        terminos: [termino('t1')],
        obras: [borrada(obra('o1'), 50)],
        ediciones: [edicion('e1', 'o1'), edicion('e2', 'o1')],
        definiciones: [definicion('d1', { obraId: 'o1', edicionId: 'e2' })],
        enlaces: [enlace('d1', 't1')],
        marcas: [marca('obras', 'o1', 50)],
      })
      const x = hacer(base, vaciarPapelera())
      expect([x.cambios, movimientos(x)]).toEqual([{ 'marcas:o1': { con: { e1: 10 } } }, ['e1: papelera → no se ve']])
    })
  })

  describe('lo que se quedó sin término o sin documento porque se vació en otro aparato', () => {
    it('se añade a la lista de esa marca, sin cambiar su fecha', () => {
      const base = crudoCon({
        terminos: [borrada(termino('t1'), 50)],
        obras: [borrada(obra('o1'), 51)],
        ediciones: [edicion('e1', 'o1')],
        definiciones: [definicion('d1'), definicion('d2')],
        enlaces: [enlace('d1', 't1'), enlace('d2', 't1')],
        marcas: [marca('terminos', 't1', 50, { con: { d2: 10 } }), marca('obras', 'o1', 51)],
      })
      const x = hacer(base, vaciarPapelera())
      expect(x.cambios).toEqual({ 'marcas:t1': { con: { d1: 10, d2: 10 } }, 'marcas:o1': { con: { e1: 10 } } })
      expect(movimientos(x)).toEqual(['e1', 'd1'].map((id) => `${id}: papelera → no se ve`))
    })

    it('y lo mismo si ese término vaciado se ve porque algo lo usa: vale lo del letrero, sin marca propia', () => {
      const base = crudoCon({
        terminos: [borrada(termino('t1'), 50)],
        definiciones: [definicion('d1'), definicion('d2', { existeEn: 60 })], // d2 se guardó en otro aparato después del vaciado: t1 se ve por ella
        enlaces: [enlace('d1', 't1'), enlace('d2', 't1')],
        marcas: [marca('terminos', 't1', 50)],
      })
      const c = ver(base)
      expect([situacion(c, 'terminos', 't1'), situacion(c, 'definiciones', 'd1'), c.derivado.conTerminoVaciado.get('d1')]).toEqual(['en uso', 'papelera', ['t1']])
      const x = hacer(base, vaciarPapelera())
      expect([x.cambios, movimientos(x)]).toEqual([{ 'marcas:t1': { con: { d1: 10 } } }, ['d1: papelera → no se ve']])
      // Se vació con su término: si después se restaura, vuelve con él, y se dice antes (apartado 4, «Restaurar un término»).
      expect(movimientos(hacer(x.crudo, restaurar('terminos', 't1'), 200))).toEqual(['t1: en uso → viva', 'd1: no se ve → viva'])
    })

    it('lo mismo si de su término o su documento solo queda la marca', () => {
      const base = crudoCon({
        ediciones: [edicion('e1', 'o1')],
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', 't1')],
        marcas: [marca('terminos', 't1', 50), marca('obras', 'o1', 51)],
      })
      expect(hacer(base, vaciarPapelera()).cambios).toEqual({ 'marcas:t1': { con: { d1: 10 } }, 'marcas:o1': { con: { e1: 10 } } })
    })

    it('una edición de un documento que no existe recibe su propia marca', () => {
      const x = hacer(crudoCon({ ediciones: [edicion('e1', 'o9', { existeEn: 20 })] }), vaciarPapelera())
      expect([x.cambios, movimientos(x)]).toEqual([{ 'marcas:e1': marca('ediciones', 'e1', 20) }, ['e1: papelera → no se ve']])
    })
  })

  it('miles de definiciones que se fueron con el mismo término no hacen esperar', () => {
    const ids = Array.from({ length: 6_000 }, (_, i) => `d${i}`)
    const base = crudoCon({ terminos: [borrada(termino('t1'), 50)], definiciones: ids.map((id) => definicion(id)), enlaces: ids.map((id) => enlace(id, 't1')) })
    const calculo = ver(base)
    const empieza = performance.now()
    const { marcas } = vaciarPapelera()(base, calculo, contador())
    const tarda = performance.now() - empieza
    expect(Object.keys(marcas.get('t1')?.con ?? {})).toHaveLength(ids.length)
    // Copiar la lista entera por cada definición tardaba unos 5 segundos, con la pantalla parada; apuntarlas en la misma, unas centésimas.
    expect(tarda).toBeLessThan(1_000)
  })

  it('hacerlo dos veces no cambia nada la segunda, ni con la papelera vacía', () => {
    const base = crudoCon({
      terminos: [borrada(termino('t1'), 50), borrada(termino('t2'), 50)],
      obras: [borrada(obra('o1'), 50)],
      ediciones: [edicion('e1', 'o1'), edicion('e2', 'o9')],
      definiciones: [definicion('d1'), definicion('d2', { existeEn: 60 }), borrada(definicion('d3'), 50)],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't2')],
    })
    const { crudo, calculo, efecto } = hacer(base, vaciarPapelera())
    expect(efecto.fichas).not.toEqual([])
    expect([situacion(calculo, 'terminos', 't2'), enLaPapelera(calculo)]).toEqual(['en uso', []])
    noHaceNada(crudo, vaciarPapelera())
    noHaceNada(sueltas, vaciarPapelera())
  })
})
