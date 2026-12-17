import { clave } from '../dominio/normalizar'
import { LISTAS_POR_DEFECTO, TABLAS, type Id, type Listas, type Registro, type RegistroPorTabla, type Tabla } from '../dominio/tipos'
import type { Fuentes } from '../dominio/validacion'
import { crearBaseDatos, NOMBRE_BD, type BaseDatos } from './bd'
import { choqueDeTablas, crearCopia, type Copia } from './copias'
import { posiblesDuplicados } from './duplicados'
import { insertarEjemplos, type InformeEjemplos } from './ejemplos'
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
import { repararIntegridad } from './integridad'
import {
  ErrorOperacion,
  guardar,
  mandarAPapelera,
  restaurar,
  vaciarPapelera,
  type Campos,
} from './operaciones'
import { crearReloj, type Reloj } from './reloj'

export const AJUSTE = {
  listas: 'listas',
  ultimoCambio: 'ultimoCambio',
  ultimaCopia: 'ultimaCopia',
} as const

export type Origen = 'aqui' | 'otra-pestana'

export interface InformeImportacion extends InformeFusion {
  modo: 'fusionar' | 'reemplazar'
  /** Grupos de posibles duplicados después de importar. */
  duplicados: number
}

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

/** Traduce los errores de almacenamiento a mensajes claros. */
export function mensajeDeError(err: unknown): string {
  if (err instanceof ErrorOperacion) return err.message
  const nombres: string[] = []
  let e: unknown = err
  for (let i = 0; i < 4 && e && typeof e === 'object'; i++) {
    const n = (e as { name?: unknown }).name
    if (typeof n === 'string') nombres.push(n)
    e = (e as { inner?: unknown }).inner
  }
  if (nombres.includes('QuotaExceededError'))
    return 'No queda espacio en este dispositivo para guardar. Libera espacio y vuelve a intentarlo: lo escrito no se ha perdido.'
  const texto = err instanceof Error ? err.message : String(err)
  if (/connection to indexed database server lost/i.test(texto) || nombres.includes('DatabaseClosedError'))
    return 'Se perdió la conexión con el almacenamiento del navegador. Pulsa «Recargar»: lo escrito en el formulario se conserva.'
  return `No se pudo guardar: ${texto}`
}

/**
 * Acceso a los datos: los mantiene en memoria (para que todo vaya rápido) y guarda cada cambio
 * en la base de datos del navegador al momento, en una sola transacción.
 */
export class Repositorio {
  #bd: BaseDatos
  #estado: Estado = estadoVacio()
  #ajustes = new Map<string, unknown>()
  #reloj: Reloj = crearReloj()
  #oyentes = new Set<(origen: Origen) => void>()
  #canal: BroadcastChannel | null = null
  #cola: Promise<unknown> = Promise.resolve()
  #version = 0

  private constructor(bd: BaseDatos) {
    this.#bd = bd
  }

  static async abrir(nombre: string = NOMBRE_BD): Promise<Repositorio> {
    const repo = new Repositorio(crearBaseDatos(nombre))
    await repo.#leerTodo()
    if (typeof BroadcastChannel !== 'undefined') {
      repo.#canal = new BroadcastChannel(`glosario:${nombre}`)
      repo.#canal.onmessage = () => {
        void repo.recargar('otra-pestana')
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

  ajuste<T>(claveAjuste: string): T | undefined {
    return this.#ajustes.get(claveAjuste) as T | undefined
  }

  suscribir(fn: (origen: Origen) => void): () => void {
    this.#oyentes.add(fn)
    return () => this.#oyentes.delete(fn)
  }

  cerrar(): void {
    this.#canal?.close()
    this.#canal = null
    this.#bd.close()
  }

  async #leerTodo(): Promise<void> {
    const bd = this.#bd
    const [terminos, autores, obras, ediciones, definiciones, marcas, ajustes] = await bd.transaction(
      'r',
      [bd.terminos, bd.autores, bd.obras, bd.ediciones, bd.definiciones, bd.marcas, bd.ajustes],
      () =>
        Promise.all([
          bd.terminos.toArray(),
          bd.autores.toArray(),
          bd.obras.toArray(),
          bd.ediciones.toArray(),
          bd.definiciones.toArray(),
          bd.marcas.toArray(),
          bd.ajustes.toArray(),
        ]),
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
    const todosAjustes: Record<string, unknown> = hayDatos ? { ...ajustes, [AJUSTE.ultimoCambio]: ahora } : { ...ajustes }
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
      await bd.transaction(
        'rw',
        [bd.terminos, bd.autores, bd.obras, bd.ediciones, bd.definiciones, bd.marcas, bd.ajustes],
        async () => {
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
        },
      )
    } catch (err) {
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

  /**
   * Importa una copia ya validada.
   * - «fusionar»: por cada registro gana el cambio más reciente; no se duplica ni se resucita nada.
   * - «reemplazar»: los datos pasan a ser exactamente los de la copia.
   */
  importar(copia: Copia, modo: 'fusionar' | 'reemplazar'): Promise<InformeImportacion> {
    return this.#encolar(async () => {
      const entrante = estadoDesdeDatos(copia.datos)
      if (modo === 'fusionar') {
        const choque = choqueDeTablas(this.#estado, copia.datos)
        if (choque) throw new ErrorOperacion(choque)
        const { nuevo, informe } = fusionar(this.#estado, entrante, this.#reloj)
        const actuales = this.listasPersonalizadas
        const listas = fusionarListas(actuales, copia.listas)
        await this.#confirmar(nuevo, listas !== actuales ? { [AJUSTE.listas]: listas } : {})
        return { ...informe, modo, duplicados: posiblesDuplicados(nuevo).length }
      }
      const nuevo = clonarEstado(entrante)
      const avisos = repararIntegridad(nuevo, this.#reloj)
      const antes = this.#estado
      await this.#confirmar(nuevo, { [AJUSTE.listas]: copia.listas })
      const vivosAntes = new Set<Id>()
      for (const t of TABLAS) for (const r of antes[t].values()) if (r.borradoEn === null) vivosAntes.add(r.id)
      let anadidos = 0
      let borrados = 0
      for (const t of TABLAS) {
        for (const r of nuevo[t].values()) if (r.borradoEn === null && !vivosAntes.has(r.id)) anadidos++
      }
      for (const id of vivosAntes) {
        const t = TABLAS.find((x) => nuevo[x].has(id))
        const r = t ? nuevo[t].get(id) : undefined
        if (!r || r.borradoEn !== null) borrados++
      }
      return {
        modo,
        anadidos,
        actualizados: 0,
        borrados,
        restaurados: 0,
        otros: 0,
        conservados: 0,
        avisos,
        duplicados: posiblesDuplicados(nuevo).length,
      }
    })
  }
}
