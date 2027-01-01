/**
 * Los gestos del dueño, uno por función. Cada uno mira lo guardado y lo que se ve, y dice qué se escribe; no guarda nada. Lo
 * que arrastra cualquier gesto (que otra deje de ser la preferida, por ejemplo) lo añade `ensayar`.
 *
 * - Si no se puede hacer, lanzan un ErrorOperacion con la frase que lee el dueño. Si ya está como se pide, no escriben nada.
 * - Mandar a la papelera y restaurar escriben SOLO la existencia de esa ficha: lo que se va y vuelve con ella se calcula.
 * - Lo que se ve por necesidad («en uso» desde la papelera) se puede usar o restaurar, y un término, volver a mandarlo a la
 *   papelera. Cambiarlo, no: el dueño lo borró.
 *
 * «Unir» está en unir.ts, y los formularios, en formularios.ts.
 */
import { claveDeTermino, limpiarTermino } from '../../dominio/biblia/claves'
import type { IdLibro, Ref } from '../../dominio/biblia/libros'
import { TABLAS, type Id, type Tabla } from '../../dominio/tipos'
import { ErrorOperacion } from '../error-operacion'
import { nombreDe, QUE } from './avisos'
import { crearConsultas } from './consultas'
import {
  claveDeApunte,
  claveDeFicha,
  estadoGuardado,
  existenciaDe,
  idCapitulo,
  idEnlace,
  idExpresion,
  idFamilia,
  idVersiculo,
  marcaDe,
  porTexto,
} from './crudo'
import { estaALaVista, situacionDe, type Situacion } from './efecto'
import { escrituraVacia, type Escritura, type Gesto, type Suelto } from './escritura'
import type { Calculo, Crudo, Obra, Registro, Termino } from './tipos'

// ---------------------------------------------------------------------------
// Qué se puede tocar
// ---------------------------------------------------------------------------

export const EN_LA_PAPELERA = 'Está en la papelera. Restáuralo para cambiarlo.'
const YA_NO_ESTA = 'No se encontró lo que intentas modificar: quizá se borró en otra pestaña.'

/** Para cambiar una ficha: viva, y no solo a la vista porque otra cosa la necesita. */
export function exigirSuya(c: Calculo, tabla: Tabla, id: Id, siNoEsta = YA_NO_ESTA): void {
  const situacion = situacionDe(c, tabla, id)
  if (situacion === 'no se ve') throw new ErrorOperacion(siNoEsta)
  if (situacion !== 'viva') throw new ErrorOperacion(EN_LA_PAPELERA)
}

/** Para usar un término, basta con que se vea: ponerle algo escribe el apunte, no la ficha. */
function exigirALaVista(c: Calculo, termino: Id): void {
  if (!estaALaVista(c, 'terminos', termino)) exigirSuya(c, 'terminos', termino)
}

/** Un término que se acaba de elegir en una lista, tal como se ve ahora. */
export function exigirElegido(termino: Termino | undefined): Termino {
  if (!termino) throw new ErrorOperacion('El término elegido ya no existe: quizá se borró en otra pestaña. Elige otro.')
  if (termino.borradoEn !== null) throw new ErrorOperacion('El término elegido está en la papelera: restáuralo o elige otro.')
  return termino
}

/** Escribe la existencia de una ficha. De un término del que no hay ficha, se guarda lo que se recuerda de él. */
function escribirExistencia(e: Escritura, crudo: Crudo, { visto }: Calculo, tabla: Tabla, id: Id, borrada: boolean): void {
  const recreado = tabla === 'terminos' && !crudo.terminos.has(id) ? visto.terminos.get(id) : undefined
  e.existencia.set(claveDeFicha(tabla, id), { borrada, ...(recreado && { recreado }) })
}

/** Deja viva una ficha. */
export function dejarViva(e: Escritura, crudo: Crudo, c: Calculo, tabla: Tabla, id: Id): void {
  escribirExistencia(e, crudo, c, tabla, id, false)
}

// ---------------------------------------------------------------------------
// La papelera
// ---------------------------------------------------------------------------

/**
 * Un término que se sigue viendo porque algo lo usa también se puede mandar: el dueño lo ve en su glosario y lo quiere quitar. Lleva
 * la fecha de ahora, y con ella lo que lo usaba deja de ser posterior a su borrado y se va con él.
 */
export const mandarAPapelera = (tabla: Tabla, id: Id): Gesto => (crudo, c) => {
  const e = escrituraVacia()
  const situacion = situacionDe(c, tabla, id)
  if (situacion === 'papelera') return e
  if (tabla !== 'terminos' || situacion !== 'en uso') exigirSuya(c, tabla, id, 'No se encontró: quizá ya se borró en otra pestaña.')
  exigirSinUso(c, tabla, id)
  escribirExistencia(e, crudo, c, tabla, id, true)
  return e
}

const ESTA: Partial<Record<Tabla, string>> = { autores: 'este autor: lo', obras: 'este documento: lo', ediciones: 'esta edición: la' }

/** Un autor, un documento o una edición no se borran si se ve algo que los usa. */
function exigirSinUso(c: Calculo, tabla: Tabla, id: Id): void {
  const que = ESTA[tabla]
  if (que === undefined) return
  const { obras, definiciones } = c.visto
  const quien = tabla === 'autores' ? 'obras' : 'definiciones'
  const loUsan =
    quien === 'obras'
      ? [...obras.values()].filter((o: Obra) => o.borradoEn === null && (o.autorId === id || o.promulgadoPorId === id))
      : [...definiciones.values()].filter((d) => d.borradoEn === null && (tabla === 'obras' ? d.obraId : d.edicionId) === id)
  if (loUsan.length === 0) return
  const uno = loUsan.length === 1
  const cual = quien === 'obras' ? (uno ? 'el documento' : 'los documentos') : uno ? 'la definición' : 'las definiciones'
  const nombres = loUsan.slice(0, 3).map((r) => `«${nombreDe(c.visto, quien, r.id)}»`).join(', ')
  const resto = loUsan.length > 3 ? ` y ${loUsan.length - 3} más` : ''
  const lo = `l${QUE[quien].o}${uno ? '' : 's'}`
  throw new ErrorOperacion(`No se puede borrar ${que} ${uno ? 'usa' : 'usan'} ${cual} ${nombres}${resto}. Cámbia${lo} o bórra${lo} antes.`)
}

export const restaurar = (tabla: Tabla, id: Id): Gesto => (crudo, c) => {
  const e = escrituraVacia()
  const situacion = situacionDe(c, tabla, id)
  if (situacion === 'no se ve') throw new ErrorOperacion('No se encontró en la papelera.')
  if (situacion === 'viva') return e
  exigirSuObra(crudo, tabla, id)
  dejarViva(e, crudo, c, tabla, id)
  return e
}

/** Una edición no se ve sin su documento: si de él no queda nada guardado, no puede volver. */
function exigirSuObra(crudo: Crudo, tabla: Tabla, id: Id): void {
  if (tabla !== 'ediciones' || crudo.obras.has(crudo.ediciones.get(id)?.obraId ?? '')) return
  throw new ErrorOperacion('No se puede restaurar esta edición: su documento ya no existe, y una edición no se puede ver sin él.')
}

const YA_SE_VE: Record<Exclude<Situacion, 'no se ve'>, string> = {
  viva: 'No hace falta recuperarlo: ya se ve.',
  'en uso': 'No hace falta recuperarlo: se sigue viendo. Restáuralo si quieres conservarlo.',
  papelera: 'No hace falta recuperarlo: está en la papelera. Restáuralo si quieres conservarlo.',
}

/**
 * Devuelve algo que se vació, aquí o en otro aparato, y sigue guardado: solo, con su término o con su documento. Escribe lo mismo que
 * «Restaurar»: con eso cae la marca que lo tapaba, y vuelve lo que se vació con él. Una definición sola hace que su término se vea porque
 * ella lo usa, y una edición, su documento.
 *
 * Es solo para lo que no se ve en ningún sitio. Desde que se dijo al importar ha podido volver: entonces lo dice, y ya está «Restaurar».
 */
export const recuperar = (tabla: Tabla, id: Id): Gesto => (crudo, c) => {
  const e = escrituraVacia()
  const situacion = situacionDe(c, tabla, id)
  if (situacion !== 'no se ve') throw new ErrorOperacion(YA_SE_VE[situacion])
  if (!crudo[tabla].has(id)) throw new ErrorOperacion('No se puede recuperar: no queda nada guardado.')
  exigirSuObra(crudo, tabla, id)
  dejarViva(e, crudo, c, tabla, id)
  return e
}

/**
 * Quita lo que la papelera enseña, y nada más: una marca por cada ficha que está en la papelera en lo guardado y se ve en ella. Lleva
 * la fecha que tenía su existencia, y no una nueva: si otro aparato siguió usándola después, allí manda él. Ninguna ficha se quita.
 *
 * Lo que se sigue viendo porque algo lo usa no se marca: cuando nada lo use, se verá en la papelera y se podrá vaciar. Marcado,
 * desaparecería entonces sin pasar por ella, y restaurarlo traería de vuelta lo que el dueño vació con él.
 *
 * La marca de un término o un documento dice además qué enseñaba la papelera CON él: eso el dueño también lo ha vaciado, y lo que
 * otro aparato le hubiera puesto sin que aquí se viera, no. Lo que enseñaba con uno que sigue en uso, o con un documento que no
 * existe, recibe su propia marca: la de ellos no se escribe, o no la hay.
 */
export const vaciarPapelera = (): Gesto => (crudo, c) => {
  const e = escrituraVacia()
  const marcar = (tabla: Tabla, ficha: Registro) => {
    const { existeEn, unidoA } = existenciaDe(ficha)
    const marca = { id: ficha.id, tabla, borradoEn: ficha.borradoEn ?? existeEn, actualizadoEn: existeEn }
    e.marcas.set(ficha.id, unidoA === undefined ? marca : { ...marca, unidoA })
  }
  for (const tabla of TABLAS) {
    const fichas: ReadonlyMap<Id, Registro> = crudo[tabla]
    for (const [id, ficha] of fichas) if (estadoGuardado(crudo, tabla, id) === 'papelera' && situacionDe(c, tabla, id) === 'papelera') marcar(tabla, ficha)
  }

  /** La lista nueva de cada marca, una sola por marca: copiarla entera por cada ficha haría esperar segundos con miles de ellas. */
  const listas = new Map<Id, Record<Id, number>>()
  /** Apunta una ficha en la marca de aquello con lo que se veía en la papelera; si no la tiene ni la va a tener, le pone la suya. */
  const anotar = (tabla: 'terminos' | 'obras', dueno: Id, suya: 'definiciones' | 'ediciones', ficha: Registro | undefined) => {
    if (!ficha) return
    const marca = e.marcas.get(dueno) ?? marcaDe(crudo, tabla, dueno)
    if (!marca) return marcar(suya, ficha)
    const con = listas.get(dueno) ?? { ...marca.con }
    con[ficha.id] = ficha.existeEn
    if (!listas.has(dueno)) e.marcas.set(dueno, { ...marca, con })
    listas.set(dueno, con)
  }
  const { derivado } = c
  for (const [id, terminos] of [...derivado.conSuTermino, ...derivado.conTerminoVaciado]) {
    for (const t of terminos) anotar('terminos', t, 'definiciones', crudo.definiciones.get(id))
  }
  for (const [id, obraId] of [...derivado.conSuDocumento, ...derivado.conDocumentoVaciado]) anotar('obras', obraId, 'ediciones', crudo.ediciones.get(id))
  return e
}

// ---------------------------------------------------------------------------
// Los términos de una definición
// ---------------------------------------------------------------------------

export const SIN_TERMINO = 'Una definición necesita al menos un término.'

export const cambiarTerminosDe =
  (definicionId: Id, { poner, quitar }: { poner: readonly Id[]; quitar: readonly Id[] }): Gesto =>
  (crudo, c) => {
    const e = escrituraVacia()
    exigirSuya(c, 'definiciones', definicionId)
    const suyos = new Map(crearConsultas(c).enlacesDeDefinicion(definicionId).map((l) => [l.terminoId, l]))
    const quedan = new Set(suyos.keys())
    for (const t of quitar) {
      const l = suyos.get(t)
      if (!l || poner.includes(t)) continue
      quedan.delete(t)
      e.enlaces.set(l.id, { existe: { borrado: true, nombre: l.nombre } })
    }
    for (const t of poner) {
      const { nombre } = exigirElegido(c.visto.terminos.get(t))
      if (quedan.has(t)) continue
      quedan.add(t)
      e.enlaces.set(idEnlace(definicionId, t), { existe: { borrado: false, nombre } })
    }
    if (quedan.size === 0) throw new ErrorOperacion(SIN_TERMINO)
    if (e.enlaces.size > 0) dejarViva(e, crudo, c, 'definiciones', definicionId)
    return e
  }

/**
 * Marca o desmarca la preferida. Escribe también que el enlace está puesto, por si otro aparato lo había quitado antes.
 *
 * Marcar la que ya se ve solo escribe algo si en su sitio hay otras marcadas, que la vista tiene apagadas: dejan de estarlo, como al
 * marcar cualquiera (`ensayar`), y así el dueño quita el aviso de que hay más de una sin tener que cambiar de preferida.
 */
export const fijarPreferida =
  (definicionId: Id, terminoId: Id, si: boolean): Gesto =>
  (crudo, c) => {
    const e = escrituraVacia()
    exigirSuya(c, 'definiciones', definicionId)
    const l = crearConsultas(c).enlacesDeDefinicion(definicionId).find((x) => x.terminoId === terminoId)
    if (!l) throw new ErrorOperacion(YA_NO_ESTA)
    const hayApagadas = si && [...c.derivado.apagadas.values()].includes(l.id)
    if (l.preferida === si && !hayApagadas) return e
    e.enlaces.set(l.id, { existe: { borrado: false, nombre: l.nombre }, preferida: si })
    dejarViva(e, crudo, c, 'definiciones', definicionId)
    return e
  }

// ---------------------------------------------------------------------------
// Versículos, familias, expresiones y capítulos
// ---------------------------------------------------------------------------

/** ¿Se ve puesto? Los que tiene escondidos un término que se ve por necesidad, no. */
const puesto = ({ visto }: Calculo, tabla: Suelto, id: string): boolean => visto[tabla].get(id)?.borradoEn === null

/** ¿Se ve puesto, o se vería al restaurar su término? También los que llegan de otro unido a él, que no están guardados así. */
const guardaPuesto = (crudo: Crudo, c: Calculo, tabla: Suelto, id: string): boolean =>
  puesto(c, tabla, id) ||
  crudo[tabla].get(id)?.borradoEn === null ||
  [...c.derivado.ocultos.values()].some((escondidos) => escondidos.includes(claveDeApunte(tabla, id)))

function escribirVersiculo(e: Escritura, terminoId: Id, { libro, capitulo, versiculo }: Ref, otraForma: boolean, quitado: boolean): void {
  const apunte = { terminoId, libro, capitulo, versiculo, otraForma, quitado }
  e.apuntes.set(claveDeApunte('versiculos', idVersiculo(terminoId, apunte, otraForma)), apunte)
}

function escribirLazo(e: Escritura, x: Id, y: Id, quitado: boolean): void {
  e.apuntes.set(claveDeApunte('familias', idFamilia(x, y)), x < y ? { a: x, b: y, quitado } : { a: y, b: x, quitado })
}

function escribirExpresion(e: Escritura, expresionId: Id, palabraId: Id, quitado: boolean): void {
  e.apuntes.set(claveDeApunte('expresiones', idExpresion(expresionId, palabraId)), { expresionId, palabraId, quitado })
}

/** El término aparece en ese versículo, tal cual o en otra forma. Son dos apuntes: poner uno quita el otro. */
export const ponerVersiculo = (terminoId: Id, ref: Ref, otraForma: boolean): Gesto => (crudo, c) => {
  const e = escrituraVacia()
  exigirALaVista(c, terminoId)
  if (!puesto(c, 'versiculos', idVersiculo(terminoId, ref, otraForma))) escribirVersiculo(e, terminoId, ref, otraForma, false)
  quitarForma(e, crudo, c, terminoId, ref, !otraForma)
  return e
}

/** El término deja de estar en ese versículo, de ninguna forma. */
export const quitarVersiculo = (terminoId: Id, ref: Ref): Gesto => (crudo, c) => {
  const e = escrituraVacia()
  exigirALaVista(c, terminoId)
  for (const otraForma of [false, true]) quitarForma(e, crudo, c, terminoId, ref, otraForma)
  return e
}

/** También la que no se ve ahora: si no, saldría al restaurar el término. */
function quitarForma(e: Escritura, crudo: Crudo, c: Calculo, terminoId: Id, ref: Ref, otraForma: boolean): void {
  if (guardaPuesto(crudo, c, 'versiculos', idVersiculo(terminoId, ref, otraForma))) escribirVersiculo(e, terminoId, ref, otraForma, true)
}

const ES_EL_MISMO = 'Es el mismo término: elige otro.'

/** Une dos términos, y con ellos sus familias enteras. */
export const unirFamilia = (a: Id, b: Id): Gesto => (_crudo, c) => {
  const e = escrituraVacia()
  if (a === b) throw new ErrorOperacion(ES_EL_MISMO)
  // Tienen que ser suyos: uno que solo se ve en parte no sale en su familia, y no se vería ningún cambio.
  for (const t of [a, b]) exigirSuya(c, 'terminos', t)
  if (!puesto(c, 'familias', idFamilia(a, b))) escribirLazo(e, a, b, false)
  return e
}

/** Quita sus lazos y une a sus vecinos en cadena: los demás siguen siendo una familia. */
export const sacarDeFamilia = (terminoId: Id): Gesto => (_crudo, c) => {
  const e = escrituraVacia()
  exigirSuya(c, 'terminos', terminoId)
  const suyos = [...c.visto.familias.values()].filter((f) => f.borradoEn === null && (f.a === terminoId || f.b === terminoId))
  for (const { a, b } of suyos) escribirLazo(e, a, b, true)
  const vecinos = suyos.map(({ a, b }) => (a === terminoId ? b : a)).sort()
  for (const [i, vecino] of vecinos.entries()) {
    const siguiente = vecinos[i + 1]
    if (siguiente !== undefined && !puesto(c, 'familias', idFamilia(vecino, siguiente))) escribirLazo(e, vecino, siguiente, false)
  }
  return e
}

export const ponerExpresion = (expresionId: Id, palabraId: Id): Gesto => (_crudo, c) => {
  const e = escrituraVacia()
  if (expresionId === palabraId) throw new ErrorOperacion(ES_EL_MISMO)
  for (const t of [expresionId, palabraId]) exigirALaVista(c, t)
  if (!puesto(c, 'expresiones', idExpresion(expresionId, palabraId))) escribirExpresion(e, expresionId, palabraId, false)
  return e
}

export const quitarExpresion = (expresionId: Id, palabraId: Id): Gesto => (_crudo, c) => {
  const e = escrituraVacia()
  if (puesto(c, 'expresiones', idExpresion(expresionId, palabraId))) escribirExpresion(e, expresionId, palabraId, true)
  return e
}

const marcarCapitulo = (libro: IdLibro, capitulo: number, terminado: boolean): Gesto => (_crudo, c) => {
  const e = escrituraVacia()
  const id = idCapitulo(libro, capitulo)
  if (puesto(c, 'capitulos', id) !== terminado) e.apuntes.set(claveDeApunte('capitulos', id), { libro, capitulo, quitado: !terminado })
  return e
}
export const terminarCapitulo = (libro: IdLibro, capitulo: number): Gesto => marcarCapitulo(libro, capitulo, true)
export const reabrirCapitulo = (libro: IdLibro, capitulo: number): Gesto => marcarCapitulo(libro, capitulo, false)

// ---------------------------------------------------------------------------
// Crear varios términos de una vez
// ---------------------------------------------------------------------------

export interface PlanTerminos {
  /** El versículo en el que están; null si se crean sin ninguno. */
  ref: Ref | null
  terminos: readonly { nombre: string; existente: Id | null; otraForma: boolean }[]
  /** Los que son de la misma familia, y las palabras de cada expresión. Son posiciones en `terminos`. */
  familias: readonly (readonly [number, number])[]
  expresiones: readonly { expresion: number; palabra: number }[]
}

/**
 * Crea los que faltan, les pone el versículo y los une, todo de una vez. Solo añade: lo que ya está puesto se queda como está,
 * y hacerlo dos veces no cambia nada la segunda. Uno que está en la papelera, o que se ve por necesidad, se restaura.
 *
 * Dos con el mismo nombre son el mismo término, estén los dos en el plan o uno de ellos ya a la vista: así tampoco se repite
 * nada si otra pestaña los acaba de crear.
 */
export const crearTerminos = (plan: PlanTerminos): Gesto => (crudo, c, nuevoId) => {
  const e = escrituraVacia()
  const elegidos = new Set(plan.terminos.map((t) => t.existente))
  const porNombre = new Map<string, Id>()
  // Si ya hay dos con el mismo nombre, el primero por su identificador: da igual en qué orden estén guardados.
  const alReves = [...c.visto.terminos.values()].filter((t) => t.borradoEn === null || elegidos.has(t.id)).sort((x, y) => porTexto(y.id, x.id))
  for (const t of alReves) porNombre.set(claveDeTermino(t.nombre), t.id)

  const crear = (escrito: string): Id => {
    const nombre = limpiarTermino(escrito)
    if (!nombre) throw new ErrorOperacion('Escribe el término.')
    const yaEsta = porNombre.get(claveDeTermino(nombre))
    if (yaEsta !== undefined) return yaEsta
    const id = nuevoId()
    porNombre.set(claveDeTermino(nombre), id)
    e.contenido.set(claveDeFicha('terminos', id), { nombre, variantes: [] })
    e.existencia.set(claveDeFicha('terminos', id), { borrada: false })
    return id
  }
  const ids = plan.terminos.map(({ nombre, existente }) => {
    if (existente !== null && !c.visto.terminos.has(existente)) exigirElegido(undefined)
    const id = existente ?? crear(nombre)
    if (['papelera', 'en uso'].includes(situacionDe(c, 'terminos', id))) dejarViva(e, crudo, c, 'terminos', id)
    return id
  })
  const enSuSitio = (posicion: number): Id => {
    const id = ids[posicion]
    if (id === undefined) throw new Error(`En el plan no hay ningún término en la posición ${posicion}.`)
    return id
  }
  // Los que están en la papelera se restauran: lo que tenían guardado también cuenta.
  const yaEsta = (tabla: Suelto, id: string) => guardaPuesto(crudo, c, tabla, id)

  const { ref } = plan
  if (ref) {
    for (const id of new Set(ids)) {
      const otraForma = plan.terminos.every((t, i) => ids[i] !== id || t.otraForma)
      if (yaEsta('versiculos', idVersiculo(id, ref, false))) continue // si ya consta tal cual, no pasa a constar en otra forma
      if (!yaEsta('versiculos', idVersiculo(id, ref, otraForma))) escribirVersiculo(e, id, ref, otraForma, false)
      quitarForma(e, crudo, c, id, ref, !otraForma)
    }
  }
  for (const [x, y] of plan.familias) {
    const [a, b] = [enSuSitio(x), enSuSitio(y)]
    if (a !== b && !yaEsta('familias', idFamilia(a, b))) escribirLazo(e, a, b, false)
  }
  for (const { expresion, palabra } of plan.expresiones) {
    const [a, b] = [enSuSitio(expresion), enSuSitio(palabra)]
    if (a !== b && !yaEsta('expresiones', idExpresion(a, b))) escribirExpresion(e, a, b, false)
  }
  return e
}
