/** Posibles duplicados: qué fichas se proponen para unir. Cómo se unen, en unir.test.ts. Todo es ficticio. */
import { describe, expect, it } from 'vitest'
import { posiblesDuplicados } from '../../src/datos/duplicados'
import { mandarAPapelera, restaurar } from '../../src/datos/nucleo/gestos'
import { Aparato, conBasicos, obraFicticia } from './ayudas'

const grupos = (a: Aparato) => posiblesDuplicados(a.calculo)

describe('Posibles duplicados', () => {
  it('los del mismo nombre, sin mirar mayúsculas ni tildes, del más antiguo al más nuevo', () => {
    const a = new Aparato()
    const [uno, dos, tres] = ['término ficticio', 'Otro término', 'TERMINO FICTICIO'].map((nombre) => {
      a.avanzar()
      return a.guardar('terminos', null, { nombre, variantes: [] })
    })
    expect(dos).toBeDefined()
    expect(grupos(a)).toEqual([{ tabla: 'terminos', nombre: 'término ficticio', ids: [uno!.id, tres!.id] }])
  })

  it('dos obras con el mismo título solo lo son si el autor se llama igual', () => {
    const a = new Aparato()
    const autor = (nombre: string) => a.guardar('autores', null, { nombre, clase: 'persona', tipos: [], notaFechas: '' })
    const obra = (autorId: string | null) => a.guardar('obras', null, obraFicticia(autorId, { titulo: 'Tratado Inventado' }))
    const primera = obra(autor('Autor Ficticio').id)
    obra(autor('Otro Autor Ficticio').id)
    obra(null)
    expect(grupos(a)).toEqual([])
    const segunda = obra(autor('Autor ficticio').id)
    expect(grupos(a).find((g) => g.tabla === 'obras')?.ids.sort()).toEqual([primera.id, segunda.id].sort())
  })

  it('uno de la papelera no cuenta, aunque se vea porque algo lo usa: no se podría unir sin restaurarlo', () => {
    const { a, b } = conBasicos()
    const { nombre, variantes } = a.e.terminos.get(b.termino.id)!
    const otro = a.guardar('terminos', null, { nombre, variantes })
    expect(grupos(a)).toHaveLength(1)
    a.hacer(mandarAPapelera('terminos', b.termino.id))
    expect(grupos(a)).toEqual([])
    a.hacer(restaurar('definiciones', b.definicion.id))
    expect([b.termino.id, otro.id].map((id) => a.e.terminos.get(id)!.borradoEn)).toEqual([null, null])
    expect(grupos(a)).toEqual([])
    a.hacer(restaurar('terminos', b.termino.id))
    expect(grupos(a)).toHaveLength(1)
  })
})
