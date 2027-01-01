/**
 * Lo que dejó la versión 1.0.0 (tests/datos/v1; ver su LEEME.md), abierto, importado y recuperado con el código de
 * ahora: no se pierde ni cambia nada. Es la red de las versiones nuevas: esos archivos no se regeneran nunca. Son dos
 * fotos: «a», la primera, y «b», con las formas que le faltaban a la primera. Todos los datos son ficticios. (Los
 * formularios a medias, en formularios-v1.test.ts.)
 */
import { createHash } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { crearCopia, textoCopia, type Copia } from '../../src/datos/formato2'
import type { CopiaLeida } from '../../src/datos/importacion'
import { resumenDe } from '../../src/datos/instantaneas'
import { crearConsultas } from '../../src/datos/nucleo/consultas'
import { idEnlace, TABLAS_DEL_CRUDO } from '../../src/datos/nucleo/crudo'
import { restaurar } from '../../src/datos/nucleo/gestos'
import type { Crudo } from '../../src/datos/nucleo/tipos'
import { CLAVE_POSPUESTO, leerPospuesto } from '../../src/datos/recordatorio'
import { AJUSTE, Repositorio } from '../../src/datos/repositorio'
import { TABLAS, type Id, type Tabla } from '../../src/dominio/tipos'
import { CLAVE_PLEGADO, leerPlegado } from '../../src/pwa/aviso-instalar'
import {
  ARCHIVOS_V1,
  basesRecienEstrenadasV1,
  basesV1,
  copiaV1,
  filasDe,
  formulariosBV1,
  formulariosV1,
  FOTOS_V1,
  huellasBV1,
  huellasV1,
  leerBases,
  sembrarBases,
  TABLAS_V1,
  textoCopiaV1,
  textoV1,
  type BaseCongelada,
  type CopiaV1,
  type DatosV1,
  type FilaV1,
  type FotoV1,
} from '../datos/v1/cargar'
import { leida } from './ayudas-repositorio'

const BASE = 'glosario-espiritual'
const HUELLAS = huellasV1()
const HUELLAS_B = huellasBV1()
/** Las instantáneas que la 1.0.0 enseñaba en Ajustes, en el orden en que se hicieron. */
const INSTANTANEAS: Record<FotoV1, { id: string; motivo: string; detalle: string }[]> = {
  a: HUELLAS.vii.instantaneas,
  b: HUELLAS_B.xxii.instantaneas.flatMap(({ pendiente, ...i }) => (pendiente ? [] : [i])),
}

let abiertos: Repositorio[] = []

/** Abre la app sobre su base de siempre (con su nombre de verdad: si cambiara, no encontraría los datos de nadie). */
async function abrirLaApp(): Promise<Repositorio> {
  const repo = await Repositorio.abrir()
  abiertos.push(repo)
  return repo
}

/** La app abierta en un navegador en el que estuvo la 1.0.0. */
async function abrirLoDeLaV1(bases: BaseCongelada[] = basesV1()): Promise<Repositorio> {
  await sembrarBases(bases)
  return abrirLaApp()
}

afterEach(async () => {
  vi.unstubAllGlobals()
  for (const r of abiertos) r.cerrar()
  abiertos = []
  for (const { name } of await indexedDB.databases()) if (name) await Dexie.delete(name)
})

/** Lo que lleva una copia, sea de hoy o de la 1.0.0: lo guardado, tal como lo lee la app, y las listas de tipos. */
async function contenidoDe(copia: Copia | CopiaV1) {
  const { crudo, listas } = await leida(JSON.stringify(copia))
  return { crudo, listas }
}

/**
 * Ningún registro de la 1.0.0 falta, sobra ni ha perdido o cambiado un campo: a cada ficha se le añade desde cuándo está como está, y
 * lo que se fue a la papelera con su término o con su obra ya no lo dice ella, sino él. Se mira sin usar nada del código que convierte.
 */
function nadaPerdido(antes: DatosV1, despues: Record<string, FilaV1[]>): void {
  const enLaPapelera = (tabla: 'terminos' | 'obras', id: unknown) => antes[tabla].find((r) => r.id === id)?.borradoEn ?? null
  for (const tabla of TABLAS_V1) {
    const nuevas = new Map((despues[tabla] ?? []).map((r) => [r.id, r]))
    expect([...nuevas.keys()].sort(), tabla).toEqual(antes[tabla].map((r) => r.id).sort())
    for (const vieja of antes[tabla]) {
      const { existeEn: _, ...nueva } = nuevas.get(vieja.id)!
      if (nueva.borradoEn !== vieja.borradoEn) {
        const conSuTermino = tabla === 'definiciones' && enLaPapelera('terminos', vieja['terminoId']) === vieja.borradoEn
        const conSuObra = tabla === 'ediciones' && enLaPapelera('obras', vieja['obraId']) === vieja.borradoEn
        expect([nueva.borradoEn, conSuTermino || conSuObra], vieja.id).toEqual([null, true])
      }
      expect({ ...nueva, borradoEn: vieja.borradoEn }, vieja.id).toEqual(vieja)
    }
  }
  // Y cada definición sigue en su término, con su nombre a la vista de quien lea el archivo.
  expect((despues['enlaces'] ?? []).map((l) => [l['definicionId'], l['terminoId'], l['preferida'], l.borradoEn]).sort()).toEqual(
    antes.definiciones.map((d) => [d.id, d['terminoId'], d['preferida'], null]).sort(),
  )
}

/** Una ficha sin lo que hoy se dice de otra manera: desde cuándo existe, su término y si es la preferida. */
const sinLoNuevo = ({ existeEn: _e, terminoId: _t, preferida: _p, ...ficha }: FilaV1) => ficha

/** Lo guardado, tabla a tabla. */
const registrosDe = (crudo: Crudo) => Object.fromEntries(TABLAS_DEL_CRUDO.map((t) => [t, [...crudo[t].values()]])) as unknown as Record<string, FilaV1[]>

/** Las filas de la base del glosario, tabla a tabla. */
async function filasPorTabla(): Promise<Record<string, FilaV1[]>> {
  const base = (await leerBases()).find((b) => b.nombre === BASE)!
  return Object.fromEntries(base.almacenes.map((a) => [a.nombre, a.filas.map((f) => f.valor as FilaV1)]))
}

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

/** Lo que está a la vista, y no en la papelera. */
const aLaVista = (repo: Repositorio): string[] => TABLAS.flatMap((t) => [...repo.estado[t].values()].filter((r) => r.borradoEn === null).map((r) => `${t}/${r.id}`))

/** Restaura algo de la papelera y dice qué vuelve a verse y qué filas cambian al guardarlo. */
async function restaurando(repo: Repositorio, tabla: Tabla, id: string): Promise<{ vuelven: string[]; filas: string[] }> {
  const [antes, seVeian] = [filasDe(await leerBases()), new Set(aLaVista(repo))]
  await repo.hacer(restaurar(tabla, id))
  return { vuelven: aLaVista(repo).filter((x) => !seVeian.has(x)).sort(), filas: filasCambiadas(antes, filasDe(await leerBases())) }
}

/** Los campos de un formulario a medias que están sin escribir (de una fecha, basta con que tenga su precisión). */
function sinEscribir(campos: Record<string, unknown>): string[] {
  return Object.entries(campos).flatMap(([campo, valor]) => {
    if (Array.isArray(valor)) return valor.length === 0 ? [campo] : []
    if (typeof valor !== 'object' || valor === null) return valor === '' || valor === false || valor === null ? [campo] : []
    if ('precision' in valor) return valor.precision === '' ? [campo] : []
    return sinEscribir(valor as Record<string, unknown>).map((dentro) => `${campo}.${dentro}`)
  })
}

describe('Las fotos de la versión 1.0.0', () => {
  it('son las de siempre, letra por letra: esos archivos no se regeneran ni se retocan', () => {
    const huella = (texto: string) => createHash('sha256').update(texto).digest('hex')
    expect(Object.fromEntries(ARCHIVOS_V1.map((a) => [a, huella(textoV1(a))]))).toEqual({
      'base-1.0.0.json': '2b43dca03ad47b331a7dd6f1bf91bfccd41bd66d5555a1cb229f58452f5b5a1f',
      'copia-1.0.0.json': '66fa2fd39283cde1a70ed02c88a33750d619b35aafb4c1efb2a05180e8a1441c',
      'formularios-a-medias-1.0.0.json': 'ba96bd22fab24aa06df382054daf3b853f3a09bf8cb2c80f299ad18d3429fb1f',
      'huellas-1.0.0.json': 'ec4315556ec8424fde68624d51c16d4d9c519acd3e7c8cb643dd5c7dada81f87',
      'base-1.0.0-b.json': '7e703676ffe01c12e3b9a34deb49dd7dd271ac1bc6e427cea17b734b01c24863',
      'base-1.0.0-recien-estrenada.json': '4e98350f716125a4f71cc64bd0a1fc93883d7b5b1f1f0f2516ec01efd351083a',
      'copia-1.0.0-b.json': '44a5358cd660b0ae1d98b4eeced046b7d0ad3f119678e43d7733cb747263b9cd',
      'formularios-a-medias-1.0.0-b.json': 'e7eafe85a596a04abba45129c353c605f1f0ed91ae255242b79a7b3725ff55fb',
      'huellas-1.0.0-b.json': '8492ef88d9fadae36e55c897f9553903e01d18f7e101496c434eac6a9d1fd402',
    })
    // Y no hay ninguno sin vigilar.
    const enLaCarpeta = readdirSync(new URL('../datos/v1/', import.meta.url)).filter((a) => a.endsWith('.json'))
    expect(enLaCarpeta.sort()).toEqual([...ARCHIVOS_V1].sort())
  })

  it.each(FOTOS_V1)('en la foto «%s», la copia y la base llevan los mismos registros', (foto) => {
    const filas = filasDe(basesV1(foto))
    const deLaCopia = Object.fromEntries(TABLAS_V1.flatMap((t) => copiaV1(foto).datos[t].map((r) => [`${BASE}/${t}/${r.id}`, r])))
    const deLaBase = Object.fromEntries(Object.entries(filas).filter(([sitio]) => TABLAS_V1.some((t) => sitio.startsWith(`${BASE}/${t}/`))))
    expect(deLaBase).toEqual(deLaCopia)
    // En la segunda nunca se tocaron las listas de tipos: ni la base ni la copia las llevan.
    const { listas } = copiaV1(foto)
    expect(filas[`${BASE}/ajustes/listas`]).toEqual(listas === null ? undefined : { clave: 'listas', valor: listas })
    expect(listas === null).toBe(foto === 'b')
  })

  it('la primera tiene de todo: fechas de cada precisión, autores, ediciones, borradores, estados, acepciones y listas propias', () => {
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

  it('la primera lleva las huellas que dice LEEME.md (i a x)', () => {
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

  it('la segunda lleva las huellas que dice LEEME.md (xi a xxii)', () => {
    const { datos } = copiaV1('b')
    const de = (tabla: keyof DatosV1, id: string) => deLaV1(datos, tabla, id)
    const enLaPapelera = expect.any(Number) as number
    const esMarca = (id: string) => datos.marcas.some((m) => m.id === id)

    // xi) Una definición que se fue con su término y a la que «Unir» cambió después de obra, ya en la papelera.
    const { xi } = HUELLAS_B
    const arrastrada = de('definiciones', xi.definicion)
    expect(arrastrada).toMatchObject({ terminoId: xi.termino, obraId: xi.obra, preferida: true, borradoEn: de('terminos', xi.termino).borradoEn })
    expect(arrastrada.borradoEn).not.toBeNull()
    expect(arrastrada.actualizadoEn).toBeGreaterThan(arrastrada.borradoEn!)
    expect(de('obras', xi.obra).borradoEn).toBeNull()
    expect(de('obras', xi.obraDeAntes).borradoEn).not.toBeNull()

    // xii) Una obra con dos ediciones, una borrada antes a mano y otra que se fue con ella, y su autor, también en la papelera.
    const { xii } = HUELLAS_B
    const obraXii = de('obras', xii.obra)
    expect(obraXii).toMatchObject({ autorId: xii.autor, borradoEn: enLaPapelera })
    expect(de('autores', xii.autor).borradoEn).toBeGreaterThan(obraXii.borradoEn!)
    expect(de('ediciones', xii.edicionArrastrada)).toMatchObject({ obraId: xii.obra, borradoEn: obraXii.borradoEn })
    expect(de('ediciones', xii.edicionBorradaAManoAntes)['obraId']).toBe(xii.obra)
    expect(de('ediciones', xii.edicionBorradaAManoAntes).borradoEn).toBeLessThan(obraXii.borradoEn!)
    for (const id of xii.definiciones) expect(de('definiciones', id)).toMatchObject({ obraId: xii.obra, borradoEn: enLaPapelera })

    // xiii) Dos ediciones solas en la papelera, con su obra viva. A una le cambió la obra «Unir», ya allí, y también a su definición.
    const { xiii } = HUELLAS_B
    expect(de('obras', xiii.obra).borradoEn).toBeNull()
    expect(de('ediciones', xiii.edicion)).toMatchObject({ obraId: xiii.obra, borradoEn: enLaPapelera })
    expect(de('definiciones', xiii.definicion)).toMatchObject({ obraId: xiii.obra, edicionId: xiii.edicion, borradoEn: enLaPapelera })
    const { cambiadasDeObraAlUnir: cambiadas } = xiii
    expect(de('definiciones', cambiadas.definicion)['edicionId']).toBe(cambiadas.edicion)
    for (const r of [de('definiciones', cambiadas.definicion), de('ediciones', cambiadas.edicion)]) {
      expect(r).toMatchObject({ obraId: xiii.obra, borradoEn: enLaPapelera })
      expect(r.actualizadoEn).toBeGreaterThan(r.borradoEn!)
    }

    // xiv) Dos definiciones de la papelera cuyo término ya solo es una marca. La obra de una está viva; la de la otra es otra marca.
    const { termino: borrado, conObra, sinObra } = HUELLAS_B.xiv
    expect(esMarca(borrado)).toBe(true)
    expect(datos.terminos.some((t) => t.id === borrado)).toBe(false)
    expect(de('definiciones', conObra.definicion)).toMatchObject({
      terminoId: borrado,
      obraId: conObra.obra,
      edicionId: conObra.edicion,
      borradoEn: enLaPapelera,
    })
    expect([de('obras', conObra.obra).borradoEn, de('ediciones', conObra.edicion).borradoEn]).toEqual([null, null])
    expect(de('definiciones', sinObra.definicion)).toMatchObject({ terminoId: borrado, obraId: sinObra.obra, edicionId: null, borradoEn: enLaPapelera })
    expect(esMarca(sinObra.obra)).toBe(true)

    // xv) Un borrador con solo el término.
    const { xv } = HUELLAS_B
    expect(de('definiciones', xv.definicion)).toMatchObject({ terminoId: xv.termino, cita: '', obraId: null, localizacion: '', borradoEn: null })

    // xvi) Dos que estuvieron verificadas y conservan cuándo y con qué.
    const cotejo = { fechaVerificacion: '2026-03-16', cotejadaCon: 'la edición impresa ficticia', borradoEn: null }
    expect(de('definiciones', HUELLAS_B.xvi.porCotejar)).toMatchObject({ estado: 'por-cotejar', ...cotejo })
    expect(de('definiciones', HUELLAS_B.xvi.sinVerificar)).toMatchObject({ estado: 'sin-verificar', ...cotejo })

    // xvii) Un tipo de documento propio que no está en ninguna lista (en esta foto, las listas son las de fábrica).
    expect(de('obras', HUELLAS_B.xvii.obra)).toMatchObject({ tipoDocumento: HUELLAS_B.xvii.tipoDocumento, borradoEn: null })
    expect(HUELLAS_B.xvii.tipoDocumento).toBe('Pergamino ficticio')

    // xviii) Fechas de antes de Cristo de todas las precisiones, de la obra y propias de la cita.
    const antesDeCristo = (registros: FilaV1[]) => {
      const fechas = registros.map((r) => r['fecha'] as Record<string, unknown>)
      return fechas.filter((f) => Number(f['anio'] ?? f['siglo']) < 0).map((f) => f['precision'])
    }
    const todas = ['anio', 'antes', 'despues', 'dia', 'intervalo', 'mes', 'siglo']
    expect([...new Set(antesDeCristo(HUELLAS_B.xviii.obras.map((id) => de('obras', id))))].sort()).toEqual(todas)
    // (Como fecha propia, el intervalo es de después de Cristo.)
    expect(antesDeCristo(HUELLAS_B.xviii.definiciones.map((id) => de('definiciones', id))).sort()).toEqual(todas.filter((p) => p !== 'intervalo'))
    const intervalos = HUELLAS_B.xviii.obras.map((id) => de('obras', id)['fecha'] as Record<string, unknown>).filter((f) => f['precision'] === 'intervalo')
    expect(intervalos).toEqual([
      { precision: 'intervalo', anio: -250, anioFin: -240, aprox: true },
      { precision: 'intervalo', anio: -20, anioFin: 14 },
    ])

    // xix) Un término, una obra, una edición y un autor vivos sin que nada vivo los use: su única definición está en la papelera.
    const { xix } = HUELLAS_B
    const vivas = datos.definiciones.filter((d) => d.borradoEn === null)
    expect(vivas.filter((d) => d['terminoId'] === xix.termino || d['obraId'] === xix.obra || d['edicionId'] === xix.edicion)).toEqual([])
    for (const [tabla, id] of [['terminos', xix.termino], ['obras', xix.obra], ['ediciones', xix.edicion], ['autores', xix.autor]] as const) {
      expect(de(tabla, id).borradoEn, tabla).toBeNull()
    }
    expect(datos.obras.filter((o) => o['autorId'] === xix.autor).map((o) => o.id)).toEqual([xix.obra])
    expect(de('definiciones', xix.definicionEnLaPapelera)).toMatchObject({ terminoId: xix.termino, borradoEn: enLaPapelera })

    // xx) Dos autores vivos con el mismo nombre y dos obras vivas con el mismo título.
    expect(HUELLAS_B.xx.autores.map((id) => de('autores', id)).map((a) => [a['nombre'], a.borradoEn])).toEqual(Array(2).fill(['Autor Ficticio Doble', null]))
    expect(HUELLAS_B.xx.obras.map((id) => de('obras', id)).map((o) => [o['titulo'], o.borradoEn])).toEqual(Array(2).fill(['Pliego Inventado', null]))

    // xxi) Una preferida de la papelera que cambió de término con «Unir».
    const { xxi } = HUELLAS_B
    expect(de('definiciones', xxi.definicion)).toMatchObject({ terminoId: xxi.termino, preferida: true, borradoEn: enLaPapelera })
    expect(de('definiciones', xxi.definicion).actualizadoEn).toBeGreaterThan(de('definiciones', xxi.definicion).borradoEn!)
    expect([de('terminos', xxi.termino).borradoEn, de('terminos', xxi.terminoDeAntes).borradoEn]).toEqual([null, enLaPapelera])

    // xxii) Cuatro instantáneas: la última, de una importación que se cortó.
    const filas = basesV1('b')[1]?.almacenes.find((a) => a.nombre === 'instantaneas')?.filas.map((f) => f.valor as FilaV1) ?? []
    const hechas = filas.sort((a, b) => Number(a['creadaEn']) - Number(b['creadaEn']))
    expect(hechas.map((h) => ({ id: h.id, motivo: h['motivo'], detalle: h['detalle'], pendiente: h['pendiente'] === true }))).toEqual(
      HUELLAS_B.xxii.instantaneas,
    )
    expect(HUELLAS_B.xxii.instantaneas.map((i) => [i.motivo, i.pendiente])).toEqual([
      ['importar', false],
      ['importar', false],
      ['restaurar', false],
      ['importar', true],
    ])
  })

  it('en la segunda, los seis formularios a medias están llenos: si al recuperarlos se perdiera algún campo, se notaría', () => {
    const { casos, localStorage: anotado } = formulariosBV1()
    for (const [caso, { clave }] of Object.entries(casos)) {
      const { ids: _ids, base, ...resto } = JSON.parse(anotado[clave]!) as Record<string, unknown>
      const escrito = (resto['escrito'] ?? resto) as Record<string, unknown>
      expect(sinEscribir(escrito), caso).toEqual([])
      // Y en los de «Editar…», ningún campo se dejó como estaba.
      for (const [campo, valor] of Object.entries(base ?? {})) if (campo !== 'v') expect(escrito[campo], `${caso}: ${campo}`).not.toEqual(valor)
    }
    // Con espacios de más y la tilde aparte de su letra, que solo pueden estar aquí: al guardar, la app los limpia.
    const { termino } = JSON.parse(anotado[casos.definicionNueva.clave]!) as { termino: string }
    expect(termino).toBe('  te\u0301rmino 1  a medias ')
  })
})

describe.each(FOTOS_V1)('La base de la 1.0.0 (foto «%s»), abierta por la app de ahora', (foto) => {
  it('sigue entera, fila a fila: registros, papelera, marcas, ajustes e instantáneas', async () => {
    const repo = await abrirLoDeLaV1(basesV1(foto))
    repo.cerrar()
    const filas = await filasPorTabla()
    nadaPerdido(copiaV1(foto).datos, filas)
    for (const tabla of ['versiculos', 'familias', 'expresiones', 'capitulos', 'formularios']) expect(filas[tabla], tabla).toEqual([])
    const [antes, despues] = [filasDe(basesV1(foto)), filasDe(await leerBases())]
    const con = (principio: string, todas: Record<string, unknown>) => Object.entries(todas).filter(([sitio]) => sitio.startsWith(principio))
    expect(con(`${BASE}/ajustes/`, despues)).toEqual(con(`${BASE}/ajustes/`, antes))
    // De las instantáneas de entonces, las dos últimas (y en la segunda foto, la que quedó pendiente), tal como estaban. Cada una son
    // dos filas: sus datos y su contenido.
    const siguen = con(`${BASE}-instantaneas/`, despues).filter(([sitio]) => sitio in antes)
    expect(siguen).toHaveLength(foto === 'a' ? 4 : 6)
    for (const [sitio, valor] of siguen) expect(valor, sitio).toEqual(antes[sitio])
  })

  it('la app trabaja con los mismos registros: ninguno de más, de menos ni cambiado, y cada uno donde estaba', async () => {
    const repo = await abrirLoDeLaV1(basesV1(foto))
    const { datos, listas } = copiaV1(foto)
    nadaPerdido(datos, registrosDe(repo.foto.crudo))
    expect(repo.foto.crudo).toEqual((await contenidoDe(copiaV1(foto))).crudo)
    // Lo que se ve: a la vista o en la papelera, lo mismo que entonces; y lo que se borró del todo sigue sin verse.
    for (const t of TABLAS) {
      const vistos = [...repo.estado[t].values()].map((r) => sinLoNuevo(r as unknown as FilaV1))
      expect(Object.fromEntries(vistos.map((r) => [r.id, r])), t).toEqual(Object.fromEntries(datos[t].map((r) => [r.id, sinLoNuevo(r)])))
    }
    const enlaces = [...repo.estado.enlaces.values()].map((l) => [l.definicionId, l.terminoId, l.preferida])
    expect(enlaces.sort()).toEqual(datos.definiciones.map((d) => [d.id, d['terminoId'], d['preferida']]).sort())
    expect([...repo.estado.marcas.keys()].sort()).toEqual(datos.marcas.map((m) => m.id).sort())
    expect(repo.listasPersonalizadas).toEqual(listas)
  })

  it('y con los mismos ajustes: sabe cuándo se hizo la última copia, si hubo cambios después y cuál fue la última importación', async () => {
    const repo = await abrirLoDeLaV1(basesV1(foto))
    const ajustes = Object.entries(filasDe(basesV1(foto))).filter(([sitio]) => sitio.startsWith(`${BASE}/ajustes/`))
    const claves = ajustes.map(([sitio]) => sitio.slice(`${BASE}/ajustes/`.length))
    // Todos los que dejó la 1.0.0 siguen teniendo quien los lea, por su nombre de siempre.
    expect(Object.values(AJUSTE)).toEqual(expect.arrayContaining(claves))
    expect(claves).toEqual(expect.arrayContaining(['ultimaCopia', 'ultimoCambio', 'ultimoCambioCopiado', 'primerCambio']))
    expect(Object.fromEntries(claves.map((clave) => [`${BASE}/ajustes/${clave}`, { clave, valor: repo.ajuste(clave) }]))).toEqual(Object.fromEntries(ajustes))
    // La copia de la foto fue lo último que se hizo, y es la que consta.
    expect(new Date(repo.ajuste<number>(AJUSTE.ultimaCopia)!).toISOString()).toBe(copiaV1(foto).exportedAt)
    expect(repo.ajuste(AJUSTE.ultimoCambio)).toBe(repo.ajuste(AJUSTE.ultimoCambioCopiado))
  })

  it('«Descargar copia» da el mismo contenido que daba la 1.0.0', async () => {
    const repo = await abrirLoDeLaV1(basesV1(foto))
    const copia = await repo.exportar()
    const contenido = await contenidoDe(copia)
    nadaPerdido(copiaV1(foto).datos, registrosDe(contenido.crudo))
    expect(contenido).toEqual(await contenidoDe(copiaV1(foto)))
    // Letra por letra, el archivo que daría un aparato nuevo que hubiera recibido la copia de entonces.
    const { crudo, listas } = await copiaElegida(foto)
    expect(textoCopia(copia)).toBe(textoCopia(await crearCopia(crudo, listas, new Date(copia.exportedAt), copia.appVersion)))
  })

  it('enseña las instantáneas que enseñaba la 1.0.0 (solo se guardan tres, y una es la de antes de actualizar), y no la de una importación que se cortó', async () => {
    const repo = await abrirLoDeLaV1(basesV1(foto))
    const [deActualizar, ...deEntonces] = (await repo.instantaneas()).map(({ id, motivo, detalle }) => ({ id, motivo, detalle }))
    expect(deActualizar).toMatchObject({ motivo: 'migrar', detalle: 'Antes de actualizar la estructura de los datos (de la versión 1 a la 2)' })
    expect(deEntonces).toEqual([...INSTANTANEAS[foto]].reverse().slice(0, 2))
    // La de antes de actualizar dice cuánto se ve ahora, y lleva lo que había, por si se quiere volver a ello.
    expect((await repo.instantaneas())[0]!.resumen).toEqual(resumenDe(repo.foto.calculo))
    await repo.restaurarInstantanea(deActualizar!.id)
    expect(await contenidoDe(await repo.exportar())).toEqual(await contenidoDe(copiaV1(foto)))
  })

  it.each(INSTANTANEAS[foto].map((i) => [i.detalle, i.id] as const))('todavía se puede restaurar la instantánea «%s»', async (detalle, id) => {
    // Las tres, también la que se quita al actualizar para que quepa la nueva: aquí, cada una como si fuera la única de entonces.
    const repo = await abrirLoDeLaV1(soloConLaInstantanea(basesV1(foto), id))
    expect((await repo.instantaneas()).find((i) => i.id === id)?.detalle).toBe(detalle)
    await repo.restaurarInstantanea(id)
    const { datos } = contenidoDeLaInstantanea(foto, id)
    nadaPerdido(datos, await filasPorTabla())
    expect(await contenidoDe(await repo.exportar())).toEqual(await contenidoDe(contenidoDeLaInstantanea(foto, id)))
  })
})

describe('Lo que tiene de particular cada foto, en la app de ahora', () => {
  it('los registros «ejemplo-…» siguen ahí, con lo suyo: abrirla no borra lo que alguien tenga cargado', async () => {
    const repo = await abrirLoDeLaV1()
    const { datos } = copiaV1()
    for (const t of TABLAS) {
      expect([...repo.estado[t].keys()].filter((id) => id.startsWith('ejemplo-')).sort()).toEqual([...HUELLAS.vi[t]].sort())
      for (const id of HUELLAS.vi[t]) expect(sinLoNuevo(repo.estado[t].get(id) as unknown as FilaV1)).toEqual(sinLoNuevo(deLaV1(datos, t, id)))
    }
  })

  it('restaurar el término de la huella (i) devuelve las dos definiciones que se fueron con él, y no la borrada antes a mano', async () => {
    const { termino, definicionBorradaAManoAntes, definicionesArrastradas } = HUELLAS.i
    const repo = await abrirLoDeLaV1()
    const antes = filasDe(await leerBases())
    const { vuelven, filas } = await restaurando(repo, 'terminos', termino)
    expect(vuelven).toEqual([`terminos/${termino}`, ...definicionesArrastradas.map((id) => `definiciones/${id}`)].sort())
    expect(repo.estado.definiciones.get(definicionBorradaAManoAntes)?.borradoEn).not.toBeNull()
    expect(repo.derivado.porNecesidad.size).toBe(0)

    // Y queda guardado así: solo cambia la fila del término (las definiciones estaban en la papelera por él), y de ella, solo que ya
    // no está en la papelera.
    const sitio = `${BASE}/terminos/${termino}`
    expect(filas).toEqual([sitio])
    expect(filasDe(await leerBases())[sitio]).toEqual({ ...(antes[sitio] as FilaV1), borradoEn: null, existeEn: expect.any(Number) })
  })

  it('restaurar lo que quedó en la papelera en las huellas (ii), (iii) y (x) devuelve solo lo suyo', async () => {
    const repo = await abrirLoDeLaV1()
    // ii) La compañera de la que se restauró sola.
    const { definicionQueSigueEnLaPapelera: laOtra } = HUELLAS.ii
    expect(await restaurando(repo, 'definiciones', laOtra)).toEqual({ vuelven: [`definiciones/${laOtra}`], filas: [`${BASE}/definiciones/${laOtra}`] })
    // iii) El documento, con la edición que se fue con él; no la definición, que se había borrado antes.
    const { obra, edicionDeEsaObra, definicionDeEsaObra } = HUELLAS.iii.despues
    expect(await restaurando(repo, 'obras', obra)).toEqual({ vuelven: [`ediciones/${edicionDeEsaObra}`, `obras/${obra}`], filas: [`${BASE}/obras/${obra}`] })
    expect(repo.estado.definiciones.get(definicionDeEsaObra)?.borradoEn).not.toBeNull()
    // x) La preferida de la papelera: al volver hay otra preferida viva, así que esta deja de serlo.
    const { termino, preferidaEnLaPapelera, preferidaViva } = HUELLAS.x
    expect(await restaurando(repo, 'definiciones', preferidaEnLaPapelera)).toEqual({
      vuelven: [`definiciones/${preferidaEnLaPapelera}`],
      filas: [`${BASE}/definiciones/${preferidaEnLaPapelera}`, `${BASE}/enlaces/${idEnlace(preferidaEnLaPapelera, termino)}`],
    })
    const esPreferida = (id: Id) => crearConsultas(repo.foto.calculo).enlacesDeDefinicion(id).map((l) => [l.terminoId, l.preferida])
    expect(esPreferida(preferidaEnLaPapelera)).toEqual([[termino, false]])
    expect(esPreferida(preferidaViva)).toEqual([[termino, true]])
  })

  it('todavía se puede deshacer la última importación que hizo la 1.0.0, y saber cómo estaba todo antes de ella', async () => {
    const repo = await abrirLoDeLaV1()
    const ultima = HUELLAS.vii.instantaneas.at(-1)!
    const antes = await contenidoDe(contenidoDeLaInstantanea('a', ultima.id))
    expect((await repo.ultimaImportacion())?.instantanea).toBe(ultima.id)
    expect((await repo.fotoDeAntesDeImportar())?.crudo).toEqual(antes.crudo)
    await repo.deshacerUltimaImportacion()
    expect(await contenidoDe(await repo.exportar())).toEqual(antes)
  })

  const { xi, xii, xiii, xiv, xix, xxi } = HUELLAS_B
  it.each([
    // xi) Aunque «Unir» la cambiara después, la definición se fue con su término: vuelve con él.
    ['xi, el término', 'terminos', xi.termino, { definiciones: [xi.definicion], terminos: [xi.termino] }],
    // xii) La edición que se fue con la obra, y no la que se borró antes a mano. El autor, porque la obra lo necesita.
    ['xii, la obra', 'obras', xii.obra, { autores: [xii.autor], ediciones: [xii.edicionArrastrada], obras: [xii.obra] }],
    ['xii, solo el autor', 'autores', xii.autor, { autores: [xii.autor] }],
    // Una definición, con todo lo que necesita: su obra, su edición (aunque se borrara a mano) y su autor.
    [
      'xii, una definición de la obra borrada',
      'definiciones',
      xii.definiciones[0]!,
      { autores: [xii.autor], definiciones: [xii.definiciones[0]!], ediciones: [xii.edicionBorradaAManoAntes], obras: [xii.obra] },
    ],
    // xiii) Una edición sola; y una definición a la que «Unir» cambió de obra en la papelera, con su edición.
    ['xiii, la edición sola', 'ediciones', xiii.edicion, { ediciones: [xiii.edicion] }],
    [
      'xiii, la definición que cambió de obra',
      'definiciones',
      xiii.cambiadasDeObraAlUnir.definicion,
      { definiciones: [xiii.cambiadasDeObraAlUnir.definicion], ediciones: [xiii.cambiadasDeObraAlUnir.edicion] },
    ],
    // xix) Su término, su obra, su edición y su autor siguen vivos: solo vuelve ella.
    ['xix, la definición', 'definiciones', xix.definicionEnLaPapelera, { definiciones: [xix.definicionEnLaPapelera] }],
    // xxi) Vuelve al término al que la llevó «Unir».
    ['xxi, la definición', 'definiciones', xxi.definicion, { definiciones: [xxi.definicion] }],
  ] as const)('restaurar lo que quedó en la papelera en la segunda foto devuelve solo lo suyo: huella %s', async (_huella, tabla, id, vuelven) => {
    const repo = await abrirLoDeLaV1(basesV1('b'))
    const antes = filasDe(await leerBases())
    const restaurado = await restaurando(repo, tabla, id)
    // Se ve lo mismo que si lo restaurara la 1.0.0; guardado, solo cambia lo que se restaura: ya no está en la papelera.
    expect(restaurado.vuelven).toEqual(Object.entries(vuelven).flatMap(([t, ids]) => ids.map((x) => `${t}/${x}`)).sort())
    const sitio = `${BASE}/${tabla}/${id}`
    expect(restaurado.filas).toEqual([sitio])
    expect(filasDe(await leerBases())[sitio]).toEqual({ ...(antes[sitio] as FilaV1), borradoEn: null, existeEn: expect.any(Number) })
  })

  it('una definición de la papelera cuyo término ya se borró del todo (xiv) sigue ahí y se puede restaurar: vuelve su término, sin nombre', async () => {
    const repo = await abrirLoDeLaV1(basesV1('b'))
    const { termino, conObra, sinObra } = xiv
    expect(await restaurando(repo, 'definiciones', conObra.definicion)).toEqual({
      vuelven: [`definiciones/${conObra.definicion}`, `terminos/${termino}`],
      filas: [`${BASE}/definiciones/${conObra.definicion}`],
    })
    expect(repo.estado.terminos.get(termino)).toMatchObject({ id: termino, borradoEn: null, nombre: 'Término sin nombre (recuperado)' })
    // La otra vuelve a ese mismo término; como su obra también se borró del todo, se ve sin obra, en Borradores. (Lo guardado sigue
    // diciendo de cuál era, por si llegara algún día.)
    expect(await restaurando(repo, 'definiciones', sinObra.definicion)).toEqual({
      vuelven: [`definiciones/${sinObra.definicion}`],
      filas: [`${BASE}/definiciones/${sinObra.definicion}`],
    })
    expect(repo.estado.definiciones.get(sinObra.definicion)?.obraId).toBeNull()
    expect(repo.foto.crudo.definiciones.get(sinObra.definicion)?.obraId).toBe(sinObra.obra)
    // Y las dos se ven en él.
    expect(crearConsultas(repo.foto.calculo).enlacesDeTermino(termino).map((l) => l.definicionId).sort()).toEqual([conObra.definicion, sinObra.definicion].sort())
  })
})

/** La copia que lleva dentro una de las instantáneas congeladas. */
function contenidoDeLaInstantanea(foto: FotoV1, id: string): CopiaV1 {
  const fila = filasDe(basesV1(foto))[`${BASE}-instantaneas/contenidos/${id}`] as { copia: CopiaV1 }
  return fila.copia
}

/** Las bases congeladas, pero con esa instantánea y ninguna otra. */
function soloConLaInstantanea(bases: BaseCongelada[], id: string): BaseCongelada[] {
  for (const almacen of bases.find((b) => b.nombre === `${BASE}-instantaneas`)!.almacenes) almacen.filas = almacen.filas.filter((f) => (f.valor as FilaV1).id === id)
  return bases
}

describe('Un aparato en el que solo se abrió la 1.0.0, abierto por la app de ahora', () => {
  it('sigue como estaba, sin nada: ni registros, ni listas propias, ni copias; de instantáneas, solo la de antes de actualizar', async () => {
    const repo = await abrirLoDeLaV1(basesRecienEstrenadasV1())
    expect(TABLAS_DEL_CRUDO.map((t) => [repo.foto.crudo[t].size, repo.estado[t].size])).toEqual(TABLAS_DEL_CRUDO.map(() => [0, 0]))
    expect(repo.listasPersonalizadas).toBeNull()
    expect([repo.ajuste(AJUSTE.ultimaCopia), repo.ajuste(AJUSTE.ultimoCambio), await repo.ultimaImportacion()]).toEqual([undefined, undefined, null])
    expect((await repo.instantaneas()).map((i) => i.motivo)).toEqual(['migrar'])
    repo.cerrar()
    const delGlosario = (bases: BaseCongelada[]) => filasDe(bases.filter((b) => b.nombre === BASE))
    expect(delGlosario(await leerBases())).toEqual(delGlosario(basesRecienEstrenadasV1()))
  })

  it.each(FOTOS_V1)('recibe la copia «%s» y queda guardada en su base', async (foto) => {
    const repo = await abrirLoDeLaV1(basesRecienEstrenadasV1())
    await repo.importar(await copiaElegida(foto), 'fusionar', 'copia.json')
    repo.cerrar()
    expect(await contenidoDe(await (await abrirLaApp()).exportar())).toEqual(await contenidoDe(copiaV1(foto)))
  })
})

/** Lee una de las copias congeladas como la leería Copias al elegir el archivo. */
const copiaElegida = (foto: FotoV1): Promise<CopiaLeida> => leida(textoCopiaV1(foto))

describe.each(FOTOS_V1)('La copia de la 1.0.0 (foto «%s»), importada en la app de ahora', (foto) => {
  it.each(['reemplazar', 'fusionar'] as const)(
    'con «%s» en un glosario vacío, deja exactamente los mismos registros, y descargar otra copia da el mismo contenido',
    async (modo) => {
      const repo = await abrirLaApp()
      expect(TABLAS_V1.map((t) => repo.estado[t].size)).toEqual([0, 0, 0, 0, 0, 0])
      const informe = await repo.importar(await copiaElegida(foto), modo, 'copia-1.0.0.json')
      expect(informe.avisos).toEqual([])
      const contenido = await contenidoDe(await repo.exportar())
      expect(contenido).toEqual(await contenidoDe(copiaV1(foto)))
      // Y así queda guardado, fila a fila (también la papelera y las marcas).
      const filas = await filasPorTabla()
      nadaPerdido(copiaV1(foto).datos, filas)
      for (const t of TABLAS_DEL_CRUDO) expect(new Map(filas[t]!.map((r) => [r.id, r])), t).toEqual(contenido.crudo[t])
      expect(repo.foto.crudo).toEqual(contenido.crudo)
    },
  )

  it('fusionarla otra vez no cambia nada, ni aquí ni en el aparato en el que se hizo', async () => {
    const repo = await abrirLaApp()
    await repo.importar(await copiaElegida(foto), 'fusionar', 'copia-1.0.0.json')
    const otraVez = await repo.importar(await copiaElegida(foto), 'fusionar', 'copia-1.0.0.json')
    expect(otraVez.cambios).toBe(false)
    expect(await contenidoDe(await repo.exportar())).toEqual(await contenidoDe(copiaV1(foto)))
    repo.cerrar()
    for (const { name } of await indexedDB.databases()) if (name) await Dexie.delete(name)

    // La base y la copia son del mismo aparato y del mismo momento: juntas dicen lo mismo.
    const original = await abrirLoDeLaV1(basesV1(foto))
    const informe = await original.importar(await copiaElegida(foto), 'fusionar', 'copia-1.0.0.json')
    expect(informe.cambios).toBe(false)
    expect(await contenidoDe(await original.exportar())).toEqual(await contenidoDe(copiaV1(foto)))
  })
})

describe('Lo demás que la 1.0.0 recordaba en este navegador', () => {
  it('sigue contando: el recordatorio de copia que se aplazó y el aviso de instalar que se plegó', () => {
    const anotado = formulariosV1().localStorage
    vi.stubGlobal('localStorage', { getItem: (k: string) => anotado[k] ?? null })
    // Con estas claves, y no con otras: si cambiaran, volverían avisos que ya se habían apartado.
    const otras = Object.keys(anotado).filter((k) => !k.startsWith('glosario-espiritual:formulario:'))
    expect(otras.sort()).toEqual([CLAVE_PLEGADO, CLAVE_POSPUESTO].sort())
    expect(leerPospuesto()).toBe(Number(anotado['glosario-espiritual:recordatorio-copia-pospuesto']))
    expect(leerPlegado()).toBe(Number(anotado['glosario-espiritual:aviso-instalar-plegado']))
  })
})
