/**
 * Un cambio que sí se guardó, aunque la pestaña no recibiera la respuesta (la conexión se cortó justo después),
 * se reconoce como guardado: también si mientras tanto otra pestaña guardó lo suyo. No se repite, no se dice
 * «no se guardó nada» y no se borra la instantánea de antes (que es la que permite deshacer). Si la conexión no
 * volvió reintentando, al guardar otra cosa se dice que lo anterior sí se guardó (no se culpa a otra pestaña).
 * Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { crearBaseDatos, VERSIONES_BD, type VersionBD } from '../../src/datos/bd'
import { ErrorConexion, MENSAJE_CAMBIO_AJENO, MENSAJE_CONEXION_PERDIDA, MENSAJE_YA_GUARDADO, REINTENTOS } from '../../src/datos/errores'
import { AlmacenInstantaneas, nombreBaseInstantaneas } from '../../src/datos/instantaneas'
import { guardarDefinicionEn, type EntradaDefinicion } from '../../src/datos/operaciones'
import { AJUSTE, type Incidencia, type Repositorio, type UltimaImportacion } from '../../src/datos/repositorio'
import { definicionVacia } from './ayudas'
import {
  abrir,
  anotarAbierto,
  conDatos,
  conexion,
  copiaDeOtro,
  cortarTrasGuardar,
  cortarTrasGuardarYMientras,
  cortarTrasGuardarYMientrasSinReleer,
  corte,
  escriturasFallan,
  limpiarTrasPrueba,
  nombreNuevo,
  nombres,
  sinEspacio,
} from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

/** Una versión más nueva (ficticia, solo para las pruebas) de la estructura de los datos. */
const CON_V2: VersionBD[] = [...VERSIONES_BD, { numero: 2, tablas: { ...VERSIONES_BD[0]!.tablas, terminos: 'id, nombre' } }]

/** La definición que se añade con el formulario (todo ficticio). */
const nuevaDefinicion = (terminoId: string, obraId: string): EntradaDefinicion => ({
  ...definicionVacia(terminoId),
  obraId,
  cita: 'Cita inventada que se guarda una sola vez.',
  localizacion: 'cap. 2',
  fechaConsulta: '2026-01-01',
})

const cuantasCon = (repo: Repositorio, cita: string) => [...repo.estado.definiciones.values()].filter((d) => d.cita === cita).length

/**
 * En la otra pestaña (B), que no sabe lo que guardó A (A no llegó a avisar): su primer intento se rechaza y
 * relee; la persona vuelve a guardar.
 */
async function guardaAlgoEn(b: Repositorio, nombre = 'término de la otra pestaña ficticio') {
  const entrada = { nombre, variantes: [] }
  await expect(b.guardar('terminos', null, entrada)).rejects.toThrow(MENSAJE_CAMBIO_AJENO)
  await b.guardar('terminos', null, entrada)
}

/** Las instantáneas que se guarden a partir de ahora (sus identificadores). */
function anotarInstantaneas(): string[] {
  const ids: string[] = []
  const original = AlmacenInstantaneas.prototype.guardar
  vi.spyOn(AlmacenInstantaneas.prototype, 'guardar').mockImplementation(async function (this: AlmacenInstantaneas, ...args) {
    const nueva = await original.apply(this, args)
    ids.push(nueva.id)
    return nueva
  })
  return ids
}

describe('corte justo después de guardar y otra pestaña guarda antes del reintento', () => {
  it('importar con «Reemplazar»: queda hecha, con su instantánea, y se puede deshacer', async () => {
    const nombre = nombreNuevo('ya-importar')
    const a = await abrir(nombre)
    await conDatos(a, 'término original ficticio')
    const b = await abrir(nombre)
    const copia = await copiaDeOtro('término de la copia ficticio')

    cortarTrasGuardarYMientras(conexion(nombre), () => guardaAlgoEn(b))
    const informe = await a.importar(copia, 'reemplazar', 'copia.json')
    vi.restoreAllMocks()

    expect(informe.cambios).toBe(true)
    // Se ve lo importado y lo que guardó la otra pestaña.
    expect(nombres(a)).toEqual(['término de la copia ficticio', 'término de la otra pestaña ficticio'])
    const puntero = await a.ultimaImportacion()
    expect(puntero?.archivo).toBe('copia.json')
    expect((await a.instantaneas()).map((i) => i.detalle)).toEqual(['Antes de importar «copia.json» (Reemplazar)'])
    // «Deshacer la última importación» vuelve a lo de antes.
    await a.deshacerUltimaImportacion()
    expect(nombres(a)).toEqual(['término original ficticio'])
  })

  it('restaurar una instantánea: queda hecha y la de «antes de restaurar» (con el trabajo reciente) sigue', async () => {
    const nombre = nombreNuevo('ya-restaurar')
    const a = await abrir(nombre)
    await conDatos(a, 'término original ficticio')
    await a.importar(await copiaDeOtro('término importado ficticio'), 'reemplazar', 'uno.json')
    // Trabajo nuevo, que no está en ninguna instantánea ni copia:
    await a.guardar('terminos', null, { nombre: 'término de trabajo reciente ficticio', variantes: [] })
    const [antesDeImportar] = await a.instantaneas()
    const b = await abrir(nombre)

    cortarTrasGuardarYMientras(conexion(nombre), () => guardaAlgoEn(b))
    const informe = await a.restaurarInstantanea(antesDeImportar!.id)
    vi.restoreAllMocks()

    expect(informe.cambios).toBe(true)
    expect(nombres(a)).toEqual(['término de la otra pestaña ficticio', 'término original ficticio'])
    const lista = await a.instantaneas()
    expect(lista.map((i) => i.detalle)).toEqual(['Antes de restaurar una instantánea', 'Antes de importar «uno.json» (Reemplazar)'])
    await a.restaurarInstantanea(lista[0]!.id)
    expect(nombres(a)).toContain('término de trabajo reciente ficticio')
  })

  it('añadir una definición: no se dice «no se guardó nada» y no queda repetida', async () => {
    const nombre = nombreNuevo('ya-definicion')
    const a = await abrir(nombre)
    const { termino, definicion } = await conDatos(a, 'término ficticio')
    const b = await abrir(nombre)
    const entrada = nuevaDefinicion(termino.id, definicion.obraId!)

    cortarTrasGuardarYMientras(conexion(nombre), () => guardaAlgoEn(b))
    await a.modificar((e, reloj) => guardarDefinicionEn(e, null, entrada, reloj))
    vi.restoreAllMocks()

    expect(cuantasCon(a, entrada.cita)).toBe(1)
    // Y se ve lo de la otra pestaña (se leyó todo después).
    expect(nombres(a)).toEqual(['término de la otra pestaña ficticio', 'término ficticio'])
    // La revisión de esta pestaña es la de la base: lo siguiente se guarda sin conflicto.
    await a.guardar('terminos', null, { nombre: 'término posterior ficticio', variantes: [] })
    expect(nombres(a)).toContain('término posterior ficticio')
  })

  it('si la otra pestaña solo anotó una copia (sin cambiar los datos), la importación queda hecha y se puede deshacer', async () => {
    const nombre = nombreNuevo('ya-solo-copia')
    const a = await abrir(nombre)
    await conDatos(a, 'término original ficticio')
    const b = await abrir(nombre)
    const copia = await copiaDeOtro('término de la copia ficticio')

    cortarTrasGuardarYMientras(conexion(nombre), async () => {
      await b.recargar('otra-pestana')
      await b.anotarCopia(Date.now(), b.ultimoCambio)
    })
    await a.importar(copia, 'reemplazar', 'copia.json')
    vi.restoreAllMocks()

    expect(nombres(a)).toEqual(['término de la copia ficticio'])
    expect((await a.ultimaImportacion())?.archivo).toBe('copia.json')
  })

  it('aunque después la otra pestaña guarde muchas veces, la instantánea de una importación hecha no se borra', async () => {
    const nombre = nombreNuevo('ya-muchas')
    const a = await abrir(nombre)
    await conDatos(a, 'término original ficticio')
    const b = await abrir(nombre)
    const copia = await copiaDeOtro('término de la copia ficticio')

    cortarTrasGuardarYMientras(conexion(nombre), async () => {
      await guardaAlgoEn(b)
      // Más guardados de los que se recuerdan (la operación de A ya no está entre las últimas).
      for (let i = 0; i < 25; i++) await b.guardar('terminos', null, { nombre: `término ficticio n.º ${i}`, variantes: [] })
    })
    // Consta como hecha (su instantánea está entre las hechas): se da por buena.
    await a.importar(copia, 'reemplazar', 'copia.json')
    vi.restoreAllMocks()

    expect(nombres(a)).toContain('término de la copia ficticio')
    expect((await a.ultimaImportacion())?.archivo).toBe('copia.json')
    await a.deshacerUltimaImportacion()
    expect(nombres(a)).toEqual(['término original ficticio'])
  })
})

describe('corte justo después de guardar, otra pestaña guarda antes del reintento y después no se puede volver a leer todo', () => {
  /** Un error al leer que la app no conoce (ni falta de espacio ni conexión perdida). */
  const errorDeLectura = () => Object.assign(new Error('Fallo de lectura ficticio'), { name: 'AbortError' })

  it('añadir una definición: queda guardada una vez y no se dice que no se guardó', async () => {
    const nombre = nombreNuevo('ya-sin-releer-definicion')
    const a = await abrir(nombre)
    const { termino, definicion } = await conDatos(a, 'término ficticio')
    const b = await abrir(nombre)
    const entrada = nuevaDefinicion(termino.id, definicion.obraId!)

    cortarTrasGuardarYMientrasSinReleer(conexion(nombre), () => guardaAlgoEn(b), errorDeLectura)
    // Antes fallaba con «No se pudo guardar: Fallo de lectura ficticio», aunque sí se había guardado.
    await a.modificar((e, reloj) => guardarDefinicionEn(e, null, entrada, reloj))
    vi.restoreAllMocks()

    expect(cuantasCon(a, entrada.cita)).toBe(1)
    expect(cuantasCon(await abrir(nombre), entrada.cita)).toBe(1)
  })

  it('importar con «Reemplazar»: queda hecha, se ve lo importado y se puede deshacer, también al reabrir', async () => {
    const nombre = nombreNuevo('ya-sin-releer-importar')
    const a = await abrir(nombre)
    await conDatos(a, 'término original ficticio')
    const b = await abrir(nombre)
    const copia = await copiaDeOtro('término de la copia ficticio')

    cortarTrasGuardarYMientrasSinReleer(conexion(nombre), () => guardaAlgoEn(b), errorDeLectura)
    // Antes: «No se importó nada. No se pudo guardar: …», se seguía viendo lo de antes y se descartaba la instantánea.
    const informe = await a.importar(copia, 'reemplazar', 'copia.json')
    vi.restoreAllMocks()

    expect(informe.cambios).toBe(true)
    // Se ve lo importado (lo de la otra pestaña llega con su aviso, o al guardar otra cosa).
    expect(nombres(a)).toContain('término de la copia ficticio')
    expect(nombres(a)).not.toContain('término original ficticio')
    expect((await a.ultimaImportacion())?.archivo).toBe('copia.json')
    expect((await a.instantaneas()).map((i) => i.detalle)).toEqual(['Antes de importar «copia.json» (Reemplazar)'])

    // Al reabrir: lo importado y lo de la otra pestaña; «Deshacer la última importación» vuelve a lo de antes.
    const tras = await abrir(nombre)
    expect(nombres(tras)).toEqual(['término de la copia ficticio', 'término de la otra pestaña ficticio'])
    await tras.deshacerUltimaImportacion()
    expect(nombres(tras)).toEqual(['término original ficticio'])
  })

  it('si al volver a leer se pierde la conexión, la importación también queda hecha (con su instantánea) y se pide recargar', async () => {
    const nombre = nombreNuevo('ya-sin-releer-conexion')
    const a = await abrir(nombre)
    await conDatos(a, 'término original ficticio')
    const b = await abrir(nombre)
    const copia = await copiaDeOtro('término de la copia ficticio')
    const incidencias: (Incidencia | null)[] = []
    a.suscribirIncidencias((i) => incidencias.push(i))

    // La lectura falla en el primer intento y en todos los reintentos.
    cortarTrasGuardarYMientrasSinReleer(conexion(nombre), () => guardaAlgoEn(b), corte, 1 + REINTENTOS)
    await a.importar(copia, 'reemplazar', 'copia.json')
    vi.restoreAllMocks()

    expect(incidencias).toContain('conexion-perdida')
    expect((await a.ultimaImportacion())?.archivo).toBe('copia.json')
    const tras = await abrir(nombre)
    expect(nombres(tras)).toEqual(['término de la copia ficticio', 'término de la otra pestaña ficticio'])
    await tras.deshacerUltimaImportacion()
    expect(nombres(tras)).toEqual(['término original ficticio'])
  })

  it('anotar la copia: queda anotada y no se dice que no se pudo', async () => {
    const nombre = nombreNuevo('ya-sin-releer-copia')
    const a = await abrir(nombre)
    await conDatos(a, 'término ficticio')
    const b = await abrir(nombre)
    const cuando = Date.now()

    cortarTrasGuardarYMientrasSinReleer(conexion(nombre), () => guardaAlgoEn(b), errorDeLectura)
    await a.anotarCopia(cuando, a.ultimoCambio)
    vi.restoreAllMocks()

    expect(a.ajuste<number>(AJUSTE.ultimaCopia)).toBe(cuando)
    expect((await abrir(nombre)).ajuste<number>(AJUSTE.ultimaCopia)).toBe(cuando)
  })
})

describe('la instantánea de una operación que no se hizo se borra en el acto', () => {
  it('importar sin espacio: la nueva no se queda ocupando sitio (pendiente) justo cuando no lo hay', async () => {
    const nombre = nombreNuevo('nada-sin-espacio')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término original ficticio')
    const ids = anotarInstantaneas()
    escriturasFallan(nombre, sinEspacio)
    await expect(repo.importar(await copiaDeOtro('término de la copia ficticio'), 'reemplazar', 'x.json')).rejects.toThrow(
      /No queda espacio/,
    )
    vi.restoreAllMocks()
    expect(ids).toHaveLength(1)
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(nombre)))
    expect(await almacen.existe(ids[0]!)).toBe(false)
    expect(nombres(repo)).toEqual(['término original ficticio'])
  })

  it('otra pestaña guarda mientras se hace la instantánea: no se importa nada y la instantánea se borra', async () => {
    const nombre = nombreNuevo('nada-otra-pestana')
    const a = await abrir(nombre)
    await conDatos(a, 'término original ficticio')
    const b = await abrir(nombre)
    const ids: string[] = []
    const original = AlmacenInstantaneas.prototype.guardar
    vi.spyOn(AlmacenInstantaneas.prototype, 'guardar').mockImplementation(async function (this: AlmacenInstantaneas, ...args) {
      const nueva = await original.apply(this, args)
      ids.push(nueva.id)
      await b.guardar('terminos', null, { nombre: 'término de la otra pestaña ficticio', variantes: [] })
      return nueva
    })
    await expect(a.importar(await copiaDeOtro('término de la copia ficticio'), 'reemplazar', 'x.json')).rejects.toThrow(
      MENSAJE_CAMBIO_AJENO,
    )
    vi.restoreAllMocks()
    expect(nombres(a)).toEqual(['término de la otra pestaña ficticio', 'término original ficticio'])
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(nombre)))
    expect(await almacen.existe(ids[0]!)).toBe(false)
    expect(await a.ultimaImportacion()).toBeNull()
  })

  it('si se perdió la conexión, no se sabe si se hizo: la instantánea se deja (pendiente)', async () => {
    const nombre = nombreNuevo('duda-conexion')
    const repo = await abrir(nombre)
    await conDatos(repo, 'término original ficticio')
    const ids = anotarInstantaneas()
    escriturasFallan(nombre, corte)
    await expect(repo.importar(await copiaDeOtro('término de la copia ficticio'), 'reemplazar', 'x.json')).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()
    const almacen = anotarAbierto(new AlmacenInstantaneas(nombreBaseInstantaneas(nombre)))
    expect(await almacen.existe(ids[0]!)).toBe(true)
    expect(await repo.instantaneas()).toEqual([]) // pendiente: ni cuenta ni se ve
  })
})

describe('la conexión no volvió reintentando, pero lo guardado sí se guardó', () => {
  it('al volver a guardar sin recargar, se dice que lo anterior sí se guardó (no hay otra pestaña)', async () => {
    const nombre = nombreNuevo('ya-sin-recargar')
    const a = await abrir(nombre)
    const { termino, definicion } = await conDatos(a, 'término ficticio')
    const entrada = nuevaDefinicion(termino.id, definicion.obraId!)

    // Se guarda, pero la respuesta se pierde y los reintentos tampoco la reciben: «Recargar».
    cortarTrasGuardar(conexion(nombre), 3)
    await expect(a.modificar((e, reloj) => guardarDefinicionEn(e, null, entrada, reloj))).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()
    expect(cuantasCon(a, entrada.cita)).toBe(0) // en memoria aún no está

    // La conexión vuelve y se pulsa otra vez «Guardar».
    await expect(a.modificar((e, reloj) => guardarDefinicionEn(e, null, entrada, reloj))).rejects.toThrow(MENSAJE_YA_GUARDADO)
    expect(cuantasCon(a, entrada.cita)).toBe(1) // ya se ve la que se guardó
  })

  it('si al volver a guardar falla la lectura de después, se dice que no se guardó (es verdad) y la duda sigue', async () => {
    const nombre = nombreNuevo('ya-sin-recargar-sin-leer')
    const a = await abrir(nombre)
    const { termino, definicion } = await conDatos(a, 'término ficticio')
    const entrada = nuevaDefinicion(termino.id, definicion.obraId!)
    cortarTrasGuardar(conexion(nombre), 3)
    await expect(a.modificar((e, reloj) => guardarDefinicionEn(e, null, entrada, reloj))).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()

    // Se pulsa otra vez «Guardar»: la base cambió (lo de antes sí se guardó), y al leerla falla la lectura.
    const bd = conexion(nombre)
    const original = bd.transaction.bind(bd) as (...a: unknown[]) => unknown
    vi.spyOn(bd, 'transaction').mockImplementation(((...args: unknown[]) =>
      args[0] === 'r' ? Promise.reject(new Error('Fallo de lectura ficticio')) : original(...args)) as never)
    // Este intento no se guardó: decirlo es verdad.
    await expect(a.modificar((e, reloj) => guardarDefinicionEn(e, null, entrada, reloj))).rejects.toThrow(
      'No se pudo guardar: Fallo de lectura ficticio',
    )
    vi.restoreAllMocks()

    // Con la lectura ya bien, se dice que lo de antes sí se había guardado: la duda no se perdió.
    await expect(a.modificar((e, reloj) => guardarDefinicionEn(e, null, entrada, reloj))).rejects.toThrow(MENSAJE_YA_GUARDADO)
    expect(cuantasCon(a, entrada.cita)).toBe(1)
  })

  it('si ya se había vuelto a leer todo, el siguiente conflicto sí es de otra pestaña (y se dice así)', async () => {
    const nombre = nombreNuevo('ya-releido')
    const a = await abrir(nombre)
    const { termino, definicion } = await conDatos(a, 'término ficticio')
    const b = await abrir(nombre)
    const entrada = nuevaDefinicion(termino.id, definicion.obraId!)

    cortarTrasGuardar(conexion(nombre), 3)
    await expect(a.modificar((e, reloj) => guardarDefinicionEn(e, null, entrada, reloj))).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()
    await a.recargar() // p. ej., por un aviso de otra pestaña: ya se ve lo que se guardó
    expect(cuantasCon(a, entrada.cita)).toBe(1)
    await b.recargar()
    await b.guardar('terminos', null, { nombre: 'término de la otra pestaña ficticio', variantes: [] })

    await expect(a.guardar('terminos', null, { nombre: 'otro término ficticio', variantes: [] })).rejects.toThrow(MENSAJE_CAMBIO_AJENO)
  })

  it('si lo anterior no llegó a guardarse y otra pestaña sí guardó, se dice que cambió en otra pestaña', async () => {
    const nombre = nombreNuevo('nada-y-otra')
    const a = await abrir(nombre)
    const { termino, definicion } = await conDatos(a, 'término ficticio')
    const b = await abrir(nombre)
    const entrada = nuevaDefinicion(termino.id, definicion.obraId!)

    escriturasFallan(nombre, corte) // no llega a guardarse
    await expect(a.modificar((e, reloj) => guardarDefinicionEn(e, null, entrada, reloj))).rejects.toThrow(/Recargar/)
    vi.restoreAllMocks()
    await b.guardar('terminos', null, { nombre: 'término de la otra pestaña ficticio', variantes: [] })

    await expect(a.modificar((e, reloj) => guardarDefinicionEn(e, null, entrada, reloj))).rejects.toThrow(MENSAJE_CAMBIO_AJENO)
    expect(cuantasCon(a, entrada.cita)).toBe(0)
    await a.modificar((e, reloj) => guardarDefinicionEn(e, null, entrada, reloj))
    expect(cuantasCon(a, entrada.cita)).toBe(1)
  })

  it('tras releer, el puntero de la importación apunta a su instantánea y lo de la otra pestaña cuenta como posterior', async () => {
    const nombre = nombreNuevo('ya-puntero')
    const a = await abrir(nombre)
    await conDatos(a, 'término original ficticio')
    const b = await abrir(nombre)
    cortarTrasGuardarYMientras(conexion(nombre), () => guardaAlgoEn(b))
    await a.importar(await copiaDeOtro('término de la copia ficticio'), 'fusionar', 'f.json')
    vi.restoreAllMocks()
    const puntero = a.ajuste<UltimaImportacion>(AJUSTE.ultimaImportacion)!
    expect(a.ajuste<string[]>(AJUSTE.instantaneasHechas)).toContain(puntero.instantanea)
    // La otra pestaña guardó después de importar: deshacer también lo quitaría, así que se avisa («Ojo»).
    expect(a.cambiosDespuesDe(puntero)).toBe(true)
  })
})

describe('corte justo después de guardar y, mientras, otra pestaña abre una versión más nueva de la app', () => {
  it('sí se guardó: el error no es el de «La app se actualizó…» (da a entender que no), sino el de la conexión perdida', async () => {
    const nombre = nombreNuevo('ya-y-version-nueva')
    const repo = await abrir(nombre)
    // La otra pestaña abre la versión nueva justo después de que se guarde y antes de reintentar.
    const nueva = crearBaseDatos(nombre, CON_V2)
    anotarAbierto({ cerrar: () => nueva.close() })
    cortarTrasGuardarYMientras(conexion(nombre), () => nueva.open())
    const error = await repo.guardar('terminos', null, { nombre: 'término que sí se guardó ficticio', variantes: [] }).then(
      () => null,
      (e: unknown) => e,
    )
    expect(repo.incidencia).toBe('version-nueva')
    // Ya está en la base (en la versión 2)…
    const terminos = (await nueva.table('terminos').toArray()) as { nombre: string }[]
    expect(terminos.map((t) => t.nombre)).toEqual(['término que sí se guardó ficticio'])
    // …así que no se sabe si se guardó (la conexión se perdió justo entonces), y eso es lo que se dice.
    expect(error).toBeInstanceOf(ErrorConexion)
    expect((error as Error).message).toBe(MENSAJE_CONEXION_PERDIDA)
  })
})
