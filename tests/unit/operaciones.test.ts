/** Guardar y borrar, como lo ve el dueño: por los formularios y por los gestos, sobre los datos en memoria. Todo es ficticio. */
import { describe, expect, it } from 'vitest'
import { ErrorOperacion, ErrorValidacion } from '../../src/datos/error-operacion'
import { vivos } from '../../src/datos/estado'
import { gestoDeFormulario, guardarDefinicionEn, guardarTerminoEn } from '../../src/datos/guardar-en'
import { mandarAPapelera, restaurar, vaciarPapelera } from '../../src/datos/nucleo/gestos'
import type { Registro, Tabla } from '../../src/dominio/tipos'
import { Aparato, conBasicos, definicionVacia } from './ayudas'

/** ¿Está en la papelera? (Lo que no se ve no está en ningún sitio, y es undefined.) */
const enPapelera = (a: Aparato, tabla: Tabla, id: string): boolean | undefined => {
  const ficha: Registro | undefined = a.e[tabla].get(id)
  return ficha && ficha.borradoEn !== null
}

describe('guardar', () => {
  it('normaliza el texto (NFC, sin espacios sobrantes) y no repite variantes', () => {
    const { a } = conBasicos()
    const registro = a.guardar('terminos', null, { nombre: '  Prueba con tilde\u0301 ', variantes: ['PRUEBA', 'otra', 'Otra'] })
    expect(registro.nombre).toBe('Prueba con tildé')
    expect(registro.variantes).toEqual(['PRUEBA', 'otra'])
  })

  it('no cambia nada (ni la fecha de cambio) si no hay cambios reales', () => {
    const { a, b } = conBasicos()
    const antes = a.crudo
    a.avanzar()
    const registro = a.guardar('terminos', b.termino.id, { nombre: b.termino.nombre, variantes: [] })
    expect(registro).toBe(b.termino)
    expect(a.crudo).toBe(antes)
  })

  it('una edición queda siempre por delante de la versión editada, aunque venga «del futuro»', () => {
    const { a, b } = conBasicos()
    const futuro = b.termino.actualizadoEn + 1e9
    const delFuturo = new Aparato({ ...a.crudo, terminos: new Map([[b.termino.id, { ...b.termino, actualizadoEn: futuro }]]) }, a.hora)
    const registro = delFuturo.guardar('terminos', b.termino.id, { nombre: 'término editado', variantes: [] })
    expect(registro.nombre).toBe('término editado')
    expect(registro.actualizadoEn).toBeGreaterThan(futuro)
  })

  it('no modifica lo que había', () => {
    const { a, b } = conBasicos()
    const antes = a.foto
    const terminos = new Map(antes.crudo.terminos)
    a.guardar('terminos', b.termino.id, { nombre: 'otro nombre', variantes: [] })
    expect(a.e.terminos.get(b.termino.id)!.nombre).toBe('otro nombre')
    expect(antes.crudo.terminos).toEqual(terminos)
    expect(antes.calculo.visto.terminos.get(b.termino.id)).toBe(b.termino)
  })

  it('rechaza enlaces que no son http(s) y datos incoherentes', () => {
    const { a, b } = conBasicos()
    const antes = a.crudo
    expect(() => a.guardar('definiciones', null, { ...definicionVacia(b.termino.id), url: 'javascript:alert(1)' })).toThrow(ErrorValidacion)
    expect(() => a.guardar('obras', b.obra.id, { ...b.obra, url: 'javascript:void(0)' })).toThrow(ErrorValidacion)
    expect(() => a.guardar('definiciones', null, definicionVacia('no-existe'))).toThrow(ErrorOperacion)
    expect(a.crudo).toBe(antes)
  })

  it('una definición incompleta se puede guardar (como borrador)', () => {
    const { a, b } = conBasicos()
    const registro = a.guardar('definiciones', null, { ...definicionVacia(b.termino.id), cita: 'Borrador ficticio.' })
    expect(registro.cita).toBe('Borrador ficticio.')
  })

  it('como máximo una preferida por término y acepción', () => {
    const { a, b } = conBasicos()
    const base = { ...definicionVacia(b.termino.id), terminos: [{ id: b.termino.id, preferida: true }], obraId: b.obra.id, cita: 'Otra cita ficticia.', localizacion: 'cap. 2' }
    const d1 = a.guardar('definiciones', null, base)
    const otraAcepcion = a.guardar('definiciones', null, { ...base, acepcion: 'acepción ficticia' })
    expect(a.terminosDe(d1.id)).toEqual([{ id: b.termino.id, preferida: true }])
    const d2 = a.guardar('definiciones', null, base)
    expect(a.terminosDe(d1.id)).toEqual([{ id: b.termino.id, preferida: false }])
    expect(a.terminosDe(d2.id)).toEqual([{ id: b.termino.id, preferida: true }])
    expect(a.terminosDe(otraAcepcion.id)).toEqual([{ id: b.termino.id, preferida: true }])
  })

  it('tampoco si se marcaran dos en el mismo guardado (ningún formulario lo hace)', () => {
    const { a, b } = conBasicos()
    const base = { ...definicionVacia(b.termino.id), terminos: [{ id: b.termino.id, preferida: true }], obraId: b.obra.id, cita: 'Otra cita ficticia.', localizacion: 'cap. 2' }
    let ids: string[] = []
    a.hacer(gestoDeFormulario((e) => void (ids = [guardarDefinicionEn(e, null, base), guardarDefinicionEn(e, null, base)])))
    expect(ids.filter((id) => a.terminosDe(id)[0]!.preferida)).toHaveLength(1)
  })

  it('o se guarda todo o nada: si una de las cosas no se puede, tampoco la que iba delante', () => {
    const { a } = conBasicos()
    const antes = a.crudo
    const cambia = gestoDeFormulario((e) => {
      const terminoId = guardarTerminoEn(e, null, { nombre: 'término que no llega a existir', variantes: [] })
      guardarDefinicionEn(e, null, { ...definicionVacia(terminoId), url: 'ftp://ejemplo.invalid' })
    })
    expect(() => a.hacer(cambia)).toThrow(ErrorValidacion)
    expect(a.crudo).toBe(antes)
  })
})

describe('papelera', () => {
  it('no deja borrar un autor ni una obra en uso', () => {
    const { a, b } = conBasicos()
    expect(() => a.hacer(mandarAPapelera('autores', b.autor.id))).toThrow(/No se puede borrar este autor/)
    expect(() => a.hacer(mandarAPapelera('obras', b.obra.id))).toThrow(/No se puede borrar este documento/)
  })

  it('borrar un término se lleva sus definiciones, y restaurarlo las devuelve', () => {
    const { a, b } = conBasicos()
    const efecto = a.hacer(mandarAPapelera('terminos', b.termino.id))
    expect(efecto.fichas.map((f) => [f.tabla, f.despues])).toEqual([
      ['terminos', 'papelera'],
      ['definiciones', 'papelera'],
    ])
    expect(enPapelera(a, 'definiciones', b.definicion.id)).toBe(true)
    a.hacer(restaurar('terminos', b.termino.id))
    expect(enPapelera(a, 'terminos', b.termino.id)).toBe(false)
    expect(enPapelera(a, 'definiciones', b.definicion.id)).toBe(false)
  })

  it('restaurar una definición enseña también lo que necesita (su término, su obra y su autor), y lo dice', () => {
    const { a, b } = conBasicos()
    a.hacer(mandarAPapelera('definiciones', b.definicion.id))
    a.hacer(mandarAPapelera('ediciones', b.edicion.id))
    a.hacer(mandarAPapelera('obras', b.obra.id))
    a.hacer(mandarAPapelera('autores', b.autor.id))
    a.hacer(mandarAPapelera('terminos', b.termino.id))
    a.hacer(restaurar('definiciones', b.definicion.id))
    expect(enPapelera(a, 'definiciones', b.definicion.id)).toBe(false)
    expect(enPapelera(a, 'terminos', b.termino.id)).toBe(false)
    expect(enPapelera(a, 'obras', b.obra.id)).toBe(false)
    expect(enPapelera(a, 'autores', b.autor.id)).toBe(false)
    expect(enPapelera(a, 'ediciones', b.edicion.id)).toBe(true)
    const { avisos } = a.calculo.derivado
    expect(avisos.map((x) => [x.clase, x.id])).toEqual(
      expect.arrayContaining([b.termino.id, b.obra.id, b.autor.id].map((id) => ['por-necesidad', id])),
    )
    // Solo se ven mientras se usan: siguen en la papelera, y vuelven a ella con la definición.
    a.hacer(mandarAPapelera('definiciones', b.definicion.id))
    expect(vivos(a.e, 'terminos')).toEqual([])
    expect(vivos(a.e, 'obras')).toEqual([])
    expect(vivos(a.e, 'autores')).toEqual([])
  })

  it('vaciar la papelera quita de la vista cada registro y guarda su marca', () => {
    const { a, b } = conBasicos()
    a.hacer(mandarAPapelera('terminos', b.termino.id))
    const efecto = a.hacer(vaciarPapelera())
    expect(efecto.fichas.map((f) => [f.id, f.despues])).toEqual([
      [b.termino.id, 'no se ve'],
      [b.definicion.id, 'no se ve'],
    ])
    expect(a.e.terminos.has(b.termino.id)).toBe(false)
    expect(a.e.definiciones.has(b.definicion.id)).toBe(false)
    expect(a.crudo.marcas.get(b.termino.id)).toMatchObject({ id: b.termino.id, tabla: 'terminos' })
    expect(vivos(a.e, 'autores')).toHaveLength(1)
  })

  it('no se puede editar algo que está en la papelera', () => {
    const { a, b } = conBasicos()
    a.hacer(mandarAPapelera('terminos', b.termino.id))
    expect(() => a.guardar('terminos', b.termino.id, { nombre: 'x', variantes: [] })).toThrow(/papelera/)
  })
})
