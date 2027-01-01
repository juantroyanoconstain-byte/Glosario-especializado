/**
 * Instantáneas: copias completas de los datos que la app guarda sola, en una base de datos aparte de este
 * navegador, antes de importar una copia, de restaurar otra instantánea, de vaciar el glosario o de actualizar la
 * estructura de los datos (migrar). Se conservan las 3 más recientes. No sustituyen a las copias que descargas: si el navegador
 * borra sus datos, también las borra a ellas.
 *
 * Nunca se borra una instantánea para hacer sitio a otra: si la nueva no cabe, la operación no se hace. Las que
 * sobran se borran (`podar`) solo cuando la operación que necesitaba la nueva ya terminó bien; si no terminó,
 * la nueva se descarta (`descartar`) y las de antes siguen todas.
 *
 * La de antes de importar, de restaurar o de vaciar se guarda «pendiente»: no cuenta (ni se ve) hasta que se sabe que la
 * operación se hizo. Lo dice la lista de instantáneas «hechas» que la base principal guarda en la misma
 * transacción que la operación. Así, una pendiente nunca desplaza a otra: ni si se pierde la conexión y se
 * recarga sin saber si se hizo, ni si otra pestaña poda mientras tanto. Una pendiente que no consta solo se
 * borra cuando su operación ya no puede hacerse: cuando la base principal va por una revisión posterior a la que
 * leyó la operación (al guardar, la vería cambiada y no guardaría nada). Da igual cuánto tiempo pase: una
 * pestaña puede quedarse suspendida a mitad de una operación y terminarla horas después.
 */
import Dexie, { type EntityTable } from 'dexie'
import { EN_FIRME } from './bd'
import { ErrorOperacion } from './error-operacion'
import { conReintentos, esFaltaDeEspacio, mensajeDeError } from './errores'
import { recuentos, recuentosDeApuntes, type RecuentosDeApuntes } from './estado'
import { iguales } from './nucleo/crudo'
import type { Calculo } from './nucleo/tipos'

export const MAXIMO_INSTANTANEAS = 3

/**
 * Solo para las pendientes que no dicen qué revisión leyó su operación (las guardadas por versiones anteriores
 * de la app): si no constan como hechas, se borran pasado este tiempo.
 */
export const PLAZO_PENDIENTE = 60 * 60 * 1000

export type MotivoInstantanea = 'importar' | 'migrar' | 'restaurar' | 'vaciar'

/**
 * Cuánto se veía con lo que hay en una instantánea (solo para mostrarlo). Las que guardó la versión 1 llevan el que contó ella, sin versículos,
 * familias, expresiones ni capítulos: si faltan, no se dice nada de ellos.
 */
export interface ResumenInstantanea extends Partial<RecuentosDeApuntes> {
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
  /** true mientras no se sepa si la operación que la necesitaba se hizo (ver arriba). */
  pendiente?: true
  /** En las pendientes: la revisión de los datos (de la base principal) que leyó su operación. */
  revisionBase?: number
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
  const bd = new Dexie(nombre, EN_FIRME) as BaseInstantaneas
  // Versión 1. Una versión publicada NUNCA se modifica: para cambiar algo, se añade otra.
  bd.version(1).stores({
    instantaneas: 'id, creadaEn',
    contenidos: 'id',
  })
  return bd
}

/** Cuánto se ve, contado ahora: de esto, y de nada más, salen los números que se dicen de una copia, de una instantánea o al vaciar. */
export function resumenDe(calculo: Calculo): Required<ResumenInstantanea> {
  const { enPapelera: papelera, ...cuantos } = recuentos(calculo.visto)
  return { ...cuantos, papelera, ...recuentosDeApuntes(calculo) }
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

/**
 * ¿Ya no puede hacerse la operación de una pendiente que no consta como hecha? No puede si la base principal va
 * por una revisión posterior a la que leyó (ver arriba). Si no se sabe cuál leyó, pasado PLAZO_PENDIENTE.
 */
function sinOperacionPosible(i: Instantanea, revisionActual: number | undefined, ahora: number): boolean {
  if (typeof i.revisionBase === 'number' && typeof revisionActual === 'number') return revisionActual > i.revisionBase
  return i.creadaEn < ahora - PLAZO_PENDIENTE
}

/** ¿Tienen dos copias los mismos datos (sin mirar cuándo se hicieron)? */
function mismosDatos(a: unknown, b: unknown): boolean {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  return x['schemaVersion'] === y['schemaVersion'] && iguales(x['listas'] ?? null, y['listas'] ?? null) && iguales(x['datos'], y['datos'])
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
   * Guarda una instantánea nueva (la copia y cuánto se ve con ella), sin borrar ninguna de las de antes (de eso se
   * encarga `podar`, cuando la operación que la necesitaba ya terminó bien). Si no cabe o no se puede guardar, lanza
   * ErrorInstantanea y no cambia nada. Con `pendiente`, no cuenta hasta que la operación conste como hecha (ver arriba); con ella va
   * `revisionBase`, la revisión de los datos que leyó la operación.
   * Una de «migrar» igual a otra que ya está (dos pestañas que arrancan a la vez la versión nueva) no se repite.
   */
  async guardar(
    motivo: MotivoInstantanea,
    detalle: string,
    copia: unknown,
    resumen: ResumenInstantanea,
    ahora: number = Date.now(),
    opciones: { pendiente?: boolean; revisionBase?: number } = {},
  ): Promise<Instantanea> {
    const bd = this.#bd
    // El mismo identificador en cada intento: si la conexión se cortó justo después de guardarla, no se repite.
    const id = crypto.randomUUID()
    try {
      return await this.#con(() =>
        bd.transaction('rw', bd.instantaneas, bd.contenidos, async () => {
          const yaGuardada = await bd.instantaneas.get(id)
          if (yaGuardada) return yaGuardada
          if (motivo === 'migrar') {
            for (const otra of await bd.instantaneas.toArray()) {
              if (otra.motivo !== 'migrar' || otra.detalle !== detalle) continue
              if (mismosDatos((await bd.contenidos.get(otra.id))?.copia, copia)) return otra
            }
          }
          // Siempre después de la última, aunque el reloj del dispositivo haya retrocedido.
          const ultima = await bd.instantaneas.orderBy('creadaEn').last()
          const instantanea: Instantanea = {
            id,
            creadaEn: ultima && ultima.creadaEn >= ahora ? ultima.creadaEn + 1 : ahora,
            motivo,
            detalle,
            versionApp: __VERSION_APP__,
            resumen,
          }
          if (opciones.pendiente) {
            instantanea.pendiente = true
            if (opciones.revisionBase !== undefined) instantanea.revisionBase = opciones.revisionBase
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

  /**
   * Una pendiente que se guardó un rato antes de hacer su operación (al vaciar el glosario se espera al dueño), y que se va a usar ahora: se le
   * pone la revisión de la que parte la operación de verdad. Con la de entonces, quien pusiera orden mientras tanto la daría por perdida.
   * Y si después se guardó otra, pasa a ser la última: solo se conservan las más recientes. Devuelve null si ya no está o si ya cuenta.
   */
  async renovar(id: string, revisionBase: number): Promise<Instantanea | null> {
    const bd = this.#bd
    return this.#con(() =>
      bd.transaction('rw', bd.instantaneas, async () => {
        const guardada = await bd.instantaneas.get(id)
        if (!guardada?.pendiente) return null
        const { creadaEn } = (await bd.instantaneas.orderBy('creadaEn').last())!
        const renovada = { ...guardada, revisionBase, creadaEn: creadaEn > guardada.creadaEn ? creadaEn + 1 : creadaEn }
        await bd.instantaneas.put(renovada)
        return renovada
      }),
    )
  }

  /**
   * Pone en orden las instantáneas:
   * - las pendientes cuya operación ya consta en `hechas` pasan a contar;
   * - las pendientes que no constan y cuya operación ya no puede hacerse (la base principal va por una revisión
   *   posterior a la que leyó: ver sinOperacionPosible) se borran;
   * - de las que cuentan, quedan las MAXIMO_INSTANTANEAS más recientes.
   * Las demás pendientes no se tocan ni cuentan: pueden ser de una operación en curso, aquí o en otra pestaña.
   * `revisionActual` es la revisión de la base principal que tiene leída quien poda.
   */
  async podar(hechas: readonly string[] = [], opciones: { revisionActual?: number; ahora?: number } = {}): Promise<void> {
    const { revisionActual, ahora = Date.now() } = opciones
    const bd = this.#bd
    const constan = new Set(hechas)
    await this.#con(() =>
      bd.transaction('rw', bd.instantaneas, bd.contenidos, async () => {
        const todas = await bd.instantaneas.orderBy('creadaEn').reverse().toArray()
        const borrar: string[] = []
        let cuentan = 0
        for (const i of todas) {
          if (i.pendiente && !constan.has(i.id)) {
            if (sinOperacionPosible(i, revisionActual, ahora)) borrar.push(i.id)
            continue
          }
          if (++cuentan > MAXIMO_INSTANTANEAS) borrar.push(i.id)
          else if (i.pendiente) await bd.instantaneas.update(i.id, { pendiente: undefined })
        }
        if (borrar.length === 0) return
        await bd.instantaneas.bulkDelete(borrar)
        await bd.contenidos.bulkDelete(borrar)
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

  /**
   * Las instantáneas que cuentan, de la más reciente a la más antigua (sin su contenido): no salen las pendientes
   * cuya operación no consta en `hechas`.
   */
  async listar(hechas: readonly string[] = []): Promise<Instantanea[]> {
    const todas = await this.#con(() => this.#bd.instantaneas.orderBy('creadaEn').reverse().toArray())
    return todas.filter((i) => !i.pendiente || hechas.includes(i.id))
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
