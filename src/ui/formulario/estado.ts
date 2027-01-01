/**
 * Estado del formulario de «Añadir definición» y «Editar definición» (texto tal como se escribe; se guarda solo en
 * este dispositivo mientras se edita): cómo empieza, cómo se recupera lo anotado y cómo se junta con lo guardado.
 */
import { hoyISO } from '../../dominio/fechas'
import { clave } from '../../dominio/normalizar'
import type { ClaseAutor, ClaseDefinicion, Definicion, EstadoVerificacion, Id, Tabla } from '../../dominio/tipos'
import type { Estado } from '../../datos/estado'
import { nuevoId, registroEditable } from '../../datos/guardar-en'
import { iguales } from '../../datos/nucleo/crudo'
import { idValido } from '../../datos/nucleo/limites'
import { combinar } from '../componentes/borrador-local'
import { estadoFechaDe, estadoFechaVacio, type EstadoFecha } from '../componentes/campos'
import { elDelCampo, NINGUNO, terminoEscrito, terminosDe, type Puesta, type SuTermino } from './su-termino'

export interface EdicionNueva {
  titulo: string
  traductor: string
  editorial: string
  lugar: string
  anio: string
  detalles: string
  url: string
}

/** Identificadores de lo nuevo que se guarde desde el formulario (ver EstadoFormulario.ids). */
interface IdsNuevos {
  definicion: Id
  obra: Id
  edicion: Id
  /** El autor de la obra nueva y quien la promulgó, si también son nuevos. */
  autor: Id
  promulgador: Id
}

/** La tabla de lo que lleva cada identificador de IdsNuevos. */
const TABLA_DE: Record<keyof IdsNuevos, Tabla> = {
  definicion: 'definiciones',
  obra: 'obras',
  edicion: 'ediciones',
  autor: 'autores',
  promulgador: 'autores',
}

export interface EstadoFormulario {
  v: 1
  /**
   * Para lo nuevo que se guarde desde este formulario (la definición; la obra, su autor, quien la promulgó y la
   * edición, si son nuevos): se dan al abrirlo y se anotan con lo escrito. Así, si se vuelve a guardar (p. ej., tras
   * recargar porque se cortó la conexión justo después de guardar), se cambia lo que ya se había guardado, con lo que
   * haya escrito, en vez de repetirlo; y lo nuevo ya guardado no se toma por otra cosa «ya registrada». Al recuperar lo
   * anotado, solo se conservan los que ya se usaron al guardar (ver formularioRecuperado).
   */
  ids: IdsNuevos
  termino: string
  /** De qué término es ese nombre (ver su-termino.ts). No se escribe: se apunta al abrir el formulario. */
  suTermino: SuTermino
  acepcion: string
  obra: string
  /**
   * Obra registrada elegida (entre varias con el mismo título) o reconocida por su título; o «nueva». Así se sigue
   * reconociendo aunque después se le corrija el título (ver resolverObra).
   */
  obraElegida: string
  autor: string
  autorClase: ClaseAutor
  autorTipos: string[]
  tipoDocumento: string
  fechaObra: EstadoFecha
  notaFechaObra: string
  idiomaObra: string
  urlObra: string
  promulgadoPor: string
  /** '' = ninguna, id de una edición existente, o «nueva». */
  edicion: string
  edicionNueva: EdicionNueva
  cita: string
  localizacion: string
  pagina: string
  fechaPropia: EstadoFecha
  clase: ClaseDefinicion
  url: string
  fechaConsulta: string
  tomadaDe: string
  estado: EstadoVerificacion
  fechaVerificacion: string
  cotejadaCon: string
  notaVerificacion: string
  textoOriginal: string
  miNota: string
  preferida: boolean
}

export function formularioVacio(): EstadoFormulario {
  return {
    v: 1,
    ids: { definicion: nuevoId(), obra: nuevoId(), edicion: nuevoId(), autor: nuevoId(), promulgador: nuevoId() },
    termino: '',
    suTermino: NINGUNO,
    acepcion: '',
    obra: '',
    obraElegida: '',
    autor: '',
    autorClase: 'persona',
    autorTipos: [],
    tipoDocumento: '',
    fechaObra: estadoFechaVacio(),
    notaFechaObra: '',
    idiomaObra: '',
    urlObra: '',
    promulgadoPor: '',
    edicion: '',
    edicionNueva: { titulo: '', traductor: '', editorial: '', lugar: '', anio: '', detalles: '', url: '' },
    cita: '',
    localizacion: '',
    pagina: '',
    fechaPropia: estadoFechaVacio(),
    clase: 'sin',
    url: '',
    fechaConsulta: hoyISO(),
    tomadaDe: '',
    estado: 'sin-verificar',
    fechaVerificacion: '',
    cotejadaCon: '',
    notaVerificacion: '',
    textoOriginal: '',
    miNota: '',
    preferida: false,
  }
}

/**
 * El formulario de una definición guardada. Puede estar en varios términos y el formulario enseña uno: `desde` (el de la ficha de la que se
 * viene) o, si ya no está en él, el primero.
 */
export function formularioDe(d: Definicion, e: Estado, desde: Id | '' = ''): EstadoFormulario {
  const s = formularioVacio()
  const obra = d.obraId ? e.obras.get(d.obraId) : undefined
  const suyos = terminosDe(e, d.id)
  const suyo = elDelCampo(e, suyos, { id: desde, nombre: '' }) ?? suyos[0]
  return {
    ...s,
    termino: suyo?.termino.nombre ?? '',
    suTermino: suyo ? { id: suyo.termino.id, nombre: suyo.termino.nombre } : NINGUNO,
    acepcion: d.acepcion,
    obra: obra?.titulo ?? '',
    obraElegida: obra?.id ?? '',
    edicion: d.edicionId ?? '',
    cita: d.cita,
    localizacion: d.localizacion,
    pagina: d.pagina,
    fechaPropia: estadoFechaDe(d.fecha),
    clase: d.clase,
    url: d.url,
    fechaConsulta: d.fechaConsulta,
    tomadaDe: d.tomadaDe,
    estado: d.estado,
    fechaVerificacion: d.fechaVerificacion,
    cotejadaCon: d.cotejadaCon,
    notaVerificacion: d.notaVerificacion,
    textoOriginal: d.textoOriginal,
    miNota: d.miNota,
    preferida: suyo?.preferida ?? false,
  }
}

/**
 * Lo que se anota de este formulario en el dispositivo (ver borrador-local.ts): lo escrito y, en «Editar
 * definición», `base`, cómo estaba guardada la definición al empezar a escribir (con eso se sabe qué se cambió aquí:
 * ver conLoGuardado). `base` va junto a lo escrito, no envolviéndolo: así, una versión anterior de la app que siga
 * abierta en otra pestaña también lee bien lo escrito.
 */
export type Anotado = EstadoFormulario & { base?: EstadoFormulario }

/**
 * Lo anotado en el borrador local de este formulario (ver borrador-local.ts), si tiene la forma esperada, para seguir
 * con ello sobre los datos `e` (sin `base`: ver Anotado). De sus identificadores (ver EstadoFormulario.ids) se
 * conserva cada uno solo si ya se guardó algo con él (está en los datos, aunque sea en la papelera, o se borró
 * definitivamente): el guardado sí llegó, aunque el formulario no se enterara, y volver a guardar cambia eso mismo.
 * Si no, se dan otros: lo anotado es de este dispositivo, no de esta pestaña, y puede seguir abierto en otra pestaña o
 * ventana; cada una guarda lo suyo, sin cambiar lo que guarde la otra. (Tampoco sirven si no los trae, porque lo anotó
 * una versión anterior de la app.)
 */
export function formularioRecuperado(leido: unknown, e: Estado): EstadoFormulario | null {
  if (typeof leido !== 'object' || leido === null || (leido as Partial<EstadoFormulario>).v !== 1) return null
  const vacio = formularioVacio()
  const { base: _base, ...escrito } = leido as Partial<Anotado>
  const s = { ...vacio, ...escrito } as EstadoFormulario
  const anotados = (typeof s.ids === 'object' && s.ids !== null ? s.ids : {}) as Partial<Record<keyof IdsNuevos, unknown>>
  const ids = vacio.ids
  for (const k of Object.keys(ids) as (keyof IdsNuevos)[]) {
    const id = anotados[k]
    if (idValido(id) && (e[TABLA_DE[k]].has(id) || e.marcas.has(id))) ids[k] = id
  }
  s.ids = ids
  if (!esSuTermino(s.suTermino)) s.suTermino = NINGUNO
  return s
}

const esSuTermino = (x: unknown): x is SuTermino =>
  typeof x === 'object' && x !== null && typeof (x as SuTermino).id === 'string' && typeof (x as SuTermino).nombre === 'string'

/** Lo que se ve en el formulario, sin sus identificadores (no se escriben: ver EstadoFormulario.ids). */
export function visible(s: EstadoFormulario): Omit<EstadoFormulario, 'ids'> {
  const { ids: _ids, ...resto } = s
  return resto
}

/** Lo escrito (`s`) junto con lo guardado `ahora`, campo a campo (ver combinar); los identificadores, los de `s`. */
function juntar(base: EstadoFormulario, s: EstadoFormulario, ahora: EstadoFormulario): EstadoFormulario {
  return { ...combinar(visible(base), visible(s), visible(ahora)), ids: s.ids }
}

/**
 * En «Editar definición», lo que se guarda: lo escrito (`s`) junto con lo que hay guardado ahora en los datos `e`,
 * campo a campo (ver combinar). Lo que se cambió en el formulario respecto a `base` (cómo estaba guardada al empezar
 * a escribir) queda como se escribió; lo demás, como está guardado ahora. Así no se deshace lo que se cambió por otro
 * lado mientras tanto: en esta definición (en otra pestaña o ventana, al importar o al unir), el nombre de su término
 * o el título de su obra (también con «Editar término» o «Editar documento»). Si la definición ya no está o está en la
 * papelera, ErrorOperacion.
 */
export function conLoGuardado(e: Estado, idDefinicion: Id, base: EstadoFormulario, s: EstadoFormulario): EstadoFormulario {
  const ahora = formularioDe(registroEditable(e, 'definiciones', idDefinicion), e, base.suTermino.id)
  const junto = juntar(base, s, ahora)
  const suyos = terminosDe(e, idDefinicion)
  const elDeAntes = elDelCampo(e, suyos, s.suTermino)
  // Si entretanto se quitó de ese término, el campo enseña ya otro de los suyos: la casilla «preferida» se tocó pensando en aquel.
  if (s.termino === base.termino) return elDeAntes ? junto : { ...junto, preferida: ahora.preferida }
  // Se ha escrito otro término: sustituye al que enseñaba el campo, y no a otro de los suyos si entretanto se quitó de aquel. Es la preferida
  // en él si lo era en el que deja; pero si ya estaba en el escrito, allí se queda como estuviera, salvo que se haya tocado la casilla.
  const yaEsta = suyos.find((x) => x.termino.id === terminoEscrito(e, s, suyos)?.id)
  const { preferida } = s.preferida === base.preferida ? (yaEsta ?? elDeAntes ?? s) : s
  return { ...junto, suTermino: s.suTermino, preferida }
}

/** Lo recuperado al abrir el formulario (ver recuperarFormulario). */
export interface Recuperado {
  /** Lo que muestra el formulario. */
  s: EstadoFormulario
  /** En «Editar definición», cómo está guardada ahora: lo que difiera de esto es lo que se cambia aquí (ver conLoGuardado). */
  base: EstadoFormulario | null
  /** En «Editar definición»: si lo guardado cambió después de empezar a escribir lo recuperado. */
  cambiadoDespues: boolean
}

/**
 * Lo que muestra el formulario si hay algo anotado (`leido`), sobre los datos `e`; o null. En «Editar definición»
 * (`idDefinicion`), si lo anotado dice cómo estaba guardada al empezar a escribir (`base`), se junta con lo guardado
 * ahora, como al guardar (ver conLoGuardado), y se dice si eso cambió después. Si no lo dice (lo anotó una versión
 * anterior de la app) o es «Añadir definición», tal cual.
 */
export function recuperarFormulario(leido: unknown, e: Estado, idDefinicion: Id | null): Recuperado | null {
  const escrito = formularioRecuperado(leido, e)
  if (!escrito) return null
  if (!idDefinicion) return { s: escrito, base: null, cambiadoDespues: false }
  const d = registroEditable(e, 'definiciones', idDefinicion)
  const deEntonces = formularioRecuperado((leido as Partial<Anotado>).base, e)
  const suTermino = escrito.suTermino.id ? escrito.suTermino : elQueSeria(terminosDe(e, idDefinicion), (deEntonces ?? escrito).termino, deEntonces !== null)
  const ahora = formularioDe(d, e, suTermino.id)
  if (!deEntonces) return { s: { ...escrito, suTermino }, base: ahora, cambiadoDespues: false }
  const base = { ...deEntonces, suTermino }
  return { s: conLoGuardado(e, idDefinicion, base, { ...escrito, suTermino }), base: ahora, cambiadoDespues: !iguales(visible(base), visible(ahora)) }
}

/**
 * La 1.0.0 anotaba el término solo por su nombre. En ella cada definición tenía uno, así que casi siempre es el único que tiene; si después
 * se ha puesto en más, el que se llame así. `eraElSuyo`: ese nombre es el que tenía al empezar a escribir, y no uno escrito después.
 */
function elQueSeria(suyos: readonly Puesta[], nombre: string, eraElSuyo: boolean): SuTermino {
  const suyo =
    suyos.find((x) => x.termino.nombre === nombre) ??
    suyos.find((x) => clave(x.termino.nombre) === clave(nombre)) ??
    (suyos.length === 1 ? suyos[0] : undefined)
  if (!suyo) return NINGUNO
  return { id: suyo.termino.id, nombre: eraElSuyo ? nombre : suyo.termino.nombre }
}
