/**
 * CONGELADO. El lector de las copias de formato 1, tal como lo publicó la app 1.0.0 (docs/formato-exportacion.md): lo
 * que comprueba, lo que arregla al leer y lo que dice cuando rechaza una copia.
 *
 * Hace falta para siempre: las copias y las instantáneas de entonces se leen así, y después pasan a los datos de hoy
 * (`desdeV1`). Por eso lleva dentro su limpieza y sus reglas de entonces, en vez de tomar las de los formularios, que
 * cambiarán con la app: una copia que la 1.0.0 daba por buena tiene que seguir entrando igual.
 * tests/unit/v1-lector.test.ts lo compara con el código publicado.
 */
import { limpiarFecha, validarFecha, esFechaISO } from '../../dominio/fechas'
import { clave, limpiar, limpiarLargo, urlSegura } from '../../dominio/normalizar'
import type { ClaseDefinicion, EstadoVerificacion, Fecha, Id, Listas, Tabla } from '../../dominio/tipos'
import type { AutorV1, CopiaV1, DatosV1, DefinicionV1, EdicionV1, MarcaV1, ObraV1, RecuentosCopiaV1, RegistroV1, TerminoV1 } from './tipos'

export const FORMATO = 'glosario-espiritual'
const VERSION = 1

const TABLAS: readonly Tabla[] = ['terminos', 'autores', 'obras', 'ediciones', 'definiciones']

export type LecturaV1 = { ok: true; copia: CopiaV1; migradaDesde: number | null } | { ok: false; error: string }

// ---------------------------------------------------------------------------
// Lo que la 1.0.0 arreglaba al leer (su operaciones.ts)
// ---------------------------------------------------------------------------

type Campos<R> = Omit<R, keyof RegistroV1>

function sinRepetir(xs: unknown, excluir: string[] = []): string[] {
  if (!Array.isArray(xs)) return []
  const vistos = new Set(excluir.map(clave))
  const salida: string[] = []
  for (const x of xs) {
    const v = limpiar(x)
    const k = clave(v)
    if (v && !vistos.has(k)) {
      vistos.add(k)
      salida.push(v)
    }
  }
  return salida
}

function idONull(x: unknown): Id | null {
  return typeof x === 'string' && x.trim() !== '' ? x.trim() : null
}

const CLASES: readonly ClaseDefinicion[] = ['formal', 'ensenanza', 'sin']
const ESTADOS: readonly EstadoVerificacion[] = ['verificada', 'por-cotejar', 'sin-verificar']

function limpiarTermino(e: Campos<TerminoV1>): Campos<TerminoV1> {
  const nombre = limpiar(e.nombre)
  return { nombre, variantes: sinRepetir(e.variantes, [nombre]) }
}

function limpiarAutor(e: Campos<AutorV1>): Campos<AutorV1> {
  return {
    nombre: limpiar(e.nombre),
    clase: e.clase === 'organizacion' ? 'organizacion' : 'persona',
    tipos: sinRepetir(e.tipos),
    notaFechas: limpiar(e.notaFechas),
  }
}

function limpiarObra(e: Campos<ObraV1>): Campos<ObraV1> {
  return {
    titulo: limpiar(e.titulo),
    autorId: idONull(e.autorId),
    promulgadoPorId: idONull(e.promulgadoPorId),
    tipoDocumento: limpiar(e.tipoDocumento),
    fecha: limpiarFecha(e.fecha),
    notaFecha: limpiarLargo(e.notaFecha),
    idiomaOriginal: limpiar(e.idiomaOriginal),
    url: limpiar(e.url),
  }
}

function limpiarEdicion(e: Campos<EdicionV1>): Campos<EdicionV1> {
  return {
    obraId: limpiar(e.obraId),
    titulo: limpiar(e.titulo),
    traductor: limpiar(e.traductor),
    editorial: limpiar(e.editorial),
    lugar: limpiar(e.lugar),
    anio: limpiar(e.anio),
    detalles: limpiar(e.detalles),
    url: limpiar(e.url),
  }
}

function limpiarDefinicion(e: Campos<DefinicionV1>): Campos<DefinicionV1> {
  return {
    terminoId: limpiar(e.terminoId),
    acepcion: limpiar(e.acepcion),
    obraId: idONull(e.obraId),
    edicionId: idONull(e.edicionId),
    cita: limpiarLargo(e.cita),
    textoOriginal: limpiarLargo(e.textoOriginal),
    localizacion: limpiar(e.localizacion),
    pagina: limpiar(e.pagina),
    fecha: limpiarFecha(e.fecha),
    clase: CLASES.includes(e.clase) ? e.clase : 'sin',
    url: limpiar(e.url),
    fechaConsulta: limpiar(e.fechaConsulta),
    tomadaDe: limpiarLargo(e.tomadaDe),
    estado: ESTADOS.includes(e.estado) ? e.estado : 'sin-verificar',
    fechaVerificacion: limpiar(e.fechaVerificacion),
    cotejadaCon: limpiarLargo(e.cotejadaCon),
    notaVerificacion: limpiarLargo(e.notaVerificacion),
    miNota: limpiarLargo(e.miNota),
    preferida: e.preferida === true,
  }
}

// ---------------------------------------------------------------------------
// Lo que la 1.0.0 no dejaba guardar (su validacion.ts). Cada frase es la que leía el dueño.
// ---------------------------------------------------------------------------

function erroresTermino(t: Campos<TerminoV1>): string[] {
  return t.nombre.trim() ? [] : ['Escribe el término.']
}

function erroresAutor(a: Campos<AutorV1>): string[] {
  return a.nombre.trim() ? [] : ['Escribe el nombre del autor u organización.']
}

function erroresObra(o: Campos<ObraV1>): string[] {
  const p: string[] = []
  if (!o.titulo.trim()) p.push('Escribe el título de la obra.')
  if (!urlSegura(o.url)) p.push('La URL debe empezar por http:// o https://.')
  const e = validarFecha(o.fecha)
  if (e) p.push(e)
  return p
}

function erroresEdicion(e: Campos<EdicionV1>): string[] {
  const p: string[] = []
  if (!e.titulo.trim() && !e.traductor.trim() && !e.editorial.trim()) p.push('Indica al menos el título, el traductor o la editorial de la edición.')
  if (!urlSegura(e.url)) p.push('La URL debe empezar por http:// o https://.')
  return p
}

function erroresDefinicion(def: Campos<DefinicionV1>): string[] {
  const p: string[] = []
  if (!urlSegura(def.url)) p.push('La URL debe empezar por http:// o https://.')
  if (def.fechaConsulta && !esFechaISO(def.fechaConsulta)) p.push('La fecha de consulta no es válida.')
  const errorFecha = validarFecha(def.fecha)
  if (errorFecha) p.push(errorFecha)
  if (def.estado === 'verificada') {
    if (!esFechaISO(def.fechaVerificacion)) p.push('Para marcarla como verificada, indica la fecha del cotejo.')
    if (!def.cotejadaCon.trim()) p.push('Para marcarla como verificada, indica con qué la cotejaste.')
    if (def.tomadaDe.trim()) p.push('Una cita tomada de segunda mano no puede marcarse como verificada hasta cotejarla en el original.')
  } else if (def.fechaVerificacion && !esFechaISO(def.fechaVerificacion)) {
    p.push('La fecha de verificación no es válida.')
  }
  return p
}

// ---------------------------------------------------------------------------
// Lectura y validación (su copias.ts)
// ---------------------------------------------------------------------------

class ErrorCopia extends Error {}

const ID = /^[0-9A-Za-z][0-9A-Za-z_-]{0,99}$/

function idValido(x: unknown): x is Id {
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

function base(o: Obj, donde: string): RegistroV1 {
  const id = identificador(o['id'], donde)
  const creadoEn = numero(o, 'creadoEn', donde)
  const actualizadoEn = numero(o, 'actualizadoEn', donde)
  const b = o['borradoEn']
  if (b !== undefined && b !== null && (typeof b !== 'number' || !Number.isFinite(b) || b < 0))
    throw new ErrorCopia(`${donde}: la fecha de borrado no es válida.`)
  return { id, creadoEn, actualizadoEn, borradoEn: typeof b === 'number' ? b : null }
}

function sinErrores(problemas: string[], donde: string): void {
  if (problemas.length > 0) throw new ErrorCopia(`${donde}: ${problemas.join(' ')}`)
}

function comprobarUrl(url: string, donde: string): void {
  if (!urlSegura(url)) throw new ErrorCopia(`${donde}: tiene un enlace no permitido (solo se aceptan enlaces http:// o https://).`)
}

function leerTermino(x: unknown, i: number): TerminoV1 {
  const donde = `Término n.º ${i + 1}`
  const o = objeto(x, donde)
  const campos = limpiarTermino({ nombre: texto(o, 'nombre', donde), variantes: textos(o, 'variantes', donde) })
  sinErrores(erroresTermino(campos), donde)
  return { ...base(o, donde), ...campos }
}

function leerAutor(x: unknown, i: number): AutorV1 {
  const donde = `Autor n.º ${i + 1}`
  const o = objeto(x, donde)
  const clase = o['clase']
  if (clase !== 'persona' && clase !== 'organizacion') throw new ErrorCopia(`${donde}: debe ser persona u organización.`)
  const campos = limpiarAutor({ nombre: texto(o, 'nombre', donde), clase, tipos: textos(o, 'tipos', donde), notaFechas: texto(o, 'notaFechas', donde) })
  sinErrores(erroresAutor(campos), donde)
  return { ...base(o, donde), ...campos }
}

function leerObra(x: unknown, i: number): ObraV1 {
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

function leerEdicion(x: unknown, i: number): EdicionV1 {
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

function leerDefinicion(x: unknown, i: number): DefinicionV1 {
  const donde = `Definición n.º ${i + 1}`
  const o = objeto(x, donde)
  const clase = o['clase'] ?? 'sin'
  if (!CLASES.includes(clase as ClaseDefinicion)) throw new ErrorCopia(`${donde}: la clase no es válida.`)
  const estado = o['estado'] ?? 'sin-verificar'
  if (!ESTADOS.includes(estado as EstadoVerificacion)) throw new ErrorCopia(`${donde}: el estado no es válido.`)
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
    clase: clase as ClaseDefinicion,
    url,
    fechaConsulta: texto(o, 'fechaConsulta', donde),
    tomadaDe: texto(o, 'tomadaDe', donde),
    estado: estado as EstadoVerificacion,
    fechaVerificacion: texto(o, 'fechaVerificacion', donde),
    cotejadaCon: texto(o, 'cotejadaCon', donde),
    notaVerificacion: texto(o, 'notaVerificacion', donde),
    miNota: texto(o, 'miNota', donde),
    preferida,
  })
  const registro: DefinicionV1 = { ...base(o, donde), ...campos }
  sinErrores(erroresDefinicion(registro), donde)
  return registro
}

function leerMarca(x: unknown, i: number): MarcaV1 {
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

function recuentosDe(d: DatosV1): RecuentosCopiaV1 {
  return {
    terminos: d.terminos.length,
    autores: d.autores.length,
    obras: d.obras.length,
    ediciones: d.ediciones.length,
    definiciones: d.definiciones.length,
    marcas: d.marcas.length,
  }
}

/** Lee y comprueba el texto de una copia de formato 1. Si algo no cuadra, la rechaza entera y dice por qué. */
export function leerCopiaV1(textoArchivo: string): LecturaV1 {
  let doc: unknown
  try {
    doc = JSON.parse(textoArchivo.replace(/^\uFEFF/, ''))
  } catch {
    return { ok: false, error: 'El archivo no se puede leer como copia del glosario: no es un JSON válido o está incompleto.' }
  }
  return leerCopiaV1Objeto(doc)
}

/** Lo mismo, con la copia ya convertida en objeto (una instantánea guardada en el navegador). */
export function leerCopiaV1Objeto(doc: unknown): LecturaV1 {
  try {
    const o = objeto(doc, 'El archivo')
    if (o['formato'] !== FORMATO) throw new ErrorCopia('Este archivo no es una copia del glosario.')
    const version = o['schemaVersion']
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1)
      throw new ErrorCopia('La copia no indica una versión de formato válida.')
    if (version > VERSION)
      throw new ErrorCopia(
        `Esta copia se hizo con una versión más nueva de la app (formato ${version}; esta app lee hasta el ${VERSION}). Actualiza la app y vuelve a importarla.`,
      )

    const d = objeto(o['datos'], 'Los datos')
    const datos: DatosV1 = {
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
    const copia: CopiaV1 = { formato: FORMATO, schemaVersion: VERSION, exportedAt, appVersion, recuentos, listas: leerListas(o['listas']), datos }
    // No hubo nunca un formato anterior al 1: una copia de formato 1 no viene de ninguno.
    return { ok: true, copia, migradaDesde: null }
  } catch (err) {
    if (err instanceof ErrorCopia) return { ok: false, error: err.message }
    return { ok: false, error: 'El archivo no se puede leer como copia del glosario.' }
  }
}
