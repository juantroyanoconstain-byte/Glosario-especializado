/**
 * Lo que se dice al dueño de una unión, antes de hacerla y al terminar: qué recibe la que queda y qué pasa a verse distinto. Sale
 * de comparar lo que se ve antes y después, no de lo que la unión cree haber hecho. Y cuál se propone conservar.
 */
import { fechaLarga } from '../../dominio/fechas'
import type { Fecha, Id } from '../../dominio/tipos'
import { crearConsultas } from './consultas'
import { iguales } from './crudo'
import { definicionesSinUrl, deLaOtra, enLaPapelera, motivoParaNoConservarObra, plural, type Recuento, type TablaUnible } from './unir'
import type { Calculo, Crudo, Definicion, Obra } from './tipos'

export interface InformeUnion {
  /** Las que se ven y pasan a la que queda. Las de la papelera también pasan, pero no se cuentan. */
  definiciones: number
  obras: number
  ediciones: number
  /** Cuántos van a la papelera. */
  aPapelera: number
  /** Los datos que la que queda no tenía y recibe: «fecha», «URL»… */
  completados: string[]
  /** Los tipos que recibe un autor. */
  tipos: string[]
  /** Lo que pasa a verse distinto, y lo que no se hace y por qué. */
  avisos: string[]
}

/** Lo guardado y lo que se ve, en un momento: antes de unir, o al acabar de ensayarlo. */
export interface Foto {
  crudo: Crudo
  calculo: Calculo
}

export function informeDeUnion(tabla: TablaUnible, queda: Id, otros: readonly Id[], antes: Foto, despues: Foto): InformeUnion {
  const demas = [...new Set(otros)].filter((id) => id !== queda)
  const informe: InformeUnion = { definiciones: 0, obras: 0, ediciones: 0, aPapelera: demas.length, completados: [], tipos: [], avisos: [] }
  const { visto } = antes.calculo
  const nuevo = despues.calculo.visto
  const esDeOtro = (id: Id | null) => id !== null && demas.includes(id)

  if (tabla === 'terminos') {
    const enElQueQueda = (c: Calculo) => crearConsultas(c).enlacesDeTermino(queda).length
    informe.definiciones = enElQueQueda(despues.calculo) - enElQueQueda(antes.calculo)
  }

  if (tabla === 'autores') {
    informe.obras = [...visto.obras.values()].filter((o) => o.borradoEn === null && (esDeOtro(o.autorId) || esDeOtro(o.promulgadoPorId))).length
    const [a, b] = [visto.autores.get(queda), nuevo.autores.get(queda)]
    if (a && b) {
      informe.tipos = b.tipos.filter((t) => !a.tipos.includes(t))
      if (a.notaFechas !== b.notaFechas) informe.completados = ['fechas']
    }
  }

  if (tabla === 'obras') {
    informe.definiciones = [...visto.definiciones.values()].filter((d) => d.borradoEn === null && esDeOtro(d.obraId)).length
    informe.ediciones = [...visto.ediciones.values()].filter((e) => e.borradoEn === null && esDeOtro(e.obraId)).length
    const [a, b] = [visto.obras.get(queda), nuevo.obras.get(queda)]
    if (a && b) informe.completados = loQueRecibe(a, b)
    informe.avisos = [...porQueNoRecibeLaUrl(queda, demas, antes, despues), ...loQueSeVeDistinto(demas, antes.calculo, despues.calculo)]
  }
  return informe
}

function loQueRecibe(a: Obra, b: Obra): string[] {
  const recibe: string[] = []
  if (a.tipoDocumento !== b.tipoDocumento) recibe.push('tipo de documento')
  // Una fecha llega con su nota: solo se nombra la nota si llega sola.
  if (!iguales(a.fecha, b.fecha)) recibe.push('fecha')
  else if (a.notaFecha !== b.notaFecha) recibe.push('nota sobre la fecha')
  if (a.idiomaOriginal !== b.idiomaOriginal) recibe.push('idioma original')
  if (a.url !== b.url) recibe.push('enlace')
  if (a.promulgadoPorId !== b.promulgadoPorId) recibe.push('promulgado por')
  return recibe
}

function porQueNoRecibeLaUrl(queda: Id, demas: readonly Id[], antes: Foto, despues: Foto): string[] {
  const urlDe = ({ calculo }: Foto, id: Id) => calculo.visto.obras.get(id)?.url
  if (urlDe(despues, queda) || !demas.some((id) => urlDe(antes, id))) return []
  const sinUrl = definicionesSinUrl(antes.crudo, antes.calculo, [queda, ...demas])
  const una = sinUrl.total === 1
  return [
    `No recibe el enlace ${deLaOtra(demas.length)}: ${plural(sinUrl.total, 'definición no tiene', 'definiciones no tienen')} enlace${enLaPapelera(sinUrl)} ` +
      `y parecería que ${una ? 'se consultó' : 'se consultaron'} en él. Las definiciones que usaban ese enlace lo conservan.`,
  ]
}

// ---------------------------------------------------------------------------
// Lo que pasa a verse distinto en la fuente de las definiciones que llegan
// ---------------------------------------------------------------------------

/** Cómo se nombra cada dato de la obra que enseña una fuente. Se dicen en este orden. */
const EN_LA_FUENTE = {
  tipoDocumento: 'el tipo de documento',
  promulgadoPor: 'como «Promulgado por» a',
  fechaPropia: '',
  notaFecha: 'la nota de la fecha',
  idiomaOriginal: 'el idioma original',
}
type DatoDeFuente = keyof typeof EN_LA_FUENTE

interface CambioDeFuente {
  dato: DatoDeFuente
  antes: string
  despues: string
}

interface Fuente {
  tipoDocumento: string
  promulgadoPor: string
  /** La fecha que se ve. Si no es la propia de la cita, es la de la obra, y se ve con su nota. */
  fecha: Fecha | null
  propia: boolean
  nota: string
  idiomaOriginal: string
}

function fuenteDe({ visto }: Calculo, d: Definicion): Fuente {
  const obra = visto.obras.get(d.obraId ?? '')
  const promulgador = visto.autores.get(obra?.promulgadoPorId ?? '')
  return {
    tipoDocumento: obra?.tipoDocumento.trim() ?? '',
    promulgadoPor: promulgador?.nombre ?? '',
    fecha: d.fecha ?? obra?.fecha ?? null,
    propia: d.fecha !== null,
    nota: d.fecha ? '' : (obra?.notaFecha.trim() ?? ''),
    idiomaOriginal: obra?.idiomaOriginal.trim() ?? '',
  }
}

/** Solo lo que se ve distinto o deja de verse. Lo que antes no se veía y ahora sí, no: lo añade la que queda. */
function loQueCambia(antes: Fuente, despues: Fuente): CambioDeFuente[] {
  const cambios: CambioDeFuente[] = []
  const mirar = (dato: DatoDeFuente, a: string, b: string) => {
    if (a && a !== b) cambios.push({ dato, antes: a, despues: b })
  }
  mirar('tipoDocumento', antes.tipoDocumento, despues.tipoDocumento)
  mirar('promulgadoPor', antes.promulgadoPor, despues.promulgadoPor)
  // Si conserva como suya la fecha que tomaba de su obra, se ve igual, pero como propia de la cita y sin la nota.
  if (!antes.propia && despues.propia) cambios.push({ dato: 'fechaPropia', antes: antes.nota, despues: fechaLarga(despues.fecha) })
  else mirar('notaFecha', antes.nota, despues.nota)
  mirar('idiomaOriginal', antes.idiomaOriginal, despues.idiomaOriginal)
  return cambios
}

/** «2 definiciones de la otra obra (1 está en la papelera) pasan a mostrar el tipo de documento «Carta» en vez de «Decreto».» */
function loQueSeVeDistinto(demas: readonly Id[], antes: Calculo, despues: Calculo): string[] {
  const grupos = new Map<string, CambioDeFuente & Recuento>()
  for (const d of antes.visto.definiciones.values()) {
    const ahora = despues.visto.definiciones.get(d.id)
    if (!ahora || d.obraId === null || !demas.includes(d.obraId)) continue
    for (const cambio of loQueCambia(fuenteDe(antes, d), fuenteDe(despues, ahora))) {
      const cual = JSON.stringify(cambio)
      const grupo = grupos.get(cual) ?? { ...cambio, total: 0, enPapelera: 0 }
      grupos.set(cual, { ...grupo, total: grupo.total + 1, enPapelera: grupo.enPapelera + (d.borradoEn === null ? 0 : 1) })
    }
  }
  const orden = Object.keys(EN_LA_FUENTE)
  return [...grupos.values()].sort((x, y) => orden.indexOf(x.dato) - orden.indexOf(y.dato)).map((g) => fraseDe(g, demas.length))
}

function fraseDe(g: CambioDeFuente & Recuento, otras: number): string {
  const una = g.total === 1
  const quienes = `${plural(g.total, 'definición', 'definiciones')} ${deLaOtra(otras)}${enLaPapelera(g)}`
  const pasan = `${quienes} ${una ? 'pasa' : 'pasan'} a mostrar`
  if (g.dato === 'fechaPropia') return `${pasan} su fecha (${g.despues}) como propia de la cita${g.antes && `, sin la nota «${g.antes}»`}.`
  const que = EN_LA_FUENTE[g.dato]
  return g.despues ? `${pasan} ${que} «${g.despues}» en vez de «${g.antes}».` : `${quienes} ${una ? 'deja' : 'dejan'} de mostrar ${que} «${g.antes}».`
}

// ---------------------------------------------------------------------------
// Cuál se propone conservar
// ---------------------------------------------------------------------------

/**
 * De las que se pueden conservar, la que tiene más definiciones documentadas; si empatan, la que tiene más datos; después, la que
 * más se usa; y si no, la más antigua.
 */
export function propuestaConservar(crudo: Crudo, c: Calculo, tabla: TablaUnible, ids: readonly Id[], documentada: (d: Definicion) => boolean): Id {
  const { visto } = c
  const { enlacesDeTermino } = crearConsultas(c)
  const vivas = <F extends { borradoEn: number | null }>(fichas: ReadonlyMap<Id, F>) => [...fichas.values()].filter((f) => f.borradoEn === null)

  const obrasDe = (autor: Id) => vivas(visto.obras).filter((o) => o.autorId === autor || o.promulgadoPorId === autor)
  const definicionesDe = (id: Id): Definicion[] => {
    if (tabla === 'terminos') return enlacesDeTermino(id).flatMap((l) => visto.definiciones.get(l.definicionId) ?? [])
    const obras = new Set<Id | null>(tabla === 'obras' ? [id] : obrasDe(id).map((o) => o.id))
    return vivas(visto.definiciones).filter((d) => obras.has(d.obraId))
  }
  const puntos = (id: Id): number[] => {
    const sePuede = tabla !== 'obras' || motivoParaNoConservarObra(crudo, c, id, ids) === null
    const definiciones = definicionesDe(id)
    const uso = tabla === 'autores' ? obrasDe(id).length : definiciones.length
    return [Number(sePuede), definiciones.filter(documentada).length, datosDe(c, tabla, id), uso, -(visto[tabla].get(id)?.creadoEn ?? 0)]
  }
  const mejorQue = (a: readonly number[], b: readonly number[]): boolean => {
    const i = a.findIndex((n, k) => n !== b[k])
    return i >= 0 && (a[i] ?? 0) > (b[i] ?? 0)
  }
  const [primera, ...demas] = ids.map((id) => ({ id, puntos: puntos(id) }))
  if (!primera) throw new Error('No hay ninguna que proponer.')
  return demas.reduce((mejor, otra) => (mejorQue(otra.puntos, mejor.puntos) ? otra : mejor), primera).id
}

/** Cuántos datos de los que no son obligatorios tiene escritos. */
function datosDe({ visto }: Calculo, tabla: TablaUnible, id: Id): number {
  if (tabla === 'terminos') return visto.terminos.get(id)?.variantes.length ?? 0
  if (tabla === 'autores') {
    const a = visto.autores.get(id)
    return a ? a.tipos.length + (a.notaFechas.trim() ? 1 : 0) : 0
  }
  const o = visto.obras.get(id)
  return o ? [o.tipoDocumento.trim(), o.fecha, o.notaFecha.trim(), o.idiomaOriginal.trim(), o.url, o.promulgadoPorId].filter(Boolean).length : 0
}
