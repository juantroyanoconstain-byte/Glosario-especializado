import { describe, expect, it } from 'vitest'
import type { Id } from '../../../src/dominio/tipos'
import { crearConsultas } from '../../../src/datos/nucleo/consultas'
import { cambiarTerminosDe, fijarPreferida, quitarExpresion, restaurar, sacarDeFamilia } from '../../../src/datos/nucleo/gestos'
import type { Crudo, Marca } from '../../../src/datos/nucleo/tipos'
import { unirAutores, unirObras, unirTerminos } from '../../../src/datos/nucleo/unir'
import { autor, borrada, crudoCon, definicion, edicion, enlace, expresion, familia, marca, obra, termino, versiculo } from './ayudas'
import { A_LA_PAPELERA, hacer, seNiega, SIGUE_VIVA, SIN_PREFERIDA, T, VIVA, type Hecho } from './ayudas-gestos'
import { seVeEn, situacion, ver } from './ayudas-vista'

const SUYA = { actualizadoEn: T }
const FECHA = { precision: 'anio', anio: 1900 } as const
const OTRA_FECHA = { precision: 'anio', anio: 1901 } as const

describe('Unir: qué se puede unir', () => {
  const base = crudoCon({
    terminos: [termino('t1'), termino('t2'), borrada(termino('t3'), 50), borrada(termino('t4'), 50)],
    autores: [autor('a1'), borrada(autor('a2'), 50)],
    obras: [obra('o1'), borrada(obra('o2'), 50)],
    definiciones: [definicion('d1', { existeEn: 60 })],
    enlaces: [enlace('d1', 't4')],
  })

  it('hacen falta al menos dos distintos', () => {
    const frase = 'Para unir hacen falta al menos dos.'
    for (const otros of [[], ['t1'], ['t1', 't1']]) seNiega(base, unirTerminos('t1', otros), frase)
    seNiega(base, unirAutores('a1', []), frase)
    seNiega(base, unirObras('o1', ['o1']), frase)
  })

  it('todos tienen que estar', () => {
    const frase = (uno: string) => `${uno} de este grupo ya no existe: quizá se borró en otra pestaña.`
    seNiega(base, unirTerminos('t1', ['t9']), frase('Un término'))
    seNiega(base, unirTerminos('t9', ['t1']), frase('Un término'))
    seNiega(base, unirAutores('a1', ['a9']), frase('Un autor'))
    seNiega(base, unirObras('o1', ['o9']), frase('Un documento'))
  })

  it('y no en la papelera', () => {
    const frase = (uno: string, restauralo: string) => `${uno} de este grupo está en la papelera: ${restauralo} o vuelve a mirar los duplicados.`
    seNiega(base, unirTerminos('t1', ['t2', 't3']), frase('Un término', 'restáuralo'))
    seNiega(base, unirAutores('a1', ['a2']), frase('Un autor', 'restáuralo'))
    seNiega(base, unirObras('o1', ['o2']), frase('Un documento', 'restáuralo'))
  })

  it('si uno se ve porque algo lo usa, se dice cuál es y qué hacer; da igual que sea el que queda o uno de los otros', () => {
    const enUso = crudoCon({
      terminos: [termino('t1'), termino('t2'), borrada(termino('t4'), 50)],
      autores: [autor('a1'), borrada(autor('a2'), 50)],
      obras: [obra('o1'), borrada(obra('o2', { autorId: 'a2' }), 50)],
      definiciones: [definicion('d1', { existeEn: 60, obraId: 'o2' })],
      enlaces: [enlace('d1', 't4')],
    })
    const termino4 = 'El término «palabra ficticia t4» está en la papelera, y se ve porque algo lo usa. Restáuralo antes de unirlo.'
    seNiega(enUso, unirTerminos('t1', ['t2', 't4']), termino4)
    seNiega(enUso, unirTerminos('t4', ['t1']), termino4)
    const autor2 = 'El autor «Autor Ficticio a2» está en la papelera, y se ve porque algo lo usa. Restáuralo antes de unirlo.'
    seNiega(enUso, unirAutores('a1', ['a2']), autor2)
    seNiega(enUso, unirAutores('a2', ['a1']), autor2)
    const obra2 = 'El documento «Obra Ficticia o2» está en la papelera, y se ve porque algo lo usa. Restáuralo antes de unirlo.'
    seNiega(enUso, unirObras('o1', ['o2']), obra2)
    seNiega(enUso, unirObras('o2', ['o1']), obra2)
  })
})

describe('Unir términos', () => {
  it('no se copia nada: lo de los otros se ve en el que queda, y al restaurar uno lo recupera', () => {
    const base = crudoCon({
      terminos: [termino('t1'), termino('t2'), termino('t3'), termino('t4')],
      definiciones: [definicion('d1'), definicion('d2')],
      enlaces: [enlace('d1', 't1'), enlace('d2', 't2')],
      versiculos: [versiculo('t2', '2')],
      familias: [familia('t2', 't4')],
      expresiones: [expresion('t4', 't3')],
    })
    const x = hacer(base, unirTerminos('t1', ['t2', 't3', 't2', 't1']))
    expect(x.cambios).toEqual({
      'terminos:t1': { variantes: ['palabra ficticia t2', 'palabra ficticia t3'], ...SUYA, ...SIGUE_VIVA },
      'terminos:t2': { ...A_LA_PAPELERA, unidoA: 't1' },
      'terminos:t3': { ...A_LA_PAPELERA, unidoA: 't1' },
    })
    expect([seVeEn(x.calculo, 'd1'), seVeEn(x.calculo, 'd2')]).toEqual([['t1'], ['t1']])
    expect(x.efecto.versiculos).toMatchObject([{ terminoId: 't1', despues: 'misma' }, { terminoId: 't2', despues: null }])
    expect(x.efecto.familias).toMatchObject([{ terminoId: 't1', despues: ['t4'] }, { terminoId: 't2', despues: [] }, { terminoId: 't4', antes: ['t2'], despues: ['t1'] }])
    expect(x.efecto.expresiones).toEqual([{ expresionId: 't4', palabraId: 't1', aparece: true }, { expresionId: 't4', palabraId: 't3', aparece: false }])

    const y = hacer(x.crudo, restaurar('terminos', 't2'), T + 1)
    expect(seVeEn(y.calculo, 'd2')).toEqual(['t2'])
  })

  it('las variantes se suman sin repetir las que solo se distinguen en mayúsculas o tildes; el nombre del que queda tampoco', () => {
    const base = crudoCon({
      terminos: [
        termino('t1', { nombre: 'término ficticio', variantes: ['variante a'] }),
        termino('t2', { nombre: 'Término Fictício', variantes: ['variante b', 'VARIANTE A'] }),
        termino('t3', { nombre: 'otro ficticio', variantes: ['Variante B', 'variante c'] }),
      ],
    })
    expect(hacer(base, unirTerminos('t1', ['t2', 't3'])).cambios['terminos:t1']).toMatchObject({
      variantes: ['variante a', 'variante b', 'otro ficticio', 'variante c'],
    })
  })

  it('si no recibe ninguna, su contenido no se escribe: quizá en otro aparato lo han corregido mientras', () => {
    const base = crudoCon({ terminos: [termino('t1', { nombre: 'ficticio' }), termino('t2', { nombre: 'Ficticio' })] })
    expect(hacer(base, unirTerminos('t1', ['t2'])).cambios).toEqual({ 'terminos:t1': SIGUE_VIVA, 'terminos:t2': { ...A_LA_PAPELERA, unidoA: 't1' } })
  })

  it('las de la papelera también pasan: al restaurarlas no vuelve el duplicado', () => {
    const base = crudoCon({
      terminos: [termino('t1'), termino('t2')],
      definiciones: [borrada(definicion('d1'), 50), definicion('d2')],
      enlaces: [enlace('d1', 't2', { preferida: true }), enlace('d2', 't1', { preferida: true })],
    })
    const x = hacer(hacer(base, unirTerminos('t1', ['t2'])).crudo, restaurar('definiciones', 'd1'), T + 1)
    expect([seVeEn(x.calculo, 'd1'), seVeEn(x.calculo, 'd2')]).toEqual([['t1'], ['t1*']])
    expect(situacion(x.calculo, 'terminos', 't2')).toBe('papelera')
  })

  describe('la preferida del que queda no cambia, y donde no tenía, recibe la de los otros', () => {
    /** Tras unir «otro» y «otro-2» en «queda», cuáles son sus preferidas. A «otro» ya se le había unido «de-antes»; «ajeno» no se une. */
    const unidos = (enlaces: Parameters<typeof crudoCon>[0]['enlaces'], acepciones: Record<string, string> = {}) => {
      const base = crudoCon({
        terminos: [...['queda', 'otro', 'otro-2', 'ajeno'].map((t) => termino(t)), borrada(termino('de-antes'), 50, 'otro')],
        definiciones: ['d1', 'd2', 'd3'].map((d) => definicion(d, { acepcion: acepciones[d] ?? '' })),
        enlaces: [...['d1', 'd2', 'd3'].map((d) => enlace(d, 'queda')), ...(enlaces ?? [])],
      })
      const x = hacer(base, unirTerminos('queda', ['otro', 'otro-2']))
      const preferidas = ['d1', 'd2', 'd3'].filter((d) => seVeEn(x.calculo, d)[0] === 'queda*')
      const cambios = Object.fromEntries(Object.entries(x.cambios).filter(([k]) => k.startsWith('enlaces:')))
      return { preferidas, cambios }
    }
    const SI = (preferidaEn: number) => ({ preferida: true, preferidaEn })

    it('la que llega deja de serlo; de otra acepción, lo sigue siendo', () => {
      const x = unidos([enlace('d1', 'queda', SI(20)), enlace('d2', 'otro', SI(30)), enlace('d3', 'otro', SI(30))], { d3: 'otra' })
      expect(x).toEqual({ preferidas: ['d1', 'd3'], cambios: { 'enlaces:d2~otro': SIN_PREFERIDA } })
    })

    it('si no tenía, la del primero de los otros que tenga', () => {
      const x = unidos([enlace('d1', 'otro-2', SI(40)), enlace('d2', 'otro', SI(30))])
      expect(x).toEqual({ preferidas: ['d2'], cambios: { 'enlaces:d1~otro-2': SIN_PREFERIDA } })
      // Las que estaban apagadas allí siguen apagadas aquí: no hay nada que escribir.
      expect(unidos([enlace('d2', 'otro', SI(30)), enlace('d3', 'otro', SI(20))])).toEqual({ preferidas: ['d2'], cambios: {} })
    })

    it('las de un término que no se une no se tocan', () => {
      expect(unidos([enlace('d1', 'queda', SI(20)), enlace('d2', 'ajeno', SI(30)), enlace('d3', 'ajeno', SI(25))])).toEqual({ preferidas: ['d1'], cambios: {} })
      expect(unidos([enlace('d2', 'ajeno', SI(30))])).toEqual({ preferidas: [], cambios: {} })
    })

    it('la misma en los dos se queda como está', () => {
      expect(unidos([enlace('d1', 'queda', SI(30)), enlace('d1', 'otro', SI(20))])).toEqual({ preferidas: ['d1'], cambios: {} })
    })

    it('aunque la que se veía en el otro sea la misma y haya una más reciente apagada allí', () => {
      // En «otro» se veía d2; d3, de antes, estaba apagada. Sin quitarle la marca, saldría d3 al llegar los dos.
      const x = unidos([enlace('d1', 'queda', SI(12)), enlace('d2', 'otro', SI(20)), enlace('d3', 'otro', SI(15))])
      expect(x).toEqual({ preferidas: ['d1'], cambios: { 'enlaces:d2~otro': SIN_PREFERIDA, 'enlaces:d3~otro': SIN_PREFERIDA } })
    })

    it('aunque en el otro se hubiera dicho después que esa misma no lo era', () => {
      // La puso en «otro» sin marcarla (50), después de marcarla en «queda» (30): al verse juntas ganaría el «no».
      const x = unidos([enlace('d1', 'queda', SI(30)), enlace('d1', 'otro', { preferidaEn: 50 })])
      expect(x).toEqual({ preferidas: ['d1'], cambios: { 'enlaces:d1~queda': { preferidaEn: T } } })
    })

    it('ni al revés: en el que queda no era la preferida, pero no había otra', () => {
      const x = unidos([enlace('d1', 'queda', { preferidaEn: 50 }), enlace('d1', 'otro', SI(30))])
      expect(x).toEqual({ preferidas: ['d1'], cambios: { 'enlaces:d1~otro': { preferidaEn: T } } })
    })

    it('si no la tenía ninguno, ninguna: tampoco una que lo fue en el que queda, si otro aparato la había cambiado de término', () => {
      // Las dos venían de la versión 1. Manda la más reciente, y d1 se veía solo en «otro»; al llegar, vuelve a contar lo que se dijo en «queda».
      const x = unidos([enlace('d1', 'queda', { ...SI(30), segunV1: 15 }), enlace('d1', 'otro', { segunV1: 20 })])
      expect(x).toEqual({ preferidas: [], cambios: { 'enlaces:d1~queda': SIN_PREFERIDA } })
    })

    it('ni ninguna de dos que saldrían a la vez', () => {
      const x = unidos(['d1', 'd2'].flatMap((d, i) => [enlace(d, 'queda', { ...SI(30 + i), segunV1: 15 }), enlace(d, 'otro', { segunV1: 20 })]))
      expect(x).toEqual({ preferidas: [], cambios: { 'enlaces:d1~queda': SIN_PREFERIDA, 'enlaces:d2~queda': SIN_PREFERIDA } })
    })

    it('ni queda escondida debajo de la que se trae: saldría el aviso de que hay dos', () => {
      const x = unidos([enlace('d1', 'queda', { ...SI(30), segunV1: 15 }), enlace('d1', 'otro', { segunV1: 20 }), enlace('d2', 'otro', SI(35))])
      expect(x).toEqual({ preferidas: ['d2'], cambios: { 'enlaces:d1~queda': SIN_PREFERIDA } })
    })

    it('ni una quitada de los dos que se van, y que se ve solo para no quedarse sin término', () => {
      const quitado = { actualizadoEn: 40, borradoEn: 40 }
      const base = crudoCon({
        terminos: ['queda', 'otro', 'otro-2'].map((t) => termino(t)),
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', 'otro', { ...SI(30), ...quitado }), enlace('d1', 'otro-2', quitado)],
      })
      expect(seVeEn(ver(base), 'd1')).toEqual(['otro-2'])
      expect(seVeEn(hacer(base, unirTerminos('queda', ['otro', 'otro-2'])).calculo, 'd1')).toEqual(['queda'])
    })

    it('una que en el otro se veía solo para no quedarse sin término no tenía la marca a la vista: no hay nada que quitarle', () => {
      const sinNinguno = [enlace('d2', 'queda', { actualizadoEn: 15, borradoEn: 15 }), enlace('d2', 'otro', { ...SI(30), actualizadoEn: 40, borradoEn: 40 })]
      expect(unidos([enlace('d1', 'queda', SI(20)), ...sinNinguno])).toEqual({ preferidas: ['d1'], cambios: {} })
      // Y donde no había ninguna, tampoco la trae: se quitó, y vuelve sin ella.
      expect(unidos(sinNinguno)).toEqual({ preferidas: [], cambios: {} })
    })

    it('igual con lo que al otro le llegaba de uno que ya se le había unido', () => {
      const llega = enlace('d2', 'de-antes', SI(30))
      expect(unidos([llega])).toEqual({ preferidas: ['d2'], cambios: {} })
      // Se escribe en «de-antes», que es donde está la marca: en «otro», donde se veía, el dueño no la puso.
      expect(unidos([enlace('d1', 'queda', SI(20)), llega])).toEqual({ preferidas: ['d1'], cambios: { 'enlaces:d2~de-antes': SIN_PREFERIDA } })
      expect(unidos([enlace('d2', 'queda', { preferidaEn: 40 }), llega])).toEqual({ preferidas: ['d2'], cambios: { 'enlaces:d2~de-antes': { preferidaEn: T } } })
    })
  })
})

describe('Unir autores', () => {
  it('sus obras pasan al que queda, como autor o como quien las promulgó; las que no se ven, también', () => {
    const base = crudoCon({
      autores: [autor('a1'), autor('a2'), autor('a3')],
      obras: [
        obra('viva', { autorId: 'a2', promulgadoPorId: 'a3' }),
        borrada(obra('papelera', { promulgadoPorId: 'a2' }), 50),
        borrada(obra('vaciada', { autorId: 'a2' }), 50),
        obra('de-otro', { autorId: 'a1' }),
      ],
      marcas: [marca('obras', 'vaciada', 50)],
    })
    const x = hacer(base, unirAutores('a1', ['a2']))
    expect(x.cambios).toEqual({
      'obras:viva': { autorId: 'a1', ...SUYA },
      'obras:papelera': { promulgadoPorId: 'a1', ...SUYA },
      'obras:vaciada': { autorId: 'a1', ...SUYA },
      'autores:a1': SIGUE_VIVA,
      'autores:a2': A_LA_PAPELERA,
    })
    expect(hacer(base, unirAutores('a1', ['a2', 'a3'])).cambios['obras:viva']).toEqual({ autorId: 'a1', promulgadoPorId: 'a1', ...SUYA })
  })

  it('suma los tipos sin repetirlos, y recibe las fechas solo si no tiene', () => {
    const con = (tipos: string[], notaFechas: string) => crudoCon({
      autores: [autor('a1', { tipos, notaFechas }), autor('a2', { tipos: ['Papa', 'santo/a'] }), autor('a3', { tipos: ['papa'], notaFechas: 'fechas ficticias' })],
    })
    expect(hacer(con(['Santo/a'], 'nota ficticia'), unirAutores('a1', ['a2', 'a3'])).cambios['autores:a1']).toEqual({ tipos: ['Santo/a', 'Papa'], ...SUYA, ...SIGUE_VIVA })
    expect(hacer(con(['Santo/a', 'PAPA'], ' '), unirAutores('a1', ['a2', 'a3'])).cambios['autores:a1']).toEqual({ notaFechas: 'fechas ficticias', ...SUYA, ...SIGUE_VIVA })
    expect(hacer(con(['Santo/a', 'Papa'], 'nota ficticia'), unirAutores('a1', ['a2', 'a3'])).cambios['autores:a1'], 'si no recibe nada, no se escribe').toEqual(SIGUE_VIVA)
  })
})

describe('Unir obras', () => {
  const URL_1 = 'https://fuentes.invalid/uno'
  const URL_2 = 'https://fuentes.invalid/dos'
  const URL_3 = 'https://fuentes.invalid/tres'

  it('sus definiciones y sus ediciones pasan a la que queda; las que no se ven, también', () => {
    const base = crudoCon({
      terminos: [termino('t1')],
      obras: [obra('o1'), obra('o2')],
      ediciones: [edicion('e1', 'o2'), borrada(edicion('e2', 'o2'), 50), borrada(edicion('e3', 'o2'), 50), edicion('e4', 'o1')],
      definiciones: [
        definicion('viva', { obraId: 'o2', edicionId: 'e1' }),
        borrada(definicion('papelera', { obraId: 'o2', edicionId: 'e2' }), 50),
        borrada(definicion('vaciada', { obraId: 'o2' }), 50),
        definicion('de-la-otra', { obraId: 'o1' }),
      ],
      enlaces: ['viva', 'papelera', 'vaciada', 'de-la-otra'].map((d) => enlace(d, 't1')),
      marcas: [marca('ediciones', 'e3', 50), marca('definiciones', 'vaciada', 50)],
    })
    const pasa = { obraId: 'o1', ...SUYA }
    const x = hacer(base, unirObras('o1', ['o2']))
    expect(x.cambios).toEqual({
      'obras:o1': SIGUE_VIVA,
      'obras:o2': A_LA_PAPELERA,
      'ediciones:e1': pasa,
      'ediciones:e2': pasa,
      'ediciones:e3': pasa,
      // La fuente es la misma: si se había cotejado, sigue cotejada.
      'definiciones:viva': { ...pasa, contenidoEn: 10 },
      'definiciones:papelera': { ...pasa, contenidoEn: 10 },
      'definiciones:vaciada': { ...pasa, contenidoEn: 10 },
    })
    expect(x.calculo.visto.definiciones.get('viva')).toMatchObject({ obraId: 'o1', edicionId: 'e1' })

    const y = hacer(x.crudo, restaurar('definiciones', 'papelera'), T + 1)
    expect(y.calculo.visto.definiciones.get('papelera')).toMatchObject({ obraId: 'o1', edicionId: 'e2' })
    expect(situacion(y.calculo, 'obras', 'o2')).toBe('papelera')
  })

  describe('una edición que una definición de otra obra tiene guardada, porque cambió de obra mientras ella estaba en la papelera', () => {
    /** La definición, de o1, se ve sin edición: la suya está borrada, y es de la obra que se dice. */
    const conLaEdicionDe = (suObra: Id, ...marcas: Marca[]) =>
      crudoCon({
        terminos: [termino('t1')],
        obras: [obra('o1'), obra('o2'), obra('o3')],
        ediciones: [borrada(edicion('e1', suObra), 50)],
        definiciones: [definicion('d1', { obraId: 'o1', edicionId: 'e1' })],
        enlaces: [enlace('d1', 't1')],
        marcas,
      })
    const VACIADA = marca('ediciones', 'e1', 50)

    it.each([['o1', 'o2'], ['o2', 'o1']])('si se vació, no vuelve al unir las dos (queda %s): ella se queda sin edición', (queda, otra) => {
      const x = hacer(conLaEdicionDe('o2', VACIADA), unirObras(queda, [otra]))
      expect(situacion(x.calculo, 'ediciones', 'e1')).toBe('no se ve')
      expect(x.calculo.visto.definiciones.get('d1')).toMatchObject({ obraId: queda, edicionId: null, contenidoEn: 10 })
      expect(x.efecto.fichas.filter((f) => f.id === 'e1')).toEqual([])
    })

    it.each([['o1', 'o2'], ['o2', 'o1']])('si está en la papelera sin vaciar, vuelve a verse con ella (queda %s), «en uso», y se dice', (queda, otra) => {
      const x = hacer(conLaEdicionDe('o2'), unirObras(queda, [otra]))
      expect(x.calculo.visto.definiciones.get('d1')).toMatchObject({ obraId: queda, edicionId: 'e1' })
      expect(x.efecto.fichas).toContainEqual(expect.objectContaining({ id: 'e1', antes: 'papelera', despues: 'en uso' }))
    })

    it.each([['o1', 'o2'], ['o2', 'o1']])('si se vació y es de una que no se une, sigue guardada como estaba (queda %s)', (queda, otra) => {
      const x = hacer(conLaEdicionDe('o3', VACIADA), unirObras(queda, [otra]))
      expect(x.crudo.definiciones.get('d1')).toMatchObject({ obraId: queda, edicionId: 'e1' })
      expect(x.calculo.visto.definiciones.get('d1')).toMatchObject({ obraId: queda, edicionId: null })
    })
  })

  it('cuándo cambió lo que se coteja se conserva también si ya constaba', () => {
    const base = crudoCon({ terminos: [termino('t1')], obras: [obra('o1'), obra('o2')], definiciones: [definicion('d1', { obraId: 'o2', contenidoEn: 5 })], enlaces: [enlace('d1', 't1')] })
    expect(hacer(base, unirObras('o1', ['o2'])).cambios['definiciones:d1']).toEqual({ obraId: 'o1', ...SUYA })
  })

  describe('la que queda recibe los datos que le faltan', () => {
    const completa = { tipoDocumento: 'Carta', fecha: FECHA, notaFecha: 'nota ficticia', idiomaOriginal: 'latín', url: URL_2, promulgadoPorId: 'a1' }
    const recibe = (queda: Parameters<typeof obra>[1], ...otras: Parameters<typeof obra>[1][]) => {
      const base = crudoCon({ autores: [autor('a1'), autor('a2')], obras: [obra('o1', queda), ...otras.map((o, i) => obra(`o${i + 2}`, o))] })
      const { actualizadoEn: _, existeEn: _e, ...datos } = hacer(base, unirObras('o1', otras.map((_o, i) => `o${i + 2}`))).cambios['obras:o1'] as Record<string, unknown>
      return datos
    }

    it('todos, de la primera de las otras que tenga cada uno', () => {
      expect(recibe({}, completa)).toEqual(completa)
      expect(recibe({ tipoDocumento: ' ' }, { idiomaOriginal: 'griego' }, completa)).toEqual({ ...completa, idiomaOriginal: 'griego' })
    })

    it('los que tiene se quedan', () => {
      expect(recibe({ ...completa, tipoDocumento: 'Decreto', fecha: OTRA_FECHA, notaFecha: 'otra nota', idiomaOriginal: 'griego', url: URL_1, promulgadoPorId: 'a2' }, completa)).toEqual({})
    })

    it('la nota de la fecha, solo con su fecha', () => {
      expect(recibe({ fecha: FECHA }, completa)).toMatchObject({ notaFecha: 'nota ficticia' }) // dicen la misma
      expect(recibe({ fecha: OTRA_FECHA }, completa)).not.toHaveProperty('notaFecha')
      expect(recibe({ notaFecha: 'otra nota' }, completa)).toMatchObject({ fecha: FECHA })
      expect(recibe({ notaFecha: 'otra nota' }, completa)).not.toHaveProperty('notaFecha')
    })
  })

  describe('ninguna definición cambia la URL ni la fecha que muestra', () => {
    /** Dos obras; la definición es de o2, que se une a o1. Lo que cambia en ella, y lo que muestra después. */
    const llega = (queda: Parameters<typeof obra>[1], otra: Parameters<typeof obra>[1], d: Parameters<typeof definicion>[1] = {}, e: Parameters<typeof edicion>[2] = {}) => {
      const base = crudoCon({
        terminos: [termino('t1')],
        obras: [obra('o1', queda), obra('o2', otra)],
        ediciones: [edicion('e1', 'o2', e)],
        definiciones: [definicion('d1', { obraId: 'o2', ...d })],
        enlaces: [enlace('d1', 't1')],
      })
      const { obraId: _, actualizadoEn: _a, contenidoEn: _c, ...suyos } = hacer(base, unirObras('o1', ['o2'])).cambios['definiciones:d1'] as Record<string, unknown>
      return suyos
    }

    it('las que tomaba de su obra pasan a ser suyas si las de la que queda son otras', () => {
      expect(llega({ url: URL_1, fecha: FECHA }, { url: URL_2, fecha: OTRA_FECHA })).toEqual({ url: URL_2, fecha: OTRA_FECHA })
      expect(llega({ url: URL_1, fecha: FECHA }, { url: URL_1, fecha: { ...FECHA } })).toEqual({})
      expect(llega({}, { url: URL_2, fecha: OTRA_FECHA }), 'la que queda las recibe').toEqual({})
    })

    it('las que ya eran suyas no se tocan', () => {
      expect(llega({ url: URL_1, fecha: FECHA }, { url: URL_2, fecha: OTRA_FECHA }, { url: URL_3, fecha: FECHA })).toEqual({})
    })

    it('la de su edición, tampoco: la edición pasa con ella, esté donde esté', () => {
      expect(llega({ url: URL_1 }, { url: URL_2 }, { edicionId: 'e1' }, { url: URL_3 })).toEqual({})
      expect(llega({ url: URL_1 }, { url: URL_2 }, { edicionId: 'e1' }, { url: URL_3, existeEn: 50, borradoEn: 50 })).toEqual({})
      expect(llega({ url: URL_1 }, { url: URL_2 }, { edicionId: 'e1' }), 'si la edición no tiene, mostraba la de su obra').toEqual({ url: URL_2 })
      expect(llega({ url: URL_1 }, { url: URL_2 }, { edicionId: 'e9' }), 'ni si la edición no está').toEqual({ url: URL_2 })
    })

    it.each([URL_2, ''])('la de una edición que ya había pasado a la que queda es la suya (la de su obra: «%s»)', (url) => {
      // Otro aparato las unió antes, y a la vez aquí se cambió la definición: apunta a la obra de antes, y su edición ya es de la otra.
      const base = crudoCon({
        terminos: [termino('t1')],
        obras: [obra('o1', { url: URL_1 }), obra('o2', { url })],
        ediciones: [edicion('e1', 'o1', { url: URL_3 })],
        definiciones: [definicion('d1', { obraId: 'o2', edicionId: 'e1' })],
        enlaces: [enlace('d1', 't1')],
      })
      const x = hacer(base, unirObras('o1', ['o2']))
      expect(x.cambios['definiciones:d1']).toEqual({ obraId: 'o1', contenidoEn: 10, ...SUYA })
      expect(x.calculo.visto.definiciones.get('d1')).toMatchObject({ obraId: 'o1', edicionId: 'e1', url: '' })
    })

    it('la de una edición vaciada de la que queda no es la suya: se queda sin edición, y conserva la que mostraba, que era la de su obra', () => {
      const base = crudoCon({
        terminos: [termino('t1')],
        obras: [obra('o1', { url: URL_1 }), obra('o2', { url: URL_2 })],
        ediciones: [borrada(edicion('e1', 'o1', { url: URL_3 }), 50)],
        definiciones: [definicion('d1', { obraId: 'o2', edicionId: 'e1' })],
        enlaces: [enlace('d1', 't1')],
        marcas: [marca('ediciones', 'e1', 50)],
      })
      expect(hacer(base, unirObras('o1', ['o2'])).cambios['definiciones:d1']).toEqual({ obraId: 'o1', edicionId: null, url: URL_2, contenidoEn: 10, ...SUYA })
    })
  })

  describe('una definición sin URL no puede pasar a mostrar la de la obra', () => {
    const obras = (lista: { url?: string; definiciones?: number; enPapelera?: number }[]): Crudo => {
      const definiciones = lista.flatMap(({ definiciones: n = 0, enPapelera = 0 }, i) =>
        Array.from({ length: n }, (_, k) => {
          const d = definicion(`d${i + 1}-${k}`, { obraId: `o${i + 1}` })
          return k < enPapelera ? borrada(d, 50) : d
        }),
      )
      return crudoCon({ terminos: [termino('t1')], obras: lista.map(({ url = '' }, i) => obra(`o${i + 1}`, { url })), definiciones, enlaces: definiciones.map((d) => enlace(d.id, 't1')) })
    }

    it('si la que queda tiene URL y le llegarían: no se une, y se dice cuál conservar', () => {
      for (const laOtra of [['o2'], ['o2', 'o1', 'o2']]) {
        seNiega(
          obras([{ url: URL_1 }, { definiciones: 1, enPapelera: 1 }]),
          unirObras('o1', laOtra),
          'No se puede conservar el que tiene enlace: 1 definición del otro documento no tiene enlace (1 está en la papelera) y, al pasar a este, parecería que se consultó en su enlace. ' +
            'Elige conservar el que no tiene enlace: las definiciones que usan un enlace lo conservarán.',
        )
      }
      seNiega(
        obras([{ url: URL_1 }, { definiciones: 3, enPapelera: 2 }, {}]),
        unirObras('o1', ['o2', 'o3']),
        'No se puede conservar el que tiene enlace: 3 definiciones de los otros documentos no tienen enlace (2 están en la papelera) y, al pasar a este, parecería que se consultaron en su enlace. ' +
          'Elige conservar uno de los que no tienen enlace: las definiciones que usan un enlace lo conservarán.',
      )
      seNiega(
        obras([{ url: URL_1 }, { url: URL_2 }, { definiciones: 1 }]),
        unirObras('o1', ['o2', 'o3']),
        'No se puede conservar un documento con enlace: 1 definición de los otros documentos no tiene enlace y, al pasar a este, parecería que se consultó en su enlace. ' +
          'Elige conservar el que no tiene enlace: las definiciones que usan un enlace lo conservarán.',
      )
    })

    it('la de su edición vale; la de una edición de otra obra, que no se ve, no; y la de una vaciada de otra de las que se unen, tampoco', () => {
      const con = (e: ReturnType<typeof edicion>, ...marcas: Marca[]) => crudoCon({
        terminos: [termino('t1')],
        obras: [obra('o1', { url: URL_1 }), obra('o2'), obra('o3')],
        ediciones: [e],
        definiciones: [definicion('d1', { obraId: 'o2', edicionId: 'e1' })],
        enlaces: [enlace('d1', 't1')],
        marcas,
      })
      expect(hacer(con(edicion('e1', 'o2', { url: URL_3 })), unirObras('o1', ['o2'])).calculo.visto.definiciones.get('d1')).toMatchObject({ obraId: 'o1', edicionId: 'e1', url: '' })
      const frase =
        'No se puede conservar el que tiene enlace: 1 definición del otro documento no tiene enlace y, al pasar a este, parecería que se consultó en su enlace. ' +
        'Elige conservar el que no tiene enlace: las definiciones que usan un enlace lo conservarán.'
      seNiega(con(edicion('e1', 'o3', { url: URL_3 })), unirObras('o1', ['o2']), frase)
      seNiega(con(edicion('e1', 'o2')), unirObras('o1', ['o2']), frase)
      const deLaQueQueda = edicion('e1', 'o1', { url: URL_3 })
      expect(hacer(con(deLaQueQueda), unirObras('o1', ['o2'])).calculo.visto.definiciones.get('d1')).toMatchObject({ obraId: 'o1', edicionId: 'e1', url: '' })
      seNiega(con(borrada(deLaQueQueda, 50), marca('ediciones', 'e1', 50)), unirObras('o1', ['o2']), frase)
    })

    it('si la que queda no tiene, no la recibe; las definiciones que la mostraban la conservan como suya', () => {
      const base = obras([{ definiciones: 1 }, { url: URL_2, definiciones: 1 }])
      const x = hacer(base, unirObras('o1', ['o2']))
      expect(x.cambios['obras:o1']).toEqual(SIGUE_VIVA)
      expect(x.cambios['definiciones:d2-0']).toMatchObject({ obraId: 'o1', url: URL_2 })
      expect(x.cambios).not.toHaveProperty('definiciones:d1-0')
    })

    it('las suyas no cuentan para conservar una con URL: ya la mostraban. Las vaciadas, tampoco: el dueño no las ve', () => {
      expect(hacer(obras([{ url: URL_1, definiciones: 1 }, {}]), unirObras('o1', ['o2'])).cambios).toEqual({ 'obras:o1': SIGUE_VIVA, 'obras:o2': A_LA_PAPELERA })
      const base = obras([{ url: URL_1 }, { definiciones: 1, enPapelera: 1 }])
      const vaciada = { ...base, marcas: new Map([['d2-0', marca('definiciones', 'd2-0', 50)]]) }
      expect(hacer(vaciada, unirObras('o1', ['o2'])).cambios['obras:o1']).toEqual(SIGUE_VIVA)
    })
  })
})

describe('Unir: después', () => {
  // Cuál de los dos unidos se mira antes depende de su identificador: no puede notarse.
  it.each([['a', 'b'], ['b', 'a']])('lo que se quitó del que queda no vuelve al unir el término del otro lado (%s y %s)', (x, y) => {
    const base = crudoCon({ terminos: [x, y, 'n', 'z', 'w'].map((t) => termino(t)), familias: [familia(x, y), familia(x, 'w')], expresiones: [expresion(x, y)] })
    const gestos = [unirTerminos('n', [x]), quitarExpresion('n', y), sacarDeFamilia('n'), unirTerminos('z', [y])]
    const { calculo } = gestos.reduce((h, gesto, i) => hacer(h.crudo, gesto, T + i), { crudo: base } as Hecho)
    const { palabrasDe, familiaDe } = crearConsultas(calculo)
    expect([palabrasDe('n'), familiaDe('n'), familiaDe('z')]).toEqual([[], [], ['w']])
  })

  it.each([
    ['marcar allí otra preferida, y entonces vuelve sin la marca', fijarPreferida('d2', 't2', true), ['t1']],
    ['quitarla de allí', cambiarTerminosDe('d1', { poner: ['t3'], quitar: ['t2'] }), ['t1*', 't3']],
  ])('al restaurar un término recupera lo suyo, también si venía de la versión 1 y se tocó en el que queda: %s', (_, gesto, vuelveEn) => {
    const base = crudoCon({
      terminos: [termino('t1'), termino('t2'), termino('t3')],
      definiciones: [definicion('d1'), definicion('d2')],
      enlaces: [enlace('d1', 't1', { preferida: true, segunV1: 20 }), enlace('d2', 't2', { segunV1: 20 })],
    })
    const tocada = hacer(hacer(base, unirTerminos('t2', ['t1'])).crudo, gesto, T + 1)
    expect(seVeEn(hacer(tocada.crudo, restaurar('terminos', 't1'), T + 2).calculo, 'd1')).toEqual(vuelveEn)
  })

  it('restaurar la que se fue la devuelve sola: lo que dio se queda en la otra', () => {
    const base = crudoCon({ autores: [autor('a1'), autor('a2')], obras: [obra('o1', { autorId: 'a2' })] })
    const x = hacer(hacer(base, unirAutores('a1', ['a2'])).crudo, restaurar('autores', 'a2'), T + 1)
    expect(x.cambios).toEqual({ 'autores:a2': { ...VIVA, existeEn: T + 1 } })
    expect(x.calculo.visto.obras.get('o1')?.autorId).toBe('a1')
  })

  it('la definición que era la preferida en los dos se ve una vez', () => {
    const base = crudoCon({
      terminos: [termino('t1'), termino('t2')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't1', { preferida: true, preferidaEn: 20 }), enlace('d1', 't2', { preferida: true, preferidaEn: 30 })],
    })
    expect(seVeEn(hacer(base, unirTerminos('t1', ['t2'])).calculo, 'd1')).toEqual(['t1*'])
  })
})
