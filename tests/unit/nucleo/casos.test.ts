/**
 * Los casos con nombre: recorridos cortos, casi todos de dos aparatos, que alguna vez salieron mal al probar el diseño. El banco de
 * historias (banco.test.ts) los encontraría al azar; aquí están escritos, para que si uno vuelve a fallar se sepa cuál.
 *
 * Todos empiezan en el momento 10, con la misma copia en todos los aparatos. Cada uno hace lo suyo sin saber de los demás, y después
 * se juntan las copias.
 */
import { describe, expect, it } from 'vitest'
import type { Tabla } from '../../../src/dominio/tipos'
import { fechaMasAlta, mismoCrudo, textoCanonico } from '../../../src/datos/nucleo/crudo'
import { desdeV1 } from '../../../src/datos/nucleo/desde-v1'
import { efectoDe } from '../../../src/datos/nucleo/efecto'
import type { Contenido, Gesto } from '../../../src/datos/nucleo/escritura'
import { fusionarCrudo } from '../../../src/datos/nucleo/fusion'
import {
  cambiarTerminosDe,
  fijarPreferida,
  mandarAPapelera,
  ponerExpresion,
  ponerVersiculo,
  quitarVersiculo,
  restaurar,
  unirFamilia,
  vaciarPapelera,
} from '../../../src/datos/nucleo/gestos'
import type { Crudo } from '../../../src/datos/nucleo/tipos'
import { unirObras, unirTerminos } from '../../../src/datos/nucleo/unir'
import { estadoVacio, type Estado as EstadoV1 } from '../../datos/v1/codigo/datos/estado'
import { crearReloj } from '../../datos/v1/codigo/datos/reloj'
import { alReves, autor, crudoCon, definicion, edicion, enlace, obra, termino, versiculo } from './ayudas'
import { hacer, VIVA } from './ayudas-gestos'
import { seVeEn, situacion, ver } from './ayudas-vista'
import { gestoDe, hacerEnV1, type Pedido, type Puestos } from './banco/pedidos'

/** Lo que queda guardado en un aparato después de hacer esos gestos, cada uno en su momento. */
const tras = (crudo: Crudo, ...pasos: (readonly [en: number, gesto: Gesto])[]): Crudo =>
  pasos.reduce((c, [en, gesto]) => hacer(c, gesto, en).crudo, crudo)

/** Un aparato importa la copia de los demás. Da igual cuál, y en qué orden. */
function juntar(...copias: Crudo[]): Crudo {
  const una = copias.reduce((a, b) => fusionarCrudo(a, b).crudo)
  const otra = copias.reduceRight((a, b) => fusionarCrudo(a, b).crudo)
  expect(mismoCrudo(una, otra), 'da igual quién importe la copia de quién').toBe(true)
  return una
}

type Formulario = Extract<Pedido, { op: 'crear' | 'corregir' }>
const crear = (tabla: Tabla, id: string, campos: Contenido, en?: Puestos): Formulario => ({ op: 'crear', tabla, id, campos, ...(en && { en }) })
const corregir = (tabla: Tabla, id: string, campos: Contenido, en?: Puestos): Formulario => ({ op: 'corregir', tabla, id, campos, ...(en && { en }) })
const apuntar = (id: string, terminoId: string): Gesto => gestoDe(crear('definiciones', id, { cita: `Cita ficticia ${id}.` }, { [terminoId]: false }))
const corregirCita = (id: string): Gesto => gestoDe(corregir('definiciones', id, { cita: 'Cita ficticia corregida.' }))
const corregirNombre = (id: string): Gesto => gestoDe(corregir('terminos', id, { nombre: 'palabra corregida' }))
const poner = (d: string, t: string): Gesto => cambiarTerminosDe(d, { poner: [t], quitar: [] })
const quitar = (d: string, t: string): Gesto => cambiarTerminosDe(d, { poner: [], quitar: [t] })
const lucas = (numero: string) => ({ libro: 'lucas', capitulo: 1, versiculo: numero }) as const
const ponerEn = (t: string, numero: string): Gesto => ponerVersiculo(t, lucas(numero), false)

const comoEsta = (crudo: Crudo, tabla: Tabla, id: string): string => situacion(ver(crudo), tabla, id)
/** En qué términos se ve una definición («t1*» si en él es la preferida); si no se ve en ninguno, si está en la papelera o ni eso. */
const donde = (crudo: Crudo, id = 'd1'): string => seVeEn(ver(crudo), id).join(' y ') || comoEsta(crudo, 'definiciones', id)
/** Los versículos del capítulo 1 de Lucas en los que se ve un término. */
const versiculosDe = (crudo: Crudo, t: string): string[] =>
  [...ver(crudo).visto.versiculos.values()].filter((v) => v.terminoId === t && v.borradoEn === null).map((v) => v.versiculo).sort()

/** Tres términos vivos, una definición en el primero y otra en los dos primeros. */
const BASE = crudoCon({
  terminos: [termino('t1', { variantes: ['variante ficticia'] }), termino('t2'), termino('t3')],
  definiciones: [definicion('d1'), definicion('d2')],
  enlaces: [enlace('d1', 't1'), enlace('d2', 't1'), enlace('d2', 't2')],
})

describe('Uno borra, y otro sigue usando lo mismo sin saberlo', () => {
  it.each([[200, 300], [300, 200]])('un término borrado (en el %i) no se lleva una definición a la que otro puso otro término (en el %i)', (borrado, puesto) => {
    const c = juntar(tras(BASE, [borrado, mandarAPapelera('terminos', 't1')]), tras(BASE, [puesto, poner('d1', 't2')]))
    expect([donde(c), comoEsta(c, 'terminos', 't1')]).toEqual(['t2', 'papelera'])
  })

  it('una cita corregida antes de borrar la definición sigue en la papelera, corregida; después, se ve', () => {
    const borrada = tras(BASE, [100, mandarAPapelera('definiciones', 'd1')])
    const vaciada = tras(borrada, [110, vaciarPapelera()])
    const antes = tras(BASE, [50, corregirCita('d1')])
    const despues = tras(BASE, [150, corregirCita('d1')])
    expect([donde(juntar(borrada, antes)), donde(juntar(vaciada, antes))]).toEqual(['papelera', 'no se ve'])
    expect([donde(juntar(borrada, despues)), donde(juntar(vaciada, despues))]).toEqual(['t1', 't1'])
    for (const c of [juntar(borrada, antes), juntar(vaciada, antes)]) expect(c.definiciones.get('d1')?.cita).toBe('Cita ficticia corregida.')
  })

  it.each<[string, Gesto, string]>([
    ['ponerle un término', poner('d1', 't2'), 't1 y t2'],
    ['marcarla como preferida', fijarPreferida('d1', 't1', true), 't1*'],
  ])('%s después de que otro la borre hace que se vea, aunque ya la hubiera vaciado', (_, gesto, esperado) => {
    const borrada = tras(BASE, [100, mandarAPapelera('definiciones', 'd1')])
    const usada = tras(BASE, [150, gesto])
    expect([borrada, tras(borrada, [110, vaciarPapelera()])].map((c) => donde(juntar(c, usada)))).toEqual([esperado, esperado])
  })

  it('un término al que otro cambia el nombre después vuelve, con sus definiciones', () => {
    const c = juntar(tras(BASE, [100, mandarAPapelera('terminos', 't1')]), tras(BASE, [150, corregirNombre('t1')]))
    expect([comoEsta(c, 'terminos', 't1'), donde(c), donde(c, 'd2')]).toEqual(['viva', 't1', 't1 y t2'])
    expect(c.terminos.get('t1')?.nombre).toBe('palabra corregida')
  })

  it('una definición nueva en un término ya borrado se ve en él, y las demás siguen en la papelera; apuntada antes, se va con él', () => {
    const borrado = tras(BASE, [100, mandarAPapelera('terminos', 't1')])
    const despues = juntar(borrado, tras(BASE, [150, apuntar('d3', 't1')]))
    expect([comoEsta(despues, 'terminos', 't1'), donde(despues, 'd3'), donde(despues), donde(despues, 'd2')]).toEqual(['en uso', 't1', 'papelera', 't2'])
    const antes = juntar(borrado, tras(BASE, [50, apuntar('d3', 't1')]))
    expect([comoEsta(antes, 'terminos', 't1'), donde(antes, 'd3'), donde(antes)]).toEqual(['papelera', 'papelera', 'papelera'])
  })

  it('restaurar un término que estaba en uso escribe solo su existencia, y vuelve lo que se había ido con él', () => {
    const enUso = juntar(tras(BASE, [50, mandarAPapelera('terminos', 't1')]), tras(BASE, [60, apuntar('d3', 't1')]))
    const { crudo, cambios } = hacer(enUso, restaurar('terminos', 't1'))
    expect(cambios).toEqual({ 'terminos:t1': VIVA })
    expect([donde(crudo), donde(crudo, 'd2'), donde(crudo, 'd3')]).toEqual(['t1', 't1 y t2', 't1'])
  })

  it('borrar un término no lo deja a la vista porque una de sus definiciones esté también en otro que está en uso', () => {
    // t2 se ve solo por d3, que se apuntó después. Al borrar t1, d2 se queda sin ningún término vivo.
    const conT2EnUso = juntar(tras(BASE, [100, mandarAPapelera('terminos', 't2')]), tras(BASE, [150, apuntar('d3', 't2')]))
    const c = tras(conT2EnUso, [200, mandarAPapelera('terminos', 't1')])
    expect([comoEsta(c, 'terminos', 't1'), comoEsta(c, 'terminos', 't2')]).toEqual(['papelera', 'en uso'])
    expect([donde(c), donde(c, 'd2'), donde(c, 'd3')]).toEqual(['papelera', 'papelera', 't2'])
  })

  describe.each<[string, (readonly [number, Gesto])[]]>([
    ['en la papelera', []],
    ['vaciado', [[110, vaciarPapelera()]]],
  ])('un término %s', (_, y) => {
    const base = juntar(BASE, crudoCon({ versiculos: [versiculo('t1', '1')] }))
    const borrado = tras(base, [100, mandarAPapelera('terminos', 't1')], ...y)
    const enOtro = (en: number, gesto: Gesto) => juntar(borrado, tras(base, [en, gesto]))

    it('se ve si otro le pone después un versículo, solo con ese; si se lo puso antes, no', () => {
      const despues = enOtro(150, ponerEn('t1', '2'))
      expect([comoEsta(despues, 'terminos', 't1'), versiculosDe(despues, 't1')]).toEqual(['en uso', ['2']])
      expect(donde(despues)).toBe(y.length ? 'no se ve' : 'papelera')
      expect(comoEsta(enOtro(50, ponerEn('t1', '2')), 'terminos', 't1')).toBe(y.length ? 'no se ve' : 'papelera')
    })

    it('se ve si otro dice después que es parte de una expresión, pero solo si no está vaciado, y nunca si lo junta en una familia', () => {
      expect(comoEsta(enOtro(150, ponerExpresion('t3', 't1')), 'terminos', 't1')).toBe(y.length ? 'no se ve' : 'en uso')
      expect(comoEsta(enOtro(150, unirFamilia('t3', 't1')), 'terminos', 't1')).toBe(y.length ? 'no se ve' : 'papelera')
    })
  })
})

describe('Uno vacía la papelera, y otro sigue usando lo mismo sin saberlo', () => {
  it('se ve lo mismo vaciando antes o después de juntar, y el término que hace falta conserva su nombre y sus variantes', () => {
    const borrado = tras(BASE, [100, mandarAPapelera('terminos', 't1')])
    const otro = tras(BASE, [150, apuntar('d3', 't1')])
    const vaciarAntes = juntar(tras(borrado, [200, vaciarPapelera()]), otro)
    const vaciarDespues = tras(juntar(borrado, otro), [200, vaciarPapelera()])
    for (const c of [vaciarAntes, vaciarDespues]) {
      expect([comoEsta(c, 'terminos', 't1'), donde(c, 'd3'), donde(c)]).toEqual(['en uso', 't1', 'no se ve'])
      expect(ver(c).visto.terminos.get('t1')).toMatchObject({ nombre: 'palabra ficticia t1', variantes: ['variante ficticia'] })
    }
    expect(ver(vaciarDespues).visto).toEqual(ver(vaciarAntes).visto)
    // Lo guardado no es igual. Quien vació antes de juntar vació el término, con lo suyo. Quien vació después lo veía en uso: vació
    // solo lo que la papelera enseñaba con él, y por eso a él no le vuelve al restaurar el término.
    expect([[...vaciarAntes.marcas.keys()], [...vaciarDespues.marcas.keys()]]).toEqual([['t1'], ['d1']])
    expect([donde(tras(vaciarAntes, [300, restaurar('terminos', 't1')])), donde(tras(vaciarDespues, [300, restaurar('terminos', 't1')]))]).toEqual(['t1', 'no se ve'])
  })

  it('también si otro le había puesto a una definición un término que sigue vivo: se ve en él', () => {
    const borrado = tras(BASE, [200, mandarAPapelera('terminos', 't1')])
    const otro = tras(BASE, [100, poner('d1', 't2')])
    expect(donde(juntar(tras(borrado, [210, vaciarPapelera()]), otro))).toBe('t2')
    expect(donde(tras(juntar(borrado, otro), [210, vaciarPapelera()]))).toBe('t2')
  })

  it('la palabra vaciada que otro puso después en una expresión deja de verse también en el otro, y al importar se dice cuál', () => {
    const otro = tras(BASE, [150, ponerExpresion('t3', 't1')])
    const c = juntar(tras(BASE, [100, mandarAPapelera('terminos', 't1')], [110, vaciarPapelera()]), otro)
    const { fichas, expresiones } = efectoDe(ver(otro), ver(c))
    expect(fichas.map((f) => `${f.nombre}: ${f.antes} → ${f.despues}`)).toEqual(['palabra ficticia t1: viva → no se ve', 'Cita ficticia d1.: viva → no se ve'])
    expect(expresiones).toEqual([{ expresionId: 't3', palabraId: 't1', aparece: false }])
    expect([comoEsta(c, 'terminos', 't3'), ver(c).derivado.avisos]).toEqual(['viva', []])
  })

  it('lo que quien vació no llegó a ver no se da por vaciado: está en la papelera, dice que su término ya no existe, y se puede restaurar', () => {
    const c = juntar(tras(BASE, [100, mandarAPapelera('terminos', 't1')], [110, vaciarPapelera()]), tras(BASE, [50, apuntar('d3', 't1')]))
    expect([donde(c), donde(c, 'd3')]).toEqual(['no se ve', 'papelera'])
    expect(ver(c).derivado.avisos.map((a) => `${a.clase}: ${a.id}`)).toEqual(['termino-vaciado: d3'])
    expect(donde(tras(c, [300, restaurar('definiciones', 'd3')]), 'd3')).toBe('t1')
  })

  it('una cita corregida después se conserva con su término, y las demás de ese término no vuelven', () => {
    const vaciado = tras(BASE, [100, mandarAPapelera('terminos', 't1')], [110, mandarAPapelera('terminos', 't2')], [120, vaciarPapelera()])
    const c = juntar(vaciado, tras(BASE, [150, corregirCita('d1')]))
    expect([donde(c), comoEsta(c, 'terminos', 't1'), donde(c, 'd2')]).toEqual(['t1', 'en uso', 'no se ve'])
    expect(ver(c).visto.definiciones.get('d1')?.cita).toBe('Cita ficticia corregida.')
  })

  it('importar la propia copia de antes de vaciar no devuelve nada', () => {
    const c = tras(BASE, [100, poner('d1', 't2')], [110, quitar('d1', 't1')], [120, mandarAPapelera('terminos', 't1')], [130, mandarAPapelera('definiciones', 'd2')], [140, vaciarPapelera()])
    expect(mismoCrudo(juntar(c, BASE), c)).toBe(true)
  })

  it('un cambio cualquiera entre dos importaciones no cambia lo que traen', () => {
    const vaciado = tras(BASE, [400, mandarAPapelera('terminos', 't1')], [410, vaciarPapelera()])
    const cita = tras(BASE, [500, corregirCita('d1')])
    const nombre = tras(BASE, [300, corregirNombre('t1')])
    const cambio: Gesto = gestoDe(crear('terminos', 't9', { nombre: 'palabra ficticia nueva' }))
    const entreMedias = juntar(tras(juntar(vaciado, cita), [900, cambio]), nombre)
    expect(mismoCrudo(entreMedias, tras(juntar(vaciado, cita, nombre), [900, cambio]))).toBe(true)
    expect([donde(entreMedias), comoEsta(entreMedias, 'terminos', 't1')]).toEqual(['t1', 'en uso'])
    expect(ver(entreMedias).visto.terminos.get('t1')?.nombre).toBe('palabra corregida')
  })

  it('dos que vacían lo mismo guardan lo mismo, aunque tuvieran las definiciones en distinto orden', () => {
    const borrado = tras(BASE, [100, mandarAPapelera('terminos', 't1')], [110, mandarAPapelera('terminos', 't2')])
    const uno = tras(borrado, [120, vaciarPapelera()])
    const otro = tras(alReves(borrado), [130, vaciarPapelera()])
    expect(uno.marcas.get('t1')).toEqual({ id: 't1', tabla: 'terminos', borradoEn: 100, actualizadoEn: 100, con: { d1: 10, d2: 10 } })
    expect(Object.keys(otro.marcas.get('t1')?.con ?? {})).toEqual(['d2', 'd1'])
    expect(textoCanonico(otro.marcas.get('t1'))).toBe(textoCanonico(uno.marcas.get('t1')))
    expect(mismoCrudo(uno, otro)).toBe(true)
  })
})

describe('Cada uno le quita a una definición un término distinto', () => {
  const sinNinguno = juntar(tras(BASE, [100, quitar('d2', 't1')]), tras(BASE, [150, quitar('d2', 't2')]))

  it('se le devuelve el que se le quitó más tarde, y se avisa; si después se borra ese término, se ve en el otro', () => {
    expect(donde(sinNinguno, 'd2')).toBe('t2')
    expect(ver(sinNinguno).derivado.avisos.map((a) => `${a.clase}: ${a.id}`)).toEqual(['devuelta: d2'])
    expect(donde(tras(sinNinguno, [200, mandarAPapelera('terminos', 't2')]), 'd2')).toBe('t1')
  })

  it('si el término devuelto se une a otro, se ve en ese', () => {
    expect(donde(tras(sinNinguno, [200, unirTerminos('t3', ['t2'])]), 'd2')).toBe('t3')
  })

  it('si uno de los dos se había unido a otro, y el otro se borró, se ve en el que queda de la unión, con su aviso', () => {
    const c = juntar(
      tras(BASE, [220, quitar('d2', 't1')], [240, unirTerminos('t3', ['t1'])]),
      tras(BASE, [210, quitar('d2', 't2')]),
      tras(BASE, [230, mandarAPapelera('terminos', 't2')]),
    )
    expect([donde(c, 'd2'), donde(c)]).toEqual(['t3', 't3'])
    expect([comoEsta(c, 'terminos', 't1'), comoEsta(c, 'terminos', 't2')]).toEqual(['papelera', 'papelera'])
    expect(ver(c).derivado.avisos.map((a) => `${a.clase}: ${a.id}`)).toEqual(['devuelta: d2'])
  })
})

describe('Uno une dos términos, y otro sigue usando los dos sin saberlo', () => {
  const base = juntar(BASE, crudoCon({ versiculos: [versiculo('t1', '1')] }))
  const unidos = tras(base, [100, unirTerminos('t3', ['t1'])])

  it('lo que el otro pone o quita después en el que se fue llega al que queda', () => {
    const otro = tras(
      base,
      [150, ponerEn('t1', '2')],
      [155, quitarVersiculo('t1', lucas('1'))],
      [160, quitar('d2', 't1')],
      [170, fijarPreferida('d1', 't1', true)],
    )
    const c = juntar(unidos, otro)
    expect([donde(c), donde(c, 'd2'), versiculosDe(c, 't3')]).toEqual(['t3*', 't2', ['2']])
  })

  it('una preferida que el otro había marcado antes en el que se fue también', () => {
    expect(donde(juntar(unidos, tras(base, [50, fijarPreferida('d1', 't1', true)])))).toBe('t3*')
  })

  it('la preferida del que queda lo sigue siendo aunque el otro la ponga después, sin marcar, en el que se fue: nadie dijo que no', () => {
    const marcada = tras(base, [40, poner('d1', 't3')], [50, fijarPreferida('d1', 't3', true)])
    const c = juntar(tras(marcada, [100, unirTerminos('t3', ['t2'])]), tras(marcada, [150, poner('d1', 't2')]))
    expect([donde(c), comoEsta(c, 'terminos', 't2')]).toEqual(['t1 y t3*', 'papelera'])
    // Y si quien la pone es el mismo que después los une, tampoco hace falta escribir nada de la preferida.
    const x = hacer(tras(marcada, [150, poner('d1', 't2')]), unirTerminos('t3', ['t2']), 200)
    expect([Object.keys(x.cambios).filter((k) => k.startsWith('enlaces:')), seVeEn(x.calculo, 'd1')]).toEqual([[], ['t1', 't3*']])
  })

  it('un versículo que se quita del que queda no vuelve con las copias de los demás ni al unirlo a otro más; al restaurar el que se fue, a él sí', () => {
    const quitado = tras(juntar(unidos, tras(base, [120, ponerEn('t1', '2')])), [150, quitarVersiculo('t3', lucas('1'))], [160, quitarVersiculo('t3', lucas('2'))])
    expect(versiculosDe(quitado, 't3')).toEqual([])
    expect(versiculosDe(juntar(quitado, base), 't3')).toEqual([])
    expect(versiculosDe(tras(quitado, [200, unirTerminos('t2', ['t3'])]), 't2')).toEqual([])
    expect(versiculosDe(tras(quitado, [200, restaurar('terminos', 't1')]), 't1')).toEqual(['1', '2'])
  })

  it('si el otro cambia después el que se fue, vuelven a ser dos, cada uno con lo suyo', () => {
    const c = juntar(unidos, tras(base, [150, corregirNombre('t1')]))
    expect([comoEsta(c, 'terminos', 't1'), comoEsta(c, 'terminos', 't3')]).toEqual(['viva', 'viva'])
    expect([donde(c), versiculosDe(c, 't1'), versiculosDe(c, 't3')]).toEqual(['t1', ['1'], []])
  })

  it('si el otro los une al revés, se queda el de menor identificador, con lo de los dos', () => {
    const alContrario = tras(base, [150, poner('d1', 't2')], [160, unirTerminos('t1', ['t3'])], [170, apuntar('d3', 't1')])
    const c = juntar(tras(unidos, [180, apuntar('d4', 't3')]), alContrario)
    expect([comoEsta(c, 'terminos', 't1'), comoEsta(c, 'terminos', 't3')]).toEqual(['viva', 'papelera'])
    expect([donde(c), donde(c, 'd2'), donde(c, 'd3'), donde(c, 'd4')]).toEqual(['t1 y t2', 't1 y t2', 't1', 't1'])
  })
})

describe('Cada uno marca una preferida distinta', () => {
  it('se ve la última; si después se borra, la otra no se enciende sola', () => {
    const c = juntar(tras(BASE, [100, fijarPreferida('d2', 't1', true)]), tras(BASE, [150, fijarPreferida('d1', 't1', true)]))
    expect([donde(c), donde(c, 'd2')]).toEqual(['t1*', 't1 y t2'])
    const borrada = tras(c, [200, mandarAPapelera('definiciones', 'd1')])
    expect(donde(borrada, 'd2')).toBe('t1 y t2')
    expect(donde(tras(borrada, [300, restaurar('definiciones', 'd1')]))).toBe('t1*')
  })

  it('si se borra el término y se restaura, se ve la misma y sigue el aviso: borrarlo no decide entre las dos', () => {
    const c = juntar(tras(BASE, [100, fijarPreferida('d2', 't1', true)]), tras(BASE, [150, fijarPreferida('d1', 't1', true)]))
    const deVuelta = tras(c, [200, mandarAPapelera('terminos', 't1')], [300, restaurar('terminos', 't1')])
    expect([donde(deVuelta), donde(deVuelta, 'd2')]).toEqual(['t1*', 't1 y t2'])
    expect(ver(deVuelta).derivado.avisos.map((a) => a.clase)).toEqual(['preferidas'])
    expect(ver(deVuelta).derivado.avisos).toEqual(ver(c).derivado.avisos)
  })

  it('si uno borra el término y otro, sin saberlo, marca después otra preferida en él, al restaurarlo se ve la del otro', () => {
    const marcada = tras(BASE, [50, fijarPreferida('d1', 't1', true)])
    const c = juntar(tras(marcada, [100, mandarAPapelera('terminos', 't1')]), tras(marcada, [150, fijarPreferida('d2', 't1', true)]))
    expect([comoEsta(c, 'terminos', 't1'), donde(c, 'd2')]).toEqual(['papelera', 't2'])
    const deVuelta = tras(c, [200, restaurar('terminos', 't1')])
    expect([donde(deVuelta), donde(deVuelta, 'd2'), ver(deVuelta).derivado.avisos]).toEqual(['t1', 't1* y t2', []])
  })

  it('una que se borró siendo la preferida no le quita el sitio a la otra al restaurarla, aunque su marca sea posterior', () => {
    const adelantado = tras(BASE, [300, fijarPreferida('d1', 't1', true)], [310, mandarAPapelera('definiciones', 'd1')])
    const c = juntar(adelantado, tras(BASE, [150, fijarPreferida('d2', 't1', true)]))
    expect(donde(c, 'd2')).toBe('t1* y t2')
    const restaurada = tras(c, [400, restaurar('definiciones', 'd1')])
    expect([donde(restaurada), donde(restaurada, 'd2')]).toEqual(['t1', 't1* y t2'])
  })
})

describe('Documentos y ediciones', () => {
  const CON_OBRAS = crudoCon({
    terminos: [termino('t1')],
    autores: [autor('a1')],
    obras: [obra('o1', { autorId: 'a1' }), obra('o2', { autorId: 'a1' })],
    ediciones: [edicion('e1', 'o1')],
    definiciones: [definicion('d1', { obraId: 'o2' }), definicion('d2', { obraId: 'o1', edicionId: 'e1' })],
    enlaces: [enlace('d1', 't1'), enlace('d2', 't1')],
  })

  it('al unir dos documentos, lo que está en la papelera pasa también al que queda, y así vuelve si otro lo había restaurado', () => {
    const borrada = tras(CON_OBRAS, [50, mandarAPapelera('definiciones', 'd1')])
    const c = juntar(tras(borrada, [100, unirObras('o1', ['o2'])], [110, vaciarPapelera()]), tras(borrada, [80, restaurar('definiciones', 'd1')]))
    expect([donde(c), comoEsta(c, 'obras', 'o1'), comoEsta(c, 'obras', 'o2')]).toEqual(['t1', 'viva', 'no se ve'])
    expect(ver(c).visto.definiciones.get('d1')?.obraId).toBe('o1')
  })

  it('y lo que ya se había vaciado, también', () => {
    const borrada = tras(CON_OBRAS, [50, mandarAPapelera('definiciones', 'd1')])
    const unidas = tras(borrada, [60, vaciarPapelera()], [100, unirObras('o1', ['o2'])])
    expect(unidas.definiciones.get('d1')?.obraId).toBe('o1')
    const c = juntar(unidas, tras(borrada, [80, restaurar('definiciones', 'd1')]))
    expect([donde(c), ver(c).visto.definiciones.get('d1')?.obraId, comoEsta(c, 'obras', 'o2')]).toEqual(['t1', 'o1', 'papelera'])
  })

  it('una edición apuntada después de que otro borrara el documento lo pone en uso, y no saca de la papelera a las demás', () => {
    const sinUsar = juntar(CON_OBRAS, crudoCon({ obras: [obra('o3')], ediciones: [edicion('e3', 'o3')] }))
    const borrada = tras(sinUsar, [100, mandarAPapelera('obras', 'o3')])
    const otro = tras(sinUsar, [150, gestoDe(crear('ediciones', 'e4', { obraId: 'o3', titulo: 'Edición Ficticia nueva' }))])
    const como = (c: Crudo) => [comoEsta(c, 'obras', 'o3'), comoEsta(c, 'ediciones', 'e3'), comoEsta(c, 'ediciones', 'e4')]
    expect(como(juntar(borrada, otro))).toEqual(['en uso', 'papelera', 'viva'])
    expect(como(juntar(tras(borrada, [110, vaciarPapelera()]), otro))).toEqual(['en uso', 'no se ve', 'viva'])
  })

  it('las ediciones de un documento que se vació no vuelven porque otro lo cite después', () => {
    // La situación 40 de un revisor: la edición vaciada volvía viva, y nadie la usaba.
    const vaciada = tras(CON_OBRAS, [100, mandarAPapelera('definiciones', 'd2')], [110, mandarAPapelera('obras', 'o1')], [120, vaciarPapelera()])
    const c = juntar(vaciada, tras(CON_OBRAS, [150, gestoDe(crear('definiciones', 'd9', { cita: 'Cita ficticia nueve.', obraId: 'o1' }, { t1: false }))]))
    expect([comoEsta(c, 'obras', 'o1'), comoEsta(c, 'ediciones', 'e1'), donde(c, 'd2'), donde(c, 'd9')]).toEqual(['en uso', 'no se ve', 'no se ve', 't1'])
  })

  it('una definición que se restaura cuando su edición ya es de otro documento se ve sin ella, y la conserva guardada', () => {
    const c = tras(
      CON_OBRAS,
      [100, mandarAPapelera('definiciones', 'd2')],
      [150, gestoDe(corregir('ediciones', 'e1', { obraId: 'o2' }))],
      [200, restaurar('definiciones', 'd2')],
    )
    expect(ver(c).visto.definiciones.get('d2')).toMatchObject({ borradoEn: null, obraId: 'o1', edicionId: null })
    expect(c.definiciones.get('d2')?.edicionId).toBe('e1')
  })

  it('corregir una cita en un aparato al que no le llegó el documento no lo borra: vuelve a verse cuando llega', () => {
    const sinDocumento = { ...CON_OBRAS, obras: new Map([...CON_OBRAS.obras].filter(([id]) => id !== 'o2')) }
    const corregida = tras(sinDocumento, [100, corregirCita('d1')])
    expect(ver(corregida).visto.definiciones.get('d1')?.obraId).toBeNull()
    expect(ver(juntar(corregida, CON_OBRAS)).visto.definiciones.get('d1')).toMatchObject({ cita: 'Cita ficticia corregida.', obraId: 'o2' })
  })
})

describe('Con el reloj atrasado', () => {
  it('lo que hace un aparato va siempre después de lo que ya tiene guardado: una definición borrada sola no se toma por una que se fue con su término', () => {
    const base = crudoCon({
      terminos: [termino('t1', { existeEn: 999_000 }), termino('t2', { existeEn: 1_000_000 })],
      definiciones: [definicion('d1', { existeEn: 1_000_000 })],
      enlaces: [enlace('d1', 't1', { actualizadoEn: 1_000_000 }), enlace('d1', 't2', { actualizadoEn: 1_000_000 })],
    })
    // Su reloj dice 500 y 600: manda la fecha más alta que tiene guardada, y una más.
    const ahora = (reloj: number, c: Crudo) => Math.max(reloj, fechaMasAlta(c) + 1)
    const sinT2 = tras(base, [ahora(500, base), mandarAPapelera('terminos', 't2')])
    const sola = tras(sinT2, [ahora(600, sinT2), mandarAPapelera('definiciones', 'd1')])
    expect([sola.terminos.get('t2')?.borradoEn, sola.definiciones.get('d1')?.borradoEn]).toEqual([1_000_001, 1_000_002])
    expect(donde(sola)).toBe('papelera')
    expect(donde(tras(sola, [ahora(700, sola), restaurar('terminos', 't2')]))).toBe('papelera')
  })
})

describe('Con un aparato que sigue en la versión 1', () => {
  const trasV1 = (e: EstadoV1, ...pasos: (readonly [en: number, pedido: Pedido])[]): EstadoV1 =>
    pasos.reduce((x, [en, pedido]) => hacerEnV1(x, pedido, crearReloj(() => en)), e)
  const mandar = (tabla: Tabla, id: string): Pedido => ({ op: 'mandar', tabla, id })
  const v1 = trasV1(
    estadoVacio(),
    [5, crear('terminos', 't1', { nombre: 'palabra ficticia una' })],
    [6, crear('terminos', 't2', { nombre: 'palabra ficticia dos' })],
    [7, crear('terminos', 't3', { nombre: 'palabra ficticia tres' })],
    [10, crear('definiciones', 'd1', { cita: 'Cita ficticia una.' }, { t1: false })],
    [11, crear('definiciones', 'd2', { cita: 'Cita ficticia dos.' }, { t1: false })],
  )

  it('se actualiza con un término en la papelera: al restaurarlo vuelve con sus definiciones, menos la que se borró aparte', () => {
    const c = desdeV1(trasV1(v1, [90, mandar('definiciones', 'd2')], [100, mandar('terminos', 't1')]))
    expect([donde(c), donde(c, 'd2')]).toEqual(['papelera', 'papelera'])
    const restaurado = tras(c, [200, restaurar('terminos', 't1')])
    expect([donde(restaurado), donde(restaurado, 'd2')]).toEqual(['t1', 'papelera'])
  })

  it.each([50, 150])('borra allí un término, y su definición no se va si en la versión 2 se le había puesto otro (en el %i)', (puesto) => {
    const c = juntar(desdeV1(trasV1(v1, [100, mandar('terminos', 't1')])), tras(desdeV1(v1), [puesto, poner('d1', 't2')]))
    expect([donde(c), donde(c, 'd2')]).toEqual(['t2', 'papelera'])
  })

  it('borra allí un término al que en la versión 2 se le cambia el nombre después: vuelve con sus definiciones', () => {
    const c = juntar(desdeV1(trasV1(v1, [100, mandar('terminos', 't1')])), tras(desdeV1(v1), [150, corregirNombre('t1')]))
    expect([donde(c), donde(c, 'd2')]).toEqual(['t1', 't1'])
  })

  it('importar la propia copia antigua no devuelve un término que ya se había cambiado o quitado', () => {
    // En la versión 1, d1 pasa de t1 a t2. Ya en la 2, se le pone t3 y se le quita t2.
    const cambiada = trasV1(v1, [50, corregir('definiciones', 'd1', {}, { t2: false })])
    const c = tras(desdeV1(cambiada), [100, poner('d1', 't3')], [150, quitar('d1', 't2')])
    expect(donde(c)).toBe('t3')
    expect(donde(juntar(c, desdeV1(v1)))).toBe('t3')
    expect(donde(juntar(c, desdeV1(cambiada)))).toBe('t3')
  })

  it('ni el que tenía antes de cambiarla vuelve al quitarle el que se quedó con el de ahora', () => {
    // En la versión 1, d1 pasa de t1 a t2, y las dos copias se importan. Ya en la 2, t2 se une a t3, se le pone t4 y se le quita t3.
    const c = juntar(desdeV1(v1), desdeV1(trasV1(v1, [50, corregir('definiciones', 'd1', {}, { t2: false })])))
    const conT4 = tras(c, [100, unirTerminos('t3', ['t2'])], [110, gestoDe(crear('terminos', 't4', { nombre: 'palabra ficticia cuatro' }))], [120, poner('d1', 't4')])
    expect(donde(conT4)).toBe('t3 y t4')
    expect(donde(tras(conT4, [130, quitar('d1', 't3')]))).toBe('t4')
  })

  it('cambia allí una definición de término, y en la versión 2 esos dos se unen: se ve en el que queda, se una antes o después de importar', () => {
    const alli = desdeV1(trasV1(v1, [50, corregir('definiciones', 'd1', {}, { t3: false })]))
    const aqui = tras(desdeV1(v1), [100, poner('d1', 't2')], [120, quitar('d1', 't2')])
    const unir = unirTerminos('t1', ['t3'])
    for (const c of [juntar(tras(aqui, [130, unir]), alli), tras(juntar(aqui, alli), [130, unir])]) {
      expect([donde(c), ver(c).derivado.avisos]).toEqual(['t1', []])
    }
  })

  it('borra allí un término y además vacía: su definición se pierde de vista también donde se le había puesto otro, y se dice', () => {
    // La versión 1 pone a la definición la misma marca que si se hubiera vaciado ella. Se admite hasta que se actualice.
    const aqui = tras(desdeV1(v1), [50, poner('d1', 't2')])
    const c = juntar(aqui, desdeV1(trasV1(v1, [100, mandar('terminos', 't1')], [110, { op: 'vaciar' }])))
    expect(donde(c)).toBe('no se ve')
    const cambio = efectoDe(ver(aqui), ver(c)).fichas.find((f) => f.id === 'd1')
    expect(cambio).toMatchObject({ tabla: 'definiciones', antes: 'viva', despues: 'no se ve' })
  })
})

describe('Con un solo aparato, un gesto no cambia lo que no se dijo', () => {
  // Se borra t1, y al restaurar solo d1 se sigue viendo, «en uso». d2, que también estaba en él, se ve en t2.
  const enUso = tras(BASE, [100, mandarAPapelera('terminos', 't1')], [110, restaurar('definiciones', 'd1')])

  it('corregir una definición que se ve en un término vivo no la hace aparecer en otro que está «en uso»', () => {
    expect([comoEsta(enUso, 'terminos', 't1'), donde(enUso), donde(enUso, 'd2')]).toEqual(['en uso', 't1', 't2'])
    const corregida = tras(enUso, [120, corregirCita('d2')])
    expect(donde(corregida, 'd2')).toBe('t2')
    expect(donde(tras(corregida, [130, restaurar('terminos', 't1')]), 'd2')).toBe('t1 y t2')
  })

  it('y la que se le pone a uno «en uso» sigue en él aunque después se borre otro de sus términos', () => {
    const puesta = tras(enUso, [120, poner('d2', 't3')], [130, poner('d2', 't1')])
    expect(donde(puesta, 'd2')).toBe('t1 y t2 y t3')
    const sinT2 = hacer(puesta, mandarAPapelera('terminos', 't2'), 140)
    expect(donde(sinT2.crudo, 'd2')).toBe('t1 y t3')
    expect(sinT2.efecto.enlaces.map((l) => `${l.definicionId} en ${l.terminoId}`)).toEqual(['d2 en t2'])
  })
})

describe('Un formulario abierto en dos pestañas', () => {
  it('guardar una ficha nueva que ya se guardó en la otra, y que allí se vació, crea otra: la vaciada no se toca', () => {
    const c = tras(BASE, [50, mandarAPapelera('definiciones', 'd1')], [60, vaciarPapelera()])
    const { crudo } = hacer(c, apuntar('d1', 't2'))
    expect([donde(crudo, 'nuevo-1'), donde(crudo)]).toEqual(['t2', 'no se ve'])
    expect(crudo.definiciones.get('d1')).toBe(c.definiciones.get('d1'))
  })
})
