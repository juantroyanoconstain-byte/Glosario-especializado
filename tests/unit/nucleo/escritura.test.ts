import { describe, expect, it } from 'vitest'
import {
  aplicar,
  comoSeVeria,
  ensayar,
  ensayarAhora,
  escrituraVacia,
  MARGEN_DEL_RELOJ,
  noEscribeNada,
  type Escritura,
  type Gesto,
} from '../../../src/datos/nucleo/escritura'
import { fechaMasAlta, mismoCrudo } from '../../../src/datos/nucleo/crudo'
import { FECHA_INTERNA_MAXIMA } from '../../../src/datos/nucleo/limites'
import { fusionarCrudo } from '../../../src/datos/nucleo/fusion'
import type { Calculo, Crudo } from '../../../src/datos/nucleo/tipos'
import { borrada, crudoCon, definicion, edicion, enlace, marca, obra, termino, versiculo } from './ayudas'
import { A_LA_PAPELERA, cambiosEntre, contador, hacer, noHaceNada, PREFERIDA, SIGUE_VIVA, SIN_PREFERIDA, T, VIVA } from './ayudas-gestos'
import { seVeEn, situacion, ver } from './ayudas-vista'

type Cosas = { [K in keyof Escritura]?: Record<string, Escritura[K] extends Map<infer _, infer V> ? V : never> }

/** Una escritura cualquiera, dicha con objetos en vez de con mapas. */
const escritura = (cosas: Cosas): Escritura =>
  Object.assign(escrituraVacia(), Object.fromEntries(Object.entries(cosas).map(([k, v]) => [k, new Map(Object.entries(v))])))
/** Un gesto que escribe eso, sin mirar nada. */
const escribe = (cosas: Cosas): Gesto => () => escritura(cosas)

const aplicada = (crudo: Crudo, cosas: Cosas) => cambiosEntre(crudo, aplicar(crudo, escritura(cosas), T))
const quitado = { actualizadoEn: 50, borradoEn: 50 }
const LUCAS_1_2 = { terminoId: 't1', libro: 'lucas', capitulo: 1, versiculo: '2', otraForma: false } as const

describe('Poner una escritura en lo guardado', () => {
  const base = crudoCon({
    terminos: [termino('t1'), termino('t2')],
    definiciones: [definicion('d1')],
    enlaces: [enlace('d1', 't1', { segunV1: 5 })],
    versiculos: [versiculo('t1', '2', quitado)],
  })

  it('el contenido lleva la fecha del gesto, y la existencia no se toca', () => {
    expect(aplicada(base, { contenido: { 'terminos:t1': { nombre: 'otra ficticia' } } })).toEqual({ 'terminos:t1': { nombre: 'otra ficticia', actualizadoEn: T } })
  })

  it('la existencia también, y el contenido no se toca', () => {
    expect(aplicada(base, { existencia: { 'terminos:t1': { borrada: true } } })).toEqual({ 'terminos:t1': A_LA_PAPELERA })
    expect(aplicada(base, { existencia: { 'terminos:t1': { borrada: true, unidoA: 't2' } } })).toEqual({ 'terminos:t1': { ...A_LA_PAPELERA, unidoA: 't2' } })
    expect(aplicada(crudoCon({ terminos: [borrada(termino('t1'), 50, 't2')] }), { existencia: { 'terminos:t1': { borrada: false } } })).toEqual({
      'terminos:t1': { ...VIVA, unidoA: 'quitado' },
    })
  })

  it('una ficha nueva nace en el momento del gesto', () => {
    const nueva = { contenido: { 'terminos:t3': { nombre: 'nueva ficticia', variantes: [] } }, existencia: { 'terminos:t3': { borrada: false } } }
    expect(aplicar(base, escritura(nueva), T).terminos.get('t3')).toEqual(termino('t3', { nombre: 'nueva ficticia', creadoEn: T, actualizadoEn: T, existeEn: T }))
  })

  it('un término recreado se guarda con lo que se recordaba de él', () => {
    const recreado = termino('t3', { nombre: 'recordada ficticia', creadoEn: 40, actualizadoEn: 40, existeEn: 40 })
    expect(aplicar(base, escritura({ existencia: { 'terminos:t3': { borrada: false, recreado } } }), T).terminos.get('t3')).toEqual({ ...recreado, existeEn: T })
  })

  it('un enlace nuevo, sin fecha de preferida si no se dice si lo es; en uno que ya está, solo lo que se dice', () => {
    // De la preferida no se ha dicho nada: un «no» con la fecha de hoy le ganaría a un «sí» anterior si los dos términos se unen.
    expect(aplicada(base, { enlaces: { 'd1~t2': { existe: { borrado: false, nombre: 'palabra ficticia t2' } } } })).toEqual({
      'enlaces:d1~t2': enlace('d1', 't2', { actualizadoEn: T, preferidaEn: 0 }),
    })
    expect(aplicada(base, { enlaces: { 'd1~t2': { existe: { borrado: false, nombre: 'palabra ficticia t2' }, preferida: false } } })).toEqual({
      'enlaces:d1~t2': enlace('d1', 't2', { actualizadoEn: T, ...SIN_PREFERIDA }),
    })
    expect(aplicada(base, { enlaces: { 'd1~t2': { existe: { borrado: false, nombre: 'palabra ficticia t2' }, preferida: true } } })).toEqual({
      'enlaces:d1~t2': enlace('d1', 't2', { actualizadoEn: T, ...PREFERIDA }),
    })
    expect(aplicada(base, { enlaces: { 'd1~t1': { existe: { borrado: true, nombre: 'palabra ficticia t1' } } } })).toEqual({ 'enlaces:d1~t1': { actualizadoEn: T, borradoEn: T } })
    expect(aplicada(base, { enlaces: { 'd1~t1': { preferida: true } } })).toEqual({ 'enlaces:d1~t1': PREFERIDA })
  })

  it('un enlace que llega de otro término, entero: vale lo que llega, y no lo que hubiera guardado', () => {
    const llega = enlace('d1', 't2', { actualizadoEn: 30, preferidaEn: 20, preferida: true })
    expect(aplicada(base, { enlaces: { 'd1~t2': { preferida: false, llega } } })).toEqual({ 'enlaces:d1~t2': { ...llega, ...SIN_PREFERIDA } })
    const yaHabia = { ...base, enlaces: new Map(base.enlaces).set('d1~t2', enlace('d1', 't2', { ...quitado, actualizadoEn: 25, borradoEn: 25 })) }
    expect(aplicada(yaHabia, { enlaces: { 'd1~t2': { preferida: false, llega } } })).toEqual({ 'enlaces:d1~t2': { actualizadoEn: 30, borradoEn: null, preferidaEn: T } })
  })

  it('un apunte, entero: puesto o quitado', () => {
    expect(aplicada(base, { apuntes: { 'versiculos:t1~lucas.1.2': { ...LUCAS_1_2, quitado: false } } })).toEqual({ 'versiculos:t1~lucas.1.2': { actualizadoEn: T, borradoEn: null } })
    expect(aplicar(base, escritura({ apuntes: { 'versiculos:t1~lucas.1.2~otra': { ...LUCAS_1_2, otraForma: true, quitado: true } } }), T).versiculos.get('t1~lucas.1.2~otra')).toEqual(
      versiculo('t1', '2', { otraForma: true, actualizadoEn: T, borradoEn: T }),
    )
  })

  it('una marca lleva sus propias fechas', () => {
    const m = marca('terminos', 't1', 10, { con: { d1: 10 } })
    expect(aplicada(base, { marcas: { t1: m } })).toEqual({ 'marcas:t1': m })
  })

  it('no quita nada, salvo la marca de una ficha a la que escribe la existencia', () => {
    const conMarcas = crudoCon({ terminos: [borrada(termino('t1'), 50), borrada(termino('t2'), 50)], marcas: [marca('terminos', 't1', 50), marca('terminos', 't2', 50)] })
    expect(aplicada(conMarcas, { existencia: { 'terminos:t1': { borrada: false } } })).toEqual({ 'terminos:t1': VIVA, 'marcas:t1': 'quitado' })
    expect(aplicada(conMarcas, { contenido: { 'terminos:t1': { nombre: 'otra' } } }), 'cambiar el contenido no la destapa').toEqual({
      'terminos:t1': { nombre: 'otra', actualizadoEn: T },
    })
    const deOtraTabla = crudoCon({ terminos: [termino('t1')], marcas: [marca('obras', 't1', 50)] })
    expect(aplicada(deOtraTabla, { existencia: { 'terminos:t1': { borrada: true } } })).toEqual({ 'terminos:t1': A_LA_PAPELERA })
  })

  it.each<[string, Cosas]>([
    ['una ficha que no existe', { contenido: { 'terminos:t9': { nombre: 'x' } } }],
    ['una ficha que no existe, a la papelera', { existencia: { 'terminos:t9': { borrada: true } } }],
    ['una ficha nueva que nace en la papelera', { contenido: { 'terminos:t9': { nombre: 'x' } }, existencia: { 'terminos:t9': { borrada: true } } }],
    ['un término unido a sí mismo', { existencia: { 'terminos:t1': { borrada: true, unidoA: 't1' } } }],
    ['un término unido a otro que no existe', { existencia: { 'terminos:t1': { borrada: true, unidoA: 't9' } } }],
    ['un término unido que sigue vivo', { existencia: { 'terminos:t1': { borrada: false, unidoA: 't2' } } }],
    ['algo que no es un término, unido', { existencia: { 'definiciones:d1': { borrada: true, unidoA: 't2' } } }],
    ['el enlace de una definición que no existe', { enlaces: { 'd9~t1': { existe: { borrado: false, nombre: '' } } } }],
    ['la preferida de un enlace que no existe', { enlaces: { 'd1~t2': { preferida: true } } }],
    ['la marca de algo que no existe', { marcas: { t9: marca('terminos', 't9', 50) } }],
  ])('no se puede escribir %s: es un fallo del programa', (_, cosas) => {
    expect(() => aplicar(base, escritura(cosas), T)).toThrow(/^Escritura imposible: /)
  })

  describe('ni con una fecha que no vaya por delante de lo que sustituye', () => {
    // Cada registro, con su fecha; y otro término con una mucho más alta, que nadie toca.
    const c = crudoCon({
      terminos: [termino('t1', { actualizadoEn: 70, existeEn: 60 }), borrada(termino('t2'), 20), termino('t3', { actualizadoEn: 500, existeEn: 500 })],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't1', { actualizadoEn: 80, preferidaEn: 90 }), enlace('d1', 't3')],
      versiculos: [versiculo('t1', '2', { actualizadoEn: 75 })],
      marcas: [marca('terminos', 't2', 65), marca('terminos', 't9', 85)],
    })

    it.each<[string, Cosas, number]>([
      ['el contenido de una ficha', { contenido: { 'terminos:t1': { nombre: 'x' } } }, 70],
      ['su existencia', { existencia: { 'terminos:t1': { borrada: true } } }, 60],
      ['la marca que tapa la ficha a la que escribe la existencia', { existencia: { 'terminos:t2': { borrada: false } } }, 65],
      ['la marca de un término del que no hay ficha', { existencia: { 'terminos:t9': { borrada: false, recreado: termino('t9') } } }, 85],
      ['un enlace', { enlaces: { 'd1~t1': { existe: { borrado: true, nombre: '' } } } }, 80],
      ['si un enlace es el preferido', { enlaces: { 'd1~t1': { preferida: true } } }, 90],
      ['un apunte', { apuntes: { 'versiculos:t1~lucas.1.2': { ...LUCAS_1_2, quitado: true } } }, 75],
    ])('%s', (_, cosas, laQueHabia) => {
      const e = escritura(cosas)
      expect(() => aplicar(c, e, laQueHabia)).toThrow(`Escritura imposible: la fecha ${laQueHabia} no es posterior a lo que sustituye.`)
      expect(() => aplicar(c, e, NaN)).toThrow(/^Escritura imposible: /)
      // Con una más, sí: no hace falta pasar de las que no toca. Y al juntarlo con lo de antes, se queda lo escrito.
      const puesto = aplicar(c, e, laQueHabia + 1)
      expect(mismoCrudo(fusionarCrudo(c, puesto).crudo, puesto)).toBe(true)
    })

    it('lo que nace nuevo no sustituye nada: le vale cualquier fecha que se pueda guardar', () => {
      const nuevo = escritura({
        contenido: { 'terminos:t4': { nombre: 'nueva ficticia', variantes: [] } },
        existencia: { 'terminos:t4': { borrada: false } },
        enlaces: { 'd1~t2': { existe: { borrado: false, nombre: 'palabra ficticia t2' } } },
        apuntes: { 'versiculos:t3~lucas.1.2': { ...LUCAS_1_2, terminoId: 't3', quitado: false } },
      })
      expect(aplicar(c, nuevo, 1).terminos.get('t4')?.existeEn).toBe(1)
      expect(() => aplicar(c, nuevo, 0)).toThrow(/^Escritura imposible: /)
    })
  })
})

it('cómo se vería una escritura: con todo lo que lleva, y sin guardarla', () => {
  const base = crudoCon({ terminos: [termino('t1'), termino('t2')] })
  const { visto } = comoSeVeria(base, escritura({
    contenido: { 'terminos:t1': { nombre: 'otra ficticia' } },
    existencia: { 'terminos:t2': { borrada: true } },
    apuntes: { 'versiculos:t1~lucas.1.2': { ...LUCAS_1_2, quitado: false } },
  }))
  expect([visto.terminos.get('t1')?.nombre, visto.terminos.get('t2')?.borradoEn, visto.versiculos.size]).toEqual(['otra ficticia', 11, 1])
  expect(base.terminos.get('t1')?.nombre).toBe('palabra ficticia t1')
})

describe('Ensayar', () => {
  const base = crudoCon({ terminos: [termino('t1')], definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1')] })

  it('hace el gesto sin guardar nada, y dice qué pasaría', () => {
    const x = hacer(base, escribe({ existencia: { 'terminos:t1': { borrada: true } } }))
    expect(x.efecto.fichas.map((f) => [f.id, f.antes, f.despues])).toEqual([['t1', 'viva', 'papelera'], ['d1', 'viva', 'papelera']])
    expect(x.efecto.enlaces).toEqual([{ definicionId: 'd1', terminoId: 't1', aparece: false }])
    expect(base.terminos.get('t1')?.borradoEn).toBe(null)
  })

  it('lo que se guarda después es exactamente lo ensayado', () => {
    const x = ensayar(base, ver(base), escribe({ existencia: { 'terminos:t1': { borrada: true } } }), T, contador())
    expect(mismoCrudo(aplicar(base, x.escritura, T), x.crudo)).toBe(true)
  })

  it('el gesto recibe lo guardado, lo que se ve y de dónde sacar identificadores', () => {
    const calculo = ver(base)
    const nuevoId = contador()
    let recibido: unknown[] = []
    ensayar(base, calculo, (...todo) => ((recibido = todo), escrituraVacia()), T, nuevoId)
    expect(recibido).toEqual([base, calculo, nuevoId])
  })

  it('si no hay nada que escribir, todo sigue siendo lo mismo', () => {
    const calculo = ver(base)
    const x = ensayar(base, calculo, escrituraVacia, T, contador())
    expect(noEscribeNada(x.escritura)).toBe(true)
    expect(x.crudo).toBe(base)
    expect(x.calculo).toBe(calculo)
    expect(Object.values(x.efecto).flat()).toEqual([])
  })
})

describe('La fecha de un gesto', () => {
  const base = crudoCon({ terminos: [termino('t1', { actualizadoEn: 50 })] })
  const otroNombre = escribe({ contenido: { 'terminos:t1': { nombre: 'otra ficticia' } } })

  it('es la hora de este aparato', () => {
    const ensayo = ensayarAhora(base, ver(base), otroNombre, 1000, contador())
    expect([ensayo.T, ensayo.crudo.terminos.get('t1')?.actualizadoEn]).toEqual([1000, 1000])
  })

  it('o, si lo que cambia lleva una fecha posterior, justo por encima', () => {
    const ensayo = ensayarAhora(base, ver(base), otroNombre, 20, contador())
    expect([ensayo.T, ensayo.crudo.terminos.get('t1')?.actualizadoEn]).toEqual([51, 51])
  })

  it('y por encima de todo lo guardado, si hay algo con una fecha igual o posterior, aunque no lo toque', () => {
    const conOtro = crudoCon({ terminos: [termino('t1'), termino('t2', { existeEn: 70 })] })
    for (const hora of [20, 70]) expect(ensayarAhora(conOtro, ver(conOtro), otroNombre, hora, contador()).T).toBe(71)
  })

  it('si por encima no queda sitio, no se guarda; lo que no lleva esa fecha se puede seguir cambiando', () => {
    const alFinal = crudoCon({ terminos: [termino('t1', { actualizadoEn: FECHA_INTERNA_MAXIMA }), termino('t2')] })
    expect(() => ensayarAhora(alFinal, ver(alFinal), otroNombre, 1000, contador())).toThrow('año 9999')
    const elOtro = escribe({ contenido: { 'terminos:t2': { nombre: 'otra ficticia' } } })
    expect(ensayarAhora(alFinal, ver(alFinal), elOtro, 1000, contador()).T).toBe(1000)
  })

  describe('con fechas del futuro, que puso un aparato con la hora adelantada', () => {
    /** La hora de este aparato. */
    const AQUI = 10 * MARGEN_DEL_RELOJ
    /** La primera fecha que ya es del futuro: pasa de la hora de aquí en más del margen. */
    const FUTURO = AQUI + MARGEN_DEL_RELOJ + 1

    const FECHAS = ['creadoEn', 'actualizadoEn', 'existeEn', 'contenidoEn', 'preferidaEn']
    /** Lo que se ve, sin las fechas internas: de un borrado, solo si lo hay. */
    const sinFechas = (c: Calculo): unknown =>
      JSON.parse(
        JSON.stringify(c, (k, v: unknown) => {
          if (FECHAS.includes(k)) return undefined
          if (k === 'borradoEn') return v !== null
          if (v instanceof Map) return Object.fromEntries([...v].sort(([a], [b]) => (a < b ? -1 : 1)))
          return v instanceof Set ? [...v].sort() : v
        }),
      )

    /** Hace el gesto a esa hora, comprobando lo que tiene que cumplir SIEMPRE, salga la fecha que salga. */
    function ahora(crudo: Crudo, gesto: Gesto) {
      const { T, ...ensayo } = ensayarAhora(crudo, ver(crudo), gesto, AQUI, contador())
      expect(ensayo, 'es lo ensayado con esa fecha').toEqual(ensayar(crudo, ver(crudo), gesto, T, contador()))
      expect(mismoCrudo(fusionarCrudo(crudo, ensayo.crudo).crudo, ensayo.crudo), 'juntarlo con una copia de antes no lo deshace').toBe(true)
      const porEncima = ensayar(crudo, ver(crudo), gesto, fechaMasAlta(crudo) + 1, contador())
      expect(sinFechas(ensayo.calculo), 'se ve lo mismo que con la fecha por encima de todo').toEqual(sinFechas(porEncima.calculo))
      return { T, ...ensayo, cambios: cambiosEntre(crudo, ensayo.crudo) }
    }

    /** Dos términos y una definición en los dos, de siempre; cada caso dice qué lleva una fecha del futuro. */
    const con = (cosas: Parameters<typeof crudoCon>[0]) =>
      crudoCon({
        terminos: [termino('t0'), termino('t1')],
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', 't0'), enlace('d1', 't1')],
        versiculos: [versiculo('t1', '2')],
        ...cosas,
      })
    const otraFicha = con({ terminos: [termino('t0', { actualizadoEn: FUTURO + 500 }), termino('t1')] })

    it('no sube por encima de ellas si no hace falta: lleva la hora de aquí', () => {
      const { T, cambios } = ahora(otraFicha, otroNombre)
      expect([T, cambios]).toEqual([AQUI, { 'terminos:t1': { nombre: 'otra ficticia', actualizadoEn: AQUI } }])
    })

    it('o, si aquí hay algo con una fecha igual o posterior que no es del futuro, justo por encima de eso', () => {
      for (const [deAqui, sale] of [[AQUI, AQUI + 1], [AQUI + 7, AQUI + 8], [FUTURO - 1, FUTURO]]) {
        const c = con({ terminos: [termino('t0', { actualizadoEn: FUTURO + 500 }), termino('t1'), termino('t3', { existeEn: deAqui })] })
        expect(ahora(c, otroNombre).T).toBe(sale)
      }
    })

    it('una fecha que pasa de la hora justo el margen todavía no es del futuro', () => {
      const c = con({ terminos: [termino('t0', { actualizadoEn: FUTURO - 1 }), termino('t1')] })
      expect(ahora(c, otroNombre).T).toBe(FUTURO)
    })

    it.each<[string, Parameters<typeof crudoCon>[0], Cosas]>([
      ['el contenido de una ficha', { terminos: [termino('t0'), termino('t1', { actualizadoEn: FUTURO })] }, { contenido: { 'terminos:t1': { nombre: 'otra ficticia' } } }],
      ['su existencia', { terminos: [termino('t0'), termino('t1', { existeEn: FUTURO })] }, { existencia: { 'terminos:t1': { borrada: true } } }],
      [
        'la marca que la tapa',
        { terminos: [termino('t0'), borrada(termino('t1'), 20)], marcas: [marca('terminos', 't1', FUTURO)] },
        { existencia: { 'terminos:t1': { borrada: false } } },
      ],
      [
        'un enlace',
        { enlaces: [enlace('d1', 't0'), enlace('d1', 't1', { actualizadoEn: FUTURO })] },
        { enlaces: { 'd1~t1': { existe: { borrado: true, nombre: 'palabra ficticia t1' } } } },
      ],
      ['si un enlace es el preferido', { enlaces: [enlace('d1', 't0'), enlace('d1', 't1', { preferidaEn: FUTURO })] }, { enlaces: { 'd1~t1': { preferida: true } } }],
      ['un apunte', { versiculos: [versiculo('t1', '2', { actualizadoEn: FUTURO })] }, { apuntes: { 'versiculos:t1~lucas.1.2': { ...LUCAS_1_2, quitado: true } } }],
    ])('si lo que escribe no quedara por delante de lo que sustituye, la de siempre, por encima de todo: %s', (_, delFuturo, cosas) => {
      expect(ahora(con(delFuturo), escribe(cosas)).T).toBe(FUTURO + 1)
    })

    it.each<[string, Parameters<typeof crudoCon>[0], Cosas]>([
      [
        'un versículo puesto en un término que se borró en el futuro',
        { terminos: [termino('t0'), borrada(termino('t1'), FUTURO)], versiculos: [] },
        { apuntes: { 'versiculos:t1~lucas.1.2': { ...LUCAS_1_2, quitado: false } } },
      ],
      [
        'una definición restaurada cuando su único término se borró en el futuro',
        { terminos: [termino('t0'), borrada(termino('t1'), FUTURO)], enlaces: [enlace('d1', 't1')] },
        { existencia: { 'definiciones:d1': { borrada: false } } },
      ],
    ])('y también si con la hora de aquí no se viera lo mismo: %s', (_, delFuturo, cosas) => {
      const antes = con(delFuturo)
      expect(situacion(ver(antes), 'terminos', 't1')).toBe('papelera')
      const { T, calculo } = ahora(antes, escribe(cosas))
      expect([T, situacion(calculo, 'terminos', 't1')]).toEqual([FUTURO + 1, 'en uso'])
    })

    describe('lo que solo se sabe mirando cómo queda', () => {
      // Dos aparatos eligieron cada uno su preferida: se ve la última, d2, y la de d1 está apagada.
      const dos = (deD1: number, deD2: number) =>
        con({
          terminos: [termino('t0', { actualizadoEn: FUTURO + 500 }), termino('t1')],
          definiciones: [definicion('d1'), definicion('d2')],
          enlaces: [enlace('d1', 't1', { preferida: true, preferidaEn: deD1 }), enlace('d2', 't1', { preferida: true, preferidaEn: deD2 })],
        })
      const aLaPapelera = escribe({ existencia: { 'definiciones:d2': { borrada: true } } })

      it('se escribe también con la hora de aquí', () => {
        const { T, cambios } = ahora(dos(20, 30), aLaPapelera)
        expect([T, cambios]).toEqual([
          AQUI,
          { 'definiciones:d2': { existeEn: AQUI, borradoEn: AQUI }, 'enlaces:d1~t1': { preferida: false, preferidaEn: AQUI } },
        ])
      })

      it('y si eso no quedara por delante de lo que sustituye, con la de siempre', () => {
        const { T, cambios } = ahora(dos(FUTURO, FUTURO + 1), aLaPapelera)
        expect([T, cambios['enlaces:d1~t1']]).toEqual([FUTURO + 501, { preferida: false, preferidaEn: FUTURO + 501 }])
      })
    })

    it('el gesto se hace una sola vez: los identificadores nuevos son los mismos con las dos fechas', () => {
      const crear =
        (ademas: Cosas): Gesto =>
        (_crudo, _calculo, nuevoId) => {
          const clave = `terminos:${nuevoId()}`
          return escritura({
            contenido: { [clave]: { nombre: 'nueva ficticia', variantes: [] }, ...ademas.contenido },
            existencia: { [clave]: { borrada: false } },
          })
        }
      // Sola, lleva la hora de aquí; si además cambia la ficha que lleva la fecha del futuro, la de siempre.
      for (const [ademas, sale] of [[{}, AQUI], [{ contenido: { 'terminos:t0': { nombre: 'otra ficticia' } } }, FUTURO + 501]] as const) {
        const nuevoId = contador()
        const ensayo = ensayarAhora(otraFicha, ver(otraFicha), crear(ademas), AQUI, nuevoId)
        expect([ensayo.T, ensayo.crudo.terminos.get('nuevo-1')?.existeEn, ensayo.crudo.terminos.size, nuevoId()]).toEqual([sale, sale, 3, 'nuevo-2'])
      }
    })

    it('si el gesto no escribe nada, todo sigue siendo lo mismo', () => {
      const calculo = ver(otraFicha)
      const x = ensayarAhora(otraFicha, calculo, escrituraVacia, AQUI, contador())
      expect(noEscribeNada(x.escritura)).toBe(true)
      expect(x.crudo).toBe(otraFicha)
      expect(x.calculo).toBe(calculo)
    })
  })
})

describe('Cuándo cambió lo que se coteja («contenidoEn»)', () => {
  const con = (cambios: Parameters<typeof definicion>[1]) =>
    crudoCon({ terminos: [termino('t1')], obras: [obra('o1')], ediciones: [edicion('e1', 'o1')], definiciones: [definicion('d1', { actualizadoEn: 30, ...cambios })], enlaces: [enlace('d1', 't1')] })
  const trasEscribir = (cosas: Cosas, cambios: Parameters<typeof definicion>[1] = {}) => aplicar(con(cambios), escritura(cosas), T).definiciones.get('d1')?.contenidoEn

  it('una nota no lo cambia: si faltaba, es la fecha que tenía', () => {
    const nota = { contenido: { 'definiciones:d1': { miNota: 'Nota ficticia.' } } }
    expect(trasEscribir(nota)).toBe(30)
    expect(trasEscribir(nota, { contenidoEn: 20 })).toBe(20)
  })

  it.each([{ cita: 'Otra cita ficticia.' }, { obraId: 'o1' }, { edicionId: 'e1' }, { localizacion: 'n. 7' }, { pagina: '7' }])('%o sí: es la fecha del gesto', (campos) => {
    expect(trasEscribir({ contenido: { 'definiciones:d1': campos } }, { contenidoEn: 20 })).toBe(T)
  })

  it('escribir lo mismo que había no es un cambio', () => {
    expect(trasEscribir({ contenido: { 'definiciones:d1': { cita: 'Cita ficticia d1.', miNota: 'x' } } })).toBe(30)
  })

  it('mandarla a la papelera, restaurarla o cambiar sus términos no escribe contenido: se queda como esté', () => {
    expect(trasEscribir({ existencia: { 'definiciones:d1': { borrada: true } }, enlaces: { 'd1~t1': { preferida: true } } })).toBe(undefined)
  })

  it('si el gesto lo dice, vale lo que dice: el documento es el mismo con otro identificador', () => {
    expect(trasEscribir({ contenido: { 'definiciones:d1': { obraId: 'o1', contenidoEn: 20 } } })).toBe(20)
  })

  it('una definición nueva no lo lleva; al cambiarla por primera vez, es cuando se creó', () => {
    const nueva = aplicar(con({}), escritura({ contenido: { 'definiciones:d2': { cita: 'Nueva.' } }, existencia: { 'definiciones:d2': { borrada: false } } }), T)
    expect(nueva.definiciones.get('d2')).not.toHaveProperty('contenidoEn')
    expect(aplicar(nueva, escritura({ contenido: { 'definiciones:d2': { miNota: 'x' } } }), T + 1).definiciones.get('d2')?.contenidoEn).toBe(T)
  })
})

describe('Lo que arrastra cualquier gesto', () => {
  describe('la preferida es una sola', () => {
    const tres = crudoCon({
      terminos: [termino('t1'), termino('t2')],
      definiciones: [definicion('d1', { acepcion: 'Una' }), definicion('d2', { acepcion: 'una' }), definicion('d3', { acepcion: 'otra' })],
      enlaces: [
        enlace('d1', 't1', { preferida: true }),
        enlace('d1', 't2', { preferida: true }),
        enlace('d2', 't1'),
        enlace('d3', 't1', { preferida: true }),
      ],
    })

    it('al marcar otra, la que había en ese término y esa acepción deja de serlo', () => {
      const { cambios, calculo } = hacer(tres, escribe({ enlaces: { 'd2~t1': { preferida: true } } }))
      expect(cambios).toEqual({ 'enlaces:d2~t1': PREFERIDA, 'enlaces:d1~t1': SIN_PREFERIDA })
      expect(['d1', 'd2', 'd3'].map((d) => seVeEn(calculo, d))).toEqual([['t1', 't2*'], ['t1*'], ['t1*']])
    })

    it('al pasar una preferida a otra acepción, deja de serlo la que hubiera allí', () => {
      const { cambios } = hacer(tres, escribe({ contenido: { 'definiciones:d1': { acepcion: 'OTRA' } } }))
      expect(cambios).toEqual({ 'definiciones:d1': { acepcion: 'OTRA', actualizadoEn: T, contenidoEn: 10 }, 'enlaces:d3~t1': SIN_PREFERIDA })
    })

    it('salvo que en ese término deje de serlo o se quite', () => {
      const acepcion = { contenido: { 'definiciones:d1': { acepcion: 'otra' } } }
      const desmarcada = hacer(tres, escribe({ ...acepcion, enlaces: { 'd1~t1': { preferida: false } } }))
      expect(desmarcada.cambios).not.toHaveProperty('enlaces:d3~t1')
      const quitada = hacer(tres, escribe({ ...acepcion, enlaces: { 'd1~t1': { existe: { borrado: true, nombre: '' } } } }))
      expect(quitada.cambios).not.toHaveProperty('enlaces:d3~t1')
    })

    describe('también entre las marcadas que no se ven porque siguen con su término', () => {
      // «t1» está en la papelera y se ve porque «d2» y «d4» lo usan. «d1» y «d3», marcadas cada una en su acepción, se fueron con él.
      const enUso = crudoCon({
        terminos: [borrada(termino('t1'), 50)],
        definiciones: [definicion('d1'), definicion('d2', { existeEn: 60 }), definicion('d3', { acepcion: 'otra' }), definicion('d4', { acepcion: 'otra', existeEn: 60 })],
        enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d2', 't1'), enlace('d3', 't1', { preferida: true }), enlace('d4', 't1', { preferida: true })],
      })

      it('quien marca otra (un gesto o un formulario) les quita la marca a las de ese término y esa acepción, y a ninguna más', () => {
        const { cambios } = hacer(enUso, escribe({ enlaces: { 'd2~t1': { preferida: true } } }))
        expect(cambios).toEqual({ 'enlaces:d2~t1': PREFERIDA, 'enlaces:d1~t1': SIN_PREFERIDA })
      })

      it('y también una marcada que pasa a esa acepción', () => {
        const { cambios } = hacer(enUso, escribe({ contenido: { 'definiciones:d4': { acepcion: '' } } }))
        expect(cambios).toEqual({ 'definiciones:d4': { acepcion: '', actualizadoEn: T, contenidoEn: 10 }, 'enlaces:d1~t1': SIN_PREFERIDA })
      })

      it('si el gesto dice otra cosa de una de ellas, vale lo que dice', () => {
        const { cambios } = hacer(enUso, escribe({ enlaces: { 'd2~t1': { preferida: true }, 'd1~t1': { preferida: true } } }))
        expect(cambios).toEqual({ 'enlaces:d2~t1': PREFERIDA, 'enlaces:d1~t1': { preferidaEn: T } })
      })
    })
  })

  describe('un enlace devuelto a la vista', () => {
    const base = crudoCon({
      terminos: [termino('t1'), termino('t2')],
      definiciones: [definicion('d1'), definicion('d2'), definicion('d3')], // a d3 le pasa lo mismo que a d1, y no se toca
      enlaces: [enlace('d1', 't1', quitado), enlace('d2', 't1', quitado), enlace('d2', 't2'), enlace('d3', 't1', quitado)],
    })
    const poner: Cosas = { enlaces: { 'd1~t2': { existe: { borrado: false, nombre: 'palabra ficticia t2' } } } }

    it('queda puesto si el gesto cambia otro enlace de su definición: donde se veía, se sigue viendo', () => {
      expect(seVeEn(ver(base), 'd1')).toEqual(['t1'])
      const { cambios, calculo } = hacer(base, escribe(poner))
      expect(cambios).toEqual({ 'enlaces:d1~t2': enlace('d1', 't2', { actualizadoEn: T, preferidaEn: 0 }), 'enlaces:d1~t1': { actualizadoEn: T, borradoEn: null } })
      expect(seVeEn(calculo, 'd1')).toEqual(['t1', 't2'])
    })

    it('y si se quitó siendo la preferida, vuelve sin la marca: ni se ve con ella, ni la trae al quedar puesto', () => {
      const marcada = { ...base, enlaces: new Map(base.enlaces).set('d1~t1', enlace('d1', 't1', { ...quitado, preferida: true })) }
      expect(seVeEn(ver(marcada), 'd1')).toEqual(['t1'])
      const { cambios, calculo } = hacer(marcada, escribe(poner))
      expect(cambios['enlaces:d1~t1']).toEqual({ actualizadoEn: T, borradoEn: null, ...SIN_PREFERIDA })
      expect(seVeEn(calculo, 'd1')).toEqual(['t1', 't2'])
    })

    it('ni pasa a serlo por una marca que traía un término unido, y que ahí ya no contaba', () => {
      const unidos = crudoCon({
        terminos: [termino('t1'), borrada(termino('otro'), 50, 't1'), termino('t2')],
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', 'otro', { preferida: true }), enlace('d1', 't1', quitado)],
      })
      expect(seVeEn(ver(unidos), 'd1')).toEqual(['t1'])
      expect(seVeEn(hacer(unidos, escribe(poner)).calculo, 'd1')).toEqual(['t1', 't2'])
    })

    it('ni la trae escondida debajo de la que ya lo es: saldría el aviso de que hay dos', () => {
      const conOtra = crudoCon({
        terminos: [termino('t1'), borrada(termino('otro'), 50, 't1'), termino('t2')],
        definiciones: [definicion('d1'), definicion('d9')],
        enlaces: [enlace('d1', 'otro', { preferida: true }), enlace('d1', 't1', quitado), enlace('d9', 't1', { preferida: true, preferidaEn: 60 })],
      })
      const { calculo } = hacer(conOtra, escribe(poner))
      expect([seVeEn(calculo, 'd1'), seVeEn(calculo, 'd9'), calculo.derivado.apagadas.size]).toEqual([['t1', 't2'], ['t1*'], 0])
    })

    it('ni ninguna de dos que lo fueron, si se ponen a la vez', () => {
      const dos = crudoCon({
        terminos: [termino('t1'), termino('t2')],
        definiciones: [definicion('d1'), definicion('d2')],
        enlaces: ['d1', 'd2'].flatMap((d, i) => [enlace(d, 't1', { ...quitado, preferida: true, preferidaEn: 30 + i }), enlace(d, 't2')]),
      })
      const existe = { borrado: false, nombre: 'Palabra ficticia t1' }
      const x = hacer(dos, escribe({ enlaces: { 'd1~t1': { existe }, 'd2~t1': { existe } } }))
      expect([seVeEn(x.calculo, 'd1'), seVeEn(x.calculo, 'd2')]).toEqual([['t1', 't2'], ['t1', 't2']])
    })

    it.each([
      ['sin la marca que tuviera antes el que queda', { preferida: true, preferidaEn: 25 }, { preferida: false, preferidaEn: 26 }],
      ['si tampoco la tenía el que queda, no se decide nada de eso', { preferidaEn: 25 }, {}],
    ])('si el que se ve llega de un término unido, queda puesto como se veía: %s', (_, loQueDecia, cambia) => {
      const llega = crudoCon({
        terminos: [termino('queda'), borrada(termino('otro'), 50, 'queda'), termino('t2')],
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', 'otro', { actualizadoEn: 40, borradoEn: 40, preferidaEn: 25 }), enlace('d1', 'queda', { actualizadoEn: 30, borradoEn: 30, ...loQueDecia })],
      })
      expect(seVeEn(ver(llega), 'd1')).toEqual(['queda'])
      const { cambios, calculo } = hacer(llega, escribe(poner))
      expect(cambios['enlaces:d1~queda']).toEqual({ nombre: 'palabra ficticia otro', actualizadoEn: T, borradoEn: null, ...cambia })
      expect(seVeEn(calculo, 'd1')).toEqual(['queda', 't2'])
    })

    it('salvo que lo que haga sea quitarlo', () => {
      const cambiado = { enlaces: { ...poner.enlaces, 'd1~t1': { existe: { borrado: true, nombre: 'palabra ficticia t1' } } } }
      expect(seVeEn(hacer(base, escribe(cambiado)).calculo, 'd1')).toEqual(['t2'])
    })

    it('un gesto que no toca sus enlaces lo deja como está', () => {
      expect(hacer(base, escribe({ contenido: { 'definiciones:d1': { miNota: 'x' } } })).cambios).toEqual({ 'definiciones:d1': { miNota: 'x', actualizadoEn: T, contenidoEn: 10 } })
    })
  })

  describe('las preferidas que la vista tiene apagadas', () => {
    // Dos aparatos eligieron cada uno la suya: se ve la última, d2.
    const base = crudoCon({
      terminos: [termino('t1'), termino('t2')],
      definiciones: [definicion('d1'), definicion('d2')],
      enlaces: [enlace('d1', 't1', { preferida: true, preferidaEn: 20 }), enlace('d2', 't1', { preferida: true, preferidaEn: 30 }), enlace('d1', 't2'), enlace('d2', 't2')],
    })

    it('no salen al perder el término la suya: se quedan sin marca', () => {
      const { cambios, calculo } = hacer(base, escribe({ existencia: { 'definiciones:d2': { borrada: true } } }))
      expect(cambios).toEqual({ 'definiciones:d2': A_LA_PAPELERA, 'enlaces:d1~t1': SIN_PREFERIDA })
      expect(seVeEn(calculo, 'd1')).toEqual(['t1', 't2'])
    })

    it('ni al desmarcarla, ni al quitarla del término, ni al cambiarla de acepción', () => {
      for (const cosas of [
        { enlaces: { 'd2~t1': { preferida: false } } },
        { enlaces: { 'd2~t1': { existe: { borrado: true, nombre: '' } } } },
        { contenido: { 'definiciones:d2': { acepcion: 'otra' } } },
      ]) {
        expect(hacer(base, escribe(cosas)).cambios).toMatchObject({ 'enlaces:d1~t1': SIN_PREFERIDA })
      }
    })

    it('ni al pasarla a otro término en el que lo fue: allí vuelve sin la marca, y aquí no sale la otra', () => {
      const conT3 = {
        ...base,
        terminos: new Map(base.terminos).set('t3', termino('t3')),
        enlaces: new Map(base.enlaces).set('d2~t3', enlace('d2', 't3', { ...quitado, preferida: true, preferidaEn: 40 })),
      }
      const pasarla: Cosas = { enlaces: { 'd2~t1': { existe: { borrado: true, nombre: '' } }, 'd2~t3': { existe: { borrado: false, nombre: '' } } } }
      const { cambios, calculo } = hacer(conT3, escribe(pasarla))
      expect(cambios).toMatchObject({ 'enlaces:d2~t3': SIN_PREFERIDA, 'enlaces:d1~t1': SIN_PREFERIDA })
      expect([seVeEn(calculo, 'd1'), seVeEn(calculo, 'd2')]).toEqual([['t1', 't2'], ['t2', 't3']])
    })

    it('ni en otra acepción, si es ella la que cambia', () => {
      const { cambios, calculo } = hacer(base, escribe({ contenido: { 'definiciones:d1': { acepcion: 'otra' } } }))
      expect(cambios).toMatchObject({ 'enlaces:d1~t1': SIN_PREFERIDA })
      expect([seVeEn(calculo, 'd1'), seVeEn(calculo, 'd2')]).toEqual([['t1', 't2'], ['t1*', 't2']])
    })

    it('si es el término el que se va a la papelera, tampoco: no se ven en ningún sitio, y con él vuelven como estaban', () => {
      const { cambios, calculo } = hacer(base, escribe({ existencia: { 'terminos:t1': { borrada: true } } }))
      expect(cambios).toEqual({ 'terminos:t1': A_LA_PAPELERA })
      expect([seVeEn(calculo, 'd1'), seVeEn(calculo, 'd2')]).toEqual([['t2'], ['t2']])
    })

    it('si el término sigue enseñando la misma, no se escribe nada de más', () => {
      expect(hacer(base, escribe({ existencia: { 'terminos:t2': { borrada: true } } })).cambios).toEqual({ 'terminos:t2': A_LA_PAPELERA })
      expect(hacer(base, escribe({ existencia: { 'definiciones:d1': { borrada: true } } })).cambios).toEqual({ 'definiciones:d1': A_LA_PAPELERA })
    })

    it('ni si el gesto marca una tercera', () => {
      const conTres = { ...base, definiciones: new Map(base.definiciones).set('d3', definicion('d3')), enlaces: new Map(base.enlaces).set('d3~t1', enlace('d3', 't1')) }
      const { cambios } = hacer(conTres, escribe({ enlaces: { 'd3~t1': { preferida: true } } }))
      expect(cambios).toEqual({ 'enlaces:d3~t1': PREFERIDA, 'enlaces:d1~t1': SIN_PREFERIDA, 'enlaces:d2~t1': SIN_PREFERIDA })
    })

    it('si el gesto la marca, es la suya', () => {
      const { cambios } = hacer(base, escribe({ enlaces: { 'd1~t1': { preferida: true } } }))
      expect(cambios).toEqual({ 'enlaces:d1~t1': { preferidaEn: T }, 'enlaces:d2~t1': SIN_PREFERIDA })
    })

    it('si el término se une a otro, no: lo suyo se ve en el que queda', () => {
      const { cambios } = hacer(base, escribe({ existencia: { 'terminos:t1': { borrada: true, unidoA: 't2' } } }))
      expect(cambios).toEqual({ 'terminos:t1': { ...A_LA_PAPELERA, unidoA: 't2' } })
    })

    it('una que se ve porque se le ha devuelto el término no está apagada, aunque se quitara marcada: no sale, y de ella no se escribe nada', () => {
      // d1 no tiene ningún término puesto, y se ve en t1 porque se le ha devuelto: sin la marca que tenía.
      const devuelto = crudoCon({
        terminos: [termino('t1')],
        definiciones: [definicion('d1'), definicion('d2')],
        enlaces: [enlace('d1', 't1', { ...quitado, preferida: true, preferidaEn: 20 }), enlace('d2', 't1', { preferida: true, preferidaEn: 30 })],
      })
      expect(ver(devuelto).derivado.apagadas.size).toBe(0)
      const { cambios, calculo } = hacer(devuelto, escribe({ existencia: { 'definiciones:d2': { borrada: true } } }))
      expect(cambios).toEqual({ 'definiciones:d2': A_LA_PAPELERA })
      expect(seVeEn(calculo, 'd1')).toEqual(['t1'])
    })

    it.each([
      ['sin más', []],
      ['y el que queda también la tenía quitada', [enlace('d1', 'queda', { actualizadoEn: 30, borradoEn: 30 })]],
    ])('ni aunque el que se ha devuelto llegue de un término unido: %s', (_, suyo) => {
      const llega = crudoCon({
        terminos: [termino('queda'), borrada(termino('otro'), 60, 'queda')],
        definiciones: [definicion('d1'), definicion('d2')],
        enlaces: [enlace('d1', 'otro', { ...quitado, preferida: true, preferidaEn: 20 }), enlace('d2', 'queda', { preferida: true, preferidaEn: 30 }), ...suyo],
      })
      expect([seVeEn(ver(llega), 'd1'), ver(llega).derivado.apagadas.size]).toEqual([['queda'], 0])
      const { cambios, calculo } = hacer(llega, escribe({ existencia: { 'definiciones:d2': { borrada: true } } }))
      expect(cambios).toEqual({ 'definiciones:d2': A_LA_PAPELERA })
      expect(seVeEn(calculo, 'd1')).toEqual(['queda'])
    })

    // d1 se había quitado de «queda» (el 30) y se ve ahí porque llega de «otro», que se unió después (el 50).
    it.each([40, 20])('si llega de un término unido (puesta en él el %i), su «no» se escribe allí, donde está la marca, y no la deja puesta en el que queda', (llegaDel) => {
      const llega = crudoCon({
        terminos: [termino('queda'), borrada(termino('otro'), 50, 'queda')],
        definiciones: [definicion('d1'), definicion('d2')],
        enlaces: [
          enlace('d1', 'otro', { actualizadoEn: llegaDel, preferida: true, preferidaEn: 20 }),
          enlace('d1', 'queda', { actualizadoEn: 30, borradoEn: 30 }),
          enlace('d2', 'queda', { preferida: true, preferidaEn: 45 }),
        ],
      })
      const { cambios, calculo } = hacer(llega, escribe({ existencia: { 'definiciones:d2': { borrada: true } } }))
      expect(cambios).toEqual({ 'definiciones:d2': A_LA_PAPELERA, 'enlaces:d1~otro': SIN_PREFERIDA })
      expect(seVeEn(calculo, 'd1')).toEqual(['queda'])
    })
  })

  describe('una definición que vuelve a verse en otro término, porque el gesto la deja viva', () => {
    // t1 y t2 están en la papelera desde el 50, y se ven porque algo los usa. d1 se puso en t1 después; en t2 estaba de antes, y no se ve.
    const en = (...enlaces: ReturnType<typeof enlace>[]) =>
      crudoCon({
        terminos: [borrada(termino('t1'), 50), borrada(termino('t2'), 50), borrada(termino('unido'), 50, 't2'), termino('t3')],
        definiciones: [definicion('d1'), ...['d2', 'd3', 'd4'].map((d) => definicion(d, { existeEn: 60 }))],
        enlaces: [enlace('d1', 't1', { actualizadoEn: 60 }), enlace('d2', 't2', { preferida: true, preferidaEn: 30 }), ...enlaces],
      })
    const laDeja: Cosas = { existencia: { 'definiciones:d1': { borrada: false } } }

    it.each([20, 40])('no le quita la preferida a la que se ve allí: su marca, del %i, se queda en «no»', (marcadaEl) => {
      const base = en(enlace('d1', 't2', { preferida: true, preferidaEn: marcadaEl }))
      expect([seVeEn(ver(base), 'd1'), seVeEn(ver(base), 'd2')]).toEqual([['t1'], ['t2*']])
      const { cambios, calculo } = hacer(base, escribe(laDeja))
      expect(cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t2': SIN_PREFERIDA })
      expect([seVeEn(calculo, 'd1'), seVeEn(calculo, 'd2')]).toEqual([['t1', 't2'], ['t2*']])
    })

    it('si allí no hay ninguna, vuelve con su marca', () => {
      const base = en(enlace('d1', 't2', { preferida: true }), enlace('d2', 't2', { preferidaEn: 30 }))
      const { cambios, calculo } = hacer(base, escribe(laDeja))
      expect(cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA })
      expect(seVeEn(calculo, 'd1')).toEqual(['t1', 't2*'])
    })

    it('las que estaban apagadas allí siguen como estaban: ese término no ha cambiado de preferida', () => {
      const base = en(enlace('d1', 't2', { preferida: true, preferidaEn: 40 }), enlace('d3', 't2', { preferida: true, preferidaEn: 20 }))
      expect(hacer(base, escribe(laDeja)).cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t2': SIN_PREFERIDA })
    })

    it.each([
      ['sin más', []],
      ['y el que queda la tenía quitada', [enlace('d1', 't2', { actualizadoEn: 5, borradoEn: 5 })]],
    ])('si llega de un término unido, el «no» se escribe allí, donde está la marca, y no la deja puesta en el que queda: %s', (_, suyo) => {
      const base = en(enlace('d1', 'unido', { preferida: true, preferidaEn: 40 }), ...suyo)
      const { cambios, calculo } = hacer(base, escribe(laDeja))
      expect(cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~unido': SIN_PREFERIDA })
      expect([seVeEn(calculo, 'd1'), seVeEn(calculo, 'd2')]).toEqual([['t1', 't2'], ['t2*']])
    })

    it('donde ya se veía preferida lo sigue siendo, y las apagadas de allí, apagadas', () => {
      const base = en(
        enlace('d1', 't1', { actualizadoEn: 60, preferida: true, preferidaEn: 40 }),
        enlace('d3', 't1', { actualizadoEn: 60, preferida: true, preferidaEn: 20 }),
        enlace('d1', 't2', { preferida: true, preferidaEn: 40 }),
      )
      expect(hacer(base, escribe(laDeja)).cambios).toEqual({ 'definiciones:d1': SIGUE_VIVA, 'enlaces:d1~t2': SIN_PREFERIDA })
    })

    it('la que marca el gesto en un término nuevo es la suya, aunque allí hubiera otras', () => {
      const base = en(
        enlace('d1', 't2', { preferida: true, preferidaEn: 40 }),
        enlace('d3', 't3', { preferida: true, preferidaEn: 20 }),
        enlace('d4', 't3', { preferida: true, preferidaEn: 30 }),
      )
      const enT3: Cosas = { ...laDeja, enlaces: { 'd1~t3': { existe: { borrado: false, nombre: 'palabra ficticia t3' }, preferida: true } } }
      // Ya tiene un término vivo: en t2, que sigue «en uso» por d2, no vuelve a verse, porque estaba en él desde antes de borrarlo.
      expect(seVeEn(hacer(base, escribe(enT3)).calculo, 'd1')).toEqual(['t3*'])
    })
  })

  describe('un enlace que llega de un término unido', () => {
    const unidos = (...enlaces: ReturnType<typeof enlace>[]) =>
      crudoCon({ terminos: [termino('queda'), borrada(termino('otro'), 50, 'queda')], definiciones: [definicion('d1'), definicion('d2')], enlaces: [enlace('d2', 'queda'), ...enlaces] })

    it('lo que el gesto dice de él se escribe entero en el que queda, con lo demás tal como se ve, salvo lo que la versión 1 dijo del otro; el del otro no se toca', () => {
      const base = unidos(enlace('d1', 'otro', { preferida: true, preferidaEn: 20, segunV1: 5 }))
      const desmarcarlo = hacer(base, escribe({ enlaces: { 'd1~queda': { preferida: false } } }))
      expect(desmarcarlo.cambios).toEqual({ 'enlaces:d1~queda': enlace('d1', 'queda', { nombre: 'palabra ficticia otro', ...SIN_PREFERIDA }) })
      const quitarlo = hacer(base, escribe({ enlaces: { 'd1~queda': { existe: { borrado: true, nombre: 'otra ficticia' } } } }))
      const suMarca = { preferida: true, preferidaEn: 20 }
      expect(quitarlo.cambios).toEqual({ 'enlaces:d1~queda': enlace('d1', 'queda', { nombre: 'otra ficticia', actualizadoEn: T, borradoEn: T, ...suMarca }) })
    })

    it.each([
      ['de antes', 40, 40],
      ['a la vez: el dueño la pasó de uno a otro', 30, 31],
    ])('también si el que queda lo tenía quitado %s', (_, puestoEl, fecha) => {
      const base = unidos(
        enlace('d1', 'otro', { actualizadoEn: puestoEl, preferida: true, preferidaEn: 40, segunV1: 5 }),
        enlace('d1', 'queda', { actualizadoEn: 30, borradoEn: 30, segunV1: 8 }), // lo que decía de él la versión 1 no cambia
      )
      expect(seVeEn(ver(base), 'd1')).toEqual(['queda*'])
      const { cambios } = hacer(base, escribe({ enlaces: { 'd1~queda': { preferida: false } } }))
      expect(cambios).toEqual({ 'enlaces:d1~queda': { nombre: 'palabra ficticia otro', actualizadoEn: fecha, borradoEn: null, preferidaEn: T } })
    })

    it('el «no» que trae marcar otra no dice nada de él: se escribe donde está la marca, y al deshacer la unión se va sin ella y no se queda', () => {
      const base = unidos(enlace('d1', 'otro', { preferida: true, preferidaEn: 20, segunV1: 5 }))
      const { crudo, cambios } = hacer(base, escribe({ enlaces: { 'd2~queda': { preferida: true } } }))
      expect(cambios).toEqual({ 'enlaces:d2~queda': PREFERIDA, 'enlaces:d1~otro': SIN_PREFERIDA })
      const { calculo } = hacer(crudo, escribe({ existencia: { 'terminos:otro': { borrada: false } } }), T + 1)
      expect([seVeEn(calculo, 'd1'), seVeEn(calculo, 'd2')]).toEqual([['otro'], ['queda*']])
    })

    it('al restaurar el otro, se va con él: no se deja nada escrito en el que queda', () => {
      // En el que queda se ve la preferida d2, que llega del otro; d1, que también llega, está apagada.
      const base = crudoCon({
        terminos: [termino('queda'), borrada(termino('otro'), 50, 'queda')],
        definiciones: [definicion('d1'), definicion('d2')],
        enlaces: [enlace('d1', 'otro', { preferida: true, preferidaEn: 20 }), enlace('d2', 'otro', { preferida: true, preferidaEn: 30 })],
      })
      const { cambios, calculo } = hacer(base, escribe({ existencia: { 'terminos:otro': { borrada: false } } }))
      expect(cambios).toEqual({ 'terminos:otro': { ...VIVA, unidoA: 'quitado' } })
      expect([seVeEn(calculo, 'd1'), seVeEn(calculo, 'd2')]).toEqual([['otro'], ['otro*']])
    })

    it.each([
      ['llega de un tercero, en el que no estaba marcada', enlace('d1', 'tercero')],
      ['ya estaba puesta, sin marcar', enlace('d1', 'queda')],
    ])('y si sigue en el que queda porque %s, tampoco: no hay marca que quitar', (_, sinMarcar) => {
      const base = crudoCon({
        terminos: [termino('queda'), borrada(termino('otro'), 50, 'queda'), borrada(termino('tercero'), 60, 'queda')],
        definiciones: [definicion('d1'), definicion('d2')],
        enlaces: [enlace('d1', 'otro', { preferida: true, preferidaEn: 20 }), sinMarcar, enlace('d2', 'otro', { preferida: true, preferidaEn: 30 })],
      })
      expect([seVeEn(ver(base), 'd1'), seVeEn(ver(base), 'd2')]).toEqual([['queda'], ['queda*']])
      const { cambios, calculo } = hacer(base, escribe({ existencia: { 'terminos:otro': { borrada: false } } }))
      expect(cambios).toEqual({ 'terminos:otro': { ...VIVA, unidoA: 'quitado' } }) // con un «no» quedaría puesta ahí para siempre, aunque se restaurara también el tercero
      expect([seVeEn(calculo, 'd1'), seVeEn(calculo, 'd2')]).toEqual([['otro', 'queda'], ['otro*']])
    })
  })

  it('sin preferidas ni enlaces de por medio, no añade nada', () => {
    const base = crudoCon({ terminos: [termino('t1')] })
    expect(hacer(base, escribe({ existencia: { 'terminos:t1': { borrada: false } } })).cambios).toEqual({ 'terminos:t1': SIGUE_VIVA })
    noHaceNada(base, escribe({}))
  })
})
