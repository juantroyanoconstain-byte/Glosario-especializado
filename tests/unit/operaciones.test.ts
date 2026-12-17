import { describe, expect, it } from 'vitest'
import { clonarEstado, diferencias, hayCambios, vivos } from '../../src/datos/estado'
import {
  ErrorOperacion,
  ErrorValidacion,
  guardar,
  guardarDefinicionEn,
  mandarAPapelera,
  restaurar,
  vaciarPapelera,
} from '../../src/datos/operaciones'
import { definicionVacia, estadoConBasicos } from './ayudas'

describe('guardar', () => {
  it('normaliza el texto (NFC, sin espacios sobrantes) y no repite variantes', () => {
    const { e, reloj } = estadoConBasicos()
    const { registro } = guardar(e, 'terminos', null, { nombre: '  Prueba con tilde\u0301 ', variantes: ['PRUEBA', 'otra', 'Otra'] }, reloj)
    expect(registro.nombre).toBe('Prueba con tildé')
    expect(registro.variantes).toEqual(['PRUEBA', 'otra'])
  })

  it('no cambia nada (ni la fecha de cambio) si no hay cambios reales', () => {
    const { e, b, reloj } = estadoConBasicos()
    const { nuevo, registro } = guardar(e, 'terminos', b.termino.id, { nombre: b.termino.nombre, variantes: [] }, reloj)
    expect(registro).toBe(b.termino)
    expect(hayCambios(diferencias(e, nuevo))).toBe(false)
  })

  it('una edición queda siempre por delante de la versión editada, aunque venga «del futuro»', () => {
    const { e, b, reloj } = estadoConBasicos()
    const futuro = b.termino.actualizadoEn + 1e9
    e.terminos.set(b.termino.id, { ...b.termino, actualizadoEn: futuro })
    const { registro } = guardar(e, 'terminos', b.termino.id, { nombre: 'término editado', variantes: [] }, reloj)
    expect(registro.actualizadoEn).toBeGreaterThan(futuro)
  })

  it('no modifica el estado original', () => {
    const { e, b, reloj } = estadoConBasicos()
    const antes = clonarEstado(e)
    guardar(e, 'terminos', b.termino.id, { nombre: 'otro nombre', variantes: [] }, reloj)
    expect(e.terminos.get(b.termino.id)).toBe(antes.terminos.get(b.termino.id))
  })

  it('rechaza enlaces que no son http(s) y datos incoherentes', () => {
    const { e, b, reloj } = estadoConBasicos()
    expect(() =>
      guardar(e, 'definiciones', null, { ...definicionVacia(b.termino.id), url: 'javascript:alert(1)' }, reloj),
    ).toThrow(ErrorValidacion)
    expect(() => guardar(e, 'obras', b.obra.id, { ...b.obra, url: 'javascript:void(0)' }, reloj)).toThrow(ErrorValidacion)
    expect(() => guardar(e, 'definiciones', null, definicionVacia('no-existe'), reloj)).toThrow(ErrorOperacion)
  })

  it('una definición incompleta se puede guardar (como borrador)', () => {
    const { e, b, reloj } = estadoConBasicos()
    const { registro } = guardar(e, 'definiciones', null, { ...definicionVacia(b.termino.id), cita: 'Borrador ficticio.' }, reloj)
    expect(registro.cita).toBe('Borrador ficticio.')
  })

  it('como máximo una preferida por término y acepción', () => {
    const { e, b, reloj } = estadoConBasicos()
    const borrador = clonarEstado(e)
    const base = { ...definicionVacia(b.termino.id), obraId: b.obra.id, cita: 'Otra cita ficticia.', localizacion: 'cap. 2' }
    const d1 = guardarDefinicionEn(borrador, null, { ...base, preferida: true }, reloj)
    const otraAcepcion = guardarDefinicionEn(borrador, null, { ...base, acepcion: 'acepción ficticia', preferida: true }, reloj)
    const d2 = guardarDefinicionEn(borrador, null, { ...base, preferida: true }, reloj)
    expect(borrador.definiciones.get(d1.id)?.preferida).toBe(false)
    expect(borrador.definiciones.get(d2.id)?.preferida).toBe(true)
    expect(borrador.definiciones.get(otraAcepcion.id)?.preferida).toBe(true)
  })
})

describe('papelera', () => {
  it('no deja borrar un autor ni una obra en uso', () => {
    const { e, b, reloj } = estadoConBasicos()
    expect(() => mandarAPapelera(e, 'autores', b.autor.id, reloj)).toThrow(/No se puede borrar este autor/)
    expect(() => mandarAPapelera(e, 'obras', b.obra.id, reloj)).toThrow(/No se puede borrar esta obra/)
  })

  it('borrar un término se lleva sus definiciones, y restaurarlo las devuelve', () => {
    const { e, b, reloj } = estadoConBasicos()
    const { nuevo, arrastrados } = mandarAPapelera(e, 'terminos', b.termino.id, reloj)
    expect(arrastrados).toBe(1)
    expect(nuevo.definiciones.get(b.definicion.id)?.borradoEn).not.toBeNull()
    const r = restaurar(nuevo, 'terminos', b.termino.id, reloj)
    expect(r.nuevo.terminos.get(b.termino.id)?.borradoEn).toBeNull()
    expect(r.nuevo.definiciones.get(b.definicion.id)?.borradoEn).toBeNull()
  })

  it('restaurar una definición restaura también lo que necesita (su término, su obra y su autor)', () => {
    const { e, b, reloj } = estadoConBasicos()
    let s = mandarAPapelera(e, 'definiciones', b.definicion.id, reloj).nuevo
    s = mandarAPapelera(s, 'ediciones', b.edicion.id, reloj).nuevo
    s = mandarAPapelera(s, 'obras', b.obra.id, reloj).nuevo
    s = mandarAPapelera(s, 'autores', b.autor.id, reloj).nuevo
    s = mandarAPapelera(s, 'terminos', b.termino.id, reloj).nuevo
    const { nuevo, avisos } = restaurar(s, 'definiciones', b.definicion.id, reloj)
    expect(nuevo.definiciones.get(b.definicion.id)?.borradoEn).toBeNull()
    expect(nuevo.terminos.get(b.termino.id)?.borradoEn).toBeNull()
    expect(nuevo.obras.get(b.obra.id)?.borradoEn).toBeNull()
    expect(nuevo.autores.get(b.autor.id)?.borradoEn).toBeNull()
    expect(avisos.length).toBeGreaterThanOrEqual(3)
  })

  it('vaciar la papelera deja una marca mínima de cada registro', () => {
    const { e, b, reloj } = estadoConBasicos()
    const s = mandarAPapelera(e, 'terminos', b.termino.id, reloj).nuevo
    const { nuevo, borrados } = vaciarPapelera(s, reloj)
    expect(borrados).toBe(2)
    expect(nuevo.terminos.has(b.termino.id)).toBe(false)
    expect(nuevo.definiciones.has(b.definicion.id)).toBe(false)
    expect(nuevo.marcas.get(b.termino.id)).toMatchObject({ id: b.termino.id, tabla: 'terminos' })
    expect(nuevo.marcas.get(b.definicion.id)).toMatchObject({ id: b.definicion.id, tabla: 'definiciones' })
    expect(vivos(nuevo, 'autores')).toHaveLength(1)
  })

  it('no se puede editar algo que está en la papelera', () => {
    const { e, b, reloj } = estadoConBasicos()
    const s = mandarAPapelera(e, 'terminos', b.termino.id, reloj).nuevo
    expect(() => guardar(s, 'terminos', b.termino.id, { nombre: 'x', variantes: [] }, reloj)).toThrow(/papelera/)
  })
})
