/**
 * Un documento, una edición o un autor que no están entre los datos (una copia dañada, o algo que se vació en otro aparato) se ven vacíos en
 * el formulario. Guardar otra cosa no los borra: lo guardado se queda como estaba, por si llegan algún día. Todos los datos son ficticios.
 */
import { describe, expect, it } from 'vitest'
import { gestoDeFormulario } from '../../src/datos/guardar-en'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { aplicarObra, valoresObra } from '../../src/ui/vistas/editar'
import { aplicarFormulario, conLoGuardado, formularioDe, type EstadoFormulario } from '../../src/ui/vistas/formulario'
import { Aparato } from './ayudas'
import { crudoCon, definicion, edicion, enlace, obra, termino } from './nucleo/ayudas'

type Cosas = Parameters<typeof crudoCon>[0]

/** La definición «d», en su término, y lo que se diga. */
const conSuTermino = (cambios: Parameters<typeof definicion>[1], cosas: Cosas = {}): Crudo =>
  crudoCon({ terminos: [termino('t')], definiciones: [definicion('d', cambios)], enlaces: [enlace('d', 't')], ...cosas })

/** «Editar definición», con esos cambios sobre lo que enseña. */
function editarla(a: Aparato, cambios: Partial<EstadoFormulario>): void {
  const base = formularioDe(a.e.definiciones.get('d')!, a.e)
  a.avanzar()
  a.hacer(gestoDeFormulario((e) => void aplicarFormulario(e, conLoGuardado(e, 'd', base, { ...base, ...cambios }), 'd', 'borrador')))
}

describe('lo que se ve vacío en «Editar definición», porque no está entre los datos', () => {
  const casos: [que: string, crudo: Crudo, guardado: { obraId: string; edicionId: string }][] = [
    ['su documento y su edición', conSuTermino({ obraId: 'o-que-no-esta', edicionId: 'e-que-no-esta' }), { obraId: 'o-que-no-esta', edicionId: 'e-que-no-esta' }],
    ['solo su edición', conSuTermino({ obraId: 'o', edicionId: 'e-que-no-esta' }, { obras: [obra('o')] }), { obraId: 'o', edicionId: 'e-que-no-esta' }],
    [
      'una edición de otro documento',
      conSuTermino({ obraId: 'o', edicionId: 'e' }, { obras: [obra('o'), obra('otra')], ediciones: [edicion('e', 'otra')] }),
      { obraId: 'o', edicionId: 'e' },
    ],
  ]

  for (const [que, crudo, guardado] of casos) {
    it(`${que}: al cambiar la nota se queda como estaba; y sin cambiar nada, no se escribe nada`, () => {
      const a = new Aparato(crudo)
      expect(a.e.definiciones.get('d')!.edicionId).toBeNull()
      editarla(a, {})
      expect(a.crudo).toBe(crudo)
      editarla(a, { miNota: 'Nota inventada.' })
      expect(a.crudo.definiciones.get('d')).toMatchObject({ ...guardado, miNota: 'Nota inventada.' })
    })
  }

  it('si se le pone un documento, vale el puesto, y la edición de antes ya no', () => {
    const a = new Aparato(conSuTermino({ obraId: 'o-que-no-esta', edicionId: 'e-que-no-esta' }, { obras: [obra('o')] }))
    editarla(a, { obra: 'Obra Ficticia o' })
    expect(a.crudo.definiciones.get('d')).toMatchObject({ obraId: 'o', edicionId: null })
  })
})

describe('lo que se ve vacío en «Editar documento», porque no está entre los datos', () => {
  it('su autor y quien lo promulgó: al cambiar otra cosa se quedan como estaban; y el que se escriba, vale', () => {
    const a = new Aparato(crudoCon({ obras: [obra('o', { autorId: 'a-que-no-esta', promulgadoPorId: 'p-que-no-esta' })] }))
    const guardar = (cambios: Partial<ReturnType<typeof valoresObra>>) => {
      const base = valoresObra(a.e, a.e.obras.get('o')!)
      expect(base).toMatchObject({ autor: '', promulgadoPor: '' })
      a.avanzar()
      a.hacer(gestoDeFormulario((e) => void aplicarObra(e, 'o', base, { ...base, ...cambios })))
      return a.crudo.obras.get('o')
    }
    expect(guardar({ notaFecha: 'Nota inventada.' })).toMatchObject({ autorId: 'a-que-no-esta', promulgadoPorId: 'p-que-no-esta', notaFecha: 'Nota inventada.' })
    const conAutora = guardar({ autor: 'Autora Nueva Ficticia' })
    expect(a.crudo.autores.get(conAutora!.autorId!)?.nombre).toBe('Autora Nueva Ficticia')
    expect(conAutora!.promulgadoPorId).toBe('p-que-no-esta')
  })
})
