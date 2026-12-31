/**
 * «Añadir definición»: si se guarda, pero la respuesta se pierde (se corta la conexión justo después, como en iPhone
 * y iPad), al recargar y volver a guardar lo recuperado no se repite nada: ni la definición, ni la obra, su autor ni
 * la edición nuevas; y lo que se corrigió en ellas después también se guarda. El formulario les da su identificador
 * al abrirse y lo anota con lo escrito; al recuperarlo, solo conserva los que ya se usaron al guardar (así, otra
 * pestaña que recupere lo anotado antes de guardarse no sustituye lo de esta). Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { estadoVacio } from '../../src/datos/estado'
import { ErrorConexion, MENSAJE_CONEXION_PERDIDA, MENSAJE_YA_GUARDADO } from '../../src/datos/errores'
import { ErrorOperacion, guardarTerminoEn } from '../../src/datos/operaciones'
import { crearReloj } from '../../src/datos/reloj'
import type { Repositorio } from '../../src/datos/repositorio'
import { estadoFechaVacio } from '../../src/ui/componentes/campos'
import { aplicarFormulario, formularioRecuperado, formularioVacio, resolverObra, yaGuardado, type EstadoFormulario } from '../../src/ui/vistas/formulario'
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

/**
 * Lo que recupera el formulario tras recargar: lo anotado en el navegador (en JSON), leído como lo lee el formulario
 * con los datos que hay en `repo` (conserva los identificadores que ya se usaron al guardar).
 */
const recuperado = (s: EstadoFormulario, repo: Repositorio): EstadoFormulario => formularioRecuperado(comoJson(s), repo.estado)!
const comoJson = (x: unknown): unknown => JSON.parse(JSON.stringify(x))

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
    await guardarFormulario(tras, recuperado(s, tras))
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
    await guardarFormulario(tras, recuperado(s, tras))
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
    await guardarFormulario(tras, recuperado(s, tras))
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
    await guardarFormulario(tras, recuperado(s, tras))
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
    const def = await guardarFormulario(tras, { ...recuperado(s, tras), obra: 'Tratado Inventado Corregido' })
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
    const def = await guardarFormulario(tras, { ...recuperado(s, tras), obra: 'Tratado Inventado Existente' })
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
    const error = await guardarFormulario(tras, recuperado(s, tras)).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ErrorOperacion)
    expect((error as Error).message).toBe(
      'Esta definición ya se había guardado, pero después se mandó a la papelera, así que no se ha vuelto a guardar. Si la quieres, restáurala desde la papelera y vuelve a pulsar «Guardar».',
    )
    expect(cuantas(tras).definiciones).toBe(0)
    expect(tras.estado.definiciones.get(s.ids.definicion)?.borradoEn).not.toBeNull()
    // Restaurada, se guarda sobre ella.
    await tras.restaurar('definiciones', s.ids.definicion)
    await guardarFormulario(tras, recuperado(s, tras))
    expect(cuantas(tras)).toEqual(UNA_DE_CADA)
  })

  it('borrada definitivamente (al vaciar la papelera): se guarda como una nueva, con otro identificador', async () => {
    const { s, tras } = await guardadaSinSaberlo('sin-repetir-vaciada')
    await tras.mandarAPapelera('definiciones', s.ids.definicion)
    await tras.vaciarPapelera()
    expect(tras.estado.marcas.has(s.ids.definicion)).toBe(true)
    const def = await guardarFormulario(tras, recuperado(s, tras))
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
    expect(yaGuardado(repo.estado, recuperado(s, repo), null)?.id).toBe(def.id)
    expect(yaGuardado(repo.estado, { ...recuperado(s, repo), localizacion: 'cap. 9' }, null)).toBeNull()
    expect(yaGuardado(repo.estado, { ...recuperado(s, repo), edicionNueva: { ...s.edicionNueva, lugar: 'Lugar Ficticio' } }, null)).toBeNull()
    // Lo mismo, en «Editar definición» (con su identificador).
    expect(yaGuardado(repo.estado, recuperado(s, repo), def.id)?.id).toBe(def.id)
    await repo.mandarAPapelera('definiciones', def.id)
    expect(yaGuardado(repo.estado, recuperado(s, repo), null)).toBeNull()
  })
})

describe('formularioRecuperado: los identificadores anotados solo se conservan si ya se usaron al guardar', () => {
  it('en dos pestañas: si una recupera lo que la otra aún no ha guardado, cada una guarda su definición (ninguna sustituye a la otra)', async () => {
    const repo = await abrir(nombreNuevo('dos-pestanas'))
    // La primera pestaña tiene esto escrito (y anotado); la segunda abre «Añadir» y lo recupera.
    const primera = escrito()
    const segunda = recuperado(primera, repo)
    expect(segunda.cita).toBe(CITA)
    // En la segunda se cambia por otra definición (con otra obra) y se guarda; después, la primera guarda la suya.
    const otra = { ...segunda, termino: 'otro término ficticio', obra: 'Otro Tratado Inventado', edicion: '', cita: 'Otra cita inventada.' }
    await guardarFormulario(repo, otra)
    await guardarFormulario(repo, primera)
    const citas = [...repo.estado.definiciones.values()].map((d) => d.cita).sort()
    expect(citas).toEqual([CITA, 'Otra cita inventada.'].sort())
    expect(cuantas(repo)).toEqual(UNA_DE_CADA)
    // No comparten nada de lo nuevo: cada una lo guardó con sus identificadores.
    for (const k of ['definicion', 'obra', 'edicion', 'autor', 'promulgador'] as const) expect(segunda.ids[k]).not.toBe(primera.ids[k])
    expect(repo.estado.definiciones.get(otra.ids.definicion)?.cita).toBe('Otra cita inventada.')
  })

  it('cada uno por separado: el que ya se usó, aunque esté en la papelera o se borrara definitivamente, se conserva; el que no, cambia', async () => {
    const repo = await abrir(nombreNuevo('ids-recuperados'))
    const existente = await guardarFormulario(repo, { ...escrito(), obra: 'Tratado Inventado Existente', cita: 'Otra cita inventada.', edicion: '' })
    // Se guarda con una obra que ya existía (y sin edición): solo se usa el identificador de la definición.
    const s = { ...escrito(), obra: 'Tratado Inventado Existente', edicion: '' }
    await guardarFormulario(repo, s)
    const r = recuperado(s, repo)
    expect(r.ids.definicion).toBe(s.ids.definicion)
    expect(r.ids.obra).not.toBe(s.ids.obra)
    expect(r.ids.edicion).not.toBe(s.ids.edicion)
    expect(r.ids.autor).not.toBe(s.ids.autor)
    expect(repo.estado.definiciones.get(s.ids.definicion)?.obraId).toBe(existente.obraId)
    await repo.mandarAPapelera('definiciones', s.ids.definicion)
    expect(recuperado(s, repo).ids.definicion).toBe(s.ids.definicion)
    await repo.vaciarPapelera()
    expect(recuperado(s, repo).ids.definicion).toBe(s.ids.definicion)
  })

  it('lo anotado por una versión anterior (sin identificadores) o con identificadores que no sirven recibe otros', async () => {
    const repo = await abrir(nombreNuevo('ids-que-no-sirven'))
    const s = escrito()
    await guardarFormulario(repo, s)
    const { ids: _sinIds, ...anterior } = comoJson(s) as EstadoFormulario
    const sinIds = formularioRecuperado(anterior, repo.estado)!
    expect(sinIds.cita).toBe(CITA)
    for (const k of ['definicion', 'obra', 'edicion', 'autor', 'promulgador'] as const) expect(sinIds.ids[k]).toMatch(/^[0-9a-f-]{36}$/)
    expect(sinIds.ids.definicion).not.toBe(s.ids.definicion)
    const danados = formularioRecuperado({ ...(comoJson(s) as object), ids: { definicion: '../otra', obra: 7 } }, repo.estado)!
    expect(danados.ids.definicion).not.toBe('../otra')
    expect(danados.ids.edicion).not.toBe(s.ids.edicion)
    expect(formularioRecuperado({ ...(comoJson(s) as object), v: 2 }, repo.estado)).toBeNull()
    expect(formularioRecuperado('roto', repo.estado)).toBeNull()
  })
})

describe('lo nuevo que ya se guardó sigue siendo lo nuevo de este formulario: lo corregido después también se guarda', () => {
  /** Se guarda, se corta la conexión justo después y, antes de «Recargar», se corrige algo en el formulario. */
  async function corregidoTrasElCorte(base: string, s: EstadoFormulario, corregir: (s: EstadoFormulario) => void) {
    const nombre = nombreNuevo(base)
    const repo = await abrir(nombre)
    guardarYQuedarseSinConexion(conexion(nombre))
    await expect(guardarFormulario(repo, s)).rejects.toThrow(MENSAJE_CONEXION_PERDIDA)
    corregir(s)
    const tras = await recargar(repo, nombre)
    return { tras, r: recuperado(s, tras) }
  }

  it('el autor (con una errata) y el tipo de documento de la obra nueva: no se da por guardado y, al guardar, la obra los tiene', async () => {
    const s = { ...escrito(), autor: 'Autor Fictico Sin Repetir' }
    const { tras, r } = await corregidoTrasElCorte('corregido-autor-y-tipo', s, (x) => {
      x.autor = 'Autor Ficticio Sin Repetir'
      x.tipoDocumento = 'Encíclica'
    })
    const obra = () => tras.estado.obras.get(s.ids.obra)!
    const autor = () => tras.estado.autores.get(obra().autorId!)!
    // Lo guardado es lo de antes de corregir; lo recuperado no está guardado tal cual.
    expect([autor().nombre, obra().tipoDocumento]).toEqual(['Autor Fictico Sin Repetir', 'Tratado'])
    for (const k of ['definicion', 'obra', 'edicion', 'autor'] as const) expect(r.ids[k]).toBe(s.ids[k])
    expect(yaGuardado(tras.estado, r, null)).toBeNull()
    await guardarFormulario(tras, r)
    expect([autor().nombre, obra().tipoDocumento]).toEqual(['Autor Ficticio Sin Repetir', 'Encíclica'])
    // Se corrige el mismo autor: no queda otro con la errata.
    expect(obra().autorId).toBe(s.ids.autor)
    expect([...tras.estado.autores.values()].map((a) => a.nombre)).toEqual(['Autor Ficticio Sin Repetir'])
    expect(cuantas(tras)).toEqual(UNA_DE_CADA)
    expect(yaGuardado(tras.estado, recuperado(r, tras), null)?.id).toBe(s.ids.definicion)
  })

  it('cualquier otro dato de la obra nueva, la clase y los tipos de su autor, o quien la promulgó: ninguno se da por guardado sin estarlo', async () => {
    const correcciones: [string, (x: EstadoFormulario) => void][] = [
      ['la fecha', (x) => (x.fechaObra = { ...estadoFechaVacio(), precision: 'anio', anio: '1901' })],
      ['la nota de la fecha', (x) => (x.notaFechaObra = 'según una datación ficticia')],
      ['el idioma', (x) => (x.idiomaObra = 'latín')],
      ['el enlace', (x) => (x.urlObra = 'https://ejemplo.invalid/corregido')],
      ['quien la promulgó', (x) => (x.promulgadoPor = 'Promulgador Ficticio Corregido')],
      ['la clase del autor', (x) => (x.autorClase = 'organizacion')],
      ['los tipos del autor', (x) => (x.autorTipos = ['Teólogo/a'])],
    ]
    for (const [que, corregir] of correcciones) {
      const s = { ...escrito(), promulgadoPor: 'Promulgador Fictico' }
      const { tras, r } = await corregidoTrasElCorte('corregido-otro-dato', s, corregir)
      expect(yaGuardado(tras.estado, r, null), que).toBeNull()
    }
    // Todo junto: se guarda en la misma obra, el mismo autor y el mismo promulgador.
    const s = { ...escrito(), promulgadoPor: 'Promulgador Fictico' }
    const { tras, r } = await corregidoTrasElCorte('corregido-todo', s, (x) => correcciones.forEach(([, corregir]) => corregir(x)))
    await guardarFormulario(tras, r)
    expect(tras.estado.obras.get(s.ids.obra)).toMatchObject({
      fecha: { precision: 'anio', anio: 1901 },
      notaFecha: 'según una datación ficticia',
      idiomaOriginal: 'latín',
      url: 'https://ejemplo.invalid/corregido',
      autorId: s.ids.autor,
      promulgadoPorId: s.ids.promulgador,
    })
    expect(tras.estado.autores.get(s.ids.autor)).toMatchObject({ clase: 'organizacion', tipos: ['Teólogo/a'] })
    expect(tras.estado.autores.get(s.ids.promulgador)?.nombre).toBe('Promulgador Ficticio Corregido')
    expect(tras.estado.autores.size).toBe(2)
    expect(cuantas(tras)).toEqual(UNA_DE_CADA)
  })

  it('sin recargar: si se corrige la obra nueva después de guardarla sin enterarse, al volver a guardar se corrige', async () => {
    const nombre = nombreNuevo('corregido-sin-recargar')
    const repo = await abrir(nombre)
    const s = escrito()
    cortarTrasGuardar(conexion(nombre), 3)
    await expect(guardarFormulario(repo, s)).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()
    s.tipoDocumento = 'Encíclica'
    // El primer intento solo pone al día la pestaña (ver MENSAJE_YA_GUARDADO); el siguiente guarda.
    await expect(guardarFormulario(repo, s)).rejects.toThrow(MENSAJE_YA_GUARDADO)
    await guardarFormulario(repo, s)
    expect(repo.estado.obras.get(s.ids.obra)?.tipoDocumento).toBe('Encíclica')
    expect(cuantas(repo)).toEqual(UNA_DE_CADA)
  })

  it('si entretanto se registró otra obra con el mismo título, no se toma esa sin más: se pregunta', async () => {
    const s = escrito()
    const { tras, r } = await corregidoTrasElCorte('otra-con-el-mismo-titulo', s, () => {})
    // En otra pestaña, otra definición con otra obra del mismo título («Es otro documento con el mismo título»).
    const otra = await guardarFormulario(tras, { ...escrito(), obraElegida: 'nueva', autor: 'Otro Autor Ficticio', cita: 'Otra cita inventada.', edicion: '' })
    expect(otra.obraId).not.toBe(s.ids.obra)
    // La de este formulario no sale entre las registradas: es «Ninguno: es otro documento».
    expect(resolverObra(tras.estado, r)).toEqual({ tipo: 'varias', obras: [tras.estado.obras.get(otra.obraId!)] })
    expect(yaGuardado(tras.estado, r, null)).toBeNull()
    await expect(guardarFormulario(tras, r)).rejects.toThrow('Hay varios documentos con ese título')
    // Con «Ninguno: es otro documento», sigue en la suya; con la otra, pasa a esa.
    expect(resolverObra(tras.estado, { ...r, obraElegida: 'nueva' })).toEqual({ tipo: 'nueva', hayParecidas: true })
    expect(yaGuardado(tras.estado, { ...r, obraElegida: 'nueva' }, null)?.id).toBe(s.ids.definicion)
    const def = await guardarFormulario(tras, { ...r, obraElegida: otra.obraId!, edicion: '' })
    expect(def.obraId).toBe(otra.obraId)
  })

  it('si la obra nueva no se llegó a guardar con este formulario, la registrada con ese título es la que se usa', async () => {
    const repo = await abrir(nombreNuevo('obra-de-otro'))
    const otra = await guardarFormulario(repo, { ...escrito(), cita: 'Otra cita inventada.', edicion: '' })
    const s = recuperado({ ...escrito(), tipoDocumento: 'Encíclica', edicion: '' }, repo)
    const def = await guardarFormulario(repo, s)
    expect(def.obraId).toBe(otra.obraId)
    expect(repo.estado.obras.get(otra.obraId!)?.tipoDocumento).toBe('Tratado')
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
