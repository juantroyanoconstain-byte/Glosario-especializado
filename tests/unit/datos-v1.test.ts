/**
 * Lo que dejó la versión 1.0.0 (tests/datos/v1; ver su LEEME.md), abierto, importado y recuperado con el código de
 * ahora: no se pierde ni cambia nada. Es la red de las versiones nuevas: esos archivos no se regeneran nunca. Todos
 * los datos son ficticios.
 */
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { leerCopia, textoCopia, type Copia } from '../../src/datos/copias'
import { Repositorio } from '../../src/datos/repositorio'
import { leerBorradorLocal, llevarBorradorLocal, recuperarEdicion } from '../../src/ui/componentes/borrador-local'
import { formularioRecuperado, recuperarFormulario, resolverObra, type EstadoFormulario } from '../../src/ui/vistas/formulario'
import {
  ARCHIVOS_V1,
  basesV1,
  copiaV1,
  filasDe,
  formulariosV1,
  huellasV1,
  leerBases,
  sembrarBases,
  TABLAS_V1,
  textoCopiaV1,
  textoV1,
  type CopiaV1,
  type DatosV1,
  type FilaV1,
} from '../datos/v1/cargar'

const BASE = 'glosario-espiritual'
const HUELLAS = huellasV1()

let abiertos: Repositorio[] = []

/** Abre la app sobre su base de siempre (con su nombre de verdad: si cambiara, no encontraría los datos de nadie). */
async function abrirLaApp(): Promise<Repositorio> {
  const repo = await Repositorio.abrir()
  abiertos.push(repo)
  return repo
}

/** La app abierta en un navegador en el que estuvo la 1.0.0. */
async function abrirLoDeLaV1(): Promise<Repositorio> {
  await sembrarBases(basesV1())
  return abrirLaApp()
}

afterEach(async () => {
  vi.unstubAllGlobals()
  for (const r of abiertos) r.cerrar()
  abiertos = []
  for (const { name } of await indexedDB.databases()) if (name) await Dexie.delete(name)
})

/** El contenido de una copia sin lo que cambia en cada exportación (la fecha y la versión de la app). */
function contenidoDe(copia: Copia | CopiaV1) {
  const { exportedAt: _fecha, appVersion: _version, ...resto } = JSON.parse(JSON.stringify(copia)) as CopiaV1
  return resto
}

/** Los registros por su identificador, tabla a tabla (el orden de las listas no importa). */
const porId = (datos: Record<string, { id: string }[]>) =>
  Object.fromEntries(TABLAS_V1.map((t) => [t, Object.fromEntries((datos[t] ?? []).map((r) => [r.id, r]))]))

/** Un registro de la copia congelada. */
function deLaV1(datos: DatosV1, tabla: keyof DatosV1, id: string): FilaV1 {
  const r = datos[tabla].find((x) => x.id === id)
  if (!r) throw new Error(`No está en ${tabla}: ${id}`)
  return r
}

/** Qué filas cambian entre dos lecturas de las bases (sin los ajustes de la app ni las instantáneas). */
function filasCambiadas(antes: Record<string, unknown>, despues: Record<string, unknown>): string[] {
  return [...new Set([...Object.keys(antes), ...Object.keys(despues)])]
    .filter((sitio) => sitio.startsWith(`${BASE}/`) && !sitio.startsWith(`${BASE}/ajustes/`))
    .filter((sitio) => !isDeepStrictEqual(antes[sitio], despues[sitio]))
    .sort()
}

describe('La foto de la versión 1.0.0', () => {
  it('es la de siempre, letra por letra: esos archivos no se regeneran ni se retocan', () => {
    const huella = (texto: string) => createHash('sha256').update(texto).digest('hex')
    expect(Object.fromEntries(ARCHIVOS_V1.map((a) => [a, huella(textoV1(a))]))).toEqual({
      'base-1.0.0.json': '2b43dca03ad47b331a7dd6f1bf91bfccd41bd66d5555a1cb229f58452f5b5a1f',
      'copia-1.0.0.json': '66fa2fd39283cde1a70ed02c88a33750d619b35aafb4c1efb2a05180e8a1441c',
      'formularios-a-medias-1.0.0.json': 'ba96bd22fab24aa06df382054daf3b853f3a09bf8cb2c80f299ad18d3429fb1f',
      'huellas-1.0.0.json': 'ec4315556ec8424fde68624d51c16d4d9c519acd3e7c8cb643dd5c7dada81f87',
    })
  })

  it('la copia y la base llevan los mismos registros', () => {
    const filas = filasDe(basesV1())
    const deLaCopia = Object.fromEntries(TABLAS_V1.flatMap((t) => copiaV1().datos[t].map((r) => [`${BASE}/${t}/${r.id}`, r])))
    const deLaBase = Object.fromEntries(Object.entries(filas).filter(([sitio]) => TABLAS_V1.some((t) => sitio.startsWith(`${BASE}/${t}/`))))
    expect(deLaBase).toEqual(deLaCopia)
    expect(filas[`${BASE}/ajustes/listas`]).toEqual({ clave: 'listas', valor: copiaV1().listas })
  })

  it('tiene de todo: fechas de cada precisión, autores, ediciones, borradores, estados, acepciones y listas propias', () => {
    const { datos, listas } = copiaV1()
    const vivos = (t: keyof DatosV1) => datos[t].filter((r) => r.borradoEn === null)
    const fechas = vivos('obras').flatMap((o) => (o['fecha'] ? [o['fecha'] as Record<string, unknown>] : []))
    for (const precision of ['dia', 'mes', 'anio', 'intervalo', 'antes', 'despues', 'siglo', 'desconocida'])
      expect(fechas.some((f) => f['precision'] === precision), precision).toBe(true)
    const intervalos = fechas.filter((f) => f['precision'] === 'intervalo')
    expect(new Set(intervalos.map((f) => f['aprox'] === true))).toEqual(new Set([true, false]))
    expect(fechas.some((f) => typeof f['anio'] === 'number' && f['anio'] < 0), 'un año antes de Cristo').toBe(true)

    expect(new Set(vivos('autores').map((a) => a['clase']))).toEqual(new Set(['persona', 'organizacion']))
    expect(vivos('autores').some((a) => (a['tipos'] as string[]).length > 1)).toBe(true)
    expect(vivos('obras').some((o) => o['promulgadoPorId'] !== null && o['promulgadoPorId'] !== o['autorId'])).toBe(true)
    expect(vivos('terminos').some((t) => (t['variantes'] as string[]).length > 0)).toBe(true)
    expect(vivos('ediciones').length).toBeGreaterThan(1)

    const definiciones = vivos('definiciones')
    expect(new Set(definiciones.map((d) => d['estado']))).toEqual(new Set(['verificada', 'por-cotejar', 'sin-verificar']))
    expect(new Set(definiciones.map((d) => d['clase']))).toEqual(new Set(['formal', 'ensenanza', 'sin']))
    expect(definiciones.some((d) => d['obraId'] === null), 'un borrador sin obra').toBe(true)
    expect(definiciones.some((d) => d['obraId'] !== null && d['localizacion'] === ''), 'un borrador sin localización').toBe(true)
    expect(definiciones.some((d) => d['tomadaDe'] !== '')).toBe(true)
    expect(definiciones.some((d) => d['fecha'] !== null), 'una fecha propia').toBe(true)
    // Dos preferidas en el mismo término, cada una en su acepción.
    const preferidas = new Map<unknown, Set<unknown>>()
    for (const d of definiciones) if (d['preferida']) preferidas.set(d['terminoId'], (preferidas.get(d['terminoId']) ?? new Set()).add(d['acepcion']))
    expect([...preferidas.values()].some((acepciones) => acepciones.size === 2)).toBe(true)

    expect(listas?.tiposAutor).toEqual(expect.arrayContaining(['Personaje inventado', 'Predicadora ficticia']))
    expect(listas?.tiposDocumento).toContain('Crónica ficticia')
  })

  it('lleva las huellas que dice LEEME.md (i a x)', () => {
    const { datos } = copiaV1()
    const def = (id: string) => deLaV1(datos, 'definiciones', id)
    const vivasDe = (terminoId: string) => datos.definiciones.filter((d) => d['terminoId'] === terminoId && d.borradoEn === null)

    // i) Un término en la papelera con dos definiciones que se fueron con él y otra borrada antes a mano.
    const i = HUELLAS.i
    const terminoI = deLaV1(datos, 'terminos', i.termino)
    expect(terminoI.borradoEn).not.toBeNull()
    for (const id of i.definicionesArrastradas) expect(def(id)).toMatchObject({ terminoId: i.termino, borradoEn: terminoI.borradoEn })
    expect(def(i.definicionBorradaAManoAntes)['terminoId']).toBe(i.termino)
    expect(def(i.definicionBorradaAManoAntes).borradoEn).toBeLessThan(terminoI.borradoEn!)

    // ii) Un término que volvió al restaurar sola una de sus dos definiciones; la otra sigue en la papelera.
    const ii = HUELLAS.ii
    expect(deLaV1(datos, 'terminos', ii.termino).borradoEn).toBeNull()
    expect(def(ii.definicionRestaurada)).toMatchObject({ terminoId: ii.termino, borradoEn: null })
    expect(def(ii.definicionQueSigueEnLaPapelera)['terminoId']).toBe(ii.termino)
    expect(def(ii.definicionQueSigueEnLaPapelera).borradoEn).not.toBeNull()

    // iii) Marcas de lo borrado del todo y, después, cosas nuevas en la papelera.
    const iii = HUELLAS.iii
    const marcas = Object.entries(iii.borradosDelTodo).flatMap(([tabla, ids]) => ids.map((id) => ({ tabla, id })))
    expect(datos.marcas.map((m) => ({ tabla: m['tabla'], id: m.id })).sort((a, b) => (a.id < b.id ? -1 : 1))).toEqual(
      marcas.sort((a, b) => (a.id < b.id ? -1 : 1)),
    )
    const ultimaMarca = Math.max(...datos.marcas.map((m) => m.borradoEn!))
    const { definicionSuelta, obra, edicionDeEsaObra, definicionDeEsaObra } = iii.despues
    expect(vivasDe(iii.terminoQueSeQuedoSinDefiniciones)).toEqual([])
    expect(def(definicionSuelta).borradoEn).toBeGreaterThan(ultimaMarca)
    expect(def(definicionDeEsaObra)).toMatchObject({ obraId: obra, edicionId: edicionDeEsaObra })
    expect(def(definicionDeEsaObra).borradoEn).toBeGreaterThan(ultimaMarca)
    expect(deLaV1(datos, 'obras', obra).borradoEn).toBeGreaterThan(ultimaMarca)
    expect(deLaV1(datos, 'ediciones', edicionDeEsaObra)).toMatchObject({ obraId: obra, borradoEn: deLaV1(datos, 'obras', obra).borradoEn })

    // iv) Dos autores unidos y dos obras unidas con una definición de una de ellas en la papelera.
    const { autores, obras } = HUELLAS.iv
    expect(deLaV1(datos, 'autores', autores.seQueda).borradoEn).toBeNull()
    expect(deLaV1(datos, 'autores', autores.aLaPapelera).borradoEn).not.toBeNull()
    expect(deLaV1(datos, 'obras', obras.seQueda)).toMatchObject({ borradoEn: null, autorId: autores.seQueda })
    expect(deLaV1(datos, 'obras', obras.aLaPapelera).borradoEn).not.toBeNull()
    expect(def(obras.definicionEnLaPapeleraAlUnir)['obraId']).toBe(obras.seQueda)
    expect(def(obras.definicionEnLaPapeleraAlUnir).borradoEn).toBeLessThan(deLaV1(datos, 'obras', obras.aLaPapelera).borradoEn!)
    for (const id of obras.definicionesVivasQueCambiaronDeObra) expect(def(id)).toMatchObject({ obraId: obras.seQueda, borradoEn: null })
    expect(deLaV1(datos, 'ediciones', obras.edicionQueCambioDeObra)).toMatchObject({ obraId: obras.seQueda, borradoEn: null })

    // v) Una «verificada» que se corrigió después del día en que se cotejó.
    const v = def(HUELLAS.v.definicion)
    expect(v).toMatchObject({ estado: 'verificada', fechaVerificacion: HUELLAS.v.fechaVerificacion })
    expect(new Date(v.actualizadoEn).toISOString()).toBe(HUELLAS.v.editadaEl)
    expect(HUELLAS.v.editadaEl.slice(0, 10) > HUELLAS.v.fechaVerificacion).toBe(true)

    // vi) Registros «ejemplo-…», vivos y con contenido inventado.
    for (const t of ['terminos', 'autores', 'obras', 'ediciones', 'definiciones'] as const) {
      expect(datos[t].filter((r) => r.id.startsWith('ejemplo-')).map((r) => r.id).sort()).toEqual([...HUELLAS.vi[t]].sort())
      for (const id of HUELLAS.vi[t]) expect(deLaV1(datos, t, id).borradoEn).toBeNull()
    }

    // vii) Tres instantáneas, con su contenido (en el orden en que se hicieron).
    const [, otra] = basesV1()
    const filas = (nombre: string) => (otra?.almacenes.find((a) => a.nombre === nombre)?.filas ?? []).map((f) => f.valor as FilaV1)
    const hechas = filas('instantaneas').sort((a, b) => Number(a['creadaEn']) - Number(b['creadaEn']))
    expect(hechas.map((h) => ({ id: h.id, motivo: h['motivo'], detalle: h['detalle'] }))).toEqual(HUELLAS.vii.instantaneas)
    expect(filas('contenidos').map((c) => c.id).sort()).toEqual(HUELLAS.vii.instantaneas.map((h) => h.id).sort())

    // viii) Dos términos con el mismo nombre, unidos: cada uno tenía su preferida y queda una.
    const viii = HUELLAS.viii
    expect(deLaV1(datos, 'terminos', viii.seQueda).borradoEn).toBeNull()
    expect(deLaV1(datos, 'terminos', viii.aLaPapelera).borradoEn).not.toBeNull()
    expect(deLaV1(datos, 'terminos', viii.aLaPapelera)['nombre']).toBe(deLaV1(datos, 'terminos', viii.seQueda)['nombre'])
    expect(def(viii.definicionQueCambioDeTermino)).toMatchObject({ terminoId: viii.seQueda, preferida: false, borradoEn: null })
    expect(def(viii.preferidaQueSeQuedo)).toMatchObject({ terminoId: viii.seQueda, preferida: true, borradoEn: null })

    // ix) Dos términos vivos con el mismo nombre (salvo las mayúsculas), sin unir.
    const nombres = HUELLAS.ix.terminos.map((id) => deLaV1(datos, 'terminos', id)).map((t) => [String(t['nombre']).toLowerCase(), t.borradoEn])
    expect(nombres).toEqual([
      ['término de muestra', null],
      ['término de muestra', null],
    ])
    expect(vivasDe(HUELLAS.ix.terminos[1]!).map((d) => d.id)).toEqual([HUELLAS.ix.definicionDelQueLlegoDelTelefono])

    // x) Una preferida en la papelera y otra viva, del mismo término y la misma acepción.
    const x = HUELLAS.x
    expect(def(x.preferidaEnLaPapelera)).toMatchObject({ terminoId: x.termino, acepcion: '', preferida: true })
    expect(def(x.preferidaEnLaPapelera).borradoEn).not.toBeNull()
    expect(def(x.preferidaViva)).toMatchObject({ terminoId: x.termino, acepcion: '', preferida: true, borradoEn: null })
  })
})

describe('La base de la 1.0.0, abierta por la app de ahora', () => {
  it('sigue entera, fila a fila: registros, papelera, marcas, ajustes e instantáneas', async () => {
    const repo = await abrirLoDeLaV1()
    repo.cerrar()
    expect(filasDe(await leerBases())).toEqual(filasDe(basesV1()))
  })

  it('la app trabaja con los mismos registros: ninguno de más, de menos ni cambiado', async () => {
    const repo = await abrirLoDeLaV1()
    const vistos = Object.fromEntries(TABLAS_V1.map((t) => [t, Object.fromEntries(repo.estado[t])]))
    expect(vistos).toEqual(porId(copiaV1().datos))
    expect(repo.listas).toEqual(copiaV1().listas)
  })

  it('«Descargar copia» da el mismo contenido que daba la 1.0.0', async () => {
    const repo = await abrirLoDeLaV1()
    const copia = repo.exportar()
    expect(contenidoDe(copia)).toEqual(contenidoDe(copiaV1()))
    // Letra por letra, salvo la fecha y la versión de la app.
    const igualadas: Copia = { ...copia, exportedAt: copiaV1().exportedAt, appVersion: copiaV1().appVersion }
    expect(textoCopia(igualadas)).toBe(textoCopiaV1())
  })

  it('los registros «ejemplo-…» siguen ahí, con lo suyo: abrirla no borra lo que alguien tenga cargado', async () => {
    const repo = await abrirLoDeLaV1()
    const { datos } = copiaV1()
    for (const t of ['terminos', 'autores', 'obras', 'ediciones', 'definiciones'] as const) {
      expect([...repo.estado[t].keys()].filter((id) => id.startsWith('ejemplo-')).sort()).toEqual([...HUELLAS.vi[t]].sort())
      for (const id of HUELLAS.vi[t]) expect(repo.estado[t].get(id)).toEqual(deLaV1(datos, t, id))
    }
  })

  it('restaurar el término de la huella (i) devuelve las dos definiciones que se fueron con él, y no la borrada antes a mano', async () => {
    const { termino, definicionBorradaAManoAntes, definicionesArrastradas } = HUELLAS.i
    const repo = await abrirLoDeLaV1()
    const antes = filasDe(await leerBases())
    const { avisos } = await repo.restaurar('terminos', termino)
    expect(avisos).toEqual([])
    const suyas = [...repo.estado.definiciones.values()].filter((d) => d.terminoId === termino)
    expect(suyas.filter((d) => d.borradoEn === null).map((d) => d.id).sort()).toEqual([...definicionesArrastradas].sort())
    expect(suyas.filter((d) => d.borradoEn !== null).map((d) => d.id)).toEqual([definicionBorradaAManoAntes])

    // Y queda guardado así: solo cambian esas tres filas, y de cada una, solo que ya no está en la papelera.
    const despues = filasDe(await leerBases())
    expect(filasCambiadas(antes, despues)).toEqual(
      [`${BASE}/terminos/${termino}`, ...definicionesArrastradas.map((id) => `${BASE}/definiciones/${id}`)].sort(),
    )
    for (const sitio of filasCambiadas(antes, despues))
      expect(despues[sitio]).toEqual({ ...(antes[sitio] as FilaV1), borradoEn: null, actualizadoEn: expect.any(Number) })
  })

  it('restaurar lo que quedó en la papelera en las huellas (ii), (iii) y (x) devuelve solo lo suyo', async () => {
    const repo = await abrirLoDeLaV1()
    const vuelve = async (tabla: 'obras' | 'definiciones', id: string) => {
      const antes = filasDe(await leerBases())
      await repo.restaurar(tabla, id)
      return filasCambiadas(antes, filasDe(await leerBases()))
    }
    // ii) La compañera de la que se restauró sola.
    expect(await vuelve('definiciones', HUELLAS.ii.definicionQueSigueEnLaPapelera)).toEqual([`${BASE}/definiciones/${HUELLAS.ii.definicionQueSigueEnLaPapelera}`])
    // iii) El documento, con la edición que se fue con él; no la definición, que se había borrado antes.
    const { obra, edicionDeEsaObra, definicionDeEsaObra } = HUELLAS.iii.despues
    expect(await vuelve('obras', obra)).toEqual([`${BASE}/ediciones/${edicionDeEsaObra}`, `${BASE}/obras/${obra}`])
    expect(repo.estado.definiciones.get(definicionDeEsaObra)?.borradoEn).not.toBeNull()
    // x) La preferida de la papelera: al volver hay otra preferida viva, así que esta deja de serlo.
    expect(await vuelve('definiciones', HUELLAS.x.preferidaEnLaPapelera)).toEqual([`${BASE}/definiciones/${HUELLAS.x.preferidaEnLaPapelera}`])
    expect(repo.estado.definiciones.get(HUELLAS.x.preferidaEnLaPapelera)).toMatchObject({ borradoEn: null, preferida: false })
    expect(repo.estado.definiciones.get(HUELLAS.x.preferidaViva)).toMatchObject({ borradoEn: null, preferida: true })
  })

  it('todavía se puede deshacer la última importación que hizo la 1.0.0', async () => {
    const repo = await abrirLoDeLaV1()
    const ultima = HUELLAS.vii.instantaneas.at(-1)!
    expect((await repo.ultimaImportacion())?.instantanea).toBe(ultima.id)
    await repo.deshacerUltimaImportacion()
    expect(contenidoDe(repo.exportar())).toEqual(contenidoDe(contenidoDeLaInstantanea(ultima.id)))
  })

  it.each(HUELLAS.vii.instantaneas.map((i) => [i.detalle, i.id] as const))('todavía se puede restaurar la instantánea «%s»', async (detalle, id) => {
    const repo = await abrirLoDeLaV1()
    expect((await repo.instantaneas()).find((i) => i.id === id)?.detalle).toBe(detalle)
    await repo.restaurarInstantanea(id)
    expect(contenidoDe(repo.exportar())).toEqual(contenidoDe(contenidoDeLaInstantanea(id)))
  })
})

/** La copia que lleva dentro una de las instantáneas congeladas. */
function contenidoDeLaInstantanea(id: string): CopiaV1 {
  const fila = filasDe(basesV1())[`${BASE}-instantaneas/contenidos/${id}`] as { copia: CopiaV1 }
  return fila.copia
}

describe('La copia de la 1.0.0, importada en la app de ahora', () => {
  /** Lee la copia congelada como la leería Ajustes al elegir el archivo. */
  function copiaElegida(): Copia {
    const lectura = leerCopia(textoCopiaV1())
    if (!lectura.ok) throw new Error(lectura.error)
    return lectura.copia
  }

  it.each(['reemplazar', 'fusionar'] as const)('con «%s» en un glosario vacío, deja exactamente los mismos registros, y descargar otra copia da el mismo contenido', async (modo) => {
    const repo = await abrirLaApp()
    expect(TABLAS_V1.map((t) => repo.estado[t].size)).toEqual([0, 0, 0, 0, 0, 0])
    const informe = await repo.importar(copiaElegida(), modo, 'copia-1.0.0.json')
    expect(informe.avisos).toEqual([])
    expect(contenidoDe(repo.exportar())).toEqual(contenidoDe(copiaV1()))
    // Y así queda guardado, fila a fila (también la papelera y las marcas).
    const filas = filasDe(await leerBases())
    for (const t of TABLAS_V1) {
      const guardadas = Object.fromEntries(Object.entries(filas).flatMap(([sitio, r]) => (sitio.startsWith(`${BASE}/${t}/`) ? [[(r as FilaV1).id, r]] : [])))
      expect(guardadas, t).toEqual(porId(copiaV1().datos)[t])
    }
    for (const t of ['terminos', 'autores', 'obras', 'ediciones', 'definiciones'] as const)
      for (const id of HUELLAS.vi[t]) expect(repo.estado[t].get(id)?.borradoEn, id).toBeNull()
  })

  it('fusionarla otra vez no cambia nada, ni aquí ni en el aparato en el que se hizo', async () => {
    const repo = await abrirLaApp()
    await repo.importar(copiaElegida(), 'fusionar', 'copia-1.0.0.json')
    const otraVez = await repo.importar(copiaElegida(), 'fusionar', 'copia-1.0.0.json')
    expect(otraVez.cambios).toBe(false)
    expect(contenidoDe(repo.exportar())).toEqual(contenidoDe(copiaV1()))
    repo.cerrar()
    for (const { name } of await indexedDB.databases()) if (name) await Dexie.delete(name)

    // La base y la copia son del mismo aparato y del mismo momento: juntas dicen lo mismo.
    const original = await abrirLoDeLaV1()
    const informe = await original.importar(copiaElegida(), 'fusionar', 'copia-1.0.0.json')
    expect(informe.cambios).toBe(false)
    expect(contenidoDe(original.exportar())).toEqual(contenidoDe(copiaV1()))
  })
})

describe('Los formularios que la 1.0.0 dejó a medias', () => {
  const { casos, localStorage: anotado } = formulariosV1()
  const PREFIJO = 'glosario-espiritual:formulario:'
  /** Un localStorage con esas anotaciones (Node no lo tiene): lo justo, en memoria. */
  let almacen: Map<string, string>

  beforeEach(() => {
    almacen = new Map(Object.entries(anotado))
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => almacen.get(k) ?? null,
      setItem: (k: string, v: string) => void almacen.set(k, v),
      removeItem: (k: string) => void almacen.delete(k),
    })
  })

  /** Lo que se escribió y lo que había guardado, sin los identificadores internos (cambian al abrir el formulario). */
  function sinIds(texto: string): { escrito: Record<string, unknown>; base: unknown } {
    const { ids: _ids, base, ...escrito } = JSON.parse(texto) as Record<string, unknown>
    return { escrito, base }
  }
  const visible = ({ ids: _ids, ...resto }: EstadoFormulario) => resto

  it('sus claves conservan el prefijo de siempre: con otro, se perdería lo escrito a medias', () => {
    // Las claves congeladas: el prefijo y, detrás, «nueva», la definición o «autores:» y el autor.
    expect(casos.definicionNueva.clave).toBe(`${PREFIJO}nueva`)
    expect(casos.edicionDeDefinicion.clave).toBe(`${PREFIJO}${casos.edicionDeDefinicion.definicion}`)
    expect(casos.edicionDeAutor.clave).toBe(`${PREFIJO}autores:${casos.edicionDeAutor.autor}`)
    expect(Object.keys(anotado).filter((k) => k.startsWith(PREFIJO)).sort()).toEqual(Object.values(casos).map((c) => c.clave).sort())

    // La app de ahora lee, anota y borra con esas mismas claves.
    for (const { clave } of Object.values(casos)) {
      const corta = clave.slice(PREFIJO.length)
      expect(leerBorradorLocal(corta), clave).toEqual(JSON.parse(anotado[clave]!))
      vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, clearTimeout }))
      vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
      const borrador = llevarBorradorLocal(corta, () => ({ nuevo: 'texto ficticio' }))
      borrador.anotarYa()
      expect(almacen.get(clave)).toBe('{"nuevo":"texto ficticio"}')
      borrador.borrar()
      expect(almacen.has(clave)).toBe(false)
    }
  })

  it('la definición nueva se recupera como se dejó, con su obra ya registrada', async () => {
    const repo = await abrirLoDeLaV1()
    const { clave } = casos.definicionNueva
    const { escrito } = sinIds(anotado[clave]!)
    const recuperado = recuperarFormulario(leerBorradorLocal('nueva'), repo.estado, null)
    expect(recuperado?.cambiadoDespues).toBe(false)
    const s = recuperado!.s
    expect(visible(s)).toEqual(escrito)
    expect(s).toMatchObject({
      termino: 'término escrito a medias ficticio',
      acepcion: 'acepción a medias ficticia',
      obra: 'Tratado Inventado',
      cita: 'Cita inventada a medias: texto de relleno que se quedó sin guardar.',
      localizacion: 'cap. a medias',
    })
    expect(resolverObra(repo.estado, s)).toMatchObject({ tipo: 'existente', obra: { id: s.obraElegida, titulo: 'Tratado Inventado' } })
  })

  it('la edición de una definición se recupera como se dejó, sobre la definición guardada', async () => {
    const repo = await abrirLoDeLaV1()
    const { clave, definicion } = casos.edicionDeDefinicion
    const { escrito, base } = sinIds(anotado[clave]!)
    const leido = leerBorradorLocal(definicion)
    const recuperado = recuperarFormulario(leido, repo.estado, definicion)
    expect(recuperado?.cambiadoDespues).toBe(false)
    expect(visible(recuperado!.s)).toEqual(escrito)
    // Lo que se había cambiado a medias, y nada más.
    const antes = visible(formularioRecuperado(base, repo.estado)!) as Record<string, unknown>
    expect(Object.keys(escrito).filter((k) => !isDeepStrictEqual(escrito[k], antes[k])).sort()).toEqual(['localizacion', 'miNota'])
    expect(recuperado!.s).toMatchObject({ localizacion: 'parte 2, cuestión 10, art. 4 (cambio a medias)', miNota: 'Nota inventada escrita a medias.' })
    expect(repo.estado.definiciones.get(definicion)).toMatchObject({ localizacion: 'parte 2, cuestión 10, art. 3', miNota: '' })
  })

  it('la edición de un autor se recupera como se dejó, sobre el autor guardado', async () => {
    const repo = await abrirLoDeLaV1()
    const { clave, autor } = casos.edicionDeAutor
    const a = repo.estado.autores.get(autor)!
    const guardado = { nombre: a.nombre, clase: a.clase, tipos: [...a.tipos], otroTipo: '', notaFechas: a.notaFechas }
    const { escrito } = JSON.parse(anotado[clave]!) as { escrito: typeof guardado }
    const r = recuperarEdicion(`autores:${autor}`, guardado)
    expect(r.recuperado).toEqual({ cambiadoDespues: false })
    expect(r.escrito).toEqual(escrito)
    expect(r.escrito).toMatchObject({ tipos: ['Santo/a', 'Doctor/a de la Iglesia', 'Místico/a'], notaFechas: 'fechas inventadas, escritas a medias' })
    expect(a).toMatchObject({ nombre: 'Autora Ficticia Medieval', tipos: ['Santo/a', 'Doctor/a de la Iglesia'], notaFechas: '' })
  })
})
