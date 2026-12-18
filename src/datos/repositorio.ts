import { clave } from '../dominio/normalizar'
import { LISTAS_POR_DEFECTO, TABLAS, type Id, type Listas, type Registro, type RegistroPorTabla, type Tabla } from '../dominio/tipos'
import type { Fuentes } from '../dominio/validacion'
import { abrirBaseDatos } from './apertura'
import { NOMBRE_BD, type BaseDatos } from './bd'
import { choqueDeTablas, crearCopia, leerCopiaObjeto, type Copia } from './copias'
import { posiblesDuplicados } from './duplicados'
import { insertarEjemplos, type InformeEjemplos } from './ejemplos'
import { ErrorConexion, esConexionPerdida, MENSAJE_VERSION_NUEVA, mensajeDeError } from './errores'
import {
  clonarEstado,
  diferencias,
  estadoDesdeDatos,
  estadoVacio,
  fuentesDe,
  hayCambios,
  type Estado,
} from './estado'
import { fusionar, type InformeFusion } from './fusion'
import { AlmacenInstantaneas, ErrorInstantanea, nombreBaseInstantaneas, type Instantanea } from './instantaneas'
import { repararIntegridad } from './integridad'
import {
  ErrorOperacion,
  guardar,
  igual,
  mandarAPapelera,
  restaurar,
  vaciarPapelera,
  type Campos,
} from './operaciones'
import { crearReloj, type Reloj } from './reloj'
import { unir, type InformeUnion, type TablaUnible } from './unir'

export { mensajeDeError } from './errores'

export const AJUSTE = {
  listas: 'listas',
  ultimoCambio: 'ultimoCambio',
  /** La primera vez que cambiaron los datos en este dispositivo (para el recordatorio de copia). */
  primerCambio: 'primerCambio',
  ultimaCopia: 'ultimaCopia',
  /** La última importación que cambió algo, con la instantánea de antes (para «Deshacer la última importación»). */
  ultimaImportacion: 'ultimaImportacion',
} as const

export type Origen = 'aqui' | 'otra-pestana'

/** Problemas con el almacenamiento que obligan a recargar la app. */
export type Incidencia = 'conexion-perdida' | 'version-nueva'

export interface InformeImportacion extends InformeFusion {
  modo: 'fusionar' | 'reemplazar'
  /** Grupos de posibles duplicados después de importar. */
  duplicados: number
  /** false si la copia no cambiaba nada (entonces tampoco se guarda instantánea). */
  cambios: boolean
}

export interface UltimaImportacion {
  instantanea: string
  /** Cuándo se importó (ms). */
  cuando: number
  modo: 'fusionar' | 'reemplazar'
  /** Nombre del archivo importado (puede estar vacío). */
  archivo: string
}

export interface InformeRestauracion {
  /** Registros vivos que vuelven o aparecen. */
  anadidos: number
  /** Registros vivos que desaparecen o van a la papelera. */
  borrados: number
  avisos: string[]
  /** false si los datos ya eran iguales a los de la instantánea. */
  cambios: boolean
}

/** Cuántas veces se reintenta una operación si se perdió la conexión con la base de datos. */
const REINTENTOS = 2

function unionTextos(a: string[], b: string[]): string[] {
  const vistos = new Set(a.map(clave))
  const salida = [...a]
  for (const x of b) {
    const k = clave(x)
    if (!vistos.has(k)) {
      vistos.add(k)
      salida.push(x)
    }
  }
  return salida
}

export function fusionarListas(local: Listas | null, entrante: Listas | null): Listas | null {
  if (!entrante) return local
  if (!local) return entrante
  const tiposAutor = unionTextos(local.tiposAutor, entrante.tiposAutor)
  const tiposDocumento = unionTextos(local.tiposDocumento, entrante.tiposDocumento)
  if (tiposAutor.length === local.tiposAutor.length && tiposDocumento.length === local.tiposDocumento.length) return local
  return { tiposAutor, tiposDocumento }
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, ms))
}

/** ¿Tienen los dos estados exactamente los mismos registros y marcas (comparando valores)? */
export function estadosIguales(a: Estado, b: Estado): boolean {
  for (const t of [...TABLAS, 'marcas'] as const) {
    const ma = a[t] as Map<Id, unknown>
    const mb = b[t] as Map<Id, unknown>
    if (ma.size !== mb.size) return false
    for (const [id, r] of ma) if (!mb.has(id) || !igual(r, mb.get(id))) return false
  }
  return true
}

function vivosPorId(e: Estado): Set<Id> {
  const ids = new Set<Id>()
  for (const t of TABLAS) for (const r of e[t].values()) if (r.borradoEn === null) ids.add(r.id)
  return ids
}

/** Cuántos registros vivos aparecen y desaparecen al pasar de `antes` a `despues`. */
function balance(antes: Estado, despues: Estado): { anadidos: number; borrados: number } {
  const a = vivosPorId(antes)
  const d = vivosPorId(despues)
  let anadidos = 0
  let borrados = 0
  for (const id of d) if (!a.has(id)) anadidos++
  for (const id of a) if (!d.has(id)) borrados++
  return { anadidos, borrados }
}

/**
 * Acceso a los datos: los mantiene en memoria (para que todo vaya rápido) y guarda cada cambio
 * en la base de datos del navegador al momento, en una sola transacción.
 */
export class Repositorio {
  #bd: BaseDatos
  #instantaneas: AlmacenInstantaneas
  #estado: Estado = estadoVacio()
  #ajustes = new Map<string, unknown>()
  #reloj: Reloj = crearReloj()
  #oyentes = new Set<(origen: Origen) => void>()
  #oyentesIncidencias = new Set<(i: Incidencia) => void>()
  #incidencia: Incidencia | null = null
  #canal: BroadcastChannel | null = null
  #cola: Promise<unknown> = Promise.resolve()
  #version = 0

  private constructor(bd: BaseDatos, instantaneas: AlmacenInstantaneas) {
    this.#bd = bd
    this.#instantaneas = instantaneas
  }

  /**
   * Abre los datos. Si la estructura guardada es de una versión anterior, antes de migrarla guarda una
   * instantánea completa (ver apertura.ts).
   */
  static async abrir(nombre: string = NOMBRE_BD): Promise<Repositorio> {
    const instantaneas = new AlmacenInstantaneas(nombreBaseInstantaneas(nombre))
    let bd: BaseDatos
    try {
      bd = await abrirBaseDatos(instantaneas, nombre)
    } catch (err) {
      instantaneas.cerrar()
      throw err
    }
    const repo = new Repositorio(bd, instantaneas)
    // Otra pestaña abrió una versión más nueva de la app, que necesita actualizar la estructura de los datos:
    // esta deja de escribir (para no estropearlos) y pide recargar.
    bd.on('versionchange', () => {
      bd.close()
      repo.#marcarIncidencia('version-nueva')
    })
    try {
      await repo.#leerTodo()
    } catch (err) {
      repo.cerrar()
      throw err
    }
    if (typeof BroadcastChannel !== 'undefined') {
      repo.#canal = new BroadcastChannel(`glosario:${nombre}`)
      repo.#canal.onmessage = () => {
        void repo.recargar('otra-pestana').catch(() => undefined)
      }
    }
    return repo
  }

  /** Datos actuales (no modificarlos: usar los métodos del repositorio). */
  get estado(): Estado {
    return this.#estado
  }

  get fuentes(): Fuentes {
    return fuentesDe(this.#estado)
  }

  /** Aumenta con cada cambio: sirve para saber si hay que recalcular algo (índice de búsqueda…). */
  get version(): number {
    return this.#version
  }

  get listas(): Listas {
    return (this.#ajustes.get(AJUSTE.listas) as Listas | undefined) ?? LISTAS_POR_DEFECTO
  }

  get listasPersonalizadas(): Listas | null {
    return (this.#ajustes.get(AJUSTE.listas) as Listas | undefined) ?? null
  }

  /** El problema con el almacenamiento que hay ahora (si lo hay): hay que recargar la app. */
  get incidencia(): Incidencia | null {
    return this.#incidencia
  }

  ajuste<T>(claveAjuste: string): T | undefined {
    return this.#ajustes.get(claveAjuste) as T | undefined
  }

  suscribir(fn: (origen: Origen) => void): () => void {
    this.#oyentes.add(fn)
    return () => this.#oyentes.delete(fn)
  }

  suscribirIncidencias(fn: (i: Incidencia) => void): () => void {
    this.#oyentesIncidencias.add(fn)
    return () => this.#oyentesIncidencias.delete(fn)
  }

  cerrar(): void {
    this.#canal?.close()
    this.#canal = null
    this.#bd.close()
    this.#instantaneas.cerrar()
  }

  /** Otra pestaña actualizó la estructura de los datos: esta ya no debe escribir. */
  #obsoleta(): boolean {
    return this.#incidencia === 'version-nueva'
  }

  #marcarIncidencia(i: Incidencia): void {
    // «Versión nueva» manda: con ella no sirve de nada reintentar.
    if (this.#incidencia === 'version-nueva') return
    this.#incidencia = i
    for (const fn of this.#oyentesIncidencias) {
      try {
        fn(i)
      } catch (err) {
        console.error(err)
      }
    }
  }

  /**
   * Hace una operación con la base de datos. Si la conexión se perdió (iPhone y iPad la cortan a veces al
   * volver del segundo plano), la cierra para que se vuelva a abrir y lo reintenta. Si no se recupera,
   * avisa para recargar.
   */
  async #conReintentos<T>(op: () => Promise<T>): Promise<T> {
    for (let intento = 0; ; intento++) {
      if (this.#obsoleta()) throw new ErrorConexion(MENSAJE_VERSION_NUEVA)
      try {
        return await op()
      } catch (err) {
        if (this.#obsoleta()) throw new ErrorConexion(MENSAJE_VERSION_NUEVA)
        if (!esConexionPerdida(err)) throw err
        if (intento >= REINTENTOS) {
          this.#marcarIncidencia('conexion-perdida')
          throw new ErrorConexion()
        }
        this.#bd.close({ disableAutoOpen: false })
        await esperar(100 * (intento + 1))
      }
    }
  }

  async #leerTodo(): Promise<void> {
    const bd = this.#bd
    const [terminos, autores, obras, ediciones, definiciones, marcas, ajustes] = await this.#conReintentos(() =>
      bd.transaction('r', [bd.terminos, bd.autores, bd.obras, bd.ediciones, bd.definiciones, bd.marcas, bd.ajustes], () =>
        Promise.all([
          bd.terminos.toArray(),
          bd.autores.toArray(),
          bd.obras.toArray(),
          bd.ediciones.toArray(),
          bd.definiciones.toArray(),
          bd.marcas.toArray(),
          bd.ajustes.toArray(),
        ]),
      ),
    )
    this.#estado = estadoDesdeDatos({ terminos, autores, obras, ediciones, definiciones, marcas })
    this.#ajustes = new Map(ajustes.map((a) => [a.clave, a.valor]))
    this.#version++
  }

  /** Vuelve a leer todo de la base de datos (p. ej., porque otra pestaña cambió algo). */
  recargar(origen: Origen = 'aqui'): Promise<void> {
    return this.#encolar(async () => {
      await this.#leerTodo()
      this.#avisar(origen)
    })
  }

  #avisar(origen: Origen): void {
    for (const fn of this.#oyentes) {
      try {
        fn(origen)
      } catch (err) {
        console.error(err)
      }
    }
  }

  /** Se resuelve cuando terminan las escrituras pendientes (antes de recargar la app, p. ej.). */
  esperarEscrituras(): Promise<void> {
    return this.#encolar(async () => undefined)
  }

  /** Las escrituras van de una en una, cada una sobre el estado que dejó la anterior. */
  #encolar<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.#cola.then(fn, fn)
    this.#cola = p.catch(() => undefined)
    return p
  }

  /** Guarda en la base de datos lo que cambia de `nuevo` respecto al estado actual, y lo adopta. */
  async #confirmar(nuevo: Estado, ajustes: Record<string, unknown> = {}): Promise<void> {
    const cambios = diferencias(this.#estado, nuevo)
    const hayDatos = hayCambios(cambios)
    if (!hayDatos && Object.keys(ajustes).length === 0) return
    const ahora = Date.now()
    const todosAjustes: Record<string, unknown> = { ...ajustes }
    if (hayDatos) {
      todosAjustes[AJUSTE.ultimoCambio] = ahora
      if (!this.#ajustes.has(AJUSTE.primerCambio)) todosAjustes[AJUSTE.primerCambio] = ahora
    }
    const bd = this.#bd
    const poner = new Map<Tabla, Registro[]>()
    for (const p of cambios.poner) {
      const lista = poner.get(p.tabla)
      if (lista) lista.push(p.registro)
      else poner.set(p.tabla, [p.registro])
    }
    const quitar = new Map<Tabla, Id[]>()
    for (const q of cambios.quitar) {
      const lista = quitar.get(q.tabla)
      if (lista) lista.push(q.id)
      else quitar.set(q.tabla, [q.id])
    }
    try {
      await this.#conReintentos(() =>
        bd.transaction('rw', [bd.terminos, bd.autores, bd.obras, bd.ediciones, bd.definiciones, bd.marcas, bd.ajustes], async () => {
          for (const tabla of TABLAS) {
            const t = bd[tabla] as unknown as { bulkPut(x: Registro[]): Promise<unknown>; bulkDelete(x: Id[]): Promise<unknown> }
            const q = quitar.get(tabla)
            if (q?.length) await t.bulkDelete(q)
            const p = poner.get(tabla)
            if (p?.length) await t.bulkPut(p)
          }
          if (cambios.quitarMarcas.length) await bd.marcas.bulkDelete(cambios.quitarMarcas)
          if (cambios.ponerMarcas.length) await bd.marcas.bulkPut(cambios.ponerMarcas)
          for (const [k, v] of Object.entries(todosAjustes)) {
            if (v === null || v === undefined) await bd.ajustes.delete(k)
            else await bd.ajustes.put({ clave: k, valor: v })
          }
        }),
      )
    } catch (err) {
      if (err instanceof ErrorOperacion) throw err
      throw new ErrorOperacion(mensajeDeError(err))
    }
    this.#estado = nuevo
    for (const [k, v] of Object.entries(todosAjustes)) {
      if (v === null || v === undefined) this.#ajustes.delete(k)
      else this.#ajustes.set(k, v)
    }
    this.#version++
    this.#avisar('aqui')
    this.#canal?.postMessage({ tipo: 'cambio' })
  }

  /**
   * Cambio libre y atómico: `fn` recibe una copia del estado para modificarla (con las funciones `...En`
   * de operaciones) y todo se guarda junto. Si `fn` lanza un error, no se guarda nada.
   */
  modificar<R>(fn: (borrador: Estado, reloj: Reloj) => R): Promise<R> {
    return this.#encolar(async () => {
      const borrador = clonarEstado(this.#estado)
      const resultado = fn(borrador, this.#reloj)
      await this.#confirmar(borrador)
      return resultado
    })
  }

  guardar<T extends Tabla>(tabla: T, id: Id | null, entrada: Campos<T>): Promise<RegistroPorTabla[T]> {
    return this.#encolar(async () => {
      const { nuevo, registro } = guardar(this.#estado, tabla, id, entrada, this.#reloj)
      await this.#confirmar(nuevo)
      return registro
    })
  }

  mandarAPapelera(tabla: Tabla, id: Id): Promise<{ arrastrados: number }> {
    return this.#encolar(async () => {
      const { nuevo, arrastrados } = mandarAPapelera(this.#estado, tabla, id, this.#reloj)
      await this.#confirmar(nuevo)
      return { arrastrados }
    })
  }

  restaurar(tabla: Tabla, id: Id): Promise<{ avisos: string[] }> {
    return this.#encolar(async () => {
      const { nuevo, avisos } = restaurar(this.#estado, tabla, id, this.#reloj)
      await this.#confirmar(nuevo)
      return { avisos }
    })
  }

  vaciarPapelera(): Promise<{ borrados: number; avisos: string[] }> {
    return this.#encolar(async () => {
      const { nuevo, borrados, avisos } = vaciarPapelera(this.#estado, this.#reloj)
      await this.#confirmar(nuevo)
      return { borrados, avisos }
    })
  }

  /**
   * Une posibles duplicados: queda `conservar`, recibe lo que colgaba de los otros y los otros van a la papelera.
   */
  unir(tabla: TablaUnible, conservar: Id, otros: Id[]): Promise<InformeUnion> {
    return this.#encolar(async () => {
      const { nuevo, informe } = unir(this.#estado, tabla, conservar, otros, this.#reloj)
      await this.#confirmar(nuevo)
      return informe
    })
  }

  /**
   * Carga los 4 ejemplos verificados: solo añade los que no existan; nunca sobrescribe ni restaura nada.
   * Devuelve también cuántos grupos de posibles duplicados hay después.
   */
  cargarEjemplos(): Promise<InformeEjemplos & { duplicados: number }> {
    return this.#encolar(async () => {
      const nuevo = clonarEstado(this.#estado)
      const informe = insertarEjemplos(nuevo, this.#reloj)
      await this.#confirmar(nuevo)
      return { ...informe, duplicados: posiblesDuplicados(nuevo).length }
    })
  }

  guardarListas(listas: Listas): Promise<void> {
    return this.#encolar(() => this.#confirmar(this.#estado, { [AJUSTE.listas]: listas }))
  }

  guardarAjuste(claveAjuste: string, valor: unknown): Promise<void> {
    return this.#encolar(() => this.#confirmar(this.#estado, { [claveAjuste]: valor }))
  }

  /** Copia completa de los datos (incluidas la papelera y las marcas de borrado). */
  exportar(ahora: Date = new Date()): Copia {
    return crearCopia(this.#estado, this.listasPersonalizadas, ahora, __VERSION_APP__)
  }

  /** Anota la fecha de la última copia (solo cuando la descarga empezó o el envío terminó bien). */
  anotarCopia(cuando: number = Date.now()): Promise<void> {
    return this.guardarAjuste(AJUSTE.ultimaCopia, cuando)
  }

  // -------------------------------------------------------------------------
  // Importar, instantáneas y deshacer
  // -------------------------------------------------------------------------

  /** Guarda una instantánea de los datos actuales. Si no se puede, lanza un error y no se hace nada más. */
  async #instantaneaDeLoActual(motivo: 'importar' | 'restaurar', detalle: string): Promise<Instantanea> {
    try {
      return await this.#instantaneas.guardar(motivo, detalle, this.exportar())
    } catch (err) {
      if (err instanceof ErrorInstantanea && err.faltaEspacio)
        throw new ErrorOperacion(`${err.message} Libera espacio en el dispositivo (o descarga una copia) y vuelve a intentarlo.`)
      throw err
    }
  }

  /** Los datos pasan a ser exactamente los de la copia (más las reparaciones que necesite, si las necesita). */
  #planReemplazo(copia: Copia): { nuevo: Estado; avisos: string[]; listas: Listas | null; cambios: boolean } {
    const nuevo = estadoDesdeDatos(copia.datos)
    const avisos = repararIntegridad(nuevo, this.#reloj)
    const cambios = !estadosIguales(this.#estado, nuevo) || !igual(this.listasPersonalizadas, copia.listas)
    return { nuevo, avisos, listas: copia.listas, cambios }
  }

  /**
   * Importa una copia ya validada. Antes, si va a cambiar algo, guarda una instantánea de los datos actuales
   * (si no se puede guardar, no importa nada).
   * - «fusionar»: por cada registro gana el cambio más reciente; no se duplica ni se resucita nada.
   * - «reemplazar»: los datos pasan a ser exactamente los de la copia.
   */
  importar(copia: Copia, modo: 'fusionar' | 'reemplazar', archivo = ''): Promise<InformeImportacion> {
    return this.#encolar(async () => {
      let nuevo: Estado
      let ajustes: Record<string, unknown> = {}
      let informe: InformeFusion
      let cambios: boolean
      if (modo === 'fusionar') {
        const choque = choqueDeTablas(this.#estado, copia.datos)
        if (choque) throw new ErrorOperacion(choque)
        const fusion = fusionar(this.#estado, estadoDesdeDatos(copia.datos), this.#reloj)
        nuevo = fusion.nuevo
        informe = fusion.informe
        const actuales = this.listasPersonalizadas
        const listas = fusionarListas(actuales, copia.listas)
        if (listas !== actuales) ajustes = { [AJUSTE.listas]: listas }
        cambios = hayCambios(diferencias(this.#estado, nuevo)) || listas !== actuales
      } else {
        const plan = this.#planReemplazo(copia)
        nuevo = plan.nuevo
        ajustes = { [AJUSTE.listas]: plan.listas }
        cambios = plan.cambios
        informe = { ...balance(this.#estado, nuevo), actualizados: 0, restaurados: 0, otros: 0, conservados: 0, avisos: plan.avisos }
      }
      if (cambios) {
        const nombre = archivo ? `«${archivo}»` : 'una copia'
        const instantanea = await this.#instantaneaDeLoActual(
          'importar',
          `Antes de importar ${nombre} (${modo === 'fusionar' ? 'Fusionar' : 'Reemplazar'})`,
        )
        const puntero: UltimaImportacion = { instantanea: instantanea.id, cuando: instantanea.creadaEn, modo, archivo }
        ajustes = { ...ajustes, [AJUSTE.ultimaImportacion]: puntero }
        await this.#confirmar(nuevo, ajustes)
      }
      return { ...informe, modo, cambios, duplicados: posiblesDuplicados(nuevo).length }
    })
  }

  /** Las instantáneas guardadas en este dispositivo, de la más reciente a la más antigua. */
  instantaneas(): Promise<Instantanea[]> {
    return this.#instantaneas.listar()
  }

  /** La última importación que se puede deshacer (si su instantánea sigue guardada), o null. */
  async ultimaImportacion(): Promise<UltimaImportacion | null> {
    const puntero = this.ajuste<UltimaImportacion>(AJUSTE.ultimaImportacion)
    if (!puntero || typeof puntero.instantanea !== 'string') return null
    return (await this.#instantaneas.existe(puntero.instantanea)) ? puntero : null
  }

  /**
   * Vuelve a dejar los datos exactamente como estaban antes de la última importación. Antes guarda una
   * instantánea de lo actual (por si quieres volver a ello).
   */
  deshacerUltimaImportacion(): Promise<InformeRestauracion> {
    return this.#encolar(async () => {
      const puntero = this.ajuste<UltimaImportacion>(AJUSTE.ultimaImportacion)
      if (!puntero) throw new ErrorOperacion('No hay ninguna importación que deshacer.')
      const contenido = await this.#instantaneas.contenido(puntero.instantanea)
      if (contenido === undefined)
        throw new ErrorOperacion('Ya no está la instantánea de antes de esa importación (solo se guardan las 3 últimas): no se puede deshacer.')
      const nombre = puntero.archivo ? `«${puntero.archivo}»` : 'la copia'
      return this.#restaurarDesde(contenido, `Antes de deshacer la importación de ${nombre}`)
    })
  }

  /** Deja los datos exactamente como estaban en la instantánea. Antes guarda una instantánea de lo actual. */
  restaurarInstantanea(id: string, detalle = 'Antes de restaurar una instantánea'): Promise<InformeRestauracion> {
    return this.#encolar(async () => {
      const contenido = await this.#instantaneas.contenido(id)
      if (contenido === undefined) throw new ErrorOperacion('Esa instantánea ya no está guardada.')
      return this.#restaurarDesde(contenido, detalle)
    })
  }

  async #restaurarDesde(contenido: unknown, detalle: string): Promise<InformeRestauracion> {
    const lectura = leerCopiaObjeto(contenido)
    if (!lectura.ok) throw new ErrorOperacion(`La instantánea no se puede usar, así que no se cambió nada. ${lectura.error}`)
    const plan = this.#planReemplazo(lectura.copia)
    const ajustes: Record<string, unknown> = { [AJUSTE.listas]: plan.listas, [AJUSTE.ultimaImportacion]: null }
    if (plan.cambios) await this.#instantaneaDeLoActual('restaurar', detalle)
    const cuenta = balance(this.#estado, plan.nuevo)
    await this.#confirmar(plan.cambios ? plan.nuevo : this.#estado, ajustes)
    return { ...cuenta, avisos: plan.avisos, cambios: plan.cambios }
  }
}
