import { limpiarFecha } from '../dominio/fechas'
import { clave, limpiar, limpiarLargo } from '../dominio/normalizar'
import type {
  ClaseDefinicion,
  EstadoVerificacion,
  Id,
  Marca,
  Registro,
  RegistroPorTabla,
  Tabla,
} from '../dominio/tipos'
import {
  erroresAutor,
  erroresDefinicion,
  erroresEdicion,
  erroresObra,
  erroresTermino,
  type Problema,
} from '../dominio/validacion'
import { clonarEstado, mapa, vivos, type Estado } from './estado'
import { nombreRegistro, repararIntegridad } from './integridad'
import type { Reloj } from './reloj'

/** Errores de los campos de un formulario: se muestran junto a cada campo. */
export class ErrorValidacion extends Error {
  readonly problemas: Problema[]
  constructor(problemas: Problema[]) {
    super(problemas.map((p) => p.mensaje).join(' '))
    this.name = 'ErrorValidacion'
    this.problemas = problemas
  }
}

/** Error con un mensaje pensado para mostrarlo tal cual. */
export class ErrorOperacion extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'ErrorOperacion'
  }
}

export type Campos<T extends Tabla> = Omit<RegistroPorTabla[T], keyof Registro>
export type EntradaTermino = Campos<'terminos'>
export type EntradaAutor = Campos<'autores'>
export type EntradaObra = Campos<'obras'>
export type EntradaEdicion = Campos<'ediciones'>
export type EntradaDefinicion = Campos<'definiciones'>

export function nuevoId(): Id {
  return crypto.randomUUID()
}

// ---------------------------------------------------------------------------
// Limpieza de lo que llega de un formulario o de una copia
// ---------------------------------------------------------------------------

function textos(xs: unknown, excluir: string[] = []): string[] {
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

export function limpiarTermino(e: EntradaTermino): EntradaTermino {
  const nombre = limpiar(e.nombre)
  return { nombre, variantes: textos(e.variantes, [nombre]) }
}

export function limpiarAutor(e: EntradaAutor): EntradaAutor {
  return {
    nombre: limpiar(e.nombre),
    clase: e.clase === 'organizacion' ? 'organizacion' : 'persona',
    tipos: textos(e.tipos),
    notaFechas: limpiar(e.notaFechas),
  }
}

export function limpiarObra(e: EntradaObra): EntradaObra {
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

export function limpiarEdicion(e: EntradaEdicion): EntradaEdicion {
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

export function limpiarDefinicion(e: EntradaDefinicion): EntradaDefinicion {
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
// Escritura
// ---------------------------------------------------------------------------

export function igual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => igual(x, b[i]))
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const oa = a as Record<string, unknown>
    const ob = b as Record<string, unknown>
    const ka = Object.keys(oa).filter((k) => oa[k] !== undefined)
    const kb = Object.keys(ob).filter((k) => ob[k] !== undefined)
    return ka.length === kb.length && ka.every((k) => igual(oa[k], ob[k]))
  }
  return false
}

function sinCambios<T extends Tabla>(previo: RegistroPorTabla[T], campos: Campos<T>): boolean {
  const p = previo as unknown as Record<string, unknown>
  const c = campos as unknown as Record<string, unknown>
  return Object.keys(c).every((k) => igual(p[k], c[k]))
}

/** El registro que se va a modificar. Si ya no existe o está en la papelera, no se modifica (ni se resucita). */
export function registroEditable<T extends Tabla>(e: Estado, tabla: T, id: Id): RegistroPorTabla[T] {
  const previo = mapa(e, tabla).get(id)
  if (!previo) throw new ErrorOperacion('No se encontró lo que intentas modificar: quizá se borró en otra pestaña.')
  if (previo.borradoEn !== null) throw new ErrorOperacion('Está en la papelera: restáuralo antes de modificarlo.')
  return previo
}

/**
 * Dónde se escribe: `null`, un registro nuevo; un identificador, ese registro (que tiene que existir); o
 * `{ nuevo: id }`, un registro nuevo con un identificador dado de antemano (el formulario lo da al abrirse y lo
 * anota en su borrador local). Si ese ya existe, es que ya se había guardado (p. ej., se cortó la conexión justo
 * después y no llegó la respuesta): se modifica ese mismo, en vez de crear otro igual.
 */
export type Destino = Id | null | { nuevo: Id }

/** El identificador del registro al que va `destino`, si ya lo tiene. */
function idDe(destino: Destino): Id | null {
  return destino === null || typeof destino === 'string' ? destino : destino.nuevo
}

/** Cómo nombrar lo nuevo que se vuelve a guardar (y el pronombre para «restaurarlo»). */
const LO_NUEVO: Record<Tabla, [string, 'lo' | 'la']> = {
  terminos: ['El término nuevo', 'lo'],
  autores: ['El autor nuevo', 'lo'],
  obras: ['La obra nueva', 'la'],
  ediciones: ['La edición nueva', 'la'],
  definiciones: ['Esta definición', 'la'],
}

/**
 * Con qué identificador se crea el registro, o null si se modifica uno que ya existe. Lo nuevo que ya se había
 * guardado y después se mandó a la papelera no se resucita ni se repite: se explica qué hacer. Si se borró
 * definitivamente (al vaciar la papelera), su identificador ya no se usa: se crea con uno nuevo.
 */
function idParaCrear(e: Estado, tabla: Tabla, destino: Destino): Id | null {
  if (destino === null) return nuevoId()
  if (typeof destino === 'string') return null
  const previo = e[tabla].get(destino.nuevo)
  if (previo && previo.borradoEn !== null) {
    const [quien, lo] = LO_NUEVO[tabla]
    throw new ErrorOperacion(
      `${quien} ya se había guardado, pero después se mandó a la papelera, así que no se ha vuelto a guardar. Si ${lo} quieres, restáura${lo} desde la papelera y vuelve a pulsar «Guardar».`,
    )
  }
  if (previo) return null
  return e.marcas.has(destino.nuevo) ? nuevoId() : destino.nuevo
}

/** Crea o modifica un registro dentro de `e` (ver Destino). No toca nada si no hay cambios. */
function escribir<T extends Tabla>(e: Estado, tabla: T, destino: Destino, campos: Campos<T>, reloj: Reloj): RegistroPorTabla[T] {
  const m = mapa(e, tabla)
  const nuevo = idParaCrear(e, tabla, destino)
  if (nuevo !== null) {
    const ahora = reloj()
    const r = { id: nuevo, creadoEn: ahora, actualizadoEn: ahora, borradoEn: null, ...campos } as RegistroPorTabla[T]
    m.set(r.id, r)
    return r
  }
  const id = idDe(destino)!
  const previo = registroEditable(e, tabla, id)
  if (sinCambios(previo, campos)) return previo
  const r = { ...previo, ...campos, actualizadoEn: reloj(previo.actualizadoEn + 1) } as RegistroPorTabla[T]
  m.set(id, r)
  return r
}

const QUE_CAMPO: Record<Tabla, string> = {
  terminos: 'El término elegido',
  autores: 'El autor elegido',
  obras: 'La obra elegida',
  ediciones: 'La edición elegida',
  definiciones: 'La definición',
}

function exigirVivo(e: Estado, tabla: Tabla, id: Id): void {
  const r = e[tabla].get(id)
  if (!r) throw new ErrorOperacion(`${QUE_CAMPO[tabla]} ya no existe: quizá se borró en otra pestaña. Elige otro.`)
  if (r.borradoEn !== null) throw new ErrorOperacion(`${QUE_CAMPO[tabla]} está en la papelera: restáuralo o elige otro.`)
}

function validar(problemas: Problema[]): void {
  if (problemas.length > 0) throw new ErrorValidacion(problemas)
}

export function guardarTerminoEn(e: Estado, destino: Destino, entrada: EntradaTermino, reloj: Reloj): RegistroPorTabla['terminos'] {
  const campos = limpiarTermino(entrada)
  validar(erroresTermino(campos))
  return escribir(e, 'terminos', destino, campos, reloj)
}

export function guardarAutorEn(e: Estado, destino: Destino, entrada: EntradaAutor, reloj: Reloj): RegistroPorTabla['autores'] {
  const campos = limpiarAutor(entrada)
  validar(erroresAutor(campos))
  return escribir(e, 'autores', destino, campos, reloj)
}

export function guardarObraEn(e: Estado, destino: Destino, entrada: EntradaObra, reloj: Reloj): RegistroPorTabla['obras'] {
  const campos = limpiarObra(entrada)
  validar(erroresObra(campos))
  if (campos.autorId) exigirVivo(e, 'autores', campos.autorId)
  if (campos.promulgadoPorId) exigirVivo(e, 'autores', campos.promulgadoPorId)
  return escribir(e, 'obras', destino, campos, reloj)
}

export function guardarEdicionEn(e: Estado, destino: Destino, entrada: EntradaEdicion, reloj: Reloj): RegistroPorTabla['ediciones'] {
  const campos = limpiarEdicion(entrada)
  validar(erroresEdicion(campos))
  exigirVivo(e, 'obras', campos.obraId)
  const id = idDe(destino)
  if (id !== null) {
    const previa = e.ediciones.get(id)
    if (previa && previa.obraId !== campos.obraId && usada(e, 'ediciones', id).length > 0)
      throw new ErrorOperacion('Esta edición la usan definiciones de su obra: no se puede pasar a otra obra.')
  }
  return escribir(e, 'ediciones', destino, campos, reloj)
}

export function guardarDefinicionEn(
  e: Estado,
  destino: Destino,
  entrada: EntradaDefinicion,
  reloj: Reloj,
): RegistroPorTabla['definiciones'] {
  const campos = limpiarDefinicion(entrada)
  validar(erroresDefinicion({ ...campos, id: '', creadoEn: 0, actualizadoEn: 0, borradoEn: null }))
  if (!campos.terminoId) throw new ErrorValidacion([{ campo: 'termino', mensaje: 'Elige o escribe el término.' }])
  exigirVivo(e, 'terminos', campos.terminoId)
  if (campos.obraId) exigirVivo(e, 'obras', campos.obraId)
  if (campos.edicionId) {
    exigirVivo(e, 'ediciones', campos.edicionId)
    if (e.ediciones.get(campos.edicionId)?.obraId !== campos.obraId)
      throw new ErrorValidacion([{ campo: 'edicion', mensaje: 'La edición tiene que ser de la obra elegida.' }])
  }
  const registro = escribir(e, 'definiciones', destino, campos, reloj)
  if (registro.preferida) {
    const k = clave(registro.acepcion)
    for (const d of vivos(e, 'definiciones')) {
      if (d.id !== registro.id && d.preferida && d.terminoId === registro.terminoId && clave(d.acepcion) === k) {
        e.definiciones.set(d.id, { ...d, preferida: false, actualizadoEn: reloj(d.actualizadoEn + 1) })
      }
    }
  }
  return registro
}

/** Versiones que devuelven un estado nuevo (sin tocar el original). */
export function guardar<T extends Tabla>(
  e: Estado,
  tabla: T,
  id: Id | null,
  entrada: Campos<T>,
  reloj: Reloj,
): { nuevo: Estado; registro: RegistroPorTabla[T] } {
  const nuevo = clonarEstado(e)
  const fn = {
    terminos: guardarTerminoEn,
    autores: guardarAutorEn,
    obras: guardarObraEn,
    ediciones: guardarEdicionEn,
    definiciones: guardarDefinicionEn,
  }[tabla] as unknown as (e: Estado, id: Id | null, entrada: Campos<T>, reloj: Reloj) => RegistroPorTabla[T]
  const registro = fn(nuevo, id, entrada, reloj)
  return { nuevo, registro }
}

// ---------------------------------------------------------------------------
// Uso, papelera y restauración
// ---------------------------------------------------------------------------

/** Registros vivos que usan el indicado (y que impiden borrarlo). */
export function usada(e: Estado, tabla: Tabla, id: Id): { tabla: Tabla; registro: Registro }[] {
  const salida: { tabla: Tabla; registro: Registro }[] = []
  switch (tabla) {
    case 'autores':
      for (const o of vivos(e, 'obras'))
        if (o.autorId === id || o.promulgadoPorId === id) salida.push({ tabla: 'obras', registro: o })
      break
    case 'obras':
      for (const d of vivos(e, 'definiciones')) if (d.obraId === id) salida.push({ tabla: 'definiciones', registro: d })
      break
    case 'ediciones':
      for (const d of vivos(e, 'definiciones')) if (d.edicionId === id) salida.push({ tabla: 'definiciones', registro: d })
      break
    case 'terminos':
    case 'definiciones':
      break
  }
  return salida
}

function listaNombres(tabla: Tabla, rs: Registro[]): string {
  const nombres = rs.slice(0, 3).map((r) => `«${nombreRegistro(tabla, r)}»`)
  return nombres.join(', ') + (rs.length > 3 ? ` y ${rs.length - 3} más` : '')
}

/** Lo que se va a la papelera junto con el registro (sus definiciones, si es un término; sus ediciones sin uso, si es una obra). */
export function arrastrados(e: Estado, tabla: Tabla, id: Id): { tabla: Tabla; registro: Registro }[] {
  if (tabla === 'terminos')
    return vivos(e, 'definiciones')
      .filter((d) => d.terminoId === id)
      .map((registro) => ({ tabla: 'definiciones', registro }))
  if (tabla === 'obras')
    return vivos(e, 'ediciones')
      .filter((x) => x.obraId === id)
      .map((registro) => ({ tabla: 'ediciones', registro }))
  return []
}

export function mandarAPapelera(e: Estado, tabla: Tabla, id: Id, reloj: Reloj): { nuevo: Estado; arrastrados: number } {
  const r = e[tabla].get(id)
  if (!r) throw new ErrorOperacion('No se encontró: quizá ya se borró en otra pestaña.')
  if (r.borradoEn !== null) return { nuevo: e, arrastrados: 0 }
  const enUso = usada(e, tabla, id)
  if (enUso.length > 0) {
    const t = enUso[0]!.tabla
    const uno = enUso.length === 1
    const quien = t === 'obras' ? (uno ? 'la obra' : 'las obras') : uno ? 'la definición' : 'las definiciones'
    const que = tabla === 'autores' ? 'este autor: lo' : tabla === 'obras' ? 'esta obra: la' : 'esta edición: la'
    throw new ErrorOperacion(
      `No se puede borrar ${que} ${uno ? 'usa' : 'usan'} ${quien} ${listaNombres(t, enUso.map((x) => x.registro))}. ` +
        `${uno ? 'Cámbiala o bórrala' : 'Cámbialas o bórralas'} antes.`,
    )
  }
  const extra = arrastrados(e, tabla, id)
  const todos = [{ tabla, registro: r }, ...extra]
  const ahora = reloj(Math.max(...todos.map((x) => x.registro.actualizadoEn)) + 1)
  const nuevo = clonarEstado(e)
  for (const x of todos) {
    ;(mapa(nuevo, x.tabla) as Map<Id, Registro>).set(x.registro.id, { ...x.registro, borradoEn: ahora, actualizadoEn: ahora })
  }
  return { nuevo, arrastrados: extra.length }
}

/**
 * Restaura un registro de la papelera junto con lo que se fue con él (mismo momento de borrado)
 * y con lo que necesita para estar completo (su término, su obra, su autor…).
 */
export function restaurar(e: Estado, tabla: Tabla, id: Id, reloj: Reloj): { nuevo: Estado; avisos: string[] } {
  const r = e[tabla].get(id)
  if (!r) throw new ErrorOperacion('No se encontró en la papelera.')
  if (r.borradoEn === null) return { nuevo: e, avisos: [] }
  const nuevo = clonarEstado(e)
  const cuando = r.borradoEn
  const juntos: { tabla: Tabla; registro: Registro }[] = [{ tabla, registro: r }]
  if (tabla === 'terminos') {
    for (const d of nuevo.definiciones.values())
      if (d.terminoId === id && d.borradoEn === cuando) juntos.push({ tabla: 'definiciones', registro: d })
  }
  if (tabla === 'obras') {
    for (const x of nuevo.ediciones.values()) if (x.obraId === id && x.borradoEn === cuando) juntos.push({ tabla: 'ediciones', registro: x })
  }
  for (const x of juntos) {
    let restaurado = { ...x.registro, borradoEn: null, actualizadoEn: reloj(x.registro.actualizadoEn + 1) } as Registro
    if (x.tabla === 'definiciones') {
      const d = restaurado as RegistroPorTabla['definiciones']
      const k = clave(d.acepcion)
      const otraPreferida = vivos(nuevo, 'definiciones').some(
        (o) => o.id !== d.id && o.preferida && o.terminoId === d.terminoId && clave(o.acepcion) === k,
      )
      if (d.preferida && otraPreferida) restaurado = { ...d, preferida: false } as RegistroPorTabla['definiciones']
    }
    ;(mapa(nuevo, x.tabla) as Map<Id, Registro>).set(x.registro.id, restaurado)
  }
  const avisos = repararIntegridad(nuevo, reloj)
  return { nuevo, avisos }
}

/** Vacía la papelera: los registros se borran definitivamente y queda una marca mínima de cada uno. */
export function vaciarPapelera(e: Estado, reloj: Reloj): { nuevo: Estado; borrados: number; avisos: string[] } {
  const nuevo = clonarEstado(e)
  // Red de seguridad: si algo vivo apunta a algo de la papelera, eso se restaura en vez de borrarse.
  const avisos = repararIntegridad(nuevo, reloj)
  let borrados = 0
  for (const tabla of ['definiciones', 'ediciones', 'obras', 'autores', 'terminos'] as const) {
    for (const r of [...mapa(nuevo, tabla).values()]) {
      if (r.borradoEn === null) continue
      const marca: Marca = { id: r.id, tabla, borradoEn: r.borradoEn, actualizadoEn: r.actualizadoEn }
      nuevo.marcas.set(r.id, marca)
      mapa(nuevo, tabla).delete(r.id)
      borrados++
    }
  }
  return { nuevo, borrados, avisos }
}
