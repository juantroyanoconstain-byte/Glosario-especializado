import { describe, expect, it } from 'vitest'
import type { Crudo, DefinicionGuardada, Enlace, Marca, Termino } from '../../../src/datos/nucleo/tipos'
import { borrada, crudoCon, definicion, enlace, expresion, familia, marca, termino, versiculo } from './ayudas'
import { seVeEn, situacion, ver } from './ayudas-vista'

/** «t1» se mandó a la papelera en el momento 50 (y se vació en ese mismo momento, si se dice). */
const EN_PAPELERA = borrada(termino('t1'), 50)
const VACIADO = marca('terminos', 't1', 50)

describe('c) Una definición que el dueño mandó a la papelera, o vació', () => {
  it('se ve en la papelera aunque sus términos estén vivos, y no hace que se vea ninguno', () => {
    const c = ver(crudoCon({
      terminos: [termino('t1'), borrada(termino('t2'), 50)],
      definiciones: [borrada(definicion('d1'), 60)],
      enlaces: [enlace('d1', 't1'), enlace('d1', 't2', { actualizadoEn: 90 })],
    }))
    expect(situacion(c, 'definiciones', 'd1')).toBe('papelera')
    expect(c.visto.definiciones.get('d1')?.borradoEn).toBe(60)
    expect(situacion(c, 'terminos', 't2')).toBe('papelera')
  })

  it('tapada, no se ve en ningún sitio', () => {
    const c = ver(crudoCon({
      terminos: [termino('t1')],
      definiciones: [borrada(definicion('d1'), 60)],
      enlaces: [enlace('d1', 't1')],
      marcas: [marca('definiciones', 'd1', 60)],
    }))
    expect(situacion(c, 'definiciones', 'd1')).toBe('no se ve')
  })
})

describe('c 1) Con algún término vivo', () => {
  it('se ve en los vivos, y no saca a ningún otro de la papelera aunque se la pusieran después', () => {
    const c = ver(crudoCon({
      terminos: [EN_PAPELERA, termino('t2'), termino('t3')],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't1', { actualizadoEn: 90 }), enlace('d1', 't2'), enlace('d1', 't3')],
    }))
    expect(situacion(c, 'definiciones', 'd1')).toBe('viva')
    expect(seVeEn(c, 'd1')).toEqual(['t2', 't3'])
    expect(situacion(c, 'terminos', 't1')).toBe('papelera')
    expect(c.derivado.avisos).toEqual([])
  })
})

describe('c 2) Con prueba de que se siguió usando después de borrar el término', () => {
  const caso = (cosas: { enlaceEn?: number; existeEn?: number }) =>
    ver(crudoCon({
      terminos: [EN_PAPELERA],
      definiciones: [definicion('d1', { existeEn: cosas.existeEn ?? 10 })],
      enlaces: [enlace('d1', 't1', { actualizadoEn: cosas.enlaceEn ?? 10 })],
    }))

  it('si se le puso ese término después, se ve viva, y el término, en uso', () => {
    const c = caso({ enlaceEn: 51 })
    expect(situacion(c, 'definiciones', 'd1')).toBe('viva')
    expect(situacion(c, 'terminos', 't1')).toBe('en uso')
    expect(c.visto.terminos.get('t1')).toEqual(termino('t1', { existeEn: 50 }))
    expect(c.derivado.porNecesidad.get('terminos:t1')).toEqual({
      desde: 'papelera',
      por: { definiciones: ['d1'], obras: [], ediciones: [], apuntes: [], circulo: [] },
      parcial: true,
    })
  })

  it('si se restauró después, también', () => {
    expect(situacion(caso({ existeEn: 51 }), 'terminos', 't1')).toBe('en uso')
  })

  it('tiene que ser después: en el mismo momento no basta', () => {
    expect(situacion(caso({ enlaceEn: 50, existeEn: 50 }), 'definiciones', 'd1')).toBe('papelera')
  })

  it('después de borrar el ÚLTIMO de sus términos: lo que se hizo antes no cuenta', () => {
    const dos = (enT1: number, enT2: number) =>
      ver(crudoCon({
        terminos: [EN_PAPELERA, borrada(termino('t2'), 70)],
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', 't1', { actualizadoEn: enT1 }), enlace('d1', 't2', { actualizadoEn: enT2 })],
      }))
    // Se puso en t1 después de borrar t1, pero luego se borró t2: el dueño la vio irse.
    expect(situacion(dos(60, 10), 'definiciones', 'd1')).toBe('papelera')
    // Puesta en t2 después de todo: se ve en t2, y solo en t2.
    const c = dos(60, 80)
    expect(seVeEn(c, 'd1')).toEqual(['t2'])
    expect(situacion(c, 'terminos', 't1')).toBe('papelera')
    // Las dos después: en los dos.
    expect(seVeEn(dos(90, 80), 'd1')).toEqual(['t1', 't2'])
  })

  it('un término vaciado se enseña con su ficha, que sigue guardada', () => {
    const c = ver(crudoCon({
      terminos: [EN_PAPELERA],
      definiciones: [definicion('d1', { existeEn: 60 })],
      enlaces: [enlace('d1', 't1')],
      marcas: [VACIADO],
    }))
    expect(situacion(c, 'terminos', 't1')).toBe('en uso')
    expect(c.derivado.porNecesidad.get('terminos:t1')?.desde).toBe('tapada')
    expect(c.visto.terminos.get('t1')?.nombre).toBe('palabra ficticia t1')
  })

  it('si solo queda su marca, se hace uno con el nombre que recuerda el enlace más reciente', () => {
    const c = ver(
      crudoCon({
        definiciones: [definicion('d1', { existeEn: 60 }), definicion('d2', { existeEn: 60 })],
        enlaces: [enlace('d1', 't1', { nombre: 'ficticio nuevo', actualizadoEn: 20 }), enlace('d2', 't1', { nombre: 'ficticio viejo' })],
        marcas: [VACIADO],
      }),
    )
    expect(c.derivado.porNecesidad.get('terminos:t1')).toMatchObject({ desde: 'recreada', por: { definiciones: ['d1', 'd2'] } })
    expect(c.visto.terminos.get('t1')).toEqual(termino('t1', { nombre: 'ficticio nuevo', creadoEn: 50, actualizadoEn: 50, existeEn: 50 }))
  })

  it('si no consta en ningún sitio, siempre hay prueba: nadie lo borró', () => {
    const c = ver(crudoCon({ definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1')] }))
    expect(seVeEn(c, 'd1')).toEqual(['t1'])
    expect(c.visto.terminos.get('t1')?.nombre).toBe('palabra ficticia t1')
  })

  it('y si el enlace tampoco recuerda su nombre, «Término sin nombre (recuperado)»', () => {
    const c = ver(crudoCon({ definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1', { nombre: '' })] }))
    expect(c.visto.terminos.get('t1')?.nombre).toBe('Término sin nombre (recuperado)')
    // El aviso es de la definición, y nombra el término que le falta: él no lleva otro.
    expect(c.derivado.avisos).toEqual([
      {
        clase: 'sin-palabra',
        tabla: 'definiciones',
        id: 'd1',
        con: ['terminos:t1'],
        frase: 'La definición «Cita ficticia d1.» se ha quedado sin su palabra: se enseña en «Término sin nombre (recuperado)». Ponle la que le corresponda.',
      },
    ])
  })

  describe('con otro de sus términos en la papelera, no saca a uno vaciado', () => {
    /** «t2» se mandó a la papelera en el 70, y ella se restauró sola en el 80. De «t1» se dice cómo está guardado. */
    const conOtro = (t1: { terminos?: Termino[]; marcas?: Marca[] }, enT1 = 10, mas: { definiciones?: DefinicionGuardada[]; enlaces?: Enlace[] } = {}) =>
      ver(crudoCon({
        terminos: [...(t1.terminos ?? []), borrada(termino('t2'), 70)],
        definiciones: [definicion('d1', { existeEn: 80 }), ...(mas.definiciones ?? [])],
        enlaces: [enlace('d1', 't1', { actualizadoEn: enT1 }), enlace('d1', 't2'), ...(mas.enlaces ?? [])],
        marcas: t1.marcas ?? [],
      }))
    const vaciado = { terminos: [EN_PAPELERA], marcas: [VACIADO] }

    it('se ve en el de la papelera, y el vaciado no vuelve: con un solo aparato, restaurarla sola no trae una palabra que ya se vació', () => {
      const c = conOtro(vaciado)
      expect(seVeEn(c, 'd1')).toEqual(['t2'])
      expect([situacion(c, 'terminos', 't1'), situacion(c, 'terminos', 't2')]).toEqual(['no se ve', 'en uso'])
      expect(c.derivado.porNecesidad.get('terminos:t2')).toMatchObject({ desde: 'papelera', por: { definiciones: ['d1'] } })
      expect(c.derivado.avisos.map((a) => a.id)).toEqual(['t2'])
    })

    it('tampoco si de él solo queda la marca', () => {
      const c = conOtro({ marcas: [VACIADO] })
      expect(seVeEn(c, 'd1')).toEqual(['t2'])
      expect(situacion(c, 'terminos', 't1')).toBe('no se ve')
    })

    it('ni por la fecha del enlace: puede ser de antes de vaciarlo, y volvería con un solo aparato al quitarla del único que tiene vivo', () => {
      const c = conOtro(vaciado, 75)
      expect(seVeEn(c, 'd1')).toEqual(['t2'])
      expect(situacion(c, 'terminos', 't1')).toBe('no se ve')
    })

    it('si el vaciado se ve por otra cosa, ella tampoco sale en él: está entre lo que no se ve de él', () => {
      const c = conOtro(vaciado, 10, { definiciones: [definicion('otra')], enlaces: [enlace('otra', 't1', { actualizadoEn: 60 })] })
      expect(situacion(c, 'terminos', 't1')).toBe('en uso')
      expect([seVeEn(c, 'd1'), seVeEn(c, 'otra')]).toEqual([['t2'], ['t1']])
      expect(c.derivado.ocultos.get('t1')).toEqual(['enlaces:d1~t1'])
    })

    it('y sale en él si se le puso después de borrarlo, como cuando tiene uno vivo', () => {
      const c = conOtro(vaciado, 65, { definiciones: [definicion('otra')], enlaces: [enlace('otra', 't1', { actualizadoEn: 60 })] })
      expect([seVeEn(c, 'd1'), seVeEn(c, 'otra')]).toEqual([['t1', 't2'], ['t1']])
      expect(c.derivado.porNecesidad.get('terminos:t1')?.por.definiciones).toEqual(['otra'])
    })

    it('si el otro también está en la papelera, o tampoco consta, vale como siempre: a ese nadie lo vació', () => {
      expect(seVeEn(conOtro({ terminos: [EN_PAPELERA] }), 'd1')).toEqual(['t1', 't2'])
      expect(seVeEn(conOtro({}), 'd1')).toEqual(['t1', 't2'])
    })

    it('y si todos están vaciados, también: no hay otro sitio donde verla', () => {
      const c = conOtro({ terminos: [EN_PAPELERA], marcas: [VACIADO, marca('terminos', 't2', 70)] })
      expect(seVeEn(c, 'd1')).toEqual(['t1', 't2'])
      expect(['t1', 't2'].map((t) => c.derivado.porNecesidad.get(`terminos:${t}`)?.desde)).toEqual(['tapada', 'tapada'])
    })
  })
})

describe('c 3) Con algún término en la papelera', () => {
  it('se ve en la papelera con él, y vuelve con él', () => {
    const definiciones = [definicion('d1', { actualizadoEn: 80 })] // editar la cita no es prueba: no dice nada del término
    const enlaces = [enlace('d1', 't1')]
    const c = ver(crudoCon({ terminos: [EN_PAPELERA], definiciones, enlaces }))
    expect(situacion(c, 'definiciones', 'd1')).toBe('papelera')
    expect(c.visto.definiciones.get('d1')).toEqual({ ...definiciones[0], borradoEn: 50 })
    expect(Object.fromEntries(c.derivado.conSuTermino)).toEqual({ d1: ['t1'] })
    expect(c.derivado.avisos).toEqual([]) // es lo normal

    const restaurado = ver(crudoCon({ terminos: [termino('t1', { existeEn: 90 })], definiciones, enlaces }))
    expect(situacion(restaurado, 'definiciones', 'd1')).toBe('viva')
    expect(restaurado.visto.definiciones.get('d1')).toBe(definiciones[0])
  })

  it('con todos los que estén en la papelera (los vaciados no cuentan), desde que se borró el último de esos', () => {
    const c = ver(
      crudoCon({
        terminos: [EN_PAPELERA, borrada(termino('t2'), 70), borrada(termino('t3'), 80)],
        definiciones: [definicion('d1')],
        enlaces: [enlace('d1', 't2'), enlace('d1', 't1'), enlace('d1', 't3')],
        marcas: [marca('terminos', 't3', 80, { con: { d1: 10 } })],
      }),
    )
    expect(c.derivado.conSuTermino.get('d1')).toEqual(['t1', 't2'])
    expect(c.visto.definiciones.get('d1')?.borradoEn).toBe(70)
  })

  it('un enlace quitado no cuenta: su término no se la lleva', () => {
    const c = ver(crudoCon({
      terminos: [EN_PAPELERA, borrada(termino('t2'), 60)],
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't1'), enlace('d1', 't2', { borradoEn: 40, actualizadoEn: 40 })],
    }))
    expect(c.derivado.conSuTermino.get('d1')).toEqual(['t1'])
    expect(c.visto.definiciones.get('d1')?.borradoEn).toBe(50)
  })
})

describe('c 4) Con todos sus términos vaciados', () => {
  const caso = (con: Record<string, number> | undefined, existeEn = 10): Crudo =>
    crudoCon({
      terminos: [EN_PAPELERA],
      definiciones: [definicion('d1', { existeEn })],
      enlaces: [enlace('d1', 't1')],
      marcas: [marca('terminos', 't1', 50, con ? { con } : {})],
    })

  it('si el dueño la vio en la papelera con uno de ellos y la vació, no se ve', () => {
    const c = ver(caso({ d1: 10 }))
    expect(situacion(c, 'definiciones', 'd1')).toBe('no se ve')
    expect(c.visto.marcas.get('d1')).toEqual({ id: 'd1', tabla: 'definiciones' })
    expect(Object.fromEntries(c.derivado.vaciadasConSuTermino)).toEqual({ d1: ['t1'] })
    expect(c.derivado.avisos).toEqual([]) // lo hizo a sabiendas
  })

  it('si no la vio (se vació en otro aparato), está en la papelera con su letrero', () => {
    for (const c of [ver(caso(undefined)), ver(caso({ d9: 10 }))]) {
      expect(situacion(c, 'definiciones', 'd1')).toBe('papelera')
      expect(c.visto.definiciones.get('d1')?.borradoEn).toBe(50)
      expect(Object.fromEntries(c.derivado.conTerminoVaciado)).toEqual({ d1: ['t1'] })
      expect(c.derivado.avisos).toEqual([
        {
          clase: 'termino-vaciado',
          tabla: 'definiciones',
          id: 'd1',
          con: ['terminos:t1'],
          frase: 'La definición «Cita ficticia d1.» se ha quedado sin su palabra, «palabra ficticia t1», que se vació de la papelera: está en la papelera.',
        },
      ])
    }
  })

  it('el letrero nombra todas sus palabras, como se llamaban al final: el nombre que recuerda el enlace, solo si no hay otro', () => {
    const c = ver(crudoCon({
      terminos: [borrada(termino('t1', { nombre: 'palabra corregida' }), 50)],
      definiciones: [definicion('d1', { cita: '' })],
      enlaces: [enlace('d1', 't1'), enlace('d1', 't2')],
      marcas: [VACIADO, marca('terminos', 't2', 60)],
    }))
    expect(c.derivado.avisos.map((a) => a.frase)).toEqual([
      'La definición «sin cita» se ha quedado sin sus palabras, «palabra corregida» y «palabra ficticia t2», que se vaciaron de la papelera: está en la papelera.',
    ])
  })

  it('si se restauró después de que la viera, tampoco cuenta como vaciada', () => {
    expect(situacion(ver(caso({ d1: 10 }, 11)), 'definiciones', 'd1')).toBe('papelera')
    expect(situacion(ver(caso({ d1: 11 }, 11)), 'definiciones', 'd1')).toBe('no se ve')
  })

  it('basta con que la lleve la lista de uno de sus términos', () => {
    const c = ver(crudoCon({
      definiciones: [definicion('d1')],
      enlaces: [enlace('d1', 't1'), enlace('d1', 't2')],
      marcas: [VACIADO, marca('terminos', 't2', 60, { con: { d1: 10 } })],
    }))
    expect(situacion(c, 'definiciones', 'd1')).toBe('no se ve')
    expect(c.derivado.vaciadasConSuTermino.get('d1')).toEqual(['t1', 't2'])
  })
})

describe('c 5) Sin ningún enlace, o con todos quitados', () => {
  const quitado = (terminoId: string, en: number): Enlace => enlace('d1', terminoId, { actualizadoEn: en, borradoEn: en })
  const con = (terminos: Parameters<typeof crudoCon>[0]['terminos'], enlaces: Enlace[]) => ver(crudoCon({
    terminos: terminos ?? [],
    definiciones: [definicion('d1')],
    enlaces,
  }))

  it('si se le quitaron todos (cada aparato, uno), se le devuelve el que se quitó más tarde, y se avisa', () => {
    const c = con([termino('t1'), termino('t2')], [quitado('t1', 40), quitado('t2', 30)])
    expect(seVeEn(c, 'd1')).toEqual(['t1'])
    expect(c.visto.enlaces.get('d1~t1')).toEqual(enlace('d1', 't1', { actualizadoEn: 40 }))
    expect([...c.derivado.devueltos]).toEqual(['d1~t1'])
    expect(c.derivado.avisos).toEqual([
      {
        clase: 'devuelta',
        tabla: 'definiciones',
        id: 'd1',
        con: ['terminos:t1'],
        frase: 'A la definición «Cita ficticia d1.» se le quitaron todos sus términos: se sigue viendo en «palabra ficticia t1». Cámbiaselo si no es el suyo.',
      },
    ])
  })

  it('vuelve sin la marca de preferida, aunque la tuviera cuando se quitó: ni lo es, ni le quita el sitio a la que lo sea', () => {
    const marcado = enlace('d1', 't1', { actualizadoEn: 40, borradoEn: 40, preferida: true, preferidaEn: 35 })
    const sola = con([termino('t1')], [marcado])
    expect([seVeEn(sola, 'd1'), sola.visto.enlaces.get('d1~t1')]).toEqual([['t1'], { ...marcado, borradoEn: null, preferida: false }])
    const conOtra = ver(crudoCon({
      terminos: [termino('t1')],
      definiciones: [definicion('d1'), definicion('d2')],
      enlaces: [marcado, enlace('d2', 't1', { preferida: true, preferidaEn: 20 })],
    }))
    expect([seVeEn(conOtra, 'd1'), seVeEn(conOtra, 'd2'), conOtra.derivado.apagadas.size]).toEqual([['t1'], ['t1*'], 0])
    expect(conOtra.derivado.avisos.map((a) => a.clase)).toEqual(['devuelta'])
  })

  it('mejor uno de un término vivo, aunque se quitara antes', () => {
    expect(seVeEn(con([EN_PAPELERA, termino('t2')], [quitado('t1', 40), quitado('t2', 30)]), 'd1')).toEqual(['t2'])
  })

  it('en empate, el de mayor identificador', () => {
    expect(seVeEn(con([termino('t1'), termino('t2')], [quitado('t2', 40), quitado('t1', 40)]), 'd1')).toEqual(['t2'])
  })

  it('devuelto o no, manda dónde esté su término: en la papelera, con él, y entonces no hay nada que avisar', () => {
    const c = con([EN_PAPELERA], [quitado('t1', 40)])
    expect(situacion(c, 'definiciones', 'd1')).toBe('papelera')
    expect(c.derivado.conSuTermino.get('d1')).toEqual(['t1'])
    expect(c.derivado.avisos).toEqual([])
  })

  it('a una definición de la papelera no se le devuelve nada', () => {
    const c = ver(crudoCon({ terminos: [termino('t1')], definiciones: [borrada(definicion('d1'), 60)], enlaces: [quitado('t1', 40)] }))
    expect(c.derivado.devueltos.size).toBe(0)
  })
})

describe('El enlace supuesto: una definición sin ningún enlace, ni quitado (una copia dañada)', () => {
  const SIN_ENLACES = definicion('d1')
  const con = (...terminos: ReturnType<typeof termino>[]) => ver(crudoCon({ terminos, definiciones: [SIN_ENLACES] }))

  it('se enseña en un término sin nombre, solo para ella', () => {
    const c = con()
    expect(seVeEn(c, 'd1')).toEqual(['p-d1'])
    expect(c.visto.terminos.get('p-d1')?.nombre).toBe('Término sin nombre (recuperado)')
    expect(c.visto.enlaces.get('d1~p-d1')).toEqual(
      enlace('d1', 'p-d1', { nombre: 'Término sin nombre (recuperado)', actualizadoEn: 0, preferidaEn: 0 }),
    )
    expect(c.derivado.porNecesidad.get('terminos:p-d1')).toEqual({
      desde: 'recreada',
      por: { definiciones: ['d1'], obras: [], ediciones: [], apuntes: [], circulo: [] },
      parcial: true,
    })
    expect(c.derivado.avisos.map((a) => [a.clase, a.tabla, a.id, a.con])).toEqual([['sin-palabra', 'definiciones', 'd1', ['terminos:p-d1']]])
  })

  it('si el dueño puso ahí otra definición, se ven las dos, y las dos lo hacen necesario', () => {
    const c = ver(crudoCon({
      definiciones: [SIN_ENLACES, definicion('d2')],
      enlaces: [enlace('d2', 'p-d1', { nombre: 'Término sin nombre (recuperado)' })],
    }))
    expect([seVeEn(c, 'd1'), seVeEn(c, 'd2')]).toEqual([['p-d1'], ['p-d1']])
    expect(c.derivado.porNecesidad.get('terminos:p-d1')).toMatchObject({ desde: 'recreada', por: { definiciones: ['d1', 'd2'] } })
    // Cada una lleva su aviso, con su frase: el término no lleva ninguno.
    expect(c.derivado.avisos.map((a) => [a.clase, a.tabla, a.id, a.con])).toEqual([
      ['sin-palabra', 'definiciones', 'd1', ['terminos:p-d1']],
      ['sin-palabra', 'definiciones', 'd2', ['terminos:p-d1']],
    ])
    expect(c.derivado.avisos.map((a) => a.frase)).toEqual([
      'La definición «Cita ficticia d1.» se ha quedado sin su palabra: se enseña en «Término sin nombre (recuperado)». Ponle la que le corresponda.',
      'La definición «Cita ficticia d2.» se ha quedado sin su palabra: se enseña en «Término sin nombre (recuperado)». Ponle la que le corresponda.',
    ])
  })

  it('cada una se nombra por el principio de su cita: con varias así, no se repite la misma frase', () => {
    const c = ver(crudoCon({ definiciones: [SIN_ENLACES, definicion('d2', { cita: 'Otra cita ficticia, bastante más larga que las demás, que no cabe entera en el aviso.' })] }))
    expect(c.derivado.avisos.map((a) => a.frase)).toEqual([
      'La definición «Cita ficticia d1.» se ha quedado sin su palabra: se enseña en «Término sin nombre (recuperado)». Ponle la que le corresponda.',
      'La definición «Otra cita ficticia, bastante más larga que las demás, que…» se ha quedado sin su palabra: se enseña en «Término sin nombre (recuperado)». Ponle la que le corresponda.',
    ])
  })

  it('si restauró ese término y le puso nombre, se ve en él, como en cualquiera', () => {
    const c = con(termino('p-d1', { nombre: 'ficticio con nombre' }))
    expect(seVeEn(c, 'd1')).toEqual(['p-d1'])
    expect(situacion(c, 'terminos', 'p-d1')).toBe('viva')
    expect(c.derivado.avisos).toEqual([])
  })

  it('si después lo mandó a la papelera, se va con él', () => {
    const c = con(borrada(termino('p-d1'), 50))
    expect([situacion(c, 'terminos', 'p-d1'), situacion(c, 'definiciones', 'd1')]).toEqual(['papelera', 'papelera'])
    expect(c.derivado.conSuTermino.get('d1')).toEqual(['p-d1'])
    expect(c.derivado.avisos).toEqual([])
  })

  it('si lo unió a otro, se ve en el otro', () => {
    const c = con(borrada(termino('p-d1'), 50, 't2'), termino('t2'))
    expect(seVeEn(c, 'd1')).toEqual(['t2'])
    expect(situacion(c, 'terminos', 'p-d1')).toBe('papelera')
  })

  it('en la papelera, también dice de qué término era; vaciada, no hay nada que enseñar', () => {
    const enPapelera = ver(crudoCon({ definiciones: [borrada(SIN_ENLACES, 50)] }))
    expect(enPapelera.visto.enlaces.get('d1~p-d1')?.borradoEn).toBeNull()
    expect(situacion(enPapelera, 'terminos', 'p-d1')).toBe('no existe')
    expect(ver(crudoCon({ definiciones: [SIN_ENLACES], marcas: [marca('definiciones', 'd1', 50)] })).visto.enlaces.size).toBe(0)
  })

  it('en cuanto tiene un enlace de verdad, aunque esté quitado, no se supone ninguno', () => {
    const c = ver(crudoCon({
      terminos: [termino('t1')],
      definiciones: [SIN_ENLACES],
      enlaces: [enlace('d1', 't1', { actualizadoEn: 40, borradoEn: 40 })],
    }))
    expect(seVeEn(c, 'd1')).toEqual(['t1'])
    expect(c.visto.enlaces.has('d1~p-d1')).toBe(false)
  })
})

describe('c) Un término necesario por un versículo o por una expresión', () => {
  it('un versículo puesto después de borrarlo hace que se vea; uno de antes, no', () => {
    const con = (en: number) => ver(crudoCon({ terminos: [EN_PAPELERA], versiculos: [versiculo('t1', '1', { actualizadoEn: en })] }))
    expect(situacion(con(50), 'terminos', 't1')).toBe('papelera')
    const c = con(51)
    expect(situacion(c, 'terminos', 't1')).toBe('en uso')
    expect(c.derivado.porNecesidad.get('terminos:t1')).toMatchObject({
      desde: 'papelera',
      por: { definiciones: [], apuntes: ['versiculos:t1~lucas.1.1'] },
      parcial: true,
    })
  })

  it('uno quitado no cuenta', () => {
    expect(situacion(
      ver(crudoCon({ terminos: [EN_PAPELERA], versiculos: [versiculo('t1', '1', { actualizadoEn: 60, borradoEn: 60 })] })),
      'terminos',
      't1',
    )).toBe('papelera')
  })

  it('si no hay ficha, un versículo no recuerda ningún nombre', () => {
    const c = ver(crudoCon({ versiculos: [versiculo('t1', '1')] }))
    expect(c.visto.terminos.get('t1')?.nombre).toBe('Término sin nombre (recuperado)')
    expect(c.derivado.avisos.map((a) => a.clase)).toEqual(['por-necesidad'])
  })

  it('y si además lo usa una definición que se ha quedado sin su palabra, el aviso es el de ella', () => {
    const c = ver(crudoCon({ definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1', { nombre: '' })], versiculos: [versiculo('t1', '1')] }))
    expect(c.derivado.porNecesidad.get('terminos:t1')).toMatchObject({ desde: 'recreada', por: { definiciones: ['d1'], apuntes: ['versiculos:t1~lucas.1.1'] } })
    expect(c.derivado.avisos.map((a) => [a.clase, a.tabla, a.id, a.con])).toEqual([['sin-palabra', 'definiciones', 'd1', ['terminos:t1']]])
  })

  it('una expresión, si la otra palabra está viva o le pasa lo mismo', () => {
    const con = (t2: ReturnType<typeof termino>, en = 60) => ver(crudoCon({
      terminos: [EN_PAPELERA, t2],
      expresiones: [expresion('t1', 't2', { actualizadoEn: en })],
    }))
    expect(situacion(con(termino('t2')), 'terminos', 't1')).toBe('en uso')
    expect(situacion(con(termino('t2'), 50), 'terminos', 't1')).toBe('papelera')

    const lasDos = con(borrada(termino('t2'), 55))
    expect([situacion(lasDos, 'terminos', 't1'), situacion(lasDos, 'terminos', 't2')]).toEqual(['en uso', 'en uso'])
    expect(lasDos.derivado.porNecesidad.get('terminos:t2')?.por.apuntes).toEqual(['expresiones:t1~t2'])

    // t2 se borró después: la expresión no se vería, así que tampoco hace falta t1.
    const ninguna = con(borrada(termino('t2'), 70))
    expect([situacion(ninguna, 'terminos', 't1'), situacion(ninguna, 'terminos', 't2')]).toEqual(['papelera', 'papelera'])
  })

  describe('a uno que se vació no lo hace necesario ninguna expresión, por posterior que sea', () => {
    const DESPUES = { actualizadoEn: 60 }

    it.each<[string, Termino[]]>([
      ['tenga su ficha', [EN_PAPELERA]],
      ['no la tenga', []],
    ])('%s, y sea él la expresión o una de sus palabras: no se ve, y no se avisa de nada', (_, suFicha) => {
      for (const suya of [expresion('t1', 't2', DESPUES), expresion('t2', 't1', DESPUES)]) {
        const c = ver(crudoCon({ terminos: [...suFicha, termino('t2')], expresiones: [suya], marcas: [VACIADO] }))
        expect([situacion(c, 'terminos', 't1'), situacion(c, 'terminos', 't2')]).toEqual(['no se ve', 'viva'])
        expect(c.derivado.avisos).toEqual([])
      }
    })

    /** t1 está vaciado, y t2, en la papelera. */
    const conLaOtraEnLaPapelera = (cosas: Parameters<typeof crudoCon>[0] = {}) =>
      ver(crudoCon({ terminos: [EN_PAPELERA, borrada(termino('t2'), 55)], expresiones: [expresion('t2', 't1', DESPUES)], marcas: [VACIADO], ...cosas }))

    it('ni a la otra palabra: sin él, la expresión no se ve', () => {
      const c = conLaOtraEnLaPapelera()
      expect([situacion(c, 'terminos', 't1'), situacion(c, 'terminos', 't2')]).toEqual(['no se ve', 'papelera'])
    })

    it.each<[string, Parameters<typeof crudoCon>[0]]>([
      ['un versículo', { versiculos: [versiculo('t1', '1', DESPUES)] }],
      ['una definición', { definiciones: [definicion('d1')], enlaces: [enlace('d1', 't1', DESPUES)] }],
    ])('si se ve porque lo pide %s, sigue viéndose, y la expresión con él', (_, cosas) => {
      const c = conLaOtraEnLaPapelera(cosas)
      expect([situacion(c, 'terminos', 't1'), situacion(c, 'terminos', 't2')]).toEqual(['en uso', 'en uso'])
      expect(c.derivado.porNecesidad.get('terminos:t1')?.por.apuntes).not.toContain('expresiones:t2~t1')
      expect(c.derivado.porNecesidad.get('terminos:t2')?.por.apuntes).toEqual(['expresiones:t2~t1'])
      expect(c.visto.expresiones.get('t2~t1')?.borradoEn).toBeNull()
    })

    it('al que alguien siguió usando después de vaciarlo ya no lo tapa su marca: en la papelera, es como los demás', () => {
      const c = ver(crudoCon({ terminos: [borrada(termino('t1'), 55), termino('t2')], expresiones: [expresion('t2', 't1', DESPUES)], marcas: [VACIADO] }))
      expect(situacion(c, 'terminos', 't1')).toBe('en uso')
    })
  })

  it('un lazo de familia no hace necesario a nadie', () => {
    expect(situacion(
      ver(crudoCon({ terminos: [EN_PAPELERA, termino('t2')], familias: [familia('t1', 't2', { actualizadoEn: 90 })] })),
      'terminos',
      't1',
    )).toBe('papelera')
  })
})

describe('c) Qué se ve en un término que se ve por necesidad', () => {
  const guardado = crudoCon({
    terminos: [EN_PAPELERA, termino('t2'), termino('t3')],
    definiciones: [definicion('nueva'), definicion('vieja'), definicion('de-los-dos'), definicion('de-los-dos-nueva')],
    enlaces: [
      enlace('nueva', 't1', { actualizadoEn: 60 }),
      enlace('vieja', 't1'),
      enlace('de-los-dos', 't1'),
      enlace('de-los-dos', 't2'),
      enlace('de-los-dos-nueva', 't1', { actualizadoEn: 60 }),
      enlace('de-los-dos-nueva', 't2'),
    ],
    versiculos: [versiculo('t1', '1'), versiculo('t1', '2', { actualizadoEn: 60 }), versiculo('t2', '3')],
    expresiones: [expresion('t3', 't1'), expresion('t2', 't1', { actualizadoEn: 60 }), expresion('t2', 't3')],
    familias: [familia('t1', 't2')],
  })

  it('solo lo que lo hace necesario; lo demás suyo sigue en la papelera con él', () => {
    const c = ver(guardado)
    expect(situacion(c, 'terminos', 't1')).toBe('en uso')
    expect(seVeEn(c, 'nueva')).toEqual(['t1'])
    expect(situacion(c, 'definiciones', 'vieja')).toBe('papelera')
    expect(c.derivado.conSuTermino.get('vieja')).toEqual(['t1'])
    // Los de los términos vivos (el versículo 3 y la expresión de t2 con t3) no tienen nada que ver.
    expect([...c.visto.versiculos.values()].filter((v) => v.borradoEn === null).map((v) => v.versiculo)).toEqual(['2', '3'])
    expect([...c.visto.expresiones.values()].filter((x) => x.borradoEn === null).map((x) => x.id)).toEqual(['t2~t1', 't2~t3'])
    expect(c.derivado.porNecesidad.get('terminos:t1')?.por).toEqual({
      definiciones: ['nueva'],
      obras: [],
      ediciones: [],
      apuntes: ['expresiones:t2~t1', 'versiculos:t1~lucas.1.2'],
      circulo: [],
    })
  })

  it('una definición que ya se ve en otro término solo se ve en este si se la pusieron después de borrarlo', () => {
    const c = ver(guardado)
    expect(seVeEn(c, 'de-los-dos')).toEqual(['t2'])
    expect(seVeEn(c, 'de-los-dos-nueva')).toEqual(['t1', 't2'])
    expect(c.derivado.porNecesidad.get('terminos:t1')?.por.definiciones).toEqual(['nueva']) // no es ella quien lo pide
  })

  it('y no por haberla corregido o restaurado después: cuenta la fecha de su enlace, no la suya', () => {
    const corregida = new Map(guardado.definiciones).set('de-los-dos', definicion('de-los-dos', { actualizadoEn: 70, existeEn: 70 }))
    const c = ver({ ...guardado, definiciones: corregida })
    expect([seVeEn(c, 'de-los-dos'), seVeEn(c, 'de-los-dos-nueva')]).toEqual([['t2'], ['t1', 't2']])
    expect(c.derivado.ocultos.get('t1')).toContain('enlaces:de-los-dos~t1')
  })

  it('y se dice qué es lo que no se ve', () => {
    const c = ver(guardado)
    expect(c.derivado.ocultos.get('t1')).toEqual(['enlaces:de-los-dos~t1', 'expresiones:t3~t1', 'versiculos:t1~lucas.1.1'])
    // Se ven quitados, con su misma fecha.
    expect(c.visto.versiculos.get('t1~lucas.1.1')).toEqual(versiculo('t1', '1', { borradoEn: 10 }))
  })

  it('al restaurarlo vuelve todo', () => {
    const c = ver({ ...guardado, terminos: new Map(guardado.terminos).set('t1', termino('t1', { existeEn: 95 })) })
    expect(['nueva', 'vieja', 'de-los-dos'].map((d) => seVeEn(c, d))).toEqual([['t1'], ['t1'], ['t1', 't2']])
    expect(c.derivado.ocultos.size).toBe(0)
    expect(c.derivado.porNecesidad.size).toBe(0)
    expect([...c.visto.versiculos.values()].every((v) => v.borradoEn === null)).toBe(true)
  })

  it('con dos términos que se ven en parte, en cada uno lo suyo', () => {
    const c = ver(
      crudoCon({
        terminos: [borrada(termino('t1'), 50), borrada(termino('t2'), 60)],
        definiciones: [definicion('d1'), definicion('d2'), definicion('d3')],
        enlaces: [
          enlace('d1', 't1', { actualizadoEn: 55 }),
          enlace('d1', 't2', { actualizadoEn: 70 }),
          enlace('d2', 't1', { actualizadoEn: 80 }),
          enlace('d2', 't2'),
          enlace('d3', 't1', { actualizadoEn: 55 }),
        ],
      }),
    )
    expect([seVeEn(c, 'd1'), seVeEn(c, 'd2'), seVeEn(c, 'd3')]).toEqual([['t2'], ['t1'], ['t1']])
    expect(Object.fromEntries(c.derivado.ocultos)).toEqual({ t1: ['enlaces:d1~t1'], t2: ['enlaces:d2~t2'] })
  })

  describe('una definición con dos términos que se ven en parte', () => {
    const necesarios = ['t1', 't2'].map((t) => versiculo(t, '1', { actualizadoEn: 90 }))
    // Se la pusieron a t1 después de borrarlo (el 50), pero antes de borrar t2 (el 60).
    const enlaces = [enlace('d1', 't2'), enlace('d1', 't1', { actualizadoEn: 55 })]

    it('si no tiene ninguno vivo, lo que se oculta en uno no cambia lo que se ve en el otro: se decide todo y después se oculta', () => {
      // Se ve en t3, donde se la pusieron después de borrarlos todos. Lo de t1 no es prueba: es de antes de borrar t2. Si se
      // ocultara primero su enlace a t2, el último borrado pasaría a ser el de t1, y parecería que sí.
      const c = ver(
        crudoCon({
          terminos: [borrada(termino('t1'), 50), borrada(termino('t2'), 60), borrada(termino('t3'), 40)],
          definiciones: [definicion('d1')],
          enlaces: [...enlaces, enlace('d1', 't3', { actualizadoEn: 70 })],
          versiculos: necesarios,
        }),
      )
      expect(['t1', 't2', 't3'].map((t) => situacion(c, 'terminos', t))).toEqual(['en uso', 'en uso', 'en uso'])
      expect(seVeEn(c, 'd1')).toEqual(['t3'])
    })

    it('si ya se ve en uno vivo, en cada uno cuenta su borrado: sigue donde se la pusieron después, aunque más tarde se borrara otro', () => {
      const c = ver(
        crudoCon({
          terminos: [borrada(termino('t1'), 50), borrada(termino('t2'), 60), termino('t3')],
          definiciones: [definicion('d1')],
          enlaces: [...enlaces, enlace('d1', 't3')],
          versiculos: necesarios,
        }),
      )
      expect([situacion(c, 'terminos', 't1'), situacion(c, 'terminos', 't2')]).toEqual(['en uso', 'en uso'])
      expect(seVeEn(c, 'd1')).toEqual(['t1', 't3'])
    })
  })
})

describe('c) Un término que nada hace necesario', () => {
  it('en la papelera, ahí se ve; vaciado, no se ve', () => {
    expect(situacion(ver(crudoCon({ terminos: [EN_PAPELERA] })), 'terminos', 't1')).toBe('papelera')
    expect(situacion(ver(crudoCon({ terminos: [EN_PAPELERA], marcas: [VACIADO] })), 'terminos', 't1')).toBe('no se ve')
    expect(situacion(ver(crudoCon({ marcas: [VACIADO] })), 'terminos', 't1')).toBe('no se ve')
  })
})
