import { describe, expect, it } from 'vitest'
import type { Ref } from '../../../src/dominio/biblia/libros'
import type { Id } from '../../../src/dominio/tipos'
import {
  cambiarTerminosDe,
  crearTerminos,
  EN_LA_PAPELERA,
  fijarPreferida,
  ponerExpresion,
  ponerVersiculo,
  quitarExpresion,
  quitarVersiculo,
  reabrirCapitulo,
  restaurar,
  sacarDeFamilia,
  terminarCapitulo,
  unirFamilia,
  type PlanTerminos,
} from '../../../src/datos/nucleo/gestos'
import { crearConsultas } from '../../../src/datos/nucleo/consultas'
import type { Crudo, DefinicionGuardada, Enlace, Termino } from '../../../src/datos/nucleo/tipos'
import { borrada, capitulo, crudoCon, definicion, enlace, expresion, familia, termino, versiculo } from './ayudas'
import { hacer, noHaceNada, PREFERIDA, seNiega, SIGUE_VIVA, SIN_PREFERIDA, T, VIVA } from './ayudas-gestos'
import { seVeEn, situacion, ver } from './ayudas-vista'

const quitado = { actualizadoEn: 50, borradoEn: 50 }
const DE_AHORA = { actualizadoEn: T }
const QUITADO_AHORA = { actualizadoEn: T, borradoEn: T }
const PUESTO_AHORA = { actualizadoEn: T, borradoEn: null }

const YA_NO_ESTA = 'No se encontró lo que intentas modificar: quizá se borró en otra pestaña.'
const ELEGIDO_AUSENTE = 'El término elegido ya no existe: quizá se borró en otra pestaña. Elige otro.'
const ELEGIDO_BORRADO = 'El término elegido está en la papelera: restáuralo o elige otro.'
const SIN_TERMINO = 'Una definición necesita al menos un término.'
const ES_EL_MISMO = 'Es el mismo término: elige otro.'

/** t2 está en la papelera y se ve solo porque d9 lo usa; t3, en la papelera. */
const conLoDeLaPapelera = crudoCon({
  terminos: [termino('t1'), borrada(termino('t2'), 50), borrada(termino('t3'), 50), termino('t4')],
  definiciones: [definicion('d1'), definicion('d2'), borrada(definicion('d3'), 50), definicion('d9', { existeEn: 60 })],
  enlaces: [enlace('d1', 't1'), enlace('d2', 't1'), enlace('d9', 't2'), enlace('d3', 't1')],
})

describe('Los términos de una definición', () => {
  const base = crudoCon({
    terminos: [termino('t1'), termino('t2'), termino('t3')],
    definiciones: [definicion('d1')],
    enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d1', 't2', { ...quitado, preferida: true })],
  })

  it('poner uno: su enlace, y la definición queda viva', () => {
    const x = hacer(base, cambiarTerminosDe('d1', { poner: ['t3'], quitar: [] }))
    expect(x.cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t3': enlace('d1', 't3', { actualizadoEn: T, preferidaEn: 0 }) })
    expect(seVeEn(x.calculo, 'd1')).toEqual(['t1*', 't3'])
  })

  it('poner uno que estaba quitado: vuelve sin ser la preferida, aunque lo fuera', () => {
    const x = hacer(base, cambiarTerminosDe('d1', { poner: ['t2'], quitar: [] }))
    expect(x.cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t2': { ...PUESTO_AHORA, ...SIN_PREFERIDA } })
    // Si no lo era, de eso no se dice nada: quizá en otro aparato la han marcado mientras.
    const nuncaLoFue = {
      ...base,
      definiciones: new Map(base.definiciones).set('d2', definicion('d2')),
      enlaces: new Map(base.enlaces).set('d1~t3', enlace('d1', 't3', quitado)).set('d2~t3', enlace('d2', 't3', { preferida: true })),
    }
    expect(hacer(nuncaLoFue, cambiarTerminosDe('d1', { poner: ['t3'], quitar: [] })).cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t3': PUESTO_AHORA })
  })

  it('tampoco si la marca la traía un término unido a ese', () => {
    const unidos = crudoCon({
      terminos: [termino('queda'), borrada(termino('otro'), 50, 'queda'), termino('t1')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'otro', { preferida: true, preferidaEn: 30 }), enlace('d1', 'queda'), enlace('d1', 't1')],
    })
    expect(seVeEn(ver(unidos), 'd1')).toEqual(['queda*', 't1'])
    const sinEl = hacer(unidos, cambiarTerminosDe('d1', { poner: [], quitar: ['queda'] }))
    expect(seVeEn(hacer(sinEl.crudo, cambiarTerminosDe('d1', { poner: ['queda'], quitar: [] }), T + 1).calculo, 'd1')).toEqual(['queda', 't1'])
  })

  it('y si la marca que traía el unido ya no contaba, de eso tampoco se dice nada', () => {
    const unidos = crudoCon({
      terminos: [termino('queda'), borrada(termino('otro'), 50, 'queda'), termino('t1')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'otro', { preferida: true, preferidaEn: 30 }), enlace('d1', 'queda', { ...quitado, preferidaEn: 40 }), enlace('d1', 't1')],
    })
    const x = hacer(unidos, cambiarTerminosDe('d1', { poner: ['queda'], quitar: [] }))
    expect(x.cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~queda': PUESTO_AHORA })
    expect(seVeEn(x.calculo, 'd1')).toEqual(['queda', 't1'])
  })

  it('quitar y poner a la vez: cambiarla de término', () => {
    const x = hacer(base, cambiarTerminosDe('d1', { poner: ['t3'], quitar: ['t1'] }))
    expect(x.cambios).toMatchObject({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t1': QUITADO_AHORA, 'enlaces:d1~t3': PUESTO_AHORA })
    expect(seVeEn(x.calculo, 'd1')).toEqual(['t3'])
  })

  it('quitar el último no se puede', () => {
    seNiega(base, cambiarTerminosDe('d1', { poner: [], quitar: ['t1'] }), SIN_TERMINO)
  })

  it('ni quitar el último que se ve, aunque le quede uno que está en la papelera', () => {
    const conOtro = crudoCon({ terminos: [termino('t1'), borrada(termino('t2'), 50)], definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1'), enlace('d1', 't2')] })
    seNiega(conOtro, cambiarTerminosDe('d1', { poner: [], quitar: ['t1'] }), SIN_TERMINO)
  })

  it('poner uno que ya está o quitar uno que no está, nada; ni quitar uno y volver a ponerlo a la vez', () => {
    noHaceNada(base, cambiarTerminosDe('d1', { poner: ['t1'], quitar: ['t2', 't3', 't9'] }))
    noHaceNada(base, cambiarTerminosDe('d1', { poner: ['t1'], quitar: ['t1'] }))
  })

  it('un término que se ve solo porque otra lo usa se puede poner; uno de la papelera, no', () => {
    const x = hacer(conLoDeLaPapelera, cambiarTerminosDe('d1', { poner: ['t2'], quitar: [] }))
    expect(seVeEn(x.calculo, 'd1')).toEqual(['t1', 't2'])
    expect(situacion(x.calculo, 'terminos', 't2')).toBe('en uso')
    seNiega(conLoDeLaPapelera, cambiarTerminosDe('d1', { poner: ['t3'], quitar: [] }), ELEGIDO_BORRADO)
    seNiega(conLoDeLaPapelera, cambiarTerminosDe('d1', { poner: ['t99'], quitar: [] }), ELEGIDO_AUSENTE)
  })

  it('una definición de la papelera, o que ya no está', () => {
    seNiega(conLoDeLaPapelera, cambiarTerminosDe('d3', { poner: ['t4'], quitar: [] }), EN_LA_PAPELERA)
    seNiega(conLoDeLaPapelera, cambiarTerminosDe('d99', { poner: ['t4'], quitar: [] }), YA_NO_ESTA)
  })

  it('en el que queda de una unión, lo que llega del unido se quita ahí, y el del unido no se toca', () => {
    const unidos = crudoCon({
      terminos: [termino('queda'), borrada(termino('otro'), 50, 'queda'), termino('t1')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'otro', { nombre: 'nombre de entonces' })],
    })
    const x = hacer(unidos, cambiarTerminosDe('d1', { poner: ['t1'], quitar: ['queda'] }))
    expect(x.cambios).toEqual({
      'definiciones:d1': SIGUE_VIVA,
      'enlaces:d1~queda': enlace('d1', 'queda', { nombre: 'nombre de entonces', ...QUITADO_AHORA }),
      'enlaces:d1~t1': enlace('d1', 't1', { actualizadoEn: T, preferidaEn: 0 }),
    })
    expect(seVeEn(x.calculo, 'd1')).toEqual(['t1'])
  })

  it('una definición de la que no constaba ninguno: con el primero que se le pone, deja de verse en el que se le había supuesto', () => {
    const sinNinguno = crudoCon({ terminos: [termino('t1')], definiciones: [definicion('d1')] })
    expect(seVeEn(ver(sinNinguno), 'd1')).toEqual(['p-d1'])
    const x = hacer(sinNinguno, cambiarTerminosDe('d1', { poner: ['t1'], quitar: [] }))
    expect(x.cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t1': enlace('d1', 't1', { actualizadoEn: T, preferidaEn: 0 }) })
    expect(seVeEn(x.calculo, 'd1')).toEqual(['t1'])
  })

  it('y lo mismo si el dueño había restaurado ese término: lo supuesto no se guarda, y el efecto dice que deja de verse en él', () => {
    const restaurado = crudoCon({ terminos: [termino('p-d1', { nombre: 'ficticio con nombre' }), termino('t1')], definiciones: [definicion('d1')] })
    expect(seVeEn(ver(restaurado), 'd1')).toEqual(['p-d1'])
    const x = hacer(restaurado, cambiarTerminosDe('d1', { poner: ['t1'], quitar: [] }))
    expect(x.cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t1': enlace('d1', 't1', { actualizadoEn: T, preferidaEn: 0 }) })
    expect(seVeEn(x.calculo, 'd1')).toEqual(['t1'])
    expect(situacion(x.calculo, 'terminos', 'p-d1')).toBe('viva')
    expect(x.efecto.enlaces).toEqual([
      { definicionId: 'd1', terminoId: 'p-d1', aparece: false },
      { definicionId: 'd1', terminoId: 't1', aparece: true },
    ])
  })

  it('marcarla como preferida en el término que se le había supuesto guarda ese enlace, y ya es suyo de verdad', () => {
    const restaurado = crudoCon({ terminos: [termino('p-d1', { nombre: 'ficticio con nombre' }), termino('t1')], definiciones: [definicion('d1')] })
    const marcada = hacer(restaurado, fijarPreferida('d1', 'p-d1', true))
    expect(marcada.cambios).toEqual({
      'definiciones:d1': SIGUE_VIVA,
      'enlaces:d1~p-d1': enlace('d1', 'p-d1', { nombre: 'Término sin nombre (recuperado)', actualizadoEn: T, preferida: true, preferidaEn: T }),
    })
    const x = hacer(marcada.crudo, cambiarTerminosDe('d1', { poner: ['t1'], quitar: [] }), T + 1)
    expect(seVeEn(x.calculo, 'd1')).toEqual(['p-d1*', 't1'])
  })
})

describe('La preferida', () => {
  const base = crudoCon({
    terminos: [termino('t1'), termino('t2')],
    definiciones: [definicion('d1'), definicion('d2')],
    enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d1', 't2'), enlace('d2', 't1'), enlace('d2', 't2', { preferida: true })],
  })

  it('marcarla: su enlace, los dos registros; la definición, viva; y la que había deja de serlo, solo en ese término', () => {
    const x = hacer(base, fijarPreferida('d2', 't1', true))
    expect(x.cambios).toEqual({ 'definiciones:d2': SIGUE_VIVA, 'enlaces:d2~t1': { ...DE_AHORA, ...PREFERIDA }, 'enlaces:d1~t1': SIN_PREFERIDA })
    expect([seVeEn(x.calculo, 'd1'), seVeEn(x.calculo, 'd2')]).toEqual([['t1', 't2'], ['t1*', 't2*']])
  })

  it('desmarcarla: su enlace, los dos registros; no pasa a serlo ninguna otra', () => {
    const x = hacer(base, fijarPreferida('d1', 't1', false))
    expect(x.cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t1': { ...DE_AHORA, ...SIN_PREFERIDA } })
    expect(x.efecto.preferidas).toEqual([{ terminoId: 't1', acepcion: '', antes: 'd1', despues: null }])
  })

  it('si ya está así, nada', () => {
    noHaceNada(base, fijarPreferida('d1', 't1', true))
    noHaceNada(base, fijarPreferida('d2', 't1', false))
  })

  it('marcar la que ya se ve, si hay otras marcadas en su sitio, les quita la marca a esas: así se quita el aviso', () => {
    const dos = crudoCon({
      terminos: [termino('t1')],
      definiciones: [definicion('d1'), definicion('d2'), definicion('d3')],
      enlaces: [enlace('d1', 't1', { preferida: true, preferidaEn: 30 }), enlace('d2', 't1', { preferida: true, preferidaEn: 20 }), enlace('d3', 't1')],
    })
    expect(ver(dos).derivado.avisos.map((a) => a.clase)).toEqual(['preferidas'])
    const x = hacer(dos, fijarPreferida('d1', 't1', true))
    expect(x.cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t1': { ...DE_AHORA, preferidaEn: T }, 'enlaces:d2~t1': SIN_PREFERIDA })
    expect([seVeEn(x.calculo, 'd1'), x.calculo.derivado.avisos, x.efecto.preferidas]).toEqual([['t1*'], [], []])
    noHaceNada(x.crudo, fijarPreferida('d1', 't1', true))
  })

  it('en un término que solo se ve porque ella lo usa, se puede', () => {
    expect(seVeEn(hacer(conLoDeLaPapelera, fijarPreferida('d9', 't2', true)).calculo, 'd9')).toEqual(['t2*'])
  })

  describe('en un término «en uso» que tiene otra marcada que no se ve, porque sigue con él', () => {
    /** «t1» está en la papelera y se ve porque «d2» lo usa. «d1», marcada desde antes, no sale en él. */
    const enUso = (cosas: { terminos?: Termino[]; definiciones?: DefinicionGuardada[]; enlaces: Enlace[] }) =>
      crudoCon({
        terminos: [borrada(termino('t1'), 50), ...(cosas.terminos ?? [])],
        definiciones: [definicion('d2', { existeEn: 60 }), ...(cosas.definiciones ?? [definicion('d1')])],
        enlaces: [enlace('d2', 't1'), ...cosas.enlaces],
      })
    const MARCADA = { 'definiciones:d2': SIGUE_VIVA, 'enlaces:d2~t1': { ...DE_AHORA, ...PREFERIDA } }
    /** Dónde se ve cada una, y los avisos, después de marcar «d2» y restaurar «t1». */
    const alRestaurarlo = (marcada: Crudo) => {
      const { calculo } = hacer(marcada, restaurar('terminos', 't1'), T + 1)
      return [seVeEn(calculo, 'd1'), seVeEn(calculo, 'd2'), calculo.derivado.avisos]
    }

    it('a la que está en la papelera con él se le quita la marca, sin sacarla de allí: al restaurarlo no hay dos', () => {
      const x = hacer(enUso({ enlaces: [enlace('d1', 't1', { preferida: true })] }), fijarPreferida('d2', 't1', true))
      expect(x.cambios).toEqual({ ...MARCADA, 'enlaces:d1~t1': SIN_PREFERIDA })
      expect(situacion(x.calculo, 'definiciones', 'd1')).toBe('papelera')
      expect(alRestaurarlo(x.crudo)).toEqual([['t1'], ['t1*'], []])
    })

    it('y a la que él tiene sin enseñar, porque ya se ve en otro término: sigue puesta en él', () => {
      const oculta = enUso({ terminos: [termino('t2')], enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d1', 't2')] })
      expect(ver(oculta).derivado.ocultos.get('t1')).toEqual(['enlaces:d1~t1'])
      const x = hacer(oculta, fijarPreferida('d2', 't1', true))
      expect(x.cambios).toEqual({ ...MARCADA, 'enlaces:d1~t1': SIN_PREFERIDA })
      expect(alRestaurarlo(x.crudo)).toEqual([['t1', 't2'], ['t1*'], []])
    })

    it('si esa llega de un término unido a él, se escribe entera y puesta, que es como está: quitada, al restaurarlo ya no saldría en él', () => {
      const unidos = enUso({
        terminos: [borrada(termino('otro'), 30, 't1'), termino('t2')],
        enlaces: [enlace('d1', 'otro', { preferida: true }), enlace('d1', 't2')],
      })
      expect(ver(unidos).derivado.ocultos.get('t1')).toEqual(['enlaces:d1~t1'])
      const x = hacer(unidos, fijarPreferida('d2', 't1', true))
      expect(x.cambios).toEqual({ ...MARCADA, 'enlaces:d1~t1': enlace('d1', 't1', { nombre: 'palabra ficticia otro', ...SIN_PREFERIDA }) })
      expect(alRestaurarlo(x.crudo)).toEqual([['t1', 't2'], ['t1*'], []])
    })

    it('solo a esas: ni a la de otra acepción, ni a la que el dueño mandó a la papelera a mano', () => {
      const otras = enUso({
        definiciones: [definicion('d1', { acepcion: 'otra' }), borrada(definicion('d3'), 40)],
        enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d3', 't1', { preferida: true })],
      })
      expect(hacer(otras, fijarPreferida('d2', 't1', true)).cambios).toEqual(MARCADA)
    })
  })

  it('en uno en el que no se ve, no; ni una definición de la papelera', () => {
    seNiega(base, fijarPreferida('d1', 't9', true), YA_NO_ESTA)
    seNiega(conLoDeLaPapelera, fijarPreferida('d1', 't4', true), YA_NO_ESTA)
    seNiega(conLoDeLaPapelera, fijarPreferida('d3', 't1', true), EN_LA_PAPELERA)
    seNiega(conLoDeLaPapelera, fijarPreferida('d99', 't1', true), YA_NO_ESTA)
  })
})

describe('Los versículos', () => {
  const REF: Ref = { libro: 'lucas', capitulo: 1, versiculo: '2' }
  const con = (...versiculos: ReturnType<typeof versiculo>[]) => crudoCon({ terminos: [termino('t1')], versiculos })
  const tal = versiculo('t1', '2')
  const otra = versiculo('t1', '2', { otraForma: true })

  it('poner uno, tal cual o en otra forma: solo ese apunte', () => {
    expect(hacer(con(), ponerVersiculo('t1', REF, false)).cambios).toEqual({ 'versiculos:t1~lucas.1.2': { ...tal, actualizadoEn: T } })
    expect(hacer(con(), ponerVersiculo('t1', REF, true)).cambios).toEqual({ 'versiculos:t1~lucas.1.2~otra': { ...otra, actualizadoEn: T } })
    expect(hacer(con({ ...tal, ...quitado }), ponerVersiculo('t1', REF, false)).cambios).toEqual({ 'versiculos:t1~lucas.1.2': PUESTO_AHORA })
  })

  it('si constaba en otra forma, ahora consta tal cual; y al revés', () => {
    const x = hacer(con(otra), ponerVersiculo('t1', REF, false))
    expect(x.cambios).toEqual({ 'versiculos:t1~lucas.1.2': { ...tal, actualizadoEn: T }, 'versiculos:t1~lucas.1.2~otra': QUITADO_AHORA })
    expect(x.efecto.versiculos).toEqual([{ ...REF, terminoId: 't1', antes: 'otra', despues: 'misma' }])
    const y = hacer(con(tal), ponerVersiculo('t1', REF, true))
    expect(y.cambios).toEqual({ 'versiculos:t1~lucas.1.2~otra': { ...otra, actualizadoEn: T }, 'versiculos:t1~lucas.1.2': QUITADO_AHORA })
    expect(y.efecto.versiculos).toEqual([{ ...REF, terminoId: 't1', antes: 'misma', despues: 'otra' }])
  })

  it('si constaba de las dos (cada aparato puso una), queda solo la que se dice', () => {
    expect(hacer(con(tal, otra), ponerVersiculo('t1', REF, false)).cambios).toEqual({ 'versiculos:t1~lucas.1.2~otra': QUITADO_AHORA })
    expect(hacer(con(tal, otra), ponerVersiculo('t1', REF, true)).cambios).toEqual({ 'versiculos:t1~lucas.1.2': QUITADO_AHORA })
  })

  it('si ya constaba así, nada', () => {
    noHaceNada(con(tal), ponerVersiculo('t1', REF, false))
    noHaceNada(con(otra), ponerVersiculo('t1', REF, true))
  })

  it('quitarlo: el término deja de estar en él, de ninguna forma', () => {
    expect(hacer(con(tal, versiculo('t1', '3')), quitarVersiculo('t1', REF)).cambios).toEqual({ 'versiculos:t1~lucas.1.2': QUITADO_AHORA })
    const x = hacer(con(tal, otra), quitarVersiculo('t1', REF))
    expect(x.cambios).toEqual({ 'versiculos:t1~lucas.1.2': QUITADO_AHORA, 'versiculos:t1~lucas.1.2~otra': QUITADO_AHORA })
    noHaceNada(con({ ...tal, ...quitado }), quitarVersiculo('t1', REF))
  })

  it('en uno que se ve solo porque algo lo usa se puede: escribe el apunte, no la ficha', () => {
    const x = hacer(conLoDeLaPapelera, ponerVersiculo('t2', REF, false))
    expect(Object.keys(x.cambios)).toEqual(['versiculos:t2~lucas.1.2'])
    expect(x.efecto.versiculos).toEqual([{ ...REF, terminoId: 't2', antes: null, despues: 'misma' }])
  })

  it('en uno que se ve solo en parte, la forma que no se ve tampoco se queda: saldría al restaurarlo', () => {
    // t1 está en la papelera desde el 50, y se ve porque después se le puso el versículo 2 tal cual.
    const enParte = crudoCon({ terminos: [borrada(termino('t1'), 50)], versiculos: [{ ...tal, actualizadoEn: 60 }, otra] })
    expect(hacer(enParte, quitarVersiculo('t1', REF)).cambios).toEqual({ 'versiculos:t1~lucas.1.2': QUITADO_AHORA, 'versiculos:t1~lucas.1.2~otra': QUITADO_AHORA })
    expect(hacer(enParte, ponerVersiculo('t1', REF, false)).cambios).toEqual({ 'versiculos:t1~lucas.1.2~otra': QUITADO_AHORA })
    // Y poner la que no se ve la escribe otra vez: así se ve.
    expect(hacer(enParte, ponerVersiculo('t1', REF, true)).cambios).toEqual({ 'versiculos:t1~lucas.1.2~otra': DE_AHORA, 'versiculos:t1~lucas.1.2': QUITADO_AHORA })
  })

  it('tampoco si la que no se ve llega de otro término unido a él', () => {
    const unidos = [borrada(termino('t1'), 50), borrada(termino('otro'), 40, 't1')]
    const enParte = crudoCon({ terminos: unidos, versiculos: [{ ...tal, actualizadoEn: 60 }, versiculo('otro', '2', { otraForma: true })] })
    const { cambios } = hacer(enParte, quitarVersiculo('t1', REF))
    expect(cambios).toEqual({ 'versiculos:t1~lucas.1.2': QUITADO_AHORA, 'versiculos:t1~lucas.1.2~otra': versiculo('t1', '2', { otraForma: true, ...QUITADO_AHORA }) })
  })

  it('en uno de la papelera, o que ya no está, no', () => {
    for (const gesto of [(t: Id) => ponerVersiculo(t, REF, false), (t: Id) => quitarVersiculo(t, REF)]) {
      seNiega(conLoDeLaPapelera, gesto('t3'), EN_LA_PAPELERA)
      seNiega(conLoDeLaPapelera, gesto('t9'), YA_NO_ESTA)
    }
  })

  it('el que llega de un término unido se quita en el que queda; el del unido no se toca', () => {
    const unidos = crudoCon({ terminos: [termino('queda'), borrada(termino('otro'), 50, 'queda')], versiculos: [versiculo('otro', '2')] })
    const x = hacer(unidos, quitarVersiculo('queda', REF))
    expect(x.cambios).toEqual({ 'versiculos:queda~lucas.1.2': versiculo('queda', '2', QUITADO_AHORA) })
    expect(x.efecto.versiculos).toEqual([{ ...REF, terminoId: 'queda', antes: 'misma', despues: null }])
  })
})

describe('Las familias', () => {
  const con = (...familias: ReturnType<typeof familia>[]) => crudoCon({ terminos: ['t1', 't2', 't3', 't4', 't5'].map((t) => termino(t)), familias })
  const familiaDe = (x: { calculo: Parameters<typeof crearConsultas>[0] }, t: Id) => crearConsultas(x.calculo).familiaDe(t)

  it('unir dos: un lazo, dicho en el orden que se diga', () => {
    const lazo = { 'familias:t1~t2': familia('t1', 't2', DE_AHORA) }
    expect(hacer(con(), unirFamilia('t1', 't2')).cambios).toEqual(lazo)
    expect(hacer(con(), unirFamilia('t2', 't1')).cambios).toEqual(lazo)
    expect(hacer(con(familia('t1', 't2', quitado)), unirFamilia('t1', 't2')).cambios).toEqual({ 'familias:t1~t2': PUESTO_AHORA })
    noHaceNada(con(familia('t1', 't2')), unirFamilia('t2', 't1'))
  })

  it('sacar a uno quita sus lazos y une a sus vecinos en cadena: los demás siguen juntos', () => {
    const x = hacer(con(familia('t3', 't1'), familia('t3', 't2'), familia('t3', 't4'), familia('t3', 't5', quitado)), sacarDeFamilia('t3'))
    expect(x.cambios).toEqual({
      'familias:t1~t3': QUITADO_AHORA,
      'familias:t2~t3': QUITADO_AHORA,
      'familias:t3~t4': QUITADO_AHORA,
      'familias:t1~t2': familia('t1', 't2', DE_AHORA),
      'familias:t2~t4': familia('t2', 't4', DE_AHORA),
    })
    expect([familiaDe(x, 't3'), familiaDe(x, 't1')]).toEqual([[], ['t2', 't4']])
  })

  it('la cadena es la misma, estén los lazos guardados en el orden que estén', () => {
    const escribe = (...vecinos: string[]) =>
      Object.keys(hacer(crudoCon({ terminos: ['m', ...vecinos].map((t) => termino(t)), familias: vecinos.map((x) => familia('m', x)) }), sacarDeFamilia('m')).cambios).sort()
    expect(escribe('a', 'c', 'b')).toEqual(escribe('a', 'b', 'c'))
  })

  it('un lazo que sus vecinos ya tenían no se escribe otra vez', () => {
    const x = hacer(con(familia('t3', 't1'), familia('t3', 't2'), familia('t1', 't2')), sacarDeFamilia('t3'))
    expect(x.cambios).toEqual({ 'familias:t1~t3': QUITADO_AHORA, 'familias:t2~t3': QUITADO_AHORA })
  })

  it('sacar al del final de la cadena, o al único que le queda', () => {
    expect(hacer(con(familia('t1', 't2'), familia('t2', 't3')), sacarDeFamilia('t3')).cambios).toEqual({ 'familias:t2~t3': QUITADO_AHORA })
    noHaceNada(con(familia('t1', 't2')), sacarDeFamilia('t3'))
  })

  it('consigo mismo no; ni con uno de la papelera, aunque algo lo use; ni con uno que ya no está', () => {
    seNiega(con(), unirFamilia('t1', 't1'), ES_EL_MISMO)
    for (const t of ['t2', 't3']) {
      seNiega(conLoDeLaPapelera, unirFamilia('t1', t), EN_LA_PAPELERA)
      seNiega(conLoDeLaPapelera, unirFamilia(t, 't1'), EN_LA_PAPELERA)
      seNiega(conLoDeLaPapelera, sacarDeFamilia(t), EN_LA_PAPELERA)
    }
    seNiega(conLoDeLaPapelera, unirFamilia('t1', 't9'), YA_NO_ESTA)
    seNiega(conLoDeLaPapelera, sacarDeFamilia('t9'), YA_NO_ESTA)
  })
})

describe('Las expresiones y sus palabras', () => {
  const con = (...expresiones: ReturnType<typeof expresion>[]) => crudoCon({ terminos: [termino('t1'), termino('t2')], expresiones })

  it('poner y quitar una palabra: solo ese apunte, y con su sentido', () => {
    expect(hacer(con(), ponerExpresion('t1', 't2')).cambios).toEqual({ 'expresiones:t1~t2': expresion('t1', 't2', DE_AHORA) })
    expect(hacer(con(), ponerExpresion('t2', 't1')).cambios).toEqual({ 'expresiones:t2~t1': expresion('t2', 't1', DE_AHORA) })
    expect(hacer(con(expresion('t1', 't2')), quitarExpresion('t1', 't2')).cambios).toEqual({ 'expresiones:t1~t2': QUITADO_AHORA })
    noHaceNada(con(expresion('t1', 't2')), ponerExpresion('t1', 't2'))
    noHaceNada(con(expresion('t1', 't2')), quitarExpresion('t2', 't1'))
  })

  it('consigo mismo no; con uno que se ve porque algo lo usa, sí; con uno de la papelera, no', () => {
    seNiega(con(), ponerExpresion('t1', 't1'), ES_EL_MISMO)
    expect(hacer(conLoDeLaPapelera, ponerExpresion('t1', 't2')).efecto.expresiones).toEqual([{ expresionId: 't1', palabraId: 't2', aparece: true }])
    seNiega(conLoDeLaPapelera, ponerExpresion('t1', 't3'), EN_LA_PAPELERA)
    seNiega(conLoDeLaPapelera, ponerExpresion('t3', 't1'), EN_LA_PAPELERA)
    seNiega(conLoDeLaPapelera, ponerExpresion('t1', 't9'), YA_NO_ESTA)
  })
})

describe('Los capítulos', () => {
  it('terminarlo y reabrirlo: solo ese apunte', () => {
    expect(hacer(crudoCon({}), terminarCapitulo('lucas', 3)).cambios).toEqual({ 'capitulos:lucas.3': capitulo(3, DE_AHORA) })
    expect(hacer(crudoCon({ capitulos: [capitulo(3)] }), reabrirCapitulo('lucas', 3)).cambios).toEqual({ 'capitulos:lucas.3': QUITADO_AHORA })
    noHaceNada(crudoCon({ capitulos: [capitulo(3)] }), terminarCapitulo('lucas', 3))
    noHaceNada(crudoCon({ capitulos: [capitulo(3)] }), reabrirCapitulo('lucas', 4))
  })
})

describe('Crear varios términos de una vez', () => {
  const REF: Ref = { libro: 'lucas', capitulo: 1, versiculo: '2' }
  const nuevo = (nombre: string, otraForma = false) => ({ nombre, existente: null, otraForma })
  const yaEsta = (existente: Id, otraForma = false) => ({ nombre: '', existente, otraForma })
  const plan = (cosas: Partial<PlanTerminos>): PlanTerminos => ({ ref: REF, terminos: [], familias: [], expresiones: [], ...cosas })
  const fichaNueva = (n: number, nombre: string) => ({
    [`terminos:nuevo-${n}`]: termino(`nuevo-${n}`, { nombre, creadoEn: T, actualizadoEn: T, existeEn: T }),
  })

  it('los que faltan, su versículo, su familia y su expresión, todo de una vez', () => {
    const gesto = crearTerminos(plan({
      terminos: [nuevo('  palabra   ficticia '), nuevo('otra ficticia', true), nuevo('la palabra ficticia entera'), yaEsta('t1')],
      familias: [[1, 0]],
      expresiones: [{ expresion: 2, palabra: 0 }],
    }))
    const x = hacer(crudoCon({ terminos: [termino('t1')] }), gesto)
    expect(x.cambios).toEqual({
      ...fichaNueva(1, 'palabra ficticia'),
      ...fichaNueva(2, 'otra ficticia'),
      ...fichaNueva(3, 'la palabra ficticia entera'),
      'versiculos:nuevo-1~lucas.1.2': versiculo('nuevo-1', '2', DE_AHORA),
      'versiculos:nuevo-2~lucas.1.2~otra': versiculo('nuevo-2', '2', { ...DE_AHORA, otraForma: true }),
      'versiculos:nuevo-3~lucas.1.2': versiculo('nuevo-3', '2', DE_AHORA),
      'versiculos:t1~lucas.1.2': versiculo('t1', '2', DE_AHORA),
      'familias:nuevo-1~nuevo-2': familia('nuevo-1', 'nuevo-2', DE_AHORA),
      'expresiones:nuevo-3~nuevo-1': expresion('nuevo-3', 'nuevo-1', DE_AHORA),
    })
    noHaceNada(x.crudo, gesto) // y repetirlo no los crea otra vez
  })

  it('sin versículo, solo los términos', () => {
    expect(hacer(crudoCon({}), crearTerminos(plan({ ref: null, terminos: [nuevo('palabra ficticia')] }))).cambios).toEqual(fichaNueva(1, 'palabra ficticia'))
  })

  it('uno que ya está no se crea, aunque se escriba con otras mayúsculas; con otras tildes, es otro', () => {
    const base = crudoCon({ terminos: [termino('t1', { nombre: 'palábra ficticia' })] })
    expect(hacer(base, crearTerminos(plan({ terminos: [nuevo('Palábra Ficticia')] }))).cambios).toEqual({ 'versiculos:t1~lucas.1.2': versiculo('t1', '2', DE_AHORA) })
    expect(hacer(base, crearTerminos(plan({ ref: null, terminos: [nuevo('palabra ficticia')] }))).cambios).toEqual(fichaNueva(1, 'palabra ficticia'))
  })

  it('si hay dos que se llaman igual, siempre el mismo', () => {
    const base = crudoCon({ terminos: [termino('t2', { nombre: 'ficticia' }), termino('t1', { nombre: 'ficticia' })] })
    expect(Object.keys(hacer(base, crearTerminos(plan({ terminos: [nuevo('ficticia')] }))).cambios)).toEqual(['versiculos:t1~lucas.1.2'])
  })

  it('uno con el mismo nombre en la papelera no cuenta: se crea otro, si el dueño no elige ese', () => {
    const base = crudoCon({ terminos: [borrada(termino('t1', { nombre: 'ficticia' }), 50)] })
    expect(hacer(base, crearTerminos(plan({ ref: null, terminos: [nuevo('ficticia')] }))).cambios).toEqual(fichaNueva(1, 'ficticia'))
  })

  it('pero si el dueño elige ese y además escribe su nombre, son el mismo', () => {
    const base = crudoCon({ terminos: [borrada(termino('t1', { nombre: 'ficticia' }), 50)] })
    for (const terminos of [[yaEsta('t1'), nuevo('ficticia')], [nuevo('ficticia'), yaEsta('t1')]]) {
      expect(hacer(base, crearTerminos(plan({ ref: null, terminos }))).cambios).toEqual({ 'terminos:t1': VIVA })
    }
  })

  it('el elegido que está en la papelera se restaura; el que se ve porque algo lo usa, también', () => {
    const x = hacer(conLoDeLaPapelera, crearTerminos(plan({ ref: null, terminos: [yaEsta('t2'), yaEsta('t3')] })))
    expect(x.cambios).toEqual({ 'terminos:t2': VIVA, 'terminos:t3': VIVA })
    // Y si se escribe el nombre de uno que se ve porque algo lo usa, es él.
    const escrito = hacer(conLoDeLaPapelera, crearTerminos(plan({ ref: null, terminos: [nuevo('palabra ficticia t2')] })))
    expect(escrito.cambios).toEqual({ 'terminos:t2': VIVA })
  })

  it.each([
    ['solo', undefined, VIVA],
    ['unido a otro, que es donde se ve ahora', 't3', { ...VIVA, unidoA: 'quitado' }],
  ])('lo que tenía guardado el que se restaura vuelve con él, y no se escribe otra vez: %s', (_, unidoA, vuelve) => {
    const base = crudoCon({
      terminos: [borrada(termino('t1'), 50, unidoA), termino('t2'), termino('t3')],
      versiculos: [versiculo('t1', '2')],
      familias: [familia('t1', 't2')],
      expresiones: [expresion('t1', 't2')],
    })
    const gesto = plan({ ref: REF, terminos: [yaEsta('t1', true)], familias: [], expresiones: [] })
    expect(hacer(base, crearTerminos(gesto)).cambios).toEqual({ 'terminos:t1': vuelve })
    const conOtro = plan({ ref: null, terminos: [yaEsta('t1'), yaEsta('t2')], familias: [[0, 1]], expresiones: [{ expresion: 0, palabra: 1 }] })
    expect(hacer(base, crearTerminos(conOtro)).cambios).toEqual({ 'terminos:t1': vuelve })
  })

  it('dos posiciones que son el mismo término: el lazo consigo mismo no se escribe', () => {
    const x = hacer(crudoCon({ terminos: [termino('t1')] }), crearTerminos(plan({
      ref: null,
      terminos: [nuevo('ficticia'), nuevo('FICTICIA'), yaEsta('t1'), nuevo('palabra ficticia t1')],
      familias: [[0, 1], [2, 3], [0, 2]],
      expresiones: [{ expresion: 0, palabra: 1 }, { expresion: 3, palabra: 2 }],
    })))
    expect(x.cambios).toEqual({ ...fichaNueva(1, 'ficticia'), 'familias:nuevo-1~t1': familia('nuevo-1', 't1', DE_AHORA) })
  })

  it('si el mismo término está tal cual y en otra forma, tal cual', () => {
    const enLosDosOrdenes = [[nuevo('ficticia', true), nuevo('ficticia')], [nuevo('ficticia'), nuevo('ficticia', true)]]
    for (const terminos of enLosDosOrdenes) {
      expect(Object.keys(hacer(crudoCon({}), crearTerminos(plan({ terminos }))).cambios)).toEqual(['terminos:nuevo-1', 'versiculos:nuevo-1~lucas.1.2'])
    }
  })

  it('lo que ya constaba se queda como estaba; en otra forma, pasa a constar tal cual', () => {
    const base = crudoCon({ terminos: [termino('t1'), termino('t2')], versiculos: [versiculo('t1', '2'), versiculo('t2', '2', { otraForma: true })] })
    noHaceNada(base, crearTerminos(plan({ terminos: [yaEsta('t1', true), yaEsta('t2', true)] })))
    const x = hacer(base, crearTerminos(plan({ terminos: [yaEsta('t1'), yaEsta('t2')] })))
    expect(x.cambios).toEqual({ 'versiculos:t2~lucas.1.2': versiculo('t2', '2', DE_AHORA), 'versiculos:t2~lucas.1.2~otra': QUITADO_AHORA })
  })

  it('sin nombre, o con uno elegido que ya no existe', () => {
    seNiega(crudoCon({}), crearTerminos(plan({ terminos: [nuevo('  ')] })), 'Escribe el término.')
    seNiega(crudoCon({}), crearTerminos(plan({ terminos: [yaEsta('t9')] })), ELEGIDO_AUSENTE)
  })

  it('una posición que no está en el plan es un fallo del programa', () => {
    const mal = crearTerminos(plan({ terminos: [nuevo('ficticia')], familias: [[0, 1]] }))
    expect(() => hacer(crudoCon({}), mal)).toThrow('En el plan no hay ningún término en la posición 1.')
  })
})
