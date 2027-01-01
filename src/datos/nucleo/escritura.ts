/**
 * De lo que hace el dueño a lo guardado.
 *
 * Un gesto mira lo guardado y lo que se ve, y dice qué hay que escribir, registro a registro y sin fechas: la escritura.
 * `aplicar` la pone en lo guardado, todo con una misma fecha. `ensayar` hace el gesto entero sin guardar nada y saca el
 * efecto comparando lo que se ve antes y después: así, lo que anuncia la pantalla no es un pronóstico, es lo que va a pasar.
 *
 * Los formularios llegan aquí por el mismo camino: su escritura sale de lo que cambiaron en lo que se veía (formularios.ts).
 * Nada de esto guarda, ni mira el reloj, ni inventa identificadores: la fecha y los identificadores los da quien llama.
 */
import { clave } from '../../dominio/normalizar'
import type { Id, Tabla } from '../../dominio/tipos'
import { ErrorOperacion } from '../error-operacion'
import { claveDeApunte, claveDeFicha, clonar, conExistencia, fechaMasAlta, fechaMasAltaHasta, idEnlace, marcaDe, partirClave, partirEnlace, yaNoValeLaV1 } from './crudo'
import { efectoDe, enlaceALaVista, estaALaVista, grupoDe, grupoDePreferida, type Efecto } from './efecto'
import { FECHA_INTERNA_MAXIMA } from './limites'
import type {
  Apunte,
  ApuntePorTabla,
  Calculo,
  ClaveDeFicha,
  Crudo,
  DefinicionGuardada,
  Enlace,
  FichaPorTabla,
  Marca,
  Registro,
  TablaDeApuntes,
  Termino,
} from './tipos'
import { vista } from './vista'
import { agrupar } from './vista-comun'

/** El contenido de una ficha: lo que se escribe en su formulario. */
export type Campos<T extends Tabla> = Omit<FichaPorTabla[T], keyof Registro | 'unidoA'>
export type Contenido = { [T in Tabla]: Partial<Campos<T>> }[Tabla]

/** Los apuntes que son un solo registro: todos menos los enlaces. */
export type Suelto = Exclude<TablaDeApuntes, 'enlaces'>

/** Lo que escribe un gesto, y nada más. */
export interface Escritura {
  /** «definiciones:<id>» → los campos que cambian; en una ficha nueva, todos. */
  contenido: Map<ClaveDeFicha, Contenido>
  /** Lo que queda vivo, y lo que se va a la papelera. Una ficha nueva también está aquí. */
  existencia: Map<ClaveDeFicha, ExistenciaEscrita>
  /** «<definición>~<término>» → lo que cambia de ese enlace. */
  enlaces: Map<string, EnlaceEscrito>
  /** «versiculos:<id>», «familias:<id>»… Cada uno se escribe entero. */
  apuntes: Map<`${Suelto}:${string}`, ApunteEscrito>
  /** Solo las escribe «Vaciar la papelera», y ya llevan sus fechas: vaciar no crea ninguna. */
  marcas: Map<Id, Marca>
}

export interface ExistenciaEscrita {
  borrada: boolean
  /** El término que se queda con lo suyo. */
  unidoA?: Id
  /** Un término del que no hay ficha: lo que se recuerda de él, que es lo que se guarda al restaurarlo. */
  recreado?: Termino
}

export interface EnlaceEscrito {
  existe?: { borrado: boolean; nombre: string }
  preferida?: boolean
  /** Si llega de un término unido: el enlace del que se parte, en vez del guardado con esa clave. Lo pone `ensayar`. */
  llega?: Enlace
}

export type ApunteEscrito = { quitado: boolean } & { [T in Suelto]: Omit<ApuntePorTabla[T], keyof Apunte> }[Suelto]

/** Mira y dice qué escribir, o lanza un ErrorOperacion con lo que lee el dueño. Si ya está como se pide, no escribe nada. */
export type Gesto = (crudo: Crudo, calculo: Calculo, nuevoId: () => Id) => Escritura

export interface Ensayo {
  escritura: Escritura
  /** Lo guardado, y lo que se vería, si se hace el gesto. */
  crudo: Crudo
  calculo: Calculo
  efecto: Efecto
}

export const escrituraVacia = (): Escritura => ({
  contenido: new Map(),
  existencia: new Map(),
  enlaces: new Map(),
  apuntes: new Map(),
  marcas: new Map(),
})

export const noEscribeNada = (e: Escritura): boolean => Object.values(e).every((registros) => registros.size === 0)

/** Hace un gesto sin guardar nada. `T` es la fecha que llevará todo. Si no hay nada que escribir, devuelve lo mismo que recibe. */
export function ensayar(crudo: Crudo, calculo: Calculo, gesto: Gesto, T: number, nuevoId: () => Id): Ensayo {
  return ensayarCon(crudo, calculo, completar(crudo, calculo, gesto(crudo, calculo, nuevoId)), T) ?? fechaAtrasada(T)
}

/**
 * El ensayo de lo que escribe un gesto, con esa fecha. Si con ella algo no quedara por delante de lo que sustituye, no lo hay.
 * Lo que dice el gesto no depende de la fecha; lo que se añade aquí, sí: por eso cada ensayo lo añade a su copia.
 */
function ensayarCon(crudo: Crudo, calculo: Calculo, delGesto: Escritura, T: number): Ensayo | undefined {
  if (noEscribeNada(delGesto)) return { escritura: delGesto, crudo, calculo, efecto: efectoDe(calculo, calculo) }
  if (!vaPorDelante(crudo, delGesto, T)) return undefined

  const e: Escritura = { ...delGesto, enlaces: new Map(delGesto.enlaces) }
  let nuevo = aplicar(crudo, e, T)
  let despues = vista(nuevo)
  // Qué marcas de preferida sobran solo se sabe mirando cómo queda. Casi nunca sobra ninguna, y entonces ya está hecho.
  for (const lasQueSobran of [lasQueLaTraerian, lasQueYaNoMandan, lasQueVuelvenDondeHayOtra, lasQueSaldrian]) {
    const sobran = lasQueSobran({ antes: calculo, e, nuevo, despues })
    if (sobran.length === 0) continue
    escribirLaMarca(e, sobran, false)
    if (!vaPorDelante(crudo, e, T)) return undefined
    nuevo = aplicar(crudo, e, T)
    despues = vista(nuevo)
  }
  return { escritura: e, crudo: nuevo, calculo: despues, efecto: efectoDe(calculo, despues) }
}

/** Cuánto puede pasar una fecha guardada de la hora de este aparato sin que se tome por la de un aparato con la hora adelantada. */
export const MARGEN_DEL_RELOJ = 10 * 60_000

/**
 * Hace un gesto con la hora que es en este aparato. Es lo único que decide qué fecha lleva un gesto: quien guarda pasa por aquí.
 *
 * Lo normal: la hora o, si hay algo guardado con una fecha igual o posterior, justo por encima de todo lo guardado. Así, lo que se
 * hace aquí gana a todo lo que aquí se veía.
 *
 * Si hay fechas del futuro, las puso un aparato con la hora adelantada, y subir por encima de ellas contagiaría a este: desde
 * entonces ganaría quien más gestos hiciera, y no lo último que hizo el dueño. Entonces vale la hora de aquí (o justo por encima
 * de lo que no es del futuro) siempre que todo lo que se escribe quede por delante de lo que sustituye y se vea exactamente lo
 * mismo que con la fecha de siempre. El gesto se hace una sola vez: los identificadores nuevos son los mismos con las dos.
 *
 * Si por encima no queda sitio, no se guarda nada: con esa fecha, la copia siguiente no se podría leer (limites.ts).
 */
export function ensayarAhora(crudo: Crudo, calculo: Calculo, gesto: Gesto, hora: number, nuevoId: () => Id): Ensayo & { T: number } {
  const delGesto = completar(crudo, calculo, gesto(crudo, calculo, nuevoId))
  const masAlta = fechaMasAlta(crudo)
  const deSiempre = Math.max(hora, masAlta + 1)
  const conLaDeSiempre = { ...(ensayarCon(crudo, calculo, delGesto, deSiempre) ?? fechaAtrasada(deSiempre)), T: deSiempre }
  if (!(masAlta > hora + MARGEN_DEL_RELOJ)) return conLaDeSiempre

  const deAqui = Math.max(hora, fechaMasAltaHasta(crudo, hora + MARGEN_DEL_RELOJ) + 1)
  const conLaDeAqui = ensayarCon(crudo, calculo, delGesto, deAqui)
  if (conLaDeAqui && seVeIgual(conLaDeAqui.calculo, conLaDeSiempre.calculo)) return { ...conLaDeAqui, T: deAqui }
  if (deSiempre > FECHA_INTERNA_MAXIMA)
    throw new ErrorOperacion(
      'No se guardó: en tus datos hay una fecha del final del año 9999, que solo puede venir de una copia cambiada a mano, y no se puede poner otra posterior.',
    )
  return conLaDeSiempre
}

/** Las fechas internas: de un ensayo a otro cambian sin que cambie nada de lo que se ve. */
const FECHAS_INTERNAS: ReadonlySet<string> = new Set(['creadoEn', 'actualizadoEn', 'existeEn', 'contenidoEn', 'preferidaEn'])

/** ¿Se ve exactamente lo mismo? Todo lo que se enseña y por qué, con sus avisos, sin mirar las fechas internas: de un borrado, solo si lo hay. */
function seVeIgual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map && b instanceof Map) || a.size !== b.size) return false
    for (const [k, x] of a) if (!b.has(k) || !seVeIgual(x, b.get(k))) return false
    return true
  }
  if (a instanceof Set || b instanceof Set) {
    if (!(a instanceof Set && b instanceof Set) || a.size !== b.size) return false
    for (const x of a) if (!b.has(x)) return false
    return true
  }
  const x = a as Record<string, unknown> // un registro, una lista o un aviso: aquí son objetos cualesquiera
  const y = b as Record<string, unknown>
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
    if (FECHAS_INTERNAS.has(k)) continue
    if (k === 'borradoEn' ? (x[k] === null) !== (y[k] === null) : !seVeIgual(x[k], y[k])) return false
  }
  return true
}

/** Lo que se vería si solo se escribiera eso. Lo usa un gesto que necesita saber cómo quedaría para decidir qué más escribe. */
export const comoSeVeria = (crudo: Crudo, e: Escritura): Calculo => vista(aplicar(crudo, e, fechaMasAlta(crudo) + 1))

// ---------------------------------------------------------------------------
// Ponerlo en lo guardado
// ---------------------------------------------------------------------------

/**
 * Lo guardado con la escritura puesta. Es la única función que lo cambia. No quita nada, salvo la marca de una ficha a la
 * que acaba de escribir la existencia: si alguien la sigue usando, ya no está vaciada.
 *
 * Lo que no puede ser es un fallo del programa, no del dueño: por eso los errores no llevan una frase para él.
 */
export function aplicar(crudo: Crudo, e: Escritura, T: number): Crudo {
  if (!vaPorDelante(crudo, e, T)) fechaAtrasada(T)
  const nuevo = clonar(crudo)

  for (const [clave, campos] of e.contenido) {
    const { tabla, id } = partirClave(clave)
    const fichas: Map<Id, Registro> = nuevo[tabla]
    const guardada = fichas.get(id)
    if (!guardada && e.existencia.get(clave)?.borrada !== false) imposible(`${clave} no existe`)
    const base: Registro = guardada ?? { id, creadoEn: T, actualizadoEn: T, existeEn: T, borradoEn: null }
    fichas.set(id, { ...base, ...campos, ...(tabla === 'definiciones' && contenidoEn(crudo.definiciones.get(id), e, T)), actualizadoEn: T })
  }

  for (const [clave, { borrada, unidoA, recreado }] of e.existencia) {
    const { tabla, id } = partirClave(clave)
    const fichas: Map<Id, Registro> = nuevo[tabla]
    const ficha = fichas.get(id) ?? recreado
    if (!ficha) imposible(`${clave} no existe`)
    const seUne = tabla === 'terminos' && borrada && unidoA !== id
    if (unidoA !== undefined && !(seUne && nuevo.terminos.has(unidoA))) imposible(`${clave} no se puede unir a ${unidoA}`)
    fichas.set(id, conExistencia(ficha, { existeEn: T, borradoEn: borrada ? T : null, ...(unidoA === undefined ? {} : { unidoA }) }))
    if (marcaDe(crudo, tabla, id)) nuevo.marcas.delete(id)
  }

  for (const [id, { existe, preferida, llega }] of e.enlaces) {
    const { definicionId, terminoId } = partirEnlace(id)
    const previo = llega ?? crudo.enlaces.get(id)
    if (!nuevo.definiciones.has(definicionId) || (!previo && !existe)) imposible(`el enlace ${id} no existe`)
    // Uno nuevo nace sin fecha de preferida: de eso no se ha dicho nada. Con la de hoy sería un «no» que nadie dijo, y le ganaría al
    // «sí» de otro enlace de la misma definición cuando sus dos términos se unen.
    nuevo.enlaces.set(id, {
      ...(previo ?? { id, definicionId, terminoId, nombre: '', actualizadoEn: T, borradoEn: null, preferida: false, preferidaEn: 0 }),
      ...(existe && { nombre: existe.nombre, actualizadoEn: T, borradoEn: existe.borrado ? T : null }),
      ...(preferida !== undefined && { preferida, preferidaEn: T }),
    })
  }

  for (const [clave, { quitado, ...apunte }] of e.apuntes) {
    const { tabla, id } = partirClave(clave)
    const apuntes: Map<string, Apunte> = nuevo[tabla]
    apuntes.set(id, { ...apunte, id, actualizadoEn: T, borradoEn: quitado ? T : null })
  }

  for (const [id, marca] of e.marcas) {
    if (!crudo[marca.tabla].has(id) && !marcaDe(crudo, marca.tabla, id)) imposible(`no hay nada que marcar en ${marca.tabla}:${id}`)
    nuevo.marcas.set(id, marca)
  }
  return nuevo
}

function imposible(que: string): never {
  throw new Error(`Escritura imposible: ${que}.`)
}

function fechaAtrasada(T: number): never {
  return imposible(`la fecha ${T} no es posterior a lo que sustituye`)
}

/**
 * ¿Quedaría cada registro que se escribe por delante del que había? Si no, al juntarlo con otra copia volvería a mandar el de antes.
 * No hace falta pasar de lo que no se toca. Las marcas de «Vaciar» llevan sus propias fechas, y no entran.
 */
function vaPorDelante(crudo: Crudo, e: Escritura, T: number): boolean {
  const deLaFicha = (clave: ClaveDeFicha) => {
    const { tabla, id } = partirClave(clave)
    const ficha: Registro | undefined = crudo[tabla].get(id)
    return { ficha, suMarca: marcaDe(crudo, tabla, id) }
  }
  const loQueHabia: (number | undefined)[] = []
  for (const clave of e.contenido.keys()) loQueHabia.push(deLaFicha(clave).ficha?.actualizadoEn)
  for (const clave of e.existencia.keys()) {
    // Escribir la existencia quita la marca: si la marca no fuera más vieja, volvería a taparla.
    const { ficha, suMarca } = deLaFicha(clave)
    loQueHabia.push(ficha?.existeEn, suMarca?.actualizadoEn)
  }
  for (const [id, { existe, preferida }] of e.enlaces) {
    // El guardado con esa clave. El que llega de un término unido ya trae fechas posteriores (`elQueLlega`).
    const guardado = crudo.enlaces.get(id)
    if (existe) loQueHabia.push(guardado?.actualizadoEn)
    if (preferida !== undefined) loQueHabia.push(guardado?.preferidaEn)
  }
  for (const clave of e.apuntes.keys()) {
    const { tabla, id } = partirClave(clave)
    const apunte: Apunte | undefined = crudo[tabla].get(id)
    loQueHabia.push(apunte?.actualizadoEn)
  }
  return loQueHabia.every((fecha) => T > (fecha ?? 0))
}

/** Lo que se compara con el documento al cotejar una definición. */
const LO_QUE_SE_COTEJA = ['cita', 'obraId', 'edicionId', 'localizacion', 'pagina'] as const

/**
 * Cuándo cambió por última vez lo que se coteja: con esto se sabe si una definición se tocó después de cotejarla. Cualquier
 * otro cambio lo conserva. Si el documento es el mismo con otro identificador, quien los une dice que no ha cambiado.
 */
function contenidoEn(guardada: DefinicionGuardada | undefined, e: Escritura, T: number): Pick<DefinicionGuardada, 'contenidoEn'> {
  const campos = guardada && deUnaDefinicion(e, guardada.id)
  if (!campos || campos.contenidoEn !== undefined) return {}
  const cambia = LO_QUE_SE_COTEJA.some((k) => campos[k] !== undefined && campos[k] !== guardada[k])
  return { contenidoEn: cambia ? T : (guardada.contenidoEn ?? guardada.actualizadoEn) }
}

/** Lo que se escribe del contenido de una definición. La clave dice la tabla y, con ella, qué campos hay: el compilador no lo ve. */
const deUnaDefinicion = (e: Escritura, id: Id): Partial<Campos<'definiciones'>> | undefined =>
  e.contenido.get(claveDeFicha('definiciones', id)) as Partial<Campos<'definiciones'>> | undefined

// ---------------------------------------------------------------------------
// Lo que arrastra un gesto
// ---------------------------------------------------------------------------

/**
 * Lo que vale para todos los gestos y para los formularios, y que por eso se decide aquí, una sola vez:
 *
 * - Lo que el gesto dice de un enlace que llega de un término unido se escribe entero (`escribirEnlace`).
 * - Si cambia algún enlace de una definición, el que se le había devuelto a la vista para que no se quedara sin término queda
 *   puesto: si no, al ponerle otro desaparecería de donde el dueño la estaba viendo.
 * - Qué definiciones dejan de ser la preferida, que se decide mirando cómo queda (`ensayarCon` y el apartado siguiente).
 */
function completar(crudo: Crudo, antes: Calculo, gesto: Escritura): Escritura {
  const { visto, derivado } = antes
  const e: Escritura = { ...gesto, enlaces: new Map() }
  for (const [id, cambio] of gesto.enlaces) escribirEnlace(e, crudo, antes, id, cambio)

  const tocadas = new Set([...e.enlaces].filter(([, l]) => l.existe).map(([id]) => partirEnlace(id).definicionId))
  for (const id of derivado.devueltos) {
    const l = visto.enlaces.get(id)
    if (l && tocadas.has(l.definicionId) && !e.enlaces.get(id)?.existe) escribirEnlace(e, crudo, antes, id, { existe: { borrado: false, nombre: l.nombre } })
  }
  return e
}

/**
 * Añade un cambio de un enlace a los que ya tenga la escritura. Si llega de un término unido, se escribe entero, tal como se ve: con
 * solo la mitad, la vista seguiría mirando el del otro. El del otro no se toca.
 *
 * Volver a ponerlo sin decir nada de su marca no trae la que llevara en el otro: se pone como si no llegara de ninguno.
 */
export function escribirEnlace(e: Escritura, crudo: Crudo, c: Calculo, id: string, cambio: EnlaceEscrito): void {
  const llega = elQueLlega(crudo, c, id)
  const traeLaMarca = llega?.preferida === true && cambio.existe?.borrado === false && cambio.preferida === undefined
  e.enlaces.set(id, { ...e.enlaces.get(id), ...cambio, ...(llega && !traeLaMarca && { llega }) })
}

/**
 * El enlace que se ve, si no es el guardado con esa clave: no hay ninguno, o está quitado y se ve el de un término unido. Lleva las
 * fechas con que se veía, porque el dueño no lo ha vuelto a poner; pero posteriores a lo que hubiera guardado con esa clave, o al
 * juntarlo con otra copia volvería a mandar eso.
 *
 * Lo que dijo la versión 1 (`segunV1`) no se copia: lo dijo del otro término. Con dos que lo dicen a la vez solo contaría uno, y el
 * otro término, al restaurarlo, podría volver sin la definición.
 */
function elQueLlega(crudo: Crudo, { visto, derivado }: Calculo, id: string): Enlace | undefined {
  const seVe = visto.enlaces.get(id)
  if (!seVe) return undefined
  const borradoEn = derivado.devueltos.has(id) ? seVe.actualizadoEn : seVe.borradoEn // uno devuelto está quitado, aunque se vea puesto
  const suyo = crudo.enlaces.get(id)
  if (!suyo) {
    const { segunV1: _, ...enlace } = seVe
    return { ...enlace, borradoEn }
  }
  if (suyo.borradoEn === null || (borradoEn !== null && seVe.actualizadoEn === suyo.actualizadoEn)) return undefined
  const { nombre, preferida } = seVe
  return {
    ...suyo,
    nombre,
    actualizadoEn: Math.max(seVe.actualizadoEn, suyo.actualizadoEn + 1),
    borradoEn,
    preferida,
    preferidaEn: Math.max(seVe.preferidaEn, suyo.preferidaEn + Number(preferida !== suyo.preferida)),
  }
}

// ---------------------------------------------------------------------------
// Una sola preferida por término y acepción
// ---------------------------------------------------------------------------

/** Una definición marcada como preferida, en lo guardado, en un término: en él, o en alguno de los que se le han unido. */
export interface Marcada {
  definicionId: Id
  /** Donde se ve lo suyo: el que queda, si el término está unido a otro. */
  terminoId: Id
  /** Como se compara: sin tildes ni mayúsculas. */
  acepcion: string
  /** Los enlaces guardados que llevan la marca. */
  enlaces: string[]
}

/**
 * ¿Cuenta la vista con esa definición en ese término? Se ve, aunque sea en la papelera; o se vació con él y él se sigue viendo, porque lo usa
 * otra: volvería con él al restaurarlo.
 */
const cuentaCon = (c: Calculo, definicionId: Id, terminoId: Id): boolean =>
  c.visto.definiciones.has(definicionId) || (c.derivado.vaciadasConSuTermino.has(definicionId) && estaALaVista(c, 'terminos', terminoId))

/**
 * Todas las marcadas con las que cuenta la vista, se vean o no: apagadas, en la papelera (por su cuenta, con su término o con su
 * documento), en un término que se ve «en uso» sin enseñarlas o vaciadas con él, o debajo de un «no» dicho en el término al que se unió el
 * suyo. No las demás de lo vaciado, que no se ve de ninguna manera, ni la que puso la versión 1 en un término del que ella misma la sacó
 * después.
 */
export function marcadasDe(crudo: Crudo, c: Calculo): Marcada[] {
  const marcadas = new Map<string, Marcada>()
  const yaNoVale = yaNoValeLaV1(crudo.enlaces.values())
  for (const l of crudo.enlaces.values()) {
    if (!l.preferida || l.borradoEn !== null || (l.preferidaEn === 0 && yaNoVale(l))) continue
    const terminoId = c.derivado.destino.get(l.terminoId) ?? l.terminoId
    const d = c.visto.definiciones.get(l.definicionId) ?? crudo.definiciones.get(l.definicionId)
    if (!d || !cuentaCon(c, d.id, terminoId)) continue
    const id = idEnlace(d.id, terminoId)
    const suya = marcadas.get(id)
    if (suya) suya.enlaces.push(l.id)
    else marcadas.set(id, { definicionId: d.id, terminoId, acepcion: clave(d.acepcion), enlaces: [l.id] })
  }
  return [...marcadas.values()]
}

/**
 * ¿La da por marcada la vista? Se vea o no: también en la papelera, y en un término que se ve «en uso» sin enseñarla, donde la vista la
 * da por quitada. No, si está apagada, si manda un «no» posterior o si se quitó de ahí.
 */
export function estaMarcada({ visto, derivado }: Calculo, { definicionId, terminoId }: Marcada): boolean {
  const l = visto.enlaces.get(idEnlace(definicionId, terminoId))
  if (!l?.preferida) return false
  return l.borradoEn === null || (derivado.ocultos.get(terminoId)?.includes(claveDeApunte('enlaces', l.id)) ?? false)
}

/**
 * Escribe si esos enlaces guardados llevan la marca, y nada más de ellos: ni que estén puestos ni, si lo que se ve llega de un término
 * unido, su copia en el que queda. Es para lo que el dueño no ha dicho a mano: así, un «no» que no ha pedido nunca pone una definición
 * donde él no la puso.
 */
export function escribirLaMarca(e: Escritura, enlaces: readonly string[], preferida: boolean): void {
  for (const id of enlaces) e.enlaces.set(id, { ...e.enlaces.get(id), preferida })
}

/** Un gesto a medio hacer: lo de antes, lo que escribe y cómo queda con eso. */
interface Momento {
  antes: Calculo
  e: Escritura
  nuevo: Crudo
  despues: Calculo
}

/** ¿Dice el gesto si ese enlace es el preferido? Entonces vale lo que dice. */
const diceSiEsPreferida = (e: Escritura, id: string): boolean => e.enlaces.get(id)?.preferida !== undefined

/**
 * Los enlaces que pone el gesto y traerían la marca sin que él lo diga: la tenían cuando se quitaron, o la trae un término unido. Da
 * igual que se viera, que la tapara otra (y saldría el aviso de que hay dos) o que la tape un «no» dicho en el término unido: al
 * restaurar ese término, saldría.
 */
function lasQueLaTraerian({ antes, e, nuevo, despues }: Momento): string[] {
  const laTiene = (c: Calculo, id: string) => grupoDePreferida(c, id) !== null || c.derivado.apagadas.has(id)
  const laConserva = (id: string) => e.enlaces.get(id)?.existe?.borrado === false && nuevo.enlaces.get(id)?.preferida === true
  return [...e.enlaces.keys()].filter((id) => (laTiene(despues, id) || laConserva(id)) && !laTiene(antes, id) && !diceSiEsPreferida(e, id))
}

/**
 * En lo guardado no quedan dos marcadas en un término y una acepción, se vean o no: si no, por algún camino (restaurar el término,
 * deshacer una unión…) acabarían las dos a la vista, con un aviso que un solo aparato no puede causar.
 *
 * Lo que estaba vaciado y vuelve no le quita el sitio a nadie: mientras no se veía, nadie pudo quitarle la marca al marcar otra.
 *
 * Entre las demás, manda la que marca el gesto o, si cambia de acepción una que estaba marcada y ahí sigue, ella; las otras dejan de
 * estarlo, estén donde estén. La que cambia no le quita el sitio a nadie, y deja de estar marcada ella, si la vista no la daba por marcada
 * (estaba apagada, o debajo de un «no»), si se va de ahí con el mismo gesto, o si su término no la enseña y sí a otra: el dueño vería dejar
 * de ser la preferida, en un término del que no va el gesto, a una que no ha tocado.
 *
 * Manda también la que vuelve sola y se queda siendo ahí la preferida, si las marcas de ese sitio las traía todas la versión 1, que al
 * marcar otra no se la quitaba a la que estaba en la papelera. Si alguna se ha puesto después, o el gesto no lleva ninguna, no se toca
 * nada: si hay dos, son de dos aparatos, y elige el dueño. Al unir, decide unir.ts.
 */
function lasQueYaNoMandan({ antes, e, nuevo, despues }: Momento): string[] {
  const elQueQueda = new Set([...e.existencia.values()].map(({ unidoA }) => unidoA))
  const laMarcaElGesto = (m: Marcada) => e.enlaces.get(idEnlace(m.definicionId, m.terminoId))?.preferida === true
  const seRecupera = (m: Marcada) => quedaViva(e, m.definicionId) && !antes.visto.definiciones.has(m.definicionId)
  const estabaVaciada = (m: Marcada) => !laMarcaElGesto(m) && (seRecupera(m) || !cuentaCon(antes, m.definicionId, m.terminoId))
  const cambiaDeAcepcion = (m: Marcada) => {
    const era = antes.visto.definiciones.get(m.definicionId)
    return era !== undefined && clave(era.acepcion) !== m.acepcion
  }
  const sigueAhi = (m: Marcada) => estaMarcada(despues, m) || despues.derivado.apagadas.has(idEnlace(m.definicionId, m.terminoId))
  const seVeiaPreferida = (m: Marcada) => grupoDePreferida(antes, idEnlace(m.definicionId, m.terminoId)) !== null
  const vuelvePreferida = (m: Marcada) => quedaViva(e, m.definicionId) && grupoDePreferida(despues, idEnlace(m.definicionId, m.terminoId)) !== null
  const esDeLaV1 = (m: Marcada) => m.enlaces.every((id) => nuevo.enlaces.get(id)?.preferidaEn === 0)

  /** De las que ya estaban, todas menos la que manda. */
  const sobranEntre = (suyas: readonly Marcada[]): readonly Marcada[] => {
    const [delGesto, llegan] = [suyas.filter(laMarcaElGesto), suyas.filter(cambiaDeAcepcion)]
    const algunaSeVeia = suyas.some(seVeiaPreferida)
    const vuelven = !algunaSeVeia && llegan.length === 0 && suyas.every(esDeLaV1) ? suyas.filter(vuelvePreferida) : []
    const cambian = llegan.filter((m) => estaMarcada(antes, m) && sigueAhi(m) && (seVeiaPreferida(m) || !algunaSeVeia))
    const mandan = delGesto.length > 0 ? delGesto : [...cambian, ...vuelven]
    return mandan.length > 0 ? suyas.filter((m) => !mandan.includes(m)) : llegan
  }

  const grupos = agrupar(marcadasDe(nuevo, despues), (m) => grupoDe(m.terminoId, m.acepcion))
  return [...grupos.values()].flatMap((todas) => {
    if (todas.length < 2 || todas.some((m) => elQueQueda.has(m.terminoId))) return []
    const suyas = todas.filter((m) => !estabaVaciada(m))
    // Si ninguna estaba, la que se recupera cede ante las que siguen vaciadas con su término, que ahora se ve: son posteriores.
    const ceden = todas.filter(suyas.length > 0 ? estabaVaciada : seRecupera)
    return [...(suyas.length > 1 ? sobranEntre(suyas) : []), ...ceden].flatMap((m) => m.enlaces)
  })
}

const quedaViva = (e: Escritura, definicionId: Id): boolean => e.existencia.get(claveDeFicha('definiciones', definicionId))?.borrada === false

const seVeia = (antes: Calculo, idDeEnlace: string): boolean => {
  const l = antes.visto.enlaces.get(idDeEnlace)
  return l !== undefined && enlaceALaVista(antes, l)
}

/** De las que se ven en un enlace, los guardados que llevan su marca. */
function losQueLaLlevan({ nuevo, despues }: Momento, ids: readonly string[]): string[] {
  if (ids.length === 0) return []
  return marcadasDe(nuevo, despues).filter((m) => ids.includes(idEnlace(m.definicionId, m.terminoId))).flatMap((m) => m.enlaces)
}

/**
 * Si una definición que el gesto deja viva vuelve a verse en otro término con la marca que tuviera allí, no le quita la preferida a la
 * que ya se ve: el gesto no iba con ese término. De cada dos que coinciden, la que no se veía ahí.
 */
function lasQueVuelvenDondeHayOtra(m: Momento): string[] {
  const coinciden = [...m.despues.derivado.apagadas].flat()
  return losQueLaLlevan(m, coinciden.filter((id) => quedaViva(m.e, partirEnlace(id).definicionId) && !seVeia(m.antes, id) && !diceSiEsPreferida(m.e, id)))
}

/**
 * Las que la vista tenía apagadas donde ya no se vería la que les ganaba: si no, saldría otra que el dueño no ha elegido. Las que
 * tampoco se verían ahí no se tocan: si su término se va a la papelera, su grupo se va entero y con él vuelve igual; si se une a otro,
 * lo suyo se ve en el que queda; y si llegaban de uno que se restaura, vuelven con él. Tampoco las que siguen ahí por otro término en
 * el que no estaban marcadas: la marca se fue con el primero.
 */
function lasQueSaldrian(m: Momento): string[] {
  const { antes, despues, e } = m
  const sigueIgual = (id: string, gana: string) =>
    grupoDePreferida(despues, gana) === grupoDePreferida(antes, gana) && grupoDePreferida(despues, id) === null
  const sigueMarcada = (id: string) => {
    const l = despues.visto.enlaces.get(id)
    return l !== undefined && enlaceALaVista(despues, l) && (l.preferida || despues.derivado.apagadas.has(id))
  }
  const salen = [...antes.derivado.apagadas].filter(([id, gana]) => !sigueIgual(id, gana) && sigueMarcada(id) && !diceSiEsPreferida(e, id))
  return losQueLaLlevan(m, salen.map(([id]) => id))
}
