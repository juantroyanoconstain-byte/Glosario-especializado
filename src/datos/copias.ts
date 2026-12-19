import { hoyISO, validarFecha } from '../dominio/fechas'
import { urlSegura } from '../dominio/normalizar'
import {
  TABLAS,
  type Autor,
  type Datos,
  type Definicion,
  type Edicion,
  type Fecha,
  type Id,
  type Listas,
  type Marca,
  type Obra,
  type Registro,
  type Tabla,
  type Termino,
} from '../dominio/tipos'
import {
  erroresAutor,
  erroresDefinicion,
  erroresEdicion,
  erroresObra,
  erroresTermino,
  type Problema,
} from '../dominio/validacion'
import { datosDesdeEstado, type Estado } from './estado'
import { limpiarAutor, limpiarDefinicion, limpiarEdicion, limpiarObra, limpiarTermino } from './operaciones'

/**
 * Formato del archivo de copia (ver docs/formato-exportacion.md).
 * Si algún día cambia la estructura, se sube VERSION_ESQUEMA y se añade una migración en MIGRACIONES:
 * las copias antiguas se siguen pudiendo importar; las de una versión futura se rechazan.
 */
export const FORMATO = 'glosario-espiritual'
export const VERSION_ESQUEMA = 1

export interface RecuentosCopia {
  terminos: number
  autores: number
  obras: number
  ediciones: number
  definiciones: number
  marcas: number
}

export interface Copia {
  formato: typeof FORMATO
  schemaVersion: number
  exportedAt: string
  appVersion: string
  recuentos: RecuentosCopia
  /** Listas de tipos personalizadas; null si se usan las de serie. */
  listas: Listas | null
  datos: Datos
}

export function recuentosDe(d: Datos): RecuentosCopia {
  return {
    terminos: d.terminos.length,
    autores: d.autores.length,
    obras: d.obras.length,
    ediciones: d.ediciones.length,
    definiciones: d.definiciones.length,
    marcas: d.marcas.length,
  }
}

export function crearCopia(estado: Estado, listas: Listas | null, ahora: Date, appVersion: string): Copia {
  const datos = datosDesdeEstado(estado)
  return {
    formato: FORMATO,
    schemaVersion: VERSION_ESQUEMA,
    exportedAt: ahora.toISOString(),
    appVersion,
    recuentos: recuentosDe(datos),
    listas,
    datos,
  }
}

export function textoCopia(c: Copia): string {
  return `${JSON.stringify(c, null, 2)}\n`
}

/** glosario-AAAA-MM-DD.json (fecha local). */
export function nombreArchivo(ahora: Date, extension: 'json' | 'txt' = 'json'): string {
  return `glosario-${hoyISO(ahora)}.${extension}`
}

// ---------------------------------------------------------------------------
// Lectura y validación
// ---------------------------------------------------------------------------

class ErrorCopia extends Error {}

const ID = /^[0-9A-Za-z][0-9A-Za-z_-]{0,99}$/

/** ¿Sirve como identificador de un registro (también en las copias)? */
export function idValido(x: unknown): x is Id {
  return typeof x === 'string' && ID.test(x)
}

type Obj = Record<string, unknown>

function esObjeto(x: unknown): x is Obj {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

function objeto(x: unknown, donde: string): Obj {
  if (!esObjeto(x)) throw new ErrorCopia(`${donde}: no tiene el formato esperado.`)
  return x
}

function texto(o: Obj, k: string, donde: string): string {
  const v = o[k]
  if (v === undefined || v === null) return ''
  if (typeof v !== 'string') throw new ErrorCopia(`${donde}: el campo «${k}» debería ser texto.`)
  return v
}

function textos(o: Obj, k: string, donde: string): string[] {
  const v = o[k]
  if (v === undefined || v === null) return []
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) throw new ErrorCopia(`${donde}: el campo «${k}» debería ser una lista de textos.`)
  return v as string[]
}

function numero(o: Obj, k: string, donde: string): number {
  const v = o[k]
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new ErrorCopia(`${donde}: el campo «${k}» no es válido.`)
  return v
}

function identificador(v: unknown, donde: string, campo = 'id'): Id {
  if (!idValido(v)) throw new ErrorCopia(`${donde}: el identificador «${campo}» no es válido.`)
  return v
}

function identificadorONull(o: Obj, k: string, donde: string): Id | null {
  const v = o[k]
  if (v === undefined || v === null || v === '') return null
  return identificador(v, donde, k)
}

function fecha(o: Obj, k: string, donde: string): Fecha | null {
  const v = o[k]
  if (v === undefined || v === null) return null
  const f = objeto(v, `${donde} (${k})`) as unknown as Fecha
  const error = validarFecha(f)
  if (error) throw new ErrorCopia(`${donde}: la fecha no es válida (${error})`)
  return f
}

function base(o: Obj, donde: string): Registro {
  const id = identificador(o['id'], donde)
  const creadoEn = numero(o, 'creadoEn', donde)
  const actualizadoEn = numero(o, 'actualizadoEn', donde)
  const b = o['borradoEn']
  if (b !== undefined && b !== null && (typeof b !== 'number' || !Number.isFinite(b) || b < 0))
    throw new ErrorCopia(`${donde}: la fecha de borrado no es válida.`)
  return { id, creadoEn, actualizadoEn, borradoEn: typeof b === 'number' ? b : null }
}

function sinErrores(problemas: Problema[], donde: string): void {
  if (problemas.length > 0) throw new ErrorCopia(`${donde}: ${problemas.map((p) => p.mensaje).join(' ')}`)
}

function comprobarUrl(url: string, donde: string): void {
  if (!urlSegura(url)) throw new ErrorCopia(`${donde}: tiene un enlace no permitido (solo se aceptan enlaces http:// o https://).`)
}

function leerTermino(x: unknown, i: number): Termino {
  const donde = `Término n.º ${i + 1}`
  const o = objeto(x, donde)
  const campos = limpiarTermino({ nombre: texto(o, 'nombre', donde), variantes: textos(o, 'variantes', donde) })
  sinErrores(erroresTermino(campos), donde)
  return { ...base(o, donde), ...campos }
}

function leerAutor(x: unknown, i: number): Autor {
  const donde = `Autor n.º ${i + 1}`
  const o = objeto(x, donde)
  const clase = o['clase']
  if (clase !== 'persona' && clase !== 'organizacion') throw new ErrorCopia(`${donde}: debe ser persona u organización.`)
  const campos = limpiarAutor({ nombre: texto(o, 'nombre', donde), clase, tipos: textos(o, 'tipos', donde), notaFechas: texto(o, 'notaFechas', donde) })
  sinErrores(erroresAutor(campos), donde)
  return { ...base(o, donde), ...campos }
}

function leerObra(x: unknown, i: number): Obra {
  const donde = `Obra n.º ${i + 1}`
  const o = objeto(x, donde)
  const url = texto(o, 'url', donde)
  comprobarUrl(url, donde)
  const campos = limpiarObra({
    titulo: texto(o, 'titulo', donde),
    autorId: identificadorONull(o, 'autorId', donde),
    promulgadoPorId: identificadorONull(o, 'promulgadoPorId', donde),
    tipoDocumento: texto(o, 'tipoDocumento', donde),
    fecha: fecha(o, 'fecha', donde),
    notaFecha: texto(o, 'notaFecha', donde),
    idiomaOriginal: texto(o, 'idiomaOriginal', donde),
    url,
  })
  sinErrores(erroresObra(campos), donde)
  return { ...base(o, donde), ...campos }
}

function leerEdicion(x: unknown, i: number): Edicion {
  const donde = `Edición n.º ${i + 1}`
  const o = objeto(x, donde)
  const url = texto(o, 'url', donde)
  comprobarUrl(url, donde)
  const campos = limpiarEdicion({
    obraId: identificador(o['obraId'], donde, 'obraId'),
    titulo: texto(o, 'titulo', donde),
    traductor: texto(o, 'traductor', donde),
    editorial: texto(o, 'editorial', donde),
    lugar: texto(o, 'lugar', donde),
    anio: texto(o, 'anio', donde),
    detalles: texto(o, 'detalles', donde),
    url,
  })
  sinErrores(erroresEdicion(campos), donde)
  return { ...base(o, donde), ...campos }
}

const CLASES = ['formal', 'ensenanza', 'sin'] as const
const ESTADOS = ['verificada', 'por-cotejar', 'sin-verificar'] as const

function leerDefinicion(x: unknown, i: number): Definicion {
  const donde = `Definición n.º ${i + 1}`
  const o = objeto(x, donde)
  const clase = o['clase'] ?? 'sin'
  if (!CLASES.includes(clase as (typeof CLASES)[number])) throw new ErrorCopia(`${donde}: la clase no es válida.`)
  const estado = o['estado'] ?? 'sin-verificar'
  if (!ESTADOS.includes(estado as (typeof ESTADOS)[number])) throw new ErrorCopia(`${donde}: el estado no es válido.`)
  const preferida = o['preferida'] ?? false
  if (typeof preferida !== 'boolean') throw new ErrorCopia(`${donde}: «preferida» no es válido.`)
  const url = texto(o, 'url', donde)
  comprobarUrl(url, donde)
  const campos = limpiarDefinicion({
    terminoId: identificador(o['terminoId'], donde, 'terminoId'),
    acepcion: texto(o, 'acepcion', donde),
    obraId: identificadorONull(o, 'obraId', donde),
    edicionId: identificadorONull(o, 'edicionId', donde),
    cita: texto(o, 'cita', donde),
    textoOriginal: texto(o, 'textoOriginal', donde),
    localizacion: texto(o, 'localizacion', donde),
    pagina: texto(o, 'pagina', donde),
    fecha: fecha(o, 'fecha', donde),
    clase: clase as Definicion['clase'],
    url,
    fechaConsulta: texto(o, 'fechaConsulta', donde),
    tomadaDe: texto(o, 'tomadaDe', donde),
    estado: estado as Definicion['estado'],
    fechaVerificacion: texto(o, 'fechaVerificacion', donde),
    cotejadaCon: texto(o, 'cotejadaCon', donde),
    notaVerificacion: texto(o, 'notaVerificacion', donde),
    miNota: texto(o, 'miNota', donde),
    preferida,
  })
  const registro: Definicion = { ...base(o, donde), ...campos }
  sinErrores(erroresDefinicion(registro), donde)
  return registro
}

function leerMarca(x: unknown, i: number): Marca {
  const donde = `Marca de borrado n.º ${i + 1}`
  const o = objeto(x, donde)
  const tabla = o['tabla']
  if (!TABLAS.includes(tabla as Tabla)) throw new ErrorCopia(`${donde}: la tabla no es válida.`)
  return {
    id: identificador(o['id'], donde),
    tabla: tabla as Tabla,
    borradoEn: numero(o, 'borradoEn', donde),
    actualizadoEn: numero(o, 'actualizadoEn', donde),
  }
}

function lista(d: Obj, k: string): unknown[] {
  const v = d[k]
  if (!Array.isArray(v)) throw new ErrorCopia(`Falta la lista «${k}»: el archivo parece incompleto o dañado.`)
  return v
}

function leerListas(x: unknown): Listas | null {
  if (x === undefined || x === null) return null
  const o = objeto(x, 'Listas de tipos')
  return { tiposAutor: textos(o, 'tiposAutor', 'Listas de tipos'), tiposDocumento: textos(o, 'tiposDocumento', 'Listas de tipos') }
}

/** Migraciones de una versión del formato a la siguiente: MIGRACIONES[n] convierte una copia n en n + 1. */
const MIGRACIONES: Record<number, (doc: Obj) => Obj> = {}

export type Lectura =
  | { ok: true; copia: Copia; migradaDesde: number | null }
  | { ok: false; error: string }

/**
 * Lee y valida una copia. Si algo no cuadra, la rechaza entera con un mensaje claro
 * (no se importa nada a medias).
 */
export function leerCopia(textoArchivo: string): Lectura {
  let doc: unknown
  try {
    doc = JSON.parse(textoArchivo.replace(/^\uFEFF/, ''))
  } catch {
    return { ok: false, error: 'El archivo no se puede leer como copia del glosario: no es un JSON válido o está incompleto.' }
  }
  return leerCopiaObjeto(doc)
}

/**
 * Igual que `leerCopia`, pero con la copia ya convertida en objeto (p. ej., una instantánea guardada
 * en el navegador): misma validación y mismas migraciones de formatos antiguos.
 */
export function leerCopiaObjeto(doc: unknown): Lectura {
  try {
    let o = objeto(doc, 'El archivo')
    if (o['formato'] !== FORMATO) throw new ErrorCopia('Este archivo no es una copia del glosario.')
    const version = o['schemaVersion']
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1)
      throw new ErrorCopia('La copia no indica una versión de formato válida.')
    if (version > VERSION_ESQUEMA)
      throw new ErrorCopia(
        `Esta copia se hizo con una versión más nueva de la app (formato ${version}; esta app lee hasta el ${VERSION_ESQUEMA}). Actualiza la app y vuelve a importarla.`,
      )
    const migradaDesde = version < VERSION_ESQUEMA ? version : null
    for (let v = version; v < VERSION_ESQUEMA; v++) {
      const migrar = MIGRACIONES[v]
      if (!migrar) throw new ErrorCopia(`No se sabe convertir copias del formato ${v}.`)
      o = migrar(o)
    }

    const d = objeto(o['datos'], 'Los datos')
    const datos: Datos = {
      terminos: lista(d, 'terminos').map(leerTermino),
      autores: lista(d, 'autores').map(leerAutor),
      obras: lista(d, 'obras').map(leerObra),
      ediciones: lista(d, 'ediciones').map(leerEdicion),
      definiciones: lista(d, 'definiciones').map(leerDefinicion),
      marcas: lista(d, 'marcas').map(leerMarca),
    }

    const vistos = new Set<Id>()
    for (const t of [...TABLAS, 'marcas'] as const) {
      for (const r of datos[t]) {
        if (vistos.has(r.id)) throw new ErrorCopia('El archivo tiene identificadores repetidos: parece dañado.')
        vistos.add(r.id)
      }
    }

    const recuentos = recuentosDe(datos)
    const declarados = objeto(o['recuentos'], 'Los recuentos')
    for (const [k, n] of Object.entries(recuentos)) {
      if (declarados[k] !== n) throw new ErrorCopia('Los recuentos del archivo no coinciden con su contenido: puede estar incompleto o dañado.')
    }

    const exportedAt = typeof o['exportedAt'] === 'string' ? o['exportedAt'] : ''
    const appVersion = typeof o['appVersion'] === 'string' ? o['appVersion'] : ''
    const copia: Copia = {
      formato: FORMATO,
      schemaVersion: VERSION_ESQUEMA,
      exportedAt,
      appVersion,
      recuentos,
      listas: leerListas(o['listas']),
      datos,
    }
    return { ok: true, copia, migradaDesde }
  } catch (err) {
    if (err instanceof ErrorCopia) return { ok: false, error: err.message }
    return { ok: false, error: 'El archivo no se puede leer como copia del glosario.' }
  }
}

/** Comprueba que los identificadores de la copia no choquen con los de otra tabla en este dispositivo. */
export function choqueDeTablas(local: Estado, datos: Datos): string | null {
  const tablaLocal = new Map<Id, Tabla>()
  for (const t of TABLAS) for (const id of local[t].keys()) tablaLocal.set(id, t)
  for (const m of local.marcas.values()) tablaLocal.set(m.id, m.tabla)
  for (const t of TABLAS) {
    for (const r of datos[t]) {
      const tl = tablaLocal.get(r.id)
      if (tl && tl !== t) return 'La copia tiene identificadores que en este dispositivo pertenecen a otra cosa: no se puede fusionar.'
    }
  }
  for (const m of datos.marcas) {
    const tl = tablaLocal.get(m.id)
    if (tl && tl !== m.tabla) return 'La copia tiene identificadores que en este dispositivo pertenecen a otra cosa: no se puede fusionar.'
  }
  return null
}
