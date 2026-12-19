/**
 * Textos de Ajustes: el informe de una importación y lo que se dice al pedir confirmación para «Unir» y al terminar.
 * Todos los datos son ficticios.
 */
import { describe, expect, it } from 'vitest'
import { estadoVacio } from '../../src/datos/estado'
import { guardarAutorEn, guardarObraEn } from '../../src/datos/operaciones'
import type { InformeImportacion } from '../../src/datos/repositorio'
import { unir } from '../../src/datos/unir'
import { lineasImportacion, textoAyudaUnion, textoTipos, textoUnion } from '../../src/ui/textos-ajustes'
import { obraFicticia, relojDePrueba } from './ayudas'

describe('informe de una importación: concuerda con los números', () => {
  const informe = (cambios: Partial<InformeImportacion>): InformeImportacion => ({
    anadidos: 0,
    actualizados: 0,
    borrados: 0,
    restaurados: 0,
    otros: 0,
    conservados: 0,
    avisos: [],
    modo: 'fusionar',
    duplicados: 0,
    cambios: true,
    ...cambios,
  })

  it('«Reemplazar»: «1 registro que no tenías» y «1 que ya no está»', () => {
    expect(lineasImportacion(informe({ modo: 'reemplazar', anadidos: 1, actualizados: 1, borrados: 1 }))[1]).toBe(
      '1 registro que no tenías, 1 con otro contenido y 1 que ya no está.',
    )
    expect(lineasImportacion(informe({ modo: 'reemplazar', anadidos: 2, actualizados: 0, borrados: 3 }))[1]).toBe(
      '2 registros que no tenías, 0 con otro contenido y 3 que ya no están.',
    )
  })

  it('«Fusionar»: «1 nuevo, 1 actualizado…» y «1 registro se quedó como estaba»', () => {
    const [primera, segunda] = lineasImportacion(informe({ anadidos: 1, actualizados: 1, restaurados: 1, borrados: 1, conservados: 1 }))
    expect(primera).toBe('Fusión terminada: 1 nuevo, 1 actualizado, 1 restaurado y 1 borrado (porque el borrado era más reciente).')
    expect(segunda).toBe('1 registro se quedó como estaba porque tu versión era igual o más reciente.')
    const [varios, conservados] = lineasImportacion(informe({ anadidos: 2, actualizados: 0, restaurados: 3, borrados: 4, conservados: 5 }))
    expect(varios).toBe('Fusión terminada: 2 nuevos, 0 actualizados, 3 restaurados y 4 borrados (porque el borrado era más reciente).')
    expect(conservados).toBe('5 registros se quedaron como estaban porque tu versión era igual o más reciente.')
  })
})

describe('«Unir»: lo que se puede restaurar concuerda con lo que se une', () => {
  it('«el otro… a él», «los otros… a ellos»; con obras, «la otra… a ella», «las otras… a ellas»', () => {
    expect(textoAyudaUnion('terminos', 1)).toBe('El otro se puede restaurar desde la papelera, pero lo que recibió el que se queda no vuelve a él.')
    expect(textoAyudaUnion('autores', 2)).toBe('Los otros se pueden restaurar desde la papelera, pero lo que recibió el que se queda no vuelve a ellos.')
    expect(textoAyudaUnion('obras', 1)).toBe('La otra se puede restaurar desde la papelera, pero lo que recibió la que se queda no vuelve a ella.')
    expect(textoAyudaUnion('obras', 3)).toBe('Las otras se pueden restaurar desde la papelera, pero lo que recibió la que se queda no vuelve a ellas.')
  })
})

describe('«Unir» autores: los tipos que recibe el que se queda no se añaden en silencio', () => {
  function dosAutores(tiposA: string[], tiposB: string[]) {
    const { reloj } = relojDePrueba()
    const e = estadoVacio()
    const a = guardarAutorEn(e, null, { nombre: 'Autora Ficticia', clase: 'persona', tipos: tiposA, notaFechas: '' }, reloj)
    const b = guardarAutorEn(e, null, { nombre: 'autora ficticia', clase: 'persona', tipos: tiposB, notaFechas: '' }, reloj)
    guardarObraEn(e, null, obraFicticia(b.id, { titulo: 'Obra Inventada' }), reloj)
    return unir(e, 'autores', a.id, [b.id], reloj).informe
  }

  it('el diálogo y el resultado dicen qué tipos recibe', () => {
    const informe = dosAutores(['Santo/a'], ['Papa', 'santo/a', 'Doctor/a de la Iglesia'])
    expect(textoTipos(informe.tipos, 'recibe')).toBe('También recibe los tipos: Papa y Doctor/a de la Iglesia.')
    expect(textoUnion('autores', 'Autora Ficticia', informe)).toBe(
      'Unidos: «Autora Ficticia» recibió 1 obra; 1 autor fue a la papelera. También recibió los tipos: Papa y Doctor/a de la Iglesia.',
    )
  })

  it('con un solo tipo, en singular; si no recibe ninguno, no se dice nada', () => {
    expect(textoTipos(dosAutores([], ['Papa']).tipos, 'recibe')).toBe('También recibe el tipo: Papa.')
    const sinNuevos = dosAutores(['Papa'], ['papa'])
    expect(sinNuevos.tipos).toEqual([])
    expect(textoTipos(sinNuevos.tipos, 'recibe')).toBe('')
    expect(textoUnion('autores', 'Autora Ficticia', sinNuevos)).toBe('Unidos: «Autora Ficticia» recibió 1 obra; 1 autor fue a la papelera.')
  })
})
