/**
 * Juntar dos copias. Registro a registro se queda la versión mayor, y nada se descarta: solo una marca más vieja que la
 * existencia de su ficha.
 *
 * El orden entre versiones es total y nunca mira de qué aparato es cada una. Por eso juntar A con B da lo mismo que B con
 * A, repetirlo no cambia nada y no importa en qué orden lleguen las copias: es lo que hace que tres aparatos acaben
 * viendo lo mismo.
 */
import type { Id, Tabla } from '../../dominio/tipos'
import { claveDeApunte, claveDeFicha, conExistencia, contenidoDe, existenciaDe, iguales, porTexto, sinMarcasViejas, textoCanonico } from './crudo'
import type { Apunte, ClaveDeApunte, ClaveDeFicha, Crudo, Enlace, Marca, Modificable, Registro, TablaDeApuntes } from './tipos'

/** De quién es la versión que se queda. */
export type Lado = 'aqui' | 'llega'

/** Quién ganó, registro a registro. Solo están los que trae la copia y no estaban ya igual aquí. */
export interface Gano {
  readonly contenido: ReadonlyMap<ClaveDeFicha, Lado>
  readonly existencia: ReadonlyMap<ClaveDeFicha, Lado>
  readonly marcas: ReadonlyMap<ClaveDeFicha, Lado>
  /** De un enlace, su existencia: si es el preferido va aparte. */
  readonly apuntes: ReadonlyMap<ClaveDeApunte, Lado>
  readonly preferidas: ReadonlyMap<ClaveDeApunte, Lado>
  /** Cuántas fichas de la copia estaban ya igual aquí: no se nombran, que pueden ser miles. */
  readonly fichasIguales: number
}

/** Compara dos versiones de un registro: positivo si manda la primera, negativo si manda la segunda y 0 si son iguales. */
type Comparacion<R> = (a: R, b: R) => number

/** Entre dos versiones de la misma fecha, manda la borrada. */
const porBorrado: Comparacion<{ borradoEn: number | null }> = (a, b) => Number(a.borradoEn !== null) - Number(b.borradoEn !== null)
const segunV1 = (l: Enlace): number => l.segunV1 ?? -1

const compararContenido: Comparacion<Registro> = (a, b) =>
  a.actualizadoEn - b.actualizadoEn || porTexto(textoCanonico(contenidoDe(a)), textoCanonico(contenidoDe(b)))

const compararExistencia: Comparacion<Registro> = (a, b) =>
  a.existeEn - b.existeEn || porBorrado(a, b) || porTexto(textoCanonico(existenciaDe(a)), textoCanonico(existenciaDe(b)))

const compararApunte: Comparacion<Apunte> = (a, b) =>
  a.actualizadoEn - b.actualizadoEn || porBorrado(a, b) || porTexto(textoCanonico(a), textoCanonico(b))

/** Si un enlace está puesto, y con qué nombre. */
const compararEnlace: Comparacion<Enlace> = (a, b) =>
  a.actualizadoEn - b.actualizadoEn || porBorrado(a, b) || porTexto(JSON.stringify([a.borradoEn, a.nombre]), JSON.stringify([b.borradoEn, b.nombre]))

/** Si es el preferido. Entre dos que vienen de la versión 1 (fecha 0), manda el de la definición más reciente. */
export const compararPreferida: Comparacion<Enlace> = (a, b) =>
  a.preferidaEn - b.preferidaEn || (a.preferidaEn === 0 ? segunV1(a) - segunV1(b) : 0) || Number(a.preferida) - Number(b.preferida)

/** El enlace con la existencia de uno, la preferida de otro y el mayor `segunV1`. */
function mezclarEnlace(existencia: Enlace, preferida: Enlace, conSegunV1: Enlace): Enlace {
  const { segunV1: _, ...resto } = existencia
  const mezcla: Enlace = { ...resto, preferida: preferida.preferida, preferidaEn: preferida.preferidaEn }
  if (conSegunV1.segunV1 !== undefined) mezcla.segunV1 = conSegunV1.segunV1
  return mezcla
}

/**
 * La marca más reciente gana entera, con su lista. Dos con la misma fecha son el mismo vaciado visto por dos aparatos, y
 * cada uno pudo ver en su papelera cosas distintas: se queda todo lo que vio alguno.
 */
function juntarMarca(a: Marca, b: Marca): Marca {
  if (a.actualizadoEn !== b.actualizadoEn) return a.actualizadoEn > b.actualizadoEn ? a : b
  const { con: deA, ...sinListaA } = a
  const { con: deB, ...sinListaB } = b
  const mezcla: Marca = porTexto(textoCanonico(sinListaA), textoCanonico(sinListaB)) >= 0 ? { ...sinListaA } : { ...sinListaB }
  const con = deA && deB ? unirListas(deA, deB) : (deA ?? deB)
  if (con) mezcla.con = con
  return iguales(mezcla, a) ? a : iguales(mezcla, b) ? b : mezcla
}

function unirListas(a: Readonly<Record<Id, number>>, b: Readonly<Record<Id, number>>): Record<Id, number> {
  const union = new Map(Object.entries(a))
  for (const [id, fecha] of Object.entries(b)) union.set(id, Math.max(fecha, union.get(id) ?? fecha))
  return Object.fromEntries(union)
}

/**
 * Las filas de aquí con lo que añade o cambia la copia. Si no cambia ninguna, la misma tabla.
 *
 * Una copia suele traer las mismas filas y en el mismo orden: recorriendo las dos tablas a la vez, casi nunca hay que
 * buscar, y con decenas de miles se nota (un tercio menos de tiempo).
 */
function juntarTabla<R>(aqui: ReadonlyMap<string, R>, llega: ReadonlyMap<string, R>, juntar: (a: R | undefined, b: R) => R): ReadonlyMap<string, R> {
  let nueva: Map<string, R> | null = null
  const deAqui = aqui.entries()
  for (const [id, b] of llega) {
    const fila = deAqui.next().value
    const a = fila?.[0] === id ? fila[1] : aqui.get(id)
    const queda = juntar(a, b)
    if (queda !== a) (nueva ??= new Map(aqui)).set(id, queda)
  }
  return nueva ?? aqui
}

/**
 * Junta lo guardado aquí con lo de una copia. Cuando lo de aquí gana o empata se queda el mismo objeto: así se sabe, sin
 * comparar nada más, qué hay que escribir.
 */
export function fusionarCrudo(aqui: Crudo, llega: Crudo): { crudo: Crudo; gano: Gano } {
  const gano: Modificable<Gano> = {
    contenido: new Map(),
    existencia: new Map(),
    marcas: new Map(),
    apuntes: new Map(),
    preferidas: new Map(),
    fichasIguales: 0,
  }
  const anotar = <K>(donde: Map<K, Lado>, clave: K, comparado: number) => {
    if (comparado !== 0) donde.set(clave, comparado > 0 ? 'aqui' : 'llega')
  }

  const fichas = <F extends Registro>(tabla: Tabla, deAqui: ReadonlyMap<Id, F>, deLaCopia: ReadonlyMap<Id, F>) =>
    juntarTabla(deAqui, deLaCopia, (a, b) => {
      if (a && iguales(a, b)) {
        gano.fichasIguales++
        return a
      }
      const contenido = a ? compararContenido(a, b) : -1
      const existencia = a ? compararExistencia(a, b) : -1
      anotar(gano.contenido, claveDeFicha(tabla, b.id), contenido)
      anotar(gano.existencia, claveDeFicha(tabla, b.id), existencia)
      if (!a || (contenido <= 0 && existencia <= 0)) return b
      if (contenido >= 0 && existencia >= 0) return a
      return contenido > 0 ? conExistencia(a, b) : conExistencia(b, a)
    })

  const apuntes = <A extends Apunte>(tabla: TablaDeApuntes, deAqui: ReadonlyMap<string, A>, deLaCopia: ReadonlyMap<string, A>) =>
    juntarTabla(deAqui, deLaCopia, (a, b) => {
      if (a && iguales(a, b)) return a
      const comparado = a ? compararApunte(a, b) : -1
      anotar(gano.apuntes, claveDeApunte(tabla, b.id), comparado)
      return a && comparado >= 0 ? a : b
    })

  const enlaces = juntarTabla(aqui.enlaces, llega.enlaces, (a, b) => {
    if (a && iguales(a, b)) return a
    const existencia = a ? compararEnlace(a, b) : -1
    const preferida = a ? compararPreferida(a, b) : -1
    const origen = a ? segunV1(a) - segunV1(b) : -1
    anotar(gano.apuntes, claveDeApunte('enlaces', b.id), existencia)
    anotar(gano.preferidas, claveDeApunte('enlaces', b.id), preferida)
    if (!a || (existencia <= 0 && preferida <= 0 && origen <= 0)) return b
    if (existencia >= 0 && preferida >= 0 && origen >= 0) return a
    return mezclarEnlace(existencia >= 0 ? a : b, preferida >= 0 ? a : b, origen >= 0 ? a : b)
  })

  const marcas = juntarTabla(aqui.marcas, llega.marcas, (a, b) => {
    if (a && iguales(a, b)) return a
    const queda = a ? juntarMarca(a, b) : b
    gano.marcas.set(claveDeFicha(b.tabla, b.id), queda === a ? 'aqui' : 'llega')
    return queda
  })

  const crudo = sinMarcasViejas({
    clase: 'crudo',
    terminos: fichas('terminos', aqui.terminos, llega.terminos),
    autores: fichas('autores', aqui.autores, llega.autores),
    obras: fichas('obras', aqui.obras, llega.obras),
    ediciones: fichas('ediciones', aqui.ediciones, llega.ediciones),
    definiciones: fichas('definiciones', aqui.definiciones, llega.definiciones),
    enlaces,
    versiculos: apuntes('versiculos', aqui.versiculos, llega.versiculos),
    familias: apuntes('familias', aqui.familias, llega.familias),
    expresiones: apuntes('expresiones', aqui.expresiones, llega.expresiones),
    capitulos: apuntes('capitulos', aqui.capitulos, llega.capitulos),
    marcas,
  })
  // Una marca que llega y es más vieja que la existencia de su ficha se descarta: no ha ganado nada.
  for (const m of llega.marcas.values()) if (!crudo.marcas.has(m.id)) gano.marcas.set(claveDeFicha(m.tabla, m.id), 'aqui')
  return { crudo, gano }
}
