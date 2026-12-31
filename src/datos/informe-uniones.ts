/**
 * Las uniones que han llegado hechas y las que se han deshecho.
 *
 * Unir términos queda apuntado: el que se va dice a cuál se unió, y lo suyo se ve en el otro. Unir documentos o autores no: se reescribe lo
 * que apuntaba al que se va. Pero todo lo de un gesto lleva la misma fecha, y ninguno más borra una ficha y a la vez cambia a otra lo que
 * era suyo: así se reconocen.
 */
import type { Id, Tabla } from '../dominio/tipos'
import { borradaDesdeAhora, seBorroSola, type Comparacion } from './informe-linea'
import { claveDeFicha, idEnlace, partirClave, porTexto } from './nucleo/crudo'
import { enlaceALaVista } from './nucleo/efecto'
import type { Foto } from './nucleo/informe-union'
import type { ClaveDeFicha } from './nucleo/tipos'
import { agrupar } from './nucleo/vista-comun'

export interface Union {
  /** Con cuál se unió: en el que se ve ahora lo suyo. */
  queda: Id
  /** Lo que se veía en el que se fue, o estaba en la papelera con él, y se ve ahora en el otro. */
  pasan: readonly ClaveDeFicha[]
}
export type Uniones = ReadonlyMap<ClaveDeFicha, Union>

/** Término, documento o autor que se ha unido a otro al importar → a cuál, y qué ha pasado con lo suyo. */
export function lasUniones(c: Comparacion): Uniones {
  return new Map([...deTerminos(c), ...deReferencias(c)])
}

function deTerminos(c: Comparacion): [ClaveDeFicha, Union][] {
  const { destino } = c.ahora.calculo.derivado
  return losQueCambianDeDestino(c).flatMap((x) => {
    const queda = destino.get(x)
    if (queda === undefined || !seHaUnido(c, x) || !c.antes.calculo.visto.terminos.has(x)) return []
    const pasan = losDe(c, x).filter((d) => seVeEn(c.ahora, d, queda))
    return [[claveDeFicha('terminos', x), { queda, pasan: pasan.map((d) => claveDeFicha('definiciones', d)) }]]
  })
}

/** Términos unidos a otro que antes no lo estaban, que lo estaban a otro distinto, o que ya no lo están. */
export function losQueCambianDeDestino({ antes, ahora }: Pick<Comparacion, 'antes' | 'ahora'>): Id[] {
  const deAntes = antes.calculo.derivado.destino
  const deAhora = ahora.calculo.derivado.destino
  return [...new Set([...deAntes.keys(), ...deAhora.keys()])].filter((x) => deAntes.get(x) !== deAhora.get(x)).sort(porTexto)
}

/** ¿Se ha unido él a otro? Si ya estaba unido a uno y el que se ha unido es ese, no: lo suyo se fue con él. */
export function seHaUnido({ antes, ahora }: Pick<Comparacion, 'antes' | 'ahora'>, termino: Id): boolean {
  const { destino } = ahora.calculo.derivado
  const [queda, era] = [destino.get(termino), antes.calculo.derivado.destino.get(termino)]
  return queda !== undefined && queda !== era && (era === undefined || destino.get(era) !== queda)
}

/** ¿Se ve esa definición en ese término? */
export function seVeEn({ calculo }: Foto, definicion: Id, termino: Id): boolean {
  const l = calculo.visto.enlaces.get(idEnlace(definicion, termino))
  return l !== undefined && enlaceALaVista(calculo, l)
}

/** Las definiciones de un término, antes de importar: las que se veían en él o, si estaba en la papelera, las que estaban con él. */
function losDe({ antes, deAntes }: Comparacion, termino: Id): Id[] {
  const { visto, derivado } = antes.calculo
  if (visto.terminos.get(termino)?.borradoEn === null) return deAntes.enlacesDeTermino(termino).map((l) => l.definicionId)
  return [...derivado.conSuTermino].filter(([, terminos]) => terminos.includes(termino)).map(([d]) => d)
}

/** ¿Era de ese término, antes de importar? */
export const eraDe = ({ antes }: Comparacion, definicion: Id, termino: Id): boolean =>
  seVeEn(antes, definicion, termino) || (antes.calculo.derivado.conSuTermino.get(definicion)?.includes(termino) ?? false)

interface Pase {
  de: ClaveDeFicha
  a: Id
  ficha: ClaveDeFicha
  en: number
}

/** Documentos y autores: lo que ha pasado de uno que se ha borrado a otro, si algo pasó en el momento en que se borró. */
function deReferencias(c: Comparacion): [ClaveDeFicha, Union][] {
  const pases: Pase[] = []
  const mirar = (tabla: 'definiciones' | 'ediciones' | 'obras', id: Id, campo: 'obraId' | 'autorId' | 'promulgadoPorId', de: Tabla) => {
    const referencia = (ficha: object | undefined) => (ficha as Partial<Record<typeof campo, Id | null>> | undefined)?.[campo]
    const era = referencia(c.antes.crudo[tabla].get(id))
    const es = referencia(c.ahora.crudo[tabla].get(id))
    if (era && es && era !== es) pases.push({ de: claveDeFicha(de, era), a: es, ficha: claveDeFicha(tabla, id), en: c.ahora.crudo[tabla].get(id)?.actualizadoEn ?? 0 })
  }
  for (const { tabla, id, campos, despues } of c.efecto.fichas) {
    // De lo que ya no se ve no se dice qué campos cambian, pero se guarda: también cuenta.
    if (campos.length === 0 && despues !== 'no se ve') continue
    if (tabla === 'definiciones' || tabla === 'ediciones') mirar(tabla, id, 'obraId', 'obras')
    if (tabla !== 'obras') continue
    mirar(tabla, id, 'autorId', 'autores')
    mirar(tabla, id, 'promulgadoPorId', 'autores')
  }
  return [...agrupar(pases, (p) => p.de)].flatMap(([de, suyos]) => {
    const { tabla, id } = partirClave(de)
    if (!seBorroSola(c, tabla, id)) return []
    const union = suyos.find((p) => p.en === borradaDesdeAhora(c, tabla, id))
    if (!union) return []
    const pasan = suyos.filter((p) => p.a === union.a && c.cambios.get(p.ficha)?.despues !== 'no se ve').map((p) => p.ficha)
    return [[de, { queda: union.a, pasan: [...new Set(pasan)] }]]
  })
}
