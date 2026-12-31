/**
 * Ayudas para las pruebas que abren el repositorio sobre una base de datos (la falsa, en memoria, de
 * fake-indexeddb). Todos los datos son ficticios. Cada archivo que las use debe llamar a
 * `afterEach(limpiarTrasPrueba)`.
 */
import Dexie from 'dexie'
import { expect, vi } from 'vitest'
import { leerCopia, leerCopiaObjeto, type Copia } from '../../src/datos/formato2'
import { guardarAutorEn, guardarDefinicionEn, guardarObraEn, guardarTerminoEn } from '../../src/datos/guardar-en'
import type { CopiaLeida } from '../../src/datos/importacion'
import { Repositorio } from '../../src/datos/repositorio'
import type { Definicion, Termino } from '../../src/dominio/tipos'
import { copiaCuatroFuentes } from '../e2e/sinteticos'
import { definicionVacia, obraFicticia } from './ayudas'

/** La conexión de Dexie abierta con ese nombre (la que usa el repositorio de la prueba). */
export const conexion = (nombre: string) => (Dexie as unknown as { connections: Dexie[] }).connections.find((d) => d.name === nombre)!

let contador = 0
/** Un nombre de base de datos aún sin usar. */
export const nombreNuevo = (base: string) => `prueba-${base}-${Date.now()}-${contador++}`

const abiertos: { cerrar(): void }[] = []

/** Anota algo que hay que cerrar al terminar la prueba (lo cierra `limpiarTrasPrueba`). */
export function anotarAbierto<T extends { cerrar(): void }>(x: T): T {
  abiertos.push(x)
  return x
}

/** Para `afterEach`: deshace los cambios hechos con `vi` y cierra lo que se abrió en la prueba. */
export function limpiarTrasPrueba(): void {
  vi.restoreAllMocks()
  vi.useRealTimers()
  for (const r of abiertos.splice(0)) r.cerrar()
}

export const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))
export const DIA = 24 * 60 * 60 * 1000

export async function abrir(nombre = nombreNuevo('repo')): Promise<Repositorio> {
  return anotarAbierto(await Repositorio.abrir(nombre))
}

/** Un término con una definición documentada, todo ficticio. */
export async function conDatos(repo: Repositorio, nombre = 'término de prueba'): Promise<{ termino: Termino; definicion: Definicion }> {
  const { resultado } = await repo.modificar((e) => {
    const terminoId = guardarTerminoEn(e, null, { nombre, variantes: [] })
    const autorId = guardarAutorEn(e, null, { nombre: `Autor Ficticio de ${nombre}`, clase: 'persona', tipos: [], notaFechas: '' })
    const obraId = guardarObraEn(e, null, obraFicticia(autorId, { titulo: `Tratado Inventado de ${nombre}` }))
    const def = { ...definicionVacia(terminoId), obraId, cita: `Cita inventada sobre ${nombre}.`, localizacion: 'cap. 1', fechaConsulta: '2026-01-01' }
    return { terminoId, definicionId: guardarDefinicionEn(e, null, def) }
  })
  return { termino: repo.estado.terminos.get(resultado.terminoId)!, definicion: repo.estado.definiciones.get(resultado.definicionId)! }
}

/** Lo que lee la app del texto o del objeto de una copia que tiene que ser buena. */
export async function leida(copia: string | Copia): Promise<CopiaLeida> {
  const lectura = await (typeof copia === 'string' ? leerCopia(copia) : leerCopiaObjeto(copia))
  if (!lectura.ok) throw new Error(lectura.error)
  return lectura
}

/** Importa las cuatro fuentes ficticias de «palabra ficticia» (ver copiaCuatroFuentes, en tests/e2e/sinteticos.ts). */
export async function cargarCuatroFuentes(repo: Repositorio): Promise<void> {
  await repo.importar(await leida(copiaCuatroFuentes()), 'fusionar', 'cuatro-fuentes.json')
}

/** Una copia hecha en otro «dispositivo» (otra base de datos), ya leída. */
export async function copiaDeOtro(nombreTermino: string): Promise<CopiaLeida> {
  const otro = await abrir()
  await conDatos(otro, nombreTermino)
  return leida(await otro.exportar())
}

/** Error como el de Safari en iPhone y iPad al volver del segundo plano. */
export const corte = () => Object.assign(new Error('Connection to Indexed Database server lost. Refresh the page to try again'), { name: 'UnknownError' })
export const sinEspacio = () => new DOMException('Sin espacio', 'QuotaExceededError')

/** El navegador cierra la conexión a la fuerza (p. ej., al borrar los datos del sitio): evento «close». */
export const cierreForzado = (nombre: string) =>
  (conexion(nombre).backendDB() as unknown as { onclose: (ev: Event) => void }).onclose(new Event('close'))

export function borrarBase(nombre: string): Promise<void> {
  return new Promise<void>((resolver, rechazar) => {
    const req = indexedDB.deleteDatabase(nombre)
    req.onsuccess = () => resolver()
    req.onerror = () => rechazar(req.error)
  })
}

/** Las escrituras en la base principal fallan con `error` (las lecturas, no). */
export function escriturasFallan(nombre: string, error: () => unknown) {
  const bd = conexion(nombre)
  const original = bd.transaction.bind(bd) as (...a: unknown[]) => unknown
  return vi.spyOn(bd, 'transaction').mockImplementation(((modo: unknown, ...resto: unknown[]) =>
    modo === 'rw' ? Promise.reject(error()) : original(modo, ...resto)) as never)
}

/** `transaction` de esa conexión: las primeras `cortes` veces guarda de verdad y después «se corta la conexión». */
export function cortarTrasGuardar(bd: Dexie, cortes: number) {
  const original = bd.transaction.bind(bd) as (...a: unknown[]) => unknown
  let quedan = cortes
  return vi.spyOn(bd, 'transaction').mockImplementation(((...args: unknown[]) =>
    Promise.resolve(original(...args)).then((r) => {
      if (quedan-- > 0) throw corte()
      return r
    })) as never)
}

/**
 * La primera escritura ('rw') de esa conexión se guarda de verdad, pero «se corta la conexión» justo después y ya
 * no vuelve hasta recargar: las escrituras siguientes (los reintentos) fallan sin llegar a la base.
 */
export function guardarYQuedarseSinConexion(bd: Dexie) {
  const original = bd.transaction.bind(bd) as (...a: unknown[]) => unknown
  let primera = true
  return vi.spyOn(bd, 'transaction').mockImplementation(((modo: unknown, ...resto: unknown[]) => {
    if (modo !== 'rw') return original(modo, ...resto)
    if (!primera) return Promise.reject(corte())
    primera = false
    return Promise.resolve(original(modo, ...resto)).then(() => {
      throw corte()
    })
  }) as never)
}

/**
 * La primera escritura ('rw') de esa conexión se guarda de verdad, pero «se corta la conexión» justo después
 * (como en iPhone al volver del segundo plano). Antes del reintento pasa `mientras` (p. ej., en otra pestaña).
 * Los reintentos van normales.
 */
export function cortarTrasGuardarYMientras(bd: Dexie, mientras: () => Promise<unknown>) {
  const original = bd.transaction.bind(bd) as (...a: unknown[]) => unknown
  let armado = true
  return vi.spyOn(bd, 'transaction').mockImplementation(((...args: unknown[]) => {
    const p = original(...args)
    if (!armado || args[0] !== 'rw') return p
    armado = false
    return Promise.resolve(p).then(async () => {
      await mientras()
      throw corte()
    })
  }) as never)
}

/**
 * Como cortarTrasGuardarYMientras, pero además, cuando el reintento ya ha visto que estaba guardado, las `lecturas`
 * lecturas siguientes (las de volver a leer todo) fallan con `error`. Las demás van normales.
 */
export function cortarTrasGuardarYMientrasSinReleer(bd: Dexie, mientras: () => Promise<unknown>, error: () => unknown, lecturas = 1) {
  const original = bd.transaction.bind(bd) as (...a: unknown[]) => unknown
  let escrituras = 0
  let lecturasQueFallan = 0
  return vi.spyOn(bd, 'transaction').mockImplementation(((...args: unknown[]) => {
    if (args[0] !== 'rw') {
      if (lecturasQueFallan === 0) return original(...args)
      lecturasQueFallan--
      return Promise.reject(error())
    }
    const p = original(...args)
    escrituras++
    if (escrituras === 2) lecturasQueFallan = lecturas
    if (escrituras !== 1) return p
    return Promise.resolve(p).then(async () => {
      await mientras()
      throw corte()
    })
  }) as never)
}

/** Tres importaciones con «Reemplazar»: la instantánea más antigua es la única con los datos del principio. */
export async function tresImportaciones(nombre: string) {
  const repo = await abrir(nombre)
  await repo.guardar('terminos', null, { nombre: 'término original ficticio', variantes: [] })
  for (const n of ['uno', 'dos', 'tres']) await repo.importar(await copiaDeOtro(`término ${n} ficticio`), 'reemplazar', `${n}.json`)
  const lista = await repo.instantaneas()
  expect(lista.map((i) => i.detalle)).toEqual([
    'Antes de importar «tres.json» (Reemplazar)',
    'Antes de importar «dos.json» (Reemplazar)',
    'Antes de importar «uno.json» (Reemplazar)',
  ])
  return { repo, lista, masAntigua: lista[2]! }
}

/** Los nombres de los términos que tiene en memoria la pestaña (el repositorio), en orden. */
export const nombres = (repo: Repositorio) => [...repo.estado.terminos.values()].map((t) => t.nombre).sort()
