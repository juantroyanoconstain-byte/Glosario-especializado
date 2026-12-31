import { describe, expect, it } from 'vitest'
import { autor, borrada, crudoCon, definicion, edicion, enlace, marca, obra, termino } from './ayudas'
import { situacion, ver } from './ayudas-vista'

type Cosas = Parameters<typeof crudoCon>[0]

/** Una definición viva, en su término, que cita la obra «o1». */
const citada = (cosas: Cosas, cambios = {}) =>
  crudoCon({ terminos: [termino('t1')], enlaces: [enlace('d1', 't1')], definiciones: [definicion('d1', { obraId: 'o1', ...cambios })], ...cosas })
const nadie = { definiciones: [], obras: [], ediciones: [], apuntes: [], circulo: [] }

describe('d) Lo que necesita una definición que se ve', () => {
  it('su documento se ve aunque esté en la papelera, sin pedir ninguna prueba', () => {
    const c = ver(citada({ obras: [borrada(obra('o1'), 90)] }))
    expect(situacion(c, 'obras', 'o1')).toBe('en uso')
    expect(c.visto.obras.get('o1')).toEqual(obra('o1', { existeEn: 90 }))
    expect(c.derivado.porNecesidad.get('obras:o1')).toEqual({ desde: 'papelera', por: { ...nadie, definiciones: ['d1'] }, parcial: false })
  })

  it('y aunque se vaciara', () => {
    const c = ver(citada({ obras: [borrada(obra('o1'), 90)], marcas: [marca('obras', 'o1', 90)] }))
    expect(situacion(c, 'obras', 'o1')).toBe('en uso')
    expect(c.derivado.porNecesidad.get('obras:o1')?.desde).toBe('tapada')
  })

  it('con él, su autor y quien lo promulgó', () => {
    const c = ver(citada({
      obras: [borrada(obra('o1', { autorId: 'a1', promulgadoPorId: 'a2' }), 90)],
      autores: [borrada(autor('a1'), 90), borrada(autor('a2'), 90)],
    }))
    expect([situacion(c, 'autores', 'a1'), situacion(c, 'autores', 'a2')]).toEqual(['en uso', 'en uso'])
    expect(c.derivado.porNecesidad.get('autores:a1')?.por).toEqual({ ...nadie, obras: ['o1'] })
  })

  it('si el autor es también quien lo promulgó, se dice una vez', () => {
    const c = ver(crudoCon({ obras: [obra('o1', { autorId: 'a1', promulgadoPorId: 'a1' })], autores: [borrada(autor('a1'), 90)] }))
    expect(c.derivado.porNecesidad.get('autores:a1')?.por.obras).toEqual(['o1'])
  })

  it('un documento de la papelera no necesita a su autor, y lo que le falte no se dice', () => {
    const c = ver(crudoCon({ obras: [borrada(obra('o1', { autorId: 'a1', promulgadoPorId: 'a2' }), 50)], autores: [borrada(autor('a1'), 50)] }))
    expect(situacion(c, 'autores', 'a1')).toBe('papelera')
    expect(c.visto.obras.get('o1')).toMatchObject({ autorId: 'a1', promulgadoPorId: 'a2' })
    expect(c.derivado.avisos).toEqual([])
  })

  it('su edición, y el documento de la edición', () => {
    const c = ver(citada({ obras: [borrada(obra('o1'), 90)], ediciones: [borrada(edicion('e1', 'o1'), 90)] }, { edicionId: 'e1' }))
    expect([situacion(c, 'obras', 'o1'), situacion(c, 'ediciones', 'e1')]).toEqual(['en uso', 'en uso'])
    expect(c.derivado.porNecesidad.get('ediciones:e1')?.por).toEqual({ ...nadie, definiciones: ['d1'] })
  })

  it('una definición de la papelera no necesita nada', () => {
    const c = ver(crudoCon({
      terminos: [termino('t1')],
      enlaces: [enlace('d1', 't1')],
      definiciones: [borrada(definicion('d1', { obraId: 'o1' }), 50)],
      obras: [borrada(obra('o1'), 40)],
    }))
    expect(situacion(c, 'obras', 'o1')).toBe('papelera')
    expect(c.visto.definiciones.get('d1')?.obraId).toBe('o1')
  })

  it('ni una que se fue con su término', () => {
    const c = ver(citada({ terminos: [borrada(termino('t1'), 50)], obras: [borrada(obra('o1'), 40)] }))
    expect([situacion(c, 'definiciones', 'd1'), situacion(c, 'obras', 'o1')]).toEqual(['papelera', 'papelera'])
  })

  it('pero sí una que se ve porque se siguió usando', () => {
    const c = ver(citada({ terminos: [borrada(termino('t1'), 50)], obras: [borrada(obra('o1'), 40)] }, { existeEn: 60 }))
    expect([situacion(c, 'definiciones', 'd1'), situacion(c, 'obras', 'o1')]).toEqual(['viva', 'en uso'])
  })

  it('lo que está vivo no pasa a estar en uso', () => {
    const guardado = citada({ obras: [obra('o1', { autorId: 'a1' })], ediciones: [edicion('e1', 'o1')], autores: [autor('a1')] }, { edicionId: 'e1' })
    const c = ver(guardado)
    expect(c.derivado.porNecesidad.size).toBe(0)
    expect(c.visto.obras).toBe(guardado.obras) // ni se copian las tablas
  })
})

describe('d) Referencias a algo que no existe', () => {
  it('sin documento: se ve vacío, y también la edición; lo guardado no se toca', () => {
    const guardado = citada({ ediciones: [] }, { edicionId: 'e1' })
    const c = ver(guardado)
    expect(c.visto.definiciones.get('d1')).toMatchObject({ obraId: null, edicionId: null })
    expect(guardado.definiciones.get('d1')).toMatchObject({ obraId: 'o1', edicionId: 'e1' })
    expect(c.derivado.referenciasVacias.get('definiciones:d1')).toEqual({ obraId: 'o1', edicionId: 'e1' })
    expect(c.derivado.avisos).toEqual([
      {
        clase: 'sin-obra',
        tabla: 'definiciones',
        id: 'd1',
        con: ['obras:o1'],
        frase: 'La definición «Cita ficticia d1.» apunta a un documento que ya no existe: queda en Borradores, sin documento.',
      },
    ])
  })

  it('un documento del que solo queda la marca tampoco se puede enseñar', () => {
    const c = ver(citada({ marcas: [marca('obras', 'o1', 90)] }))
    expect(c.visto.definiciones.get('d1')?.obraId).toBeNull()
    expect(c.visto.marcas.get('o1')).toEqual({ id: 'o1', tabla: 'obras' })
  })

  it('sin edición: se ve sin ella, con su documento', () => {
    const c = ver(citada({ obras: [obra('o1')] }, { edicionId: 'e1' }))
    expect(c.visto.definiciones.get('d1')).toMatchObject({ obraId: 'o1', edicionId: null })
    expect(c.derivado.referenciasVacias.get('definiciones:d1')).toEqual({ edicionId: 'e1' })
    expect(c.derivado.avisos).toEqual([
      {
        clase: 'sin-edicion',
        tabla: 'definiciones',
        id: 'd1',
        con: ['ediciones:e1'],
        frase: 'La definición «Cita ficticia d1.» apunta a una edición que ya no existe: se ve sin edición.',
      },
    ])
  })

  it('una edición de otro documento no vale, y no se saca de la papelera por eso', () => {
    const c = ver(citada({ obras: [obra('o1'), obra('o2')], ediciones: [borrada(edicion('e2', 'o2'), 50)] }, { edicionId: 'e2' }))
    expect(c.visto.definiciones.get('d1')).toMatchObject({ obraId: 'o1', edicionId: null })
    expect(situacion(c, 'ediciones', 'e2')).toBe('papelera')
    expect(c.derivado.avisos).toEqual([
      {
        clase: 'edicion-de-otra-obra',
        tabla: 'definiciones',
        id: 'd1',
        con: ['ediciones:e2'],
        frase: 'La definición «Cita ficticia d1.» apunta a una edición de otro documento: se ve sin edición.',
      },
    ])
  })

  it('una edición sin documento en la definición tampoco vale', () => {
    const c = ver(citada({ obras: [obra('o1')], ediciones: [edicion('e1', 'o1')] }, { obraId: null, edicionId: 'e1' }))
    expect(c.visto.definiciones.get('d1')).toMatchObject({ obraId: null, edicionId: null })
  })

  it('sin autor, o sin quien lo promulgó: el documento se ve sin ese dato', () => {
    const c = ver(crudoCon({
      obras: [obra('o1', { autorId: 'a1', promulgadoPorId: 'a2' }), obra('o2', { autorId: 'a3', promulgadoPorId: 'a2' })],
      autores: [autor('a3')],
    }))
    expect(c.visto.obras.get('o1')).toMatchObject({ autorId: null, promulgadoPorId: null })
    expect(c.visto.obras.get('o2')).toMatchObject({ autorId: 'a3', promulgadoPorId: null })
    expect(c.derivado.referenciasVacias.get('obras:o2')).toEqual({ promulgadoPorId: 'a2' })
    expect(c.derivado.avisos.map((a) => [a.clase, a.id, a.con, a.frase])).toEqual([
      [
        'sin-autor',
        'o1',
        ['autores:a1'],
        'El documento «Obra Ficticia o1» apunta a un autor que ya no existe: se ve sin autor (sus definiciones quedan en Borradores).',
      ],
      ['sin-promulgador', 'o1', ['autores:a2'], 'El documento «Obra Ficticia o1» apunta a un «promulgado por» que ya no existe: se ve sin ese dato.'],
      ['sin-promulgador', 'o2', ['autores:a2'], 'El documento «Obra Ficticia o2» apunta a un «promulgado por» que ya no existe: se ve sin ese dato.'],
    ])
  })
})

describe('d) Las ediciones de un documento que no está vivo', () => {
  it('se van a la papelera con él', () => {
    const c = ver(crudoCon({ obras: [borrada(obra('o1'), 50)], ediciones: [edicion('e1', 'o1')] }))
    expect(situacion(c, 'ediciones', 'e1')).toBe('papelera')
    expect(c.visto.ediciones.get('e1')?.borradoEn).toBe(50)
    expect(Object.fromEntries(c.derivado.conSuDocumento)).toEqual({ e1: 'o1' })
    expect(c.derivado.avisos).toEqual([])
  })

  it('salvo que se crearan o restauraran después de borrarlo: entonces es el documento el que se ve', () => {
    const con = (existeEn: number) => ver(crudoCon({ obras: [borrada(obra('o1'), 50)], ediciones: [edicion('e1', 'o1', { existeEn })] }))
    expect(situacion(con(50), 'obras', 'o1')).toBe('papelera')
    const c = con(51)
    expect([situacion(c, 'obras', 'o1'), situacion(c, 'ediciones', 'e1')]).toEqual(['en uso', 'viva'])
    expect(c.derivado.porNecesidad.get('obras:o1')?.por).toEqual({ ...nadie, ediciones: ['e1'] })
  })

  it('y entonces se ve solo con esa: las demás siguen en la papelera con él, estén en el orden que estén', () => {
    const c = ver(crudoCon({
      obras: [borrada(obra('o1'), 50)],
      ediciones: [edicion('e1', 'o1'), edicion('e2', 'o1', { existeEn: 60 }), edicion('e3', 'o1')],
    }))
    expect(['e1', 'e2', 'e3'].map((e) => situacion(c, 'ediciones', e))).toEqual(['papelera', 'viva', 'papelera'])
    expect(c.visto.ediciones.get('e1')?.borradoEn).toBe(50)
    expect(Object.fromEntries(c.derivado.conSuDocumento)).toEqual({ e1: 'o1', e3: 'o1' })
    expect(c.derivado.avisos.map((a) => a.clase)).toEqual(['por-necesidad']) // el del documento: de ellas no hay nada que decir
  })

  describe('si el documento lo pide una definición, se ve solo con la edición que ella usa', () => {
    const ediciones = [edicion('e1', 'o1'), edicion('e2', 'o1')]
    const como = (c: ReturnType<typeof ver>) => ['e1', 'e2'].map((e) => situacion(c, 'ediciones', e))

    it('la otra sigue en la papelera con él, y vuelve al restaurarlo', () => {
      expect(como(ver(citada({ obras: [borrada(obra('o1'), 50)], ediciones }, { edicionId: 'e2' })))).toEqual(['papelera', 'viva'])
      expect(como(ver(citada({ obras: [obra('o1', { existeEn: 60 })], ediciones }, { edicionId: 'e2' })))).toEqual(['viva', 'viva'])
    })

    it('la que se vació con él no vuelve porque otra cosa use el documento', () => {
      const vaciada = { obras: [borrada(obra('o1'), 50)], marcas: [marca('obras', 'o1', 50, { con: { e1: 10, e2: 10 } })], ediciones }
      const c = ver(citada(vaciada, { edicionId: 'e2' }))
      expect(situacion(c, 'obras', 'o1')).toBe('en uso')
      expect(como(c)).toEqual(['no se ve', 'viva'])
      expect(Object.fromEntries(c.derivado.vaciadasConSuDocumento)).toEqual({ e1: 'o1' })
    })

    it('si no se llegó a ver al vaciarlo, en la papelera con su letrero', () => {
      const c = ver(citada({ obras: [borrada(obra('o1'), 50)], marcas: [marca('obras', 'o1', 50)], ediciones }, { edicionId: 'e2' }))
      expect(como(c)).toEqual(['papelera', 'viva'])
      expect(c.derivado.avisos.map((a) => a.clase)).toEqual(['documento-vaciado', 'por-necesidad'])
    })

    it('la que usa una definición de la papelera no cuenta', () => {
      const enLaPapelera = borrada(definicion('d2', { obraId: 'o1', edicionId: 'e1' }), 40)
      const c = ver(citada({ obras: [borrada(obra('o1'), 50)], ediciones, definiciones: [definicion('d1', { obraId: 'o1' }), enLaPapelera] }))
      expect(como(c)).toEqual(['papelera', 'papelera'])
    })
  })

  it('si se vació con él a sabiendas, no se ve; si se vació en otro aparato, está en la papelera con su letrero', () => {
    const con = (lista: Record<string, number>, existeEn = 10) =>
      ver(crudoCon({
        obras: [borrada(obra('o1'), 50)],
        ediciones: [edicion('e1', 'o1', { existeEn })],
        marcas: [marca('obras', 'o1', 60, { con: lista })],
      }))
    const aSabiendas = con({ e1: 10 })
    expect(situacion(aSabiendas, 'ediciones', 'e1')).toBe('no se ve')
    expect(aSabiendas.visto.marcas.get('e1')).toEqual({ id: 'e1', tabla: 'ediciones' })
    expect(Object.fromEntries(aSabiendas.derivado.vaciadasConSuDocumento)).toEqual({ e1: 'o1' })

    for (const c of [con({}), con({ e1: 10 }, 11)]) {
      expect(situacion(c, 'ediciones', 'e1')).toBe('papelera')
      expect(c.visto.ediciones.get('e1')?.borradoEn).toBe(60)
      expect(Object.fromEntries(c.derivado.conDocumentoVaciado)).toEqual({ e1: 'o1' })
      expect(c.derivado.avisos).toEqual([
        {
          clase: 'documento-vaciado',
          tabla: 'ediciones',
          id: 'e1',
          con: ['obras:o1'],
          frase: 'La edición «Edición Ficticia e1» se ha quedado sin su documento, «Obra Ficticia o1», que se vació de la papelera: está en la papelera.',
        },
      ])
    }
  })

  it('una posterior al vaciado saca también al documento vaciado', () => {
    const c = ver(crudoCon({
      obras: [borrada(obra('o1'), 50)],
      ediciones: [edicion('e1', 'o1', { existeEn: 61 })],
      marcas: [marca('obras', 'o1', 60, { con: { e1: 61 } })],
    }))
    expect([situacion(c, 'obras', 'o1'), situacion(c, 'ediciones', 'e1')]).toEqual(['en uso', 'viva'])
  })

  it('si el documento no consta en ningún sitio (una copia dañada), en la papelera con su letrero', () => {
    const c = ver(crudoCon({ ediciones: [edicion('e1', 'o1', { actualizadoEn: 30 })] }))
    expect(situacion(c, 'ediciones', 'e1')).toBe('papelera')
    expect(c.visto.ediciones.get('e1')?.borradoEn).toBe(30)
    expect(c.derivado.avisos.map((a) => [a.clase, a.frase])).toEqual([
      ['documento-vaciado', 'La edición «Edición Ficticia e1» es de un documento que ya no existe: está en la papelera.'],
    ])
  })

  it('las que mandó el dueño a la papelera siguen ahí, y no piden nada', () => {
    const c = ver(crudoCon({ obras: [borrada(obra('o1'), 50)], ediciones: [borrada(edicion('e1', 'o1'), 60)] }))
    expect([situacion(c, 'obras', 'o1'), situacion(c, 'ediciones', 'e1')]).toEqual(['papelera', 'papelera'])
    expect(c.visto.ediciones.get('e1')?.borradoEn).toBe(60)
    expect(c.derivado.conSuDocumento.size).toBe(0)
  })
})
