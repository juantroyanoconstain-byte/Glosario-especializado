/**
 * «Editar documento»: el autor y quien lo promulgó se escriben por su nombre, pero un documento no cambia de autor sin que nadie se lo cambie.
 * Todos los datos son ficticios.
 */
import { describe, expect, it } from 'vitest'
import { gestoDeFormulario } from '../../src/datos/guardar-en'
import { unirAutores } from '../../src/datos/nucleo/unir'
import { enPapelera, vivos } from '../../src/datos/estado'
import { aplicarObra, valoresObra } from '../../src/ui/vistas/editar'
import { Aparato, obraFicticia } from './ayudas'

type Escrito = ReturnType<typeof valoresObra>

/** Dos autores que se escriben casi igual, sin unir, y un documento del segundo, que además lo promulgó. */
function conDosCasiIguales() {
  const a = new Aparato()
  const autor = (nombre: string) => a.guardar('autores', null, { nombre, clase: 'persona', tipos: [], notaFechas: '' })
  const [primero, segundo] = [autor('Inventó'), autor('invento')]
  const obra = a.guardar('obras', null, obraFicticia(segundo.id, { promulgadoPorId: segundo.id }))
  a.avanzar()
  const base = valoresObra(a.e, obra)
  /** Guarda el formulario, que se abrió con `base`, con esos cambios. */
  const guardar = (cambios: Partial<Escrito>, en = a) => {
    en.avanzar()
    en.hacer(gestoDeFormulario((e) => void aplicarObra(e, obra.id, base, { ...base, ...cambios })))
    const { autorId, promulgadoPorId, notaFecha } = en.e.obras.get(obra.id)!
    return { autorId, promulgadoPorId, notaFecha }
  }
  return { a, autor, primero, segundo, obra, guardar }
}

describe('el autor y quien promulgó un documento, al editarlo', () => {
  it('si no se tocan sus nombres, siguen siendo ellos: también con otro que se escribe casi igual', () => {
    const { segundo, guardar } = conDosCasiIguales()
    expect(guardar({ notaFecha: 'Nota inventada' })).toEqual({ autorId: segundo.id, promulgadoPorId: segundo.id, notaFecha: 'Nota inventada' })
  })

  it('escribir exactamente el nombre del otro lo cambia por él; cambiar solo una mayúscula, no', () => {
    const { a, primero, segundo, guardar } = conDosCasiIguales()
    expect(guardar({ autor: 'INVENTO', promulgadoPor: ' invento ' })).toMatchObject({ autorId: segundo.id, promulgadoPorId: segundo.id })
    expect(guardar({ autor: 'Inventó' })).toMatchObject({ autorId: primero.id, promulgadoPorId: segundo.id })
    expect(vivos(a.e, 'autores')).toHaveLength(2)
  })

  it('un nombre que no existe crea uno solo, aunque esté en los dos sitios; y dejarlo en blanco lo quita', () => {
    const { a, guardar } = conDosCasiIguales()
    const { autorId, promulgadoPorId } = guardar({ autor: 'Autora Nueva Ficticia', promulgadoPor: 'autora nueva ficticia' })
    expect(autorId).toBe(promulgadoPorId)
    expect(a.e.autores.get(autorId!)).toMatchObject({ nombre: 'Autora Nueva Ficticia', clase: 'persona' })
    expect(guardar({ autor: '', promulgadoPor: '  ' })).toMatchObject({ autorId: null, promulgadoPorId: null })
  })

  it('si en otra pestaña se le cambió el nombre mientras se escribía aquí, sigue siendo él', () => {
    const { a, segundo, guardar } = conDosCasiIguales()
    a.guardar('autores', segundo.id, { nombre: 'Otro Nombre Ficticio', clase: 'persona', tipos: [], notaFechas: '' })
    expect(guardar({ notaFecha: 'Nota inventada' })).toMatchObject({ autorId: segundo.id, promulgadoPorId: segundo.id })
    expect(vivos(a.e, 'autores')).toHaveLength(2)
  })

  it('si en otra pestaña se unió a otro, vale el que quedó', () => {
    const { a, primero, segundo, guardar } = conDosCasiIguales()
    a.hacer(unirAutores(primero.id, [segundo.id]))
    expect(guardar({ notaFecha: 'Nota inventada' })).toMatchObject({ autorId: primero.id, promulgadoPorId: primero.id })
    expect(enPapelera(a.e, 'autores').map((x) => x.id)).toEqual([segundo.id])
  })

  it('una fecha a medias se dice en su campo, y no guarda nada', () => {
    const { a, guardar, obra } = conDosCasiIguales()
    const antes = a.crudo
    const fecha = { ...valoresObra(a.e, obra).fecha, tipo: 'dia', anio: '', mes: '', dia: '' } as Escrito['fecha']
    expect(() => guardar({ fecha })).toThrowError(expect.objectContaining({ problemas: [expect.objectContaining({ campo: 'fechaObra' })] }))
    expect(a.crudo).toBe(antes)
  })
})
