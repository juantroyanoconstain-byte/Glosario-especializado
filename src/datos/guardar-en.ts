/**
 * Lo que se escribe en los formularios de término, autor, obra, edición y definición: se limpia, se comprueba y se pone en un
 * clon de lo que se ve. Aquí no se guarda nada ni se ponen fechas: de lo que cambió en el clon sale la escritura
 * (`escrituraDeFormulario`, en nucleo/formularios.ts), y la fecha la pone quien la guarda (repositorio.ts).
 *
 * Todo lo demás que hace el dueño (la papelera, unir, la preferida, los versículos…) son gestos: nucleo/gestos.ts.
 */
import { limpiarFecha } from '../dominio/fechas'
import { clave, limpiar, limpiarLargo } from '../dominio/normalizar'
import type { ClaseDefinicion, EstadoVerificacion, Id, Tabla } from '../dominio/tipos'
import { erroresAutor, erroresDefinicion, erroresEdicion, erroresObra, erroresTermino, type Problema } from '../dominio/validacion'
import { ErrorOperacion, ErrorValidacion } from './error-operacion'
import { idEnlace } from './nucleo/crudo'
import type { Campos, Gesto } from './nucleo/escritura'
import { clonarVisto, escrituraDeFormulario, idParaCrear } from './nucleo/formularios'
import { EN_LA_PAPELERA } from './nucleo/gestos'
import { idValido } from './nucleo/limites'
import type { Crudo, Estado, FichaPorTabla, Modificable, Registro } from './nucleo/tipos'

/** Donde escribe un formulario: un clon de lo que se ve, solo suyo. */
export interface Clon extends Modificable<Estado> {
  /** Lo guardado, que solo se mira para saber si un identificador ya está usado, y de dónde salen los nuevos. */
  readonly crudo: Crudo
  readonly nuevoId: () => Id
}

export type EntradaTermino = Campos<'terminos'>
export type EntradaAutor = Campos<'autores'>
export type EntradaObra = Campos<'obras'>
export type EntradaEdicion = Campos<'ediciones'>
export type EntradaDefinicion = Omit<Campos<'definiciones'>, 'contenidoEn'> & {
  /** Todos sus términos: de los que se ven y no están aquí, se quita. */
  terminos: readonly EnTermino[]
}
export interface EnTermino {
  id: Id
  /** ¿Es la preferida de ese término (y de su acepción)? La que lo era deja de serlo sola. */
  preferida: boolean
}

export interface EntradaPorTabla {
  terminos: EntradaTermino
  autores: EntradaAutor
  obras: EntradaObra
  ediciones: EntradaEdicion
  definiciones: EntradaDefinicion
}

export function nuevoId(): Id {
  return crypto.randomUUID()
}

/** Lo que cambia un formulario en su clon, como un gesto más: se ensaya, se guarda y se sabe qué ha cambiado igual que con los demás. */
export function gestoDeFormulario(cambia: (e: Clon) => void): Gesto {
  return (crudo, calculo, nuevoId) => {
    const e: Clon = { ...clonarVisto(calculo.visto), crudo, nuevoId }
    cambia(e)
    return escrituraDeFormulario(crudo, calculo, e)
  }
}

// ---------------------------------------------------------------------------
// Limpieza
// ---------------------------------------------------------------------------

function textos(xs: readonly string[], excluir: readonly string[] = []): string[] {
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

const idONull = (x: Id | null): Id | null => limpiar(x) || null

const CLASES: readonly ClaseDefinicion[] = ['formal', 'ensenanza', 'sin']
const ESTADOS: readonly EstadoVerificacion[] = ['verificada', 'por-cotejar', 'sin-verificar']

const limpiarTermino = (e: EntradaTermino): EntradaTermino => {
  const nombre = limpiar(e.nombre)
  return { nombre, variantes: textos(e.variantes, [nombre]) }
}

const limpiarAutor = (e: EntradaAutor): EntradaAutor => ({
  nombre: limpiar(e.nombre),
  clase: e.clase === 'organizacion' ? 'organizacion' : 'persona',
  tipos: textos(e.tipos),
  notaFechas: limpiar(e.notaFechas),
})

const limpiarObra = (e: EntradaObra): EntradaObra => ({
  titulo: limpiar(e.titulo),
  autorId: idONull(e.autorId),
  promulgadoPorId: idONull(e.promulgadoPorId),
  tipoDocumento: limpiar(e.tipoDocumento),
  fecha: limpiarFecha(e.fecha),
  notaFecha: limpiarLargo(e.notaFecha),
  idiomaOriginal: limpiar(e.idiomaOriginal),
  url: limpiar(e.url),
})

const limpiarEdicion = (e: EntradaEdicion): EntradaEdicion => ({
  obraId: limpiar(e.obraId),
  titulo: limpiar(e.titulo),
  traductor: limpiar(e.traductor),
  editorial: limpiar(e.editorial),
  lugar: limpiar(e.lugar),
  anio: limpiar(e.anio),
  detalles: limpiar(e.detalles),
  url: limpiar(e.url),
})

const limpiarDefinicion = (e: EntradaDefinicion): Omit<EntradaDefinicion, 'terminos'> => ({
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
})

// ---------------------------------------------------------------------------
// Dónde se escribe
// ---------------------------------------------------------------------------

const fichasDe = <T extends Tabla>(e: Estado, tabla: T): ReadonlyMap<Id, FichaPorTabla[T]> => e[tabla] as ReadonlyMap<Id, FichaPorTabla[T]>

/** La ficha que se va a cambiar. Si ya no está o está en la papelera, no se cambia (ni se resucita). */
export function registroEditable<T extends Tabla>(e: Estado, tabla: T, id: Id): FichaPorTabla[T] {
  const ficha = fichasDe(e, tabla).get(id)
  if (!ficha) throw new ErrorOperacion('No se encontró lo que intentas modificar: quizá se borró en otra pestaña.')
  if (ficha.borradoEn !== null) throw new ErrorOperacion(EN_LA_PAPELERA)
  return ficha
}

/**
 * Dónde se escribe: `null`, una ficha nueva; un identificador, esa ficha (que tiene que existir); o `{ nuevo: id }`, una ficha
 * nueva con un identificador dado de antemano (el formulario lo da al abrirse y lo anota en su borrador local). Si ese ya está
 * guardado, es que ya se había guardado (p. ej., se cortó la conexión justo después y no llegó la respuesta): se escribe sobre
 * esa misma, en vez de crear otra igual (`idParaCrear`).
 */
export type Destino = Id | null | { nuevo: Id }

/** La ficha en la que se escribe y, si ya se ve, cómo está. Se ve también en la papelera, si se fue con su término o su obra. */
function buscar<T extends Tabla>(e: Clon, tabla: T, destino: Destino): { id: Id; previa: FichaPorTabla[T] | undefined } {
  if (typeof destino === 'string') return { id: destino, previa: registroEditable(e, tabla, destino) }
  // Uno que no sirva (de un borrador local estropeado) se guardaría, y la copia siguiente no se podría leer.
  const id = idParaCrear(e.crudo, destino && idValido(destino.nuevo) ? destino.nuevo : null, e.nuevoId)
  return { id, previa: fichasDe(e, tabla).get(id) }
}

/** Pone los campos en el clon. Las fechas de una ficha nueva son de relleno: las de verdad se ponen al guardar. */
function escribir<T extends Tabla>(e: Clon, tabla: T, id: Id, previa: FichaPorTabla[T] | undefined, campos: Campos<T>): void {
  const base = previa ?? { id, creadoEn: 0, actualizadoEn: 0, existeEn: 0, borradoEn: null }
  const fichas: Map<Id, Registro> = e[tabla]
  fichas.set(id, { ...base, ...campos })
}

const LO_ELEGIDO: Record<Exclude<Tabla, 'definiciones'>, readonly [cual: string, restauralo: string, otro: string]> = {
  terminos: ['El término elegido', 'restáuralo', 'otro'],
  autores: ['El autor elegido', 'restáuralo', 'otro'],
  obras: ['La obra elegida', 'restáurala', 'otra'],
  ediciones: ['La edición elegida', 'restáurala', 'otra'],
}

/**
 * Lo que se elige en el formulario tiene que verse. Lo que la ficha ya tenía (`antes`) no se vuelve a exigir: si se fue con ello a
 * la papelera, guardar sin cambios no es un error, y si hay cambios ya dice quien guarda que está en ella.
 */
function exigirElegido(e: Clon, tabla: Exclude<Tabla, 'definiciones'>, id: Id | null, antes: Id | null | undefined): void {
  if (id === null || id === antes) return
  const ficha = e[tabla].get(id)
  const [cual, restauralo, otro] = LO_ELEGIDO[tabla]
  if (!ficha) throw new ErrorOperacion(`${cual} ya no existe: quizá se borró en otra pestaña. Elige ${otro}.`)
  if (ficha.borradoEn !== null) throw new ErrorOperacion(`${cual} está en la papelera: ${restauralo} o elige ${otro}.`)
}

function validar(problemas: Problema[]): void {
  if (problemas.length > 0) throw new ErrorValidacion(problemas)
}

// ---------------------------------------------------------------------------
// Los cinco formularios. Devuelven el identificador de la ficha: cómo ha quedado se mira en el clon.
// ---------------------------------------------------------------------------

export function guardarTerminoEn(e: Clon, destino: Destino, entrada: EntradaTermino): Id {
  const { id, previa } = buscar(e, 'terminos', destino)
  const campos = limpiarTermino(entrada)
  validar(erroresTermino(campos))
  escribir(e, 'terminos', id, previa, campos)
  return id
}

export function guardarAutorEn(e: Clon, destino: Destino, entrada: EntradaAutor): Id {
  const { id, previa } = buscar(e, 'autores', destino)
  const campos = limpiarAutor(entrada)
  validar(erroresAutor(campos))
  escribir(e, 'autores', id, previa, campos)
  return id
}

export function guardarObraEn(e: Clon, destino: Destino, entrada: EntradaObra): Id {
  const { id, previa } = buscar(e, 'obras', destino)
  const campos = limpiarObra(entrada)
  validar(erroresObra(campos))
  exigirElegido(e, 'autores', campos.autorId, previa?.autorId)
  exigirElegido(e, 'autores', campos.promulgadoPorId, previa?.promulgadoPorId)
  escribir(e, 'obras', id, previa, campos)
  return id
}

export function guardarEdicionEn(e: Clon, destino: Destino, entrada: EntradaEdicion): Id {
  const { id, previa } = buscar(e, 'ediciones', destino)
  const campos = limpiarEdicion(entrada)
  validar(erroresEdicion(campos))
  exigirElegido(e, 'obras', campos.obraId, previa?.obraId)
  const cambiaDeObra = previa !== undefined && previa.obraId !== campos.obraId
  if (cambiaDeObra && [...e.definiciones.values()].some((d) => d.borradoEn === null && d.edicionId === id))
    throw new ErrorOperacion('Esta edición la usan definiciones de su obra: no se puede pasar a otra obra.')
  escribir(e, 'ediciones', id, previa, campos)
  return id
}

export function guardarDefinicionEn(e: Clon, destino: Destino, entrada: EntradaDefinicion): Id {
  const { id, previa } = buscar(e, 'definiciones', destino)
  const campos = limpiarDefinicion(entrada)
  validar(erroresDefinicion(campos))
  if (entrada.terminos.length === 0) throw new ErrorValidacion([{ campo: 'termino', mensaje: 'Elige o escribe el término.' }])
  for (const t of entrada.terminos) exigirElegido(e, 'terminos', t.id, estaPuesta(e, id, t.id) ? t.id : null)
  exigirElegido(e, 'obras', campos.obraId, previa?.obraId)
  exigirElegido(e, 'ediciones', campos.edicionId, previa?.edicionId)
  if (campos.edicionId !== null && e.ediciones.get(campos.edicionId)?.obraId !== campos.obraId)
    throw new ErrorValidacion([{ campo: 'edicion', mensaje: 'La edición tiene que ser de la obra elegida.' }])
  escribir(e, 'definiciones', id, previa, campos)
  dejarEn(e, id, entrada.terminos)
  return id
}

const estaPuesta = (e: Clon, definicionId: Id, terminoId: Id): boolean => e.enlaces.get(idEnlace(definicionId, terminoId))?.borradoEn === null

/** Deja la definición en esos términos. De los que no se ven, el formulario no sabe nada: no se le quitan. */
function dejarEn(e: Clon, definicionId: Id, terminos: readonly EnTermino[]): void {
  const quedan = new Set(terminos.map((t) => t.id))
  for (const l of [...e.enlaces.values()]) {
    if (l.definicionId === definicionId && l.borradoEn === null && !quedan.has(l.terminoId) && e.terminos.get(l.terminoId)?.borradoEn === null) e.enlaces.delete(l.id)
  }
  for (const { id: terminoId, preferida } of terminos) {
    const id = idEnlace(definicionId, terminoId)
    const puesto = estaPuesta(e, definicionId, terminoId) ? e.enlaces.get(id) : undefined
    // Uno que ya dice lo mismo se queda como está: así, guardar sin cambios no escribe nada.
    if (puesto?.preferida === preferida) continue
    const nuevo = { id, definicionId, terminoId, nombre: '', actualizadoEn: 0, borradoEn: null, preferidaEn: 0 }
    e.enlaces.set(id, { ...(puesto ?? nuevo), preferida })
  }
}

/** El de cada tabla: para guardar una ficha suelta. */
export const guardarEn: { readonly [T in Tabla]: (e: Clon, destino: Destino, entrada: EntradaPorTabla[T]) => Id } = {
  terminos: guardarTerminoEn,
  autores: guardarAutorEn,
  obras: guardarObraEn,
  ediciones: guardarEdicionEn,
  definiciones: guardarDefinicionEn,
}
