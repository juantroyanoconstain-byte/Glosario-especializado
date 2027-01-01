/**
 * Lo guardado («crudo»): cómo se nombra cada cosa, cuándo dos registros son iguales y en qué estado está una ficha.
 * Funciones puras: no guardan nada ni miran el reloj.
 */
import type { IdLibro, Ref } from '../../dominio/biblia/libros'
import type { Id, Tabla } from '../../dominio/tipos'
import { APUNTES } from './tipos'
import type { Apunte, ClaveDeFicha, Crudo, Enlace, Marca, Modificable, Registro, TablaDeApuntes } from './tipos'

/** Todas las tablas de lo guardado: las cinco de fichas, las cinco de apuntes y las marcas. */
export const TABLAS_DEL_CRUDO = ['terminos', 'autores', 'obras', 'ediciones', 'definiciones', ...APUNTES, 'marcas'] as const

export function crudoVacio(): Modificable<Crudo> {
  return {
    clase: 'crudo',
    terminos: new Map(),
    autores: new Map(),
    obras: new Map(),
    ediciones: new Map(),
    definiciones: new Map(),
    enlaces: new Map(),
    versiculos: new Map(),
    familias: new Map(),
    expresiones: new Map(),
    capitulos: new Map(),
    marcas: new Map(),
  }
}

/** Otro igual, con sus propias tablas. Los registros son los mismos objetos: no se modifican nunca. */
export function clonar(c: Crudo): Modificable<Crudo> {
  return {
    clase: 'crudo',
    terminos: new Map(c.terminos),
    autores: new Map(c.autores),
    obras: new Map(c.obras),
    ediciones: new Map(c.ediciones),
    definiciones: new Map(c.definiciones),
    enlaces: new Map(c.enlaces),
    versiculos: new Map(c.versiculos),
    familias: new Map(c.familias),
    expresiones: new Map(c.expresiones),
    capitulos: new Map(c.capitulos),
    marcas: new Map(c.marcas),
  }
}

// ---------------------------------------------------------------------------
// Claves. «~» no cabe en un identificador: las de los apuntes no chocan con las de las fichas.
// ---------------------------------------------------------------------------

export const claveDeFicha = (tabla: Tabla, id: Id): ClaveDeFicha => `${tabla}:${id}`
export const claveDeApunte = <T extends TablaDeApuntes>(tabla: T, id: string): `${T}:${string}` => `${tabla}:${id}`
/** De «definiciones:<id>» a su tabla y su identificador; lo mismo, un apunte. */
export function partirClave<T extends Tabla | TablaDeApuntes>(clave: `${T}:${string}`): { tabla: T; id: string } {
  const i = clave.indexOf(':')
  return { tabla: clave.slice(0, i) as T, id: clave.slice(i + 1) }
}

export const idEnlace = (definicionId: Id, terminoId: Id): string => `${definicionId}~${terminoId}`
export function partirEnlace(id: string): { definicionId: Id; terminoId: Id } {
  const i = id.indexOf('~')
  return { definicionId: id.slice(0, i), terminoId: id.slice(i + 1) }
}
/** «t~lucas.1.2»; con otra forma de la palabra, «t~lucas.1.2~otra»: son dos apuntes distintos. */
export const idVersiculo = (terminoId: Id, { libro, capitulo, versiculo }: Ref, otraForma: boolean): string =>
  `${terminoId}~${libro}.${capitulo}.${versiculo}${otraForma ? '~otra' : ''}`
/** El mismo lazo, se diga en el orden que se diga. */
export const idFamilia = (x: Id, y: Id): string => (x < y ? `${x}~${y}` : `${y}~${x}`)
export const idExpresion = (expresionId: Id, palabraId: Id): string => `${expresionId}~${palabraId}`
export const idCapitulo = (libro: IdLibro, capitulo: number): string => `${libro}.${capitulo}`
/** El término en el que se enseña una definición de la que no consta ninguno. */
export const idProvisional = (definicionId: Id): Id => `p-${definicionId}`

// ---------------------------------------------------------------------------
// Los dos registros de una ficha
// ---------------------------------------------------------------------------

/** La existencia: lo que cambia al crear, mandar a la papelera, restaurar o unir. Su fecha es `existeEn`. */
export interface Existencia {
  existeEn: number
  borradoEn: number | null
  unidoA?: Id
}

export function existenciaDe({ existeEn, borradoEn, unidoA }: Existencia): Existencia {
  return unidoA === undefined ? { existeEn, borradoEn } : { existeEn, borradoEn, unidoA }
}

/** El contenido: todo lo demás. Su fecha es `actualizadoEn`. */
export function contenidoDe<F extends Registro>(ficha: F): Omit<F, keyof Existencia> {
  const { existeEn, borradoEn, unidoA, ...contenido } = ficha as F & Existencia
  return contenido
}

/** La ficha con el contenido de una versión y la existencia de otra. */
export function conExistencia<F extends Registro>(contenido: F, existencia: Existencia): F {
  // Quitar los tres campos de la existencia y ponerlos otra vez da el mismo tipo, pero eso el compilador no lo ve.
  return { ...contenidoDe(contenido), ...existenciaDe(existencia) } as F
}

// ---------------------------------------------------------------------------
// Igualdad y texto canónico
// ---------------------------------------------------------------------------

/** Orden entre dos textos, el mismo en todos los aparatos: no depende del idioma. */
export const porTexto = (a: string, b: string): number => (a === b ? 0 : a > b ? 1 : -1)

/** Cuándo dijo la versión 1 que esa definición era de ese término. Si no lo dijo, antes que cualquier fecha. */
export const segunV1 = (l: Enlace): number => l.segunV1 ?? -1

/**
 * De qué enlaces ya no vale lo que dijo la versión 1. Ella solo sabía de un término por definición: al pasarla a otro, dejaba de estar en
 * el de antes y de ser su preferida, aunque no lo apuntara. Vale lo último que dijo de cada una (en empate, el mayor identificador de
 * término), aunque ese enlace se haya quitado después.
 */
export function yaNoValeLaV1(enlaces: Iterable<Enlace>): (l: Enlace) => boolean {
  const ultimos = new Map<Id, Enlace>()
  for (const l of enlaces) {
    if (l.segunV1 === undefined) continue
    const otro = ultimos.get(l.definicionId)
    if (!otro || (segunV1(l) - segunV1(otro) || porTexto(l.terminoId, otro.terminoId)) > 0) ultimos.set(l.definicionId, l)
  }
  return (l) => l.segunV1 !== undefined && ultimos.get(l.definicionId)?.id !== l.id
}

/** Ese enlace sin la marca de preferida que trajera de la versión 1. La que se haya puesto en la 2 se queda. */
export const sinLaMarcaDeLaV1 = (l: Enlace): Enlace => (l.preferida && l.preferidaEn === 0 ? { ...l, preferida: false } : l)

/** ¿Dicen lo mismo? Un campo sin definir es como si no estuviera. No importa el orden de los campos. */
export function iguales(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  let campos = 0
  for (const k in x) {
    if (x[k] !== y[k] && !iguales(x[k], y[k])) return false
    if (x[k] !== undefined) campos++
  }
  // Si el otro tiene los mismos, no hay más que mirar. Es lo normal, y al juntar una copia entera se nota.
  for (const _ in y) campos--
  if (campos === 0) return true
  // No vale con pedírselo: todos los objetos contestan a «constructor», y un identificador puede llamarse así.
  for (const k in y) if (y[k] !== undefined && !Object.hasOwn(x, k)) return false
  return true
}

/**
 * Un texto único para cada valor: el JSON con las claves en orden, también las de dentro (una fecha, la lista de una
 * marca), y sin campos indefinidos. Desempata entre dos versiones con la misma fecha: por eso tiene que ser el mismo en
 * todos los aparatos, se escribieran los campos en el orden que se escribieran.
 */
export function textoCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(textoCanonico).join(',')}]`
  if (typeof valor !== 'object' || valor === null) return JSON.stringify(valor)
  const campos: string[] = []
  for (const [k, v] of Object.entries(valor).sort(([a], [b]) => porTexto(a, b))) {
    if (v !== undefined) campos.push(`${JSON.stringify(k)}:${textoCanonico(v)}`)
  }
  return `{${campos.join(',')}}`
}

/** Igualdad exacta de todo lo guardado, sin mirar en qué orden está. */
export function mismoCrudo(a: Crudo, b: Crudo): boolean {
  return TABLAS_DEL_CRUDO.every((t) => {
    const deA: ReadonlyMap<string, unknown> = a[t]
    const deB: ReadonlyMap<string, unknown> = b[t]
    if (deA.size !== deB.size) return false
    for (const [id, r] of deA) if (!deB.has(id) || !iguales(r, deB.get(id))) return false
    return true
  })
}

// ---------------------------------------------------------------------------
// En qué estado está una ficha, y desde cuándo
// ---------------------------------------------------------------------------

/**
 * - viva: sin tapar y con `borradoEn` nulo;
 * - papelera: sin tapar y con `borradoEn` puesto;
 * - tapada: hay una marca de su tabla con fecha igual o mayor que su existencia. No se ve, pero sigue guardada y viaja;
 * - vaciada: solo hay marca (la vació un aparato de la versión 1, o este nunca tuvo la ficha);
 * - ausente: ni ficha ni marca.
 */
export type EstadoGuardado = 'viva' | 'papelera' | 'tapada' | 'vaciada' | 'ausente'

export function estadoGuardado(c: Crudo, tabla: Tabla, id: Id): EstadoGuardado {
  const ficha: Registro | undefined = c[tabla].get(id)
  const marca = marcaDe(c, tabla, id)
  if (!ficha) return marca ? 'vaciada' : 'ausente'
  if (marca && marca.actualizadoEn >= ficha.existeEn) return 'tapada'
  return ficha.borradoEn === null ? 'viva' : 'papelera'
}

/** La marca de una ficha. Las hay de otra tabla con el mismo identificador (en una copia dañada): esas no cuentan. */
export function marcaDe(c: Crudo, tabla: Tabla, id: Id): Marca | undefined {
  const marca = c.marcas.get(id)
  return marca?.tabla === tabla ? marca : undefined
}

/**
 * ¿Se vació con otra ficha (una definición con su término, una edición con su documento) y nadie la ha usado después? No tiene
 * marca propia: va en la lista de la de la otra, con la fecha de existencia que tenía.
 */
export function vaciadaConOtra(c: Crudo, id: Id): boolean {
  for (const m of c.marcas.values()) {
    const vaciada = m.con?.[id]
    const ficha: Registro | undefined = c[m.tabla === 'obras' ? 'ediciones' : 'definiciones'].get(id)
    if (vaciada !== undefined && ficha && vaciada >= ficha.existeEn) return true
  }
  return false
}

/** Desde cuándo no está viva una ficha: la fecha de su marca o, en la papelera, la de su existencia. Si es ausente, desde siempre. */
export function borradaDesde(c: Crudo, tabla: Tabla, id: Id): number {
  const ficha: Registro | undefined = c[tabla].get(id)
  const marca = marcaDe(c, tabla, id)
  if (marca && !(ficha && ficha.existeEn > marca.actualizadoEn)) return marca.actualizadoEn
  return ficha ? ficha.existeEn : -Infinity
}

/** Quita las marcas más viejas que la existencia de su ficha: alguien la siguió usando después de vaciarla. */
export function sinMarcasViejas(c: Crudo): Crudo {
  const viejas: Id[] = []
  for (const m of c.marcas.values()) {
    const ficha: Registro | undefined = c[m.tabla].get(m.id)
    if (ficha && ficha.existeEn > m.actualizadoEn) viejas.push(m.id)
  }
  if (viejas.length === 0) return c
  const marcas = new Map(c.marcas)
  for (const id of viejas) marcas.delete(id)
  return { ...c, marcas }
}

/**
 * La fecha más alta de todo lo guardado. Es el suelo del reloj: lo normal es que lo que escribe un gesto del dueño lleve una
 * fecha mayor que esta, y así manda sobre todo lo que ese aparato conoce aunque su hora vaya atrasada (`ensayarAhora`).
 */
export function fechaMasAlta(c: Crudo): number {
  return fechaMasAltaHasta(c, Infinity)
}

/** Lo mismo, sin contar las que pasan de `tope`: las que puso un aparato con la hora adelantada. */
export function fechaMasAltaHasta(c: Crudo, tope: number): number {
  let alta = 0
  const mirar = (...fechas: (number | null | undefined)[]) => {
    for (const f of fechas) if (typeof f === 'number' && f > alta && f <= tope) alta = f
  }
  const fichas: ReadonlyMap<Id, Registro>[] = [c.terminos, c.autores, c.obras, c.ediciones, c.definiciones]
  for (const tabla of fichas) for (const r of tabla.values()) mirar(r.creadoEn, r.actualizadoEn, r.existeEn, r.borradoEn)
  for (const d of c.definiciones.values()) mirar(d.contenidoEn)
  for (const t of APUNTES) for (const a of (c[t] as ReadonlyMap<string, Apunte>).values()) mirar(a.actualizadoEn, a.borradoEn)
  for (const l of c.enlaces.values()) mirar(l.preferidaEn, l.segunV1)
  for (const m of c.marcas.values()) {
    mirar(m.borradoEn, m.actualizadoEn)
    for (const existeEn of Object.values(m.con ?? {})) mirar(existeEn)
  }
  return alta
}
