import { limpiar } from '../dominio/normalizar'
import { LISTAS_POR_DEFECTO, type FichaPorTabla, type Listas, type Tabla } from '../dominio/tipos'
import type { Fuentes } from '../dominio/validacion'
import { abrirBaseDatos } from './apertura'
import { NOMBRE_BD, type BaseDatos } from './bd'
import { diferencias, type TablaGuardada } from './cambios'
import {
  comparar,
  esLoMismo,
  estaVacio,
  leerArchivo,
  loQueSeAnota,
  situacionDeLasCopias,
  type CopiasAnotadas,
  type LoDeAqui,
  type No,
  type SituacionDeLasCopias,
} from './comprobar-copia'
import { prepararCopia } from './copia-lista'
import { posiblesDuplicados } from './duplicados'
import { ErrorOperacion } from './error-operacion'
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
import { crudoDesdeTablas, fuentesDe, mapa, type Estado } from './estado'
import { formularios } from './formularios'
import { choqueDeTablas, crearCopia, leerCopiaObjeto, vuelveIgual, type Copia } from './formato2'
import { gestoDeFormulario, guardarEn, nuevoId, type Clon, type Destino, type EntradaPorTabla } from './guardar-en'
import { avisosNuevos, balanceDeFusion, balanceDeReemplazo, fusionarListas, type Balance, type CopiaLeida } from './importacion'
import { informeDeImportar, informeDeRestaurar, informeDesdeLaInstantanea, loDicho, type Informe, type LoDicho } from './informe'
import {
  AlmacenInstantaneas,
  ErrorInstantanea,
  nombreBaseInstantaneas,
  resumenDe,
  type Instantanea,
  type MotivoInstantanea,
  type ResumenInstantanea,
} from './instantaneas'
import { crudoVacio, iguales, mismoCrudo, TABLAS_DEL_CRUDO } from './nucleo/crudo'
import type { Efecto } from './nucleo/efecto'
import { ensayarAhora, type Escritura, type Gesto } from './nucleo/escritura'
import { fusionarCrudo, type Gano } from './nucleo/fusion'
import type { Foto } from './nucleo/informe-union'
import type { Crudo, Derivado } from './nucleo/tipos'
import { vista } from './nucleo/vista'
import { guardarPosicion } from './posicion-biblia'
import {
  ErrorVaciadoCaducado,
  SIN_COPIA_BUENA,
  SIN_LO_NECESARIO,
  YA_ESTA_VACIO,
  type PruebaDeCopia,
  type VaciadoPreparado,
} from './vaciar'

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
  /** La última copia que el dueño comprobó: de cuándo es y qué cambios lleva (ver comprobar-copia.ts). */
  copiaComprobada: 'copiaComprobada',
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

/** Lo que lee y escribe el repositorio. Los formularios a medias van aparte: no son datos, y anotarlos no es un cambio. */
const TABLAS_DE_LA_BASE = [...TABLAS_DEL_CRUDO, 'ajustes'] as const

/** Identificadores de lo guardado, por tabla. */
type PorComprobar = [TablaGuardada, string[]][]

/** ¿Está en lo leído alguno de esos registros? Sí, si no hay ninguno que buscar. */
function quedaAlguno(registros: PorComprobar | null, leido: Crudo): boolean {
  return !registros || registros.some(([tabla, ids]) => ids.some((id) => leido[tabla].has(id)))
}

/** ¿Está en la base alguno de esos registros? */
async function quedaAlgunoEnLaBase(bd: BaseDatos, registros: PorComprobar): Promise<boolean> {
  for (const [tabla, ids] of registros) {
    if ((await bd.table(tabla).where(':id').anyOf(ids).limit(1).primaryKeys()).length > 0) return true
  }
  return false
}

/**
 * Nunca se guarda nada que no se pueda sacar en una copia y volver a leer igual: con un solo registro así, la copia entera se rechazaría,
 * y el dueño no lo sabría hasta que le hiciera falta. Si uno ya estaba así, se deja seguir: no se empeora nada, y tiene que poder
 * mandarlo a la papelera o corregirlo.
 */
function exigirQueVuelva(antes: Crudo, despues: Crudo): void {
  const seEstropea = (tabla: TablaGuardada, id: string) => !vuelveIgual(despues, tabla, id) && (!antes[tabla].has(id) || vuelveIgual(antes, tabla, id))
  if (diferencias(antes, despues).some(({ tabla, poner }) => poner.some(({ id }) => seEstropea(tabla, id))))
    throw new ErrorOperacion('No se guardó: una copia con esto no se podría volver a leer. Es un fallo de la app, no tuyo, y lo que ya tenías sigue igual.')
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

/** Algo que ha hecho el dueño, ya guardado: cómo estaba todo, cómo quedó y qué cambia de lo que ve. */
export interface Hecho {
  hecho: true
  antes: Foto
  despues: Foto
  efecto: Efecto
}

/** Lo que pasaría si se hiciera un gesto. Se le anuncia al dueño y, si dice que sí, se hace exactamente eso: `hacer(plan)`. */
export interface Plan {
  readonly gesto: Gesto
  readonly escritura: Escritura
  readonly antes: Foto
  readonly despues: Foto
  readonly efecto: Efecto
}

/** No se guardó nada: los datos han cambiado desde que se anunció. Este es el plan con los de ahora, para volver a anunciarlo. */
export interface Caducado {
  hecho: false
  plan: Plan
}

export type ModoDeImportar = 'fusionar' | 'reemplazar'

export interface InformeImportacion extends Balance {
  modo: ModoDeImportar
  /** Grupos de posibles duplicados después de importar. */
  duplicados: number
  /** false si la copia no cambiaba nada (entonces tampoco se guarda instantánea). */
  cambios: boolean
  /** Lo que hay que decir de lo que se ve ahora, y que antes no había que decir. */
  avisos: string[]
  /** Cómo estaba todo y cómo quedó: con las dos se dice por su nombre lo que ha cambiado. */
  antes: Foto
  despues: Foto
  /** De quién se quedó cada cosa que no era igual en los dos lados; null al reemplazar, que no junta nada. */
  gano: Gano | null
  /** Qué ha cambiado, por su nombre. null: ha fallado al hacerlo; lo importado está bien, y se puede deshacer. */
  informe: Informe | null
}

export interface UltimaImportacion {
  instantanea: string
  /** Cuándo se importó (ms): es también el «último cambio» que dejó la importación. */
  cuando: number
  modo: ModoDeImportar
  /** Nombre del archivo importado (puede estar vacío). */
  archivo: string
  /** De qué habló su informe, para poder repetirlo. Falta en las que hizo la versión 1, y si no se pudo hacer. */
  dicho?: LoDicho
}

/** El informe de la última importación, hecho otra vez con lo de ahora. */
export interface InformeRepetido {
  informe: Informe
  /** Cómo estaba todo antes de importar: hace falta para decir qué volvería al recuperar algo. */
  antes: Foto
  importacion: UltimaImportacion
}

/** Lo que se enseñó al pedir «Deshacer la última importación» (ver deshacerUltimaImportacion). */
export interface ImportacionEsperada {
  /** La instantánea de la importación que se nombró (la de su UltimaImportacion). */
  instantanea: string
  /** El «último cambio» que había entonces (con él se dijo si hubo cambios después de importar). */
  ultimoCambio: number
}

export interface InformeRestauracion {
  /** Fichas que aparecen o vuelven a verse. */
  anadidos: number
  /** Fichas que dejan de verse o van a la papelera. */
  borrados: number
  /** Fichas que se siguen viendo, pero distintas (p. ej., cambios hechos después de importar). */
  modificados: number
  avisos: string[]
  /** false si los datos ya eran iguales a los de la instantánea. */
  cambios: boolean
  /** Cómo estaba todo y cómo ha quedado. */
  antes: Foto
  despues: Foto
  /** Qué ha cambiado, por su nombre. null: ha fallado al hacerlo; lo restaurado está bien. */
  informe: Informe | null
}

/** Lo que se sabe de un archivo después de comprobarlo. Si lleva lo de ahora, con la prueba que pide `vaciar`. */
export type Comprobacion = ({ igual: true; frase: string; prueba: PruebaDeCopia } | No) & {
  /** Cuándo se hizo (ms); null si no lo dice o si no se ha podido leer. */
  hechaEn: number | null
  /** Cuánto se ve con ella; null si no se ha podido leer. */
  resumen: ResumenInstantanea | null
  /** Consta que esa copia está comprobada (ver `situacionDeLasCopias`). */
  anotada: boolean
}

/** Tipos que añadir a las listas editables (los que ya están no se repiten). */
export interface TiposNuevos {
  tiposAutor?: string[]
  tiposDocumento?: string[]
}

/** De un vaciado que se ha preparado: el «último cambio» de los datos que tenía delante y la instantánea de antes. */
interface Vaciado {
  ultimoCambio: number
  instantanea: string
}

const fotoDe = (crudo: Crudo): Foto => ({ crudo, calculo: vista(crudo) })

/** El informe es un añadido: si fallara al hacerlo, el dueño tiene que poder importar, deshacer y restaurar igual. */
function siSePuede<T>(hacer: () => T): T | null {
  try {
    return hacer()
  } catch {
    return null
  }
}

/**
 * Acceso a los datos: los mantiene en memoria (para que todo vaya rápido) y guarda cada cambio
 * en la base de datos del navegador al momento, en una sola transacción.
 *
 * Tiene lo guardado y, calculado de ello, lo que se ve. Lo que se enseña o se cuenta sale siempre de lo que se ve; lo que se escribe
 * en la base, en las copias y en las instantáneas, de lo guardado. Cómo quedaría lo que se ve se calcula ANTES de guardar: si eso
 * fallara, no se guarda nada.
 */
export class Repositorio {
  #bd: BaseDatos
  #instantaneas: AlmacenInstantaneas
  /** Lo guardado y lo que se ve. Mientras no cambien los datos, es el mismo objeto: así se sabe si un plan sigue valiendo. */
  #foto: Foto = fotoDe(crudoVacio())
  #ajustes = new Map<string, unknown>()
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
  /** Lo que ha dado para vaciar el glosario, y de qué datos es (su «último cambio»): no vale nada que no esté aquí (ver `vaciar`). */
  #vaciados = new WeakMap<VaciadoPreparado, Vaciado>()
  #pruebas = new WeakMap<PruebaDeCopia, { ultimoCambio: number; copia: Pick<CopiaLeida, 'hechaEn' | 'huella'> }>()
  #ultimoVaciado: Vaciado | null = null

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
    // Antes de que se abra ningún formulario: lo que haya a medias es lo último que se anotó.
    await formularios.conectar(bd)
    if (typeof BroadcastChannel !== 'undefined') {
      abierto.#canal = new BroadcastChannel(`glosario:${nombre}`)
      abierto.#canal.onmessage = () => {
        void abierto.recargar('otra-pestana').catch(() => undefined)
      }
    }
    return abierto
  }

  /** Lo que se ve ahora (no se modifica: para cambiar algo, los métodos del repositorio). */
  get estado(): Estado {
    return this.#foto.calculo.visto
  }

  /** Por qué se ve lo que se ve cuando no es, sin más, lo guardado; y los avisos. */
  get derivado(): Derivado {
    return this.#foto.calculo.derivado
  }

  /** Lo guardado y lo que se ve, juntos: para lo que tiene que mirar los dos, o comparar con después. */
  get foto(): Foto {
    return this.#foto
  }

  get fuentes(): Fuentes {
    return fuentesDe(this.estado)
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
    const { filas, ajustes } = await this.#conReintentos(() =>
      bd.transaction('r', TABLAS_DE_LA_BASE, async () => ({
        filas: new Map(await Promise.all(TABLAS_DEL_CRUDO.map((t) => bd.table<{ id: string }>(t).toArray().then((f) => [t, f] as const)))),
        ajustes: await bd.ajustes.toArray(),
      })),
    )
    const crudo = crudoDesdeTablas((tabla) => filas.get(tabla) ?? [])
    const leidos = new Map(ajustes.map((a) => [a.clave, a.valor]))
    if (
      !primera &&
      (this.#esOtraBase(leidos.get(AJUSTE.idBase), leidos.get(AJUSTE.revision)) || !quedaAlguno(this.#registrosPorComprobar(), crudo))
    ) {
      this.#marcarIncidencia('datos-desaparecidos')
      throw new ErrorDatosDesaparecidos()
    }
    if (!mismoCrudo(this.#foto.crudo, crudo)) this.#foto = fotoDe(crudo)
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
  #registrosPorComprobar(): PorComprobar | null {
    if (this.#ajustes.has(AJUSTE.idBase)) return null
    const { crudo } = this.#foto
    const registros = TABLAS_DEL_CRUDO.map((tabla): PorComprobar[number] => [tabla, [...crudo[tabla].keys()]]).filter(([, ids]) => ids.length > 0)
    return registros.length > 0 ? registros : null
  }

  /**
   * Al abrir: si la base aún no tiene identificador (ver AJUSTE.idBase), se lo pone. Si no se puede, no pasa nada:
   * se pone en el primer guardado que salga bien, y hasta entonces se comprueba de otra forma (#registrosPorComprobar).
   */
  async #asegurarIdBase(): Promise<void> {
    if (this.#ajustes.has(AJUSTE.idBase)) return
    await this.#encolar(() => this.#confirmar(this.#foto, { [AJUSTE.idBase]: crypto.randomUUID() })).catch(() => undefined)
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

  /** Guarda (ver #escribir) y, si había algo que guardar, avisa. */
  async #confirmar(nueva: Foto, ajustes: Record<string, unknown> = {}): Promise<void> {
    if (await this.#escribir(nueva, ajustes)) this.#anunciar()
  }

  /** Los datos o los ajustes han cambiado: se avisa a lo que se ve en esta pestaña y a las otras. */
  #anunciar(): void {
    this.#avisar('aqui')
    this.#canal?.postMessage({ tipo: 'cambio' })
  }

  /**
   * Guarda en la base de datos lo que cambia de `nueva` respecto a lo que hay, y la adopta. Devuelve false si no había nada
   * que guardar. No avisa a nadie: lo hace quien la llama (#anunciar), cuando haya terminado del todo.
   * Si otra pestaña o ventana guardó algo que esta aún no había leído, no guarda nada (para no pisarlo):
   * vuelve a leer los datos, para que se vean al día, y lanza ErrorCambioAjeno.
   * Si la base ya no es la que leyó esta pestaña (el navegador la borró), no guarda nada ni la vuelve a leer:
   * lo que hay en memoria puede ser lo único que queda (ErrorDatosDesaparecidos).
   * Si al reintentar resulta que un intento anterior sí se guardó (la conexión se cortó justo después), ya está:
   * no se repite, aunque después haya guardado otra pestaña (entonces se lee todo, con lo suyo; ver #leidoTrasGuardar).
   */
  async #escribir(nueva: Foto, ajustes: Record<string, unknown>, ahora: number = this.#marcaDeCambio()): Promise<boolean> {
    const cambios = diferencias(this.#foto.crudo, nueva.crudo)
    const hayDatos = cambios.length > 0
    if (!hayDatos && Object.keys(ajustes).length === 0) return false
    // Las listas de tipos (de autor y de documento) también van en la copia: cambiarlas cuenta como cambio.
    const cambianListas = AJUSTE.listas in ajustes && !iguales(ajustes[AJUSTE.listas] ?? null, this.listasPersonalizadas)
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
    let resultado: 'guardado' | 'ya-estaba' | 'ya-estaba-y-otros'
    try {
      resultado = await this.#conReintentos(() =>
        bd.transaction('rw', TABLAS_DE_LA_BASE, async () => {
          const enLaBase = (await bd.ajustes.get(AJUSTE.revision))?.valor ?? 0
          if (this.#esOtraBase((await bd.ajustes.get(AJUSTE.idBase))?.valor, enLaBase)) throw new ErrorDatosDesaparecidos()
          const guardadas = textosDe((await bd.ajustes.get(AJUSTE.operaciones))?.valor)
          // Un intento anterior de esta misma operación sí se guardó (la conexión se cortó justo después): ya está.
          if (guardadas.includes(operacion)) return enLaBase === leida + 1 ? 'ya-estaba' : 'ya-estaba-y-otros'
          if (enLaBase !== leida) throw new ErrorCambioAjeno()
          if (porComprobar && !(await quedaAlgunoEnLaBase(bd, porComprobar))) throw new ErrorDatosDesaparecidos()
          for (const { tabla, poner, quitar } of cambios) {
            if (quitar.length > 0) await bd.table(tabla).bulkDelete(quitar)
            if (poner.length > 0) await bd.table(tabla).bulkPut(poner)
          }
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
      if (hayDatos) this.#foto = nueva
      for (const [k, v] of Object.entries(todosAjustes)) {
        if (v === null || v === undefined) this.#ajustes.delete(k)
        else this.#ajustes.set(k, v)
      }
      this.#version++
    }
    return true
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
   * Lo que pasaría si se hiciera ese gesto con los datos de ahora, sin guardar nada. Se pide cuando el dueño pulsa, no al pintar la
   * pantalla, y se le anuncia. Si no se puede hacer, lanza el ErrorOperacion que hay que enseñarle.
   */
  preparar(gesto: Gesto): Plan {
    const antes = this.#foto
    const { escritura, crudo, calculo, efecto } = this.#ensayar(gesto)
    return { gesto, escritura, antes, despues: { crudo, calculo }, efecto }
  }

  /** Lo que se hace con la hora de este aparato. La fecha que llevará la decide `ensayarAhora`, y nadie más. */
  #ensayar(gesto: Gesto): ReturnType<typeof ensayarAhora> {
    const { crudo, calculo } = this.#foto
    const ensayo = ensayarAhora(crudo, calculo, gesto, Date.now(), nuevoId)
    exigirQueVuelva(crudo, ensayo.crudo)
    return ensayo
  }

  /**
   * Hace un gesto (nucleo/gestos.ts, nucleo/unir.ts) y lo guarda.
   *
   * Con un plan, hace exactamente lo que se anunció, ni más ni menos; y si desde entonces cambiaron los datos, aquí o en otra pestaña, no
   * hace nada: devuelve el plan de ahora, para volver a anunciarlo.
   */
  hacer(gesto: Gesto): Promise<Hecho>
  hacer(plan: Plan): Promise<Hecho | Caducado>
  hacer(que: Gesto | Plan): Promise<Hecho | Caducado> {
    return this.#encolar(async () => {
      if (typeof que === 'function') return this.#hacerYGuardar(que)
      const caducado = (): Caducado => ({ hecho: false, plan: this.preparar(que.gesto) })
      if (que.antes.crudo !== this.#foto.crudo) return caducado()
      try {
        // Lo mismo, con la fecha de ahora: entre que se anuncia y se confirma puede pasar mucho tiempo.
        return await this.#hacerYGuardar(() => que.escritura)
      } catch (err) {
        // Otra pestaña guardó antes, y ya se ha leído. Si lo que cambió la base era algo de esta, no: hay que decírselo.
        if (err instanceof ErrorCambioAjeno && err.message !== MENSAJE_YA_GUARDADO) return caducado()
        throw err
      }
    })
  }

  async #hacerYGuardar(gesto: Gesto, ajustes: Record<string, unknown> = {}): Promise<Hecho> {
    const antes = this.#foto
    const { crudo, calculo, efecto } = this.#ensayar(gesto)
    const despues = { crudo, calculo }
    await this.#confirmar(despues, ajustes)
    return { hecho: true, antes, despues, efecto }
  }

  /**
   * Lo que se escribe en un formulario: `fn` lo pone, con las funciones de guardar-en.ts, en un clon de lo que se ve, y se guarda todo
   * junto. Si `fn` lanza un error, no se guarda nada. Con `anadir`, a la vez añade esos tipos nuevos a las listas.
   */
  modificar<R>(fn: (e: Clon) => R, anadir: TiposNuevos = {}): Promise<Hecho & { resultado: R }> {
    return this.#encolar(async () => {
      let resultado!: R
      const gesto = gestoDeFormulario((e) => {
        resultado = fn(e)
      })
      return { ...(await this.#hacerYGuardar(gesto, this.#listasConTipos(anadir))), resultado }
    })
  }

  /** Crea (destino null) o cambia una sola ficha, como su formulario, y la devuelve tal como se ve después. */
  async guardar<T extends Tabla>(tabla: T, destino: Destino, entrada: EntradaPorTabla[T], anadir: TiposNuevos = {}): Promise<FichaPorTabla[T]> {
    const { resultado: id, despues } = await this.modificar((e) => guardarEn[tabla](e, destino, entrada), anadir)
    return mapa(despues.calculo.visto, tabla).get(id)!
  }

  /**
   * Los ajustes que añaden a las listas de tipos los que aún no están (sin repetir, sin distinguir mayúsculas ni
   * tildes). Se calcula dentro de la cola, con las listas al día: así no se pierde un tipo añadido en otra pestaña.
   */
  #listasConTipos({ tiposAutor = [], tiposDocumento = [] }: TiposNuevos): Record<string, unknown> {
    const limpios = (tipos: string[]) => tipos.map(limpiar).filter(Boolean)
    const listas = fusionarListas(this.listas, { tiposAutor: limpios(tiposAutor), tiposDocumento: limpios(tiposDocumento) })
    return listas === this.listas ? {} : { [AJUSTE.listas]: listas }
  }

  guardarListas(listas: Listas): Promise<void> {
    return this.#encolar(() => this.#confirmar(this.#foto, { [AJUSTE.listas]: listas }))
  }

  guardarAjuste(claveAjuste: string, valor: unknown): Promise<void> {
    return this.#encolar(() => this.#confirmar(this.#foto, { [claveAjuste]: valor }))
  }

  /**
   * Copia completa de lo guardado (también lo de la papelera y lo vaciado). Lleva lo que hay en el momento de pedirla, aunque cambie
   * mientras se termina: la marca para `anotarCopia` es el `ultimoCambio` de ese mismo momento, no el de cuando ya está hecha.
   */
  exportar(ahora: Date = new Date()): Promise<Copia> {
    return crearCopia(this.#foto.crudo, this.listasPersonalizadas, ahora, __VERSION_APP__)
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
          await this.#confirmar(this.#foto, { [AJUSTE.ultimaCopia]: cuando, [AJUSTE.ultimoCambioCopiado]: marca })
          return
        } catch (err) {
          // Otra pestaña guardó algo antes (ya se releyó todo): se vuelve a mirar si la copia lo lleva todo.
          if (!esCambioAjeno(err) || intento >= 3) throw err
        }
      }
    })
  }

  /** De cuándo son la última copia y la última comprobada, y si llevan todos los cambios. */
  situacionDeLasCopias(ahora: number = Date.now()): SituacionDeLasCopias {
    return situacionDeLasCopias(this.#copiasAnotadas(), ahora)
  }

  #copiasAnotadas(): CopiasAnotadas {
    const anotado = <C extends keyof CopiasAnotadas>(clave: C) => this.ajuste<NonNullable<CopiasAnotadas[C]>>(AJUSTE[clave]) ?? null
    return {
      ultimaCopia: anotado('ultimaCopia'),
      ultimoCambioCopiado: anotado('ultimoCambioCopiado'),
      copiaComprobada: anotado('copiaComprobada'),
      ultimoCambio: anotado('ultimoCambio'),
    }
  }

  /**
   * ¿Lleva ese archivo exactamente lo que hay guardado ahora? Si no, dice por qué (ver comprobar-copia.ts). No cambia ningún dato: solo
   * anota que esa copia está comprobada. Si no se puede anotar (no cabe, se perdió la conexión, desaparecieron los datos), lo que dice del
   * archivo sigue siendo verdad de lo que se ve en esta pestaña.
   */
  async comprobarCopia(texto: string): Promise<Comprobacion> {
    const archivo = await leerArchivo(texto)
    const { copia } = archivo
    return this.#encolar(async () => {
      for (let intento = 1; ; intento++) {
        const comparada = comparar(archivo, this.#loGuardado())
        const resumen = copia && resumenDe(comparada.igual ? this.#foto.calculo : vista(copia.crudo))
        const anotar = copia && loQueSeAnota(copia, comparada.igual, this.#copiasAnotadas(), Date.now())
        const comprobacion = {
          ...(comparada.igual ? { ...comparada, prueba: this.#darPrueba(copia!) } : comparada),
          hechaEn: copia?.hechaEn ?? null,
          resumen,
          anotada: false,
        }
        if (!anotar || intento > 3) return comprobacion
        try {
          await this.#confirmar(this.#foto, anotar)
          return { ...comprobacion, anotada: true }
        } catch (err) {
          // Otra pestaña guardó algo antes (ya se releyó todo): se vuelve a mirar si lleva lo de ahora.
          if (!esCambioAjeno(err)) return comprobacion
        }
      }
    })
  }

  #loGuardado(): LoDeAqui {
    return { crudo: this.#foto.crudo, listas: this.listasPersonalizadas, ultimaCopia: this.#copiasAnotadas().ultimaCopia }
  }

  #darPrueba({ hechaEn, huella }: CopiaLeida): PruebaDeCopia {
    const prueba = {} as PruebaDeCopia
    this.#pruebas.set(prueba, { ultimoCambio: this.ultimoCambio, copia: { hechaEn, huella } })
    return prueba
  }

  // -------------------------------------------------------------------------
  // Vaciar el glosario (ver vaciar.ts)
  // -------------------------------------------------------------------------

  /**
   * Lo primero para vaciar el glosario: prepara la copia que el dueño tiene que guardar, y guarda la instantánea de antes, que no cuenta ni
   * se ve hasta que se vacíe. Si no se puede alguna de las dos cosas, lanza el error que lo explica. Se puede pedir las veces que haga falta.
   */
  prepararVaciado(): Promise<VaciadoPreparado> {
    return this.#encolar(async () => {
      await this.#ponerseAlDia()
      if (estaVacio(this.#foto.crudo)) throw new ErrorOperacion(YA_ESTA_VACIO)
      const copia = await prepararCopia(this)
      if (copia.problema !== null) throw new ErrorOperacion(`${SIN_COPIA_BUENA} ${copia.problema}`)
      const { id } = await this.#instantaneaParaVaciar(this.#ultimoVaciado?.instantanea)
      this.#ultimoVaciado = { ultimoCambio: copia.marca, instantanea: id }
      const preparado = { copia, quita: resumenDe(this.#foto.calculo) } as VaciadoPreparado
      this.#vaciados.set(preparado, this.#ultimoVaciado)
      return preparado
    })
  }

  /**
   * Deja el glosario vacío y sin marcas, y a la vez da por hecha la instantánea de antes; devuelve su identificador, para poder volver atrás
   * (`restaurarInstantanea`). Hacen falta lo preparado y la prueba de que la copia está guardada, las dos de lo que hay ahora: si algo cambió
   * desde entonces, aunque sea en otra pestaña, no vacía nada (ErrorVaciadoCaducado). Si falla otra cosa tampoco, y se puede reintentar con lo
   * mismo. Pedirlo dos veces es pedirlo una.
   */
  vaciar(preparado: VaciadoPreparado, prueba: PruebaDeCopia): Promise<string> {
    return this.#encolar(async () => {
      const vaciado = this.#vaciados.get(preparado)
      const probado = this.#pruebas.get(prueba)
      if (!vaciado || !probado) throw new ErrorOperacion(SIN_LO_NECESARIO)
      await this.#ponerseAlDia()
      for (let intento = 1; ; intento++) {
        if (estaVacio(this.#foto.crudo)) {
          if (!this.#hechas().includes(vaciado.instantanea)) throw new ErrorOperacion(YA_ESTA_VACIO)
          // Es otro toque, o el reintento de uno que pareció perdido: ya está hecho, y quizá solo faltó quitar la instantánea que sobra.
          await this.#instantaneas.podar(this.#hechas(), { revisionActual: this.#revision() }).catch(() => undefined)
          break
        }
        if (vaciado.ultimoCambio !== this.ultimoCambio || probado.ultimoCambio !== this.ultimoCambio) throw new ErrorVaciadoCaducado()
        const instantanea = await this.#instantaneaParaVaciar(vaciado.instantanea)
        vaciado.instantanea = instantanea.id
        const ahora = this.#marcaDeCambio()
        // Esa copia lleva todo lo que había: no hay que pedirle al dueño que haga otra de un glosario vacío.
        const copias = loQueSeAnota(probado.copia, true, { ...this.#copiasAnotadas(), ultimoCambio: ahora }, Date.now())
        try {
          await this.#confirmarTrasInstantanea(instantanea, fotoDe(crudoVacio()), { ...copias, [AJUSTE.ultimaImportacion]: null }, ahora)
          break
        } catch (err) {
          // Otra pestaña guardó algo antes (ya se releyó todo): si no cambió ningún dato, se vuelve a intentar.
          if (esCambioAjeno(err) && intento < 3) continue
          // Se perdió la conexión, y quizá sí se vació: por si acaso, tampoco queda sitio en el que seguir.
          if (err instanceof ErrorConexion) guardarPosicion(null)
          throw err
        }
      }
      guardarPosicion(null)
      return vaciado.instantanea
    })
  }

  /** Lee lo que hay de verdad en la base: otra pestaña pudo guardar algo que aquí aún no se sabe, o hacerse algo de esta que pareció perdido. */
  async #ponerseAlDia(): Promise<void> {
    const revision = this.#revision()
    const enDuda = this.#operacionesEnDuda
    await this.#leerTodo()
    if (this.#revision() === revision) return
    const guardadas = textosDe(this.#ajustes.get(AJUSTE.operaciones))
    this.#avisar(enDuda.some((id) => guardadas.includes(id)) ? 'aqui' : 'otra-pestana')
  }

  /**
   * La instantánea de antes de vaciar: la que ya se guardó al prepararlo, si sigue ahí y dice lo que hay ahora, u otra. Puede no estar: al
   * abrirse la app en otra pestaña se borran las pendientes de antes de la última cosa guardada, y anotar la copia es una. Ninguna se da por
   * buena sin volver a leerla: es una de las dos formas de volver atrás.
   */
  async #instantaneaParaVaciar(id?: string): Promise<Instantanea> {
    // La de un vaciado que ya se hizo cuenta como las demás: ni sirve para otro ni se toca.
    if (id !== undefined && !this.#hechas().includes(id)) {
      const pendiente = await this.#instantaneas.renovar(id, this.#revision()).catch(() => null)
      if (pendiente && (await this.#diceLoDeAhora(id))) return pendiente
      if (pendiente) await this.#instantaneas.descartar(id).catch(() => undefined)
    }
    const nueva = await this.#instantaneaDeLoActual('vaciar', 'Antes de vaciar el glosario')
    if (await this.#diceLoDeAhora(nueva.id)) return nueva
    await this.#instantaneas.descartar(nueva.id).catch(() => undefined)
    throw new ErrorOperacion('La instantánea de seguridad no se puede volver a leer, así que no se ha cambiado nada.')
  }

  async #diceLoDeAhora(id: string): Promise<boolean> {
    try {
      const lectura = await leerCopiaObjeto(await this.#instantaneas.contenido(id))
      return lectura.ok && esLoMismo(lectura, this.#loGuardado())
    } catch {
      return false
    }
  }

  // -------------------------------------------------------------------------
  // Importar, instantáneas y deshacer
  // -------------------------------------------------------------------------

  /** Guarda una instantánea de los datos actuales. Si no se puede, lanza un error y no se hace nada más. */
  async #instantaneaDeLoActual(motivo: Exclude<MotivoInstantanea, 'migrar'>, detalle: string): Promise<Instantanea> {
    try {
      // Con la revisión que lee la operación: hasta que la base pase de ella, la operación aún puede hacerse.
      return await this.#instantaneas.guardar(motivo, detalle, await this.exportar(), resumenDe(this.#foto.calculo), Date.now(), {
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
   * Guarda `nueva` después de haber guardado `instantanea` (la de los datos de antes, pendiente). En la misma
   * transacción la anota como hecha; si sale bien, pone en orden las instantáneas (quedan las 3 últimas) y solo entonces avisa: quien
   * mirara la lista antes de quitar la que sobra enseñaría cuatro, y una de ellas ya no se podría restaurar.
   * Si no se pudo guardar, los datos siguen como estaban y esa instantánea sobra: se quita. Se deja (pendiente,
   * sin contar ni verse) si no se sabe si se guardó (se perdió la conexión): al poner orden se mira si consta.
   */
  async #confirmarTrasInstantanea(instantanea: Instantanea, nueva: Foto, ajustes: Record<string, unknown>, ahora?: number): Promise<void> {
    try {
      // Si otra pestaña actualizó la app mientras se guardaba la instantánea, ni se intenta: no se guardó nada.
      this.#comprobarVigente()
    } catch (err) {
      await this.#instantaneas.descartar(instantanea.id).catch(() => undefined)
      throw err
    }
    const hechas = [...this.#hechas().filter((id) => id !== instantanea.id), instantanea.id].slice(-MAXIMO_HECHAS)
    try {
      await this.#escribir(nueva, { ...ajustes, [AJUSTE.instantaneasHechas]: hechas }, ahora)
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
    this.#anunciar()
  }

  /** Cómo quedaría todo si lo guardado fuera exactamente eso, con esas listas de tipos. */
  #conTodoLoGuardado(crudo: Crudo, listas: Listas | null): { despues: Foto; cambios: boolean } {
    const despues = mismoCrudo(this.#foto.crudo, crudo) ? this.#foto : fotoDe(crudo)
    return { despues, cambios: despues !== this.#foto || !iguales(this.listasPersonalizadas, listas) }
  }

  /**
   * Importa una copia ya leída y comprobada. Antes, si va a cambiar algo, guarda una instantánea de los datos actuales
   * (si no se puede guardar, no importa nada).
   * - «fusionar»: de cada cosa se queda el cambio más reciente; no se duplica ni se resucita nada.
   * - «reemplazar»: los datos pasan a ser exactamente los de la copia.
   */
  importar(copia: Pick<CopiaLeida, 'crudo' | 'listas'>, modo: ModoDeImportar, archivo = ''): Promise<InformeImportacion> {
    return this.#encolar(async () => {
      this.#comprobarVigente()
      const antes = this.#foto
      let { crudo, listas } = copia
      let gano: Gano | null = null
      if (modo === 'fusionar') {
        const choque = choqueDeTablas(antes.crudo, copia.crudo)
        if (choque) throw new ErrorOperacion(choque)
        ;({ crudo, gano } = fusionarCrudo(antes.crudo, copia.crudo))
        listas = fusionarListas(this.listasPersonalizadas, copia.listas)
      }
      const { despues, cambios } = this.#conTodoLoGuardado(crudo, listas)
      const contado = siSePuede(() => {
        const informe = informeDeImportar(antes, despues, gano && { gano, copia: copia.crudo })
        return { informe, dicho: loDicho(informe, crudo) }
      })
      if (cambios) {
        const nombre = archivo ? `«${archivo}»` : 'una copia'
        const instantanea = await this.#instantaneaDeLoActual(
          'importar',
          `Antes de importar ${nombre} (${modo === 'fusionar' ? 'Fusionar' : 'Reemplazar'})`,
        )
        // `cuando` coincide con el «último cambio» que deja la importación: así se sabe si hubo cambios después.
        const ahora = this.#marcaDeCambio(Math.max(Date.now(), instantanea.creadaEn))
        const puntero: UltimaImportacion = { instantanea: instantanea.id, cuando: ahora, modo, archivo, ...(contado && { dicho: contado.dicho }) }
        await this.#confirmarTrasInstantanea(instantanea, despues, { [AJUSTE.listas]: listas, [AJUSTE.ultimaImportacion]: puntero }, ahora)
      }
      return {
        ...(modo === 'fusionar' ? balanceDeFusion(antes, despues, copia.crudo) : balanceDeReemplazo(antes.calculo, despues.calculo)),
        modo,
        cambios,
        duplicados: posiblesDuplicados(despues.calculo).length,
        avisos: avisosNuevos(antes.calculo, despues.calculo),
        antes,
        despues,
        gano,
        informe: contado?.informe ?? null,
      }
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

  /**
   * Cómo estaba todo antes de la última importación, mientras siga guardada su instantánea; si no, null. Con esto se puede volver a decir
   * qué cambió, aunque se haya recargado la app.
   */
  async fotoDeAntesDeImportar(): Promise<Foto | null> {
    const importacion = await this.ultimaImportacion()
    return importacion && this.fotoDeInstantanea(importacion.instantanea)
  }

  /** Cómo estaba todo en esa instantánea; null si ya no está guardada. Con esto se puede decir, antes de restaurarla, qué se quitaría. */
  async fotoDeInstantanea(id: string): Promise<Foto | null> {
    const contenido = await this.#contenidoInstantanea(id)
    return contenido ? fotoDe((await leerInstantanea(contenido)).crudo) : null
  }

  /**
   * El informe de la última importación, con lo de ahora y aunque se haya recargado la app, mientras siga guardada su instantánea. null: no hay
   * ninguna que contar, o no se ha podido hacer. `yaLeido`: el que se está enseñando; si es de la misma, no se vuelve a leer su instantánea, que
   * es lo que más tarda.
   */
  async informeDeLaUltimaImportacion(yaLeido?: InformeRepetido | null): Promise<InformeRepetido | null> {
    const importacion = await this.ultimaImportacion()
    if (!importacion) return null
    const { instantanea, dicho } = importacion
    const antes = yaLeido?.importacion.instantanea === instantanea ? yaLeido.antes : await this.fotoDeInstantanea(instantanea)
    if (!antes) return null
    // Mientras se leía ha podido importarse otra: lo de ahora ya no se compara con aquello.
    if (this.ajuste<UltimaImportacion>(AJUSTE.ultimaImportacion)?.instantanea !== instantanea) return this.informeDeLaUltimaImportacion()
    const informe = siSePuede(() => informeDesdeLaInstantanea(antes, this.#foto, { dicho, cambiosDespues: this.cambiosDespuesDe(importacion) }))
    return informe && { informe, antes, importacion }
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
    const antes = this.#foto
    const { crudo, listas } = await leerInstantanea(contenido)
    const { despues, cambios } = this.#conTodoLoGuardado(crudo, listas)
    if (cambios) {
      const instantanea = await this.#instantaneaDeLoActual('restaurar', detalle)
      await this.#confirmarTrasInstantanea(instantanea, despues, { [AJUSTE.listas]: listas, [AJUSTE.ultimaImportacion]: null })
    } else if (deshaciendo) {
      await this.#confirmar(antes, { [AJUSTE.ultimaImportacion]: null })
    }
    const { anadidos, borrados, actualizados: modificados } = balanceDeReemplazo(antes.calculo, despues.calculo)
    const informe = siSePuede(() => informeDeRestaurar(antes, despues))
    return { anadidos, borrados, modificados, avisos: avisosNuevos(antes.calculo, despues.calculo), cambios, antes, despues, informe }
  }
}

/** Lo que hay en una instantánea, que puede ser de un formato antiguo. Si no se puede usar, aún no se ha cambiado nada. */
async function leerInstantanea(contenido: unknown): Promise<CopiaLeida> {
  const lectura = await leerCopiaObjeto(contenido)
  if (!lectura.ok) throw new ErrorOperacion(`La instantánea no se puede usar, así que no se cambió nada. ${lectura.error}`)
  return lectura
}
