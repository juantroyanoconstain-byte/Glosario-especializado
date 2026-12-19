/**
 * «Añadir definición»: si se guarda, pero la respuesta se pierde (se corta la conexión justo después, como en iPhone
 * y iPad), al recargar y volver a guardar lo recuperado no se repite nada: ni la definición, ni la obra ni la
 * edición nuevas. El formulario les da su identificador al abrirse y lo anota con lo escrito. Todos los datos son
 * ficticios.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { estadoVacio } from '../../src/datos/estado'
import { ErrorConexion, MENSAJE_CONEXION_PERDIDA, MENSAJE_YA_GUARDADO } from '../../src/datos/errores'
import { ErrorOperacion, guardarTerminoEn } from '../../src/datos/operaciones'
import { crearReloj } from '../../src/datos/reloj'
import type { Repositorio } from '../../src/datos/repositorio'
import { aplicarFormulario, formularioVacio, yaGuardado, type EstadoFormulario } from '../../src/ui/vistas/formulario'
import { abrir, conexion, cortarTrasGuardar, guardarYQuedarseSinConexion, limpiarTrasPrueba, nombreNuevo } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

const CITA = 'Cita inventada que no debe repetirse.'
const OBRA = 'Tratado Inventado Sin Repetir'
const EDITORIAL = 'Editorial Inventada Sin Repetir'

/** Lo escrito en «Añadir definición»: término, obra nueva con su autor y edición nueva (todo ficticio). */
function escrito(): EstadoFormulario {
  return {
    ...formularioVacio(),
    termino: 'término ficticio sin repetir',
    obra: OBRA,
    autor: 'Autor Ficticio Sin Repetir',
    tipoDocumento: 'Tratado',
    edicion: 'nueva',
    edicionNueva: { titulo: '', traductor: 'Traductor Ficticio', editorial: EDITORIAL, lugar: '', anio: '1950', detalles: '', url: '' },
    cita: CITA,
    localizacion: 'cap. 1',
  }
}

/** Lo que recupera el formulario tras recargar: lo anotado en el navegador (en JSON), con sus identificadores. */
const recuperado = (s: EstadoFormulario): EstadoFormulario => JSON.parse(JSON.stringify(s)) as EstadoFormulario

const guardarFormulario = (repo: Repositorio, s: EstadoFormulario) => repo.modificar((e, reloj) => aplicarFormulario(e, reloj, s, null, 'borrador'))

/** Cuántas hay (sin contar la papelera) de cada cosa que crea el formulario. */
function cuantas(repo: Repositorio) {
  const e = repo.estado
  const vivas = <T extends { borradoEn: number | null }>(m: Map<string, T>) => [...m.values()].filter((r) => r.borradoEn === null)
  return {
    definiciones: vivas(e.definiciones).filter((d) => d.cita === CITA).length,
    obras: vivas(e.obras).filter((o) => o.titulo === OBRA).length,
    ediciones: vivas(e.ediciones).filter((x) => x.editorial === EDITORIAL).length,
  }
}
const UNA_DE_CADA = { definiciones: 1, obras: 1, ediciones: 1 }

/** «Recargar»: la app se abre de nuevo (ya con conexión). */
async function recargar(repo: Repositorio, nombre: string): Promise<Repositorio> {
  vi.restoreAllMocks()
  repo.cerrar()
  return abrir(nombre)
}

describe('guardar → se corta la conexión justo después → «Recargar» → guardar otra vez: no se repite nada', () => {
  it('con un corte en cada intento (todos llegan a la base)', async () => {
    const nombre = nombreNuevo('sin-repetir')
    const repo = await abrir(nombre)
    const s = escrito()
    cortarTrasGuardar(conexion(nombre), 3)
    await expect(guardarFormulario(repo, s)).rejects.toThrow(MENSAJE_CONEXION_PERDIDA)
    const tras = await recargar(repo, nombre)
    expect(cuantas(tras)).toEqual(UNA_DE_CADA) // sí se había guardado
    await guardarFormulario(tras, recuperado(s))
    expect(cuantas(tras)).toEqual(UNA_DE_CADA)
    expect(tras.estado.definiciones.get(s.ids.definicion)?.cita).toBe(CITA)
  })

  it('si la conexión no vuelve hasta recargar (los reintentos no llegan a la base)', async () => {
    const nombre = nombreNuevo('sin-repetir-sin-conexion')
    const repo = await abrir(nombre)
    const s = escrito()
    guardarYQuedarseSinConexion(conexion(nombre))
    const error = await guardarFormulario(repo, s).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ErrorConexion)
    expect(repo.incidencia).toBe('conexion-perdida')
    const tras = await recargar(repo, nombre)
    expect(cuantas(tras)).toEqual(UNA_DE_CADA)
    await guardarFormulario(tras, recuperado(s))
    expect(cuantas(tras)).toEqual(UNA_DE_CADA)
  })

  it('tampoco con «otra obra» del mismo título elegida a propósito', async () => {
    const nombre = nombreNuevo('sin-repetir-otra-obra')
    const repo = await abrir(nombre)
    // Ya hay una obra con ese título; en el formulario se elige que es otra («nueva»).
    await guardarFormulario(repo, { ...escrito(), cita: 'Otra cita inventada.', edicion: '' })
    const s: EstadoFormulario = { ...escrito(), obraElegida: 'nueva' }
    guardarYQuedarseSinConexion(conexion(nombre))
    await expect(guardarFormulario(repo, s)).rejects.toThrow(MENSAJE_CONEXION_PERDIDA)
    const tras = await recargar(repo, nombre)
    expect(cuantas(tras)).toEqual({ ...UNA_DE_CADA, obras: 2 })
    await guardarFormulario(tras, recuperado(s))
    expect(cuantas(tras)).toEqual({ ...UNA_DE_CADA, obras: 2 })
  })

  it('sin recargar: si la conexión vuelve, se dice que ya se había guardado y al volver a guardar no se repite', async () => {
    const nombre = nombreNuevo('sin-repetir-sin-recargar')
    const repo = await abrir(nombre)
    const s = escrito()
    cortarTrasGuardar(conexion(nombre), 3)
    await expect(guardarFormulario(repo, s)).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()
    await expect(guardarFormulario(repo, s)).rejects.toThrow(MENSAJE_YA_GUARDADO)
    await guardarFormulario(repo, s)
    expect(cuantas(repo)).toEqual(UNA_DE_CADA)
  })

  it('si después se siguió escribiendo, al guardar se cambia esa misma definición', async () => {
    const nombre = nombreNuevo('sin-repetir-cambiada')
    const repo = await abrir(nombre)
    const s = escrito()
    guardarYQuedarseSinConexion(conexion(nombre))
    await expect(guardarFormulario(repo, s)).rejects.toThrow(MENSAJE_CONEXION_PERDIDA)
    s.localizacion = 'cap. 2'
    s.edicionNueva.anio = '1951'
    const tras = await recargar(repo, nombre)
    await guardarFormulario(tras, recuperado(s))
    expect(cuantas(tras)).toEqual(UNA_DE_CADA)
    expect(tras.estado.definiciones.get(s.ids.definicion)?.localizacion).toBe('cap. 2')
    expect(tras.estado.ediciones.get(s.ids.edicion)?.anio).toBe('1951')
  })

  it('si se corrige el título de la obra nueva, se corrige esa misma obra (no se crea otra)', async () => {
    const nombre = nombreNuevo('sin-repetir-titulo')
    const repo = await abrir(nombre)
    const s = escrito()
    guardarYQuedarseSinConexion(conexion(nombre))
    await expect(guardarFormulario(repo, s)).rejects.toThrow(MENSAJE_CONEXION_PERDIDA)
    const tras = await recargar(repo, nombre)
    const def = await guardarFormulario(tras, { ...recuperado(s), obra: 'Tratado Inventado Corregido' })
    expect(def.obraId).toBe(s.ids.obra)
    expect([...tras.estado.obras.values()].map((o) => o.titulo)).toEqual(['Tratado Inventado Corregido'])
    expect(cuantas(tras)).toEqual({ ...UNA_DE_CADA, obras: 0 })
  })

  it('si lo recuperado se pasa a una obra que ya existía, la edición nueva es otra (la anterior sigue con su obra)', async () => {
    const nombre = nombreNuevo('sin-repetir-otra-edicion')
    const repo = await abrir(nombre)
    const existente = await guardarFormulario(repo, { ...escrito(), obra: 'Tratado Inventado Existente', cita: 'Otra cita inventada.', edicion: '' })
    const s = escrito()
    guardarYQuedarseSinConexion(conexion(nombre))
    await expect(guardarFormulario(repo, s)).rejects.toThrow(MENSAJE_CONEXION_PERDIDA)
    const tras = await recargar(repo, nombre)
    const def = await guardarFormulario(tras, { ...recuperado(s), obra: 'Tratado Inventado Existente' })
    expect(def.id).toBe(s.ids.definicion)
    expect(def.obraId).toBe(existente.obraId)
    expect(def.edicionId).not.toBe(s.ids.edicion)
    expect(tras.estado.ediciones.get(def.edicionId!)?.obraId).toBe(existente.obraId)
    expect(tras.estado.ediciones.get(s.ids.edicion)?.obraId).toBe(s.ids.obra)
  })
})

describe('si mientras tanto la definición se mandó a la papelera o se borró definitivamente', () => {
  async function guardadaSinSaberlo(base: string) {
    const nombre = nombreNuevo(base)
    const repo = await abrir(nombre)
    const s = escrito()
    guardarYQuedarseSinConexion(conexion(nombre))
    await expect(guardarFormulario(repo, s)).rejects.toThrow(MENSAJE_CONEXION_PERDIDA)
    return { s, tras: await recargar(repo, nombre) }
  }

  it('en la papelera: no se resucita ni se repite, y se explica qué hacer', async () => {
    const { s, tras } = await guardadaSinSaberlo('sin-repetir-papelera')
    await tras.mandarAPapelera('definiciones', s.ids.definicion)
    const error = await guardarFormulario(tras, recuperado(s)).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ErrorOperacion)
    expect((error as Error).message).toBe(
      'Esta definición ya se había guardado, pero después se mandó a la papelera, así que no se ha vuelto a guardar. Si la quieres, restáurala desde la papelera y vuelve a pulsar «Guardar».',
    )
    expect(cuantas(tras).definiciones).toBe(0)
    expect(tras.estado.definiciones.get(s.ids.definicion)?.borradoEn).not.toBeNull()
    // Restaurada, se guarda sobre ella.
    await tras.restaurar('definiciones', s.ids.definicion)
    await guardarFormulario(tras, recuperado(s))
    expect(cuantas(tras)).toEqual(UNA_DE_CADA)
  })

  it('borrada definitivamente (al vaciar la papelera): se guarda como una nueva, con otro identificador', async () => {
    const { s, tras } = await guardadaSinSaberlo('sin-repetir-vaciada')
    await tras.mandarAPapelera('definiciones', s.ids.definicion)
    await tras.vaciarPapelera()
    expect(tras.estado.marcas.has(s.ids.definicion)).toBe(true)
    const def = await guardarFormulario(tras, recuperado(s))
    expect(def.id).not.toBe(s.ids.definicion)
    expect(cuantas(tras)).toEqual(UNA_DE_CADA)
    expect(tras.estado.marcas.has(s.ids.definicion)).toBe(true)
    expect(tras.estado.definiciones.has(s.ids.definicion)).toBe(false)
  })
})

describe('yaGuardado: lo recuperado que ya está guardado tal cual sobra', () => {
  it('lo reconoce; si algo cambiaría, o si está en la papelera, no', async () => {
    const repo = await abrir(nombreNuevo('ya-guardado'))
    const s = escrito()
    expect(yaGuardado(repo.estado, s, null)).toBeNull() // aún no se guardó
    const def = await guardarFormulario(repo, s)
    expect(yaGuardado(repo.estado, recuperado(s), null)?.id).toBe(def.id)
    expect(yaGuardado(repo.estado, { ...recuperado(s), localizacion: 'cap. 9' }, null)).toBeNull()
    expect(yaGuardado(repo.estado, { ...recuperado(s), edicionNueva: { ...s.edicionNueva, lugar: 'Lugar Ficticio' } }, null)).toBeNull()
    // Lo mismo, en «Editar definición» (con su identificador).
    expect(yaGuardado(repo.estado, recuperado(s), def.id)?.id).toBe(def.id)
    await repo.mandarAPapelera('definiciones', def.id)
    expect(yaGuardado(repo.estado, recuperado(s), null)).toBeNull()
  })
})

describe('operaciones: crear con un identificador dado de antemano', () => {
  it('la primera vez lo crea con ese identificador; las siguientes cambian ese mismo', () => {
    const e = estadoVacio()
    const reloj = crearReloj()
    const t = guardarTerminoEn(e, { nuevo: 'termino-ficticio-dado' }, { nombre: 'término ficticio', variantes: [] }, reloj)
    expect(t.id).toBe('termino-ficticio-dado')
    guardarTerminoEn(e, { nuevo: 'termino-ficticio-dado' }, { nombre: 'término ficticio', variantes: ['variante ficticia'] }, reloj)
    expect([...e.terminos.values()]).toHaveLength(1)
    expect(e.terminos.get('termino-ficticio-dado')?.variantes).toEqual(['variante ficticia'])
  })

  it('en la papelera no se toca (no se resucita); borrado definitivamente, se crea con otro', () => {
    const e = estadoVacio()
    const reloj = crearReloj()
    const t = guardarTerminoEn(e, { nuevo: 'termino-ficticio-dado' }, { nombre: 'término ficticio', variantes: [] }, reloj)
    e.terminos.set(t.id, { ...t, borradoEn: reloj() })
    expect(() => guardarTerminoEn(e, { nuevo: t.id }, { nombre: 'término ficticio', variantes: [] }, reloj)).toThrow(
      'El término nuevo ya se había guardado, pero después se mandó a la papelera, así que no se ha vuelto a guardar. Si lo quieres, restáuralo desde la papelera y vuelve a pulsar «Guardar».',
    )
    e.terminos.delete(t.id)
    e.marcas.set(t.id, { id: t.id, tabla: 'terminos', borradoEn: reloj(), actualizadoEn: reloj() })
    const otro = guardarTerminoEn(e, { nuevo: t.id }, { nombre: 'término ficticio', variantes: [] }, reloj)
    expect(otro.id).not.toBe(t.id)
    expect(e.marcas.has(t.id)).toBe(true)
  })
})
