import { describe, expect, it } from 'vitest'
import { fuentesDe } from '../../src/datos/estado'
import type { Definicion } from '../../src/dominio/tipos'
import { faltantes } from '../../src/dominio/validacion'
import { loQueFalta } from '../../src/ui/lo-que-falta'
import { conBasicos, obraFicticia } from './ayudas'

describe('lo que le falta a un borrador, en una línea', () => {
  const { a, b } = conBasicos()
  const sinDatos = a.guardar('obras', null, obraFicticia(null, { tipoDocumento: '', fecha: null, url: '' }))
  const sinEditorial = a.guardar('ediciones', null, {
    obraId: sinDatos.id,
    titulo: 'Edición de prueba',
    traductor: '',
    editorial: '',
    lugar: '',
    anio: '',
    detalles: '',
    url: '',
  })
  const f = fuentesDe(a.e)
  const falta = (cambios: Partial<Definicion>) => loQueFalta(faltantes({ ...b.definicion, ...cambios }, f))

  // Entre todos, los que puede dar faltantes(): si uno se quedara sin nombre corto, saldría aquí su mensaje entero.
  it.each<[que: string, cambios: Partial<Definicion>, dice: string]>([
    ['nada', {}, ''],
    ['un dato', { localizacion: '' }, 'la localización exacta'],
    ['dos', { localizacion: '', cita: '' }, 'la cita literal y la localización exacta'],
    ['la obra', { obraId: null }, 'el documento, la fecha del texto y dónde consultarla'],
    ['lo que es de la obra', { obraId: sinDatos.id }, 'el autor, el tipo de documento, la fecha del texto y dónde consultarla'],
    ['la fecha de consulta', { fechaConsulta: '' }, 'la fecha de consulta'],
    [
      'lo que es de la edición',
      { obraId: sinDatos.id, edicionId: sinEditorial.id, fecha: { precision: 'desconocida' } },
      'el autor, el tipo de documento, la editorial y el año de la edición y la página',
    ],
  ])('%s', (_que, cambios, dice) => {
    expect(falta(cambios)).toBe(dice)
  })
})
