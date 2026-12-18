/**
 * Instantáneas: copias completas de los datos que la app guarda sola, en una base de datos aparte de este
 * navegador, antes de importar una copia, de restaurar otra instantánea o de actualizar la estructura de los
 * datos (migrar). Se conservan las 3 más recientes. No sustituyen a las copias que descargas: si el navegador
 * borra sus datos, también las borra a ellas.
 *
 * Nunca se borra una instantánea para hacer sitio a otra: si la nueva no cabe, la operación no se hace. Las que
 * sobran se borran (`podar`) solo cuando la operación que necesitaba la nueva ya terminó bien; si no terminó,
 * la nueva se descarta (`descartar`) y las de antes siguen todas.
 */
import Dexie, { type EntityTable } from 'dexie'
import { TABLAS } from '../dominio/tipos'
import { conReintentos, esFaltaDeEspacio, mensajeDeError } from './errores'
import { ErrorOperacion } from './operaciones'

export const MAXIMO_INSTANTANEAS = 3

export type MotivoInstantanea = 'importar' | 'migrar' | 'restaurar'

/** Cuánto hay en una instantánea (solo para mostrarlo). */
export interface ResumenInstantanea {
  terminos: number
  definiciones: number
  autores: number
  obras: number
  ediciones: number
  /** Elementos en la papelera. */
  papelera: number
}

/** Datos de una instantánea, sin su contenido (que se lee aparte, solo al restaurarla). */
export interface Instantanea {
  id: string
  /** Cuándo se guardó (ms). */
  creadaEn: number
  motivo: MotivoInstantanea
  /** Explicación para mostrar: «Antes de importar «glosario-2026-12-01.json» (Reemplazar)». */
  detalle: string
  /** Versión de la app que la guardó. */
  versionApp: string
  resumen: ResumenInstantanea
}

interface Contenido {
  id: string
  /** Una copia con el mismo formato que el archivo exportado (puede ser de un formato antiguo). */
  copia: unknown
}

type BaseInstantaneas = Dexie & {
  instantaneas: EntityTable<Instantanea, 'id'>
  contenidos: EntityTable<Contenido, 'id'>
}

/** Nombre de la base de datos de las instantáneas, a partir del de la base principal. */
export function nombreBaseInstantaneas(nombreBD: string): string {
  return `${nombreBD}-instantaneas`
}

function crearBase(nombre: string): BaseInstantaneas {
  const bd = new Dexie(nombre) as BaseInstantaneas
  // Versión 1. Una versión publicada NUNCA se modifica: para cambiar algo, se añade otra.
  bd.version(1).stores({
    instantaneas: 'id, creadaEn',
    contenidos: 'id',
  })
  return bd
}

/** Cuenta lo que hay en una copia, sin validarla (si no tiene la forma esperada, cuenta cero). */
export function resumenDe(copia: unknown): ResumenInstantanea {
  const resumen: ResumenInstantanea = { terminos: 0, definiciones: 0, autores: 0, obras: 0, ediciones: 0, papelera: 0 }
  const datos = (copia as { datos?: unknown } | null)?.datos
  if (!datos || typeof datos !== 'object') return resumen
  for (const t of TABLAS) {
    const lista = (datos as Record<string, unknown>)[t]
    if (!Array.isArray(lista)) continue
    for (const r of lista) {
      if ((r as { borradoEn?: unknown } | null)?.borradoEn == null) resumen[t]++
      else resumen.papelera++
    }
  }
  return resumen
}

/** Error al guardar una instantánea: la operación que iba a hacerse no se hace. */
export class ErrorInstantanea extends ErrorOperacion {
  readonly faltaEspacio: boolean
  constructor(mensaje: string, faltaEspacio: boolean) {
    super(mensaje)
    this.name = 'ErrorInstantanea'
    this.faltaEspacio = faltaEspacio
  }
}

export class AlmacenInstantaneas {
  #bd: BaseInstantaneas
  /** Se llama si la conexión no se recupera ni reintentando (para ofrecer «Recargar»). */
  alPerderConexion: (() => void) | null = null

  constructor(nombre: string) {
    this.#bd = crearBase(nombre)
  }

  #con<T>(op: () => Promise<T>): Promise<T> {
    return conReintentos(this.#bd, op, { alAgotar: () => this.alPerderConexion?.() })
  }

  /**
   * Guarda una instantánea nueva, sin borrar ninguna de las de antes (de eso se encarga `podar`, cuando la
   * operación que la necesitaba ya terminó bien). Si no cabe o no se puede guardar, lanza ErrorInstantanea y
   * no cambia nada.
   */
  async guardar(motivo: MotivoInstantanea, detalle: string, copia: unknown, ahora: number = Date.now()): Promise<Instantanea> {
    const bd = this.#bd
    // El mismo identificador en cada intento: si la conexión se cortó justo después de guardarla, no se repite.
    const id = crypto.randomUUID()
    try {
      return await this.#con(() =>
        bd.transaction('rw', bd.instantaneas, bd.contenidos, async () => {
          const yaGuardada = await bd.instantaneas.get(id)
          if (yaGuardada) return yaGuardada
          // Siempre después de la última, aunque el reloj del dispositivo haya retrocedido.
          const ultima = await bd.instantaneas.orderBy('creadaEn').last()
          const instantanea: Instantanea = {
            id,
            creadaEn: ultima && ultima.creadaEn >= ahora ? ultima.creadaEn + 1 : ahora,
            motivo,
            detalle,
            versionApp: __VERSION_APP__,
            resumen: resumenDe(copia),
          }
          await bd.instantaneas.add(instantanea)
          await bd.contenidos.add({ id: instantanea.id, copia })
          return instantanea
        }),
      )
    } catch (err) {
      const sinEspacio = esFaltaDeEspacio(err)
      throw new ErrorInstantanea(
        sinEspacio
          ? 'No queda espacio en este dispositivo para guardar la instantánea de seguridad, así que no se cambió nada.'
          : `No se pudo guardar la instantánea de seguridad, así que no se cambió nada. ${mensajeDeError(err)}`,
        sinEspacio,
      )
    }
  }

  /** Borra las que sobran: quedan las MAXIMO_INSTANTANEAS más recientes. */
  async podar(): Promise<void> {
    const bd = this.#bd
    await this.#con(() =>
      bd.transaction('rw', bd.instantaneas, bd.contenidos, async () => {
        const sobran = (await bd.instantaneas.orderBy('creadaEn').reverse().offset(MAXIMO_INSTANTANEAS).primaryKeys()) as string[]
        if (sobran.length === 0) return
        await bd.instantaneas.bulkDelete(sobran)
        await bd.contenidos.bulkDelete(sobran)
      }),
    )
  }

  /** Borra una instantánea: la de una operación que al final no se hizo. */
  async descartar(id: string): Promise<void> {
    const bd = this.#bd
    await this.#con(() =>
      bd.transaction('rw', bd.instantaneas, bd.contenidos, async () => {
        await bd.instantaneas.delete(id)
        await bd.contenidos.delete(id)
      }),
    )
  }

  /** Las instantáneas guardadas, de la más reciente a la más antigua (sin su contenido). */
  listar(): Promise<Instantanea[]> {
    return this.#con(() => this.#bd.instantaneas.orderBy('creadaEn').reverse().toArray())
  }

  async existe(id: string): Promise<boolean> {
    return (await this.#con(() => this.#bd.instantaneas.get(id))) !== undefined
  }

  /** El contenido de una instantánea (una copia, quizá de un formato antiguo), o undefined si ya no está. */
  async contenido(id: string): Promise<unknown> {
    return (await this.#con(() => this.#bd.contenidos.get(id)))?.copia
  }

  cerrar(): void {
    this.#bd.close()
  }
}
