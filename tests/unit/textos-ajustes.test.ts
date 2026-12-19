/**
 * Textos de Ajustes: lo que se dice al pedir confirmación para «Unir» y al terminar. Todos los datos son ficticios.
 */
import { describe, expect, it } from 'vitest'
import { estadoVacio } from '../../src/datos/estado'
import { guardarAutorEn, guardarObraEn } from '../../src/datos/operaciones'
import { unir } from '../../src/datos/unir'
import { textoTipos, textoUnion } from '../../src/ui/textos-ajustes'
import { obraFicticia, relojDePrueba } from './ayudas'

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
