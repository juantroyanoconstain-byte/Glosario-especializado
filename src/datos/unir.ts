/**
 * «Unir» posibles duplicados: queda uno, recibe lo que colgaba de los otros y los otros van a la papelera
 * (desde donde se pueden restaurar).
 */
import { fechaLarga } from '../dominio/fechas'
import { clave } from '../dominio/normalizar'
import type { Definicion, Fecha, Id, RegistroPorTabla } from '../dominio/tipos'
import { estaDocumentada, urlEfectiva } from '../dominio/validacion'
import { ErrorOperacion } from './error-operacion'
import { clonarEstado, fuentesDe, mapa, vivos, type Estado } from './estado'
import type { GrupoDuplicados } from './duplicados'
import { igual, limpiarAutor, limpiarTermino, mandarAPapelera } from './operaciones'
import type { Reloj } from './reloj'

export type TablaUnible = GrupoDuplicados['tabla']

export interface InformeUnion {
  /** Definiciones que pasaron al que se queda (al unir términos u obras). */
  definiciones: number
  /** Obras que pasaron al que se queda (al unir autores). */
  obras: number
  /** Ediciones que pasaron a la obra que se queda (al unir obras). */
  ediciones: number
  /** Cuántos fueron a la papelera. */
  aPapelera: number
  /** Datos que el que se queda no tenía y recibió de los otros (p. ej., «fecha», «URL»). */
  completados: string[]
  /** Tipos que el autor que se queda no tenía y recibió de los otros (al unir autores). */
  tipos: string[]
  /** Definiciones documentadas que dejarían de estarlo (no debería pasar nunca: si pasa, se avisa). */
  desdocumentadas: number
  /** Explicaciones de lo que no se hizo y por qué (p. ej., por qué no recibió la URL de la otra obra). */
  avisos: string[]
}

const QUE: Record<TablaUnible, { uno: string; el: string }> = {
  terminos: { uno: 'término', el: 'El término' },
  autores: { uno: 'autor', el: 'El autor' },
  obras: { uno: 'obra', el: 'La obra' },
}

type Obra = RegistroPorTabla['obras']
type Autor = RegistroPorTabla['autores']

/**
 * Rellena los datos vacíos de la obra que se queda con los de las otras (de la primera que los tenga). La URL
 * solo si `conUrl`: si no, alguna definición que hoy no muestra ninguna pasaría a mostrarla (ver `unir`).
 */
function completarObra(queda: Obra, otras: Obra[], conUrl: boolean): { obra: Obra; completados: string[] } {
  const o: Obra = { ...queda }
  const completados: string[] = []
  const tipo = otras.find((x) => x.tipoDocumento.trim())
  if (!o.tipoDocumento.trim() && tipo) {
    o.tipoDocumento = tipo.tipoDocumento
    completados.push('tipo de documento')
  }
  const conFecha = otras.find((x) => x.fecha)
  if (!o.fecha && conFecha) {
    // La fecha llega con su nota (de dónde sale la datación), salvo que la que se queda ya tenga una nota.
    o.fecha = conFecha.fecha
    if (!o.notaFecha.trim()) o.notaFecha = conFecha.notaFecha
    completados.push('fecha')
  } else if (o.fecha && !o.notaFecha.trim()) {
    const nota = otras.find((x) => x.notaFecha.trim() && igual(x.fecha, o.fecha))
    if (nota) {
      o.notaFecha = nota.notaFecha
      completados.push('nota sobre la fecha')
    }
  }
  const idioma = otras.find((x) => x.idiomaOriginal.trim())
  if (!o.idiomaOriginal.trim() && idioma) {
    o.idiomaOriginal = idioma.idiomaOriginal
    completados.push('idioma original')
  }
  const otraUrl = otras.find((x) => x.url)
  if (!o.url && otraUrl && conUrl) {
    o.url = otraUrl.url
    completados.push('URL')
  }
  const promulgada = otras.find((x) => x.promulgadoPorId)
  if (!o.promulgadoPorId && promulgada) {
    o.promulgadoPorId = promulgada.promulgadoPorId
    completados.push('promulgado por')
  }
  return { obra: o, completados }
}

/** Rellena las fechas (texto libre) del autor que se queda si no tiene. Los tipos se suman aparte. */
function completarAutor(queda: Autor, otros: Autor[]): { autor: Autor; completados: string[] } {
  const conFechas = otros.find((x) => x.notaFechas.trim())
  if (queda.notaFechas.trim() || !conFechas) return { autor: queda, completados: [] }
  return { autor: { ...queda, notaFechas: conFechas.notaFechas }, completados: ['fechas'] }
}

/**
 * - Términos: las definiciones de los otros pasan al que se queda (si ya tiene una «preferida» para la
 *   misma acepción, la que llega deja de serlo) y sus variantes se añaden a las suyas.
 * - Autores: las obras de los otros (como autor o «promulgado por») pasan al que se queda, sus tipos se
 *   añaden a los suyos (el informe dice cuáles, para no cambiarlos en silencio) y, si no tiene fechas, recibe
 *   las de otro.
 * - Obras: las definiciones y ediciones de las otras pasan a la que se queda, que recibe los datos que le
 *   falten (tipo de documento, fecha, URL…). Una definición que mostraba la URL o la fecha de su obra
 *   las conserva como suyas si las de la obra que queda son otras: así su fuente sigue siendo la misma.
 *   Los demás datos de la obra que se ven en su fuente (tipo de documento, «Promulgado por», idioma, nota de la
 *   fecha) pasan a ser los de la que queda: si alguno se ve distinto, o la fecha pasa a verse como propia de la
 *   cita, se dice en los avisos (nunca en silencio).
 *   Ninguna definición cambia la URL que muestra: una que no muestra ninguna (citada de una edición impresa,
 *   o aún sin fuente) pasaría a mostrar la de la obra como consultada. Por eso la obra que queda no recibe
 *   URL si alguna definición no tiene, y no se puede conservar una obra con URL si recibiría definiciones
 *   sin URL (ErrorOperacion: hay que conservar una sin URL).
 * También pasan las cosas de la papelera (para que, al restaurarlas, no vuelva el duplicado).
 * Nada más del que se queda cambia. No modifica `e`.
 */
export function unir(
  e: Estado,
  tabla: TablaUnible,
  conservarId: Id,
  otrosIds: Id[],
  reloj: Reloj,
): { nuevo: Estado; informe: InformeUnion } {
  const otros = [...new Set(otrosIds)].filter((id) => id !== conservarId)
  if (otros.length === 0) throw new ErrorOperacion('Para unir hacen falta al menos dos.')
  for (const id of [conservarId, ...otros]) {
    const r = mapa(e, tabla).get(id)
    if (!r) throw new ErrorOperacion(`Un ${QUE[tabla].uno} de este grupo ya no existe: quizá se borró en otra pestaña.`)
    if (r.borradoEn !== null) throw new ErrorOperacion(`Un ${QUE[tabla].uno} de este grupo está en la papelera: restáuralo o vuelve a mirar los duplicados.`)
  }
  const esOtro = new Set(otros)
  let nuevo = clonarEstado(e)
  const informe: InformeUnion = { definiciones: 0, obras: 0, ediciones: 0, aPapelera: 0, completados: [], tipos: [], desdocumentadas: 0, avisos: [] }

  if (tabla === 'terminos') {
    const conPreferida = new Set<string>()
    for (const d of vivos(nuevo, 'definiciones')) if (d.terminoId === conservarId && d.preferida) conPreferida.add(clave(d.acepcion))
    for (const d of [...nuevo.definiciones.values()]) {
      if (!esOtro.has(d.terminoId)) continue
      if (d.borradoEn !== null) {
        // En la papelera: al restaurarla, la app ya resuelve si choca con otra «preferida».
        nuevo.definiciones.set(d.id, { ...d, terminoId: conservarId, actualizadoEn: reloj(d.actualizadoEn + 1) })
        continue
      }
      const k = clave(d.acepcion)
      const preferida = d.preferida && !conPreferida.has(k)
      if (preferida) conPreferida.add(k)
      nuevo.definiciones.set(d.id, { ...d, terminoId: conservarId, preferida, actualizadoEn: reloj(d.actualizadoEn + 1) })
      informe.definiciones++
    }
    const t = nuevo.terminos.get(conservarId)!
    const extra = otros.flatMap((id) => {
      const o = nuevo.terminos.get(id)!
      return [o.nombre, ...o.variantes]
    })
    const variantes = limpiarTermino({ nombre: t.nombre, variantes: [...t.variantes, ...extra] }).variantes
    if (variantes.length !== t.variantes.length) nuevo.terminos.set(t.id, { ...t, variantes, actualizadoEn: reloj(t.actualizadoEn + 1) })
  }

  if (tabla === 'autores') {
    for (const o of [...nuevo.obras.values()]) {
      const autor = o.autorId !== null && esOtro.has(o.autorId)
      const promulgador = o.promulgadoPorId !== null && esOtro.has(o.promulgadoPorId)
      if (!autor && !promulgador) continue
      nuevo.obras.set(o.id, {
        ...o,
        autorId: autor ? conservarId : o.autorId,
        promulgadoPorId: promulgador ? conservarId : o.promulgadoPorId,
        actualizadoEn: reloj(o.actualizadoEn + 1),
      })
      if (o.borradoEn === null) informe.obras++
    }
    const a = nuevo.autores.get(conservarId)!
    const demas = otros.map((id) => nuevo.autores.get(id)!)
    const tipos = limpiarAutor({ ...a, tipos: [...a.tipos, ...demas.flatMap((x) => x.tipos)] }).tipos
    const suyos = new Set(a.tipos.map(clave))
    informe.tipos = tipos.filter((t) => !suyos.has(clave(t)))
    const { autor, completados } = completarAutor({ ...a, tipos }, demas)
    informe.completados = completados
    if (!igual(autor, a)) nuevo.autores.set(a.id, { ...autor, actualizadoEn: reloj(a.actualizadoEn + 1) })
  }

  if (tabla === 'obras') {
    const original = nuevo.obras.get(conservarId)!
    const motivo = motivoParaNoConservarObra(e, conservarId, otros)
    if (motivo) throw new ErrorOperacion(motivo)
    const sinUrl = definicionesSinUrl(e, [conservarId, ...otros])
    const otras = otros.map((id) => nuevo.obras.get(id)!)
    const { obra: queda, completados } = completarObra(original, otras, sinUrl.total === 0)
    informe.completados = completados
    if (!original.url && sinUrl.total > 0 && otras.some((x) => x.url))
      informe.avisos.push(
        `No recibe la URL ${deLaOtra(otras.length)}: ${plural(sinUrl.total, 'definición no tiene', 'definiciones no tienen')} URL${enLaPapelera(sinUrl)} y parecería que ${sinUrl.total === 1 ? 'se consultó' : 'se consultaron'} en ella. Las definiciones que usaban esa URL la conservan.`,
      )
    if (!igual(queda, original)) nuevo.obras.set(queda.id, { ...queda, actualizadoEn: reloj(original.actualizadoEn + 1) })
    const cambios = new CambiosDeFuente()
    for (const d of [...nuevo.definiciones.values()]) {
      if (d.obraId === null || !esOtro.has(d.obraId)) continue
      const de = e.obras.get(d.obraId)!
      const movida = { ...d, obraId: conservarId, actualizadoEn: reloj(d.actualizadoEn + 1) }
      // Que siga mostrando la misma fuente: la URL y la fecha que tomaba de su obra pasan a ser suyas si cambian.
      if (!d.url && !urlDeSuEdicion(d, e) && de.url && de.url !== queda.url) movida.url = de.url
      if (!d.fecha && de.fecha && !igual(de.fecha, queda.fecha)) movida.fecha = de.fecha
      nuevo.definiciones.set(d.id, movida)
      if (d.borradoEn === null) informe.definiciones++
      // Los demás datos de la obra que se ven en su fuente pasan a ser los de la que se queda: se dice cuáles cambian.
      cambios.anotar(fuenteVista(d, de, e), fuenteVista(movida, queda, e), d.borradoEn !== null)
    }
    informe.avisos.push(...cambios.textos(otras.length))
    for (const x of [...nuevo.ediciones.values()]) {
      if (!esOtro.has(x.obraId)) continue
      nuevo.ediciones.set(x.id, { ...x, obraId: conservarId, actualizadoEn: reloj(x.actualizadoEn + 1) })
      if (x.borradoEn === null) informe.ediciones++
    }
  }

  // Ya no cuelga nada de los otros: van a la papelera solos (sin arrastrar nada).
  for (const id of otros) {
    nuevo = mandarAPapelera(nuevo, tabla, id, reloj).nuevo
    informe.aPapelera++
  }

  // Red de seguridad: ninguna definición documentada debería dejar de estarlo (y si pasa, se dice).
  const antes = fuentesDe(e)
  const despues = fuentesDe(nuevo)
  for (const d of vivos(e, 'definiciones')) {
    const ahora = nuevo.definiciones.get(d.id)
    if (estaDocumentada(d, antes) && (!ahora || !estaDocumentada(ahora, despues))) informe.desdocumentadas++
  }
  // Y ninguna (tampoco en la papelera) cambia la URL de su fuente, con el mismo criterio con el que se propone cuál
  // conservar y se mueven (y, si está viva, tampoco la que muestra ahora): no debería pasar nunca; si pasa, no se une.
  // (Ajustes ya antepone «No se unió nada.».)
  for (const d of e.definiciones.values()) {
    const ahora = nuevo.definiciones.get(d.id)
    if (!ahora) continue
    const otraFuente = urlDeLaFuente(ahora, nuevo) !== urlDeLaFuente(d, e)
    const otraALaVista = d.borradoEn === null && urlEfectiva(ahora, despues) !== urlEfectiva(d, antes)
    if (otraFuente || otraALaVista)
      throw new ErrorOperacion('Alguna definición habría pasado a mostrar otra URL como fuente. Prueba a conservar otra de las obras.')
  }
  return { nuevo, informe }
}

/** «1 definición no tiene» / «3 definiciones no tienen». */
function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`
}

/** La URL de la edición de una definición, si es de su misma obra, aunque esté en la papelera (ver urlDeLaFuente). */
function urlDeSuEdicion(d: Definicion, e: Estado): string {
  const edicion = d.edicionId ? e.ediciones.get(d.edicionId) : undefined
  return edicion && edicion.obraId === d.obraId ? edicion.url : ''
}

/**
 * La URL de la fuente de una definición: la suya, la de su edición o la de su obra. La edición cuenta aunque esté en
 * la papelera: una definición de la papelera vuelve con su edición al restaurarla (y una viva nunca apunta a una
 * edición de la papelera: la app la restaura). Es el criterio con el que se une: se usa igual para proponer cuál
 * conservar, para mover las definiciones y para la comprobación final.
 */
function urlDeLaFuente(d: Definicion, e: Estado): string {
  return d.url || urlDeSuEdicion(d, e) || (d.obraId ? (e.obras.get(d.obraId)?.url ?? '') : '')
}

/** Cuántas definiciones (también de la papelera) de esas obras no tienen ninguna URL en su fuente, y cuántas de ellas están en la papelera. */
function definicionesSinUrl(e: Estado, obras: Id[]): { total: number; enPapelera: number } {
  const de = new Set(obras)
  const n = { total: 0, enPapelera: 0 }
  for (const d of e.definiciones.values()) {
    if (d.obraId === null || !de.has(d.obraId) || urlDeLaFuente(d, e)) continue
    n.total++
    if (d.borradoEn !== null) n.enPapelera++
  }
  return n
}

/** Los datos de su obra que muestra la fuente de una definición (en «Ver fuente completa» y en la cita completa). */
interface FuenteVista {
  tipoDocumento: string
  idiomaOriginal: string
  /** El nombre de quien la promulgó, si está vivo (si no, no se muestra). */
  promulgadoPor: string
  /** La fecha que se ve y si es la propia de la cita; si no lo es, se ve con la nota de la obra. */
  fecha: Fecha | null
  propia: boolean
  nota: string
}

function fuenteVista(d: Definicion, obra: Obra, e: Estado): FuenteVista {
  const promulgador = obra.promulgadoPorId ? e.autores.get(obra.promulgadoPorId) : undefined
  return {
    tipoDocumento: obra.tipoDocumento.trim(),
    idiomaOriginal: obra.idiomaOriginal.trim(),
    promulgadoPor: promulgador && promulgador.borradoEn === null ? promulgador.nombre : '',
    fecha: d.fecha ?? obra.fecha,
    propia: d.fecha !== null,
    nota: d.fecha ? '' : obra.notaFecha.trim(),
  }
}

type DatoDeFuente = 'tipoDocumento' | 'promulgadoPor' | 'fechaPropia' | 'notaFecha' | 'idiomaOriginal'

/**
 * Lo que pasan a mostrar distinto las fuentes de las definiciones que llegan a la obra que se queda, agrupado (cuántas
 * definiciones, y cuántas de ellas en la papelera, pasan de lo mismo a lo mismo). Solo cuenta lo que se ve distinto o
 * deja de verse; no, lo que antes no se veía y ahora sí (la obra que queda tiene ese dato y ellas no).
 */
class CambiosDeFuente {
  #grupos = new Map<string, { dato: DatoDeFuente; antes: string; despues: string; total: number; enPapelera: number }>()

  anotar(antes: FuenteVista, despues: FuenteVista, enPapelera: boolean): void {
    for (const dato of ['tipoDocumento', 'promulgadoPor', 'idiomaOriginal'] as const)
      if (antes[dato] && despues[dato] !== antes[dato]) this.#sumar(dato, antes[dato], despues[dato], enPapelera)
    // La fecha de la obra pasa a ser la propia de la cita: se ve igual, pero como suya y sin la nota de la obra.
    if (!antes.propia && despues.propia) this.#sumar('fechaPropia', antes.nota, fechaLarga(despues.fecha), enPapelera)
    else if (!antes.propia && !despues.propia && antes.nota && despues.nota !== antes.nota) this.#sumar('notaFecha', antes.nota, despues.nota, enPapelera)
  }

  #sumar(dato: DatoDeFuente, antes: string, despues: string, enPapelera: boolean): void {
    const k = JSON.stringify([dato, antes, despues])
    const g = this.#grupos.get(k) ?? { dato, antes, despues, total: 0, enPapelera: 0 }
    g.total++
    if (enPapelera) g.enPapelera++
    this.#grupos.set(k, g)
  }

  /** «2 definiciones de la otra obra (1 está en la papelera) pasan a mostrar el tipo de documento «Carta» en vez de «Decreto».» */
  textos(otras: number): string[] {
    const orden: DatoDeFuente[] = ['tipoDocumento', 'promulgadoPor', 'fechaPropia', 'notaFecha', 'idiomaOriginal']
    return [...this.#grupos.values()]
      .sort((a, b) => orden.indexOf(a.dato) - orden.indexOf(b.dato))
      .map((g) => {
        const uno = g.total === 1
        const quienes = `${plural(g.total, 'definición', 'definiciones')} ${deLaOtra(otras)}${enLaPapelera(g)}`
        const pasan = uno ? 'pasa a mostrar' : 'pasan a mostrar'
        const dejan = uno ? 'deja de mostrar' : 'dejan de mostrar'
        const cambio = (que: string) => (g.despues ? `${pasan} ${que} «${g.despues}» en vez de «${g.antes}»` : `${dejan} ${que} «${g.antes}»`)
        switch (g.dato) {
          case 'tipoDocumento':
            return `${quienes} ${cambio('el tipo de documento')}.`
          case 'promulgadoPor':
            return `${quienes} ${cambio('como «Promulgado por» a')}.`
          case 'idiomaOriginal':
            return `${quienes} ${cambio('el idioma original')}.`
          case 'notaFecha':
            return `${quienes} ${cambio('la nota de la fecha')}.`
          case 'fechaPropia':
            return `${quienes} ${pasan} su fecha (${g.despues}) como propia de la cita${g.antes ? `, sin la nota «${g.antes}»` : ''}.`
        }
      })
  }
}

/** «de la otra obra» o «de las otras obras». */
function deLaOtra(otras: number): string {
  return otras === 1 ? 'de la otra obra' : 'de las otras obras'
}

/** « (1 está en la papelera)», « (2 están en la papelera)» o nada: así se entiende un recuento que no se ve en la lista. */
function enLaPapelera(n: { enPapelera: number }): string {
  if (!n.enPapelera) return ''
  return ` (${n.enPapelera} ${n.enPapelera === 1 ? 'está' : 'están'} en la papelera)`
}

/**
 * Por qué no se puede conservar esa obra al unirla con las otras (o null si se puede): si tiene URL y alguna
 * definición de las otras no tiene ninguna en su fuente, al pasar a ella mostraría esa URL como consultada.
 */
export function motivoParaNoConservarObra(e: Estado, conservarId: Id, otrosIds: Id[]): string | null {
  const obra = e.obras.get(conservarId)
  if (!obra?.url) return null
  const otras = [...new Set(otrosIds)].filter((id) => id !== conservarId)
  const sinUrl = definicionesSinUrl(e, otras)
  if (sinUrl.total === 0) return null
  // Las obras de un grupo se llaman igual: se nombran por lo que las distingue aquí, tener URL o no.
  const conUrl = [conservarId, ...otras].filter((id) => e.obras.get(id)?.url).length
  const sinUrlObras = otras.length + 1 - conUrl
  const uno = sinUrl.total === 1
  return (
    `No se puede conservar ${conUrl === 1 ? 'la que tiene URL' : 'una obra con URL'}: ` +
    `${plural(sinUrl.total, 'definición', 'definiciones')} ${deLaOtra(otras.length)} ${uno ? 'no tiene' : 'no tienen'} URL${enLaPapelera(sinUrl)} ` +
    `y, al pasar a esta, parecería que ${uno ? 'se consultó' : 'se consultaron'} en su URL. ` +
    `Elige conservar ${sinUrlObras === 1 ? 'la que no tiene URL' : 'una de las que no tienen URL'}: las definiciones que usan una URL la conservarán.`
  )
}

/** Cuántos datos opcionales tiene rellenos (para proponer conservar el más completo). */
function rellenos(e: Estado, tabla: TablaUnible, id: Id): number {
  switch (tabla) {
    case 'terminos':
      return e.terminos.get(id)!.variantes.length
    case 'autores': {
      const a = e.autores.get(id)!
      return a.tipos.length + (a.notaFechas.trim() ? 1 : 0)
    }
    case 'obras': {
      const o = e.obras.get(id)!
      return [o.tipoDocumento.trim(), o.fecha, o.notaFecha.trim(), o.idiomaOriginal.trim(), o.url, o.promulgadoPorId].filter(Boolean).length
    }
  }
}

/**
 * El que se propone conservar en un grupo: uno que se pueda conservar (ver motivoParaNoConservarObra); de esos,
 * el que tiene más definiciones documentadas; si empatan, el que tiene más datos rellenos; después, el que más
 * cosas tiene; y si aún empatan, el más antiguo.
 */
export function propuestaConservar(e: Estado, grupo: GrupoDuplicados): Id {
  const f = fuentesDe(e)
  const definicionesDe = (id: Id) => {
    switch (grupo.tabla) {
      case 'terminos':
        return vivos(e, 'definiciones').filter((d) => d.terminoId === id)
      case 'obras':
        return vivos(e, 'definiciones').filter((d) => d.obraId === id)
      case 'autores': {
        const obras = new Set(obrasDe(e, id).map((o) => o.id))
        return vivos(e, 'definiciones').filter((d) => d.obraId !== null && obras.has(d.obraId))
      }
    }
  }
  const puntos = (id: Id): number[] => {
    const definiciones = definicionesDe(id)
    const uso = grupo.tabla === 'autores' ? obrasDe(e, id).length : definiciones.length
    const creado = mapa(e, grupo.tabla).get(id)!.creadoEn
    const sePuede = grupo.tabla !== 'obras' || motivoParaNoConservarObra(e, id, grupo.ids) === null ? 1 : 0
    return [sePuede, definiciones.filter((d) => estaDocumentada(d, f)).length, rellenos(e, grupo.tabla, id), uso, -creado]
  }
  const mejorQue = (a: number[], b: number[]): boolean => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! > b[i]!
    return false
  }
  let mejor = grupo.ids[0]!
  let suyos = puntos(mejor)
  for (const id of grupo.ids.slice(1)) {
    const p = puntos(id)
    if (mejorQue(p, suyos)) {
      mejor = id
      suyos = p
    }
  }
  return mejor
}

function obrasDe(e: Estado, autorId: Id) {
  return vivos(e, 'obras').filter((o) => o.autorId === autorId || o.promulgadoPorId === autorId)
}

export type RegistroUnible = RegistroPorTabla[TablaUnible]
