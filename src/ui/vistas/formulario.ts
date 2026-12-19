import { describirEdicion } from '../../dominio/cita'
import { fechaCorta, hoyISO } from '../../dominio/fechas'
import { clave, comparar, limpiar } from '../../dominio/normalizar'
import {
  NOMBRE_CLASE,
  NOMBRE_CLASE_AUTOR,
  type Autor,
  type ClaseAutor,
  type ClaseDefinicion,
  type Definicion,
  type EstadoVerificacion,
  type Id,
  type Obra,
  type RegistroPorTabla,
  type Tabla,
  type Termino,
} from '../../dominio/tipos'
import { faltantes, type Problema } from '../../dominio/validacion'
import { idValido } from '../../datos/copias'
import { clonarEstado, diferencias, fuentesDe, hayCambios, mapa, vivos, type Estado } from '../../datos/estado'
import {
  ErrorOperacion,
  ErrorValidacion,
  guardarAutorEn,
  guardarDefinicionEn,
  guardarEdicionEn,
  guardarObraEn,
  guardarTerminoEn,
  igual,
  nuevoId,
  registroEditable,
  type Destino,
  type EntradaAutor,
} from '../../datos/operaciones'
import { crearReloj, type Reloj } from '../../datos/reloj'
import { AJUSTE } from '../../datos/repositorio'
import { avisar, confirmar } from '../avisos'
import {
  avisoRecuperado,
  borrarBorradorLocal,
  combinar,
  leerBorradorLocal,
  llevarBorradorLocal,
  notaDeLoAnotado,
} from '../componentes/borrador-local'
import {
  campoFecha,
  campoTexto,
  casilla,
  estadoFechaDe,
  estadoFechaVacio,
  fechaDeEstado,
  grupoRadios,
  type Campo,
  type EstadoFecha,
} from '../componentes/campos'
import { indice, slugDe } from '../consultas'
import { h, idUnico, vaciarYPoner } from '../h'
import { enlace, ir, type Ruta } from '../rutas'
import type { Contexto, Vista } from './tipos'

// ---------------------------------------------------------------------------
// Estado del formulario (texto tal como se escribe; se guarda solo en este dispositivo mientras se edita)
// ---------------------------------------------------------------------------

interface EdicionNueva {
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
  return {
    ...s,
    termino: e.terminos.get(d.terminoId)?.nombre ?? '',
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
    preferida: d.preferida,
  }
}

/**
 * Lo que se anota de este formulario en el dispositivo (ver borrador-local.ts): lo escrito y, en «Editar
 * definición», `base`, cómo estaba guardada la definición al empezar a escribir (con eso se sabe qué se cambió aquí:
 * ver conLoGuardado). `base` va junto a lo escrito, no envolviéndolo: así, una versión anterior de la app que siga
 * abierta en otra pestaña también lee bien lo escrito.
 */
type Anotado = EstadoFormulario & { base?: EstadoFormulario }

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
function visible(s: EstadoFormulario): Omit<EstadoFormulario, 'ids'> {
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
 * o el título de su obra (también con «Editar término» o «Editar obra»). Si la definición ya no está o está en la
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

// ---------------------------------------------------------------------------
// Búsquedas por nombre (sin mayúsculas ni tildes)
// ---------------------------------------------------------------------------

function terminoPorNombre(e: Estado, nombre: string): Termino | undefined {
  const k = clave(nombre)
  return k ? vivos(e, 'terminos').find((t) => clave(t.nombre) === k) : undefined
}

/** Un autor ya registrado con ese nombre, sin contar el que tenga el identificador `salvo`. */
function autorPorNombre(e: Estado, nombre: string, salvo?: Id): Autor | undefined {
  const k = clave(nombre)
  return k ? vivos(e, 'autores').find((a) => a.id !== salvo && clave(a.nombre) === k) : undefined
}

function obrasPorTitulo(e: Estado, titulo: string): Obra[] {
  const k = clave(titulo)
  return k ? vivos(e, 'obras').filter((o) => clave(o.titulo) === k) : []
}

/** Lo nuevo de este formulario (ver EstadoFormulario.ids) que ya se guardó, si sigue en los datos (fuera de la papelera). */
function yaGuardadoDe<T extends Tabla>(e: Estado, tabla: T, id: Id): RegistroPorTabla[T] | undefined {
  const r = mapa(e, tabla).get(id)
  return r && r.borradoEn === null ? r : undefined
}

type ResolucionObra =
  | { tipo: 'vacia' }
  | { tipo: 'existente'; obra: Obra; hayOtras: boolean }
  | { tipo: 'varias'; obras: Obra[] }
  | { tipo: 'nueva'; hayParecidas: boolean }

/**
 * Qué obra es la del título escrito. La ya elegida (o reconocida por su título) se sigue reconociendo por su
 * identificador, aunque después se le corrija el título (con «Editar los datos de la obra», en otra pestaña o al
 * importar): así no se pide crearla otra vez con el título de antes. La obra nueva de este formulario, si ya se
 * guardó (p. ej., se cortó la conexión justo después), no es otra «ya registrada» con ese título: sigue siendo la
 * nueva, y al guardar se le guarda lo que haya escrito en sus datos (también lo que se corrigió después). Si
 * entretanto se registró otra con el mismo título, no se toma esa sin más: se pregunta («Ninguna: es otra obra» es la
 * nueva de este formulario).
 */
export function resolverObra(e: Estado, s: EstadoFormulario): ResolucionObra {
  if (!limpiar(s.obra)) return { tipo: 'vacia' }
  const todas = obrasPorTitulo(e, s.obra)
  const candidatas = todas.filter((o) => o.id !== s.ids.obra)
  const propiaGuardada = candidatas.length < todas.length
  if (s.obraElegida === 'nueva') return { tipo: 'nueva', hayParecidas: candidatas.length > 0 }
  const elegida = s.obraElegida && s.obraElegida !== s.ids.obra ? e.obras.get(s.obraElegida) : undefined
  if (elegida && elegida.borradoEn === null) return { tipo: 'existente', obra: elegida, hayOtras: candidatas.some((o) => o.id !== elegida.id) }
  if (candidatas.length === 1 && !propiaGuardada) return { tipo: 'existente', obra: candidatas[0]!, hayOtras: false }
  if (candidatas.length > 0) return { tipo: 'varias', obras: candidatas }
  return { tipo: 'nueva', hayParecidas: false }
}

function conCampo(err: unknown, mapa: Record<string, string>): never {
  if (err instanceof ErrorValidacion) {
    throw new ErrorValidacion(err.problemas.map((p) => ({ ...p, campo: (mapa[p.campo] ?? p.campo) as Problema['campo'] })))
  }
  throw err
}

/**
 * El autor (o quien la promulgó) de la obra nueva: uno ya registrado con ese nombre o, si no lo hay, el nuevo de este
 * formulario, con el identificador `id` (ver EstadoFormulario.ids). Si ese ya se guardó antes, no cuenta como «ya
 * registrado»: se le guarda lo escrito (también el nombre, si se corrigió). `resto`: sus demás datos, según cómo esté
 * guardado (`previo`, si ya lo está).
 */
function autorDeLaObra(e: Estado, reloj: Reloj, id: Id, nombre: string, resto: (previo: Autor | undefined) => Omit<EntradaAutor, 'nombre'>): Id {
  const registrado = autorPorNombre(e, nombre, id)
  return registrado ? registrado.id : guardarAutorEn(e, { nuevo: id }, { nombre, ...resto(e.autores.get(id)) }, reloj).id
}

/**
 * Lo que falta para que la definición quede documentada (`faltantes`): con «Guardar como borrador» sí se guardaría.
 * Los demás errores de validación (sin término, o una URL o una fecha no válidas, o una «tomada de» marcada como
 * verificada…) impiden guardarla también como borrador: esos llegan como ErrorValidacion a secas.
 */
export class FaltanParaDocumentada extends ErrorValidacion {}

/**
 * Aplica el formulario sobre `e` (una copia de los datos): crea lo que haga falta (término, autor, obra, edición)
 * y guarda la definición. Con modo «documentada», si falta algo lanza FaltanParaDocumentada y no se guarda nada.
 */
export function aplicarFormulario(
  e: Estado,
  reloj: Reloj,
  s: EstadoFormulario,
  idDefinicion: Id | null,
  modo: 'documentada' | 'borrador',
): Definicion {
  const nombreTermino = limpiar(s.termino)
  if (!nombreTermino) throw new ErrorValidacion([{ campo: 'termino', mensaje: 'Escribe el término (es lo único imprescindible para guardar un borrador).' }])
  const termino = terminoPorNombre(e, nombreTermino) ?? guardarTerminoEn(e, null, { nombre: nombreTermino, variantes: [] }, reloj)

  const fechaPropia = fechaDeEstado(s.fechaPropia)
  if (fechaPropia.error) throw new ErrorValidacion([{ campo: 'fechaPropia', mensaje: fechaPropia.error }])

  let obraId: Id | null = null
  const r = resolverObra(e, s)
  if (r.tipo === 'existente') obraId = r.obra.id
  else if (r.tipo === 'varias') throw new ErrorValidacion([{ campo: 'obra', mensaje: 'Hay varias obras con ese título: elige cuál es.' }])
  else if (r.tipo === 'nueva') {
    const fechaObra = fechaDeEstado(s.fechaObra)
    if (fechaObra.error) throw new ErrorValidacion([{ campo: 'fechaObra', mensaje: fechaObra.error }])
    const nombreAutor = limpiar(s.autor)
    // Del autor nuevo, lo que se marcó en el formulario; su nota de fechas no está en él (se deja como esté).
    const autorId = nombreAutor
      ? autorDeLaObra(e, reloj, s.ids.autor, nombreAutor, (previo) => ({ clase: s.autorClase, tipos: s.autorTipos, notaFechas: previo?.notaFechas ?? '' }))
      : null
    const nombrePromulgador = limpiar(s.promulgadoPor)
    // De quien la promulgó, el formulario solo tiene el nombre: lo demás se deja como esté.
    const promulgadoPorId = nombrePromulgador
      ? autorDeLaObra(e, reloj, s.ids.promulgador, nombrePromulgador, (previo) => ({
          clase: previo?.clase ?? 'persona',
          tipos: previo?.tipos ?? [],
          notaFechas: previo?.notaFechas ?? '',
        }))
      : null
    try {
      obraId = guardarObraEn(
        e,
        { nuevo: s.ids.obra },
        {
          titulo: s.obra,
          autorId,
          promulgadoPorId,
          tipoDocumento: s.tipoDocumento,
          fecha: fechaObra.fecha,
          notaFecha: s.notaFechaObra,
          idiomaOriginal: s.idiomaObra,
          url: s.urlObra,
        },
        reloj,
      ).id
    } catch (err) {
      conCampo(err, { titulo: 'obra' })
    }
  }

  let edicionId: Id | null = null
  if (obraId) {
    if (s.edicion === 'nueva') {
      // Con su identificador, salvo que ya se guardara antes con otra obra: entonces es otra edición.
      const previa = e.ediciones.get(s.ids.edicion)
      const destino: Destino = previa && previa.obraId !== obraId ? null : { nuevo: s.ids.edicion }
      try {
        edicionId = guardarEdicionEn(e, destino, { obraId, ...s.edicionNueva }, reloj).id
      } catch (err) {
        conCampo(err, { edicion: 'edicionNueva' })
      }
    } else if (s.edicion) {
      const ed = e.ediciones.get(s.edicion)
      if (ed && ed.borradoEn === null && ed.obraId === obraId) edicionId = ed.id
    }
  }

  const def = guardarDefinicionEn(
    e,
    idDefinicion ?? { nuevo: s.ids.definicion },
    {
      terminoId: termino.id,
      acepcion: s.acepcion,
      obraId,
      edicionId,
      cita: s.cita,
      textoOriginal: s.textoOriginal,
      localizacion: s.localizacion,
      pagina: s.pagina,
      fecha: fechaPropia.fecha,
      clase: s.clase,
      url: s.url,
      fechaConsulta: s.fechaConsulta,
      tomadaDe: s.tomadaDe,
      estado: s.estado,
      fechaVerificacion: s.fechaVerificacion,
      cotejadaCon: s.cotejadaCon,
      notaVerificacion: s.notaVerificacion,
      miNota: s.miNota,
      preferida: s.preferida,
    },
    reloj,
  )
  if (modo === 'documentada') {
    const faltan = faltantes(def, fuentesDe(e))
    if (faltan.length > 0) throw new FaltanParaDocumentada(faltan)
  }
  return def
}

/**
 * La definición que guardaría el formulario, si ya está guardada tal cual: se guardó, pero el formulario no llegó a
 * enterarse (p. ej., se cortó la conexión justo después y se recargó). Se comprueba guardándolo en una copia de los
 * datos: si no cambia nada, ya estaba. Si no, null.
 */
export function yaGuardado(e: Estado, s: EstadoFormulario, idDefinicion: Id | null): Definicion | null {
  const def = e.definiciones.get(idDefinicion ?? s.ids.definicion)
  if (!def || def.borradoEn !== null) return null
  const copia = clonarEstado(e)
  try {
    aplicarFormulario(copia, crearReloj(), s, idDefinicion, 'borrador')
  } catch {
    return null
  }
  return hayCambios(diferencias(e, copia)) ? null : def
}

// ---------------------------------------------------------------------------
// Pantalla
// ---------------------------------------------------------------------------

export function vistaFormulario(ctx: Contexto, idDefinicion: Id | null, terminoInicial?: Id): Vista {
  const { repo } = ctx
  const existente = idDefinicion ? repo.estado.definiciones.get(idDefinicion) : undefined
  if (idDefinicion && (!existente || existente.borradoEn !== null)) {
    // Si quedó algo escrito aquí sin guardar, qué pasa con ello (ver notaDeLoAnotado).
    const hayImportacion = repo.ajuste(AJUSTE.ultimaImportacion) != null
    const nota = notaDeLoAnotado(repo.estado, 'definiciones', idDefinicion, idDefinicion, hayImportacion)
    return {
      titulo: 'Definición no encontrada',
      el: h(
        'section',
        null,
        h('h1', { tabindex: '-1' }, 'Definición no encontrada'),
        h('p', null, 'Puede que se haya borrado o que esté en la papelera.'),
        nota ? h('p', null, nota) : '',
        h('p', null, h('a', { href: enlace({ vista: 'inicio' }) }, 'Volver al inicio')),
      ),
    }
  }

  const claveBorrador = idDefinicion ?? 'nueva'
  const inicial = existente ? formularioDe(existente, repo.estado) : formularioVacio()
  if (!existente && terminoInicial) inicial.termino = repo.estado.terminos.get(terminoInicial)?.nombre ?? ''
  // En «Editar definición», cómo está guardada ahora: lo que difiera de esto es lo que se cambia aquí (ver conLoGuardado).
  const base = existente ? formularioDe(existente, repo.estado) : null
  const leido = recuperarFormulario(leerBorradorLocal(claveBorrador), repo.estado, idDefinicion)
  // Si lo anotado ya está guardado tal cual (se guardó, pero el formulario no llegó a enterarse), sobra. También, en
  // «Editar definición», si junto con lo guardado ahora no cambia nada.
  const yaEstaba = leido ? yaGuardado(repo.estado, leido.s, idDefinicion) : null
  const sobra = yaEstaba !== null || (leido !== null && base !== null && igual(visible(leido.s), visible(base)))
  if (sobra) borrarBorradorLocal(claveBorrador)
  const recuperado = sobra ? null : leido
  const s: EstadoFormulario = recuperado?.s ?? inicial
  // La obra elegida, con el título que tiene ahora (por si se le corrigió después de empezar a escribir).
  const obraInicial = resolverObra(repo.estado, s)
  if (obraInicial.tipo === 'existente' && clave(obraInicial.obra.titulo) !== clave(s.obra)) s.obra = obraInicial.obra.titulo
  // Lo escrito se anota en este dispositivo mientras se edita (ver borrador-local.ts), con `base` (ver Anotado).
  const borrador = llevarBorradorLocal(claveBorrador, (): Anotado => (base ? { ...s, base } : s), recuperado !== null)
  const cambio = () => borrador.cambio()

  const campos = new Map<string, Campo>()

  const listas = repo.listas
  const idListaTerminos = idUnico('lista-terminos')
  const idListaObras = idUnico('lista-obras')
  const idListaAutores = idUnico('lista-autores')
  const idListaTipos = idUnico('lista-tipos')
  const nombresUnicos = (xs: string[]) => [...new Set(xs)].sort(comparar)
  const datalists = [
    h('datalist', { id: idListaTerminos }, nombresUnicos(vivos(repo.estado, 'terminos').map((t) => t.nombre)).map((n) => h('option', { value: n }))),
    h('datalist', { id: idListaObras }, nombresUnicos(vivos(repo.estado, 'obras').map((o) => o.titulo)).map((n) => h('option', { value: n }))),
    h('datalist', { id: idListaAutores }, nombresUnicos(vivos(repo.estado, 'autores').map((a) => a.nombre)).map((n) => h('option', { value: n }))),
    h('datalist', { id: idListaTipos }, listas.tiposDocumento.map((n) => h('option', { value: n }))),
  ]

  const registrar = (nombre: string, c: Campo) => {
    campos.set(nombre, c)
    return c.envoltorio
  }

  // --- Término -------------------------------------------------------------
  const pistaTermino = h('p', { class: 'ayuda', 'aria-live': 'polite' })
  const pintarPistaTermino = () => {
    const t = terminoPorNombre(repo.estado, s.termino)
    if (!limpiar(s.termino)) pistaTermino.textContent = ''
    else if (t) {
      const n = indice(repo).documentadasPor.get(t.id)?.length ?? 0
      pistaTermino.textContent = `Término registrado: «${t.nombre}» (${n} ${n === 1 ? 'definición documentada' : 'definiciones documentadas'}).`
    } else pistaTermino.textContent = `Se creará el término nuevo «${limpiar(s.termino)}».`
  }
  const campoTermino = campoTexto({
    etiqueta: 'Término',
    valor: s.termino,
    obligatorio: true,
    lista: idListaTerminos,
    ayuda: 'Por ejemplo: obediencia. Si ya existe, se usa el registrado.',
    nombre: 'termino',
    alCambiar: (v) => {
      s.termino = v
      pintarPistaTermino()
      cambio()
    },
  })
  campoTermino.envoltorio.appendChild(pistaTermino)
  pintarPistaTermino()

  // --- Obra (y su autor) ---------------------------------------------------
  const zonaObra = h('div', { class: 'zona-obra' })
  const zonaEdicion = h('div', { class: 'zona-edicion' })

  const pintarAutorNuevo = (contenedor: HTMLElement) => {
    const zonaAutor = h('div', { class: 'zona-autor' })
    const textoAutorNuevo = h('p', { class: 'ayuda' })
    let firmaAutor: string | null = null
    // Solo se vuelve a pintar si cambia lo que hay que mostrar (sin autor, autor registrado o autor nuevo).
    const pintar = () => {
      // El autor nuevo de este formulario, si ya se guardó, no es otro «registrado»: se sigue editando aquí.
      const a = autorPorNombre(repo.estado, s.autor, s.ids.autor)
      textoAutorNuevo.textContent = yaGuardadoDe(repo.estado, 'autores', s.ids.autor)
        ? `El autor nuevo «${limpiar(s.autor)}» ya se había guardado: al guardar, queda como lo ves aquí.`
        : `Se creará el autor nuevo «${limpiar(s.autor)}».`
      const firma = !limpiar(s.autor) ? 'vacio' : a ? `e:${a.id}` : 'nuevo'
      if (firma === firmaAutor) return
      firmaAutor = firma
      if (!limpiar(s.autor)) {
        vaciarYPoner(zonaAutor, h('p', { class: 'ayuda' }, 'Sin autor, la definición quedará en Borradores.'))
      } else if (a) {
        vaciarYPoner(
          zonaAutor,
          h('p', { class: 'ayuda' }, `Autor registrado: ${a.nombre}${a.tipos.length ? ` (${a.tipos.join(', ')})` : ''}.`),
        )
      } else {
        vaciarYPoner(
          zonaAutor,
          textoAutorNuevo,
          registrar(
            'autorClase',
            grupoRadios<ClaseAutor>({
              leyenda: '¿Es una persona o una organización?',
              opciones: [
                { valor: 'persona', etiqueta: NOMBRE_CLASE_AUTOR.persona },
                { valor: 'organizacion', etiqueta: NOMBRE_CLASE_AUTOR.organizacion },
              ],
              valor: s.autorClase,
              alCambiar: (v) => {
                s.autorClase = v
                cambio()
              },
            }),
          ),
          h(
            'fieldset',
            { class: 'campo tipos' },
            h('legend', null, 'Tipos (puedes marcar varios)'),
            h(
              'div',
              { class: 'opciones-tipos' },
              listas.tiposAutor.map((tipo) =>
                casilla({
                  etiqueta: tipo,
                  valor: s.autorTipos.includes(tipo),
                  alCambiar: (marcado) => {
                    s.autorTipos = marcado ? [...s.autorTipos, tipo] : s.autorTipos.filter((x) => x !== tipo)
                    cambio()
                  },
                }).envoltorio,
              ),
            ),
          ),
        )
      }
    }
    const campoAutor = campoTexto({
      etiqueta: 'Autor (persona u organización)',
      valor: s.autor,
      lista: idListaAutores,
      ayuda: 'El nombre tal como quieres verlo, p. ej. «San Juan Pablo II» o «Iglesia Católica».',
      nombre: 'autor',
      alCambiar: (v) => {
        s.autor = v
        pintar()
        cambio()
      },
    })
    pintar()
    contenedor.append(registrar('autor', campoAutor), zonaAutor)
  }

  const textoObraNueva = h('p', { class: 'ayuda' })
  let firmaObra: string | null = null
  // Solo se vuelve a pintar si cambia lo que hay que mostrar; mientras se escribe el título,
  // los campos de la obra nueva no se tocan (así no se pierde el foco ni lo escrito).
  const pintarObra = () => {
    const r = resolverObra(repo.estado, s)
    // La obra registrada que se reconoce se recuerda por su identificador (ver EstadoFormulario.obraElegida).
    if (r.tipo === 'existente') s.obraElegida = r.obra.id
    textoObraNueva.textContent = yaGuardadoDe(repo.estado, 'obras', s.ids.obra)
      ? `La obra nueva «${limpiar(s.obra)}» ya se había guardado: al guardar, queda con los datos que ves aquí.`
      : `Se creará la obra nueva «${limpiar(s.obra)}». Completa sus datos:`
    const firma =
      r.tipo === 'existente'
        ? `e:${r.obra.id}:${r.hayOtras}`
        : r.tipo === 'varias'
          ? `v:${r.obras.map((o) => o.id).join(',')}`
          : r.tipo === 'nueva'
            ? `n:${r.hayParecidas}`
            : 'vacia'
    if (firma === firmaObra) return
    firmaObra = firma
    if (r.tipo === 'vacia') {
      vaciarYPoner(zonaObra, h('p', { class: 'ayuda' }, 'Escribe el título de la obra de donde sale la cita. Si ya está registrada, no tendrás que repetir sus datos.'))
    } else if (r.tipo === 'existente') {
      const o = r.obra
      const autor = o.autorId ? repo.estado.autores.get(o.autorId) : undefined
      vaciarYPoner(
        zonaObra,
        h(
          'div',
          { class: 'resumen-obra', 'data-campo': 'obraRegistrada' },
          h('p', null, h('strong', null, 'Obra registrada: '), h('cite', null, o.titulo)),
          h(
            'p',
            null,
            [autor?.nombre ?? 'sin autor', o.tipoDocumento || 'sin tipo de documento', o.fecha ? fechaCorta(o.fecha) : 'sin fecha']
              .filter(Boolean)
              .join(' · '),
          ),
          h(
            'p',
            { class: 'acciones' },
            h('a', { href: enlace({ vista: 'editar', tabla: 'obras', id: o.id }) }, 'Editar los datos de la obra'),
            h(
              'button',
              {
                type: 'button',
                class: 'boton-enlace',
                onclick: () => {
                  s.obraElegida = 'nueva'
                  s.edicion = ''
                  cambio()
                  pintarObra()
                },
              },
              'Es otra obra con el mismo título',
            ),
          ),
        ),
      )
    } else if (r.tipo === 'varias') {
      vaciarYPoner(
        zonaObra,
        registrar(
          'obraElegida',
          grupoRadios({
            leyenda: 'Hay varias obras con ese título: ¿cuál es?',
            opciones: [
              ...r.obras.map((o) => ({
                valor: o.id,
                etiqueta: `${o.titulo} — ${(o.autorId && repo.estado.autores.get(o.autorId)?.nombre) || 'sin autor'}${o.fecha ? ` (${fechaCorta(o.fecha)})` : ''}`,
              })),
              { valor: 'nueva', etiqueta: 'Ninguna: es otra obra' },
            ],
            valor: s.obraElegida,
            alCambiar: (v) => {
              s.obraElegida = v
              s.edicion = ''
              cambio()
              pintarObra()
            },
          }),
        ),
      )
    } else {
      const nueva = h('div', { class: 'obra-nueva' })
      nueva.append(
        textoObraNueva,
        r.hayParecidas
          ? h(
              'p',
              null,
              h(
                'button',
                {
                  type: 'button',
                  class: 'boton-enlace',
                  onclick: () => {
                    s.obraElegida = ''
                    cambio()
                    pintarObra()
                  },
                },
                'Usar la obra ya registrada con este título',
              ),
            )
          : '',
      )
      pintarAutorNuevo(nueva)
      nueva.append(
        registrar(
          'tipoDocumento',
          campoTexto({
            etiqueta: 'Tipo de documento',
            valor: s.tipoDocumento,
            lista: idListaTipos,
            ayuda: 'Encíclica, Catecismo, Regla, Tratado, Homilía… (elige de la lista o escribe otro).',
            nombre: 'tipoDocumento',
            alCambiar: (v) => {
              s.tipoDocumento = v
              cambio()
            },
          }),
        ),
        registrar(
          'fechaObra',
          campoFecha({
            leyenda: 'Fecha del texto',
            valor: s.fechaObra,
            permitirVacia: true,
            ayuda: 'Con la precisión que conozcas. Si no se sabe, elige «Desconocida (a propósito)».',
            nombre: 'fechaObra',
            alCambiar: (v) => {
              s.fechaObra = v
              cambio()
            },
          }),
        ),
        registrar(
          'notaFechaObra',
          campoTexto({
            etiqueta: '¿De dónde sale esa fecha? (opcional)',
            valor: s.notaFechaObra,
            ayuda: 'Por ejemplo: «datación según fuentes secundarias».',
            alCambiar: (v) => {
              s.notaFechaObra = v
              cambio()
            },
          }),
        ),
        registrar(
          'urlObra',
          campoTexto({
            etiqueta: 'Enlace general de la obra (opcional)',
            valor: s.urlObra,
            tipo: 'url',
            modoEntrada: 'url',
            nombre: 'urlObra',
            alCambiar: (v) => {
              s.urlObra = v
              cambio()
            },
          }),
        ),
        h(
          'details',
          { class: 'mas' },
          h('summary', null, 'Más datos de la obra (opcional)'),
          registrar(
            'promulgadoPor',
            campoTexto({
              etiqueta: 'Promulgado por',
              valor: s.promulgadoPor,
              lista: idListaAutores,
              ayuda: 'Por ejemplo, el Catecismo lo promulgó san Juan Pablo II.',
              alCambiar: (v) => {
                s.promulgadoPor = v
                cambio()
              },
            }),
          ),
          registrar(
            'idiomaObra',
            campoTexto({
              etiqueta: 'Idioma original',
              valor: s.idiomaObra,
              alCambiar: (v) => {
                s.idiomaObra = v
                cambio()
              },
            }),
          ),
        ),
      )
      vaciarYPoner(zonaObra, nueva)
    }
    pintarEdicion()
  }

  const campoObra = campoTexto({
    etiqueta: 'Obra',
    valor: s.obra,
    lista: idListaObras,
    ayuda: 'Título del documento o libro: Vita consecrata, Suma Teológica, Regla…',
    nombre: 'obra',
    alCambiar: (v) => {
      s.obra = v
      s.obraElegida = ''
      pintarObra()
      cambio()
    },
  })

  // --- Edición ---------------------------------------------------------------
  const pintarEdicionNueva = (): HTMLElement => {
    const en = s.edicionNueva
    const texto = (etiqueta: string, k: keyof EdicionNueva, ayuda?: string, tipo?: 'url') =>
      registrar(
        k === 'url' ? 'urlEdicion' : `edicion-${k}`,
        campoTexto({
          etiqueta,
          valor: en[k],
          ayuda,
          tipo,
          modoEntrada: tipo === 'url' ? 'url' : undefined,
          nombre: k === 'url' ? 'urlEdicion' : undefined,
          alCambiar: (v) => {
            en[k] = v
            cambio()
          },
        }),
      )
    const zona = h(
      'div',
      { class: 'edicion-nueva', 'data-campo': 'edicionNueva' },
      texto('Título de la edición (si difiere)', 'titulo'),
      texto('Traductor', 'traductor'),
      texto('Editorial', 'editorial'),
      texto('Lugar', 'lugar'),
      texto('Año de la edición', 'anio'),
      texto('Otros datos', 'detalles', 'Número de edición, tomo… p. ej. «3.ª ed.».'),
      texto('Enlace de la edición (opcional)', 'url', undefined, 'url'),
    )
    const error = h('p', { class: 'error-campo', hidden: true })
    zona.appendChild(error)
    campos.set('edicionNueva', {
      envoltorio: zona,
      control: zona,
      mostrarError: (m) => {
        error.textContent = m ?? ''
        error.hidden = !m
      },
    })
    return zona
  }

  function pintarEdicion(): void {
    const r = resolverObra(repo.estado, s)
    if (r.tipo === 'vacia' || r.tipo === 'varias') {
      vaciarYPoner(zonaEdicion, h('p', { class: 'ayuda' }, 'Primero indica la obra.'))
      return
    }
    // La edición nueva de este formulario, si ya se guardó, no sale entre las registradas: es la «nueva».
    const ediciones =
      r.tipo === 'existente' ? vivos(repo.estado, 'ediciones').filter((x) => x.obraId === r.obra.id && x.id !== s.ids.edicion) : []
    if (s.edicion && s.edicion !== 'nueva' && !ediciones.some((x) => x.id === s.edicion)) s.edicion = ''
    const radios = grupoRadios({
      leyenda: 'Edición o traducción que usaste',
      nombre: 'edicion',
      ayuda: 'Necesaria si no hay enlace: con editorial, año y página.',
      opciones: [
        { valor: '', etiqueta: 'No indicar edición' },
        ...ediciones.map((x) => ({ valor: x.id, etiqueta: describirEdicion(x) })),
        { valor: 'nueva', etiqueta: ediciones.length ? 'Otra edición (nueva)' : 'Añadir la edición que usé' },
      ],
      valor: s.edicion,
      alCambiar: (v) => {
        s.edicion = v
        cambio()
        pintarEdicion()
      },
    })
    vaciarYPoner(zonaEdicion, registrar('edicion', radios), s.edicion === 'nueva' ? pintarEdicionNueva() : '')
  }

  // --- Verificación ------------------------------------------------------------
  const zonaVerificacion = h('div', { class: 'zona-verificacion' })
  const pintarVerificacion = () => {
    vaciarYPoner(
      zonaVerificacion,
      registrar(
        'estado',
        grupoRadios<EstadoVerificacion>({
          leyenda: 'Estado de verificación',
          nombre: 'estado',
          opciones: [
            { valor: 'sin-verificar', etiqueta: 'Sin verificar', ayuda: 'Aún no la comparé con la fuente.' },
            { valor: 'por-cotejar', etiqueta: 'Por cotejar', ayuda: 'Pendiente de comparar con el original o con la edición.' },
            { valor: 'verificada', etiqueta: 'Verificada', ayuda: 'La comparé palabra por palabra con la fuente.' },
          ],
          valor: s.estado,
          alCambiar: (v) => {
            s.estado = v
            if (v === 'verificada' && !s.fechaVerificacion) s.fechaVerificacion = hoyISO()
            cambio()
            pintarVerificacion()
          },
        }),
      ),
      s.estado === 'verificada'
        ? [
            registrar(
              'fechaVerificacion',
              campoTexto({
                etiqueta: 'Fecha del cotejo',
                tipo: 'date',
                valor: s.fechaVerificacion,
                nombre: 'fechaVerificacion',
                alCambiar: (v) => {
                  s.fechaVerificacion = v
                  cambio()
                },
              }),
            ),
            registrar(
              'cotejadaCon',
              campoTexto({
                etiqueta: 'Cotejada con',
                valor: s.cotejadaCon,
                ayuda: 'Con qué la comparaste: la edición impresa, el PDF, la página web…',
                nombre: 'cotejadaCon',
                alCambiar: (v) => {
                  s.cotejadaCon = v
                  cambio()
                },
              }),
            ),
          ]
        : '',
      registrar(
        'notaVerificacion',
        campoTexto({
          etiqueta: 'Nota de verificación (opcional)',
          valor: s.notaVerificacion,
          multilinea: true,
          filas: 2,
          alCambiar: (v) => {
            s.notaVerificacion = v
            cambio()
          },
        }),
      ),
    )
  }
  pintarVerificacion()

  // --- Resto de campos -------------------------------------------------------
  const texto = (nombre: keyof EstadoFormulario & string, etiqueta: string, extra: Partial<Parameters<typeof campoTexto>[0]> = {}) =>
    registrar(
      nombre,
      campoTexto({
        etiqueta,
        valor: String(s[nombre] ?? ''),
        nombre,
        ...extra,
        alCambiar: (v) => {
          ;(s as unknown as Record<string, unknown>)[nombre] = v
          cambio()
        },
      }),
    )

  const resumenErrores = h('div', { class: 'resumen-errores', role: 'alert', tabindex: '-1', hidden: true })
  /** Dónde se ve una definición guardada: en la ficha de su término si está documentada; si no, en «Borradores». */
  const dondeEsta = (def: Definicion): { ruta: Ruta; documentada: boolean } => {
    const termino = repo.estado.terminos.get(def.terminoId)
    const documentada = indice(repo).documentadasPor.get(def.terminoId)?.some((d) => d.id === def.id) ?? false
    return documentada && termino ? { ruta: { vista: 'termino', slug: slugDe(termino, repo) }, documentada } : { ruta: { vista: 'borradores' }, documentada: false }
  }
  // Lo recuperado en «Añadir definición» que ya se había guardado antes (y no está igual): se cambia esa misma.
  const guardadaAntes = !existente && recuperado ? repo.estado.definiciones.get(recuperado.s.ids.definicion) : undefined
  const aviso = recuperado
    ? avisoRecuperado(
        borrador,
        existente ? 'Se volverá a la versión guardada.' : 'Se borrará lo recuperado y el formulario volverá a empezar.',
        guardadaAntes && guardadaAntes.borradoEn === null
          ? h('p', null, 'Ojo: esta definición ya se había guardado antes. Al guardar, se cambia esa misma por lo que ves aquí (no se añade otra).')
          : recuperado.cambiadoDespues
            ? h(
                'p',
                null,
                'Ojo: después de que empezaras a escribir, esta definición (o el nombre de su término o el título de su obra) se cambió por otro lado (en otra pantalla, en otra pestaña o ventana, al importar o al unir). Se mantiene lo que tú cambiaste y lo demás está al día: revísalo antes de guardar.',
              )
            : '',
      )
    : yaEstaba && !existente
      ? h(
          'div',
          { class: 'nota' },
          h('p', null, 'Lo que estabas escribiendo la última vez ya se había guardado: no hace falta volver a guardarlo.'),
          h('p', null, h('a', { href: enlace(dondeEsta(yaEstaba).ruta) }, 'Ver la definición')),
        )
      : ''

  const botonGuardar = h('button', { type: 'submit', class: 'boton primario' }, 'Guardar')
  const botonBorrador = h('button', { type: 'button', class: 'boton' }, 'Guardar como borrador')
  // En el teléfono, «Cancelar» va al final del formulario para que la barra fija quepa en una fila.
  const botonCancelar = h('button', { type: 'button', class: 'boton cancelar-en-barra' }, 'Cancelar')
  const botonCancelarFinal = h('button', { type: 'button', class: 'boton cancelar-al-final' }, 'Cancelar')

  const form = h(
    'form',
    { class: 'formulario', novalidate: true },
    datalists,
    resumenErrores,
    h(
      'fieldset',
      { class: 'seccion' },
      h('legend', null, 'Término'),
      registrar('termino', campoTermino),
      texto('acepcion', 'Acepción (opcional)', { ayuda: 'Si la definición se refiere a un sentido concreto, p. ej. «obediencia de la fe».' }),
    ),
    h('fieldset', { class: 'seccion' }, h('legend', null, 'Obra y autor'), registrar('obra', campoObra), zonaObra),
    h(
      'fieldset',
      { class: 'seccion' },
      h('legend', null, 'Cita'),
      texto('cita', 'Cita literal', {
        multilinea: true,
        filas: 5,
        obligatorio: true,
        ayuda: 'Copiada palabra por palabra, sin comillas. Marca los cortes con […] y los añadidos entre corchetes.',
      }),
      texto('localizacion', 'Localización exacta', {
        obligatorio: true,
        ayuda: 'Número, capítulo y versículos, cuestión y artículo, canon… p. ej. «n. 144» o «II-II, q. 104, a. 2».',
      }),
      texto('pagina', 'Página', { ayuda: 'En la edición usada. Si no hay páginas fijas: capítulo, sección o posición; en audio o video, el minuto.' }),
      registrar(
        'clase',
        grupoRadios<ClaseDefinicion>({
          leyenda: 'Clase',
          opciones: (['formal', 'ensenanza', 'sin'] as const).map((c) => ({ valor: c, etiqueta: NOMBRE_CLASE[c] })),
          valor: s.clase,
          alCambiar: (v) => {
            s.clase = v
            cambio()
          },
        }),
      ),
    ),
    h(
      'details',
      { class: 'seccion plegable', 'data-seccion': 'consulta' },
      h('summary', null, 'Dónde consultarla'),
      h('p', { class: 'ayuda' }, 'Hace falta un enlace que lleve al texto citado (con su fecha de consulta) o una edición con editorial, año y página.'),
      texto('url', 'Enlace concreto de la cita', {
        tipo: 'url',
        modoEntrada: 'url',
        ayuda: 'Si lo dejas vacío, vale el de la edición o el de la obra.',
      }),
      texto('fechaConsulta', 'Fecha de consulta', { tipo: 'date' }),
      zonaEdicion,
      texto('tomadaDe', 'Tomada de (si es de segunda mano)', {
        ayuda: 'Libro, página o web de donde copiaste la cita, si no la tomaste del original.',
      }),
    ),
    h('details', { class: 'seccion plegable', 'data-seccion': 'verificacion' }, h('summary', null, 'Verificación'), zonaVerificacion),
    h(
      'details',
      { class: 'seccion plegable', 'data-seccion': 'mas' },
      h('summary', null, 'Más datos'),
      registrar(
        'fechaPropia',
        campoFecha({
          leyenda: 'Fecha propia de esta cita (opcional)',
          valor: s.fechaPropia,
          permitirVacia: true,
          ayuda: 'Solo si no coincide con la de la obra; si la pones, es la que se muestra.',
          nombre: 'fechaPropia',
          alCambiar: (v) => {
            s.fechaPropia = v
            cambio()
          },
        }),
      ),
      texto('textoOriginal', 'Texto en el idioma original (opcional)', { multilinea: true, filas: 3 }),
      texto('miNota', 'Mi nota (opcional)', {
        multilinea: true,
        filas: 3,
        ayuda: 'Tus comentarios o paráfrasis. Nunca se copian con la cita.',
      }),
      registrar(
        'preferida',
        casilla({
          etiqueta: 'Preferida para este término (y acepción)',
          valor: s.preferida,
          ayuda: 'Sale primero en la ficha. Si otra era la preferida, deja de serlo.',
          alCambiar: (v) => {
            s.preferida = v
            cambio()
          },
        }),
      ),
    ),
    h('div', { class: 'acciones acciones-formulario' }, botonGuardar, botonBorrador, botonCancelar),
    botonCancelarFinal,
  )
  pintarObra()

  const limpiarErrores = () => {
    for (const c of campos.values()) c.mostrarError(null)
    resumenErrores.hidden = true
    resumenErrores.replaceChildren()
  }

  const ENFOQUE: Record<string, string> = {
    autor: 'autor',
    tipoDocumento: 'tipoDocumento',
    fecha: 'fechaPropia',
    consulta: 'url',
    titulo: 'obra',
  }

  // `soloFaltan`: lo único que impide guardarla es lo que falta para que esté documentada (como borrador sí se guardaría).
  const mostrarErrores = (problemas: Problema[], soloFaltan: boolean) => {
    limpiarErrores()
    const r = resolverObra(repo.estado, s)
    for (const p of problemas) {
      let destino = p.campo as string
      if (r.tipo === 'nueva' && p.campo === 'fecha') destino = 'fechaObra'
      if (r.tipo === 'existente' && (p.campo === 'autor' || p.campo === 'tipoDocumento')) destino = 'obra'
      // A la edición nueva le falta la editorial o el año: el error va junto al primero de los dos que esté vacío.
      if (p.campo === 'edicion' && s.edicion === 'nueva') {
        if (!limpiar(s.edicionNueva.editorial)) destino = 'edicion-editorial'
        else if (!limpiar(s.edicionNueva.anio)) destino = 'edicion-anio'
      }
      const c = campos.get(destino) ?? campos.get(ENFOQUE[p.campo] ?? '') ?? campos.get('obra')
      c?.mostrarError(p.mensaje)
      c?.envoltorio.closest('details')?.setAttribute('open', '')
    }
    resumenErrores.hidden = false
    vaciarYPoner(
      resumenErrores,
      h('h2', null, soloFaltan ? 'No se guardó: faltan datos para que esté documentada' : 'No se guardó: revisa estos datos'),
      h(
        'ul',
        null,
        problemas.map((p) => h('li', null, p.mensaje)),
      ),
      soloFaltan ? h('p', null, 'Si aún no los tienes, usa «Guardar como borrador»: quedará en Borradores, sin salir en la ficha.') : '',
    )
    resumenErrores.focus()
  }

  let guardando = false
  const enviar = async (modo: 'documentada' | 'borrador') => {
    if (guardando) return
    guardando = true
    botonGuardar.disabled = true
    botonBorrador.disabled = true
    borrador.anotarYa()
    try {
      // En «Editar definición», junto con lo que haya guardado ahora (por si se cambió por otro lado: ver conLoGuardado).
      const def = await repo.modificar((e, reloj) =>
        aplicarFormulario(e, reloj, base && idDefinicion ? conLoGuardado(e, idDefinicion, base, s) : s, idDefinicion, modo),
      )
      borrador.borrar()
      const { ruta, documentada } = dondeEsta(def)
      if (documentada) avisar(modo === 'borrador' ? 'Guardada. Estaba completa, así que ya sale en la ficha.' : 'Definición guardada.', 'exito')
      else avisar('Guardada como borrador: está en «Borradores» y no sale en la ficha hasta que esté completa.', 'exito')
      ir(ruta)
    } catch (err) {
      if (err instanceof ErrorValidacion) mostrarErrores(err.problemas, err instanceof FaltanParaDocumentada)
      else if (err instanceof ErrorOperacion) avisar(err.message, 'error')
      else avisar(`No se pudo guardar: ${err instanceof Error ? err.message : String(err)}`, 'error')
    } finally {
      guardando = false
      botonGuardar.disabled = false
      botonBorrador.disabled = false
    }
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault()
    void enviar('documentada')
  })
  botonBorrador.addEventListener('click', () => {
    void enviar('borrador')
  })
  const cancelar = async () => {
    if (borrador.modificado()) {
      const ok = await confirmar({
        titulo: '¿Descartar lo escrito?',
        texto: 'Se perderá lo que no hayas guardado.',
        aceptar: 'Descartar',
        cancelar: 'Seguir editando',
        peligro: true,
      })
      if (!ok) return
    }
    borrador.borrar()
    if (history.length > 1) history.back()
    else ir({ vista: 'inicio' })
  }
  botonCancelar.addEventListener('click', () => void cancelar())
  botonCancelarFinal.addEventListener('click', () => void cancelar())

  const titulo = existente ? 'Editar definición' : 'Añadir definición'
  return {
    titulo,
    esFormulario: true,
    tieneCambios: () => borrador.modificado(),
    el: h(
      'section',
      { class: 'vista-formulario' },
      h('h1', { tabindex: '-1' }, titulo),
      aviso,
      h('p', { class: 'ayuda' }, 'Para que salga en la ficha necesita: término, obra con su autor y tipo, cita literal, localización, fecha y dónde consultarla. Lo demás es opcional.'),
      form,
    ),
    destruir: () => borrador.destruir(),
  }
}

