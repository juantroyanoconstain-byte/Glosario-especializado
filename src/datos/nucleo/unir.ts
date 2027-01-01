/**
 * «Unir» lo que está repetido: queda uno, y los otros van a la papelera, desde donde se pueden restaurar.
 *
 * - Términos: no se copia nada. Las definiciones, los versículos, la familia y las expresiones de los otros se ven en el que
 *   queda (vista-uniones.ts), y al restaurar a uno, lo recupera. El que queda suma sus nombres y sus variantes.
 * - Autores: las obras de los otros pasan al que queda, que suma sus tipos y, si no tiene fechas, recibe las suyas.
 * - Obras: las definiciones y las ediciones de las otras pasan a la que queda, que recibe los datos que le falten. Ninguna
 *   definición cambia la URL ni la fecha que muestra: si las tomaba de su obra y las de la que queda son otras, las conserva
 *   como suyas. Y una que no muestra ninguna URL (citada de un libro impreso, o aún sin fuente) no puede pasar a mostrar la
 *   de la obra, como si se hubiera consultado allí: por eso la que queda no recibe URL si hay alguna así, y no se puede
 *   conservar una con URL si a ella llegarían.
 *
 * Al unir autores u obras se reescribe todo lo que los usaba, también lo que está en la papelera o vaciado: si volviera con la
 * referencia de antes, sacaría de la papelera al que ya se unió. Lo que cambia se cuenta en informe-union.ts.
 */
import { clave } from '../../dominio/normalizar'
import type { Id } from '../../dominio/tipos'
import { ErrorOperacion } from '../error-operacion'
import { nombreDe, QUE } from './avisos'
import { claveDeFicha, idEnlace, iguales, porTexto } from './crudo'
import { grupoDe, grupoDePreferida, preferidasDe, situacionDe } from './efecto'
import { comoSeVeria, escribirLaMarca, escrituraVacia, estaMarcada, marcadasDe, type Campos, type Escritura, type Gesto, type Marcada } from './escritura'
import type { Calculo, Crudo, Definicion, Obra, Registro } from './tipos'
import { agrupar } from './vista-comun'

export type TablaUnible = 'terminos' | 'autores' | 'obras'

const UNO: Record<TablaUnible, string> = { terminos: 'Un término', autores: 'Un autor', obras: 'Un documento' }

interface Grupo<F> {
  queda: F
  otros: F[]
}

/**
 * El que queda y los demás, una vez cada uno. Todos tienen que estar vivos, y no solo a la vista porque algo los necesita: de ese
 * se dice cuál es, porque el dueño lo ve en su glosario como a los demás y no sabría por qué no se deja unir.
 */
function exigirGrupo<F extends Registro>(c: Calculo, tabla: TablaUnible, fichas: ReadonlyMap<Id, F>, queda: Id, otros: readonly Id[]): Grupo<F> {
  const [uno, { que, o }] = [UNO[tabla], QUE[tabla]]
  const [suya, ...demas] = [...new Set([queda, ...otros])].map((id) => {
    const ficha = fichas.get(id)
    if (!ficha) throw new ErrorOperacion(`${uno} de este grupo ya no existe: quizá se borró en otra pestaña.`)
    const situacion = situacionDe(c, tabla, id)
    if (situacion === 'en uso') {
      throw new ErrorOperacion(`${que} «${nombreDe(c.visto, tabla, id)}» está en la papelera, y se ve porque algo l${o} usa. Restáural${o} antes de unirl${o}.`)
    }
    if (situacion !== 'viva') throw new ErrorOperacion(`${uno} de este grupo está en la papelera: restáural${o} o vuelve a mirar los duplicados.`)
    return ficha
  })
  if (!suya || demas.length === 0) throw new ErrorOperacion('Para unir hacen falta al menos dos.')
  return { queda: suya, otros: demas }
}

/** El que queda, vivo; los otros, a la papelera. */
function dejarUno(e: Escritura, tabla: TablaUnible, { queda, otros }: Grupo<Registro>): void {
  e.existencia.set(claveDeFicha(tabla, queda.id), { borrada: false })
  for (const { id } of otros) {
    e.existencia.set(claveDeFicha(tabla, id), tabla === 'terminos' ? { borrada: true, unidoA: queda.id } : { borrada: true })
  }
}

/** Una lista con los que le faltan de otra. Los que solo se distinguen en tildes o mayúsculas son el mismo. */
function sumar(suyos: readonly string[], otros: readonly string[], menos = ''): string[] {
  const suma = [...suyos]
  const dichos = new Set([menos, ...suyos].map(clave))
  for (const x of otros) {
    if (dichos.has(clave(x))) continue
    dichos.add(clave(x))
    suma.push(x)
  }
  return suma
}

// ---------------------------------------------------------------------------
// Términos
// ---------------------------------------------------------------------------

export const unirTerminos = (queda: Id, otros: readonly Id[]): Gesto => (crudo, c) => {
  const grupo = exigirGrupo(c, 'terminos', c.visto.terminos, queda, otros)
  const { nombre, variantes } = grupo.queda
  const suma = sumar(variantes, grupo.otros.flatMap((t) => [t.nombre, ...t.variantes]), nombre)
  const e = escrituraVacia()
  if (suma.length > variantes.length) e.contenido.set(claveDeFicha('terminos', queda), { variantes: suma })
  dejarUno(e, 'terminos', grupo)
  conservarPreferidas(e, crudo, c, [queda, ...grupo.otros.map((t) => t.id)])
  return e
}

/**
 * Unir no cambia ninguna preferida del que queda (el primero), y donde no tenía trae la de los otros, por orden. Si no se ve ninguna,
 * vale la que esté marcada en la papelera: al restaurarla seguirá siéndolo.
 *
 * Las demás pierden la marca, se vean o no: en lo guardado no hay dos marcadas en un término y una acepción. Menos las que la vista ya
 * tenía apagadas detrás de la que vale: las marcó otro aparato, y elige el dueño, que sigue viendo el aviso.
 *
 * Y como una misma definición podía estar en dos de los términos, y al juntarse vale lo último que se decidió en cualquiera, se mira
 * cómo quedaría: si no se viera la que tiene que verse, se vuelve a marcar; y si se viera una que no se veía marcada, se le quita la
 * marca, o saldría una preferida donde no había ninguna.
 */
function conservarPreferidas(e: Escritura, crudo: Crudo, c: Calculo, terminos: readonly Id[]): void {
  const queda = terminos[0] ?? ''
  const { apagadas } = c.derivado
  const id = (m: Marcada) => idEnlace(m.definicionId, m.terminoId)
  const seVe = (m: Marcada) => grupoDePreferida(c, id(m)) !== null
  const suOrden = (m: Marcada) => terminos.indexOf(m.terminoId)

  const marcadas = marcadasDe(crudo, c).filter((m) => terminos.includes(m.terminoId))
  const antesLasQue = (cumplen: (m: Marcada) => boolean) => (x: Marcada, y: Marcada) => Number(cumplen(y)) - Number(cumplen(x))
  const [seVen, constan] = [antesLasQue(seVe), antesLasQue((m) => estaMarcada(c, m))]
  marcadas.sort((x, y) => seVen(x, y) || constan(x, y) || suOrden(x) - suOrden(y) || porTexto(x.definicionId, y.definicionId))
  const lasQueValen = [...agrupar(marcadas, (m) => m.acepcion).values()].flatMap(([vale, ...demas]) => {
    if (!vale) return []
    for (const m of demas) {
      if (m.definicionId !== vale.definicionId && apagadas.get(id(m)) !== id(vale)) escribirLaMarca(e, m.enlaces, false)
    }
    return vale
  })

  const unidas = preferidasDe(comoSeVeria(crudo, e))
  for (const m of lasQueValen) {
    const seVera = unidas.get(grupoDe(queda, m.acepcion))?.definicionId === m.definicionId
    if (seVe(m) && !seVera) escribirLaMarca(e, m.enlaces, true)
    if (seVera && !estaMarcada(c, m)) escribirLaMarca(e, m.enlaces, false)
  }
}

// ---------------------------------------------------------------------------
// Autores
// ---------------------------------------------------------------------------

export const unirAutores = (queda: Id, otros: readonly Id[]): Gesto => (crudo, c) => {
  const grupo = exigirGrupo(c, 'autores', c.visto.autores, queda, otros)
  const e = escrituraVacia()
  const esOtro = new Set<Id | null>(grupo.otros.map((a) => a.id))
  for (const o of crudo.obras.values()) {
    const suya = esOtro.has(o.autorId)
    const promulgada = esOtro.has(o.promulgadoPorId)
    if (suya || promulgada) e.contenido.set(claveDeFicha('obras', o.id), { ...(suya && { autorId: queda }), ...(promulgada && { promulgadoPorId: queda }) })
  }

  const { tipos, notaFechas } = grupo.queda
  const suma = sumar(tipos, grupo.otros.flatMap((a) => a.tipos))
  const conFechas = notaFechas.trim() ? undefined : grupo.otros.find((a) => a.notaFechas.trim())
  if (suma.length > tipos.length || conFechas) {
    e.contenido.set(claveDeFicha('autores', queda), { tipos: suma, ...(conFechas && { notaFechas: conFechas.notaFechas }) })
  }
  dejarUno(e, 'autores', grupo)
  return e
}

// ---------------------------------------------------------------------------
// Obras
// ---------------------------------------------------------------------------

export const unirObras = (queda: Id, otras: readonly Id[]): Gesto => (crudo, c) => {
  const grupo = exigirGrupo(c, 'obras', c.visto.obras, queda, otras)
  const motivo = motivoParaNoConservarObra(crudo, c, queda, otras)
  if (motivo !== null) throw new ErrorOperacion(motivo)

  const e = escrituraVacia()
  const ids = [grupo.queda, ...grupo.otros].map((o) => o.id)
  const datos = loQueLeFalta(grupo.queda, grupo.otros, definicionesSinUrl(crudo, c, ids).total === 0)
  if (Object.keys(datos).length > 0) e.contenido.set(claveDeFicha('obras', queda), datos)
  const obra: Obra = { ...grupo.queda, ...datos }
  const absorbidas = new Map<Id | null, Obra>(grupo.otros.map((o) => [o.id, o]))

  for (const d of crudo.definiciones.values()) {
    const suya = absorbidas.get(d.obraId)
    const sinEdicion = pierdeSuEdicion(crudo, c, d, ids) && { edicionId: null }
    if (!suya && !sinEdicion) continue
    const url = suya && !d.url && !urlDeSuEdicion(crudo, c, d, ids) && suya.url !== obra.url ? suya.url : ''
    const fecha = suya && !d.fecha && !iguales(suya.fecha, obra.fecha) ? suya.fecha : null
    // La fuente es la misma, con otro identificador: nada de esto la cambia después de haberla cotejado.
    const cotejada = { contenidoEn: d.contenidoEn ?? d.actualizadoEn }
    e.contenido.set(claveDeFicha('definiciones', d.id), { obraId: queda, ...sinEdicion, ...(url && { url }), ...(fecha && { fecha }), ...cotejada })
  }
  for (const x of crudo.ediciones.values()) if (absorbidas.has(x.obraId)) e.contenido.set(claveDeFicha('ediciones', x.id), { obraId: queda })
  dejarUno(e, 'obras', grupo)
  return e
}

/** Los datos que la que queda tiene vacíos, de la primera de las otras que los tenga. */
function loQueLeFalta(o: Obra, otras: readonly Obra[], conUrl: boolean): Partial<Campos<'obras'>> {
  const datos: Partial<Campos<'obras'>> = {}
  const tipo = otras.find((x) => x.tipoDocumento.trim())
  if (!o.tipoDocumento.trim() && tipo) datos.tipoDocumento = tipo.tipoDocumento

  const conFecha = otras.find((x) => x.fecha)
  const conNota = otras.find((x) => x.notaFecha.trim() && iguales(x.fecha, o.fecha))
  if (!o.fecha && conFecha) {
    datos.fecha = conFecha.fecha
    // Con su nota, que dice de dónde sale la fecha; salvo que la que queda ya tenga una.
    if (!o.notaFecha.trim()) datos.notaFecha = conFecha.notaFecha
  } else if (o.fecha && !o.notaFecha.trim() && conNota) datos.notaFecha = conNota.notaFecha

  const idioma = otras.find((x) => x.idiomaOriginal.trim())
  if (!o.idiomaOriginal.trim() && idioma) datos.idiomaOriginal = idioma.idiomaOriginal
  const conSuUrl = otras.find((x) => x.url)
  if (!o.url && conSuUrl && conUrl) datos.url = conSuUrl.url
  const promulgada = otras.find((x) => x.promulgadoPorId !== null)
  if (o.promulgadoPorId === null && promulgada) datos.promulgadoPorId = promulgada.promulgadoPorId
  return datos
}

/**
 * Por qué no se puede conservar esa obra al unirla con las otras, o null si se puede: tiene URL, y a ella llegarían
 * definiciones que no muestran ninguna.
 */
export function motivoParaNoConservarObra(crudo: Crudo, c: Calculo, queda: Id, otras: readonly Id[]): string | null {
  const conUrl = (id: Id) => Boolean(c.visto.obras.get(id)?.url)
  if (!conUrl(queda)) return null
  const todas = [...new Set([queda, ...otras])]
  const sinUrl = definicionesSinUrl(crudo, c, todas) // las suyas no salen aquí: muestran la de ella
  if (sinUrl.total === 0) return null
  // Las obras repetidas se llaman igual: se nombran por lo que las distingue aquí, tener URL o no.
  const cuantasConUrl = todas.filter(conUrl).length
  const cuantasSinUrl = todas.length - cuantasConUrl
  const una = sinUrl.total === 1
  return (
    `No se puede conservar ${cuantasConUrl === 1 ? 'el que tiene enlace' : 'un documento con enlace'}: ` +
    `${plural(sinUrl.total, 'definición', 'definiciones')} ${deLaOtra(todas.length - 1)} ${una ? 'no tiene' : 'no tienen'} enlace${enLaPapelera(sinUrl)} ` +
    `y, al pasar a este, parecería que ${una ? 'se consultó' : 'se consultaron'} en su enlace. ` +
    `Elige conservar ${cuantasSinUrl === 1 ? 'el que no tiene enlace' : 'uno de los que no tienen enlace'}: las definiciones que usan un enlace lo conservarán.`
  )
}

export interface Recuento {
  total: number
  enPapelera: number
}

/** Cuántas definiciones de esas obras no tienen ninguna URL en su fuente, y cuántas están en la papelera. Las vaciadas no cuentan: el dueño no las puede encontrar. */
export function definicionesSinUrl(crudo: Crudo, c: Calculo, obras: readonly Id[]): Recuento {
  const n = { total: 0, enPapelera: 0 }
  for (const { id, borradoEn } of c.visto.definiciones.values()) {
    const d = crudo.definiciones.get(id)
    if (!d || d.obraId === null || !obras.includes(d.obraId)) continue
    if (d.url || urlDeSuEdicion(crudo, c, d, obras) || c.visto.obras.get(d.obraId)?.url) continue
    n.total++
    if (borradoEn !== null) n.enPapelera++
  }
  return n
}

/**
 * La URL de la edición de una definición, esté donde esté: al restaurar la definición, vuelve con ella. Tiene que ser de su
 * obra, o de una de las que se unen con ella: entonces pasan las dos a la misma.
 */
function urlDeSuEdicion(crudo: Crudo, c: Calculo, d: Definicion, seUnen: readonly Id[]): string {
  const edicion = d.edicionId === null ? undefined : crudo.ediciones.get(d.edicionId)
  if (!edicion || d.obraId === null || pierdeSuEdicion(crudo, c, d, seUnen)) return ''
  const esSuya = edicion.obraId === d.obraId || (seUnen.includes(edicion.obraId) && seUnen.includes(d.obraId))
  return esSuya ? edicion.url : ''
}

/**
 * ¿Se queda sin edición al unir esas obras? Sí, si la que tiene guardada se vació y es de otra de ellas. No la enseñaba, porque era de otra
 * obra; y al quedar las dos en la misma, lo vaciado volvería a verse «en uso», también con un solo aparato.
 */
function pierdeSuEdicion(crudo: Crudo, c: Calculo, d: Definicion, seUnen: readonly Id[]): boolean {
  const edicion = crudo.ediciones.get(d.edicionId ?? '')
  if (!edicion || edicion.obraId === d.obraId || c.visto.ediciones.has(edicion.id)) return false
  return [edicion.obraId, d.obraId].every((id) => seUnen.includes(id ?? ''))
}

export const plural = (n: number, uno: string, varios: string): string => `${n} ${n === 1 ? uno : varios}`

/** Los documentos repetidos se llaman igual: «del otro documento» o «de los otros documentos». */
export const deLaOtra = (otras: number): string => (otras === 1 ? 'del otro documento' : 'de los otros documentos')

/** « (1 está en la papelera)» o nada: así se entiende un recuento que no se ve en la lista. */
export const enLaPapelera = ({ enPapelera }: Recuento): string =>
  enPapelera === 0 ? '' : ` (${plural(enPapelera, 'está', 'están')} en la papelera)`
