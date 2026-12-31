/**
 * «Añadir definición», al pulsar «Guardar»: el formulario distingue lo que falta para que la definición esté
 * documentada (con «Guardar como borrador» sí se guardaría: FaltanParaDocumentada) de los errores que impiden guardarla
 * también como borrador (ErrorValidacion a secas). Con lo primero, el resumen dice «faltan datos para que esté
 * documentada» y aconseja «Guardar como borrador»; con lo segundo, no. Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { ErrorValidacion } from '../../src/datos/operaciones'
import type { Repositorio } from '../../src/datos/repositorio'
import { estadoFechaVacio } from '../../src/ui/componentes/campos'
import { aplicarFormulario, FaltanParaDocumentada, formularioVacio, type EstadoFormulario } from '../../src/ui/vistas/formulario'
import { abrir, limpiarTrasPrueba } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

/** Lo escrito en «Añadir definición», completo: con una obra nueva, su autor y una URL (todo ficticio). */
function escrito(cambios: Partial<EstadoFormulario> = {}): EstadoFormulario {
  return {
    ...formularioVacio(),
    termino: 'término ficticio de los errores',
    obra: 'Tratado Inventado de los Errores',
    autor: 'Autor Ficticio de los Errores',
    tipoDocumento: 'Tratado',
    fechaObra: { ...estadoFechaVacio(), precision: 'anio', anio: '1900' },
    cita: 'Cita inventada para probar los errores.',
    localizacion: 'cap. 1',
    url: 'https://ejemplo.invalid/errores',
    ...cambios,
  }
}

/** Guarda lo escrito como el formulario. Devuelve el error con el que se rechaza, o null si se guardó. */
async function rechazo(repo: Repositorio, s: EstadoFormulario, modo: 'documentada' | 'borrador'): Promise<unknown> {
  try {
    await repo.modificar((e, reloj) => aplicarFormulario(e, reloj, s, null, modo))
    return null
  } catch (err) {
    return err
  }
}

/** Una «tomada de» marcada como verificada, con su fecha y con qué se cotejó: solo falla por ser de segunda mano. */
const TOMADA_Y_VERIFICADA: Partial<EstadoFormulario> = {
  tomadaDe: 'Libro Ficticio de Citas, p. 7',
  estado: 'verificada',
  fechaVerificacion: '2026-12-01',
  cotejadaCon: 'Edición ficticia',
}

describe('«Guardar»: lo que falta para que esté documentada, aparte de lo que impide guardar', () => {
  it('completa, se guarda', async () => {
    const repo = await abrir()
    expect(await rechazo(repo, escrito(), 'documentada')).toBeNull()
  })

  it('si solo falta un dato (aquí, la localización), es FaltanParaDocumentada; como borrador, sí se guarda', async () => {
    const repo = await abrir()
    const err = await rechazo(repo, escrito({ localizacion: '' }), 'documentada')
    expect(err).toBeInstanceOf(FaltanParaDocumentada)
    expect((err as ErrorValidacion).problemas.map((p) => p.campo)).toEqual(['localizacion'])
    expect(await rechazo(repo, escrito({ localizacion: '' }), 'borrador')).toBeNull()
  })

  const QUE_IMPIDE: { caso: string; cambios: Partial<EstadoFormulario>; campo: string }[] = [
    { caso: 'una «tomada de» marcada como verificada', cambios: TOMADA_Y_VERIFICADA, campo: 'tomadaDe' },
    { caso: 'un enlace javascript:', cambios: { url: 'javascript:alert(1)' }, campo: 'url' },
    { caso: 'una fecha de consulta que no es una fecha', cambios: { fechaConsulta: 'ayer' }, campo: 'fechaConsulta' },
    { caso: 'sin término', cambios: { termino: '' }, campo: 'termino' },
    // Los demás que impiden guardar, también como borrador: una fecha no válida (la propia o la de la obra nueva), un
    // dato no válido de la obra o de la edición nuevas, o «Verificada» sin decir con qué se cotejó.
    { caso: 'una fecha propia no válida (el año 0)', cambios: { fechaPropia: { ...estadoFechaVacio(), precision: 'anio', anio: '0' } }, campo: 'fechaPropia' },
    {
      caso: 'una fecha de la obra nueva no válida (un intervalo al revés)',
      cambios: { fechaObra: { ...estadoFechaVacio(), precision: 'intervalo', anio: '1900', anioFin: '1800' } },
      campo: 'fechaObra',
    },
    { caso: 'un enlace javascript: en la obra nueva', cambios: { urlObra: 'javascript:alert(1)' }, campo: 'urlObra' },
    { caso: 'una edición nueva sin título, traductor ni editorial', cambios: { edicion: 'nueva' }, campo: 'edicionNueva' },
    {
      caso: 'un enlace javascript: en la edición nueva',
      cambios: {
        edicion: 'nueva',
        edicionNueva: { ...formularioVacio().edicionNueva, editorial: 'Editorial Ficticia de los Errores', anio: '1950', url: 'javascript:alert(1)' },
      },
      campo: 'urlEdicion',
    },
    { caso: '«Verificada» sin «Cotejada con»', cambios: { estado: 'verificada', fechaVerificacion: '2026-12-01' }, campo: 'cotejadaCon' },
    // Si además falta un dato, manda el error que impide guardar: no se dice que solo falten datos ni se aconseja el
    // borrador, que también se rechazaría. Lo que falta sale al corregir ese error y volver a pulsar «Guardar».
    { caso: 'un enlace javascript: y, además, sin localización', cambios: { url: 'javascript:alert(1)', localizacion: '' }, campo: 'url' },
  ]
  for (const { caso, cambios, campo } of QUE_IMPIDE) {
    it(`con ${caso}, es un error que impide guardar: no es FaltanParaDocumentada, y como borrador tampoco se guarda`, async () => {
      const repo = await abrir()
      for (const modo of ['documentada', 'borrador'] as const) {
        const err = await rechazo(repo, escrito(cambios), modo)
        expect(err, modo).toBeInstanceOf(ErrorValidacion)
        expect(err, modo).not.toBeInstanceOf(FaltanParaDocumentada)
        expect((err as ErrorValidacion).problemas.map((p) => p.campo), modo).toEqual([campo])
      }
      // No quedó nada guardado.
      expect(repo.estado.definiciones.size).toBe(0)
    })
  }

  it('con «Hay varios documentos con ese título», es un error que impide guardar: no es FaltanParaDocumentada, y como borrador tampoco se guarda', async () => {
    const repo = await abrir()
    // Dos obras distintas con el mismo título («Ninguno: es otro documento»), cada una con su autor (todo ficticio).
    for (const autor of ['Autor Ficticio Uno', 'Autor Ficticio Dos']) {
      expect(await rechazo(repo, escrito({ termino: 'término auxiliar ficticio', autor, obraElegida: 'nueva' }), 'borrador')).toBeNull()
    }
    expect([...repo.estado.obras.values()].filter((o) => o.titulo === escrito().obra)).toHaveLength(2)
    for (const modo of ['documentada', 'borrador'] as const) {
      const err = await rechazo(repo, escrito(), modo)
      expect(err, modo).toBeInstanceOf(ErrorValidacion)
      expect(err, modo).not.toBeInstanceOf(FaltanParaDocumentada)
      expect((err as ErrorValidacion).problemas, modo).toEqual([{ campo: 'obra', mensaje: 'Hay varios documentos con ese título: elige cuál es.' }])
    }
    // Solo están las dos del término auxiliar.
    expect(repo.estado.definiciones.size).toBe(2)
  })
})
