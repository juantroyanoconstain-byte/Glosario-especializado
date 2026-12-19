import { clave, limpiar } from '../dominio/normalizar'
import { LISTAS_POR_DEFECTO, TABLAS, type Id, type Listas, type Registro, type RegistroPorTabla, type Tabla } from '../dominio/tipos'
import type { Fuentes } from '../dominio/validacion'
import { abrirBaseDatos } from './apertura'
import { NOMBRE_BD, type BaseDatos } from './bd'
import { choqueDeTablas, crearCopia, leerCopiaObjeto, type Copia } from './copias'
import { posiblesDuplicados } from './duplicados'
import { insertarEjemplos, type InformeEjemplos } from './ejemplos'
import {
  conReintentos,
  ErrorCambioAjeno,
  ErrorConexion,
  ErrorCopiaIncompleta,
  ErrorDatosDesaparecidos,
  esCambioAjeno,
  esDatosDesaparecidos,
  MENSAJE_VERSION_NUEVA,
  MENSAJE_YA_GUARDADO,
  mensajeAlLeer,
  mensajeDeError,
} from './errores'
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
  /**
   * El «último cambio» que llevaba la última copia. Con él se sabe si hay cambios que no van en ninguna copia sin
   * fiarse del reloj (la fecha de la copia puede estar adelantada).
   */
  ultimoCambioCopiado: 'ultimoCambioCopiado',
  /** La última importación que cambió algo, con la instantánea de antes (para «Deshacer la última importación»). */
  ultimaImportacion: 'ultimaImportacion',
  /**
   * Cuántas veces se han guardado cambios en este dispositivo. Cada pestaña recuerda la que leyó: si al guardar
   * la de la base es otra, es que otra pestaña o ventana guardó antes, y no se guarda nada (para no pisar lo suyo).
   */
  revision: 'revision',
  /**
   * Identificadores de las últimas operaciones guardadas. Si la conexión se corta justo después de guardar, al
   * reintentar se reconoce que esa misma operación ya se guardó, aunque otra pestaña haya guardado después: no se
   * repite ni se toma por un cambio de otra pestaña.
   */
  operaciones: 'operaciones',
  /**
   * Identificador de esta base de datos, que no cambia nunca. Si el navegador la borra con la app abierta (y se
   * crea otra vacía), la pestaña lo nota y no sustituye lo que tiene en memoria por la base vacía.
   */
  idBase: 'idBase',
  /**
   * Las últimas instantáneas cuya operación (importar o restaurar) se hizo: se anotan en la misma transacción.
   * Hasta que una consta aquí, no cuenta ni se ve (ver instantaneas.ts).
   */
  instantaneasHechas: 'instantaneasHechas',
} as const

/** Cuántas instantáneas «hechas» se recuerdan (de sobra: se ponen en orden tras cada operación y al abrir). */
const MAXIMO_HECHAS = 10

/** Cuántas operaciones guardadas se recuerdan (ver AJUSTE.operaciones). */
const MAXIMO_OPERACIONES = 20

/** Los textos de una lista guardada en los ajustes (o ninguno, si no es una lista). */
function textosDe(x: unknown): string[] {
  return Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []
}

/** ¿Está alguno de esos registros (identificadores por tabla) entre los leídos? Sí, si no hay ninguno que buscar. */
function quedaAlguno(registros: [Tabla, Id[]][] | null, leidos: { [T in Tabla]: { id: Id }[] }): boolean {
  if (!registros) return true
  return registros.some(([tabla, ids]) => {
    const hay = new Set(leidos[tabla].map((r) => r.id))
    return ids.some((id) => hay.has(id))
  })
}

/** ¿Está en la base alguno de esos registros (identificadores por tabla)? */
async function quedaAlgunoEnLaBase(bd: BaseDatos, registros: [Tabla, Id[]][]): Promise<boolean> {
  for (const [tabla, ids] of registros) {
    if ((await bd.table(tabla).where(':id').anyOf(ids).limit(1).primaryKeys()).length > 0) return true
  }
  return false
}

export type Origen = 'aqui' | 'otra-pestana'

/**
 * Problemas con el almacenamiento que obligan a recargar la app. Con «datos-desaparecidos», antes de recargar
 * hay que descargar una copia: lo que la pestaña tiene en memoria puede ser lo único que queda.
 */
export type Incidencia = 'conexion-perdida' | 'version-nueva' | 'datos-desaparecidos'

/**
 * Cuál manda si hay más de una. Con «versión nueva» no sirve de nada reintentar. Y con los datos borrados, lo que se
 * ve puede ser lo único que queda: eso no se olvida aunque después llegue otra (su aviso, con la copia, ya pide
 * recargar después de hacerla).
 */
const GRAVEDAD: Record<Incidencia, number> = { 'conexion-perdida': 1, 'version-nueva': 2, 'datos-desaparecidos': 3 }

export interface InformeImportacion extends InformeFusion {
  modo: 'fusionar' | 'reemplazar'
  /** Grupos de posibles duplicados después de importar. */
  duplicados: number
  /** false si la copia no cambiaba nada (entonces tampoco se guarda instantánea). */
  cambios: boolean
}

export interface UltimaImportacion {
  instantanea: string
  /** Cuándo se importó (ms): es también el «último cambio» que dejó la importación. */
  cuando: number
  modo: 'fusionar' | 'reemplazar'
  /** Nombre del archivo importado (puede estar vacío). */
  archivo: string
}

/** Lo que se enseñó al pedir «Deshacer la última importación» (ver deshacerUltimaImportacion). */
export interface ImportacionEsperada {
  /** La instantánea de la importación que se nombró (la de su UltimaImportacion). */
  instantanea: string
  /** El «último cambio» que había entonces (con él se dijo si hubo cambios después de importar). */
  ultimoCambio: number
}

export interface InformeRestauracion {
  /** Registros vivos que vuelven o aparecen. */
  anadidos: number
  /** Registros vivos que desaparecen o van a la papelera. */
  borrados: number
  /** Registros vivos que siguen, pero con otro contenido (p. ej., ediciones hechas después de importar). */
  modificados: number
  avisos: string[]
  /** false si los datos ya eran iguales a los de la instantánea. */
  cambios: boolean
}

/** Tipos que añadir a las listas editables (los que ya están no se repiten). */
export interface TiposNuevos {
  tiposAutor?: string[]
  tiposDocumento?: string[]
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

/** Cuántos registros vivos aparecen, desaparecen o cambian al pasar de `antes` a `despues`. */
function balance(antes: Estado, despues: Estado): { anadidos: number; borrados: number; modificados: number } {
  let anadidos = 0
  let borrados = 0
  let modificados = 0
  for (const t of TABLAS) {
    const a = antes[t] as Map<Id, Registro>
    const d = despues[t] as Map<Id, Registro>
    for (const [id, r] of d) {
      if (r.borradoEn !== null) continue
      const previo = a.get(id)
      if (!previo || previo.borradoEn !== null) anadidos++
      else if (!igual(previo, r)) modificados++
    }
    for (const [id, r] of a) {
      if (r.borradoEn !== null) continue
      const ahora = d.get(id)
      if (!ahora || ahora.borradoEn !== null) borrados++
    }
  }
  return { anadidos, borrados, modificados }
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
  #oyentesIncidencias = new Set<(i: Incidencia | null) => void>()
  #incidencia: Incidencia | null = null
  #canal: BroadcastChannel | null = null
  #cola: Promise<unknown> = Promise.resolve()
  #version = 0
  /**
   * Operaciones que no se sabe si se guardaron (se perdió la conexión y no volvió reintentando). Si al guardar
   * otra cosa resulta que la base cambió, y es porque una de estas sí se guardó, se dice eso (y no que otra
   * pestaña cambió los datos).
   */
  #operacionesEnDuda: string[] = []

  private constructor(bd: BaseDatos, instantaneas: AlmacenInstantaneas) {
    this.#bd = bd
    this.#instantaneas = instantaneas
  }

  /**
   * Abre los datos. Si la estructura guardada es de una versión anterior, antes de migrarla guarda una
   * instantánea completa (ver apertura.ts). Si para migrarla hay que esperar a que otra pestaña o ventana cierre
   * la base, llama a `alBloquear` (y sigue esperando).
   */
  static async abrir(nombre: string = NOMBRE_BD, opciones: { alBloquear?: () => void } = {}): Promise<Repositorio> {
    const instantaneas = new AlmacenInstantaneas(nombreBaseInstantaneas(nombre))
    let repo: Repositorio | null = null
    let bd: BaseDatos
    try {
      bd = await abrirBaseDatos(instantaneas, nombre, undefined, {
        // Si al volver a abrirse (tras perderse la conexión) resulta que otra ventana la actualizó: hay que recargar.
        alVersionNueva: (ajustes) => {
          if (repo) repo.#versionNuevaAlReabrir(ajustes)
        },
        alBloquear: opciones.alBloquear,
      })
    } catch (err) {
      instantaneas.cerrar()
      throw err
    }
    repo = new Repositorio(bd, instantaneas)
    const abierto = repo
    instantaneas.alPerderConexion = () => abierto.#marcarIncidencia('conexion-perdida')
    // Otra pestaña abrió una versión más nueva de la app, que necesita actualizar la estructura de los datos:
    // esta deja de escribir (para no estropearlos) y pide recargar.
    // (Si es que alguien borra la base, el aviso es otro: lo que hay en memoria puede ser lo único que queda.)
    bd.on('versionchange', (ev: IDBVersionChangeEvent) => {
      bd.close()
      abierto.#marcarIncidencia(ev.newVersion === null ? 'datos-desaparecidos' : 'version-nueva')
    })
    try {
      await abierto.#leerTodo(true)
    } catch (err) {
      abierto.cerrar()
      throw err
    }
    await abierto.#asegurarIdBase()
    // Se borran las instantáneas que sobren (p. ej., tras migrar o tras perderse la conexión a mitad de una operación).
    await instantaneas.podar(abierto.#hechas(), { revisionActual: abierto.#revision() }).catch(() => undefined)
    if (typeof BroadcastChannel !== 'undefined') {
      abierto.#canal = new BroadcastChannel(`glosario:${nombre}`)
      abierto.#canal.onmessage = () => {
        void abierto.recargar('otra-pestana').catch(() => undefined)
      }
    }
    return abierto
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

  /** `fn` recibe cada incidencia nueva, o null si la que había se arregló sola (ver #conexionRecuperada). */
  suscribirIncidencias(fn: (i: Incidencia | null) => void): () => void {
    this.#oyentesIncidencias.add(fn)
    return () => this.#oyentesIncidencias.delete(fn)
  }

  cerrar(): void {
    this.#canal?.close()
    this.#canal = null
    this.#bd.close()
    this.#instantaneas.cerrar()
  }

  /** Otra pestaña actualizó la estructura de los datos, o la base desapareció: esta ya no debe escribir. */
  #obsoleta(): boolean {
    return this.#incidencia === 'version-nueva' || this.#incidencia === 'datos-desaparecidos'
  }

  #marcarIncidencia(i: Incidencia): void {
    if (this.#incidencia !== null && GRAVEDAD[this.#incidencia] >= GRAVEDAD[i]) return
    this.#incidencia = i
    this.#avisarIncidencia(i)
  }

  /**
   * Al volver a abrir la base (tras perderse la conexión), resulta que otra pestaña o ventana la actualizó a una
   * versión más nueva: hay que recargar. Pero si además es otra base (se borraron los datos y esa otra la creó de
   * nuevo, vacía), lo que se ve puede ser lo único que queda: se avisa de eso, con la copia. Con `ajustes` (los de
   * esa base, o null si no se pudieron leer) se sabe cuál es; si no se pudieron leer, solo se sabe lo de la versión.
   */
  #versionNuevaAlReabrir(ajustes: Map<string, unknown> | null): void {
    const otra = ajustes !== null && this.#esOtraBase(ajustes.get(AJUSTE.idBase), ajustes.get(AJUSTE.revision))
    this.#marcarIncidencia(otra ? 'datos-desaparecidos' : 'version-nueva')
  }

  /** Si se había perdido la conexión y una lectura o escritura vuelve a salir bien, ya no hace falta recargar. */
  #conexionRecuperada(): void {
    if (this.#incidencia !== 'conexion-perdida') return
    this.#incidencia = null
    this.#avisarIncidencia(null)
  }

  #avisarIncidencia(i: Incidencia | null): void {
    for (const fn of this.#oyentesIncidencias) {
      try {
        fn(i)
      } catch (err) {
        console.error(err)
      }
    }
  }

  /** Si otra pestaña actualizó la estructura de los datos (o la base desapareció), esta no debe escribir ni leer. */
  #comprobarVigente(): void {
    if (this.#incidencia === 'datos-desaparecidos') throw new ErrorDatosDesaparecidos()
    if (this.#obsoleta()) throw new ErrorConexion(MENSAJE_VERSION_NUEVA)
  }

  /**
   * Hace una operación con la base de datos. Si la conexión se perdió (iPhone y iPad la cortan a veces al
   * volver del segundo plano), la vuelve a abrir y lo reintenta. Si no se recupera, avisa para recargar.
   */
  async #conReintentos<T>(op: () => Promise<T>): Promise<T> {
    const resultado = await conReintentos(this.#bd, op, {
      comprobar: () => this.#comprobarVigente(),
      alAgotar: () => this.#marcarIncidencia('conexion-perdida'),
    })
    this.#conexionRecuperada()
    return resultado
  }

  /**
   * Lee todos los datos. Si no es la primera lectura y la base ya no es la que se leyó (se borró y quizá se creó
   * otra), no sustituye lo que hay en memoria: marca la incidencia y lanza ErrorDatosDesaparecidos.
   */
  async #leerTodo(primera = false): Promise<void> {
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
    const leidos = new Map(ajustes.map((a) => [a.clave, a.valor]))
    if (
      !primera &&
      (this.#esOtraBase(leidos.get(AJUSTE.idBase), leidos.get(AJUSTE.revision)) ||
        !quedaAlguno(this.#registrosPorComprobar(), { terminos, autores, obras, ediciones, definiciones }))
    ) {
      this.#marcarIncidencia('datos-desaparecidos')
      throw new ErrorDatosDesaparecidos()
    }
    this.#estado = estadoDesdeDatos({ terminos, autores, obras, ediciones, definiciones, marcas })
    this.#ajustes = leidos
    this.#version++
    // Lo que se ve ya es lo que hay en la base: ya no hay dudas sobre lo que se guardó.
    this.#operacionesEnDuda = []
  }

  /**
   * ¿Es otra base de datos que la que leyó esta pestaña? Lo es si tiene otro identificador (o ninguno, si la
   * leída lo tenía) o si su revisión es menor (las revisiones solo suben).
   */
  #esOtraBase(idEnLaBase: unknown, revisionEnLaBase: unknown): boolean {
    const nuestro = this.#ajustes.get(AJUSTE.idBase)
    if (nuestro !== undefined && idEnLaBase !== nuestro) return true
    return (typeof revisionEnLaBase === 'number' ? revisionEnLaBase : 0) < this.#revision()
  }

  /**
   * Si no hay identificador de la base en memoria (datos de una versión anterior de la app a los que no se pudo
   * poner uno al abrir), una base nueva solo se nota en que ya no está ninguno de los registros que tiene esta
   * pestaña. Para comprobarlo: sus identificadores, por tabla. null si hay identificador o no hay registros.
   */
  #registrosPorComprobar(): [Tabla, Id[]][] | null {
    if (this.#ajustes.has(AJUSTE.idBase)) return null
    const registros = TABLAS.map((t): [Tabla, Id[]] => [t, [...this.#estado[t].keys()]]).filter(([, ids]) => ids.length > 0)
    return registros.length > 0 ? registros : null
  }

  /**
   * Al abrir: si la base aún no tiene identificador (ver AJUSTE.idBase), se lo pone. Si no se puede, no pasa nada:
   * se pone en el primer guardado que salga bien, y hasta entonces se comprueba de otra forma (#registrosPorComprobar).
   */
  async #asegurarIdBase(): Promise<void> {
    if (this.#ajustes.has(AJUSTE.idBase)) return
    await this.#encolar(() => this.#confirmar(this.#estado, { [AJUSTE.idBase]: crypto.randomUUID() })).catch(() => undefined)
  }

  /** Vuelve a leer todo de la base de datos (p. ej., porque otra pestaña cambió algo). */
  recargar(origen: Origen = 'aqui'): Promise<void> {
    return this.#encolar(async () => {
      this.#comprobarVigente()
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

  /**
   * La marca de tiempo del próximo cambio: la hora actual, pero siempre después del último cambio (aunque el
   * reloj retroceda o dos cambios caigan en el mismo milisegundo). Así, «¿hubo cambios después de X?» no falla.
   */
  #marcaDeCambio(ahora: number = Date.now()): number {
    const ultimo = this.#ajustes.get(AJUSTE.ultimoCambio)
    return typeof ultimo === 'number' && ultimo >= ahora ? ultimo + 1 : ahora
  }

  /** La revisión de los datos que leyó esta pestaña (ver AJUSTE.revision). */
  #revision(): number {
    const r = this.#ajustes.get(AJUSTE.revision)
    return typeof r === 'number' ? r : 0
  }

  /** La revisión que tiene leída esta pestaña: sube con cada cosa que se guarda (también los ajustes). */
  get revision(): number {
    return this.#revision()
  }

  /**
   * La marca del último cambio de los datos o de las listas que hay en memoria (0 si aún no hubo ninguno). Se toma
   * al hacer el archivo de una copia y se pasa a `anotarCopia`: si para entonces cambió, la copia no lleva ese cambio.
   */
  get ultimoCambio(): number {
    const u = this.#ajustes.get(AJUSTE.ultimoCambio)
    return typeof u === 'number' ? u : 0
  }

  /** Las instantáneas cuya operación consta como hecha (ver AJUSTE.instantaneasHechas). */
  #hechas(): string[] {
    const h = this.#ajustes.get(AJUSTE.instantaneasHechas)
    return Array.isArray(h) ? h.filter((x): x is string => typeof x === 'string') : []
  }

  /**
   * Guarda en la base de datos lo que cambia de `nuevo` respecto al estado actual, y lo adopta.
   * Si otra pestaña o ventana guardó algo que esta aún no había leído, no guarda nada (para no pisarlo):
   * vuelve a leer los datos, para que se vean al día, y lanza ErrorCambioAjeno.
   * Si la base ya no es la que leyó esta pestaña (el navegador la borró), no guarda nada ni la vuelve a leer:
   * lo que hay en memoria puede ser lo único que queda (ErrorDatosDesaparecidos).
   * Si al reintentar resulta que un intento anterior sí se guardó (la conexión se cortó justo después), ya está:
   * no se repite, aunque después haya guardado otra pestaña (entonces se lee todo, con lo suyo; ver #leidoTrasGuardar).
   */
  async #confirmar(nuevo: Estado, ajustes: Record<string, unknown> = {}, ahora: number = this.#marcaDeCambio()): Promise<void> {
    const cambios = diferencias(this.#estado, nuevo)
    const hayDatos = hayCambios(cambios)
    if (!hayDatos && Object.keys(ajustes).length === 0) return
    // Las listas de tipos (de autor y de documento) también van en la copia: cambiarlas cuenta como cambio.
    const cambianListas = AJUSTE.listas in ajustes && !igual(ajustes[AJUSTE.listas] ?? null, this.listasPersonalizadas)
    const leida = this.#revision()
    // El mismo identificador en cada intento (ver AJUSTE.operaciones).
    const operacion = crypto.randomUUID()
    const todosAjustes: Record<string, unknown> = { ...ajustes, [AJUSTE.revision]: leida + 1 }
    const porComprobar = this.#registrosPorComprobar()
    if (!this.#ajustes.has(AJUSTE.idBase) && todosAjustes[AJUSTE.idBase] === undefined) todosAjustes[AJUSTE.idBase] = crypto.randomUUID()
    if (hayDatos || cambianListas) {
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
    let resultado: 'guardado' | 'ya-estaba' | 'ya-estaba-y-otros'
    try {
      resultado = await this.#conReintentos(() =>
        bd.transaction('rw', [bd.terminos, bd.autores, bd.obras, bd.ediciones, bd.definiciones, bd.marcas, bd.ajustes], async () => {
          const enLaBase = (await bd.ajustes.get(AJUSTE.revision))?.valor ?? 0
          if (this.#esOtraBase((await bd.ajustes.get(AJUSTE.idBase))?.valor, enLaBase)) throw new ErrorDatosDesaparecidos()
          const guardadas = textosDe((await bd.ajustes.get(AJUSTE.operaciones))?.valor)
          // Un intento anterior de esta misma operación sí se guardó (la conexión se cortó justo después): ya está.
          if (guardadas.includes(operacion)) return enLaBase === leida + 1 ? 'ya-estaba' : 'ya-estaba-y-otros'
          if (enLaBase !== leida) throw new ErrorCambioAjeno()
          if (porComprobar && !(await quedaAlgunoEnLaBase(bd, porComprobar))) throw new ErrorDatosDesaparecidos()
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
          await bd.ajustes.put({ clave: AJUSTE.operaciones, valor: [...guardadas, operacion].slice(-MAXIMO_OPERACIONES) })
          return 'guardado'
        }),
      )
    } catch (err) {
      // No se sabe si se guardó: si se guardó, se notará al guardar otra cosa (ver #rechazarPorCambioAjeno).
      if (err instanceof ErrorConexion) this.#operacionesEnDuda = [...this.#operacionesEnDuda, operacion].slice(-MAXIMO_OPERACIONES)
      if (esDatosDesaparecidos(err)) {
        this.#marcarIncidencia('datos-desaparecidos')
        throw new ErrorDatosDesaparecidos()
      }
      if (esCambioAjeno(err)) await this.#rechazarPorCambioAjeno()
      if (err instanceof ErrorOperacion) throw err
      throw new ErrorOperacion(mensajeDeError(err))
    }
    // Lo de esta pestaña ya estaba guardado y después otra guardó lo suyo: se lee todo, con lo de las dos.
    const leidoTodo = resultado === 'ya-estaba-y-otros' && (await this.#leidoTrasGuardar())
    if (!leidoTodo) {
      this.#estado = nuevo
      for (const [k, v] of Object.entries(todosAjustes)) {
        if (v === null || v === undefined) this.#ajustes.delete(k)
        else this.#ajustes.set(k, v)
      }
      this.#version++
    }
    this.#avisar('aqui')
    this.#canal?.postMessage({ tipo: 'cambio' })
  }

  /**
   * Tras ver que lo de esta pestaña ya estaba guardado y que después otra pestaña o ventana guardó lo suyo, vuelve a
   * leer todo. Si no se puede, lo de esta pestaña sigue guardado: no se dice que no se guardó (sería falso, y con una
   * importación o una restauración se descartaría la instantánea de antes, la que permite deshacerla). Devuelve
   * false, y se adopta lo que guardó esta pestaña, como si lo de la otra aún no hubiera llegado: llegará con su aviso,
   * o al guardar otra cosa (la revisión ya no coincide: se lee todo y no se pisa nada). Solo si la base ya no es la que
   * se leyó (se borraron los datos), se lanza ese error: lo que se ve puede ser lo único que queda.
   */
  async #leidoTrasGuardar(): Promise<boolean> {
    try {
      await this.#leerTodo()
      return true
    } catch (err) {
      if (esDatosDesaparecidos(err)) throw err
      return false
    }
  }

  /**
   * Otra pestaña o ventana guardó antes que esta: se leen sus datos (para no pisarlos) y se explica que no se
   * guardó. Si lo que cambió la base fue algo de esta pestaña que parecía perdido (se perdió la conexión justo
   * después de guardarlo), se dice eso: no hay otra pestaña.
   */
  async #rechazarPorCambioAjeno(): Promise<never> {
    const enDuda = this.#operacionesEnDuda
    try {
      await this.#leerTodo()
    } catch (err) {
      throw err instanceof ErrorOperacion ? err : new ErrorOperacion(mensajeDeError(err))
    }
    const guardadas = textosDe(this.#ajustes.get(AJUSTE.operaciones))
    const loAnterior = enDuda.some((id) => guardadas.includes(id))
    this.#avisar(loAnterior ? 'aqui' : 'otra-pestana')
    throw new ErrorCambioAjeno(loAnterior ? MENSAJE_YA_GUARDADO : undefined)
  }

  /**
   * Cambio libre y atómico: `fn` recibe una copia del estado para modificarla (con las funciones `...En`
   * de operaciones) y todo se guarda junto. Si `fn` lanza un error, no se guarda nada.
   */
  modificar<R>(fn: (borrador: Estado, reloj: Reloj) => R, anadir: TiposNuevos = {}): Promise<R> {
    return this.#encolar(async () => {
      const borrador = clonarEstado(this.#estado)
      const resultado = fn(borrador, this.#reloj)
      await this.#confirmar(borrador, this.#listasConTipos(anadir))
      return resultado
    })
  }

  /** Crea (id = null) o modifica un registro. Con `anadir`, a la vez añade esos tipos nuevos a las listas. */
  guardar<T extends Tabla>(tabla: T, id: Id | null, entrada: Campos<T>, anadir: TiposNuevos = {}): Promise<RegistroPorTabla[T]> {
    return this.#encolar(async () => {
      const { nuevo, registro } = guardar(this.#estado, tabla, id, entrada, this.#reloj)
      await this.#confirmar(nuevo, this.#listasConTipos(anadir))
      return registro
    })
  }

  /**
   * Los ajustes que añaden a las listas de tipos los que aún no están (sin repetir, sin distinguir mayúsculas ni
   * tildes). Se calcula dentro de la cola, con las listas al día: así no se pierde un tipo añadido en otra pestaña.
   */
  #listasConTipos(anadir: TiposNuevos): Record<string, unknown> {
    const actual = this.listas
    let nuevas: Listas | null = null
    for (const lista of ['tiposAutor', 'tiposDocumento'] as const) {
      const conocidos = new Set(actual[lista].map(clave))
      const extra: string[] = []
      for (const v of (anadir[lista] ?? []).map(limpiar)) {
        if (!v || conocidos.has(clave(v))) continue
        conocidos.add(clave(v))
        extra.push(v)
      }
      if (extra.length) nuevas = { ...(nuevas ?? actual), [lista]: [...actual[lista], ...extra] }
    }
    return nuevas ? { [AJUSTE.listas]: nuevas } : {}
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

  /**
   * Anota la última copia (solo cuando la descarga empezó o el envío terminó bien). `marca` es `ultimoCambio` al
   * hacer el archivo: si desde entonces cambiaron los datos, aquí o en otra pestaña, la copia no lleva esos cambios
   * y no se anota (ErrorCopiaIncompleta). Si otra pestaña guardó algo que no va en la copia (p. ej., anotó otra
   * copia), se anota igual.
   */
  anotarCopia(cuando: number, marca: number): Promise<void> {
    return this.#encolar(async () => {
      for (let intento = 1; ; intento++) {
        if (this.ultimoCambio !== marca) throw new ErrorCopiaIncompleta()
        try {
          // `marca` es 0 si aún no hubo cambios: cualquiera de después contará como no copiado.
          await this.#confirmar(this.#estado, { [AJUSTE.ultimaCopia]: cuando, [AJUSTE.ultimoCambioCopiado]: marca })
          return
        } catch (err) {
          // Otra pestaña guardó algo antes (ya se releyó todo): se vuelve a mirar si la copia lo lleva todo.
          if (!esCambioAjeno(err) || intento >= 3) throw err
        }
      }
    })
  }

  // -------------------------------------------------------------------------
  // Importar, instantáneas y deshacer
  // -------------------------------------------------------------------------

  /** Guarda una instantánea de los datos actuales. Si no se puede, lanza un error y no se hace nada más. */
  async #instantaneaDeLoActual(motivo: 'importar' | 'restaurar', detalle: string): Promise<Instantanea> {
    try {
      // Con la revisión que lee la operación: hasta que la base pase de ella, la operación aún puede hacerse.
      return await this.#instantaneas.guardar(motivo, detalle, this.exportar(), Date.now(), {
        pendiente: true,
        revisionBase: this.#revision(),
      })
    } catch (err) {
      if (err instanceof ErrorInstantanea && err.faltaEspacio)
        throw new ErrorOperacion(`${err.message} Libera espacio en el dispositivo y vuelve a intentarlo.`)
      throw err
    }
  }

  /**
   * Guarda `nuevo` después de haber guardado `instantanea` (la de los datos de antes, pendiente). En la misma
   * transacción la anota como hecha; si sale bien, pone en orden las instantáneas (quedan las 3 últimas).
   * Si no se pudo guardar, los datos siguen como estaban y esa instantánea sobra: se quita. Se deja (pendiente,
   * sin contar ni verse) si no se sabe si se guardó (se perdió la conexión): al poner orden se mira si consta.
   */
  async #confirmarTrasInstantanea(instantanea: Instantanea, nuevo: Estado, ajustes: Record<string, unknown>, ahora?: number): Promise<void> {
    try {
      // Si otra pestaña actualizó la app mientras se guardaba la instantánea, ni se intenta: no se guardó nada.
      this.#comprobarVigente()
    } catch (err) {
      await this.#instantaneas.descartar(instantanea.id).catch(() => undefined)
      throw err
    }
    const hechas = [...this.#hechas().filter((id) => id !== instantanea.id), instantanea.id].slice(-MAXIMO_HECHAS)
    try {
      await this.#confirmar(nuevo, { ...ajustes, [AJUSTE.instantaneasHechas]: hechas }, ahora)
    } catch (err) {
      // Tras un conflicto con otra pestaña ya se releyó la base: si la instantánea consta como hecha, la operación
      // se hizo (y se da por buena). Si no consta, no se hizo y la instantánea sobra. Si se perdió la conexión, no
      // se sabe: se deja pendiente (sin contar ni verse) hasta que se sepa (ver podar).
      const hecha = esCambioAjeno(err) && this.#hechas().includes(instantanea.id)
      if (!hecha) {
        if (!(err instanceof ErrorConexion)) await this.#instantaneas.descartar(instantanea.id).catch(() => undefined)
        throw err
      }
    }
    await this.#instantaneas.podar(this.#hechas(), { revisionActual: this.#revision() }).catch(() => undefined)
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
      this.#comprobarVigente()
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
        const cuenta = balance(this.#estado, nuevo)
        informe = {
          anadidos: cuenta.anadidos,
          actualizados: cuenta.modificados,
          borrados: cuenta.borrados,
          restaurados: 0,
          otros: 0,
          conservados: 0,
          avisos: plan.avisos,
        }
      }
      if (cambios) {
        const nombre = archivo ? `«${archivo}»` : 'una copia'
        const instantanea = await this.#instantaneaDeLoActual(
          'importar',
          `Antes de importar ${nombre} (${modo === 'fusionar' ? 'Fusionar' : 'Reemplazar'})`,
        )
        // `cuando` coincide con el «último cambio» que deja la importación: así se sabe si hubo cambios después.
        const ahora = this.#marcaDeCambio(Math.max(Date.now(), instantanea.creadaEn))
        const puntero: UltimaImportacion = { instantanea: instantanea.id, cuando: ahora, modo, archivo }
        ajustes = { ...ajustes, [AJUSTE.ultimaImportacion]: puntero }
        await this.#confirmarTrasInstantanea(instantanea, nuevo, ajustes, ahora)
      }
      return { ...informe, modo, cambios, duplicados: posiblesDuplicados(nuevo).length }
    })
  }

  /** Las instantáneas guardadas en este dispositivo, de la más reciente a la más antigua (sin las pendientes). */
  instantaneas(): Promise<Instantanea[]> {
    return this.#instantaneas.listar(this.#hechas())
  }

  /** La última importación que se puede deshacer (si su instantánea sigue guardada), o null. */
  async ultimaImportacion(): Promise<UltimaImportacion | null> {
    const puntero = this.ajuste<UltimaImportacion>(AJUSTE.ultimaImportacion)
    if (!puntero || typeof puntero.instantanea !== 'string') return null
    return (await this.#instantaneas.existe(puntero.instantanea)) ? puntero : null
  }

  /** true si los datos cambiaron después de esa importación (deshacerla también quitaría esos cambios). */
  cambiosDespuesDe(importacion: UltimaImportacion): boolean {
    return (this.ajuste<number>(AJUSTE.ultimoCambio) ?? 0) > importacion.cuando
  }

  /**
   * Vuelve a dejar los datos exactamente como estaban antes de la última importación. Antes guarda una
   * instantánea de lo actual (por si quieres volver a ello).
   * Con `esperada` (lo que se enseñó al pedirlo), solo si la última importación sigue siendo esa y los datos no han
   * cambiado desde entonces: la orden espera su turno (p. ej., tras otra importación que aún no ha terminado), y
   * mientras se pide, otra pestaña o ventana puede importar o cambiar algo. Si no, no deshace nada y dice por qué:
   * nunca deshace otra importación que la que se nombró, ni cambios de los que no se avisó.
   */
  deshacerUltimaImportacion(esperada?: ImportacionEsperada): Promise<InformeRestauracion> {
    return this.#encolar(async () => {
      this.#comprobarVigente()
      const puntero = this.ajuste<UltimaImportacion>(AJUSTE.ultimaImportacion)
      if (!puntero) throw new ErrorOperacion('No hay ninguna importación que deshacer.')
      if (esperada && puntero.instantanea !== esperada.instantanea)
        throw new ErrorOperacion(
          'Mientras tanto se importó otra copia, así que la última importación ya es otra: mírala más arriba y, si quieres deshacerla, vuelve a pulsar «Deshacer la última importación».',
        )
      if (esperada && this.ultimoCambio !== esperada.ultimoCambio)
        throw new ErrorOperacion(
          'Mientras tanto cambiaron tus datos (quizá en otra pestaña o ventana), y deshacer la importación también desharía esos cambios. Si aun así quieres hacerlo, vuelve a pulsar «Deshacer la última importación».',
        )
      const contenido = await this.#contenidoInstantanea(puntero.instantanea)
      if (contenido === undefined)
        throw new ErrorOperacion('Ya no está la instantánea de antes de esa importación (solo se guardan las 3 últimas): no se puede deshacer.')
      const nombre = puntero.archivo ? `«${puntero.archivo}»` : 'la copia'
      return this.#restaurarDesde(contenido, `Antes de deshacer la importación de ${nombre}`, true)
    })
  }

  /** Deja los datos exactamente como estaban en la instantánea. Antes guarda una instantánea de lo actual. */
  restaurarInstantanea(id: string, detalle = 'Antes de restaurar una instantánea'): Promise<InformeRestauracion> {
    return this.#encolar(async () => {
      this.#comprobarVigente()
      const contenido = await this.#contenidoInstantanea(id)
      if (contenido === undefined) throw new ErrorOperacion('Esa instantánea ya no está guardada.')
      return this.#restaurarDesde(contenido, detalle)
    })
  }

  /**
   * El contenido de una instantánea (o undefined si ya no está). Si no se puede leer, aún no se ha cambiado nada:
   * no es un error en duda (como perder la conexión al guardar), y no se presenta como tal. Tampoco se dice «No se
   * pudo guardar»: solo se estaba leyendo.
   */
  async #contenidoInstantanea(id: string): Promise<unknown> {
    try {
      return await this.#instantaneas.contenido(id)
    } catch (err) {
      throw new ErrorOperacion(mensajeAlLeer('No se pudo leer la instantánea', err))
    }
  }

  /**
   * Deja los datos exactamente como en `contenido` (una instantánea), guardando antes una de lo actual. Después ya
   * no se ofrece «Deshacer la última importación». Si ya estaban así, no se guarda nada; al deshacer, solo se da la
   * importación por deshecha.
   */
  async #restaurarDesde(contenido: unknown, detalle: string, deshaciendo = false): Promise<InformeRestauracion> {
    const lectura = leerCopiaObjeto(contenido)
    if (!lectura.ok) throw new ErrorOperacion(`La instantánea no se puede usar, así que no se cambió nada. ${lectura.error}`)
    const plan = this.#planReemplazo(lectura.copia)
    const cuenta = balance(this.#estado, plan.nuevo)
    if (plan.cambios) {
      const instantanea = await this.#instantaneaDeLoActual('restaurar', detalle)
      await this.#confirmarTrasInstantanea(instantanea, plan.nuevo, { [AJUSTE.listas]: plan.listas, [AJUSTE.ultimaImportacion]: null })
    } else if (deshaciendo) {
      await this.#confirmar(this.#estado, { [AJUSTE.ultimaImportacion]: null })
    }
    return { ...cuenta, avisos: plan.avisos, cambios: plan.cambios }
  }
}
