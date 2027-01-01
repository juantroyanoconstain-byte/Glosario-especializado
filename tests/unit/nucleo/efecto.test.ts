import { describe, expect, it } from 'vitest'
import { efectoDe, estaALaVista, situacionDe, type Efecto } from '../../../src/datos/nucleo/efecto'
import type { Crudo } from '../../../src/datos/nucleo/tipos'
import { autor, borrada, capitulo, crudoCon, definicion, edicion, enlace, expresion, familia, marca, obra, termino, versiculo } from './ayudas'
import { ver } from './ayudas-vista'

const quitado = { actualizadoEn: 50, borradoEn: 50 }
const NADA: Efecto = { fichas: [], enlaces: [], preferidas: [], versiculos: [], familias: [], expresiones: [], capitulos: [] }

/** El efecto de pasar de unas cosas a otras. Las tablas que no cambian no hace falta repetirlas. */
function pasarDe(antes: Parameters<typeof crudoCon>[0], cambios: Parameters<typeof crudoCon>[0]): Efecto {
  return efectoDe(ver(crudoCon(antes)), ver(crudoCon({ ...antes, ...cambios })))
}
const resumen = (e: Efecto) => e.fichas.map((f) => `${f.tabla}:${f.id} ${f.antes} → ${f.despues}`)

const unaDefinicion: Parameters<typeof crudoCon>[0] = {
  terminos: [termino('t1')],
  definiciones: [definicion('d1')],
  enlaces: [enlace('d1', 't1')],
}

describe('Dónde está cada ficha', () => {
  const c = ver(
    crudoCon({
      terminos: [termino('viva'), borrada(termino('en-uso'), 50), borrada(termino('papelera'), 50), borrada(termino('vaciada'), 50)],
      definiciones: [definicion('d1', { existeEn: 60 })],
      enlaces: [enlace('d1', 'en-uso')],
      marcas: [marca('terminos', 'vaciada', 50)],
    }),
  )
  it('viva, en uso desde la papelera, en la papelera o en ningún sitio', () => {
    const donde = ['viva', 'en-uso', 'papelera', 'vaciada', 'inventada'].map((id) => situacionDe(c, 'terminos', id))
    expect(donde).toEqual(['viva', 'en uso', 'papelera', 'no se ve', 'no se ve'])
  })
  it('a la vista están las dos primeras', () => {
    expect(['viva', 'en-uso', 'papelera', 'vaciada'].map((id) => estaALaVista(c, 'terminos', id))).toEqual([true, true, false, false])
  })
})

describe('Fichas', () => {
  it('si no cambia nada de lo que se ve, no hay efecto, aunque cambie lo guardado', () => {
    expect(pasarDe(unaDefinicion, {})).toEqual(NADA)
    const otrasFechas = { terminos: [termino('t1', { actualizadoEn: 90, existeEn: 90 })], definiciones: [definicion('d1', { contenidoEn: 70 })] }
    expect(pasarDe(unaDefinicion, otrasFechas)).toEqual(NADA)
  })

  it('la que cambia de sitio, y cómo se llama', () => {
    const e = pasarDe(unaDefinicion, { terminos: [borrada(termino('t1'), 50)] })
    expect(e.fichas).toEqual([
      { tabla: 'terminos', id: 't1', nombre: 'palabra ficticia t1', antes: 'viva', despues: 'papelera', nueva: false, campos: [] },
      { tabla: 'definiciones', id: 'd1', nombre: 'Cita ficticia d1.', antes: 'viva', despues: 'papelera', nueva: false, campos: [] },
    ])
  })

  it('la que deja de verse se nombra como se veía', () => {
    const [cambio] = pasarDe({ terminos: [borrada(termino('t1'), 50)] }, { marcas: [marca('terminos', 't1', 50)] }).fichas
    expect(cambio).toMatchObject({ nombre: 'palabra ficticia t1', antes: 'papelera', despues: 'no se ve', nueva: false })
  })

  it('una cita larga se nombra por su principio', () => {
    const larga = 'Cita ficticia muy larga, '.repeat(4)
    const [cambio] = pasarDe({ terminos: [termino('t1')] }, { definiciones: [definicion('d1', { cita: larga })], enlaces: [enlace('d1', 't1')] }).fichas
    expect(cambio?.nombre).toBe(`${larga.slice(0, 57)}…`)
  })

  it('es nueva la que este aparato no conocía; una vaciada que vuelve, no', () => {
    const nuevas = (antes: Parameters<typeof crudoCon>[0]) => pasarDe(antes, { terminos: [termino('t1', { existeEn: 60 })], marcas: [] }).fichas.map((f) => f.nueva)
    expect(nuevas({})).toEqual([true])
    expect(nuevas({ marcas: [marca('terminos', 't1', 50)] })).toEqual([false])
    expect(nuevas({ marcas: [marca('obras', 't1', 50)] }), 'la marca era de otra cosa').toEqual([true])
  })

  it('la misma ficha pasa a estar en uso, o deja de estarlo: la vació otro aparato, y una definición la necesita', () => {
    const cosas = { ...unaDefinicion, definiciones: [definicion('d1', { existeEn: 60 })] }
    const vaciada = { marcas: [marca('terminos', 't1', 50)] }
    expect(resumen(pasarDe(cosas, vaciada))).toEqual(['terminos:t1 viva → en uso'])
    expect(resumen(pasarDe({ ...cosas, ...vaciada }, { marcas: [] }))).toEqual(['terminos:t1 en uso → viva'])
  })

  it('dice los campos que se ven distintos, y no los de dentro', () => {
    const e = pasarDe(unaDefinicion, { definiciones: [definicion('d1', { cita: 'Otra cita ficticia.', pagina: '7', actualizadoEn: 90, existeEn: 90, contenidoEn: 90 })] })
    expect(e.fichas).toMatchObject([{ id: 'd1', antes: 'viva', despues: 'viva', campos: ['cita', 'pagina'] }])
  })

  it('una referencia que deja de verse también es un cambio de lo que se ve', () => {
    const conObra = { ...unaDefinicion, obras: [obra('o1')], definiciones: [definicion('d1', { obraId: 'o1' })] }
    const e = pasarDe(conObra, { obras: [] })
    expect(e.fichas).toMatchObject([{ id: 'o1', despues: 'no se ve' }, { id: 'd1', campos: ['obraId'] }])
  })

  it('por tablas y por identificador, estén como estén guardadas', () => {
    const cosas = {
      terminos: [termino('t2'), termino('t1')],
      autores: [autor('a1')],
      obras: [obra('o1')],
      ediciones: [edicion('e1', 'o1')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't2'), enlace('d1', 't1')],
    }
    const e = pasarDe({}, cosas)
    expect(e.fichas.map((f) => f.id)).toEqual(['t1', 't2', 'a1', 'o1', 'e1', 'd1'])
    expect(e.enlaces.map((l) => l.terminoId)).toEqual(['t1', 't2'])
  })
})

describe('Enlaces y preferidas', () => {
  const dos = { ...unaDefinicion, terminos: [termino('t1'), termino('t2')] }

  it('una definición empieza a verse en un término, y deja de verse en otro', () => {
    const e = pasarDe(dos, { enlaces: [enlace('d1', 't1', quitado), enlace('d1', 't2')] })
    expect(e).toEqual({ ...NADA, enlaces: [{ definicionId: 'd1', terminoId: 't1', aparece: false }, { definicionId: 'd1', terminoId: 't2', aparece: true }] })
  })

  it('al irse el término, deja de verse en él', () => {
    const e = pasarDe({ ...dos, enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d1', 't2')] }, { terminos: [borrada(termino('t1'), 50), termino('t2')] })
    expect([resumen(e), e.enlaces]).toEqual([['terminos:t1 viva → papelera'], [{ definicionId: 'd1', terminoId: 't1', aparece: false }]])
    expect(e.preferidas).toEqual([{ terminoId: 't1', acepcion: '', antes: 'd1', despues: null }])
  })

  it('en un término que solo se veía porque otra lo usaba, cuando ya nada lo usa', () => {
    // d2 lo sacaba de la papelera; d1 se ve también en t2, y por eso no: se veía en él porque se la pusieron después de borrarlo.
    const cosas = {
      terminos: [borrada(termino('t1'), 50), termino('t2')],
      definiciones: [definicion('d1', { existeEn: 60 }), definicion('d2', { existeEn: 60 })],
      enlaces: [enlace('d1', 't1', { actualizadoEn: 60 }), enlace('d1', 't2'), enlace('d2', 't1')],
    }
    const e = pasarDe(cosas, { definiciones: [definicion('d1', { existeEn: 60 }), borrada(definicion('d2'), 70)] })
    expect(resumen(e)).toEqual(['terminos:t1 en uso → papelera', 'definiciones:d2 viva → papelera'])
    expect(e.enlaces).toEqual([{ definicionId: 'd1', terminoId: 't1', aparece: false }, { definicionId: 'd2', terminoId: 't1', aparece: false }])
  })

  it('al irse la definición, también', () => {
    const e = pasarDe(dos, { definiciones: [borrada(definicion('d1'), 50)] })
    expect(e.enlaces).toEqual([{ definicionId: 'd1', terminoId: 't1', aparece: false }])
  })

  const conDos: Parameters<typeof crudoCon>[0] = {
    terminos: [termino('t1')],
    definiciones: [definicion('d1', { acepcion: 'Una' }), definicion('d2', { acepcion: 'una' })],
    enlaces: [enlace('d1', 't1', { preferida: true }), enlace('d2', 't1')],
  }
  it('otra pasa a ser la preferida de ese término y esa acepción; las de las demás no cambian', () => {
    const d3 = definicion('d3', { acepcion: 'otra' })
    const suyo = enlace('d3', 't1', { preferida: true })
    const e = pasarDe(
      { ...conDos, definiciones: [...(conDos.definiciones ?? []), d3], enlaces: [...(conDos.enlaces ?? []), suyo] },
      { enlaces: [enlace('d1', 't1'), enlace('d2', 't1', { preferida: true }), suyo] },
    )
    expect(e).toEqual({ ...NADA, preferidas: [{ terminoId: 't1', acepcion: 'una', antes: 'd1', despues: 'd2' }] })
  })
  it('deja de haber preferida, o empieza a haberla', () => {
    const sinNinguna = { enlaces: [enlace('d1', 't1'), enlace('d2', 't1')] }
    expect(pasarDe(conDos, sinNinguna).preferidas).toEqual([{ terminoId: 't1', acepcion: 'Una', antes: 'd1', despues: null }])
    expect(pasarDe({ ...conDos, ...sinNinguna }, conDos).preferidas).toEqual([{ terminoId: 't1', acepcion: 'Una', antes: null, despues: 'd1' }])
  })
  it('al cambiar de acepción, lo es en otra', () => {
    const e = pasarDe({ ...conDos, definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1', { preferida: true })] }, { definiciones: [definicion('d1', { acepcion: 'otra' })] })
    expect(e.preferidas).toEqual([
      { terminoId: 't1', acepcion: '', antes: 'd1', despues: null },
      { terminoId: 't1', acepcion: 'otra', antes: null, despues: 'd1' },
    ])
  })
})

describe('Versículos, familias, expresiones y capítulos', () => {
  const dos = { terminos: [termino('t1'), termino('t2')] }
  const cambioDe = (antes: Crudo, despues: Crudo) => efectoDe(ver(antes), ver(despues)).versiculos

  it('versículos: aparece, desaparece o cambia de forma', () => {
    const tal = versiculo('t1', '2')
    const otra = versiculo('t1', '2', { otraForma: true })
    const con = (...versiculos: (typeof tal)[]) => crudoCon({ ...dos, versiculos })
    const v = { terminoId: 't1', libro: 'lucas', capitulo: 1, versiculo: '2' }
    expect(cambioDe(con(), con(tal))).toEqual([{ ...v, antes: null, despues: 'misma' }])
    expect(cambioDe(con(tal), con({ ...tal, ...quitado }))).toEqual([{ ...v, antes: 'misma', despues: null }])
    expect(cambioDe(con(otra), con(otra, tal))).toEqual([{ ...v, antes: 'otra', despues: 'misma' }])
    expect(cambioDe(con(tal), con(tal, otra)), 'si ya estaba tal cual, no cambia nada').toEqual([])
    expect(cambioDe(con(tal, otra), con({ ...tal, ...quitado }, { ...otra, ...quitado }))).toEqual([{ ...v, antes: 'misma', despues: null }])
  })

  it('al irse un término, deja de verse en sus versículos, en su familia y en sus expresiones', () => {
    const suyos = { ...dos, versiculos: [versiculo('t1', '2')], familias: [familia('t1', 't2')], expresiones: [expresion('t2', 't1')] }
    const e = pasarDe(suyos, { terminos: [borrada(termino('t1'), 50), termino('t2')] })
    expect(e).toEqual({
      ...NADA,
      fichas: [{ tabla: 'terminos', id: 't1', nombre: 'palabra ficticia t1', antes: 'viva', despues: 'papelera', nueva: false, campos: [] }],
      versiculos: [{ terminoId: 't1', libro: 'lucas', capitulo: 1, versiculo: '2', antes: 'misma', despues: null }],
      familias: [{ terminoId: 't1', antes: ['t2'], despues: [] }, { terminoId: 't2', antes: ['t1'], despues: [] }],
      expresiones: [{ expresionId: 't2', palabraId: 't1', aparece: false }],
    })
  })

  it('una familia que crece cambia para todos los suyos; otra que no cambia no sale', () => {
    const terminos = ['t5', 't4', 't3', 't2', 't1'].map((t) => termino(t)) // se dicen en orden, estén como estén guardados
    const familias = [familia('t1', 't2'), familia('t4', 't5')]
    expect(pasarDe({ terminos, familias }, { familias: [...familias, familia('t2', 't3')] })).toEqual({
      ...NADA,
      familias: [
        { terminoId: 't1', antes: ['t2'], despues: ['t2', 't3'] },
        { terminoId: 't2', antes: ['t1'], despues: ['t1', 't3'] },
        { terminoId: 't3', antes: [], despues: ['t1', 't2'] },
      ],
    })
  })

  it('un lazo que sobra se puede quitar sin que cambie la familia', () => {
    const terminos = ['t1', 't2', 't3'].map((t) => termino(t))
    const familias = [familia('t2', 't3'), familia('t1', 't2'), familia('t1', 't3')]
    expect(pasarDe({ terminos, familias }, { familias: familias.slice(1) })).toEqual(NADA)
  })

  it('expresiones y capítulos: se ponen y se quitan', () => {
    const e = pasarDe({ ...dos, expresiones: [expresion('t2', 't1')], capitulos: [capitulo(1)] }, { expresiones: [expresion('t2', 't1', quitado)], capitulos: [capitulo(1, quitado), capitulo(2)] })
    expect(e).toEqual({
      ...NADA,
      expresiones: [{ expresionId: 't2', palabraId: 't1', aparece: false }],
      capitulos: [{ libro: 'lucas', capitulo: 1, terminado: false }, { libro: 'lucas', capitulo: 2, terminado: true }],
    })
  })
})
