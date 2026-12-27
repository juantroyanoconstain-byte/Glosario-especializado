import { describe, expect, it } from 'vitest'
import type { Estado as EstadoV1 } from '../../../src/datos/estado'
import { conExistencia, mismoCrudo } from '../../../src/datos/nucleo/crudo'
import { desdeV1 } from '../../../src/datos/nucleo/desde-v1'
import { fusionarCrudo } from '../../../src/datos/nucleo/fusion'
import type { Calculo, Registro } from '../../../src/datos/nucleo/tipos'
import type * as V1 from '../../../src/dominio/tipos'
import * as v2 from './ayudas'
import { situacion, ver } from './ayudas-vista'

/** Fichas de la versión 1: las mismas, con una sola fecha para todo. */
const sinExistencia = <F extends Registro>({ existeEn: _, ...ficha }: F) => ficha
type Cambios = Partial<V1.Registro>
const termino = (id: string, cambios: Cambios = {}): V1.Termino => ({ ...sinExistencia(v2.termino(id)), ...cambios })
const autor = (id: string, cambios: Cambios = {}): V1.Autor => ({ ...sinExistencia(v2.autor(id)), ...cambios })
const obra = (id: string, cambios: Cambios = {}): V1.Obra => ({ ...sinExistencia(v2.obra(id)), ...cambios })
const edicion = (id: string, obraId: string, cambios: Cambios = {}): V1.Edicion => ({ ...sinExistencia(v2.edicion(id, obraId)), ...cambios })
const definicion = (id: string, terminoId: string, cambios: Partial<V1.Definicion> = {}): V1.Definicion => ({
  ...sinExistencia(v2.definicion(id)),
  terminoId,
  preferida: false,
  ...cambios,
})
/** Mandada a la papelera: en la versión 1, borrar también cambiaba la única fecha. */
const enPapelera = (en: number) => ({ actualizadoEn: en, borradoEn: en })

const v1Con = (cosas: { [T in keyof V1.RegistroPorTabla]?: V1.RegistroPorTabla[T][] } & { marcas?: V1.Marca[] }): EstadoV1 => {
  const porId = <R extends { id: string }>(filas: R[] = []) => new Map(filas.map((r) => [r.id, Object.freeze(r)]))
  return {
    terminos: porId(cosas.terminos),
    autores: porId(cosas.autores),
    obras: porId(cosas.obras),
    ediciones: porId(cosas.ediciones),
    definiciones: porId(cosas.definiciones),
    marcas: porId(cosas.marcas),
  }
}

const seVeEn = ({ visto }: Calculo, definicionId: string) =>
  [...visto.enlaces.values()]
    .filter((l) => l.definicionId === definicionId && l.borradoEn === null)
    .map((l) => l.terminoId + (l.preferida ? '*' : ''))

describe('1. Las fichas', () => {
  it('la existencia empieza con la única fecha que había; lo demás, igual', () => {
    const v1 = v1Con({
      terminos: [termino('t1', { actualizadoEn: 21 })],
      autores: [autor('a1', { actualizadoEn: 22 })],
      obras: [obra('o1', enPapelera(23))],
      ediciones: [edicion('e1', 'o2', { actualizadoEn: 24 })],
      definiciones: [definicion('d1', 't1', { actualizadoEn: 25, preferida: true, cita: 'Otra cita ficticia.' })],
      marcas: [{ id: 'x1', tabla: 'autores', borradoEn: 26, actualizadoEn: 26 }],
    })
    const c = desdeV1(v1)
    expect(c.terminos.get('t1')).toEqual({ ...v1.terminos.get('t1'), existeEn: 21 })
    expect(c.autores.get('a1')).toEqual({ ...v1.autores.get('a1'), existeEn: 22 })
    expect(c.obras.get('o1')).toEqual({ ...v1.obras.get('o1'), existeEn: 23 })
    expect(c.ediciones.get('e1')).toEqual({ ...v1.ediciones.get('e1'), existeEn: 24 })
    // La definición conserva, sin usarlos, su término y su preferida.
    expect(c.definiciones.get('d1')).toEqual({ ...v1.definiciones.get('d1'), existeEn: 25 })
    expect([...c.marcas.values()]).toEqual([...v1.marcas.values()])
    expect([c.versiculos.size, c.familias.size, c.expresiones.size, c.capitulos.size]).toEqual([0, 0, 0, 0])
  })

  it('una marca que su ficha ya había superado no se guarda, como en una fusión', () => {
    const c = desdeV1(v1Con({
      terminos: [termino('t1', { actualizadoEn: 30 })],
      marcas: [{ id: 't1', tabla: 'terminos', borradoEn: 20, actualizadoEn: 20 }],
    }))
    expect(c.marcas.size).toBe(0)
  })

  it('sin datos, vacío', () => {
    expect(mismoCrudo(desdeV1(v1Con({})), v2.crudoCon({}))).toBe(true)
  })
})

describe('2. El término de cada definición pasa a un enlace', () => {
  it('con el nombre del término, la fecha de creación de la definición y su preferida, por debajo de todo lo que se haga a mano', () => {
    const c = desdeV1(v1Con({
      terminos: [termino('t1')],
      definiciones: [definicion('d1', 't1', { creadoEn: 15, actualizadoEn: 40, preferida: true })],
    }))
    expect([...c.enlaces.values()]).toEqual([
      {
        id: 'd1~t1',
        definicionId: 'd1',
        terminoId: 't1',
        nombre: 'palabra ficticia t1',
        actualizadoEn: 15,
        borradoEn: null,
        preferida: true,
        preferidaEn: 0,
        segunV1: 40,
      },
    ])
  })

  it('también en las de la papelera, para no perder de qué palabra eran', () => {
    const c = desdeV1(v1Con({ terminos: [termino('t1')], definiciones: [definicion('d1', 't1', enPapelera(50))] }))
    expect(c.enlaces.get('d1~t1')).toMatchObject({ borradoEn: null, segunV1: 50 })
  })

  it('si el término no está, sin nombre', () => {
    const c = desdeV1(v1Con({ definiciones: [definicion('d1', 't1')] }))
    expect(c.enlaces.get('d1~t1')?.nombre).toBe('')
    expect(seVeEn(ver(c), 'd1')).toEqual(['t1']) // y la vista la enseña
  })
})

describe('3. Lo que se fue a la papelera con lo suyo', () => {
  it('una definición que se fue con su término vuelve a estar viva en lo guardado, y se ve en la papelera con él', () => {
    const c = desdeV1(v1Con({ terminos: [termino('t1', enPapelera(50))], definiciones: [definicion('d1', 't1', enPapelera(50))] }))
    expect(c.definiciones.get('d1')).toMatchObject({ borradoEn: null, existeEn: 50, actualizadoEn: 50 })
    const calculo = ver(c)
    expect(situacion(calculo, 'definiciones', 'd1')).toBe('papelera')
    expect(calculo.visto.definiciones.get('d1')?.borradoEn).toBe(50)
    expect(calculo.derivado.conSuTermino.get('d1')).toEqual(['t1'])
  })

  it('así, restaurar el término devuelve sus definiciones, como en la versión 1; las borradas aparte se quedan', () => {
    const c = desdeV1(
      v1Con({
        terminos: [termino('t1', enPapelera(50))],
        definiciones: [definicion('con-el', 't1', enPapelera(50)), definicion('aparte', 't1', enPapelera(40))],
      }),
    )
    expect(c.definiciones.get('aparte')).toMatchObject({ borradoEn: 40, existeEn: 40 })
    const t1 = c.terminos.get('t1')
    if (!t1) throw new Error('No está el término.')
    const restaurado = ver({ ...c, terminos: new Map([['t1', conExistencia(t1, { existeEn: 60, borradoEn: null })]]) })
    expect([situacion(restaurado, 'definiciones', 'con-el'), situacion(restaurado, 'definiciones', 'aparte')]).toEqual(['viva', 'papelera'])
  })

  it('aunque después se le cambiara el documento al unir dos, sigue en la papelera', () => {
    // En la versión 1, unir documentos reescribe también las definiciones de la papelera. Con la fecha de ese cambio como
    // existencia, la definición parecería restaurada después de borrar su término, y volverían los dos.
    const c = ver(desdeV1(v1Con({
      terminos: [termino('t1', enPapelera(50))],
      obras: [obra('o1')],
      definiciones: [definicion('d1', 't1', { obraId: 'o1', borradoEn: 50, actualizadoEn: 70 })],
    })))
    expect([situacion(c, 'terminos', 't1'), situacion(c, 'definiciones', 'd1')]).toEqual(['papelera', 'papelera'])
    expect(c.derivado.avisos).toEqual([])
  })

  it('una edición, igual con su documento', () => {
    const c = desdeV1(
      v1Con({
        obras: [obra('o1', enPapelera(50))],
        ediciones: [edicion('e1', 'o1', { borradoEn: 50, actualizadoEn: 70 }), edicion('e2', 'o1', enPapelera(40))],
      }),
    )
    expect(c.ediciones.get('e1')).toMatchObject({ borradoEn: null, existeEn: 50 })
    expect(c.ediciones.get('e2')).toMatchObject({ borradoEn: 40, existeEn: 40 })
    const calculo = ver(c)
    expect(situacion(calculo, 'obras', 'o1')).toBe('papelera')
    expect(['e1', 'e2'].map((e) => situacion(calculo, 'ediciones', e))).toEqual(['papelera', 'papelera'])
    expect(Object.fromEntries(calculo.derivado.conSuDocumento)).toEqual({ e1: 'o1' })
  })

  it('con su término vivo, o ya vaciado, se queda como estaba', () => {
    const c = desdeV1(v1Con({
      terminos: [termino('t1')],
      definiciones: [definicion('d1', 't1', enPapelera(50)), definicion('d2', 't2', enPapelera(50))],
    }))
    expect([c.definiciones.get('d1')?.borradoEn, c.definiciones.get('d2')?.borradoEn]).toEqual([50, 50])
  })
})

describe('Dos aparatos, y copias antiguas que llegan tarde', () => {
  const vieja = desdeV1(v1Con({
    terminos: [termino('t1'), termino('t2')],
    definiciones: [definicion('d1', 't1', { actualizadoEn: 20, preferida: true })],
  }))
  const nueva = desdeV1(v1Con({ terminos: [termino('t1'), termino('t2')], definiciones: [definicion('d1', 't2', { actualizadoEn: 30 })] }))

  it('los mismos datos dan lo mismo, se conviertan donde se conviertan', () => {
    const v1 = () => v1Con({ terminos: [termino('t1')], definiciones: [definicion('d1', 't1')] })
    expect(fusionarCrudo(desdeV1(v1()), desdeV1(v1())).gano.fichasIguales).toBe(2)
    expect(mismoCrudo(desdeV1(v1()), desdeV1(v1()))).toBe(true)
  })

  it('entre dos copias de la versión 1 manda la última: si cambió de término, se ve solo en ese', () => {
    for (const [a, b] of [
      [vieja, nueva],
      [nueva, vieja],
    ] as const) {
      expect(seVeEn(ver(fusionarCrudo(a, b).crudo), 'd1')).toEqual(['t2'])
    }
  })

  it('una copia antigua no deshace lo que se decidió después a mano: ni un término quitado ni la preferida', () => {
    const aMano = v2.crudoCon({
      terminos: [v2.termino('t1'), v2.termino('t2')],
      definiciones: [v2.definicion('d1', { actualizadoEn: 20, existeEn: 20 })],
      enlaces: [
        v2.enlace('d1', 't1', { segunV1: 20, actualizadoEn: 60, borradoEn: 60 }),
        v2.enlace('d1', 't2', { actualizadoEn: 60, preferida: false, preferidaEn: 60 }),
      ],
    })
    expect(seVeEn(ver(fusionarCrudo(aMano, vieja).crudo), 'd1')).toEqual(['t2'])
    const sinPreferida = { ...aMano, enlaces: new Map([['d1~t1', v2.enlace('d1', 't1', { segunV1: 20, preferida: false, preferidaEn: 60 })]]) }
    expect(seVeEn(ver(fusionarCrudo(sinPreferida, vieja).crudo), 'd1')).toEqual(['t1'])
  })

  it('ni saca de la papelera lo que se borró después en la versión 2', () => {
    const borrado = { ...vieja, terminos: new Map([...vieja.terminos].map(([id, t]) => [id, id === 't1' ? v2.borrada(t, 90) : t])) }
    const c = ver(fusionarCrudo(borrado, vieja).crudo)
    expect([situacion(c, 'terminos', 't1'), situacion(c, 'definiciones', 'd1')]).toEqual(['papelera', 'papelera'])
  })
})

describe('Con datos dañados', () => {
  it('no falla: lo que no casa se ve como mejor se pueda, y lo guardado no se toca', () => {
    const c = desdeV1(v1Con({
      ediciones: [edicion('e1', 'o9')],
      definiciones: [definicion('d1', 't9', { obraId: 'o9', edicionId: 'e1' }), definicion('d2', '', enPapelera(50))],
    }))
    const calculo = ver(c)
    expect(['d1', 'd2'].map((d) => situacion(calculo, 'definiciones', d))).toEqual(['viva', 'papelera'])
    expect(situacion(calculo, 'ediciones', 'e1')).toBe('papelera')
    expect(c.definiciones.get('d1')).toMatchObject({ obraId: 'o9', edicionId: 'e1' })
  })
})
