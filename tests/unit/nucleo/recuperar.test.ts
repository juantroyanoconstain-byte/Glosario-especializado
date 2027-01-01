/**
 * «Recuperar»: devolver algo que se vació y sigue guardado (apartado 3 de DATOS-v2.md). Es lo que ofrece el informe de una importación con
 * lo que dejó de verse porque otro aparato lo vació; hecho aquí, vale igual para lo que vació este.
 */
import { describe, expect, it } from 'vitest'
import type { Tabla } from '../../../src/dominio/tipos'
import { fechaMasAlta } from '../../../src/datos/nucleo/crudo'
import { efectoDe } from '../../../src/datos/nucleo/efecto'
import type { Contenido, Gesto } from '../../../src/datos/nucleo/escritura'
import { fusionarCrudo } from '../../../src/datos/nucleo/fusion'
import { cambiarTerminosDe, fijarPreferida, mandarAPapelera, ponerExpresion, recuperar, restaurar, vaciarPapelera } from '../../../src/datos/nucleo/gestos'
import type { Crudo } from '../../../src/datos/nucleo/tipos'
import { unirTerminos } from '../../../src/datos/nucleo/unir'
import { autor, borrada, crudoCon, definicion, edicion, enlace, expresion, familia, marca, obra, termino, versiculo } from './ayudas'
import { hacer, seNiega, SIN_PREFERIDA, VIVA, type Hecho } from './ayudas-gestos'
import { seVeEn, situacion, ver } from './ayudas-vista'
import { gestoDe, type Puestos } from './banco/pedidos'
import { dosMarcadas } from './banco/segun-las-reglas'

/** Lo que cambia de sitio, en una línea por ficha. */
const movimientos = ({ efecto }: Pick<Hecho, 'efecto'>): string[] => efecto.fichas.map((f) => `${f.id}: ${f.antes} → ${f.despues}`)
const juntar = (a: Crudo, b: Crudo): Crudo => fusionarCrudo(a, b).crudo
/** Lo que queda guardado después de esos gestos, uno detrás de otro. */
const tras = (crudo: Crudo, ...gestos: Gesto[]): Crudo => gestos.reduce((c, gesto) => hacer(c, gesto, fechaMasAlta(c) + 10).crudo, crudo)

const MARCADA = (en: number) => marca('definiciones', 'd1', en)
const DEJA_DE_TAPAR = 'quitado'

describe('Recuperar', () => {
  it.each<[Tabla, string]>([['terminos', 't2'], ['autores', 'a1'], ['obras', 'o2'], ['ediciones', 'e1'], ['definiciones', 'd1']])(
    '%s: escribe solo su existencia, y con eso cae su marca',
    (tabla, id) => {
      const base = crudoCon({
        terminos: [termino('t1'), borrada(termino('t2'), 50)],
        autores: [borrada(autor('a1'), 50)],
        obras: [obra('o1'), borrada(obra('o2'), 50)],
        ediciones: [borrada(edicion('e1', 'o1'), 50)],
        definiciones: [borrada(definicion('d1'), 50)],
        enlaces: [enlace('d1', 't1')],
        marcas: [marca(tabla, id, 50)],
      })
      const x = hacer(base, recuperar(tabla, id))
      expect(x.cambios).toEqual({ [`${tabla}:${id}`]: VIVA, [`marcas:${id}`]: DEJA_DE_TAPAR })
      expect(movimientos(x)).toEqual([`${id}: no se ve → viva`])
    },
  )

  describe('un término vaciado', () => {
    const vaciado = tras(
      crudoCon({
        terminos: [termino('t1'), termino('t2')],
        definiciones: [definicion('d1'), definicion('d2'), definicion('d3'), definicion('d4')],
        enlaces: [
          enlace('d1', 't1', { preferida: true }),
          enlace('d2', 't1'),
          ...[enlace('d3', 't1'), enlace('d3', 't2')],
          ...[enlace('d4', 't1', { borradoEn: 10 }), enlace('d4', 't2')],
        ],
        versiculos: [versiculo('t1', '1')],
        familias: [familia('t1', 't2')],
        expresiones: [expresion('t2', 't1')],
      }),
      mandarAPapelera('definiciones', 'd2'),
      mandarAPapelera('terminos', 't1'),
      vaciarPapelera(),
    )

    it('trae lo que se vació con él, y lo que se seguía viendo en otro sitio vuelve a estar también en él; no lo que se vació por su cuenta ni lo que se le había quitado', () => {
      const x = hacer(vaciado, recuperar('terminos', 't1'), 200)
      expect(x.cambios).toEqual({ 'terminos:t1': { existeEn: 200, borradoEn: null }, 'marcas:t1': DEJA_DE_TAPAR })
      expect(movimientos(x)).toEqual(['t1: no se ve → viva', 'd1: no se ve → viva'])
      expect(['d1', 'd2', 'd3', 'd4'].map((d) => seVeEn(x.calculo, d).join(' y ') || situacion(x.calculo, 'definiciones', d))).toEqual(['t1*', 'no se ve', 't1 y t2', 't2'])
      expect([x.efecto.versiculos.length, x.efecto.familias.map((f) => f.terminoId), x.efecto.expresiones]).toEqual([1, ['t1', 't2'], [{ expresionId: 't2', palabraId: 't1', aparece: true }]])
    })

    it('que estaba unido a otro vuelve por separado, y lo suyo con él, como al restaurarlo', () => {
      const base = crudoCon({ terminos: [termino('queda'), termino('otro')], definiciones: [definicion('d1')], enlaces: [enlace('d1', 'otro')] })
      const unido = tras(base, unirTerminos('queda', ['otro']), vaciarPapelera())
      expect(seVeEn(ver(unido), 'd1')).toEqual(['queda'])
      const x = hacer(unido, recuperar('terminos', 'otro'))
      expect(x.cambios).toEqual({ 'terminos:otro': { ...VIVA, unidoA: 'quitado' }, 'marcas:otro': DEJA_DE_TAPAR })
      expect([movimientos(x), seVeEn(x.calculo, 'd1')]).toEqual([['otro: no se ve → viva'], ['otro']])
    })
  })

  it('un documento trae las ediciones que se vaciaron con él, no la que se había borrado antes', () => {
    const base = crudoCon({ obras: [obra('o1')], ediciones: [edicion('e1', 'o1'), edicion('e2', 'o1')] })
    const vaciado = tras(base, mandarAPapelera('ediciones', 'e2'), mandarAPapelera('obras', 'o1'), vaciarPapelera())
    const x = hacer(vaciado, recuperar('obras', 'o1'))
    expect([Object.keys(x.cambios), movimientos(x)]).toEqual([['obras:o1', 'marcas:o1'], ['o1: no se ve → viva', 'e1: no se ve → viva']])
  })

  describe('sola', () => {
    const vaciado = tras(
      crudoCon({
        terminos: [termino('t1'), termino('t2')],
        obras: [obra('o1')],
        ediciones: [edicion('e1', 'o1'), edicion('e2', 'o1')],
        definiciones: [definicion('d1'), definicion('d2')],
        enlaces: [enlace('d1', 't1'), enlace('d1', 't2'), enlace('d2', 't1')],
      }),
      mandarAPapelera('terminos', 't1'),
      mandarAPapelera('terminos', 't2'),
      mandarAPapelera('obras', 'o1'),
      vaciarPapelera(),
    )

    it('una definición que se vació con sus términos hace que se vean, y solo con ella; ellos siguen vaciados, y las demás también', () => {
      const x = hacer(vaciado, recuperar('definiciones', 'd1'))
      expect(x.cambios).toEqual({ 'definiciones:d1': { existeEn: 100 } })
      expect(movimientos(x)).toEqual(['t1: no se ve → en uso', 't2: no se ve → en uso', 'd1: no se ve → viva'])
      expect(x.calculo.derivado.porNecesidad.get('terminos:t1')).toMatchObject({ desde: 'tapada', por: { definiciones: ['d1'] }, parcial: true })
      // Restaurado uno, ella ya se ve en él, y al otro no lo pide nadie: vuelve a no verse. Se dice antes, y se puede recuperar.
      const restaurado = hacer(x.crudo, restaurar('terminos', 't1'), 200)
      expect(movimientos(restaurado)).toEqual(['t1: en uso → viva', 't2: en uso → no se ve', 'd2: no se ve → viva'])
      expect(movimientos(hacer(restaurado.crudo, recuperar('terminos', 't2'), 300))).toEqual(['t2: no se ve → viva'])
    })

    it('una edición que se vació con su documento hace que se vea, solo con ella', () => {
      const x = hacer(vaciado, recuperar('ediciones', 'e1'))
      expect(x.cambios).toEqual({ 'ediciones:e1': { existeEn: 100 } })
      expect(movimientos(x)).toEqual(['o1: no se ve → en uso', 'e1: no se ve → viva'])
    })

    it('una definición que se vació viéndola en la papelera con su término «en uso» lleva su propia marca, y vuelve donde estaba', () => {
      // Caso A8 (apartado 4): se vació aquí, y en otro aparato se había restaurado el término.
      const base = crudoCon({ terminos: [termino('t1')], definiciones: [definicion('d1'), definicion('d2')], enlaces: [enlace('d1', 't1'), enlace('d2', 't1')] })
      const enUso = tras(base, mandarAPapelera('terminos', 't1'))
      const uno = tras(enUso, restaurar('definiciones', 'd2'), vaciarPapelera())
      const otro = tras(enUso, restaurar('terminos', 't1'))
      const juntos = juntar(uno, otro)
      expect([[...uno.marcas.keys()], movimientos({ efecto: efectoDe(ver(otro), ver(juntos)) })]).toEqual([['d1'], ['d1: viva → no se ve']])
      const x = hacer(juntos, recuperar('definiciones', 'd1'))
      expect(x.cambios).toEqual({ 'definiciones:d1': { existeEn: 100 }, 'marcas:d1': DEJA_DE_TAPAR })
      expect([movimientos(x), seVeEn(x.calculo, 'd1')]).toEqual([['d1: no se ve → viva'], ['t1']])
    })
  })

  describe('se niega', () => {
    it('sobre algo que se ve, también en la papelera: para eso está «Restaurar»', () => {
      const base = crudoCon({
        terminos: [termino('t1'), borrada(termino('t2'), 50), borrada(termino('t3'), 50)],
        definiciones: [definicion('d1', { existeEn: 60 }), definicion('d2')],
        enlaces: [enlace('d1', 't3'), enlace('d2', 't2')],
        marcas: [marca('terminos', 't3', 50)],
      })
      expect([situacion(ver(base), 'terminos', 't3'), situacion(ver(base), 'definiciones', 'd2')]).toEqual(['en uso', 'papelera'])
      seNiega(base, recuperar('terminos', 't1'), 'No hace falta recuperarlo: ya se ve.')
      seNiega(base, recuperar('terminos', 't3'), 'No hace falta recuperarlo: se sigue viendo. Restáuralo si quieres conservarlo.')
      seNiega(base, recuperar('terminos', 't2'), 'No hace falta recuperarlo: está en la papelera. Restáuralo si quieres conservarlo.')
      seNiega(base, recuperar('definiciones', 'd2'), 'No hace falta recuperarlo: está en la papelera. Restáuralo si quieres conservarlo.')
    })

    it('si no queda nada guardado: nunca lo hubo, o solo hay su marca', () => {
      const frase = 'No se puede recuperar: no queda nada guardado.'
      seNiega(crudoCon({}), recuperar('terminos', 't1'), frase)
      seNiega(crudoCon({ marcas: [MARCADA(50)] }), recuperar('definiciones', 'd1'), frase)
    })

    it('si es una edición de un documento que no existe, como «Restaurar»', () => {
      const base = crudoCon({ ediciones: [borrada(edicion('e1', 'o9'), 50)], marcas: [marca('ediciones', 'e1', 50)] })
      seNiega(base, recuperar('ediciones', 'e1'), 'No se puede restaurar esta edición: su documento ya no existe, y una edición no se puede ver sin él.')
    })
  })
})

describe('Lo que dejó de verse al importar, recuperado', () => {
  const BASE = crudoCon({
    terminos: [termino('t1'), termino('t2'), termino('t3')],
    definiciones: [definicion('d1'), definicion('d2')],
    enlaces: [enlace('d1', 't1'), enlace('d2', 't1'), enlace('d2', 't2')],
  })

  /** El otro no sabía nada: después de juntar sus copias en cualquier sentido, sigue viva en los dos. */
  const sigueEnLosDos = (recuperado: Crudo, otro: Crudo, ...fichas: [Tabla, string][]) => {
    for (const c of [juntar(recuperado, otro), juntar(otro, recuperado)]) expect(fichas.map(([tabla, id]) => situacion(ver(c), tabla, id))).toEqual(fichas.map(() => 'viva'))
  }

  it('la palabra de una expresión que otro aparato vació: se dice al importar, y vuelve viva, con lo que se vació con ella y en su expresión', () => {
    const otro = hacer(BASE, ponerExpresion('t3', 't1'), 150).crudo
    const vacio = tras(BASE, mandarAPapelera('terminos', 't1'), vaciarPapelera())
    const c = juntar(otro, vacio)
    expect(movimientos({ efecto: efectoDe(ver(otro), ver(c)) })).toEqual(['t1: viva → no se ve', 'd1: viva → no se ve'])
    const x = hacer(c, recuperar('terminos', 't1'), 200)
    expect(movimientos(x)).toEqual(['t1: no se ve → viva', 'd1: no se ve → viva'])
    expect([x.efecto.expresiones, seVeEn(x.calculo, 'd1'), seVeEn(x.calculo, 'd2')]).toEqual([[{ expresionId: 't3', palabraId: 't1', aparece: true }], ['t1'], ['t1', 't2']])
    expect(x.calculo.derivado.avisos).toEqual([])
    sigueEnLosDos(x.crudo, vacio, ['terminos', 't1'], ['definiciones', 'd1'])
  })

  it('una palabra que deja de hacer falta: vuelve con lo suyo, y la otra, que solo se veía por una definición de las dos, vuelve a la papelera', () => {
    // Caso A1 (apartado 2, c 2). Aquí d2 se restauró sola, y t1 y t2 se veían por ella; el otro había vaciado t1.
    const alaPapelera = tras(BASE, mandarAPapelera('terminos', 't1'))
    const vacio = tras(alaPapelera, vaciarPapelera())
    const otro = hacer(tras(alaPapelera, mandarAPapelera('terminos', 't2')), restaurar('definiciones', 'd2'), 150).crudo
    const c = juntar(otro, vacio)
    expect(movimientos({ efecto: efectoDe(ver(otro), ver(c)) })).toEqual(['t1: en uso → no se ve', 'd1: papelera → no se ve'])
    const x = hacer(c, recuperar('terminos', 't1'), 200)
    expect(movimientos(x)).toEqual(['t1: no se ve → viva', 't2: en uso → papelera', 'd1: no se ve → viva'])
    expect(seVeEn(x.calculo, 'd2')).toEqual(['t1'])
    sigueEnLosDos(x.crudo, vacio, ['terminos', 't1'], ['definiciones', 'd1'], ['definiciones', 'd2'])
  })
})

describe('Lo recuperado no trae la marca de preferida si en su sitio hay otra marcada', () => {
  const guardar = (op: 'crear' | 'corregir', id: string, campos: Contenido, en?: Puestos): Gesto => gestoDe({ op, tabla: 'definiciones', id, campos, ...(en && { en }) })
  const crear = (id: string, en: Puestos, acepcion = ''): Gesto => guardar('crear', id, { cita: `Cita ficticia ${id}.`, acepcion }, en)
  const [aLaPapelera, volver] = [mandarAPapelera, restaurar].map((gesto) => (id: string) => gesto(id.startsWith('d') ? 'definiciones' : 'terminos', id)) as [(id: string) => Gesto, (id: string) => Gesto]
  const donde = (crudo: Crudo, ...ids: string[]): string[] => ids.map((id) => `${id}: ${seVeEn(ver(crudo), id).join(' y ') || situacion(ver(crudo), 'definiciones', id)}`)

  const marcadas = (crudo: Crudo): string[] => [...crudo.enlaces.values()].filter((l) => l.preferida).map((l) => l.id).sort()

  /** Lo guardado después de esos gestos. Tras cada uno no hay dos marcadas en el mismo sitio, ni sale el aviso de que las hay. */
  const conUnAparato = (crudo: Crudo, ...gestos: Gesto[]): Crudo =>
    gestos.reduce((c, gesto, i) => {
      const hecho = hacer(c, gesto, fechaMasAlta(c) + 10)
      expect([...dosMarcadas(hecho.crudo), ...hecho.calculo.derivado.apagadas.keys()], `tras el gesto ${i + 1}`).toEqual([])
      return hecho.crudo
    }, crudo)

  const TERMINOS = crudoCon({ terminos: [termino('t1'), termino('t2'), termino('t3')] })
  /** d1 era la preferida de t1, se borró y se vació; después se marcó d2. */
  const conOtra = conUnAparato(TERMINOS, crear('d1', { t1: true }), aLaPapelera('d1'), vaciarPapelera(), crear('d2', { t1: true }))

  it('que se ve: solo se escribe el «no», y no hay aviso', () => {
    const x = hacer(conOtra, recuperar('definiciones', 'd1'), 500)
    expect(x.cambios).toEqual({
      'definiciones:d1': { existeEn: 500, borradoEn: null },
      'enlaces:d1~t1': { ...SIN_PREFERIDA, preferidaEn: 500 },
      'marcas:d1': DEJA_DE_TAPAR,
    })
    expect([donde(x.crudo, 'd1', 'd2'), x.efecto.preferidas, x.calculo.derivado.avisos]).toEqual([['d1: t1', 'd2: t1*'], [], []])
  })

  it.each<[string, Gesto[], Gesto[]]>([
    ['está en la papelera con su término', [aLaPapelera('t1')], [volver('t1')]],
    ['está en la papelera por su cuenta', [aLaPapelera('d2')], [volver('d2')]],
    ['está en un término unido a otro', [unirTerminos('t2', ['t1'])], [volver('t1')]],
    ['la tiene sin enseñar un término «en uso»', [cambiarTerminosDe('d2', { poner: ['t3'], quitar: [] }), crear('d3', { t1: false }), aLaPapelera('t1'), volver('d3')], [volver('t1')]],
    ['se vació después con su término', [aLaPapelera('t1'), vaciarPapelera()], [volver('t1')]],
  ])('que no se ve, porque %s: cuando se vuelven a ver las dos, la preferida es la que el dueño marcó después', (_, seVa, vuelve) => {
    const c = conUnAparato(conOtra, ...seVa, recuperar('definiciones', 'd1'))
    expect(marcadas(c)).toEqual(['d2~t1'])
    const alFinal = ver(conUnAparato(c, ...vuelve))
    expect([seVeEn(alFinal, 'd1'), seVeEn(alFinal, 'd2')]).toEqual([['t1'], expect.arrayContaining(['t1*'])])
  })

  it('si en su sitio no hay otra, o la que hay está marcada en otra acepción o en otro término, sí la trae', () => {
    const otras = [crear('d2', { t1: true }, 'otra'), crear('d3', { t2: true }), crear('d4', { t1: false })]
    const c = conUnAparato(TERMINOS, crear('d1', { t1: true }), aLaPapelera('d1'), vaciarPapelera(), ...otras, recuperar('definiciones', 'd1'))
    expect(donde(c, 'd1', 'd2', 'd3', 'd4')).toEqual(['d1: t1*', 'd2: t1*', 'd3: t2*', 'd4: t1'])
  })

  it('un término trae varias, y cada una se mira en su acepción; hasta entonces, a las vaciadas no se les toca nada', () => {
    // t1 se vacía con d1 y d2, preferidas de dos acepciones. d3, viva en t3, estaba marcada en t1 con otra: al cambiarla, cae donde d1.
    const marcada = conUnAparato(TERMINOS, crear('d1', { t1: true }, 'una'), crear('d2', { t1: true }, 'dos'), crear('d3', { t1: true, t3: false }, 'tres'))
    const vaciado = conUnAparato(marcada, aLaPapelera('t1'), vaciarPapelera())
    const cambiada = conUnAparato(vaciado, guardar('corregir', 'd3', { acepcion: 'una' }))
    expect(marcadas(cambiada)).toEqual(['d1~t1', 'd2~t1', 'd3~t1'])
    const x = hacer(cambiada, recuperar('terminos', 't1'), 500)
    expect(x.cambios).toEqual({
      'terminos:t1': { existeEn: 500, borradoEn: null },
      'enlaces:d1~t1': { preferida: false, preferidaEn: 500 },
      'marcas:t1': DEJA_DE_TAPAR,
    })
    expect(donde(x.crudo, 'd1', 'd2', 'd3')).toEqual(['d1: t1', 'd2: t1*', 'd3: t1* y t3'])
    expect(x.calculo.derivado.avisos).toEqual([])
  })

  it('ni lo que se vació con un término que se sigue viendo por otra: marcada otra en él, vuelve con él sin la marca', () => {
    const c = conUnAparato(TERMINOS, crear('d1', { t1: true }), crear('d2', { t1: false }), aLaPapelera('t1'), vaciarPapelera(), recuperar('definiciones', 'd2'))
    expect([situacion(ver(c), 'terminos', 't1'), ...donde(c, 'd1', 'd2')]).toEqual(['en uso', 'd1: no se ve', 'd2: t1'])
    const otra = hacer(c, fijarPreferida('d2', 't1', true), 500)
    expect(otra.cambios['enlaces:d1~t1']).toEqual({ preferida: false, preferidaEn: 500 })
    expect(donde(conUnAparato(otra.crudo, volver('t1')), 'd1', 'd2')).toEqual(['d1: t1', 'd2: t1*'])
  })

  it('tampoco cuando lo que se recupera es otra, y con ella se ve el término donde coinciden', () => {
    // d1 se vació con t1. d3, viva en t3 y marcada también en t1, cambia a su acepción. Al recuperar d2, t1 se ve por ella, y d1 volvería con él.
    const c = conUnAparato(
      TERMINOS,
      crear('d1', { t1: true }, 'una'),
      crear('d2', { t1: false }),
      crear('d3', { t1: true, t3: false }, 'otra'),
      aLaPapelera('t1'),
      vaciarPapelera(),
      guardar('corregir', 'd3', { acepcion: 'una' }),
      recuperar('definiciones', 'd2'),
      volver('t1'),
    )
    expect(donde(c, 'd1', 'd2', 'd3')).toEqual(['d1: t1', 'd2: t1', 'd3: t1* y t3'])
  })

  describe('con varios aparatos, tampoco la trae la que otro vació con su término, que aquí se sigue viendo', () => {
    const base = conUnAparato(TERMINOS, crear('d1', { t1: false }), crear('d3', { t1: false }))
    const vacio = conUnAparato(base, fijarPreferida('d1', 't1', true), aLaPapelera('t1'), vaciarPapelera())
    const trasRecuperarla = (otro: Crudo) => {
      const juntos = juntar(otro, vacio)
      expect([situacion(ver(juntos), 'terminos', 't1'), ...donde(juntos, 'd1')]).toEqual(['en uso', 'd1: no se ve'])
      const x = hacer(juntos, recuperar('definiciones', 'd1'), 700)
      return conUnAparato(x.crudo, volver('t1'))
    }

    it('si en él se ve otra preferida', () => {
      expect(donde(trasRecuperarla(hacer(base, crear('d2', { t1: true }), 500).crudo), 'd1', 'd2')).toEqual(['d1: t1', 'd2: t1*'])
    })

    it('ni si la hay, y él no la enseña porque ya se ve en otro término', () => {
      const marcadaAntes = hacer(base, crear('d2', { t1: true, t2: false }), fechaMasAlta(base) + 1).crudo
      const otro = hacer(marcadaAntes, guardar('corregir', 'd3', { cita: 'Cita ficticia corregida.' }), 500).crudo
      expect(donde(trasRecuperarla(otro), 'd1', 'd2')).toEqual(['d1: t1', 'd2: t1* y t2'])
    })
  })

  it('con varios aparatos, si vuelven a la vez dos que ya estaban marcadas en el mismo sitio, elige el dueño', () => {
    const base = conUnAparato(TERMINOS, crear('d1', { t1: false }), crear('d2', { t1: false }))
    const juntos = juntar(hacer(base, fijarPreferida('d1', 't1', true), 200).crudo, hacer(base, fijarPreferida('d2', 't1', true), 210).crudo)
    const x = hacer(tras(juntos, aLaPapelera('t1'), vaciarPapelera()), recuperar('terminos', 't1'), 500)
    expect([donde(x.crudo, 'd1', 'd2'), x.calculo.derivado.avisos.map((a) => a.clase)]).toEqual([['d1: t1', 'd2: t1*'], ['preferidas']])
  })
})
