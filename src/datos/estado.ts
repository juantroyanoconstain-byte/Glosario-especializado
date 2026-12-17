import { TABLAS, type Datos, type Id, type Marca, type Registro, type RegistroPorTabla, type Tabla } from '../dominio/tipos'
import type { Fuentes } from '../dominio/validacion'

/**
 * Datos en memoria: un mapa por tabla (vivos y en la papelera) más las marcas de borrado.
 * Los registros se tratan como inmutables: cada cambio crea un objeto nuevo.
 */
export type Mapas = { [T in Tabla]: Map<Id, RegistroPorTabla[T]> }

export interface Estado extends Mapas {
  marcas: Map<Id, Marca>
}

export type RegistroDe<T extends Tabla> = RegistroPorTabla[T]

/** Un registro para guardar, con su tabla. */
export type Poner = { [T in Tabla]: { tabla: T; registro: RegistroPorTabla[T] } }[Tabla]

/** Lista de cambios que se aplican juntos: en la base de datos (en una sola transacción) y en memoria. */
export interface Cambios {
  poner: Poner[]
  quitar: { tabla: Tabla; id: Id }[]
  ponerMarcas: Marca[]
  quitarMarcas: Id[]
}

export function cambiosVacios(): Cambios {
  return { poner: [], quitar: [], ponerMarcas: [], quitarMarcas: [] }
}

export function hayCambios(c: Cambios): boolean {
  return c.poner.length + c.quitar.length + c.ponerMarcas.length + c.quitarMarcas.length > 0
}

export function unirCambios(a: Cambios, b: Cambios): Cambios {
  return {
    poner: [...a.poner, ...b.poner],
    quitar: [...a.quitar, ...b.quitar],
    ponerMarcas: [...a.ponerMarcas, ...b.ponerMarcas],
    quitarMarcas: [...a.quitarMarcas, ...b.quitarMarcas],
  }
}

export function estadoVacio(): Estado {
  return {
    terminos: new Map(),
    autores: new Map(),
    obras: new Map(),
    ediciones: new Map(),
    definiciones: new Map(),
    marcas: new Map(),
  }
}

export function estadoDesdeDatos(d: Datos): Estado {
  const e = estadoVacio()
  for (const r of d.terminos) e.terminos.set(r.id, r)
  for (const r of d.autores) e.autores.set(r.id, r)
  for (const r of d.obras) e.obras.set(r.id, r)
  for (const r of d.ediciones) e.ediciones.set(r.id, r)
  for (const r of d.definiciones) e.definiciones.set(r.id, r)
  for (const m of d.marcas) e.marcas.set(m.id, m)
  return e
}

function ordenados<T extends { id: Id; creadoEn?: number }>(xs: Iterable<T>): T[] {
  return [...xs].sort((a, b) => (a.creadoEn ?? 0) - (b.creadoEn ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** Datos en un orden estable (por fecha de creación e identificador), para exportar y comparar. */
export function datosDesdeEstado(e: Estado): Datos {
  return {
    terminos: ordenados(e.terminos.values()),
    autores: ordenados(e.autores.values()),
    obras: ordenados(e.obras.values()),
    ediciones: ordenados(e.ediciones.values()),
    definiciones: ordenados(e.definiciones.values()),
    marcas: [...e.marcas.values()].sort((a, b) => a.borradoEn - b.borradoEn || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  }
}

/** Copia superficial (los registros son inmutables, así que basta con copiar los mapas). */
export function clonarEstado(e: Estado): Estado {
  return {
    terminos: new Map(e.terminos),
    autores: new Map(e.autores),
    obras: new Map(e.obras),
    ediciones: new Map(e.ediciones),
    definiciones: new Map(e.definiciones),
    marcas: new Map(e.marcas),
  }
}

export function mapa<T extends Tabla>(e: Estado, tabla: T): Map<Id, RegistroPorTabla[T]> {
  return e[tabla] as Map<Id, RegistroPorTabla[T]>
}

/** Aplica los cambios sobre el estado en memoria (lo modifica). */
export function aplicarEnMemoria(e: Estado, c: Cambios): void {
  for (const id of c.quitarMarcas) e.marcas.delete(id)
  for (const { tabla, id } of c.quitar) e[tabla].delete(id)
  for (const p of c.poner) (mapa(e, p.tabla) as Map<Id, Registro>).set(p.registro.id, p.registro)
  for (const m of c.ponerMarcas) e.marcas.set(m.id, m)
}

export function esVivo(r: { borradoEn: number | null } | undefined): boolean {
  return r !== undefined && r.borradoEn === null
}

export function vivos<T extends Tabla>(e: Estado, tabla: T): RegistroPorTabla[T][] {
  const salida: RegistroPorTabla[T][] = []
  for (const r of mapa(e, tabla).values()) if (r.borradoEn === null) salida.push(r)
  return salida
}

export function enPapelera<T extends Tabla>(e: Estado, tabla: T): RegistroPorTabla[T][] {
  const salida: RegistroPorTabla[T][] = []
  for (const r of mapa(e, tabla).values()) if (r.borradoEn !== null) salida.push(r)
  return salida
}

/** En qué tabla está un identificador (registro vivo o en la papelera). */
export function tablaDe(e: Estado, id: Id): Tabla | undefined {
  return TABLAS.find((t) => e[t].has(id))
}

/** Acceso para la validación y las citas. Devuelve también los registros de la papelera: la validación los descarta. */
export function fuentesDe(e: Estado): Fuentes {
  return {
    termino: (id) => (id ? e.terminos.get(id) : undefined),
    autor: (id) => (id ? e.autores.get(id) : undefined),
    obra: (id) => (id ? e.obras.get(id) : undefined),
    edicion: (id) => (id ? e.ediciones.get(id) : undefined),
  }
}

export interface Recuentos {
  terminos: number
  autores: number
  obras: number
  ediciones: number
  definiciones: number
  enPapelera: number
  marcas: number
}

export function recuentos(e: Estado): Recuentos {
  let papelera = 0
  for (const t of TABLAS) for (const r of e[t].values()) if (r.borradoEn !== null) papelera++
  return {
    terminos: vivos(e, 'terminos').length,
    autores: vivos(e, 'autores').length,
    obras: vivos(e, 'obras').length,
    ediciones: vivos(e, 'ediciones').length,
    definiciones: vivos(e, 'definiciones').length,
    enPapelera: papelera,
    marcas: e.marcas.size,
  }
}

/**
 * Diferencias entre dos estados, comparando por identidad (los registros son inmutables).
 * Es lo que hay que escribir en la base de datos para pasar de `viejo` a `nuevo`.
 */
export function diferencias(viejo: Estado, nuevo: Estado): Cambios {
  const c = cambiosVacios()
  for (const tabla of TABLAS) {
    const a = viejo[tabla] as Map<Id, Registro>
    const b = nuevo[tabla] as Map<Id, Registro>
    for (const [id, r] of b) if (a.get(id) !== r) c.poner.push({ tabla, registro: r } as Poner)
    for (const id of a.keys()) if (!b.has(id)) c.quitar.push({ tabla, id })
  }
  for (const [id, m] of nuevo.marcas) if (viejo.marcas.get(id) !== m) c.ponerMarcas.push(m)
  for (const id of viejo.marcas.keys()) if (!nuevo.marcas.has(id)) c.quitarMarcas.push(id)
  return c
}
