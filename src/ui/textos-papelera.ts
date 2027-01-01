/**
 * Lo que dice la papelera: de dónde salió cada cosa, qué vuelve al restaurarla y qué deja de verse al vaciar.
 *
 * Nada se cuenta aparte: los números y los nombres salen del ensayo (`repo.preparar`), que es exactamente lo que después se guarda.
 */
import { enumerar } from '../dominio/enumerar'
import { comparar } from '../dominio/normalizar'
import { TABLAS, type Id, type Tabla } from '../dominio/tipos'
import { nombreDe, QUE } from '../datos/nucleo/avisos'
import { claveDeFicha, partirClave } from '../datos/nucleo/crudo'
import type { CambioDeFicha, Situacion } from '../datos/nucleo/efecto'
import type { Calculo, ClaveDeFicha } from '../datos/nucleo/tipos'
import type { Plan } from '../datos/repositorio'
import type { Dicho } from './componentes/parrafos'
import { porNombre } from './por-nombre'
import { plural } from './texto'

/** Lo que haría algo, o lo que ya se ha hecho. */
export type Ensayado = Pick<Plan, 'antes' | 'despues' | 'efecto'>

/** Cuántos nombres se dicen antes de «y N más»: una lista larga no se lee. */
const SE_NOMBRAN = 5

const seVe = (s: Situacion): boolean => s === 'viva' || s === 'en uso'

/** «el término «lago»». */
const cual = (tabla: Tabla, nombre: string): string => `${QUE[tabla].que.toLowerCase()} «${nombre}»`

const LISTA = new Intl.ListFormat('es')
/** «el término «lago», el autor «Ana» y 3 más». */
const todas = (cosas: readonly string[]): string => LISTA.format(losPrimeros(cosas, ''))

function losPrimeros(cosas: readonly string[], y: string): string[] {
  const resto = cosas.length - SE_NOMBRAN
  return resto > 0 ? [...cosas.slice(0, SE_NOMBRAN), `${y}${resto} más`] : [...cosas]
}

const VARIAS: Record<Tabla, [una: string, varias: string]> = {
  terminos: ['término', 'términos'],
  autores: ['autor', 'autores'],
  obras: ['documento', 'documentos'],
  ediciones: ['edición', 'ediciones'],
  definiciones: ['definición', 'definiciones'],
}

/**
 * Qué más pasa al restaurar algo, para preguntarlo antes; nada, si solo vuelve ello. Vuelve lo que se fue con él, y también lo que hace
 * falta para verlo aunque siga en la papelera: el término de una definición, su documento… Y al revés: lo que solo se veía porque
 * hacía falta puede dejar de verse.
 */
export function loQueVuelve({ efecto }: Pick<Ensayado, 'efecto'>, id: Id): Dicho[] {
  const otras = porNombre(efecto.fichas.filter((f) => f.id !== id && seVe(f.antes) !== seVe(f.despues)))
  const vuelven = otras.filter((f) => f.despues === 'viva')
  const hacenFalta = otras.filter((f) => f.despues === 'en uso')
  const seVan = otras.filter((f) => !seVe(f.despues))
  const nombres = (fichas: readonly CambioDeFicha[]) => todas(fichas.map((f) => cual(f.tabla, f.nombre)))
  const una = (fichas: readonly CambioDeFicha[]) => fichas.length === 1

  const parrafos: Dicho[] = []
  for (const tabla of TABLAS) {
    const suyas = vuelven.filter((f) => f.tabla === tabla)
    if (suyas.length === 0) continue
    parrafos.push(`${una(suyas) ? 'Vuelve' : 'Vuelven'} también ${plural(suyas.length, ...VARIAS[tabla])}:`)
    parrafos.push(losPrimeros(suyas.map((f) => `«${f.nombre}»`), 'y '))
  }
  if (hacenFalta.length > 0) {
    const frase = una(hacenFalta) ? ['volverá', 'hace'] : ['volverán', 'hacen']
    parrafos.push(`También ${frase[0]} a verse ${nombres(hacenFalta)}, porque ${frase[1]} falta.`)
  }
  if (seVan.length > 0) {
    const frase = una(seVan) ? ['Dejará', 'veía', 'hacía'] : ['Dejarán', 'veían', 'hacían']
    parrafos.push(`${frase[0]} de verse ${nombres(seVan)}: solo se ${frase[1]} porque ${frase[2]} falta.`)
  }
  return parrafos
}

/** Un término que se había unido a otro recupera lo suyo al restaurarlo: se dice después, con el nombre de aquel en el que se veía. */
export function loQueRecupera({ antes, efecto }: Pick<Ensayado, 'antes' | 'efecto'>, terminoId: Id): string[] {
  const llegan = new Set(efecto.enlaces.filter((l) => l.aparece && l.terminoId === terminoId).map((l) => l.definicionId))
  const deCadaUno = new Map<Id, number>()
  for (const l of efecto.enlaces) {
    if (!l.aparece && llegan.has(l.definicionId)) deCadaUno.set(l.terminoId, (deCadaUno.get(l.terminoId) ?? 0) + 1)
  }
  return [...deCadaUno].map(
    ([otro, n]) => `Recupera ${plural(n, ...VARIAS.definiciones)} que se ${n === 1 ? 'veía' : 'veían'} en «${nombreDe(antes.calculo.visto, 'terminos', otro)}».`,
  )
}

const dejanDeVerse = ({ efecto }: Pick<Ensayado, 'efecto'>): number => efecto.fichas.filter((f) => f.despues === 'no se ve').length

/** Lo que se pregunta antes de vaciar. Nada, si no hay nada que quitar: la papelera se vació en otra pestaña. */
export function loQueQuita(ensayado: Ensayado): string[] {
  const n = dejanDeVerse(ensayado)
  if (n === 0) return []
  const seQuita =
    n === 1
      ? 'Dejará de verse 1 elemento, aquí y en tus otros aparatos cuando les pases la copia. No se podrá restaurar desde la papelera. ' +
        'Sigue guardado sin verse, también en las copias: solo «Vaciar el glosario» lo borra de verdad.'
      : `Dejarán de verse ${n} elementos, aquí y en tus otros aparatos cuando les pases la copia. No se podrán restaurar desde la papelera. ` +
        'Siguen guardados sin verse, también en las copias: solo «Vaciar el glosario» los borra de verdad.'
  const { calculo } = ensayado.despues
  const seQuedan = enUso(calculo).map(({ tabla, id }) => cual(tabla, nombreDe(calculo.visto, tabla, id)))
  if (seQuedan.length === 0) return [seQuita]
  return [seQuita, `${seQuedan.length === 1 ? 'Se queda, porque está' : 'Se quedan, porque están'} en uso: ${todas(seQuedan)}.`]
}

/** El mensaje de después de vaciar. */
export function seVacio(ensayado: Pick<Ensayado, 'efecto'>): string {
  const n = dejanDeVerse(ensayado)
  return `Papelera vaciada: ${plural(n, 'elemento ya no se ve', 'elementos ya no se ven')}.`
}

/** En la línea de lo que nadie borró por sí solo: «con su término «lago»», «con su documento «Tratado»». */
export function conQueSeFue({ visto, derivado }: Calculo, tabla: Tabla, id: Id): string {
  if (tabla === 'definiciones') {
    const terminos = (derivado.conSuTermino.get(id) ?? []).map((t) => nombreDe(visto, 'terminos', t)).sort(comparar)
    return terminos.length === 0 ? '' : `con ${terminos.length === 1 ? 'su término' : 'sus términos'} ${enumerar(terminos)}`
  }
  const documento = derivado.conSuDocumento.get(id)
  return documento === undefined ? '' : `con su documento «${nombreDe(visto, 'obras', documento)}»`
}

/** Lo que se quedó sin su palabra, o sin su documento, porque en otro aparato se vació de la papelera. */
export const letrerosDe = ({ derivado }: Calculo, tabla: Tabla, id: Id): string[] =>
  derivado.avisos.filter((a) => (a.clase === 'termino-vaciado' || a.clase === 'documento-vaciado') && a.tabla === tabla && a.id === id).map((a) => a.frase)

export interface EnUso {
  tabla: Tabla
  id: Id
  /** Por qué se sigue viendo. */
  porque: string[]
}

/** «En la papelera, pero en uso»: lo que el dueño borró y se sigue viendo, porque otra cosa lo necesita. */
export function enUso({ visto, derivado }: Calculo): EnUso[] {
  const frases = new Map<ClaveDeFicha, string[]>()
  const decir = (de: ClaveDeFicha, frase: string) => frases.set(de, [...(frases.get(de) ?? []), frase])
  for (const { clase, tabla, id, con, frase } of derivado.avisos) {
    if (clase === 'por-necesidad' || clase === 'circulo') decir(claveDeFicha(tabla, id), frase)
    // De un término del que no queda ni el nombre no se dice nada suyo: lo dicen las definiciones que se enseñan en él.
    if (clase === 'sin-palabra') for (const suya of con) decir(suya as ClaveDeFicha, frase)
  }
  return [...derivado.porNecesidad.keys()]
    .map((clave) => ({ ...partirClave(clave), porque: frases.get(clave) ?? [] }))
    .sort((a, b) => TABLAS.indexOf(a.tabla) - TABLAS.indexOf(b.tabla) || comparar(nombreDe(visto, a.tabla, a.id), nombreDe(visto, b.tabla, b.id)))
}
