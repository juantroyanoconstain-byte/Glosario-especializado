/**
 * Estado del formulario de «Añadir definición» y «Editar definición» (texto tal como se escribe; se guarda solo en
 * este dispositivo mientras se edita): cómo empieza, cómo se recupera lo anotado y cómo se junta con lo guardado.
 */
import { hoyISO } from '../../dominio/fechas'
import type { ClaseAutor, ClaseDefinicion, Definicion, EstadoVerificacion, Id, Tabla } from '../../dominio/tipos'
import type { Estado } from '../../datos/estado'
import { nuevoId, registroEditable } from '../../datos/guardar-en'
import { iguales as igual } from '../../datos/nucleo/crudo'
import { idValido } from '../../datos/nucleo/limites'
import { combinar } from '../componentes/borrador-local'
import { estadoFechaDe, estadoFechaVacio, type EstadoFecha } from '../componentes/campos'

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

export function formularioDe(d: Definicion, e: Estado): EstadoFormulario {
  const s = formularioVacio()
  const obra = d.obraId ? e.obras.get(d.obraId) : undefined
  const suyo = [...e.enlaces.values()].find((l) => l.definicionId === d.id && l.borradoEn === null && e.terminos.get(l.terminoId)?.borradoEn === null)
  return {
    ...s,
    termino: e.terminos.get(suyo?.terminoId ?? '')?.nombre ?? '',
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
  return s
}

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
  return juntar(base, s, formularioDe(registroEditable(e, 'definiciones', idDefinicion), e))
}

/** Lo recuperado al abrir el formulario (ver recuperarFormulario). */
export interface Recuperado {
  /** Lo que muestra el formulario. */
  s: EstadoFormulario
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
  const base = idDefinicion ? formularioRecuperado((leido as Partial<Anotado>).base, e) : null
  if (!base || !idDefinicion) return { s: escrito, cambiadoDespues: false }
  const ahora = formularioDe(registroEditable(e, 'definiciones', idDefinicion), e)
  return { s: juntar(base, escrito, ahora), cambiadoDespues: !igual(visible(base), visible(ahora)) }
}
