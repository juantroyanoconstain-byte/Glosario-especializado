import { describe, expect, it } from 'vitest'
import type { Calculo, Crudo, Enlace } from '../../../src/datos/nucleo/tipos'
import { vista } from '../../../src/datos/nucleo/vista'
import { borrada, crudoCon, definicion, enlace, expresion, familia, marca, termino, versiculo } from './ayudas'
import { seVeEn, situacion, ver } from './ayudas-vista'

const quitado = (en: number) => ({ actualizadoEn: en, borradoEn: en })

/** «x» se unió a «n» en el momento 50. */
const UNIDOS = [termino('n', { actualizadoEn: 50, existeEn: 50 }), borrada(termino('x'), 50, 'n')]

describe('b) Un término unido a otro', () => {
  it('sigue en la papelera, y todo lo suyo se ve en el que queda', () => {
    const c = ver(
      crudoCon({
        terminos: [...UNIDOS, termino('z')],
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', 'x', { preferida: true })],
        versiculos: [versiculo('x', '1'), versiculo('x', '2', { otraForma: true })],
        familias: [familia('x', 'z')],
        expresiones: [expresion('z', 'x')],
      }),
    )
    expect(situacion(c, 'terminos', 'x')).toBe('papelera')
    expect(seVeEn(c, 'd1')).toEqual(['n*'])
    expect([...c.visto.versiculos.keys()]).toEqual(['n~lucas.1.1', 'n~lucas.1.2~otra'])
    expect([...c.visto.familias.values()]).toEqual([familia('n', 'z')])
    expect([...c.visto.expresiones.values()]).toEqual([expresion('z', 'n')])
    expect(Object.fromEntries(c.derivado.destino)).toEqual({ x: 'n' })
    expect(c.derivado.aportes.get('x')).toEqual({
      a: 'n',
      apuntes: ['enlaces:d1~x', 'expresiones:z~x', 'familias:x~z', 'versiculos:x~lucas.1.1', 'versiculos:x~lucas.1.2~otra'],
    })
    expect(c.derivado.avisos).toEqual([]) // lo pidió el dueño: no hay nada que avisar
  })

  it('al restaurarlo recupera lo suyo, y el otro se queda solo con lo que era de él', () => {
    const unidos = crudoCon({
      terminos: UNIDOS,
      definiciones: [definicion('d1'), definicion('d2')],
      enlaces: [enlace('d1', 'x'), enlace('d2', 'n')],
      versiculos: [versiculo('x', '1'), versiculo('n', '2')],
    })
    const loDeCadaUno = (c: Calculo) => [seVeEn(c, 'd1'), seVeEn(c, 'd2'), [...c.visto.versiculos.keys()].sort()]
    expect(loDeCadaUno(ver(unidos))).toEqual([['n'], ['n'], ['n~lucas.1.1', 'n~lucas.1.2']])

    const restaurado = { ...unidos, terminos: new Map(unidos.terminos).set('x', termino('x', { existeEn: 70 })) }
    expect(loDeCadaUno(ver(restaurado))).toEqual([['x'], ['n'], ['n~lucas.1.2', 'x~lucas.1.1']])
  })
})

describe('b) Lo que llega, cuando el que queda ya tiene lo mismo', () => {
  /** El mismo versículo en los dos: cómo está en «n» y cómo llega de «x». ¿Se ve en «n»? */
  const versiculoEnN = (propio: object, llega: object) => ver(crudoCon({
    terminos: UNIDOS,
    versiculos: [versiculo('n', '1', propio), versiculo('x', '1', llega)],
  })).visto.versiculos.get('n~lucas.1.1')

  it('si lo tiene puesto, sigue puesto; y si llega puesto también, con la fecha del más reciente', () => {
    expect(versiculoEnN({ actualizadoEn: 12 }, quitado(90))).toEqual(versiculo('n', '1', { actualizadoEn: 12 }))
    expect(versiculoEnN({ actualizadoEn: 12 }, { actualizadoEn: 30 })).toEqual(versiculo('n', '1', { actualizadoEn: 30 }))
    expect(versiculoEnN({ actualizadoEn: 30 }, { actualizadoEn: 12 })).toEqual(versiculo('n', '1', { actualizadoEn: 30 }))
  })

  it('por eso, uno puesto después de borrar el que queda lo hace necesario, lo tuviera ya él o no', () => {
    const terminos = [borrada(termino('n'), 60), borrada(termino('x'), 50, 'n')]
    for (const suyos of [[], [versiculo('n', '1')]]) {
      const c = ver(crudoCon({ terminos, versiculos: [...suyos, versiculo('x', '1', { actualizadoEn: 70 })] }))
      expect(situacion(c, 'terminos', 'n')).toBe('en uso')
    }
  })

  it('si lo tiene quitado de después de la unión y de lo que llega, sigue quitado', () => {
    expect(versiculoEnN(quitado(60), {})?.borradoEn).toBe(60)
    expect(versiculoEnN(quitado(50), {})?.borradoEn).toBe(50) // en el mismo momento de unirlos
    expect(versiculoEnN(quitado(60), { actualizadoEn: 60 })?.borradoEn).toBe(60) // y en el mismo de lo que llega
  })

  it('si lo tenía quitado de antes de la unión, se ve lo que llega', () => {
    expect(versiculoEnN(quitado(49), {})).toEqual(versiculo('n', '1'))
  })

  it('si lo que llega se puso después de quitarlo, se ve', () => {
    expect(versiculoEnN(quitado(60), { actualizadoEn: 61 })?.borradoEn).toBeNull()
  })

  it('si está quitado en los dos, sigue quitado, con la fecha del más tarde', () => {
    expect(versiculoEnN(quitado(60), quitado(70))?.borradoEn).toBe(70)
    expect(versiculoEnN(quitado(70), quitado(60))?.borradoEn).toBe(70)
  })

  it('lo que se quitó de otro que también se le unió no tapa nada, sea cual sea el primero que llega', () => {
    // «a» y «x» se unieron a «n». En uno sigue puesto; del otro se quitó después, cuando ya se veía en «n».
    const enN = (puesto: string, quitadoDe: string) =>
      ver(crudoCon({
        terminos: [termino('n'), borrada(termino('a'), 50, 'n'), borrada(termino('x'), 50, 'n')],
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', puesto), enlace('d1', quitadoDe, { ...quitado(60), preferida: true })],
        versiculos: [versiculo(puesto, '1'), versiculo(quitadoDe, '1', quitado(60))],
      }))
    for (const c of [enN('a', 'x'), enN('x', 'a')]) {
      expect(c.visto.versiculos.get('n~lucas.1.1')).toEqual(versiculo('n', '1'))
      expect([seVeEn(c, 'd1'), [...c.derivado.devueltos]]).toEqual([['n'], []])
    }
  })

  it('lo que se quitó del que queda no vuelve, aunque se quitara también, y antes, de otro de los unidos', () => {
    // De «y» se quitó antes de ponerlo en «x»: por eso solo, seguiría puesto. Pero después se quitó también de «n», donde ya se veía.
    const c = ver(crudoCon({
      terminos: [termino('n'), borrada(termino('x'), 50, 'n'), borrada(termino('y'), 50, 'n'), termino('z')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'y', quitado(9)), enlace('d1', 'x'), enlace('d1', 'n', quitado(60)), enlace('d1', 'z')],
      versiculos: [versiculo('y', '1', quitado(9)), versiculo('x', '1'), versiculo('n', '1', quitado(60))],
    }))
    expect(seVeEn(c, 'd1')).toEqual(['z'])
    expect(c.visto.versiculos.get('n~lucas.1.1')?.borradoEn).not.toBeNull()
  })

  it('si no lo tiene, llega como esté', () => {
    const c = ver(crudoCon({ terminos: UNIDOS, versiculos: [versiculo('x', '1', quitado(30))] }))
    expect(c.visto.versiculos.get('n~lucas.1.1')?.borradoEn).toBe(30)
  })

  it('la fecha de la unión es la de la marca si el unido se vació después', () => {
    const c = (borradoEnN: number) =>
      ver(crudoCon({
        terminos: UNIDOS,
        versiculos: [versiculo('n', '1', quitado(borradoEnN)), versiculo('x', '1')],
        marcas: [marca('terminos', 'x', 80, { unidoA: 'n' })],
      })).visto.versiculos.get('n~lucas.1.1')?.borradoEn
    expect(c(80)).toBe(80)
    expect(c(79)).toBeNull()
  })
})

describe('b) Una definición que está en los dos', () => {
  const enLosDos = (enN: Partial<Enlace>, enX: Partial<Enlace>) =>
    ver(crudoCon({ terminos: UNIDOS, definiciones: [definicion('d1')], enlaces: [enlace('d1', 'n', enN), enlace('d1', 'x', enX)] }))

  it('es la preferida según lo último que se dijo de ella en cualquiera de los dos', () => {
    expect(seVeEn(enLosDos({ preferida: false, preferidaEn: 20 }, { preferida: true, preferidaEn: 30 }), 'd1')).toEqual(['n*'])
    expect(seVeEn(enLosDos({ preferida: true, preferidaEn: 20 }, { preferida: false, preferidaEn: 30 }), 'd1')).toEqual(['n'])
    expect(seVeEn(enLosDos({ preferida: true, preferidaEn: 30 }, { preferida: false, preferidaEn: 20 }), 'd1')).toEqual(['n*'])
  })

  it('con los empates de la fusión: «sí»; y entre dos de la versión 1, la más reciente', () => {
    expect(seVeEn(enLosDos({ preferida: false, preferidaEn: 20 }, { preferida: true, preferidaEn: 20 }), 'd1')).toEqual(['n*'])
    const v1 = (preferida: boolean, segunV1: number) => ({ preferida, segunV1, actualizadoEn: 12 }) // retocados: a) no los quita
    expect(seVeEn(enLosDos(v1(true, 20), v1(false, 30)), 'd1')).toEqual(['n'])
  })

  it('si en el que queda estaba quitada de antes, vuelve a verse, y como llega', () => {
    const c = enLosDos({ preferida: true, preferidaEn: 40, actualizadoEn: 40, borradoEn: 40 }, { preferida: false, preferidaEn: 20 })
    expect(c.visto.enlaces.get('d1~n')).toEqual(enlace('d1', 'n', { nombre: 'palabra ficticia x', preferidaEn: 20 }))
  })

  it('cada cosa, del que mande: si está puesta desde cuándo, de uno; si es la preferida, del otro', () => {
    const c = enLosDos({ actualizadoEn: 20, preferida: true, preferidaEn: 40 }, { actualizadoEn: 30, preferidaEn: 30 })
    expect(c.visto.enlaces.get('d1~n')).toEqual(enlace('d1', 'n', { nombre: 'palabra ficticia x', actualizadoEn: 30, preferida: true, preferidaEn: 40 }))
  })

  it('el enlace propio se mira como está guardado, no como lo dejó a)', () => {
    // En la versión 1, d1 pasó de «n» a «x»: a) quita el de «n». Pero al unirlos, el de «x» dice que en «n» sigue puesta.
    const c = ver(crudoCon({
      terminos: UNIDOS,
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'n', { segunV1: 20, preferida: true, preferidaEn: 40 }), enlace('d1', 'x', { segunV1: 30 })],
    }))
    expect(seVeEn(c, 'd1')).toEqual(['n*'])
  })

  it('pero la marca que le puso la versión 1, y que ya no cuenta, tampoco vuelve al unirlos', () => {
    // En la versión 1, d1 fue la preferida de «n» y después pasó a «z». En la 2 el dueño la puso en «x», sin marcarla, y unió «x» a «n».
    const c = ver(crudoCon({
      terminos: [...UNIDOS, termino('z')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'n', { segunV1: 20, preferida: true }), enlace('d1', 'z', { segunV1: 30 }), enlace('d1', 'x', { preferidaEn: 0 })],
    }))
    expect(seVeEn(c, 'd1')).toEqual(['n', 'z'])
  })

  it('si llega de dos, se mezclan los tres: lo que trajo el primero no se pierde al llegar el segundo', () => {
    const c = ver(crudoCon({
      terminos: [...UNIDOS, borrada(termino('y'), 51, 'n')],
      definiciones: [definicion('d1')],
      enlaces: [
        enlace('d1', 'n', { segunV1: 20 }),
        enlace('d1', 'x', { segunV1: 30, actualizadoEn: 40, preferida: true, preferidaEn: 40 }),
        enlace('d1', 'y', { actualizadoEn: 35, preferidaEn: 35 }),
      ],
    }))
    expect(seVeEn(c, 'd1')).toEqual(['n*'])
  })

  it('pero no si el que llega está quitado: entonces nadie dice que siga puesta', () => {
    const c = ver(
      crudoCon({
        terminos: [...UNIDOS, termino('z')],
        definiciones: [definicion('d1')],
        enlaces: [
          enlace('d1', 'n', { segunV1: 20 }),
          enlace('d1', 'x', { segunV1: 30, actualizadoEn: 40, borradoEn: 40 }),
          enlace('d1', 'z', { actualizadoEn: 40 }),
        ],
      }),
    )
    expect(seVeEn(c, 'd1')).toEqual(['z'])
  })
})

describe('b) Lazos entre los dos que se unen', () => {
  it('un lazo de familia que llega se ve con sus dos lados en orden, como los demás', () => {
    // El de «a» con «b» pasa a ser el de «z» con «b»: el que estaba a la izquierda queda a la derecha.
    const c = ver(crudoCon({ terminos: [termino('b'), termino('z'), borrada(termino('a'), 50, 'z')], familias: [familia('a', 'b')] }))
    expect([...c.visto.familias.values()]).toEqual([familia('b', 'z')])
  })

  it('un lazo de familia o una expresión que los unía desaparece', () => {
    const c = ver(crudoCon({ terminos: UNIDOS, familias: [familia('x', 'n')], expresiones: [expresion('x', 'n')] }))
    expect(c.visto.familias.size).toBe(0)
    expect(c.visto.expresiones.size).toBe(0)
    expect(c.derivado.aportes.get('x')?.apuntes).toEqual(['expresiones:x~n', 'familias:n~x'])
  })

  it('y también el de un término consigo mismo (una copia dañada), esté en el orden que esté', () => {
    const c = ver(crudoCon({ terminos: UNIDOS, familias: [familia('x', 'n'), familia('x', 'x')], expresiones: [expresion('x', 'x')] }))
    expect(c.visto.familias.size).toBe(0)
    expect(c.visto.expresiones.size).toBe(0)
    expect(c.derivado.aportes.get('x')?.apuntes).toEqual(['expresiones:x~x', 'familias:n~x', 'familias:x~x'])
  })
})

describe('b) Un lazo que se quitó del que queda, si después se une también el término del otro lado', () => {
  /** «x» se unió a «n» (50); el lazo de «n» con «y» se quitó, y después «y» se unió a «z» (70). Los lazos que se ven puestos. */
  const puestos = (x: string, y: string, quitadoEl: number, puestoEl = 10) => {
    const { visto } = ver(crudoCon({
      terminos: [termino('n'), borrada(termino(x), 50, 'n'), termino('z'), borrada(termino(y), 70, 'z')],
      familias: [familia(x, y, { actualizadoEn: puestoEl }), familia('n', y, quitado(quitadoEl))],
      expresiones: [expresion(x, y, { actualizadoEn: puestoEl }), expresion('n', y, quitado(quitadoEl))],
    }))
    return [...visto.familias, ...visto.expresiones].filter(([, a]) => a.borradoEn === null).map(([id]) => id)
  }

  // Cuál de los dos pasa antes depende de su identificador: no puede notarse.
  it.each([['a', 'b'], ['b', 'a']])('no vuelve, si quien lo quitó ya lo veía (%s y %s)', (x, y) => {
    expect(puestos(x, y, 60)).toEqual([])
    expect(puestos(x, y, 50)).toEqual([])
  })

  it.each([['a', 'b'], ['b', 'a']])('se ve, si se quitó antes de esa unión, o si se puso después de quitarlo (%s y %s)', (x, y) => {
    expect(puestos(x, y, 49)).toEqual(['n~z', 'n~z'])
    expect(puestos(x, y, 60, 61)).toEqual(['n~z', 'n~z'])
  })
})

describe('b) Cadenas', () => {
  it('lo de un término pasa salto a salto hasta el último', () => {
    const c = ver(
      crudoCon({
        terminos: [termino('n'), borrada(termino('x'), 50, 'a'), borrada(termino('a'), 60, 'n')],
        definiciones: [definicion('d1'), definicion('d2')],
        enlaces: [enlace('d1', 'x'), enlace('d2', 'a')],
        familias: [familia('x', 'a'), familia('x', 'n')],
      }),
    )
    expect([seVeEn(c, 'd1'), seVeEn(c, 'd2')]).toEqual([['n'], ['n']])
    expect(Object.fromEntries(c.derivado.destino)).toEqual({ x: 'n', a: 'n' })
    expect(Object.fromEntries(c.derivado.aportes)).toEqual({
      x: { a: 'a', apuntes: ['enlaces:d1~x', 'familias:a~x', 'familias:n~x'] },
      a: { a: 'n', apuntes: ['enlaces:d1~a', 'enlaces:d2~a', 'familias:a~n'] },
    })
    expect(c.visto.familias.size).toBe(0)
  })

  it('en cada salto cuenta lo que tenía quitado el de en medio', () => {
    const c = (quitadoEnA: number) =>
      ver(
        crudoCon({
          terminos: [termino('n'), borrada(termino('x'), 50, 'a'), borrada(termino('a'), 60, 'n')],
          versiculos: [versiculo('x', '1'), versiculo('a', '1', { actualizadoEn: quitadoEnA, borradoEn: quitadoEnA })],
        }),
      ).visto.versiculos.get('n~lucas.1.1')?.borradoEn
    expect(c(55)).toBe(55) // se quitó de «a» cuando ya veía lo de «x»
    expect(c(45)).toBeNull()
  })

  it('lo que se quitó del último tapa lo que ya se veía en él: cuentan todas las uniones que llevan hasta allí', () => {
    // «x» se unió a «a», y «a», a «n» (50). De «n» se quitó el 55.
    const c = (unionDeX: number) =>
      ver(crudoCon({
        terminos: [termino('n'), borrada(termino('x'), unionDeX, 'a'), borrada(termino('a'), 50, 'n')],
        versiculos: [versiculo('x', '1'), versiculo('n', '1', quitado(55))],
      })).visto.versiculos.get('n~lucas.1.1')?.borradoEn
    expect(c(55)).toBe(55)
    expect(c(56)).toBeNull()
  })

  it('una cadena muy larga no agota nada', () => {
    const largo = 20_000
    const id = (i: number) => `t${String(i).padStart(6, '0')}`
    const terminos = Array.from({ length: largo }, (_, i) => borrada(termino(id(i)), 50 + i, id(i + 1)))
    const c = vista(crudoCon({ terminos: [...terminos, termino(id(largo))], definiciones: [definicion('d1')], enlaces: [enlace('d1', id(0))] }))
    expect(seVeEn(c, 'd1')).toEqual([id(largo)])
  })
})

describe('b) En qué término acaba', () => {
  const con = (n: Partial<Parameters<typeof crudoCon>[0]>): Crudo =>
    crudoCon({
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'x')],
      ...n,
      terminos: [borrada(termino('x'), 50, 'n'), ...(n.terminos ?? [])],
    })

  it('vale esté como esté: si está en la papelera, lo del otro está en la papelera con él', () => {
    const c = ver(con({ terminos: [borrada(termino('n'), 70)] }))
    expect(situacion(c, 'definiciones', 'd1')).toBe('papelera')
    expect(Object.fromEntries(c.derivado.conSuTermino)).toEqual({ d1: ['n'] })
  })

  it('y si se vació, con él', () => {
    const c = ver(con({ marcas: [marca('terminos', 'n', 70, { con: { d1: 10 } })] }))
    expect(situacion(c, 'definiciones', 'd1')).toBe('no se ve')
    expect(Object.fromEntries(c.derivado.vaciadasConSuTermino)).toEqual({ d1: ['n'] })
  })

  it('si no consta en ningún sitio, no hay unión: lo suyo sigue con él', () => {
    const c = ver(con({}))
    expect([c.derivado.destino.size, c.derivado.aportes.size]).toEqual([0, 0])
    expect(Object.fromEntries(c.derivado.conSuTermino)).toEqual({ d1: ['x'] })
  })

  it('manda la ficha; lo que diga la marca solo vale si no hay ficha', () => {
    const terminos = [termino('n'), termino('m')]
    const conFicha = (unidoA?: string) => crudoCon({
      terminos: [...terminos, borrada(termino('x'), 50, unidoA)],
      marcas: [marca('terminos', 'x', 60, { unidoA: 'm' })],
    })
    expect(vista(conFicha('n')).derivado.destino.get('x')).toBe('n')
    expect(vista(conFicha()).derivado.destino.has('x')).toBe(false)
    const sinFicha = ver(crudoCon({
      terminos,
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'x')],
      marcas: [marca('terminos', 'x', 60, { unidoA: 'm' })],
    }))
    expect(seVeEn(sinFicha, 'd1')).toEqual(['m'])
  })

  it('un término vivo no se ha unido a nadie, diga lo que diga su marca vieja', () => {
    const c = ver(crudoCon({
      terminos: [termino('n'), termino('x', { existeEn: 70 })],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'x')],
      marcas: [marca('terminos', 'x', 60, { unidoA: 'n' })],
    }))
    expect(seVeEn(c, 'd1')).toEqual(['x'])
  })

  it('ni aunque lo diga su propia ficha (una copia dañada)', () => {
    const c = ver(crudoCon({
      terminos: [termino('n'), termino('x', { unidoA: 'n' })],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 'x')],
    }))
    expect(seVeEn(c, 'd1')).toEqual(['x'])
    expect(c.derivado.destino.size).toBe(0)
  })
})

describe('b) Círculos: cada aparato los unió al revés', () => {
  const circulo = crudoCon({
    terminos: [borrada(termino('t2'), 50, 't1'), borrada(termino('t1'), 60, 't2'), borrada(termino('t9'), 40, 't2')],
    definiciones: [definicion('d1'), definicion('d2'), definicion('d9')],
    enlaces: [enlace('d1', 't1'), enlace('d2', 't2'), enlace('d9', 't9')],
    versiculos: [versiculo('t2', '1')],
  })

  it('se ve el de menor identificador, entero, con lo de todos', () => {
    const c = ver(circulo)
    expect(['t1', 't2', 't9'].map((t) => situacion(c, 'terminos', t))).toEqual(['en uso', 'papelera', 'papelera'])
    expect([seVeEn(c, 'd1'), seVeEn(c, 'd2'), seVeEn(c, 'd9')]).toEqual([['t1'], ['t1'], ['t1']])
    expect(c.visto.versiculos.get('t1~lucas.1.1')?.borradoEn).toBeNull()
    expect(c.visto.terminos.get('t1')).toEqual(termino('t1', { existeEn: 60 })) // sin `unidoA`
    expect(c.derivado.ocultos.size).toBe(0)
  })

  it('y se avisa', () => {
    const { derivado } = ver(circulo)
    expect(derivado.porNecesidad.get('terminos:t1')).toEqual({
      desde: 'papelera',
      por: { definiciones: [], obras: [], ediciones: [], apuntes: [], circulo: ['t1', 't2'] },
      parcial: false,
    })
    expect(derivado.avisos).toEqual([
      {
        clase: 'circulo',
        tabla: 'terminos',
        id: 't1',
        con: ['terminos:t2'],
        frase: 'Varios términos se unieron unos con otros, en círculo: se ve «palabra ficticia t1», con lo de todos.',
      },
    ])
  })

  it('cuenta como un término vivo: una definición que está en él no saca a ningún otro de la papelera', () => {
    const c = ver(
      crudoCon({
        terminos: [borrada(termino('t2'), 50, 't1'), borrada(termino('t1'), 50, 't2'), borrada(termino('t3'), 50)],
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', 't1'), enlace('d1', 't3', { actualizadoEn: 90 })],
      }),
    )
    expect(seVeEn(c, 'd1')).toEqual(['t1'])
    expect(situacion(c, 'terminos', 't3')).toBe('papelera')
  })

  it('de tres o más, se empiece a mirar por donde se empiece', () => {
    // t1 → t2 → t3 → t1, y t9 colgando de t3.
    const terminos = [
      borrada(termino('t1'), 50, 't2'),
      borrada(termino('t2'), 50, 't3'),
      borrada(termino('t3'), 50, 't1'),
      borrada(termino('t9'), 50, 't3'),
    ]
    for (const orden of [[0, 1, 2, 3], [1, 2, 0, 3], [2, 0, 1, 3], [3, 0, 1, 2]]) {
      const c = ver(
        crudoCon({
          terminos: orden.flatMap((i) => terminos[i] ?? []),
          definiciones: [definicion('d2'), definicion('d3'), definicion('d9')],
          enlaces: [enlace('d2', 't2'), enlace('d3', 't3'), enlace('d9', 't9')],
        }),
      )
      expect(Object.fromEntries(c.derivado.destino)).toEqual({ t2: 't1', t3: 't1', t9: 't1' })
      expect(['d2', 'd3', 'd9'].map((d) => seVeEn(c, d))).toEqual([['t1'], ['t1'], ['t1']])
      expect(c.derivado.avisos.map((a) => a.con)).toEqual([['terminos:t2', 'terminos:t3']])
    }
  })

  it('si hay varios, cada uno se corta por su cuenta', () => {
    const c = ver(crudoCon({
      terminos: [borrada(termino('t4'), 50, 't3'), borrada(termino('t2'), 50, 't1'), borrada(termino('t1'), 50, 't2'), borrada(termino('t3'), 50, 't4')],
      definiciones: [definicion('d2'), definicion('d4')],
      enlaces: [enlace('d2', 't2'), enlace('d4', 't4')],
    }))
    expect([seVeEn(c, 'd2'), seVeEn(c, 'd4')]).toEqual([['t1'], ['t3']])
    expect(c.derivado.avisos.map((a) => [a.id, a.con])).toEqual([['t1', ['terminos:t2']], ['t3', ['terminos:t4']]])
  })

  it('un término unido a sí mismo (una copia dañada) también es un círculo', () => {
    const c = ver(crudoCon({ terminos: [borrada(termino('t1'), 50, 't1')], definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1')] }))
    expect(seVeEn(c, 'd1')).toEqual(['t1'])
  })

  /** Del que queda del círculo, «t1», no hay ficha ni nombre: solo su marca. */
  const soloSuMarca = crudoCon({
    terminos: [borrada(termino('t2'), 60, 't1')],
    definiciones: [definicion('d2')],
    enlaces: [enlace('d2', 't2')],
    marcas: [marca('terminos', 't1', 50, { unidoA: 't2' })],
  })

  it('aunque del que se ve no quede más que su marca, se ve entero', () => {
    const c = ver(soloSuMarca)
    expect(seVeEn(c, 'd2')).toEqual(['t1'])
    expect(c.derivado.porNecesidad.get('terminos:t1')).toMatchObject({ desde: 'recreada', parcial: false })
  })

  it('y el aviso es el del círculo, no el de una definición sin su palabra: a ese término no lo pide ninguna', () => {
    const { derivado } = ver(soloSuMarca)
    expect(derivado.porNecesidad.get('terminos:t1')?.por).toEqual({ definiciones: [], obras: [], ediciones: [], apuntes: [], circulo: ['t1', 't2'] })
    expect(derivado.avisos).toEqual([
      {
        clase: 'circulo',
        tabla: 'terminos',
        id: 't1',
        con: ['terminos:t2'],
        frase: 'Varios términos se unieron unos con otros, en círculo: se ve «Término sin nombre (recuperado)», con lo de todos.',
      },
    ])
  })
})
