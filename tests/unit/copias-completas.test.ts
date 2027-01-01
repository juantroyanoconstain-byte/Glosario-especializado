/**
 * La «última copia» solo se anota si el archivo lleva todos los cambios, y el recordatorio de copia no depende
 * del reloj del dispositivo (que puede ir adelantado y corregirse después). Todos los datos son ficticios.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorCopiaIncompleta } from '../../src/datos/errores'
import { SIETE_DIAS, tocaRecordarCopia } from '../../src/datos/recordatorio'
import { AJUSTE, type Repositorio } from '../../src/datos/repositorio'
import { abrir, conDatos, conexion, DIA, esperar, limpiarTrasPrueba, nombreNuevo } from './ayudas-repositorio'

afterEach(limpiarTrasPrueba)

/** ¿Saldría ahora el recordatorio de copia, con los datos de esta pestaña? */
const recordar = (repo: Repositorio, ahora: number) =>
  tocaRecordarCopia({
    ultimaCopia: repo.ajuste<number>(AJUSTE.ultimaCopia) ?? null,
    ultimoCambio: repo.ajuste<number>(AJUSTE.ultimoCambio) ?? null,
    ultimoCambioCopiado: repo.ajuste<number>(AJUSTE.ultimoCambioCopiado) ?? null,
    primerCambio: repo.ajuste<number>(AJUSTE.primerCambio) ?? null,
    pospuestoHasta: null,
    ahora,
  })

describe('la «última copia» solo se anota si el archivo lleva todos los cambios', () => {
  it('una copia hecha mientras se guarda un cambio no se anota: ese cambio se sigue recordando', async () => {
    const nombre = nombreNuevo('copia-en-curso')
    const repo = await abrir(nombre)
    await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    // Dispositivo lento: la escritura siguiente tarda 50 ms en la base de datos.
    const bd = conexion(nombre)
    const original = bd.transaction.bind(bd) as (...a: unknown[]) => unknown
    vi.spyOn(bd, 'transaction').mockImplementationOnce((async (...args: unknown[]) => {
      await esperar(50)
      return original(...args)
    }) as never)
    const pendiente = repo.guardar('terminos', null, { nombre: 'término nuevo ficticio', variantes: [] })
    await esperar(10)
    // Mientras, se pulsa «Descargar copia» (lo mismo que hace descargarCopia()).
    const ahora = new Date()
    const marca = repo.ultimoCambio
    const exportada = repo.exportar(ahora)
    const [, anotada] = await Promise.allSettled([pendiente, repo.anotarCopia(ahora.getTime(), marca)])
    expect((await exportada).datos.terminos).toEqual([expect.objectContaining({ nombre: 'término ficticio' })])
    expect(anotada.status).toBe('rejected')
    expect((anotada as PromiseRejectedResult).reason).toBeInstanceOf(ErrorCopiaIncompleta)
    expect(repo.ajuste(AJUSTE.ultimaCopia)).toBeUndefined()
    expect(recordar(repo, ahora.getTime() + SIETE_DIAS + 1)).toBe(true)
  })

  it('dos pestañas: la copia de la que aún no había releído lo de la otra no se anota', async () => {
    const nombre = nombreNuevo('copia-dos-pestanas')
    const a = await abrir(nombre)
    const b = await abrir(nombre)
    await a.guardar('terminos', null, { nombre: 'término de la pestaña A', variantes: [] })
    // El aviso de A llega a B y B empieza a releer; justo entonces se pulsa «Descargar copia» en B.
    const relectura = b.recargar('otra-pestana')
    const ahora = new Date()
    const marca = b.ultimoCambio
    const exportada = b.exportar(ahora)
    await expect(b.anotarCopia(ahora.getTime(), marca)).rejects.toBeInstanceOf(ErrorCopiaIncompleta)
    await relectura
    expect((await exportada).datos.terminos).toEqual([])
    expect(b.ajuste(AJUSTE.ultimaCopia)).toBeUndefined()
    expect(recordar(b, ahora.getTime() + SIETE_DIAS + 1)).toBe(true)
  })

  it('si no cambió nada mientras tanto, se anota con el último cambio que lleva', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const ahora = Date.now()
    const marca = repo.ultimoCambio
    await repo.exportar(new Date(ahora))
    await repo.anotarCopia(ahora, marca)
    expect(repo.ajuste(AJUSTE.ultimaCopia)).toBe(ahora)
    expect(repo.ajuste(AJUSTE.ultimoCambioCopiado)).toBe(repo.ajuste(AJUSTE.ultimoCambio))
    expect(recordar(repo, ahora + 30 * DIA)).toBe(false)
    await repo.guardar('terminos', null, { nombre: 'término posterior a la copia', variantes: [] })
    expect(recordar(repo, ahora + 30 * DIA)).toBe(true)
  })

  it('dos copias seguidas de los mismos datos (dos toques rápidos): se anotan las dos', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const t = Date.now()
    const primera = { marca: repo.ultimoCambio, copia: repo.exportar(new Date(t)) }
    const anotarPrimera = repo.anotarCopia(t, primera.marca)
    // La segunda se hace antes de que termine de anotarse la primera.
    const segunda = { marca: repo.ultimoCambio, copia: repo.exportar(new Date(t + 1)) }
    const anotarSegunda = repo.anotarCopia(t + 1, segunda.marca)
    await anotarPrimera
    await anotarSegunda
    expect((await segunda.copia).datos).toEqual((await primera.copia).datos)
    expect(repo.ajuste(AJUSTE.ultimaCopia)).toBe(t + 1)
    expect(recordar(repo, t + 30 * DIA)).toBe(false)
  })

  it('si otra pestaña anota su copia entre medias (sin cambiar los datos), esta también se anota', async () => {
    const nombre = nombreNuevo('copia-otra-anota')
    const a = await abrir(nombre)
    await conDatos(a)
    const b = await abrir(nombre)
    const t = Date.now()
    const marca = a.ultimoCambio
    await a.exportar(new Date(t))
    await b.anotarCopia(t + 1, b.ultimoCambio)
    await a.anotarCopia(t + 2, marca)
    expect(a.ajuste(AJUSTE.ultimaCopia)).toBe(t + 2)
    expect(recordar(a, t + 30 * DIA)).toBe(false)
  })

  it('si otra pestaña cambió los datos y esta aún no lo sabe, no se anota: ese cambio no va en la copia', async () => {
    const nombre = nombreNuevo('copia-otra-cambia')
    const a = await abrir(nombre)
    await conDatos(a)
    const b = await abrir(nombre)
    const marca = a.ultimoCambio
    const copia = await a.exportar()
    await b.guardar('terminos', null, { nombre: 'término de la otra pestaña', variantes: [] })
    await expect(a.anotarCopia(Date.now(), marca)).rejects.toBeInstanceOf(ErrorCopiaIncompleta)
    expect(a.ajuste(AJUSTE.ultimaCopia)).toBeUndefined()
    expect(copia.datos.terminos).toHaveLength(1)
    expect(recordar(a, Date.now() + SIETE_DIAS + 1)).toBe(true)
  })
})

describe('el recordatorio de copia no depende del reloj del dispositivo', () => {
  it('copia hecha con el reloj una hora adelantado: lo cambiado después se sigue recordando', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const real = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(real + 60 * 60 * 1000) // reloj 1 h adelantado al copiar
    await repo.anotarCopia(Date.now(), repo.ultimoCambio)
    vi.restoreAllMocks() // el reloj se corrige
    await repo.guardar('terminos', null, { nombre: 'término escrito después de la copia', variantes: [] })
    expect(recordar(repo, real + 5 * 60 * 1000)).toBe(true) // con la copia «en el futuro», se recuerda
    expect(recordar(repo, real + 8 * DIA)).toBe(true) // y pasada esa hora, también (antes ya no salía nunca)
  })

  it('copia hecha con el reloj dos días adelantado y un cambio con la hora ya corregida: diez días después se recuerda', async () => {
    const T0 = Date.UTC(2026, 5, 1, 12)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(T0 + 2 * DIA)
    const repo = await abrir()
    await repo.guardar('terminos', null, { nombre: 'término ficticio', variantes: [] })
    await repo.anotarCopia(Date.now(), repo.ultimoCambio)
    vi.setSystemTime(T0 + 60 * 60 * 1000)
    await repo.guardar('terminos', null, { nombre: 'término posterior a la copia', variantes: [] })
    expect(recordar(repo, T0 + 10 * DIA)).toBe(true)
  })

  it('sin cambios después de la copia, no se recuerda aunque su fecha haya quedado «en el futuro»', async () => {
    const repo = await abrir()
    await conDatos(repo)
    const real = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(real + 2 * DIA)
    await repo.anotarCopia(Date.now(), repo.ultimoCambio)
    vi.restoreAllMocks()
    expect(recordar(repo, real + 60 * 1000)).toBe(false)
    expect(recordar(repo, real + 30 * DIA)).toBe(false)
  })
})
