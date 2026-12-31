/** «Recuperar» desde una línea del informe: devolver lo que se fue, esté donde esté ahora, y decir antes qué va a pasar. */
import { enumerar } from '../dominio/enumerar'
import type { Definicion, Id, Tabla } from '../dominio/tipos'
import { edicionDe, urlEfectiva } from '../dominio/validacion'
import { fuentesDe } from './estado'
import { avisosNuevos } from './importacion'
import { dejanDeEstarDocumentadas } from './informe-borradores'
import { cualesOCuantas, LO_SUYO } from './informe-frases'
import { comparar, conMayuscula, cual, cuantasSuyas, nombrar, seVe, type Comparacion, type Nombrada } from './informe-linea'
import { estaALaVista, situacionDe, type Efecto } from './nucleo/efecto'
import type { Gesto } from './nucleo/escritura'
import { recuperar, restaurar } from './nucleo/gestos'
import type { Foto } from './nucleo/informe-union'

type Ficha = Pick<Nombrada, 'tabla' | 'id'>

/**
 * El gesto de esa línea. Los del núcleo son dos, y cada uno se niega a hacer lo del otro: «Recuperar», para lo que no se ve en ningún sitio, y
 * «Restaurar», para lo que está en la papelera o se ve solo porque algo lo usa. Desde que se escribió la línea ha podido pasar de lo uno a lo
 * otro (el dueño vacía la papelera): por eso se mira al hacerlo. Si ya está viva, el núcleo lo dice.
 */
export const devolver = (tabla: Tabla, id: Id): Gesto => (crudo, c, nuevoId) => {
  const gesto = ['papelera', 'en uso'].includes(situacionDe(c, tabla, id)) ? restaurar : recuperar
  return gesto(tabla, id)(crudo, c, nuevoId)
}

/** ¿Queda algo que devolver? De lo que no trae una copia que lo reemplaza todo, no; y una edición no se ve sin su documento. */
export function sePuedeDevolver({ crudo, calculo }: Foto, tabla: Tabla, id: Id): boolean {
  if (situacionDe(calculo, tabla, id) === 'viva') return false
  if (tabla === 'ediciones') return crudo.obras.has(crudo.ediciones.get(id)?.obraId ?? '')
  return crudo[tabla].has(id) || calculo.visto[tabla].has(id)
}

// ---------------------------------------------------------------------------
// Qué volvería
// ---------------------------------------------------------------------------

export interface LoQueVuelve {
  /** Lo que se vería y ahora no se ve. */
  fichas: readonly Nombrada[]
  /** Lo que se le dice al dueño antes de hacerlo, en este orden: qué vuelve, qué no vuelve como se fue y lo que habría que avisar. */
  frases: readonly string[]
}

/**
 * Lo que pasaría al hacer `plan`, que es `repo.preparar` con el gesto de `linea`. `deAntesDeImportar`: con cómo se veía entonces se sabe qué va
 * a volver distinto, porque mientras no se veía ha podido cambiar aquello de lo que toma el enlace, la fecha o el autor.
 */
export function loQueVolveria(plan: { antes: Foto; despues: Foto; efecto: Efecto }, linea: Ficha, deAntesDeImportar: Foto): LoQueVuelve {
  const c = comparar(plan.antes, plan.despues, false, plan.efecto)
  const suya = nombrar(c, linea.tabla, linea.id)
  const fichas = plan.efecto.fichas.filter((f) => !seVe(f.antes) && seVe(f.despues)).map((f) => nombrar(c, f.tabla, f.id))
  return {
    fichas,
    frases: [
      ...queVuelve(suya, fichas),
      ...lasQueSeVeranEnEl(c, suya),
      ...conOtroEnlace(deAntesDeImportar, plan.despues, suya, fichas),
      ...aBorradores(deAntesDeImportar, plan.despues, suya, fichas),
      ...sinLoQueEraSuyo(deAntesDeImportar, plan.despues, suya),
      ...avisosNuevos(plan.antes.calculo, plan.despues.calculo),
    ],
  }
}

const esLaMisma = (a: Ficha, b: Ficha): boolean => a.tabla === b.tabla && a.id === b.id

/** «El término «gracia» y 2 definiciones suyas volverán a verse. También volverá a verse el documento «Carta».» */
function queVuelve(suya: Nombrada, fichas: readonly Nombrada[]): string[] {
  const suyas = fichas.filter((f) => f.tabla === LO_SUYO[suya.tabla])
  const demas = fichas.filter((f) => !suyas.includes(f) && !esLaMisma(f, suya))
  const conElla = suyas.length > 0 ? cuantasSuyas(suyas.length, suyas[0]!.tabla) : ''
  const volver = (n: number) => (n === 1 ? 'volverá a verse' : 'volverán a verse')
  const quien = conMayuscula(cual(suya))
  const primera = fichas.some((f) => esLaMisma(f, suya))
    ? `${quien}${conElla ? ` y ${conElla}` : ''} ${volver(1 + suyas.length)}.`
    : `${quien} ya no estará en la papelera${conElla ? `, y ${volver(suyas.length)} ${conElla}` : ''}.`
  return [primera, ...(demas.length > 0 ? [`También ${volver(demas.length)} ${cualesOCuantas(demas)}.`] : [])]
}

/** Las definiciones de un término unido a otro, que ahora se ven en el otro. */
function lasQueSeVeranEnEl({ antes: { calculo }, ...c }: Comparacion, { tabla, id, nombre }: Nombrada): string[] {
  const suyas = c.efecto.enlaces.filter((l) => tabla === 'terminos' && l.terminoId === id && l.aparece && estaALaVista(calculo, 'definiciones', l.definicionId))
  if (suyas.length === 0) return []
  const dejan = c.efecto.enlaces.filter((l) => !l.aparece && suyas.some((s) => s.definicionId === l.definicionId)).map((l) => l.terminoId)
  const deCuales = enumerar([...new Set(dejan)].map((t) => calculo.visto.terminos.get(t)?.nombre ?? ''))
  return [`${conMayuscula(cuantasSuyas(suyas.length, 'definiciones'))} se ${suyas.length === 1 ? 'verá' : 'verán'} otra vez en «${nombre}»${deCuales ? `, y ya no en ${deCuales}` : ''}.`]
}

/** Las que se verían con un enlace que no enseñaban antes de importar: lo recibió, o le cambió, aquello de lo que lo toman. */
function conOtroEnlace(antes: Foto, despues: Foto, suya: Nombrada, fichas: readonly Nombrada[]): string[] {
  const [deAntes, deDespues] = [fuentesDe(antes.calculo.visto), fuentesDe(despues.calculo.visto)]
  const deQuien = (d: Definicion): string => (d.url ? 'con otro enlace' : edicionDe(d, deDespues)?.url ? 'con el enlace de su edición' : 'con el enlace de su documento')
  const distintas = fichas.flatMap(({ tabla, id }) => {
    const [era, sera] = tabla === 'definiciones' ? [antes.calculo.visto.definiciones.get(id), despues.calculo.visto.definiciones.get(id)] : []
    const enlace = sera ? urlEfectiva(sera, deDespues) : ''
    return era && sera && enlace !== '' && enlace !== urlEfectiva(era, deAntes) ? [deQuien(sera)] : []
  })
  return [...new Set(distintas)].map((con) => {
    const n = distintas.filter((x) => x === con).length
    return `${lasQue(suya, n, 'se verá', 'se verán')} ${con}, que antes no ${n === 1 ? 'enseñaba' : 'enseñaban'}.`
  })
}

/** Las que estaban documentadas y ya no lo estarían: hay que decirlo, porque en la ficha de su término no saldrían. */
function aBorradores(antes: Foto, despues: Foto, suya: Nombrada, fichas: readonly Nombrada[]): string[] {
  const vuelven = new Set(fichas.filter((f) => f.tabla === 'definiciones').map((f) => f.id))
  const dejan = dejanDeEstarDocumentadas(antes.calculo, despues.calculo).filter((d) => vuelven.has(d.id))
  if (dejan.length === 0) return []
  const faltan = new Set(dejan.flatMap((d) => d.faltan.map((p) => p.mensaje)))
  return [`${lasQue(suya, dejan.length, 'volverá', 'volverán')} a Borradores. ${[...faltan].join(' ')}`]
}

/** «Se verá», si se recupera ella; si no, «Una definición suya se verá» o «3 definiciones suyas se verán». */
const lasQue = (suya: Nombrada, n: number, una: string, varias: string): string =>
  conMayuscula(suya.tabla === 'definiciones' && n === 1 ? una : `${cuantasSuyas(n, 'definiciones')} ${n === 1 ? una : varias}`)

/** Un documento o un autor que se unió a otro: lo suyo pasó al otro, y al recuperarlo no vuelve a él. */
function sinLoQueEraSuyo(antes: Foto, despues: Foto, { tabla, id }: Nombrada): string[] {
  if (tabla !== 'obras' && tabla !== 'autores') return []
  const tieneAlgo = ({ calculo: { visto } }: Foto): boolean =>
    tabla === 'obras'
      ? [...visto.definiciones.values()].some((d) => d.obraId === id && d.borradoEn === null)
      : [...visto.obras.values()].some((o) => (o.autorId === id || o.promulgadoPorId === id) && o.borradoEn === null)
  if (!tieneAlgo(antes) || tieneAlgo(despues)) return []
  return [tabla === 'obras' ? 'Volverá sin sus definiciones: ahora son de otro documento.' : 'Volverá sin sus documentos: ahora son de otro autor.']
}
