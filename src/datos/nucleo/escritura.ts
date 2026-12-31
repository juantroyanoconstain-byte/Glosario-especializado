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
import type { Id, Tabla } from '../../dominio/tipos'
import { claveDeApunte, claveDeFicha, clonar, conExistencia, fechaMasAlta, marcaDe, partirClave, partirEnlace } from './crudo'
import { efectoDe, enlaceALaVista, grupoDe, grupoDePreferida, type Efecto } from './efecto'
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
  const escritura = completar(crudo, calculo, gesto(crudo, calculo, nuevoId))
  if (noEscribeNada(escritura)) return { escritura, crudo, calculo, efecto: efectoDe(calculo, calculo) }

  let nuevo = aplicar(crudo, escritura, T)
  let despues = vista(nuevo)
  // Lo que solo se sabe mirando cómo queda (3, 4 y 5 de `completar`). Casi nunca sobra ninguna, y entonces ya está hecho.
  for (const lasQueSobran of [lasQueLaTraerian, lasQueVuelvenDondeHayOtra, lasQueSaldrian]) {
    const sobran = lasQueSobran(calculo, despues, escritura)
    if (sobran.length === 0) continue
    for (const id of sobran) escribirEnlace(escritura, crudo, despues, id, { preferida: false })
    nuevo = aplicar(crudo, escritura, T)
    despues = vista(nuevo)
  }
  return { escritura, crudo: nuevo, calculo: despues, efecto: efectoDe(calculo, despues) }
}

/**
 * Hace un gesto con la hora que es en este aparato. Es lo único que decide qué fecha lleva un gesto: quien guarda pasa por aquí.
 * Hoy, la hora o, si hay algo guardado con una fecha posterior, justo por encima de todo lo guardado.
 */
export function ensayarAhora(crudo: Crudo, calculo: Calculo, gesto: Gesto, hora: number, nuevoId: () => Id): Ensayo & { T: number } {
  const T = Math.max(hora, fechaMasAlta(crudo) + 1)
  return { ...ensayar(crudo, calculo, gesto, T, nuevoId), T }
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
  if (!(T > fechaMasAlta(crudo))) imposible(`la fecha ${T} no es posterior a todo lo guardado`)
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
 * Lo que vale para todos los gestos y para los formularios, y que por eso se decide aquí, una sola vez y al final:
 *
 * 1. Si el gesto deja marcada una preferida, la que se veía en su mismo término y acepción deja de serlo. Y las marcadas de ese
 *    término y acepción que no se ven porque siguen con él: si no, al restaurarlo habría dos, sin que nadie hubiera visto más de una.
 * 2. Si cambia algún enlace de una definición, el que se le había devuelto a la vista para que no se quedara sin término
 *    queda puesto: si no, al ponerle otro desaparecería de donde el dueño la estaba viendo.
 *
 * Y, sin adivinar, mirando cómo queda (`ensayar`):
 *
 * 3. Poner una definición en un término no le pone la marca de preferida, aunque la tuviera cuando estuvo ahí o la traiga otro
 *    término unido a ese.
 * 4. Si una definición que deja viva vuelve a verse en otro término con la marca que tuviera allí, no le quita la preferida a la
 *    que ya se ve: el gesto no iba con ese término.
 * 5. Si un término y una acepción pierden su preferida, las que la vista tenía apagadas se quedan sin marca: si no, saldría
 *    otra que el dueño no ha elegido.
 *
 * Un enlace que llega de un término unido se escribe siempre entero (`escribirEnlace`).
 */
function completar(crudo: Crudo, antes: Calculo, gesto: Escritura): Escritura {
  const { visto, derivado } = antes
  const e: Escritura = { ...gesto, enlaces: new Map() }
  for (const [id, cambio] of gesto.enlaces) escribirEnlace(e, crudo, antes, id, cambio)
  for (const id of lasQueDejanDeSerPreferidas(antes, e)) escribirEnlace(e, crudo, antes, id, { preferida: false })

  const tocadas = new Set([...e.enlaces.keys()].map((id) => partirEnlace(id).definicionId))
  for (const id of derivado.devueltos) {
    const l = visto.enlaces.get(id)
    if (l && tocadas.has(l.definicionId) && !e.enlaces.get(id)?.existe) escribirEnlace(e, crudo, antes, id, { existe: { borrado: false, nombre: l.nombre } })
  }
  return e
}

/** ¿Dice el gesto si ese enlace es el preferido? Entonces vale lo que dice. */
const diceSiEsPreferida = (e: Escritura, id: string): boolean => e.enlaces.get(id)?.preferida !== undefined

/**
 * Las que se veían preferidas donde el gesto deja otra: porque la marca, o porque una marcada cambia de acepción. Y las marcadas de
 * ahí que no se ven porque siguen con su término.
 */
function lasQueDejanDeSerPreferidas(antes: Calculo, e: Escritura): string[] {
  const { visto } = antes
  const acepcionNueva = (definicionId: Id): string | undefined => deUnaDefinicion(e, definicionId)?.acepcion
  const grupoNuevo = (id: string): string => {
    const { definicionId, terminoId } = partirEnlace(id)
    return grupoDe(terminoId, acepcionNueva(definicionId) ?? visto.definiciones.get(definicionId)?.acepcion ?? '')
  }
  const deAntes = [...visto.enlaces.keys()].filter((id) => grupoDePreferida(antes, id) !== null && !diceSiEsPreferida(e, id))
  const marcadas = [
    ...[...e.enlaces].filter(([, l]) => l.preferida === true).map(([id]) => id),
    ...deAntes.filter((id) => acepcionNueva(partirEnlace(id).definicionId) !== undefined && !e.enlaces.get(id)?.existe?.borrado),
  ]
  const grupos = new Set(marcadas.map(grupoNuevo))
  const conSuTermino = marcadasConSuTermino(antes).filter((id) => !diceSiEsPreferida(e, id))
  return [...deAntes, ...conSuTermino].filter((id) => !marcadas.includes(id) && grupos.has(grupoNuevo(id)))
}

/**
 * Las marcadas que no se ven porque siguen con su término: en la papelera con él, o sin enseñar en él mientras se ve «en uso».
 * Al restaurarlo vuelven con su marca.
 */
const marcadasConSuTermino = ({ visto, derivado }: Calculo): string[] => {
  const enLaPapeleraConEl = (l: Enlace) => l.borradoEn === null && (derivado.conSuTermino.get(l.definicionId)?.includes(l.terminoId) ?? false)
  return [...visto.enlaces.values()].filter((l) => l.preferida && (enLaPapeleraConEl(l) || estaOculto(derivado, l))).map((l) => l.id)
}

/** ¿Es de los que un término que se ve «en uso» tiene sin enseñar? Se ve quitado, y sigue puesto. */
const estaOculto = (derivado: Calculo['derivado'], l: Enlace): boolean =>
  derivado.ocultos.get(l.terminoId)?.includes(claveDeApunte('enlaces', l.id)) ?? false

const quedaViva = (e: Escritura, definicionId: Id): boolean => e.existencia.get(claveDeFicha('definiciones', definicionId))?.borrada === false

const seVeia = (antes: Calculo, idDeEnlace: string): boolean => {
  const l = antes.visto.enlaces.get(idDeEnlace)
  return l !== undefined && enlaceALaVista(antes, l)
}

/** Las que pone el gesto y traerían la marca de preferida sin que él lo diga: se viera, o la tapara otra (y saldría el aviso de que hay dos). */
function lasQueLaTraerian(antes: Calculo, despues: Calculo, e: Escritura): string[] {
  const laTiene = (c: Calculo, id: string) => grupoDePreferida(c, id) !== null || c.derivado.apagadas.has(id)
  return [...e.enlaces.keys()].filter((id) => laTiene(despues, id) && !laTiene(antes, id) && !diceSiEsPreferida(e, id))
}

/** De cada dos que coinciden marcadas en un término y una acepción, la que no se veía ahí. */
const lasQueVuelvenDondeHayOtra = (antes: Calculo, despues: Calculo, e: Escritura): string[] =>
  [...despues.derivado.apagadas].flat().filter((id) => quedaViva(e, partirEnlace(id).definicionId) && !seVeia(antes, id) && !diceSiEsPreferida(e, id))

/**
 * Las que la vista tenía apagadas donde ya no se vería la que les ganaba. Las que tampoco se verían ahí no se tocan: si su término se
 * va a la papelera, su grupo se va entero y con él vuelve igual; si se une a otro, lo suyo se ve en el que queda; y si llegaban de
 * uno que se restaura, vuelven con él, y escribirlas las dejaría puestas en los dos. Tampoco las que siguen ahí por otro término en
 * el que no estaban marcadas: la marca se fue con el primero.
 */
function lasQueSaldrian(antes: Calculo, despues: Calculo, e: Escritura): string[] {
  const sigueIgual = (id: string, gana: string) =>
    grupoDePreferida(despues, gana) === grupoDePreferida(antes, gana) && grupoDePreferida(despues, id) === null
  const sigueMarcada = (id: string) => {
    const l = despues.visto.enlaces.get(id)
    return l !== undefined && enlaceALaVista(despues, l) && (l.preferida || despues.derivado.apagadas.has(id))
  }
  return [...antes.derivado.apagadas].filter(([id, gana]) => !sigueIgual(id, gana) && sigueMarcada(id) && !diceSiEsPreferida(e, id)).map(([id]) => id)
}

/**
 * Añade un cambio de un enlace a los que ya tenga la escritura. Si llega de un término unido, se escribe entero, tal como se ve: con
 * solo la mitad, la vista seguiría mirando el del otro. El del otro no se toca.
 */
export function escribirEnlace(e: Escritura, crudo: Crudo, c: Calculo, id: string, cambio: EnlaceEscrito): void {
  const llega = elQueLlega(crudo, c, id)
  e.enlaces.set(id, { ...e.enlaces.get(id), ...cambio, ...(llega && { llega }) })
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
  // Uno devuelto está quitado, aunque se vea puesto; y uno que su término tiene sin enseñar está puesto, aunque se vea quitado.
  const borradoEn = derivado.devueltos.has(id) ? seVe.actualizadoEn : estaOculto(derivado, seVe) ? null : seVe.borradoEn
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
