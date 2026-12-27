/** Lo que comparten las partes de la vista (vista.ts dice cuáles son y en qué orden van). */
import type { Id, Tabla } from '../../dominio/tipos'
import { claveDeFicha, conExistencia, iguales, marcaDe } from './crudo'
import type {
  Autor,
  ClaveDeFicha,
  Crudo,
  Definicion,
  Derivado,
  Edicion,
  Enlace,
  EnlaceExpresion,
  EnlaceFamilia,
  Modificable,
  Necesidad,
  Obra,
  PorQue,
  Registro,
  Termino,
  VersiculoDeTermino,
} from './tipos'

/** El término de una definición cuya palabra no consta. */
export const NOMBRE_RECUPERADO = 'Término sin nombre (recuperado)'

/**
 * Una tabla según se va viendo. Empieza siendo la guardada, y solo se copia si algo cambia: lo normal es que casi todas
 * las tablas, y la más grande (los versículos), se vean tal como están.
 */
export class TablaVista<R extends { id: string }> {
  readonly #guardada: ReadonlyMap<string, R>
  #copia: Map<string, R> | null = null

  constructor(guardada: ReadonlyMap<string, R>) {
    this.#guardada = guardada
  }

  get filas(): ReadonlyMap<string, R> {
    return this.#copia ?? this.#guardada
  }

  /** Si lo que se pone es igual que lo guardado, se queda el objeto guardado: así quien compara dos vistas no se engaña. */
  poner(nuevo: R): R {
    const guardado = this.#guardada.get(nuevo.id)
    const r = guardado && iguales(guardado, nuevo) ? guardado : nuevo
    this.#abrir().set(r.id, r)
    return r
  }

  quitar(id: string): void {
    this.#abrir().delete(id)
  }

  #abrir(): Map<string, R> {
    return (this.#copia ??= new Map(this.#guardada))
  }
}

/** Los enlaces, con los de cada definición a mano. */
export class EnlacesVista extends TablaVista<Enlace> {
  readonly #porDefinicion: Map<Id, readonly Enlace[]>

  constructor(guardados: ReadonlyMap<string, Enlace>) {
    super(guardados)
    this.#porDefinicion = agrupar(guardados.values(), (l) => l.definicionId)
  }

  /** Todos los de una definición, también los quitados. */
  de(definicionId: Id): readonly Enlace[] {
    return this.#porDefinicion.get(definicionId) ?? []
  }

  puestosDe(definicionId: Id): readonly Enlace[] {
    return this.de(definicionId).filter((l) => l.borradoEn === null)
  }

  override poner(nuevo: Enlace): Enlace {
    const l = super.poner(nuevo)
    this.#porDefinicion.set(l.definicionId, [...this.de(l.definicionId).filter((x) => x.id !== l.id), l])
    return l
  }

  override quitar(id: string): void {
    const l = this.filas.get(id)
    if (l) this.#porDefinicion.set(l.definicionId, this.de(l.definicionId).filter((x) => x.id !== id))
    super.quitar(id)
  }
}

/** Quién pide algo, según se va sabiendo. */
export type Peticiones = { [Q in keyof PorQue]: PorQue[Q][number][] }

const nadie = (): Peticiones => ({ definiciones: [], obras: [], ediciones: [], apuntes: [], circulo: [] })

/** La vista a medio hacer: cada parte cambia lo que le toca y anota el porqué en `derivado`. */
export interface EnCurso {
  readonly crudo: Crudo
  readonly terminos: TablaVista<Termino>
  readonly autores: TablaVista<Autor>
  readonly obras: TablaVista<Obra>
  readonly ediciones: TablaVista<Edicion>
  readonly definiciones: TablaVista<Definicion>
  readonly enlaces: EnlacesVista
  readonly versiculos: TablaVista<VersiculoDeTermino>
  readonly familias: TablaVista<EnlaceFamilia>
  readonly expresiones: TablaVista<EnlaceExpresion>
  /** Los términos vivos en lo guardado, y el que queda de cada círculo de uniones, que cuenta como uno más. */
  readonly vivos: Set<Id>
  /** El que queda de cada círculo de uniones → todos los del círculo. */
  readonly circulos: Map<Id, readonly Id[]>
  readonly porNecesidad: Map<ClaveDeFicha, Necesidad & { por: Peticiones }>
  readonly derivado: Modificable<Omit<Derivado, 'porNecesidad' | 'avisos'>>
}

/** Una ficha de la papelera, o tapada, como se ve cuando hace falta: viva. */
export const sinBorrar = <F extends Registro>(ficha: F): F => conExistencia(ficha, { existeEn: ficha.existeEn, borradoEn: null })

/** Enseña viva una ficha que no lo está en lo guardado, y anota por qué. */
export function ensenarPorNecesidad(v: EnCurso, nombre: Tabla, ficha: Registro, por: Partial<Peticiones>, parcial = false): void {
  const tabla: TablaVista<Registro> = v[nombre]
  const desde = tabla.filas.has(ficha.id) ? 'papelera' : v.crudo[nombre].has(ficha.id) ? 'tapada' : 'recreada'
  v.porNecesidad.set(claveDeFicha(nombre, ficha.id), { desde, por: { ...nadie(), ...por }, parcial })
  tabla.poner(ficha)
}

/** ¿Estaba esta ficha en la papelera, con su término o su documento, cuando el dueño la vació? */
export function seVacioCon(v: EnCurso, tabla: 'terminos' | 'obras', dueno: Id, ficha: Registro): boolean {
  const vaciada = marcaDe(v.crudo, tabla, dueno)?.con?.[ficha.id]
  return vaciada !== undefined && vaciada >= ficha.existeEn
}

/** ¿Está viva, en lo que se ve hasta ahora? */
export const seVe = (tabla: TablaVista<Registro>, id: Id): boolean => tabla.filas.get(id)?.borradoEn === null

export function agrupar<T, C>(cosas: Iterable<T>, claveDe: (x: T) => C): Map<C, T[]> {
  const grupos = new Map<C, T[]>()
  for (const x of cosas) {
    const clave = claveDe(x)
    const grupo = grupos.get(clave)
    if (grupo) grupo.push(x)
    else grupos.set(clave, [x])
  }
  return grupos
}

/** El mayor de una lista; de una vacía, ninguno. */
export function elMayor<T>(lista: readonly T[], comparar: (a: T, b: T) => number): T | undefined {
  let mayor = lista[0]
  for (const x of lista) if (mayor !== undefined && comparar(x, mayor) > 0) mayor = x
  return mayor
}
